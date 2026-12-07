'use server';

import crypto from 'crypto';
import JSZip from 'jszip';
import { revalidatePath } from 'next/cache';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase-server';
import { createAdminClient } from '@/lib/supabase-admin';
import { requireEDCSPermission } from '@/lib/edcsAuth';
import { EDCS_PERMISSIONS } from '@/lib/edcsPermissions';
import {
  EDCSAttachment,
  EDCSAuditAction,
  EDCSAuditEvent,
  EDCSAvailability,
  EDCSDocument,
  EDCSDocumentVersion,
  EDCSFieldChange,
  EDCSResourceCategory,
  EDCSResourcesMap,
  EDCSVersionSourceType,
  computeValidityStatus,
  formatFileSize,
  getMuscatTodayISO,
  suggestNextClassificationCode,
} from '@/lib/edcsTypes';
import { inferMimeTypeFromName, ParsedEDCSRow } from '@/lib/edcsExcel';
import {
  StoredAttachmentTarget,
  deleteEDCSStoredFiles,
  uploadEDCSAttachmentFiles,
} from '@/lib/edcsStorage';

export type { EDCSDocument, EDCSDocumentVersion, EDCSAttachment, EDCSAuditEvent };

const QUERY_CHUNK_SIZE = 150;

function revalidateEDCSPaths() {
  try {
    revalidatePath('/library/dashboard');
    revalidatePath('/library/new');
    revalidatePath('/library/manage');
    revalidatePath('/library/registry');
    revalidatePath('/library/archive');
  } catch {
    // Ignore outside request context
  }
}

function isMissingSchemaError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = err.code || '';
  const msg = (err.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

function sortActiveDocuments(docs: EDCSDocument[]): EDCSDocument[] {
  return [...docs].sort((a, b) => {
    const priority = (doc: EDCSDocument) => {
      if (doc.status === 'Expiring Soon') return 0;
      if (doc.status === 'Expired') return 1;
      if (doc.status === 'Active') return 2;
      return 3;
    };
    const pa = priority(a);
    const pb = priority(b);
    if (pa !== pb) return pa - pb;

    if (a.daysUntilExpiry !== null && b.daysUntilExpiry !== null) {
      return a.daysUntilExpiry - b.daysUntilExpiry;
    }
    return a.classificationCode.localeCompare(b.classificationCode, undefined, {
      numeric: true,
      sensitivity: 'base',
    });
  });
}

interface RawDocRow {
  id: string;
  classification_code: string;
  company: string;
  document_type: string;
  availability: EDCSAvailability;
  reference: string;
  issued_by: string;
  subject: string;
  revision: number | null;
  issue_date: string | null;
  valid_until: string | null;
  source_last_updated: string | null;
  remarks: string;
  current_version_number: number;
  current_version_label: string;
  current_version_id: string | null;
  import_batch_id: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_by: string | null;
  updated_by_name: string | null;
  updated_at: string;
  deleted_at: string | null;
  deleted_by: string | null;
  deleted_by_name: string | null;
  delete_reason: string | null;
}

interface RawVersionRow {
  id: string;
  document_id: string;
  version_number: number;
  version_label: string;
  is_current: boolean;
  revision: number | null;
  reference: string;
  issued_by: string;
  subject: string;
  availability: EDCSAvailability;
  issue_date: string | null;
  valid_until: string | null;
  source_last_updated: string | null;
  remarks: string;
  notes: string | null;
  source_type: EDCSVersionSourceType;
  created_by_name: string | null;
  created_at: string;
}

interface RawAttachmentRow {
  id: string;
  document_id: string;
  version_id: string;
  file_name: string;
  storage_bucket: string;
  storage_path: string;
  file_size_bytes: number;
  mime_type: string;
  uploaded_by_name: string | null;
  uploaded_at: string;
}

interface RawAuditRow {
  id: string;
  document_id: string;
  version_id: string | null;
  version_label: string | null;
  action: EDCSAuditAction;
  actor_type: 'USER' | 'EXCEL_IMPORT' | 'SYSTEM';
  performed_by_id: string | null;
  performed_by_name: string | null;
  performed_by_username: string | null;
  changes: EDCSFieldChange[] | null;
  snapshot: EDCSAuditEvent['snapshot'] | null;
  notes: string | null;
  created_at: string;
}

async function fetchChildRowsInChunks<T>(
  supabase: SupabaseClient,
  table: string,
  docIds: string[],
  orderCol: string,
  ascending: boolean
): Promise<T[]> {
  const results: T[] = [];
  for (let i = 0; i < docIds.length; i += QUERY_CHUNK_SIZE) {
    const chunk = docIds.slice(i, i + QUERY_CHUNK_SIZE);
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .in('document_id', chunk)
      .order(orderCol, { ascending });
    if (error) throw new Error(error.message);
    if (data) results.push(...(data as T[]));
  }
  return results;
}

async function hydrateDocumentsFromDB(
  supabase: SupabaseClient,
  docRows: RawDocRow[]
): Promise<EDCSDocument[]> {
  if (docRows.length === 0) return [];

  const docIds = docRows.map((d) => d.id);
  const [versions, attachments, audits] = await Promise.all([
    fetchChildRowsInChunks<RawVersionRow>(
      supabase,
      'edcs_document_versions',
      docIds,
      'version_number',
      false
    ),
    fetchChildRowsInChunks<RawAttachmentRow>(
      supabase,
      'edcs_document_attachments',
      docIds,
      'uploaded_at',
      true
    ),
    fetchChildRowsInChunks<RawAuditRow>(
      supabase,
      'edcs_audit_trail',
      docIds,
      'created_at',
      true
    ),
  ]);

  const attByVersion = new Map<string, EDCSAttachment[]>();
  for (const a of attachments) {
    const list = attByVersion.get(a.version_id) || [];
    list.push({
      id: a.id,
      documentId: a.document_id,
      versionId: a.version_id,
      fileName: a.file_name,
      fileSizeBytes: Number(a.file_size_bytes || 0),
      fileSizeLabel: formatFileSize(Number(a.file_size_bytes || 0)),
      mimeType: a.mime_type || 'application/octet-stream',
      storagePath: a.storage_path,
      uploadedAt: a.uploaded_at,
      uploadedByName: a.uploaded_by_name,
    });
    attByVersion.set(a.version_id, list);
  }

  const versionsByDoc = new Map<string, EDCSDocumentVersion[]>();
  for (const v of versions) {
    const list = versionsByDoc.get(v.document_id) || [];
    list.push({
      id: v.id,
      documentId: v.document_id,
      versionNumber: v.version_number,
      versionLabel: v.version_label,
      isCurrent: Boolean(v.is_current),
      revision: v.revision,
      reference: v.reference || '',
      issuedBy: v.issued_by || '',
      subject: v.subject || '',
      availability: v.availability || 'Unspecified',
      issueDate: v.issue_date,
      validUntil: v.valid_until,
      sourceLastUpdated: v.source_last_updated,
      remarks: v.remarks || '',
      notes: v.notes || undefined,
      sourceType: v.source_type || 'USER_CREATE',
      createdAt: v.created_at,
      createdByName: v.created_by_name,
      attachments: attByVersion.get(v.id) || [],
    });
    versionsByDoc.set(v.document_id, list);
  }

  const eventsByDoc = new Map<string, EDCSAuditEvent[]>();
  for (const ev of audits) {
    const list = eventsByDoc.get(ev.document_id) || [];
    list.push({
      id: ev.id,
      documentId: ev.document_id,
      versionId: ev.version_id,
      versionLabel: ev.version_label,
      action: ev.action,
      actorType: ev.actor_type,
      performedById: ev.performed_by_id,
      performedByName: ev.performed_by_name,
      performedByUsername: ev.performed_by_username,
      createdAt: ev.created_at,
      notes: ev.notes || undefined,
      changes: Array.isArray(ev.changes) ? ev.changes : undefined,
      snapshot: ev.snapshot || undefined,
    });
    eventsByDoc.set(ev.document_id, list);
  }

  const todayMuscat = getMuscatTodayISO();

  return docRows.map((d) => {
    const { status, daysUntilExpiry } = computeValidityStatus(d.valid_until, todayMuscat);
    return {
      id: d.id,
      classificationCode: d.classification_code,
      company: d.company,
      documentType: d.document_type,
      availability: d.availability || 'Unspecified',
      reference: d.reference || '',
      issuedBy: d.issued_by || '',
      subject: d.subject || '',
      revision: d.revision,
      issueDate: d.issue_date,
      validUntil: d.valid_until,
      sourceLastUpdated: d.source_last_updated,
      remarks: d.remarks || '',
      currentVersionNumber: d.current_version_number,
      currentVersionLabel: d.current_version_label,
      versions: versionsByDoc.get(d.id) || [],
      events: eventsByDoc.get(d.id) || [],
      createdAt: d.created_at,
      createdById: d.created_by,
      createdByName: d.created_by_name,
      updatedAt: d.updated_at,
      updatedById: d.updated_by,
      updatedByName: d.updated_by_name,
      deletedAt: d.deleted_at,
      deletedById: d.deleted_by,
      deletedByName: d.deleted_by_name,
      deleteReason: d.delete_reason,
      importBatchId: d.import_batch_id,
      status,
      daysUntilExpiry,
    };
  });
}

async function fetchSingleHydratedDocument(
  supabase: SupabaseClient,
  docId: string
): Promise<EDCSDocument | undefined> {
  const { data, error } = await supabase
    .from('edcs_documents')
    .select('*')
    .eq('id', docId)
    .maybeSingle();
  if (error || !data) return undefined;
  const hydrated = await hydrateDocumentsFromDB(supabase, [data as RawDocRow]);
  return hydrated[0];
}

async function fetchAllClassificationCodes(): Promise<
  Array<{ id: string; classification_code: string; deleted_at: string | null }>
> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('edcs_documents')
    .select('id, classification_code, deleted_at');
  if (error) throw new Error(error.message);
  return (data || []) as Array<{
    id: string;
    classification_code: string;
    deleted_at: string | null;
  }>;
}

