/**
 * LRgetBD Pro — Virtualized Queue Console View
 * High-performance cadastral task inspection table powered by @tanstack/react-virtual
 * capable of handling 5,000+ items without DOM lag.
 */

import React, { useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  Play,
  Square,
  RotateCcw,
  Download,
  Trash2,
  Search,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import { QueueTask, TaskStatus } from '../types/land';
import { toBengaliNumber } from '../utils/bengaliNumerals';

interface QueueConsoleViewProps {
  tasks: QueueTask[];
  isQueueRunning: boolean;
  onStartQueue: () => void;
  onStopQueue: () => void;
  onRetryFailed: () => void;
  onClearAll: () => void;
  onBundleZip: () => void;
  isBundlingZip: boolean;
  zipProgressText: string | null;
  onRunSingleTask?: (task: QueueTask) => void;
}

export const QueueConsoleView: React.FC<QueueConsoleViewProps> = ({
  tasks,
  isQueueRunning,
  onStartQueue,
  onStopQueue,
  onRetryFailed,
  onClearAll,
  onBundleZip,
  isBundlingZip,
  zipProgressText,
  onRunSingleTask,
}) => {
  const [searchFilter, setSearchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (searchFilter.trim()) {
        const q = searchFilter.toLowerCase();
        return (
          t.mouzaName.toLowerCase().includes(q) ||
          t.upazila.toLowerCase().includes(q) ||
          t.district.toLowerCase().includes(q) ||
          t.jlNo.includes(q) ||
          t.surveyType.toLowerCase().includes(q) ||
          t.endpointType.toLowerCase().includes(q) ||
          t.id.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [tasks, searchFilter, statusFilter]);

  const parentRef = useRef<HTMLDivElement>(null);

  const virtualizer = useVirtualizer({
    count: filteredTasks.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 52,
    overscan: 12,
  });

  const virtualItems = virtualizer.getVirtualItems();

  const statusSummary = useMemo(() => {
    const verified = tasks.filter((t) => t.status === 'VERIFIED_VALID').length;
    const failed = tasks.filter(
      (t) => t.status.startsWith('REJECTED_') || t.status.startsWith('ERROR_')
    ).length;
    const queued = tasks.filter((t) => t.status === 'QUEUED' || t.status === 'IDLE').length;
    const inFlight = tasks.filter((t) => t.status === 'FETCHING' || t.status === 'VERIFYING').length;
    return { verified, failed, queued, inFlight };
  }, [tasks]);

  return (
    <section className="surface-3d p-4 sm:p-5 space-y-4 font-bengali">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-emerald)]">
            উচ্চ-ক্ষমতাসম্পন্ন কিউ ইঞ্জিন
          </div>
          <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
            ক্যাডাস্ট্রাল টাস্ক কনসোল ({toBengaliNumber(filteredTasks.length)} / {toBengaliNumber(tasks.length)} টি টাস্ক)
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isQueueRunning ? (
            <button
              type="button"
              onClick={onStartQueue}
              disabled={tasks.length === 0}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>কিউ চালু করুন</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStopQueue}
              className="px-3.5 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white font-bold text-xs flex items-center gap-1.5 shadow cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>থামুন (Pause)</span>
            </button>
          )}

          <button
            type="button"
            onClick={onRetryFailed}
            disabled={statusSummary.failed === 0}
            className="px-3 py-2 rounded-xl bg-[var(--surface-input)] hover:bg-amber-500/10 border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            title="ব্যর্থ ও রিজেক্টেড টাস্ক পুনরায় চেষ্টা করুন"
          >
            <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
            <span>ব্যর্থ পুনরায় চেষ্টা ({toBengaliNumber(statusSummary.failed)})</span>
          </button>

          <button
            type="button"
            onClick={onBundleZip}
            disabled={isBundlingZip || statusSummary.verified === 0}
            className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow cursor-pointer disabled:opacity-40"
            title="যাচাইকৃত মূল ক্যাডাস্ট্রাল ফাইল ও ১৭ কলাম বিশিষ্ট অডিট ম্যানিফেস্ট ZIP ডাউনলোড"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isBundlingZip ? zipProgressText || 'প্যাকিং...' : `ফরেনসিক ZIP (${toBengaliNumber(statusSummary.verified)})`}</span>
          </button>

          <button
            type="button"
            onClick={onClearAll}
            disabled={tasks.length === 0 || isQueueRunning}
            className="p-2 rounded-xl bg-[var(--surface-input)] hover:bg-rose-500/15 border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-rose-400 disabled:opacity-30 cursor-pointer"
            title="সম্পূর্ণ কিউ মুছে ফেলুন"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Filter & Metric Strip */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        <div className="md:col-span-5 relative">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder="মৌজা, জেএল, উপজেলা, জেলা বা জরিপ খুঁজুন..."
            className="w-full bg-[var(--surface-input)] border border-[var(--border-subtle)] rounded-xl pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-accent)]"
          />
        </div>

        <div className="md:col-span-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full bg-[var(--surface-input)] border border-[var(--border-subtle)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none"
          >
            <option value="ALL">সকল স্ট্যাটাস ({toBengaliNumber(tasks.length)})</option>
            <option value="VERIFIED_VALID">যাচাইকৃত বৈধ PDF ({toBengaliNumber(statusSummary.verified)})</option>
            <option value="QUEUED">অপেক্ষমাণ কিউ ({toBengaliNumber(statusSummary.queued)})</option>
            <option value="FETCHING">ডাউনলোড হচ্ছে ({toBengaliNumber(statusSummary.inFlight)})</option>
            <option value="REJECTED_TRUNCATED">রিজেক্ট: অসম্পূর্ণ (&lt;1024B)</option>
            <option value="REJECTED_HTML_MASQUERADE">রিজেক্ট: HTML মাস্কারেড</option>
            <option value="ERROR_NETWORK">নেটওয়ার্ক বা CORS ত্রুটি</option>
          </select>
        </div>

        <div className="md:col-span-4 flex items-center justify-end gap-3 text-xs text-[var(--text-secondary)]">
          <span className="flex items-center gap-1 text-emerald-400 font-bold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{toBengaliNumber(statusSummary.verified)} বৈধ</span>
          </span>
          <span className="flex items-center gap-1 text-amber-400 font-semibold">
            <Clock className="w-3.5 h-3.5" />
            <span>{toBengaliNumber(statusSummary.queued)} অপেক্ষমাণ</span>
          </span>
          <span className="flex items-center gap-1 text-rose-400 font-semibold">
            <XCircle className="w-3.5 h-3.5" />
            <span>{toBengaliNumber(statusSummary.failed)} ব্যর্থ</span>
          </span>
        </div>
      </div>

      {/* Virtualized Table Viewport */}
      <div className="border border-[var(--border-subtle)] rounded-xl overflow-hidden bg-[var(--surface-input)]">
        <div className="grid grid-cols-12 gap-2 px-3 py-2.5 bg-[var(--surface-card)] text-[11px] font-bold text-[var(--text-secondary)] border-b border-[var(--border-subtle)]">
          <div className="col-span-3">মৌজা ও জেএল</div>
          <div className="col-span-2">জরিপ ও এন্ডপয়েন্ট</div>
          <div className="col-span-2">ট্রান্সপোর্ট ও সাইজ</div>
          <div className="col-span-3">স্ট্যাটাস ও ডায়াগনস্টিকস</div>
          <div className="col-span-2 text-right">কার্যক্রম</div>
        </div>

        <div
          ref={parentRef}
          className="h-[480px] overflow-y-auto relative divide-y divide-[var(--border-subtle)]"
        >
          {filteredTasks.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
              <Layers className="w-8 h-8 opacity-40" />
              <span>কোনো টাস্ক পাওয়া যায়নি। উপরে এক্সট্রাক্টর থেকে নতুন টাস্ক যোগ করুন।</span>
            </div>
          ) : (
            <div
              style={{
                height: `${virtualizer.getTotalSize()}px`,
                width: '100%',
                position: 'relative',
              }}
            >
              {virtualItems.map((virtualRow) => {
                const task = filteredTasks[virtualRow.index];
                return (
                  <div
                    key={task.id}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: `${virtualRow.size}px`,
                      transform: `translateY(${virtualRow.start}px)`,
                    }}
                    className="grid grid-cols-12 gap-2 px-3 items-center text-xs hover:bg-[var(--surface-card)] transition-colors"
                  >
                    <div className="col-span-3 truncate">
                      <div className="font-bold text-[var(--text-primary)]">
                        {task.mouzaName} (JL {task.jlNo})
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] truncate">
                        {task.upazila}, {task.district}
                      </div>
                    </div>

                    <div className="col-span-2 truncate">
                      <span className="font-semibold text-[var(--accent-gold)]">
                        {task.surveyType}
                      </span>
                      <div className="text-[10px] text-[var(--text-muted)] truncate">
                        {task.endpointType}
                      </div>
                    </div>

                    <div className="col-span-2 truncate font-mono-num text-[11px]">
                      <div>{task.payloadByteLength ? `${toBengaliNumber((task.payloadByteLength / 1024).toFixed(1))} KB` : '—'}</div>
                      <div className="text-[9px] text-[var(--text-muted)] truncate">
                        {task.transportModeSucceeded || task.transportModeAttempted || 'None'}
                      </div>
                    </div>

                    <div className="col-span-3 truncate">
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          task.status === 'VERIFIED_VALID'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : task.status === 'FETCHING'
                            ? 'bg-sky-500/20 text-sky-300 animate-pulse'
                            : task.status.startsWith('REJECTED_') || task.status.startsWith('ERROR_')
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {task.status === 'VERIFIED_VALID' && <ShieldCheck className="w-2.5 h-2.5" />}
                        {task.status}
                      </span>
                      {task.diagnosticReason && (
                        <div className="text-[9px] text-[var(--text-muted)] truncate mt-0.5">
                          {task.diagnosticReason}
                        </div>
                      )}
                    </div>

                    <div className="col-span-2 text-right">
                      {onRunSingleTask && task.status !== 'FETCHING' && (
                        <button
                          type="button"
                          onClick={() => onRunSingleTask(task)}
                          className="px-2 py-1 rounded bg-[var(--surface-input)] hover:bg-emerald-500/20 text-[10px] font-semibold text-[var(--text-primary)] border border-[var(--border-subtle)] cursor-pointer"
                        >
                          রান
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
