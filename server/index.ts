import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import type {
  ApprovalPathTemplate,
  ApprovalStep,
  DocumentPriority,
  DocumentRecord,
  DuplicateLayer,
  DuplicateMatchResult,
  FinishedReviewRecord,
  UserAccount,
  UserRole,
} from '../src/types/doctrack';
import {
  generateTrackingNumber,
  getActiveSigningCopy,
  runDuplicateDetection,
  simpleHashString,
} from '../src/utils/fileUtils';
import {
  appendAuditLog,
  countAllUsers,
  countDocumentTypesInFolder,
  countUsersInOffice,
  createCompletionNotification,
  createDocumentType,
  createFolder,
  createOffice,
  createUserAccount,
  deleteDocumentFromDb,
  deleteDocumentType,
  deleteFolder,
  deleteOffice,
  deleteUserFromDb,
  ensureDbInitialized,
  getAllAuditLogs,
  getAllDocuments,
  getAllDocumentTypes,
  getAllFinishedReviews,
  getAllFolders,
  getAllNotifications,
  getAllOffices,
  getAllOfficesWithMetrics,
  getAllUsers,
  getDatabaseDisplayInfo,
  getDocumentById,
  getDocumentTypeById,
  getDocumentTypeByName,
  getFolderById,
  getFolderByName,
  getOfficeByCode,
  getStoredFile,
  getSystemSettings,
  getUserRowByEmail,
  getUserRowById,
  initDatabase,
  insertFinishedReview,
  linkGoogleSub,
  mapUserRow,
  markAllNotificationsReadForOfficeInDb,
  markNotificationReadInDb,
  pool,
  resolveOrCreateOffice,
  saveDocument,
  saveStoredFile,
  setSetting,
  toggleUserActiveInDb,
  updateDocumentTypeInDb,
  updateFolderInDb,
  updateOfficeInDb,
  updateUserInDb,
  updateUserLastLogin,
  verifyPassword,
} from './db';

const app = express();
const PORT = Number(process.env.PORT || 4000);
const JWT_SECRET = process.env.JWT_SECRET || 'chmsu-talisay-doctrack-v2-dev-secret-key';
const GOOGLE_CLIENT_ID = (
  process.env.GOOGLE_CLIENT_ID ||
  process.env.VITE_GOOGLE_CLIENT_ID ||
  ''
).trim();
const GOOGLE_ALLOWED_DOMAINS = (process.env.GOOGLE_ALLOWED_DOMAIN || 'chmsu.edu.ph')
  .split(',')
  .map((d) => d.trim().toLowerCase().replace(/^@/, ''))
  .filter(Boolean);
const COOKIE_NAME = 'doctrack_session';

app.set('trust proxy', 1);
app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());

