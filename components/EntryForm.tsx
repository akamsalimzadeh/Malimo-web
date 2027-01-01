'use client';

import { useEffect, useState, type FormEvent } from 'react';

import { jalaliDate, jalaliToISO, toPersianDigits } from '@/lib/analytics';
import { formatNumber, parseAmountInput } from '@/lib/digits';
import {
  expenses,
  hasEntryData,
  income,
  makeEmptyEntry,
  net,
  validateEntry,
  type CloudEntry,
  type Entry,
  type ProfitItem,
  type ProfitProduct,
  type ShopExpenseItem,
} from '@/lib/entries';

function cloneEntry(entry: Entry): Entry {
  return {
    ...entry,
    installments: [...entry.installments],
    home: [...entry.home],
    shopExpense: entry.shopExpense.map((item) => ({ ...item })),
    profit: entry.profit.map((item) => ({
      ...item,
      products: item.products.map((product) => ({ ...product })),
    })),
  };
}

const amountText = (value: number) => (value ? formatNumber(value) : '');

const inputClass =
  'w-full rounded-xl border border-navy/15 bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-secondary/50 focus:border-primary focus:outline-none';
const numberInputClass = `${inputClass} tnum text-right`;

function productTotal(products: ProfitProduct[]): number {
  return products.reduce((total, product) => total + product.unitPrice * product.quantity, 0);
}

