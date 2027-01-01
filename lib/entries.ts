/**
 * Shared Malimo data contract (version 1).
 * Mirrors malimo-app/src/entries.ts and the mobile Entry model.
 * Money values are non-negative integer tomans (never floats).
 */

export type ShopExpenseItem = {
  amount: number;
  name: string;
  unitPrice: number;
  quantity: number;
};

export type ProfitProduct = {
  name: string;
  quantity: number;
  unitPrice: number;
};

export type ProfitItem = {
  amount: number;
  customerFamily: string;
  included: boolean;
  products: ProfitProduct[];
};

export type Entry = {
  date: string;
  installments: number[];
  home: number[];
  shopExpense: ShopExpenseItem[];
  shopRent: number;
  homeRent: number;
  gas: number;
  water: number;
  electricity: number;
  profit: ProfitItem[];
  external: number;
};

export type CloudEntry = Entry & {
  id: string;
  version: number;
  updatedAt: string;
};

export type EntryPayload = Omit<Entry, 'date'>;

export const MAX_SAFE_AMOUNT = 9007199254740991;
export const MAX_ITEMS = 1000;

export const ENTRY_SELECT = `
  id, entry_date, version, updated_at, shop_rent, home_rent, gas, water, electricity, external_amount,
  entry_installments(position, amount),
  entry_home_expenses(position, amount),
  shop_expense_items(position, name, unit_price, quantity, amount),
  profit_items(position, customer_family, included, profit_products(position, name, quantity, unit_price))
`.trim();

export type EntryRow = {
  id: string;
  entry_date: string;
  version: number;
  updated_at: string;
  shop_rent: number;
  home_rent: number;
  gas: number;
  water: number;
  electricity: number;
  external_amount: number;
  entry_installments: { position: number; amount: number }[] | null;
  entry_home_expenses: { position: number; amount: number }[] | null;
  shop_expense_items: {
    position: number;
    name: string;
    unit_price: number;
    quantity: number;
    amount: number;
  }[] | null;
  profit_items: {
    position: number;
    customer_family: string;
    included: boolean;
    profit_products: {
      position: number;
      name: string;
      quantity: number;
      unit_price: number;
    }[] | null;
  }[] | null;
};

function byPosition<T extends { position: number }>(rows: T[] | null | undefined): T[] {
  return [...(rows ?? [])].sort((a, b) => a.position - b.position);
}

export function mapRowToCloudEntry(row: EntryRow): CloudEntry {
  const profit = byPosition(row.profit_items).map((item) => {
    const products = byPosition(item.profit_products).map((product) => ({
      name: product.name,
      quantity: Number(product.quantity),
      unitPrice: Number(product.unit_price),
    }));
    const amount = products.reduce((sum, product) => sum + product.unitPrice * product.quantity, 0);
    return {
      amount,
      customerFamily: item.customer_family,
      included: item.included,
      products,
    };
  });

  return {
    id: row.id,
    date: row.entry_date,
    version: row.version,
    updatedAt: row.updated_at,
    installments: byPosition(row.entry_installments).map((item) => Number(item.amount)),
    home: byPosition(row.entry_home_expenses).map((item) => Number(item.amount)),
    shopExpense: byPosition(row.shop_expense_items).map((item) => ({
      amount: Number(item.amount),
      name: item.name,
      unitPrice: Number(item.unit_price),
      quantity: Number(item.quantity),
    })),
    shopRent: Number(row.shop_rent),
    homeRent: Number(row.home_rent),
    gas: Number(row.gas),
    water: Number(row.water),
    electricity: Number(row.electricity),
    profit,
    external: Number(row.external_amount),
  };
}

export function makeEmptyEntry(date: string): Entry {
  return {
    date,
    installments: [],
    home: [],
    shopExpense: [],
    shopRent: 0,
    homeRent: 0,
    gas: 0,
    water: 0,
    electricity: 0,
    profit: [],
    external: 0,
  };
}

export function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

export function expenses(entry: Entry): number {
  return (
    sum(entry.installments) +
    sum(entry.home) +
    sum(entry.shopExpense.map((item) => item.amount)) +
    entry.shopRent +
    entry.homeRent +
    entry.gas +
    entry.water +
    entry.electricity
  );
}

