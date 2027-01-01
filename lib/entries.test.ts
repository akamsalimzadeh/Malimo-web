import { describe, expect, it } from 'vitest';

import {
  expenses,
  hasEntryData,
  income,
  makeEmptyEntry,
  net,
  parseGuestEntries,
  toEntryPayload,
  validateEntry,
  type Entry,
} from './entries';

function sampleEntry(): Entry {
  return {
    date: '2027-01-01',
    installments: [100000, 50000],
    home: [20000],
    shopExpense: [{ amount: 150000, name: 'مواد شوینده', unitPrice: 50000, quantity: 3 }],
    shopRent: 400000,
    homeRent: 300000,
    gas: 10000,
    water: 5000,
    electricity: 15000,
    profit: [
      {
        amount: 900000,
        customerFamily: 'رضایی',
        included: true,
        products: [{ name: 'برنج', quantity: 2, unitPrice: 450000 }],
      },
      {
        amount: 300000,
        customerFamily: 'کریمی',
        included: false,
        products: [{ name: 'روغن', quantity: 1, unitPrice: 300000 }],
      },
    ],
    external: 25000,
  };
}

describe('entry calculations', () => {
  it('matches the mobile formulas', () => {
    const entry = sampleEntry();
    expect(expenses(entry)).toBe(100000 + 50000 + 20000 + 150000 + 400000 + 300000 + 10000 + 5000 + 15000);
    expect(income(entry)).toBe(900000);
    expect(net(entry)).toBe(25000 + 900000 - expenses(entry));
    expect(hasEntryData(entry)).toBe(true);
    expect(hasEntryData(makeEmptyEntry('2027-01-01'))).toBe(false);
  });
});

describe('validateEntry', () => {
  it('accepts a valid entry', () => {
    expect(validateEntry(sampleEntry())).toBeNull();
  });

  it('rejects negative, float and unsafe amounts', () => {
    const negative = { ...sampleEntry(), gas: -1 };
    expect(validateEntry(negative)).toContain('گاز');
    const float = { ...sampleEntry(), water: 10.5 };
    expect(validateEntry(float)).toContain('آب');
    const unsafe = { ...sampleEntry(), external: 9007199254740992 };
    expect(validateEntry(unsafe)).toContain('خارج');
  });

  it('rejects an invalid date', () => {
    expect(validateEntry({ ...sampleEntry(), date: '2027-02-30' })).toContain('تاریخ');
    expect(validateEntry({ ...sampleEntry(), date: '01/01/2027' })).toContain('تاریخ');
  });

  it('rejects invalid product amounts and long names', () => {
    const entry = sampleEntry();
    entry.profit[0].products[0].unitPrice = 1.2;
    expect(validateEntry(entry)).toContain('محصول');
    const longName = sampleEntry();
    longName.shopExpense[0].name = 'x'.repeat(201);
    expect(validateEntry(longName)).toContain('نام خرج');
  });
});

describe('toEntryPayload', () => {
  it('produces the camelCase RPC shape and recomputes totals', () => {
    const entry = sampleEntry();
    entry.shopExpense[0].amount = 999; // stale amount must not be trusted
    const payload = toEntryPayload(entry);
    expect(payload.shopExpense[0]).toEqual({
      amount: 150000,
      name: 'مواد شوینده',
      unitPrice: 50000,
      quantity: 3,
    });
    expect(payload.profit[0].amount).toBe(900000);
    expect(payload.shopRent).toBe(400000);
    expect('date' in payload).toBe(false);
  });
});

describe('parseGuestEntries', () => {
  it('parses guest records and rejects duplicates and malformed values', () => {
    const entry = sampleEntry();
    expect(parseGuestEntries([entry])).toEqual([entry]);
    expect(() => parseGuestEntries([entry, entry])).toThrow();
    expect(() => parseGuestEntries([{ ...entry, external: -5 }])).toThrow();
    expect(() => parseGuestEntries('not-an-array')).toThrow();
  });
});
