import crypto from 'node:crypto';
import 'dotenv/config';
import { Client, Pool } from 'pg';
import {
  OFFICIAL_CHMSU_OFFICES,
  createDefaultDuplicateRules,
  createDefaultNotificationRules,
  createEmptyDuplicateMetrics,
} from '../src/constants/options';
import type {
  ApprovalPathTemplate,
  AuditLogEntry,
  CompletionNotification,
  DocumentRecord,
  DocumentTypeItem,
  DuplicateMetrics,
  DuplicateRuleSettings,
  FinishedReviewRecord,
  FolderColor,
  FolderInfo,
  NotificationRuleSettings,
  OfficeInfo,
  UserAccount,
  UserRole,
} from '../src/types/doctrack';

const CONNECTION_STRING =
  process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/doctrack';

const USE_SSL =
  process.env.PGSSL === 'true' ||
  CONNECTION_STRING.includes('sslmode=require') ||
  CONNECTION_STRING.includes('neon.tech') ||
  CONNECTION_STRING.includes('supabase.co');

export const pool = new Pool({
  connectionString: CONNECTION_STRING,
  ssl: USE_SSL ? { rejectUnauthorized: false } : undefined,
  max: process.env.VERCEL ? 5 : 10,
  idleTimeoutMillis: 30000,
});

