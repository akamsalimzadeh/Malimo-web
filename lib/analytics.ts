import * as jalaali from 'jalaali-js';

import { formatNumber, toEnglishDigits, toPersianDigits } from './digits';
import { expenses, income, type Entry } from './entries';

export type Period = 'روزانه' | 'هفتگی' | 'ماهانه' | 'سالانه';
export const PERIODS: Period[] = ['روزانه', 'هفتگی', 'ماهانه', 'سالانه'];

export const JALALI_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

const pad2 = (value: number) => String(value).padStart(2, '0');

export function todayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function jalaliDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  const j = jalaali.toJalaali(year, month, day);
  return `${j.jy}/${pad2(j.jm)}/${pad2(j.jd)}`;
}

export function jalaliLabel(iso: string): string {
  return toPersianDigits(jalaliDate(iso));
}

export function jalaliToISO(value: string): string | null {
  const parts = toEnglishDigits(value)
    .replace(/-/g, '/')
    .split('/')
    .map((part) => Number(part.trim()));
  if (parts.length !== 3 || parts.some((part) => !Number.isInteger(part))) return null;
  const [year, month, day] = parts;
  if (!jalaali.isValidJalaaliDate(year, month, day)) return null;
  const g = jalaali.toGregorian(year, month, day);
  return `${g.gy}-${pad2(g.gm)}-${pad2(g.gd)}`;
}

