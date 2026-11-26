import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import { LandRecord } from '../types/landRecord';
import { parseAcreValue, toBengaliNumber } from '../utils/bengaliNumerals';

interface LandClassDistributionChartProps {
  records: LandRecord[];
  selectedLandClass: string;
  onSelectLandClass: (landClass: string) => void;
}

type MetricMode = 'count' | 'area';

interface LandClassChartItem {
  landClass: string;
  shortLabel: string;
  count: number;
  totalAcre: number;
  totalShatak: number;
  sharePercent: number;
}

const CHART_PALETTE = [
  '#10b981', // emerald
  '#f59e0b', // amber
  '#0ea5e9', // sky
  '#14b8a6', // teal
  '#eab308', // yellow
  '#6366f1', // indigo
  '#f97316', // orange
  '#ec4899', // pink
];

function CustomLandClassTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: LandClassChartItem }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;

  return (
    <div
      className="px-3.5 py-2.5 rounded-xl border text-xs shadow-xl font-bengali"
      style={{
        backgroundColor: 'var(--surface-card)',
        borderColor: 'var(--border-subtle)',
        color: 'var(--text-primary)',
      }}
    >
      <div className="font-bold text-sm mb-1" style={{ color: 'var(--accent-gold)' }}>
        {item.landClass}
      </div>
      <div className="space-y-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
        <div className="flex items-center justify-between gap-4">
          <span>রেকর্ড সংখ্যা:</span>
          <span className="font-mono-num font-bold" style={{ color: 'var(--text-primary)' }}>
            {toBengaliNumber(item.count)} টি ({toBengaliNumber(item.sharePercent.toFixed(1))}%)
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span>মোট জমি (একর):</span>
          <span className="font-mono-num font-bold" style={{ color: 'var(--accent-emerald)' }}>
            {toBengaliNumber(item.totalAcre.toFixed(4))} একর
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span>শতকে পরিমাণ:</span>
          <span className="font-mono-num font-semibold" style={{ color: 'var(--text-primary)' }}>
            {toBengaliNumber(item.totalShatak.toFixed(2))} শতক
          </span>
        </div>
      </div>
      <div
        className="mt-1.5 pt-1 border-t text-[10px]"
        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
      >
        বারটিতে ক্লিক করলে এই শ্রেণির রেকর্ড ফিল্টার হবে
      </div>
    </div>
  );
}