// Ensure PostgreSQL schema & default settings are initialized (essential for Vercel serverless cold starts)
app.use('/api', async (req, res, next) => {
  if (req.path === '/health') {
    next();
    return;
  }
  try {
    await ensureDbInitialized();
    next();
  } catch (err) {
    console.error('Database initialization error:', err);
    res.status(500).json({
      error:
        err instanceof Error
          ? `Database connection error: ${err.message}`
          : 'Database connection unavailable. Verify DATABASE_URL and PGSSL environment variables.',
    });
  }
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

function formatBytes(bytes: number): string {
  const kb = Math.max(1, Math.round(bytes / 1024));
  return kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${kb} KB`;
}

function sha256Buffer(buf: Buffer): string {
  return `sha256:${crypto.createHash('sha256').update(buf).digest('hex').slice(0, 24)}`;
}

interface AuthedRequest extends Request {
  user?: UserAccount;
}

function setSessionCookie(res: Response, user: UserAccount) {
  const token = jwt.sign({ sub: user.id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL),
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

async function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  const token = req.cookies?.[COOKIE_NAME];
  if (token) {
    try {
      const payload = jwt.verify(token, JWT_SECRET) as { sub: string };
      const row = await getUserRowById(payload.sub);
      if (row && row.active) {
        req.user = mapUserRow(row);
      }
    } catch {
      // invalid or expired cookie
    }
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  void optionalAuth(req, res, () => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    next();
  });
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (req.user?.role !== 'admin') {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }
    next();
  });
}

function isDocumentArchived(doc: DocumentRecord): boolean {
  return Boolean(doc.archivedAt || doc.status === 'Completed');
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
    notifications,
  ] = await Promise.all([
    getAllUsers(),
    getAllDocuments(),
    getAllFinishedReviews(),
    getSystemSettings(),
    getAllAuditLogs(),
    getAllFolders(),
    getAllDocumentTypes(),
    getAllNotifications(),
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
    auditLogs,
  };
}

// ---------- HEALTH ENDPOINT ----------

app.get('/api/health', async (_req, res) => {
  try {
    const dbRes = await pool.query<{ now: string; db: string }>(
      'SELECT NOW()::text AS now, current_database() AS db'
    );
    res.json({
      status: 'ok',
      engine: 'PostgreSQL',
      database: dbRes.rows[0]?.db,
      serverTime: dbRes.rows[0]?.now,
    });
  } catch (err) {
    res.status(500).json({
      status: 'error',
      engine: 'PostgreSQL',
      error: err instanceof Error ? err.message : 'Database connection error',
    });
  }
});

// ---------- AUTH ENDPOINTS ----------

app.get('/api/auth/config', async (_req, res) => {
  try {
    const [users, docs, logs, offices] = await Promise.all([
      getAllUsers(),
      getAllDocuments(),
      getAllAuditLogs(),
      getAllOffices(),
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
        auditLogsCount: logs.length,
      },
    });
  } catch (err) {
    console.error('Auth config error:', err);
    res.status(500).json({ error: 'Database unavailable. Check PostgreSQL connection.' });
  }
});

app.get('/api/auth/me', optionalAuth, async (req: AuthedRequest, res) => {
  if (!req.user) {
    res.json({ user: null });
    return;
  }
  res.json({ user: req.user, state: await buildBootstrapPayload() });
});

app.get('/api/state', requireAuth, async (req: AuthedRequest, res) => {
  res.json({ user: req.user, state: await buildBootstrapPayload() });
});

// ---------- NOTIFICATION ENDPOINTS ----------

app.post('/api/notifications/:id/read', requireAuth, async (req: AuthedRequest, res) => {
  const notifId = String(req.params.id);
  await markNotificationReadInDb(notifId);
  res.json({ ok: true, state: await buildBootstrapPayload() });
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.user!;
  await markAllNotificationsReadForOfficeInDb(actor.officeId, actor.id);
  res.json({ ok: true, state: await buildBootstrapPayload() });
});

app.patch('/api/auth/profile', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const actor = req.user!;
    const { name, roleTitle } = req.body as { name?: string; roleTitle?: string };
    if (!name?.trim()) {
      res.status(400).json({ error: 'Full name is required.' });
      return;
    }
    const updated = await updateUserInDb(actor.id, {
      name: name.trim(),
      roleTitle: roleTitle?.trim() || actor.roleTitle,
    });
    if (!updated) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    await appendAuditLog({
      userId: updated.id,
      userName: updated.name,
      role: updated.role,
      officeName: updated.officeName,
      action: 'EDIT',
      affectedRecord: updated.email,
      summary: `${updated.name} updated account profile information`,
      details: { name: updated.name, roleTitle: updated.roleTitle },
    });
    res.json({ user: updated, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error('Profile update error:', err);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

app.post('/api/auth/change-password', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const actor = req.user!;
    const { currentPassword, newPassword } = req.body as {
      currentPassword?: string;
      newPassword?: string;
    };
    if (!currentPassword || !newPassword || newPassword.length < 6) {
      res.status(400).json({
        error: 'Current password and a new password (min. 6 characters) are required.',
      });
      return;
    }
    const row = await getUserRowById(actor.id);
    if (!row || !verifyPassword(currentPassword, row.password_hash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    await updateUserInDb(actor.id, { password: newPassword });
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: 'EDIT',
      affectedRecord: actor.email,
      summary: `${actor.name} changed account password`,
      details: { passwordUpdated: true },
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: 'Failed to change password.' });
  }
});

app.post('/api/auth/register', async (req, res) => {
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
      newOfficeHead,
    } = req.body as {
      name?: string;
      email?: string;
      password?: string;
      role?: UserRole;
      officeId?: string;
      roleTitle?: string;
      newOfficeName?: string;
      newOfficeCode?: string;
      newOfficeBuilding?: string;
      newOfficeHead?: string;
    };

    if (!name?.trim() || !email?.trim() || !password) {
      res.status(400).json({ error: 'Full name, email address, and password are required.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }

    const totalUsers = await countAllUsers();
    const validRole: UserRole =
      totalUsers === 0 ? 'admin' : role === 'approver' ? 'approver' : 'regular';

    const existing = await getUserRowByEmail(normalizedEmail);
    if (existing) {
      res.status(409).json({
        error: 'An account with this email already exists. Please sign in instead.',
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
        newOfficeHead,
      });
    } catch (officeErr) {
      res.status(400).json({
        error:
          officeErr instanceof Error
            ? officeErr.message
            : 'Please select an office or enter a new office name and code.',
      });
      return;
    }

    const user = await createUserAccount({
      name: name.trim(),
      email: normalizedEmail,
      password,
      authProvider: 'local',
      role: validRole,
      officeId: office.id,
      officeName: office.name,
      roleTitle:
        roleTitle?.trim() ||
        (validRole === 'approver'
          ? 'Office Reviewing Officer'
          : validRole === 'admin'
            ? 'Campus Systems Administrator'
            : 'Faculty / Student / Staff'),
    });

    await appendAuditLog({
      userId: user.id,
      userName: user.name,
      role: user.role,
      officeName: user.officeName,
      action: 'REGISTER',
      affectedRecord: user.email,
      summary: `New ${user.role} account registered for ${user.name}`,
      details: {
        email: user.email,
        authProvider: 'Email & Password',
        office: user.officeName,
        roleTitle: user.roleTitle,
      },
    });

    await appendAuditLog({
      userId: user.id,
      userName: user.name,
      role: user.role,
      officeName: user.officeName,
      action: 'LOGIN',
      affectedRecord: `Session #SES-${Math.floor(1000 + Math.random() * 8999)}`,
      summary: `${user.name} signed in after registration`,
      details: {
        campus: 'CHMSU Talisay Campus',
        authMethod: 'Email & Password Registration',
      },
    });

    setSessionCookie(res, user);
    res.status(201).json({ user, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Registration failed due to a server error.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body as { email?: string; password?: string };

    if (!email?.trim() || !password) {
      res.status(400).json({ error: 'Please enter both your email address and password.' });
      return;
    }

    const row = await getUserRowByEmail(email);
    if (!row) {
      res.status(401).json({ error: 'Invalid email address or password.' });
      return;
    }

    if (!row.active) {
      res.status(403).json({
        error: 'This account is currently deactivated. Contact CHMSU MIS Administrator.',
      });
      return;
    }

    if (!verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid email address or password.' });
      return;
    }

    await updateUserLastLogin(row.id);
    const refreshed = await getUserRowById(row.id);
    const user = mapUserRow(refreshed!);

    await appendAuditLog({
      userId: user.id,
      userName: user.name,
      role: user.role,
      officeName: user.officeName,
      action: 'LOGIN',
      affectedRecord: `Session #SES-${Math.floor(1000 + Math.random() * 8999)}`,
      summary: `${user.roleTitle} signed into CHMSU Talisay DocTrack workspace`,
      details: {
        campus: 'CHMSU Talisay Campus',
        authMethod: 'Email & Password',
        office: user.officeName,
      },
    });

    setSessionCookie(res, user);
    res.json({ user, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed due to a server error.' });
  }
});

app.post('/api/auth/google', async (req, res) => {
  try {
    const { credential, onboarding } = req.body as {
      credential?: string;
      onboarding?: {
        role?: UserRole;
        officeId?: string;
        newOfficeName?: string;
        newOfficeCode?: string;
        roleTitle?: string;
      };
    };

    if (!GOOGLE_CLIENT_ID) {
      res.status(400).json({
        error:
          'Google Sign-In is not configured yet. Set GOOGLE_CLIENT_ID in .env and restart the server.',
      });
      return;
    }

    if (!credential) {
      res.status(400).json({ error: 'Missing Google ID token credential.' });
      return;
    }

    const verifyResp = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
    );
    if (!verifyResp.ok) {
      res.status(401).json({ error: 'Google token verification failed. Please try again.' });
      return;
    }

    const tokenInfo = (await verifyResp.json()) as {
      aud?: string;
      email?: string;
      email_verified?: string | boolean;
      name?: string;
      sub?: string;
      hd?: string;
    };

    if (tokenInfo.aud !== GOOGLE_CLIENT_ID || !tokenInfo.email) {
      res.status(401).json({ error: 'Google token audience mismatch or missing email.' });
      return;
    }

    const emailVerified =
      tokenInfo.email_verified === true || tokenInfo.email_verified === 'true';
    if (!emailVerified) {
      res.status(401).json({ error: 'Your Google account email address is not verified.' });
      return;
    }

    const verifiedEmail = tokenInfo.email.trim().toLowerCase();
    const verifiedName = tokenInfo.name?.trim() || verifiedEmail.split('@')[0];
    const googleSub = tokenInfo.sub ?? null;

    if (GOOGLE_ALLOWED_DOMAINS.length > 0) {
      const emailDomain = verifiedEmail.split('@')[1] || '';
      const allowed = GOOGLE_ALLOWED_DOMAINS.some((d) => emailDomain === d);
      if (!allowed) {
        const domainList = GOOGLE_ALLOWED_DOMAINS.map((d) => `@${d}`).join(', ');
        res.status(403).json({
          error: `Only university Google accounts (${domainList}) are permitted. You attempted to sign in with ${verifiedEmail}.`,
        });
        return;
      }
    }

    const authLabel = 'University Google Account (OAuth 2.0)';
    const row = await getUserRowByEmail(verifiedEmail);
    let isNewAccount = false;
    let user: UserAccount;

    if (!row) {
      if (!onboarding || (!onboarding.officeId && !onboarding.newOfficeName?.trim())) {
        res.json({
          requiresOnboarding: true,
          googleProfile: {
            email: verifiedEmail,
            name: verifiedName,
          },
        });
        return;
      }

      isNewAccount = true;
      const totalUsers = await countAllUsers();
      const chosenRole: UserRole =
        totalUsers === 0
          ? 'admin'
          : onboarding.role === 'approver'
            ? 'approver'
            : 'regular';

      let office;
      try {
        office = await resolveOrCreateOffice({
          officeId: onboarding.officeId,
          newOfficeName: onboarding.newOfficeName,
          newOfficeCode: onboarding.newOfficeCode,
        });
      } catch (officeErr) {
        res.status(400).json({
          error:
            officeErr instanceof Error
              ? officeErr.message
              : 'Please select your office or department to complete registration.',
        });
        return;
      }

      user = await createUserAccount({
        name: verifiedName,
        email: verifiedEmail,
        authProvider: 'google',
        googleSub,
        role: chosenRole,
        officeId: office.id,
        officeName: office.name,
        roleTitle:
          onboarding.roleTitle?.trim() ||
          (chosenRole === 'approver'
            ? 'Office Reviewing Officer'
            : chosenRole === 'admin'
              ? 'System Administrator'
              : 'Faculty / Student / Staff'),
      });

      await appendAuditLog({
        userId: user.id,
        userName: user.name,
        role: user.role,
        officeName: user.officeName,
        action: 'REGISTER',
        affectedRecord: user.email,
        summary: `New ${user.role} account created via University Google Sign-In`,
        details: {
          email: user.email,
          authProvider: authLabel,
          office: user.officeName,
        },
      });
    } else {
      if (!row.active) {
        res.status(403).json({
          error: 'This account is deactivated. Contact the System Administrator.',
        });
        return;
      }
      if (googleSub && !row.google_sub) {
        await linkGoogleSub(row.id, googleSub);
      } else {
        await updateUserLastLogin(row.id);
      }
      const refreshed = await getUserRowById(row.id);
      user = mapUserRow(refreshed!);
    }

    await appendAuditLog({
      userId: user.id,
      userName: user.name,
      role: user.role,
      officeName: user.officeName,
      action: 'LOGIN',
      affectedRecord: `Session #SES-${Math.floor(1000 + Math.random() * 8999)}`,
      summary: `${user.name} signed in using University Google Account (${user.email})`,
      details: {
        campus: 'CHMSU Talisay Campus',
        authMethod: authLabel,
        firstTimeGoogleSignIn: isNewAccount,
      },
    });

    setSessionCookie(res, user);
    res.json({
      user,
      isNewAccount,
      requiresOnboarding: false,
      state: await buildBootstrapPayload(),
    });
  } catch (err) {
    console.error('Google auth error:', err);
    res.status(500).json({ error: 'Unable to complete Google sign-in right now.' });
  }
});

app.post('/api/auth/logout', optionalAuth, async (req: AuthedRequest, res) => {
  if (req.user) {
    await appendAuditLog({
      userId: req.user.id,
      userName: req.user.name,
      role: req.user.role,
      officeName: req.user.officeName,
      action: 'LOGOUT',
      affectedRecord: `Session #SES-${Math.floor(1000 + Math.random() * 8999)}`,
      summary: `${req.user.name} signed out of DocTrack workspace`,
      details: {
        campus: 'CHMSU Talisay Campus',
        workspaceRole: req.user.role,
      },
    });
  }
  res.clearCookie(COOKIE_NAME);
  res.json({ ok: true });
});

// ---------- STATE & DOCUMENT ENDPOINTS ----------

app.get('/api/state', requireAuth, async (_req, res) => {
  res.json(await buildBootstrapPayload());
});

app.post('/api/documents/check-duplicate', requireAuth, async (req: AuthedRequest, res) => {
  const {
    title,
    documentType,
    fileName,
    fileSize,
    fileHash,
    contentFingerprint,
    submitterOfficeId,
  } = req.body as {
    title: string;
    documentType: string;
    fileName: string;
    fileSize: string;
    fileHash?: string;
    contentFingerprint?: string;
    submitterOfficeId: string;
  };

  const [settings, docs] = await Promise.all([getSystemSettings(), getAllDocuments()]);

  const match = runDuplicateDetection(
    {
      title: title || '',
      documentType: documentType || '',
      fileName: fileName || '',
      fileSize: fileSize || '',
      fileHash,
      contentFingerprint,
      submitterOfficeId: submitterOfficeId || req.user!.officeId,
    },
    docs,
    settings.duplicateRules,
    req.user!.role
  );

  res.json({ match });
});

app.post(
  '/api/documents',
  requireAuth,
  upload.single('file'),
  async (req: AuthedRequest, res: Response) => {
    try {
      const actor = req.user!;
      const body = req.body as Record<string, string>;

      const title = (body.title || '').trim();
      const requestedDocTypeId = (body.documentTypeId || '').trim();
      let documentType = (body.documentType || '').trim() || 'General Document';
      let resolvedDocTypeId: string | undefined;
      let resolvedFolderId: string | undefined;
      let resolvedFolderName: string | undefined;
      let resolvedFolderColor: DocumentRecord['folderColor'];

      const linkedDocType = requestedDocTypeId
        ? await getDocumentTypeById(requestedDocTypeId)
        : await getDocumentTypeByName(documentType);

      if (linkedDocType) {
        resolvedDocTypeId = linkedDocType.id;
        documentType = linkedDocType.name;
        resolvedFolderId = linkedDocType.folderId;
        resolvedFolderName = linkedDocType.folderName;
        resolvedFolderColor = linkedDocType.folderColor;
      }

      const requiredAction = body.requiredAction || 'For Approval & Signature';
      const originatingOfficeId = body.originatingOfficeId || actor.officeId;
      const priority = (body.priority as DocumentPriority) || 'Standard';
      const isConfidential = body.isConfidential === 'true';
      const separateRegistrationReason = body.separateRegistrationReason?.trim() || undefined;

      let rawSteps: { officeId: string; stageLabel: string }[] = [];
      try {
        rawSteps = JSON.parse(body.approvalSteps || '[]');
      } catch {
        rawSteps = [];
      }

      let duplicateMatchContext: DuplicateMatchResult | undefined;
      if (body.duplicateMatchContext) {
        try {
          duplicateMatchContext = JSON.parse(body.duplicateMatchContext);
        } catch {
          duplicateMatchContext = undefined;
        }
      }

      if (!title) {
        res.status(400).json({ error: 'Document title is required.' });
        return;
      }
      if (rawSteps.length === 0) {
        res.status(400).json({ error: 'At least one office is required in the approval path.' });
        return;
      }

      const uploadedFile = req.file;
      const fileName = uploadedFile?.originalname || body.fileName || 'Document_Packet.pdf';
      const fileSize = uploadedFile ? formatBytes(uploadedFile.size) : body.fileSize || '412 KB';
      const storedFileName = uploadedFile
        ? await saveStoredFile({
            originalName: uploadedFile.originalname,
            mimeType: uploadedFile.mimetype,
            buffer: uploadedFile.buffer,
          })
        : undefined;
      const fileHash =
        body.fileHash ||
        (uploadedFile ? sha256Buffer(uploadedFile.buffer) : simpleHashString(`${fileName}|${fileSize}`));
      const contentFingerprint =
        body.contentFingerprint || title.toLowerCase().replace(/[^a-z0-9]/g, '');

      const [existingDocs, dbOffices] = await Promise.all([getAllDocuments(), getAllOffices()]);
      if (dbOffices.length === 0) {
        res.status(400).json({
          error: 'No offices are configured yet. An administrator must add offices first.',
        });
        return;
      }

      const trackingNumber = generateTrackingNumber(existingDocs);
      const nowIso = new Date().toISOString();
      const origOffice =
        dbOffices.find((o) => o.id === originatingOfficeId) ??
        dbOffices.find((o) => o.id === actor.officeId) ??
        dbOffices[0];

      const approvalPath: ApprovalStep[] = rawSteps.map((st, idx) => {
        const off = dbOffices.find((o) => o.id === st.officeId) ?? dbOffices[0];
        return {
          id: `st-${Date.now()}-${idx}`,
          officeId: off.id,
          officeName: off.name,
          stageLabel:
            st.stageLabel ||
            (idx === rawSteps.length - 1 ? 'Final Approval' : 'Review & Endorsement'),
          status: idx === 0 ? 'current' : 'pending',
          receivedAt: idx === 0 ? nowIso : undefined,
        };
      });

      const firstOffice = approvalPath[0];
      const newDoc: DocumentRecord = {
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
        archivedAt: undefined,
        status: 'Awaiting Receipt',
        priority: isConfidential ? 'Confidential' : priority,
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
            actorRole: actor.role === 'approver' ? 'Office Staff / Approver' : 'Regular User',
            action: separateRegistrationReason
              ? 'Registered Separately (Duplicate Override)'
              : 'Document Registered & Routed',
            remarks: separateRegistrationReason
              ? `Separate registration justification: ${separateRegistrationReason}`
              : `Routed to ${firstOffice.officeName} (${approvalPath.length} office step${approvalPath.length > 1 ? 's' : ''}).`,
          },
        ],
        compiledAttachments: [],
      };

      await saveDocument(newDoc);

      if (duplicateMatchContext) {
        const settings = await getSystemSettings();
        const metrics = { ...settings.duplicateMetrics };
        if (duplicateMatchContext.layer === 'exact-file') {
          metrics.exactMatchesDetected += 1;
        } else {
          metrics.similarMatchesDetected += 1;
        }
        metrics.separateRegisteredCount += 1;
        await setSetting('duplicate_metrics', metrics);
      }

      await appendAuditLog({
        userId: actor.id,
        userName: actor.name,
        role: actor.role,
        officeName: actor.officeName,
        action: separateRegistrationReason ? 'DUPLICATE_SEPARATE' : 'UPLOAD',
        affectedRecord: trackingNumber,
        summary: separateRegistrationReason
          ? `Registered ${title} separately after duplicate warning`
          : `Submitted ${title} (${documentType})`,
        details: {
          fileName,
          fileSize,
          storedOnServer: Boolean(storedFileName),
          receivingOffice: firstOffice.officeName,
          approvalSteps: approvalPath.map((s) => s.officeName).join(' → '),
          ...(separateRegistrationReason
            ? {
                separateReason: separateRegistrationReason,
                matchedRecord: duplicateMatchContext?.matchedDocument.trackingNumber ?? 'N/A',
                detectionLayer: duplicateMatchContext?.layer ?? 'near-duplicate',
                similarityScore: `${duplicateMatchContext?.similarityScore ?? 0}%`,
              }
            : {}),
        },
      });

      res.status(201).json({ document: newDoc, state: await buildBootstrapPayload() });
    } catch (err) {
      console.error('Submit document error:', err);
      res.status(500).json({ error: 'Unable to save document.' });
    }
  }
);

