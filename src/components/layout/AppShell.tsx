import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  BarChart3,
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  ClipboardList,
  CopyCheck,
  Download,
  Eye,
  FilePlus2,
  FileSearch,
  FileText,
  Folder,
  GitBranch,
  Inbox,
  Info,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { useDocTrack } from '../../context/DocTrackContext';
import type { NavSection } from '../../types/doctrack';
import { formatDateTime } from '../../utils/fileUtils';
import { ChmsuSeal, RoleBadge } from '../common/StatusBadge';

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ReactNode;
  badge?: number;
}

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    currentUser,
    activeNav,
    setActiveNav,
    documents,
    finishedReviews,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    previewStoredFile,
    downloadSignedFile,
    signOut,
    refreshState,
    updateProfile,
    changePassword,
    openTrackingFor,
    toasts,
    dismissToast,
  } = useDocTrack();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickTrack, setQuickTrack] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!notifOpen) return;
    const handleClickOutside = (ev: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(ev.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [notifOpen]);

  // Account Settings Modal
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [profileTitle, setProfileTitle] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmNewPw, setConfirmNewPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');

  if (!currentUser) return null;

  const officeInboxCount = documents.filter((d) => {
    const curStep = d.approvalPath[d.currentStepIndex];
    return (
      curStep &&
      curStep.officeId === currentUser.officeId &&
      (d.status === 'Awaiting Receipt' || d.status === 'In Review' || d.status === 'Approved')
    );
  }).length;

  const officeFinishedCount = finishedReviews.filter(
    (r) => r.officeId === currentUser.officeId
  ).length;

  const myNotifications = notifications.filter(
    (n) =>
      n.recipientOfficeId === currentUser.officeId || n.recipientUserId === currentUser.id
  );
  const unreadNotifCount = myNotifications.filter((n) => !n.isRead).length;

  const archivedCount = documents.filter((d) => {
    if (d.status !== 'Completed' && !d.archivedAt) return false;
    if (d.status === 'Returned') return false;
    if (currentUser.role === 'admin') return true;
    if (currentUser.role === 'approver') {
      return (
        d.approvalPath.some((st) => st.officeId === currentUser.officeId) ||
        d.originatingOfficeId === currentUser.officeId ||
        d.submittedByUserId === currentUser.id
      );
    }
    return d.submittedByUserId === currentUser.id || d.originatingOfficeId === currentUser.officeId;
  }).length;

  const navItems: NavItem[] =
    currentUser.role === 'regular'
      ? [
          {
            id: 'regular-dashboard',
            label: 'Personal Dashboard',
            icon: <LayoutDashboard className="h-4 w-4" />,
          },
          {
            id: 'submit-document',
            label: 'Submit Document',
            icon: <FilePlus2 className="h-4 w-4" />,
          },
          {
            id: 'track-document',
            label: 'Track Document',
            icon: <FileSearch className="h-4 w-4" />,
          },
          {
            id: 'document-archive',
            label: 'Document Archive',
            icon: <Archive className="h-4 w-4" />,
            badge: archivedCount,
          },
        ]
      : currentUser.role === 'approver'
        ? [
            {
              id: 'approver-dashboard',
              label: 'Office Dashboard',
              icon: <LayoutDashboard className="h-4 w-4" />,
            },
            {
              id: 'approver-inbox',
              label: 'Review Inbox',
              icon: <Inbox className="h-4 w-4" />,
              badge: officeInboxCount,
            },
            {
              id: 'approver-archive',
              label: 'Finished Reviewed',
              icon: <ClipboardList className="h-4 w-4" />,
              badge: officeFinishedCount,
            },
            {
              id: 'document-archive',
              label: 'Document Archive',
              icon: <Archive className="h-4 w-4" />,
              badge: archivedCount,
            },
            {
              id: 'approver-register',
              label: 'Register Document',
              icon: <FilePlus2 className="h-4 w-4" />,
            },
            {
              id: 'approver-track',
              label: 'Track Document',
              icon: <FileSearch className="h-4 w-4" />,
            },
          ]
        : [
            {
              id: 'admin-analytics',
              label: 'Analytics Dashboard',
              icon: <BarChart3 className="h-4 w-4" />,
            },
            {
              id: 'admin-documents',
              label: 'Document Registry',
              icon: <FileText className="h-4 w-4" />,
              badge: documents.length,
            },
            {
              id: 'document-archive',
              label: 'Document Archive',
              icon: <Archive className="h-4 w-4" />,
              badge: archivedCount,
            },
            {
              id: 'admin-folders',
              label: 'Folders & Doc Types',
              icon: <Folder className="h-4 w-4" />,
            },
            {
              id: 'admin-users',
              label: 'Users & Roles',
              icon: <Users className="h-4 w-4" />,
            },
            {
              id: 'admin-offices',
              label: 'Offices & Approval Paths',
              icon: <GitBranch className="h-4 w-4" />,
            },
            {
              id: 'admin-duplicate-rules',
              label: 'Duplicate Detection Rules',
              icon: <CopyCheck className="h-4 w-4" />,
            },
            {
              id: 'admin-notification-rules',
              label: 'Notification & Escalation',
              icon: <BellRing className="h-4 w-4" />,
            },
            {
              id: 'admin-audit-trail',
              label: 'Audit Trail & Activity Logs',
              icon: <ClipboardList className="h-4 w-4" />,
            },
          ];

  const handleNavClick = (id: NavSection) => {
    setActiveNav(id);
    setMobileOpen(false);
  };

  const handleQuickTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTrack.trim()) return;
    openTrackingFor(quickTrack.trim());
    setQuickTrack('');
    setMobileOpen(false);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshState(false);
    } finally {
      setRefreshing(false);
    }
  };

  const openAccountModal = () => {
    setProfileName(currentUser.name);
    setProfileTitle(currentUser.roleTitle);
    setProfileError('');
    setCurrentPw('');
    setNewPw('');
    setConfirmNewPw('');
    setPwError('');
    setAccountModalOpen(true);
    setMobileOpen(false);
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');
    if (!profileName.trim()) {
      setProfileError('Full name is required.');
      return;
    }
    setProfileBusy(true);
    try {
      await updateProfile({ name: profileName.trim(), roleTitle: profileTitle.trim() });
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setProfileBusy(false);
    }
  };

  const handlePasswordSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError('');
    if (!currentPw || newPw.length < 6) {
      setPwError('Enter your current password and a new password (min. 6 characters).');
      return;
    }
    if (newPw !== confirmNewPw) {
      setPwError('New passwords do not match.');
      return;
    }
    setPwBusy(true);
    try {
      await changePassword({ currentPassword: currentPw, newPassword: newPw });
      setCurrentPw('');
      setNewPw('');
      setConfirmNewPw('');
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Unable to change password.');
    } finally {
      setPwBusy(false);
    }
  };

  const SidebarContent = (
    <div className="flex h-full flex-col bg-chmsu-950 text-white">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
        <div className="flex items-center gap-3 min-w-0">
          <ChmsuSeal size="md" />
          <div className="min-w-0">
            <div className="font-display text-base font-extrabold tracking-tight text-white">
              CHMSU DocTrack
            </div>
            <div className="truncate text-[11px] font-medium text-chmsu-200">Talisay Campus</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-chmsu-200 hover:bg-white/10 lg:hidden cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Active User Account Card */}
      <button
        type="button"
        onClick={openAccountModal}
        title="Account & Password Settings"
        className="mx-3 mt-4 rounded-xl border border-white/10 bg-white/5 p-3 text-left transition hover:border-white/25 hover:bg-white/10 cursor-pointer"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-chmsu-700 font-display text-xs font-bold text-white ring-2 ring-gold-400/50">
            {currentUser.avatarInitials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-bold text-white">{currentUser.name}</div>
            <div className="truncate text-[11px] text-chmsu-200/90">{currentUser.officeName}</div>
          </div>
          <Settings className="h-3.5 w-3.5 shrink-0 text-chmsu-300" />
        </div>
        <div className="mt-2.5 flex items-center justify-between">
          <span className="inline-flex items-center rounded-md bg-gold-400/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-gold-200 ring-1 ring-gold-400/30">
            {currentUser.role === 'regular'
              ? 'Regular User'
              : currentUser.role === 'approver'
                ? 'Office Staff / Approver'
                : 'System Administrator'}
          </span>
          <span className="text-[10px] text-chmsu-300">Account</span>
        </div>
      </button>

      {/* Navigation */}
      <nav className="mt-4 flex-1 space-y-1 overflow-y-auto px-3" aria-label="Workspace Navigation">
        <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-chmsu-300/80">
          Navigation
        </div>
        {navItems.map((item) => {
          const isActive = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-medium transition cursor-pointer ${
                isActive
                  ? 'bg-chmsu-700 text-white shadow-xs ring-1 ring-white/15'
                  : 'text-chmsu-100/85 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className={isActive ? 'text-gold-300' : 'text-chmsu-300'}>{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.badge === 'number' && (
                <span
                  className={`ml-2 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                    isActive ? 'bg-gold-400 text-chmsu-950' : 'bg-white/15 text-white'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer Sign Out */}
      <div className="border-t border-white/10 p-3">
        <button
          type="button"
          onClick={signOut}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-rose-600/90 hover:border-rose-500 cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  const activeNavLabel =
    navItems.find((i) => i.id === activeNav)?.label ??
    (activeNav === 'track-document' ? 'Track Document' : 'Workspace');

  return (
    <div className="flex min-h-screen bg-[#F5F8F5]">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {SidebarContent}
      </aside>

      {/* Mobile Collapsible Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] shadow-2xl">{SidebarContent}</div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 backdrop-blur-sm">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 lg:hidden cursor-pointer"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate font-display text-base font-bold text-slate-900 sm:text-lg">
                  {activeNavLabel}
                </h1>
                <p className="hidden text-xs text-slate-500 sm:block">
                  Carlos Hilado Memorial State University · Talisay Campus
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <form
                onSubmit={handleQuickTrackSubmit}
                className="hidden md:flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 focus-within:border-chmsu-600 focus-within:bg-white focus-within:ring-2 focus-within:ring-chmsu-600/15"
              >
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={quickTrack}
                  onChange={(e) => setQuickTrack(e.target.value)}
                  placeholder="Quick track by tracking number..."
                  className="ml-2 w-52 bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
                />
              </form>

              {/* Completion Notifications Bell */}
              <div ref={notifRef} className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  title="Completed document notifications"
                  className={`relative inline-flex items-center justify-center rounded-lg border p-2 transition cursor-pointer ${
                    unreadNotifCount > 0
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-chmsu-800'
                  }`}
                  aria-label="Notifications"
                >
                  <Bell className="h-3.5 w-3.5" />
                  {unreadNotifCount > 0 && (
                    <span className="absolute -right-1.5 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-extrabold text-white shadow-xs">
                      {unreadNotifCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl z-50">
                    <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-3">
                      <div className="flex items-center gap-2">
                        <BellRing className="h-4 w-4 text-emerald-700" />
                        <span className="font-display text-xs font-extrabold text-slate-900">
                          Office Notifications
                        </span>
                        {unreadNotifCount > 0 && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            {unreadNotifCount} new
                          </span>
                        )}
                      </div>
                      {unreadNotifCount > 0 && (
                        <button
                          type="button"
                          onClick={() => void markAllNotificationsRead()}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-chmsu-700 hover:underline cursor-pointer"
                        >
                          <Check className="h-3 w-3" />
                          Mark all read
                        </button>
                      )}
                    </div>

                    <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
                      {myNotifications.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-slate-500">
                          No completed document notifications for {currentUser.officeName} yet.
                        </div>
                      ) : (
                        myNotifications.map((notif) => (
                          <div
                            key={notif.id}
                            className={`p-3.5 text-xs transition ${
                              notif.isRead ? 'bg-white' : 'bg-emerald-50/50'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                {!notif.isRead && (
                                  <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-600" />
                                )}
                                <span className="font-mono-code text-[11px] font-bold text-chmsu-800">
                                  {notif.trackingNumber}
                                </span>
                              </div>
                              <span className="text-[10px] text-slate-400">
                                {formatDateTime(notif.createdAt)}
                              </span>
                            </div>
                            <div className="mt-1 font-bold text-slate-900">
                              {notif.documentTitle}
                            </div>
                            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                              Final approval completed by <strong>{notif.finalOfficeName}</strong> (
                              {notif.finalSignedBy}).
                            </p>
                            <div className="mt-1.5 truncate rounded-md bg-slate-100 px-2 py-1 font-mono-code text-[10px] text-slate-700">
                              Final file: {notif.finalSignedFileName} ({notif.finalSignedFileSize})
                            </div>
                            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                              {notif.finalSignedStoredName && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    previewStoredFile(
                                      notif.finalSignedStoredName!,
                                      notif.finalSignedFileName
                                    );
                                    void markNotificationRead(notif.id);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                                >
                                  <Eye className="h-3 w-3" />
                                  Review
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
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-800 cursor-pointer"
                              >
                                <Download className="h-3 w-3" />
                                Download
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  openTrackingFor(notif.trackingNumber);
                                  void markNotificationRead(notif.id);
                                  setNotifOpen(false);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                Track
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                title="Refresh latest records"
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 hover:text-chmsu-800 disabled:opacity-50 cursor-pointer"
                aria-label="Refresh records"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              </button>

              <div className="hidden sm:block">
                <RoleBadge role={currentUser.role} />
              </div>

              <button
                type="button"
                onClick={signOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                title="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>

      {/* Account Settings & Password Modal */}
      {accountModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2">
                <Settings className="h-4 w-4 text-chmsu-700" />
                <h3 className="font-display text-sm font-extrabold text-slate-900">
                  Account Settings
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAccountModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                aria-label="Close settings"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="divide-y divide-slate-100 p-5 text-xs">
              {/* Profile Details */}
              <form onSubmit={handleProfileSave} className="space-y-3 pb-5">
                <div className="font-display text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Profile Information
                </div>
                {profileError && (
                  <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-800">
                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                    {profileError}
                  </div>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Full Name</label>
                    <input
                      type="text"
                      required
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Position / Title
                    </label>
                    <input
                      type="text"
                      value={profileTitle}
                      onChange={(e) => setProfileTitle(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                  <strong>Email:</strong> {currentUser.email} · <strong>Office:</strong>{' '}
                  {currentUser.officeName}
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={profileBusy}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-chmsu-700 px-4 py-2 font-bold text-white hover:bg-chmsu-800 disabled:opacity-60 cursor-pointer"
                  >
                    {profileBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Save Profile
                  </button>
                </div>
              </form>

              {/* Change Password */}
              <form onSubmit={handlePasswordSave} className="space-y-3 pt-5">
                <div className="flex items-center gap-1.5 font-display text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  <KeyRound className="h-3.5 w-3.5" />
                  Change Password
                </div>
                {pwError && (
                  <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-800">
                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                    {pwError}
                  </div>
                )}
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Current Password
                  </label>
                  <input
                    type="password"
                    required
                    value={currentPw}
                    onChange={(e) => setCurrentPw(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">New Password</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPw}
                      onChange={(e) => setNewPw(e.target.value)}
                      placeholder="Min. 6 characters"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      required
                      value={confirmNewPw}
                      onChange={(e) => setConfirmNewPw(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={pwBusy}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 font-bold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                  >
                    {pwBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Update Password
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Live Toast Container */}
      <div
        className="pointer-events-none fixed top-20 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
        aria-live="polite"
      >
        {toasts.slice(-2).map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border bg-white p-3.5 shadow-lg ${
              toast.type === 'success'
                ? 'border-chmsu-200'
                : toast.type === 'warning'
                  ? 'border-amber-200'
                  : toast.type === 'error'
                    ? 'border-rose-200'
                    : 'border-slate-200'
            }`}
          >
            <div className="mt-0.5 shrink-0">
              {toast.type === 'success' && <CheckCircle2 className="h-4 w-4 text-chmsu-600" />}
              {toast.type === 'warning' && <ShieldAlert className="h-4 w-4 text-amber-600" />}
              {toast.type === 'info' && <Info className="h-4 w-4 text-sky-600" />}
              {toast.type === 'error' && <ShieldAlert className="h-4 w-4 text-rose-600" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-slate-900">{toast.title}</div>
              {toast.description && (
                <div className="mt-0.5 text-xs text-slate-600">{toast.description}</div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
