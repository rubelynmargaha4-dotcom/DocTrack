import type {
  ApprovalPathTemplate,
  AuditLogEntry,
  CompletionNotification,
  DocumentRecord,
  DocumentTypeItem,
  DuplicateMatchResult,
  DuplicateMetrics,
  DuplicateRuleSettings,
  FinishedReviewRecord,
  FolderColor,
  FolderInfo,
  NotificationRuleSettings,
  OfficeInfo,
  UserAccount,
  UserRole,
} from '../types/doctrack';

export interface BootstrapState {
  users: UserAccount[];
  offices: OfficeInfo[];
  folders: FolderInfo[];
  documentTypes: DocumentTypeItem[];
  templates: ApprovalPathTemplate[];
  documents: DocumentRecord[];
  finishedReviews: FinishedReviewRecord[];
  notifications: CompletionNotification[];
  duplicateRules: DuplicateRuleSettings;
  notificationRules: NotificationRuleSettings;
  duplicateMetrics: DuplicateMetrics;
  auditLogs: AuditLogEntry[];
}

export interface AuthConfigResponse {
  googleClientId: string | null;
  googleOAuthConfigured: boolean;
  googleAllowedDomains: string[];
  offices: OfficeInfo[];
  stats: {
    usersCount: number;
    documentsCount: number;
    officesCount: number;
    auditLogsCount: number;
  };
}