app.post(
  '/api/documents/:id/compile',
  requireAuth,
  upload.single('file'),
  async (req: AuthedRequest, res: Response) => {
    const actor = req.user!;
    const target = await getDocumentById(String(req.params.id));
    if (!target) {
      res.status(404).json({ error: 'Target document not found.' });
      return;
    }
    if (isDocumentArchived(target)) {
      res.status(403).json({ error: 'Archived documents are read-only and cannot be modified.' });
      return;
    }

    const uploadedFile = req.file;
    const fileName = uploadedFile?.originalname || req.body.fileName || 'Compiled_Attachment.pdf';
    const fileSize = uploadedFile ? formatBytes(uploadedFile.size) : req.body.fileSize || '412 KB';
    const storedFileName = uploadedFile
      ? await saveStoredFile({
          originalName: uploadedFile.originalname,
          mimeType: uploadedFile.mimetype,
          buffer: uploadedFile.buffer,
        })
      : undefined;
    const note = req.body.note || 'Compiled under existing record via Duplicate Detection.';
    const layer = (req.body.layer as DuplicateLayer) || 'near-duplicate';
    const similarityScore = Number(req.body.similarityScore || 85);

    const nowIso = new Date().toISOString();
    const updatedDoc: DocumentRecord = {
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
          note,
        },
      ],
      movements: [
        ...target.movements,
        {
          id: `mv-comp-${Date.now()}`,
          timestamp: nowIso,
          officeName: actor.officeName,
          actorName: actor.name,
          actorRole: actor.role === 'approver' ? 'Office Staff / Approver' : 'Regular User',
          action: 'File Linked / Compiled Under Existing Record',
          remarks: `Attached ${fileName} (${fileSize}) instead of creating a duplicate entry.`,
        },
      ],
    };

    await saveDocument(updatedDoc);

    const settings = await getSystemSettings();
    const metrics = {
      ...settings.duplicateMetrics,
      exactMatchesDetected:
        settings.duplicateMetrics.exactMatchesDetected + (layer === 'exact-file' ? 1 : 0),
      similarMatchesDetected:
        settings.duplicateMetrics.similarMatchesDetected + (layer !== 'exact-file' ? 1 : 0),
      compiledCount: settings.duplicateMetrics.compiledCount + 1,
    };
    await setSetting('duplicate_metrics', metrics);

    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: 'DUPLICATE_COMPILED',
      affectedRecord: target.trackingNumber,
      summary: `Compiled ${fileName} under existing record ${target.trackingNumber}`,
      details: {
        compiledFile: fileName,
        fileSize,
        detectionLayer: layer,
        similarityScore: `${similarityScore}%`,
        decision: 'Link / Compile under Existing Record',
      },
    });

    res.json({ document: updatedDoc, state: await buildBootstrapPayload() });
  }
);

