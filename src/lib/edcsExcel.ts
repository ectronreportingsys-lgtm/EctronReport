import * as XLSX from 'xlsx';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import {
  EDCSAvailability,
  EDCSValidityStatus,
  computeValidityStatus,
  getMuscatTodayISO,
} from '@/lib/edcsTypes';

export interface ParsedEDCSAttachmentMatch {
  requestedName: string;
  matchedEntryPath?: string;
  fileName?: string;
  sizeBytes?: number;
  mimeType?: string;
  status: 'matched' | 'missing_in_zip' | 'duplicate_in_zip' | 'zip_not_uploaded';
}

export interface ParsedEDCSRow {
  rowNumber: number; // 1-based Excel row number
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
  attachmentFileNames: string[];
  attachmentMatches: ParsedEDCSAttachmentMatch[];
  computedStatus: EDCSValidityStatus;
  computedDaysUntilExpiry: number | null;
  errors: string[];
  errorsAr: string[];
  conflictType: 'none' | 'duplicate_in_file' | 'exists_in_system' | 'exists_in_trash';
  conflictDetails?: string;
  conflictDetailsAr?: string;
  selected: boolean;
}

export interface EDCSExcelParseResult {
  sheetName: string;
  headerRowNumber: number;
  sheetTitle?: string;
  rows: ParsedEDCSRow[];
  ignoredUntitledColumns: Array<{
    columnLetter: string;
    rowCount: number;
    sampleValues: string[];
    affectedCodes: string[];
  }>;
  ignoredStrayRows: Array<{
    rowNumber: number;
    value: string;
  }>;
  hasAttachmentColumn: boolean;
  totalRequestedAttachments: number;
  fatalError?: string;
}

export interface ZIPIndexResult {
  filesByName: Map<
    string,
    Array<{ entryPath: string; fileName: string; sizeBytes: number; mimeType: string }>
  >;
  totalFiles: number;
  duplicateNames: string[];
}

