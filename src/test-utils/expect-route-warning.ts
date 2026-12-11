import { expect, vi } from 'vitest';

export function expectRouteWarning(matchId: string, additionalWarnings: readonly string[] = []) {
  const message = `Warning: Error in route match: ${matchId}`;
  const expected = new Set([message, ...additionalWarnings]);
  const forward = console.warn.bind(console);
  const warning = vi.spyOn(console, 'warn').mockImplementation((...args) => {
    if (args.length !== 1 || !expected.has(args[0])) forward(...args);
  });
  return () => {
    expect(warning.mock.calls).toContainEqual([message]);
    for (const [text, ...extras] of warning.mock.calls) {
      expect(extras).toHaveLength(0);
      expect(expected.has(text)).toBe(true);
    }
  };
}
