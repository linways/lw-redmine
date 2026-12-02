/**
 * `lwr issue rework <id>`
 *
 * Time counts toward the sprint of an issue's target version, so rework on an issue from an older sprint needs an
 * issue in the CURRENT sprint. This makes it: Redmine's own Copy (linked "Copied from" the source, attachments
 * copied), titled `#support #<source id> SprintNNN (dates) <source title>`, Support tracker, you as assignee and Developer, target
 * version = the current sprint, estimate cleared. An earlier copy already in that sprint is reused instead of making
 * a second one. `--spent` logs time on the copy, `--close` closes it. Shares its rules with `lwcyl issue rework`.
 */

import { runCommand, type CommandFn, type CommandResult, type GlobalFlags, dryRunPreview, type DryRunPreview } from '../../foundation/run';
import { openSession } from '../../foundation/session';
import { createIssue, getIssue, toIssueCreateRequest, updateIssue, type CreateIssueInput } from '../../api/issues';
import { listVersions, resolveVersionId } from '../../api/projects';
import { listStatuses, resolveStatusId } from '../../api/statuses';
import { getCurrentUser } from '../../api/users';
import { currentSprint, sprintDates, sprintShortName, todayIn } from '../../foundation/sprint';
import { logSpent, parseSpent, planSpent } from './spent';
import { writeLine } from '../../foundation/output';
import { success, dim } from '../../foundation/format';
import { LwrError, ValidationError } from '../../foundation/errors';
import { ERROR_CODES, EXIT, REDMINE_PATHS } from '../../constants';

/** Linways choices (ids are Linways Redmine's): tracker 3 = Support; custom field 79 = Developer. */
const REWORK = {
  trackerId: 3,
  developerFieldId: 79,
  prefix: '#support',
  titleTemplate: '#support #{id} {sprint} ({dates}) {title}',
  activity: 'Bug fixing',
  closeStatus: 'Closed',
  utcOffsetMinutes: 330,
};

