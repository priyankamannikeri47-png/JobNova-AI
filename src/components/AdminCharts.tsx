import React from 'react';

export interface TrendPoint {
  date: string;
  count: number;
}

export interface HorizontalBarItem {
  label: string;
  value: number;
  sublabel?: string;
}

export function BarTrendChart({
  data,
  colorClass = 'fill-blue-600 dark:fill-blue-500',
  emptyText = 'No activity recorded in this window.',
  ariaLabel = 'Activity trend chart',
}: {
  data: TrendPoint[];
  colorClass?: string;
  emptyText?: string;
  ariaLabel?: string;
}) {
  if (!data.length) {
    return (
      <div className="flex h-44 items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        {emptyText}
      </div>
    );
  }

  const maxVal = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((sum, d) => sum + d.count, 0);
  const width = 560;
  const height = 160;
  const padLeft = 28;
  const padRight = 8;
  const padTop = 12;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const step = plotW / data.length;
  const barW = Math.max(6, Math.min(28, step * 0.64));

  const labelInterval = data.length > 16 ? 5 : data.length > 10 ? 3 : 2;

  const rawTicks = maxVal === 1 ? [0, 1] : [0, Math.round(maxVal / 2), maxVal];
  const yTicks = Array.from(new Set(rawTicks)).sort((a, b) => a - b);

  return (
    <div className="w-full">
      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={ariaLabel}
          className="h-44 w-full overflow-visible"
        >
          {yTicks.map((val) => {
            const tick = val / maxVal;
            const y = padTop + plotH - tick * plotH;
            return (
              <g key={val}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  className="stroke-slate-200 dark:stroke-slate-800"
                  strokeDasharray={val === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 6}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-400 font-mono text-[10px] dark:fill-slate-500"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {data.map((d, idx) => {
            const barH = d.count > 0 ? Math.max(4, (d.count / maxVal) * plotH) : 2;
            const x = padLeft + idx * step + (step - barW) / 2;
            const y = padTop + plotH - barH;
            const isLast = idx === data.length - 1;
            const nearLast = data.length - 1 - idx < Math.max(2, labelInterval - 1);
            const showLabel = isLast || (idx % labelInterval === 0 && !nearLast);
            const shortDate = d.date.slice(5);
            return (
              <g key={d.date}>
                <title>{`${d.date}: ${d.count}`}</title>
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={barH}
                  rx={3}
                  className={
                    d.count > 0
                      ? colorClass
                      : 'fill-slate-200 dark:fill-slate-800'
                  }
                />
                {showLabel && (
                  <text
                    x={x + barW / 2}
                    y={height - 6}
                    textAnchor="middle"
                    className="fill-slate-400 font-mono text-[10px] dark:fill-slate-500"
                  >
                    {shortDate}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      {total === 0 && (
        <p className="mt-1 text-center text-xs text-slate-400 dark:text-slate-500">
          {emptyText}
        </p>
      )}
    </div>
  );
}

export function HorizontalBarChart({
  items,
  emptyText = 'No data available yet.',
}: {
  items: HorizontalBarItem[];
  emptyText?: string;
}) {
  if (!items.length) {
    return (
      <div className="flex h-36 items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        {emptyText}
      </div>
    );
  }
  const maxVal = Math.max(1, ...items.map((i) => i.value));

  return (
    <div className="flex flex-col gap-3">
      {items.map((item) => {
        const pct = item.value > 0 ? Math.max(3, Math.round((item.value / maxVal) * 100)) : 0;
        return (
          <div key={item.label} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                {item.label}
              </span>
              <span className="shrink-0 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                {item.value.toLocaleString()}
                {item.sublabel ? ` · ${item.sublabel}` : ''}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-300 dark:bg-blue-500"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function RatingDistributionChart({
  distribution,
}: {
  distribution: Array<{ rating: number; count: number }>;
}) {
  const maxVal = Math.max(1, ...distribution.map((d) => d.count));
  const ordered = [...distribution].sort((a, b) => b.rating - a.rating);
  return (
    <div className="flex flex-col gap-2">
      {ordered.map((d) => {
        const pct = d.count > 0 ? Math.max(4, Math.round((d.count / maxVal) * 100)) : 0;
        return (
          <div key={d.rating} className="flex items-center gap-2.5 text-xs">
            <span className="w-8 shrink-0 font-mono font-semibold tabular-nums text-slate-600 dark:text-slate-300">
              {d.rating}★
            </span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-amber-500 dark:bg-amber-400"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="w-8 shrink-0 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {d.count}
            </span>
          </div>
        );
      })}
    </div>
  );
}
