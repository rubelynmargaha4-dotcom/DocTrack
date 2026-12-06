import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Folder,
  Lock,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  AuditActionType,
  DocumentPriority,
  DocumentStatus,
  FolderColor,
  UserRole,
} from '../../types/doctrack';

export const FOLDER_COLOR_STYLES: Record<
  FolderColor,
  { label: string; badge: string; dot: string; cardBorder: string; iconBg: string }
> = {
  blue: {
    label: 'Blue',
    badge: 'bg-blue-50 text-blue-800 border-blue-200',
    dot: 'bg-blue-500',
    cardBorder: 'border-blue-200 hover:border-blue-400',
    iconBg: 'bg-blue-100 text-blue-700',
  },
  green: {
    label: 'Green',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dot: 'bg-emerald-500',
    cardBorder: 'border-emerald-200 hover:border-emerald-400',
    iconBg: 'bg-emerald-100 text-emerald-700',
  },
  orange: {
    label: 'Orange',
    badge: 'bg-orange-50 text-orange-800 border-orange-200',
    dot: 'bg-orange-500',
    cardBorder: 'border-orange-200 hover:border-orange-400',
    iconBg: 'bg-orange-100 text-orange-700',
  },
  purple: {
    label: 'Purple',
    badge: 'bg-purple-50 text-purple-800 border-purple-200',
    dot: 'bg-purple-500',
    cardBorder: 'border-purple-200 hover:border-purple-400',
    iconBg: 'bg-purple-100 text-purple-700',
  },
  red: {
    label: 'Red',
    badge: 'bg-rose-50 text-rose-800 border-rose-200',
    dot: 'bg-rose-500',
    cardBorder: 'border-rose-200 hover:border-rose-400',
    iconBg: 'bg-rose-100 text-rose-700',
  },
  teal: {
    label: 'Teal',
    badge: 'bg-teal-50 text-teal-800 border-teal-200',
    dot: 'bg-teal-500',
    cardBorder: 'border-teal-200 hover:border-teal-400',
    iconBg: 'bg-teal-100 text-teal-700',
  },
  amber: {
    label: 'Amber',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    cardBorder: 'border-amber-200 hover:border-amber-400',
    iconBg: 'bg-amber-100 text-amber-700',
  },
  slate: {
    label: 'Slate',
    badge: 'bg-slate-100 text-slate-800 border-slate-300',
    dot: 'bg-slate-500',
    cardBorder: 'border-slate-200 hover:border-slate-400',
    iconBg: 'bg-slate-200 text-slate-700',
  },
};

export const FolderBadge: React.FC<{
  name?: string;
  color?: FolderColor;
  size?: 'sm' | 'md';
}> = ({ name, color = 'blue', size = 'sm' }) => {
  if (!name) return null;
  const style = FOLDER_COLOR_STYLES[color] ?? FOLDER_COLOR_STYLES.blue;
  const pad = size === 'md' ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[11px]';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap ${pad} ${style.badge}`}
    >
      <Folder className="h-3 w-3 shrink-0" />
      <span>{name}</span>
    </span>
  );
};

export const ChmsuSeal: React.FC<{ size?: 'sm' | 'md' | 'lg' }> = ({ size = 'md' }) => {
  const dims =
    size === 'sm' ? 'h-8 w-8 text-xs' : size === 'lg' ? 'h-12 w-12 text-base' : 'h-10 w-10 text-sm';
  return (
    <div
      className={`${dims} relative flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-chmsu-700 via-chmsu-800 to-chmsu-950 font-display font-extrabold text-white shadow-sm ring-2 ring-gold-400/70`}
      aria-hidden="true"
    >
      <span className="tracking-tight">DT</span>
      <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-gold-400" />
    </div>
  );
};

export const DocumentStatusBadge: React.FC<{ status: DocumentStatus }> = ({ status }) => {
  const map: Record<DocumentStatus, { bg: string; icon: React.ReactNode }> = {
    'Awaiting Receipt': {
      bg: 'bg-amber-50 text-amber-800 border-amber-200',
      icon: <Clock className="h-3.5 w-3.5" />,
    },
    'In Review': {
      bg: 'bg-sky-50 text-sky-800 border-sky-200',
      icon: <Sparkles className="h-3.5 w-3.5" />,
    },
    Approved: {
      bg: 'bg-chmsu-50 text-chmsu-800 border-chmsu-200',
      icon: <CheckCircle2 className="h-3.5 w-3.5" />,
    },
    Returned: {
      bg: 'bg-rose-50 text-rose-800 border-rose-200',
      icon: <RotateCcw className="h-3.5 w-3.5" />,
    },
    Completed: {
      bg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      icon: <ShieldCheck className="h-3.5 w-3.5" />,
    },
  };

  const style = map[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${style.bg}`}
    >
      {style.icon}
      {status}
    </span>
  );
};

export const PriorityBadge: React.FC<{ priority: DocumentPriority }> = ({ priority }) => {
  if (priority === 'Confidential') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-purple-200 bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-800">
        <Lock className="h-3 w-3" />
        Confidential
      </span>
    );
  }
  if (priority === 'Urgent') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-orange-200 bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-800">
        <AlertTriangle className="h-3 w-3" />
        Urgent
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
      Standard
    </span>
  );
};

export const RoleBadge: React.FC<{ role: UserRole }> = ({ role }) => {
  const styles: Record<UserRole, { label: string; cls: string }> = {
    regular: {
      label: 'Regular User',
      cls: 'bg-chmsu-50 text-chmsu-800 border-chmsu-200',
    },
    approver: {
      label: 'Office Staff / Approver',
      cls: 'bg-amber-50 text-amber-900 border-amber-200',
    },
    admin: {
      label: 'Administrator',
      cls: 'bg-slate-900 text-white border-slate-800',
    },
  };
  const cfg = styles[role];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
};

export const AuditActionBadge: React.FC<{ action: AuditActionType }> = ({ action }) => {
  const styles: Record<AuditActionType, string> = {
    REGISTER: 'bg-chmsu-100 text-chmsu-900 border-chmsu-300',
    LOGIN: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    LOGOUT: 'bg-slate-100 text-slate-700 border-slate-200',
    UPLOAD: 'bg-chmsu-50 text-chmsu-800 border-chmsu-200',
    VIEW: 'bg-sky-50 text-sky-800 border-sky-200',
    APPROVE: 'bg-teal-50 text-teal-800 border-teal-200',
    RETURN: 'bg-rose-50 text-rose-800 border-rose-200',
    EDIT: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    RELEASE: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    DUPLICATE_COMPILED: 'bg-amber-50 text-amber-900 border-amber-200',
    DUPLICATE_CANCELLED: 'bg-orange-50 text-orange-800 border-orange-200',
    DUPLICATE_SEPARATE: 'bg-purple-50 text-purple-800 border-purple-200',
    SETTINGS_UPDATE: 'bg-slate-800 text-white border-slate-700',
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono-code text-[11px] font-semibold whitespace-nowrap ${styles[action]}`}
    >
      {action.replace(/_/g, ' ')}
    </span>
  );
};
