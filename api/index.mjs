// server/index.ts
import crypto2 from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import cookieParser from "cookie-parser";
import cors from "cors";
import "dotenv/config";
import express from "express";
import jwt from "jsonwebtoken";
import multer from "multer";

// src/utils/fileUtils.ts
function generateTrackingNumber(existingDocs) {
  const year = (/* @__PURE__ */ new Date()).getFullYear();
  const nums = existingDocs.map((d) => {
    const m = d.trackingNumber.match(/(\d+)$/);
    return m ? parseInt(m[1], 10) : 0;
  }).filter((n) => !Number.isNaN(n));
  const next = (nums.length ? Math.max(...nums) : 0) + 1;
  return `DT-${year}-TAL-${String(next).padStart(5, "0")}`;
}
function simpleHashString(input) {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, "0");
  return `sha256:${hex}94f1c8e2a3b07d62`;
}
function normalizeTextTokens(text) {
  const stopWords = /* @__PURE__ */ new Set([
    "for",
    "the",
    "and",
    "of",
    "to",
    "in",
    "on",
    "at",
    "by",
    "with",
    "a",
    "an",
    "chmsu",
    "talisay",
    "campus",
    "pdf",
    "docx",
    "doc",
    "request"
  ]);
  const cleaned = text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((t) => t.length > 2 && !stopWords.has(t));
  return new Set(cleaned);
}
function jaccardSimilarity(a, b) {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}
function runDuplicateDetection(candidate, documents, rules, currentUserRole) {
  const candidateHash = candidate.fileHash || simpleHashString(`${candidate.fileName}|${candidate.fileSize}`);
  const candidateFingerprint = candidate.contentFingerprint || candidate.title.toLowerCase().replace(/[^a-z0-9]/g, "");
  const candidateTokens = normalizeTextTokens(
    `${candidate.title} ${candidate.documentType} ${candidate.fileName}`
  );
  let bestMatch = null;
  for (const doc of documents) {
    let layer = null;
    let score = 0;
    const reasons = [];
    if (rules.exactFileEnabled && (doc.fileHash === candidateHash || doc.fileName.toLowerCase() === candidate.fileName.toLowerCase() && doc.fileSize === candidate.fileSize)) {
      layer = "exact-file";
      score = 100;
      reasons.push("Identical file cryptographic hash (SHA-256) and byte size");
      reasons.push(`Matching filename: ${doc.fileName}`);
    }
    if (!layer && rules.sameContentEnabled) {
      const normalizedDocFp = doc.contentFingerprint.toLowerCase();
      const normalizedCandFp = candidateFingerprint.toLowerCase();
      if (normalizedDocFp && normalizedCandFp && (normalizedDocFp === normalizedCandFp || normalizedDocFp.includes(normalizedCandFp) || normalizedCandFp.includes(normalizedDocFp)) && normalizedCandFp.length >= 12) {
        layer = "same-content";
        score = 94;
        reasons.push("Normalized text & document content fingerprint match");
        reasons.push(`Same document category (${doc.documentType}) with matching substance`);
      }
    }
    if (!layer && rules.nearDuplicateEnabled) {
      const docTokens = normalizeTextTokens(
        `${doc.title} ${doc.documentType} ${doc.fileName}`
      );
      const tokenSim = jaccardSimilarity(candidateTokens, docTokens);
      const sameTypeBonus = doc.documentType === candidate.documentType ? 0.16 : 0;
      const computedScore = Math.min(92, Math.round((tokenSim * 0.84 + sameTypeBonus) * 100));
      if (computedScore >= rules.similarityThreshold) {
        layer = "near-duplicate";
        score = computedScore;
        reasons.push(
          `Title & metadata token similarity (${computedScore}%) exceeds active ${rules.similarityThreshold}% threshold`
        );
        if (doc.documentType === candidate.documentType) {
          reasons.push(`Matching document classification: ${doc.documentType}`);
        }
      }
    }
    if (layer && (!bestMatch || score > bestMatch.similarityScore)) {
      const shouldRedact = rules.privacySafeConfidentialMode && doc.isConfidential && currentUserRole !== "admin" && doc.originatingOfficeId !== candidate.submitterOfficeId;
      bestMatch = {
        matchedDocument: doc,
        layer,
        similarityScore: score,
        matchReasons: reasons,
        privacyRedacted: shouldRedact
      };
    }
  }
  return bestMatch;
}
function getActiveSigningCopy(doc) {
  const maxPrevIdx = Math.min(doc.currentStepIndex - 1, doc.approvalPath.length - 1);
  for (let i = maxPrevIdx; i >= 0; i -= 1) {
    const prevStep = doc.approvalPath[i];
    if (prevStep && prevStep.status === "approved" && prevStep.signedFileName) {
      return {
        fileName: prevStep.signedFileName,
        fileSize: prevStep.signedFileSize || doc.fileSize,
        storedFileName: prevStep.signedStoredName,
        sourceLabel: `Signed copy from ${prevStep.officeName} (Step ${i + 1})`,
        isFromPreviousOffice: true,
        previousOfficeName: prevStep.officeName,
        previousStepNumber: i + 1,
        signedBy: prevStep.actedBy,
        signedAt: prevStep.actedAt
      };
    }
  }
  return {
    fileName: doc.fileName,
    fileSize: doc.fileSize,
    storedFileName: doc.storedFileName,
    sourceLabel: `Original submitted file (${doc.originatingOfficeName})`,
    isFromPreviousOffice: false,
    signedBy: doc.submittedByName,
    signedAt: doc.submittedAt
  };
}

// server/db.ts
import crypto from "node:crypto";
import "dotenv/config";
import { Client, Pool } from "pg";

// src/constants/options.ts
var OFFICIAL_CHMSU_OFFICES = [
  // Office of the University President
  {
    id: "off-amo",
    code: "AMO",
    name: "Audit Management Office",
    officeGroup: "Office of the University President"
  },
  {
    id: "off-cier",
    code: "CIER",
    name: "Center for Internationalization and External Relations (CIER) Office",
    officeGroup: "Office of the University President"
  },
  {
    id: "off-ict",
    code: "ICT",
    name: "Information and Communications Technology (ICT) Unit",
    officeGroup: "Office of the University President"
  },
  {
    id: "off-legal",
    code: "LEGAL",
    name: "Legal Unit",
    officeGroup: "Office of the University President"
  },
  {
    id: "off-ubs",
    code: "UBS",
    name: "Office of the University Board Secretary",
    officeGroup: "Office of the University President"
  },
  {
    id: "off-oup",
    code: "OUP",
    name: "Office of the University President",
    officeGroup: "Office of the University President"
  },
  {
    id: "off-ppdm",
    code: "PPDM",
    name: "Physical Plant Development and Management (PPDM) Office",
    officeGroup: "Office of the University President"
  },
  {
    id: "off-pme",
    code: "PME",
    name: "Planning, Monitoring, and Evaluation (PME) Office",
    officeGroup: "Office of the University President"
  },
  {
    id: "off-qmo",
    code: "QMO",
    name: "Quality Management Office",
    officeGroup: "Office of the University President"
  },
  // Office of the Vice President for Administration and Finance
  {
    id: "off-acct",
    code: "ACCT",
    name: "Accounting Section",
    officeGroup: "Office of the Vice President for Administration and Finance"
  },
  {
    id: "off-bao",
    code: "BAO",
    name: "Business Affairs Office",
    officeGroup: "Office of the Vice President for Administration and Finance"
  },
  {
    id: "off-bdg",
    code: "BDG",
    name: "Budget Section",
    officeGroup: "Office of the Vice President for Administration and Finance"
  },
  {
    id: "off-cash",
    code: "CASH",
    name: "Cashier Management Section",
    officeGroup: "Office of the Vice President for Administration and Finance"
  },
  {
    id: "off-drrmo",
    code: "DRRMO",
    name: "Disaster Risk Reduction and Management Office",
    officeGroup: "Office of the Vice President for Administration and Finance"
  },
  {
    id: "off-gso",
    code: "GSO",
    name: "General Services Office",
    officeGroup: "Office of the Vice President for Administration and Finance"
  },
  {
    id: "off-hrmo",
    code: "HRMO",
    name: "Human Resource Management Office / Human Resource Development Office",
    officeGroup: "Office of the Vice President for Administration and Finance"
  },
  {
    id: "off-vpaf",
    code: "VPAF",
    name: "Office of the CAO / VPAF",
    officeGroup: "Office of the Vice President for Administration and Finance"
  },
  {
    id: "off-pmo",
    code: "PMO",
    name: "Procurement Management Office",
    officeGroup: "Office of the Vice President for Administration and Finance"
  },
  {
    id: "off-rmo",
    code: "RMO",
    name: "Records Management Office",
    officeGroup: "Office of the Vice President for Administration and Finance"
  },
  {
    id: "off-spmo",
    code: "SPMO",
    name: "Supply and Property Management Office",
    officeGroup: "Office of the Vice President for Administration and Finance"
  },
  // Office of the Vice President for Academic Affairs
  {
    id: "off-aao",
    code: "AAO",
    name: "Alumni Affairs Office",
    officeGroup: "Office of the Vice President for Academic Affairs"
  },
  {
    id: "off-cas",
    code: "CAS",
    name: "Office of the Dean, College of Arts and Sciences",
    officeGroup: "Office of the Vice President for Academic Affairs"
  },
  {
    id: "off-coed",
    code: "COED",
    name: "Office of the Dean, College of Education",
    officeGroup: "Office of the Vice President for Academic Affairs"
  },
  {
    id: "off-coe",
    code: "COE",
    name: "Office of the Dean, College of Engineering",
    officeGroup: "Office of the Vice President for Academic Affairs"
  },
  {
    id: "off-cit",
    code: "CIT",
    name: "Office of the Dean, College of Industrial Technology",
    officeGroup: "Office of the Vice President for Academic Affairs"
  },
  {
    id: "off-aep",
    code: "AEP",
    name: "Office of the Advanced Education Program",
    officeGroup: "Office of the Vice President for Academic Affairs"
  },
  {
    id: "off-oar",
    code: "OAR",
    name: "Office of the Admission and Registrarship",
    officeGroup: "Office of the Vice President for Academic Affairs"
  },
  {
    id: "off-cimd",
    code: "CIMD",
    name: "Office of the Curriculum and Instructional Materials Development",
    officeGroup: "Office of the Vice President for Academic Affairs"
  },
  {
    id: "off-ogs",
    code: "OGS",
    name: "Office of the Guidance Services",
    officeGroup: "Office of the Vice President for Academic Affairs"
  },
  {
    id: "off-olis",
    code: "OLIS",
    name: "Office of the Library and Information Services",
    officeGroup: "Office of the Vice President for Academic Affairs"
  },
  {
    id: "off-nstp",
    code: "NSTP",
    name: "Office of the National Service Training Program",
    officeGroup: "Office of the Vice President for Academic Affairs"
  },
  {
    id: "off-osas",
    code: "OSAS",
    name: "Office of the Students Affairs and Services",
    officeGroup: "Office of the Vice President for Academic Affairs"
  },
  {
    id: "off-ovpaa",
    code: "OVPAA",
    name: "Office of the Vice President for Academic Affairs",
    officeGroup: "Office of the Vice President for Academic Affairs"
  },
  {
    id: "off-dental",
    code: "DENTAL",
    name: "Dental Clinic",
    officeGroup: "Office of the Vice President for Academic Affairs"
  },
  {
    id: "off-medical",
    code: "MED",
    name: "Medical Clinic",
    officeGroup: "Office of the Vice President for Academic Affairs"
  }
];
function createDefaultDuplicateRules() {
  return {
    exactFileEnabled: true,
    sameContentEnabled: true,
    nearDuplicateEnabled: true,
    similarityThreshold: 75,
    privacySafeConfidentialMode: true,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    updatedBy: "System Default"
  };
}
function createDefaultNotificationRules() {
  return {
    initialReminderHours: 24,
    repeatReminderHours: 12,
    escalationThresholdHours: 48,
    emailEnabled: true,
    inAppEnabled: true,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    updatedBy: "System Default"
  };
}
function createEmptyDuplicateMetrics() {
  return {
    exactMatchesDetected: 0,
    similarMatchesDetected: 0,
    compiledCount: 0,
    cancelledCount: 0,
    separateRegisteredCount: 0
  };
}

