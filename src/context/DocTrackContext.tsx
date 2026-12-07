import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createDefaultDuplicateRules,
  createDefaultNotificationRules,
  createEmptyDuplicateMetrics,
} from '../constants/options';
import { api, type AuthConfigResponse, type BootstrapState } from '../services/api';
import type {
  ApprovalPathTemplate,
  AuditLogEntry,
  CompletionNotification,
  DocumentPriority,
  DocumentRecord,
  DocumentTypeItem,
  DuplicateLayer,
  DuplicateMatchResult,
  DuplicateMetrics,
  DuplicateRuleSettings,
  FinishedReviewRecord,
  FolderColor,
  FolderInfo,
  NavSection,
  NotificationRuleSettings,
  OfficeInfo,
  ToastMessage,
  UserAccount,
  UserRole,
} from '../types/doctrack';
import {
  downloadSignedDocumentCopy,
  downloadSigningCopyDocument,
  getActiveSigningCopy,
  type DuplicateCandidateInput,
} from '../utils/fileUtils';

export interface SubmitDocumentPayload {
  title: string;
  documentTypeId?: string;
  documentType: string;
  requiredAction: string;
  originatingOfficeId: string;
  priority: DocumentPriority;
  isConfidential: boolean;
  fileName: string;
  fileSize: string;
  fileObject?: File | null;
  fileHash?: string;
  contentFingerprint?: string;
  approvalSteps: { officeId: string; stageLabel: string }[];
  separateRegistrationReason?: string;
  duplicateMatchContext?: DuplicateMatchResult;
}

interface DocTrackContextValue {
  authLoading: boolean;
  authConfig: AuthConfigResponse | null;
  configError: string | null;
  currentUser: UserAccount | null;
  activeNav: NavSection;
  setActiveNav: (nav: NavSection) => void;
  trackingPrefill: string;
  openTrackingFor: (trackingNumber: string) => void;
  clearTrackingPrefill: () => void;
  inboxSelectedDocId: string | null;
  setInboxSelectedDocId: (docId: string | null) => void;
  openInboxForDocument: (docId: string) => void;

  users: UserAccount[];
  offices: OfficeInfo[];
  folders: FolderInfo[];
  documentTypes: DocumentTypeItem[];
  templates: ApprovalPathTemplate[];
  documents: DocumentRecord[];
  finishedReviews: FinishedReviewRecord[];
  notifications: CompletionNotification[];
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  duplicateRules: DuplicateRuleSettings;
  notificationRules: NotificationRuleSettings;
  duplicateMetrics: DuplicateMetrics;
  auditLogs: AuditLogEntry[];
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;

  // Auth & Profile
  loginWithCredentials: (email: string, password: string) => Promise<void>;
  registerAccount: (payload: {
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
  }) => Promise<void>;
  signInWithGoogle: (payload: {
    credential: string;
    onboarding?: {
      role?: UserRole;
      officeId?: string;
      newOfficeName?: string;
      newOfficeCode?: string;
      roleTitle?: string;
    };
  }) => Promise<{ requiresOnboarding: boolean; googleProfile?: { email: string; name: string } }>;
  signOut: () => Promise<void>;
  refreshState: (silent?: boolean) => Promise<void>;
  updateProfile: (payload: { name: string; roleTitle: string }) => Promise<void>;
  changePassword: (payload: { currentPassword: string; newPassword: string }) => Promise<void>;

  // Submission & Duplicate Detection
  checkDuplicates: (candidate: DuplicateCandidateInput) => Promise<DuplicateMatchResult | null>;
  submitDocument: (payload: SubmitDocumentPayload) => Promise<DocumentRecord>;
  resubmitDocument: (params: {
    documentId: string;
    title: string;
    notes: string;
    fileObject?: File | null;
  }) => Promise<DocumentRecord>;
  compileIntoExistingDocument: (params: {
    targetDocumentId: string;
    fileName: string;
    fileSize: string;
    fileObject?: File | null;
    note: string;
    layer: DuplicateLayer;
    similarityScore: number;
  }) => Promise<DocumentRecord | null>;
  recordDuplicateCancel: (params: {
    matchedTrackingNumber: string;
    fileName: string;
    layer: DuplicateLayer;
    similarityScore: number;
  }) => Promise<void>;

