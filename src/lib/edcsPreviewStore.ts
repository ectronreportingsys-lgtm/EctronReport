import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import {
  EDCSAttachment,
  EDCSAuditEvent,
  EDCSDocument,
  EDCSDocumentVersion,
  EDCSResourcesMap,
  computeValidityStatus,
  formatFileSize,
  getMuscatTodayISO,
} from '@/lib/edcsTypes';

const SEED_FILE = path.join(process.cwd(), 'src', 'data', 'edcs-sample-documents.json');
const PREVIEW_DIR = path.join(process.cwd(), 'scratch');
const PREVIEW_DB_FILE = path.join(PREVIEW_DIR, 'edcs-preview-db.json');
const PREVIEW_UPLOADS_DIR = path.join(PREVIEW_DIR, 'edcs-uploads');

export interface PreviewBatchRecord {
  id: string;
  idempotencyKey: string;
  sourceFilename: string;
  zipFilename?: string | null;
  importedCount: number;
  importedByName: string;
  createdAt: string;
  documentIds: string[];
}

export interface PreviewStoreState {
  documents: EDCSDocument[];
  importBatches: PreviewBatchRecord[];
  resources: EDCSResourcesMap;
}

export function createEmptyResourcesMap(): EDCSResourcesMap {
  return {
    companies: [],
    documentTypes: [],
    issuedBy: [],
    subjects: [],
    remarks: [],
  };
}

function normalizeResourcesMap(raw: unknown): EDCSResourcesMap {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<EDCSResourcesMap>;
  const cleanList = (arr: unknown): string[] =>
    Array.isArray(arr)
      ? Array.from(new Set(arr.map((v) => String(v ?? '').trim()).filter(Boolean)))
      : [];

  return {
    companies: cleanList(obj.companies),
    documentTypes: cleanList(obj.documentTypes),
    issuedBy: cleanList(obj.issuedBy),
    subjects: cleanList(obj.subjects),
    remarks: cleanList(obj.remarks),
  };
}