app.post('/api/documents/duplicate-cancel', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.user!;
  const { matchedTrackingNumber, fileName, layer, similarityScore } = req.body as {
    matchedTrackingNumber: string;
    fileName: string;
    layer: DuplicateLayer;
    similarityScore: number;
  };

  const settings = await getSystemSettings();
  const metrics = {
    ...settings.duplicateMetrics,
    exactMatchesDetected:
      settings.duplicateMetrics.exactMatchesDetected + (layer === 'exact-file' ? 1 : 0),
    similarMatchesDetected:
      settings.duplicateMetrics.similarMatchesDetected + (layer !== 'exact-file' ? 1 : 0),
    cancelledCount: settings.duplicateMetrics.cancelledCount + 1,
  };
  await setSetting('duplicate_metrics', metrics);

  await appendAuditLog({
    userId: actor.id,
    userName: actor.name,
    role: actor.role,
    officeName: actor.officeName,
    action: 'DUPLICATE_CANCELLED',
    affectedRecord: matchedTrackingNumber,
    summary: `Cancelled duplicate upload (${fileName}) matching ${matchedTrackingNumber}`,
    details: {
      cancelledFile: fileName,
      detectionLayer: layer,
      similarityScore: `${similarityScore}%`,
      decision: 'Cancel Upload',
    },
  });

  res.json({ state: await buildBootstrapPayload() });
});

app.post('/api/documents/:id/view', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.user!;
  const doc = await getDocumentById(String(req.params.id));
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }

  await appendAuditLog({
    userId: actor.id,
    userName: actor.name,
    role: actor.role,
    officeName: actor.officeName,
    action: 'VIEW',
    affectedRecord: doc.trackingNumber,
    summary: `Inspected document record ${doc.trackingNumber} (${doc.title})`,
    details: {
      status: doc.status,
      currentHolder: doc.currentHolderName,
    },
  });

  res.json({ state: await buildBootstrapPayload() });
});

// ---------- APPROVER WORKFLOW ENDPOINTS ----------

app.post('/api/documents/:id/acknowledge', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.user!;
  const target = await getDocumentById(String(req.params.id));
  if (!target) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  if (isDocumentArchived(target)) {
    res.status(403).json({ error: 'Archived documents are read-only and cannot be modified.' });
    return;
  }
  if (target.status !== 'Awaiting Receipt') {
    res.json({ document: target, state: await buildBootstrapPayload() });
    return;
  }

  const nowIso = new Date().toISOString();
  const updatedDoc: DocumentRecord = {
    ...target,
    status: 'In Review',
    updatedAt: nowIso,
    currentHolderName: `${actor.name} (${actor.officeName})`,
    movements: [
      ...target.movements,
      {
        id: `mv-rec-${Date.now()}`,
        timestamp: nowIso,
        officeName: actor.officeName,
        actorName: actor.name,
        actorRole: 'Office Staff / Approver',
        action: 'Receipt Acknowledged',
        remarks: `Received in ${actor.officeName} for review and action.`,
      },
    ],
  };

  await saveDocument(updatedDoc);
  await appendAuditLog({
    userId: actor.id,
    userName: actor.name,
    role: actor.role,
    officeName: actor.officeName,
    action: 'VIEW',
    affectedRecord: target.trackingNumber,
    summary: `Acknowledged receipt of ${target.trackingNumber} in ${actor.officeName}`,
    details: {
      previousStatus: 'Awaiting Receipt',
      newStatus: 'In Review',
    },
  });

  res.json({ document: updatedDoc, state: await buildBootstrapPayload() });
});

app.patch('/api/documents/:id/draft', requireAuth, async (req: AuthedRequest, res) => {
  const target = await getDocumentById(String(req.params.id));
  if (!target) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  if (isDocumentArchived(target)) {
    res.status(403).json({ error: 'Archived documents are read-only and cannot be edited.' });
    return;
  }
  const updatedDoc: DocumentRecord = {
    ...target,
    currentStepRemarksDraft: String(req.body.remarks ?? ''),
  };
  await saveDocument(updatedDoc);
  res.json({ ok: true });
});

app.post('/api/documents/:id/approve', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.user!;
  const target = await getDocumentById(String(req.params.id));
  if (!target) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  if (isDocumentArchived(target)) {
    res.status(403).json({ error: 'Archived documents are read-only and cannot be modified.' });
    return;
  }

  const remarks = String(req.body.remarks ?? '').trim() || 'Reviewed and approved.';
  const nowIso = new Date().toISOString();

  const updatedDoc: DocumentRecord = {
    ...target,
    status: 'Approved',
    updatedAt: nowIso,
    currentHolderName: `${actor.name} (Approved — Pending Signed File & Release)`,
    currentStepApprovedDraft: true,
    currentStepRemarksDraft: remarks,
    movements: [
      ...target.movements,
      {
        id: `mv-app-${Date.now()}`,
        timestamp: nowIso,
        officeName: actor.officeName,
        actorName: actor.name,
        actorRole: 'Office Staff / Approver',
        action: 'Stage Approved (Awaiting Signed Copy Upload)',
        remarks,
      },
    ],
  };

  await saveDocument(updatedDoc);
  await appendAuditLog({
    userId: actor.id,
    userName: actor.name,
    role: actor.role,
    officeName: actor.officeName,
    action: 'APPROVE',
    affectedRecord: target.trackingNumber,
    summary: `Approved ${target.trackingNumber} at ${actor.officeName}`,
    details: {
      stage: target.approvalPath[target.currentStepIndex]?.stageLabel ?? 'Office Review',
      remarks,
    },
  });

  res.json({ document: updatedDoc, state: await buildBootstrapPayload() });
});

