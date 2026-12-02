/**
 * `lwr issue adhoc`
 *
 * Your per-sprint "Adhoc" issue: the one issue that collects time for meetings, support, discussions, deployments,
 * configurations (work with no issue of its own). Linways convention: a Support-tracker issue titled "Adhoc …", one
 * per sprint. Finds yours for the current sprint (open sprint whose name-dates contain today), creates it when
 * missing, and with `--spent` logs time on it (`--note` = what the time was for).
 */

import { runCommand, type CommandFn, type CommandResult, type GlobalFlags, dryRunPreview, type DryRunPreview } from '../../foundation/run';
import { openSession } from '../../foundation/session';
import { createIssue, listIssues, toIssueCreateRequest, type CreateIssueInput } from '../../api/issues';
import { listVersions, resolveProjectRef, resolveVersionId } from '../../api/projects';
import { getCurrentUser } from '../../api/users';
import { currentSprint, sprintDates, sprintShortName, todayIn } from '../../foundation/sprint';
import { logSpent, parseSpent, planSpent } from './spent';
import { writeLine } from '../../foundation/output';
import { success, dim } from '../../foundation/format';
import { ValidationError } from '../../foundation/errors';
import { ERROR_CODES, REDMINE_PATHS } from '../../constants';
import type { RedmineIssue } from '../../api/types';

/**
 * Linways choices for the Adhoc issue (the same ones the team's existing Adhoc issues carry). Ids are Linways Redmine's:
 * tracker 3 = Support; custom fields 2 College, 26 Module, 27 Sub-module, 94 Assigned Team, 79 Developer.
 */
const ADHOC = {
  trackerId: 3,
  developerFieldId: 79,
  titleTemplate: 'Adhoc {sprint} ({dates}) - Meetings, Support, Discussions, Deployments, Configurations',
  description: '* Meetings\n* Support\n* Discussions\n* Adhoc works\n* Deployments\n* Configurations',
  fields: [
    { id: 2, value: 'ALL' },
    { id: 26, value: '125' }, // NA
    { id: 27, value: '124' }, // NA - NA
    { id: 94, value: '425' }, // CHT-Customer
  ],
  findWord: 'adhoc',
  utcOffsetMinutes: 330,
};

export interface IssueAdhocFlags extends GlobalFlags {
  project?: string;
  sprint?: string;
  /** `5m`, `1h`, `1h30m` or decimal hours — logged on the Adhoc issue. */
  spent?: string;
  activity?: string;
  /** What the time was for (the time entry's comment). */
  note?: string;
}

export interface AdhocResult {
  sprint: string;
  title: string;
  action: 'create' | 'reuse';
  issue?: number;
  created?: boolean;
  timeEntry?: { id: number; hours: number; activity: string } | null;
}

const cmd: CommandFn<AdhocResult | DryRunPreview> = async (flags): Promise<CommandResult<AdhocResult | DryRunPreview>> => {
  const f = flags as IssueAdhocFlags;
  const hours = parseSpent(f.spent);
  if (f.note !== undefined && hours === null) {
    throw new ValidationError('--note needs --spent.', ERROR_CODES.VALIDATION_BAD_VALUE, 'Pass `--spent 1h --note "QA meeting"`.');
  }

  const session = await openSession(flags);
  const projectRef = await resolveProjectRef(session.client, f.project ?? 'am');
  const me = await getCurrentUser(session.client);
  const { versions } = await listVersions(session.client, projectRef.id);
  const sprint = f.sprint
    ? await resolveVersionId(session.client, projectRef.id, f.sprint).then(r => versions.find(x => x.id === r.id)!)
    : currentSprint(versions, todayIn(Date.now(), ADHOC.utcOffsetMinutes));
  if (!sprint) {
    throw new ValidationError(
      "No open sprint's dates contain today.",
      ERROR_CODES.VALIDATION_BAD_VALUE,
      'Pass `--sprint <name|id>` (see `lwr project versions`).',
    );
  }
  // two sprints can share a number, so the title carries the dates too
  const title = ADHOC.titleTemplate
    .replace('{sprint}', sprintShortName(sprint.name))
    .replace('{dates}', sprintDates(sprint.name))
    .replace('()', '')
    .replace(/\s+/g, ' ')
    .trim();

  // yours for this sprint: your Support issues in it (Developer = you), the one titled "Adhoc …"
  const found = await listIssues(session.client, {
    projectId: projectRef.id,
    statusId: '*',
    trackerId: ADHOC.trackerId,
    fixedVersionId: sprint.id,
    customFieldFilters: { [ADHOC.developerFieldId]: me.id },
    limit: 50,
  });
  const existing = found.issues.find(i => i.subject.toLowerCase().includes(ADHOC.findWord));

  const input: CreateIssueInput = {
    projectId: projectRef.id,
    subject: title,
    description: ADHOC.description,
    trackerId: ADHOC.trackerId,
    assignedToId: me.id,
    fixedVersionId: sprint.id,
    customFields: [...ADHOC.fields, { id: ADHOC.developerFieldId, value: String(me.id) }],
  };

  if (flags.dryRun) {
    const preview = dryRunPreview({
      method: 'POST',
      path: existing ? `${REDMINE_PATHS.ISSUES} (skipped: #${existing.id} exists)` : REDMINE_PATHS.ISSUES,
      payload: existing ? { reuse: existing.id, timeEntry: hours === null ? null : { hours, activity: f.activity ?? null, note: f.note ?? null } } : toIssueCreateRequest(input),
      resolved: { sprint: { id: sprint.id, name: sprint.name }, assignee: { id: me.id } },
    });
    return {
      json: preview,
      pretty: ctx => writeLine(dim(ctx, `[dry-run] would ${existing ? `reuse #${existing.id}` : 'create the Adhoc issue'} for ${sprint.name}`)),
    };
  }

  // plan the time entry first so a bad --activity fails before anything is created
  const plan = await planSpent(session.client, hours, f.activity);
  let issue: Pick<RedmineIssue, 'id'>;
  let created = false;
  if (existing) {
    issue = existing;
  } else {
    issue = await createIssue(session.client, input);
    created = true;
  }
  const timeEntry = plan ? await logSpent(session.client, issue.id, plan, f.note) : null;

  const out: AdhocResult = { sprint: sprint.name, title, action: created ? 'create' : 'reuse', issue: issue.id, created, timeEntry };
  return {
    json: out,
    pretty: ctx => {
      writeLine(success(ctx, `${created ? 'Created' : 'Using'} #${issue.id} — ${title}`));
      if (timeEntry) writeLine(`  ${dim(ctx, 'logged:')} ${timeEntry.hours}h ${timeEntry.activity}${f.note ? ` — ${f.note}` : ''}`);
    },
  };
};

export function adhoc(flags: IssueAdhocFlags): Promise<never> {
  return runCommand('issue.adhoc', flags, cmd);
}
