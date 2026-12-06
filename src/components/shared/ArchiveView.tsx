import React, { useMemo, useState } from 'react';
import {
  Archive,
  ChevronRight,
  Download,
  Eye,
  FileSearch,
  FileText,
  Folder,
  Lock,
  Search,
} from 'lucide-react';
import { useDocTrack } from '../../context/DocTrackContext';
import { formatDateTime } from '../../utils/fileUtils';
import {
  DocumentStatusBadge,
  FOLDER_COLOR_STYLES,
  FolderBadge,
  PriorityBadge,
} from '../common/StatusBadge';

export const ArchiveView: React.FC = () => {
  const {
    currentUser,
    documents,
    folders,
    offices,
    openTrackingFor,
    previewStoredFile,
    downloadSignedFile,
    downloadStoredOrGeneratedFile,
  } = useDocTrack();

  const [selectedFolderId, setSelectedFolderId] = useState<string>('ALL');
  const [selectedDocType, setSelectedDocType] = useState<string>('ALL');
  const [originFilter, setOriginFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  const archivedDocs = useMemo(() => {
    if (!currentUser) return [];
    return documents.filter((doc) => {
      // Only Completed / auto-archived documents appear in the Archive (never Returned/rejected)
      if (doc.status !== 'Completed' && !doc.archivedAt) return false;
      if (doc.status === 'Returned') return false;

      if (currentUser.role === 'admin') return true;
      if (currentUser.role === 'approver') {
        const involvedInPath = doc.approvalPath.some((st) => st.officeId === currentUser.officeId);
        return (
          involvedInPath ||
          doc.originatingOfficeId === currentUser.officeId ||
          doc.submittedByUserId === currentUser.id
        );
      }
      // Regular user: their own submissions or originating office
      return (
        doc.submittedByUserId === currentUser.id ||
        doc.originatingOfficeId === currentUser.officeId
      );
    });
  }, [documents, currentUser]);

  const activeFolder = folders.find((f) => f.id === selectedFolderId) ?? null;

  const docTypesInSelection = useMemo(() => {
    const scope =
      selectedFolderId === 'ALL'
        ? archivedDocs
        : selectedFolderId === 'UNASSIGNED'
          ? archivedDocs.filter((d) => !d.folderId)
          : archivedDocs.filter((d) => d.folderId === selectedFolderId);
    return Array.from(new Set(scope.map((d) => d.documentType))).sort();
  }, [archivedDocs, selectedFolderId]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return archivedDocs
      .filter((doc) => {
        if (selectedFolderId !== 'ALL') {
          if (selectedFolderId === 'UNASSIGNED') {
            if (doc.folderId) return false;
          } else if (doc.folderId !== selectedFolderId) {
            return false;
          }
        }
        if (selectedDocType !== 'ALL' && doc.documentType !== selectedDocType) return false;
        if (originFilter !== 'ALL' && doc.originatingOfficeId !== originFilter) return false;
        if (q) {
          const hay =
            `${doc.trackingNumber} ${doc.title} ${doc.documentType} ${doc.folderName ?? ''} ${doc.originatingOfficeName} ${doc.submittedByName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.archivedAt || b.updatedAt).getTime() -
          new Date(a.archivedAt || a.updatedAt).getTime()
      );
  }, [archivedDocs, selectedFolderId, selectedDocType, originFilter, search]);

  if (!currentUser) return null;

  const unassignedCount = archivedDocs.filter((d) => !d.folderId).length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-chmsu-950 via-chmsu-900 to-chmsu-800 p-5 text-white shadow-xs sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-0.5 text-[11px] font-semibold text-gold-200 ring-1 ring-white/15">
              <Lock className="h-3 w-3" />
              Read-Only Official Repository
            </div>
            <h2 className="mt-2 font-display text-xl font-extrabold tracking-tight sm:text-2xl">
              Completed Document Archive
            </h2>
            <p className="mt-1 text-xs text-chmsu-100/90 sm:text-sm">
              Documents are automatically archived inside their assigned folder upon final approval.
              Archived records are permanently read-only and available for viewing and download by
              authorized users.
            </p>
          </div>
          <div className="shrink-0 rounded-xl bg-white/10 px-4 py-3 text-center ring-1 ring-white/15">
            <div className="font-display text-2xl font-extrabold">{archivedDocs.length}</div>
            <div className="text-[11px] text-chmsu-100">Archived Records</div>
          </div>
        </div>
      </div>

      {/* Folder Cards Grid */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <Archive className="h-4 w-4 text-chmsu-700" />
            <button
              type="button"
              onClick={() => {
                setSelectedFolderId('ALL');
                setSelectedDocType('ALL');
              }}
              className="font-bold text-chmsu-800 hover:underline cursor-pointer"
            >
              Archive
            </button>
            {activeFolder && (
              <>
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                <button
                  type="button"
                  onClick={() => setSelectedDocType('ALL')}
                  className="font-bold text-slate-900 hover:underline cursor-pointer"
                >
                  {activeFolder.name}
                </button>
              </>
            )}
            {selectedFolderId === 'UNASSIGNED' && (
              <>
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                <span className="font-bold text-slate-900">General Archive</span>
              </>
            )}
            {selectedDocType !== 'ALL' && (
              <>
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                <span className="font-semibold text-slate-700">{selectedDocType}</span>
              </>
            )}
          </div>
          <span className="text-[11px] text-slate-500">
            Select a folder to browse archived records
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => {
              setSelectedFolderId('ALL');
              setSelectedDocType('ALL');
            }}
            className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition cursor-pointer ${
              selectedFolderId === 'ALL'
                ? 'border-chmsu-600 bg-chmsu-50 ring-2 ring-chmsu-600/15'
                : 'border-slate-200 bg-slate-50/50 hover:border-chmsu-300 hover:bg-white'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-chmsu-100 text-chmsu-800">
                <Archive className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-bold text-slate-900">All Folders</div>
                <div className="text-[11px] text-slate-500">
                  {archivedDocs.length} archived
                </div>
              </div>
            </div>
          </button>

          {folders.map((folder) => {
            const count = archivedDocs.filter((d) => d.folderId === folder.id).length;
            const style = FOLDER_COLOR_STYLES[folder.labelColor] ?? FOLDER_COLOR_STYLES.blue;
            const isSelected = selectedFolderId === folder.id;
            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => {
                  setSelectedFolderId(folder.id);
                  setSelectedDocType('ALL');
                }}
                className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition cursor-pointer ${
                  isSelected
                    ? 'border-chmsu-600 bg-chmsu-50/70 ring-2 ring-chmsu-600/15'
                    : `${style.cardBorder} bg-white`
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${style.iconBg}`}
                  >
                    <Folder className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-slate-900">{folder.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {count} {count === 1 ? 'document' : 'documents'}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}

          {unassignedCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelectedFolderId('UNASSIGNED');
                setSelectedDocType('ALL');
              }}
              className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition cursor-pointer ${
                selectedFolderId === 'UNASSIGNED'
                  ? 'border-chmsu-600 bg-chmsu-50 ring-2 ring-chmsu-600/15'
                  : 'border-slate-200 bg-slate-50/50 hover:border-slate-400 hover:bg-white'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-700">
                  <Folder className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-slate-900">General Archive</div>
                  <div className="text-[11px] text-slate-500">{unassignedCount} archived</div>
                </div>
              </div>
            </button>
          )}
        </div>

        {/* Document Type Sub-chips inside selected folder */}
        {docTypesInSelection.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Document Types:
            </span>
            <button
              type="button"
              onClick={() => setSelectedDocType('ALL')}
              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                selectedDocType === 'ALL'
                  ? 'border-chmsu-600 bg-chmsu-50 text-chmsu-900'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              All Types
            </button>
            {docTypesInSelection.map((dt) => (
              <button
                key={dt}
                type="button"
                onClick={() => setSelectedDocType(dt)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  selectedDocType === dt
                    ? 'border-chmsu-600 bg-chmsu-50 text-chmsu-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {dt}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Archived Documents Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-chmsu-700" />
            <h3 className="font-display text-sm font-extrabold text-slate-900">
              Archived Documents ({filteredDocs.length})
            </h3>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
              <Lock className="h-2.5 w-2.5" />
              Read-Only
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search archived records..."
                className="rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 focus:border-chmsu-600 focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={originFilter}
              onChange={(e) => setOriginFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-chmsu-600 focus:bg-white focus:outline-none"
            >
              <option value="ALL">All Origin Offices</option>
              {offices.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.code} — {o.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredDocs.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            {archivedDocs.length === 0
              ? 'No completed documents have been archived yet. Documents automatically move here once the final approver completes approval.'
              : 'No archived documents match your current folder or filter selection.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Tracking # &amp; Document</th>
                  <th className="px-4 py-3">Archive Path</th>
                  <th className="px-4 py-3">Origin</th>
                  <th className="px-4 py-3">Archived Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">View / Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredDocs.map((doc) => {
                  const previewTarget = doc.finalSignedStoredName || doc.storedFileName;
                  const previewName = doc.finalSignedFileName || doc.fileName;
                  return (
                    <tr key={doc.id} className="hover:bg-chmsu-50/25">
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono-code font-bold text-chmsu-800">
                            {doc.trackingNumber}
                          </span>
                          <PriorityBadge priority={doc.priority} />
                        </div>
                        <div className="mt-0.5 font-semibold text-slate-900">{doc.title}</div>
                        <div className="text-[11px] text-slate-500">{doc.documentType}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="space-y-1">
                          {doc.folderName ? (
                            <FolderBadge name={doc.folderName} color={doc.folderColor} />
                          ) : (
                            <span className="text-[11px] text-slate-400">General Archive</span>
                          )}
                          <div className="font-mono-code text-[10px] text-slate-400">
                            Archive → {doc.folderName || 'General'} → {doc.documentType}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-slate-800">
                          {doc.originatingOfficeName}
                        </div>
                        <div className="text-[11px] text-slate-500">{doc.submittedByName}</div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-600">
                        {formatDateTime(doc.archivedAt || doc.updatedAt)}
                      </td>
                      <td className="px-4 py-3.5">
                        <DocumentStatusBadge status={doc.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openTrackingFor(doc.trackingNumber)}
                            title="View full timeline"
                            className="inline-flex items-center gap-1 rounded-lg border border-chmsu-200 bg-chmsu-50 px-2.5 py-1 text-[11px] font-bold text-chmsu-800 hover:bg-chmsu-700 hover:text-white cursor-pointer"
                          >
                            <FileSearch className="h-3.5 w-3.5" />
                            View
                          </button>
                          {previewTarget && (
                            <button
                              type="button"
                              onClick={() => previewStoredFile(previewTarget, previewName)}
                              title="Preview file"
                              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (doc.finalSignedFileName) {
                                downloadSignedFile({
                                  trackingNumber: doc.trackingNumber,
                                  title: doc.title,
                                  signedFileName: doc.finalSignedFileName,
                                  signedStoredName: doc.finalSignedStoredName,
                                  signedBy: doc.finalSignedBy || 'Final Approving Officer',
                                  signedAt: doc.finalSignedAt || doc.updatedAt,
                                  officeName:
                                    doc.approvalPath[doc.approvalPath.length - 1]?.officeName ||
                                    'CHMSU Talisay Campus',
                                  remarks:
                                    doc.approvalPath[doc.approvalPath.length - 1]?.remarks,
                                });
                              } else {
                                downloadStoredOrGeneratedFile({
                                  storedFileName: doc.storedFileName,
                                  fileName: doc.fileName,
                                  trackingNumber: doc.trackingNumber,
                                  title: doc.title,
                                  signedBy: doc.submittedByName,
                                  signedAt: doc.submittedAt,
                                  officeName: doc.originatingOfficeName,
                                });
                              }
                            }}
                            title="Download final file"
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-800 cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download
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