  // Tracking & Downloads
  recordDocumentView: (doc: DocumentRecord) => void;
  previewStoredFile: (storedFileName: string, fileName: string) => void;
  downloadStoredOrGeneratedFile: (params: {
    storedFileName?: string;
    fileName: string;
    trackingNumber: string;
    title: string;
    signedBy?: string;
    signedAt?: string;
    officeName?: string;
    remarks?: string;
  }) => void;

  // Approver Workflow
  acknowledgeReceipt: (documentId: string) => Promise<void>;
  updateReviewRemarksDraft: (documentId: string, remarks: string) => void;
  approveCurrentStep: (documentId: string, remarks: string) => Promise<void>;
  returnDocument: (documentId: string, remarks: string) => Promise<void>;
  exportSigningCopyForDocument: (documentId: string) => Promise<void>;
  attachSignedFileForDocument: (
    documentId: string,
    fileName: string,
    fileSize: string,
    fileObject?: File | null
  ) => Promise<void>;
  releaseApprovedDocument: (documentId: string) => Promise<{
    released: boolean;
    destinationOffice: string;
    completed: boolean;
  }>;
  downloadSignedFile: (params: {
    trackingNumber: string;
    title: string;
    signedFileName: string;
    signedStoredName?: string;
    signedBy: string;
    signedAt: string;
    officeName: string;
    remarks?: string;
  }) => void;

  // Admin
  createUserAsAdmin: (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    officeId?: string;
    newOfficeName?: string;
    newOfficeCode?: string;
    roleTitle: string;
  }) => Promise<void>;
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
  ) => Promise<void>;
  deleteUserAsAdmin: (userId: string) => Promise<void>;
  toggleUserActive: (userId: string) => Promise<void>;
  deleteDocumentAsAdmin: (docId: string) => Promise<void>;
  createOffice: (payload: {
    code: string;
    name: string;
    officeGroup?: string;
    building?: string;
    headName?: string;
  }) => Promise<void>;
  updateOffice: (
    officeId: string,
    payload: {
      code: string;
      name: string;
      officeGroup?: string;
      building?: string;
      headName?: string;
    }
  ) => Promise<void>;
  deleteOffice: (officeId: string) => Promise<void>;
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
  }) => Promise<void>;
  deleteTemplate: (templateId: string) => Promise<void>;
  updateDuplicateRules: (
    next: Omit<DuplicateRuleSettings, 'updatedAt' | 'updatedBy'>
  ) => Promise<void>;
  updateNotificationRules: (
    next: Omit<NotificationRuleSettings, 'updatedAt' | 'updatedBy'>
  ) => Promise<void>;
  createFolder: (payload: { name: string; labelColor: FolderColor }) => Promise<void>;
  updateFolder: (
    folderId: string,
    payload: { name: string; labelColor: FolderColor }
  ) => Promise<void>;
  deleteFolder: (folderId: string) => Promise<void>;
  createDocumentType: (payload: { name: string; folderId: string }) => Promise<void>;
  updateDocumentType: (
    typeId: string,
    payload: { name: string; folderId: string }
  ) => Promise<void>;
  deleteDocumentType: (typeId: string) => Promise<void>;
}

const DocTrackContext = createContext<DocTrackContextValue | null>(null);

function getDefaultNavForRole(role: UserAccount['role']): NavSection {
  if (role === 'approver') return 'approver-dashboard';
  if (role === 'admin') return 'admin-analytics';
  return 'regular-dashboard';
}

const EMPTY_STATE: BootstrapState = {
  users: [],
  offices: [],
  folders: [],
  documentTypes: [],
  templates: [],
  documents: [],
  finishedReviews: [],
  notifications: [],
  duplicateRules: createDefaultDuplicateRules(),
  notificationRules: createDefaultNotificationRules(),
  duplicateMetrics: createEmptyDuplicateMetrics(),
  auditLogs: [],
};