const SCHEMA_SQL = `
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

export function getDatabaseDisplayInfo(): { host: string; port: string; database: string } {
  try {
    const parsed = new URL(CONNECTION_STRING);
    return {
      host: parsed.hostname || 'localhost',
      port: parsed.port || '5432',
      database: parsed.pathname.replace(/^\//, '') || 'doctrack',
    };
  } catch {
    return { host: 'localhost', port: '5432', database: 'doctrack' };
  }
}

/**
 * Ensures the target PostgreSQL database exists (for local PostgreSQL servers).
 * Connects to the maintenance `postgres` DB and runs CREATE DATABASE if missing.
 */
export async function ensureDatabaseExists(): Promise<void> {
  let targetDb = 'doctrack';
  let adminUrl = '';
  try {
    const parsed = new URL(CONNECTION_STRING);
    targetDb = parsed.pathname.replace(/^\//, '') || 'doctrack';
    if (!/^[a-zA-Z0-9_]+$/.test(targetDb)) return;
    parsed.pathname = '/postgres';
    adminUrl = parsed.toString();
  } catch {
    return;
  }

  const adminClient = new Client({
    connectionString: adminUrl,
    ssl: USE_SSL ? { rejectUnauthorized: false } : undefined,
  });

  try {
    await adminClient.connect();
    const check = await adminClient.query('SELECT 1 FROM pg_database WHERE datname = $1', [
      targetDb,
    ]);
    if (check.rowCount === 0) {
      await adminClient.query(`CREATE DATABASE "${targetDb}"`);
      console.log(`Created PostgreSQL database "${targetDb}".`);
    }
  } catch {
    // Cloud providers (e.g., Neon/Supabase) already have the target DB created or restrict maintenance DB
  } finally {
    await adminClient.end().catch(() => {});
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function computeInitials(name: string): string {
  const parts = name
    .replace(/^(Dr\.|Prof\.|Engr\.|Mr\.|Ms\.|Mrs\.|Atty\.|CPA)\s+/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'CU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export async function initSchema(): Promise<void> {
  await pool.query(SCHEMA_SQL);
}

/**
 * Initializes PostgreSQL database, tables, and empty/default configuration settings.
 * Does NOT insert any hardcoded users, offices, documents, reviews, or audit logs.
 */
export async function initDatabase(): Promise<void> {
  if (!process.env.VERCEL) {
    await ensureDatabaseExists();
  }
  await initSchema();

  const defaultSettings: [string, unknown][] = [
    ['duplicate_rules', createDefaultDuplicateRules()],
    ['notification_rules', createDefaultNotificationRules()],
    ['duplicate_metrics', createEmptyDuplicateMetrics()],
    ['approval_templates', []],
  ];

  for (const [key, value] of defaultSettings) {
    await pool.query(
      `INSERT INTO settings (key, value_json)
       VALUES ($1, $2::jsonb)
       ON CONFLICT (key) DO NOTHING`,
      [key, JSON.stringify(value)]
    );
  }

  // Ensure the official CHMSU Office Groups & Offices exist in PostgreSQL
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

let dbReadyPromise: Promise<void> | null = null;

export function ensureDbInitialized(): Promise<void> {
  if (!dbReadyPromise) {
    dbReadyPromise = initDatabase().catch((err) => {
      dbReadyPromise = null;
      throw err;
    });
  }
  return dbReadyPromise;
}

// ---------- STORED FILES (BYTEA IN POSTGRESQL FOR SERVERLESS COMPATIBILITY) ----------

export async function saveStoredFile(params: {
  originalName: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<string> {
  const safeOrig = params.originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storedName = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${safeOrig}`;
  await pool.query(
    `INSERT INTO stored_files (stored_name, original_name, mime_type, size_bytes, content)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      storedName,
      params.originalName,
      params.mimeType || 'application/octet-stream',
      params.buffer.length,
      params.buffer,
    ]
  );
  return storedName;
}

export async function getStoredFile(storedName: string): Promise<{
  storedName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  content: Buffer;
} | null> {
  const res = await pool.query<{
    stored_name: string;
    original_name: string;
    mime_type: string;
    size_bytes: number;
    content: Buffer;
  }>('SELECT * FROM stored_files WHERE stored_name = $1 LIMIT 1', [storedName]);
  const row = res.rows[0];
  if (!row) return null;
  return {
    storedName: row.stored_name,
    originalName: row.original_name,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    content: row.content,
  };
}

// ---------- OFFICES ----------

interface OfficeRow {
  id: string;
  code: string;
  name: string;
  office_group: string;
  building: string;
  head_name: string;
  created_at: Date | string;
}

function mapOfficeRow(row: OfficeRow): OfficeInfo {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    officeGroup: row.office_group || '',
    building: row.building || '',
    headName: row.head_name || '',
    avgTurnaroundHours: 0,
    activeDocuments: 0,
  };
}

export async function getAllOffices(): Promise<OfficeInfo[]> {
  const res = await pool.query<OfficeRow>(
    'SELECT * FROM offices ORDER BY office_group ASC, name ASC'
  );
  return res.rows.map(mapOfficeRow);
}

export async function getAllOfficesWithMetrics(documents: DocumentRecord[]): Promise<OfficeInfo[]> {
  const offices = await getAllOffices();
  return offices.map((office) => {
    const activeDocuments = documents.filter((d) => {
      if (d.status === 'Completed' || d.status === 'Returned') return false;
      const curStep = d.approvalPath[d.currentStepIndex];
      return curStep?.officeId === office.id;
    }).length;

    const durations: number[] = [];
    for (const doc of documents) {
      for (const mv of doc.movements) {
        if (
          mv.officeName.toLowerCase() === office.name.toLowerCase() &&
          typeof mv.durationInOfficeHours === 'number' &&
          mv.durationInOfficeHours >= 0
        ) {
          durations.push(mv.durationInOfficeHours);
        }
      }
    }

    const avgTurnaroundHours =
      durations.length > 0
        ? Math.round((durations.reduce((sum, h) => sum + h, 0) / durations.length) * 10) / 10
        : 0;

    return {
      ...office,
      activeDocuments,
      avgTurnaroundHours,
    };
  });
}

export async function getOfficeById(id: string): Promise<OfficeInfo | null> {
  const res = await pool.query<OfficeRow>('SELECT * FROM offices WHERE id = $1 LIMIT 1', [id]);
  return res.rows[0] ? mapOfficeRow(res.rows[0]) : null;
}

export async function getOfficeByCode(code: string): Promise<OfficeInfo | null> {
  const res = await pool.query<OfficeRow>(
    'SELECT * FROM offices WHERE UPPER(code) = UPPER($1) LIMIT 1',
    [code.trim()]
  );
  return res.rows[0] ? mapOfficeRow(res.rows[0]) : null;
}

export async function createOffice(params: {
  code: string;
  name: string;
  officeGroup?: string;
  building?: string;
  headName?: string;
}): Promise<OfficeInfo> {
  const cleanCode = params.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const cleanName = params.name.trim();
  const id = `off-${cleanCode.toLowerCase()}-${crypto.randomBytes(3).toString('hex')}`;

  const res = await pool.query<OfficeRow>(
    `INSERT INTO offices (id, code, name, office_group, building, head_name)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [
      id,
      cleanCode,
      cleanName,
      (params.officeGroup || '').trim(),
      (params.building || '').trim(),
      (params.headName || '').trim(),
    ]
  );

  return mapOfficeRow(res.rows[0]);
}

