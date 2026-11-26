/**
 * LRgetBD Pro — Integrity Health View
 * Real-time monitoring of 5-layer transport latency, CORS restrictions,
 * cohort statistical anomaly deviations, and anti-hallucination verification metrics.
 */

import React from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Activity,
  Server,
  Cpu,
  Wifi,
  FileCheck2,
  RefreshCw,
} from 'lucide-react';
import { PortalHealth, ProxyConfig, QueueTask, VerifiedBlobRecord } from '../types/land';
import { toBengaliNumber } from '../utils/bengaliNumerals';

interface IntegrityHealthViewProps {
  portalHealth: PortalHealth;
  isCheckingHealth: boolean;
  onRefreshHealth: () => void;
  proxyConfig: ProxyConfig;
  onUpdateProxyConfig: (config: ProxyConfig) => void;
  tasks: QueueTask[];
  verifiedBlobs: VerifiedBlobRecord[];
}

export const IntegrityHealthView: React.FC<IntegrityHealthViewProps> = ({
  portalHealth,
  isCheckingHealth,
  onRefreshHealth,
  proxyConfig,
  onUpdateProxyConfig,
  tasks,
  verifiedBlobs,
}) => {
  const suspiciousTasks = tasks.filter(
    (t) => t.cohortBaselineDeviationPct !== undefined && t.cohortBaselineDeviationPct < -35
  );

  const totalBytes = verifiedBlobs.reduce((sum, b) => sum + b.byteLength, 0);

  return (
    <section className="surface-3d p-4 sm:p-6 space-y-6 font-bengali">
      {/* Top Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-emerald)]">
            সিস্টেম অখণ্ডতা ও নিরাপত্তা মনিটর
          </div>
          <h2 className="text-base sm:text-xl font-bold text-[var(--text-primary)]">
            ট্রান্সপোর্ট অখণ্ডতা ও অ্যান্টি-হ্যালিউসিনেশন গেট (Health Status)
          </h2>
        </div>

        <button
          type="button"
          onClick={onRefreshHealth}
          disabled={isCheckingHealth}
          className="px-3.5 py-1.5 rounded-xl bg-[var(--surface-input)] hover:bg-emerald-500/10 border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[var(--accent-gold)] ${isCheckingHealth ? 'animate-spin' : ''}`} />
          <span>পোর্টাল যাচাই করুন</span>
        </button>
      </div>

      {/* Grid of Health Indicators */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[var(--surface-input)] border border-[var(--border-subtle)] p-4 rounded-xl space-y-1">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>ePorcha পোর্টাল স্ট্যাটাস</span>
            <Wifi className={`w-4 h-4 ${portalHealth.isOnline ? 'text-emerald-400' : 'text-rose-400'}`} />
          </div>
          <div className="text-base font-bold text-[var(--text-primary)]">
            {portalHealth.isOnline ? 'অনলাইন (Reachability Verified)' : 'সংযোগ বিচ্ছিন্ন / রেস্ট্রিক্টেড'}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)] font-mono-num">
            লেটেন্সি: {toBengaliNumber(portalHealth.latencyMs)} ms
          </div>
        </div>

        <div className="bg-[var(--surface-input)] border border-[var(--border-subtle)] p-4 rounded-xl space-y-1">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>সক্রিয় ট্রান্সপোর্ট লেয়ার</span>
            <Server className="w-4 h-4 text-[var(--accent-gold)]" />
          </div>
          <div className="text-sm font-bold text-[var(--accent-gold)] truncate">
            {proxyConfig.activeMode}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)]">
            CORS বাধা: {portalHealth.corsRestricted ? 'সক্রিয় (Relay প্রয়োজন)' : 'মুক্ত (Native HTTP)'}
          </div>
        </div>

        <div className="bg-[var(--surface-input)] border border-[var(--border-subtle)] p-4 rounded-xl space-y-1">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>যাচাইকৃত মূল ক্যাডাস্ট্রাল ফাইল</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-base font-bold text-emerald-400 font-mono-num">
            {toBengaliNumber(verifiedBlobs.length)} টি (১০০% খাঁটি)
          </div>
          <div className="text-[11px] text-[var(--text-secondary)] font-mono-num">
            আয়তন: {toBengaliNumber((totalBytes / (1024 * 1024)).toFixed(2))} MB
          </div>
        </div>

        <div className="bg-[var(--surface-input)] border border-[var(--border-subtle)] p-4 rounded-xl space-y-1">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>কোহোর্ট বিচ্যুতি অ্যালার্ট</span>
            {suspiciousTasks.length > 0 ? (
              <ShieldAlert className="w-4 h-4 text-amber-400" />
            ) : (
              <Activity className="w-4 h-4 text-emerald-400" />
            )}
          </div>
          <div className={`text-base font-bold font-mono-num ${suspiciousTasks.length > 0 ? 'text-amber-400' : 'text-[var(--text-primary)]'}`}>
            {toBengaliNumber(suspiciousTasks.length)} টি অসঙ্গতি
          </div>
          <div className="text-[11px] text-[var(--text-secondary)]">
            থ্রোটলিং বা ট্রাঙ্কেটেড ফাইল ঝুঁকি
          </div>
        </div>
      </div>

      {/* 5-Layer Transport Switcher */}
      <div className="surface-3d-subtle p-4 space-y-3">
        <h3 className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-2">
          <Cpu className="w-4 h-4 text-[var(--accent-gold)]" />
          <span>৫-স্তরবিশিষ্ট ট্রান্সপোর্ট কনফিগারেশন (5-Layer Fallback Control)</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block text-[var(--text-secondary)] mb-1">সক্রিয় প্রাথমিক ট্রান্সপোর্ট</label>
            <select
              value={proxyConfig.activeMode}
              onChange={(e) => onUpdateProxyConfig({ ...proxyConfig, activeMode: e.target.value as any })}
              className="w-full bg-[var(--surface-input)] border border-[var(--border-subtle)] rounded-lg p-2 text-[var(--text-primary)]"
            >
              <option value="SERVER_EXPRESS_RELAY">১. Express Server Relay (/api/eporcha-proxy)</option>
              <option value="CAPACITOR_NATIVE_HTTP">২. Android Native CapacitorHttp (CORS-Free)</option>
              <option value="CLOUDFLARE_WORKER">৩. Cloudflare Worker Proxy</option>
              <option value="TERMUX_LOCAL_PROXY">৪. Termux Local Proxy (127.0.0.1:8787)</option>
              <option value="SCRAPFLY_RESIDENTIAL">৫. Scrapfly Residential Gateway</option>
            </select>
          </div>

          <div>
            <label className="block text-[var(--text-secondary)] mb-1">কনকারেন্সি সীমা (১-৬ টাস্ক)</label>
            <input
              type="number"
              min="1"
              max="6"
              value={proxyConfig.concurrencyLimit}
              onChange={(e) => onUpdateProxyConfig({ ...proxyConfig, concurrencyLimit: parseInt(e.target.value, 10) || 3 })}
              className="w-full bg-[var(--surface-input)] border border-[var(--border-subtle)] rounded-lg p-2 text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label className="block text-[var(--text-secondary)] mb-1">অনুরোধ বিলম্ব (Rate Limit ms)</label>
            <input
              type="number"
              step="100"
              min="0"
              value={proxyConfig.rateLimitDelayMs}
              onChange={(e) => onUpdateProxyConfig({ ...proxyConfig, rateLimitDelayMs: parseInt(e.target.value, 10) || 500 })}
              className="w-full bg-[var(--surface-input)] border border-[var(--border-subtle)] rounded-lg p-2 text-[var(--text-primary)]"
            />
          </div>
        </div>
      </div>
    </section>
  );
};
