import { describe, expect, it } from 'vitest';
import { reworkTitle, stripReworkPrefix } from '../src/commands/issue/rework';

describe('rework titles', () => {
  it('carry the sprint and its dates, and never stack', () => {
    expect(reworkTitle(127953, 'Sprint123 - Nov30 - Dec05', ' EPIC - x ')).toBe('#support #127953 Sprint123 (Nov30 - Dec05) EPIC - x');
    expect(reworkTitle(1, 'Backlog', 'x')).toBe('#support #1 Backlog x');
    expect(reworkTitle(135459, 'Sprint124 - Dec07 - Dec12', '#support #127953 Sprint123 (Nov30 - Dec05) EPIC - x')).toBe('#support #135459 Sprint124 (Dec07 - Dec12) EPIC - x');
  });

  it('strips an earlier prefix, old or new format, but keeps a title’s own parentheses', () => {
    expect(stripReworkPrefix('#support #127953 Sprint120 (Nov02 - Nov07) EPIC - x')).toBe('EPIC - x');
    expect(stripReworkPrefix('#support Sprint120 (Nov02 - Nov07) EPIC - x')).toBe('EPIC - x');
    expect(stripReworkPrefix('#support Sprint120 EPIC - x')).toBe('EPIC - x');
    expect(stripReworkPrefix('#support (x) EPIC')).toBe('(x) EPIC');
    expect(stripReworkPrefix('#support EPIC - x')).toBe('EPIC - x');
    expect(stripReworkPrefix('EPIC - x')).toBe('EPIC - x');
  });
});
