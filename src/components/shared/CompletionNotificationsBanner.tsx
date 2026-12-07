import React from 'react';
import { BellRing, Check, Download, Eye, FileCheck2, FileSearch } from 'lucide-react';
import { useDocTrack } from '../../context/DocTrackContext';
import { formatDateTime } from '../../utils/fileUtils';

export const CompletionNotificationsBanner: React.FC = () => {
  const {
    currentUser,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    openTrackingFor,
    previewStoredFile,
    downloadSignedFile,
  } = useDocTrack();

  if (!currentUser) return null;

  const unreadOfficeNotifications = notifications.filter(
    (n) =>
      !n.isRead &&
      (n.recipientOfficeId === currentUser.officeId || n.recipientUserId === currentUser.id)
  );

  if (unreadOfficeNotifications.length === 0) return null;

  return (
    <div className="rounded-2xl border-2 border-emerald-300 bg-gradient-to-r from-emerald-50 via-white to-chmsu-50/70 p-5 shadow-xs space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
            <BellRing className="h-4 w-4" />
          </div>
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
              Final Approval Completed · Originating Office Notice
            </div>
            <h3 className="font-display text-sm font-extrabold text-slate-900">
              {unreadOfficeNotifications.length}{' '}
              {unreadOfficeNotifications.length === 1
                ? 'Document Has Finished All Approvals'
                : 'Documents Have Finished All Approvals'}
            </h3>
          </div>
        </div>
        {unreadOfficeNotifications.length > 1 && (
          <button
            type="button"
            onClick={() => void markAllNotificationsRead()}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" />
            Mark All Read
          </button>
        )}
      </div>

      <div className="space-y-2.5">
        {unreadOfficeNotifications.map((notif) => (
          <div
            key={notif.id}
            className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-emerald-100 px-2 py-0.5 font-mono-code text-[11px] font-bold text-emerald-900">
                  {notif.trackingNumber}
                </span>
                <span className="text-[11px] font-semibold text-slate-500">
                  {notif.documentType} · {formatDateTime(notif.createdAt)}
                </span>
              </div>
              <div className="text-sm font-bold text-slate-900">{notif.documentTitle}</div>
              <p className="text-xs text-slate-600">
                Approved by final office <strong>{notif.finalOfficeName}</strong> (
                {notif.finalSignedBy}). Final signed file:{' '}
                <span className="font-mono-code font-semibold text-emerald-800">
                  {notif.finalSignedFileName}
                </span>{' '}
                ({notif.finalSignedFileSize}).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {notif.finalSignedStoredName && (
                <button
                  type="button"
                  onClick={() => {
                    previewStoredFile(notif.finalSignedStoredName!, notif.finalSignedFileName);
                    void markNotificationRead(notif.id);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Review File
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  downloadSignedFile({
                    trackingNumber: notif.trackingNumber,
                    title: notif.documentTitle,
                    signedFileName: notif.finalSignedFileName,
                    signedStoredName: notif.finalSignedStoredName,
                    signedBy: notif.finalSignedBy,
                    signedAt: notif.createdAt,
                    officeName: notif.finalOfficeName,
                  });
                  void markNotificationRead(notif.id);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-800 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Download Final File
              </button>
              <button
                type="button"
                onClick={() => {
                  openTrackingFor(notif.trackingNumber);
                  void markNotificationRead(notif.id);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <FileSearch className="h-3.5 w-3.5" />
                Details
              </button>
              <button
                type="button"
                onClick={() => void markNotificationRead(notif.id)}
                title="Mark notification as read"
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <FileCheck2 className="h-3.5 w-3.5" />
                <span className="sr-only sm:not-sr-only">Mark Read</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
