import { describe, expect, it } from 'vitest';

import {
  buildReportRanges,
  buildTrend,
  groupEntries,
  jalaliDate,
  jalaliToISO,
  shiftDate,
  startOfWeek,
} from './analytics';
import { makeEmptyEntry, type Entry } from './entries';

const TODAY = '2027-01-01'; // 11 Dey 1405

function entry(date: string, profit: number, external: number): Entry {
  const base = makeEmptyEntry(date);
  base.profit = [{ amount: profit, customerFamily: 'مشتری', included: true, products: [] }];
  base.external = external;
  return base;
}

describe('Jalali helpers', () => {
  it('converts dates both ways', () => {
    expect(jalaliDate(TODAY)).toBe('1405/10/11');
    expect(jalaliToISO('1405/10/11')).toBe(TODAY);
    expect(jalaliToISO('۱۴۰۵/۱۰/۱۱')).toBe(TODAY);
    expect(jalaliToISO('1405/13/01')).toBeNull();
    expect(jalaliToISO('bad')).toBeNull();
  });

  it('starts the week on Saturday', () => {
    // 2027-01-01 is a Friday.
    expect(startOfWeek(TODAY)).toBe('2026-12-26');
    expect(shiftDate(TODAY, -6)).toBe('2026-12-26');
  });
});

describe('buildTrend', () => {
  it('buckets daily totals for the last seven days', () => {
    const points = buildTrend([entry(TODAY, 100, 20), entry('2026-12-31', 50, 0)], 'روزانه', TODAY);
    expect(points).toHaveLength(7);
    expect(points[6].id).toBe(TODAY);
    expect(points[6]).toMatchObject({ income: 120, expense: 0, net: 120 });
    expect(points[5]).toMatchObject({ income: 50, net: 50 });
    expect(points[0]).toMatchObject({ income: 0, net: 0 });
  });

  it('builds six buckets for weekly and monthly periods', () => {
    expect(buildTrend([], 'هفتگی', TODAY)).toHaveLength(6);
    expect(buildTrend([], 'ماهانه', TODAY)).toHaveLength(6);
    expect(buildTrend([], 'سالانه', TODAY)).toHaveLength(5);
  });
});

describe('groupEntries', () => {
  it('groups by week and sums scalars', () => {
    const first = entry('2026-12-27', 100, 10);
    first.gas = 5;
    const second = entry('2027-01-01', 200, 0);
    second.gas = 7;
    const groups = groupEntries([first, second], 'هفتگی');
    expect(groups).toHaveLength(1);
    expect(groups[0].entry.gas).toBe(12);
    expect(groups[0].entry.profit).toHaveLength(2);
    expect(groups[0].date).toBe('2026-12-27');
  });

  it('groups by Jalali month and year', () => {
    expect(
      groupEntries(
        [entry('2027-01-01', 1, 0), entry('2026-12-30', 1, 0), entry('2026-03-25', 1, 0)],
        'ماهانه',
      ),
    ).toHaveLength(2);
    expect(
      groupEntries([entry('2027-01-01', 1, 0), entry('2026-03-20', 1, 0)], 'سالانه'),
    ).toHaveLength(2);
  });
});

describe('buildReportRanges', () => {
  it('returns the seven mobile ranges in order', () => {
    const ranges = buildReportRanges(TODAY);
    expect(ranges.map((range) => range.key)).toEqual([
      'today',
      'thisWeek',
      'lastWeek',
      'thisMonth',
      'lastMonth',
      'thisYear',
      'lastYear',
    ]);
    expect(ranges[0]).toMatchObject({ from: TODAY, to: TODAY });
    expect(ranges[4].from <= ranges[4].to).toBe(true);
  });
});
