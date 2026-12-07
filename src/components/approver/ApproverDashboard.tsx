import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CheckCircle2,
  Clock,
  FilePlus2,
  Inbox,
  Send,
} from 'lucide-react';
import { useDocTrack } from '../../context/DocTrackContext';
import {
  formatDurationHours,
  hoursSince,
  isSameDay,
} from '../../utils/fileUtils';
import { DocumentStatusBadge, PriorityBadge } from '../common/StatusBadge';
import { CompletionNotificationsBanner } from '../shared/CompletionNotificationsBanner';

export const ApproverDashboard: React.FC = () => {
  const {
    currentUser,
    documents,
    finishedReviews,
    notificationRules,
    setActiveNav,
    openInboxForDocument,
    acknowledgeReceipt,
  } = useDocTrack();

  if (!currentUser) return null;

  const officeDocs = documents.filter((d) => {
    const curStep = d.approvalPath[d.currentStepIndex];
    return (
      curStep &&
      curStep.officeId === currentUser.officeId &&
      (d.status === 'Awaiting Receipt' || d.status === 'In Review' || d.status === 'Approved')
    );
  });

  const awaitingReceiptDocs = officeDocs.filter((d) => d.status === 'Awaiting Receipt');
  const inOfficeDocs = officeDocs.filter(
    (d) => d.status === 'In Review' || d.status === 'Approved'
  );
  const delayedDocs = officeDocs.filter(
    (d) => hoursSince(d.currentOfficeEnteredAt) >= notificationRules.initialReminderHours
  );
  const escalatedDocs = officeDocs.filter(
    (d) => hoursSince(d.currentOfficeEnteredAt) >= notificationRules.escalationThresholdHours
  );
  const releasedTodayCount = finishedReviews.filter(
    (r) =>
      r.officeId === currentUser.officeId &&
      r.decision === 'Approved & Released' &&
      (r.releasedToday || isSameDay(r.reviewedAt))
  ).length;

  return (
    <div className="space-y-6">
      {/* Originating Office Final Completion Notifications */}
      <CompletionNotificationsBanner />

      {/* Escalation Reminder Banners (dynamically driven by Admin Notification Rules) */}
      {notificationRules.inAppEnabled && delayedDocs.length > 0 && (
        <div className="space-y-2.5">
          {escalatedDocs.length > 0 && (
            <div className="flex flex-col gap-3 rounded-2xl border-2 border-rose-300 bg-rose-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-rose-800">
                    Escalation Notice · Exceeds {notificationRules.escalationThresholdHours}h SLA
                  </div>
                  <p className="mt-0.5 text-sm font-semibold text-rose-950">
                    {escalatedDocs.length} document{escalatedDocs.length > 1 ? 's have' : ' has'}{' '}
                    triggered repeat escalation reminders (every{' '}
                    {notificationRules.repeatReminderHours}h) in {currentUser.officeName}.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveNav('approver-inbox')}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-rose-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-800 cursor-pointer"
              >
                Open Review Inbox
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <BellRing className="h-5 w-5 shrink-0 text-amber-700" />
              <div className="text-xs text-amber-950">
                <strong>Delay Reminder Banner:</strong> {delayedDocs.length} document
                {delayedDocs.length > 1 ? 's in your office exceed' : ' in your office exceeds'} the{' '}
                <strong>{notificationRules.initialReminderHours}-hour</strong> initial reminder
                interval.{' '}
                {notificationRules.emailEnabled
                  ? 'Institutional email reminders are active.'
                  : 'In-app reminders only.'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('approver-inbox')}
              className="shrink-0 text-xs font-bold text-amber-900 underline hover:text-amber-700 cursor-pointer"
            >
              Review Delayed Queue
            </button>
          </div>
        </div>
      )}

      {/* Office Header Banner */}
      <div className="rounded-2xl border border-chmsu-200 bg-gradient-to-br from-chmsu-900 via-chmsu-800 to-chmsu-700 p-6 text-white shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-gold-200">
              Office Staff / Approver Workspace · CHMSU Talisay Campus
            </div>
            <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight">
              {currentUser.officeName}
            </h2>
            <p className="mt-1 text-sm text-chmsu-100/90">
              Signed in as {currentUser.name} ({currentUser.roleTitle}) · Review incoming filings,
              complete the 3-step signing workflow, and release to the next office.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveNav('approver-inbox')}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-chmsu-900 shadow-xs hover:bg-chmsu-50 cursor-pointer"
            >
              <Inbox className="h-4 w-4 text-chmsu-700" />
              Open Review Inbox ({officeDocs.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveNav('approver-register')}
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20 cursor-pointer"
            >
              <FilePlus2 className="h-4 w-4 text-gold-300" />
              Register Document
            </button>
          </div>
        </div>
      </div>

      {/* 4 Office KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Awaiting Receipt / Action</span>
            <div className="rounded-lg bg-amber-50 p-2 text-amber-700">
              <Inbox className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 font-display text-3xl font-extrabold text-amber-800">
            {awaitingReceiptDocs.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {officeDocs.length} total pending in office
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Currently In Office</span>
            <div className="rounded-lg bg-sky-50 p-2 text-sky-700">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 font-display text-3xl font-extrabold text-sky-800">
            {inOfficeDocs.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Active under review or signing</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Delayed Documents</span>
            <div className="rounded-lg bg-rose-50 p-2 text-rose-700">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 font-display text-3xl font-extrabold text-rose-700">
            {delayedDocs.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Past {notificationRules.initialReminderHours}h reminder threshold
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Released Today</span>
            <div className="rounded-lg bg-emerald-50 p-2 text-emerald-700">
              <Send className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 font-display text-3xl font-extrabold text-emerald-800">
            {releasedTodayCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">Approved & routed onward today</div>
        </div>
      </div>

      {/* Queue Overview Grid */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Awaiting Receipt Queue */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Awaiting Receipt ({awaitingReceiptDocs.length})
              </h3>
              <p className="text-xs text-slate-500">
                Newly routed documents ready for intake acknowledgement
              </p>
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {awaitingReceiptDocs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                <CheckCircle2 className="mx-auto mb-2 h-6 w-6 text-emerald-500" />
                All incoming documents have been acknowledged.
              </div>
            ) : (
              awaitingReceiptDocs.map((doc) => {
                const hrs = hoursSince(doc.currentOfficeEnteredAt);
                const delayed = hrs >= notificationRules.initialReminderHours;
                return (
                  <div key={doc.id} className="p-4 transition hover:bg-slate-50/70">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-code text-xs font-bold text-chmsu-800">
                          {doc.trackingNumber}
                        </span>
                        <PriorityBadge priority={doc.priority} />
                        {delayed && (
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-800">
                            Delayed · {formatDurationHours(hrs)}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500">
                        Waiting {formatDurationHours(hrs)}
                      </span>
                    </div>
                    <div className="mt-1.5 text-sm font-bold text-slate-900">{doc.title}</div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      From {doc.originatingOfficeName} · {doc.requiredAction}
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => acknowledgeReceipt(doc.id)}
                        className="rounded-lg bg-chmsu-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-chmsu-800 cursor-pointer"
                      >
                        Acknowledge Receipt
                      </button>
                      <button
                        type="button"
                        onClick={() => openInboxForDocument(doc.id)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Inspect in Inbox
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Currently In Office */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Documents Currently in Office ({inOfficeDocs.length})
              </h3>
              <p className="text-xs text-slate-500">
                Active reviews awaiting remarks, signed copy upload, and release
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('approver-archive')}
              className="text-xs font-semibold text-chmsu-700 hover:underline cursor-pointer"
            >
              View Finished Archive →
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {inOfficeDocs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No active documents currently open in the office.
              </div>
            ) : (
              inOfficeDocs.map((doc) => {
                const hrs = hoursSince(doc.currentOfficeEnteredAt);
                const delayed = hrs >= notificationRules.initialReminderHours;
                return (
                  <div key={doc.id} className="p-4 transition hover:bg-slate-50/70">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-code text-xs font-bold text-chmsu-800">
                          {doc.trackingNumber}
                        </span>
                        <DocumentStatusBadge status={doc.status} />
                      </div>
                      <span
                        className={`text-[11px] font-semibold ${
                          delayed ? 'text-rose-700' : 'text-slate-500'
                        }`}
                      >
                        In office: {formatDurationHours(hrs)}
                      </span>
                    </div>
                    <div className="mt-1.5 text-sm font-bold text-slate-900">{doc.title}</div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      Origin: {doc.originatingOfficeName} · Step {doc.currentStepIndex + 1} of{' '}
                      {doc.approvalPath.length}
                    </div>
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={() => openInboxForDocument(doc.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-chmsu-200 bg-chmsu-50 px-3 py-1.5 text-xs font-bold text-chmsu-800 hover:bg-chmsu-700 hover:text-white cursor-pointer"
                      >
                        Continue Review & Signing
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