/** The copy's title: prefix, the source's id, sprint, its dates (two sprints can share a number), then the source title. */
export function reworkTitle(sourceId: number, sprintName: string, sourceTitle: string): string {
  return REWORK.titleTemplate
    .replace('{id}', String(sourceId))
    .replace('{sprint}', sprintShortName(sprintName))
    .replace('{dates}', sprintDates(sprintName))
    .replace('{title}', stripReworkPrefix(sourceTitle))
    .replace('()', '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The source title without a previous rework prefix (`#support #127953 Sprint120 (Nov02 - Nov07) …`, or the older
 * `#support Sprint120 …`), so titles never pile up. The title's own parentheses stay.
 */
export function stripReworkPrefix(title: string): string {
  const t = title.trim();
  if (!t.startsWith(REWORK.prefix)) return t;
  const rest = t.slice(REWORK.prefix.length).trimStart().replace(/^#\d+\s*/, '');
  const [first = '', ...tail] = rest.split(' ');
  if (!first.toLowerCase().startsWith('sprint') || tail.length === 0) return rest;
  const after = tail.join(' ').trimStart();
  const dates = /^\([^)]*\)/.exec(after);
  return (dates ? after.slice(dates[0].length) : after).trim();
}

export interface IssueReworkFlags extends GlobalFlags {
  id: string;
  sprint?: string;
  /** `5m`, `1h`, `1h30m` or decimal hours — logged on the copy. */
  spent?: string;
  activity?: string;
  /** What the time was for (the time entry's comment). */
  note?: string;
  close?: boolean;
}

export interface ReworkResult {
  source: number;
  sprint: string;
  title: string;
  action: 'create_copy' | 'reuse_existing_copy';
  issue?: number;
  created?: boolean;
  timeEntry?: { id: number; hours: number; activity: string } | null;
  closed?: boolean;
}

const cmd: CommandFn<ReworkResult | DryRunPreview> = async (flags): Promise<CommandResult<ReworkResult | DryRunPreview>> => {
  const f = flags as IssueReworkFlags;
  const sourceId = Number(String(f.id).replace(/^#/, ''));
  if (!Number.isInteger(sourceId) || sourceId <= 0) {
    throw new ValidationError(`"${f.id}" is not an issue id.`, ERROR_CODES.VALIDATION_BAD_VALUE, 'Pass `lwr issue rework 127953`.');
  }
  const hours = parseSpent(f.spent);
  if (f.note !== undefined && hours === null) {
    throw new ValidationError('--note needs --spent.', ERROR_CODES.VALIDATION_BAD_VALUE, 'Pass `--spent 1h --note "fix the rest"`.');
  }

  const session = await openSession(flags);
  const source = await getIssue(session.client, sourceId, { detail: true });
  const projectId = source.project.id;
  const me = await getCurrentUser(session.client);
  const { versions } = await listVersions(session.client, projectId);
  const sprint = f.sprint
    ? await resolveVersionId(session.client, projectId, f.sprint).then(r => versions.find(x => x.id === r.id)!)
    : currentSprint(versions, todayIn(Date.now(), REWORK.utcOffsetMinutes));
  if (!sprint) {
    throw new ValidationError(
      "No open sprint's dates contain today.",
      ERROR_CODES.VALIDATION_BAD_VALUE,
      'Pass `--sprint <name|id>` (see `lwr project versions`).',
    );
  }
  if (source.fixed_version?.id === sprint.id) {
    throw new ValidationError(
      `#${sourceId} is already in ${sprint.name}; work on it directly.`,
      ERROR_CODES.VALIDATION_BAD_VALUE,
      '`issue rework` is for issues that sit in an older sprint.',
    );
  }

  // an earlier copy of this issue already in the target sprint takes the work (and the time) instead of a second copy
  let existing: number | undefined;
  for (const r of (source.relations ?? []).filter(r => r.relation_type === 'copied_to' && r.issue_id === sourceId)) {
    const copy = await getIssue(session.client, r.issue_to_id);
    if (copy.fixed_version?.id === sprint.id) {
      existing = copy.id;
      break;
    }
  }

  const title = reworkTitle(sourceId, sprint.name, source.subject);
  const input: CreateIssueInput = {
    projectId,
    subject: title,
    trackerId: REWORK.trackerId,
    assignedToId: me.id,
    fixedVersionId: sprint.id,
    estimatedHours: null, // Redmine's copy carries the source's estimate over
    customFields: [{ id: REWORK.developerFieldId, value: String(me.id) }],
    copy: { from: sourceId, link: true, attachments: true },
  };

  if (flags.dryRun) {
    const preview = dryRunPreview({
      method: 'POST',
      path: existing ? `${REDMINE_PATHS.ISSUES} (skipped: #${existing} is already the copy in ${sprint.name})` : REDMINE_PATHS.ISSUES,
      payload: existing
        ? { reuse: existing, timeEntry: hours === null ? null : { hours, activity: f.activity ?? REWORK.activity, note: f.note ?? null }, close: Boolean(f.close) }
        : toIssueCreateRequest(input),
      resolved: { sprint: { id: sprint.id, name: sprint.name }, assignee: { id: me.id }, title, then: { spent: hours, close: Boolean(f.close) } },
    });
    return {
      json: preview,
      pretty: ctx => writeLine(dim(ctx, `[dry-run] would ${existing ? `reuse #${existing}` : 'copy'} #${sourceId} → "${title}" in ${sprint.name}`)),
    };
  }

  // plan the follow-ups first so a bad --activity or status fails before anything is created
  const plan = await planSpent(session.client, hours, f.activity, REWORK.activity);
  const closeStatusId = f.close ? resolveStatusId(await listStatuses(session.client), REWORK.closeStatus) : null;

  let issueId: number;
  let created = false;
  if (existing) {
    issueId = existing;
  } else {
    const copy = await createIssue(session.client, input);
    issueId = copy.id;
    created = true;
    if (copy.estimated_hours !== undefined) await updateIssue(session.client, issueId, { estimatedHours: null });
  }
  const timeEntry = plan ? await logSpent(session.client, issueId, plan, f.note) : null;
  if (closeStatusId !== null) {
    try {
      await updateIssue(session.client, issueId, { statusId: closeStatusId });
    } catch (err) {
      throw new LwrError({
        code: err instanceof LwrError ? err.code : ERROR_CODES.INTERNAL,
        exit: err instanceof LwrError ? err.exit : EXIT.INTERNAL,
        message: `Copy #${issueId} was ${created ? 'created' : 'found'}${timeEntry ? ' and time logged' : ''}, but closing it failed: ${err instanceof Error ? err.message : String(err)}`,
        hint: `Do NOT re-run rework. Close it alone: \`lwr issue status ${issueId} "${REWORK.closeStatus}"\``,
        details: { issue: issueId, created },
        cause: err,
      });
    }
  }

  const out: ReworkResult = {
    source: sourceId,
    sprint: sprint.name,
    title,
    action: created ? 'create_copy' : 'reuse_existing_copy',
    issue: issueId,
    created,
    timeEntry,
    closed: closeStatusId !== null,
  };
  return {
    json: out,
    pretty: ctx => {
      writeLine(success(ctx, `${created ? 'Created' : 'Using'} #${issueId} — ${title}`));
      if (timeEntry) writeLine(`  ${dim(ctx, 'logged:')} ${timeEntry.hours}h ${timeEntry.activity}${f.note ? ` — ${f.note}` : ''}`);
      if (closeStatusId !== null) writeLine(`  ${dim(ctx, 'closed:')} ${REWORK.closeStatus}`);
    },
  };
};

export function rework(flags: IssueReworkFlags): Promise<never> {
  return runCommand('issue.rework', flags, cmd);
}