export function income(entry: Entry): number {
  return sum(entry.profit.filter((item) => item.included).map((item) => item.amount));
}

export function net(entry: Entry): number {
  return entry.external + income(entry) - expenses(entry);
}

export function hasEntryData(entry: Entry): boolean {
  return (
    entry.installments.some((value) => value > 0) ||
    entry.home.some((value) => value > 0) ||
    entry.shopExpense.some(
      (item) => item.amount > 0 || item.unitPrice > 0 || item.name.trim().length > 0,
    ) ||
    entry.shopRent > 0 ||
    entry.homeRent > 0 ||
    entry.gas > 0 ||
    entry.water > 0 ||
    entry.electricity > 0 ||
    entry.profit.some(
      (item) =>
        item.amount > 0 ||
        item.customerFamily.trim().length > 0 ||
        item.products.some(
          (product) => product.unitPrice > 0 || product.name.trim().length > 0,
        ),
    ) ||
    entry.external > 0
  );
}

function isAmount(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= MAX_SAFE_AMOUNT
  );
}

function isName(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 200;
}

function isDateString(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (year < 1900 || year > 2500) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() + 1 === month &&
    date.getUTCDate() === day
  );
}

/** Validate an entry and return a Persian error message, or null when valid. */
export function validateEntry(entry: Entry): string | null {
  if (!isDateString(entry.date)) return 'تاریخ نامعتبر است.';
  const scalars: [string, unknown][] = [
    ['کرایه کسب و کار', entry.shopRent],
    ['کرایه منزل', entry.homeRent],
    ['قبض گاز', entry.gas],
    ['قبض آب', entry.water],
    ['قبض برق', entry.electricity],
    ['پول خارج از منبع درآمد', entry.external],
  ];
  for (const [label, value] of scalars) {
    if (!isAmount(value)) return `مبلغ «${label}» باید عدد صحیح و نامنفی به تومان باشد.`;
  }
  for (const list of [entry.installments, entry.home]) {
    if (!Array.isArray(list) || list.length > MAX_ITEMS) return 'تعداد موارد بیش از حد مجاز است.';
    if (!list.every(isAmount)) return 'مبلغ‌ها باید عدد صحیح و نامنفی به تومان باشند.';
  }
  if (!Array.isArray(entry.shopExpense) || entry.shopExpense.length > MAX_ITEMS) {
    return 'تعداد خرج‌های کسب و کار بیش از حد مجاز است.';
  }
  for (const item of entry.shopExpense) {
    if (!isName(item.name)) return 'نام خرج حداکثر ۲۰۰ نویسه است.';
    if (!isAmount(item.unitPrice) || !isAmount(item.quantity)) {
      return 'قیمت و تعداد باید عدد صحیح و نامنفی باشند.';
    }
    if (item.unitPrice * item.quantity > MAX_SAFE_AMOUNT) return 'مبلغ خرج بیش از حد مجاز است.';
  }
  if (!Array.isArray(entry.profit) || entry.profit.length > MAX_ITEMS) {
    return 'تعداد مشتری‌ها بیش از حد مجاز است.';
  }
  for (const item of entry.profit) {
    if (!isName(item.customerFamily)) return 'نام مشتری حداکثر ۲۰۰ نویسه است.';
    if (typeof item.included !== 'boolean') return 'وضعیت محاسبه مشتری نامعتبر است.';
    if (!Array.isArray(item.products) || item.products.length > MAX_ITEMS) {
      return 'تعداد محصولات بیش از حد مجاز است.';
    }
    let total = 0;
    for (const product of item.products) {
      if (!isName(product.name)) return 'نام محصول حداکثر ۲۰۰ نویسه است.';
      if (!isAmount(product.unitPrice) || !isAmount(product.quantity)) {
        return 'قیمت و تعداد محصول باید عدد صحیح و نامنفی باشند.';
      }
      total += product.unitPrice * product.quantity;
      if (total > MAX_SAFE_AMOUNT) return 'مبلغ سود بیش از حد مجاز است.';
    }
  }
  return null;
}

