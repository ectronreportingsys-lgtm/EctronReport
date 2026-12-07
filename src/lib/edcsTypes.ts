export type EDCSAvailability = 'Available' | 'Unavailable' | 'Unspecified';

export type EDCSValidityStatus = 'Active' | 'Expiring Soon' | 'Expired' | 'No Expiry';

export type EDCSVersionSourceType = 'USER_CREATE' | 'USER_RENEW' | 'EXCEL_IMPORT';

export type EDCSAuditAction =
  | 'CREATE'
  | 'IMPORT'
  | 'UPDATE'
  | 'RENEW'
  | 'SOFT_DELETE'
  | 'RESTORE'
  | 'HARD_DELETE';

export type EDCSActorType = 'USER' | 'EXCEL_IMPORT' | 'SYSTEM';

export interface EDCSAttachment {
  id: string;
  documentId: string;
  versionId: string;
  fileName: string;
  fileSizeBytes: number;
  fileSizeLabel: string;
  mimeType: string;
  storagePath?: string;
  previewLocalPath?: string;
  uploadedAt: string;
  uploadedByName?: string | null;
}

export interface EDCSDocumentVersion {
  id: string;
  documentId: string;
  versionNumber: number;
  versionLabel: string;
  isCurrent: boolean;
  revision: number | null;
  reference: string;
  issuedBy: string;
  subject: string;
  availability: EDCSAvailability;
  issueDate: string | null;
  validUntil: string | null;
  sourceLastUpdated: string | null;
  remarks: string;
  notes?: string;
  sourceType: EDCSVersionSourceType;
  createdAt: string;
  createdByName?: string | null;
  attachments: EDCSAttachment[];
}

export interface EDCSFieldChange {
  field: string;
  labelEn: string;
  labelAr: string;
  before: string | null;
  after: string | null;
}

export type EDCSResourceCategory =
  | 'companies'
  | 'documentTypes'
  | 'issuedBy'
  | 'subjects'
  | 'remarks';

export interface EDCSResourcesMap {
  companies: string[];
  documentTypes: string[];
  issuedBy: string[];
  subjects: string[];
  remarks: string[];
}

export interface EDCSAuditEvent {
  id: string;
  documentId: string;
  versionId?: string | null;
  versionLabel?: string | null;
  action: EDCSAuditAction;
  actorType: EDCSActorType;
  performedById?: string | null;
  performedByName?: string | null;
  performedByUsername?: string | null;
  createdAt: string;
  notes?: string;
  changes?: EDCSFieldChange[];
  snapshot?: {
    versionNumber: number;
    versionLabel: string;
    revision: number | null;
    reference: string;
    issuedBy: string;
    subject: string;
    availability: EDCSAvailability;
    issueDate: string | null;
    validUntil: string | null;
    sourceLastUpdated: string | null;
    remarks: string;
  };
}

export interface EDCSDocument {
  id: string;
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
  currentVersionNumber: number;
  currentVersionLabel: string;
  versions: EDCSDocumentVersion[];
  events: EDCSAuditEvent[];
  createdAt: string;
  createdById?: string | null;
  createdByName?: string | null;
  updatedAt: string;
  updatedById?: string | null;
  updatedByName?: string | null;
  deletedAt?: string | null;
  deletedById?: string | null;
  deletedByName?: string | null;
  deleteReason?: string | null;
  importBatchId?: string | null;
  // Computed dynamically against Asia/Muscat today
  status: EDCSValidityStatus;
  daysUntilExpiry: number | null;
}

export interface EDCSTimelineNode {
  id: string;
  kind: 'USER_ACTION' | 'SOURCE_IMPORT' | 'COMPUTED_EXPIRY';
  action: EDCSAuditAction | 'VERSION_EXPIRY';
  titleEn: string;
  titleAr: string;
  subtitleEn: string;
  subtitleAr: string;
  dateISO: string;
  sortTimestamp: number;
  versionId?: string | null;
  versionLabel?: string | null;
  actorName?: string | null;
  actorUsername?: string | null;
  actorType: EDCSActorType | 'COMPUTED';
  notes?: string;
  changes?: EDCSFieldChange[];
  versionData?: EDCSDocumentVersion | null;
  isExpiredMilestone?: boolean;
}

/**
 * Suggests the next sequential classification code based on existing documents
 * (e.g. E.1.1..E.1.14 -> E.1.15; defaults to E.1.1 if no E.1.* codes exist).
 */