export const DocTrackProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authLoading, setAuthLoading] = useState(true);
  const [authConfig, setAuthConfig] = useState<AuthConfigResponse | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [state, setState] = useState<BootstrapState>(EMPTY_STATE);
  const [activeNav, setActiveNav] = useState<NavSection>('regular-dashboard');
  const [trackingPrefill, setTrackingPrefill] = useState<string>('');
  const [inboxSelectedDocId, setInboxSelectedDocId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = (toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const refreshAuthConfig = async () => {
    try {
      const cfg = await api.getAuthConfig();
      setAuthConfig(cfg);
    } catch {
      // ignore if server still starting
    }
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [cfg, me] = await Promise.all([api.getAuthConfig(), api.getMe()]);
        if (!mounted) return;
        setAuthConfig(cfg);
        setConfigError(null);
        if (me.user && me.state) {
          setCurrentUser(me.user);
          setState(me.state);
          setActiveNav(getDefaultNavForRole(me.user.role));
        }
      } catch (err) {
        console.error('Bootstrap error:', err);
        if (mounted) {
          setConfigError(
            err instanceof Error ? err.message : 'Unable to connect to the DocTrack server.'
          );
        }
      } finally {
        if (mounted) setAuthLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const applyAuthSession = (user: UserAccount, nextState: BootstrapState, toastTitle: string, toastDesc: string) => {
    setCurrentUser(user);
    setState(nextState);
    setTrackingPrefill('');
    setInboxSelectedDocId(null);
    setActiveNav(getDefaultNavForRole(user.role));
    pushToast({
      type: 'success',
      title: toastTitle,
      description: toastDesc,
    });
  };

  const loginWithCredentials = async (email: string, password: string) => {
    const res = await api.login({ email, password });
    applyAuthSession(
      res.user,
      res.state,
      `Welcome back, ${res.user.name}`,
      `${res.user.officeName} · CHMSU Talisay Campus`
    );
  };

  const registerAccount: DocTrackContextValue['registerAccount'] = async (payload) => {
    const res = await api.register(payload);
    applyAuthSession(
      res.user,
      res.state,
      `Account created for ${res.user.name}`,
      `Signed in to ${res.user.officeName} workspace.`
    );
  };

  const signInWithGoogle: DocTrackContextValue['signInWithGoogle'] = async (payload) => {
    const res = await api.googleAuth(payload);
    if (res.requiresOnboarding) {
      return { requiresOnboarding: true, googleProfile: res.googleProfile };
    }
    if (res.user && res.state) {
      applyAuthSession(
        res.user,
        res.state,
        res.isNewAccount
          ? `University account registered: ${res.user.name}`
          : `Signed in with Google: ${res.user.name}`,
        `${res.user.email} · ${res.user.officeName}`
      );
    }
    return { requiresOnboarding: false };
  };

  const signOut = async () => {
    try {
      await api.logout();
    } catch {
      // clear local session regardless
    }
    setCurrentUser(null);
    setTrackingPrefill('');
    setInboxSelectedDocId(null);
    await refreshAuthConfig();
    pushToast({
      type: 'info',
      title: 'Signed out',
      description: 'Your session has ended securely.',
    });
  };

  const refreshState = async (silent = false) => {
    const res = await api.getState();
    setCurrentUser(res.user);
    setState(res.state);
    if (!silent) {
      pushToast({
        type: 'info',
        title: 'Records refreshed',
        description: 'Latest updates loaded.',
      });
    }
  };

  const updateProfile: DocTrackContextValue['updateProfile'] = async (payload) => {
    const res = await api.updateProfile(payload);
    setCurrentUser(res.user);
    setState(res.state);
    pushToast({
      type: 'success',
      title: 'Profile updated',
      description: 'Your account details have been saved.',
    });
  };

  const changePassword: DocTrackContextValue['changePassword'] = async (payload) => {
    await api.changePassword(payload);
    pushToast({
      type: 'success',
      title: 'Password updated',
      description: 'Use your new password the next time you sign in.',
    });
  };

  const clearTrackingPrefill = () => {
    setTrackingPrefill('');
  };

  const openTrackingFor = (trackingNumber: string) => {
    setTrackingPrefill(trackingNumber);
    if (currentUser?.role === 'approver') {
      setActiveNav('approver-track');
    } else if (currentUser?.role === 'admin') {
      setActiveNav('track-document');
    } else {
      setActiveNav('track-document');
    }
  };

  const openInboxForDocument = (docId: string) => {
    setInboxSelectedDocId(docId);
    setActiveNav('approver-inbox');
  };

  const checkDuplicates = async (
    candidate: DuplicateCandidateInput
  ): Promise<DuplicateMatchResult | null> => {
    const res = await api.checkDuplicate(candidate);
    return res.match;
  };

  const submitDocument = async (payload: SubmitDocumentPayload): Promise<DocumentRecord> => {
    const fd = new FormData();
    fd.append('title', payload.title);
    if (payload.documentTypeId) fd.append('documentTypeId', payload.documentTypeId);
    fd.append('documentType', payload.documentType);
    fd.append('requiredAction', payload.requiredAction);
    fd.append('originatingOfficeId', payload.originatingOfficeId);
    fd.append('priority', payload.priority);
    fd.append('isConfidential', String(payload.isConfidential));
    fd.append('fileName', payload.fileName);
    fd.append('fileSize', payload.fileSize);
    if (payload.fileHash) fd.append('fileHash', payload.fileHash);
    if (payload.contentFingerprint) fd.append('contentFingerprint', payload.contentFingerprint);
    fd.append('approvalSteps', JSON.stringify(payload.approvalSteps));
    if (payload.separateRegistrationReason) {
      fd.append('separateRegistrationReason', payload.separateRegistrationReason);
    }
    if (payload.duplicateMatchContext) {
      fd.append('duplicateMatchContext', JSON.stringify(payload.duplicateMatchContext));
    }
    if (payload.fileObject) {
      fd.append('file', payload.fileObject);
    }

    const res = await api.submitDocument(fd);
    setState(res.state);
    pushToast({
      type: 'success',
      title: `Document Registered: ${res.document.trackingNumber}`,
      description: `Routed to ${res.document.approvalPath[0]?.officeName ?? 'Receiving Office'}.`,
    });
    return res.document;
  };

  const resubmitDocument: DocTrackContextValue['resubmitDocument'] = async (params) => {
    const fd = new FormData();
    fd.append('title', params.title);
    fd.append('notes', params.notes);
    if (params.fileObject) {
      fd.append('file', params.fileObject);
    }
    const res = await api.resubmitDocument(params.documentId, fd);
    setState(res.state);
    pushToast({
      type: 'success',
      title: `Resubmitted: ${res.document.trackingNumber}`,
      description: `Returned to ${res.document.currentHolderName}.`,
    });
    return res.document;
  };

  const compileIntoExistingDocument: DocTrackContextValue['compileIntoExistingDocument'] = async (
    params
  ) => {
    const fd = new FormData();
    fd.append('fileName', params.fileName);
    fd.append('fileSize', params.fileSize);
    fd.append('note', params.note);
    fd.append('layer', params.layer);
    fd.append('similarityScore', String(params.similarityScore));
    if (params.fileObject) {
      fd.append('file', params.fileObject);
    }

    const res = await api.compileDocument(params.targetDocumentId, fd);
    setState(res.state);
    pushToast({
      type: 'success',
      title: `Compiled under ${res.document.trackingNumber}`,
      description: 'Duplicate prevented and file attached to existing record.',
    });
    return res.document;
  };

  const recordDuplicateCancel: DocTrackContextValue['recordDuplicateCancel'] = async (params) => {
    const res = await api.cancelDuplicate(params);
    setState(res.state);
    pushToast({
      type: 'info',
      title: 'Upload cancelled',
      description: 'Duplicate prevention decision recorded in Audit Trail.',
    });
  };

  const recordDocumentView = (doc: DocumentRecord) => {
    if (!currentUser) return;
    api
      .recordView(doc.id)
      .then((res) => setState(res.state))
      .catch(() => {
        // non-blocking view log
      });
  };

  const acknowledgeReceipt = async (documentId: string) => {
    const res = await api.acknowledgeReceipt(documentId);
    setState(res.state);
    pushToast({
      type: 'info',
      title: `Receipt acknowledged: ${res.document.trackingNumber}`,
      description: 'Document is now active in your office review workflow.',
    });
  };

  const updateReviewRemarksDraft = (documentId: string, remarks: string) => {
    setState((prev) => ({
      ...prev,
      documents: prev.documents.map((d) =>
        d.id === documentId ? { ...d, currentStepRemarksDraft: remarks } : d
      ),
    }));
    api.saveRemarksDraft(documentId, remarks).catch(() => {
      // background draft sync
    });
  };

  const approveCurrentStep = async (documentId: string, remarks: string) => {
    const res = await api.approveStep(documentId, remarks);
    setState(res.state);
    pushToast({
      type: 'success',
      title: 'Step 1 Complete: Document Approved',
      description: 'Export the signing copy and upload the signed scan before releasing.',
    });
  };

  const returnDocument = async (documentId: string, remarks: string) => {
    const res = await api.returnDocument(documentId, remarks);
    setState(res.state);
    pushToast({
      type: 'warning',
      title: `Document Returned: ${res.document.trackingNumber}`,
      description: `Returned to ${res.document.originatingOfficeName} with review remarks.`,
    });
  };

  const exportSigningCopyForDocument = async (documentId: string) => {
    if (!currentUser) return;
    const target = state.documents.find((d) => d.id === documentId);
    if (!target) return;

    const signingCopy = getActiveSigningCopy(target);
    if (signingCopy.storedFileName) {
      const url = `/api/files/${encodeURIComponent(signingCopy.storedFileName)}?name=${encodeURIComponent(signingCopy.fileName)}`;
      const a = document.createElement('a');
      a.href = url;
      a.download = signingCopy.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } else {
      downloadSigningCopyDocument(target, currentUser.officeName, currentUser.name);
    }

    const res = await api.exportSigningCopy(documentId);
    setState(res.state);
    pushToast({
      type: 'info',
      title: `Signing copy downloaded (${signingCopy.fileName})`,
      description: signingCopy.isFromPreviousOffice
        ? `Includes signature from ${signingCopy.previousOfficeName}. Add your signature and upload the updated signed file in Step 2.`
        : 'Add your office signature, then upload the signed file in Step 2 so it becomes the signing copy for the next office.',
    });
  };

  const attachSignedFileForDocument = async (
    documentId: string,
    fileName: string,
    fileSize: string,
    fileObject?: File | null
  ) => {
    const existing = state.documents.find((d) => d.id === documentId);
    const replaced = Boolean(existing?.currentStepSignedFileName);

    const fd = new FormData();
    fd.append('fileName', fileName);
    fd.append('fileSize', fileSize);
    if (fileObject) {
      fd.append('file', fileObject);
    }

    const res = await api.attachSignedFile(documentId, fd);
    setState(res.state);
    pushToast({
      type: 'success',
      title: replaced ? 'Signed file replaced' : 'Signed file attached',
      description: `${res.document.currentStepSignedFileName} (${res.document.currentStepSignedFileSize}) is ready for release.`,
    });
  };

  const releaseApprovedDocument = async (documentId: string) => {
    const res = await api.releaseDocument(documentId);
    setState(res.state);
    pushToast({
      type: 'success',
      title: res.completed
        ? 'Final Approval Completed!'
        : `Released to ${res.destinationOffice}`,
      description: `${res.document.trackingNumber} moved to Finished Reviewed archive.`,
    });
    return {
      released: res.released,
      destinationOffice: res.destinationOffice,
      completed: res.completed,
    };
  };

  const previewStoredFile = (storedFileName: string, fileName: string) => {
    const url = `/api/files/${encodeURIComponent(storedFileName)}?inline=1&name=${encodeURIComponent(fileName)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const downloadStoredOrGeneratedFile: DocTrackContextValue['downloadStoredOrGeneratedFile'] = (
    params
  ) => {
    if (params.storedFileName) {
      const url = `/api/files/${encodeURIComponent(params.storedFileName)}?name=${encodeURIComponent(params.fileName)}`;
      const a = document.createElement('a');
      a.href = url;
      a.download = params.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } else {
      downloadSignedDocumentCopy({
        trackingNumber: params.trackingNumber,
        title: params.title,
        signedFileName: params.fileName,
        signedBy: params.signedBy || currentUser?.name || 'CHMSU Personnel',
        signedAt: params.signedAt || new Date().toISOString(),
        officeName: params.officeName || 'CHMSU Talisay Campus',
        remarks: params.remarks,
      });
    }
    pushToast({
      type: 'success',
      title: 'File download started',
      description: params.fileName,
    });
  };

  const downloadSignedFile: DocTrackContextValue['downloadSignedFile'] = (params) => {
    downloadStoredOrGeneratedFile({
      storedFileName: params.signedStoredName,
      fileName: params.signedFileName,
      trackingNumber: params.trackingNumber,
      title: params.title,
      signedBy: params.signedBy,
      signedAt: params.signedAt,
      officeName: params.officeName,
      remarks: params.remarks,
    });
  };

  const createUserAsAdmin: DocTrackContextValue['createUserAsAdmin'] = async (payload) => {
    const res = await api.createUserAsAdmin(payload);
    setState(res.state);
    pushToast({
      type: 'success',
      title: `User account created: ${res.user.name}`,
      description: `${res.user.email} (${res.user.officeName}) can now sign in.`,
    });
  };

  const toggleUserActive = async (userId: string) => {
    const res = await api.toggleUserActive(userId);
    setState(res.state);
    pushToast({
      type: 'info',
      title: `${res.user.name} marked ${res.user.active ? 'Active' : 'Inactive'}`,
      description: 'Account status updated.',
    });
  };

  const updateUserAsAdmin: DocTrackContextValue['updateUserAsAdmin'] = async (userId, payload) => {
    const res = await api.updateUserAsAdmin(userId, payload);
    setState(res.state);
    if (currentUser?.id === res.user.id) {
      setCurrentUser(res.user);
    }
    pushToast({
      type: 'success',
      title: `Account updated: ${res.user.name}`,
      description: 'Changes have been saved.',
    });
  };

  const deleteUserAsAdmin = async (userId: string) => {
    const res = await api.deleteUserAsAdmin(userId);
    setState(res.state);
    pushToast({
      type: 'info',
      title: 'User account removed',
      description: 'The account has been permanently deleted.',
    });
  };

  const deleteDocumentAsAdmin = async (docId: string) => {
    const res = await api.deleteDocumentAsAdmin(docId);
    setState(res.state);
    pushToast({
      type: 'info',
      title: 'Document record removed',
      description: 'The document has been deleted from the registry.',
    });
  };

  const createOffice: DocTrackContextValue['createOffice'] = async (payload) => {
    const res = await api.createOffice(payload);
    setState(res.state);
    await refreshAuthConfig();
    pushToast({
      type: 'success',
      title: `Office added: ${res.office.name} (${res.office.code})`,
      description: 'Now available for user assignment and document routing.',
    });
  };

  const updateOffice: DocTrackContextValue['updateOffice'] = async (officeId, payload) => {
    const res = await api.updateOffice(officeId, payload);
    setState(res.state);
    await refreshAuthConfig();
    pushToast({
      type: 'success',
      title: `Office updated: ${res.office.name} (${res.office.code})`,
      description: 'Office details have been saved.',
    });
  };

  const deleteOffice: DocTrackContextValue['deleteOffice'] = async (officeId) => {
    const res = await api.deleteOffice(officeId);
    setState(res.state);
    await refreshAuthConfig();
    pushToast({
      type: 'info',
      title: 'Office removed',
      description: 'The office has been removed from the directory.',
    });
  };

  const createTemplate: DocTrackContextValue['createTemplate'] = async (payload) => {
    const res = await api.createTemplate(payload);
    setState(res.state);
    pushToast({
      type: 'success',
      title: `Approval path saved: ${res.template.name}`,
      description: `${res.template.stages.length} approval stage(s) configured.`,
    });
  };

  const deleteTemplate: DocTrackContextValue['deleteTemplate'] = async (templateId) => {
    const res = await api.deleteTemplate(templateId);
    setState(res.state);
    pushToast({
      type: 'info',
      title: 'Approval path removed',
      description: 'The routing template has been deleted.',
    });
  };

  const updateDuplicateRules: DocTrackContextValue['updateDuplicateRules'] = async (next) => {
    const res = await api.updateDuplicateRules(next);
    setState(res.state);
    pushToast({
      type: 'success',
      title: 'Duplicate detection rules saved',
      description: `Near-duplicate similarity threshold is now ${next.similarityThreshold}%.`,
    });
  };

  const updateNotificationRules: DocTrackContextValue['updateNotificationRules'] = async (next) => {
    const res = await api.updateNotificationRules(next);
    setState(res.state);
    pushToast({
      type: 'success',
      title: 'Notification & escalation rules saved',
      description: `Initial: ${next.initialReminderHours}h · Repeat: ${next.repeatReminderHours}h`,
    });
  };

  const createFolder: DocTrackContextValue['createFolder'] = async (payload) => {
    const res = await api.createFolder(payload);
    setState(res.state);
    pushToast({
      type: 'success',
      title: `Folder created: ${res.folder.name}`,
      description: 'Ready to link document types and auto-archive completed records.',
    });
  };

  const updateFolder: DocTrackContextValue['updateFolder'] = async (folderId, payload) => {
    const res = await api.updateFolder(folderId, payload);
    setState(res.state);
    pushToast({
      type: 'success',
      title: `Folder updated: ${res.folder.name}`,
      description: 'Updated folder name and label color across all linked documents.',
    });
  };

  const deleteFolder: DocTrackContextValue['deleteFolder'] = async (folderId) => {
    const res = await api.deleteFolder(folderId);
    setState(res.state);
    pushToast({
      type: 'info',
      title: 'Folder deleted',
      description: 'Category folder removed.',
    });
  };

  const createDocumentType: DocTrackContextValue['createDocumentType'] = async (payload) => {
    const res = await api.createDocumentType(payload);
    setState(res.state);
    pushToast({
      type: 'success',
      title: `Document type added: ${res.documentType.name}`,
      description: `Automatically linked to folder "${res.documentType.folderName}".`,
    });
  };

  const updateDocumentType: DocTrackContextValue['updateDocumentType'] = async (
    typeId,
    payload
  ) => {
    const res = await api.updateDocumentType(typeId, payload);
    setState(res.state);
    pushToast({
      type: 'success',
      title: `Document type updated: ${res.documentType.name}`,
      description: `Linked to folder "${res.documentType.folderName}".`,
    });
  };

  const deleteDocumentType: DocTrackContextValue['deleteDocumentType'] = async (typeId) => {
    const res = await api.deleteDocumentType(typeId);
    setState(res.state);
    pushToast({
      type: 'info',
      title: 'Document type removed',
      description: 'Removed from document submission options.',
    });
  };

  const markNotificationRead = async (notificationId: string) => {
    try {
      const res = await api.markNotificationRead(notificationId);
      setState(res.state);
    } catch {
      // ignore transient errors
    }
  };

  const markAllNotificationsRead = async () => {
    try {
      const res = await api.markAllNotificationsRead();
      setState(res.state);
    } catch {
      // ignore transient errors
    }
  };

  return (
    <DocTrackContext.Provider
      value={{
        authLoading,
        authConfig,
        configError,
        currentUser,
        activeNav,
        setActiveNav,
        trackingPrefill,
        openTrackingFor,
        clearTrackingPrefill,
        inboxSelectedDocId,
        setInboxSelectedDocId,
        openInboxForDocument,
        users: state.users,
        offices: state.offices,
        folders: state.folders,
        documentTypes: state.documentTypes,
        templates: state.templates,
        documents: state.documents,
        finishedReviews: state.finishedReviews,
        notifications: state.notifications ?? [],
        markNotificationRead,
        markAllNotificationsRead,
        duplicateRules: state.duplicateRules,
        notificationRules: state.notificationRules,
        duplicateMetrics: state.duplicateMetrics,
        auditLogs: state.auditLogs,
        toasts,
        dismissToast,
        pushToast,
        loginWithCredentials,
        registerAccount,
        signInWithGoogle,
        signOut,
        refreshState,
        updateProfile,
        changePassword,
        checkDuplicates,
        submitDocument,
        resubmitDocument,
        compileIntoExistingDocument,
        recordDuplicateCancel,
        recordDocumentView,
        previewStoredFile,
        downloadStoredOrGeneratedFile,
        acknowledgeReceipt,
        updateReviewRemarksDraft,
        approveCurrentStep,
        returnDocument,
        exportSigningCopyForDocument,
        attachSignedFileForDocument,
        releaseApprovedDocument,
        downloadSignedFile,
        createUserAsAdmin,
        updateUserAsAdmin,
        deleteUserAsAdmin,
        toggleUserActive,
        deleteDocumentAsAdmin,
        createOffice,
        updateOffice,
        deleteOffice,
        createTemplate,
        deleteTemplate,
        updateDuplicateRules,
        updateNotificationRules,
        createFolder,
        updateFolder,
        deleteFolder,
        createDocumentType,
        updateDocumentType,
        deleteDocumentType,
      }}
    >
      {children}
    </DocTrackContext.Provider>
  );
};

export function useDocTrack() {
  const ctx = useContext(DocTrackContext);
  if (!ctx) throw new Error('useDocTrack must be used inside DocTrackProvider');
  return ctx;
}