app.post('/api/documents/:id/return', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.user!;
  const target = await getDocumentById(String(req.params.id));
  if (!target) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  if (isDocumentArchived(target)) {
    res.status(403).json({ error: 'Archived documents are read-only and cannot be returned.' });
    return;
  }

  const remarks = String(req.body.remarks ?? '').trim();
  if (remarks.length < 8) {
    res.status(400).json({ error: 'Return remarks must be at least 8 characters.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const curIdx = target.currentStepIndex;
  const updatedPath: ApprovalStep[] = target.approvalPath.map((step, idx) =>
    idx === curIdx
      ? {
          ...step,
          status: 'returned',
          actedAt: nowIso,
          actedBy: actor.name,
          remarks,
        }
      : step
  );

  const updatedDoc: DocumentRecord = {
    ...target,
    status: 'Returned',
    archivedAt: undefined,
    updatedAt: nowIso,
    approvalPath: updatedPath,
    currentOfficeEnteredAt: nowIso,
    currentHolderName: `${target.originatingOfficeName} (Returned for Revision)`,
    currentStepApprovedDraft: false,
    currentStepSigningCopyExported: false,
    currentStepSignedFileName: undefined,
    currentStepSignedFileSize: undefined,
    currentStepSignedStoredName: undefined,
    currentStepRemarksDraft: undefined,
    movements: [
      ...target.movements,
      {
        id: `mv-ret-${Date.now()}`,
        timestamp: nowIso,
        officeName: actor.officeName,
        actorName: actor.name,
        actorRole: 'Office Staff / Approver',
        action: `Returned to ${target.originatingOfficeName}`,
        remarks,
      },
    ],
  };

  await saveDocument(updatedDoc);

  const finishedRec: FinishedReviewRecord = {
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
    decision: 'Returned',
    remarks,
    destinationOfficeName: `${target.originatingOfficeName} (Returned to Originator)`,
    releasedToday: true,
  };
  await insertFinishedReview(finishedRec);

  await appendAuditLog({
    userId: actor.id,
    userName: actor.name,
    role: actor.role,
    officeName: actor.officeName,
    action: 'RETURN',
    affectedRecord: target.trackingNumber,
    summary: `Returned ${target.trackingNumber} to ${target.originatingOfficeName}`,
    details: {
      returnRemarks: remarks,
      returnedTo: target.originatingOfficeName,
    },
  });

  res.json({ document: updatedDoc, state: await buildBootstrapPayload() });
});

app.post('/api/documents/:id/export-signing-copy', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.user!;
  const target = await getDocumentById(String(req.params.id));
  if (!target) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  if (isDocumentArchived(target)) {
    res.status(403).json({ error: 'Archived documents are read-only and cannot be modified.' });
    return;
  }

  const signingCopy = getActiveSigningCopy(target);

  const updatedDoc: DocumentRecord = {
    ...target,
    currentStepSigningCopyExported: true,
  };
  await saveDocument(updatedDoc);

  await appendAuditLog({
    userId: actor.id,
    userName: actor.name,
    role: actor.role,
    officeName: actor.officeName,
    action: 'EDIT',
    affectedRecord: target.trackingNumber,
    summary: `Exported signing copy (${signingCopy.fileName}) for ${target.trackingNumber}`,
    details: {
      office: actor.officeName,
      exportedBy: actor.name,
      signingCopyFile: signingCopy.fileName,
      source: signingCopy.sourceLabel,
    },
  });

  res.json({ document: updatedDoc, state: await buildBootstrapPayload() });
});

app.post(
  '/api/documents/:id/signed-file',
  requireAuth,
  upload.single('file'),
  async (req: AuthedRequest, res: Response) => {
    const actor = req.user!;
    const target = await getDocumentById(String(req.params.id));
    if (!target) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    if (isDocumentArchived(target)) {
      res.status(403).json({ error: 'Archived documents are read-only and cannot be modified.' });
      return;
    }

    const uploadedFile = req.file;
    const fileName = uploadedFile?.originalname || req.body.fileName || 'SIGNED_DOCUMENT.pdf';
    const fileSize = uploadedFile ? formatBytes(uploadedFile.size) : req.body.fileSize || '948 KB';
    const storedName = uploadedFile
      ? await saveStoredFile({
          originalName: uploadedFile.originalname,
          mimeType: uploadedFile.mimetype,
          buffer: uploadedFile.buffer,
        })
      : undefined;
    const replaced = Boolean(target.currentStepSignedFileName);

    const updatedDoc: DocumentRecord = {
      ...target,
      currentStepSignedFileName: fileName,
      currentStepSignedFileSize: fileSize,
      currentStepSignedStoredName: storedName,
    };
    await saveDocument(updatedDoc);

    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: 'EDIT',
      affectedRecord: target.trackingNumber,
      summary: `${replaced ? 'Replaced' : 'Selected'} signed file (${fileName}) for ${target.trackingNumber}`,
      details: {
        signedFileName: fileName,
        fileSize,
        storedOnServer: Boolean(storedName),
        replacedExisting: replaced,
      },
    });

    res.json({ document: updatedDoc, state: await buildBootstrapPayload() });
  }
);

app.post('/api/documents/:id/release', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.user!;
  const target = await getDocumentById(String(req.params.id));
  if (!target) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  if (isDocumentArchived(target)) {
    res.status(403).json({ error: 'Archived documents are read-only and already completed.' });
    return;
  }

  if (!target.currentStepApprovedDraft || !target.currentStepSignedFileName) {
    res.status(400).json({
      error: 'Both Step 1 (Approval) and Step 2 (Signed File Selection) are required before release.',
    });
    return;
  }

  const nowIso = new Date().toISOString();
  const curIdx = target.currentStepIndex;
  const hasNext = curIdx + 1 < target.approvalPath.length;
  const nextStep = hasNext ? target.approvalPath[curIdx + 1] : null;
  const destinationOffice = nextStep
    ? nextStep.officeName
    : `${target.originatingOfficeName} (Final Completed Archive)`;

  const hoursSpent = Math.max(
    0.5,
    Math.round(
      ((Date.now() - new Date(target.currentOfficeEnteredAt).getTime()) / (1000 * 60 * 60)) * 10
    ) / 10
  );

  const signedName = target.currentStepSignedFileName;
  const signedSize = target.currentStepSignedFileSize || '640 KB';
  const signedStoredName = target.currentStepSignedStoredName;

  const updatedPath: ApprovalStep[] = target.approvalPath.map((step, idx) => {
    if (idx === curIdx) {
      return {
        ...step,
        status: 'approved',
        actedAt: nowIso,
        actedBy: actor.name,
        remarks: target.currentStepRemarksDraft || 'Approved and signed.',
        signedFileName: signedName,
        signedFileSize: signedSize,
        signedStoredName,
        signingCopyExported: target.currentStepSigningCopyExported,
      };
    }
    if (hasNext && idx === curIdx + 1) {
      return {
        ...step,
        status: 'current',
        receivedAt: nowIso,
      };
    }
    return step;
  });

  const archivePathLabel = target.folderName
    ? `Archive → ${target.folderName} → ${target.documentType}`
    : `Archive → ${target.documentType}`;

  const updatedDoc: DocumentRecord = {
    ...target,
    status: hasNext ? 'Awaiting Receipt' : 'Completed',
    archivedAt: hasNext ? undefined : nowIso,
    updatedAt: nowIso,
    approvalPath: updatedPath,
    currentStepIndex: hasNext ? curIdx + 1 : curIdx,
    currentOfficeEnteredAt: nowIso,
    currentHolderName: hasNext
      ? `${nextStep!.officeName} (Awaiting Receipt)`
      : `Archived (${target.folderName || 'General Archive'})`,
    finalSignedFileName: hasNext ? target.finalSignedFileName : signedName,
    finalSignedFileSize: hasNext ? target.finalSignedFileSize : signedSize,
    finalSignedStoredName: hasNext ? target.finalSignedStoredName : signedStoredName,
    finalSignedBy: hasNext ? target.finalSignedBy : `${actor.name} (${actor.officeName})`,
    finalSignedAt: hasNext ? target.finalSignedAt : nowIso,
    currentStepApprovedDraft: false,
    currentStepSigningCopyExported: false,
    currentStepSignedFileName: undefined,
    currentStepSignedFileSize: undefined,
    currentStepSignedStoredName: undefined,
    currentStepRemarksDraft: undefined,
    movements: [
      ...target.movements,
      {
        id: `mv-rel-${Date.now()}`,
        timestamp: nowIso,
        officeName: actor.officeName,
        actorName: actor.name,
        actorRole: 'Office Staff / Approver',
        action: hasNext
          ? `Approved & Released to ${nextStep!.officeName}`
          : 'Final Approval Completed & Signed File Published',
        remarks: target.currentStepRemarksDraft || 'Approved and released.',
        durationInOfficeHours: hoursSpent,
        signedFileName: signedName,
      },
    ],
  };

  await saveDocument(updatedDoc);

  const finishedRec: FinishedReviewRecord = {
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
    decision: 'Approved & Released',
    remarks: target.currentStepRemarksDraft || 'Approved and released.',
    signedFileName: signedName,
    signedFileSize: signedSize,
    signedStoredName,
    destinationOfficeName: destinationOffice,
    releasedToday: true,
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
      message: `Your document "${target.title}" (${target.trackingNumber}) has been fully approved by ${actor.officeName} (Final Approver). The final signed file is ready for review and download.`,
    });
  }

  await appendAuditLog({
    userId: actor.id,
    userName: actor.name,
    role: actor.role,
    officeName: actor.officeName,
    action: 'RELEASE',
    affectedRecord: target.trackingNumber,
    summary: hasNext
      ? `Released ${target.trackingNumber} to ${nextStep!.officeName}`
      : `Final approval completed — auto-archived ${target.trackingNumber} in ${archivePathLabel}`,
    details: {
      signedFile: signedName,
      destinationOffice: hasNext ? destinationOffice : archivePathLabel,
      completedWorkflow: !hasNext,
      archivedAt: hasNext ? 'Not archived yet' : nowIso,
      durationInOfficeHours: hoursSpent,
    },
  });

  res.json({
    released: true,
    destinationOffice,
    completed: !hasNext,
    document: updatedDoc,
    state: await buildBootstrapPayload(),
  });
});

