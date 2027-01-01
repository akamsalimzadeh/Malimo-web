'use client';

import { PERIODS, shortMoney, type Period, type TrendPoint } from '@/lib/analytics';

const SERIES: { key: 'income' | 'expense' | 'net'; label: string; color: string }[] = [
  { key: 'income', label: 'درآمد', color: '#1E63E9' },
  { key: 'expense', label: 'هزینه', color: '#627182' },
  { key: 'net', label: 'سود خالص', color: '#0D47A1' },
];

export default function TrendChart({
  points,
  period,
  onPeriodChange,
  hasEntries,
}: {
  points: TrendPoint[];
  period: Period;
  onPeriodChange: (period: Period) => void;
  hasEntries: boolean;
}) {
  const width = 560;
  const height = 240;
  const left = 78;
  const right = 530;
  const top = 18;
  const bottom = 182;
  const values = points.flatMap((point) => [point.income, point.expense, point.net]);
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const range = max - min || 1;
  const x = (index: number) =>
    points.length < 2 ? (left + right) / 2 : left + ((right - left) * index) / (points.length - 1);
  const y = (value: number) => bottom - ((value - min) / range) * (bottom - top);
  const ticks = Array.from({ length: 4 }, (_, index) => min + ((max - min) * index) / 3);

  return (
    <section className="rounded-2xl border border-navy/10 bg-white p-5 sm:p-6" aria-labelledby="trend-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="trend-title" className="text-base font-black text-navy">روند مالی</h2>
          <p className="mt-1 text-xs text-secondary">مبالغ به تومان</p>
        </div>
        <div className="flex gap-1 rounded-xl bg-primary/5 p-1" role="group" aria-label="بازهٔ نمودار">
          {PERIODS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => onPeriodChange(item)}
              aria-pressed={period === item}
              className={`min-h-9 rounded-lg px-3 text-xs transition-colors ${
                period === item
                  ? 'bg-white font-black text-primary'
                  : 'text-secondary hover:text-navy'
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {hasEntries ? (
        <>
          <div className="mt-5 overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="h-auto w-full min-w-[420px]"
              role="img"
              aria-label={`نمودار روند ${period} برای درآمد، هزینه و سود خالص`}
            >
              {ticks.map((tick, index) => (
                <g key={index}>
                  <line
                    x1={left}
                    x2={right}
                    y1={y(tick)}
                    y2={y(tick)}
                    stroke="#E4EAF3"
                    strokeWidth="1"
                  />
                  <text
                    x={left - 8}
                    y={y(tick) + 4}
                    fill="#627182"
                    fontSize="10"
                    textAnchor="end"
                  >
                    {shortMoney(tick)}
                  </text>
                </g>
              ))}
              {points.map((point, index) => (
                <text
                  key={point.id}
                  x={x(index)}
                  y={bottom + 22}
                  fill="#627182"
                  fontSize="10"
                  textAnchor="middle"
                >
                  {point.label}
                </text>
              ))}
              {SERIES.map((series) => (
                <g key={series.key}>
                  <polyline
                    points={points.map((point, index) => `${x(index)},${y(point[series.key])}`).join(' ')}
                    fill="none"
                    stroke={series.color}
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {points.map((point, index) => (
                    <circle
                      key={`${series.key}-${point.id}`}
                      cx={x(index)}
                      cy={y(point[series.key])}
                      r="3"
                      fill={series.color}
                    />
                  ))}
                </g>
              ))}
            </svg>
          </div>
          <div className="mt-2 flex flex-wrap justify-center gap-6 text-xs text-secondary">
            {SERIES.map((series) => (
              <span key={series.key} className="inline-flex items-center gap-2">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: series.color }}
                  aria-hidden
                />
                {series.label}
              </span>
            ))}
          </div>
        </>
      ) : (
        <p className="mt-6 flex min-h-40 items-center justify-center rounded-xl bg-primary/[0.03] px-6 text-center text-sm leading-7 text-secondary">
          پس از ثبت اطلاعات، روند درآمد و هزینه اینجا نمایش داده می‌شود.
        </p>
      )}
    </section>
  );
}