function normalizeHeader(val: unknown): string {
  return String(val ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function getCellText(cell: XLSX.CellObject | undefined): string {
  if (!cell || cell.v === undefined || cell.v === null) return '';
  if (cell.t === 's') {
    return String(cell.v).trim();
  }
  if (cell.t === 'n') {
    // Preserve leading zeros if formatted as zero-padded text/pattern, otherwise keep clean number string
    const rawStr = String(cell.v).trim();
    const formatted = cell.w ? String(cell.w).trim() : '';
    if (formatted && /^0\d+/.test(formatted) && formatted.replace(/^0+/, '') === rawStr) {
      return formatted;
    }
    return rawStr;
  }
  if (cell.t === 'b') {
    return cell.v ? 'TRUE' : 'FALSE';
  }
  return String(cell.w ?? cell.v ?? '').trim();
}

function isValidCalendarDate(y: number, m: number, d: number): boolean {
  if (y < 1900 || y > 2199 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function toISODate(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function parseExcelDateCell(
  cell: XLSX.CellObject | undefined,
  fieldLabelEn: string,
  fieldLabelAr: string,
  rowNumber: number
): { value: string | null; errorEn?: string; errorAr?: string } {
  if (!cell || cell.v === undefined || cell.v === null) {
    return { value: null };
  }

  if (cell.t === 'n' && typeof cell.v === 'number') {
    const parsed = XLSX.SSF.parse_date_code(cell.v);
    if (parsed && isValidCalendarDate(parsed.y, parsed.m, parsed.d)) {
      return { value: toISODate(parsed.y, parsed.m, parsed.d) };
    }
    return {
      value: null,
      errorEn: `Row ${rowNumber}: Invalid ${fieldLabelEn} serial value (${cell.v})`,
      errorAr: `صف ${rowNumber}: تاريخ غير صالح في حقل ${fieldLabelAr} (${cell.v})`,
    };
  }

  if (cell.t === 'd' && cell.v instanceof Date) {
    const dt = cell.v;
    const y = dt.getFullYear();
    const m = dt.getMonth() + 1;
    const d = dt.getDate();
    if (isValidCalendarDate(y, m, d)) {
      return { value: toISODate(y, m, d) };
    }
  }

  const raw = getCellText(cell);
  if (!raw || raw === '-' || raw === '—' || raw === '–' || raw.toLowerCase() === 'n/a') {
    return { value: null };
  }

  // Strip time portion like "2026-05-13 00:00:00" or "2026-05-13T00:00:00Z"
  const datePart = raw.split(/[T\s]+/)[0].trim();

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = datePart.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (isValidCalendarDate(y, m, d)) {
      return { value: toISODate(y, m, d) };
    }
    return {
      value: null,
      errorEn: `Row ${rowNumber}: Invalid ${fieldLabelEn} ("${raw}")`,
      errorAr: `صف ${rowNumber}: تاريخ غير صالح في حقل ${fieldLabelAr} ("${raw}")`,
    };
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = datePart.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const first = Number(dmyMatch[1]);
    const second = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    // Prefer DD/MM/YYYY unless second > 12 and first <= 12
    const d = second > 12 && first <= 12 ? second : first;
    const m = second > 12 && first <= 12 ? first : second;
    if (isValidCalendarDate(y, m, d)) {
      return { value: toISODate(y, m, d) };
    }
    return {
      value: null,
      errorEn: `Row ${rowNumber}: Invalid ${fieldLabelEn} ("${raw}")`,
      errorAr: `صف ${rowNumber}: تاريخ غير صالح في حقل ${fieldLabelAr} ("${raw}")`,
    };
  }

  return {
    value: null,
    errorEn: `Row ${rowNumber}: Unrecognized ${fieldLabelEn} format ("${raw}")`,
    errorAr: `صف ${rowNumber}: تنسيق تاريخ غير صالح في حقل ${fieldLabelAr} ("${raw}")`,
  };
}

function parseRevisionCell(
  cell: XLSX.CellObject | undefined,
  rowNumber: number
): { value: number | null; errorEn?: string; errorAr?: string } {
  if (!cell || cell.v === undefined || cell.v === null) {
    return { value: null };
  }
  if (cell.t === 'n' && typeof cell.v === 'number') {
    if (Number.isInteger(cell.v) && cell.v >= 0) {
      return { value: cell.v };
    }
    return {
      value: null,
      errorEn: `Row ${rowNumber}: Invalid Revision (${cell.v})`,
      errorAr: `صف ${rowNumber}: قيمة مراجعة غير صالحة (${cell.v})`,
    };
  }
  const raw = getCellText(cell);
  if (!raw || raw === '-' || raw === '—') {
    return { value: null };
  }
  if (/^\d+$/.test(raw)) {
    return { value: Number(raw) };
  }
  return {
    value: null,
    errorEn: `Row ${rowNumber}: Revision must be a whole number >= 0 ("${raw}")`,
    errorAr: `صف ${rowNumber}: رقم المراجعة يجب أن يكون عدداً صحيحاً 0 أو أكثر ("${raw}")`,
  };
}

function normalizeAvailability(raw: string): EDCSAvailability {
  const lower = raw.trim().toLowerCase();
  if (!lower || lower === '-' || lower === '—') return 'Unspecified';
  if (lower === 'available' || lower === 'yes' || lower === 'متوفر') return 'Available';
  if (lower === 'unavailable' || lower === 'not available' || lower === 'no' || lower === 'غير متوفر') {
    return 'Unavailable';
  }
  return 'Unspecified';
}

const HEADER_ALIASES: Record<string, string> = {
  'classification code': 'classificationCode',
  'company': 'company',
  'document type': 'documentType',
  'updated document avilable or not?': 'availability', // Exact spelling from attached master list
  'updated document available or not?': 'availability',
  'updated document avilable or not': 'availability',
  'updated document available or not': 'availability',
  'availability': 'availability',
  'reference': 'reference',
  'issued by': 'issuedBy',
  'subject': 'subject',
  'revision': 'revision',
  'date of issue': 'issueDate',
  'issue date': 'issueDate',
  'valid till': 'validUntil',
  'valid until': 'validUntil',
  'expiry date': 'validUntil',
  'expiry in days': 'expiryInDays',
  'last updated': 'sourceLastUpdated',
  'remarks': 'remarks',
  'attachment files': 'attachmentFiles',
  'attachments': 'attachmentFiles',
};

export function parseEDCSExcelBuffer(
  buffer: ArrayBuffer,
  existingActiveCodes: Set<string> = new Set(),
  existingTrashedCodes: Set<string> = new Set()
): EDCSExcelParseResult {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: false, raw: true });
  if (!wb.SheetNames || wb.SheetNames.length === 0) {
    return {
      sheetName: '',
      headerRowNumber: 0,
      rows: [],
      ignoredUntitledColumns: [],
      ignoredStrayRows: [],
      hasAttachmentColumn: false,
      totalRequestedAttachments: 0,
      fatalError: 'Workbook contains no sheets.',
    };
  }

  const preferredSheet =
    wb.SheetNames.find((s) => s.trim().toLowerCase() === 'certificates & permits') ||
    wb.SheetNames[0];
  const ws = wb.Sheets[preferredSheet];

  if (!ws || !ws['!ref']) {
    return {
      sheetName: preferredSheet,
      headerRowNumber: 0,
      rows: [],
      ignoredUntitledColumns: [],
      ignoredStrayRows: [],
      hasAttachmentColumn: false,
      totalRequestedAttachments: 0,
      fatalError: `Worksheet "${preferredSheet}" is empty.`,
    };
  }

  const range = XLSX.utils.decode_range(ws['!ref']);

  // Locate header row in first 10 rows
  let headerRowIdx = -1;
  const colToField = new Map<number, string>();

  for (let r = range.s.r; r <= Math.min(range.e.r, range.s.r + 10); r++) {
    const candidateMap = new Map<number, string>();
    for (let c = range.s.c; c <= range.e.c; c++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      const norm = normalizeHeader(getCellText(cell));
      if (norm && HEADER_ALIASES[norm]) {
        candidateMap.set(c, HEADER_ALIASES[norm]);
      }
    }
    const foundFields = new Set(candidateMap.values());
    if (foundFields.has('classificationCode') && foundFields.has('company') && foundFields.has('documentType')) {
      headerRowIdx = r;
      candidateMap.forEach((v, k) => colToField.set(k, v));
      break;
    }
  }

  if (headerRowIdx === -1) {
    return {
      sheetName: preferredSheet,
      headerRowNumber: 0,
      rows: [],
      ignoredUntitledColumns: [],
      ignoredStrayRows: [],
      hasAttachmentColumn: false,
      totalRequestedAttachments: 0,
      fatalError:
        'Could not locate required header row with "Classification Code", "Company", and "Document Type".',
    };
  }

  // Extract optional title from row above header
  let sheetTitle: string | undefined;
  if (headerRowIdx > range.s.r) {
    const titleCell = ws[XLSX.utils.encode_cell({ r: range.s.r, c: range.s.c })];
    const titleTxt = getCellText(titleCell);
    if (titleTxt) sheetTitle = titleTxt;
  }

  // Identify untitled columns that have non-empty values below headerRowIdx (e.g. Col N with "Done")
  const untitledColumns: number[] = [];
  for (let c = range.s.c; c <= range.e.c; c++) {
    const headerCell = ws[XLSX.utils.encode_cell({ r: headerRowIdx, c })];
    const headerText = getCellText(headerCell);
    if (!headerText && !colToField.has(c)) {
      untitledColumns.push(c);
    }
  }

  const untitledColTracker = new Map<
    number,
    { values: Set<string>; count: number; codes: string[] }
  >();
  untitledColumns.forEach((c) =>
    untitledColTracker.set(c, { values: new Set(), count: 0, codes: [] })
  );

  // Build reverse field -> column index map
  const fieldToCol = new Map<string, number>();
  colToField.forEach((field, colIdx) => {
    if (!fieldToCol.has(field)) fieldToCol.set(field, colIdx);
  });

  const rows: ParsedEDCSRow[] = [];
  const ignoredStrayRows: Array<{ rowNumber: number; value: string }> = [];
  const seenInFile = new Map<string, number>();
  const todayISO = getMuscatTodayISO();

  const normalizedActive = new Set(Array.from(existingActiveCodes).map((c) => c.trim().toLowerCase()));
  const normalizedTrashed = new Set(Array.from(existingTrashedCodes).map((c) => c.trim().toLowerCase()));

  for (let r = headerRowIdx + 1; r <= range.e.r; r++) {
    const excelRowNum = r + 1;

    // Check if entire row is empty
    let rowHasAnyValue = false;
    for (let c = range.s.c; c <= range.e.c; c++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      if (getCellText(cell) !== '') {
        rowHasAnyValue = true;
        break;
      }
    }
    if (!rowHasAnyValue) continue;

    const getFieldCell = (field: string): XLSX.CellObject | undefined => {
      const c = fieldToCol.get(field);
      if (c === undefined) return undefined;
      return ws[XLSX.utils.encode_cell({ r, c })];
    };

    const classificationCode = getCellText(getFieldCell('classificationCode'));
    const company = getCellText(getFieldCell('company'));
    const documentType = getCellText(getFieldCell('documentType'));
    const availabilityRaw = getCellText(getFieldCell('availability'));
    const reference = getCellText(getFieldCell('reference'));
    const issuedBy = getCellText(getFieldCell('issuedBy'));
    const subject = getCellText(getFieldCell('subject'));
    const remarks = getCellText(getFieldCell('remarks'));
    const attachmentRaw = getCellText(getFieldCell('attachmentFiles'));

    // Detect isolated stray numeric cell (like A192: 245) with all other fields empty
    const hasOnlyCodeCell =
      Boolean(classificationCode) &&
      /^\d+$/.test(classificationCode) &&
      !company &&
      !documentType &&
      !availabilityRaw &&
      !reference &&
      !issuedBy &&
      !subject &&
      !remarks &&
      !attachmentRaw &&
      !getCellText(getFieldCell('revision')) &&
      !getCellText(getFieldCell('issueDate')) &&
      !getCellText(getFieldCell('validUntil')) &&
      !getCellText(getFieldCell('sourceLastUpdated'));

    if (hasOnlyCodeCell) {
      ignoredStrayRows.push({ rowNumber: excelRowNum, value: classificationCode });
      continue;
    }

    // Track untitled column values (like Col N = "Done")
    for (const c of untitledColumns) {
      const val = getCellText(ws[XLSX.utils.encode_cell({ r, c })]);
      if (val) {
        const entry = untitledColTracker.get(c)!;
        entry.count++;
        entry.values.add(val);
        if (classificationCode) entry.codes.push(classificationCode);
      }
    }

    const errors: string[] = [];
    const errorsAr: string[] = [];

    if (!classificationCode) {
      errors.push(`Row ${excelRowNum}: Missing Classification Code`);
      errorsAr.push(`صف ${excelRowNum}: رمز التصنيف (Classification Code) مفقود`);
    }
    if (!company) {
      errors.push(`Row ${excelRowNum}: Missing Company`);
      errorsAr.push(`صف ${excelRowNum}: اسم الشركة (Company) مفقود`);
    }
    if (!documentType) {
      errors.push(`Row ${excelRowNum}: Missing Document Type`);
      errorsAr.push(`صف ${excelRowNum}: نوع الوثيقة (Document Type) مفقود`);
    }

    const revRes = parseRevisionCell(getFieldCell('revision'), excelRowNum);
    if (revRes.errorEn) errors.push(revRes.errorEn);
    if (revRes.errorAr) errorsAr.push(revRes.errorAr);

    const issueRes = parseExcelDateCell(
      getFieldCell('issueDate'),
      'Date of Issue',
      'تاريخ الإصدار',
      excelRowNum
    );
    if (issueRes.errorEn) errors.push(issueRes.errorEn);
    if (issueRes.errorAr) errorsAr.push(issueRes.errorAr);

    const validTillRes = parseExcelDateCell(
      getFieldCell('validUntil'),
      'Valid Till',
      'تاريخ الانتهاء',
      excelRowNum
    );
    if (validTillRes.errorEn) errors.push(validTillRes.errorEn);
    if (validTillRes.errorAr) errorsAr.push(validTillRes.errorAr);

    const lastUpdatedRes = parseExcelDateCell(
      getFieldCell('sourceLastUpdated'),
      'Last Updated',
      'تاريخ التحديث في المصدر',
      excelRowNum
    );
    if (lastUpdatedRes.errorEn) errors.push(lastUpdatedRes.errorEn);
    if (lastUpdatedRes.errorAr) errorsAr.push(lastUpdatedRes.errorAr);

    const availability = normalizeAvailability(availabilityRaw);

    // Compute expiry dynamically in Asia/Muscat timezone, ignoring stored Excel Column K
    const { status: computedStatus, daysUntilExpiry: computedDaysUntilExpiry } =
      computeValidityStatus(validTillRes.value, todayISO);

    // Attachment filenames (semicolon separated)
    const attachmentFileNames = attachmentRaw
      ? attachmentRaw
          .split(';')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const attachmentMatches: ParsedEDCSAttachmentMatch[] = attachmentFileNames.map((name) => ({
      requestedName: name,
      status: 'zip_not_uploaded',
    }));

    // Conflict / duplicate checks on Classification Code
    let conflictType: ParsedEDCSRow['conflictType'] = 'none';
    let conflictDetails: string | undefined;
    let conflictDetailsAr: string | undefined;

    if (classificationCode) {
      const codeKey = classificationCode.trim().toLowerCase();
      if (seenInFile.has(codeKey)) {
        const firstRow = seenInFile.get(codeKey)!;
        conflictType = 'duplicate_in_file';
        conflictDetails = `Duplicate Classification Code "${classificationCode}" in file (first seen on Row ${firstRow}).`;
        conflictDetailsAr = `رمز تصنيف مكرر "${classificationCode}" داخل الملف (ظهر أولاً في الصف ${firstRow}).`;
      } else {
        seenInFile.set(codeKey, excelRowNum);
        if (normalizedActive.has(codeKey)) {
          conflictType = 'exists_in_system';
          conflictDetails = `Classification Code "${classificationCode}" already exists in the system (will not auto-overwrite).`;
          conflictDetailsAr = `رمز التصنيف "${classificationCode}" موجود مسبقاً في النظام (لن يتم استبداله تلقائياً).`;
        } else if (normalizedTrashed.has(codeKey)) {
          conflictType = 'exists_in_trash';
          conflictDetails = `Classification Code "${classificationCode}" exists in Trash Archive.`;
          conflictDetailsAr = `رمز التصنيف "${classificationCode}" موجود في أرشيف المحذوفات.`;
        }
      }
    }

    const isClean = errors.length === 0 && conflictType === 'none';

    rows.push({
      rowNumber: excelRowNum,
      classificationCode,
      company,
      documentType,
      availability,
      reference,
      issuedBy,
      subject,
      revision: revRes.value,
      issueDate: issueRes.value,
      validUntil: validTillRes.value,
      sourceLastUpdated: lastUpdatedRes.value,
      remarks,
      attachmentFileNames,
      attachmentMatches,
      computedStatus,
      computedDaysUntilExpiry,
      errors,
      errorsAr,
      conflictType,
      conflictDetails,
      conflictDetailsAr,
      selected: isClean,
    });
  }

  const ignoredUntitledColumns = Array.from(untitledColTracker.entries())
    .filter(([, info]) => info.count > 0)
    .map(([colIdx, info]) => ({
      columnLetter: XLSX.utils.encode_col(colIdx),
      rowCount: info.count,
      sampleValues: Array.from(info.values),
      affectedCodes: info.codes,
    }));

  return {
    sheetName: preferredSheet,
    headerRowNumber: headerRowIdx + 1,
    sheetTitle,
    rows,
    ignoredUntitledColumns,
    ignoredStrayRows,
    hasAttachmentColumn: fieldToCol.has('attachmentFiles'),
    totalRequestedAttachments: rows.reduce((sum, r) => sum + r.attachmentFileNames.length, 0),
  };
}

export function inferMimeTypeFromName(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.doc')) return 'application/msword';
  if (lower.endsWith('.docx')) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  if (lower.endsWith('.xls')) return 'application/vnd.ms-excel';
  if (lower.endsWith('.xlsx')) {
    return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  }
  return 'application/octet-stream';
}

export async function indexZipAttachments(
  zipBuffer: ArrayBuffer
): Promise<{ zip: JSZip; index: ZIPIndexResult }> {
  const zip = await JSZip.loadAsync(zipBuffer);
  const filesByName = new Map<
    string,
    Array<{ entryPath: string; fileName: string; sizeBytes: number; mimeType: string }>
  >();

  let totalFiles = 0;

  const entries = Object.values(zip.files);
  for (const entry of entries) {
    if (entry.dir) continue;
    // Skip macOS metadata entries
    if (entry.name.startsWith('__MACOSX/') || entry.name.split('/').pop()?.startsWith('._')) {
      continue;
    }
    const baseName = entry.name.split('/').pop() || entry.name;
    const key = baseName.trim().toLowerCase();
    // Compute uncompressed size safely via uint8array if needed
    const data = await entry.async('uint8array');
    const sizeBytes = data.byteLength;
    const mimeType = inferMimeTypeFromName(baseName);

    const list = filesByName.get(key) || [];
    list.push({
      entryPath: entry.name,
      fileName: baseName,
      sizeBytes,
      mimeType,
    });
    filesByName.set(key, list);
    totalFiles++;
  }

  const duplicateNames: string[] = [];
  filesByName.forEach((list) => {
    if (list.length > 1) {
      duplicateNames.push(list[0].fileName);
    }
  });

  return {
    zip,
    index: { filesByName, totalFiles, duplicateNames },
  };
}

export function applyZipMatchesToRows(
  rows: ParsedEDCSRow[],
  zipIndex: ZIPIndexResult | null
): ParsedEDCSRow[] {
  return rows.map((row) => {
    if (row.attachmentFileNames.length === 0) {
      return {
        ...row,
        attachmentMatches: [],
      };
    }

    const matches: ParsedEDCSAttachmentMatch[] = row.attachmentFileNames.map((reqName) => {
      if (!zipIndex) {
        return {
          requestedName: reqName,
          status: 'zip_not_uploaded',
        };
      }
      const found = zipIndex.filesByName.get(reqName.trim().toLowerCase());
      if (!found || found.length === 0) {
        return {
          requestedName: reqName,
          status: 'missing_in_zip',
        };
      }
      if (found.length > 1) {
        return {
          requestedName: reqName,
          status: 'duplicate_in_zip',
        };
      }
      return {
        requestedName: reqName,
        matchedEntryPath: found[0].entryPath,
        fileName: found[0].fileName,
        sizeBytes: found[0].sizeBytes,
        mimeType: found[0].mimeType,
        status: 'matched',
      };
    });

    const hasAttachmentIssue = matches.some((m) => m.status !== 'matched');
    const isClean = row.errors.length === 0 && row.conflictType === 'none' && !hasAttachmentIssue;

    return {
      ...row,
      attachmentMatches: matches,
      selected: isClean ? row.selected : false,
    };
  });
}

export async function generateEDCSTemplateBuffer(): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ECTRON Document Control System (EDCS)';
  wb.created = new Date();

  const ws = wb.addWorksheet('Certificates & Permits');

  // Row 1: General Title & Date
  ws.getCell('A1').value = 'ECTRON - CERTIFICATES & PERMITS';
  ws.getCell('A1').font = { bold: true, size: 13, color: { argb: 'FF173B63' } };
  ws.getCell('L1').value = getMuscatTodayISO();
  ws.getCell('L1').font = { italic: true, size: 10, color: { argb: 'FF475569' } };

  // Row 2: Column Headers (A to M + optional Attachment Files in N)
  const headers = [
    'Classification Code',
    'Company',
    'Document Type',
    'Updated Document Avilable or not?',
    'Reference',
    'Issued By',
    'Subject',
    'Revision',
    'Date of Issue',
    'Valid Till',
    'Expiry in Days',
    'Last Updated',
    'Remarks',
    'Attachment Files',
  ];

  const headerRow = ws.getRow(2);
  headerRow.values = headers;
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF173B63' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF0F766E' } },
      bottom: { style: 'medium', color: { argb: 'FF14B8A6' } },
      left: { style: 'thin', color: { argb: 'FF334155' } },
      right: { style: 'thin', color: { argb: 'FF334155' } },
    };
  });

  // Example row 3 (clearly marked as example/template guide)
  const exampleRow = ws.getRow(3);
  exampleRow.values = [
    'E.1.100',
    'PSM',
    'Commercial Registration',
    'Available',
    '01523-2026',
    'Ministry of Commerce & Industry',
    'Example: Commercial Registration Certificate',
    0,
    '2026-01-15',
    '2027-01-14',
    '',
    '2026-02-01',
    'Replace or remove this example row before importing',
    'example_cert.pdf; appendix.pdf',
  ];
  exampleRow.eachCell((cell, colNumber) => {
    cell.font = { size: 10, color: { argb: 'FF334155' }, italic: true };
    if (colNumber === 5) {
      cell.numFmt = '@'; // Text format for Reference
    }
  });

  const widths = [20, 24, 28, 30, 22, 32, 40, 12, 16, 16, 16, 16, 36, 34];
  widths.forEach((w, idx) => {
    ws.getColumn(idx + 1).width = w;
  });

  // Force Reference column (E) as text format
  ws.getColumn(5).numFmt = '@';

  // Instructions sheet
  const infoSheet = wb.addWorksheet('Import Guide');
  infoSheet.getColumn(1).width = 32;
  infoSheet.getColumn(2).width = 80;
  infoSheet.addRows([
    ['Field / Column', 'Instructions'],
    ['Classification Code (Required)', 'Unique document classification code (e.g. E.1.1). Used to detect duplicates.'],
    ['Company (Required)', 'Exact company name as required (e.g. Platform for Smart Mfg. or PSM).'],
    ['Document Type (Required)', 'Type of permit, certificate, or corporate document.'],
    ['Updated Document Avilable or not?', 'Available, Unavailable, or leave blank (Unspecified).'],
    ['Reference', 'Stored strictly as text to preserve leading zeros (e.g. 01523-2023).'],
    ['Revision', 'Whole number starting from 0 (0 is preserved). Leave blank if unknown.'],
    ['Date of Issue / Valid Till / Last Updated', 'Use YYYY-MM-DD format. Use "-" or leave blank if no date applies.'],
    ['Expiry in Days', 'Leave blank; dynamically computed by EDCS in Asia/Muscat timezone.'],
    ['Attachment Files (Optional)', 'Semicolon-separated filenames matching files inside the uploaded ZIP archive (e.g. file1.pdf; file2.pdf).'],
  ]);
  infoSheet.getRow(1).font = { bold: true };

  const buf = await wb.xlsx.writeBuffer();
  return buf as ArrayBuffer;
}