function hydrateDocument(raw: Record<string, unknown>, todayISO: string): EDCSDocument {
  const r = raw as Partial<EDCSDocument> & {
    expiryDate?: string | null;
    referenceNo?: string;
    department?: string;
    name?: string;
    notes?: string;
    responsiblePerson?: string;
    currentVersion?: string;
    versions?: Array<Record<string, unknown>>;
    events?: EDCSAuditEvent[];
  };
  const docId = String(r.id || crypto.randomUUID());
  const validUntil = r.validUntil ?? r.expiryDate ?? null;
  const { status, daysUntilExpiry } = computeValidityStatus(validUntil, todayISO);

  const rawVersions = Array.isArray(r.versions) ? r.versions : [];
  const versions: EDCSDocumentVersion[] = rawVersions.map((verRaw, idx) => {
    const v = verRaw as Partial<EDCSDocumentVersion> & {
      version?: string;
      uploadedAt?: string;
      uploadedBy?: string;
      fileName?: string;
      fileSize?: string;
      fileType?: string;
    };
    const verId = String(v.id || crypto.randomUUID());
    return {
      id: verId,
      documentId: docId,
      versionNumber:
        typeof v.versionNumber === 'number'
          ? v.versionNumber
          : Math.max(1, rawVersions.length - idx),
      versionLabel:
        v.versionLabel || v.version || `v${Math.max(1, rawVersions.length - idx)}`,
      isCurrent: typeof v.isCurrent === 'boolean' ? v.isCurrent : idx === 0,
      revision:
        v.revision !== undefined && v.revision !== null
          ? Number(v.revision)
          : r.revision ?? null,
      reference: v.reference ?? r.reference ?? r.referenceNo ?? '',
      issuedBy: v.issuedBy ?? r.issuedBy ?? r.department ?? '',
      subject: v.subject ?? r.subject ?? r.name ?? '',
      availability: v.availability ?? r.availability ?? 'Available',
      issueDate: v.issueDate ?? r.issueDate ?? null,
      validUntil: v.validUntil !== undefined ? v.validUntil : validUntil,
      sourceLastUpdated: v.sourceLastUpdated ?? r.sourceLastUpdated ?? null,
      remarks: v.remarks ?? r.remarks ?? v.notes ?? '',
      notes: v.notes,
      sourceType: v.sourceType || 'USER_CREATE',
      createdAt: v.createdAt || v.uploadedAt || r.createdAt || new Date().toISOString(),
      createdByName: v.createdByName !== undefined ? v.createdByName : v.uploadedBy || null,
      attachments: Array.isArray(v.attachments)
        ? v.attachments
        : v.fileName
          ? [
              {
                id: `${docId}-att-${idx}`,
                documentId: docId,
                versionId: verId,
                fileName: v.fileName,
                fileSizeBytes: 0,
                fileSizeLabel: v.fileSize || '1.5 MB',
                mimeType: v.fileType || 'application/pdf',
                uploadedAt: v.uploadedAt || r.createdAt || new Date().toISOString(),
                uploadedByName: v.uploadedBy || null,
              },
            ]
          : [],
    };
  });

  const events: EDCSAuditEvent[] = Array.isArray(r.events) ? r.events : [];

  return {
    id: docId,
    classificationCode: r.classificationCode || docId,
    company: r.company || 'ECTRON Factory (Sample)',
    documentType: r.documentType || 'Factory Permit',
    availability: r.availability || 'Available',
    reference: r.reference ?? r.referenceNo ?? '',
    issuedBy: r.issuedBy || r.department || '',
    subject: r.subject ?? r.name ?? '',
    revision: r.revision !== undefined ? r.revision : null,
    issueDate: r.issueDate || null,
    validUntil,
    sourceLastUpdated: r.sourceLastUpdated || null,
    remarks: r.remarks ?? r.notes ?? '',
    currentVersionNumber:
      typeof r.currentVersionNumber === 'number'
        ? r.currentVersionNumber
        : versions.length || 1,
    currentVersionLabel:
      r.currentVersionLabel || r.currentVersion || versions[0]?.versionLabel || 'v1',
    versions,
    events,
    createdAt: r.createdAt || new Date().toISOString(),
    createdById: r.createdById || null,
    createdByName: r.createdByName || r.responsiblePerson || null,
    updatedAt: r.updatedAt || r.createdAt || new Date().toISOString(),
    updatedById: r.updatedById || null,
    updatedByName: r.updatedByName || r.responsiblePerson || null,
    deletedAt: r.deletedAt || null,
    deletedById: r.deletedById || null,
    deletedByName: r.deletedByName || null,
    deleteReason: r.deleteReason || null,
    importBatchId: r.importBatchId || null,
    status,
    daysUntilExpiry,
  };
}

interface LegacySeedDoc {
  id?: string;
  name?: string;
  referenceNo?: string;
  category?: string;
  department?: string;
  issueDate?: string;
  expiryDate?: string;
  isPermanent?: boolean;
  responsiblePerson?: string;
  currentVersion?: string;
  fileName?: string;
  fileSize?: string;
  fileType?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
  versions?: Array<{
    version?: string;
    uploadedAt?: string;
    uploadedBy?: string;
    fileName?: string;
    fileSize?: string;
    fileType?: string;
    notes?: string;
  }>;
}

