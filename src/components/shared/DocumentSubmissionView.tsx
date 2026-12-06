import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  FileCheck2,
  FilePlus2,
  FileText,
  Layers,
  Lock,
  ShieldAlert,
  UploadCloud,
  X,
} from 'lucide-react';
import { DOCUMENT_TYPES, REQUIRED_ACTIONS } from '../../constants/options';
import { useDocTrack } from '../../context/DocTrackContext';
import type {
  DocumentPriority,
  DocumentRecord,
  DuplicateMatchResult,
} from '../../types/doctrack';
import { formatDateTime } from '../../utils/fileUtils';
import { DocumentStatusBadge, FolderBadge } from '../common/StatusBadge';
import { ApprovalPathBuilder, type BuilderStep } from './ApprovalPathBuilder';

export const DocumentSubmissionView: React.FC = () => {
  const {
    currentUser,
    offices,
    documentTypes,
    duplicateRules,
    checkDuplicates,
    submitDocument,
    compileIntoExistingDocument,
    recordDuplicateCancel,
    openTrackingFor,
    pushToast,
  } = useDocTrack();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState('');
  const [selectedDocTypeId, setSelectedDocTypeId] = useState(documentTypes[0]?.id ?? '');
  const [documentType, setDocumentType] = useState(
    documentTypes[0]?.name ?? DOCUMENT_TYPES[0]
  );
  const [requiredAction, setRequiredAction] = useState(REQUIRED_ACTIONS[0]);
  const [originatingOfficeId, setOriginatingOfficeId] = useState(
    currentUser?.officeId ?? offices[0]?.id ?? ''
  );
  const [priority, setPriority] = useState<DocumentPriority>('Standard');
  const [isConfidential, setIsConfidential] = useState(false);

  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState('');
  const [selectedFileObj, setSelectedFileObj] = useState<File | null>(null);
  const [customFileHash, setCustomFileHash] = useState<string | undefined>(undefined);
  const [customFingerprint, setCustomFingerprint] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  const [approvalSteps, setApprovalSteps] = useState<BuilderStep[]>(() => {
    const defaultOffice = offices.find((o) => o.id !== currentUser?.officeId) ?? offices[0];
    return defaultOffice
      ? [{ uid: 'init-1', officeId: defaultOffice.id, stageLabel: 'Initial Review & Approval' }]
      : [];
  });

  useEffect(() => {
    if (documentTypes.length > 0) {
      const existing = documentTypes.find((dt) => dt.id === selectedDocTypeId);
      if (!existing) {
        setSelectedDocTypeId(documentTypes[0].id);
        setDocumentType(documentTypes[0].name);
      } else if (existing.name !== documentType) {
        setDocumentType(existing.name);
      }
    }
  }, [documentTypes, selectedDocTypeId, documentType]);

  const activeLinkedDocType = documentTypes.find((dt) => dt.id === selectedDocTypeId) ?? null;

  useEffect(() => {
    if (offices.length > 0 && !offices.some((o) => o.id === originatingOfficeId)) {
      setOriginatingOfficeId(currentUser?.officeId ?? offices[0].id);
    }
    if (offices.length > 0 && approvalSteps.length === 0) {
      const defaultOffice = offices.find((o) => o.id !== currentUser?.officeId) ?? offices[0];
      setApprovalSteps([
        { uid: `init-${Date.now()}`, officeId: defaultOffice.id, stageLabel: 'Initial Review & Approval' },
      ]);
    }
  }, [offices, currentUser?.officeId, originatingOfficeId, approvalSteps.length]);

  const [formError, setFormError] = useState('');

  // Duplicate Warning State
  const [duplicateMatch, setDuplicateMatch] = useState<DuplicateMatchResult | null>(null);
  const [showSeparateReasonBox, setShowSeparateReasonBox] = useState(false);
  const [separateReason, setSeparateReason] = useState('');
  const [separateReasonError, setSeparateReasonError] = useState('');

  // Confirmation State
  const [confirmedResult, setConfirmedResult] = useState<{
    mode: 'new' | 'compiled' | 'separate';
    document: DocumentRecord;
    compiledFileName?: string;
  } | null>(null);

  if (!currentUser) return null;

  const originatingOfficeName =
    offices.find((o) => o.id === originatingOfficeId)?.name ?? currentUser.officeName;
  const receivingOfficeId = approvalSteps[0]?.officeId ?? offices[0]?.id ?? '';

  const handleReceivingOfficeChange = (nextOfficeId: string) => {
    setApprovalSteps((prev) => {
      if (prev.length === 0) {
        return [{ uid: `step-${Date.now()}`, officeId: nextOfficeId, stageLabel: 'Initial Review' }];
      }
      return prev.map((st, idx) => (idx === 0 ? { ...st, officeId: nextOfficeId } : st));
    });
  };

  const processPickedFile = async (file: File) => {
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    const formatted = sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(2)} MB` : `${sizeKb} KB`;
    setFileName(file.name);
    setFileSize(formatted);
    setSelectedFileObj(file);
    setCustomFingerprint(undefined);
    setFormError('');

    try {
      if (window.crypto?.subtle) {
        const buf = await file.arrayBuffer();
        const digest = await window.crypto.subtle.digest('SHA-256', buf);
        const hex = Array.from(new Uint8Array(digest))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('')
          .slice(0, 24);
        setCustomFileHash(`sha256:${hex}`);
      } else {
        setCustomFileHash(undefined);
      }
    } catch {
      setCustomFileHash(undefined);
    }
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void processPickedFile(file);
  };

  const handleFileDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    void processPickedFile(file);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Please enter a document title.');
      return;
    }
    if (!fileName.trim() || !selectedFileObj) {
      setFormError('Please attach a document file before submitting.');
      return;
    }
    if (approvalSteps.length === 0) {
      setFormError('At least one office is required in the approval path.');
      return;
    }

    setFormError('');
    setSubmitting(true);

    try {
      const match = await checkDuplicates({
        title: title.trim(),
        documentType,
        fileName,
        fileSize,
        fileHash: customFileHash,
        contentFingerprint: customFingerprint,
        submitterOfficeId: originatingOfficeId,
      });

      if (match) {
        setDuplicateMatch(match);
        setShowSeparateReasonBox(false);
        setSeparateReason('');
        setSeparateReasonError('');
        return;
      }

      const created = await submitDocument({
        title: title.trim(),
        documentTypeId: activeLinkedDocType?.id,
        documentType: activeLinkedDocType?.name ?? documentType,
        requiredAction,
        originatingOfficeId,
        priority,
        isConfidential,
        fileName,
        fileSize,
        fileObject: selectedFileObj,
        fileHash: customFileHash,
        contentFingerprint: customFingerprint,
        approvalSteps: approvalSteps.map((s) => ({
          officeId: s.officeId,
          stageLabel: s.stageLabel,
        })),
      });

      setConfirmedResult({ mode: 'new', document: created });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to submit document.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelDuplicate = async () => {
    if (!duplicateMatch) return;
    setSubmitting(true);
    try {
      await recordDuplicateCancel({
        matchedTrackingNumber: duplicateMatch.matchedDocument.trackingNumber,
        fileName,
        layer: duplicateMatch.layer,
        similarityScore: duplicateMatch.similarityScore,
      });
      setDuplicateMatch(null);
      setShowSeparateReasonBox(false);
      setSeparateReason('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to record cancellation.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompileDuplicate = async () => {
    if (!duplicateMatch) return;
    setSubmitting(true);
    try {
      const updated = await compileIntoExistingDocument({
        targetDocumentId: duplicateMatch.matchedDocument.id,
        fileName,
        fileSize,
        fileObject: selectedFileObj,
        note: `Compiled supporting/revised copy for "${title.trim()}" via Duplicate Detection.`,
        layer: duplicateMatch.layer,
        similarityScore: duplicateMatch.similarityScore,
      });
      setDuplicateMatch(null);
      if (updated) {
        setConfirmedResult({
          mode: 'compiled',
          document: updated,
          compiledFileName: fileName,
        });
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to compile attachment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmSeparateRegistration = async () => {
    if (!duplicateMatch) return;
    if (separateReason.trim().length < 10) {
      setSeparateReasonError(
        'Please provide a clear justification (at least 10 characters) for registering separately.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitDocument({
        title: title.trim(),
        documentTypeId: activeLinkedDocType?.id,
        documentType: activeLinkedDocType?.name ?? documentType,
        requiredAction,
        originatingOfficeId,
        priority,
        isConfidential,
        fileName,
        fileSize,
        fileObject: selectedFileObj,
        fileHash: customFileHash,
        contentFingerprint: customFingerprint,
        approvalSteps: approvalSteps.map((s) => ({
          officeId: s.officeId,
          stageLabel: s.stageLabel,
        })),
        separateRegistrationReason: separateReason.trim(),
        duplicateMatchContext: duplicateMatch,
      });

      setDuplicateMatch(null);
      setShowSeparateReasonBox(false);
      setConfirmedResult({ mode: 'separate', document: created });
    } catch (err) {
      setSeparateReasonError(
        err instanceof Error ? err.message : 'Failed to register separately.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resetFormForNew = () => {
    setConfirmedResult(null);
    setTitle('');
    setFileName('');
    setFileSize('');
    setSelectedFileObj(null);
    setCustomFileHash(undefined);
    setCustomFingerprint(undefined);
    setSeparateReason('');
  };

  const copyTracking = (tracking: string) => {
    navigator.clipboard?.writeText(tracking);
    pushToast({
      type: 'info',
      title: 'Tracking number copied',
      description: tracking,
    });
  };

  if (confirmedResult) {
    const { mode, document: doc, compiledFileName } = confirmedResult;
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="rounded-2xl border-2 border-chmsu-300 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-chmsu-100 text-chmsu-700">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <span className="mt-3 rounded-full bg-chmsu-50 px-3 py-1 text-xs font-bold text-chmsu-800 ring-1 ring-chmsu-200">
              {mode === 'compiled'
                ? 'Duplicate Prevented · Compiled Under Existing Record'
                : mode === 'separate'
                  ? 'Registered Separately · Audit Justification Logged'
                  : 'Document Registered & Routed'}
            </span>
            <h2 className="mt-3 font-display text-2xl font-extrabold text-slate-900">
              {mode === 'compiled'
                ? 'File Linked to Existing Tracking Record'
                : 'Submission Confirmed!'}
            </h2>
            <p className="mt-1.5 max-w-lg text-sm text-slate-600">
              {mode === 'compiled'
                ? `Instead of creating a duplicate entry, ${compiledFileName} has been compiled under the existing CHMSU Talisay Campus record below.`
                : 'Your document has been logged in DocTrack and routed to the first office in your approval path.'}
            </p>

            {/* Official Tracking Number Card */}
            <div className="mt-6 w-full max-w-md rounded-2xl border border-chmsu-200 bg-chmsu-50/70 p-4">
              <div className="text-[11px] font-semibold uppercase tracking-widest text-chmsu-800">
                Official DocTrack Tracking Number
              </div>
              <div className="mt-1.5 flex items-center justify-center gap-2.5">
                <span className="font-mono-code text-2xl font-bold tracking-tight text-chmsu-950">
                  {doc.trackingNumber}
                </span>
                <button
                  type="button"
                  onClick={() => copyTracking(doc.trackingNumber)}
                  className="rounded-lg border border-chmsu-200 bg-white p-1.5 text-chmsu-700 hover:bg-chmsu-100 cursor-pointer"
                  title="Copy tracking number"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="mt-6 grid gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4 text-xs sm:grid-cols-2">
            <div>
              <span className="text-slate-500">Document Title</span>
              <div className="mt-0.5 font-bold text-slate-900">{doc.title}</div>
            </div>
            <div>
              <span className="text-slate-500">Type &amp; Folder Category</span>
              <div className="mt-1 flex flex-wrap items-center gap-2 font-semibold text-slate-800">
                <span>{doc.documentType}</span>
                {doc.folderName && <FolderBadge name={doc.folderName} color={doc.folderColor} />}
              </div>
            </div>
            <div>
              <span className="text-slate-500">Originating Office</span>
              <div className="mt-0.5 font-semibold text-slate-800">{doc.originatingOfficeName}</div>
            </div>
            <div>
              <span className="text-slate-500">Current Holder / Receiving Office</span>
              <div className="mt-0.5 font-semibold text-chmsu-800">{doc.currentHolderName}</div>
            </div>
            {doc.separateRegistrationReason && (
              <div className="sm:col-span-2 rounded-lg border border-purple-200 bg-purple-50 p-2.5 text-purple-900">
                <span className="font-bold">Recorded Separate-Registration Reason: </span>
                {doc.separateRegistrationReason}
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => openTrackingFor(doc.trackingNumber)}
              className="inline-flex items-center gap-2 rounded-xl bg-chmsu-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-chmsu-800 cursor-pointer"
            >
              Track This Document
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={resetFormForNew}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
            >
              <FilePlus2 className="h-4 w-4" />
              Submit Another Document
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <h2 className="font-display text-lg font-extrabold text-slate-900">
            {currentUser.role === 'approver'
              ? 'Register & Route Office Document'
              : 'Document Submission & Registration'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Complete document metadata, attach your file, configure the ordered approval path, and
            run automatic duplicate detection (active threshold: {duplicateRules.similarityThreshold}
            %).
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmitForm} className="space-y-6">
        {/* Document Metadata & File Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <h3 className="font-display text-base font-bold text-slate-900">
            1. Document Details & File Attachment
          </h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Document Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Travel Authority – Regional Academic Conference in Iloilo City"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-chmsu-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-chmsu-600/15"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Document Type
              </label>
              {documentTypes.length > 0 ? (
                <>
                  <select
                    value={selectedDocTypeId}
                    onChange={(e) => {
                      const picked = documentTypes.find((dt) => dt.id === e.target.value);
                      setSelectedDocTypeId(e.target.value);
                      if (picked) setDocumentType(picked.name);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                  >
                    {documentTypes.map((dt) => (
                      <option key={dt.id} value={dt.id}>
                        {dt.name}
                      </option>
                    ))}
                  </select>
                  {activeLinkedDocType && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
                      <span>Auto-assigned folder:</span>
                      <FolderBadge
                        name={activeLinkedDocType.folderName}
                        color={activeLinkedDocType.folderColor}
                      />
                      <span className="text-slate-400">
                        (Archive → {activeLinkedDocType.folderName})
                      </span>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <select
                    value={documentType}
                    onChange={(e) => setDocumentType(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                  >
                    {DOCUMENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[11px] text-slate-400">
                    No folder-linked document types configured by an administrator yet.
                  </p>
                </>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Required Action
              </label>
              <select
                value={requiredAction}
                onChange={(e) => setRequiredAction(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
              >
                {REQUIRED_ACTIONS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Originating Office
              </label>
              <select
                value={originatingOfficeId}
                onChange={(e) => setOriginatingOfficeId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
              >
                {offices.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({o.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Receiving Office (Step 1 of Approval Path)
              </label>
              <select
                value={receivingOfficeId}
                onChange={(e) => handleReceivingOfficeChange(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
              >
                {offices.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({o.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Priority Level
              </label>
              <div className="flex gap-2">
                {(['Standard', 'Urgent'] as DocumentPriority[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                      priority === p && !isConfidential
                        ? 'border-chmsu-600 bg-chmsu-50 text-chmsu-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-end">
              <label className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <span className="flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5 text-purple-600" />
                  Mark as Confidential Record
                </span>
                <input
                  type="checkbox"
                  checked={isConfidential}
                  onChange={(e) => setIsConfidential(e.target.checked)}
                  className="h-4 w-4 accent-chmsu-700"
                />
              </label>
            </div>

            {/* File Selection Zone */}
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Select Document File <span className="text-rose-500">*</span>
              </label>
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleFileDrop}
                className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-4 transition hover:border-chmsu-500"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                  onChange={handleFilePick}
                  className="hidden"
                />
                {fileName ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-chmsu-100 text-chmsu-700">
                        <FileCheck2 className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-slate-900">{fileName}</div>
                        <div className="text-xs text-slate-500">
                          {fileSize} · Ready for duplicate verification &amp; upload
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Replace File
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFileName('');
                          setFileSize('');
                          setSelectedFileObj(null);
                          setCustomFileHash(undefined);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center py-3 text-center">
                    <UploadCloud className="h-8 w-8 text-chmsu-600" />
                    <p className="mt-2 text-sm font-semibold text-slate-800">
                      Drag and drop a file here, or browse from your device
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Supported formats: PDF, DOC, DOCX, PNG, JPG (max 25 MB). SHA-256 hash and
                      similarity checks run automatically before registration.
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="rounded-xl bg-chmsu-700 px-4 py-2 text-xs font-bold text-white hover:bg-chmsu-800 cursor-pointer"
                      >
                        Browse Local File
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 2. Approval Path Builder */}
        <ApprovalPathBuilder
          originatingOfficeName={originatingOfficeName}
          steps={approvalSteps}
          onChange={setApprovalSteps}
        />

        {formError && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            {formError}
          </div>
        )}

        {/* Submit Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-xs">
          <div className="text-xs text-slate-600">
            Duplicate guard active:{' '}
            <strong className="text-slate-900">
              {[
                duplicateRules.exactFileEnabled && 'Exact-File',
                duplicateRules.sameContentEnabled && 'Same-Content',
                duplicateRules.nearDuplicateEnabled &&
                  `Near-Duplicate (≥${duplicateRules.similarityThreshold}%)`,
              ]
                .filter(Boolean)
                .join(' · ') || 'Disabled'}
            </strong>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-chmsu-700 px-6 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-chmsu-800 disabled:opacity-60 cursor-pointer"
          >
            <FilePlus2 className="h-4 w-4" />
            {submitting ? 'Submitting...' : 'Submit & Register Document'}
          </button>
        </div>
      </form>

      {/* Duplicate Detection Warning Modal */}
      {duplicateMatch && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-amber-300 bg-white shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-amber-200 bg-amber-50 px-6 py-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                  <ShieldAlert className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-base font-extrabold text-amber-950">
                      Potential Duplicate Document Detected
                    </h3>
                    <span className="rounded-full bg-amber-200/80 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
                      {duplicateMatch.layer === 'exact-file'
                        ? 'Layer 1: Exact-File Match'
                        : duplicateMatch.layer === 'same-content'
                          ? 'Layer 2: Same-Content Match'
                          : 'Layer 3: Near-Duplicate Match'}{' '}
                      · {duplicateMatch.similarityScore}%
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-amber-900/80">
                    Your registration matches an existing CHMSU Talisay Campus record. Choose how to
                    proceed — your decision will be recorded in the Audit Trail.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCancelDuplicate}
                className="rounded-lg p-1 text-amber-800 hover:bg-amber-200/60 cursor-pointer"
                aria-label="Close duplicate modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-6">
              {/* Privacy-Safe Notice if Confidential */}
              {duplicateMatch.privacyRedacted && (
                <div className="rounded-xl border border-purple-200 bg-purple-50 p-3.5 text-xs text-purple-950">
                  <div className="flex items-center gap-2 font-bold">
                    <Lock className="h-4 w-4 text-purple-700" />
                    Privacy-Safe Confidential Match Protection Active
                  </div>
                  <p className="mt-1 leading-relaxed text-purple-900/90">
                    The matched record is marked <strong>Confidential</strong> by another CHMSU office.
                    Document contents, exact filename, and review remarks are redacted. Coordinate with
                    the originating office if you believe this is a duplicate submission.
                  </p>
                </div>
              )}

              {/* Matching Record Details Card */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-chmsu-700" />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Matching Existing Record
                    </span>
                  </div>
                  <DocumentStatusBadge status={duplicateMatch.matchedDocument.status} />
                </div>

                <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
                  <div>
                    <span className="text-slate-500">Tracking Number</span>
                    <div className="font-mono-code text-sm font-bold text-chmsu-800">
                      {duplicateMatch.matchedDocument.trackingNumber}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">Originating Office</span>
                    <div className="font-semibold text-slate-800">
                      {duplicateMatch.matchedDocument.originatingOfficeName}
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-slate-500">Document Title</span>
                    <div className="font-bold text-slate-900">
                      {duplicateMatch.privacyRedacted
                        ? '[Redacted Confidential Record — Contact Originating Office]'
                        : duplicateMatch.matchedDocument.title}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">Registered File</span>
                    <div className="font-medium text-slate-800">
                      {duplicateMatch.privacyRedacted
                        ? 'Confidential_File_Redacted.pdf'
                        : `${duplicateMatch.matchedDocument.fileName} (${duplicateMatch.matchedDocument.fileSize})`}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">Submitted On</span>
                    <div className="font-medium text-slate-800">
                      {formatDateTime(duplicateMatch.matchedDocument.submittedAt)}
                    </div>
                  </div>
                </div>

                <div className="mt-3 border-t border-slate-200 pt-3">
                  <div className="text-[11px] font-bold text-slate-600">Why this was flagged:</div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-slate-600">
                    {duplicateMatch.matchReasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Three Decision Options */}
              <div className="space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Choose Registration Decision
                </div>

                <div className="grid gap-2.5 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={handleCancelDuplicate}
                    className="flex flex-col items-start rounded-xl border border-slate-200 bg-white p-3.5 text-left transition hover:border-slate-400 hover:bg-slate-50 cursor-pointer"
                  >
                    <span className="text-xs font-bold text-slate-900">1. Cancel Upload</span>
                    <span className="mt-1 text-[11px] text-slate-500">
                      Abort this submission and avoid creating a duplicate record.
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCompileDuplicate}
                    className="flex flex-col items-start rounded-xl border-2 border-chmsu-500 bg-chmsu-50/70 p-3.5 text-left transition hover:bg-chmsu-100 cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 text-xs font-bold text-chmsu-900">
                      <Layers className="h-3.5 w-3.5 text-chmsu-700" />
                      2. Link / Compile
                    </span>
                    <span className="mt-1 text-[11px] text-chmsu-800/85">
                      Attach this file under {duplicateMatch.matchedDocument.trackingNumber} as a
                      compiled document.
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowSeparateReasonBox(true);
                      setSeparateReasonError('');
                    }}
                    className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition cursor-pointer ${
                      showSeparateReasonBox
                        ? 'border-purple-600 bg-purple-50'
                        : 'border-slate-200 bg-white hover:border-purple-400 hover:bg-purple-50/40'
                    }`}
                  >
                    <span className="text-xs font-bold text-slate-900">
                      3. Register Separately
                    </span>
                    <span className="mt-1 text-[11px] text-slate-500">
                      Create a new tracking number with a mandatory audit reason.
                    </span>
                  </button>
                </div>

                {/* Mandatory Reason Input for Separate Registration */}
                {showSeparateReasonBox && (
                  <div className="mt-3 rounded-xl border border-purple-200 bg-purple-50/60 p-4">
                    <label className="block text-xs font-bold text-purple-950">
                      Required Reason for Separate Registration{' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <p className="mt-0.5 text-[11px] text-purple-900/80">
                      Explain why this request must receive a distinct tracking number (stored in
                      the Audit Trail).
                    </p>
                    <textarea
                      rows={3}
                      value={separateReason}
                      onChange={(e) => {
                        setSeparateReason(e.target.value);
                        setSeparateReasonError('');
                      }}
                      placeholder="e.g., Separate batch procurement for Lab Room 208 with distinct funding source and fiscal quarter..."
                      className="mt-2 w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-purple-600 focus:outline-none"
                    />
                    {separateReasonError && (
                      <div className="mt-1.5 text-xs font-semibold text-rose-700">
                        {separateReasonError}
                      </div>
                    )}
                    <div className="mt-3 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowSeparateReasonBox(false)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmSeparateRegistration}
                        className="rounded-lg bg-purple-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-purple-800 cursor-pointer"
                      >
                        Confirm Separate Registration
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