app.post(
  '/api/documents/:id/resubmit',
  requireAuth,
  upload.single('file'),
  async (req: AuthedRequest, res) => {
    try {
      const actor = req.user!;
      const docId = String(req.params.id);
      const target = await getDocumentById(docId);
      if (!target) {
        res.status(404).json({ error: 'Document not found.' });
        return;
      }
      if (isDocumentArchived(target)) {
        res.status(403).json({ error: 'Archived documents are read-only and cannot be edited.' });
        return;
      }
      if (target.status !== 'Returned') {
        res.status(400).json({ error: 'Only returned documents can be revised and resubmitted.' });
        return;
      }
      if (
        actor.role !== 'admin' &&
        target.submittedByUserId !== actor.id &&
        target.originatingOfficeId !== actor.officeId
      ) {
        res.status(403).json({
          error: 'Only the originating submitter, office, or an administrator can resubmit this document.',
        });
        return;
      }

      const body = req.body as Record<string, string>;
      const nextTitle = (body.title || '').trim() || target.title;
      const revisionNotes = (body.notes || '').trim();
      const uploadedFile = req.file;

      const nowIso = new Date().toISOString();
      const targetStepIdx = Math.max(
        0,
        Math.min(target.currentStepIndex, target.approvalPath.length - 1)
      );
      const returnOffice = target.approvalPath[targetStepIdx];

      const nextApprovalPath = target.approvalPath.map((st, idx) =>
        idx === targetStepIdx
          ? {
              ...st,
              status: 'current' as const,
              receivedAt: nowIso,
              actedAt: undefined,
              actedBy: undefined,
              remarks: undefined,
            }
          : st
      );

      const nextFileName = uploadedFile?.originalname || target.fileName;
      const nextFileSize = uploadedFile ? formatBytes(uploadedFile.size) : target.fileSize;
      const nextStoredFileName = uploadedFile
        ? await saveStoredFile({
            originalName: uploadedFile.originalname,
            mimeType: uploadedFile.mimetype,
            buffer: uploadedFile.buffer,
          })
        : target.storedFileName;
      const nextFileHash = uploadedFile ? sha256Buffer(uploadedFile.buffer) : target.fileHash;

      const updatedDoc: DocumentRecord = {
        ...target,
        title: nextTitle,
        fileName: nextFileName,
        fileSize: nextFileSize,
        storedFileName: nextStoredFileName,
        fileHash: nextFileHash,
        contentFingerprint: nextTitle.toLowerCase().replace(/[^a-z0-9]/g, ''),
        status: 'Awaiting Receipt',
        updatedAt: nowIso,
        currentOfficeEnteredAt: nowIso,
        currentHolderName: `${returnOffice.officeName} (Awaiting Receipt)`,
        currentStepApprovedDraft: false,
        currentStepSigningCopyExported: false,
        currentStepSignedFileName: undefined,
        currentStepSignedFileSize: undefined,
        currentStepSignedStoredName: undefined,
        currentStepRemarksDraft: '',
        approvalPath: nextApprovalPath,
        movements: [
          ...target.movements,
          {
            id: `mv-${Date.now()}`,
            timestamp: nowIso,
            officeName: actor.officeName,
            actorName: actor.name,
            actorRole:
              actor.role === 'admin'
                ? 'Administrator'
                : actor.role === 'approver'
                  ? 'Office Staff / Approver'
                  : 'Regular User',
            action: `Revised & Resubmitted to ${returnOffice.officeName}`,
            remarks:
              revisionNotes ||
              (uploadedFile
                ? `Uploaded revised file (${nextFileName}) and resubmitted for review.`
                : 'Resubmitted for review.'),
          },
        ],
      };

      await saveDocument(updatedDoc);

      await appendAuditLog({
        userId: actor.id,
        userName: actor.name,
        role: actor.role,
        officeName: actor.officeName,
        action: 'EDIT',
        affectedRecord: target.trackingNumber,
        summary: `Revised and resubmitted ${target.trackingNumber} to ${returnOffice.officeName}`,
        details: {
          title: nextTitle,
          fileName: nextFileName,
          fileReplaced: Boolean(uploadedFile),
          notes: revisionNotes || 'None',
        },
      });

      res.json({ document: updatedDoc, state: await buildBootstrapPayload() });
    } catch (err) {
      console.error('Resubmit error:', err);
      res.status(500).json({ error: 'Failed to resubmit document.' });
    }
  }
);

app.get('/api/files/:storedName', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const safeName = path.basename(String(req.params.storedName));
    const downloadAs =
      typeof req.query.name === 'string' && req.query.name.trim()
        ? req.query.name.trim()
        : safeName;
    const safeDownloadAs = downloadAs.replace(/"/g, '');
    const disposition = req.query.inline === '1' ? 'inline' : 'attachment';

    const dbFile = await getStoredFile(safeName);
    if (dbFile) {
      res.setHeader('Content-Type', dbFile.mimeType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `${disposition}; filename="${safeDownloadAs}"`);
      res.send(dbFile.content);
      return;
    }

    // Legacy local disk fallback (non-Vercel local development only)
    if (!process.env.VERCEL) {
      const legacyPath = path.join(process.cwd(), 'server', 'uploads', safeName);
      if (fs.existsSync(legacyPath)) {
        if (disposition === 'inline') {
          res.setHeader('Content-Disposition', `inline; filename="${safeDownloadAs}"`);
          res.sendFile(legacyPath);
          return;
        }
        res.download(legacyPath, safeDownloadAs);
        return;
      }
    }

    res.status(404).json({ error: 'Stored file not found.' });
  } catch (err) {
    console.error('File download error:', err);
    res.status(500).json({ error: 'Unable to retrieve stored file.' });
  }
});

// ---------- ADMIN ENDPOINTS ----------

app.delete('/api/admin/documents/:id', requireAdmin, async (req: AuthedRequest, res) => {
  try {
    const actor = req.user!;
    const docId = String(req.params.id);
    const deleted = await deleteDocumentFromDb(docId);
    if (!deleted) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: 'EDIT',
      affectedRecord: deleted.trackingNumber,
      summary: `Administrator removed document record ${deleted.trackingNumber} (${deleted.title})`,
      details: { documentId: deleted.id, title: deleted.title },
    });

    res.json({ deleted, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error('Delete document error:', err);
    res.status(500).json({ error: 'Failed to delete document.' });
  }
});

app.post('/api/admin/users', requireAdmin, async (req: AuthedRequest, res) => {
  const actor = req.user!;
  const { name, email, password, role, officeId, roleTitle, newOfficeName, newOfficeCode } =
    req.body as {
      name?: string;
      email?: string;
      password?: string;
      role?: UserRole;
      officeId?: string;
      roleTitle?: string;
      newOfficeName?: string;
      newOfficeCode?: string;
    };

  if (!name?.trim() || !email?.trim() || !password || password.length < 6) {
    res.status(400).json({ error: 'Name, valid email, and password (min 6 chars) are required.' });
    return;
  }

  if (await getUserRowByEmail(email)) {
    res.status(409).json({ error: 'Email address is already registered.' });
    return;
  }

  let office;
  try {
    office = await resolveOrCreateOffice({
      officeId,
      newOfficeName,
      newOfficeCode,
    });
  } catch (officeErr) {
    res.status(400).json({
      error:
        officeErr instanceof Error
          ? officeErr.message
          : 'Please select an office or provide a new office name and code.',
    });
    return;
  }

  const created = await createUserAccount({
    name,
    email,
    password,
    authProvider: 'local',
    role: role || 'regular',
    officeId: office.id,
    officeName: office.name,
    roleTitle: roleTitle || 'Campus Personnel',
  });

  await appendAuditLog({
    userId: actor.id,
    userName: actor.name,
    role: actor.role,
    officeName: actor.officeName,
    action: 'REGISTER',
    affectedRecord: created.email,
    summary: `Administrator created ${created.role} account for ${created.name}`,
    details: {
      createdEmail: created.email,
      assignedRole: created.role,
      office: created.officeName,
    },
  });

  res.status(201).json({ user: created, state: await buildBootstrapPayload() });
});

app.patch('/api/admin/users/:id/toggle', requireAdmin, async (req: AuthedRequest, res) => {
  const actor = req.user!;
  const targetId = String(req.params.id);
  if (targetId === actor.id) {
    res.status(400).json({ error: 'You cannot deactivate your own active administrator account.' });
    return;
  }
  const updated = await toggleUserActiveInDb(targetId);
  if (!updated) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  await appendAuditLog({
    userId: actor.id,
    userName: actor.name,
    role: actor.role,
    officeName: actor.officeName,
    action: 'EDIT',
    affectedRecord: updated.email,
    summary: `${updated.active ? 'Activated' : 'Deactivated'} account for ${updated.name}`,
    details: {
      userName: updated.name,
      role: updated.role,
      office: updated.officeName,
      newStatus: updated.active ? 'Active' : 'Inactive',
    },
  });

  res.json({ user: updated, state: await buildBootstrapPayload() });
});

app.patch('/api/admin/users/:id', requireAdmin, async (req: AuthedRequest, res) => {
  try {
    const actor = req.user!;
    const targetId = String(req.params.id);
    const { name, email, role, officeId, roleTitle, password } = req.body as {
      name?: string;
      email?: string;
      role?: UserRole;
      officeId?: string;
      roleTitle?: string;
      password?: string;
    };

    const existing = await getUserRowById(targetId);
    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (email?.trim() && email.trim().toLowerCase() !== existing.email.toLowerCase()) {
      const conflict = await getUserRowByEmail(email);
      if (conflict && conflict.id !== targetId) {
        res.status(409).json({ error: 'Another account already uses this email address.' });
        return;
      }
    }

    if (password && password.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters long.' });
      return;
    }

    if (targetId === actor.id && role && role !== 'admin') {
      res.status(400).json({ error: 'You cannot demote your own active administrator account.' });
      return;
    }

    let nextOfficeId = existing.office_id;
    let nextOfficeName = existing.office_name;
    if (officeId && officeId !== existing.office_id) {
      const dbOffices = await getAllOffices();
      const foundOffice = dbOffices.find((o) => o.id === officeId);
      if (!foundOffice) {
        res.status(400).json({ error: 'Selected office was not found.' });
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
      password: password || undefined,
    });

    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: 'EDIT',
      affectedRecord: updated.email,
      summary: `Updated account details for ${updated.name} (${updated.role})`,
      details: {
        name: updated.name,
        email: updated.email,
        role: updated.role,
        office: updated.officeName,
        passwordReset: Boolean(password),
      },
    });

    res.json({ user: updated, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error('Update user error:', err);
    res.status(500).json({ error: 'Failed to update user.' });
  }
});