async function upsertResourceValues(
  supabase: SupabaseClient,
  userId: string,
  entries: Array<{ category: EDCSResourceCategory; value: string }>
) {
  const cleanEntries = entries
    .map((e) => ({ category: e.category, value: e.value.trim() }))
    .filter((e) => Boolean(e.value));
  if (cleanEntries.length === 0) return;

  const categories = Array.from(new Set(cleanEntries.map((e) => e.category)));
  const { data: existing } = await supabase
    .from('edcs_resources')
    .select('category, value')
    .in('category', categories);

  const existingSet = new Set(
    (existing || []).map(
      (r: { category: string; value: string }) =>
        `${r.category}::${r.value.trim().toLowerCase()}`
    )
  );

  const toInsert = cleanEntries
    .filter((e) => !existingSet.has(`${e.category}::${e.value.toLowerCase()}`))
    .map((e) => ({
      category: e.category,
      value: e.value,
      is_active: true,
      created_by: userId,
    }));

  if (toInsert.length > 0) {
    const { error } = await supabase.from('edcs_resources').insert(toInsert);
    if (error && error.code !== '23505') {
      console.warn('Could not save resource value(s):', error.message);
    }
  }
}

export async function getEDCSDocuments(): Promise<{
  success: boolean;
  documents: EDCSDocument[];
  schemaMissing?: boolean;
  error?: string;
}> {
  const auth = await requireEDCSPermission([
    EDCS_PERMISSIONS.DASHBOARD,
    EDCS_PERMISSIONS.MANAGE_VIEW,
    EDCS_PERMISSIONS.ARCHIVE_VIEW,
    EDCS_PERMISSIONS.CREATE_SINGLE,
    EDCS_PERMISSIONS.IMPORT_BULK,
  ]);
  if (!auth.authorized) {
    return { success: false, documents: [], error: auth.error };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('edcs_documents')
      .select('*')
      .is('deleted_at', null);

    if (error) {
      if (isMissingSchemaError(error)) {
        return {
          success: false,
          documents: [],
          schemaMissing: true,
          error: 'EDCS database tables are not created in Supabase yet. Please run edcs_migration.sql in Supabase SQL Editor.',
        };
      }
      return { success: false, documents: [], error: error.message };
    }

    const hydrated = await hydrateDocumentsFromDB(supabase, (data || []) as RawDocRow[]);
    return { success: true, documents: sortActiveDocuments(hydrated) };
  } catch (err: unknown) {
    return {
      success: false,
      documents: [],
      error: err instanceof Error ? err.message : 'Failed to load documents.',
    };
  }
}

export async function getEDCSTrashedDocuments(): Promise<{
  success: boolean;
  documents: EDCSDocument[];
  schemaMissing?: boolean;
  error?: string;
}> {
  const auth = await requireEDCSPermission(EDCS_PERMISSIONS.TRASH_VIEW);
  if (!auth.authorized) {
    return { success: false, documents: [], error: auth.error };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('edcs_documents')
      .select('*')
      .not('deleted_at', 'is', null)
      .order('deleted_at', { ascending: false });

    if (error) {
      if (isMissingSchemaError(error)) {
        return {
          success: false,
          documents: [],
          schemaMissing: true,
          error: 'EDCS database tables are not created in Supabase yet.',
        };
      }
      return { success: false, documents: [], error: error.message };
    }

    const hydrated = await hydrateDocumentsFromDB(supabase, (data || []) as RawDocRow[]);
    return { success: true, documents: hydrated };
  } catch (err: unknown) {
    return {
      success: false,
      documents: [],
      error: err instanceof Error ? err.message : 'Failed to load trash archive.',
    };
  }
}

export async function getEDCSCodesForImportPreview(): Promise<{
  success: boolean;
  activeCodes: string[];
  trashedCodes: string[];
  error?: string;
}> {
  const auth = await requireEDCSPermission(EDCS_PERMISSIONS.IMPORT_BULK);
  if (!auth.authorized) {
    return { success: false, activeCodes: [], trashedCodes: [], error: auth.error };
  }

  try {
    const rows = await fetchAllClassificationCodes();
    const activeCodes = rows.filter((r) => !r.deleted_at).map((r) => r.classification_code);
    const trashedCodes = rows.filter((r) => Boolean(r.deleted_at)).map((r) => r.classification_code);
    return { success: true, activeCodes, trashedCodes };
  } catch (err: unknown) {
    return {
      success: false,
      activeCodes: [],
      trashedCodes: [],
      error: err instanceof Error ? err.message : 'Failed to fetch existing codes.',
    };
  }
}

