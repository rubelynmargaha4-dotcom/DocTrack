import type {
  DuplicateMetrics,
  DuplicateRuleSettings,
  NotificationRuleSettings,
} from '../types/doctrack';

export const DOCUMENT_TYPES = [
  'Travel Authority',
  'Purchase Request',
  'Student Academic Record',
  'Memorandum / Policy Issuance',
  'Leave Application',
  'Budget Realignment',
  'Research & Extension Proposal',
  'Facility Reservation Request',
];

export const REQUIRED_ACTIONS = [
  'For Approval & Signature',
  'For Endorsement',
  'For Verification & Clearance',
  'For Budget Certification',
  'For Review & Comment',
  'For Official Release & Filing',
];

export function createDefaultDuplicateRules(): DuplicateRuleSettings {
  return {
    exactFileEnabled: true,
    sameContentEnabled: true,
    nearDuplicateEnabled: true,
    similarityThreshold: 75,
    privacySafeConfidentialMode: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'System Default',
  };
}

export function createDefaultNotificationRules(): NotificationRuleSettings {
  return {
    initialReminderHours: 24,
    repeatReminderHours: 12,
    escalationThresholdHours: 48,
    emailEnabled: true,
    inAppEnabled: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'System Default',
  };
}

export function createEmptyDuplicateMetrics(): DuplicateMetrics {
  return {
    exactMatchesDetected: 0,
    similarMatchesDetected: 0,
    compiledCount: 0,
    cancelledCount: 0,
    separateRegisteredCount: 0,
  };
}
