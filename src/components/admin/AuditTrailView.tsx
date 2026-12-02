import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Download,
  Filter,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useDocTrack } from '../../context/DocTrackContext';
import type { AuditActionType } from '../../types/doctrack';
import { exportAuditLogsToCsv, formatDateTime } from '../../utils/fileUtils';
import { AuditActionBadge, RoleBadge } from '../common/StatusBadge';

const ACTION_OPTIONS: { value: 'ALL' | AuditActionType; label: string }[] = [
  { value: 'ALL', label: 'All Actions' },
  { value: 'REGISTER', label: 'Account Registration' },
  { value: 'LOGIN', label: 'Login' },
  { value: 'LOGOUT', label: 'Logout' },
  { value: 'UPLOAD', label: 'Upload / Submit' },
  { value: 'VIEW', label: 'Document View' },
  { value: 'APPROVE', label: 'Approve' },
  { value: 'RETURN', label: 'Return' },
  { value: 'EDIT', label: 'Edit / Signed File' },
  { value: 'RELEASE', label: 'Release' },
  { value: 'DUPLICATE_COMPILED', label: 'Duplicate Compiled' },
  { value: 'DUPLICATE_CANCELLED', label: 'Duplicate Cancelled' },
  { value: 'DUPLICATE_SEPARATE', label: 'Separate Registration' },
  { value: 'SETTINGS_UPDATE', label: 'Settings Update' },
];

export const AuditTrailView: React.FC = () => {
  const { auditLogs, pushToast } = useDocTrack();

  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<'ALL' | AuditActionType>('ALL');
  const [userFilter, setUserFilter] = useState<string>('ALL');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const uniqueUsers = useMemo(() => {
    const names = Array.from(new Set(auditLogs.map((l) => l.userName)));
    return names.sort();
  }, [auditLogs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (actionFilter !== 'ALL' && log.action !== actionFilter) return false;
      if (userFilter !== 'ALL' && log.userName !== userFilter) return false;

      const logDateStr = log.timestamp.slice(0, 10);
      if (startDate && logDateStr < startDate) return false;
      if (endDate && logDateStr > endDate) return false;

      if (q) {
        const detailsText = Object.values(log.details).join(' ').toLowerCase();
        const hay =
          `${log.id} ${log.userName} ${log.officeName} ${log.action} ${log.affectedRecord} ${log.summary} ${detailsText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [auditLogs, actionFilter, userFilter, startDate, endDate, search]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const clearFilters = () => {
    setSearch('');
    setActionFilter('ALL');
    setUserFilter('ALL');
    setStartDate('');
    setEndDate('');
  };

  const handleExportCsv = () => {
    exportAuditLogsToCsv(filteredLogs);
    pushToast({
      type: 'success',
      title: 'Filtered Audit Trail CSV exported',
      description: `${filteredLogs.length} matching activity record${filteredLogs.length === 1 ? '' : 's'} downloaded.`,
    });
  };

  const hasActiveFilters =
    Boolean(search) ||
    actionFilter !== 'ALL' ||
    userFilter !== 'ALL' ||
    Boolean(startDate) ||
    Boolean(endDate);

  return (
    <div className="space-y-5">
      {/* Header & Export */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-chmsu-700" />
              <h2 className="font-display text-lg font-extrabold text-slate-900">
                Audit Trail & Activity Logs
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Immutable ledger of uploads, document views, approvals, edits, releases, returns,
              duplicate decisions, and login/logout session events.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredLogs.length === 0}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-chmsu-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-chmsu-800 disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Export Filtered CSV ({filteredLogs.length})
          </button>
        </div>

        {/* Search & Filter Controls */}
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search user, record, office, remarks..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value as 'ALL' | AuditActionType)}
              aria-label="Filter by action"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-chmsu-600 focus:bg-white focus:outline-none"
            >
              {ACTION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
              aria-label="Filter by user"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-chmsu-600 focus:bg-white focus:outline-none"
            >
              <option value="ALL">All Users</option>
              {uniqueUsers.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Start date"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 focus:border-chmsu-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="End date"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 focus:border-chmsu-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5 text-chmsu-700" />
            Showing <strong>{filteredLogs.length}</strong> of <strong>{auditLogs.length}</strong>{' '}
            activity events · Click any row to expand structured event metadata.
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 font-semibold text-chmsu-700 hover:underline cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Clear all filters
            </button>
          )}
        </div>
      </div>

      {/* Expandable Logs Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {filteredLogs.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No audit events match your current search or filter criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="w-8 px-3 py-3" />
                  <th className="px-3 py-3">Timestamp</th>
                  <th className="px-3 py-3">User & Role</th>
                  <th className="px-3 py-3">Office</th>
                  <th className="px-3 py-3">Action</th>
                  <th className="px-3 py-3">Affected Record</th>
                  <th className="px-4 py-3">Event Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredLogs.map((log) => {
                  const isOpen = Boolean(expandedIds[log.id]);
                  return (
                    <React.Fragment key={log.id}>
                      <tr
                        onClick={() => toggleExpand(log.id)}
                        className="cursor-pointer transition hover:bg-chmsu-50/35"
                      >
                        <td className="px-3 py-3 text-slate-400">
                          {isOpen ? (
                            <ChevronDown className="h-4 w-4 text-chmsu-700" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </td>
                        <td className="px-3 py-3 font-mono-code text-[11px] text-slate-600 whitespace-nowrap">
                          {formatDateTime(log.timestamp)}
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-bold text-slate-900">{log.userName}</div>
                          <div className="mt-0.5">
                            <RoleBadge role={log.role} />
                          </div>
                        </td>
                        <td className="px-3 py-3 text-slate-700">{log.officeName}</td>
                        <td className="px-3 py-3">
                          <AuditActionBadge action={log.action} />
                        </td>
                        <td className="px-3 py-3 font-mono-code font-semibold text-chmsu-800 whitespace-nowrap">
                          {log.affectedRecord}
                        </td>
                        <td className="px-4 py-3 text-slate-700">{log.summary}</td>
                      </tr>

                      {isOpen && (
                        <tr className="bg-slate-50/80">
                          <td colSpan={7} className="px-6 py-4">
                            <div className="rounded-xl border border-slate-200 bg-white p-4">
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 text-[11px]">
                                <span className="font-bold uppercase tracking-wider text-chmsu-800">
                                  Structured Event Details · {log.id}
                                </span>
                                <span className="font-mono-code text-slate-500">
                                  ISO: {log.timestamp}
                                </span>
                              </div>
                              <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                                {Object.entries(log.details).map(([k, v]) => (
                                  <div
                                    key={k}
                                    className="rounded-lg bg-slate-50 px-3 py-2 text-[11px]"
                                  >
                                    <div className="font-semibold uppercase tracking-wider text-slate-400">
                                      {k.replace(/([A-Z])/g, ' $1').trim()}
                                    </div>
                                    <div className="mt-0.5 font-medium text-slate-900 break-words">
                                      {String(v)}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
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
