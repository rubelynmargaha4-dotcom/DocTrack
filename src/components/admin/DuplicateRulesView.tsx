import React, { useState } from 'react';
import {
  CheckCircle2,
  CopyCheck,
  FileSearch,
  Fingerprint,
  Lock,
  Save,
  ShieldAlert,
  Sliders,
} from 'lucide-react';
import { useDocTrack } from '../../context/DocTrackContext';
import { formatDateTime } from '../../utils/fileUtils';

export const DuplicateRulesView: React.FC = () => {
  const { duplicateRules, updateDuplicateRules } = useDocTrack();

  const [exactFileEnabled, setExactFileEnabled] = useState(duplicateRules.exactFileEnabled);
  const [sameContentEnabled, setSameContentEnabled] = useState(duplicateRules.sameContentEnabled);
  const [nearDuplicateEnabled, setNearDuplicateEnabled] = useState(
    duplicateRules.nearDuplicateEnabled
  );
  const [similarityThreshold, setSimilarityThreshold] = useState(
    duplicateRules.similarityThreshold
  );
  const [privacySafeConfidentialMode, setPrivacySafeConfidentialMode] = useState(
    duplicateRules.privacySafeConfidentialMode
  );
  const [savedBanner, setSavedBanner] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateDuplicateRules({
        exactFileEnabled,
        sameContentEnabled,
        nearDuplicateEnabled,
        similarityThreshold,
        privacySafeConfidentialMode,
      });
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 4500);
    } finally {
      setSaving(false);
    }
  };

  const sensitivityLabel =
    similarityThreshold >= 85
      ? 'Strict (Fewer warnings, high precision)'
      : similarityThreshold >= 70
        ? 'Balanced (Recommended for CHMSU Talisay)'
        : 'Broad (Flags loosely similar titles & revisions)';

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <CopyCheck className="h-5 w-5 text-chmsu-700" />
              <h2 className="font-display text-lg font-extrabold text-slate-900">
                Duplicate Detection Rules & Thresholds
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Configure the three-layer duplicate screening pipeline active during Document
              Submission & Registration across CHMSU Talisay Campus.
            </p>
          </div>
          <div className="text-right text-[11px] text-slate-500">
            Last updated by <strong>{duplicateRules.updatedBy}</strong>
            <br />
            {formatDateTime(duplicateRules.updatedAt)}
          </div>
        </div>

        {savedBanner && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Duplicate detection rules saved and applied immediately across all workspaces.
          </div>
        )}

        {/* Three Layer Cards */}
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <div
            className={`rounded-2xl border p-4 transition ${
              exactFileEnabled ? 'border-chmsu-300 bg-chmsu-50/40' : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-chmsu-700 text-white">
                <Fingerprint className="h-5 w-5" />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <span>{exactFileEnabled ? 'Active' : 'Off'}</span>
                <input
                  type="checkbox"
                  checked={exactFileEnabled}
                  onChange={(e) => setExactFileEnabled(e.target.checked)}
                  className="h-4 w-4 accent-chmsu-700"
                />
              </label>
            </div>
            <h3 className="mt-3 font-display text-sm font-extrabold text-slate-900">
              Layer 1: Exact-File Detection
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Computes cryptographic SHA-256 file hashes and exact byte-size signatures to catch
              identical PDF, DOCX, or scanned image re-uploads with 100% certainty.
            </p>
            <div className="mt-3 rounded-lg bg-white px-2.5 py-1.5 font-mono-code text-[11px] text-chmsu-800 ring-1 ring-slate-200/80">
              Match Score: 100% (Hash Match)
            </div>
          </div>

          <div
            className={`rounded-2xl border p-4 transition ${
              sameContentEnabled ? 'border-chmsu-300 bg-chmsu-50/40' : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-600 text-white">
                <FileSearch className="h-5 w-5" />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <span>{sameContentEnabled ? 'Active' : 'Off'}</span>
                <input
                  type="checkbox"
                  checked={sameContentEnabled}
                  onChange={(e) => setSameContentEnabled(e.target.checked)}
                  className="h-4 w-4 accent-chmsu-700"
                />
              </label>
            </div>
            <h3 className="mt-3 font-display text-sm font-extrabold text-slate-900">
              Layer 2: Same-Content Detection
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Extracts normalized text fingerprints and metadata signatures to detect renamed copies
              or re-exported PDFs carrying the exact same request substance.
            </p>
            <div className="mt-3 rounded-lg bg-white px-2.5 py-1.5 font-mono-code text-[11px] text-amber-800 ring-1 ring-slate-200/80">
              Match Score: ~90–99% (Content FP)
            </div>
          </div>

          <div
            className={`rounded-2xl border p-4 transition ${
              nearDuplicateEnabled
                ? 'border-chmsu-300 bg-chmsu-50/40'
                : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-700 text-white">
                <Sliders className="h-5 w-5" />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <span>{nearDuplicateEnabled ? 'Active' : 'Off'}</span>
                <input
                  type="checkbox"
                  checked={nearDuplicateEnabled}
                  onChange={(e) => setNearDuplicateEnabled(e.target.checked)}
                  className="h-4 w-4 accent-chmsu-700"
                />
              </label>
            </div>
            <h3 className="mt-3 font-display text-sm font-extrabold text-slate-900">
              Layer 3: Near-Duplicate Detection
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Evaluates token overlap, title n-grams, and document category similarity to flag
              revised drafts or overlapping unit filings for compilation.
            </p>
            <div className="mt-3 rounded-lg bg-white px-2.5 py-1.5 font-mono-code text-[11px] text-sky-800 ring-1 ring-slate-200/80">
              Trigger: ≥ {similarityThreshold}% Similarity
            </div>
          </div>
        </div>
      </div>

      {/* Adjustable Similarity Threshold */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Adjustable Near-Duplicate Similarity Threshold
            </h3>
            <p className="text-xs text-slate-500">
              Submissions meeting or exceeding this percentage trigger the Duplicate Warning &
              Compilation modal.
            </p>
          </div>
          <span className="rounded-xl bg-chmsu-800 px-3.5 py-1.5 font-mono-code text-lg font-extrabold text-white">
            {similarityThreshold}%
          </span>
        </div>

        <div className="mt-5">
          <input
            type="range"
            min={50}
            max={95}
            step={1}
            value={similarityThreshold}
            onChange={(e) => setSimilarityThreshold(Number(e.target.value))}
            aria-label="Near-duplicate similarity threshold"
            className="h-2.5 w-full cursor-pointer appearance-none rounded-lg bg-chmsu-100 accent-chmsu-700"
          />
          <div className="mt-2 flex justify-between text-[11px] font-semibold text-slate-500">
            <span>50% (Broad)</span>
            <span>75% (Recommended)</span>
            <span>95% (Strict)</span>
          </div>
          <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            <strong>Current Sensitivity Profile:</strong> {sensitivityLabel}
          </div>
        </div>
      </div>

      {/* Privacy-Safe Confidential Document Guidance */}
      <div className="rounded-2xl border border-purple-200 bg-purple-50/50 p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-700 text-white">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-purple-950">
                Privacy-Safe & Confidential-Document Warning Guidance
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-purple-900/90">
                When an upload matches a restricted HR, legal, BAC sealed-bid, or student-privacy
                record owned by another office, DocTrack suppresses document titles, file previews,
                and review remarks. The uploader receives only safe coordination metadata (Tracking
                Number, Originating Office, Timestamp, and Match Category) and is guided to confirm
                with the owning office before compiling or registering separately.
              </p>
              <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-purple-900">
                <ShieldAlert className="h-4 w-4 text-purple-700" />
                Complies with Data Privacy Act of 2012 (RA 10173) safeguards for CHMSU records.
              </div>
            </div>
          </div>

          <label className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-purple-200 bg-white px-3.5 py-2 text-xs font-bold text-purple-950 cursor-pointer">
            <input
              type="checkbox"
              checked={privacySafeConfidentialMode}
              onChange={(e) => setPrivacySafeConfidentialMode(e.target.checked)}
              className="h-4 w-4 accent-purple-700"
            />
            Enforce Privacy-Safe Redaction
          </label>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-chmsu-700 px-6 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-chmsu-800 disabled:opacity-60 cursor-pointer"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving...' : 'Save Duplicate Detection Rules'}
        </button>
      </div>
    </form>
  );
};
