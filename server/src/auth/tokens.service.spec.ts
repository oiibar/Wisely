import { durationMs, hashToken } from './tokens.service';

describe('token helpers', () => {
  it('hashes tokens to 64 hex chars, deterministically', () => {
    const h = hashToken('abc');
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken('abc')).toBe(h);
    expect(hashToken('abd')).not.toBe(h);
  });

  it.each([
    ['15m', 15 * 60 * 1000],
    ['1h', 60 * 60 * 1000],
    ['30d', 30 * 24 * 60 * 60 * 1000],
  ])('parses %s', (input, expected) => {
    expect(durationMs(input)).toBe(expected);
  });

  it('rejects garbage durations', () => {
    expect(() => durationMs('soon')).toThrow('Invalid duration');
  });
});
