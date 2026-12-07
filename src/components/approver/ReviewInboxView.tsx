import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  ArrowUpDown,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileCheck2,
  FileDown,
  FileText,
  Filter,
  Inbox,
  Lock,
  Paperclip,
  RotateCcw,
  Send,
  UploadCloud,
  User,
} from 'lucide-react';
import { useDocTrack } from '../../context/DocTrackContext';
import type { DocumentPriority } from '../../types/doctrack';
import {
  formatDateTime,
  formatDurationHours,
  getActiveSigningCopy,
  hoursSince,
} from '../../utils/fileUtils';
import { DocumentStatusBadge, FolderBadge, PriorityBadge } from '../common/StatusBadge';

const PRIORITY_RANK: Record<DocumentPriority, number> = {
  Confidential: 3,
  Urgent: 2,
  Standard: 1,
};

interface ReviewInboxViewProps {
  initialTab?: 'needs-review' | 'finished';
}

export const ReviewInboxView: React.FC<ReviewInboxViewProps> = ({
  initialTab = 'needs-review',
}) => {
  const {
    currentUser,
    documents,
    offices,
    folders,
    finishedReviews,
    notificationRules,
    inboxSelectedDocId,
    setInboxSelectedDocId,
    acknowledgeReceipt,
    updateReviewRemarksDraft,
    approveCurrentStep,
    returnDocument,
    exportSigningCopyForDocument,
    attachSignedFileForDocument,
    releaseApprovedDocument,
    downloadSignedFile,
    downloadStoredOrGeneratedFile,
    previewStoredFile,
    recordDocumentView,
  } = useDocTrack();

  const [tab, setTab] = useState<'needs-review' | 'finished'>(initialTab);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(inboxSelectedDocId);
  const [folderFilter, setFolderFilter] = useState<string>('ALL');
  const [originFilter, setOriginFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'date-desc' | 'date-asc' | 'priority'>('date-desc');
  const [remarksError, setRemarksError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const signedFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (inboxSelectedDocId) {
      setSelectedDocId(inboxSelectedDocId);
    }
  }, [inboxSelectedDocId]);

  const rawNeedsReviewDocs = useMemo(() => {
    if (!currentUser) return [];
    return documents.filter((d) => {
      const curStep = d.approvalPath[d.currentStepIndex];
      return (
        curStep &&
        curStep.officeId === currentUser.officeId &&
        (d.status === 'Awaiting Receipt' || d.status === 'In Review' || d.status === 'Approved')
      );
    });
  }, [documents, currentUser]);

  const needsReviewDocs = useMemo(() => {
    const filtered = rawNeedsReviewDocs.filter((d) => {
      if (folderFilter !== 'ALL') {
        if (folderFilter === 'UNASSIGNED') {
          if (d.folderId) return false;
        } else if (d.folderId !== folderFilter) {
          return false;
        }
      }
      if (originFilter !== 'ALL' && d.originatingOfficeId !== originFilter) {
        return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'priority') {
        const diff = (PRIORITY_RANK[b.priority] ?? 0) - (PRIORITY_RANK[a.priority] ?? 0);
        if (diff !== 0) return diff;
        return new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime();
      }
      if (sortBy === 'date-asc') {
        return new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime();
      }
      return new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime();
    });
  }, [rawNeedsReviewDocs, folderFilter, originFilter, sortBy]);

  if (!currentUser) return null;

  const officeFinished = finishedReviews.filter((r) => r.officeId === currentUser.officeId);

  const selectedDoc =
    needsReviewDocs.find((d) => d.id === selectedDocId) ?? needsReviewDocs[0] ?? null;

  const handleSelectDoc = (docId: string) => {
    setSelectedDocId(docId);
    setInboxSelectedDocId(docId);
    setRemarksError('');
    const found = needsReviewDocs.find((d) => d.id === docId);
    if (found) recordDocumentView(found);
  };

  const handleSignedFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedDoc) return;
    const kb = Math.max(1, Math.round(file.size / 1024));
    const formatted = kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${kb} KB`;
    setActionBusy(true);
    try {
      await attachSignedFileForDocument(selectedDoc.id, file.name, formatted, file);
    } finally {
      setActionBusy(false);
      e.target.value = '';
    }
  };

  const handleApproveClick = async () => {
    if (!selectedDoc) return;
    setRemarksError('');
    setActionBusy(true);
    try {
      await approveCurrentStep(
        selectedDoc.id,
        selectedDoc.currentStepRemarksDraft?.trim() ||
          'Reviewed and approved per CHMSU Talisay Campus guidelines.'
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleReturnClick = async () => {
    if (!selectedDoc) return;
    const remarks = selectedDoc.currentStepRemarksDraft?.trim() ?? '';
    if (remarks.length < 8) {
      setRemarksError('Please enter clear return remarks (at least 8 characters) before returning.');
      return;
    }
    setRemarksError('');
    setActionBusy(true);
    try {
      await returnDocument(selectedDoc.id, remarks);
      setSelectedDocId(null);
      setInboxSelectedDocId(null);
    } finally {
      setActionBusy(false);
    }
  };

  const handleReleaseClick = async () => {
    if (!selectedDoc) return;
    setActionBusy(true);
    try {
      const res = await releaseApprovedDocument(selectedDoc.id);
      if (res.released) {
        setSelectedDocId(null);
        setInboxSelectedDocId(null);
      }
    } finally {
      setActionBusy(false);
    }
  };

  const nextOfficeInPath = selectedDoc
    ? selectedDoc.approvalPath[selectedDoc.currentStepIndex + 1]?.officeName ??
      (selectedDoc.folderName
        ? `Archive → ${selectedDoc.folderName} → ${selectedDoc.documentType}`
        : `Archive → ${selectedDoc.documentType}`)
    : '';

  const isStep1Approved = Boolean(selectedDoc?.currentStepApprovedDraft);
  const hasSignedFile = Boolean(selectedDoc?.currentStepSignedFileName);
  const canRelease = isStep1Approved && hasSignedFile;
  const activeSigningCopy = selectedDoc ? getActiveSigningCopy(selectedDoc) : null;
  const hasNextOffice = Boolean(
    selectedDoc && selectedDoc.currentStepIndex + 1 < selectedDoc.approvalPath.length
  );

  return (
    <div className="space-y-5">
      {/* Top View Switcher: Needs Review vs Finished Reviewed */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-extrabold text-slate-900">
            {currentUser.officeName} — Review & Signing Desk
          </h2>
          <p className="text-xs text-slate-500">
            Switch between active documents awaiting review and your finished reviewed archive.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setTab('needs-review')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
              tab === 'needs-review'
                ? 'bg-chmsu-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Inbox className="h-3.5 w-3.5" />
            Needs Review
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                tab === 'needs-review' ? 'bg-gold-400 text-chmsu-950' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {needsReviewDocs.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTab('finished')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
              tab === 'finished'
                ? 'bg-chmsu-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Archive className="h-3.5 w-3.5" />
            Finished Reviewed
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                tab === 'finished' ? 'bg-gold-400 text-chmsu-950' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {officeFinished.length}
            </span>
          </button>
        </div>
      </div>

      {/* VIEW 1: NEEDS REVIEW */}
      {tab === 'needs-review' && (
        <div className="space-y-4">
          {/* Approver Filter & Sort Bar */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <Filter className="h-4 w-4 text-chmsu-700" />
              <span>Filter &amp; Sort Queue</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                {needsReviewDocs.length} of {rawNeedsReviewDocs.length}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <div className="flex items-center gap-1.5">
                <label className="font-semibold text-slate-500">Folder:</label>
                <select
                  value={folderFilter}
                  onChange={(e) => setFolderFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-semibold text-slate-800 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                >
                  <option value="ALL">All Folders</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                  <option value="UNASSIGNED">Uncategorized</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <label className="font-semibold text-slate-500">Origin Office:</label>
                <select
                  value={originFilter}
                  onChange={(e) => setOriginFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-semibold text-slate-800 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                >
                  <option value="ALL">All Origin Offices</option>
                  {offices.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.code} — {o.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
                <label className="font-semibold text-slate-500">Sort by:</label>
                <select
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(e.target.value as 'date-desc' | 'date-asc' | 'priority')
                  }
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-semibold text-slate-800 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                >
                  <option value="date-desc">Date Submitted (Newest)</option>
                  <option value="date-asc">Date Submitted (Oldest)</option>
                  <option value="priority">Priority (Highest First)</option>
                </select>
              </div>

              {(folderFilter !== 'ALL' || originFilter !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setFolderFilter('ALL');
                    setOriginFilter('ALL');
                  }}
                  className="font-semibold text-chmsu-700 hover:underline cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-12">
            {/* Left Document Queue List */}
            <div className="space-y-2.5 lg:col-span-4">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Active Queue ({needsReviewDocs.length})
              </div>

              {needsReviewDocs.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
                  <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600" />
                  <div className="mt-2 font-display text-sm font-bold text-slate-900">
                    {rawNeedsReviewDocs.length === 0 ? 'Inbox Clear!' : 'No Matching Documents'}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {rawNeedsReviewDocs.length === 0
                      ? `All documents assigned to ${currentUser.officeName} have been processed.`
                      : 'Try clearing or adjusting your Folder or Origin Office filters above.'}
                  </p>
                </div>
              ) : (
                needsReviewDocs.map((doc) => {
                  const isSelected = selectedDoc?.id === doc.id;
                  const hrs = hoursSince(doc.currentOfficeEnteredAt);
                  const delayed = hrs >= notificationRules.initialReminderHours;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => handleSelectDoc(doc.id)}
                      className={`w-full rounded-2xl border p-4 text-left transition cursor-pointer ${
                        isSelected
                          ? 'border-chmsu-600 bg-chmsu-50/60 shadow-xs ring-2 ring-chmsu-600/15'
                          : 'border-slate-200 bg-white hover:border-chmsu-300'
                      }`}
                    >
                      {/* Row 1: Tracking Number + Current Status */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono-code text-xs font-bold text-chmsu-800">
                          {doc.trackingNumber}
                        </span>
                        <DocumentStatusBadge status={doc.status} />
                      </div>

                      {/* Row 2: Folder Label (colored tag) + Priority */}
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {doc.folderName && (
                          <FolderBadge name={doc.folderName} color={doc.folderColor} />
                        )}
                        <PriorityBadge priority={doc.priority} />
                      </div>

                      {/* Row 3: Title & Document Type */}
                      <div className="mt-2 line-clamp-2 text-sm font-bold text-slate-900">
                        {doc.title}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold text-chmsu-800">
                        <FileText className="h-3 w-3 shrink-0" />
                        <span className="truncate">{doc.documentType}</span>
                      </div>

                      {/* Row 4: Origin (Office + Sender) & Date Submitted */}
                      <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
                        <div className="flex items-center gap-1.5">
                          <User className="h-3 w-3 shrink-0 text-slate-400" />
                          <span className="truncate">
                            <strong>Origin:</strong> {doc.originatingOfficeName} ·{' '}
                            {doc.submittedByName}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Calendar className="h-3 w-3 shrink-0 text-slate-400" />
                            {formatDateTime(doc.submittedAt)}
                          </span>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 font-semibold ${
                              delayed ? 'text-rose-700' : 'text-slate-500'
                            }`}
                          >
                            {delayed ? (
                              <AlertTriangle className="h-3 w-3" />
                            ) : (
                              <Clock className="h-3 w-3" />
                            )}
                            {formatDurationHours(hrs)}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Right Inspection & 3-Step Signing Workflow */}
            <div className="lg:col-span-8">
              {!selectedDoc ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                  Select a document from the queue to inspect metadata and begin the signing workflow.
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Metadata Inspector Card */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-lg bg-chmsu-50 px-2.5 py-1 font-mono-code text-xs font-bold text-chmsu-900 ring-1 ring-chmsu-200">
                            {selectedDoc.trackingNumber}
                          </span>
                          <DocumentStatusBadge status={selectedDoc.status} />
                          {selectedDoc.folderName && (
                            <FolderBadge
                              name={selectedDoc.folderName}
                              color={selectedDoc.folderColor}
                            />
                          )}
                          <PriorityBadge priority={selectedDoc.priority} />
                        </div>
                        <h3 className="mt-2.5 font-display text-lg font-extrabold text-slate-900">
                          {selectedDoc.title}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Submitted {formatDateTime(selectedDoc.submittedAt)} · {selectedDoc.documentType}
                        </p>
                      </div>

                    {selectedDoc.status === 'Awaiting Receipt' && (
                      <button
                        type="button"
                        onClick={() => acknowledgeReceipt(selectedDoc.id)}
                        className="rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700 cursor-pointer"
                      >
                        Acknowledge Office Receipt
                      </button>
                    )}
                  </div>

                  <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 text-xs sm:grid-cols-2">
                    <div>
                      <span className="text-slate-500">Document Type & Required Action</span>
                      <div className="font-semibold text-slate-900">
                        {selectedDoc.documentType} · {selectedDoc.requiredAction}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500">Originating Office & Submitter</span>
                      <div className="font-semibold text-slate-900">
                        {selectedDoc.originatingOfficeName} ({selectedDoc.submittedByName})
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500">
                        {activeSigningCopy?.isFromPreviousOffice
                          ? `Current Signing Copy (Signed by ${activeSigningCopy.previousOfficeName})`
                          : 'Attached File (Signing Copy)'}
                      </span>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            downloadStoredOrGeneratedFile({
                              storedFileName: activeSigningCopy?.storedFileName,
                              fileName: activeSigningCopy?.fileName ?? selectedDoc.fileName,
                              trackingNumber: selectedDoc.trackingNumber,
                              title: selectedDoc.title,
                              signedBy: activeSigningCopy?.signedBy ?? selectedDoc.submittedByName,
                              signedAt: activeSigningCopy?.signedAt ?? selectedDoc.submittedAt,
                              officeName:
                                activeSigningCopy?.previousOfficeName ??
                                selectedDoc.originatingOfficeName,
                            })
                          }
                          className="flex items-center gap-1.5 font-semibold text-chmsu-800 hover:underline cursor-pointer text-left"
                        >
                          <Paperclip className="h-3.5 w-3.5 shrink-0" />
                          {activeSigningCopy?.fileName ?? selectedDoc.fileName} (
                          {activeSigningCopy?.fileSize ?? selectedDoc.fileSize})
                        </button>
                        {activeSigningCopy?.storedFileName && (
                          <button
                            type="button"
                            onClick={() =>
                              previewStoredFile(
                                activeSigningCopy.storedFileName!,
                                activeSigningCopy.fileName
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Eye className="h-3 w-3" />
                            Preview
                          </button>
                        )}
                      </div>
                      {activeSigningCopy?.isFromPreviousOffice && (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          <span>Original submission:</span>
                          <button
                            type="button"
                            onClick={() =>
                              downloadStoredOrGeneratedFile({
                                storedFileName: selectedDoc.storedFileName,
                                fileName: selectedDoc.fileName,
                                trackingNumber: selectedDoc.trackingNumber,
                                title: selectedDoc.title,
                                signedBy: selectedDoc.submittedByName,
                                signedAt: selectedDoc.submittedAt,
                                officeName: selectedDoc.originatingOfficeName,
                              })
                            }
                            className="font-medium text-slate-700 hover:text-chmsu-800 hover:underline cursor-pointer"
                          >
                            {selectedDoc.fileName} ({selectedDoc.fileSize})
                          </button>
                        </div>
                      )}
                    </div>
                    <div>
                      <span className="text-slate-500">Current Stage & Time in Office</span>
                      <div className="font-semibold text-slate-900">
                        Step {selectedDoc.currentStepIndex + 1} of {selectedDoc.approvalPath.length}:{' '}
                        {selectedDoc.approvalPath[selectedDoc.currentStepIndex]?.stageLabel} (
                        {formatDurationHours(hoursSince(selectedDoc.currentOfficeEnteredAt))})
                      </div>
                    </div>
                  </div>

                  {/* Next Office Preview Bar */}
                  <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-chmsu-100 bg-chmsu-50/60 px-3.5 py-2.5 text-xs">
                    <Building2 className="h-4 w-4 text-chmsu-700" />
                    <span className="font-semibold text-slate-600">Next Office in Path:</span>
                    <span className="font-bold text-chmsu-900">{nextOfficeInPath}</span>
                  </div>
                </div>

                {/* THREE-STEP SIGNING & RELEASE WORKFLOW */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h4 className="font-display text-base font-extrabold text-slate-900">
                        Three-Step Approval, Signing & Release Workflow
                      </h4>
                      <p className="text-xs text-slate-500">
                        Complete Steps 1 and 2 before releasing this document to the next office.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-bold">
                      <span
                        className={`rounded-full px-2 py-0.5 ${
                          isStep1Approved
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        1. Approve
                      </span>
                      <ArrowRight className="h-3 w-3 text-slate-400" />
                      <span
                        className={`rounded-full px-2 py-0.5 ${
                          hasSignedFile
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        2. Signed File
                      </span>
                      <ArrowRight className="h-3 w-3 text-slate-400" />
                      <span
                        className={`rounded-full px-2 py-0.5 ${
                          canRelease
                            ? 'bg-chmsu-100 text-chmsu-900'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        3. Release
                      </span>
                    </div>
                  </div>

                  {/* STEP 1: Review Remarks + Approve or Return */}
                  <div
                    className={`rounded-xl border p-4 ${
                      isStep1Approved
                        ? 'border-emerald-200 bg-emerald-50/40'
                        : 'border-slate-200 bg-slate-50/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                            isStep1Approved
                              ? 'bg-emerald-600 text-white'
                              : 'bg-chmsu-700 text-white'
                          }`}
                        >
                          1
                        </span>
                        <span className="text-sm font-bold text-slate-900">
                          Review & Decision (Approve or Return)
                        </span>
                      </div>
                      {isStep1Approved && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                          <CheckCircle2 className="h-4 w-4" />
                          Approved
                        </span>
                      )}
                    </div>

                    <label className="mt-3 block text-xs font-semibold text-slate-700">
                      Review Remarks (required when returning; recorded on movement history)
                    </label>
                    <textarea
                      rows={2}
                      value={selectedDoc.currentStepRemarksDraft ?? ''}
                      onChange={(e) => {
                        updateReviewRemarksDraft(selectedDoc.id, e.target.value);
                        setRemarksError('');
                      }}
                      placeholder="Enter endorsement notes, compliance conditions, or revision instructions..."
                      className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-chmsu-600 focus:outline-none"
                    />
                    {remarksError && (
                      <div className="mt-1.5 text-xs font-semibold text-rose-700">
                        {remarksError}
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleApproveClick}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-chmsu-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-chmsu-800 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {isStep1Approved ? 'Update Approval Remarks' : 'Approve Document'}
                      </button>
                      <button
                        type="button"
                        onClick={handleReturnClick}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-4 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-50 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Return to Originator
                      </button>
                    </div>
                  </div>

                  {/* STEP 2: Export Signing Copy & Upload Signed Scan */}
                  <div
                    className={`rounded-xl border p-4 ${
                      hasSignedFile
                        ? 'border-emerald-200 bg-emerald-50/40'
                        : 'border-slate-200 bg-slate-50/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                            hasSignedFile
                              ? 'bg-emerald-600 text-white'
                              : 'bg-chmsu-700 text-white'
                          }`}
                        >
                          2
                        </span>
                        <span className="text-sm font-bold text-slate-900">
                          Export Signing Copy & Select Signed File
                        </span>
                      </div>
                      {hasSignedFile && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                          <FileCheck2 className="h-4 w-4" />
                          Signed File Attached
                        </span>
                      )}
                    </div>

                    <p className="mt-1.5 text-xs text-slate-600">
                      {activeSigningCopy?.isFromPreviousOffice ? (
                        <>
                          Download the signed file uploaded by{' '}
                          <strong>{activeSigningCopy.previousOfficeName}</strong> (Step{' '}
                          {activeSigningCopy.previousStepNumber}), which already contains their
                          signature. Add your office&apos;s signature, then upload the updated
                          signed file below
                          {hasNextOffice
                            ? ' so it becomes the signing copy for the next office.'
                            : ' to finalize and archive the completed document.'}
                        </>
                      ) : (
                        <>
                          Download the submitted file as your signing copy, add your office&apos;s
                          signature, then upload the signed file below
                          {hasNextOffice
                            ? ' so it becomes the signing copy for the next office in the path.'
                            : ' to finalize and archive the completed document.'}
                        </>
                      )}
                    </p>

                    {activeSigningCopy && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-chmsu-200/80 bg-white px-3.5 py-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="h-4 w-4 shrink-0 text-chmsu-700" />
                          <div className="min-w-0">
                            <div className="truncate font-mono-code font-semibold text-slate-900">
                              {activeSigningCopy.fileName}{' '}
                              <span className="font-sans font-normal text-slate-500">
                                ({activeSigningCopy.fileSize})
                              </span>
                            </div>
                            <div className="text-[11px] text-chmsu-800">
                              {activeSigningCopy.sourceLabel}
                            </div>
                          </div>
                        </div>
                        {activeSigningCopy.storedFileName && (
                          <button
                            type="button"
                            onClick={() =>
                              previewStoredFile(
                                activeSigningCopy.storedFileName!,
                                activeSigningCopy.fileName
                              )
                            }
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Preview Copy
                          </button>
                        )}
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => exportSigningCopyForDocument(selectedDoc.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-chmsu-300 bg-white px-3.5 py-2 text-xs font-bold text-chmsu-800 hover:bg-chmsu-50 cursor-pointer"
                      >
                        <FileDown className="h-4 w-4" />
                        {selectedDoc.currentStepSigningCopyExported
                          ? 'Download Signing Copy Again'
                          : 'Export Signing Copy'}
                      </button>

                      <input
                        ref={signedFileInputRef}
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        onChange={handleSignedFilePick}
                        className="hidden"
                      />

                      <button
                        type="button"
                        onClick={() => signedFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                      >
                        <UploadCloud className="h-4 w-4 text-chmsu-700" />
                        {hasSignedFile ? 'Replace Signed File' : 'Select Signed File'}
                      </button>
                    </div>

                    {selectedDoc.currentStepSignedFileName && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileCheck2 className="h-4 w-4 shrink-0 text-emerald-600" />
                          <span className="truncate font-mono-code font-semibold text-slate-900">
                            {selectedDoc.currentStepSignedFileName}
                          </span>
                          <span className="text-slate-500">
                            ({selectedDoc.currentStepSignedFileSize})
                          </span>
                        </div>
                        <span className="text-[11px] font-bold text-emerald-700">
                          Ready for release
                        </span>
                      </div>
                    )}
                  </div>

                  {/* STEP 3: Release Document */}
                  <div
                    className={`rounded-xl border p-4 ${
                      canRelease
                        ? 'border-chmsu-400 bg-chmsu-50/70'
                        : 'border-slate-200 bg-slate-50/40'
                    }`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                              canRelease
                                ? 'bg-chmsu-700 text-white'
                                : 'bg-slate-300 text-slate-700'
                            }`}
                          >
                            3
                          </span>
                          <span className="text-sm font-bold text-slate-900">
                            Release to Next Office
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-600">
                          Destination: <strong>{nextOfficeInPath}</strong>
                        </p>
                        {!canRelease && (
                          <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-amber-800">
                            <Lock className="h-3.5 w-3.5" />
                            Requires both Step 1 (Approval) and Step 2 (Signed File Selection) to
                            unlock release.
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={!canRelease || actionBusy}
                        onClick={handleReleaseClick}
                        className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-chmsu-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-chmsu-800 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <Send className="h-4 w-4" />
                        {actionBusy ? 'Processing...' : 'Release Document'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
        </div>
      )}

      {/* VIEW 2: FINISHED REVIEW ARCHIVE */}
      {tab === 'finished' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">Total Finished Reviews</div>
              <div className="mt-1 font-display text-2xl font-extrabold text-slate-900">
                {officeFinished.length}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">Approved & Released</div>
              <div className="mt-1 font-display text-2xl font-extrabold text-emerald-700">
                {officeFinished.filter((f) => f.decision === 'Approved & Released').length}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">Returned for Revision</div>
              <div className="mt-1 font-display text-2xl font-extrabold text-rose-700">
                {officeFinished.filter((f) => f.decision === 'Returned').length}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="font-display text-base font-bold text-slate-900">
                Finished Reviewed Documents Archive
              </h3>
              <p className="text-xs text-slate-500">
                Completed reviews by {currentUser.officeName} with archived signed filenames,
                destination offices, and signed-copy downloads.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-3">Document & Remarks</th>
                    <th className="px-4 py-3">Decision</th>
                    <th className="px-4 py-3">Signed Filename</th>
                    <th className="px-4 py-3">Destination Office</th>
                    <th className="px-4 py-3">Reviewed On</th>
                    <th className="px-5 py-3 text-right">Download</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {officeFinished.map((rec) => (
                    <tr key={rec.id} className="hover:bg-chmsu-50/30">
                      <td className="px-5 py-3.5">
                        <div className="font-mono-code font-bold text-chmsu-800">
                          {rec.trackingNumber}
                        </div>
                        <div className="mt-0.5 text-sm font-semibold text-slate-900">
                          {rec.documentTitle}
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500">
                          Origin: {rec.originatingOfficeName} · “{rec.remarks}”
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${
                            rec.decision === 'Approved & Released'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-rose-200 bg-rose-50 text-rose-800'
                          }`}
                        >
                          {rec.decision}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        {rec.signedFileName ? (
                          <div>
                            <div className="font-mono-code font-semibold text-slate-800">
                              {rec.signedFileName}
                            </div>
                            <div className="text-[11px] text-slate-500">{rec.signedFileSize}</div>
                          </div>
                        ) : (
                          <span className="text-slate-400">N/A (Returned)</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-800">
                        {rec.destinationOfficeName}
                      </td>
                      <td className="px-4 py-3.5 text-slate-500 whitespace-nowrap">
                        {formatDateTime(rec.reviewedAt)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {rec.signedFileName ? (
                          <button
                            type="button"
                            onClick={() =>
                              downloadSignedFile({
                                trackingNumber: rec.trackingNumber,
                                title: rec.documentTitle,
                                signedFileName: rec.signedFileName!,
                                signedStoredName: rec.signedStoredName,
                                signedBy: rec.reviewedBy,
                                signedAt: rec.reviewedAt,
                                officeName: rec.officeName,
                                remarks: rec.remarks,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-chmsu-200 bg-chmsu-50 px-3 py-1.5 text-xs font-bold text-chmsu-800 transition hover:bg-chmsu-700 hover:text-white cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Signed File
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