export async function createEDCSDocument(formData: FormData): Promise<{
  success: boolean;
  document?: EDCSDocument;
  nextSuggestedCode?: string;
  error?: string;
}> {
  const auth = await requireEDCSPermission(EDCS_PERMISSIONS.CREATE_SINGLE);
  if (!auth.authorized || !auth.context) {
    return { success: false, error: auth.error || 'Unauthorized' };
  }

  const rollbackTargets: StoredAttachmentTarget[] = [];
  const docId = crypto.randomUUID();
  const versionId = crypto.randomUUID();
  let insertedDoc = false;

  try {
    const supabase = await createClient();
    const rawCode = String(formData.get('classificationCode') || '').trim();
    const company = String(formData.get('company') || '').trim();
    const documentType = String(formData.get('documentType') || '').trim();
    const availabilityRaw = String(formData.get('availability') || 'Unspecified').trim();
    const reference = String(formData.get('reference') || '').trim();
    const issuedBy = String(formData.get('issuedBy') || '').trim();
    const subject = String(formData.get('subject') || '').trim();
    const revisionRaw = String(formData.get('revision') ?? '').trim();
    const issueDate = String(formData.get('issueDate') || '').trim() || null;
    const validUntil = String(formData.get('validUntil') || '').trim() || null;
    const sourceLastUpdated = String(formData.get('sourceLastUpdated') || '').trim() || null;
    const remarks = String(formData.get('remarks') || '').trim();
    const saveToResources = String(formData.get('saveToResources') || 'true') === 'true';

    if (!company) return { success: false, error: 'Company is required.' };
    if (!documentType) return { success: false, error: 'Document Type is required.' };

    let revision: number | null = null;
    if (revisionRaw !== '') {
      const parsedRev = Number(revisionRaw);
      if (!Number.isInteger(parsedRev) || parsedRev < 0) {
        return { success: false, error: 'Revision must be a whole number >= 0.' };
      }
      revision = parsedRev;
    }

    const availability: EDCSAvailability =
      availabilityRaw === 'Available' || availabilityRaw === 'Unavailable'
        ? availabilityRaw
        : 'Unspecified';

    const existingRows = await fetchAllClassificationCodes();
    const allCodes = existingRows.map((r) => r.classification_code);
    const classificationCode =
      !rawCode || rawCode.toUpperCase() === 'AUTO'
        ? suggestNextClassificationCode(allCodes)
        : rawCode;

    const duplicate = existingRows.find(
      (r) => r.classification_code.trim().toLowerCase() === classificationCode.toLowerCase()
    );
    if (duplicate) {
      return {
        success: false,
        error: duplicate.deleted_at
          ? `Classification Code "${classificationCode}" already exists in Trash Archive.`
          : `Classification Code "${classificationCode}" already exists.`,
      };
    }

    const files = formData
      .getAll('files')
      .filter((f): f is File => f instanceof File && f.size >= 0 && Boolean(f.name));

    const preparedFiles = await Promise.all(
      files.map(async (file) => ({
        name: file.name,
        buffer: Buffer.from(await file.arrayBuffer()),
        mimeType: file.type || inferMimeTypeFromName(file.name),
        sizeBytes: file.size,
      }))
    );

    const uploadedAttachments = await uploadEDCSAttachmentFiles(
      docId,
      versionId,
      preparedFiles,
      rollbackTargets,
      `${classificationCode}_v1`
    );

    const nowISO = new Date().toISOString();

    const { error: docErr } = await supabase.from('edcs_documents').insert({
      id: docId,
      classification_code: classificationCode,
      company,
      document_type: documentType,
      availability,
      reference,
      issued_by: issuedBy,
      subject,
      revision,
      issue_date: issueDate,
      valid_until: validUntil,
      source_last_updated: sourceLastUpdated,
      remarks,
      current_version_number: 1,
      current_version_label: 'v1',
      current_version_id: versionId,
      created_by: auth.context.userId,
      created_by_name: auth.context.fullName,
      created_at: nowISO,
      updated_by: auth.context.userId,
      updated_by_name: auth.context.fullName,
      updated_at: nowISO,
    });

    if (docErr) {
      if (docErr.code === '23505') {
        throw new Error(`Classification Code "${classificationCode}" already exists.`);
      }
      throw new Error(docErr.message);
    }
    insertedDoc = true;

    const { error: verErr } = await supabase.from('edcs_document_versions').insert({
      id: versionId,
      document_id: docId,
      version_number: 1,
      version_label: 'v1',
      is_current: true,
      revision,
      reference,
      issued_by: issuedBy,
      subject,
      availability,
      issue_date: issueDate,
      valid_until: validUntil,
      source_last_updated: sourceLastUpdated,
      remarks,
      notes: 'Initial document registration',
      source_type: 'USER_CREATE',
      created_by: auth.context.userId,
      created_by_name: auth.context.fullName,
      created_at: nowISO,
    });
    if (verErr) throw new Error(verErr.message);

    if (uploadedAttachments.length > 0) {
      const attRows = uploadedAttachments.map((a) => ({
        ...a,
        document_id: docId,
        version_id: versionId,
        uploaded_by: auth.context!.userId,
        uploaded_by_name: auth.context!.fullName,
        uploaded_at: nowISO,
      }));
      const { error: attErr } = await supabase.from('edcs_document_attachments').insert(attRows);
      if (attErr) throw new Error(attErr.message);
    }

    const { error: auditErr } = await supabase.from('edcs_audit_trail').insert({
      document_id: docId,
      version_id: versionId,
      version_label: 'v1',
      action: 'CREATE',
      actor_type: 'USER',
      performed_by_id: auth.context.userId,
      performed_by_name: auth.context.fullName,
      performed_by_username: auth.context.username,
      notes: remarks || 'Created single document',
      created_at: nowISO,
      snapshot: {
        versionNumber: 1,
        versionLabel: 'v1',
        revision,
        reference,
        issuedBy,
        subject,
        availability,
        issueDate,
        validUntil,
        sourceLastUpdated,
        remarks,
      },
    });
    if (auditErr) throw new Error(auditErr.message);

    if (saveToResources) {
      await upsertResourceValues(supabase, auth.context.userId, [
        { category: 'companies', value: company },
        { category: 'documentTypes', value: documentType },
        { category: 'issuedBy', value: issuedBy },
      ]);
    }

    revalidateEDCSPaths();

    const document = await fetchSingleHydratedDocument(supabase, docId);
    const nextSuggestedCode = suggestNextClassificationCode([...allCodes, classificationCode]);

    return { success: true, document, nextSuggestedCode };
  } catch (err: unknown) {
    if (insertedDoc) {
      try {
        const admin = createAdminClient();
        await admin.from('edcs_documents').delete().eq('id', docId);
      } catch (cleanupErr) {
        console.error('Failed to roll back partial EDCS document row:', cleanupErr);
      }
    }
    await deleteEDCSStoredFiles(rollbackTargets);
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to create document.',
    };
  }
}

export async function importEDCSBatch(formData: FormData): Promise<{
  success: boolean;
  importedCount: number;
  skippedDuplicates: number;
  alreadyCommitted?: boolean;
  batchId?: string;
  error?: string;
}> {
  const auth = await requireEDCSPermission(EDCS_PERMISSIONS.IMPORT_BULK);
  if (!auth.authorized || !auth.context) {
    return {
      success: false,
      importedCount: 0,
      skippedDuplicates: 0,
      error: auth.error || 'Unauthorized',
    };
  }

  const rollbackTargets: StoredAttachmentTarget[] = [];

  try {
    const supabase = await createClient();
    const idempotencyKey = String(formData.get('idempotencyKey') || '').trim();
    const sourceFilename = String(formData.get('sourceFilename') || 'import.xlsx').trim();
    const rowsJson = String(formData.get('rowsJson') || '[]');
    const zipEntry = formData.get('zipFile');
    const zipFile = zipEntry instanceof File && zipEntry.size > 0 ? zipEntry : null;

    if (!idempotencyKey) {
      return {
        success: false,
        importedCount: 0,
        skippedDuplicates: 0,
        error: 'Missing import batch idempotency key.',
      };
    }

    const rows: ParsedEDCSRow[] = JSON.parse(rowsJson);
    if (!Array.isArray(rows) || rows.length === 0) {
      return {
        success: false,
        importedCount: 0,
        skippedDuplicates: 0,
        error: 'No rows selected for import.',
      };
    }

    // Retry-safe idempotency check
    const { data: existingBatch, error: batchCheckErr } = await supabase
      .from('edcs_import_batches')
      .select('id, status, imported_count')
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();

    if (batchCheckErr) {
      throw new Error(batchCheckErr.message);
    }

    if (existingBatch && existingBatch.status === 'COMPLETED') {
      return {
        success: true,
        importedCount: existingBatch.imported_count,
        skippedDuplicates: 0,
        alreadyCommitted: true,
        batchId: existingBatch.id,
      };
    }

    let zip: JSZip | null = null;
    const zipEntriesByName = new Map<string, JSZip.JSZipObject[]>();
    if (zipFile) {
      const zipBuf = await zipFile.arrayBuffer();
      zip = await JSZip.loadAsync(zipBuf);
      for (const entry of Object.values(zip.files)) {
        if (entry.dir) continue;
        if (entry.name.startsWith('__MACOSX/') || entry.name.split('/').pop()?.startsWith('._')) {
          continue;
        }
        const baseName = (entry.name.split('/').pop() || entry.name).trim().toLowerCase();
        const arr = zipEntriesByName.get(baseName) || [];
        arr.push(entry);
        zipEntriesByName.set(baseName, arr);
      }
    }

    const existingRows = await fetchAllClassificationCodes();
    const existingCodesSet = new Set(
      existingRows.map((d) => d.classification_code.trim().toLowerCase())
    );
    const seenInThisCommit = new Set<string>();

    const rpcRows: Array<Record<string, unknown>> = [];
    let skippedDuplicates = 0;

    for (const row of rows) {
      const code = (row.classificationCode || '').trim();
      const company = (row.company || '').trim();
      const docType = (row.documentType || '').trim();

      if (!code || !company || !docType) {
        throw new Error(
          `Row ${row.rowNumber}: Missing required Classification Code, Company, or Document Type.`
        );
      }
      if (row.errors && row.errors.length > 0) {
        throw new Error(row.errors[0]);
      }

      const normCode = code.toLowerCase();
      if (existingCodesSet.has(normCode) || seenInThisCommit.has(normCode)) {
        skippedDuplicates++;
        continue;
      }
      seenInThisCommit.add(normCode);

      const docId = crypto.randomUUID();
      const versionId = crypto.randomUUID();

      const reqFiles = Array.isArray(row.attachmentFileNames) ? row.attachmentFileNames : [];
      if (reqFiles.length > 0 && !zip) {
        throw new Error(
          `Row ${row.rowNumber} (${code}): Attachments listed (${reqFiles.join('; ')}) but no ZIP file was provided.`
        );
      }

      const filesToUpload: Array<{
        name: string;
        buffer: Buffer;
        mimeType: string;
        sizeBytes: number;
      }> = [];

      for (const reqName of reqFiles) {
        const matches = zipEntriesByName.get(reqName.trim().toLowerCase()) || [];
        if (matches.length === 0) {
          throw new Error(
            `Row ${row.rowNumber} (${code}): Missing attachment "${reqName}" inside ZIP.`
          );
        }
        if (matches.length > 1) {
          throw new Error(
            `Row ${row.rowNumber} (${code}): Duplicate attachment filename "${reqName}" inside ZIP.`
          );
        }
        const entry = matches[0];
        const fileName = entry.name.split('/').pop() || reqName;
        const bin = await entry.async('nodebuffer');
        filesToUpload.push({
          name: fileName,
          buffer: bin,
          mimeType: inferMimeTypeFromName(fileName),
          sizeBytes: bin.byteLength,
        });
      }

      const uploadedAtts = await uploadEDCSAttachmentFiles(
        docId,
        versionId,
        filesToUpload,
        rollbackTargets,
        `${code}_v1`
      );

      rpcRows.push({
        doc_id: docId,
        version_id: versionId,
        classification_code: code,
        company,
        document_type: docType,
        availability: row.availability || 'Unspecified',
        reference: row.reference || '',
        issued_by: row.issuedBy || '',
        subject: row.subject || '',
        revision: row.revision !== undefined && row.revision !== null ? row.revision : null,
        issue_date: row.issueDate || null,
        valid_until: row.validUntil || null,
        source_last_updated: row.sourceLastUpdated || null,
        remarks: row.remarks || '',
        attachments: uploadedAtts.map((a) => ({
          file_name: a.file_name,
          storage_bucket: a.storage_bucket,
          storage_path: a.storage_path,
          file_size_bytes: a.file_size_bytes,
          mime_type: a.mime_type,
        })),
      });
    }

    if (rpcRows.length === 0) {
      return {
        success: false,
        importedCount: 0,
        skippedDuplicates,
        error:
          skippedDuplicates > 0
            ? 'All selected rows already exist in the system (skipped to prevent overwriting).'
            : 'No valid rows were imported.',
      };
    }

    const { data: rpcResult, error: rpcErr } = await supabase.rpc('edcs_commit_import_batch', {
      p_idempotency_key: idempotencyKey,
      p_source_filename: sourceFilename,
      p_zip_filename: zipFile?.name || null,
      p_rows: rpcRows,
    });

    if (rpcErr) {
      throw new Error(rpcErr.message);
    }

    revalidateEDCSPaths();

    const resultObj = (rpcResult || {}) as {
      already_committed?: boolean;
      batch_id?: string;
      imported_count?: number;
    };

    return {
      success: true,
      importedCount: resultObj.imported_count ?? rpcRows.length,
      skippedDuplicates,
      alreadyCommitted: Boolean(resultObj.already_committed),
      batchId: resultObj.batch_id,
    };
  } catch (err: unknown) {
    await deleteEDCSStoredFiles(rollbackTargets);
    return {
      success: false,
      importedCount: 0,
      skippedDuplicates: 0,
      error: err instanceof Error ? err.message : 'Batch import failed and was rolled back.',
    };
  }
}

