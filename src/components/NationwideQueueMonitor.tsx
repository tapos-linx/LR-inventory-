/**
 * LRgetBD Pro — Nationwide Queue Monitor
 * Panoramic breakdown of tasks and verification health across Bangladesh districts.
 */

import React from 'react';
import { QueueTask, VerifiedBlobRecord } from '../types/land';
import { toBengaliNumber } from '../utils/bengaliNumerals';
import { Map as MapIcon, Layers, ShieldCheck, AlertCircle } from 'lucide-react';

interface NationwideQueueMonitorProps {
  tasks: QueueTask[];
  verifiedBlobs: VerifiedBlobRecord[];
}

export const NationwideQueueMonitor: React.FC<NationwideQueueMonitorProps> = ({
  tasks,
  verifiedBlobs,
}) => {
  const districtStats = React.useMemo(() => {
    const map = new Map<string, { totalTasks: number; verified: number; failed: number }>();

    for (const t of tasks) {
      const dist = t.district || 'Other';
      if (!map.has(dist)) {
        map.set(dist, { totalTasks: 0, verified: 0, failed: 0 });
      }
      const entry = map.get(dist)!;
      entry.totalTasks++;
      if (t.status === 'VERIFIED_VALID') entry.verified++;
      if (t.status.startsWith('REJECTED_') || t.status.startsWith('ERROR_')) entry.failed++;
    }

    return Array.from(map.entries());
  }, [tasks]);

  if (tasks.length === 0) return null;

  return (
    <div className="surface-3d p-4 space-y-3 font-bengali">
      <div className="flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
        <div className="flex items-center gap-1.5">
          <MapIcon className="w-4 h-4 text-[var(--accent-emerald)]" />
          <span>সারাদেশীয় ক্যাডাস্ট্রাল পর্যবেক্ষণ ও জেলাভিত্তিক বিস্তার</span>
        </div>
        <span className="text-[var(--text-muted)] font-mono-num">
          জেলা: {toBengaliNumber(districtStats.length)} টি
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 text-xs">
        {districtStats.map(([dist, stats]) => {
          const pct = Math.round((stats.verified / (stats.totalTasks || 1)) * 100);
          return (
            <div
              key={dist}
              className="p-2.5 rounded-xl bg-[var(--surface-input)] border border-[var(--border-subtle)] space-y-1"
            >
              <div className="font-bold text-[var(--text-primary)] truncate capitalize">
                {dist}
              </div>
              <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] font-mono-num">
                <span>{toBengaliNumber(stats.verified)} / {toBengaliNumber(stats.totalTasks)}</span>
                <span className="text-emerald-400 font-bold">{toBengaliNumber(pct)}%</span>
              </div>
              <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-400"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
