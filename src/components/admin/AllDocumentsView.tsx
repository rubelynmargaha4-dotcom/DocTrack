import React, { useMemo, useState } from 'react';
import {
  Download,
  Eye,
  FileSearch,
  FileText,
  Search,
  Trash2,
} from 'lucide-react';
import { useDocTrack } from '../../context/DocTrackContext';
import type { DocumentStatus } from '../../types/doctrack';
import { formatDurationHours, formatShortDate, hoursSince } from '../../utils/fileUtils';
import { DocumentStatusBadge, FolderBadge, PriorityBadge } from '../common/StatusBadge';

export const AllDocumentsView: React.FC = () => {
  const {
    documents,
    offices,
    openTrackingFor,
    previewStoredFile,
    downloadStoredOrGeneratedFile,
    deleteDocumentAsAdmin,
  } = useDocTrack();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | DocumentStatus>('ALL');
  const [officeFilter, setOfficeFilter] = useState<string>('ALL');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((doc) => {
      if (statusFilter !== 'ALL' && doc.status !== statusFilter) return false;
      if (officeFilter !== 'ALL') {
        const curOfficeId = doc.approvalPath[doc.currentStepIndex]?.officeId;
        if (doc.originatingOfficeId !== officeFilter && curOfficeId !== officeFilter) {
          return false;
        }
      }
      if (q) {
        const hay =
          `${doc.trackingNumber} ${doc.title} ${doc.documentType} ${doc.originatingOfficeName} ${doc.submittedByName} ${doc.currentHolderName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [documents, search, statusFilter, officeFilter]);

  const handleDelete = async (docId: string, trackingNumber: string) => {
    if (!window.confirm(`Permanently delete document record ${trackingNumber}?`)) return;
    setDeletingId(docId);
    try {
      await deleteDocumentAsAdmin(docId);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-chmsu-700" />
              <h2 className="font-display text-lg font-extrabold text-slate-900">
                Campus Document Registry ({documents.length})
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Search, inspect, preview, and manage all documents routed across campus offices.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tracking #, title, submitter..."
                className="rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 focus:border-chmsu-600 focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | DocumentStatus)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-chmsu-600 focus:bg-white focus:outline-none"
            >
              <option value="ALL">All Statuses</option>
              <option value="Awaiting Receipt">Awaiting Receipt</option>
              <option value="In Review">In Review</option>
              <option value="Approved">Approved</option>
              <option value="Completed">Completed</option>
              <option value="Returned">Returned</option>
            </select>
            <select
              value={officeFilter}
              onChange={(e) => setOfficeFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-chmsu-600 focus:bg-white focus:outline-none"
            >
              <option value="ALL">All Offices</option>
              {offices.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.code} — {o.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            {documents.length === 0
              ? 'No documents have been registered in the system yet.'
              : 'No documents match your current filter criteria.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Tracking # &amp; Title</th>
                  <th className="px-4 py-3">Originating Unit</th>
                  <th className="px-4 py-3">Current Holder</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((doc) => (
                  <tr key={doc.id} className="hover:bg-chmsu-50/25">
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono-code font-bold text-chmsu-800">
                          {doc.trackingNumber}
                        </span>
                        {doc.folderName && (
                          <FolderBadge name={doc.folderName} color={doc.folderColor} />
                        )}
                        <PriorityBadge priority={doc.priority} />
                      </div>
                      <div className="mt-0.5 font-semibold text-slate-900">{doc.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {doc.documentType} · {doc.submittedByName}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">{doc.originatingOfficeName}</td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-slate-800">{doc.currentHolderName}</div>
                      {doc.status !== 'Completed' && doc.status !== 'Returned' && (
                        <div className="text-[11px] text-slate-500">
                          In office: {formatDurationHours(hoursSince(doc.currentOfficeEnteredAt))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <DocumentStatusBadge status={doc.status} />
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-slate-500">
                      {formatShortDate(doc.updatedAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openTrackingFor(doc.trackingNumber)}
                          title="Inspect timeline"
                          className="inline-flex items-center gap-1 rounded-lg border border-chmsu-200 bg-chmsu-50 px-2.5 py-1 text-[11px] font-bold text-chmsu-800 hover:bg-chmsu-700 hover:text-white cursor-pointer"
                        >
                          <FileSearch className="h-3.5 w-3.5" />
                          Track
                        </button>
                        {doc.storedFileName && (
                          <button
                            type="button"
                            onClick={() => previewStoredFile(doc.storedFileName!, doc.fileName)}
                            title="Preview file"
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            downloadStoredOrGeneratedFile({
                              storedFileName: doc.storedFileName,
                              fileName: doc.fileName,
                              trackingNumber: doc.trackingNumber,
                              title: doc.title,
                              signedBy: doc.submittedByName,
                              signedAt: doc.submittedAt,
                              officeName: doc.originatingOfficeName,
                            })
                          }
                          title="Download file"
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === doc.id}
                          onClick={() => handleDelete(doc.id, doc.trackingNumber)}
                          title="Delete record"
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-rose-600 hover:border-rose-300 hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