function convertLegacySeedDocument(legacy: LegacySeedDoc, index: number, todayISO: string): EDCSDocument {
  const docId = legacy.id || crypto.randomUUID();
  const classificationCode = `SAMPLE-${String(index + 1).padStart(2, '0')}`;
  const validUntil = legacy.isPermanent ? null : legacy.expiryDate || null;
  const legacyVersions = Array.isArray(legacy.versions) ? legacy.versions : [];

  const versions: EDCSDocumentVersion[] = legacyVersions.map((v, idx) => {
    const versionId = `${docId}-ver-${legacyVersions.length - idx}`;
    const versionNumber = legacyVersions.length - idx;
    const attachment: EDCSAttachment = {
      id: `${versionId}-att-1`,
      documentId: docId,
      versionId,
      fileName: v.fileName || legacy.fileName || `${classificationCode}_v${versionNumber}.pdf`,
      fileSizeBytes: 0,
      fileSizeLabel: v.fileSize || legacy.fileSize || '2.0 MB',
      mimeType: v.fileType || legacy.fileType || 'application/pdf',
      uploadedAt: v.uploadedAt || legacy.createdAt || new Date().toISOString(),
      uploadedByName: v.uploadedBy || legacy.responsiblePerson || null,
    };

    return {
      id: versionId,
      documentId: docId,
      versionNumber,
      versionLabel: v.version || `v${versionNumber}`,
      isCurrent: idx === 0,
      revision: idx === 0 ? 1 : 0,
      reference: legacy.referenceNo || '',
      issuedBy: legacy.department || '',
      subject: legacy.name || '',
      availability: 'Available',
      issueDate: idx === 0 ? legacy.issueDate || null : null,
      validUntil: idx === 0 ? validUntil : null,
      sourceLastUpdated: null,
      remarks: v.notes || legacy.notes || '',
      notes: v.notes || '',
      sourceType: idx === legacyVersions.length - 1 ? 'USER_CREATE' : 'USER_RENEW',
      createdAt: v.uploadedAt || legacy.createdAt || new Date().toISOString(),
      createdByName: v.uploadedBy || legacy.responsiblePerson || null,
      attachments: [attachment],
    };
  });

  const events: EDCSAuditEvent[] = [...versions]
    .reverse()
    .map((ver, idx) => ({
      id: `${docId}-ev-${idx + 1}`,
      documentId: docId,
      versionId: ver.id,
      versionLabel: ver.versionLabel,
      action: idx === 0 ? ('CREATE' as const) : ('RENEW' as const),
      actorType: 'USER' as const,
      performedByName: ver.createdByName || legacy.responsiblePerson || 'Factory Staff',
      createdAt: ver.createdAt,
      notes: ver.notes || ver.remarks,
      snapshot: {
        versionNumber: ver.versionNumber,
        versionLabel: ver.versionLabel,
        revision: ver.revision,
        reference: ver.reference,
        issuedBy: ver.issuedBy,
        subject: ver.subject,
        availability: ver.availability,
        issueDate: ver.issueDate,
        validUntil: ver.validUntil,
        sourceLastUpdated: ver.sourceLastUpdated,
        remarks: ver.remarks,
      },
    }));

  const { status, daysUntilExpiry } = computeValidityStatus(validUntil, todayISO);

  return {
    id: docId,
    classificationCode,
    company: 'ECTRON Sample Data',
    documentType: legacy.category || 'Factory Certificate',
    availability: 'Available',
    reference: legacy.referenceNo || '',
    issuedBy: legacy.department || '',
    subject: legacy.name || '',
    revision: 1,
    issueDate: legacy.issueDate || null,
    validUntil,
    sourceLastUpdated: null,
    remarks: legacy.notes || '',
    currentVersionNumber: versions[0]?.versionNumber || 1,
    currentVersionLabel: versions[0]?.versionLabel || legacy.currentVersion || 'v1',
    versions,
    events,
    createdAt: legacy.createdAt || new Date().toISOString(),
    createdByName: legacy.responsiblePerson || 'Factory Staff',
    updatedAt: legacy.updatedAt || legacy.createdAt || new Date().toISOString(),
    updatedByName: legacy.responsiblePerson || 'Factory Staff',
    deletedAt: null,
    deletedById: null,
    deletedByName: null,
    deleteReason: null,
    status,
    daysUntilExpiry,
  };
}