export async function updateEDCSDocument(
  docId: string,
  payload: {
    classificationCode: string;
    company: string;
    documentType: string;
    availability: EDCSAvailability;
    reference: string;
    issuedBy: string;
    subject: string;
    revision: number | null;
    issueDate: string | null;
    validUntil: string | null;
    sourceLastUpdated: string | null;
    remarks: string;
    editNote?: string;
  },
  attachmentOps?: {
    filesToAdd?: Array<{ name: string; buffer: Buffer; mimeType: string; sizeBytes: number }>;
    removeAttachmentIds?: string[];
  }
): Promise<{ success: boolean; document?: EDCSDocument; error?: string }> {
  const auth = await requireEDCSPermission(EDCS_PERMISSIONS.EDIT);
  if (!auth.authorized || !auth.context) {
    return { success: false, error: auth.error || 'Unauthorized' };
  }

  const rollbackTargets: StoredAttachmentTarget[] = [];

  try {
    const supabase = await createClient();
    const existing = await fetchSingleHydratedDocument(supabase, docId);
    if (!existing || existing.deletedAt) {
      return { success: false, error: 'Document not found or is in Trash.' };
    }

    const cleanCode = payload.classificationCode.trim();
    const cleanCompany = payload.company.trim();
    const cleanDocType = payload.documentType.trim();

    if (!cleanCode || !cleanCompany || !cleanDocType) {
      return {
        success: false,
        error: 'Classification Code, Company, and Document Type are required.',
      };
    }

    const allCodes = await fetchAllClassificationCodes();
    const dup = allCodes.find(
      (d) =>
        d.id !== docId &&
        d.classification_code.trim().toLowerCase() === cleanCode.toLowerCase()
    );
    if (dup) {
      return {
        success: false,
        error: `Classification Code "${cleanCode}" is already used by another document.`,
      };
    }

    if (
      payload.revision !== null &&
      payload.revision !== undefined &&
      (!Number.isInteger(payload.revision) || payload.revision < 0)
    ) {
      return { success: false, error: 'Revision must be a whole number >= 0.' };
    }

    const trackedFields: Array<{
      key: keyof typeof payload;
      existingKey: keyof EDCSDocument;
      labelEn: string;
      labelAr: string;
    }> = [
      { key: 'classificationCode', existingKey: 'classificationCode', labelEn: 'Classification Code', labelAr: 'رمز التصنيف' },
      { key: 'company', existingKey: 'company', labelEn: 'Company', labelAr: 'الشركة' },
      { key: 'documentType', existingKey: 'documentType', labelEn: 'Document Type', labelAr: 'نوع الوثيقة' },
      { key: 'availability', existingKey: 'availability', labelEn: 'Availability', labelAr: 'توفر النسخة المحدثة' },
      { key: 'reference', existingKey: 'reference', labelEn: 'Reference', labelAr: 'المرجع' },
      { key: 'issuedBy', existingKey: 'issuedBy', labelEn: 'Issued By', labelAr: 'جهة الإصدار' },
      { key: 'subject', existingKey: 'subject', labelEn: 'Subject', labelAr: 'الموضوع' },
      { key: 'revision', existingKey: 'revision', labelEn: 'Revision', labelAr: 'المراجعة' },
      { key: 'issueDate', existingKey: 'issueDate', labelEn: 'Date of Issue', labelAr: 'تاريخ الإصدار' },
      { key: 'validUntil', existingKey: 'validUntil', labelEn: 'Valid Till', labelAr: 'تاريخ الانتهاء' },
      { key: 'sourceLastUpdated', existingKey: 'sourceLastUpdated', labelEn: 'Source Last Updated', labelAr: 'آخر تحديث في المصدر' },
      { key: 'remarks', existingKey: 'remarks', labelEn: 'Remarks', labelAr: 'ملاحظات' },
    ];

    const normalizedPayload = {
      classificationCode: cleanCode,
      company: cleanCompany,
      documentType: cleanDocType,
      availability: payload.availability,
      reference: (payload.reference || '').trim(),
      issuedBy: (payload.issuedBy || '').trim(),
      subject: (payload.subject || '').trim(),
      revision: payload.revision !== undefined ? payload.revision : null,
      issueDate: payload.issueDate?.trim() || null,
      validUntil: payload.validUntil?.trim() || null,
      sourceLastUpdated: payload.sourceLastUpdated?.trim() || null,
      remarks: (payload.remarks || '').trim(),
    };

    const changes: EDCSFieldChange[] = [];
    for (const f of trackedFields) {
      const rawBefore = existing[f.existingKey];
      const rawAfter = normalizedPayload[f.key as keyof typeof normalizedPayload];
      const strBefore =
        rawBefore === null || rawBefore === undefined || rawBefore === ''
          ? null
          : String(rawBefore);
      const strAfter =
        rawAfter === null || rawAfter === undefined || rawAfter === ''
          ? null
          : String(rawAfter);
      if (strBefore !== strAfter) {
        changes.push({
          field: String(f.key),
          labelEn: f.labelEn,
          labelAr: f.labelAr,
          before: strBefore,
          after: strAfter,
        });
      }
    }

    const currentVer = existing.versions.find((v) => v.isCurrent) || existing.versions[0];
    const filesToAdd = attachmentOps?.filesToAdd || [];
    const removeIds = Array.from(new Set(attachmentOps?.removeAttachmentIds || []));

    if (changes.length === 0 && filesToAdd.length === 0 && removeIds.length === 0) {
      return { success: true, document: existing };
    }

    const nowISO = new Date().toISOString();

    let attachmentsToDeleteRows: Array<{
      id: string;
      file_name: string;
      storage_bucket: string;
      storage_path: string;
    }> = [];

    if (currentVer && removeIds.length > 0) {
      const { data: remRows, error: remFetchErr } = await supabase
        .from('edcs_document_attachments')
        .select('id, file_name, storage_bucket, storage_path')
        .eq('document_id', docId)
        .eq('version_id', currentVer.id)
        .in('id', removeIds);
      if (remFetchErr) throw new Error(remFetchErr.message);
      attachmentsToDeleteRows = (remRows || []) as typeof attachmentsToDeleteRows;
    }

    const uploadedAdditions =
      currentVer && filesToAdd.length > 0
        ? await uploadEDCSAttachmentFiles(
            docId,
            currentVer.id,
            filesToAdd,
            rollbackTargets,
            `${normalizedPayload.classificationCode}_${currentVer.versionLabel}`
          )
        : [];

    if (changes.length > 0 || filesToAdd.length > 0 || attachmentsToDeleteRows.length > 0) {
      const { error: docUpdateErr } = await supabase
        .from('edcs_documents')
        .update({
          classification_code: normalizedPayload.classificationCode,
          company: normalizedPayload.company,
          document_type: normalizedPayload.documentType,
          availability: normalizedPayload.availability,
          reference: normalizedPayload.reference,
          issued_by: normalizedPayload.issuedBy,
          subject: normalizedPayload.subject,
          revision: normalizedPayload.revision,
          issue_date: normalizedPayload.issueDate,
          valid_until: normalizedPayload.validUntil,
          source_last_updated: normalizedPayload.sourceLastUpdated,
          remarks: normalizedPayload.remarks,
          updated_at: nowISO,
          updated_by: auth.context.userId,
          updated_by_name: auth.context.fullName,
        })
        .eq('id', docId)
        .is('deleted_at', null);

      if (docUpdateErr) throw new Error(docUpdateErr.message);
    }

    if (currentVer && changes.length > 0) {
      const { error: verUpdateErr } = await supabase
        .from('edcs_document_versions')
        .update({
          revision: normalizedPayload.revision,
          reference: normalizedPayload.reference,
          issued_by: normalizedPayload.issuedBy,
          subject: normalizedPayload.subject,
          availability: normalizedPayload.availability,
          issue_date: normalizedPayload.issueDate,
          valid_until: normalizedPayload.validUntil,
          source_last_updated: normalizedPayload.sourceLastUpdated,
          remarks: normalizedPayload.remarks,
        })
        .eq('id', currentVer.id);
      if (verUpdateErr) throw new Error(verUpdateErr.message);
    }

    if (currentVer && uploadedAdditions.length > 0) {
      const attRows = uploadedAdditions.map((a) => ({
        ...a,
        document_id: docId,
        version_id: currentVer.id,
        uploaded_by: auth.context!.userId,
        uploaded_by_name: auth.context!.fullName,
        uploaded_at: nowISO,
      }));
      const { error: attInsertErr } = await supabase
        .from('edcs_document_attachments')
        .insert(attRows);
      if (attInsertErr) throw new Error(attInsertErr.message);

      changes.push({
        field: 'attachmentsAdded',
        labelEn: 'Files Added',
        labelAr: 'ملفات مضافة',
        before: null,
        after: uploadedAdditions.map((a) => a.file_name).join(', '),
      });
    }

    if (attachmentsToDeleteRows.length > 0) {
      const idsToDel = attachmentsToDeleteRows.map((r) => r.id);
      const { error: attDelErr } = await supabase
        .from('edcs_document_attachments')
        .delete()
        .in('id', idsToDel);
      if (attDelErr) throw new Error(attDelErr.message);

      await deleteEDCSStoredFiles(
        attachmentsToDeleteRows.map((r) => ({
          storage_bucket: r.storage_bucket,
          storage_path: r.storage_path,
        }))
      );

      changes.push({
        field: 'attachmentsRemoved',
        labelEn: 'Files Removed',
        labelAr: 'ملفات محذوفة',
        before: attachmentsToDeleteRows.map((a) => a.file_name).join(', '),
        after: null,
      });
    }

    const { error: auditErr } = await supabase.from('edcs_audit_trail').insert({
      document_id: docId,
      version_id: currentVer?.id || null,
      version_label: existing.currentVersionLabel,
      action: 'UPDATE',
      actor_type: 'USER',
      performed_by_id: auth.context.userId,
      performed_by_name: auth.context.fullName,
      performed_by_username: auth.context.username,
      created_at: nowISO,
      notes: payload.editNote?.trim() || `Updated ${changes.length} change(s)`,
      changes,
      snapshot: currentVer
        ? {
            versionNumber: currentVer.versionNumber,
            versionLabel: currentVer.versionLabel,
            revision: normalizedPayload.revision,
            reference: normalizedPayload.reference,
            issuedBy: normalizedPayload.issuedBy,
            subject: normalizedPayload.subject,
            availability: normalizedPayload.availability,
            issueDate: normalizedPayload.issueDate,
            validUntil: normalizedPayload.validUntil,
            sourceLastUpdated: normalizedPayload.sourceLastUpdated,
            remarks: normalizedPayload.remarks,
          }
        : null,
    });
    if (auditErr) throw new Error(auditErr.message);

    revalidateEDCSPaths();
    const updatedDoc = await fetchSingleHydratedDocument(supabase, docId);
    return { success: true, document: updatedDoc };
  } catch (err: unknown) {
    await deleteEDCSStoredFiles(rollbackTargets);
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to update document.',
    };
  }
}

