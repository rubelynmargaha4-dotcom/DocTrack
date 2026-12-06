import React, { useState } from 'react';
import {
  AlertCircle,
  FileText,
  Folder,
  FolderPlus,
  Loader2,
  Pencil,
  Plus,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useDocTrack } from '../../context/DocTrackContext';
import type { DocumentTypeItem, FolderColor, FolderInfo } from '../../types/doctrack';
import { FOLDER_COLOR_STYLES, FolderBadge } from '../common/StatusBadge';

const COLOR_OPTIONS: FolderColor[] = [
  'blue',
  'green',
  'orange',
  'purple',
  'red',
  'teal',
  'amber',
  'slate',
];

export const FoldersTypesView: React.FC = () => {
  const {
    folders,
    documentTypes,
    documents,
    createFolder,
    updateFolder,
    deleteFolder,
    createDocumentType,
    updateDocumentType,
    deleteDocumentType,
  } = useDocTrack();

  const [pageError, setPageError] = useState('');

  // Folder Modal
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<FolderInfo | null>(null);
  const [folderName, setFolderName] = useState('');
  const [folderColor, setFolderColor] = useState<FolderColor>('blue');
  const [folderBusy, setFolderBusy] = useState(false);
  const [folderError, setFolderError] = useState('');

  // Document Type Modal
  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const [editingType, setEditingType] = useState<DocumentTypeItem | null>(null);
  const [typeName, setTypeName] = useState('');
  const [typeFolderId, setTypeFolderId] = useState('');
  const [typeBusy, setTypeBusy] = useState(false);
  const [typeError, setTypeError] = useState('');

  const openCreateFolder = () => {
    setEditingFolder(null);
    setFolderName('');
    setFolderColor('blue');
    setFolderError('');
    setFolderModalOpen(true);
  };

  const openEditFolder = (f: FolderInfo) => {
    setEditingFolder(f);
    setFolderName(f.name);
    setFolderColor(f.labelColor);
    setFolderError('');
    setFolderModalOpen(true);
  };

  const handleSaveFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFolderError('');
    if (!folderName.trim()) {
      setFolderError('Folder name is required.');
      return;
    }
    setFolderBusy(true);
    try {
      if (editingFolder) {
        await updateFolder(editingFolder.id, {
          name: folderName.trim(),
          labelColor: folderColor,
        });
      } else {
        await createFolder({
          name: folderName.trim(),
          labelColor: folderColor,
        });
      }
      setFolderModalOpen(false);
    } catch (err) {
      setFolderError(err instanceof Error ? err.message : 'Unable to save folder.');
    } finally {
      setFolderBusy(false);
    }
  };

  const handleDeleteFolder = async (folder: FolderInfo) => {
    if (!window.confirm(`Delete folder "${folder.name}"?`)) return;
    setPageError('');
    try {
      await deleteFolder(folder.id);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Unable to delete folder.');
    }
  };

  const openCreateType = () => {
    setEditingType(null);
    setTypeName('');
    setTypeFolderId(folders[0]?.id ?? '');
    setTypeError('');
    setTypeModalOpen(true);
  };

  const openEditType = (dt: DocumentTypeItem) => {
    setEditingType(dt);
    setTypeName(dt.name);
    setTypeFolderId(dt.folderId);
    setTypeError('');
    setTypeModalOpen(true);
  };

  const handleSaveType = async (e: React.FormEvent) => {
    e.preventDefault();
    setTypeError('');
    if (!typeName.trim() || !typeFolderId) {
      setTypeError('Document type name and linked folder are required.');
      return;
    }
    setTypeBusy(true);
    try {
      if (editingType) {
        await updateDocumentType(editingType.id, {
          name: typeName.trim(),
          folderId: typeFolderId,
        });
      } else {
        await createDocumentType({
          name: typeName.trim(),
          folderId: typeFolderId,
        });
      }
      setTypeModalOpen(false);
    } catch (err) {
      setTypeError(err instanceof Error ? err.message : 'Unable to save document type.');
    } finally {
      setTypeBusy(false);
    }
  };

  const handleDeleteType = async (dt: DocumentTypeItem) => {
    if (!window.confirm(`Delete document type "${dt.name}"?`)) return;
    setPageError('');
    try {
      await deleteDocumentType(dt.id);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Unable to delete document type.');
    }
  };

  return (
    <div className="space-y-6">
      {pageError && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{pageError}</span>
          </div>
          <button
            type="button"
            onClick={() => setPageError('')}
            className="text-rose-500 hover:text-rose-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* SECTION 1: Category Folders */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Folder className="h-5 w-5 text-chmsu-700" />
              <h2 className="font-display text-base font-extrabold text-slate-900">
                Category Folders ({folders.length})
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Create color-labeled folders (e.g., Requests, Letters and Memos, Reports, Forms and
              Official Papers, Proposals and Policies) used to classify submissions and organize the
              Archive.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateFolder}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-chmsu-700 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-chmsu-800 cursor-pointer"
          >
            <FolderPlus className="h-4 w-4" />
            Create Folder
          </button>
        </div>

        {folders.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No folders created yet. Click <strong>Create Folder</strong> to define your first
            document category and label color.
          </div>
        ) : (
          <div className="grid gap-3.5 p-5 sm:grid-cols-2 lg:grid-cols-3">
            {folders.map((folder) => {
              const style = FOLDER_COLOR_STYLES[folder.labelColor] ?? FOLDER_COLOR_STYLES.blue;
              const linkedTypeCount = documentTypes.filter((t) => t.folderId === folder.id).length;
              const totalDocsCount = documents.filter((d) => d.folderId === folder.id).length;
              const archivedCount = documents.filter(
                (d) => d.folderId === folder.id && (d.archivedAt || d.status === 'Completed')
              ).length;

              return (
                <div
                  key={folder.id}
                  className={`rounded-xl border bg-white p-4 shadow-2xs transition ${style.cardBorder}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${style.iconBg}`}
                      >
                        <Folder className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-slate-900">
                          {folder.name}
                        </div>
                        <div className="mt-0.5">
                          <FolderBadge name={style.label} color={folder.labelColor} />
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditFolder(folder)}
                        title="Edit folder"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-chmsu-700 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteFolder(folder)}
                        title="Delete folder"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                    <span>
                      <strong className="text-slate-800">{linkedTypeCount}</strong> doc{' '}
                      {linkedTypeCount === 1 ? 'type' : 'types'}
                    </span>
                    <span>
                      <strong className="text-slate-800">{totalDocsCount}</strong> docs (
                      <strong className="text-emerald-700">{archivedCount}</strong> archived)
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SECTION 2: Document Types Linked to Folders */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Tag className="h-5 w-5 text-chmsu-700" />
              <h2 className="font-display text-base font-extrabold text-slate-900">
                Document Types ({documentTypes.length})
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Link every document type to a folder (e.g., &ldquo;Request for Faculty Addition&rdquo;
              → Requests). When users pick a document type, its folder is assigned automatically.
            </p>
          </div>
          <button
            type="button"
            disabled={folders.length === 0}
            onClick={openCreateType}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-chmsu-700 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-chmsu-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Document Type
          </button>
        </div>

        {documentTypes.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            {folders.length === 0
              ? 'Create at least one category folder above before adding document types.'
              : 'No document types configured yet. Click Add Document Type to link your first document type to a folder.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Document Type</th>
                  <th className="px-4 py-3">Linked Folder (Auto-Assigned)</th>
                  <th className="px-4 py-3">Archive Destination Path</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {documentTypes.map((dt) => (
                  <tr key={dt.id} className="hover:bg-chmsu-50/25">
                    <td className="px-5 py-3.5 font-bold text-slate-900">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                        <span>{dt.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <FolderBadge name={dt.folderName} color={dt.folderColor} />
                    </td>
                    <td className="px-4 py-3.5 font-mono-code text-[11px] text-slate-500">
                      Archive → {dt.folderName} → {dt.name}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditType(dt)}
                          title="Edit document type"
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:border-chmsu-500 hover:text-chmsu-800 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteType(dt)}
                          title="Delete document type"
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-rose-600 hover:border-rose-300 hover:bg-rose-50 cursor-pointer"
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

      {/* Create / Edit Folder Modal */}
      {folderModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2">
                <Folder className="h-4 w-4 text-chmsu-700" />
                <h3 className="font-display text-sm font-extrabold text-slate-900">
                  {editingFolder ? 'Edit Folder' : 'Create Category Folder'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setFolderModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveFolder} className="space-y-4 p-5 text-xs">
              {folderError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-800">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  {folderError}
                </div>
              )}
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Folder Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  placeholder="e.g., Requests, Letters and Memos, Reports"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-2 block font-semibold text-slate-700">Label Color</label>
                <div className="grid grid-cols-4 gap-2">
                  {COLOR_OPTIONS.map((c) => {
                    const st = FOLDER_COLOR_STYLES[c];
                    const selected = folderColor === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setFolderColor(c)}
                        className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-[11px] font-semibold transition cursor-pointer ${
                          selected
                            ? 'border-chmsu-700 bg-chmsu-50 ring-2 ring-chmsu-600/20 text-slate-900'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <span className={`h-3 w-3 rounded-full shrink-0 ${st.dot}`} />
                        <span>{st.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5">
                <span className="text-slate-500">Badge Preview:</span>
                <FolderBadge name={folderName.trim() || 'Folder Name'} color={folderColor} size="md" />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setFolderModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={folderBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-chmsu-700 px-4 py-2 font-bold text-white hover:bg-chmsu-800 disabled:opacity-60 cursor-pointer"
                >
                  {folderBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {editingFolder ? 'Save Changes' : 'Create Folder'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit Document Type Modal */}
      {typeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2">
                <Tag className="h-4 w-4 text-chmsu-700" />
                <h3 className="font-display text-sm font-extrabold text-slate-900">
                  {editingType ? 'Edit Document Type' : 'Add Document Type'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTypeModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveType} className="space-y-4 p-5 text-xs">
              {typeError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-800">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  {typeError}
                </div>
              )}
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Document Type Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={typeName}
                  onChange={(e) => setTypeName(e.target.value)}
                  placeholder="e.g., Request for Faculty Addition"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Linked Folder <span className="text-rose-500">*</span>
                </label>
                <select
                  value={typeFolderId}
                  onChange={(e) => setTypeFolderId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                >
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({FOLDER_COLOR_STYLES[f.labelColor]?.label ?? f.labelColor})
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Users will automatically get this folder when submitting this document type.
                </p>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setTypeModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={typeBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-chmsu-700 px-4 py-2 font-bold text-white hover:bg-chmsu-800 disabled:opacity-60 cursor-pointer"
                >
                  {typeBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {editingType ? 'Save Changes' : 'Add Document Type'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
