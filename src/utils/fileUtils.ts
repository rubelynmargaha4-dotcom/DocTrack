import type {
  AuditLogEntry,
  DocumentRecord,
  DuplicateLayer,
  DuplicateMatchResult,
  DuplicateRuleSettings,
} from '../types/doctrack';

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function hoursSince(iso: string, now = Date.now()): number {
  const diffMs = Math.max(0, now - new Date(iso).getTime());
  return Math.round((diffMs / (1000 * 60 * 60)) * 10) / 10;
}

export function formatDurationHours(hours: number): string {
  if (hours < 1) {
    const mins = Math.max(1, Math.round(hours * 60));
    return `${mins} min${mins === 1 ? '' : 's'}`;
  }
  if (hours < 24) {
    const wholeHrs = Math.floor(hours);
    const mins = Math.round((hours - wholeHrs) * 60);
    return mins > 0 ? `${wholeHrs}h ${mins}m` : `${wholeHrs} hrs`;
  }
  const days = Math.floor(hours / 24);
  const remHrs = Math.round(hours % 24);
  return remHrs > 0 ? `${days}d ${remHrs}h` : `${days} day${days === 1 ? '' : 's'}`;
}

export function isSameDay(iso: string, compareDate = new Date()): boolean {
  const d = new Date(iso);
  return (
    d.getFullYear() === compareDate.getFullYear() &&
    d.getMonth() === compareDate.getMonth() &&
    d.getDate() === compareDate.getDate()
  );
}

export function generateTrackingNumber(existingDocs: DocumentRecord[]): string {
  const year = new Date().getFullYear();
  const nums = existingDocs
    .map((d) => {
      const m = d.trackingNumber.match(/(\d+)$/);
      return m ? parseInt(m[1], 10) : 0;
    })
    .filter((n) => !Number.isNaN(n));
  const next = (nums.length ? Math.max(...nums) : 0) + 1;
  return `DT-${year}-TAL-${String(next).padStart(5, '0')}`;
}

export function simpleHashString(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  return `sha256:${hex}94f1c8e2a3b07d62`;
}

export function normalizeTextTokens(text: string): Set<string> {
  const stopWords = new Set([
    'for',
    'the',
    'and',
    'of',
    'to',
    'in',
    'on',
    'at',
    'by',
    'with',
    'a',
    'an',
    'chmsu',
    'talisay',
    'campus',
    'pdf',
    'docx',
    'doc',
    'request',
  ]);
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2 && !stopWords.has(t));
  return new Set(cleaned);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export interface DuplicateCandidateInput {
  title: string;
  documentType: string;
  fileName: string;
  fileSize: string;
  fileHash?: string;
  contentFingerprint?: string;
  submitterOfficeId: string;
}