export async function updateEDCSDocumentWithFiles(
  formData: FormData
): Promise<{ success: boolean; document?: EDCSDocument; error?: string }> {
  const docId = String(formData.get('docId') || '').trim();
  if (!docId) {
    return { success: false, error: 'Document ID is required.' };
  }

  const revisionRaw = String(formData.get('revision') ?? '').trim();
  let revision: number | null = null;
  if (revisionRaw !== '') {
    const parsed = Number(revisionRaw);
    if (!Number.isInteger(parsed) || parsed < 0) {
      return { success: false, error: 'Revision must be a whole number >= 0.' };
    }
    revision = parsed;
  }

  const availabilityRaw = String(formData.get('availability') || 'Unspecified').trim();
  const availability: EDCSAvailability =
    availabilityRaw === 'Available' || availabilityRaw === 'Unavailable'
      ? availabilityRaw
      : 'Unspecified';

  const files = formData
    .getAll('files')
    .filter((f): f is File => f instanceof File && f.size >= 0 && Boolean(f.name));

  const filesToAdd = await Promise.all(
    files.map(async (file) => ({
      name: file.name,
      buffer: Buffer.from(await file.arrayBuffer()),
      mimeType: file.type || inferMimeTypeFromName(file.name),
      sizeBytes: file.size,
    }))
  );

  let removeAttachmentIds: string[] = [];
  try {
    const parsed = JSON.parse(String(formData.get('removeAttachmentIds') || '[]'));
    if (Array.isArray(parsed)) {
      removeAttachmentIds = parsed.map((id) => String(id)).filter(Boolean);
    }
  } catch {
    removeAttachmentIds = [];
  }

  return updateEDCSDocument(
    docId,
    {
      classificationCode: String(formData.get('classificationCode') || ''),
      company: String(formData.get('company') || ''),
      documentType: String(formData.get('documentType') || ''),
      availability,
      reference: String(formData.get('reference') || ''),
      issuedBy: String(formData.get('issuedBy') || ''),
      subject: String(formData.get('subject') || ''),
      revision,
      issueDate: String(formData.get('issueDate') || '').trim() || null,
      validUntil: String(formData.get('validUntil') || '').trim() || null,
      sourceLastUpdated: String(formData.get('sourceLastUpdated') || '').trim() || null,
      remarks: String(formData.get('remarks') || ''),
      editNote: String(formData.get('editNote') || ''),
    },
    { filesToAdd, removeAttachmentIds }
  );
}

