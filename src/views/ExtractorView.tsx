/**
 * LRgetBD Pro — Cadastral Extractor View
 * Cascading selectors (District -> Upazila -> Mouzas), Survey selector,
 * Endpoint toggles, and secure Custom Mouza registration with integer JL format validation (SEC-002).
 */

import React, { useState } from 'react';
import {
  PlusCircle,
  Layers,
  CheckSquare,
  Square,
  Building2,
  MapPin,
  FileCheck2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import {
  BASELINE_MOUZAS,
  DISTRICTS,
  generateTasksForMouzasAndEndpoints,
  UPAZILAS,
  validateCustomMouza,
} from '../data/geoHierarchy';
import { CustomMouza, EndpointType, MouzaNode, QueueTask, SurveyType } from '../types/land';
import { toBengaliNumber } from '../utils/bengaliNumerals';
import { saveCustomMouza, saveQueueTasks } from '../services/storageService';

interface ExtractorViewProps {
  onTasksGenerated: (tasks: QueueTask[]) => void;
  customMouzas: CustomMouza[];
  onCustomMouzaAdded: (mouza: CustomMouza) => void;
}

const ALL_SURVEYS: SurveyType[] = ['CS', 'SA', 'RS', 'BRS', 'BS'];

const ALL_ENDPOINTS: { id: EndpointType; label: string; desc: string }[] = [
  { id: 'PORCHA_DOWNLOAD', label: 'খতিয়ান ও পর্চা ডাউনলোড (.pdf)', desc: 'মূল অফিসিয়াল স্ক্যান ও ডিজিটাল প্রিন্ট কপি' },
  { id: 'KHATIAN_SEARCH', label: 'খতিয়ান ইনডেক্স কোয়েরি (.json)', desc: 'মালিকানা ও দাগ সংক্রান্ত মেটাডেটা তালিকা' },
  { id: 'MOUZA_MAP', label: 'মৌজা নকশা শিট (.pdf)', desc: '১ম শিট ক্যাডাস্ট্রাল বাউন্ডারি ও প্লট ম্যাপ' },
  { id: 'PLOT_MAP', label: 'দাগভিক্তিক ভেক্টর নকশা', desc: 'প্লট বাউন্ডারি ডায়াগ্রাম' },
  { id: 'MUTATION_CASE', label: 'নামজারি ও মিসকেস রেকর্ড', desc: 'মিউটেশন খতিয়ান কেস রেকর্ড' },
];

export const ExtractorView: React.FC<ExtractorViewProps> = ({
  onTasksGenerated,
  customMouzas,
  onCustomMouzaAdded,
}) => {
  const [selectedDistrictId, setSelectedDistrictId] = useState<string>('brahmanbaria');
  const [selectedUpazilaId, setSelectedUpazilaId] = useState<string>('nabinagar');
  const [selectedMouzaIds, setSelectedMouzaIds] = useState<Set<string>>(
    new Set(['mouza-goali-84'])
  );
  const [selectedSurveys, setSelectedSurveys] = useState<Set<SurveyType>>(
    new Set(['CS', 'SA', 'RS', 'BS'])
  );
  const [selectedEndpoints, setSelectedEndpoints] = useState<Set<EndpointType>>(
    new Set(['PORCHA_DOWNLOAD', 'MOUZA_MAP'])
  );

  // Custom Mouza Modal / Inline state
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customJlNo, setCustomJlNo] = useState('');
  const [customNameBn, setCustomNameBn] = useState('');
  const [customNameEn, setCustomNameEn] = useState('');
  const [customFormError, setCustomFormError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const availableUpazilas = UPAZILAS.filter((u) => u.districtId === selectedDistrictId);

  // Combine baseline and custom mouzas for active upazila
  const activeMouzas: MouzaNode[] = React.useMemo(() => {
    const base = BASELINE_MOUZAS.filter(
      (m) => m.districtId === selectedDistrictId && m.upazilaId === selectedUpazilaId
    );
    const customNodes: MouzaNode[] = customMouzas
      .filter((c) => c.districtId === selectedDistrictId && c.upazilaId === selectedUpazilaId)
      .map((c) => ({
        id: c.id,
        nameBn: c.nameBn,
        nameEn: c.nameEn,
        jlNo: c.jlNo,
        upazilaId: c.upazilaId,
        districtId: c.districtId,
        divisionId: 'chittagong',
        supportedSurveys: ['CS', 'SA', 'RS', 'BRS', 'BS'],
      }));
    return [...base, ...customNodes];
  }, [selectedDistrictId, selectedUpazilaId, customMouzas]);

  const toggleSurvey = (s: SurveyType) => {
    const next = new Set(selectedSurveys);
    if (next.has(s)) next.delete(s);
    else next.add(s);
    setSelectedSurveys(next);
  };

  const toggleEndpoint = (e: EndpointType) => {
    const next = new Set(selectedEndpoints);
    if (next.has(e)) next.delete(e);
    else next.add(e);
    setSelectedEndpoints(next);
  };

  const toggleMouza = (id: string) => {
    const next = new Set(selectedMouzaIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedMouzaIds(next);
  };

  const handleSelectAllMouzas = () => {
    if (selectedMouzaIds.size === activeMouzas.length) {
      setSelectedMouzaIds(new Set());
    } else {
      setSelectedMouzaIds(new Set(activeMouzas.map((m) => m.id)));
    }
  };

  // SEC-002: Hardened custom Mouza creation with integer JL check and name sanitization
  const handleAddCustomMouza = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomFormError(null);

    const validation = validateCustomMouza(
      customJlNo,
      customNameBn,
      customNameEn,
      selectedUpazilaId,
      activeMouzas
    );

    if (!validation.isValid) {
      setCustomFormError(validation.errorMessage || 'Invalid input.');
      return;
    }

    const newCustomMouza: CustomMouza = {
      id: `custom-mouza-${selectedUpazilaId}-${validation.sanitizedJlNo}`,
      districtId: selectedDistrictId,
      upazilaId: selectedUpazilaId,
      jlNo: validation.sanitizedJlNo!,
      nameBn: validation.sanitizedNameBn!,
      nameEn: validation.sanitizedNameEn!,
      createdAtIso: new Date().toISOString(),
    };

    await saveCustomMouza(newCustomMouza);
    onCustomMouzaAdded(newCustomMouza);

    setSelectedMouzaIds((prev) => new Set([...prev, newCustomMouza.id]));
    setCustomJlNo('');
    setCustomNameBn('');
    setCustomNameEn('');
    setShowCustomModal(false);

    setSuccessNotice(`মৌজা "${newCustomMouza.nameBn}" (JL ${newCustomMouza.jlNo}) সফলভাবে যুক্ত হয়েছে!`);
    setTimeout(() => setSuccessNotice(null), 5000);
  };

  const handleGenerateTasks = async () => {
    const targetMouzas = activeMouzas.filter((m) => selectedMouzaIds.has(m.id));
    if (targetMouzas.length === 0 || selectedSurveys.size === 0 || selectedEndpoints.size === 0) {
      return;
    }

    const newTasks = generateTasksForMouzasAndEndpoints(
      targetMouzas,
      Array.from(selectedSurveys),
      Array.from(selectedEndpoints)
    );

    await saveQueueTasks(newTasks);
    onTasksGenerated(newTasks);

    setSuccessNotice(`সফলভাবে ${toBengaliNumber(newTasks.length)} টি ক্যাডাস্ট্রাল টাস্ক কিউতে যুক্ত হয়েছে!`);
    setTimeout(() => setSuccessNotice(null), 5000);
  };

  const estimatedTaskCount = selectedMouzaIds.size * selectedSurveys.size * selectedEndpoints.size;

  return (
    <section className="surface-3d p-4 sm:p-6 space-y-6 font-bengali">
      {successNotice && (
        <div className="surface-3d-subtle px-4 py-2.5 flex items-center gap-2 text-xs sm:text-sm font-semibold text-emerald-400 border-emerald-500/30">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successNotice}</span>
        </div>
      )}

      {/* Cascading Geo Selectors */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1 flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-[var(--accent-gold)]" />
            <span>জেলা নির্বাচন (District)</span>
          </label>
          <select
            value={selectedDistrictId}
            onChange={(e) => {
              setSelectedDistrictId(e.target.value);
              const upz = UPAZILAS.find((u) => u.districtId === e.target.value);
              if (upz) setSelectedUpazilaId(upz.id);
            }}
            className="w-full bg-[var(--surface-input)] border border-[var(--border-subtle)] rounded-xl px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none"
          >
            {DISTRICTS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nameBn} ({d.nameEn})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[var(--accent-emerald)]" />
            <span>উপজেলা নির্বাচন (Upazila)</span>
          </label>
          <select
            value={selectedUpazilaId}
            onChange={(e) => setSelectedUpazilaId(e.target.value)}
            className="w-full bg-[var(--surface-input)] border border-[var(--border-subtle)] rounded-xl px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none"
          >
            {availableUpazilas.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nameBn} ({u.nameEn})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Mouza Selection Grid */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[var(--accent-gold)]" />
            <span>মৌজা তালিকা ({toBengaliNumber(activeMouzas.length)} টি)</span>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSelectAllMouzas}
              className="text-[11px] text-[var(--accent-gold)] hover:underline cursor-pointer"
            >
              {selectedMouzaIds.size === activeMouzas.length ? 'সব বাতিল' : 'সব নির্বাচন'}
            </button>
            <button
              type="button"
              onClick={() => setShowCustomModal(true)}
              className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] font-bold text-emerald-300 flex items-center gap-1 cursor-pointer"
            >
              <PlusCircle className="w-3 h-3" />
              <span>কাস্টম মৌজা যোগ</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
          {activeMouzas.map((m) => {
            const isSelected = selectedMouzaIds.has(m.id);
            return (
              <div
                key={m.id}
                onClick={() => toggleMouza(m.id)}
                className={`p-3 rounded-xl border text-xs cursor-pointer transition-all flex items-center justify-between ${
                  isSelected
                    ? 'bg-amber-400/15 border-amber-400 text-[var(--text-primary)]'
                    : 'bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-accent)]'
                }`}
              >
                <div>
                  <div className="font-bold text-[var(--text-primary)]">
                    {m.nameBn} (JL {m.jlNo})
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">{m.nameEn}</div>
                </div>
                {isSelected ? (
                  <CheckSquare className="w-4 h-4 text-[var(--accent-gold)]" />
                ) : (
                  <Square className="w-4 h-4 text-[var(--text-muted)]" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Survey & Endpoint Selection */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-[var(--border-subtle)]">
        <div>
          <span className="block text-xs font-bold text-[var(--text-primary)] mb-2">
            জরিপের ধরণ (Cadastral Surveys)
          </span>
          <div className="flex flex-wrap gap-2">
            {ALL_SURVEYS.map((s) => {
              const active = selectedSurveys.has(s);
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => toggleSurvey(s)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                    active
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                      : 'bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {s} জরিপ
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="block text-xs font-bold text-[var(--text-primary)] mb-2">
            লক্ষ্য এন্ডপয়েন্ট ও ডকুমেন্ট ধরণ
          </span>
          <div className="space-y-1.5">
            {ALL_ENDPOINTS.map((ep) => {
              const active = selectedEndpoints.has(ep.id);
              return (
                <div
                  key={ep.id}
                  onClick={() => toggleEndpoint(ep.id)}
                  className={`p-2 rounded-xl border text-xs cursor-pointer flex items-center justify-between ${
                    active
                      ? 'bg-amber-400/15 border-amber-400 text-[var(--text-primary)]'
                      : 'bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  <div>
                    <div className="font-semibold">{ep.label}</div>
                    <div className="text-[10px] text-[var(--text-muted)]">{ep.desc}</div>
                  </div>
                  {active ? (
                    <CheckSquare className="w-4 h-4 text-[var(--accent-gold)]" />
                  ) : (
                    <Square className="w-4 h-4 text-[var(--text-muted)]" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Submit / Task Generation Bar */}
      <div className="flex items-center justify-between pt-4 border-t border-[var(--border-subtle)]">
        <div className="text-xs text-[var(--text-secondary)]">
          প্রাক্কলিত টাস্ক সংখ্যা:{' '}
          <span className="font-bold text-[var(--accent-gold)] font-mono-num text-sm">
            {toBengaliNumber(estimatedTaskCount)} টি
          </span>
        </div>
        <button
          type="button"
          onClick={handleGenerateTasks}
          disabled={estimatedTaskCount === 0}
          className="btn-3d px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow disabled:opacity-40 cursor-pointer"
        >
          <FileCheck2 className="w-4 h-4" />
          <span>টাস্ক কিউতে পাঠান ({toBengaliNumber(estimatedTaskCount)})</span>
        </button>
      </div>

      {/* Custom Mouza Modal with SEC-002 Sanitization */}
      {showCustomModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleAddCustomMouza}
            className="surface-3d max-w-md w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                নতুন কাস্টম মৌজা নিবন্ধন (SEC-002 Validated)
              </h3>
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="text-xs text-[var(--text-muted)] hover:text-white"
              >
                ✕
              </button>
            </div>

            {customFormError && (
              <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{customFormError}</span>
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[var(--text-secondary)] mb-1">
                  জে.এল. নম্বর (JL Number: ১ হতে ৯৯৯৯ এর মধ্যে পূর্ণসংখ্যা) *
                </label>
                <input
                  type="number"
                  min="1"
                  max="9999"
                  required
                  value={customJlNo}
                  onChange={(e) => setCustomJlNo(e.target.value)}
                  placeholder="যেমন: ৮৪ বা ১২৫"
                  className="w-full bg-[var(--surface-input)] border border-[var(--border-subtle)] rounded-lg p-2 text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-accent)]"
                />
              </div>

              <div>
                <label className="block text-[var(--text-secondary)] mb-1">
                  মৌজার নাম (বাংলায়) *
                </label>
                <input
                  type="text"
                  required
                  value={customNameBn}
                  onChange={(e) => setCustomNameBn(e.target.value)}
                  placeholder="যেমন: গোয়ালী"
                  className="w-full bg-[var(--surface-input)] border border-[var(--border-subtle)] rounded-lg p-2 text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-accent)]"
                />
              </div>

              <div>
                <label className="block text-[var(--text-secondary)] mb-1">
                  মৌজার নাম (English) *
                </label>
                <input
                  type="text"
                  required
                  value={customNameEn}
                  onChange={(e) => setCustomNameEn(e.target.value)}
                  placeholder="e.g. Goali"
                  className="w-full bg-[var(--surface-input)] border border-[var(--border-subtle)] rounded-lg p-2 text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-accent)]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="px-3 py-1.5 rounded-lg bg-[var(--surface-input)] text-xs text-[var(--text-secondary)] cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                সংরক্ষণ করুন
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
