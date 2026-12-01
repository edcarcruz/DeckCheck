import { describe, expect, it } from 'vitest';
import { countdown, money, monthKey, parseMoney, relativeTime, roundMoney, shortDate, todayISO } from '../../src/utils/format';

describe('money', () => {
  it('shows whole dollars without cents and fractional amounts with two decimals', () => {
    expect(money(200)).toBe('$200');
    expect(money(139.99)).toBe('$139.99');
    expect(money(21.5)).toBe('$21.50');
    expect(money(5, true)).toBe('$5.00');
    expect(money(1234.5)).toBe('$1,234.50');
  });
});

describe('countdown', () => {
  it('formats milliseconds as HH:MM:SS and lets hours exceed 24', () => {
    expect(countdown(0)).toBe('00:00:00');
    expect(countdown(61_000)).toBe('00:01:01');
    expect(countdown((47 * 3600 + 59 * 60 + 59) * 1000)).toBe('47:59:59');
    expect(countdown(72 * 3600 * 1000)).toBe('72:00:00');
  });
  it('never goes negative', () => {
    expect(countdown(-5000)).toBe('00:00:00');
  });
});

describe('parsing and rounding', () => {
  it('parses messy money input', () => {
    expect(parseMoney('$1,299.999')).toBe(1300);
    expect(parseMoney('12.5')).toBe(12.5);
    expect(parseMoney('abc')).toBe(0);
    expect(parseMoney('')).toBe(0);
  });
  it('rounds to cents', () => {
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
    expect(roundMoney(2.005 * 100) / 100).toBeCloseTo(2, 1);
  });
});

describe('dates', () => {
  it('formats local calendar dates', () => {
    const d = new Date(2026, 10, 3, 23, 59);
    expect(todayISO(d)).toBe('2026-11-03');
    expect(monthKey(d)).toBe('2026-11');
    expect(shortDate('2026-11-03')).toBe('Nov 3');
  });
  it('describes elapsed time', () => {
    const now = 10_000_000_000;
    expect(relativeTime(now - 20_000, now)).toBe('just now');
    expect(relativeTime(now - 5 * 60_000, now)).toBe('5m ago');
    expect(relativeTime(now - 3 * 3600_000, now)).toBe('3h ago');
    expect(relativeTime(now - 2 * 86400_000, now)).toBe('2d ago');
  });
});