/** Build the RPC payload (camelCase keys expected by public.save_entry). */
export function toEntryPayload(entry: Entry): EntryPayload {
  return {
    installments: entry.installments,
    home: entry.home,
    shopExpense: entry.shopExpense.map((item) => ({
      amount: item.unitPrice * item.quantity,
      name: item.name,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
    })),
    shopRent: entry.shopRent,
    homeRent: entry.homeRent,
    gas: entry.gas,
    water: entry.water,
    electricity: entry.electricity,
    profit: entry.profit.map((item) => ({
      amount: item.products.reduce(
        (total, product) => total + product.unitPrice * product.quantity,
        0,
      ),
      customerFamily: item.customerFamily,
      included: item.included,
      products: item.products,
    })),
    external: entry.external,
  };
}

export function isVersionConflict(message?: string): boolean {
  return Boolean(message && message.toLowerCase().includes('version_conflict'));
}

export function sortEntries(entries: CloudEntry[]): CloudEntry[] {
  return [...entries].sort((a, b) => b.date.localeCompare(a.date));
}

/** Parse a stored guest record list (same rules as the mobile app). */
export function parseGuestEntries(raw: unknown): Entry[] {
  if (!Array.isArray(raw) || raw.length > 50000) throw new Error('invalid entries');
  const seen = new Set<string>();
  return raw.map((value) => {
    if (!value || typeof value !== 'object') throw new Error('invalid entry');
    const entry = value as Record<string, unknown>;
    if (!isDateString(entry.date)) throw new Error('invalid date');
    if (seen.has(entry.date)) throw new Error('invalid date');
    seen.add(entry.date);

    const amount = (key: string): number => {
      const item = entry[key];
      if (!isAmount(item)) throw new Error('invalid amount');
      return item;
    };
    const amounts = (key: string): number[] => {
      const list = entry[key];
      if (!Array.isArray(list) || list.length > MAX_ITEMS) throw new Error('invalid amounts');
      return list.map((item) => {
        if (!isAmount(item)) throw new Error('invalid amount');
        return item;
      });
    };

    const shopExpense = ((): ShopExpenseItem[] => {
      const list = entry.shopExpense;
      if (!Array.isArray(list) || list.length > MAX_ITEMS) throw new Error('invalid amounts');
      return list.map((item): ShopExpenseItem => {
        if (!item || typeof item !== 'object') throw new Error('invalid amount item');
        const record = item as Record<string, unknown>;
        if (!isName(record.name)) throw new Error('invalid expense name');
        if (!isAmount(record.unitPrice) || !isAmount(record.quantity)) {
          throw new Error('invalid amount');
        }
        const total = record.unitPrice * record.quantity;
        if (total > MAX_SAFE_AMOUNT) throw new Error('invalid amount');
        return { amount: total, name: record.name, unitPrice: record.unitPrice, quantity: record.quantity };
      });
    })();

    const profit = ((): ProfitItem[] => {
      const list = entry.profit;
      if (!Array.isArray(list) || list.length > MAX_ITEMS) throw new Error('invalid amounts');
      return list.map((item): ProfitItem => {
        if (!item || typeof item !== 'object') throw new Error('invalid profit item');
        const record = item as Record<string, unknown>;
        if (!isName(record.customerFamily) || typeof record.included !== 'boolean') {
          throw new Error('invalid profit item');
        }
        if (!Array.isArray(record.products) || record.products.length > MAX_ITEMS) {
          throw new Error('invalid amounts');
        }
        const products = record.products.map((product): ProfitProduct => {
          if (!product || typeof product !== 'object') throw new Error('invalid product item');
          const p = product as Record<string, unknown>;
          if (!isName(p.name) || !isAmount(p.unitPrice) || !isAmount(p.quantity)) {
            throw new Error('invalid product item');
          }
          return { name: p.name, unitPrice: p.unitPrice, quantity: p.quantity };
        });
        const total = products.reduce((n, p) => n + p.unitPrice * p.quantity, 0);
        if (total > MAX_SAFE_AMOUNT) throw new Error('invalid amount');
        return { amount: total, customerFamily: record.customerFamily, included: record.included, products };
      });
    })();

    return {
      date: entry.date,
      installments: amounts('installments'),
      home: amounts('home'),
      shopExpense,
      shopRent: amount('shopRent'),
      homeRent: amount('homeRent'),
      gas: amount('gas'),
      water: amount('water'),
      electricity: amount('electricity'),
      profit,
      external: amount('external'),
    };
  });
}
