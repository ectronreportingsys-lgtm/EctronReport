'use client';

import React, { useState } from 'react';
import clsx from 'clsx';
import {
  PlusCircle,
  Download,
  Upload,
  Archive,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Paperclip,
  Trash2,
  Info,
  ShieldAlert,
  Settings2,
  Lock,
  Unlock,
  X,
  FileSpreadsheet,
  FileText,
} from 'lucide-react';
import {
  EDCSAvailability,
  EDCSResourcesMap,
  computeValidityStatus,
  formatFileSize,
  getDocumentDisplayTitle,
} from '@/lib/edcsTypes';
import {
  EDCSExcelParseResult,
  ParsedEDCSRow,
  applyZipMatchesToRows,
  generateEDCSTemplateBuffer,
  indexZipAttachments,
  parseEDCSExcelBuffer,
} from '@/lib/edcsExcel';
import {
  createEDCSDocument,
  getEDCSCodesForImportPreview,
  getEDCSResourcesAndNextCode,
  importEDCSBatch,
} from '@/app/(dashboard)/library/actions/edcsActions';
import { useLanguage } from '@/components/layout/LanguageProvider';
import EDCSHeader from '@/components/library/EDCSHeader';
import EDCSSampleBanner from '@/components/library/EDCSSampleBanner';
import { EDCSAvailabilityBadge, EDCSValidityBadge } from '@/components/library/EDCSBadges';
import EDCSResourcesModal from '@/components/library/EDCSResourcesModal';

interface EDCSAddDocumentClientProps {
  canCreateSingle: boolean;
  canImportBulk: boolean;
  initialResources: EDCSResourcesMap;
  initialNextCode: string;
  schemaMissing?: boolean;
}

const OTHER_OPTION = '__other__';