// server/db.ts
var CONNECTION_STRING = process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/doctrack";
var USE_SSL = process.env.PGSSL === "true" || CONNECTION_STRING.includes("sslmode=require") || CONNECTION_STRING.includes("neon.tech") || CONNECTION_STRING.includes("supabase.co");
var pool = new Pool({
  connectionString: CONNECTION_STRING,
  ssl: USE_SSL ? { rejectUnauthorized: false } : void 0,
  max: process.env.VERCEL ? 5 : 10,
  idleTimeoutMillis: 3e4
});
var SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS offices (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  office_group TEXT NOT NULL DEFAULT '',
  building TEXT NOT NULL DEFAULT '',
  head_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE offices ADD COLUMN IF NOT EXISTS office_group TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_offices_code ON offices (UPPER(code));
CREATE INDEX IF NOT EXISTS idx_offices_group ON offices (office_group);

CREATE TABLE IF NOT EXISTS folders (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  label_color TEXT NOT NULL DEFAULT 'blue',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS document_types (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  folder_id TEXT NOT NULL REFERENCES folders(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_document_types_folder ON document_types (folder_id);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  auth_provider TEXT NOT NULL DEFAULT 'local',
  google_sub TEXT,
  role TEXT NOT NULL,
  role_title TEXT NOT NULL,
  office_id TEXT NOT NULL,
  office_name TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  avatar_initials TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  tracking_number TEXT NOT NULL UNIQUE,
  folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL,
  origin_office_id TEXT,
  archived_at TIMESTAMPTZ,
  data_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
ALTER TABLE documents ADD COLUMN IF NOT EXISTS folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS origin_office_id TEXT;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_documents_tracking ON documents (tracking_number);
CREATE INDEX IF NOT EXISTS idx_documents_created_at ON documents (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_documents_folder_id ON documents (folder_id);
CREATE INDEX IF NOT EXISTS idx_documents_origin_office_id ON documents (origin_office_id);
CREATE INDEX IF NOT EXISTS idx_documents_archived_at ON documents (archived_at DESC);

CREATE TABLE IF NOT EXISTS finished_reviews (
  id TEXT PRIMARY KEY,
  office_id TEXT NOT NULL,
  data_json JSONB NOT NULL,
  reviewed_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_finished_reviews_office ON finished_reviews (office_id);
CREATE INDEX IF NOT EXISTS idx_finished_reviews_date ON finished_reviews (reviewed_at DESC);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  timestamp TIMESTAMPTZ NOT NULL,
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  role TEXT NOT NULL,
  office_name TEXT NOT NULL,
  action TEXT NOT NULL,
  affected_record TEXT NOT NULL,
  summary TEXT NOT NULL,
  details_json JSONB NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs (action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs (user_id);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value_json JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS stored_files (
  stored_name TEXT PRIMARY KEY,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  size_bytes INTEGER NOT NULL,
  content BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  recipient_office_id TEXT NOT NULL,
  recipient_user_id TEXT,
  document_id TEXT NOT NULL,
  tracking_number TEXT NOT NULL,
  document_title TEXT NOT NULL,
  document_type TEXT NOT NULL,
  final_office_name TEXT NOT NULL,
  final_signed_by TEXT NOT NULL,
  final_signed_file_name TEXT NOT NULL,
  final_signed_file_size TEXT NOT NULL,
  final_signed_stored_name TEXT,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_notifications_office ON notifications (recipient_office_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON notifications (recipient_office_id, is_read);
`;
function getDatabaseDisplayInfo() {
  try {
    const parsed = new URL(CONNECTION_STRING);
    return {
      host: parsed.hostname || "localhost",
      port: parsed.port || "5432",
      database: parsed.pathname.replace(/^\//, "") || "doctrack"
    };
  } catch {
    return { host: "localhost", port: "5432", database: "doctrack" };
  }
}
async function ensureDatabaseExists() {
  let targetDb = "doctrack";
  let adminUrl = "";
  try {
    const parsed = new URL(CONNECTION_STRING);
    targetDb = parsed.pathname.replace(/^\//, "") || "doctrack";
    if (!/^[a-zA-Z0-9_]+$/.test(targetDb)) return;
    parsed.pathname = "/postgres";
    adminUrl = parsed.toString();
  } catch {
    return;
  }
  const adminClient = new Client({
    connectionString: adminUrl,
    ssl: USE_SSL ? { rejectUnauthorized: false } : void 0
  });
  try {
    await adminClient.connect();
    const check = await adminClient.query("SELECT 1 FROM pg_database WHERE datname = $1", [
      targetDb
    ]);
    if (check.rowCount === 0) {
      await adminClient.query(`CREATE DATABASE "${targetDb}"`);
      console.log(`Created PostgreSQL database "${targetDb}".`);
    }
  } catch {
  } finally {
    await adminClient.end().catch(() => {
    });
  }
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPassword(password, stored) {
  const [salt, expectedHex] = stored.split(":");
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}
function computeInitials(name) {
  const parts = name.replace(/^(Dr\.|Prof\.|Engr\.|Mr\.|Ms\.|Mrs\.|Atty\.|CPA)\s+/i, "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CU";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
async function initSchema() {
  await pool.query(SCHEMA_SQL);
}
async function initDatabase() {
  if (!process.env.VERCEL) {
    await ensureDatabaseExists();
  }
  await initSchema();
  const defaultSettings = [
    ["duplicate_rules", createDefaultDuplicateRules()],
    ["notification_rules", createDefaultNotificationRules()],
    ["duplicate_metrics", createEmptyDuplicateMetrics()],
    ["approval_templates", []]
  ];
  for (const [key, value] of defaultSettings) {
    await pool.query(
      `INSERT INTO settings (key, value_json)
       VALUES ($1, $2::jsonb)
       ON CONFLICT (key) DO NOTHING`,
      [key, JSON.stringify(value)]
    );
  }
  for (const off of OFFICIAL_CHMSU_OFFICES) {
    await pool.query(
      `INSERT INTO offices (id, code, name, office_group, building, head_name)
       VALUES ($1, $2, $3, $4, '', '')
       ON CONFLICT (code) DO UPDATE SET
         office_group = CASE
           WHEN offices.office_group = '' THEN EXCLUDED.office_group
           ELSE offices.office_group
         END`,
      [off.id, off.code, off.name, off.officeGroup]
    );
  }
}
var dbReadyPromise = null;
function ensureDbInitialized() {
  if (!dbReadyPromise) {
    dbReadyPromise = initDatabase().catch((err) => {
      dbReadyPromise = null;
      throw err;
    });
  }
  return dbReadyPromise;
}
async function saveStoredFile(params) {
  const safeOrig = params.originalName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storedName = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}-${safeOrig}`;
  await pool.query(
    `INSERT INTO stored_files (stored_name, original_name, mime_type, size_bytes, content)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      storedName,
      params.originalName,
      params.mimeType || "application/octet-stream",
      params.buffer.length,
      params.buffer
    ]
  );
  return storedName;
}
async function getStoredFile(storedName) {
  const res = await pool.query("SELECT * FROM stored_files WHERE stored_name = $1 LIMIT 1", [storedName]);
  const row = res.rows[0];
  if (!row) return null;
  return {
    storedName: row.stored_name,
    originalName: row.original_name,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    content: row.content
  };
}
function mapOfficeRow(row) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    officeGroup: row.office_group || "",
    building: row.building || "",
    headName: row.head_name || "",
    avgTurnaroundHours: 0,
    activeDocuments: 0
  };
}
async function getAllOffices() {
  const res = await pool.query(
    "SELECT * FROM offices ORDER BY office_group ASC, name ASC"
  );
  return res.rows.map(mapOfficeRow);
}
async function getAllOfficesWithMetrics(documents) {
  const offices = await getAllOffices();
  return offices.map((office) => {
    const activeDocuments = documents.filter((d) => {
      if (d.status === "Completed" || d.status === "Returned") return false;
      const curStep = d.approvalPath[d.currentStepIndex];
      return curStep?.officeId === office.id;
    }).length;
    const durations = [];
    for (const doc of documents) {
      for (const mv of doc.movements) {
        if (mv.officeName.toLowerCase() === office.name.toLowerCase() && typeof mv.durationInOfficeHours === "number" && mv.durationInOfficeHours >= 0) {
          durations.push(mv.durationInOfficeHours);
        }
      }
    }
    const avgTurnaroundHours = durations.length > 0 ? Math.round(durations.reduce((sum, h) => sum + h, 0) / durations.length * 10) / 10 : 0;
    return {
      ...office,
      activeDocuments,
      avgTurnaroundHours
    };
  });
}
async function getOfficeById(id) {
  const res = await pool.query("SELECT * FROM offices WHERE id = $1 LIMIT 1", [id]);
  return res.rows[0] ? mapOfficeRow(res.rows[0]) : null;
}
async function getOfficeByCode(code) {
  const res = await pool.query(
    "SELECT * FROM offices WHERE UPPER(code) = UPPER($1) LIMIT 1",
    [code.trim()]
  );
  return res.rows[0] ? mapOfficeRow(res.rows[0]) : null;
}
async function createOffice(params) {
  const cleanCode = params.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  const cleanName = params.name.trim();
  const id = `off-${cleanCode.toLowerCase()}-${crypto.randomBytes(3).toString("hex")}`;
  const res = await pool.query(
    `INSERT INTO offices (id, code, name, office_group, building, head_name)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [
      id,
      cleanCode,
      cleanName,
      (params.officeGroup || "").trim(),
      (params.building || "").trim(),
      (params.headName || "").trim()
    ]
  );
  return mapOfficeRow(res.rows[0]);
}
async function deleteOffice(id) {
  const res = await pool.query("DELETE FROM offices WHERE id = $1 RETURNING *", [id]);
  return res.rows[0] ? mapOfficeRow(res.rows[0]) : null;
}
async function updateOfficeInDb(id, params) {
  const cleanCode = params.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  const cleanName = params.name.trim();
  const res = await pool.query(
    `UPDATE offices
     SET code = $2, name = $3, office_group = $4, building = $5, head_name = $6
     WHERE id = $1
     RETURNING *`,
    [
      id,
      cleanCode,
      cleanName,
      (params.officeGroup || "").trim(),
      (params.building || "").trim(),
      (params.headName || "").trim()
    ]
  );
  if (!res.rows[0]) return null;
  await pool.query("UPDATE users SET office_name = $2 WHERE office_id = $1", [id, cleanName]);
  return mapOfficeRow(res.rows[0]);
}
async function countUsersInOffice(officeId) {
  const res = await pool.query(
    "SELECT COUNT(*)::text AS cnt FROM users WHERE office_id = $1",
    [officeId]
  );
  return Number(res.rows[0]?.cnt ?? 0);
}
async function resolveOrCreateOffice(params) {
  if (params.newOfficeName?.trim()) {
    const cleanName = params.newOfficeName.trim();
    const derivedCode = params.newOfficeCode?.trim() || cleanName.split(/\s+/).map((w) => w[0]).join("").toUpperCase().slice(0, 6) || "UNIT";
    const existingByCode = await getOfficeByCode(derivedCode);
    if (existingByCode) {
      return existingByCode;
    }
    return createOffice({
      code: derivedCode,
      name: cleanName,
      building: params.newOfficeBuilding,
      headName: params.newOfficeHead
    });
  }
  if (params.officeId?.trim()) {
    const existing = await getOfficeById(params.officeId.trim());
    if (existing) return existing;
  }
  const all = await getAllOffices();
  if (all.length > 0) return all[0];
  throw new Error("Please enter an office/department name and code to create your first office.");
}
function toIso(val) {
  return val instanceof Date ? val.toISOString() : new Date(val).toISOString();
}
function mapUserRow(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    roleTitle: row.role_title,
    officeId: row.office_id,
    officeName: row.office_name,
    active: Boolean(row.active),
    authProvider: row.auth_provider === "google" ? "google" : "local",
    lastLoginAt: toIso(row.last_login_at),
    avatarInitials: row.avatar_initials
  };
}
async function getAllUsers() {
  const res = await pool.query(
    "SELECT * FROM users ORDER BY created_at DESC, name ASC"
  );
  return res.rows.map(mapUserRow);
}
async function getUserRowByEmail(email) {
  const res = await pool.query(
    "SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1",
    [email.trim()]
  );
  return res.rows[0] ?? null;
}
async function getUserRowById(id) {
  const res = await pool.query("SELECT * FROM users WHERE id = $1 LIMIT 1", [id]);
  return res.rows[0] ?? null;
}
async function createUserAccount(params) {
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const id = `usr-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const passwordHash = params.password ? hashPassword(params.password) : hashPassword(crypto.randomBytes(24).toString("hex"));
  const initials = computeInitials(params.name);
  const res = await pool.query(
    `INSERT INTO users (
      id, name, email, password_hash, auth_provider, google_sub,
      role, role_title, office_id, office_name, active,
      last_login_at, created_at, avatar_initials
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,TRUE,$11,$12,$13)
    RETURNING *`,
    [
      id,
      params.name.trim(),
      params.email.trim().toLowerCase(),
      passwordHash,
      params.authProvider,
      params.googleSub ?? null,
      params.role,
      params.roleTitle.trim() || (params.role === "approver" ? "Office Reviewing Officer" : params.role === "admin" ? "System Administrator" : "Campus Member"),
      params.officeId,
      params.officeName,
      nowIso,
      nowIso,
      initials
    ]
  );
  return mapUserRow(res.rows[0]);
}
async function updateUserLastLogin(userId) {
  await pool.query("UPDATE users SET last_login_at = $1 WHERE id = $2", [
    (/* @__PURE__ */ new Date()).toISOString(),
    userId
  ]);
}
async function linkGoogleSub(userId, googleSub) {
  await pool.query(
    "UPDATE users SET google_sub = $1, last_login_at = $2 WHERE id = $3",
    [googleSub, (/* @__PURE__ */ new Date()).toISOString(), userId]
  );
}
async function toggleUserActiveInDb(userId) {
  const res = await pool.query(
    "UPDATE users SET active = NOT active WHERE id = $1 RETURNING *",
    [userId]
  );
  return res.rows[0] ? mapUserRow(res.rows[0]) : null;
}
async function updateUserInDb(userId, params) {
  const existing = await getUserRowById(userId);
  if (!existing) return null;
  const nextName = params.name?.trim() || existing.name;
  const nextEmail = params.email?.trim().toLowerCase() || existing.email;
  const nextRole = params.role || existing.role;
  const nextTitle = params.roleTitle !== void 0 ? params.roleTitle.trim() : existing.role_title;
  const nextOfficeId = params.officeId || existing.office_id;
  const nextOfficeName = params.officeName || existing.office_name;
  const nextPasswordHash = params.password ? hashPassword(params.password) : existing.password_hash;
  const nextInitials = computeInitials(nextName);
  const res = await pool.query(
    `UPDATE users
     SET name = $2,
         email = $3,
         role = $4,
         role_title = $5,
         office_id = $6,
         office_name = $7,
         password_hash = $8,
         avatar_initials = $9
     WHERE id = $1
     RETURNING *`,
    [
      userId,
      nextName,
      nextEmail,
      nextRole,
      nextTitle,
      nextOfficeId,
      nextOfficeName,
      nextPasswordHash,
      nextInitials
    ]
  );
  return res.rows[0] ? mapUserRow(res.rows[0]) : null;
}
async function deleteUserFromDb(userId) {
  const res = await pool.query("DELETE FROM users WHERE id = $1 RETURNING *", [userId]);
  return res.rows[0] ? mapUserRow(res.rows[0]) : null;
}
async function countAllUsers() {
  const res = await pool.query("SELECT COUNT(*)::text AS cnt FROM users");
  return Number(res.rows[0]?.cnt ?? 0);
}
var VALID_FOLDER_COLORS = /* @__PURE__ */ new Set([
  "blue",
  "green",
  "orange",
  "purple",
  "red",
  "teal",
  "amber",
  "slate"
]);
function sanitizeFolderColor(color) {
  const c = (color || "blue").trim().toLowerCase();
  return VALID_FOLDER_COLORS.has(c) ? c : "blue";
}
function mapFolderRow(row) {
  return {
    id: row.id,
    name: row.name,
    labelColor: sanitizeFolderColor(row.label_color),
    createdAt: toIso(row.created_at)
  };
}
async function getAllFolders() {
  const res = await pool.query("SELECT * FROM folders ORDER BY name ASC");
  return res.rows.map(mapFolderRow);
}
async function getFolderById(id) {
  const res = await pool.query("SELECT * FROM folders WHERE id = $1 LIMIT 1", [id]);
  return res.rows[0] ? mapFolderRow(res.rows[0]) : null;
}
async function getFolderByName(name) {
  const res = await pool.query(
    "SELECT * FROM folders WHERE LOWER(name) = LOWER($1) LIMIT 1",
    [name.trim()]
  );
  return res.rows[0] ? mapFolderRow(res.rows[0]) : null;
}
async function createFolder(params) {
  const cleanName = params.name.trim();
  const color = sanitizeFolderColor(params.labelColor);
  const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 20);
  const id = `fld-${slug || "cat"}-${crypto.randomBytes(3).toString("hex")}`;
  const res = await pool.query(
    `INSERT INTO folders (id, name, label_color)
     VALUES ($1, $2, $3)
     RETURNING *`,
    [id, cleanName, color]
  );
  return mapFolderRow(res.rows[0]);
}
async function updateFolderInDb(id, params) {
  const cleanName = params.name.trim();
  const color = sanitizeFolderColor(params.labelColor);
  const res = await pool.query(
    `UPDATE folders SET name = $2, label_color = $3 WHERE id = $1 RETURNING *`,
    [id, cleanName, color]
  );
  return res.rows[0] ? mapFolderRow(res.rows[0]) : null;
}
async function countDocumentTypesInFolder(folderId) {
  const res = await pool.query(
    "SELECT COUNT(*)::text AS cnt FROM document_types WHERE folder_id = $1",
    [folderId]
  );
  return Number(res.rows[0]?.cnt ?? 0);
}
async function deleteFolder(id) {
  const res = await pool.query("DELETE FROM folders WHERE id = $1 RETURNING *", [id]);
  return res.rows[0] ? mapFolderRow(res.rows[0]) : null;
}
function mapDocumentTypeRow(row) {
  return {
    id: row.id,
    name: row.name,
    folderId: row.folder_id,
    folderName: row.folder_name,
    folderColor: sanitizeFolderColor(row.folder_color),
    createdAt: toIso(row.created_at)
  };
}
async function getAllDocumentTypes() {
  const res = await pool.query(
    `SELECT dt.id, dt.name, dt.folder_id, f.name AS folder_name, f.label_color AS folder_color, dt.created_at
     FROM document_types dt
     JOIN folders f ON f.id = dt.folder_id
     ORDER BY f.name ASC, dt.name ASC`
  );
  return res.rows.map(mapDocumentTypeRow);
}
async function getDocumentTypeById(id) {
  const res = await pool.query(
    `SELECT dt.id, dt.name, dt.folder_id, f.name AS folder_name, f.label_color AS folder_color, dt.created_at
     FROM document_types dt
     JOIN folders f ON f.id = dt.folder_id
     WHERE dt.id = $1 LIMIT 1`,
    [id]
  );
  return res.rows[0] ? mapDocumentTypeRow(res.rows[0]) : null;
}
async function getDocumentTypeByName(name) {
  const res = await pool.query(
    `SELECT dt.id, dt.name, dt.folder_id, f.name AS folder_name, f.label_color AS folder_color, dt.created_at
     FROM document_types dt
     JOIN folders f ON f.id = dt.folder_id
     WHERE LOWER(dt.name) = LOWER($1) LIMIT 1`,
    [name.trim()]
  );
  return res.rows[0] ? mapDocumentTypeRow(res.rows[0]) : null;
}
async function createDocumentType(params) {
  const cleanName = params.name.trim();
  const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 20);
  const id = `dtype-${slug || "type"}-${crypto.randomBytes(3).toString("hex")}`;
  await pool.query(
    `INSERT INTO document_types (id, name, folder_id)
     VALUES ($1, $2, $3)`,
    [id, cleanName, params.folderId]
  );
  const created = await getDocumentTypeById(id);
  return created;
}
async function updateDocumentTypeInDb(id, params) {
  const res = await pool.query(
    "UPDATE document_types SET name = $2, folder_id = $3 WHERE id = $1 RETURNING id",
    [id, params.name.trim(), params.folderId]
  );
  if (!res.rows[0]) return null;
  return getDocumentTypeById(id);
}
async function deleteDocumentType(id) {
  const existing = await getDocumentTypeById(id);
  if (!existing) return null;
  await pool.query("DELETE FROM document_types WHERE id = $1", [id]);
  return existing;
}
function hydrateDocumentRow(r) {
  const doc = { ...r.data_json };
  if (r.folder_id) doc.folderId = r.folder_id;
  if (r.origin_office_id) doc.originatingOfficeId = r.origin_office_id;
  if (r.archived_at) doc.archivedAt = toIso(r.archived_at);
  if (r.live_folder_name) doc.folderName = r.live_folder_name;
  if (r.live_folder_color) doc.folderColor = sanitizeFolderColor(r.live_folder_color);
  return doc;
}
async function getAllDocuments() {
  const res = await pool.query(
    `SELECT d.data_json, d.folder_id, d.origin_office_id, d.archived_at,
            f.name AS live_folder_name, f.label_color AS live_folder_color
     FROM documents d
     LEFT JOIN folders f ON f.id = d.folder_id
     ORDER BY d.created_at DESC`
  );
  return res.rows.map(hydrateDocumentRow);
}
async function getDocumentById(id) {
  const res = await pool.query(
    `SELECT d.data_json, d.folder_id, d.origin_office_id, d.archived_at,
            f.name AS live_folder_name, f.label_color AS live_folder_color
     FROM documents d
     LEFT JOIN folders f ON f.id = d.folder_id
     WHERE d.id = $1 LIMIT 1`,
    [id]
  );
  return res.rows[0] ? hydrateDocumentRow(res.rows[0]) : null;
}
async function saveDocument(doc) {
  await pool.query(
    `INSERT INTO documents (id, tracking_number, folder_id, origin_office_id, archived_at, data_json, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)
     ON CONFLICT (id) DO UPDATE SET
       folder_id = EXCLUDED.folder_id,
       origin_office_id = EXCLUDED.origin_office_id,
       archived_at = EXCLUDED.archived_at,
       data_json = EXCLUDED.data_json,
       updated_at = EXCLUDED.updated_at`,
    [
      doc.id,
      doc.trackingNumber,
      doc.folderId ?? null,
      doc.originatingOfficeId ?? null,
      doc.archivedAt ?? null,
      JSON.stringify(doc),
      doc.submittedAt,
      doc.updatedAt
    ]
  );
}
async function deleteDocumentFromDb(id) {
  const res = await pool.query(
    "DELETE FROM documents WHERE id = $1 RETURNING data_json",
    [id]
  );
  return res.rows[0]?.data_json ?? null;
}
async function getAllFinishedReviews() {
  const res = await pool.query(
    "SELECT data_json FROM finished_reviews ORDER BY reviewed_at DESC"
  );
  return res.rows.map((r) => r.data_json);
}
async function insertFinishedReview(rec) {
  await pool.query(
    `INSERT INTO finished_reviews (id, office_id, data_json, reviewed_at)
     VALUES ($1, $2, $3::jsonb, $4)`,
    [rec.id, rec.officeId, JSON.stringify(rec), rec.reviewedAt]
  );
}
async function getAllAuditLogs() {
  const res = await pool.query(
    "SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 500"
  );
  return res.rows.map((r) => ({
    id: r.id,
    timestamp: toIso(r.timestamp),
    userId: r.user_id,
    userName: r.user_name,
    role: r.role,
    officeName: r.office_name,
    action: r.action,
    affectedRecord: r.affected_record,
    summary: r.summary,
    details: r.details_json
  }));
}
async function appendAuditLog(entry) {
  const year = (/* @__PURE__ */ new Date()).getFullYear();
  const full = {
    ...entry,
    id: `AUD-${year}-${Math.floor(1e3 + Math.random() * 8999)}-${crypto.randomBytes(1).toString("hex")}`,
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  };
  await pool.query(
    `INSERT INTO audit_logs (
      id, timestamp, user_id, user_name, role, office_name,
      action, affected_record, summary, details_json
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb)`,
    [
      full.id,
      full.timestamp,
      full.userId,
      full.userName,
      full.role,
      full.officeName,
      full.action,
      full.affectedRecord,
      full.summary,
      JSON.stringify(full.details)
    ]
  );
  return full;
}
async function getSetting(key, fallback) {
  const res = await pool.query(
    "SELECT value_json FROM settings WHERE key = $1 LIMIT 1",
    [key]
  );
  return res.rows[0]?.value_json ?? fallback;
}
async function setSetting(key, value) {
  await pool.query(
    `INSERT INTO settings (key, value_json)
     VALUES ($1, $2::jsonb)
     ON CONFLICT (key) DO UPDATE SET value_json = EXCLUDED.value_json`,
    [key, JSON.stringify(value)]
  );
}
async function getSystemSettings() {
  const [duplicateRules, notificationRules, duplicateMetrics, templates] = await Promise.all([
    getSetting("duplicate_rules", createDefaultDuplicateRules()),
    getSetting("notification_rules", createDefaultNotificationRules()),
    getSetting("duplicate_metrics", createEmptyDuplicateMetrics()),
    getSetting("approval_templates", [])
  ]);
  return { duplicateRules, notificationRules, duplicateMetrics, templates };
}
function mapNotificationRow(row) {
  return {
    id: row.id,
    recipientOfficeId: row.recipient_office_id,
    recipientUserId: row.recipient_user_id ?? void 0,
    documentId: row.document_id,
    trackingNumber: row.tracking_number,
    documentTitle: row.document_title,
    documentType: row.document_type,
    finalOfficeName: row.final_office_name,
    finalSignedBy: row.final_signed_by,
    finalSignedFileName: row.final_signed_file_name,
    finalSignedFileSize: row.final_signed_file_size,
    finalSignedStoredName: row.final_signed_stored_name ?? void 0,
    message: row.message,
    isRead: Boolean(row.is_read),
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    readAt: row.read_at ? row.read_at instanceof Date ? row.read_at.toISOString() : String(row.read_at) : void 0
  };
}
async function getAllNotifications() {
  const res = await pool.query(
    "SELECT * FROM notifications ORDER BY created_at DESC LIMIT 200"
  );
  return res.rows.map(mapNotificationRow);
}
async function createCompletionNotification(entry) {
  const id = `notif-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const createdAt = (/* @__PURE__ */ new Date()).toISOString();
  await pool.query(
    `INSERT INTO notifications (
      id, recipient_office_id, recipient_user_id, document_id, tracking_number,
      document_title, document_type, final_office_name, final_signed_by,
      final_signed_file_name, final_signed_file_size, final_signed_stored_name,
      message, is_read, created_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,FALSE,$14)`,
    [
      id,
      entry.recipientOfficeId,
      entry.recipientUserId ?? null,
      entry.documentId,
      entry.trackingNumber,
      entry.documentTitle,
      entry.documentType,
      entry.finalOfficeName,
      entry.finalSignedBy,
      entry.finalSignedFileName,
      entry.finalSignedFileSize,
      entry.finalSignedStoredName ?? null,
      entry.message,
      createdAt
    ]
  );
  return {
    ...entry,
    id,
    isRead: false,
    createdAt
  };
}
async function markNotificationReadInDb(notificationId) {
  await pool.query(
    `UPDATE notifications SET is_read = TRUE, read_at = COALESCE(read_at, NOW()) WHERE id = $1`,
    [notificationId]
  );
}
async function markAllNotificationsReadForOfficeInDb(officeId, userId) {
  await pool.query(
    `UPDATE notifications
     SET is_read = TRUE, read_at = COALESCE(read_at, NOW())
     WHERE is_read = FALSE AND (recipient_office_id = $1 OR recipient_user_id = $2)`,
    [officeId, userId]
  );
}

// server/index.ts
var app = express();
var PORT = Number(process.env.PORT || 4e3);
var JWT_SECRET = process.env.JWT_SECRET || "chmsu-talisay-doctrack-v2-dev-secret-key";
var GOOGLE_CLIENT_ID = (process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || "").trim();
var GOOGLE_ALLOWED_DOMAINS = (process.env.GOOGLE_ALLOWED_DOMAIN || "chmsu.edu.ph").split(",").map((d) => d.trim().toLowerCase().replace(/^@/, "")).filter(Boolean);
var COOKIE_NAME = "doctrack_session";
app.set("trust proxy", 1);
app.use(
  cors({
    origin: true,
    credentials: true
  })
);
app.use(express.json({ limit: "10mb" }));
app.use(cookieParser());
app.use("/api", async (req, res, next) => {
  if (req.path === "/health") {
    next();
    return;
  }
  try {
    await ensureDbInitialized();
    next();
  } catch (err) {
    console.error("Database initialization error:", err);
    res.status(500).json({
      error: err instanceof Error ? `Database connection error: ${err.message}` : "Database connection unavailable. Verify DATABASE_URL and PGSSL environment variables."
    });
  }
});
var upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }
});
function formatBytes(bytes) {
  const kb = Math.max(1, Math.round(bytes / 1024));
  return kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${kb} KB`;
}
function sha256Buffer(buf) {
  return `sha256:${crypto2.createHash("sha256").update(buf).digest("hex").slice(0, 24)}`;
}
function setSessionCookie(res, user) {
  const token = jwt.sign({ sub: user.id, role: user.role }, JWT_SECRET, { expiresIn: "7d" });
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL),
    maxAge: 7 * 24 * 60 * 60 * 1e3
  });
}
async function optionalAuth(req, _res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  if (token) {
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      const row = await getUserRowById(payload.sub);
      if (row && row.active) {
        req.user = mapUserRow(row);
      }
    } catch {
    }
  }
  next();
}
function requireAuth(req, res, next) {
  void optionalAuth(req, res, () => {
    if (!req.user) {
      res.status(401).json({ error: "Authentication required. Please sign in." });
      return;
    }
    next();
  });
}
function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user?.role !== "admin") {
      res.status(403).json({ error: "Administrator privileges required." });
      return;
    }
    next();
  });
}
function isDocumentArchived(doc) {
  return Boolean(doc.archivedAt || doc.status === "Completed");
}
async function buildBootstrapPayload() {
  const [
    users,
    documents,
    finishedReviews,
    settings,
    auditLogs,
    folders,
    documentTypes,
    notifications
  ] = await Promise.all([
    getAllUsers(),
    getAllDocuments(),
    getAllFinishedReviews(),
    getSystemSettings(),
    getAllAuditLogs(),
    getAllFolders(),
    getAllDocumentTypes(),
    getAllNotifications()
  ]);
  const offices = await getAllOfficesWithMetrics(documents);
  return {
    users,
    offices,
    folders,
    documentTypes,
    templates: settings.templates,
    documents,
    finishedReviews,
    notifications,
    duplicateRules: settings.duplicateRules,
    notificationRules: settings.notificationRules,
    duplicateMetrics: settings.duplicateMetrics,
    auditLogs
  };
}
app.get("/api/health", async (_req, res) => {
  try {
    const dbRes = await pool.query(
      "SELECT NOW()::text AS now, current_database() AS db"
    );
    res.json({
      status: "ok",
      engine: "PostgreSQL",
      database: dbRes.rows[0]?.db,
      serverTime: dbRes.rows[0]?.now
    });
  } catch (err) {
    res.status(500).json({
      status: "error",
      engine: "PostgreSQL",
      error: err instanceof Error ? err.message : "Database connection error"
    });
  }
});
app.get("/api/auth/config", async (_req, res) => {
  try {
    const [users, docs, logs, offices] = await Promise.all([
      getAllUsers(),
      getAllDocuments(),
      getAllAuditLogs(),
      getAllOffices()
    ]);
    res.json({
      googleClientId: GOOGLE_CLIENT_ID || null,
      googleOAuthConfigured: Boolean(GOOGLE_CLIENT_ID),
      googleAllowedDomains: GOOGLE_ALLOWED_DOMAINS,
      offices,
      stats: {
        usersCount: users.length,
        documentsCount: docs.length,
        officesCount: offices.length,
        auditLogsCount: logs.length
      }
    });
  } catch (err) {
    console.error("Auth config error:", err);
    res.status(500).json({ error: "Database unavailable. Check PostgreSQL connection." });
  }
});
app.get("/api/auth/me", optionalAuth, async (req, res) => {
  if (!req.user) {
    res.json({ user: null });
    return;
  }
  res.json({ user: req.user, state: await buildBootstrapPayload() });
});
app.get("/api/state", requireAuth, async (req, res) => {
  res.json({ user: req.user, state: await buildBootstrapPayload() });
});
app.post("/api/notifications/:id/read", requireAuth, async (req, res) => {
  const notifId = String(req.params.id);
  await markNotificationReadInDb(notifId);
  res.json({ ok: true, state: await buildBootstrapPayload() });
});
app.post("/api/notifications/read-all", requireAuth, async (req, res) => {
  const actor = req.user;
  await markAllNotificationsReadForOfficeInDb(actor.officeId, actor.id);
  res.json({ ok: true, state: await buildBootstrapPayload() });
});
app.patch("/api/auth/profile", requireAuth, async (req, res) => {
  try {
    const actor = req.user;
    const { name, roleTitle } = req.body;
    if (!name?.trim()) {
      res.status(400).json({ error: "Full name is required." });
      return;
    }
    const updated = await updateUserInDb(actor.id, {
      name: name.trim(),
      roleTitle: roleTitle?.trim() || actor.roleTitle
    });
    if (!updated) {
      res.status(404).json({ error: "Account not found." });
      return;
    }
    await appendAuditLog({
      userId: updated.id,
      userName: updated.name,
      role: updated.role,
      officeName: updated.officeName,
      action: "EDIT",
      affectedRecord: updated.email,
      summary: `${updated.name} updated account profile information`,
      details: { name: updated.name, roleTitle: updated.roleTitle }
    });
    res.json({ user: updated, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error("Profile update error:", err);
    res.status(500).json({ error: "Failed to update profile." });
  }
});
app.post("/api/auth/change-password", requireAuth, async (req, res) => {
  try {
    const actor = req.user;
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || newPassword.length < 6) {
      res.status(400).json({
        error: "Current password and a new password (min. 6 characters) are required."
      });
      return;
    }
    const row = await getUserRowById(actor.id);
    if (!row || !verifyPassword(currentPassword, row.password_hash)) {
      res.status(401).json({ error: "Current password is incorrect." });
      return;
    }
    await updateUserInDb(actor.id, { password: newPassword });
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: "EDIT",
      affectedRecord: actor.email,
      summary: `${actor.name} changed account password`,
      details: { passwordUpdated: true }
    });
    res.json({ ok: true });
  } catch (err) {
    console.error("Change password error:", err);
    res.status(500).json({ error: "Failed to change password." });
  }
});
app.post("/api/auth/register", async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      role,
      officeId,
      roleTitle,
      newOfficeName,
      newOfficeCode,
      newOfficeBuilding,
      newOfficeHead
    } = req.body;
    if (!name?.trim() || !email?.trim() || !password) {
      res.status(400).json({ error: "Full name, email address, and password are required." });
      return;
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      res.status(400).json({ error: "Please enter a valid email address." });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: "Password must be at least 6 characters long." });
      return;
    }
    const totalUsers = await countAllUsers();
    const validRole = totalUsers === 0 ? "admin" : role === "approver" ? "approver" : "regular";
    const existing = await getUserRowByEmail(normalizedEmail);
    if (existing) {
      res.status(409).json({
        error: "An account with this email already exists. Please sign in instead."
      });
      return;
    }
    let office;
    try {
      office = await resolveOrCreateOffice({
        officeId,
        newOfficeName,
        newOfficeCode,
        newOfficeBuilding,
        newOfficeHead
      });
    } catch (officeErr) {
      res.status(400).json({
        error: officeErr instanceof Error ? officeErr.message : "Please select an office or enter a new office name and code."
      });
      return;
    }
    const user = await createUserAccount({
      name: name.trim(),
      email: normalizedEmail,
      password,
      authProvider: "local",
      role: validRole,
      officeId: office.id,
      officeName: office.name,
      roleTitle: roleTitle?.trim() || (validRole === "approver" ? "Office Reviewing Officer" : validRole === "admin" ? "Campus Systems Administrator" : "Faculty / Student / Staff")
    });
    await appendAuditLog({
      userId: user.id,
      userName: user.name,
      role: user.role,
      officeName: user.officeName,
      action: "REGISTER",
      affectedRecord: user.email,
      summary: `New ${user.role} account registered for ${user.name}`,
      details: {
        email: user.email,
        authProvider: "Email & Password",
        office: user.officeName,
        roleTitle: user.roleTitle
      }
    });
    await appendAuditLog({
      userId: user.id,
      userName: user.name,
      role: user.role,
      officeName: user.officeName,
      action: "LOGIN",
      affectedRecord: `Session #SES-${Math.floor(1e3 + Math.random() * 8999)}`,
      summary: `${user.name} signed in after registration`,
      details: {
        campus: "CHMSU Talisay Campus",
        authMethod: "Email & Password Registration"
      }
    });
    setSessionCookie(res, user);
    res.status(201).json({ user, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error("Register error:", err);
    res.status(500).json({ error: "Registration failed due to a server error." });
  }
});
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email?.trim() || !password) {
      res.status(400).json({ error: "Please enter both your email address and password." });
      return;
    }
    const row = await getUserRowByEmail(email);
    if (!row) {
      res.status(401).json({ error: "Invalid email address or password." });
      return;
    }
    if (!row.active) {
      res.status(403).json({
        error: "This account is currently deactivated. Contact CHMSU MIS Administrator."
      });
      return;
    }
    if (!verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: "Invalid email address or password." });
      return;
    }
    await updateUserLastLogin(row.id);
    const refreshed = await getUserRowById(row.id);
    const user = mapUserRow(refreshed);
    await appendAuditLog({
      userId: user.id,
      userName: user.name,
      role: user.role,
      officeName: user.officeName,
      action: "LOGIN",
      affectedRecord: `Session #SES-${Math.floor(1e3 + Math.random() * 8999)}`,
      summary: `${user.roleTitle} signed into CHMSU Talisay DocTrack workspace`,
      details: {
        campus: "CHMSU Talisay Campus",
        authMethod: "Email & Password",
        office: user.officeName
      }
    });
    setSessionCookie(res, user);
    res.json({ user, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ error: "Login failed due to a server error." });
  }
});
app.post("/api/auth/google", async (req, res) => {
  try {
    const { credential, onboarding } = req.body;
    if (!GOOGLE_CLIENT_ID) {
      res.status(400).json({
        error: "Google Sign-In is not configured yet. Set GOOGLE_CLIENT_ID in .env and restart the server."
      });
      return;
    }
    if (!credential) {
      res.status(400).json({ error: "Missing Google ID token credential." });
      return;
    }
    const verifyResp = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
    );
    if (!verifyResp.ok) {
      res.status(401).json({ error: "Google token verification failed. Please try again." });
      return;
    }
    const tokenInfo = await verifyResp.json();
    if (tokenInfo.aud !== GOOGLE_CLIENT_ID || !tokenInfo.email) {
      res.status(401).json({ error: "Google token audience mismatch or missing email." });
      return;
    }
    const emailVerified = tokenInfo.email_verified === true || tokenInfo.email_verified === "true";
    if (!emailVerified) {
      res.status(401).json({ error: "Your Google account email address is not verified." });
      return;
    }
    const verifiedEmail = tokenInfo.email.trim().toLowerCase();
    const verifiedName = tokenInfo.name?.trim() || verifiedEmail.split("@")[0];
    const googleSub = tokenInfo.sub ?? null;
    if (GOOGLE_ALLOWED_DOMAINS.length > 0) {
      const emailDomain = verifiedEmail.split("@")[1] || "";
      const allowed = GOOGLE_ALLOWED_DOMAINS.some((d) => emailDomain === d);
      if (!allowed) {
        const domainList = GOOGLE_ALLOWED_DOMAINS.map((d) => `@${d}`).join(", ");
        res.status(403).json({
          error: `Only university Google accounts (${domainList}) are permitted. You attempted to sign in with ${verifiedEmail}.`
        });
        return;
      }
    }
    const authLabel = "University Google Account (OAuth 2.0)";
    const row = await getUserRowByEmail(verifiedEmail);
    let isNewAccount = false;
    let user;
    if (!row) {
      if (!onboarding || !onboarding.officeId && !onboarding.newOfficeName?.trim()) {
        res.json({
          requiresOnboarding: true,
          googleProfile: {
            email: verifiedEmail,
            name: verifiedName
          }
        });
        return;
      }
      isNewAccount = true;
      const totalUsers = await countAllUsers();
      const chosenRole = totalUsers === 0 ? "admin" : onboarding.role === "approver" ? "approver" : "regular";
      let office;
      try {
        office = await resolveOrCreateOffice({
          officeId: onboarding.officeId,
          newOfficeName: onboarding.newOfficeName,
          newOfficeCode: onboarding.newOfficeCode
        });
      } catch (officeErr) {
        res.status(400).json({
          error: officeErr instanceof Error ? officeErr.message : "Please select your office or department to complete registration."
        });
        return;
      }
      user = await createUserAccount({
        name: verifiedName,
        email: verifiedEmail,
        authProvider: "google",
        googleSub,
        role: chosenRole,
        officeId: office.id,
        officeName: office.name,
        roleTitle: onboarding.roleTitle?.trim() || (chosenRole === "approver" ? "Office Reviewing Officer" : chosenRole === "admin" ? "System Administrator" : "Faculty / Student / Staff")
      });
      await appendAuditLog({
        userId: user.id,
        userName: user.name,
        role: user.role,
        officeName: user.officeName,
        action: "REGISTER",
        affectedRecord: user.email,
        summary: `New ${user.role} account created via University Google Sign-In`,
        details: {
          email: user.email,
          authProvider: authLabel,
          office: user.officeName
        }
      });
    } else {
      if (!row.active) {
        res.status(403).json({
          error: "This account is deactivated. Contact the System Administrator."
        });
        return;
      }
      if (googleSub && !row.google_sub) {
        await linkGoogleSub(row.id, googleSub);
      } else {
        await updateUserLastLogin(row.id);
      }
      const refreshed = await getUserRowById(row.id);
      user = mapUserRow(refreshed);
    }
    await appendAuditLog({
      userId: user.id,
      userName: user.name,
      role: user.role,
      officeName: user.officeName,
      action: "LOGIN",
      affectedRecord: `Session #SES-${Math.floor(1e3 + Math.random() * 8999)}`,
      summary: `${user.name} signed in using University Google Account (${user.email})`,
      details: {
        campus: "CHMSU Talisay Campus",
        authMethod: authLabel,
        firstTimeGoogleSignIn: isNewAccount
      }
    });
    setSessionCookie(res, user);
    res.json({
      user,
      isNewAccount,
      requiresOnboarding: false,
      state: await buildBootstrapPayload()
    });
  } catch (err) {
    console.error("Google auth error:", err);
    res.status(500).json({ error: "Unable to complete Google sign-in right now." });
  }
});
app.post("/api/auth/logout", optionalAuth, async (req, res) => {
  if (req.user) {
    await appendAuditLog({
      userId: req.user.id,
      userName: req.user.name,
      role: req.user.role,
      officeName: req.user.officeName,
      action: "LOGOUT",
      affectedRecord: `Session #SES-${Math.floor(1e3 + Math.random() * 8999)}`,
      summary: `${req.user.name} signed out of DocTrack workspace`,
      details: {
        campus: "CHMSU Talisay Campus",
        workspaceRole: req.user.role
      }
    });
  }
  res.clearCookie(COOKIE_NAME);
  res.json({ ok: true });
});
app.get("/api/state", requireAuth, async (_req, res) => {
  res.json(await buildBootstrapPayload());
});
app.post("/api/documents/check-duplicate", requireAuth, async (req, res) => {
  const {
    title,
    documentType,
    fileName,
    fileSize,
    fileHash,
    contentFingerprint,
    submitterOfficeId
  } = req.body;
  const [settings, docs] = await Promise.all([getSystemSettings(), getAllDocuments()]);
  const match = runDuplicateDetection(
    {
      title: title || "",
      documentType: documentType || "",
      fileName: fileName || "",
      fileSize: fileSize || "",
      fileHash,
      contentFingerprint,
      submitterOfficeId: submitterOfficeId || req.user.officeId
    },
    docs,
    settings.duplicateRules,
    req.user.role
  );
  res.json({ match });
});
app.post(
  "/api/documents",
  requireAuth,
  upload.single("file"),
  async (req, res) => {
    try {
      const actor = req.user;
      const body = req.body;
      const title = (body.title || "").trim();
      const requestedDocTypeId = (body.documentTypeId || "").trim();
      let documentType = (body.documentType || "").trim() || "General Document";
      let resolvedDocTypeId;
      let resolvedFolderId;
      let resolvedFolderName;
      let resolvedFolderColor;
      const linkedDocType = requestedDocTypeId ? await getDocumentTypeById(requestedDocTypeId) : await getDocumentTypeByName(documentType);
      if (linkedDocType) {
        resolvedDocTypeId = linkedDocType.id;
        documentType = linkedDocType.name;
        resolvedFolderId = linkedDocType.folderId;
        resolvedFolderName = linkedDocType.folderName;
        resolvedFolderColor = linkedDocType.folderColor;
      }
      const requiredAction = body.requiredAction || "For Approval & Signature";
      const originatingOfficeId = body.originatingOfficeId || actor.officeId;
      const priority = body.priority || "Standard";
      const isConfidential = body.isConfidential === "true";
      const separateRegistrationReason = body.separateRegistrationReason?.trim() || void 0;
      let rawSteps = [];
      try {
        rawSteps = JSON.parse(body.approvalSteps || "[]");
      } catch {
        rawSteps = [];
      }
      let duplicateMatchContext;
      if (body.duplicateMatchContext) {
        try {
          duplicateMatchContext = JSON.parse(body.duplicateMatchContext);
        } catch {
          duplicateMatchContext = void 0;
        }
      }
      if (!title) {
        res.status(400).json({ error: "Document title is required." });
        return;
      }
      if (rawSteps.length === 0) {
        res.status(400).json({ error: "At least one office is required in the approval path." });
        return;
      }
      const uploadedFile = req.file;
      const fileName = uploadedFile?.originalname || body.fileName || "Document_Packet.pdf";
      const fileSize = uploadedFile ? formatBytes(uploadedFile.size) : body.fileSize || "412 KB";
      const storedFileName = uploadedFile ? await saveStoredFile({
        originalName: uploadedFile.originalname,
        mimeType: uploadedFile.mimetype,
        buffer: uploadedFile.buffer
      }) : void 0;
      const fileHash = body.fileHash || (uploadedFile ? sha256Buffer(uploadedFile.buffer) : simpleHashString(`${fileName}|${fileSize}`));
      const contentFingerprint = body.contentFingerprint || title.toLowerCase().replace(/[^a-z0-9]/g, "");
      const [existingDocs, dbOffices] = await Promise.all([getAllDocuments(), getAllOffices()]);
      if (dbOffices.length === 0) {
        res.status(400).json({
          error: "No offices are configured yet. An administrator must add offices first."
        });
        return;
      }
      const trackingNumber = generateTrackingNumber(existingDocs);
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const origOffice = dbOffices.find((o) => o.id === originatingOfficeId) ?? dbOffices.find((o) => o.id === actor.officeId) ?? dbOffices[0];
      const approvalPath = rawSteps.map((st, idx) => {
        const off = dbOffices.find((o) => o.id === st.officeId) ?? dbOffices[0];
        return {
          id: `st-${Date.now()}-${idx}`,
          officeId: off.id,
          officeName: off.name,
          stageLabel: st.stageLabel || (idx === rawSteps.length - 1 ? "Final Approval" : "Review & Endorsement"),
          status: idx === 0 ? "current" : "pending",
          receivedAt: idx === 0 ? nowIso : void 0
        };
      });
      const firstOffice = approvalPath[0];
      const newDoc = {
        id: `doc-${Date.now()}`,
        trackingNumber,
        title,
        documentTypeId: resolvedDocTypeId,
        documentType,
        folderId: resolvedFolderId,
        folderName: resolvedFolderName,
        folderColor: resolvedFolderColor,
        requiredAction,
        originatingOfficeId: origOffice.id,
        originatingOfficeName: origOffice.name,
        submittedByUserId: actor.id,
        submittedByName: actor.name,
        submittedAt: nowIso,
        updatedAt: nowIso,
        archivedAt: void 0,
        status: "Awaiting Receipt",
        priority: isConfidential ? "Confidential" : priority,
        isConfidential,
        fileName,
        fileSize,
        storedFileName,
        fileHash,
        contentFingerprint,
        approvalPath,
        currentStepIndex: 0,
        currentOfficeEnteredAt: nowIso,
        currentHolderName: `${firstOffice.officeName} (Awaiting Receipt)`,
        separateRegistrationReason,
        movements: [
          {
            id: `mv-${Date.now()}`,
            timestamp: nowIso,
            officeName: origOffice.name,
            actorName: actor.name,
            actorRole: actor.role === "approver" ? "Office Staff / Approver" : "Regular User",
            action: separateRegistrationReason ? "Registered Separately (Duplicate Override)" : "Document Registered & Routed",
            remarks: separateRegistrationReason ? `Separate registration justification: ${separateRegistrationReason}` : `Routed to ${firstOffice.officeName} (${approvalPath.length} office step${approvalPath.length > 1 ? "s" : ""}).`
          }
        ],
        compiledAttachments: []
      };
      await saveDocument(newDoc);
      if (duplicateMatchContext) {
        const settings = await getSystemSettings();
        const metrics = { ...settings.duplicateMetrics };
        if (duplicateMatchContext.layer === "exact-file") {
          metrics.exactMatchesDetected += 1;
        } else {
          metrics.similarMatchesDetected += 1;
        }
        metrics.separateRegisteredCount += 1;
        await setSetting("duplicate_metrics", metrics);
      }
      await appendAuditLog({
        userId: actor.id,
        userName: actor.name,
        role: actor.role,
        officeName: actor.officeName,
        action: separateRegistrationReason ? "DUPLICATE_SEPARATE" : "UPLOAD",
        affectedRecord: trackingNumber,
        summary: separateRegistrationReason ? `Registered ${title} separately after duplicate warning` : `Submitted ${title} (${documentType})`,
        details: {
          fileName,
          fileSize,
          storedOnServer: Boolean(storedFileName),
          receivingOffice: firstOffice.officeName,
          approvalSteps: approvalPath.map((s) => s.officeName).join(" \u2192 "),
          ...separateRegistrationReason ? {
            separateReason: separateRegistrationReason,
            matchedRecord: duplicateMatchContext?.matchedDocument.trackingNumber ?? "N/A",
            detectionLayer: duplicateMatchContext?.layer ?? "near-duplicate",
            similarityScore: `${duplicateMatchContext?.similarityScore ?? 0}%`
          } : {}
        }
      });
      res.status(201).json({ document: newDoc, state: await buildBootstrapPayload() });
    } catch (err) {
      console.error("Submit document error:", err);
      res.status(500).json({ error: "Unable to save document." });
    }
  }
);
app.post(
  "/api/documents/:id/compile",
  requireAuth,
  upload.single("file"),
  async (req, res) => {
    const actor = req.user;
    const target = await getDocumentById(String(req.params.id));
    if (!target) {
      res.status(404).json({ error: "Target document not found." });
      return;
    }
    if (isDocumentArchived(target)) {
      res.status(403).json({ error: "Archived documents are read-only and cannot be modified." });
      return;
    }
    const uploadedFile = req.file;
    const fileName = uploadedFile?.originalname || req.body.fileName || "Compiled_Attachment.pdf";
    const fileSize = uploadedFile ? formatBytes(uploadedFile.size) : req.body.fileSize || "412 KB";
    const storedFileName = uploadedFile ? await saveStoredFile({
      originalName: uploadedFile.originalname,
      mimeType: uploadedFile.mimetype,
      buffer: uploadedFile.buffer
    }) : void 0;
    const note = req.body.note || "Compiled under existing record via Duplicate Detection.";
    const layer = req.body.layer || "near-duplicate";
    const similarityScore = Number(req.body.similarityScore || 85);
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const updatedDoc = {
      ...target,
      updatedAt: nowIso,
      compiledAttachments: [
        ...target.compiledAttachments,
        {
          id: `att-${Date.now()}`,
          fileName,
          fileSize,
          storedFileName,
          uploadedBy: actor.name,
          uploadedAt: nowIso,
          note
        }
      ],
      movements: [
        ...target.movements,
        {
          id: `mv-comp-${Date.now()}`,
          timestamp: nowIso,
          officeName: actor.officeName,
          actorName: actor.name,
          actorRole: actor.role === "approver" ? "Office Staff / Approver" : "Regular User",
          action: "File Linked / Compiled Under Existing Record",
          remarks: `Attached ${fileName} (${fileSize}) instead of creating a duplicate entry.`
        }
      ]
    };
    await saveDocument(updatedDoc);
    const settings = await getSystemSettings();
    const metrics = {
      ...settings.duplicateMetrics,
      exactMatchesDetected: settings.duplicateMetrics.exactMatchesDetected + (layer === "exact-file" ? 1 : 0),
      similarMatchesDetected: settings.duplicateMetrics.similarMatchesDetected + (layer !== "exact-file" ? 1 : 0),
      compiledCount: settings.duplicateMetrics.compiledCount + 1
    };
    await setSetting("duplicate_metrics", metrics);
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: "DUPLICATE_COMPILED",
      affectedRecord: target.trackingNumber,
      summary: `Compiled ${fileName} under existing record ${target.trackingNumber}`,
      details: {
        compiledFile: fileName,
        fileSize,
        detectionLayer: layer,
        similarityScore: `${similarityScore}%`,
        decision: "Link / Compile under Existing Record"
      }
    });
    res.json({ document: updatedDoc, state: await buildBootstrapPayload() });
  }
);
app.post("/api/documents/duplicate-cancel", requireAuth, async (req, res) => {
  const actor = req.user;
  const { matchedTrackingNumber, fileName, layer, similarityScore } = req.body;
  const settings = await getSystemSettings();
  const metrics = {
    ...settings.duplicateMetrics,
    exactMatchesDetected: settings.duplicateMetrics.exactMatchesDetected + (layer === "exact-file" ? 1 : 0),
    similarMatchesDetected: settings.duplicateMetrics.similarMatchesDetected + (layer !== "exact-file" ? 1 : 0),
    cancelledCount: settings.duplicateMetrics.cancelledCount + 1
  };
  await setSetting("duplicate_metrics", metrics);
  await appendAuditLog({
    userId: actor.id,
    userName: actor.name,
    role: actor.role,
    officeName: actor.officeName,
    action: "DUPLICATE_CANCELLED",
    affectedRecord: matchedTrackingNumber,
    summary: `Cancelled duplicate upload (${fileName}) matching ${matchedTrackingNumber}`,
    details: {
      cancelledFile: fileName,
      detectionLayer: layer,
      similarityScore: `${similarityScore}%`,
      decision: "Cancel Upload"
    }
  });
  res.json({ state: await buildBootstrapPayload() });
});
app.post("/api/documents/:id/view", requireAuth, async (req, res) => {
  const actor = req.user;
  const doc = await getDocumentById(String(req.params.id));
  if (!doc) {
    res.status(404).json({ error: "Document not found." });
    return;
  }
  await appendAuditLog({
    userId: actor.id,
    userName: actor.name,
    role: actor.role,
    officeName: actor.officeName,
    action: "VIEW",
    affectedRecord: doc.trackingNumber,
    summary: `Inspected document record ${doc.trackingNumber} (${doc.title})`,
    details: {
      status: doc.status,
      currentHolder: doc.currentHolderName
    }
  });
  res.json({ state: await buildBootstrapPayload() });
});
app.post("/api/documents/:id/acknowledge", requireAuth, async (req, res) => {
  const actor = req.user;
  const target = await getDocumentById(String(req.params.id));
  if (!target) {
    res.status(404).json({ error: "Document not found." });
    return;
  }
  if (isDocumentArchived(target)) {
    res.status(403).json({ error: "Archived documents are read-only and cannot be modified." });
    return;
  }
  if (target.status !== "Awaiting Receipt") {
    res.json({ document: target, state: await buildBootstrapPayload() });
    return;
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const updatedDoc = {
    ...target,
    status: "In Review",
    updatedAt: nowIso,
    currentHolderName: `${actor.name} (${actor.officeName})`,
    movements: [
      ...target.movements,
      {
        id: `mv-rec-${Date.now()}`,
        timestamp: nowIso,
        officeName: actor.officeName,
        actorName: actor.name,
        actorRole: "Office Staff / Approver",
        action: "Receipt Acknowledged",
        remarks: `Received in ${actor.officeName} for review and action.`
      }
    ]
  };
  await saveDocument(updatedDoc);
  await appendAuditLog({
    userId: actor.id,
    userName: actor.name,
    role: actor.role,
    officeName: actor.officeName,
    action: "VIEW",
    affectedRecord: target.trackingNumber,
    summary: `Acknowledged receipt of ${target.trackingNumber} in ${actor.officeName}`,
    details: {
      previousStatus: "Awaiting Receipt",
      newStatus: "In Review"
    }
  });
  res.json({ document: updatedDoc, state: await buildBootstrapPayload() });
});
app.patch("/api/documents/:id/draft", requireAuth, async (req, res) => {
  const target = await getDocumentById(String(req.params.id));
  if (!target) {
    res.status(404).json({ error: "Document not found." });
    return;
  }
  if (isDocumentArchived(target)) {
    res.status(403).json({ error: "Archived documents are read-only and cannot be edited." });
    return;
  }
  const updatedDoc = {
    ...target,
    currentStepRemarksDraft: String(req.body.remarks ?? "")
  };
  await saveDocument(updatedDoc);
  res.json({ ok: true });
});
app.post("/api/documents/:id/approve", requireAuth, async (req, res) => {
  const actor = req.user;
  const target = await getDocumentById(String(req.params.id));
  if (!target) {
    res.status(404).json({ error: "Document not found." });
    return;
  }
  if (isDocumentArchived(target)) {
    res.status(403).json({ error: "Archived documents are read-only and cannot be modified." });
    return;
  }
  const remarks = String(req.body.remarks ?? "").trim() || "Reviewed and approved.";
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const updatedDoc = {
    ...target,
    status: "Approved",
    updatedAt: nowIso,
    currentHolderName: `${actor.name} (Approved \u2014 Pending Signed File & Release)`,
    currentStepApprovedDraft: true,
    currentStepRemarksDraft: remarks,
    movements: [
      ...target.movements,
      {
        id: `mv-app-${Date.now()}`,
        timestamp: nowIso,
        officeName: actor.officeName,
        actorName: actor.name,
        actorRole: "Office Staff / Approver",
        action: "Stage Approved (Awaiting Signed Copy Upload)",
        remarks
      }
    ]
  };
  await saveDocument(updatedDoc);
  await appendAuditLog({
    userId: actor.id,
    userName: actor.name,
    role: actor.role,
    officeName: actor.officeName,
    action: "APPROVE",
    affectedRecord: target.trackingNumber,
    summary: `Approved ${target.trackingNumber} at ${actor.officeName}`,
    details: {
      stage: target.approvalPath[target.currentStepIndex]?.stageLabel ?? "Office Review",
      remarks
    }
  });
  res.json({ document: updatedDoc, state: await buildBootstrapPayload() });
});
app.post("/api/documents/:id/return", requireAuth, async (req, res) => {
  const actor = req.user;
  const target = await getDocumentById(String(req.params.id));
  if (!target) {
    res.status(404).json({ error: "Document not found." });
    return;
  }
  if (isDocumentArchived(target)) {
    res.status(403).json({ error: "Archived documents are read-only and cannot be returned." });
    return;
  }
  const remarks = String(req.body.remarks ?? "").trim();
  if (remarks.length < 8) {
    res.status(400).json({ error: "Return remarks must be at least 8 characters." });
    return;
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const curIdx = target.currentStepIndex;
  const updatedPath = target.approvalPath.map(
    (step, idx) => idx === curIdx ? {
      ...step,
      status: "returned",
      actedAt: nowIso,
      actedBy: actor.name,
      remarks
    } : step
  );
  const updatedDoc = {
    ...target,
    status: "Returned",
    archivedAt: void 0,
    updatedAt: nowIso,
    approvalPath: updatedPath,
    currentOfficeEnteredAt: nowIso,
    currentHolderName: `${target.originatingOfficeName} (Returned for Revision)`,
    currentStepApprovedDraft: false,
    currentStepSigningCopyExported: false,
    currentStepSignedFileName: void 0,
    currentStepSignedFileSize: void 0,
    currentStepSignedStoredName: void 0,
    currentStepRemarksDraft: void 0,
    movements: [
      ...target.movements,
      {
        id: `mv-ret-${Date.now()}`,
        timestamp: nowIso,
        officeName: actor.officeName,
        actorName: actor.name,
        actorRole: "Office Staff / Approver",
        action: `Returned to ${target.originatingOfficeName}`,
        remarks
      }
    ]
  };
  await saveDocument(updatedDoc);
  const finishedRec = {
    id: `fin-${Date.now()}`,
    documentId: target.id,
    trackingNumber: target.trackingNumber,
    documentTitle: target.title,
    documentType: target.documentType,
    originatingOfficeName: target.originatingOfficeName,
    officeId: actor.officeId,
    officeName: actor.officeName,
    reviewedBy: actor.name,
    reviewedAt: nowIso,
    decision: "Returned",
    remarks,
    destinationOfficeName: `${target.originatingOfficeName} (Returned to Originator)`,
    releasedToday: true
  };
  await insertFinishedReview(finishedRec);
  await appendAuditLog({
    userId: actor.id,
    userName: actor.name,
    role: actor.role,
    officeName: actor.officeName,
    action: "RETURN",
    affectedRecord: target.trackingNumber,
    summary: `Returned ${target.trackingNumber} to ${target.originatingOfficeName}`,
    details: {
      returnRemarks: remarks,
      returnedTo: target.originatingOfficeName
    }
  });
  res.json({ document: updatedDoc, state: await buildBootstrapPayload() });
});
app.post("/api/documents/:id/export-signing-copy", requireAuth, async (req, res) => {
  const actor = req.user;
  const target = await getDocumentById(String(req.params.id));
  if (!target) {
    res.status(404).json({ error: "Document not found." });
    return;
  }
  if (isDocumentArchived(target)) {
    res.status(403).json({ error: "Archived documents are read-only and cannot be modified." });
    return;
  }
  const signingCopy = getActiveSigningCopy(target);
  const updatedDoc = {
    ...target,
    currentStepSigningCopyExported: true
  };
  await saveDocument(updatedDoc);
  await appendAuditLog({
    userId: actor.id,
    userName: actor.name,
    role: actor.role,
    officeName: actor.officeName,
    action: "EDIT",
    affectedRecord: target.trackingNumber,
    summary: `Exported signing copy (${signingCopy.fileName}) for ${target.trackingNumber}`,
    details: {
      office: actor.officeName,
      exportedBy: actor.name,
      signingCopyFile: signingCopy.fileName,
      source: signingCopy.sourceLabel
    }
  });
  res.json({ document: updatedDoc, state: await buildBootstrapPayload() });
});
app.post(
  "/api/documents/:id/signed-file",
  requireAuth,
  upload.single("file"),
  async (req, res) => {
    const actor = req.user;
    const target = await getDocumentById(String(req.params.id));
    if (!target) {
      res.status(404).json({ error: "Document not found." });
      return;
    }
    if (isDocumentArchived(target)) {
      res.status(403).json({ error: "Archived documents are read-only and cannot be modified." });
      return;
    }
    const uploadedFile = req.file;
    const fileName = uploadedFile?.originalname || req.body.fileName || "SIGNED_DOCUMENT.pdf";
    const fileSize = uploadedFile ? formatBytes(uploadedFile.size) : req.body.fileSize || "948 KB";
    const storedName = uploadedFile ? await saveStoredFile({
      originalName: uploadedFile.originalname,
      mimeType: uploadedFile.mimetype,
      buffer: uploadedFile.buffer
    }) : void 0;
    const replaced = Boolean(target.currentStepSignedFileName);
    const updatedDoc = {
      ...target,
      currentStepSignedFileName: fileName,
      currentStepSignedFileSize: fileSize,
      currentStepSignedStoredName: storedName
    };
    await saveDocument(updatedDoc);
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: "EDIT",
      affectedRecord: target.trackingNumber,
      summary: `${replaced ? "Replaced" : "Selected"} signed file (${fileName}) for ${target.trackingNumber}`,
      details: {
        signedFileName: fileName,
        fileSize,
        storedOnServer: Boolean(storedName),
        replacedExisting: replaced
      }
    });
    res.json({ document: updatedDoc, state: await buildBootstrapPayload() });
  }
);
app.post("/api/documents/:id/release", requireAuth, async (req, res) => {
  const actor = req.user;
  const target = await getDocumentById(String(req.params.id));
  if (!target) {
    res.status(404).json({ error: "Document not found." });
    return;
  }
  if (isDocumentArchived(target)) {
    res.status(403).json({ error: "Archived documents are read-only and already completed." });
    return;
  }
  if (!target.currentStepApprovedDraft || !target.currentStepSignedFileName) {
    res.status(400).json({
      error: "Both Step 1 (Approval) and Step 2 (Signed File Selection) are required before release."
    });
    return;
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const curIdx = target.currentStepIndex;
  const hasNext = curIdx + 1 < target.approvalPath.length;
  const nextStep = hasNext ? target.approvalPath[curIdx + 1] : null;
  const destinationOffice = nextStep ? nextStep.officeName : `${target.originatingOfficeName} (Final Completed Archive)`;
  const hoursSpent = Math.max(
    0.5,
    Math.round(
      (Date.now() - new Date(target.currentOfficeEnteredAt).getTime()) / (1e3 * 60 * 60) * 10
    ) / 10
  );
  const signedName = target.currentStepSignedFileName;
  const signedSize = target.currentStepSignedFileSize || "640 KB";
  const signedStoredName = target.currentStepSignedStoredName;
  const updatedPath = target.approvalPath.map((step, idx) => {
    if (idx === curIdx) {
      return {
        ...step,
        status: "approved",
        actedAt: nowIso,
        actedBy: actor.name,
        remarks: target.currentStepRemarksDraft || "Approved and signed.",
        signedFileName: signedName,
        signedFileSize: signedSize,
        signedStoredName,
        signingCopyExported: target.currentStepSigningCopyExported
      };
    }
    if (hasNext && idx === curIdx + 1) {
      return {
        ...step,
        status: "current",
        receivedAt: nowIso
      };
    }
    return step;
  });
  const archivePathLabel = target.folderName ? `Archive \u2192 ${target.folderName} \u2192 ${target.documentType}` : `Archive \u2192 ${target.documentType}`;
  const updatedDoc = {
    ...target,
    status: hasNext ? "Awaiting Receipt" : "Completed",
    archivedAt: hasNext ? void 0 : nowIso,
    updatedAt: nowIso,
    approvalPath: updatedPath,
    currentStepIndex: hasNext ? curIdx + 1 : curIdx,
    currentOfficeEnteredAt: nowIso,
    currentHolderName: hasNext ? `${nextStep.officeName} (Awaiting Receipt)` : `Archived (${target.folderName || "General Archive"})`,
    finalSignedFileName: hasNext ? target.finalSignedFileName : signedName,
    finalSignedFileSize: hasNext ? target.finalSignedFileSize : signedSize,
    finalSignedStoredName: hasNext ? target.finalSignedStoredName : signedStoredName,
    finalSignedBy: hasNext ? target.finalSignedBy : `${actor.name} (${actor.officeName})`,
    finalSignedAt: hasNext ? target.finalSignedAt : nowIso,
    currentStepApprovedDraft: false,
    currentStepSigningCopyExported: false,
    currentStepSignedFileName: void 0,
    currentStepSignedFileSize: void 0,
    currentStepSignedStoredName: void 0,
    currentStepRemarksDraft: void 0,
    movements: [
      ...target.movements,
      {
        id: `mv-rel-${Date.now()}`,
        timestamp: nowIso,
        officeName: actor.officeName,
        actorName: actor.name,
        actorRole: "Office Staff / Approver",
        action: hasNext ? `Approved & Released to ${nextStep.officeName}` : "Final Approval Completed & Signed File Published",
        remarks: target.currentStepRemarksDraft || "Approved and released.",
        durationInOfficeHours: hoursSpent,
        signedFileName: signedName
      }
    ]
  };
  await saveDocument(updatedDoc);
  const finishedRec = {
    id: `fin-${Date.now()}`,
    documentId: target.id,
    trackingNumber: target.trackingNumber,
    documentTitle: target.title,
    documentType: target.documentType,
    originatingOfficeName: target.originatingOfficeName,
    officeId: actor.officeId,
    officeName: actor.officeName,
    reviewedBy: actor.name,
    reviewedAt: nowIso,
    decision: "Approved & Released",
    remarks: target.currentStepRemarksDraft || "Approved and released.",
    signedFileName: signedName,
    signedFileSize: signedSize,
    signedStoredName,
    destinationOfficeName: destinationOffice,
    releasedToday: true
  };
  await insertFinishedReview(finishedRec);
  if (!hasNext) {
    await createCompletionNotification({
      recipientOfficeId: target.originatingOfficeId,
      recipientUserId: target.submittedByUserId,
      documentId: target.id,
      trackingNumber: target.trackingNumber,
      documentTitle: target.title,
      documentType: target.documentType,
      finalOfficeName: actor.officeName,
      finalSignedBy: actor.name,
      finalSignedFileName: signedName,
      finalSignedFileSize: signedSize,
      finalSignedStoredName: signedStoredName,
      message: `Your document "${target.title}" (${target.trackingNumber}) has been fully approved by ${actor.officeName} (Final Approver). The final signed file is ready for review and download.`
    });
  }
  await appendAuditLog({
    userId: actor.id,
    userName: actor.name,
    role: actor.role,
    officeName: actor.officeName,
    action: "RELEASE",
    affectedRecord: target.trackingNumber,
    summary: hasNext ? `Released ${target.trackingNumber} to ${nextStep.officeName}` : `Final approval completed \u2014 auto-archived ${target.trackingNumber} in ${archivePathLabel}`,
    details: {
      signedFile: signedName,
      destinationOffice: hasNext ? destinationOffice : archivePathLabel,
      completedWorkflow: !hasNext,
      archivedAt: hasNext ? "Not archived yet" : nowIso,
      durationInOfficeHours: hoursSpent
    }
  });
  res.json({
    released: true,
    destinationOffice,
    completed: !hasNext,
    document: updatedDoc,
    state: await buildBootstrapPayload()
  });
});
app.post(
  "/api/documents/:id/resubmit",
  requireAuth,
  upload.single("file"),
  async (req, res) => {
    try {
      const actor = req.user;
      const docId = String(req.params.id);
      const target = await getDocumentById(docId);
      if (!target) {
        res.status(404).json({ error: "Document not found." });
        return;
      }
      if (isDocumentArchived(target)) {
        res.status(403).json({ error: "Archived documents are read-only and cannot be edited." });
        return;
      }
      if (target.status !== "Returned") {
        res.status(400).json({ error: "Only returned documents can be revised and resubmitted." });
        return;
      }
      if (actor.role !== "admin" && target.submittedByUserId !== actor.id && target.originatingOfficeId !== actor.officeId) {
        res.status(403).json({
          error: "Only the originating submitter, office, or an administrator can resubmit this document."
        });
        return;
      }
      const body = req.body;
      const nextTitle = (body.title || "").trim() || target.title;
      const revisionNotes = (body.notes || "").trim();
      const uploadedFile = req.file;
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const targetStepIdx = Math.max(
        0,
        Math.min(target.currentStepIndex, target.approvalPath.length - 1)
      );
      const returnOffice = target.approvalPath[targetStepIdx];
      const nextApprovalPath = target.approvalPath.map(
        (st, idx) => idx === targetStepIdx ? {
          ...st,
          status: "current",
          receivedAt: nowIso,
          actedAt: void 0,
          actedBy: void 0,
          remarks: void 0
        } : st
      );
      const nextFileName = uploadedFile?.originalname || target.fileName;
      const nextFileSize = uploadedFile ? formatBytes(uploadedFile.size) : target.fileSize;
      const nextStoredFileName = uploadedFile ? await saveStoredFile({
        originalName: uploadedFile.originalname,
        mimeType: uploadedFile.mimetype,
        buffer: uploadedFile.buffer
      }) : target.storedFileName;
      const nextFileHash = uploadedFile ? sha256Buffer(uploadedFile.buffer) : target.fileHash;
      const updatedDoc = {
        ...target,
        title: nextTitle,
        fileName: nextFileName,
        fileSize: nextFileSize,
        storedFileName: nextStoredFileName,
        fileHash: nextFileHash,
        contentFingerprint: nextTitle.toLowerCase().replace(/[^a-z0-9]/g, ""),
        status: "Awaiting Receipt",
        updatedAt: nowIso,
        currentOfficeEnteredAt: nowIso,
        currentHolderName: `${returnOffice.officeName} (Awaiting Receipt)`,
        currentStepApprovedDraft: false,
        currentStepSigningCopyExported: false,
        currentStepSignedFileName: void 0,
        currentStepSignedFileSize: void 0,
        currentStepSignedStoredName: void 0,
        currentStepRemarksDraft: "",
        approvalPath: nextApprovalPath,
        movements: [
          ...target.movements,
          {
            id: `mv-${Date.now()}`,
            timestamp: nowIso,
            officeName: actor.officeName,
            actorName: actor.name,
            actorRole: actor.role === "admin" ? "Administrator" : actor.role === "approver" ? "Office Staff / Approver" : "Regular User",
            action: `Revised & Resubmitted to ${returnOffice.officeName}`,
            remarks: revisionNotes || (uploadedFile ? `Uploaded revised file (${nextFileName}) and resubmitted for review.` : "Resubmitted for review.")
          }
        ]
      };
      await saveDocument(updatedDoc);
      await appendAuditLog({
        userId: actor.id,
        userName: actor.name,
        role: actor.role,
        officeName: actor.officeName,
        action: "EDIT",
        affectedRecord: target.trackingNumber,
        summary: `Revised and resubmitted ${target.trackingNumber} to ${returnOffice.officeName}`,
        details: {
          title: nextTitle,
          fileName: nextFileName,
          fileReplaced: Boolean(uploadedFile),
          notes: revisionNotes || "None"
        }
      });
      res.json({ document: updatedDoc, state: await buildBootstrapPayload() });
    } catch (err) {
      console.error("Resubmit error:", err);
      res.status(500).json({ error: "Failed to resubmit document." });
    }
  }
);
app.get("/api/files/:storedName", requireAuth, async (req, res) => {
  try {
    const safeName = path.basename(String(req.params.storedName));
    const downloadAs = typeof req.query.name === "string" && req.query.name.trim() ? req.query.name.trim() : safeName;
    const safeDownloadAs = downloadAs.replace(/"/g, "");
    const disposition = req.query.inline === "1" ? "inline" : "attachment";
    const dbFile = await getStoredFile(safeName);
    if (dbFile) {
      res.setHeader("Content-Type", dbFile.mimeType || "application/octet-stream");
      res.setHeader("Content-Disposition", `${disposition}; filename="${safeDownloadAs}"`);
      res.send(dbFile.content);
      return;
    }
    if (!process.env.VERCEL) {
      const legacyPath = path.join(process.cwd(), "server", "uploads", safeName);
      if (fs.existsSync(legacyPath)) {
        if (disposition === "inline") {
          res.setHeader("Content-Disposition", `inline; filename="${safeDownloadAs}"`);
          res.sendFile(legacyPath);
          return;
        }
        res.download(legacyPath, safeDownloadAs);
        return;
      }
    }
    res.status(404).json({ error: "Stored file not found." });
  } catch (err) {
    console.error("File download error:", err);
    res.status(500).json({ error: "Unable to retrieve stored file." });
  }
});
app.delete("/api/admin/documents/:id", requireAdmin, async (req, res) => {
  try {
    const actor = req.user;
    const docId = String(req.params.id);
    const deleted = await deleteDocumentFromDb(docId);
    if (!deleted) {
      res.status(404).json({ error: "Document not found." });
      return;
    }
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: "EDIT",
      affectedRecord: deleted.trackingNumber,
      summary: `Administrator removed document record ${deleted.trackingNumber} (${deleted.title})`,
      details: { documentId: deleted.id, title: deleted.title }
    });
    res.json({ deleted, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error("Delete document error:", err);
    res.status(500).json({ error: "Failed to delete document." });
  }
});
app.post("/api/admin/users", requireAdmin, async (req, res) => {
  const actor = req.user;
  const { name, email, password, role, officeId, roleTitle, newOfficeName, newOfficeCode } = req.body;
  if (!name?.trim() || !email?.trim() || !password || password.length < 6) {
    res.status(400).json({ error: "Name, valid email, and password (min 6 chars) are required." });
    return;
  }
  if (await getUserRowByEmail(email)) {
    res.status(409).json({ error: "Email address is already registered." });
    return;
  }
  let office;
  try {
    office = await resolveOrCreateOffice({
      officeId,
      newOfficeName,
      newOfficeCode
    });
  } catch (officeErr) {
    res.status(400).json({
      error: officeErr instanceof Error ? officeErr.message : "Please select an office or provide a new office name and code."
    });
    return;
  }
  const created = await createUserAccount({
    name,
    email,
    password,
    authProvider: "local",
    role: role || "regular",
    officeId: office.id,
    officeName: office.name,
    roleTitle: roleTitle || "Campus Personnel"
  });
  await appendAuditLog({
    userId: actor.id,
    userName: actor.name,
    role: actor.role,
    officeName: actor.officeName,
    action: "REGISTER",
    affectedRecord: created.email,
    summary: `Administrator created ${created.role} account for ${created.name}`,
    details: {
      createdEmail: created.email,
      assignedRole: created.role,
      office: created.officeName
    }
  });
  res.status(201).json({ user: created, state: await buildBootstrapPayload() });
});
app.patch("/api/admin/users/:id/toggle", requireAdmin, async (req, res) => {
  const actor = req.user;
  const targetId = String(req.params.id);
  if (targetId === actor.id) {
    res.status(400).json({ error: "You cannot deactivate your own active administrator account." });
    return;
  }
  const updated = await toggleUserActiveInDb(targetId);
  if (!updated) {
    res.status(404).json({ error: "User not found." });
    return;
  }
  await appendAuditLog({
    userId: actor.id,
    userName: actor.name,
    role: actor.role,
    officeName: actor.officeName,
    action: "EDIT",
    affectedRecord: updated.email,
    summary: `${updated.active ? "Activated" : "Deactivated"} account for ${updated.name}`,
    details: {
      userName: updated.name,
      role: updated.role,
      office: updated.officeName,
      newStatus: updated.active ? "Active" : "Inactive"
    }
  });
  res.json({ user: updated, state: await buildBootstrapPayload() });
});
app.patch("/api/admin/users/:id", requireAdmin, async (req, res) => {
  try {
    const actor = req.user;
    const targetId = String(req.params.id);
    const { name, email, role, officeId, roleTitle, password } = req.body;
    const existing = await getUserRowById(targetId);
    if (!existing) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    if (email?.trim() && email.trim().toLowerCase() !== existing.email.toLowerCase()) {
      const conflict = await getUserRowByEmail(email);
      if (conflict && conflict.id !== targetId) {
        res.status(409).json({ error: "Another account already uses this email address." });
        return;
      }
    }
    if (password && password.length < 6) {
      res.status(400).json({ error: "New password must be at least 6 characters long." });
      return;
    }
    if (targetId === actor.id && role && role !== "admin") {
      res.status(400).json({ error: "You cannot demote your own active administrator account." });
      return;
    }
    let nextOfficeId = existing.office_id;
    let nextOfficeName = existing.office_name;
    if (officeId && officeId !== existing.office_id) {
      const dbOffices = await getAllOffices();
      const foundOffice = dbOffices.find((o) => o.id === officeId);
      if (!foundOffice) {
        res.status(400).json({ error: "Selected office was not found." });
        return;
      }
      nextOfficeId = foundOffice.id;
      nextOfficeName = foundOffice.name;
    }
    const updated = await updateUserInDb(targetId, {
      name,
      email,
      role,
      roleTitle,
      officeId: nextOfficeId,
      officeName: nextOfficeName,
      password: password || void 0
    });
    if (!updated) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: "EDIT",
      affectedRecord: updated.email,
      summary: `Updated account details for ${updated.name} (${updated.role})`,
      details: {
        name: updated.name,
        email: updated.email,
        role: updated.role,
        office: updated.officeName,
        passwordReset: Boolean(password)
      }
    });
    res.json({ user: updated, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error("Update user error:", err);
    res.status(500).json({ error: "Failed to update user." });
  }
});
app.delete("/api/admin/users/:id", requireAdmin, async (req, res) => {
  try {
    const actor = req.user;
    const targetId = String(req.params.id);
    if (targetId === actor.id) {
      res.status(400).json({ error: "You cannot delete your own active administrator account." });
      return;
    }
    const deleted = await deleteUserFromDb(targetId);
    if (!deleted) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: "EDIT",
      affectedRecord: deleted.email,
      summary: `Deleted user account ${deleted.name} (${deleted.email})`,
      details: { deletedUserId: deleted.id, role: deleted.role, office: deleted.officeName }
    });
    res.json({ deleted, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error("Delete user error:", err);
    res.status(500).json({ error: "Failed to delete user." });
  }
});
app.put("/api/admin/duplicate-rules", requireAdmin, async (req, res) => {
  const actor = req.user;
  const next = {
    exactFileEnabled: Boolean(req.body.exactFileEnabled),
    sameContentEnabled: Boolean(req.body.sameContentEnabled),
    nearDuplicateEnabled: Boolean(req.body.nearDuplicateEnabled),
    similarityThreshold: Math.min(95, Math.max(50, Number(req.body.similarityThreshold || 75))),
    privacySafeConfidentialMode: Boolean(req.body.privacySafeConfidentialMode),
    updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    updatedBy: actor.name
  };
  await setSetting("duplicate_rules", next);
  await appendAuditLog({
    userId: actor.id,
    userName: actor.name,
    role: actor.role,
    officeName: actor.officeName,
    action: "SETTINGS_UPDATE",
    affectedRecord: "Duplicate Detection Rules",
    summary: `Updated duplicate detection threshold to ${next.similarityThreshold}%`,
    details: {
      exactFileEnabled: next.exactFileEnabled,
      sameContentEnabled: next.sameContentEnabled,
      nearDuplicateEnabled: next.nearDuplicateEnabled,
      similarityThreshold: `${next.similarityThreshold}%`,
      privacySafeConfidentialMode: next.privacySafeConfidentialMode
    }
  });
  res.json({ state: await buildBootstrapPayload() });
});
app.put("/api/admin/notification-rules", requireAdmin, async (req, res) => {
  const actor = req.user;
  const initialReminderHours = Math.max(1, Number(req.body.initialReminderHours || 24));
  const repeatReminderHours = Math.max(1, Number(req.body.repeatReminderHours || 12));
  const escalationThresholdHours = Math.max(
    initialReminderHours + 1,
    Number(req.body.escalationThresholdHours || 48)
  );
  const next = {
    initialReminderHours,
    repeatReminderHours,
    escalationThresholdHours,
    emailEnabled: Boolean(req.body.emailEnabled),
    inAppEnabled: Boolean(req.body.inAppEnabled),
    updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    updatedBy: actor.name
  };
  await setSetting("notification_rules", next);
  await appendAuditLog({
    userId: actor.id,
    userName: actor.name,
    role: actor.role,
    officeName: actor.officeName,
    action: "SETTINGS_UPDATE",
    affectedRecord: "Notification & Escalation Rules",
    summary: `Updated reminder intervals (${next.initialReminderHours}h initial / ${next.repeatReminderHours}h repeat)`,
    details: {
      initialReminderHours: next.initialReminderHours,
      repeatReminderHours: next.repeatReminderHours,
      escalationThresholdHours: next.escalationThresholdHours,
      emailEnabled: next.emailEnabled,
      inAppEnabled: next.inAppEnabled
    }
  });
  res.json({ state: await buildBootstrapPayload() });
});
app.post("/api/admin/offices", requireAdmin, async (req, res) => {
  try {
    const actor = req.user;
    const { code, name, officeGroup, building, headName } = req.body;
    if (!code?.trim() || !name?.trim()) {
      res.status(400).json({ error: "Office code and office name are required." });
      return;
    }
    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    if (!cleanCode) {
      res.status(400).json({ error: "Office code must contain letters or numbers." });
      return;
    }
    if (await getOfficeByCode(cleanCode)) {
      res.status(409).json({ error: `An office with code "${cleanCode}" already exists.` });
      return;
    }
    const office = await createOffice({
      code: cleanCode,
      name: name.trim(),
      officeGroup: officeGroup?.trim() || "",
      building: building?.trim() || "",
      headName: headName?.trim() || ""
    });
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: "SETTINGS_UPDATE",
      affectedRecord: `Office ${office.code}`,
      summary: `Added office "${office.name}" (${office.code})`,
      details: {
        officeId: office.id,
        code: office.code,
        name: office.name,
        building: office.building,
        headName: office.headName
      }
    });
    res.status(201).json({ office, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error("Create office error:", err);
    res.status(500).json({ error: "Failed to create office." });
  }
});
app.patch("/api/admin/offices/:id", requireAdmin, async (req, res) => {
  try {
    const actor = req.user;
    const officeId = String(req.params.id);
    const { code, name, officeGroup, building, headName } = req.body;
    if (!code?.trim() || !name?.trim()) {
      res.status(400).json({ error: "Office code and office name are required." });
      return;
    }
    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    const conflict = await getOfficeByCode(cleanCode);
    if (conflict && conflict.id !== officeId) {
      res.status(409).json({ error: `An office with code "${cleanCode}" already exists.` });
      return;
    }
    const updated = await updateOfficeInDb(officeId, {
      code: cleanCode,
      name: name.trim(),
      officeGroup: officeGroup?.trim() || "",
      building: building?.trim() || "",
      headName: headName?.trim() || ""
    });
    if (!updated) {
      res.status(404).json({ error: "Office not found." });
      return;
    }
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: "SETTINGS_UPDATE",
      affectedRecord: `Office ${updated.code}`,
      summary: `Updated office "${updated.name}" (${updated.code})`,
      details: {
        officeId: updated.id,
        code: updated.code,
        name: updated.name,
        building: updated.building,
        headName: updated.headName
      }
    });
    res.json({ office: updated, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error("Update office error:", err);
    res.status(500).json({ error: "Failed to update office." });
  }
});
app.delete("/api/admin/offices/:id", requireAdmin, async (req, res) => {
  try {
    const actor = req.user;
    const officeId = String(req.params.id);
    const assignedUsers = await countUsersInOffice(officeId);
    if (assignedUsers > 0) {
      res.status(400).json({
        error: `Cannot delete this office while ${assignedUsers} user account(s) are assigned to it.`
      });
      return;
    }
    const deleted = await deleteOffice(officeId);
    if (!deleted) {
      res.status(404).json({ error: "Office not found." });
      return;
    }
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: "SETTINGS_UPDATE",
      affectedRecord: `Office ${deleted.code}`,
      summary: `Deleted office "${deleted.name}" (${deleted.code})`,
      details: { officeId: deleted.id, code: deleted.code, name: deleted.name }
    });
    res.json({ deleted, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error("Delete office error:", err);
    res.status(500).json({ error: "Failed to delete office." });
  }
});
app.post("/api/admin/templates", requireAdmin, async (req, res) => {
  try {
    const actor = req.user;
    const { name, documentType, description, estimatedDays, stages } = req.body;
    if (!name?.trim() || !documentType?.trim() || !Array.isArray(stages) || stages.length === 0) {
      res.status(400).json({
        error: "Template name, document type, and at least one office stage are required."
      });
      return;
    }
    const dbOffices = await getAllOffices();
    const resolvedStages = stages.map((st) => {
      const off = dbOffices.find((o) => o.id === st.officeId);
      if (!off) return null;
      return {
        officeId: off.id,
        officeName: off.name,
        stageLabel: st.stageLabel?.trim() || "Review & Endorsement",
        slaHours: Math.max(1, Number(st.slaHours || 24)),
        approverRole: st.approverRole?.trim() || "Office Reviewing Officer"
      };
    }).filter((s) => Boolean(s));
    if (resolvedStages.length === 0) {
      res.status(400).json({ error: "Please select valid offices for the approval stages." });
      return;
    }
    const settings = await getSystemSettings();
    const newTemplate = {
      id: `tpl-${Date.now()}-${crypto2.randomBytes(2).toString("hex")}`,
      name: name.trim(),
      documentType: documentType.trim(),
      description: description?.trim() || "",
      estimatedDays: estimatedDays?.trim() || "1 - 3 working days",
      stages: resolvedStages
    };
    const nextTemplates = [...settings.templates, newTemplate];
    await setSetting("approval_templates", nextTemplates);
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: "SETTINGS_UPDATE",
      affectedRecord: newTemplate.name,
      summary: `Created approval path template "${newTemplate.name}" (${resolvedStages.length} stages)`,
      details: {
        templateId: newTemplate.id,
        documentType: newTemplate.documentType,
        stageCount: resolvedStages.length
      }
    });
    res.status(201).json({ template: newTemplate, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error("Create template error:", err);
    res.status(500).json({ error: "Failed to create approval path template." });
  }
});
app.delete("/api/admin/templates/:id", requireAdmin, async (req, res) => {
  try {
    const actor = req.user;
    const templateId = String(req.params.id);
    const settings = await getSystemSettings();
    const target = settings.templates.find((t) => t.id === templateId);
    if (!target) {
      res.status(404).json({ error: "Approval path template not found." });
      return;
    }
    const nextTemplates = settings.templates.filter((t) => t.id !== templateId);
    await setSetting("approval_templates", nextTemplates);
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: "SETTINGS_UPDATE",
      affectedRecord: target.name,
      summary: `Deleted approval path template "${target.name}"`,
      details: { templateId: target.id, documentType: target.documentType }
    });
    res.json({ ok: true, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error("Delete template error:", err);
    res.status(500).json({ error: "Failed to delete approval path template." });
  }
});
app.post("/api/admin/folders", requireAdmin, async (req, res) => {
  try {
    const actor = req.user;
    const { name, labelColor } = req.body;
    if (!name?.trim()) {
      res.status(400).json({ error: "Folder name is required." });
      return;
    }
    if (await getFolderByName(name)) {
      res.status(409).json({ error: `A folder named "${name.trim()}" already exists.` });
      return;
    }
    const folder = await createFolder({
      name: name.trim(),
      labelColor: labelColor || "blue"
    });
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: "SETTINGS_UPDATE",
      affectedRecord: `Folder: ${folder.name}`,
      summary: `Created category folder "${folder.name}" (${folder.labelColor})`,
      details: { folderId: folder.id, name: folder.name, labelColor: folder.labelColor }
    });
    res.status(201).json({ folder, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error("Create folder error:", err);
    res.status(500).json({ error: "Failed to create folder." });
  }
});
app.patch("/api/admin/folders/:id", requireAdmin, async (req, res) => {
  try {
    const actor = req.user;
    const folderId = String(req.params.id);
    const { name, labelColor } = req.body;
    if (!name?.trim()) {
      res.status(400).json({ error: "Folder name is required." });
      return;
    }
    const conflict = await getFolderByName(name);
    if (conflict && conflict.id !== folderId) {
      res.status(409).json({ error: `A folder named "${name.trim()}" already exists.` });
      return;
    }
    const updated = await updateFolderInDb(folderId, {
      name: name.trim(),
      labelColor: labelColor || "blue"
    });
    if (!updated) {
      res.status(404).json({ error: "Folder not found." });
      return;
    }
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: "SETTINGS_UPDATE",
      affectedRecord: `Folder: ${updated.name}`,
      summary: `Updated folder "${updated.name}" (${updated.labelColor})`,
      details: { folderId: updated.id, name: updated.name, labelColor: updated.labelColor }
    });
    res.json({ folder: updated, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error("Update folder error:", err);
    res.status(500).json({ error: "Failed to update folder." });
  }
});
app.delete("/api/admin/folders/:id", requireAdmin, async (req, res) => {
  try {
    const actor = req.user;
    const folderId = String(req.params.id);
    const linkedTypes = await countDocumentTypesInFolder(folderId);
    if (linkedTypes > 0) {
      res.status(400).json({
        error: `Cannot delete this folder while ${linkedTypes} document type(s) are linked to it. Reassign or delete those document types first.`
      });
      return;
    }
    const deleted = await deleteFolder(folderId);
    if (!deleted) {
      res.status(404).json({ error: "Folder not found." });
      return;
    }
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: "SETTINGS_UPDATE",
      affectedRecord: `Folder: ${deleted.name}`,
      summary: `Deleted category folder "${deleted.name}"`,
      details: { folderId: deleted.id, name: deleted.name }
    });
    res.json({ deleted, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error("Delete folder error:", err);
    res.status(500).json({ error: "Failed to delete folder." });
  }
});
app.post("/api/admin/document-types", requireAdmin, async (req, res) => {
  try {
    const actor = req.user;
    const { name, folderId } = req.body;
    if (!name?.trim() || !folderId?.trim()) {
      res.status(400).json({ error: "Document type name and linked folder are required." });
      return;
    }
    const folder = await getFolderById(folderId.trim());
    if (!folder) {
      res.status(400).json({ error: "Selected folder does not exist." });
      return;
    }
    if (await getDocumentTypeByName(name)) {
      res.status(409).json({ error: `Document type "${name.trim()}" already exists.` });
      return;
    }
    const documentType = await createDocumentType({
      name: name.trim(),
      folderId: folder.id
    });
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: "SETTINGS_UPDATE",
      affectedRecord: `Doc Type: ${documentType.name}`,
      summary: `Created document type "${documentType.name}" linked to folder "${folder.name}"`,
      details: {
        documentTypeId: documentType.id,
        name: documentType.name,
        folderId: folder.id,
        folderName: folder.name
      }
    });
    res.status(201).json({ documentType, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error("Create document type error:", err);
    res.status(500).json({ error: "Failed to create document type." });
  }
});
app.patch("/api/admin/document-types/:id", requireAdmin, async (req, res) => {
  try {
    const actor = req.user;
    const typeId = String(req.params.id);
    const { name, folderId } = req.body;
    if (!name?.trim() || !folderId?.trim()) {
      res.status(400).json({ error: "Document type name and linked folder are required." });
      return;
    }
    const folder = await getFolderById(folderId.trim());
    if (!folder) {
      res.status(400).json({ error: "Selected folder does not exist." });
      return;
    }
    const conflict = await getDocumentTypeByName(name);
    if (conflict && conflict.id !== typeId) {
      res.status(409).json({ error: `Document type "${name.trim()}" already exists.` });
      return;
    }
    const updated = await updateDocumentTypeInDb(typeId, {
      name: name.trim(),
      folderId: folder.id
    });
    if (!updated) {
      res.status(404).json({ error: "Document type not found." });
      return;
    }
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: "SETTINGS_UPDATE",
      affectedRecord: `Doc Type: ${updated.name}`,
      summary: `Updated document type "${updated.name}" \u2192 folder "${folder.name}"`,
      details: {
        documentTypeId: updated.id,
        name: updated.name,
        folderId: folder.id,
        folderName: folder.name
      }
    });
    res.json({ documentType: updated, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error("Update document type error:", err);
    res.status(500).json({ error: "Failed to update document type." });
  }
});
app.delete("/api/admin/document-types/:id", requireAdmin, async (req, res) => {
  try {
    const actor = req.user;
    const typeId = String(req.params.id);
    const deleted = await deleteDocumentType(typeId);
    if (!deleted) {
      res.status(404).json({ error: "Document type not found." });
      return;
    }
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: "SETTINGS_UPDATE",
      affectedRecord: `Doc Type: ${deleted.name}`,
      summary: `Deleted document type "${deleted.name}"`,
      details: { documentTypeId: deleted.id, name: deleted.name, folderName: deleted.folderName }
    });
    res.json({ deleted, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error("Delete document type error:", err);
    res.status(500).json({ error: "Failed to delete document type." });
  }
});
if (!process.env.VERCEL) {
  const distDir = path.resolve(process.cwd(), "dist");
  if (process.env.NODE_ENV === "production" && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get("/{*path}", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }
  async function startServer() {
    const dbInfo = getDatabaseDisplayInfo();
    try {
      await initDatabase();
      app.listen(PORT, () => {
        console.log(
          `CHMSU DocTrack API running at http://localhost:${PORT} (PostgreSQL: ${dbInfo.host}:${dbInfo.port}/${dbInfo.database})`
        );
      });
    } catch (err) {
      console.error("\n[PostgreSQL Connection Failed]");
      console.error(
        `Could not connect to PostgreSQL at ${dbInfo.host}:${dbInfo.port}/${dbInfo.database}.`
      );
      console.error(
        "Set DATABASE_URL in .env (e.g. DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/doctrack) and restart."
      );
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    }
  }
  void startServer();
}
var index_default = app;
export {
  index_default as default
};