export async function renewEDCSDocument(formData: FormData): Promise<{
  success: boolean;
  document?: EDCSDocument;
  error?: string;
}> {
  const auth = await requireEDCSPermission(EDCS_PERMISSIONS.RENEW);
  if (!auth.authorized || !auth.context) {
    return { success: false, error: auth.error || 'Unauthorized' };
  }

  const rollbackTargets: StoredAttachmentTarget[] = [];

  try {
    const supabase = await createClient();
    const docId = String(formData.get('docId') || '').trim();
    const newIssueDate = String(formData.get('issueDate') || '').trim() || null;
    const newValidUntil = String(formData.get('validUntil') || '').trim() || null;
    const newReference = String(formData.get('reference') || '').trim();
    const newIssuedBy = String(formData.get('issuedBy') || '').trim();
    const newSubject = String(formData.get('subject') || '').trim();
    const newAvailabilityRaw = String(formData.get('availability') || 'Available').trim();
    const revisionRaw = String(formData.get('revision') ?? '').trim();
    const remarks = String(formData.get('remarks') || '').trim();
    const renewalNotes = String(formData.get('notes') || '').trim();

    if (!docId) return { success: false, error: 'Document ID is required.' };
    if (!newValidUntil) {
      return { success: false, error: 'New Valid Till date is required for renewal.' };
    }

    const doc = await fetchSingleHydratedDocument(supabase, docId);
    if (!doc || doc.deletedAt) {
      return { success: false, error: 'Document not found or is in Trash.' };
    }

    const nextVersionNumber = (doc.currentVersionNumber || doc.versions.length || 1) + 1;
    const nextVersionLabel = `v${nextVersionNumber}`;
    const newVersionId = crypto.randomUUID();
    const nowISO = new Date().toISOString();

    let nextRevision: number | null = doc.revision;
    if (revisionRaw !== '') {
      const parsed = Number(revisionRaw);
      if (!Number.isInteger(parsed) || parsed < 0) {
        return { success: false, error: 'Revision must be a whole number >= 0.' };
      }
      nextRevision = parsed;
    } else if (doc.revision !== null && doc.revision !== undefined) {
      nextRevision = doc.revision + 1;
    }

    const availability: EDCSAvailability =
      newAvailabilityRaw === 'Available' || newAvailabilityRaw === 'Unavailable'
        ? newAvailabilityRaw
        : doc.availability;

    const files = formData
      .getAll('files')
      .filter((f): f is File => f instanceof File && f.size >= 0 && Boolean(f.name));

    const preparedFiles = await Promise.all(
      files.map(async (file) => ({
        name: file.name,
        buffer: Buffer.from(await file.arrayBuffer()),
        mimeType: file.type || inferMimeTypeFromName(file.name),
        sizeBytes: file.size,
      }))
    );

    const uploadedAttachments = await uploadEDCSAttachmentFiles(
      docId,
      newVersionId,
      preparedFiles,
      rollbackTargets,
      `${doc.classificationCode}_${nextVersionLabel}`
    );

    const resolvedReference = newReference || doc.reference;
    const resolvedIssuedBy = newIssuedBy || doc.issuedBy;
    const resolvedSubject = newSubject || doc.subject;
    const resolvedRemarks = remarks || doc.remarks;

    // Flip existing versions to is_current = false before inserting new current version
    const { error: flipErr } = await supabase
      .from('edcs_document_versions')
      .update({ is_current: false })
      .eq('document_id', docId)
      .eq('is_current', true);
    if (flipErr) throw new Error(flipErr.message);

    const { error: verInsertErr } = await supabase.from('edcs_document_versions').insert({
      id: newVersionId,
      document_id: docId,
      version_number: nextVersionNumber,
      version_label: nextVersionLabel,
      is_current: true,
      revision: nextRevision,
      reference: resolvedReference,
      issued_by: resolvedIssuedBy,
      subject: resolvedSubject,
      availability,
      issue_date: newIssueDate,
      valid_until: newValidUntil,
      source_last_updated: doc.sourceLastUpdated,
      remarks: resolvedRemarks,
      notes: renewalNotes || `Renewed to ${nextVersionLabel} (Valid Till: ${newValidUntil})`,
      source_type: 'USER_RENEW',
      created_by: auth.context.userId,
      created_by_name: auth.context.fullName,
      created_at: nowISO,
    });
    if (verInsertErr) throw new Error(verInsertErr.message);

    if (uploadedAttachments.length > 0) {
      const attRows = uploadedAttachments.map((a) => ({
        ...a,
        document_id: docId,
        version_id: newVersionId,
        uploaded_by: auth.context!.userId,
        uploaded_by_name: auth.context!.fullName,
        uploaded_at: nowISO,
      }));
      const { error: attErr } = await supabase.from('edcs_document_attachments').insert(attRows);
      if (attErr) throw new Error(attErr.message);
    }

    const { error: docUpdateErr } = await supabase
      .from('edcs_documents')
      .update({
        availability,
        reference: resolvedReference,
        issued_by: resolvedIssuedBy,
        subject: resolvedSubject,
        revision: nextRevision,
        issue_date: newIssueDate,
        valid_until: newValidUntil,
        remarks: resolvedRemarks,
        current_version_number: nextVersionNumber,
        current_version_label: nextVersionLabel,
        current_version_id: newVersionId,
        updated_at: nowISO,
        updated_by: auth.context.userId,
        updated_by_name: auth.context.fullName,
      })
      .eq('id', docId)
      .is('deleted_at', null);
    if (docUpdateErr) throw new Error(docUpdateErr.message);

    const changes: EDCSFieldChange[] = [];
    if ((doc.validUntil || null) !== newValidUntil) {
      changes.push({
        field: 'validUntil',
        labelEn: 'Valid Till',
        labelAr: 'تاريخ الانتهاء',
        before: doc.validUntil,
        after: newValidUntil,
      });
    }
    if ((doc.issueDate || null) !== newIssueDate) {
      changes.push({
        field: 'issueDate',
        labelEn: 'Date of Issue',
        labelAr: 'تاريخ الإصدار',
        before: doc.issueDate,
        after: newIssueDate,
      });
    }
    if (doc.revision !== nextRevision) {
      changes.push({
        field: 'revision',
        labelEn: 'Revision',
        labelAr: 'المراجعة',
        before: doc.revision !== null ? String(doc.revision) : null,
        after: nextRevision !== null ? String(nextRevision) : null,
      });
    }
    if (doc.reference !== resolvedReference) {
      changes.push({
        field: 'reference',
        labelEn: 'Reference',
        labelAr: 'المرجع',
        before: doc.reference || null,
        after: resolvedReference || null,
      });
    }

    const { error: auditErr } = await supabase.from('edcs_audit_trail').insert({
      document_id: docId,
      version_id: newVersionId,
      version_label: nextVersionLabel,
      action: 'RENEW',
      actor_type: 'USER',
      performed_by_id: auth.context.userId,
      performed_by_name: auth.context.fullName,
      performed_by_username: auth.context.username,
      created_at: nowISO,
      notes: renewalNotes || `Renewed from ${doc.currentVersionLabel} to ${nextVersionLabel}`,
      changes,
      snapshot: {
        versionNumber: nextVersionNumber,
        versionLabel: nextVersionLabel,
        revision: nextRevision,
        reference: resolvedReference,
        issuedBy: resolvedIssuedBy,
        subject: resolvedSubject,
        availability,
        issueDate: newIssueDate,
        validUntil: newValidUntil,
        sourceLastUpdated: doc.sourceLastUpdated,
        remarks: resolvedRemarks,
      },
    });
    if (auditErr) throw new Error(auditErr.message);

    revalidateEDCSPaths();
    const updatedDoc = await fetchSingleHydratedDocument(supabase, docId);
    return { success: true, document: updatedDoc };
  } catch (err: unknown) {
    await deleteEDCSStoredFiles(rollbackTargets);
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Document renewal failed.',
    };
  }
}

export async function softDeleteEDCSDocument(
  docId: string,
  reason?: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requireEDCSPermission(EDCS_PERMISSIONS.SOFT_DELETE);
  if (!auth.authorized || !auth.context) {
    return { success: false, error: auth.error || 'Unauthorized' };
  }

  try {
    const supabase = await createClient();
    const { data: doc, error: fetchErr } = await supabase
      .from('edcs_documents')
      .select('id, current_version_id, current_version_label, deleted_at')
      .eq('id', docId)
      .is('deleted_at', null)
      .maybeSingle();

    if (fetchErr) throw new Error(fetchErr.message);
    if (!doc) {
      return { success: false, error: 'Document not found or already in Trash.' };
    }

    const nowISO = new Date().toISOString();
    const { error: updErr } = await supabase
      .from('edcs_documents')
      .update({
        deleted_at: nowISO,
        deleted_by: auth.context.userId,
        deleted_by_name: auth.context.fullName,
        delete_reason: reason?.trim() || null,
      })
      .eq('id', docId)
      .is('deleted_at', null);

    if (updErr) throw new Error(updErr.message);

    const { error: auditErr } = await supabase.from('edcs_audit_trail').insert({
      document_id: docId,
      version_id: doc.current_version_id,
      version_label: doc.current_version_label,
      action: 'SOFT_DELETE',
      actor_type: 'USER',
      performed_by_id: auth.context.userId,
      performed_by_name: auth.context.fullName,
      performed_by_username: auth.context.username,
      created_at: nowISO,
      notes: reason?.trim() || 'Moved to Trash Archive',
    });
    if (auditErr) throw new Error(auditErr.message);

    revalidateEDCSPaths();
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to move document to Trash.',
    };
  }
}

export async function restoreEDCSDocument(
  docId: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requireEDCSPermission(EDCS_PERMISSIONS.SOFT_DELETE);
  if (!auth.authorized || !auth.context) {
    return { success: false, error: auth.error || 'Unauthorized' };
  }

  try {
    const supabase = await createClient();
    const admin = createAdminClient();
    // Use admin to verify trashed doc in case user has SOFT_DELETE without TRASH_VIEW
    const { data: doc, error: fetchErr } = await admin
      .from('edcs_documents')
      .select('id, current_version_id, current_version_label, deleted_at')
      .eq('id', docId)
      .not('deleted_at', 'is', null)
      .maybeSingle();

    if (fetchErr) throw new Error(fetchErr.message);
    if (!doc) {
      return { success: false, error: 'Document not found in Trash Archive.' };
    }

    const nowISO = new Date().toISOString();
    const { error: updErr } = await supabase
      .from('edcs_documents')
      .update({
        deleted_at: null,
        deleted_by: null,
        deleted_by_name: null,
        delete_reason: null,
        updated_at: nowISO,
        updated_by: auth.context.userId,
        updated_by_name: auth.context.fullName,
      })
      .eq('id', docId);

    if (updErr) throw new Error(updErr.message);

    const { error: auditErr } = await supabase.from('edcs_audit_trail').insert({
      document_id: docId,
      version_id: doc.current_version_id,
      version_label: doc.current_version_label,
      action: 'RESTORE',
      actor_type: 'USER',
      performed_by_id: auth.context.userId,
      performed_by_name: auth.context.fullName,
      performed_by_username: auth.context.username,
      created_at: nowISO,
      notes: 'Restored from Trash Archive',
    });
    if (auditErr) throw new Error(auditErr.message);

    revalidateEDCSPaths();
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to restore document.',
    };
  }
}