export async function deleteOffice(id: string): Promise<OfficeInfo | null> {
  const res = await pool.query<OfficeRow>('DELETE FROM offices WHERE id = $1 RETURNING *', [id]);
  return res.rows[0] ? mapOfficeRow(res.rows[0]) : null;
}

export async function updateOfficeInDb(
  id: string,
  params: {
    code: string;
    name: string;
    officeGroup?: string;
    building?: string;
    headName?: string;
  }
): Promise<OfficeInfo | null> {
  const cleanCode = params.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const cleanName = params.name.trim();
  const res = await pool.query<OfficeRow>(
    `UPDATE offices
     SET code = $2, name = $3, office_group = $4, building = $5, head_name = $6
     WHERE id = $1
     RETURNING *`,
    [
      id,
      cleanCode,
      cleanName,
      (params.officeGroup || '').trim(),
      (params.building || '').trim(),
      (params.headName || '').trim(),
    ]
  );
  if (!res.rows[0]) return null;
  // Keep user office_name in sync
  await pool.query('UPDATE users SET office_name = $2 WHERE office_id = $1', [id, cleanName]);
  return mapOfficeRow(res.rows[0]);
}

export async function countUsersInOffice(officeId: string): Promise<number> {
  const res = await pool.query<{ cnt: string }>(
    'SELECT COUNT(*)::text AS cnt FROM users WHERE office_id = $1',
    [officeId]
  );
  return Number(res.rows[0]?.cnt ?? 0);
}

/**
 * Resolves an existing office by ID, or creates a new office in PostgreSQL when
 * newOfficeName/newOfficeCode are supplied (e.g. during first-time registration).
 */
export async function resolveOrCreateOffice(params: {
  officeId?: string;
  newOfficeName?: string;
  newOfficeCode?: string;
  newOfficeBuilding?: string;
  newOfficeHead?: string;
}): Promise<OfficeInfo> {
  if (params.newOfficeName?.trim()) {
    const cleanName = params.newOfficeName.trim();
    const derivedCode =
      params.newOfficeCode?.trim() ||
      cleanName
        .split(/\s+/)
        .map((w) => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 6) ||
      'UNIT';
    const existingByCode = await getOfficeByCode(derivedCode);
    if (existingByCode) {
      return existingByCode;
    }
    return createOffice({
      code: derivedCode,
      name: cleanName,
      building: params.newOfficeBuilding,
      headName: params.newOfficeHead,
    });
  }

  if (params.officeId?.trim()) {
    const existing = await getOfficeById(params.officeId.trim());
    if (existing) return existing;
  }

  const all = await getAllOffices();
  if (all.length > 0) return all[0];

  throw new Error('Please enter an office/department name and code to create your first office.');
}

// ---------- USERS ----------

interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  auth_provider: string;
  google_sub: string | null;
  role: UserRole;
  role_title: string;
  office_id: string;
  office_name: string;
  active: boolean;
  last_login_at: Date | string;
  created_at: Date | string;
  avatar_initials: string;
}

function toIso(val: Date | string): string {
  return val instanceof Date ? val.toISOString() : new Date(val).toISOString();
}

export function mapUserRow(row: UserRow): UserAccount {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    roleTitle: row.role_title,
    officeId: row.office_id,
    officeName: row.office_name,
    active: Boolean(row.active),
    authProvider: row.auth_provider === 'google' ? 'google' : 'local',
    lastLoginAt: toIso(row.last_login_at),
    avatarInitials: row.avatar_initials,
  };
}

export async function getAllUsers(): Promise<UserAccount[]> {
  const res = await pool.query<UserRow>(
    'SELECT * FROM users ORDER BY created_at DESC, name ASC'
  );
  return res.rows.map(mapUserRow);
}

export async function getUserRowByEmail(email: string): Promise<UserRow | null> {
  const res = await pool.query<UserRow>(
    'SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
    [email.trim()]
  );
  return res.rows[0] ?? null;
}

export async function getUserRowById(id: string): Promise<UserRow | null> {
  const res = await pool.query<UserRow>('SELECT * FROM users WHERE id = $1 LIMIT 1', [id]);
  return res.rows[0] ?? null;
}