app.delete('/api/admin/users/:id', requireAdmin, async (req: AuthedRequest, res) => {
  try {
    const actor = req.user!;
    const targetId = String(req.params.id);
    if (targetId === actor.id) {
      res.status(400).json({ error: 'You cannot delete your own active administrator account.' });
      return;
    }
    const deleted = await deleteUserFromDb(targetId);
    if (!deleted) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: 'EDIT',
      affectedRecord: deleted.email,
      summary: `Deleted user account ${deleted.name} (${deleted.email})`,
      details: { deletedUserId: deleted.id, role: deleted.role, office: deleted.officeName },
    });

    res.json({ deleted, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error('Delete user error:', err);
    res.status(500).json({ error: 'Failed to delete user.' });
  }
});

app.put('/api/admin/duplicate-rules', requireAdmin, async (req: AuthedRequest, res) => {
  const actor = req.user!;
  const next = {
    exactFileEnabled: Boolean(req.body.exactFileEnabled),
    sameContentEnabled: Boolean(req.body.sameContentEnabled),
    nearDuplicateEnabled: Boolean(req.body.nearDuplicateEnabled),
    similarityThreshold: Math.min(95, Math.max(50, Number(req.body.similarityThreshold || 75))),
    privacySafeConfidentialMode: Boolean(req.body.privacySafeConfidentialMode),
    updatedAt: new Date().toISOString(),
    updatedBy: actor.name,
  };
  await setSetting('duplicate_rules', next);

  await appendAuditLog({
    userId: actor.id,
    userName: actor.name,
    role: actor.role,
    officeName: actor.officeName,
    action: 'SETTINGS_UPDATE',
    affectedRecord: 'Duplicate Detection Rules',
    summary: `Updated duplicate detection threshold to ${next.similarityThreshold}%`,
    details: {
      exactFileEnabled: next.exactFileEnabled,
      sameContentEnabled: next.sameContentEnabled,
      nearDuplicateEnabled: next.nearDuplicateEnabled,
      similarityThreshold: `${next.similarityThreshold}%`,
      privacySafeConfidentialMode: next.privacySafeConfidentialMode,
    },
  });

  res.json({ state: await buildBootstrapPayload() });
});

app.put('/api/admin/notification-rules', requireAdmin, async (req: AuthedRequest, res) => {
  const actor = req.user!;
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
    updatedAt: new Date().toISOString(),
    updatedBy: actor.name,
  };
  await setSetting('notification_rules', next);

  await appendAuditLog({
    userId: actor.id,
    userName: actor.name,
    role: actor.role,
    officeName: actor.officeName,
    action: 'SETTINGS_UPDATE',
    affectedRecord: 'Notification & Escalation Rules',
    summary: `Updated reminder intervals (${next.initialReminderHours}h initial / ${next.repeatReminderHours}h repeat)`,
    details: {
      initialReminderHours: next.initialReminderHours,
      repeatReminderHours: next.repeatReminderHours,
      escalationThresholdHours: next.escalationThresholdHours,
      emailEnabled: next.emailEnabled,
      inAppEnabled: next.inAppEnabled,
    },
  });

  res.json({ state: await buildBootstrapPayload() });
});

app.post('/api/admin/offices', requireAdmin, async (req: AuthedRequest, res) => {
  try {
    const actor = req.user!;
    const { code, name, officeGroup, building, headName } = req.body as {
      code?: string;
      name?: string;
      officeGroup?: string;
      building?: string;
      headName?: string;
    };

    if (!code?.trim() || !name?.trim()) {
      res.status(400).json({ error: 'Office code and office name are required.' });
      return;
    }

    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!cleanCode) {
      res.status(400).json({ error: 'Office code must contain letters or numbers.' });
      return;
    }

    if (await getOfficeByCode(cleanCode)) {
      res.status(409).json({ error: `An office with code "${cleanCode}" already exists.` });
      return;
    }

    const office = await createOffice({
      code: cleanCode,
      name: name.trim(),
      officeGroup: officeGroup?.trim() || '',
      building: building?.trim() || '',
      headName: headName?.trim() || '',
    });

    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: 'SETTINGS_UPDATE',
      affectedRecord: `Office ${office.code}`,
      summary: `Added office "${office.name}" (${office.code})`,
      details: {
        officeId: office.id,
        code: office.code,
        name: office.name,
        building: office.building,
        headName: office.headName,
      },
    });

    res.status(201).json({ office, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error('Create office error:', err);
    res.status(500).json({ error: 'Failed to create office.' });
  }
});

app.patch('/api/admin/offices/:id', requireAdmin, async (req: AuthedRequest, res) => {
  try {
    const actor = req.user!;
    const officeId = String(req.params.id);
    const { code, name, officeGroup, building, headName } = req.body as {
      code?: string;
      name?: string;
      officeGroup?: string;
      building?: string;
      headName?: string;
    };

    if (!code?.trim() || !name?.trim()) {
      res.status(400).json({ error: 'Office code and office name are required.' });
      return;
    }

    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const conflict = await getOfficeByCode(cleanCode);
    if (conflict && conflict.id !== officeId) {
      res.status(409).json({ error: `An office with code "${cleanCode}" already exists.` });
      return;
    }

    const updated = await updateOfficeInDb(officeId, {
      code: cleanCode,
      name: name.trim(),
      officeGroup: officeGroup?.trim() || '',
      building: building?.trim() || '',
      headName: headName?.trim() || '',
    });

    if (!updated) {
      res.status(404).json({ error: 'Office not found.' });
      return;
    }

    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: 'SETTINGS_UPDATE',
      affectedRecord: `Office ${updated.code}`,
      summary: `Updated office "${updated.name}" (${updated.code})`,
      details: {
        officeId: updated.id,
        code: updated.code,
        name: updated.name,
        building: updated.building,
        headName: updated.headName,
      },
    });

    res.json({ office: updated, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error('Update office error:', err);
    res.status(500).json({ error: 'Failed to update office.' });
  }
});

app.delete('/api/admin/offices/:id', requireAdmin, async (req: AuthedRequest, res) => {
  try {
    const actor = req.user!;
    const officeId = String(req.params.id);
    const assignedUsers = await countUsersInOffice(officeId);
    if (assignedUsers > 0) {
      res.status(400).json({
        error: `Cannot delete this office while ${assignedUsers} user account(s) are assigned to it.`,
      });
      return;
    }

    const deleted = await deleteOffice(officeId);
    if (!deleted) {
      res.status(404).json({ error: 'Office not found.' });
      return;
    }

    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: 'SETTINGS_UPDATE',
      affectedRecord: `Office ${deleted.code}`,
      summary: `Deleted office "${deleted.name}" (${deleted.code})`,
      details: { officeId: deleted.id, code: deleted.code, name: deleted.name },
    });

    res.json({ deleted, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error('Delete office error:', err);
    res.status(500).json({ error: 'Failed to delete office.' });
  }
});