export function suggestNextClassificationCode(existingCodes: string[]): string {
  const normalizedSet = new Set(
    existingCodes.map((c) => c.trim().toLowerCase()).filter(Boolean)
  );

  // Detect dotted prefix pattern like E.1.14 -> prefix "E.1." + number 14
  const prefixCounts = new Map<string, { count: number; maxNum: number }>();

  for (const raw of existingCodes) {
    const code = raw.trim();
    const match = code.match(/^([A-Za-z]+(?:\.\d+)*\.)(\d+)$/);
    if (match) {
      const prefix = match[1];
      const num = Number(match[2]);
      const prev = prefixCounts.get(prefix) || { count: 0, maxNum: 0 };
      prefixCounts.set(prefix, {
        count: prev.count + 1,
        maxNum: Math.max(prev.maxNum, num),
      });
    }
  }

  let bestPrefix = 'E.1.';
  let nextNum = 1;

  if (prefixCounts.size > 0) {
    // Prefer the prefix with the most records (ties broken by highest maxNum)
    let topEntry: [string, { count: number; maxNum: number }] | null = null;
    for (const entry of prefixCounts.entries()) {
      if (
        !topEntry ||
        entry[1].count > topEntry[1].count ||
        (entry[1].count === topEntry[1].count && entry[1].maxNum > topEntry[1].maxNum)
      ) {
        topEntry = entry;
      }
    }
    if (topEntry) {
      bestPrefix = topEntry[0];
      nextNum = topEntry[1].maxNum + 1;
    }
  }

  let candidate = `${bestPrefix}${nextNum}`;
  while (normalizedSet.has(candidate.toLowerCase())) {
    nextNum++;
    candidate = `${bestPrefix}${nextNum}`;
  }
  return candidate;
}

/**
 * Returns today's calendar date (YYYY-MM-DD) in Asia/Muscat timezone (UTC+4).
 */
export function getMuscatTodayISO(referenceDate: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Muscat',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(referenceDate);
}

/**
 * Computes days until expiry and validity classification relative to today in Asia/Muscat.
 * Rules:
 * - No validUntil -> 'No Expiry' (daysUntilExpiry = null)
 * - days < 0 -> 'Expired'
 * - 0 <= days <= 14 -> 'Expiring Soon'
 * - days > 14 -> 'Active'
 */
export function computeValidityStatus(
  validUntil?: string | null,
  referenceTodayISO?: string
): {
  status: EDCSValidityStatus;
  daysUntilExpiry: number | null;
} {
  if (!validUntil || !validUntil.trim()) {
    return { status: 'No Expiry', daysUntilExpiry: null };
  }

  const cleanDate = validUntil.trim().slice(0, 10);
  const match = cleanDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return { status: 'No Expiry', daysUntilExpiry: null };
  }

  const todayISO = referenceTodayISO || getMuscatTodayISO();
  const [tY, tM, tD] = todayISO.split('-').map(Number);
  const expY = Number(match[1]);
  const expM = Number(match[2]);
  const expD = Number(match[3]);

  const todayUtc = Date.UTC(tY, tM - 1, tD);
  const expiryUtc = Date.UTC(expY, expM - 1, expD);
  const diffDays = Math.round((expiryUtc - todayUtc) / 86400000);

  if (diffDays < 0) {
    return { status: 'Expired', daysUntilExpiry: diffDays };
  }
  if (diffDays <= 14) {
    return { status: 'Expiring Soon', daysUntilExpiry: diffDays };
  }
  return { status: 'Active', daysUntilExpiry: diffDays };
}

/**
 * Uses Subject as the display title whenever present; otherwise falls back to Document Type.
 */