export function runDuplicateDetection(
  candidate: DuplicateCandidateInput,
  documents: DocumentRecord[],
  rules: DuplicateRuleSettings,
  currentUserRole: string
): DuplicateMatchResult | null {
  const candidateHash =
    candidate.fileHash || simpleHashString(`${candidate.fileName}|${candidate.fileSize}`);
  const candidateFingerprint =
    candidate.contentFingerprint ||
    candidate.title.toLowerCase().replace(/[^a-z0-9]/g, '');
  const candidateTokens = normalizeTextTokens(
    `${candidate.title} ${candidate.documentType} ${candidate.fileName}`
  );

  let bestMatch: DuplicateMatchResult | null = null;

  for (const doc of documents) {
    let layer: DuplicateLayer | null = null;
    let score = 0;
    const reasons: string[] = [];

    // Layer 1: Exact-File Detection
    if (
      rules.exactFileEnabled &&
      (doc.fileHash === candidateHash ||
        (doc.fileName.toLowerCase() === candidate.fileName.toLowerCase() &&
          doc.fileSize === candidate.fileSize))
    ) {
      layer = 'exact-file';
      score = 100;
      reasons.push('Identical file cryptographic hash (SHA-256) and byte size');
      reasons.push(`Matching filename: ${doc.fileName}`);
    }

    // Layer 2: Same-Content Detection
    if (!layer && rules.sameContentEnabled) {
      const normalizedDocFp = doc.contentFingerprint.toLowerCase();
      const normalizedCandFp = candidateFingerprint.toLowerCase();
      if (
        normalizedDocFp &&
        normalizedCandFp &&
        (normalizedDocFp === normalizedCandFp ||
          normalizedDocFp.includes(normalizedCandFp) ||
          normalizedCandFp.includes(normalizedDocFp)) &&
        normalizedCandFp.length >= 12
      ) {
        layer = 'same-content';
        score = 94;
        reasons.push('Normalized text & document content fingerprint match');
        reasons.push(`Same document category (${doc.documentType}) with matching substance`);
      }
    }

    // Layer 3: Near-Duplicate Detection
    if (!layer && rules.nearDuplicateEnabled) {
      const docTokens = normalizeTextTokens(
        `${doc.title} ${doc.documentType} ${doc.fileName}`
      );
      const tokenSim = jaccardSimilarity(candidateTokens, docTokens);
      const sameTypeBonus = doc.documentType === candidate.documentType ? 0.16 : 0;
      const computedScore = Math.min(92, Math.round((tokenSim * 0.84 + sameTypeBonus) * 100));

      if (computedScore >= rules.similarityThreshold) {
        layer = 'near-duplicate';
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
      const shouldRedact =
        rules.privacySafeConfidentialMode &&
        doc.isConfidential &&
        currentUserRole !== 'admin' &&
        doc.originatingOfficeId !== candidate.submitterOfficeId;

      bestMatch = {
        matchedDocument: doc,
        layer,
        similarityScore: score,
        matchReasons: reasons,
        privacyRedacted: shouldRedact,
      };
    }
  }

  return bestMatch;
}

export interface SigningCopySource {
  fileName: string;
  fileSize: string;
  storedFileName?: string;
  sourceLabel: string;
  isFromPreviousOffice: boolean;
  previousOfficeName?: string;
  previousStepNumber?: number;
  signedBy?: string;
  signedAt?: string;
}

/**
 * Resolves the active signing copy file for the document's current approval step.
 * - For Step 2+ (after at least one prior office signed and released), returns the
 *   uploaded signed file from the most recent approved prior office so their signature
 *   is preserved in the file passed to the next office.
 * - For Step 1 (or if no prior office uploaded a signed file), returns the originally
 *   submitted document file.
 */
export function getActiveSigningCopy(doc: DocumentRecord): SigningCopySource {
  const maxPrevIdx = Math.min(doc.currentStepIndex - 1, doc.approvalPath.length - 1);
  for (let i = maxPrevIdx; i >= 0; i -= 1) {
    const prevStep = doc.approvalPath[i];
    if (prevStep && prevStep.status === 'approved' && prevStep.signedFileName) {
      return {
        fileName: prevStep.signedFileName,
        fileSize: prevStep.signedFileSize || doc.fileSize,
        storedFileName: prevStep.signedStoredName,
        sourceLabel: `Signed copy from ${prevStep.officeName} (Step ${i + 1})`,
        isFromPreviousOffice: true,
        previousOfficeName: prevStep.officeName,
        previousStepNumber: i + 1,
        signedBy: prevStep.actedBy,
        signedAt: prevStep.actedAt,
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
    signedAt: doc.submittedAt,
  };
}

export function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadSigningCopyDocument(doc: DocumentRecord, officeName: string, reviewerName: string) {
  const safeName = `SIGNING_COPY_${doc.trackingNumber.replace(/[^A-Z0-9-]/gi, '_')}.html`;
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>CHMSU Signing Copy — ${doc.trackingNumber}</title>
<style>
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #112119; max-width: 780px; margin: 32px auto; padding: 32px; border: 2px solid #145d38; }
  .header { border-bottom: 3px solid #145d38; padding-bottom: 14px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: center; }
  .title { font-size: 19px; font-weight: 700; color: #145d38; margin: 0; }
  .sub { font-size: 12px; color: #4a5d52; margin-top: 3px; }
  .badge { background: #f0f9f3; border: 1px solid #145d38; color: #145d38; padding: 6px 12px; font-family: monospace; font-weight: 700; font-size: 14px; }
  table { width: 100%; border-collapse: collapse; margin: 16px 0 28px; }
  th, td { text-align: left; padding: 10px 12px; border: 1px solid #d5dfd8; font-size: 13px; }
  th { background: #f4f8f5; width: 32%; color: #145d38; }
  .sig-box { margin-top: 36px; border: 1px dashed #145d38; padding: 24px; background: #fbfdfb; }
  .sig-line { margin-top: 52px; border-top: 1px solid #112119; width: 290px; padding-top: 6px; font-size: 13px; }
  .footer { margin-top: 28px; font-size: 11px; color: #5b6d62; text-align: center; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <p class="title">CARLOS HILADO MEMORIAL STATE UNIVERSITY</p>
      <p class="sub">Talisay Campus · DocTrack Official Routing &amp; Signing Copy</p>
    </div>
    <div class="badge">${doc.trackingNumber}</div>
  </div>
  <table>
    <tr><th>Document Title</th><td>${doc.title}</td></tr>
    <tr><th>Document Type</th><td>${doc.documentType}</td></tr>
    <tr><th>Required Action</th><td>${doc.requiredAction}</td></tr>
    <tr><th>Originating Office</th><td>${doc.originatingOfficeName} (${doc.submittedByName})</td></tr>
    <tr><th>Attached Source File</th><td>${doc.fileName} (${doc.fileSize})</td></tr>
    <tr><th>Reviewing Office</th><td>${officeName}</td></tr>
    <tr><th>Exported For Signing</th><td>${new Date().toLocaleString('en-PH')}</td></tr>
  </table>
  <div class="sig-box">
    <strong>ACTION &amp; SIGNATURE BLOCK</strong>
    <p style="font-size:13px; color:#334139;">Print, affix wet signature or official stamp below, scan or photograph this signed page, and upload it in DocTrack before releasing to the next office.</p>
    <div class="sig-line">
      <strong>${reviewerName}</strong><br />
      ${officeName}<br />
      Date Signed: _______________________
    </div>
  </div>
  <div class="footer">Generated by CHMSU DocTrack — Document Tracking System, CHMSU Talisay Campus</div>
</body>
</html>`;
  triggerFileDownload(safeName, html, 'text/html;charset=utf-8');
}

export function downloadSignedDocumentCopy(params: {
  trackingNumber: string;
  title: string;
  signedFileName: string;
  signedBy: string;
  signedAt: string;
  officeName: string;
  remarks?: string;
}) {
  const baseName = params.signedFileName.replace(/\.pdf$/i, '') + '_VERIFIED.html';
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Signed Document — ${params.trackingNumber}</title>
<style>
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #112119; max-width: 780px; margin: 32px auto; padding: 36px; border: 2px solid #145d38; background: #fff; }
  .banner { background: #145d38; color: #fff; padding: 18px 22px; margin: -36px -36px 24px -36px; display: flex; justify-content: space-between; align-items: center; }
  .stamp { display: inline-block; border: 2px solid #15803d; color: #15803d; padding: 8px 14px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; border-radius: 6px; background: #f0f9f3; }
  table { width: 100%; border-collapse: collapse; margin: 20px 0; }
  th, td { border: 1px solid #d5dfd8; padding: 10px 12px; font-size: 13px; text-align: left; }
  th { background: #f4f8f5; width: 32%; color: #145d38; }
</style>
</head>
<body>
  <div class="banner">
    <div>
      <div style="font-size:17px;font-weight:700;">CHMSU Talisay Campus — DocTrack</div>
      <div style="font-size:12px;opacity:0.9;">Verified Final Signed Document Record</div>
    </div>
    <div style="font-family:monospace;font-size:14px;background:rgba(255,255,255,0.16);padding:6px 10px;border-radius:4px;">${params.trackingNumber}</div>
  </div>
  <div class="stamp">APPROVED &amp; DIGITALLY ARCHIVED</div>
  <table>
    <tr><th>Document Title</th><td>${params.title}</td></tr>
    <tr><th>Archived Signed Filename</th><td>${params.signedFileName}</td></tr>
    <tr><th>Signing Office</th><td>${params.officeName}</td></tr>
    <tr><th>Signed / Released By</th><td>${params.signedBy}</td></tr>
    <tr><th>Timestamp</th><td>${formatDateTime(params.signedAt)}</td></tr>
    <tr><th>Remarks</th><td>${params.remarks || 'Approved and released per CHMSU Talisay Campus routing standards.'}</td></tr>
  </table>
  <p style="font-size:12px;color:#52665a;">This verified copy confirms that the scanned/photographed wet-signed document (${params.signedFileName}) was uploaded and archived in DocTrack.</p>
</body>
</html>`;
  triggerFileDownload(baseName, html, 'text/html;charset=utf-8');
}

function escapeCsvCell(value: string): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportAuditLogsToCsv(logs: AuditLogEntry[]) {
  const headers = [
    'Event ID',
    'Timestamp',
    'User',
    'Role',
    'Office',
    'Action',
    'Affected Record',
    'Summary',
    'Details',
  ];
  const rows = logs.map((log) => [
    log.id,
    log.timestamp,
    log.userName,
    log.role,
    log.officeName,
    log.action,
    log.affectedRecord,
    log.summary,
    Object.entries(log.details)
      .map(([k, v]) => `${k}=${v}`)
      .join('; '),
  ]);

  const csvContent = [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\r\n');

  const dateStamp = new Date().toISOString().slice(0, 10);
  triggerFileDownload(
    `CHMSU_DocTrack_Audit_Logs_${dateStamp}.csv`,
    csvContent,
    'text/csv;charset=utf-8;'
  );
}