export async function readPreviewStore(): Promise<PreviewStoreState> {
  const todayISO = getMuscatTodayISO();

  try {
    const raw = await fs.readFile(PREVIEW_DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    const docs = Array.isArray(parsed.documents)
      ? parsed.documents.map((d: Record<string, unknown>) => hydrateDocument(d, todayISO))
      : [];
    const importBatches = Array.isArray(parsed.importBatches) ? parsed.importBatches : [];
    const resources = normalizeResourcesMap(parsed.resources);
    return { documents: docs, importBatches, resources };
  } catch {
    // Initialize from generic seed file without altering the seed file itself
    try {
      const seedRaw = await fs.readFile(SEED_FILE, 'utf-8');
      const seedParsed = JSON.parse(seedRaw);
      const legacyDocs: LegacySeedDoc[] = Array.isArray(seedParsed.documents)
        ? seedParsed.documents
        : [];
      const documents = legacyDocs.map((d, i) =>
        convertLegacySeedDocument(d, i, todayISO)
      );
      return { documents, importBatches: [], resources: createEmptyResourcesMap() };
    } catch (err) {
      console.error('Error initializing EDCS preview store:', err);
      return { documents: [], importBatches: [], resources: createEmptyResourcesMap() };
    }
  }
}

export async function writePreviewStore(state: PreviewStoreState): Promise<void> {
  await fs.mkdir(PREVIEW_DIR, { recursive: true });
  const tempPath = `${PREVIEW_DB_FILE}.tmp-${process.pid}-${Date.now()}`;
  await fs.writeFile(tempPath, JSON.stringify(state, null, 2), 'utf-8');
  await fs.rename(tempPath, PREVIEW_DB_FILE);
}

export async function savePreviewAttachmentBinary(
  docId: string,
  versionId: string,
  attachmentId: string,
  fileName: string,
  buffer: Buffer
): Promise<string> {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const dir = path.join(PREVIEW_UPLOADS_DIR, docId, versionId);
  await fs.mkdir(dir, { recursive: true });
  const filePath = path.join(dir, `${attachmentId}_${safeName}`);
  await fs.writeFile(filePath, buffer);
  return filePath;
}

export async function removePreviewAttachmentFiles(pathsToDelete: string[]): Promise<void> {
  for (const p of pathsToDelete) {
    try {
      if (p && p.startsWith(PREVIEW_UPLOADS_DIR)) {
        await fs.rm(p, { force: true });
      }
    } catch {
      // Ignore cleanup errors
    }
  }
}

export async function removeDocumentUploadDirectory(docId: string): Promise<void> {
  try {
    const dir = path.join(PREVIEW_UPLOADS_DIR, docId);
    await fs.rm(dir, { recursive: true, force: true });
  } catch {
    // Ignore cleanup errors
  }
}

export async function findAttachmentInPreviewStore(
  attachmentId: string
): Promise<{ attachment: EDCSAttachment; document: EDCSDocument } | null> {
  const state = await readPreviewStore();
  for (const doc of state.documents) {
    for (const ver of doc.versions || []) {
      for (const att of ver.attachments || []) {
        if (att.id === attachmentId) {
          return { attachment: att, document: doc };
        }
      }
    }
  }
  return null;
}

export async function resetPreviewStoreFiles(): Promise<void> {
  try {
    await fs.rm(PREVIEW_DB_FILE, { force: true });
  } catch {}
  try {
    await fs.rm(PREVIEW_UPLOADS_DIR, { recursive: true, force: true });
  } catch {}
}

export function buildAttachmentRecord(params: {
  id: string;
  documentId: string;
  versionId: string;
  fileName: string;
  sizeBytes: number;
  mimeType: string;
  previewLocalPath?: string;
  uploadedAt: string;
  uploadedByName?: string | null;
}): EDCSAttachment {
  return {
    id: params.id,
    documentId: params.documentId,
    versionId: params.versionId,
    fileName: params.fileName,
    fileSizeBytes: params.sizeBytes,
    fileSizeLabel: formatFileSize(params.sizeBytes),
    mimeType: params.mimeType || 'application/octet-stream',
    previewLocalPath: params.previewLocalPath,
    uploadedAt: params.uploadedAt,
    uploadedByName: params.uploadedByName ?? null,
  };
}