export default function EDCSAddDocumentClient({
  canCreateSingle,
  canImportBulk,
  initialResources,
  initialNextCode,
  schemaMissing = false,
}: EDCSAddDocumentClientProps) {
  const { t, lang } = useLanguage();

  // Shared Resources & Auto Code
  const [resources, setResources] = useState<EDCSResourcesMap>(initialResources);
  const [isResourcesOpen, setIsResourcesOpen] = useState(false);

  // Auto classification code state
  const [classificationCode, setClassificationCode] = useState(initialNextCode || 'E.1.1');
  const [isCodeManual, setIsCodeManual] = useState(false);

  // Dropdown + "Other" states
  const [companyChoice, setCompanyChoice] = useState('');
  const [companyCustom, setCompanyCustom] = useState('');

  const [docTypeChoice, setDocTypeChoice] = useState('');
  const [docTypeCustom, setDocTypeCustom] = useState('');

  const [issuedByChoice, setIssuedByChoice] = useState('');
  const [issuedByCustom, setIssuedByCustom] = useState('');

  const [subjectChoice, setSubjectChoice] = useState(OTHER_OPTION);
  const [subjectCustom, setSubjectCustom] = useState('');

  const [remarksChoice, setRemarksChoice] = useState(OTHER_OPTION);
  const [remarksCustom, setRemarksCustom] = useState('');

  const [saveNewToResources, setSaveNewToResources] = useState(true);

  const [availability, setAvailability] = useState<EDCSAvailability>('Available');
  const [reference, setReference] = useState('');
  const [revision, setRevision] = useState('0');
  const [issueDate, setIssueDate] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [sourceLastUpdated, setSourceLastUpdated] = useState('');

  // Attachments + staged upload modal
  const [singleFiles, setSingleFiles] = useState<File[]>([]);
  const [pendingAttachmentFiles, setPendingAttachmentFiles] = useState<File[]>([]);
  const [isAttachmentModalOpen, setIsAttachmentModalOpen] = useState(false);

  const [singleSaving, setSingleSaving] = useState(false);
  const [singleMsg, setSingleMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Bulk Excel Upload Modal State
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [parsingExcel, setParsingExcel] = useState(false);
  const [isExcelModalOpen, setIsExcelModalOpen] = useState(false);
  const [parseResult, setParseResult] = useState<EDCSExcelParseResult | null>(null);
  const [excelFilename, setExcelFilename] = useState('');
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [zipDuplicateWarning, setZipDuplicateWarning] = useState<string[]>([]);
  const [batchIdempotencyKey, setBatchIdempotencyKey] = useState('');
  const [importingBatch, setImportingBatch] = useState(false);
  const [importFeedback, setImportFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const singleComputedValidity = computeValidityStatus(validUntil || null);

  const resolvedCompany = companyChoice === OTHER_OPTION ? companyCustom.trim() : companyChoice;
  const resolvedDocType = docTypeChoice === OTHER_OPTION ? docTypeCustom.trim() : docTypeChoice;
  const resolvedIssuedBy = issuedByChoice === OTHER_OPTION ? issuedByCustom.trim() : issuedByChoice;
  const resolvedSubject =
    resources.subjects.length > 0 && subjectChoice !== OTHER_OPTION
      ? subjectChoice
      : subjectCustom.trim();
  const resolvedRemarks =
    resources.remarks.length > 0 && remarksChoice !== OTHER_OPTION
      ? remarksChoice
      : remarksCustom.trim();

  // Clicking upload attachments opens modal showing picked files with Upload / Cancel
  const handleSingleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (picked.length > 0) {
      setPendingAttachmentFiles(picked);
      setIsAttachmentModalOpen(true);
    }
  };

  const handleConfirmPendingAttachments = () => {
    if (pendingAttachmentFiles.length > 0) {
      setSingleFiles((prev) => [...prev, ...pendingAttachmentFiles]);
    }
    setPendingAttachmentFiles([]);
    setIsAttachmentModalOpen(false);
  };

  const handleCancelPendingAttachments = () => {
    setPendingAttachmentFiles([]);
    setIsAttachmentModalOpen(false);
  };

  const handleSaveSingleDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    setSingleMsg(null);

    if (!resolvedCompany) {
      setSingleMsg({
        type: 'err',
        text: t('Please select or enter a Company.', 'يرجى اختيار أو إدخال الشركة.'),
      });
      return;
    }
    if (!resolvedDocType) {
      setSingleMsg({
        type: 'err',
        text: t('Please select or enter a Document Type.', 'يرجى اختيار أو إدخال نوع الوثيقة.'),
      });
      return;
    }

    setSingleSaving(true);
    try {
      const fd = new FormData();
      fd.append('classificationCode', isCodeManual ? classificationCode : 'AUTO');
      fd.append('company', resolvedCompany);
      fd.append('documentType', resolvedDocType);
      fd.append('availability', availability);
      fd.append('reference', reference);
      fd.append('issuedBy', resolvedIssuedBy);
      fd.append('subject', resolvedSubject);
      fd.append('revision', revision);
      fd.append('issueDate', issueDate);
      fd.append('validUntil', validUntil);
      fd.append('sourceLastUpdated', sourceLastUpdated);
      fd.append('remarks', resolvedRemarks);
      fd.append('saveToResources', String(saveNewToResources));
      singleFiles.forEach((f) => fd.append('files', f));

      const res = await createEDCSDocument(fd);
      if (res.success && res.document) {
        setSingleMsg({
          type: 'ok',
          text: t(
            `Document "${res.document.classificationCode}" saved successfully with ${singleFiles.length} attachment(s).`,
            `تم حفظ المستند "${res.document.classificationCode}" بنجاح مع ${singleFiles.length} مرفق.`
          ),
        });

        const updatedMeta = await getEDCSResourcesAndNextCode();
        if (updatedMeta.success) {
          setResources(updatedMeta.resources);
          setClassificationCode(updatedMeta.nextSuggestedCode);
        } else if (res.nextSuggestedCode) {
          setClassificationCode(res.nextSuggestedCode);
        }

        setIsCodeManual(false);
        setCompanyChoice('');
        setCompanyCustom('');
        setDocTypeChoice('');
        setDocTypeCustom('');
        setIssuedByChoice('');
        setIssuedByCustom('');
        setSubjectChoice(OTHER_OPTION);
        setSubjectCustom('');
        setRemarksChoice(OTHER_OPTION);
        setRemarksCustom('');
        setAvailability('Available');
        setReference('');
        setRevision('0');
        setIssueDate('');
        setValidUntil('');
        setSourceLastUpdated('');
        setSingleFiles([]);
      } else {
        setSingleMsg({
          type: 'err',
          text: res.error || t('Failed to save document.', 'فشل حفظ المستند.'),
        });
      }
    } catch (err: unknown) {
      setSingleMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error saving document.',
      });
    } finally {
      setSingleSaving(false);
    }
  };

  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    try {
      const buf = await generateEDCSTemplateBuffer();
      const blob = new Blob([buf], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ECTRON_EDCS_Import_Template.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingTemplate(false);
    }
  };

  // Picking Excel file opens preview modal with Upload and Cancel buttons
  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setParsingExcel(true);
    setImportFeedback(null);
    setExcelFilename(file.name);
    setIsExcelModalOpen(true);

    try {
      const [buf, codesRes] = await Promise.all([
        file.arrayBuffer(),
        getEDCSCodesForImportPreview(),
      ]);

      if (!codesRes.success) {
        setImportFeedback({
          type: 'err',
          text: codesRes.error || t('Permission denied.', 'غير مصرح.'),
        });
        return;
      }

      let parsed = parseEDCSExcelBuffer(
        buf,
        new Set(codesRes.activeCodes),
        new Set(codesRes.trashedCodes)
      );

      if (zipFile) {
        const zipBuf = await zipFile.arrayBuffer();
        const { index } = await indexZipAttachments(zipBuf);
        setZipDuplicateWarning(index.duplicateNames);
        parsed = { ...parsed, rows: applyZipMatchesToRows(parsed.rows, index) };
      }

      setParseResult(parsed);
      setBatchIdempotencyKey(crypto.randomUUID());
    } catch (err: unknown) {
      setImportFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : t('Error parsing Excel file.', 'حدث خطأ أثناء قراءة ملف Excel.'),
      });
    } finally {
      setParsingExcel(false);
    }
  };

  const handleZipUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setZipFile(file);
    setImportFeedback(null);

    try {
      const zipBuf = await file.arrayBuffer();
      const { index } = await indexZipAttachments(zipBuf);
      setZipDuplicateWarning(index.duplicateNames);

      if (parseResult) {
        setParseResult({
          ...parseResult,
          rows: applyZipMatchesToRows(parseResult.rows, index),
        });
      }
    } catch (err: unknown) {
      setImportFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : t('Invalid ZIP file.', 'ملف ZIP غير صالح.'),
      });
    }
  };

  const clearZipFile = () => {
    setZipFile(null);
    setZipDuplicateWarning([]);
    if (parseResult) {
      setParseResult({
        ...parseResult,
        rows: applyZipMatchesToRows(parseResult.rows, null),
      });
    }
  };

  const handleCloseExcelModal = () => {
    setIsExcelModalOpen(false);
    setParseResult(null);
    setImportFeedback(null);
    setZipFile(null);
    setZipDuplicateWarning([]);
    setExcelFilename('');
  };

  const toggleRowSelection = (rowNumber: number) => {
    if (!parseResult) return;
    setParseResult({
      ...parseResult,
      rows: parseResult.rows.map((r) =>
        r.rowNumber === rowNumber ? { ...r, selected: !r.selected } : r
      ),
    });
  };

  const rowHasAttachmentError = (r: ParsedEDCSRow) =>
    r.attachmentFileNames.length > 0 &&
    r.attachmentMatches.some((m) => m.status !== 'matched');

  const isRowReady = (r: ParsedEDCSRow) =>
    r.errors.length === 0 && r.conflictType === 'none' && !rowHasAttachmentError(r);

  const selectedReadyRows = parseResult
    ? parseResult.rows.filter((r) => r.selected && isRowReady(r))
    : [];

  const handleCommitBatchImport = async () => {
    if (!parseResult || selectedReadyRows.length === 0) return;
    setImportingBatch(true);
    setImportFeedback(null);

    try {
      const fd = new FormData();
      fd.append('idempotencyKey', batchIdempotencyKey || crypto.randomUUID());
      fd.append('sourceFilename', excelFilename || 'import.xlsx');
      fd.append('rowsJson', JSON.stringify(selectedReadyRows));
      if (zipFile) {
        fd.append('zipFile', zipFile);
      }

      const res = await importEDCSBatch(fd);
      if (res.success) {
        const msgText = res.alreadyCommitted
          ? t(
              `Batch already saved (${res.importedCount} documents). Safe retry prevented duplicates.`,
              `تم حفظ هذه الدفعة مسبقاً (${res.importedCount} وثيقة) مع منع التكرار.`
            )
          : t(
              `Successfully imported ${res.importedCount} document(s)${res.skippedDuplicates ? ` (${res.skippedDuplicates} duplicates skipped)` : ''}.`,
              `تم استيراد ${res.importedCount} وثيقة بنجاح${res.skippedDuplicates ? ` (تم تخطي ${res.skippedDuplicates} مكررة)` : ''}.`
            );

        setImportFeedback({ type: 'ok', text: msgText });
        setSingleMsg({ type: 'ok', text: msgText });

        const [codesRes, metaRes] = await Promise.all([
          getEDCSCodesForImportPreview(),
          getEDCSResourcesAndNextCode(),
        ]);
        if (metaRes.success) {
          setResources(metaRes.resources);
          if (!isCodeManual) {
            setClassificationCode(metaRes.nextSuggestedCode);
          }
        }
        if (codesRes.success) {
          const activeSet = new Set(codesRes.activeCodes.map((c) => c.trim().toLowerCase()));
          setParseResult((prev) =>
            prev
              ? {
                  ...prev,
                  rows: prev.rows.map((r) =>
                    activeSet.has(r.classificationCode.trim().toLowerCase())
                      ? {
                          ...r,
                          conflictType: 'exists_in_system',
                          conflictDetails: 'Imported / exists in system.',
                          conflictDetailsAr: 'موجود في النظام.',
                          selected: false,
                        }
                      : r
                  ),
                }
              : null
          );
        }
      } else {
        setImportFeedback({
          type: 'err',
          text: res.error || t('Batch import failed.', 'فشل استيراد الدفعة.'),
        });
      }
    } catch (err: unknown) {
      setImportFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Import failed.',
      });
    } finally {
      setImportingBatch(false);
    }
  };

  const readyCount = parseResult ? parseResult.rows.filter(isRowReady).length : 0;
  const errorCount = parseResult
    ? parseResult.rows.filter((r) => r.errors.length > 0 || rowHasAttachmentError(r)).length
    : 0;
  const conflictCount = parseResult
    ? parseResult.rows.filter((r) => r.conflictType !== 'none').length
    : 0;

  return (
    <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className="flex flex-col gap-6">
      <EDCSHeader
        titleEn="Add New Document"
        titleAr="إضافة وثيقة جديدة"
        bottomSlot={
          <div className="flex items-center gap-2.5 flex-wrap">
            {canImportBulk && (
              <>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  disabled={downloadingTemplate}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-[#F0FDFA] dark:hover:bg-zinc-800 text-[#173B63] dark:text-white font-bold text-xs cursor-pointer transition-colors shadow-xs"
                >
                  {downloadingTemplate ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4 text-[#0F766E] dark:text-teal-400" />
                  )}
                  <span>{t('Download Excel Template', 'تنزيل قالب Excel')}</span>
                </button>

                <label className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#173B63] hover:bg-[#0F766E] text-white font-bold text-xs cursor-pointer transition-colors shadow-sm">
                  {parsingExcel ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>{t('Upload Excel File', 'رفع ملف Excel')}</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleExcelUpload}
                    className="hidden"
                  />
                </label>
              </>
            )}

            <button
              type="button"
              onClick={() => setIsResourcesOpen(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#14B8A6]/50 bg-[#F0FDFA] dark:bg-teal-500/15 hover:bg-[#CCFBF1] dark:hover:bg-teal-500/25 text-[#0F766E] dark:text-teal-300 font-bold text-xs cursor-pointer transition-colors shadow-xs"
            >
              <Settings2 className="w-4 h-4" />
              <span>{lang === 'ar' ? 'المصادر' : 'Resources'}</span>
            </button>
          </div>
        }
      />

      <EDCSSampleBanner schemaMissing={schemaMissing} />

      {/* Document Addition Form Card */}
      <section className="rounded-2xl border border-[#D4E8E7] dark:border-zinc-800 bg-white dark:bg-[#121820]/90 p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex items-center justify-between gap-3 border-b border-[#D2E3F0] dark:border-zinc-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-teal-500/15 border border-teal-500/30 text-[#0F766E] dark:text-teal-400">
              <PlusCircle className="w-5 h-5" />
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#173B63] dark:text-white">
              {t('Add Document', 'إضافة مستند')}
            </h2>
          </div>
        </div>

        {!canCreateSingle ? (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>
              {t(
                'You do not have permission to add documents (requires library_create).',
                'ليس لديك صلاحية إضافة مستند (يتطلب صلاحية إضافة مستند).'
              )}
            </span>
          </div>
        ) : (
          <form onSubmit={handleSaveSingleDocument} className="space-y-4 text-xs">
            {singleMsg && (
              <div
                className={clsx(
                  'p-3.5 rounded-xl border flex items-center gap-2 font-semibold',
                  singleMsg.type === 'ok'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                )}
              >
                {singleMsg.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span>{singleMsg.text}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-[#173B63] dark:text-zinc-300">
                    {t('Classification Code', 'رمز التصنيف')} <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsCodeManual((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0F766E] dark:text-teal-300 hover:underline cursor-pointer"
                  >
                    {isCodeManual ? (
                      <>
                        <Unlock className="w-3 h-3" />
                        <span>{t('Auto Lock', 'تلقائي')}</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3 h-3" />
                        <span>{t('Auto-assigned', 'ترقيم تلقائي')}</span>
                      </>
                    )}
                  </button>
                </div>
                <input
                  type="text"
                  required
                  readOnly={!isCodeManual}
                  value={classificationCode}
                  onChange={(e) => setClassificationCode(e.target.value)}
                  className={clsx(
                    'w-full rounded-xl border px-3.5 py-2.5 font-mono',
                    isCodeManual
                      ? 'border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 text-[#173B63] dark:text-white'
                      : 'border-teal-500/40 bg-[#F0FDFA] dark:bg-teal-950/30 text-[#0F766E] dark:text-teal-300 font-bold cursor-not-allowed'
                  )}
                />
              </div>

              <div>
                <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                  {t('Company', 'الشركة')} <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={companyChoice}
                  onChange={(e) => setCompanyChoice(e.target.value)}
                  className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3.5 py-2.5 text-[#173B63] dark:text-white"
                >
                  <option value="">{t('Select Company...', 'اختر الشركة...')}</option>
                  {resources.companies.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value={OTHER_OPTION}>{t('Other (Enter New)...', 'آخر (إدخال شركة جديدة)...')}</option>
                </select>
                {companyChoice === OTHER_OPTION && (
                  <input
                    type="text"
                    required
                    value={companyCustom}
                    onChange={(e) => setCompanyCustom(e.target.value)}
                    placeholder={t('Enter new company name...', 'أدخل اسم الشركة الجديدة...')}
                    className="mt-2 w-full rounded-xl border border-[#14B8A6] bg-white dark:bg-zinc-900 px-3.5 py-2 text-[#173B63] dark:text-white"
                  />
                )}
              </div>

              <div>
                <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                  {t('Document Type', 'نوع الوثيقة')} <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={docTypeChoice}
                  onChange={(e) => setDocTypeChoice(e.target.value)}
                  className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3.5 py-2.5 text-[#173B63] dark:text-white"
                >
                  <option value="">{t('Select Document Type...', 'اختر نوع الوثيقة...')}</option>
                  {resources.documentTypes.map((dt) => (
                    <option key={dt} value={dt}>
                      {dt}
                    </option>
                  ))}
                  <option value={OTHER_OPTION}>{t('Other (Enter New)...', 'آخر (إدخال نوع جديد)...')}</option>
                </select>
                {docTypeChoice === OTHER_OPTION && (
                  <input
                    type="text"
                    required
                    value={docTypeCustom}
                    onChange={(e) => setDocTypeCustom(e.target.value)}
                    placeholder={t('Enter new document type...', 'أدخل نوع الوثيقة الجديد...')}
                    className="mt-2 w-full rounded-xl border border-[#14B8A6] bg-white dark:bg-zinc-900 px-3.5 py-2 text-[#173B63] dark:text-white"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                  {t('Updated Document Availability', 'توفر نسخة محدثة')}
                </label>
                <select
                  value={availability}
                  onChange={(e) => setAvailability(e.target.value as EDCSAvailability)}
                  className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3.5 py-2.5 text-[#173B63] dark:text-white"
                >
                  <option value="Available">{t('Available', 'متوفر')}</option>
                  <option value="Unavailable">{t('Unavailable', 'غير متوفر')}</option>
                  <option value="Unspecified">{t('Unspecified', 'غير محدد')}</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                  {t('Reference (Text)', 'المرجع (نص)')}
                </label>
                <input
                  type="text"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="e.g. 01523-2023"
                  className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3.5 py-2.5 font-mono text-[#173B63] dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                  {t('Revision (0 supported)', 'رقم المراجعة (يقبل 0)')}
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={revision}
                  onChange={(e) => setRevision(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3.5 py-2.5 font-mono text-[#173B63] dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                  {t('Issued By', 'جهة الإصدار')}
                </label>
                <select
                  value={issuedByChoice}
                  onChange={(e) => setIssuedByChoice(e.target.value)}
                  className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3.5 py-2.5 text-[#173B63] dark:text-white"
                >
                  <option value="">{t('Select Issuer (Optional)...', 'اختر جهة الإصدار (اختياري)...')}</option>
                  {resources.issuedBy.map((ib) => (
                    <option key={ib} value={ib}>
                      {ib}
                    </option>
                  ))}
                  <option value={OTHER_OPTION}>{t('Other (Enter New)...', 'آخر (إدخال جهة جديدة)...')}</option>
                </select>
                {issuedByChoice === OTHER_OPTION && (
                  <input
                    type="text"
                    value={issuedByCustom}
                    onChange={(e) => setIssuedByCustom(e.target.value)}
                    placeholder={t('Enter issuing authority...', 'أدخل جهة الإصدار...')}
                    className="mt-2 w-full rounded-xl border border-[#14B8A6] bg-white dark:bg-zinc-900 px-3.5 py-2 text-[#173B63] dark:text-white"
                  />
                )}
              </div>

              <div>
                <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                  {t('Subject', 'الموضوع')}
                </label>
                {resources.subjects.length > 0 ? (
                  <>
                    <select
                      value={subjectChoice}
                      onChange={(e) => setSubjectChoice(e.target.value)}
                      className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3.5 py-2.5 text-[#173B63] dark:text-white"
                    >
                      {resources.subjects.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                      <option value={OTHER_OPTION}>{t('Other (Type Subject)...', 'آخر (كتابة الموضوع)...')}</option>
                    </select>
                    {subjectChoice === OTHER_OPTION && (
                      <input
                        type="text"
                        value={subjectCustom}
                        onChange={(e) => setSubjectCustom(e.target.value)}
                        placeholder="e.g. PFSM Commercial Registration (1364591)"
                        className="mt-2 w-full rounded-xl border border-[#14B8A6] bg-white dark:bg-zinc-900 px-3.5 py-2 text-[#173B63] dark:text-white"
                      />
                    )}
                  </>
                ) : (
                  <input
                    type="text"
                    value={subjectCustom}
                    onChange={(e) => setSubjectCustom(e.target.value)}
                    placeholder="e.g. PFSM Commercial Registration (1364591)"
                    className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3.5 py-2.5 text-[#173B63] dark:text-white"
                  />
                )}
              </div>
            </div>

            {(companyChoice === OTHER_OPTION ||
              docTypeChoice === OTHER_OPTION ||
              issuedByChoice === OTHER_OPTION) && (
              <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-[#0F766E] dark:text-teal-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveNewToResources}
                  onChange={(e) => setSaveNewToResources(e.target.checked)}
                  className="w-4 h-4 accent-[#0F766E]"
                />
                <span>
                  {t(
                    'Save newly entered options into Resources list for future selection',
                    'حفظ الخيارات الجديدة المدخلة في قائمة المصادر للاختيار منها مستقبلاً'
                  )}
                </span>
              </label>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
              <div>
                <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                  {t('Date of Issue', 'تاريخ الإصدار')}
                </label>
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3.5 py-2.5 font-mono text-[#173B63] dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                  {t('Valid Till', 'صالح حتى')}
                </label>
                <input
                  type="date"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3.5 py-2.5 font-mono text-[#173B63] dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                  {t('Expiry in Days (Computed)', 'أيام الانتهاء (محسوبة)')}
                </label>
                <div className="h-[38px] flex items-center px-3 rounded-xl border border-[#D2E3F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-zinc-950">
                  <EDCSValidityBadge
                    status={singleComputedValidity.status}
                    daysUntilExpiry={singleComputedValidity.daysUntilExpiry}
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                  {t('Source Last Updated', 'آخر تحديث في المصدر')}
                </label>
                <input
                  type="date"
                  value={sourceLastUpdated}
                  onChange={(e) => setSourceLastUpdated(e.target.value)}
                  className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3.5 py-2.5 font-mono text-[#173B63] dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                {t('Remarks', 'ملاحظات')}
              </label>
              {resources.remarks.length > 0 ? (
                <>
                  <select
                    value={remarksChoice}
                    onChange={(e) => setRemarksChoice(e.target.value)}
                    className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3.5 py-2.5 text-[#173B63] dark:text-white"
                  >
                    {resources.remarks.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                    <option value={OTHER_OPTION}>{t('Other (Type Remark)...', 'آخر (كتابة ملاحظة)...')}</option>
                  </select>
                  {remarksChoice === OTHER_OPTION && (
                    <textarea
                      rows={2}
                      value={remarksCustom}
                      onChange={(e) => setRemarksCustom(e.target.value)}
                      placeholder={t('Optional remarks or follow-up notes...', 'ملاحظات إضافية اختيارية...')}
                      className="mt-2 w-full rounded-xl border border-[#14B8A6] bg-white dark:bg-zinc-900 px-3.5 py-2 text-[#173B63] dark:text-white"
                    />
                  )}
                </>
              ) : (
                <textarea
                  rows={2}
                  value={remarksCustom}
                  onChange={(e) => setRemarksCustom(e.target.value)}
                  placeholder={t('Optional remarks or follow-up notes...', 'ملاحظات إضافية اختيارية...')}
                  className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3.5 py-2 text-[#173B63] dark:text-white"
                />
              )}
            </div>

            <div>
              <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                {t('Attachments (Multiple Files Supported)', 'المرفقات (يدعم اختيار عدة ملفات)')}
              </label>
              <div className="border-2 border-dashed border-[#BDCEE0] dark:border-zinc-700 rounded-xl p-4 text-center hover:border-[#14B8A6] bg-[#F8FAFC] dark:bg-zinc-900/40 relative">
                <input
                  type="file"
                  multiple
                  onChange={handleSingleFilesSelected}
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <div className="flex flex-col items-center gap-1 pointer-events-none">
                  <Paperclip className="w-5 h-5 text-[#0F766E] dark:text-teal-400" />
                  <span className="font-bold text-[#173B63] dark:text-zinc-200">
                    {t('Click or drag files here to upload', 'اضغط أو اسحب الملفات هنا للرفع')}
                  </span>
                </div>
              </div>

              {singleFiles.length > 0 && (
                <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {singleFiles.map((f, idx) => (
                    <div
                      key={`${f.name}-${idx}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900 border border-[#D2E3F0] dark:border-zinc-800"
                    >
                      <span className="truncate font-medium text-[#173B63] dark:text-zinc-200">
                        {f.name} ({formatFileSize(f.size)})
                      </span>
                      <button
                        type="button"
                        onClick={() => setSingleFiles((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={singleSaving}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#14B8A6] text-white font-bold text-xs sm:text-sm shadow-md cursor-pointer disabled:opacity-50 transition-colors"
              >
                {singleSaving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>{t('Save Document', 'حفظ المستند')}</span>
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Selected Attachment Files Confirmation Modal */}
      {isAttachmentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-[#BDCEE0] dark:border-zinc-800 bg-white dark:bg-[#121820] shadow-2xl overflow-hidden flex flex-col max-h-[85vh] text-xs">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#D2E3F0] dark:border-zinc-800 bg-[#F0F6FA] dark:bg-zinc-900/60">
              <div className="flex items-center gap-2.5">
                <Paperclip className="w-5 h-5 text-[#0F766E] dark:text-teal-400" />
                <h3 className="text-base font-extrabold text-[#173B63] dark:text-white">
                  {t('Selected Files to Upload', 'الملفات المختارة للرفع')} ({pendingAttachmentFiles.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCancelPendingAttachments}
                className="p-1.5 rounded-lg text-zinc-500 hover:text-[#173B63] dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-2.5 custom-scrollbar">
              {pendingAttachmentFiles.map((f, idx) => (
                <div
                  key={`${f.name}-${idx}`}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900 border border-[#D2E3F0] dark:border-zinc-800"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 text-[#0F766E] dark:text-teal-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="font-bold text-[#173B63] dark:text-white truncate">{f.name}</p>
                      <p className="text-[11px] text-[#475569] dark:text-zinc-400">
                        {formatFileSize(f.size)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingAttachmentFiles((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-3 px-5 py-3.5 border-t border-[#D2E3F0] dark:border-zinc-800 bg-[#F0F6FA] dark:bg-zinc-900/40">
              <button
                type="button"
                onClick={handleCancelPendingAttachments}
                className="px-4 py-2 rounded-xl border border-[#BDCEE0] dark:border-zinc-700 text-[#173B63] dark:text-zinc-300 font-bold cursor-pointer"
              >
                {t('Cancel', 'إلغاء')}
              </button>
              <button
                type="button"
                disabled={pendingAttachmentFiles.length === 0}
                onClick={handleConfirmPendingAttachments}
                className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0F766E] hover:bg-[#14B8A6] text-white font-bold cursor-pointer disabled:opacity-40"
              >
                <Upload className="w-4 h-4" />
                <span>{t('Upload', 'رفع')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Excel Upload Preview & Commit Modal */}
      {isExcelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-6xl rounded-2xl border border-[#BDCEE0] dark:border-zinc-800 bg-white dark:bg-[#121820] shadow-2xl overflow-hidden flex flex-col max-h-[92vh] text-xs">
            {/* Modal Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 border-b border-[#D2E3F0] dark:border-zinc-800 bg-[#F0F6FA] dark:bg-zinc-900/60">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-teal-500/15 border border-teal-500/30 text-[#0F766E] dark:text-teal-400">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[#173B63] dark:text-white">
                    {t('Uploaded File Preview', 'معاينة الملف المرفوع')}{' '}
                    {excelFilename && (
                      <span className="font-mono text-xs text-[#0F766E] dark:text-teal-300">
                        ({excelFilename})
                      </span>
                    )}
                  </h3>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {zipFile && (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-500/15 border border-teal-500/30 text-[#0F766E] dark:text-teal-300 font-semibold">
                    <span>{zipFile.name}</span>
                    <button
                      type="button"
                      onClick={clearZipFile}
                      className="text-rose-500 hover:text-rose-400 cursor-pointer"
                    >
                      &times;
                    </button>
                  </div>
                )}
                <label className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-[#14B8A6] text-[#173B63] dark:text-zinc-200 font-bold cursor-pointer">
                  <Archive className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400" />
                  <span>
                    {zipFile
                      ? t('Change ZIP', 'تغيير ZIP')
                      : t('Upload Attachments ZIP (Optional)', 'رفع ZIP للمرفقات (اختياري)')}
                  </span>
                  <input type="file" accept=".zip" onChange={handleZipUpload} className="hidden" />
                </label>
                <button
                  type="button"
                  onClick={handleCloseExcelModal}
                  className="p-1.5 rounded-lg text-zinc-500 hover:text-[#173B63] dark:hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar">
              {parsingExcel && (
                <div className="py-12 flex items-center justify-center gap-2 text-sm font-bold text-[#0F766E] dark:text-teal-300">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>{t('Reading Excel file...', 'جاري قراءة ملف Excel...')}</span>
                </div>
              )}

              {importFeedback && (
                <div
                  className={clsx(
                    'p-3.5 rounded-xl border flex items-center gap-2 font-semibold',
                    importFeedback.type === 'ok'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                  )}
                >
                  {importFeedback.type === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{importFeedback.text}</span>
                </div>
              )}

              {zipDuplicateWarning.length > 0 && (
                <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">
                      {t('Duplicate filenames detected inside ZIP archive:', 'تم اكتشاف أسماء ملفات مكررة داخل ملف ZIP:')}
                    </p>
                    <p className="font-mono text-[11px] mt-0.5">{zipDuplicateWarning.join(', ')}</p>
                  </div>
                </div>
              )}

              {parseResult?.fatalError && (
                <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 font-bold">
                  {parseResult.fatalError}
                </div>
              )}

              {parseResult && !parseResult.fatalError && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900 border border-[#D2E3F0] dark:border-zinc-800">
                      <span className="text-[11px] text-[#475569] dark:text-zinc-400 block">
                        {t('Parsed Records', 'السجلات المقروءة')}
                      </span>
                      <span className="text-xl font-black font-mono text-[#173B63] dark:text-white">
                        {parseResult.rows.length}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                      <span className="text-[11px] text-emerald-700 dark:text-emerald-300 block">
                        {t('Ready to Import', 'صفوف جاهزة')}
                      </span>
                      <span className="text-xl font-black font-mono text-emerald-700 dark:text-emerald-400">
                        {readyCount}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30">
                      <span className="text-[11px] text-rose-700 dark:text-rose-300 block">
                        {t('Rows with Errors', 'صفوف بها أخطاء')}
                      </span>
                      <span className="text-xl font-black font-mono text-rose-700 dark:text-rose-400">
                        {errorCount}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30">
                      <span className="text-[11px] text-amber-700 dark:text-amber-300 block">
                        {t('Duplicates / Conflicts', 'تكرارات وتعارضات')}
                      </span>
                      <span className="text-xl font-black font-mono text-amber-700 dark:text-amber-400">
                        {conflictCount}
                      </span>
                    </div>
                  </div>

                  {(parseResult.ignoredUntitledColumns.length > 0 ||
                    parseResult.ignoredStrayRows.length > 0) && (
                    <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-800 dark:text-blue-200 space-y-1.5">
                      <div className="flex items-center gap-2 font-bold">
                        <Info className="w-4 h-4 shrink-0" />
                        <span>
                          {t(
                            'Excel Preview Notes (Non-Approved Cells Ignored)',
                            'ملاحظات المعاينة (حقول غير معتمدة تم تجاهلها)'
                          )}
                        </span>
                      </div>
                      {parseResult.ignoredUntitledColumns.map((col) => (
                        <p key={col.columnLetter} className="text-[11px]">
                          {t(
                            `Untitled column ${col.columnLetter} detected with value(s) [${col.sampleValues.join(', ')}] in ${col.rowCount} row(s) (${col.affectedCodes.join(', ')}). Noted in preview and NOT imported as an approved field.`,
                            `تم رصد عمود ${col.columnLetter} بدون عنوان ويحتوي على القيمة [${col.sampleValues.join(', ')}] في ${col.rowCount} صف (${col.affectedCodes.join(', ')}) — تم توثيقه في الملخص ولن يُستورد كحقل معتمد.`
                          )}
                        </p>
                      ))}
                      {parseResult.ignoredStrayRows.map((stray) => (
                        <p key={stray.rowNumber} className="text-[11px]">
                          {t(
                            `Ignored non-document stray value "${stray.value}" on Excel Row ${stray.rowNumber}.`,
                            `تم تجاهل القيمة المعزولة "${stray.value}" في الصف ${stray.rowNumber} لأنها ليست سجل وثيقة.`
                          )}
                        </p>
                      ))}
                    </div>
                  )}

                  <div className="overflow-x-auto rounded-xl border border-[#D2E3F0] dark:border-zinc-800">
                    <table className="w-full text-start border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-[#F0F6FA] dark:bg-zinc-900 text-[#173B63] dark:text-zinc-300 border-b border-[#D2E3F0] dark:border-zinc-800 font-bold">
                          <th className="px-3 py-2.5 text-center">{t('Import', 'استيراد')}</th>
                          <th className="px-3 py-2.5 text-start">{t('Row', 'الصف')}</th>
                          <th className="px-3 py-2.5 text-start">{t('Code', 'الرمز')}</th>
                          <th className="px-3 py-2.5 text-start">{t('Company', 'الشركة')}</th>
                          <th className="px-3 py-2.5 text-start">{t('Title / Type', 'الموضوع / النوع')}</th>
                          <th className="px-3 py-2.5 text-start">{t('Availability', 'التوفر')}</th>
                          <th className="px-3 py-2.5 text-start">{t('Reference', 'المرجع')}</th>
                          <th className="px-3 py-2.5 text-center">{t('Rev', 'مراجعة')}</th>
                          <th className="px-3 py-2.5 text-start">{t('Valid Till', 'صالح حتى')}</th>
                          <th className="px-3 py-2.5 text-start">{t('Validity', 'الصلاحية')}</th>
                          <th className="px-3 py-2.5 text-start">{t('Attachments / Status', 'المرفقات والحالة')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D2E3F0] dark:divide-zinc-800/70">
                        {parseResult.rows.map((row) => {
                          const ready = isRowReady(row);
                          const hasIssue = !ready;

                          return (
                            <tr
                              key={row.rowNumber}
                              className={clsx(
                                hasIssue
                                  ? 'bg-rose-500/5'
                                  : 'hover:bg-[#F0FDFA] dark:hover:bg-zinc-800/30'
                              )}
                            >
                              <td className="px-3 py-2.5 text-center">
                                <input
                                  type="checkbox"
                                  checked={row.selected && ready}
                                  disabled={!ready}
                                  onChange={() => toggleRowSelection(row.rowNumber)}
                                  className="w-4 h-4 accent-[#0F766E] cursor-pointer disabled:opacity-40"
                                />
                              </td>
                              <td className="px-3 py-2.5 font-mono text-[#475569] dark:text-zinc-400">
                                {row.rowNumber}
                              </td>
                              <td className="px-3 py-2.5 font-mono font-bold text-[#0F766E] dark:text-teal-300">
                                {row.classificationCode || '—'}
                              </td>
                              <td className="px-3 py-2.5 text-[#173B63] dark:text-zinc-200 whitespace-nowrap">
                                {row.company || '—'}
                              </td>
                              <td className="px-3 py-2.5 max-w-[240px]">
                                <div className="font-bold text-[#173B63] dark:text-white truncate">
                                  {getDocumentDisplayTitle({
                                    subject: row.subject,
                                    documentType: row.documentType,
                                  })}
                                </div>
                                <div className="text-[10px] text-[#475569] dark:text-zinc-400 truncate">
                                  {row.documentType}
                                </div>
                              </td>
                              <td className="px-3 py-2.5">
                                <EDCSAvailabilityBadge availability={row.availability} />
                              </td>
                              <td className="px-3 py-2.5 font-mono text-[#475569] dark:text-zinc-300 max-w-[140px] truncate">
                                {row.reference || '—'}
                              </td>
                              <td className="px-3 py-2.5 text-center font-mono font-bold text-[#173B63] dark:text-white">
                                {row.revision !== null && row.revision !== undefined
                                  ? row.revision
                                  : '—'}
                              </td>
                              <td className="px-3 py-2.5 font-mono whitespace-nowrap text-[#173B63] dark:text-zinc-200">
                                {row.validUntil || '—'}
                              </td>
                              <td className="px-3 py-2.5">
                                <EDCSValidityBadge
                                  status={row.computedStatus}
                                  daysUntilExpiry={row.computedDaysUntilExpiry}
                                />
                              </td>
                              <td className="px-3 py-2.5 space-y-1 max-w-[260px]">
                                {row.errors.length > 0 && (
                                  <div className="text-rose-600 dark:text-rose-300 font-semibold">
                                    {(lang === 'ar' ? row.errorsAr : row.errors).join(' • ')}
                                  </div>
                                )}
                                {row.conflictType !== 'none' && (
                                  <div className="text-amber-700 dark:text-amber-300 font-semibold">
                                    {lang === 'ar' ? row.conflictDetailsAr : row.conflictDetails}
                                  </div>
                                )}
                                {row.attachmentMatches.length > 0 && (
                                  <div className="flex flex-wrap gap-1">
                                    {row.attachmentMatches.map((m, i) => (
                                      <span
                                        key={i}
                                        className={clsx(
                                          'px-1.5 py-0.5 rounded text-[10px] font-mono border',
                                          m.status === 'matched'
                                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                                        )}
                                      >
                                        {m.requestedName}:{' '}
                                        {m.status === 'matched'
                                          ? t('Matched', 'مطابق')
                                          : m.status === 'missing_in_zip'
                                            ? t('Missing in ZIP', 'مفقود في ZIP')
                                            : m.status === 'duplicate_in_zip'
                                              ? t('Duplicate in ZIP', 'مكرر في ZIP')
                                              : t('Upload ZIP', 'ارفع ZIP')}
                                      </span>
                                    ))}
                                  </div>
                                )}
                                {ready && row.attachmentMatches.length === 0 && (
                                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                    {t('Ready', 'جاهز')}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            {/* Modal Footer: Upload & Cancel Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-[#D2E3F0] dark:border-zinc-800 bg-[#F0F6FA] dark:bg-zinc-900/50">
              <span className="text-xs text-[#475569] dark:text-zinc-400">
                {parseResult && !parseResult.fatalError
                  ? t(
                      `Selected ${selectedReadyRows.length} of ${parseResult.rows.length} record(s). Existing records are never overwritten automatically.`,
                      `تم تحديد ${selectedReadyRows.length} من أصل ${parseResult.rows.length} سجل للرفع. لا يتم استبدال السجلات الموجودة تلقائياً.`
                    )
                  : ''}
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleCloseExcelModal}
                  disabled={importingBatch}
                  className="px-4 py-2 rounded-xl border border-[#BDCEE0] dark:border-zinc-700 text-[#173B63] dark:text-zinc-300 font-bold cursor-pointer"
                >
                  {t('Cancel', 'إلغاء')}
                </button>
                <button
                  type="button"
                  onClick={handleCommitBatchImport}
                  disabled={importingBatch || selectedReadyRows.length === 0}
                  className="flex items-center gap-2 px-6 py-2 rounded-xl bg-[#0F766E] hover:bg-[#14B8A6] text-white font-bold shadow-md cursor-pointer disabled:opacity-50"
                >
                  {importingBatch ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>
                    {t(`Upload (${selectedReadyRows.length})`, `رفع (${selectedReadyRows.length})`)}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Resources Modal */}
      <EDCSResourcesModal
        isOpen={isResourcesOpen}
        resources={resources}
        onClose={() => setIsResourcesOpen(false)}
        onResourcesUpdated={(updated) => setResources(updated)}
      />
    </div>
  );
}
