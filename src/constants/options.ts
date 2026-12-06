import type {
  DuplicateMetrics,
  DuplicateRuleSettings,
  NotificationRuleSettings,
} from '../types/doctrack';

export const OFFICE_GROUPS = [
  'Office of the University President',
  'Office of the Vice President for Administration and Finance',
  'Office of the Vice President for Academic Affairs',
] as const;

export type OfficeGroupName = (typeof OFFICE_GROUPS)[number];

export interface OfficialOfficeSeed {
  id: string;
  code: string;
  name: string;
  officeGroup: OfficeGroupName;
}

export const OFFICIAL_CHMSU_OFFICES: OfficialOfficeSeed[] = [
  // Office of the University President
  {
    id: 'off-amo',
    code: 'AMO',
    name: 'Audit Management Office',
    officeGroup: 'Office of the University President',
  },
  {
    id: 'off-cier',
    code: 'CIER',
    name: 'Center for Internationalization and External Relations (CIER) Office',
    officeGroup: 'Office of the University President',
  },
  {
    id: 'off-ict',
    code: 'ICT',
    name: 'Information and Communications Technology (ICT) Unit',
    officeGroup: 'Office of the University President',
  },
  {
    id: 'off-legal',
    code: 'LEGAL',
    name: 'Legal Unit',
    officeGroup: 'Office of the University President',
  },
  {
    id: 'off-ubs',
    code: 'UBS',
    name: 'Office of the University Board Secretary',
    officeGroup: 'Office of the University President',
  },
  {
    id: 'off-oup',
    code: 'OUP',
    name: 'Office of the University President',
    officeGroup: 'Office of the University President',
  },
  {
    id: 'off-ppdm',
    code: 'PPDM',
    name: 'Physical Plant Development and Management (PPDM) Office',
    officeGroup: 'Office of the University President',
  },
  {
    id: 'off-pme',
    code: 'PME',
    name: 'Planning, Monitoring, and Evaluation (PME) Office',
    officeGroup: 'Office of the University President',
  },
  {
    id: 'off-qmo',
    code: 'QMO',
    name: 'Quality Management Office',
    officeGroup: 'Office of the University President',
  },

  // Office of the Vice President for Administration and Finance
  {
    id: 'off-acct',
    code: 'ACCT',
    name: 'Accounting Section',
    officeGroup: 'Office of the Vice President for Administration and Finance',
  },
  {
    id: 'off-bao',
    code: 'BAO',
    name: 'Business Affairs Office',
    officeGroup: 'Office of the Vice President for Administration and Finance',
  },
  {
    id: 'off-bdg',
    code: 'BDG',
    name: 'Budget Section',
    officeGroup: 'Office of the Vice President for Administration and Finance',
  },
  {
    id: 'off-cash',
    code: 'CASH',
    name: 'Cashier Management Section',
    officeGroup: 'Office of the Vice President for Administration and Finance',
  },
  {
    id: 'off-drrmo',
    code: 'DRRMO',
    name: 'Disaster Risk Reduction and Management Office',
    officeGroup: 'Office of the Vice President for Administration and Finance',
  },
  {
    id: 'off-gso',
    code: 'GSO',
    name: 'General Services Office',
    officeGroup: 'Office of the Vice President for Administration and Finance',
  },
  {
    id: 'off-hrmo',
    code: 'HRMO',
    name: 'Human Resource Management Office / Human Resource Development Office',
    officeGroup: 'Office of the Vice President for Administration and Finance',
  },
  {
    id: 'off-vpaf',
    code: 'VPAF',
    name: 'Office of the CAO / VPAF',
    officeGroup: 'Office of the Vice President for Administration and Finance',
  },
  {
    id: 'off-pmo',
    code: 'PMO',
    name: 'Procurement Management Office',
    officeGroup: 'Office of the Vice President for Administration and Finance',
  },
  {
    id: 'off-rmo',
    code: 'RMO',
    name: 'Records Management Office',
    officeGroup: 'Office of the Vice President for Administration and Finance',
  },
  {
    id: 'off-spmo',
    code: 'SPMO',
    name: 'Supply and Property Management Office',
    officeGroup: 'Office of the Vice President for Administration and Finance',
  },

  // Office of the Vice President for Academic Affairs
  {
    id: 'off-aao',
    code: 'AAO',
    name: 'Alumni Affairs Office',
    officeGroup: 'Office of the Vice President for Academic Affairs',
  },
  {
    id: 'off-cas',
    code: 'CAS',
    name: 'Office of the Dean, College of Arts and Sciences',
    officeGroup: 'Office of the Vice President for Academic Affairs',
  },
  {
    id: 'off-coed',
    code: 'COED',
    name: 'Office of the Dean, College of Education',
    officeGroup: 'Office of the Vice President for Academic Affairs',
  },
  {
    id: 'off-coe',
    code: 'COE',
    name: 'Office of the Dean, College of Engineering',
    officeGroup: 'Office of the Vice President for Academic Affairs',
  },
  {
    id: 'off-cit',
    code: 'CIT',
    name: 'Office of the Dean, College of Industrial Technology',
    officeGroup: 'Office of the Vice President for Academic Affairs',
  },
  {
    id: 'off-aep',
    code: 'AEP',
    name: 'Office of the Advanced Education Program',
    officeGroup: 'Office of the Vice President for Academic Affairs',
  },
  {
    id: 'off-oar',
    code: 'OAR',
    name: 'Office of the Admission and Registrarship',
    officeGroup: 'Office of the Vice President for Academic Affairs',
  },
  {
    id: 'off-cimd',
    code: 'CIMD',
    name: 'Office of the Curriculum and Instructional Materials Development',
    officeGroup: 'Office of the Vice President for Academic Affairs',
  },
  {
    id: 'off-ogs',
    code: 'OGS',
    name: 'Office of the Guidance Services',
    officeGroup: 'Office of the Vice President for Academic Affairs',
  },
  {
    id: 'off-olis',
    code: 'OLIS',
    name: 'Office of the Library and Information Services',
    officeGroup: 'Office of the Vice President for Academic Affairs',
  },
  {
    id: 'off-nstp',
    code: 'NSTP',
    name: 'Office of the National Service Training Program',
    officeGroup: 'Office of the Vice President for Academic Affairs',
  },
  {
    id: 'off-osas',
    code: 'OSAS',
    name: 'Office of the Students Affairs and Services',
    officeGroup: 'Office of the Vice President for Academic Affairs',
  },
  {
    id: 'off-ovpaa',
    code: 'OVPAA',
    name: 'Office of the Vice President for Academic Affairs',
    officeGroup: 'Office of the Vice President for Academic Affairs',
  },
  {
    id: 'off-dental',
    code: 'DENTAL',
    name: 'Dental Clinic',
    officeGroup: 'Office of the Vice President for Academic Affairs',
  },
  {
    id: 'off-medical',
    code: 'MED',
    name: 'Medical Clinic',
    officeGroup: 'Office of the Vice President for Academic Affairs',
  },
];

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