export async function hardDeleteEDCSDocument(
  docId: string,
  confirmedDocumentName: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requireEDCSPermission(EDCS_PERMISSIONS.HARD_DELETE);
  if (!auth.authorized || !auth.context) {
    return { success: false, error: auth.error || 'Unauthorized' };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('edcs_hard_delete_document', {
      p_document_id: docId,
      p_confirmed_name: (confirmedDocumentName || '').trim(),
    });

    if (error) {
      return { success: false, error: error.message };
    }

    const payloadObj = (data || {}) as {
      storage_items?: Array<{ storage_bucket?: string; storage_path?: string }>;
      storage_paths?: string[];
    };

    const storageTargets: StoredAttachmentTarget[] = Array.isArray(payloadObj.storage_items)
      ? payloadObj.storage_items
          .filter((item) => Boolean(item?.storage_path))
          .map((item) => ({
            storage_bucket: item.storage_bucket || 'edcs-documents-private',
            storage_path: String(item.storage_path),
          }))
      : Array.isArray(payloadObj.storage_paths)
        ? payloadObj.storage_paths.map((p) => ({
            storage_bucket: 'edcs-documents-private',
            storage_path: p,
          }))
        : [];

    await deleteEDCSStoredFiles(storageTargets);
    revalidateEDCSPaths();
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Permanent deletion failed.',
    };
  }
}

export async function getEDCSResourcesAndNextCode(): Promise<{
  success: boolean;
  resources: EDCSResourcesMap;
  nextSuggestedCode: string;
  schemaMissing?: boolean;
  error?: string;
}> {
  const emptyResources: EDCSResourcesMap = {
    companies: [],
    documentTypes: [],
    issuedBy: [],
    subjects: [],
    remarks: [],
  };

  const auth = await requireEDCSPermission([
    EDCS_PERMISSIONS.CREATE_SINGLE,
    EDCS_PERMISSIONS.IMPORT_BULK,
    EDCS_PERMISSIONS.EDIT,
    EDCS_PERMISSIONS.MANAGE_VIEW,
  ]);
  if (!auth.authorized) {
    return {
      success: false,
      resources: emptyResources,
      nextSuggestedCode: 'E.1.1',
      error: auth.error,
    };
  }

  try {
    const supabase = await createClient();
    const admin = createAdminClient();

    const [{ data: resRows, error: resErr }, { data: docRows, error: docErr }] =
      await Promise.all([
        supabase
          .from('edcs_resources')
          .select('category, value')
          .eq('is_active', true),
        admin
          .from('edcs_documents')
          .select('classification_code, company, document_type, issued_by, deleted_at'),
      ]);

    if (resErr) {
      if (isMissingSchemaError(resErr)) {
        return {
          success: false,
          resources: emptyResources,
          nextSuggestedCode: 'E.1.1',
          schemaMissing: true,
          error: 'EDCS database tables are not created in Supabase yet.',
        };
      }
      throw new Error(resErr.message);
    }
    if (docErr) {
      if (isMissingSchemaError(docErr)) {
        return {
          success: false,
          resources: emptyResources,
          nextSuggestedCode: 'E.1.1',
          schemaMissing: true,
          error: 'EDCS database tables are not created in Supabase yet.',
        };
      }
      throw new Error(docErr.message);
    }

    const savedByCat: EDCSResourcesMap = {
      companies: [],
      documentTypes: [],
      issuedBy: [],
      subjects: [],
      remarks: [],
    };
    for (const row of (resRows || []) as Array<{ category: EDCSResourceCategory; value: string }>) {
      if (savedByCat[row.category]) {
        savedByCat[row.category].push(row.value);
      }
    }

    const docs = (docRows || []) as Array<{
      classification_code: string;
      company: string;
      document_type: string;
      issued_by: string;
      deleted_at: string | null;
    }>;
    const activeDocs = docs.filter((d) => !d.deleted_at);

    const mergeLists = (saved: string[], fromDocs: string[]) => {
      const map = new Map<string, string>();
      for (const item of [...saved, ...fromDocs]) {
        const clean = (item || '').trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (!map.has(key)) map.set(key, clean);
      }
      return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
    };

    const resources: EDCSResourcesMap = {
      companies: mergeLists(
        savedByCat.companies,
        activeDocs.map((d) => d.company)
      ),
      documentTypes: mergeLists(
        savedByCat.documentTypes,
        activeDocs.map((d) => d.document_type)
      ),
      issuedBy: mergeLists(
        savedByCat.issuedBy,
        activeDocs.map((d) => d.issued_by)
      ),
      subjects: mergeLists(savedByCat.subjects, []),
      remarks: mergeLists(savedByCat.remarks, []),
    };

    const nextSuggestedCode = suggestNextClassificationCode(
      docs.map((d) => d.classification_code)
    );

    return { success: true, resources, nextSuggestedCode };
  } catch (err: unknown) {
    return {
      success: false,
      resources: emptyResources,
      nextSuggestedCode: 'E.1.1',
      error: err instanceof Error ? err.message : 'Failed to load EDCS resources.',
    };
  }
}

export async function addEDCSResourceItem(
  category: EDCSResourceCategory,
  value: string
): Promise<{ success: boolean; resources?: EDCSResourcesMap; error?: string }> {
  const auth = await requireEDCSPermission([
    EDCS_PERMISSIONS.CREATE_SINGLE,
    EDCS_PERMISSIONS.IMPORT_BULK,
    EDCS_PERMISSIONS.EDIT,
    EDCS_PERMISSIONS.ADMIN,
  ]);
  if (!auth.authorized || !auth.context) {
    return { success: false, error: auth.error || 'Unauthorized' };
  }

  const clean = value.trim();
  if (!clean) {
    return { success: false, error: 'Value cannot be empty.' };
  }

  try {
    const supabase = await createClient();
    await upsertResourceValues(supabase, auth.context.userId, [{ category, value: clean }]);
    revalidateEDCSPaths();
    const merged = await getEDCSResourcesAndNextCode();
    return { success: true, resources: merged.resources };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to add resource item.',
    };
  }
}

export async function updateEDCSResourceItem(
  category: EDCSResourceCategory,
  oldValue: string,
  newValue: string
): Promise<{ success: boolean; resources?: EDCSResourcesMap; error?: string }> {
  const auth = await requireEDCSPermission([
    EDCS_PERMISSIONS.CREATE_SINGLE,
    EDCS_PERMISSIONS.IMPORT_BULK,
    EDCS_PERMISSIONS.EDIT,
    EDCS_PERMISSIONS.ADMIN,
  ]);
  if (!auth.authorized || !auth.context) {
    return { success: false, error: auth.error || 'Unauthorized' };
  }

  const cleanNew = newValue.trim();
  if (!cleanNew) {
    return { success: false, error: 'New value cannot be empty.' };
  }

  try {
    const supabase = await createClient();
    const { data: existingRows } = await supabase
      .from('edcs_resources')
      .select('id, value')
      .eq('category', category);

    const target = (existingRows || []).find((r: { id: string; value: string }) => r.value === oldValue);
    const conflict = (existingRows || []).find(
      (r: { id: string; value: string }) =>
        r.value !== oldValue && r.value.trim().toLowerCase() === cleanNew.toLowerCase()
    );

    if (target) {
      if (conflict) {
        await supabase.from('edcs_resources').delete().eq('id', target.id);
      } else {
        const { error } = await supabase
          .from('edcs_resources')
          .update({ value: cleanNew })
          .eq('id', target.id);
        if (error) throw new Error(error.message);
      }
    } else if (!conflict) {
      await upsertResourceValues(supabase, auth.context.userId, [{ category, value: cleanNew }]);
    }

    revalidateEDCSPaths();
    const merged = await getEDCSResourcesAndNextCode();
    return { success: true, resources: merged.resources };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to update resource item.',
    };
  }
}

