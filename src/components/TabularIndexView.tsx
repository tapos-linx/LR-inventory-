/**
 * LRgetBD Pro — Tabular Index View
 * Clean tabular overview of verified cadastral records, SHA-256 hashes,
 * and individual document download links.
 */

import React, { useState } from 'react';
import { Search, FileText, Download, ShieldCheck } from 'lucide-react';
import { VerifiedBlobRecord } from '../types/land';
import { toBengaliNumber } from '../utils/bengaliNumerals';
import { triggerBlobDownload } from '../services/downloadAndZipService';

interface TabularIndexViewProps {
  verifiedBlobs: VerifiedBlobRecord[];
}

export const TabularIndexView: React.FC<TabularIndexViewProps> = ({ verifiedBlobs }) => {
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = verifiedBlobs.filter((b) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      b.fileName.toLowerCase().includes(q) ||
      b.district.toLowerCase().includes(q) ||
      b.upazila.toLowerCase().includes(q) ||
      b.surveyType.toLowerCase().includes(q) ||
      b.sha256Hash.toLowerCase().includes(q)
    );
  });

  return (
    <section className="surface-3d p-4 sm:p-6 space-y-4 font-bengali">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-emerald)]">
            খতিয়ান ও পর্চা মাস্টার ইনডেক্স
          </div>
          <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
            যাচাইকৃত ক্যাডাস্ট্রাল ডকুমেন্টস ({toBengaliNumber(filtered.length)} / {toBengaliNumber(verifiedBlobs.length)} টি)
          </h2>
        </div>

        <div className="relative w-64">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="ফাইল নাম, জেলা বা হ্যাশ খুঁজুন..."
            className="w-full bg-[var(--surface-input)] border border-[var(--border-subtle)] rounded-xl pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none"
          />
        </div>
      </div>

      <div className="border border-[var(--border-subtle)] rounded-xl overflow-hidden bg-[var(--surface-input)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--surface-card)] text-[var(--text-secondary)] border-b border-[var(--border-subtle)]">
              <tr>
                <th className="py-2.5 px-3">ক্রমিক</th>
                <th className="py-2.5 px-3">ফাইল নাম</th>
                <th className="py-2.5 px-3">এলাকা ও জরিপ</th>
                <th className="py-2.5 px-3">সাইজ</th>
                <th className="py-2.5 px-3">SHA-256 চেকসাম</th>
                <th className="py-2.5 px-3">ম্যাজিক বাইটস</th>
                <th className="py-2.5 px-3 text-right">ডাউনলোড</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-[var(--text-muted)]">
                    কোনো নথি পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                filtered.map((b, idx) => (
                  <tr key={b.taskId} className="hover:bg-[var(--surface-card)] transition-colors">
                    <td className="py-2.5 px-3 font-mono-num">{toBengaliNumber(idx + 1)}</td>
                    <td className="py-2.5 px-3 font-bold text-[var(--text-primary)]">
                      <div className="flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="truncate max-w-xs">{b.fileName}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div>{b.upazila}, {b.district}</div>
                      <div className="text-[10px] text-[var(--accent-gold)]">{b.surveyType} জরিপ</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono-num">
                      {toBengaliNumber((b.byteLength / 1024).toFixed(1))} KB
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[10px] text-[var(--text-muted)] truncate max-w-[120px]">
                      {b.sha256Hash}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[10px] text-emerald-400">
                      {b.magicBytesHex}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          const blob = new Blob([b.blobData as ArrayBuffer], { type: b.mimeType });
                          triggerBlobDownload(blob, b.fileName);
                        }}
                        className="px-2.5 py-1 rounded bg-[var(--surface-input)] hover:bg-emerald-500/20 text-xs text-[var(--text-primary)] border border-[var(--border-subtle)] inline-flex items-center gap-1 cursor-pointer"
                        title="এই একক ফাইলটি লোকাল ডিস্কে সংরক্ষণ করুন"
                      >
                        <Download className="w-3 h-3" />
                        <span>সেভ</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
