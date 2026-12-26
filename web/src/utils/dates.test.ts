import { describe, expect, it } from 'vitest';
import { toDdMmmYyyy, toIso } from '../utils/dates';

describe('date formatting', () => {
  it('formats ISO as dd-mmm-yyyy', () => {
    expect(toDdMmmYyyy('2027-01-01')).toBe('01-Jan-2027');
    expect(toDdMmmYyyy('2026-12-31')).toBe('31-Dec-2026');
    expect(toDdMmmYyyy('2028-05-01')).toBe('01-May-2028');
  });

  it('returns empty for blank or unparseable input, never today', () => {
    expect(toDdMmmYyyy('')).toBe('');
    expect(toDdMmmYyyy(undefined)).toBe('');
    expect(toDdMmmYyyy('31/12/2027')).toBe('');
    expect(toDdMmmYyyy('2027-13-01')).toBe('');
  });

  it('normalises typed d/m/yyyy', () => {
    expect(toIso('1/1/2027')).toBe('2027-01-01');
    expect(toIso('31-12-2026')).toBe('2026-12-31');
    expect(toIso('')).toBe('');
  });
});
