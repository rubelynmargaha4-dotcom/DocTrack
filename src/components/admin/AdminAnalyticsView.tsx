import React from 'react';
import {
  AlertTriangle,
  BarChart3,
  Clock,
  CopyCheck,
  FileText,
  Layers,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useDocTrack } from '../../context/DocTrackContext';
import { formatDurationHours, hoursSince } from '../../utils/fileUtils';

export const AdminAnalyticsView: React.FC = () => {
  const { documents, offices, notificationRules, duplicateMetrics, setActiveNav } = useDocTrack();

  const totalDocs = documents.length;
  const delayedDocs = documents.filter(
    (d) =>
      d.status !== 'Completed' &&
      d.status !== 'Returned' &&
      hoursSince(d.currentOfficeEnteredAt) >= notificationRules.initialReminderHours
  ).length;

  const officesWithTurnaround = offices.filter((o) => o.avgTurnaroundHours > 0);
  const avgTurnaroundHrs =
    officesWithTurnaround.length > 0
      ? Math.round(
          (officesWithTurnaround.reduce((acc, o) => acc + o.avgTurnaroundHours, 0) /
            officesWithTurnaround.length) *
            10
        ) / 10
      : 0;

  const duplicatesPrevented = duplicateMetrics.compiledCount + duplicateMetrics.cancelledCount;

  const sortedOfficesByTurnaround = [...offices]
    .sort((a, b) => b.avgTurnaroundHours - a.avgTurnaroundHours)
    .slice(0, 9);

  const maxTurnaround = Math.max(
    ...sortedOfficesByTurnaround.map((o) => o.avgTurnaroundHours),
    notificationRules.initialReminderHours,
    1
  );

  const statusBreakdown = [
    {
      label: 'Awaiting Receipt',
      count: documents.filter((d) => d.status === 'Awaiting Receipt').length,
      color: 'bg-amber-500',
    },
    {
      label: 'In Review / Approved',
      count: documents.filter((d) => d.status === 'In Review' || d.status === 'Approved').length,
      color: 'bg-sky-600',
    },
    {
      label: 'Completed',
      count: documents.filter((d) => d.status === 'Completed').length,
      color: 'bg-emerald-600',
    },
    {
      label: 'Returned',
      count: documents.filter((d) => d.status === 'Returned').length,
      color: 'bg-rose-500',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Admin Hero Header */}
      <div className="rounded-2xl border border-chmsu-200 bg-gradient-to-br from-chmsu-950 via-chmsu-900 to-chmsu-800 p-6 text-white shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-gold-200">
              Administrator Oversight · CHMSU Talisay Campus
            </div>
            <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight">
              Campus Document Analytics & Performance
            </h2>
            <p className="mt-1 text-sm text-chmsu-100/90">
              Live turnaround metrics across Talisay Campus offices, delay monitoring, and
              duplicate-prevention impact.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveNav('admin-audit-trail')}
              className="rounded-xl bg-white px-4 py-2 text-xs font-bold text-chmsu-900 hover:bg-chmsu-50 cursor-pointer"
            >
              Inspect Audit Trail
            </button>
            <button
              type="button"
              onClick={() => setActiveNav('admin-duplicate-rules')}
              className="rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
            >
              Configure Duplicate Rules
            </button>
          </div>
        </div>
      </div>

      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Documents</span>
            <div className="rounded-lg bg-chmsu-50 p-2 text-chmsu-700">
              <FileText className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 font-display text-3xl font-extrabold text-slate-900">
            {totalDocs}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Tracked across {offices.length} {offices.length === 1 ? 'office' : 'offices'}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Delayed Documents</span>
            <div className="rounded-lg bg-rose-50 p-2 text-rose-700">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 font-display text-3xl font-extrabold text-rose-700">
            {delayedDocs}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Past {notificationRules.initialReminderHours}h initial SLA threshold
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Average Turnaround</span>
            <div className="rounded-lg bg-sky-50 p-2 text-sky-700">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 font-display text-3xl font-extrabold text-slate-900">
            {avgTurnaroundHrs > 0 ? formatDurationHours(avgTurnaroundHrs) : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {avgTurnaroundHrs > 0
              ? `Mean ${avgTurnaroundHrs} hrs per completed office stage`
              : 'No completed office reviews yet'}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Duplicates Prevented</span>
            <div className="rounded-lg bg-emerald-50 p-2 text-emerald-700">
              <CopyCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 font-display text-3xl font-extrabold text-emerald-700">
            {duplicatesPrevented}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {duplicateMetrics.compiledCount} compiled · {duplicateMetrics.cancelledCount} cancelled
          </div>
        </div>
      </div>

      {/* Turnaround by Office & Duplicate Detection Summaries */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Turnaround by Office Bar Chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-chmsu-700" />
              <h3 className="font-display text-base font-bold text-slate-900">
                Average Turnaround by Office (Hours)
              </h3>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
              SLA Target: {notificationRules.initialReminderHours}h
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Offices exceeding the {notificationRules.initialReminderHours}-hour initial reminder
            threshold are highlighted in amber/rose.
          </p>

          <div className="mt-5 space-y-3">
            {sortedOfficesByTurnaround.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
                No offices registered yet. Add offices under Offices &amp; Approval Paths to track
                turnaround metrics.
              </div>
            ) : (
              sortedOfficesByTurnaround.map((office) => {
                const pct =
                  office.avgTurnaroundHours > 0
                    ? Math.round((office.avgTurnaroundHours / maxTurnaround) * 100)
                    : 0;
                const overSla = office.avgTurnaroundHours > notificationRules.initialReminderHours;
                return (
                  <div key={office.id}>
                    <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-semibold text-slate-800">
                        {office.name}{' '}
                        <span className="font-mono-code text-[10px] text-slate-400">
                          ({office.code})
                        </span>
                      </span>
                      <span
                        className={`shrink-0 font-mono-code font-bold ${
                          overSla ? 'text-amber-700' : 'text-chmsu-800'
                        }`}
                      >
                        {office.avgTurnaroundHours > 0
                          ? `${office.avgTurnaroundHours.toFixed(1)}h`
                          : '0.0h'}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${
                          office.avgTurnaroundHours >= notificationRules.escalationThresholdHours
                            ? 'bg-rose-500'
                            : overSla
                              ? 'bg-amber-500'
                              : 'bg-chmsu-600'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Duplicate Prevention + Status Mix */}
        <div className="space-y-5 lg:col-span-5">
          {/* Exact/Similar-Match & Compilation Summary */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-chmsu-700" />
              <h3 className="font-display text-base font-bold text-slate-900">
                Duplicate Detection & Compilation Summary
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Live campus metrics updated whenever users handle duplicate prompts.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                <div className="text-[11px] font-semibold text-amber-900">Exact-File Matches</div>
                <div className="mt-1 font-display text-2xl font-extrabold text-amber-950">
                  {duplicateMetrics.exactMatchesDetected}
                </div>
                <div className="text-[10px] text-amber-800">SHA-256 hash matches</div>
              </div>

              <div className="rounded-xl border border-orange-200 bg-orange-50/70 p-3.5">
                <div className="text-[11px] font-semibold text-orange-900">
                  Same-Content / Similar
                </div>
                <div className="mt-1 font-display text-2xl font-extrabold text-orange-950">
                  {duplicateMetrics.similarMatchesDetected}
                </div>
                <div className="text-[10px] text-orange-800">Content & token similarity</div>
              </div>

              <div className="rounded-xl border border-chmsu-200 bg-chmsu-50/70 p-3.5">
                <div className="flex items-center gap-1 text-[11px] font-semibold text-chmsu-900">
                  <Layers className="h-3.5 w-3.5" />
                  Compiled / Linked
                </div>
                <div className="mt-1 font-display text-2xl font-extrabold text-chmsu-900">
                  {duplicateMetrics.compiledCount}
                </div>
                <div className="text-[10px] text-chmsu-700">Merged into existing records</div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-700">
                  <XCircle className="h-3.5 w-3.5" />
                  Uploads Cancelled
                </div>
                <div className="mt-1 font-display text-2xl font-extrabold text-slate-900">
                  {duplicateMetrics.cancelledCount}
                </div>
                <div className="text-[10px] text-slate-500">
                  Separate w/ reason: {duplicateMetrics.separateRegisteredCount}
                </div>
              </div>
            </div>
          </div>

          {/* Document Status Breakdown */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Active Campus Status Distribution
            </h3>
            <div className="mt-3 space-y-2.5">
              {statusBreakdown.map((item) => {
                const pct = totalDocs > 0 ? Math.round((item.count / totalDocs) * 100) : 0;
                return (
                  <div key={item.label}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{item.label}</span>
                      <span className="font-bold text-slate-900">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div className={`h-full rounded-full ${item.color}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