export function shiftDate(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

/** Saturday is the first day of the week in the Iranian calendar. */
export function startOfWeek(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const offset = (date.getUTCDay() + 1) % 7;
  date.setUTCDate(date.getUTCDate() - offset);
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

export type TrendPoint = {
  id: string;
  label: string;
  income: number;
  expense: number;
  net: number;
};

/** Same buckets as the mobile trend chart. */
export function buildTrend(entries: Entry[], period: Period, today: string): TrendPoint[] {
  const totals = new Map<string, { income: number; expense: number; net: number }>();
  const keyFor = (date: string) =>
    period === 'روزانه'
      ? date
      : period === 'هفتگی'
        ? startOfWeek(date)
        : period === 'ماهانه'
          ? jalaliDate(date).slice(0, 7)
          : jalaliDate(date).slice(0, 4);

  for (const entry of entries) {
    const key = keyFor(entry.date);
    const current = totals.get(key) ?? { income: 0, expense: 0, net: 0 };
    const incoming = income(entry) + entry.external;
    const outgoing = expenses(entry);
    current.income += incoming;
    current.expense += outgoing;
    current.net += incoming - outgoing;
    totals.set(key, current);
  }

  let buckets: { id: string; label: string }[] = [];
  if (period === 'روزانه') {
    buckets = Array.from({ length: 7 }, (_, index) => {
      const id = shiftDate(today, index - 6);
      return { id, label: toPersianDigits(String(Number(jalaliDate(id).slice(-2)))) };
    });
  } else if (period === 'هفتگی') {
    const current = startOfWeek(today);
    buckets = Array.from({ length: 6 }, (_, index) => {
      const id = shiftDate(current, (index - 5) * 7);
      const [, month, day] = jalaliDate(id).split('/');
      return { id, label: `${toPersianDigits(String(Number(month)))}/${toPersianDigits(String(Number(day)))}` };
    });
  } else if (period === 'ماهانه') {
    const [jy, jm] = jalaliDate(today).split('/').map(Number);
    const current = jy * 12 + jm - 1;
    buckets = Array.from({ length: 6 }, (_, index) => {
      const value = current + index - 5;
      const year = Math.floor(value / 12);
      const month = (value % 12) + 1;
      return { id: `${year}/${pad2(month)}`, label: JALALI_MONTHS[month - 1] };
    });
  } else {
    const year = Number(jalaliDate(today).slice(0, 4));
    buckets = Array.from({ length: 5 }, (_, index) => {
      const id = String(year + index - 4);
      return { id, label: toPersianDigits(id) };
    });
  }

  return buckets.map((bucket) => ({
    id: bucket.id,
    label: bucket.label,
    ...(totals.get(bucket.id) ?? { income: 0, expense: 0, net: 0 }),
  }));
}

export type ReportRange = {
  key: string;
  title: string;
  subtitle: string;
  from: string;
  to: string;
};

function weekRange(iso: string) {
  const start = startOfWeek(iso);
  return {
    from: start,
    to: shiftDate(start, 6),
    subtitle: `${jalaliLabel(start)} تا ${jalaliLabel(shiftDate(start, 6))}`,
  };
}

function monthRange(year: number, month: number) {
  const lastDay = jalaali.jalaaliMonthLength(year, month);
  return {
    from: jalaliToISO(`${year}/${pad2(month)}/01`) ?? '',
    to: jalaliToISO(`${year}/${pad2(month)}/${lastDay}`) ?? '',
  };
}

function yearRange(year: number) {
  return {
    from: jalaliToISO(`${year}/01/01`) ?? '',
    to: jalaliToISO(`${year}/12/${jalaali.jalaaliMonthLength(year, 12)}`) ?? '',
  };
}

/** The same seven ranges offered by the mobile PDF reports. */
export function buildReportRanges(today: string): ReportRange[] {
  const [jy, jm] = jalaliDate(today).split('/').map(Number);
  const prevMonth = jm === 1 ? { year: jy - 1, month: 12 } : { year: jy, month: jm - 1 };
  const thisWeek = weekRange(today);
  const lastWeek = weekRange(shiftDate(startOfWeek(today), -7));
  return [
    { key: 'today', title: 'امروز', subtitle: jalaliLabel(today), from: today, to: today },
    { key: 'thisWeek', title: 'هفته جاری', ...thisWeek },
    { key: 'lastWeek', title: 'هفته قبل', ...lastWeek },
    {
      key: 'thisMonth',
      title: 'ماه جاری',
      subtitle: `${JALALI_MONTHS[jm - 1]} ${toPersianDigits(jy)}`,
      ...monthRange(jy, jm),
    },
    {
      key: 'lastMonth',
      title: 'ماه قبل',
      subtitle: `${JALALI_MONTHS[prevMonth.month - 1]} ${toPersianDigits(prevMonth.year)}`,
      ...monthRange(prevMonth.year, prevMonth.month),
    },
    {
      key: 'thisYear',
      title: 'سال جاری',
      subtitle: `سال ${toPersianDigits(jy)}`,
      ...yearRange(jy),
    },
    {
      key: 'lastYear',
      title: 'سال قبل',
      subtitle: `سال ${toPersianDigits(jy - 1)}`,
      ...yearRange(jy - 1),
    },
  ];
}

export type GroupedEntry = { id: string; label: string; date: string; entry: Entry };

/** Same grouping as the mobile app (day, week, Jalali month, Jalali year). */
export function groupEntries(entries: Entry[], period: Period): GroupedEntry[] {
  const groups = new Map<string, Entry[]>();
  for (const entry of entries) {
    const [jy, jm] = jalaliDate(entry.date).split('/');
    const key =
      period === 'هفتگی'
        ? startOfWeek(entry.date)
        : period === 'ماهانه'
          ? `${jy}/${jm}`
          : `${jy}`;
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }

  return [...groups.entries()]
    .map(([id, list]) => {
      const base: Entry = {
        date: [...list].map((entry) => entry.date).sort()[0],
        installments: list.flatMap((entry) => entry.installments),
        home: list.flatMap((entry) => entry.home),
        shopExpense: list.flatMap((entry) => entry.shopExpense),
        profit: list.flatMap((entry) => entry.profit),
        shopRent: list.reduce((n, entry) => n + entry.shopRent, 0),
        homeRent: list.reduce((n, entry) => n + entry.homeRent, 0),
        gas: list.reduce((n, entry) => n + entry.gas, 0),
        water: list.reduce((n, entry) => n + entry.water, 0),
        electricity: list.reduce((n, entry) => n + entry.electricity, 0),
        external: list.reduce((n, entry) => n + entry.external, 0),
      };
      let label = '';
      if (period === 'هفتگی') {
        label = `${jalaliLabel(id)} تا ${jalaliLabel(shiftDate(id, 6))}`;
      } else if (period === 'ماهانه') {
        const [year, month] = id.split('/');
        label = `${JALALI_MONTHS[Number(month) - 1]} ${toPersianDigits(year)}`;
      } else if (period === 'سالانه') {
        label = `سال ${toPersianDigits(id)}`;
      }
      return { id, label, date: base.date, entry: base };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export type ReportRow = { label: string; income: number; expense: number; net: number };

export function reportTotals(entries: Entry[]): ReportRow {
  const totalIncome = entries.reduce((total, entry) => total + income(entry) + entry.external, 0);
  const totalExpense = entries.reduce((total, entry) => total + expenses(entry), 0);
  return {
    label: 'جمع بازه',
    income: totalIncome,
    expense: totalExpense,
    net: totalIncome - totalExpense,
  };
}

export function shortMoney(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${formatNumber(Math.round(value / 1_000_000_000))} میلیارد`;
  if (abs >= 1_000_000) return `${formatNumber(Math.round(value / 1_000_000))} میلیون`;
  if (abs >= 10_000) return `${formatNumber(Math.round(value / 1_000))} هزار`;
  return formatNumber(value);
}

export { formatNumber, toPersianDigits };