export default function EntryForm({
  initialDate,
  entries,
  busy,
  disabled,
  saveError,
  onClose,
  onSave,
  onBaseChange,
}: {
  initialDate: string;
  entries: CloudEntry[];
  busy: boolean;
  disabled: boolean;
  saveError: string | null;
  onClose: () => void;
  onSave: (entry: Entry) => Promise<boolean>;
  onBaseChange: (date: string, version: number | null) => void;
}) {
  const initialSaved = entries.find((item) => item.date === initialDate);
  const [draft, setDraft] = useState<Entry>(() =>
    initialSaved ? cloneEntry(initialSaved) : makeEmptyEntry(initialDate),
  );
  const [dateText, setDateText] = useState(() => jalaliDate(initialDate));
  const [localError, setLocalError] = useState<string | null>(null);
  const [dateTouched, setDateTouched] = useState(false);
  const editing = Boolean(entries.find((item) => item.date === draft.date));

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  function handleDateChange(value: string) {
    setDateText(value);
    setDateTouched(true);
    const iso = jalaliToISO(value);
    if (!iso) return;
    const existing = entries.find((item) => item.date === iso);
    setDraft(existing ? cloneEntry(existing) : makeEmptyEntry(iso));
    onBaseChange(iso, existing ? existing.version : null);
    setLocalError(null);
  }

  function updateShopExpense(index: number, changes: Partial<ShopExpenseItem>) {
    setDraft((current) => ({
      ...current,
      shopExpense: current.shopExpense.map((item, i) => {
        if (i !== index) return item;
        const next = { ...item, ...changes };
        next.amount = next.unitPrice * next.quantity;
        return next;
      }),
    }));
  }

  function updateProfit(index: number, changes: Partial<ProfitItem>) {
    setDraft((current) => ({
      ...current,
      profit: current.profit.map((item, i) => {
        if (i !== index) return item;
        const next = { ...item, ...changes };
        next.amount = productTotal(next.products);
        return next;
      }),
    }));
  }

  function updateProduct(itemIndex: number, productIndex: number, changes: Partial<ProfitProduct>) {
    setDraft((current) => ({
      ...current,
      profit: current.profit.map((item, i) => {
        if (i !== itemIndex) return item;
        const products = item.products.map((product, pi) =>
          pi === productIndex ? { ...product, ...changes } : product,
        );
        return { ...item, products, amount: productTotal(products) };
      }),
    }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const iso = jalaliToISO(dateText);
    if (!iso) {
      setLocalError('تاریخ شمسی را به شکل سال/ماه/روز وارد کنید. مثال: ۱۴۰۵/۱۰/۱۱');
      return;
    }
    const next: Entry = { ...draft, date: iso };
    if (!hasEntryData(next)) {
      setLocalError('برای ذخیره، حداقل یک مبلغ یا عنوان وارد کنید.');
      return;
    }
    const validation = validateEntry(next);
    if (validation) {
      setLocalError(validation);
      return;
    }
    setLocalError(null);
    await onSave(next);
  }

  const totalIncome = income(draft);
  const totalExpenses = expenses(draft);
  const totalNet = net(draft);
  const errorText = localError ?? saveError;
  const dateInvalid = dateTouched && !jalaliToISO(dateText);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-navy/60 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="entry-form-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[94vh] w-full max-w-2xl flex-col rounded-t-2xl bg-white sm:rounded-2xl">
        <header className="flex items-center justify-between gap-4 border-b border-navy/10 px-5 py-4 sm:px-7">
          <h2 id="entry-form-title" className="text-lg font-black text-navy">
            {editing ? 'ویرایش اطلاعات روز' : 'ثبت اطلاعات روز'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/5 text-xl text-navy hover:bg-primary/10"
            aria-label="بستن فرم"
          >
            ×
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
          <div className="min-h-0 flex-1 space-y-7 overflow-y-auto px-5 py-5 sm:px-7">
            <div>
              <label htmlFor="entry-date" className="block text-sm font-bold text-navy">
                تاریخ شمسی
              </label>
              <input
                id="entry-date"
                value={dateText}
                onChange={(event) => handleDateChange(event.target.value)}
                dir="ltr"
                inputMode="numeric"
                placeholder="۱۴۰۵/۱۰/۱۱"
                className={`${inputClass} mt-2 text-left`}
                aria-invalid={dateInvalid}
                aria-describedby="entry-date-hint"
              />
              <p id="entry-date-hint" className="mt-2 text-xs text-secondary">
                {dateInvalid
                  ? 'تاریخ معتبر نیست. قالب: سال/ماه/روز شمسی'
                  : 'اگر این روز قبلاً ثبت شده باشد، اطلاعات آن برای ویرایش بارگذاری می‌شود.'}
              </p>
            </div>

            {(['installments', 'home'] as const).map((key) => {
              const label = key === 'installments' ? 'اقساط' : 'خرج منزل';
              return (
                <fieldset key={key}>
                  <legend className="text-sm font-bold text-navy">{label}</legend>
                  <div className="mt-2 space-y-2">
                    {draft[key].map((value, index) => (
                      <div key={index} className="flex items-center gap-2">
                        <span className="w-6 text-center text-xs text-secondary" aria-hidden>
                          {toPersianDigits(index + 1)}
                        </span>
                        <input
                          value={amountText(value)}
                          onChange={(event) => {
                            const parsed = parseAmountInput(event.target.value);
                            setDraft((current) => ({
                              ...current,
                              [key]: current[key].map((item, i) => (i === index ? parsed : item)),
                            }));
                          }}
                          inputMode="numeric"
                          placeholder="مبلغ به تومان"
                          aria-label={`${label} ${index + 1}`}
                          className={numberInputClass}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((current) => ({
                              ...current,
                              [key]: current[key].filter((_, i) => i !== index),
                            }))
                          }
                          aria-label={`حذف ${label} ${index + 1}`}
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-navy/10 text-secondary hover:border-primary hover:text-primary"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((current) => ({ ...current, [key]: [...current[key], 0] }))
                    }
                    className="mt-3 inline-flex min-h-10 items-center rounded-xl bg-primary/5 px-4 text-xs font-bold text-primary hover:bg-primary/10"
                  >
                    ＋ افزودن {key === 'installments' ? 'قسط' : 'خرج'}
                  </button>
                </fieldset>
              );
            })}

            <fieldset>
              <legend className="text-sm font-bold text-navy">خرج کسب‌وکار</legend>
              <div className="mt-2 space-y-3">
                {draft.shopExpense.map((item, index) => (
                  <div key={index} className="rounded-xl border border-navy/10 bg-primary/[0.03] p-4">
                    <div className="flex items-start gap-2">
                      <span className="mt-2.5 w-5 text-center text-xs text-secondary" aria-hidden>
                        {toPersianDigits(index + 1)}
                      </span>
                      <div className="grid flex-1 gap-3 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                          <label
                            htmlFor={`shop-expense-name-${index}`}
                            className="mb-1.5 block text-xs font-bold text-secondary"
                          >
                            نام خرج
                          </label>
                          <input
                            id={`shop-expense-name-${index}`}
                            value={item.name}
                            maxLength={200}
                            onChange={(event) =>
                              updateShopExpense(index, { name: event.target.value })
                            }
                            placeholder="مثلاً مواد شوینده"
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`shop-expense-qty-${index}`}
                            className="mb-1.5 block text-xs font-bold text-secondary"
                          >
                            تعداد اقلام
                          </label>
                          <input
                            id={`shop-expense-qty-${index}`}
                            value={amountText(item.quantity)}
                            onChange={(event) =>
                              updateShopExpense(index, {
                                quantity: parseAmountInput(event.target.value),
                              })
                            }
                            inputMode="numeric"
                            className={numberInputClass}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`shop-expense-price-${index}`}
                            className="mb-1.5 block text-xs font-bold text-secondary"
                          >
                            قیمت یک قلم (تومان)
                          </label>
                          <input
                            id={`shop-expense-price-${index}`}
                            value={amountText(item.unitPrice)}
                            onChange={(event) =>
                              updateShopExpense(index, {
                                unitPrice: parseAmountInput(event.target.value),
                              })
                            }
                            inputMode="numeric"
                            className={numberInputClass}
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((current) => ({
                            ...current,
                            shopExpense: current.shopExpense.filter((_, i) => i !== index),
                          }))
                        }
                        aria-label={`حذف خرج کسب‌وکار ${index + 1}`}
                        className="mt-6 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-navy/10 text-secondary hover:border-primary hover:text-primary"
                      >
                        ×
                      </button>
                    </div>
                    <p className="mt-3 border-t border-primary/10 pt-3 text-xs text-secondary">
                      مجموع قیمت:{' '}
                      <strong className="tnum text-navy">{formatNumber(item.amount)} تومان</strong>
                    </p>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  setDraft((current) => ({
                    ...current,
                    shopExpense: [
                      ...current.shopExpense,
                      { amount: 0, name: '', unitPrice: 0, quantity: 1 },
                    ],
                  }))
                }
                className="mt-3 inline-flex min-h-10 items-center rounded-xl bg-primary/5 px-4 text-xs font-bold text-primary hover:bg-primary/10"
              >
                ＋ افزودن خرج
              </button>
            </fieldset>

            <fieldset>
              <legend className="text-sm font-bold text-navy">کرایه‌ها، قبوض و پول خارج از منبع درآمد</legend>
              <div className="mt-2 grid gap-4 sm:grid-cols-2">
                {(
                  [
                    ['shopRent', 'کرایه کسب‌وکار'],
                    ['homeRent', 'کرایه منزل'],
                    ['gas', 'قبض گاز کسب‌وکار'],
                    ['water', 'قبض آب کسب‌وکار'],
                    ['electricity', 'قبض برق کسب‌وکار'],
                    ['external', 'پول خارج از منبع درآمد'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key}>
                    <label
                      htmlFor={`entry-${key}`}
                      className="mb-1.5 block text-xs font-bold text-secondary"
                    >
                      {label}
                    </label>
                    <input
                      id={`entry-${key}`}
                      value={amountText(draft[key])}
                      onChange={(event) => {
                        const parsed = parseAmountInput(event.target.value);
                        setDraft((current) => ({ ...current, [key]: parsed }));
                      }}
                      inputMode="numeric"
                      placeholder="مبلغ به تومان"
                      className={numberInputClass}
                    />
                  </div>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="text-sm font-bold text-navy">سود کسب‌وکار (هر مشتری)</legend>
              <div className="mt-2 space-y-3">
                {draft.profit.map((item, index) => (
                  <div key={index} className="rounded-xl border border-navy/10 bg-primary/[0.03] p-4">
                    <div className="flex items-start gap-2">
                      <span className="mt-2.5 w-5 text-center text-xs text-secondary" aria-hidden>
                        {toPersianDigits(index + 1)}
                      </span>
                      <div className="flex-1">
                        <label
                          htmlFor={`profit-customer-${index}`}
                          className="mb-1.5 block text-xs font-bold text-secondary"
                        >
                          فامیلی مشتری
                        </label>
                        <input
                          id={`profit-customer-${index}`}
                          value={item.customerFamily}
                          maxLength={200}
                          onChange={(event) =>
                            updateProfit(index, { customerFamily: event.target.value })
                          }
                          placeholder="نام یا فامیلی مشتری"
                          className={inputClass}
                        />
                        <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-primary/5 px-3 py-2 text-xs font-bold text-navy">
                          <input
                            type="checkbox"
                            checked={item.included}
                            onChange={(event) =>
                              updateProfit(index, { included: event.target.checked })
                            }
                            className="h-4 w-4 accent-[#1E63E9]"
                          />
                          {item.included ? 'در محاسبه می‌آید' : 'خارج از محاسبه'}
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((current) => ({
                            ...current,
                            profit: current.profit.filter((_, i) => i !== index),
                          }))
                        }
                        aria-label={`حذف مشتری ${index + 1}`}
                        className="mt-6 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-navy/10 text-secondary hover:border-primary hover:text-primary"
                      >
                        ×
                      </button>
                    </div>

                    <p className="mt-4 text-xs font-bold text-secondary">محصولات خریداری‌شده</p>
                    <div className="mt-2 space-y-2">
                      {item.products.map((product, productIndex) => (
                        <div
                          key={productIndex}
                          className="rounded-xl border border-navy/10 bg-white p-3"
                        >
                          <div className="grid gap-2 sm:grid-cols-[1.4fr_0.6fr_1fr_auto]">
                            <div>
                              <label
                                htmlFor={`product-name-${index}-${productIndex}`}
                                className="sr-only"
                              >
                                اسم محصول
                              </label>
                              <input
                                id={`product-name-${index}-${productIndex}`}
                                value={product.name}
                                maxLength={200}
                                onChange={(event) =>
                                  updateProduct(index, productIndex, { name: event.target.value })
                                }
                                placeholder="اسم محصول"
                                className={inputClass}
                              />
                            </div>
                            <div>
                              <label
                                htmlFor={`product-qty-${index}-${productIndex}`}
                                className="sr-only"
                              >
                                تعداد
                              </label>
                              <input
                                id={`product-qty-${index}-${productIndex}`}
                                value={amountText(product.quantity)}
                                onChange={(event) =>
                                  updateProduct(index, productIndex, {
                                    quantity: parseAmountInput(event.target.value),
                                  })
                                }
                                inputMode="numeric"
                                placeholder="تعداد"
                                className={numberInputClass}
                              />
                            </div>
                            <div>
                              <label
                                htmlFor={`product-price-${index}-${productIndex}`}
                                className="sr-only"
                              >
                                قیمت یک قلم
                              </label>
                              <input
                                id={`product-price-${index}-${productIndex}`}
                                value={amountText(product.unitPrice)}
                                onChange={(event) =>
                                  updateProduct(index, productIndex, {
                                    unitPrice: parseAmountInput(event.target.value),
                                  })
                                }
                                inputMode="numeric"
                                placeholder="قیمت هر قلم"
                                className={numberInputClass}
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setDraft((current) => ({
                                  ...current,
                                  profit: current.profit.map((entryItem, i) => {
                                    if (i !== index) return entryItem;
                                    const products = entryItem.products.filter(
                                      (_, pi) => pi !== productIndex,
                                    );
                                    return { ...entryItem, products, amount: productTotal(products) };
                                  }),
                                }));
                              }}
                              aria-label={`حذف محصول ${productIndex + 1}`}
                              className="flex h-10 w-10 items-center justify-center rounded-xl border border-navy/10 text-secondary hover:border-primary hover:text-primary"
                            >
                              ×
                            </button>
                          </div>
                          <p className="mt-2 text-xs text-secondary">
                            قیمت کل:{' '}
                            <strong className="tnum text-navy">
                              {formatNumber(product.unitPrice * product.quantity)} تومان
                            </strong>
                          </p>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((current) => ({
                          ...current,
                          profit: current.profit.map((entryItem, i) =>
                            i === index
                              ? {
                                  ...entryItem,
                                  products: [
                                    ...entryItem.products,
                                    { name: '', quantity: 1, unitPrice: 0 },
                                  ],
                                }
                              : entryItem,
                          ),
                        }))
                      }
                      className="mt-2 inline-flex min-h-9 items-center rounded-lg bg-white px-3 text-xs font-bold text-primary hover:bg-primary/5"
                    >
                      ＋ افزودن محصول
                    </button>
                    <p className="mt-3 border-t border-primary/10 pt-3 text-xs text-secondary">
                      قیمت نهایی مشتری:{' '}
                      <strong className="tnum text-navy">
                        {formatNumber(productTotal(item.products))} تومان
                      </strong>
                    </p>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  setDraft((current) => ({
                    ...current,
                    profit: [
                      ...current.profit,
                      {
                        amount: 0,
                        customerFamily: '',
                        included: true,
                        products: [{ name: '', quantity: 1, unitPrice: 0 }],
                      },
                    ],
                  }))
                }
                className="mt-3 inline-flex min-h-10 items-center rounded-xl bg-primary/5 px-4 text-xs font-bold text-primary hover:bg-primary/10"
              >
                ＋ افزودن مشتری
              </button>
            </fieldset>

            <div className="rounded-xl bg-navy p-5 text-white">
              <p className="text-xs text-white/60">خلاصهٔ محاسبه‌شده</p>
              <dl className="mt-3 space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-white/75">مجموع سود کسب‌وکار</dt>
                  <dd className="tnum font-bold">{formatNumber(totalIncome)} تومان</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-white/75">مجموع خرج کل</dt>
                  <dd className="tnum font-bold">{formatNumber(totalExpenses)} تومان</dd>
                </div>
                <div className="flex items-center justify-between gap-4 border-t border-white/15 pt-3">
                  <dt className="font-black">سود خالص کل</dt>
                  <dd className="tnum rounded-lg bg-primary px-3 py-1 font-black">
                    {formatNumber(totalNet)} تومان
                  </dd>
                </div>
              </dl>
            </div>

            {errorText && (
              <p
                role="alert"
                className="rounded-xl border border-navy/20 bg-primary/5 p-4 text-sm leading-7 text-navy"
              >
                {errorText}
              </p>
            )}
          </div>

          <footer className="flex items-center justify-between gap-3 border-t border-navy/10 px-5 py-4 sm:px-7">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 rounded-xl px-4 text-sm font-bold text-secondary hover:bg-navy/5"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={busy || disabled}
              className="min-h-11 rounded-xl bg-primary px-6 text-sm font-bold text-white transition-colors hover:bg-deep disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? 'در حال ذخیره…' : 'ذخیره در فضای ابری'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