export interface GoogleAuthResponse {
  requiresOnboarding?: boolean;
  googleProfile?: { email: string; name: string };
  user?: UserAccount;
  isNewAccount?: boolean;
  state?: BootstrapState;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = (data as { error?: string }).error || `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export const api = {
  getAuthConfig: () => requestJson<AuthConfigResponse>('/api/auth/config'),

  getMe: () => requestJson<{ user: UserAccount | null; state?: BootstrapState }>('/api/auth/me'),

  getState: () => requestJson<{ user: UserAccount; state: BootstrapState }>('/api/state'),

  updateProfile: (payload: { name: string; roleTitle: string }) =>
    requestJson<{ user: UserAccount; state: BootstrapState }>('/api/auth/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    requestJson<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  register: (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    officeId?: string;
    newOfficeName?: string;
    newOfficeCode?: string;
    newOfficeBuilding?: string;
    newOfficeHead?: string;
    roleTitle: string;
  }) =>
    requestJson<{ user: UserAccount; state: BootstrapState }>('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    requestJson<{ user: UserAccount; state: BootstrapState }>('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  googleAuth: (payload: {
    credential: string;
    onboarding?: {
      role?: UserRole;
      officeId?: string;
      newOfficeName?: string;
      newOfficeCode?: string;
      roleTitle?: string;
    };
  }) =>
    requestJson<GoogleAuthResponse>('/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  logout: () =>
    requestJson<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  checkDuplicate: (payload: {
    title: string;
    documentType: string;
    fileName: string;
    fileSize: string;
    fileHash?: string;
    contentFingerprint?: string;
    submitterOfficeId: string;
  }) =>
    requestJson<{ match: DuplicateMatchResult | null }>('/api/documents/check-duplicate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  submitDocument: (formData: FormData) =>
    requestJson<{ document: DocumentRecord; state: BootstrapState }>('/api/documents', {
      method: 'POST',
      body: formData,
    }),

  resubmitDocument: (docId: string, formData: FormData) =>
    requestJson<{ document: DocumentRecord; state: BootstrapState }>(
      `/api/documents/${encodeURIComponent(docId)}/resubmit`,
      {
        method: 'POST',
        body: formData,
      }
    ),

  deleteDocumentAsAdmin: (docId: string) =>
    requestJson<{ state: BootstrapState }>(`/api/admin/documents/${encodeURIComponent(docId)}`, {
      method: 'DELETE',
    }),

  compileDocument: (targetDocId: string, formData: FormData) =>
    requestJson<{ document: DocumentRecord; state: BootstrapState }>(
      `/api/documents/${encodeURIComponent(targetDocId)}/compile`,
      {
        method: 'POST',
        body: formData,
      }
    ),

  cancelDuplicate: (payload: {
    matchedTrackingNumber: string;
    fileName: string;
    layer: string;
    similarityScore: number;
  }) =>
    requestJson<{ state: BootstrapState }>('/api/documents/duplicate-cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  recordView: (docId: string) =>
    requestJson<{ state: BootstrapState }>(`/api/documents/${encodeURIComponent(docId)}/view`, {
      method: 'POST',
    }),

  acknowledgeReceipt: (docId: string) =>
    requestJson<{ document: DocumentRecord; state: BootstrapState }>(
      `/api/documents/${encodeURIComponent(docId)}/acknowledge`,
      { method: 'POST' }
    ),

  saveRemarksDraft: (docId: string, remarks: string) =>
    requestJson<{ ok: boolean }>(`/api/documents/${encodeURIComponent(docId)}/draft`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ remarks }),
    }),

  approveStep: (docId: string, remarks: string) =>
    requestJson<{ document: DocumentRecord; state: BootstrapState }>(
      `/api/documents/${encodeURIComponent(docId)}/approve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ remarks }),
      }
    ),

  returnDocument: (docId: string, remarks: string) =>
    requestJson<{ document: DocumentRecord; state: BootstrapState }>(
      `/api/documents/${encodeURIComponent(docId)}/return`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ remarks }),
      }
    ),

  exportSigningCopy: (docId: string) =>
    requestJson<{ document: DocumentRecord; state: BootstrapState }>(
      `/api/documents/${encodeURIComponent(docId)}/export-signing-copy`,
      { method: 'POST' }
    ),

  attachSignedFile: (docId: string, formData: FormData) =>
    requestJson<{ document: DocumentRecord; state: BootstrapState }>(
      `/api/documents/${encodeURIComponent(docId)}/signed-file`,
      {
        method: 'POST',
        body: formData,
      }
    ),

  releaseDocument: (docId: string) =>
    requestJson<{
      released: boolean;
      destinationOffice: string;
      completed: boolean;
      document: DocumentRecord;
      state: BootstrapState;
    }>(`/api/documents/${encodeURIComponent(docId)}/release`, {
      method: 'POST',
    }),

  createUserAsAdmin: (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    officeId?: string;
    newOfficeName?: string;
    newOfficeCode?: string;
    roleTitle: string;
  }) =>
    requestJson<{ user: UserAccount; state: BootstrapState }>('/api/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  toggleUserActive: (userId: string) =>
    requestJson<{ user: UserAccount; state: BootstrapState }>(
      `/api/admin/users/${encodeURIComponent(userId)}/toggle`,
      { method: 'PATCH' }
    ),

  updateUserAsAdmin: (
    userId: string,
    payload: {
      name?: string;
      email?: string;
      role?: UserRole;
      officeId?: string;
      roleTitle?: string;
      password?: string;
    }
  ) =>
    requestJson<{ user: UserAccount; state: BootstrapState }>(
      `/api/admin/users/${encodeURIComponent(userId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),

  deleteUserAsAdmin: (userId: string) =>
    requestJson<{ state: BootstrapState }>(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    }),

  createOffice: (payload: {
    code: string;
    name: string;
    officeGroup?: string;
    building?: string;
    headName?: string;
  }) =>
    requestJson<{ office: OfficeInfo; state: BootstrapState }>('/api/admin/offices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  updateOffice: (
    officeId: string,
    payload: {
      code: string;
      name: string;
      officeGroup?: string;
      building?: string;
      headName?: string;
    }
  ) =>
    requestJson<{ office: OfficeInfo; state: BootstrapState }>(
      `/api/admin/offices/${encodeURIComponent(officeId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),

  deleteOffice: (officeId: string) =>
    requestJson<{ state: BootstrapState }>(
      `/api/admin/offices/${encodeURIComponent(officeId)}`,
      { method: 'DELETE' }
    ),

  createTemplate: (payload: {
    name: string;
    documentType: string;
    description?: string;
    estimatedDays?: string;
    stages: {
      officeId: string;
      stageLabel: string;
      slaHours?: number;
      approverRole?: string;
    }[];
  }) =>
    requestJson<{ template: ApprovalPathTemplate; state: BootstrapState }>('/api/admin/templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  deleteTemplate: (templateId: string) =>
    requestJson<{ ok: boolean; state: BootstrapState }>(
      `/api/admin/templates/${encodeURIComponent(templateId)}`,
      { method: 'DELETE' }
    ),

  updateDuplicateRules: (payload: Omit<DuplicateRuleSettings, 'updatedAt' | 'updatedBy'>) =>
    requestJson<{ state: BootstrapState }>('/api/admin/duplicate-rules', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  updateNotificationRules: (payload: Omit<NotificationRuleSettings, 'updatedAt' | 'updatedBy'>) =>
    requestJson<{ state: BootstrapState }>('/api/admin/notification-rules', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  createFolder: (payload: { name: string; labelColor: FolderColor }) =>
    requestJson<{ folder: FolderInfo; state: BootstrapState }>('/api/admin/folders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  updateFolder: (folderId: string, payload: { name: string; labelColor: FolderColor }) =>
    requestJson<{ folder: FolderInfo; state: BootstrapState }>(
      `/api/admin/folders/${encodeURIComponent(folderId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),

  deleteFolder: (folderId: string) =>
    requestJson<{ state: BootstrapState }>(`/api/admin/folders/${encodeURIComponent(folderId)}`, {
      method: 'DELETE',
    }),

  createDocumentType: (payload: { name: string; folderId: string }) =>
    requestJson<{ documentType: DocumentTypeItem; state: BootstrapState }>(
      '/api/admin/document-types',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),

  updateDocumentType: (typeId: string, payload: { name: string; folderId: string }) =>
    requestJson<{ documentType: DocumentTypeItem; state: BootstrapState }>(
      `/api/admin/document-types/${encodeURIComponent(typeId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),

  deleteDocumentType: (typeId: string) =>
    requestJson<{ state: BootstrapState }>(
      `/api/admin/document-types/${encodeURIComponent(typeId)}`,
      { method: 'DELETE' }
    ),

  markNotificationRead: (notificationId: string) =>
    requestJson<{ ok: boolean; state: BootstrapState }>(
      `/api/notifications/${encodeURIComponent(notificationId)}/read`,
      { method: 'POST' }
    ),

  markAllNotificationsRead: () =>
    requestJson<{ ok: boolean; state: BootstrapState }>('/api/notifications/read-all', {
      method: 'POST',
    }),
};