export const LandClassDistributionChart: React.FC<LandClassDistributionChartProps> = ({
  records,
  selectedLandClass,
  onSelectLandClass,
}) => {
  const [metricMode, setMetricMode] = useState<MetricMode>('count');
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);

  const { chartData, totalRecords, totalAcre } = useMemo(() => {
    const map = new Map<string, { count: number; totalAcre: number }>();
    let grandAcre = 0;

    for (const rec of records) {
      const cls = (rec.landClass || 'অনির্ধারিত').trim() || 'অনির্ধারিত';
      const acre = parseAcreValue(rec.area);
      grandAcre += acre;
      const existing = map.get(cls);
      if (existing) {
        existing.count += 1;
        existing.totalAcre += acre;
      } else {
        map.set(cls, { count: 1, totalAcre: acre });
      }
    }

    const totalCount = records.length || 1;
    const items: LandClassChartItem[] = Array.from(map.entries())
      .map(([landClass, stats]) => ({
        landClass,
        shortLabel: landClass.length > 14 ? `${landClass.slice(0, 13)}…` : landClass,
        count: stats.count,
        totalAcre: Number(stats.totalAcre.toFixed(4)),
        totalShatak: Number((stats.totalAcre * 100).toFixed(2)),
        sharePercent: (stats.count / totalCount) * 100,
      }))
      .sort((a, b) =>
        metricMode === 'count' ? b.count - a.count : b.totalAcre - a.totalAcre
      );

    return {
      chartData: items,
      totalRecords: records.length,
      totalAcre: grandAcre,
    };
  }, [records, metricMode]);

  const topClass = chartData[0];

  return (
    <section
      aria-label="জমির শ্রেণিভিত্তিক পরিসংখ্যান"
      className="surface-3d p-4 sm:p-5 space-y-3.5"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[var(--accent-emerald)] shrink-0" />
            <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)] truncate">
              জমির শ্রেণিভিত্তিক বণ্টন (Land Class Distribution)
            </h2>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-muted)]">
            <span className="font-mono-num">
              শ্রেণি: {toBengaliNumber(chartData.length)} টি
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">
              ফিল্টারকৃত রেকর্ড: {toBengaliNumber(totalRecords)} টি
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">
              মোট পরিমাণ: {toBengaliNumber(totalAcre.toFixed(4))} একর
            </span>
            {topClass && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  প্রধান শ্রেণি:{' '}
                  <strong className="text-[var(--text-secondary)]">{topClass.landClass}</strong> (
                  <span className="font-mono-num">
                    {toBengaliNumber(topClass.sharePercent.toFixed(1))}%
                  </span>
                  )
                </span>
              </>
            )}
          </div>
        </div>

        {/* Interactive Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {selectedLandClass && (
            <button
              type="button"
              onClick={() => onSelectLandClass('')}
              className="px-2.5 py-1.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-[var(--border-gold)] text-xs font-semibold text-[var(--accent-gold)] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              title="শ্রেণি ফিল্টার বাতিল করুন"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>ফিল্টার: {selectedLandClass}</span>
            </button>
          )}

          <div
            role="group"
            aria-label="চার্ট পরিমাপ নির্বাচন"
            className="flex items-center gap-1 p-1 rounded-xl bg-[var(--surface-input)] border border-[var(--border-subtle)] text-xs"
          >
            <button
              type="button"
              onClick={() => setMetricMode('count')}
              className={`px-2.5 py-1 rounded-lg font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                metricMode === 'count'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              রেকর্ড সংখ্যা
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('area')}
              className={`px-2.5 py-1 rounded-lg font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                metricMode === 'area'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              জমির পরিমাণ (একর)
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            className="px-2.5 py-1.5 rounded-xl bg-[var(--surface-input)] hover:bg-emerald-500/10 border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            aria-expanded={!isCollapsed}
          >
            {isCollapsed ? (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>চার্ট দেখুন</span>
              </>
            ) : (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>সংকুচিত করুন</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Chart Viewport */}
      {!isCollapsed && (
        <div className="pt-2 border-t border-[var(--border-subtle)]">
          {chartData.length === 0 ? (
            <div className="h-[190px] flex flex-col items-center justify-center text-center gap-2 text-xs text-[var(--text-muted)]">
              <p>বর্তমান ফিল্টারে প্রদর্শনের জন্য কোনো ভূমি শ্রেণি রেকর্ড পাওয়া যায়নি।</p>
              {selectedLandClass && (
                <button
                  type="button"
                  onClick={() => onSelectLandClass('')}
                  className="px-3 py-1.5 rounded-lg bg-[var(--surface-input)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-accent)] cursor-pointer"
                >
                  শ্রেণি ফিল্টার রিসেট করুন
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
              <div className="lg:col-span-8 h-[220px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartData}
                    margin={{ top: 10, right: 16, left: 4, bottom: 12 }}
                    barCategoryGap="22%"
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="rgba(148, 163, 184, 0.16)"
                    />
                    <XAxis
                      dataKey="shortLabel"
                      tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                      axisLine={{ stroke: 'var(--border-subtle)' }}
                      tickLine={false}
                      interval={0}
                    />
                    <YAxis
                      tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={44}
                      allowDecimals={metricMode === 'area'}
                      tickFormatter={(val: number) =>
                        metricMode === 'area'
                          ? toBengaliNumber(Number(val).toFixed(1))
                          : toBengaliNumber(val)
                      }
                    />
                    <Tooltip
                      content={<CustomLandClassTooltip />}
                      cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                    />
                    <Bar
                      dataKey={metricMode === 'count' ? 'count' : 'totalAcre'}
                      radius={[7, 7, 0, 0]}
                      maxBarSize={54}
                      cursor="pointer"
                      onClick={(data) => {
                        const clickedClass = (data as unknown as LandClassChartItem)?.landClass;
                        if (!clickedClass) return;
                        onSelectLandClass(
                          selectedLandClass === clickedClass ? '' : clickedClass
                        );
                      }}
                    >
                      {chartData.map((entry, idx) => {
                        const isSelected = selectedLandClass === entry.landClass;
                        const isDimmed =
                          Boolean(selectedLandClass) && selectedLandClass !== entry.landClass;
                        const baseColor = CHART_PALETTE[idx % CHART_PALETTE.length];
                        return (
                          <Cell
                            key={entry.landClass}
                            fill={baseColor}
                            fillOpacity={isDimmed ? 0.35 : 0.92}
                            stroke={isSelected ? '#fbbf24' : 'none'}
                            strokeWidth={isSelected ? 2 : 0}
                          />
                        );
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Clean Tabular Breakdown List alongside chart */}
              <div className="lg:col-span-4 max-h-[220px] overflow-y-auto divide-y divide-[var(--border-subtle)] pr-1">
                {chartData.map((item, idx) => {
                  const isActive = selectedLandClass === item.landClass;
                  const swatchColor = CHART_PALETTE[idx % CHART_PALETTE.length];
                  return (
                    <button
                      key={item.landClass}
                      type="button"
                      onClick={() =>
                        onSelectLandClass(isActive ? '' : item.landClass)
                      }
                      className={`w-full py-2 px-2.5 flex items-center justify-between gap-2 text-left text-xs transition-colors rounded-lg cursor-pointer ${
                        isActive
                          ? 'bg-amber-400/15 text-[var(--text-primary)] font-bold'
                          : 'hover:bg-[var(--surface-input)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: swatchColor }}
                        />
                        <span className="truncate text-[var(--text-primary)] font-medium">
                          {item.landClass}
                        </span>
                      </span>
                      <span className="font-mono-num text-[11px] shrink-0 text-right">
                        <span className="font-bold text-[var(--text-primary)]">
                          {toBengaliNumber(item.count)} টি
                        </span>{' '}
                        <span className="text-[var(--text-muted)]">
                          / {toBengaliNumber(item.totalAcre.toFixed(2))} এ.
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
