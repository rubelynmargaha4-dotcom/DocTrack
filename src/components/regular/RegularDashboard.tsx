import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  FilePlus2,
  FileSearch,
  FileText,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useDocTrack } from '../../context/DocTrackContext';
import { formatDurationHours, formatShortDate, hoursSince } from '../../utils/fileUtils';
import { DocumentStatusBadge, PriorityBadge } from '../common/StatusBadge';
import { CompletionNotificationsBanner } from '../shared/CompletionNotificationsBanner';

export const RegularDashboard: React.FC = () => {
  const { currentUser, documents, setActiveNav, openTrackingFor, downloadSignedFile } =
    useDocTrack();
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [quickTrackInput, setQuickTrackInput] = useState('');

  if (!currentUser) return null;

  const myDocuments = documents.filter(
    (d) =>
      d.submittedByUserId === currentUser.id ||
      d.originatingOfficeId === currentUser.officeId
  );

  const totalCount = myDocuments.length;
  const inReviewCount = myDocuments.filter(
    (d) => d.status === 'In Review' || d.status === 'Awaiting Receipt'
  ).length;
  const approvedCompletedCount = myDocuments.filter(
    (d) => d.status === 'Completed' || d.status === 'Approved'
  ).length;
  const returnedCount = myDocuments.filter((d) => d.status === 'Returned').length;

  const filteredDocs =
    statusFilter === 'ALL'
      ? myDocuments
      : statusFilter === 'IN_REVIEW'
        ? myDocuments.filter((d) => d.status === 'In Review' || d.status === 'Awaiting Receipt')
        : statusFilter === 'APPROVED'
          ? myDocuments.filter((d) => d.status === 'Completed' || d.status === 'Approved')
          : myDocuments.filter((d) => d.status === 'Returned');

  const handleQuickTrack = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTrackInput.trim()) return;
    openTrackingFor(quickTrackInput.trim());
  };

  return (
    <div className="space-y-6">
      {/* Originating Office Completion Notifications */}
      <CompletionNotificationsBanner />

      {/* Welcome Banner + Shortcuts */}
      <div className="rounded-2xl border border-chmsu-200 bg-gradient-to-br from-chmsu-900 via-chmsu-800 to-chmsu-700 p-6 text-white shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-gold-200">
              Regular User Workspace · {currentUser.officeName}
            </div>
            <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight">
              Welcome back, {currentUser.name}
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-chmsu-100/90">
              Submit campus requests with custom approval routing, avoid duplicate filings, and track
              every office handoff across CHMSU Talisay Campus.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveNav('submit-document')}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-chmsu-900 shadow-xs transition hover:bg-chmsu-50 cursor-pointer"
            >
              <FilePlus2 className="h-4 w-4 text-chmsu-700" />
              Submit New Document
            </button>
            <button
              type="button"
              onClick={() => setActiveNav('track-document')}
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20 cursor-pointer"
            >
              <FileSearch className="h-4 w-4 text-gold-300" />
              Track a Document
            </button>
          </div>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`rounded-2xl border bg-white p-5 text-left transition hover:shadow-sm cursor-pointer ${
            statusFilter === 'ALL' ? 'border-chmsu-600 ring-2 ring-chmsu-600/15' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Documents</span>
            <div className="rounded-lg bg-chmsu-50 p-2 text-chmsu-700">
              <FileText className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 font-display text-3xl font-extrabold text-slate-900">
            {totalCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">Submitted under your unit</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('IN_REVIEW')}
          className={`rounded-2xl border bg-white p-5 text-left transition hover:shadow-sm cursor-pointer ${
            statusFilter === 'IN_REVIEW' ? 'border-sky-500 ring-2 ring-sky-500/15' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">In Review / Active</span>
            <div className="rounded-lg bg-sky-50 p-2 text-sky-700">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 font-display text-3xl font-extrabold text-sky-800">
            {inReviewCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">Currently routed across offices</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('APPROVED')}
          className={`rounded-2xl border bg-white p-5 text-left transition hover:shadow-sm cursor-pointer ${
            statusFilter === 'APPROVED'
              ? 'border-emerald-600 ring-2 ring-emerald-600/15'
              : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Approved / Completed</span>
            <div className="rounded-lg bg-emerald-50 p-2 text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 font-display text-3xl font-extrabold text-emerald-800">
            {approvedCompletedCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">Signed & ready for download</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('RETURNED')}
          className={`rounded-2xl border bg-white p-5 text-left transition hover:shadow-sm cursor-pointer ${
            statusFilter === 'RETURNED' ? 'border-rose-500 ring-2 ring-rose-500/15' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Returned</span>
            <div className="rounded-lg bg-rose-50 p-2 text-rose-700">
              <RotateCcw className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 font-display text-3xl font-extrabold text-rose-700">
            {returnedCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">Needs revision or attachment</div>
        </button>
      </div>

      {/* Tracking Shortcut Strip */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <form
          onSubmit={handleQuickTrack}
          className="flex flex-col gap-3 sm:flex-row sm:items-center"
        >
          <div className="flex items-center gap-2.5 text-sm font-bold text-slate-800 shrink-0">
            <FileSearch className="h-4 w-4 text-chmsu-700" />
            Quick Document Lookup:
          </div>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={quickTrackInput}
              onChange={(e) => setQuickTrackInput(e.target.value)}
              placeholder="Enter tracking number or document title..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-chmsu-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-chmsu-600/15"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-chmsu-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-chmsu-800 cursor-pointer"
          >
            Track Now
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>

      {/* Document List */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Submitted Documents & Current Offices
            </h3>
            <p className="text-xs text-slate-500">
              Showing {filteredDocs.length} of {myDocuments.length} documents · Click Track to view
              full timeline and signed files
            </p>
          </div>
          {statusFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className="text-xs font-semibold text-chmsu-700 hover:underline cursor-pointer"
            >
              Show all statuses
            </button>
          )}
        </div>

        {filteredDocs.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            No documents match this filter yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Tracking No. & Document</th>
                  <th className="px-4 py-3">Current Office / Holder</th>
                  <th className="px-4 py-3">Progress</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Submitted</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredDocs.map((doc) => {
                  const completedSteps = doc.approvalPath.filter(
                    (s) => s.status === 'approved'
                  ).length;
                  const currentOffice =
                    doc.status === 'Completed'
                      ? 'Completed & Returned'
                      : doc.status === 'Returned'
                        ? doc.originatingOfficeName
                        : doc.approvalPath[doc.currentStepIndex]?.officeName ??
                          doc.currentHolderName;
                  const timeInOffice = hoursSince(doc.currentOfficeEnteredAt);

                  return (
                    <tr key={doc.id} className="transition hover:bg-chmsu-50/35">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-code text-xs font-semibold text-chmsu-800">
                            {doc.trackingNumber}
                          </span>
                          <PriorityBadge priority={doc.priority} />
                        </div>
                        <div className="mt-1 font-semibold text-slate-900">{doc.title}</div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {doc.documentType} · {doc.requiredAction}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="text-xs font-semibold text-slate-800">{currentOffice}</div>
                        {doc.status !== 'Completed' && (
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            In office: {formatDurationHours(timeInOffice)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${
                                doc.status === 'Returned' ? 'bg-rose-500' : 'bg-chmsu-600'
                              }`}
                              style={{
                                width: `${Math.round(
                                  (completedSteps / Math.max(1, doc.approvalPath.length)) * 100
                                )}%`,
                              }}
                            />
                          </div>
                          <span className="text-xs font-semibold text-slate-600">
                            {completedSteps}/{doc.approvalPath.length}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <DocumentStatusBadge status={doc.status} />
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500">
                        {formatShortDate(doc.submittedAt)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {doc.status === 'Completed' && doc.finalSignedFileName && (
                            <button
                              type="button"
                              onClick={() =>
                                downloadSignedFile({
                                  trackingNumber: doc.trackingNumber,
                                  title: doc.title,
                                  signedFileName: doc.finalSignedFileName!,
                                  signedStoredName: doc.finalSignedStoredName,
                                  signedBy: doc.finalSignedBy || 'Final Approver',
                                  signedAt: doc.finalSignedAt || doc.updatedAt,
                                  officeName:
                                    doc.approvalPath[doc.approvalPath.length - 1]?.officeName ||
                                    'CHMSU Talisay Campus',
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-800 cursor-pointer"
                            >
                              <Download className="h-3.5 w-3.5" />
                              Final File
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openTrackingFor(doc.trackingNumber)}
                            className="inline-flex items-center gap-1 rounded-lg border border-chmsu-200 bg-chmsu-50 px-3 py-1.5 text-xs font-semibold text-chmsu-800 transition hover:bg-chmsu-700 hover:text-white cursor-pointer"
                          >
                            Track
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