export async function deleteEDCSResourceItem(
  category: EDCSResourceCategory,
  value: string
): Promise<{ success: boolean; resources?: EDCSResourcesMap; error?: string }> {
  const auth = await requireEDCSPermission([
    EDCS_PERMISSIONS.CREATE_SINGLE,
    EDCS_PERMISSIONS.IMPORT_BULK,
    EDCS_PERMISSIONS.EDIT,
    EDCS_PERMISSIONS.ADMIN,
  ]);
  if (!auth.authorized) {
    return { success: false, error: auth.error || 'Unauthorized' };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase
      .from('edcs_resources')
      .delete()
      .eq('category', category)
      .eq('value', value);
    if (error) throw new Error(error.message);

    revalidateEDCSPaths();
    const merged = await getEDCSResourcesAndNextCode();
    return { success: true, resources: merged.resources };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to delete resource item.',
    };
  }
}

export async function bulkUpdateEDCSDocuments(
  docIds: string[],
  patch: {
    company?: string;
    documentType?: string;
    availability?: EDCSAvailability;
    issuedBy?: string;
    validUntil?: string | null;
    remarks?: string;
    editNote?: string;
  }
): Promise<{ success: boolean; updatedDocuments?: EDCSDocument[]; error?: string }> {
  const auth = await requireEDCSPermission(EDCS_PERMISSIONS.EDIT);
  if (!auth.authorized || !auth.context) {
    return { success: false, error: auth.error || 'Unauthorized' };
  }

  try {
    const cleanIds = Array.from(new Set(docIds.filter(Boolean)));
    if (cleanIds.length === 0) {
      return { success: false, error: 'No documents selected.' };
    }

    const supabase = await createClient();
    const { data: rawDocs, error: fetchErr } = await supabase
      .from('edcs_documents')
      .select('*')
      .in('id', cleanIds)
      .is('deleted_at', null);

    if (fetchErr) throw new Error(fetchErr.message);

    const existingDocs = await hydrateDocumentsFromDB(supabase, (rawDocs || []) as RawDocRow[]);
    const nowISO = new Date().toISOString();

    const trackedFields: Array<{
      patchKey: keyof typeof patch;
      docKey: keyof EDCSDocument;
      labelEn: string;
      labelAr: string;
    }> = [
      { patchKey: 'company', docKey: 'company', labelEn: 'Company', labelAr: 'الشركة' },
      { patchKey: 'documentType', docKey: 'documentType', labelEn: 'Document Type', labelAr: 'نوع الوثيقة' },
      { patchKey: 'availability', docKey: 'availability', labelEn: 'Availability', labelAr: 'توفر النسخة المحدثة' },
      { patchKey: 'issuedBy', docKey: 'issuedBy', labelEn: 'Issued By', labelAr: 'جهة الإصدار' },
      { patchKey: 'validUntil', docKey: 'validUntil', labelEn: 'Valid Till', labelAr: 'تاريخ الانتهاء' },
      { patchKey: 'remarks', docKey: 'remarks', labelEn: 'Remarks', labelAr: 'ملاحظات' },
    ];

    const updatedIds: string[] = [];

    for (const doc of existingDocs) {
      const updates: Record<string, unknown> = {};
      const verUpdates: Record<string, unknown> = {};
      const changes: EDCSFieldChange[] = [];

      for (const f of trackedFields) {
        if (patch[f.patchKey] === undefined) continue;
        const rawVal = patch[f.patchKey];
        const nextVal =
          f.patchKey === 'validUntil'
            ? rawVal
              ? String(rawVal).trim()
              : null
            : String(rawVal ?? '').trim();

        if ((f.patchKey === 'company' || f.patchKey === 'documentType') && !nextVal) {
          continue;
        }

        const prevRaw = doc[f.docKey];
        const prevStr =
          prevRaw === null || prevRaw === undefined || prevRaw === '' ? null : String(prevRaw);
        const nextStr = nextVal === null || nextVal === '' ? null : String(nextVal);

        if (prevStr !== nextStr) {
          changes.push({
            field: String(f.docKey),
            labelEn: f.labelEn,
            labelAr: f.labelAr,
            before: prevStr,
            after: nextStr,
          });
          if (f.patchKey === 'company' && nextVal) updates.company = nextVal;
          else if (f.patchKey === 'documentType' && nextVal) updates.document_type = nextVal;
          else if (f.patchKey === 'availability' && nextVal) {
            updates.availability = nextVal;
            verUpdates.availability = nextVal;
          } else if (f.patchKey === 'issuedBy') {
            updates.issued_by = nextVal ?? '';
            verUpdates.issued_by = nextVal ?? '';
          } else if (f.patchKey === 'validUntil') {
            updates.valid_until = nextVal;
            verUpdates.valid_until = nextVal;
          } else if (f.patchKey === 'remarks') {
            updates.remarks = nextVal ?? '';
            verUpdates.remarks = nextVal ?? '';
          }
        }
      }

      if (changes.length === 0) continue;

      updates.updated_at = nowISO;
      updates.updated_by = auth.context.userId;
      updates.updated_by_name = auth.context.fullName;

      const { error: docErr } = await supabase
        .from('edcs_documents')
        .update(updates)
        .eq('id', doc.id)
        .is('deleted_at', null);
      if (docErr) throw new Error(docErr.message);

      const currentVer = doc.versions.find((v) => v.isCurrent) || doc.versions[0];
      if (currentVer && Object.keys(verUpdates).length > 0) {
        const { error: verErr } = await supabase
          .from('edcs_document_versions')
          .update(verUpdates)
          .eq('id', currentVer.id);
        if (verErr) throw new Error(verErr.message);
      }

      const { error: auditErr } = await supabase.from('edcs_audit_trail').insert({
        document_id: doc.id,
        version_id: currentVer?.id || null,
        version_label: doc.currentVersionLabel,
        action: 'UPDATE',
        actor_type: 'USER',
        performed_by_id: auth.context.userId,
        performed_by_name: auth.context.fullName,
        performed_by_username: auth.context.username,
        created_at: nowISO,
        notes: patch.editNote?.trim() || `Bulk updated ${changes.length} field(s)`,
        changes,
      });
      if (auditErr) throw new Error(auditErr.message);

      updatedIds.push(doc.id);
    }

    revalidateEDCSPaths();

    if (updatedIds.length === 0) {
      return { success: true, updatedDocuments: existingDocs };
    }

    const { data: refreshedRows } = await supabase
      .from('edcs_documents')
      .select('*')
      .in('id', cleanIds)
      .is('deleted_at', null);

    const updatedDocuments = await hydrateDocumentsFromDB(
      supabase,
      (refreshedRows || []) as RawDocRow[]
    );
    return { success: true, updatedDocuments };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Bulk update failed.',
    };
  }
}

export async function bulkSoftDeleteEDCSDocuments(
  docIds: string[],
  reason?: string
): Promise<{ success: boolean; deletedCount: number; error?: string }> {
  const auth = await requireEDCSPermission(EDCS_PERMISSIONS.SOFT_DELETE);
  if (!auth.authorized || !auth.context) {
    return { success: false, deletedCount: 0, error: auth.error || 'Unauthorized' };
  }

  try {
    const cleanIds = Array.from(new Set(docIds.filter(Boolean)));
    if (cleanIds.length === 0) {
      return { success: false, deletedCount: 0, error: 'No documents selected.' };
    }

    const supabase = await createClient();
    const { data: targetDocs, error: fetchErr } = await supabase
      .from('edcs_documents')
      .select('id, current_version_id, current_version_label')
      .in('id', cleanIds)
      .is('deleted_at', null);

    if (fetchErr) throw new Error(fetchErr.message);
    if (!targetDocs || targetDocs.length === 0) {
      return { success: true, deletedCount: 0 };
    }

    const nowISO = new Date().toISOString();
    const targetIds = targetDocs.map((d: { id: string }) => d.id);

    const { error: updErr } = await supabase
      .from('edcs_documents')
      .update({
        deleted_at: nowISO,
        deleted_by: auth.context.userId,
        deleted_by_name: auth.context.fullName,
        delete_reason: reason?.trim() || null,
      })
      .in('id', targetIds)
      .is('deleted_at', null);
    if (updErr) throw new Error(updErr.message);

    const auditRows = targetDocs.map(
      (d: { id: string; current_version_id: string | null; current_version_label: string }) => ({
        document_id: d.id,
        version_id: d.current_version_id,
        version_label: d.current_version_label,
        action: 'SOFT_DELETE',
        actor_type: 'USER',
        performed_by_id: auth.context!.userId,
        performed_by_name: auth.context!.fullName,
        performed_by_username: auth.context!.username,
        created_at: nowISO,
        notes: reason?.trim() || 'Bulk moved to Trash History',
      })
    );

    const { error: auditErr } = await supabase.from('edcs_audit_trail').insert(auditRows);
    if (auditErr) throw new Error(auditErr.message);

    revalidateEDCSPaths();
    return { success: true, deletedCount: targetIds.length };
  } catch (err: unknown) {
    return {
      success: false,
      deletedCount: 0,
      error: err instanceof Error ? err.message : 'Bulk delete failed.',
    };
  }
}
