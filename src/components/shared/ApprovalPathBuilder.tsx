import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Building2,
  GitBranch,
  Info,
  Plus,
  Trash2,
} from 'lucide-react';
import { useDocTrack } from '../../context/DocTrackContext';

export interface BuilderStep {
  uid: string;
  officeId: string;
  stageLabel: string;
}

interface ApprovalPathBuilderProps {
  originatingOfficeName: string;
  steps: BuilderStep[];
  onChange: (next: BuilderStep[]) => void;
}

export const ApprovalPathBuilder: React.FC<ApprovalPathBuilderProps> = ({
  originatingOfficeName,
  steps,
  onChange,
}) => {
  const { offices, templates } = useDocTrack();
  const [selectedOfficeToAdd, setSelectedOfficeToAdd] = useState<string>(offices[0]?.id ?? '');
  const [customStageLabel, setCustomStageLabel] = useState<string>('Review & Endorsement');
  const [cannotRemoveNotice, setCannotRemoveNotice] = useState<boolean>(false);

  useEffect(() => {
    if (offices.length > 0 && !offices.some((o) => o.id === selectedOfficeToAdd)) {
      setSelectedOfficeToAdd(offices[0].id);
    }
  }, [offices, selectedOfficeToAdd]);

  const getOfficeName = (officeId: string) =>
    offices.find((o) => o.id === officeId)?.name ?? 'Unknown Office';

  const handleAddOffice = () => {
    if (!selectedOfficeToAdd) return;
    setCannotRemoveNotice(false);
    const next: BuilderStep[] = [
      ...steps,
      {
        uid: `step-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        officeId: selectedOfficeToAdd,
        stageLabel: customStageLabel.trim() || 'Review & Endorsement',
      },
    ];
    onChange(next);
  };

  const handleRemove = (uid: string) => {
    if (steps.length <= 1) {
      setCannotRemoveNotice(true);
      return;
    }
    setCannotRemoveNotice(false);
    onChange(steps.filter((s) => s.uid !== uid));
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= steps.length) return;
    const copy = [...steps];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIndex, 0, moved);
    onChange(copy);
  };

  const handleStageChange = (uid: string, stageLabel: string) => {
    onChange(steps.map((s) => (s.uid === uid ? { ...s, stageLabel } : s)));
  };

  const applyTemplate = (templateId: string) => {
    const tpl = templates.find((t) => t.id === templateId);
    if (!tpl) return;
    setCannotRemoveNotice(false);
    onChange(
      tpl.stages.map((st, idx) => ({
        uid: `tpl-${templateId}-${idx}-${Date.now()}`,
        officeId: st.officeId,
        stageLabel: st.stageLabel,
      }))
    );
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-chmsu-700" />
            <h3 className="font-display text-base font-bold text-slate-900">
              Office Approval Path Builder
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Add, remove, and reorder the CHMSU Talisay Campus offices that will sign and release this
            document. Step 1 acts as the primary receiving office.
          </p>
        </div>
        <span className="rounded-full bg-chmsu-50 px-2.5 py-1 text-xs font-bold text-chmsu-800 ring-1 ring-chmsu-200">
          {steps.length} {steps.length === 1 ? 'Office' : 'Offices'} in Path
        </span>
      </div>

      {/* Saved Approval Path Templates */}
      {templates.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Saved Path Templates:
          </span>
          {templates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => applyTemplate(tpl.id)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-chmsu-500 hover:bg-chmsu-50 hover:text-chmsu-800 cursor-pointer"
            >
              {tpl.name} ({tpl.stages.length} steps)
            </button>
          ))}
        </div>
      )}

      {/* Ordered Visual Path Preview */}
      <div className="mt-4 rounded-xl border border-chmsu-100 bg-chmsu-50/50 p-3.5">
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-chmsu-800">
          Ordered Routing Flow Preview
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700">
            <Building2 className="h-3.5 w-3.5 text-slate-400" />
            Origin: {originatingOfficeName}
          </span>
          {steps.map((step, idx) => (
            <React.Fragment key={step.uid}>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-chmsu-600" />
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-chmsu-300 bg-white px-2.5 py-1 font-semibold text-chmsu-900 shadow-2xs">
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-chmsu-700 text-[10px] font-bold text-white">
                  {idx + 1}
                </span>
                {getOfficeName(step.officeId)}
              </span>
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Step Cards (Reorder / Edit / Remove) */}
      <div className="mt-4 space-y-2.5">
        {steps.map((step, idx) => {
          const isOnlyStep = steps.length === 1;
          return (
            <div
              key={step.uid}
              className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-chmsu-700 font-display text-xs font-extrabold text-white">
                  {idx + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {getOfficeName(step.officeId)}
                    </span>
                    {idx === 0 && (
                      <span className="rounded bg-chmsu-100 px-1.5 py-0.5 text-[10px] font-bold text-chmsu-800">
                        Receiving Office
                      </span>
                    )}
                    {idx === steps.length - 1 && steps.length > 1 && (
                      <span className="rounded bg-gold-100 px-1.5 py-0.5 text-[10px] font-bold text-gold-700">
                        Final Approver
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    value={step.stageLabel}
                    onChange={(e) => handleStageChange(step.uid, e.target.value)}
                    aria-label={`Stage label for step ${idx + 1}`}
                    className="mt-1.5 w-full max-w-sm rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 focus:border-chmsu-600 focus:outline-none"
                    placeholder="Stage purpose (e.g., Budget Clearance)"
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5 self-end sm:self-center">
                <button
                  type="button"
                  onClick={() => handleMove(idx, -1)}
                  disabled={idx === 0}
                  title="Move step up"
                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:border-chmsu-500 hover:text-chmsu-700 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMove(idx, 1)}
                  disabled={idx === steps.length - 1}
                  title="Move step down"
                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:border-chmsu-500 hover:text-chmsu-700 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleRemove(step.uid)}
                  disabled={isOnlyStep}
                  title={
                    isOnlyStep
                      ? 'Cannot remove the last remaining office in the approval path'
                      : 'Remove office from path'
                  }
                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-rose-600 transition hover:border-rose-300 hover:bg-rose-50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Safeguard Message */}
      {(steps.length === 1 || cannotRemoveNotice) && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <Info className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            At least one office is required in the approval path. The last remaining office cannot be
            removed.
          </span>
        </div>
      )}

      {/* Add Office Row */}
      <div className="mt-4 grid gap-2.5 border-t border-slate-100 pt-4 sm:grid-cols-12">
        <div className="sm:col-span-5">
          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
            Select Office to Add
          </label>
          <select
            value={selectedOfficeToAdd}
            onChange={(e) => setSelectedOfficeToAdd(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 focus:border-chmsu-600 focus:bg-white focus:outline-none"
          >
            {offices.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} ({o.code})
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-5">
          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
            Approval Stage Label
          </label>
          <input
            type="text"
            value={customStageLabel}
            onChange={(e) => setCustomStageLabel(e.target.value)}
            placeholder="e.g., Budget Clearance / Final Approval"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:border-chmsu-600 focus:bg-white focus:outline-none"
          />
        </div>
        <div className="flex items-end sm:col-span-2">
          <button
            type="button"
            onClick={handleAddOffice}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-chmsu-700 px-3 py-2 text-xs font-bold text-white transition hover:bg-chmsu-800 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Step
          </button>
        </div>
      </div>
    </div>
  );
};
