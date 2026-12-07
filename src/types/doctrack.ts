export type UserRole = 'regular' | 'approver' | 'admin';

export type DocumentStatus =
  | 'Awaiting Receipt'
  | 'In Review'
  | 'Approved'
  | 'Returned'
  | 'Completed';

export type DocumentPriority = 'Standard' | 'Urgent' | 'Confidential';

export type DuplicateLayer = 'exact-file' | 'same-content' | 'near-duplicate';

export type AuditActionType =
  | 'REGISTER'
  | 'LOGIN'
  | 'LOGOUT'
  | 'UPLOAD'
  | 'VIEW'
  | 'APPROVE'
  | 'RETURN'
  | 'EDIT'
  | 'RELEASE'
  | 'DUPLICATE_COMPILED'
  | 'DUPLICATE_CANCELLED'
  | 'DUPLICATE_SEPARATE'
  | 'SETTINGS_UPDATE';

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  roleTitle: string;
  officeId: string;
  officeName: string;
  active: boolean;
  authProvider?: 'local' | 'google';
  lastLoginAt: string;
  avatarInitials: string;
}

export type FolderColor =
  | 'blue'
  | 'green'
  | 'orange'
  | 'purple'
  | 'red'
  | 'teal'
  | 'amber'
  | 'slate';

export interface FolderInfo {
  id: string;
  name: string;
  labelColor: FolderColor;
  createdAt?: string;
}

export interface DocumentTypeItem {
  id: string;
  name: string;
  folderId: string;
  folderName: string;
  folderColor: FolderColor;
  createdAt?: string;
}

export interface OfficeInfo {
  id: string;
  code: string;
  name: string;
  officeGroup: string;
  building: string;
  headName: string;
  avgTurnaroundHours: number;
  activeDocuments: number;
}

export interface ApprovalStep {
  id: string;
  officeId: string;
  officeName: string;
  stageLabel: string;
  status: 'pending' | 'current' | 'approved' | 'returned';
  receivedAt?: string;
  actedAt?: string;
  actedBy?: string;
  remarks?: string;
  signedFileName?: string;
  signedFileSize?: string;
  signedStoredName?: string;
  signingCopyExported?: boolean;
}

export interface ApprovalPathTemplate {
  id: string;
  name: string;
  documentType: string;
  description: string;
  estimatedDays: string;
  stages: {
    officeId: string;
    officeName: string;
    stageLabel: string;
    slaHours: number;
    approverRole: string;
  }[];
}

export interface DocumentMovement {
  id: string;
  timestamp: string;
  officeName: string;
  actorName: string;
  actorRole: string;
  action: string;
  remarks?: string;
  durationInOfficeHours?: number;
  signedFileName?: string;
}

export interface CompiledAttachment {
  id: string;
  fileName: string;
  fileSize: string;
  storedFileName?: string;
  uploadedBy: string;
  uploadedAt: string;
  note: string;
}

export interface DocumentRecord {
  id: string;
  trackingNumber: string;
  title: string;
  documentTypeId?: string;
  documentType: string;
  folderId?: string;
  folderName?: string;
  folderColor?: FolderColor;
  requiredAction: string;
  originatingOfficeId: string;
  originatingOfficeName: string;
  submittedByUserId: string;
  submittedByName: string;
  submittedAt: string;
  updatedAt: string;
  archivedAt?: string;
  status: DocumentStatus;
  priority: DocumentPriority;
  isConfidential: boolean;
  fileName: string;
  fileSize: string;
  storedFileName?: string;
  fileHash: string;
  contentFingerprint: string;
  approvalPath: ApprovalStep[];
  currentStepIndex: number;
  currentOfficeEnteredAt: string;
  currentHolderName: string;
  movements: DocumentMovement[];
  compiledAttachments: CompiledAttachment[];
  finalSignedFileName?: string;
  finalSignedFileSize?: string;
  finalSignedStoredName?: string;
  finalSignedBy?: string;
  finalSignedAt?: string;
  separateRegistrationReason?: string;
  // Draft workflow state for current approver step
  currentStepApprovedDraft?: boolean;
  currentStepSigningCopyExported?: boolean;
  currentStepSignedFileName?: string;
  currentStepSignedFileSize?: string;
  currentStepSignedStoredName?: string;
  currentStepRemarksDraft?: string;
}

export interface FinishedReviewRecord {
  id: string;
  documentId: string;
  trackingNumber: string;
  documentTitle: string;
  documentType: string;
  originatingOfficeName: string;
  officeId: string;
  officeName: string;
  reviewedBy: string;
  reviewedAt: string;
  decision: 'Approved & Released' | 'Returned';
  remarks: string;
  signedFileName?: string;
  signedFileSize?: string;
  signedStoredName?: string;
  destinationOfficeName: string;
  releasedToday?: boolean;
}

export interface DuplicateMatchResult {
  matchedDocument: DocumentRecord;
  layer: DuplicateLayer;
  similarityScore: number;
  matchReasons: string[];
  privacyRedacted: boolean;
}

export interface DuplicateRuleSettings {
  exactFileEnabled: boolean;
  sameContentEnabled: boolean;
  nearDuplicateEnabled: boolean;
  similarityThreshold: number; // 50 to 95
  privacySafeConfidentialMode: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface NotificationRuleSettings {
  initialReminderHours: number;
  repeatReminderHours: number;
  escalationThresholdHours: number;
  emailEnabled: boolean;
  inAppEnabled: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  role: UserRole;
  officeName: string;
  action: AuditActionType;
  affectedRecord: string;
  summary: string;
  details: Record<string, string | number | boolean>;
}

export interface CompletionNotification {
  id: string;
  recipientOfficeId: string;
  recipientUserId?: string;
  documentId: string;
  trackingNumber: string;
  documentTitle: string;
  documentType: string;
  finalOfficeName: string;
  finalSignedBy: string;
  finalSignedFileName: string;
  finalSignedFileSize: string;
  finalSignedStoredName?: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  readAt?: string;
}

export interface DuplicateMetrics {
  exactMatchesDetected: number;
  similarMatchesDetected: number;
  compiledCount: number;
  cancelledCount: number;
  separateRegisteredCount: number;
}

export type NavSection =
  // Regular User
  | 'regular-dashboard'
  | 'submit-document'
  | 'track-document'
  | 'document-archive'
  // Approver
  | 'approver-dashboard'
  | 'approver-inbox'
  | 'approver-archive'
  | 'approver-register'
  | 'approver-track'
  // Admin
  | 'admin-analytics'
  | 'admin-documents'
  | 'admin-folders'
  | 'admin-users'
  | 'admin-offices'
  | 'admin-duplicate-rules'
  | 'admin-notification-rules'
  | 'admin-audit-trail';

export interface ToastMessage {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  title: string;
  description?: string;
}
