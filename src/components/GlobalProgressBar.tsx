/**
 * LRgetBD Pro — Global Progress Bar
 * Top-mounted real-time progress indicator during queue extractions.
 */

import React from 'react';
import { QueueProgressEvent } from '../services/queueEngine';
import { toBengaliNumber } from '../utils/bengaliNumerals';

interface GlobalProgressBarProps {
  progress: QueueProgressEvent | null;
  isRunning: boolean;
}

export const GlobalProgressBar: React.FC<GlobalProgressBarProps> = ({ progress, isRunning }) => {
  if (!isRunning && (!progress || progress.percentComplete === 100)) {
    return null;
  }

  const pct = progress?.percentComplete || 0;

  return (
    <div className="w-full bg-[var(--surface-input)] border-b border-[var(--border-subtle)] px-4 py-1.5 flex items-center justify-between text-xs font-bengali">
      <div className="flex items-center gap-2">
        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
        <span className="text-[var(--text-secondary)]">
          ক্যাডাস্ট্রাল কিউ চলমান: {toBengaliNumber(progress?.completedTasks || 0)} / {toBengaliNumber(progress?.totalTasks || 0)} সম্পন্ন ({toBengaliNumber(pct)}%)
        </span>
      </div>

      <div className="w-48 h-2 bg-slate-800 rounded-full overflow-hidden border border-slate-700">
        <div
          className="h-full bg-gradient-to-r from-emerald-400 to-teal-400 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};