app.post('/api/admin/templates', requireAdmin, async (req: AuthedRequest, res) => {
  try {
    const actor = req.user!;
    const { name, documentType, description, estimatedDays, stages } = req.body as {
      name?: string;
      documentType?: string;
      description?: string;
      estimatedDays?: string;
      stages?: {
        officeId: string;
        stageLabel: string;
        slaHours?: number;
        approverRole?: string;
      }[];
    };

    if (!name?.trim() || !documentType?.trim() || !Array.isArray(stages) || stages.length === 0) {
      res.status(400).json({
        error: 'Template name, document type, and at least one office stage are required.',
      });
      return;
    }

    const dbOffices = await getAllOffices();
    const resolvedStages = stages
      .map((st) => {
        const off = dbOffices.find((o) => o.id === st.officeId);
        if (!off) return null;
        return {
          officeId: off.id,
          officeName: off.name,
          stageLabel: st.stageLabel?.trim() || 'Review & Endorsement',
          slaHours: Math.max(1, Number(st.slaHours || 24)),
          approverRole: st.approverRole?.trim() || 'Office Reviewing Officer',
        };
      })
      .filter((s): s is NonNullable<typeof s> => Boolean(s));

    if (resolvedStages.length === 0) {
      res.status(400).json({ error: 'Please select valid offices for the approval stages.' });
      return;
    }

    const settings = await getSystemSettings();
    const newTemplate: ApprovalPathTemplate = {
      id: `tpl-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      name: name.trim(),
      documentType: documentType.trim(),
      description: description?.trim() || '',
      estimatedDays: estimatedDays?.trim() || '1 - 3 working days',
      stages: resolvedStages,
    };

    const nextTemplates = [...settings.templates, newTemplate];
    await setSetting('approval_templates', nextTemplates);

    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: 'SETTINGS_UPDATE',
      affectedRecord: newTemplate.name,
      summary: `Created approval path template "${newTemplate.name}" (${resolvedStages.length} stages)`,
      details: {
        templateId: newTemplate.id,
        documentType: newTemplate.documentType,
        stageCount: resolvedStages.length,
      },
    });

    res.status(201).json({ template: newTemplate, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error('Create template error:', err);
    res.status(500).json({ error: 'Failed to create approval path template.' });
  }
});

app.delete('/api/admin/templates/:id', requireAdmin, async (req: AuthedRequest, res) => {
  try {
    const actor = req.user!;
    const templateId = String(req.params.id);
    const settings = await getSystemSettings();
    const target = settings.templates.find((t) => t.id === templateId);
    if (!target) {
      res.status(404).json({ error: 'Approval path template not found.' });
      return;
    }

    const nextTemplates = settings.templates.filter((t) => t.id !== templateId);
    await setSetting('approval_templates', nextTemplates);

    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: 'SETTINGS_UPDATE',
      affectedRecord: target.name,
      summary: `Deleted approval path template "${target.name}"`,
      details: { templateId: target.id, documentType: target.documentType },
    });

    res.json({ ok: true, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error('Delete template error:', err);
    res.status(500).json({ error: 'Failed to delete approval path template.' });
  }
});

// ---------- ADMIN FOLDERS & DOCUMENT TYPES ENDPOINTS ----------

app.post('/api/admin/folders', requireAdmin, async (req: AuthedRequest, res) => {
  try {
    const actor = req.user!;
    const { name, labelColor } = req.body as { name?: string; labelColor?: string };
    if (!name?.trim()) {
      res.status(400).json({ error: 'Folder name is required.' });
      return;
    }
    if (await getFolderByName(name)) {
      res.status(409).json({ error: `A folder named "${name.trim()}" already exists.` });
      return;
    }
    const folder = await createFolder({
      name: name.trim(),
      labelColor: labelColor || 'blue',
    });
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: 'SETTINGS_UPDATE',
      affectedRecord: `Folder: ${folder.name}`,
      summary: `Created category folder "${folder.name}" (${folder.labelColor})`,
      details: { folderId: folder.id, name: folder.name, labelColor: folder.labelColor },
    });
    res.status(201).json({ folder, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error('Create folder error:', err);
    res.status(500).json({ error: 'Failed to create folder.' });
  }
});

app.patch('/api/admin/folders/:id', requireAdmin, async (req: AuthedRequest, res) => {
  try {
    const actor = req.user!;
    const folderId = String(req.params.id);
    const { name, labelColor } = req.body as { name?: string; labelColor?: string };
    if (!name?.trim()) {
      res.status(400).json({ error: 'Folder name is required.' });
      return;
    }
    const conflict = await getFolderByName(name);
    if (conflict && conflict.id !== folderId) {
      res.status(409).json({ error: `A folder named "${name.trim()}" already exists.` });
      return;
    }
    const updated = await updateFolderInDb(folderId, {
      name: name.trim(),
      labelColor: labelColor || 'blue',
    });
    if (!updated) {
      res.status(404).json({ error: 'Folder not found.' });
      return;
    }
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: 'SETTINGS_UPDATE',
      affectedRecord: `Folder: ${updated.name}`,
      summary: `Updated folder "${updated.name}" (${updated.labelColor})`,
      details: { folderId: updated.id, name: updated.name, labelColor: updated.labelColor },
    });
    res.json({ folder: updated, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error('Update folder error:', err);
    res.status(500).json({ error: 'Failed to update folder.' });
  }
});

app.delete('/api/admin/folders/:id', requireAdmin, async (req: AuthedRequest, res) => {
  try {
    const actor = req.user!;
    const folderId = String(req.params.id);
    const linkedTypes = await countDocumentTypesInFolder(folderId);
    if (linkedTypes > 0) {
      res.status(400).json({
        error: `Cannot delete this folder while ${linkedTypes} document type(s) are linked to it. Reassign or delete those document types first.`,
      });
      return;
    }
    const deleted = await deleteFolder(folderId);
    if (!deleted) {
      res.status(404).json({ error: 'Folder not found.' });
      return;
    }
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: 'SETTINGS_UPDATE',
      affectedRecord: `Folder: ${deleted.name}`,
      summary: `Deleted category folder "${deleted.name}"`,
      details: { folderId: deleted.id, name: deleted.name },
    });
    res.json({ deleted, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error('Delete folder error:', err);
    res.status(500).json({ error: 'Failed to delete folder.' });
  }
});

app.post('/api/admin/document-types', requireAdmin, async (req: AuthedRequest, res) => {
  try {
    const actor = req.user!;
    const { name, folderId } = req.body as { name?: string; folderId?: string };
    if (!name?.trim() || !folderId?.trim()) {
      res.status(400).json({ error: 'Document type name and linked folder are required.' });
      return;
    }
    const folder = await getFolderById(folderId.trim());
    if (!folder) {
      res.status(400).json({ error: 'Selected folder does not exist.' });
      return;
    }
    if (await getDocumentTypeByName(name)) {
      res.status(409).json({ error: `Document type "${name.trim()}" already exists.` });
      return;
    }
    const documentType = await createDocumentType({
      name: name.trim(),
      folderId: folder.id,
    });
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: 'SETTINGS_UPDATE',
      affectedRecord: `Doc Type: ${documentType.name}`,
      summary: `Created document type "${documentType.name}" linked to folder "${folder.name}"`,
      details: {
        documentTypeId: documentType.id,
        name: documentType.name,
        folderId: folder.id,
        folderName: folder.name,
      },
    });
    res.status(201).json({ documentType, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error('Create document type error:', err);
    res.status(500).json({ error: 'Failed to create document type.' });
  }
});

app.patch('/api/admin/document-types/:id', requireAdmin, async (req: AuthedRequest, res) => {
  try {
    const actor = req.user!;
    const typeId = String(req.params.id);
    const { name, folderId } = req.body as { name?: string; folderId?: string };
    if (!name?.trim() || !folderId?.trim()) {
      res.status(400).json({ error: 'Document type name and linked folder are required.' });
      return;
    }
    const folder = await getFolderById(folderId.trim());
    if (!folder) {
      res.status(400).json({ error: 'Selected folder does not exist.' });
      return;
    }
    const conflict = await getDocumentTypeByName(name);
    if (conflict && conflict.id !== typeId) {
      res.status(409).json({ error: `Document type "${name.trim()}" already exists.` });
      return;
    }
    const updated = await updateDocumentTypeInDb(typeId, {
      name: name.trim(),
      folderId: folder.id,
    });
    if (!updated) {
      res.status(404).json({ error: 'Document type not found.' });
      return;
    }
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: 'SETTINGS_UPDATE',
      affectedRecord: `Doc Type: ${updated.name}`,
      summary: `Updated document type "${updated.name}" → folder "${folder.name}"`,
      details: {
        documentTypeId: updated.id,
        name: updated.name,
        folderId: folder.id,
        folderName: folder.name,
      },
    });
    res.json({ documentType: updated, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error('Update document type error:', err);
    res.status(500).json({ error: 'Failed to update document type.' });
  }
});

app.delete('/api/admin/document-types/:id', requireAdmin, async (req: AuthedRequest, res) => {
  try {
    const actor = req.user!;
    const typeId = String(req.params.id);
    const deleted = await deleteDocumentType(typeId);
    if (!deleted) {
      res.status(404).json({ error: 'Document type not found.' });
      return;
    }
    await appendAuditLog({
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      officeName: actor.officeName,
      action: 'SETTINGS_UPDATE',
      affectedRecord: `Doc Type: ${deleted.name}`,
      summary: `Deleted document type "${deleted.name}"`,
      details: { documentTypeId: deleted.id, name: deleted.name, folderName: deleted.folderName },
    });
    res.json({ deleted, state: await buildBootstrapPayload() });
  } catch (err) {
    console.error('Delete document type error:', err);
    res.status(500).json({ error: 'Failed to delete document type.' });
  }
});

// Serve production Vite build when running standalone Node server (Vercel serves dist/ automatically)
if (!process.env.VERCEL) {
  const distDir = path.resolve(process.cwd(), 'dist');
  if (process.env.NODE_ENV === 'production' && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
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
      console.error('\n[PostgreSQL Connection Failed]');
      console.error(
        `Could not connect to PostgreSQL at ${dbInfo.host}:${dbInfo.port}/${dbInfo.database}.`
      );
      console.error(
        'Set DATABASE_URL in .env (e.g. DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/doctrack) and restart.'
      );
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    }
  }

  void startServer();
}

export default app;
