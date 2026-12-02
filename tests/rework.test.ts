import { describe, expect, it } from 'vitest';
import { reworkTitle, stripReworkPrefix } from '../src/commands/issue/rework';

describe('rework titles', () => {
  it('carry the sprint and its dates, and never stack', () => {
    expect(reworkTitle('Sprint123 - Nov30 - Dec05', ' EPIC - x ')).toBe('#support Sprint123 (Nov30 - Dec05) EPIC - x');
    expect(reworkTitle('Backlog', 'x')).toBe('#support Backlog x');
    expect(reworkTitle('Sprint124 - Dec07 - Dec12', '#support Sprint123 (Nov30 - Dec05) EPIC - x')).toBe('#support Sprint124 (Dec07 - Dec12) EPIC - x');
  });

  it('strips an earlier prefix, old or new format, but keeps a title’s own parentheses', () => {
    expect(stripReworkPrefix('#support Sprint120 (Nov02 - Nov07) EPIC - x')).toBe('EPIC - x');
    expect(stripReworkPrefix('#support Sprint120 EPIC - x')).toBe('EPIC - x');
    expect(stripReworkPrefix('#support (x) EPIC')).toBe('(x) EPIC');
    expect(stripReworkPrefix('#support EPIC - x')).toBe('EPIC - x');
    expect(stripReworkPrefix('EPIC - x')).toBe('EPIC - x');
  });
});