export function getDocumentDisplayTitle(doc: {
  subject?: string | null;
  documentType?: string | null;
}): string {
  const subj = (doc.subject || '').trim();
  if (subj) return subj;
  return (doc.documentType || '').trim() || 'Untitled Document';
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function buildTimelineEntries(doc: EDCSDocument): EDCSTimelineNode[] {
  const nodes: EDCSTimelineNode[] = [];
  const versionMap = new Map<string, EDCSDocumentVersion>();
  for (const v of doc.versions || []) {
    versionMap.set(v.id, v);
  }

  const todayISO = getMuscatTodayISO();

  // 1. Add user & Excel import events
  for (const ev of doc.events || []) {
    const matchedVersion = ev.versionId ? versionMap.get(ev.versionId) || null : null;
    const isImport = ev.actorType === 'EXCEL_IMPORT' || ev.action === 'IMPORT';

    let titleEn = 'Document Event';
    let titleAr = 'حدث على الوثيقة';
    let subtitleEn = '';
    let subtitleAr = '';

    switch (ev.action) {
      case 'CREATE':
        titleEn = `Initial Version Created (${ev.versionLabel || 'v1'})`;
        titleAr = `إنشاء الإصدار الأول (${ev.versionLabel || 'v1'})`;
        subtitleEn = ev.performedByName
          ? `Created by ${ev.performedByName}`
          : 'Created in EDCS';
        subtitleAr = ev.performedByName
          ? `أنشئت بواسطة ${ev.performedByName}`
          : 'تم الإنشاء في النظام';
        break;
      case 'IMPORT':
        titleEn = `Imported Version (${ev.versionLabel || 'v1'})`;
        titleAr = `إصدار مستورد من Excel (${ev.versionLabel || 'v1'})`;
        subtitleEn = matchedVersion?.sourceLastUpdated
          ? `Source Last Updated: ${matchedVersion.sourceLastUpdated} (No user specified in source)`
          : 'Imported from Excel source (No user specified in source)';
        subtitleAr = matchedVersion?.sourceLastUpdated
          ? `تاريخ التحديث في المصدر: ${matchedVersion.sourceLastUpdated} (لم يحدد المصدر مستخدماً)`
          : 'مستورد من ملف Excel (لم يحدد المصدر مستخدماً)';
        break;
      case 'RENEW':
        titleEn = `Document Renewed (${ev.versionLabel || ''})`;
        titleAr = `تجديد الوثيقة (${ev.versionLabel || ''})`;
        subtitleEn = ev.performedByName
          ? `Renewed by ${ev.performedByName}`
          : 'Renewed by user';
        subtitleAr = ev.performedByName
          ? `تم التجديد بواسطة ${ev.performedByName}`
          : 'تم التجديد بواسطة مستخدم';
        break;
      case 'UPDATE':
        titleEn = `Metadata Updated (${ev.changes?.length || 0} fields)`;
        titleAr = `تعديل البيانات (${ev.changes?.length || 0} حقول)`;
        subtitleEn = ev.performedByName
          ? `Updated by ${ev.performedByName}`
          : 'Updated by user';
        subtitleAr = ev.performedByName
          ? `تم التعديل بواسطة ${ev.performedByName}`
          : 'تم التعديل بواسطة مستخدم';
        break;
      case 'SOFT_DELETE':
        titleEn = 'Moved to Trash Archive';
        titleAr = 'نقل إلى أرشيف المحذوفات';
        subtitleEn = ev.performedByName
          ? `Deleted by ${ev.performedByName}`
          : 'Soft deleted';
        subtitleAr = ev.performedByName
          ? `حُذفت بواسطة ${ev.performedByName}`
          : 'تم النقل للمحذوفات';
        break;
      case 'RESTORE':
        titleEn = 'Restored from Trash';
        titleAr = 'استعادة من المحذوفات';
        subtitleEn = ev.performedByName
          ? `Restored by ${ev.performedByName}`
          : 'Restored to active registry';
        subtitleAr = ev.performedByName
          ? `استُعيدت بواسطة ${ev.performedByName}`
          : 'تمت الاستعادة للسجل النشط';
        break;
      default:
        break;
    }

    const displayDate = isImport
      ? matchedVersion?.sourceLastUpdated || matchedVersion?.issueDate || ev.createdAt
      : ev.createdAt;

    const ts = Date.parse(displayDate) || Date.parse(ev.createdAt) || 0;

    nodes.push({
      id: ev.id,
      kind: isImport ? 'SOURCE_IMPORT' : 'USER_ACTION',
      action: ev.action,
      titleEn,
      titleAr,
      subtitleEn,
      subtitleAr,
      dateISO: displayDate,
      sortTimestamp: ts,
      versionId: ev.versionId,
      versionLabel: ev.versionLabel || matchedVersion?.versionLabel || null,
      actorName: isImport ? null : ev.performedByName || null,
      actorUsername: isImport ? null : ev.performedByUsername || null,
      actorType: ev.actorType,
      notes: ev.notes,
      changes: ev.changes,
      versionData: matchedVersion,
    });
  }

  // 2. Add computed expiry milestones for every version that has a validUntil date
  for (const ver of doc.versions || []) {
    if (!ver.validUntil) continue;
    const isPast = ver.validUntil < todayISO;
    const ts = Date.parse(`${ver.validUntil}T23:59:59+04:00`) || 0;

    nodes.push({
      id: `expiry-${ver.id}`,
      kind: 'COMPUTED_EXPIRY',
      action: 'VERSION_EXPIRY',
      titleEn: isPast
        ? `Version ${ver.versionLabel} Expired`
        : `Version ${ver.versionLabel} Expiry Date`,
      titleAr: isPast
        ? `انتهاء صلاحية الإصدار ${ver.versionLabel}`
        : `تاريخ انتهاء الإصدار ${ver.versionLabel}`,
      subtitleEn: `Computed from version Valid Till (${ver.validUntil})`,
      subtitleAr: `محسوب تلقائياً من تاريخ انتهاء الإصدار (${ver.validUntil})`,
      dateISO: ver.validUntil,
      sortTimestamp: ts,
      versionId: ver.id,
      versionLabel: ver.versionLabel,
      actorName: null,
      actorUsername: null,
      actorType: 'COMPUTED',
      notes: ver.remarks || undefined,
      versionData: ver,
      isExpiredMilestone: isPast,
    });
  }

  // Sort newest / active / last update first, oldest at the bottom
  return nodes.sort((a, b) => {
    if (b.sortTimestamp !== a.sortTimestamp) {
      return b.sortTimestamp - a.sortTimestamp;
    }
    const verDiff = (b.versionData?.versionNumber || 0) - (a.versionData?.versionNumber || 0);
    if (verDiff !== 0) return verDiff;
    return 0;
  });
}
