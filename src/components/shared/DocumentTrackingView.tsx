import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileCheck,
  FileSearch,
  FileText,
  Inbox,
  Info,
  Layers,
  Loader2,
  Paperclip,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  UploadCloud,
  User,
  X,
} from 'lucide-react';
import { useDocTrack } from '../../context/DocTrackContext';
import {
  formatDateTime,
  formatDurationHours,
  hoursSince,
} from '../../utils/fileUtils';
import { DocumentStatusBadge, FolderBadge, PriorityBadge } from '../common/StatusBadge';

export const DocumentTrackingView: React.FC = () => {
  const {
    currentUser,
    documents,
    notificationRules,
    trackingPrefill,
    clearTrackingPrefill,
    recordDocumentView,
    acknowledgeReceipt,
    openInboxForDocument,
    downloadSignedFile,
    downloadStoredOrGeneratedFile,
    previewStoredFile,
    resubmitDocument,
  } = useDocTrack();

  const [query, setQuery] = useState(trackingPrefill || documents[0]?.trackingNumber || '');
  const [selectedTracking, setSelectedTracking] = useState(
    trackingPrefill || documents[0]?.trackingNumber || ''
  );
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'COMPLETED' | 'RETURNED'>(
    'ALL'
  );
  const [notFoundError, setNotFoundError] = useState('');
  const [ackBusy, setAckBusy] = useState(false);

  // Revise & Resubmit Modal State
  const [resubmitOpen, setResubmitOpen] = useState(false);
  const [resubmitTitle, setResubmitTitle] = useState('');
  const [resubmitNotes, setResubmitNotes] = useState('');
  const [resubmitFile, setResubmitFile] = useState<File | null>(null);
  const [resubmitBusy, setResubmitBusy] = useState(false);
  const [resubmitError, setResubmitError] = useState('');

  // Apply external prefill ONCE when triggered (e.g., from dashboard "Track" or top search bar),
  // then clear it immediately so the user can freely switch to any other document.
  useEffect(() => {
    if (trackingPrefill) {
      const q = trackingPrefill.trim().toLowerCase();
      const matched =
        documents.find((d) => d.trackingNumber.toLowerCase() === q) ??
        documents.find(
          (d) =>
            d.trackingNumber.toLowerCase().includes(q) ||
            d.title.toLowerCase().includes(q)
        );
      if (matched) {
        setQuery(matched.trackingNumber);
        setSelectedTracking(matched.trackingNumber);
        setNotFoundError('');
      } else {
        setQuery(trackingPrefill);
        setSelectedTracking(trackingPrefill);
        setNotFoundError(
          documents.length > 0
            ? `No CHMSU Talisay Campus record found matching "${trackingPrefill}".`
            : ''
        );
      }
      clearTrackingPrefill();
    }
  }, [trackingPrefill, clearTrackingPrefill, documents]);

  // Default to the newest document only if nothing is selected yet.
  useEffect(() => {
    if (!selectedTracking && !trackingPrefill && documents.length > 0) {
      setQuery(documents[0].trackingNumber);
      setSelectedTracking(documents[0].trackingNumber);
    }
  }, [documents, selectedTracking, trackingPrefill]);

  const activeDoc = documents.find(
    (d) => d.trackingNumber.toLowerCase() === selectedTracking.trim().toLowerCase()
  );

  const filteredTrackableDocs = documents.filter((doc) => {
    if (statusFilter === 'PENDING') {
      return doc.status !== 'Completed' && doc.status !== 'Returned';
    }
    if (statusFilter === 'COMPLETED') {
      return doc.status === 'Completed';
    }
    if (statusFilter === 'RETURNED') {
      return doc.status === 'Returned';
    }
    return true;
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    const q = trimmed.toLowerCase();
    const found =
      documents.find((d) => d.trackingNumber.toLowerCase() === q) ??
      documents.find(
        (d) =>
          d.trackingNumber.toLowerCase().includes(q) ||
          d.title.toLowerCase().includes(q) ||
          d.documentType.toLowerCase().includes(q) ||
          d.originatingOfficeName.toLowerCase().includes(q)
      );
    if (!found) {
      setNotFoundError(`No CHMSU Talisay Campus record found matching "${trimmed}".`);
      return;
    }
    setNotFoundError('');
    setSelectedTracking(found.trackingNumber);
    setQuery(found.trackingNumber);
    recordDocumentView(found);
  };

  const quickSelect = (trackingNumber: string) => {
    if (!trackingNumber) return;
    setQuery(trackingNumber);
    setSelectedTracking(trackingNumber);
    setNotFoundError('');
    const found = documents.find((d) => d.trackingNumber === trackingNumber);
    if (found) recordDocumentView(found);
  };

  const activeCurrentStep = activeDoc ? activeDoc.approvalPath[activeDoc.currentStepIndex] : null;
  const isAtCurrentUsersOffice = Boolean(
    activeDoc &&
      activeCurrentStep &&
      currentUser &&
      activeCurrentStep.officeId === currentUser.officeId &&
      (activeDoc.status === 'Awaiting Receipt' ||
        activeDoc.status === 'In Review' ||
        activeDoc.status === 'Approved')
  );

  const handleQuickAcknowledge = async () => {
    if (!activeDoc) return;
    setAckBusy(true);
    try {
      await acknowledgeReceipt(activeDoc.id);
    } finally {
      setAckBusy(false);
    }
  };

  const timeInOfficeHrs = activeDoc ? hoursSince(activeDoc.currentOfficeEnteredAt) : 0;
  const isOverdue =
    activeDoc &&
    activeDoc.status !== 'Completed' &&
    activeDoc.status !== 'Returned' &&
    timeInOfficeHrs >= notificationRules.initialReminderHours;

  const canResubmit = Boolean(
    activeDoc &&
      activeDoc.status === 'Returned' &&
      currentUser &&
      (currentUser.role === 'admin' ||
        activeDoc.submittedByUserId === currentUser.id ||
        activeDoc.originatingOfficeId === currentUser.officeId)
  );

  const openResubmitModal = () => {
    if (!activeDoc) return;
    setResubmitTitle(activeDoc.title);
    setResubmitNotes('');
    setResubmitFile(null);
    setResubmitError('');
    setResubmitOpen(true);
  };

  const handleResubmitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDoc) return;
    if (!resubmitTitle.trim()) {
      setResubmitError('Document title is required.');
      return;
    }
    setResubmitBusy(true);
    setResubmitError('');
    try {
      await resubmitDocument({
        documentId: activeDoc.id,
        title: resubmitTitle.trim(),
        notes: resubmitNotes.trim(),
        fileObject: resubmitFile,
      });
      setResubmitOpen(false);
    } catch (err) {
      setResubmitError(err instanceof Error ? err.message : 'Unable to resubmit document.');
    } finally {
      setResubmitBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Tracking Search Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex items-center gap-2">
          <FileSearch className="h-5 w-5 text-chmsu-700" />
          <h2 className="font-display text-lg font-extrabold text-slate-900">
            Track CHMSU Talisay Campus Document
          </h2>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Enter a tracking number to inspect real-time office location, time-in-office duration,
          approval path progress, full movement history, and completed signed files.
        </p>

        <form onSubmit={handleSearch} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter tracking number or document title..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 font-mono-code text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-chmsu-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-chmsu-600/15"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-chmsu-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-chmsu-800 cursor-pointer"
          >
            Track Document
          </button>
        </form>

        {/* All Documents Selector & Filterable Quick Picker */}
        {documents.length > 0 && (
          <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Filter:
                </span>
                {(
                  [
                    { id: 'ALL', label: `All (${documents.length})` },
                    {
                      id: 'PENDING',
                      label: `Pending (${documents.filter((d) => d.status !== 'Completed' && d.status !== 'Returned').length})`,
                    },
                    {
                      id: 'COMPLETED',
                      label: `Completed (${documents.filter((d) => d.status === 'Completed').length})`,
                    },
                    {
                      id: 'RETURNED',
                      label: `Returned (${documents.filter((d) => d.status === 'Returned').length})`,
                    },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setStatusFilter(item.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                      statusFilter === item.id
                        ? 'bg-chmsu-700 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <label className="shrink-0 text-[11px] font-semibold text-slate-500">
                  Jump to Document:
                </label>
                <select
                  value={activeDoc?.trackingNumber ?? ''}
                  onChange={(e) => quickSelect(e.target.value)}
                  className="max-w-xs rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                >
                  {!activeDoc && <option value="">-- Select a Document --</option>}
                  {filteredTrackableDocs.map((doc) => (
                    <option key={doc.id} value={doc.trackingNumber}>
                      {doc.trackingNumber} · {doc.title} ({doc.status})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filteredTrackableDocs.length > 0 ? (
              <div className="flex max-h-28 flex-wrap items-center gap-2 overflow-y-auto pr-1">
                {filteredTrackableDocs.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => quickSelect(doc.trackingNumber)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                      selectedTracking.toLowerCase() === doc.trackingNumber.toLowerCase()
                        ? 'border-chmsu-600 bg-chmsu-50 text-chmsu-900 ring-1 ring-chmsu-600/20'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-chmsu-400'
                    }`}
                  >
                    {doc.trackingNumber} ({doc.status})
                  </button>
                ))}
              </div>
            ) : (
              <div className="text-xs text-slate-500">
                No documents match this status filter.
              </div>
            )}
          </div>
        )}

        {notFoundError && (
          <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800">
            {notFoundError}
          </div>
        )}
      </div>

      {activeDoc && (
        <>
          {/* Receiving Office Quick Action Banner (for Approvers) or Role Guidance (for Regular Users) */}
          {isAtCurrentUsersOffice && currentUser?.role === 'approver' && (
            <div className="rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 via-white to-amber-50/70 p-5 shadow-xs">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-600 text-white">
                    <Inbox className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-amber-800">
                      Assigned to Your Office · {activeCurrentStep?.officeName}
                    </div>
                    <h3 className="font-display text-base font-extrabold text-slate-900">
                      {activeDoc.status === 'Awaiting Receipt'
                        ? 'Document Awaiting Your Office Receipt Acknowledgement'
                        : 'Document Currently Active in Your Review Inbox'}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {activeDoc.status === 'Awaiting Receipt'
                        ? 'Acknowledge receipt to move this document into active review, or open it directly in your Review Inbox.'
                        : 'Open this document in your Review Inbox to approve, upload the signed copy, return, or release it.'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {activeDoc.status === 'Awaiting Receipt' && (
                    <button
                      type="button"
                      disabled={ackBusy}
                      onClick={handleQuickAcknowledge}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-amber-700 disabled:opacity-60 cursor-pointer"
                    >
                      {ackBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      Acknowledge Office Receipt
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openInboxForDocument(activeDoc.id)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-chmsu-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-chmsu-800 cursor-pointer"
                  >
                    <Inbox className="h-4 w-4" />
                    Open in Review Inbox
                  </button>
                </div>
              </div>
            </div>
          )}

          {isAtCurrentUsersOffice && currentUser?.role === 'regular' && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 shadow-xs">
              <div className="flex items-start gap-3">
                <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div className="text-xs leading-relaxed text-amber-950">
                  <strong>Routed to {activeCurrentStep?.officeName} — Approver Role Required:</strong>{' '}
                  This document is waiting for your office, but your account is currently set to{' '}
                  <strong>Regular User</strong> (submit/track only). To acknowledge receipt, see the{' '}
                  <strong>Review Inbox</strong>, and approve/return documents for this office, sign in
                  with an <strong>Office Staff / Approver</strong> account or ask an Administrator to
                  change this account&apos;s role to <strong>Office Approver</strong> in{' '}
                  <em>Users &amp; Roles</em>.
                </div>
              </div>
            </div>
          )}

          {/* Completed Document Final Signed-File Download Banner */}
          {activeDoc.status === 'Completed' && activeDoc.finalSignedFileName && (
            <div className="rounded-2xl border-2 border-emerald-300 bg-gradient-to-r from-emerald-50 via-chmsu-50 to-white p-5 shadow-xs">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-xs">
                    <ShieldCheck className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900">
                      Completed Document · Final Signed Copy Available
                    </div>
                    <h3 className="mt-1 font-display text-base font-extrabold text-slate-900">
                      {activeDoc.finalSignedFileName}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Signed & published by <strong>{activeDoc.finalSignedBy}</strong> on{' '}
                      {activeDoc.finalSignedAt ? formatDateTime(activeDoc.finalSignedAt) : ''} ·{' '}
                      {activeDoc.finalSignedFileSize}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {activeDoc.finalSignedStoredName && (
                    <button
                      type="button"
                      onClick={() =>
                        previewStoredFile(
                          activeDoc.finalSignedStoredName!,
                          activeDoc.finalSignedFileName!
                        )
                      }
                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-white px-4 py-2.5 text-sm font-bold text-emerald-800 shadow-xs transition hover:bg-emerald-50 cursor-pointer"
                    >
                      <Eye className="h-4 w-4" />
                      Preview
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      downloadSignedFile({
                        trackingNumber: activeDoc.trackingNumber,
                        title: activeDoc.title,
                        signedFileName: activeDoc.finalSignedFileName!,
                        signedStoredName: activeDoc.finalSignedStoredName,
                        signedBy: activeDoc.finalSignedBy || 'Final Approving Officer',
                        signedAt: activeDoc.finalSignedAt || activeDoc.updatedAt,
                        officeName:
                          activeDoc.approvalPath[activeDoc.approvalPath.length - 1]?.officeName ||
                          'CHMSU Talisay Campus',
                        remarks:
                          activeDoc.approvalPath[activeDoc.approvalPath.length - 1]?.remarks,
                      })
                    }
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-800 cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    Download Final Signed File
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Returned Document Banner with Revise & Resubmit Action */}
          {canResubmit && (
            <div className="rounded-2xl border-2 border-rose-300 bg-gradient-to-r from-rose-50 via-white to-rose-50/70 p-5 shadow-xs">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white">
                    <RotateCcw className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-rose-800">
                      Returned for Revision
                    </div>
                    <h3 className="font-display text-base font-extrabold text-slate-900">
                      Action Required Before Re-Routing
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {activeDoc.approvalPath[activeDoc.currentStepIndex]?.remarks ||
                        'Review the remarks in the movement history, attach your revised file if needed, and resubmit.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={openResubmitModal}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-rose-700 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-rose-800 cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                  Revise &amp; Resubmit
                </button>
              </div>
            </div>
          )}

          {/* Document Overview + Current Status & Time-in-Office */}
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-chmsu-50 px-2.5 py-1 font-mono-code text-sm font-bold text-chmsu-900 ring-1 ring-chmsu-200">
                    {activeDoc.trackingNumber}
                  </span>
                  {activeDoc.folderName && (
                    <FolderBadge name={activeDoc.folderName} color={activeDoc.folderColor} />
                  )}
                  <PriorityBadge priority={activeDoc.priority} />
                </div>
                <DocumentStatusBadge status={activeDoc.status} />
              </div>

              {activeDoc.archivedAt && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs text-emerald-950">
                  <span>
                    <strong>Auto-Archived (Read-Only):</strong> Archive →{' '}
                    {activeDoc.folderName || 'General'} → {activeDoc.documentType}
                  </span>
                  <span className="font-mono-code text-[11px] text-emerald-800">
                    Archived {formatDateTime(activeDoc.archivedAt)}
                  </span>
                </div>
              )}

              <h3 className="mt-3 font-display text-xl font-extrabold text-slate-900">
                {activeDoc.title}
              </h3>

              <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 text-xs sm:grid-cols-2">
                <div className="flex items-start gap-2.5">
                  <FileText className="mt-0.5 h-4 w-4 text-slate-400" />
                  <div>
                    <div className="text-slate-500">Document Type & Action</div>
                    <div className="font-semibold text-slate-900">
                      {activeDoc.documentType} · {activeDoc.requiredAction}
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Building2 className="mt-0.5 h-4 w-4 text-slate-400" />
                  <div>
                    <div className="text-slate-500">Originating Office</div>
                    <div className="font-semibold text-slate-900">
                      {activeDoc.originatingOfficeName}
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <User className="mt-0.5 h-4 w-4 text-slate-400" />
                  <div>
                    <div className="text-slate-500">Submitted By</div>
                    <div className="font-semibold text-slate-900">
                      {activeDoc.submittedByName} ({formatDateTime(activeDoc.submittedAt)})
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Paperclip className="mt-0.5 h-4 w-4 text-slate-400" />
                  <div>
                    <div className="text-slate-500">Primary Attached File</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          downloadStoredOrGeneratedFile({
                            storedFileName: activeDoc.storedFileName,
                            fileName: activeDoc.fileName,
                            trackingNumber: activeDoc.trackingNumber,
                            title: activeDoc.title,
                            signedBy: activeDoc.submittedByName,
                            signedAt: activeDoc.submittedAt,
                            officeName: activeDoc.originatingOfficeName,
                          })
                        }
                        className="inline-flex items-center gap-1 font-semibold text-chmsu-800 hover:underline cursor-pointer text-left"
                      >
                        <Download className="h-3.5 w-3.5 shrink-0" />
                        {activeDoc.fileName} ({activeDoc.fileSize})
                      </button>
                      {activeDoc.storedFileName && (
                        <button
                          type="button"
                          onClick={() =>
                            previewStoredFile(activeDoc.storedFileName!, activeDoc.fileName)
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Eye className="h-3 w-3" />
                          Preview
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {activeDoc.separateRegistrationReason && (
                <div className="mt-4 rounded-xl border border-purple-200 bg-purple-50 p-3 text-xs text-purple-900">
                  <strong>Separate Registration Justification:</strong>{' '}
                  {activeDoc.separateRegistrationReason}
                </div>
              )}
            </div>

            {/* Current Holder & Time-in-Office Card */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Current Status & Holder
                </div>
                <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                  <div className="text-[11px] font-semibold text-slate-500">Current Holder</div>
                  <div className="mt-0.5 text-sm font-bold text-slate-900">
                    {activeDoc.currentHolderName}
                  </div>
                </div>

                <div
                  className={`mt-3 rounded-xl border p-3.5 ${
                    isOverdue
                      ? 'border-amber-300 bg-amber-50'
                      : activeDoc.status === 'Completed'
                        ? 'border-emerald-200 bg-emerald-50/70'
                        : 'border-slate-100 bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-600">
                      {activeDoc.status === 'Completed' ? 'Completed Since' : 'Time in Current Office'}
                    </span>
                    {isOverdue ? (
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                    ) : (
                      <Clock className="h-4 w-4 text-chmsu-600" />
                    )}
                  </div>
                  <div
                    className={`mt-1 font-display text-2xl font-extrabold ${
                      isOverdue ? 'text-amber-900' : 'text-slate-900'
                    }`}
                  >
                    {formatDurationHours(timeInOfficeHrs)}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-600">
                    {activeDoc.status === 'Completed'
                      ? 'All approval stages completed on record.'
                      : isOverdue
                        ? `Exceeds ${notificationRules.initialReminderHours}h campus SLA reminder threshold.`
                        : `Within ${notificationRules.initialReminderHours}h office processing threshold.`}
                  </div>
                </div>
              </div>

              <div className="mt-4 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                Last movement: {formatDateTime(activeDoc.updatedAt)}
              </div>
            </div>
          </div>

          {/* Approval Path Stepper */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h4 className="font-display text-sm font-bold text-slate-900">
              Office Approval Path ({activeDoc.approvalPath.length} Stages)
            </h4>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {activeDoc.approvalPath.map((step, idx) => {
                const isDone = step.status === 'approved';
                const isCurrent = step.status === 'current';
                const isReturned = step.status === 'returned';
                return (
                  <div
                    key={step.id}
                    className={`rounded-xl border p-3.5 ${
                      isDone
                        ? 'border-emerald-200 bg-emerald-50/50'
                        : isCurrent
                          ? 'border-chmsu-500 bg-chmsu-50/60 ring-2 ring-chmsu-500/15'
                          : isReturned
                            ? 'border-rose-300 bg-rose-50/60'
                            : 'border-slate-200 bg-slate-50/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Step {idx + 1}
                      </span>
                      {isDone && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                      {isCurrent && <Clock className="h-4 w-4 text-chmsu-700" />}
                      {isReturned && <RotateCcw className="h-4 w-4 text-rose-600" />}
                    </div>
                    <div className="mt-1.5 text-xs font-bold text-slate-900">{step.officeName}</div>
                    <div className="mt-0.5 text-[11px] text-slate-600">{step.stageLabel}</div>
                    {step.actedBy && (
                      <div className="mt-2 border-t border-slate-200/70 pt-2 text-[11px] text-slate-600">
                        <div className="font-semibold text-slate-800">{step.actedBy}</div>
                        {step.actedAt && <div>{formatDateTime(step.actedAt)}</div>}
                      </div>
                    )}
                    {step.signedFileName && (
                      <button
                        type="button"
                        onClick={() =>
                          downloadSignedFile({
                            trackingNumber: activeDoc.trackingNumber,
                            title: activeDoc.title,
                            signedFileName: step.signedFileName!,
                            signedStoredName: step.signedStoredName,
                            signedBy: step.actedBy || 'Office Approver',
                            signedAt: step.actedAt || activeDoc.updatedAt,
                            officeName: step.officeName,
                            remarks: step.remarks,
                          })
                        }
                        className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-chmsu-700 hover:underline cursor-pointer"
                      >
                        <FileCheck className="h-3.5 w-3.5" />
                        {step.signedFileName}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Movement Timeline & Compiled Attachments */}
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
              <h4 className="font-display text-sm font-bold text-slate-900">
                Movement Timeline ({activeDoc.movements.length} Events)
              </h4>
              <ol className="relative mt-4 space-y-4 border-l-2 border-chmsu-200 pl-5">
                {[...activeDoc.movements].reverse().map((mv, idx) => (
                  <li key={mv.id} className="relative">
                    <span
                      className={`absolute -left-[27px] top-1 flex h-3.5 w-3.5 rounded-full border-2 border-white ${
                        idx === 0 ? 'bg-chmsu-700 ring-2 ring-chmsu-200' : 'bg-chmsu-400'
                      }`}
                    />
                    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">{mv.action}</span>
                        <span className="text-[11px] font-medium text-slate-500">
                          {formatDateTime(mv.timestamp)}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-slate-600">
                        <strong>{mv.officeName}</strong> · {mv.actorName} ({mv.actorRole})
                      </div>
                      {mv.remarks && (
                        <p className="mt-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs text-slate-700 ring-1 ring-slate-200/70">
                          “{mv.remarks}”
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                        {typeof mv.durationInOfficeHours === 'number' && (
                          <span className="inline-flex items-center gap-1 font-semibold text-chmsu-800">
                            <Clock className="h-3 w-3" />
                            Processed in {formatDurationHours(mv.durationInOfficeHours)}
                          </span>
                        )}
                        {mv.signedFileName && (
                          <span className="inline-flex items-center gap-1 font-mono-code font-medium text-emerald-700">
                            <FileCheck className="h-3 w-3" />
                            {mv.signedFileName}
                          </span>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            {/* Compiled Attachments */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-chmsu-700" />
                <h4 className="font-display text-sm font-bold text-slate-900">
                  Compiled Attachments ({activeDoc.compiledAttachments.length})
                </h4>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Supporting or revised files linked under this tracking number through Duplicate
                Detection compilation.
              </p>

              {activeDoc.compiledAttachments.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-500">
                  No additional compiled files attached to this record yet.
                </div>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {activeDoc.compiledAttachments.map((att) => (
                    <div
                      key={att.id}
                      className="rounded-xl border border-chmsu-100 bg-chmsu-50/40 p-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-bold text-slate-900 break-all">{att.fileName}</div>
                        <button
                          type="button"
                          onClick={() =>
                            downloadStoredOrGeneratedFile({
                              storedFileName: att.storedFileName,
                              fileName: att.fileName,
                              trackingNumber: activeDoc.trackingNumber,
                              title: activeDoc.title,
                              signedBy: att.uploadedBy,
                              signedAt: att.uploadedAt,
                              officeName: activeDoc.originatingOfficeName,
                              remarks: att.note,
                            })
                          }
                          className="shrink-0 rounded-md border border-chmsu-200 bg-white px-2 py-0.5 text-[10px] font-bold text-chmsu-800 hover:bg-chmsu-700 hover:text-white cursor-pointer"
                        >
                          Download
                        </button>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {att.fileSize} · Linked by {att.uploadedBy}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-600">{att.note}</div>
                      <div className="mt-1 text-[10px] text-slate-400">
                        {formatDateTime(att.uploadedAt)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
      {/* Revise & Resubmit Modal */}
      {resubmitOpen && activeDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h3 className="font-display text-sm font-extrabold text-slate-900">
                  Revise &amp; Resubmit · {activeDoc.trackingNumber}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Will re-enter{' '}
                  {activeDoc.approvalPath[activeDoc.currentStepIndex]?.officeName ??
                    'Reviewing Office'}{' '}
                  for verification.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResubmitOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleResubmitSubmit} className="space-y-3.5 p-5 text-xs">
              {resubmitError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-800">
                  {resubmitError}
                </div>
              )}
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Document Title</label>
                <input
                  type="text"
                  required
                  value={resubmitTitle}
                  onChange={(e) => setResubmitTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Upload Revised File (Optional — keeps existing file if left blank)
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5 hover:border-chmsu-500">
                  <span className="flex items-center gap-2 truncate text-slate-700">
                    <UploadCloud className="h-4 w-4 shrink-0 text-chmsu-700" />
                    <span className="truncate">
                      {resubmitFile ? resubmitFile.name : `Current: ${activeDoc.fileName}`}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-chmsu-800 ring-1 ring-slate-200">
                    Choose File
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                    onChange={(e) => setResubmitFile(e.target.files?.[0] ?? null)}
                    className="hidden"
                  />
                </label>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Revision Notes / Response to Reviewer
                </label>
                <textarea
                  rows={3}
                  value={resubmitNotes}
                  onChange={(e) => setResubmitNotes(e.target.value)}
                  placeholder="Describe the revisions or attachments added..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResubmitOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resubmitBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-chmsu-700 px-4 py-2 font-bold text-white hover:bg-chmsu-800 disabled:opacity-60 cursor-pointer"
                >
                  {resubmitBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  Resubmit Document
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