export async function createUserAccount(params: {
  name: string;
  email: string;
  password?: string;
  authProvider: 'local' | 'google';
  googleSub?: string | null;
  role: UserRole;
  roleTitle: string;
  officeId: string;
  officeName: string;
}): Promise<UserAccount> {
  const nowIso = new Date().toISOString();
  const id = `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const passwordHash = params.password
    ? hashPassword(params.password)
    : hashPassword(crypto.randomBytes(24).toString('hex'));
  const initials = computeInitials(params.name);

  const res = await pool.query<UserRow>(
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
      params.roleTitle.trim() ||
        (params.role === 'approver'
          ? 'Office Reviewing Officer'
          : params.role === 'admin'
            ? 'System Administrator'
            : 'Campus Member'),
      params.officeId,
      params.officeName,
      nowIso,
      nowIso,
      initials,
    ]
  );

  return mapUserRow(res.rows[0]);
}

export async function updateUserLastLogin(userId: string): Promise<void> {
  await pool.query('UPDATE users SET last_login_at = $1 WHERE id = $2', [
    new Date().toISOString(),
    userId,
  ]);
}

export async function linkGoogleSub(userId: string, googleSub: string): Promise<void> {
  await pool.query(
    'UPDATE users SET google_sub = $1, last_login_at = $2 WHERE id = $3',
    [googleSub, new Date().toISOString(), userId]
  );
}

export async function toggleUserActiveInDb(userId: string): Promise<UserAccount | null> {
  const res = await pool.query<UserRow>(
    'UPDATE users SET active = NOT active WHERE id = $1 RETURNING *',
    [userId]
  );
  return res.rows[0] ? mapUserRow(res.rows[0]) : null;
}

export async function updateUserInDb(
  userId: string,
  params: {
    name?: string;
    email?: string;
    role?: UserRole;
    roleTitle?: string;
    officeId?: string;
    officeName?: string;
    password?: string;
  }
): Promise<UserAccount | null> {
  const existing = await getUserRowById(userId);
  if (!existing) return null;

  const nextName = params.name?.trim() || existing.name;
  const nextEmail = params.email?.trim().toLowerCase() || existing.email;
  const nextRole = params.role || existing.role;
  const nextTitle = params.roleTitle !== undefined ? params.roleTitle.trim() : existing.role_title;
  const nextOfficeId = params.officeId || existing.office_id;
  const nextOfficeName = params.officeName || existing.office_name;
  const nextPasswordHash = params.password ? hashPassword(params.password) : existing.password_hash;
  const nextInitials = computeInitials(nextName);

  const res = await pool.query<UserRow>(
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
      nextInitials,
    ]
  );
  return res.rows[0] ? mapUserRow(res.rows[0]) : null;
}

export async function deleteUserFromDb(userId: string): Promise<UserAccount | null> {
  const res = await pool.query<UserRow>('DELETE FROM users WHERE id = $1 RETURNING *', [userId]);
  return res.rows[0] ? mapUserRow(res.rows[0]) : null;
}

export async function countAllUsers(): Promise<number> {
  const res = await pool.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM users');
  return Number(res.rows[0]?.cnt ?? 0);
}

// ---------- FOLDERS & DOCUMENT TYPES ----------

const VALID_FOLDER_COLORS = new Set<FolderColor>([
  'blue',
  'green',
  'orange',
  'purple',
  'red',
  'teal',
  'amber',
  'slate',
]);

export function sanitizeFolderColor(color?: string): FolderColor {
  const c = (color || 'blue').trim().toLowerCase() as FolderColor;
  return VALID_FOLDER_COLORS.has(c) ? c : 'blue';
}

interface FolderRow {
  id: string;
  name: string;
  label_color: string;
  created_at: Date | string;
}

function mapFolderRow(row: FolderRow): FolderInfo {
  return {
    id: row.id,
    name: row.name,
    labelColor: sanitizeFolderColor(row.label_color),
    createdAt: toIso(row.created_at),
  };
}

export async function getAllFolders(): Promise<FolderInfo[]> {
  const res = await pool.query<FolderRow>('SELECT * FROM folders ORDER BY name ASC');
  return res.rows.map(mapFolderRow);
}

export async function getFolderById(id: string): Promise<FolderInfo | null> {
  const res = await pool.query<FolderRow>('SELECT * FROM folders WHERE id = $1 LIMIT 1', [id]);
  return res.rows[0] ? mapFolderRow(res.rows[0]) : null;
}

export async function getFolderByName(name: string): Promise<FolderInfo | null> {
  const res = await pool.query<FolderRow>(
    'SELECT * FROM folders WHERE LOWER(name) = LOWER($1) LIMIT 1',
    [name.trim()]
  );
  return res.rows[0] ? mapFolderRow(res.rows[0]) : null;
}

export async function createFolder(params: {
  name: string;
  labelColor: string;
}): Promise<FolderInfo> {
  const cleanName = params.name.trim();
  const color = sanitizeFolderColor(params.labelColor);
  const slug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 20);
  const id = `fld-${slug || 'cat'}-${crypto.randomBytes(3).toString('hex')}`;

  const res = await pool.query<FolderRow>(
    `INSERT INTO folders (id, name, label_color)
     VALUES ($1, $2, $3)
     RETURNING *`,
    [id, cleanName, color]
  );
  return mapFolderRow(res.rows[0]);
}

export async function updateFolderInDb(
  id: string,
  params: { name: string; labelColor: string }
): Promise<FolderInfo | null> {
  const cleanName = params.name.trim();
  const color = sanitizeFolderColor(params.labelColor);
  const res = await pool.query<FolderRow>(
    `UPDATE folders SET name = $2, label_color = $3 WHERE id = $1 RETURNING *`,
    [id, cleanName, color]
  );
  return res.rows[0] ? mapFolderRow(res.rows[0]) : null;
}

export async function countDocumentTypesInFolder(folderId: string): Promise<number> {
  const res = await pool.query<{ cnt: string }>(
    'SELECT COUNT(*)::text AS cnt FROM document_types WHERE folder_id = $1',
    [folderId]
  );
  return Number(res.rows[0]?.cnt ?? 0);
}

export async function deleteFolder(id: string): Promise<FolderInfo | null> {
  const res = await pool.query<FolderRow>('DELETE FROM folders WHERE id = $1 RETURNING *', [id]);
  return res.rows[0] ? mapFolderRow(res.rows[0]) : null;
}

interface DocumentTypeRow {
  id: string;
  name: string;
  folder_id: string;
  folder_name: string;
  folder_color: string;
  created_at: Date | string;
}

function mapDocumentTypeRow(row: DocumentTypeRow): DocumentTypeItem {
  return {
    id: row.id,
    name: row.name,
    folderId: row.folder_id,
    folderName: row.folder_name,
    folderColor: sanitizeFolderColor(row.folder_color),
    createdAt: toIso(row.created_at),
  };
}

export async function getAllDocumentTypes(): Promise<DocumentTypeItem[]> {
  const res = await pool.query<DocumentTypeRow>(
    `SELECT dt.id, dt.name, dt.folder_id, f.name AS folder_name, f.label_color AS folder_color, dt.created_at
     FROM document_types dt
     JOIN folders f ON f.id = dt.folder_id
     ORDER BY f.name ASC, dt.name ASC`
  );
  return res.rows.map(mapDocumentTypeRow);
}

export async function getDocumentTypeById(id: string): Promise<DocumentTypeItem | null> {
  const res = await pool.query<DocumentTypeRow>(
    `SELECT dt.id, dt.name, dt.folder_id, f.name AS folder_name, f.label_color AS folder_color, dt.created_at
     FROM document_types dt
     JOIN folders f ON f.id = dt.folder_id
     WHERE dt.id = $1 LIMIT 1`,
    [id]
  );
  return res.rows[0] ? mapDocumentTypeRow(res.rows[0]) : null;
}

export async function getDocumentTypeByName(name: string): Promise<DocumentTypeItem | null> {
  const res = await pool.query<DocumentTypeRow>(
    `SELECT dt.id, dt.name, dt.folder_id, f.name AS folder_name, f.label_color AS folder_color, dt.created_at
     FROM document_types dt
     JOIN folders f ON f.id = dt.folder_id
     WHERE LOWER(dt.name) = LOWER($1) LIMIT 1`,
    [name.trim()]
  );
  return res.rows[0] ? mapDocumentTypeRow(res.rows[0]) : null;
}

export async function createDocumentType(params: {
  name: string;
  folderId: string;
}): Promise<DocumentTypeItem> {
  const cleanName = params.name.trim();
  const slug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 20);
  const id = `dtype-${slug || 'type'}-${crypto.randomBytes(3).toString('hex')}`;

  await pool.query(
    `INSERT INTO document_types (id, name, folder_id)
     VALUES ($1, $2, $3)`,
    [id, cleanName, params.folderId]
  );
  const created = await getDocumentTypeById(id);
  return created!;
}

export async function updateDocumentTypeInDb(
  id: string,
  params: { name: string; folderId: string }
): Promise<DocumentTypeItem | null> {
  const res = await pool.query(
    'UPDATE document_types SET name = $2, folder_id = $3 WHERE id = $1 RETURNING id',
    [id, params.name.trim(), params.folderId]
  );
  if (!res.rows[0]) return null;
  return getDocumentTypeById(id);
}

export async function deleteDocumentType(id: string): Promise<DocumentTypeItem | null> {
  const existing = await getDocumentTypeById(id);
  if (!existing) return null;
  await pool.query('DELETE FROM document_types WHERE id = $1', [id]);
  return existing;
}

// ---------- DOCUMENTS ----------

interface DocumentDbRow {
  data_json: DocumentRecord;
  folder_id: string | null;
  origin_office_id: string | null;
  archived_at: Date | string | null;
  live_folder_name: string | null;
  live_folder_color: string | null;
}

function hydrateDocumentRow(r: DocumentDbRow): DocumentRecord {
  const doc = { ...r.data_json };
  if (r.folder_id) doc.folderId = r.folder_id;
  if (r.origin_office_id) doc.originatingOfficeId = r.origin_office_id;
  if (r.archived_at) doc.archivedAt = toIso(r.archived_at);
  if (r.live_folder_name) doc.folderName = r.live_folder_name;
  if (r.live_folder_color) doc.folderColor = sanitizeFolderColor(r.live_folder_color);
  return doc;
}

export async function getAllDocuments(): Promise<DocumentRecord[]> {
  const res = await pool.query<DocumentDbRow>(
    `SELECT d.data_json, d.folder_id, d.origin_office_id, d.archived_at,
            f.name AS live_folder_name, f.label_color AS live_folder_color
     FROM documents d
     LEFT JOIN folders f ON f.id = d.folder_id
     ORDER BY d.created_at DESC`
  );
  return res.rows.map(hydrateDocumentRow);
}

export async function getDocumentById(id: string): Promise<DocumentRecord | null> {
  const res = await pool.query<DocumentDbRow>(
    `SELECT d.data_json, d.folder_id, d.origin_office_id, d.archived_at,
            f.name AS live_folder_name, f.label_color AS live_folder_color
     FROM documents d
     LEFT JOIN folders f ON f.id = d.folder_id
     WHERE d.id = $1 LIMIT 1`,
    [id]
  );
  return res.rows[0] ? hydrateDocumentRow(res.rows[0]) : null;
}

export async function saveDocument(doc: DocumentRecord): Promise<void> {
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
      doc.updatedAt,
    ]
  );
}

export async function deleteDocumentFromDb(id: string): Promise<DocumentRecord | null> {
  const res = await pool.query<{ data_json: DocumentRecord }>(
    'DELETE FROM documents WHERE id = $1 RETURNING data_json',
    [id]
  );
  return res.rows[0]?.data_json ?? null;
}

// ---------- FINISHED REVIEWS ----------

export async function getAllFinishedReviews(): Promise<FinishedReviewRecord[]> {
  const res = await pool.query<{ data_json: FinishedReviewRecord }>(
    'SELECT data_json FROM finished_reviews ORDER BY reviewed_at DESC'
  );
  return res.rows.map((r) => r.data_json);
}

export async function insertFinishedReview(rec: FinishedReviewRecord): Promise<void> {
  await pool.query(
    `INSERT INTO finished_reviews (id, office_id, data_json, reviewed_at)
     VALUES ($1, $2, $3::jsonb, $4)`,
    [rec.id, rec.officeId, JSON.stringify(rec), rec.reviewedAt]
  );
}

// ---------- AUDIT LOGS ----------

interface AuditLogRow {
  id: string;
  timestamp: Date | string;
  user_id: string;
  user_name: string;
  role: UserRole;
  office_name: string;
  action: AuditLogEntry['action'];
  affected_record: string;
  summary: string;
  details_json: Record<string, string | number | boolean>;
}

export async function getAllAuditLogs(): Promise<AuditLogEntry[]> {
  const res = await pool.query<AuditLogRow>(
    'SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 500'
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
    details: r.details_json,
  }));
}

export async function appendAuditLog(
  entry: Omit<AuditLogEntry, 'id' | 'timestamp'>
): Promise<AuditLogEntry> {
  const year = new Date().getFullYear();
  const full: AuditLogEntry = {
    ...entry,
    id: `AUD-${year}-${Math.floor(1000 + Math.random() * 8999)}-${crypto.randomBytes(1).toString('hex')}`,
    timestamp: new Date().toISOString(),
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
      JSON.stringify(full.details),
    ]
  );
  return full;
}

// ---------- SETTINGS & TEMPLATES ----------

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const res = await pool.query<{ value_json: T }>(
    'SELECT value_json FROM settings WHERE key = $1 LIMIT 1',
    [key]
  );
  return res.rows[0]?.value_json ?? fallback;
}

export async function setSetting<T>(key: string, value: T): Promise<void> {
  await pool.query(
    `INSERT INTO settings (key, value_json)
     VALUES ($1, $2::jsonb)
     ON CONFLICT (key) DO UPDATE SET value_json = EXCLUDED.value_json`,
    [key, JSON.stringify(value)]
  );
}

export async function getSystemSettings() {
  const [duplicateRules, notificationRules, duplicateMetrics, templates] = await Promise.all([
    getSetting<DuplicateRuleSettings>('duplicate_rules', createDefaultDuplicateRules()),
    getSetting<NotificationRuleSettings>('notification_rules', createDefaultNotificationRules()),
    getSetting<DuplicateMetrics>('duplicate_metrics', createEmptyDuplicateMetrics()),
    getSetting<ApprovalPathTemplate[]>('approval_templates', []),
  ]);
  return { duplicateRules, notificationRules, duplicateMetrics, templates };
}

// ---------- COMPLETION NOTIFICATIONS ----------

interface NotificationRow {
  id: string;
  recipient_office_id: string;
  recipient_user_id: string | null;
  document_id: string;
  tracking_number: string;
  document_title: string;
  document_type: string;
  final_office_name: string;
  final_signed_by: string;
  final_signed_file_name: string;
  final_signed_file_size: string;
  final_signed_stored_name: string | null;
  message: string;
  is_read: boolean;
  created_at: Date | string;
  read_at: Date | string | null;
}

function mapNotificationRow(row: NotificationRow): CompletionNotification {
  return {
    id: row.id,
    recipientOfficeId: row.recipient_office_id,
    recipientUserId: row.recipient_user_id ?? undefined,
    documentId: row.document_id,
    trackingNumber: row.tracking_number,
    documentTitle: row.document_title,
    documentType: row.document_type,
    finalOfficeName: row.final_office_name,
    finalSignedBy: row.final_signed_by,
    finalSignedFileName: row.final_signed_file_name,
    finalSignedFileSize: row.final_signed_file_size,
    finalSignedStoredName: row.final_signed_stored_name ?? undefined,
    message: row.message,
    isRead: Boolean(row.is_read),
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    readAt: row.read_at
      ? row.read_at instanceof Date
        ? row.read_at.toISOString()
        : String(row.read_at)
      : undefined,
  };
}

export async function getAllNotifications(): Promise<CompletionNotification[]> {
  const res = await pool.query<NotificationRow>(
    'SELECT * FROM notifications ORDER BY created_at DESC LIMIT 200'
  );
  return res.rows.map(mapNotificationRow);
}

export async function createCompletionNotification(
  entry: Omit<CompletionNotification, 'id' | 'isRead' | 'createdAt' | 'readAt'>
): Promise<CompletionNotification> {
  const id = `notif-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const createdAt = new Date().toISOString();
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
      createdAt,
    ]
  );
  return {
    ...entry,
    id,
    isRead: false,
    createdAt,
  };
}

export async function markNotificationReadInDb(notificationId: string): Promise<void> {
  await pool.query(
    `UPDATE notifications SET is_read = TRUE, read_at = COALESCE(read_at, NOW()) WHERE id = $1`,
    [notificationId]
  );
}

export async function markAllNotificationsReadForOfficeInDb(
  officeId: string,
  userId: string
): Promise<void> {
  await pool.query(
    `UPDATE notifications
     SET is_read = TRUE, read_at = COALESCE(read_at, NOW())
     WHERE is_read = FALSE AND (recipient_office_id = $1 OR recipient_user_id = $2)`,
    [officeId, userId]
  );
}
