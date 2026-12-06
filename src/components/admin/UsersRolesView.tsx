import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Pencil,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { OFFICE_GROUPS } from '../../constants/options';
import { useDocTrack } from '../../context/DocTrackContext';
import type { UserAccount, UserRole } from '../../types/doctrack';
import { formatDateTime } from '../../utils/fileUtils';
import { RoleBadge } from '../common/StatusBadge';

export const UsersRolesView: React.FC = () => {
  const {
    users,
    offices,
    currentUser,
    toggleUserActive,
    createUserAsAdmin,
    updateUserAsAdmin,
    deleteUserAsAdmin,
  } = useDocTrack();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Add User Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('regular');
  const [newOfficeGroup, setNewOfficeGroup] = useState('');
  const [newOfficeId, setNewOfficeId] = useState('');
  const [newRoleTitle, setNewRoleTitle] = useState('');
  const [addError, setAddError] = useState('');
  const [addBusy, setAddBusy] = useState(false);

  // Edit User Modal state
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('regular');
  const [editOfficeGroup, setEditOfficeGroup] = useState('');
  const [editOfficeId, setEditOfficeId] = useState('');
  const [editRoleTitle, setEditRoleTitle] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editError, setEditError] = useState('');
  const [editBusy, setEditBusy] = useState(false);

  const availableOfficeGroups = (() => {
    const groups: string[] = [...OFFICE_GROUPS];
    for (const o of offices) {
      if (o.officeGroup && !groups.includes(o.officeGroup)) {
        groups.push(o.officeGroup);
      }
    }
    if (offices.some((o) => !o.officeGroup)) {
      groups.push('Other Offices');
    }
    return groups;
  })();

  const getOfficesForGroup = (group: string) => {
    if (!group) return [];
    if (group === 'Other Offices') return offices.filter((o) => !o.officeGroup);
    return offices.filter((o) => o.officeGroup === group);
  };

  const filteredNewOffices = getOfficesForGroup(newOfficeGroup);
  const filteredEditOffices = getOfficesForGroup(editOfficeGroup);

  const regularCount = users.filter((u) => u.role === 'regular').length;
  const approverCount = users.filter((u) => u.role === 'approver').length;
  const adminCount = users.filter((u) => u.role === 'admin').length;
  const activeCount = users.filter((u) => u.active).length;

  const filtered = users.filter((u) => {
    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.officeName.toLowerCase().includes(q) ||
      u.roleTitle.toLowerCase().includes(q);
    return matchesRole && matchesQuery;
  });

  const handleToggle = async (userId: string) => {
    setTogglingId(userId);
    try {
      await toggleUserActive(userId);
    } finally {
      setTogglingId(null);
    }
  };

  const openEditModal = (user: UserAccount) => {
    const userOffice = offices.find((o) => o.id === user.officeId);
    setEditingUser(user);
    setEditName(user.name);
    setEditEmail(user.email);
    setEditRole(user.role);
    setEditOfficeGroup(userOffice ? userOffice.officeGroup || 'Other Offices' : '');
    setEditOfficeId(user.officeId);
    setEditRoleTitle(user.roleTitle);
    setEditPassword('');
    setEditError('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditError('');
    if (!editName.trim() || !editEmail.trim()) {
      setEditError('Full name and email address are required.');
      return;
    }
    if (!editOfficeGroup || !editOfficeId) {
      setEditError('Please select an Office Group and Office.');
      return;
    }
    if (editPassword && editPassword.length < 6) {
      setEditError('New password must be at least 6 characters.');
      return;
    }
    setEditBusy(true);
    try {
      await updateUserAsAdmin(editingUser.id, {
        name: editName.trim(),
        email: editEmail.trim(),
        role: editRole,
        officeId: editOfficeId,
        roleTitle: editRoleTitle.trim(),
        password: editPassword || undefined,
      });
      setEditingUser(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to update account.');
    } finally {
      setEditBusy(false);
    }
  };

  const handleDeleteUser = async (user: UserAccount) => {
    if (!window.confirm(`Permanently delete user account "${user.name}" (${user.email})?`)) {
      return;
    }
    setDeletingId(user.id);
    try {
      await deleteUserAsAdmin(user.id);
    } finally {
      setDeletingId(null);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError('');
    if (!newName.trim() || !newEmail.trim() || newPassword.length < 6) {
      setAddError('Full name, valid email, and a password (min. 6 characters) are required.');
      return;
    }
    if (!newOfficeGroup || !newOfficeId) {
      setAddError('Please select an Office Group and Office.');
      return;
    }
    setAddBusy(true);
    try {
      await createUserAsAdmin({
        name: newName.trim(),
        email: newEmail.trim(),
        password: newPassword,
        role: newRole,
        officeId: newOfficeId,
        roleTitle: newRoleTitle.trim() || 'Campus Personnel',
      });
      setShowAddModal(false);
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewOfficeGroup('');
      setNewOfficeId('');
      setNewRoleTitle('');
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Unable to create user account.');
    } finally {
      setAddBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Role Summaries */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Regular Users</span>
            <Users className="h-4 w-4 text-chmsu-700" />
          </div>
          <div className="mt-2 font-display text-3xl font-extrabold text-slate-900">
            {regularCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">Faculty, students &amp; staff</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Office Approvers</span>
            <UserCheck className="h-4 w-4 text-amber-700" />
          </div>
          <div className="mt-2 font-display text-3xl font-extrabold text-amber-800">
            {approverCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">Assigned reviewing officers</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Administrators</span>
            <Shield className="h-4 w-4 text-slate-800" />
          </div>
          <div className="mt-2 font-display text-3xl font-extrabold text-slate-900">
            {adminCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">MIS &amp; records oversight</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Active Accounts</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 font-display text-3xl font-extrabold text-emerald-700">
            {activeCount} / {users.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">CHMSU Talisay Campus directory</div>
        </div>
      </div>

      {/* Directory Table Card */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              CHMSU Talisay Campus User Directory
            </h2>
            <p className="text-xs text-slate-500">
              Manage registered faculty, student, office approver, and administrator accounts.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, office..."
                className="rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 focus:border-chmsu-600 focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-chmsu-600 focus:bg-white focus:outline-none"
            >
              <option value="all">All Roles</option>
              <option value="regular">Regular Users</option>
              <option value="approver">Office Staff / Approvers</option>
              <option value="admin">Administrators</option>
            </select>
            <button
              type="button"
              onClick={() => {
                setAddError('');
                setNewOfficeGroup('');
                setNewOfficeId('');
                setShowAddModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-chmsu-700 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-chmsu-800 cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Add User
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="px-5 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Assigned Office</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Last Login</th>
                <th className="px-5 py-3 text-right">Account Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.map((user) => {
                const isSelf = currentUser?.id === user.id;
                return (
                  <tr key={user.id} className="hover:bg-chmsu-50/25">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-chmsu-800 font-display text-xs font-bold text-white">
                          {user.avatarInitials}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 font-bold text-slate-900">
                            <span>{user.name}</span>
                            {user.authProvider === 'google' && (
                              <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-700 ring-1 ring-sky-200">
                                Google
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {user.email} · {user.roleTitle}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <RoleBadge role={user.role} />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-slate-800">{user.officeName}</div>
                      {offices.find((o) => o.id === user.officeId)?.officeGroup && (
                        <div className="text-[10px] text-slate-400">
                          {offices.find((o) => o.id === user.officeId)?.officeGroup}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      {user.active ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-200">
                          <CheckCircle2 className="h-3 w-3" />
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200">
                          <XCircle className="h-3 w-3" />
                          Inactive
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-slate-500 whitespace-nowrap">
                      {formatDateTime(user.lastLoginAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(user)}
                          title="Edit user"
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:border-chmsu-500 hover:text-chmsu-800 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isSelf || togglingId === user.id}
                          onClick={() => handleToggle(user.id)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-chmsu-500 hover:text-chmsu-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {isSelf
                            ? 'Current Session'
                            : togglingId === user.id
                              ? 'Saving...'
                              : user.active
                                ? 'Deactivate'
                                : 'Activate'}
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            disabled={deletingId === user.id}
                            onClick={() => handleDeleteUser(user)}
                            title="Delete user"
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-rose-600 transition hover:border-rose-300 hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add User Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-chmsu-700" />
                <h3 className="font-display text-sm font-extrabold text-slate-900">
                  Create New CHMSU User Account
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="space-y-3 p-5 text-xs">
              {addError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-800">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  {addError}
                </div>
              )}
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Full Name</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Enter full name"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Email Address</label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="Enter email address"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Role</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as UserRole)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                >
                  <option value="regular">Regular User</option>
                  <option value="approver">Office Approver</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Office Group <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={newOfficeGroup}
                  onChange={(e) => {
                    setNewOfficeGroup(e.target.value);
                    setNewOfficeId('');
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                >
                  <option value="">-- Select Office Group --</option>
                  {availableOfficeGroups.map((group) => (
                    <option key={group} value={group}>
                      {group}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Office <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  disabled={!newOfficeGroup}
                  value={newOfficeId}
                  onChange={(e) => setNewOfficeId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                >
                  <option value="">
                    {newOfficeGroup ? '-- Select Office --' : '-- Select an Office Group first --'}
                  </option>
                  {filteredNewOffices.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Position / Title</label>
                <input
                  type="text"
                  value={newRoleTitle}
                  onChange={(e) => setNewRoleTitle(e.target.value)}
                  placeholder="e.g., Administrative Officer II"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Initial Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-chmsu-700 px-4 py-2 font-bold text-white hover:bg-chmsu-800 disabled:opacity-60 cursor-pointer"
                >
                  {addBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Edit User Modal */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2">
                <Pencil className="h-4 w-4 text-chmsu-700" />
                <h3 className="font-display text-sm font-extrabold text-slate-900">
                  Edit User Account
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3 p-5 text-xs">
              {editError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-800">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  {editError}
                </div>
              )}
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Full Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Email Address</label>
                <input
                  type="email"
                  required
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Role</label>
                <select
                  value={editRole}
                  disabled={editingUser.id === currentUser?.id}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none disabled:opacity-60"
                >
                  <option value="regular">Regular User</option>
                  <option value="approver">Office Approver</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Office Group <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={editOfficeGroup}
                  onChange={(e) => {
                    setEditOfficeGroup(e.target.value);
                    setEditOfficeId('');
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                >
                  <option value="">-- Select Office Group --</option>
                  {availableOfficeGroups.map((group) => (
                    <option key={group} value={group}>
                      {group}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Office <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  disabled={!editOfficeGroup}
                  value={editOfficeId}
                  onChange={(e) => setEditOfficeId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                >
                  <option value="">
                    {editOfficeGroup
                      ? '-- Select Office --'
                      : '-- Select an Office Group first --'}
                  </option>
                  {filteredEditOffices.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Position / Title</label>
                <input
                  type="text"
                  value={editRoleTitle}
                  onChange={(e) => setEditRoleTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Reset Password (Optional)
                </label>
                <input
                  type="password"
                  minLength={6}
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Leave blank to keep existing password"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-chmsu-700 px-4 py-2 font-bold text-white hover:bg-chmsu-800 disabled:opacity-60 cursor-pointer"
                >
                  {editBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
