'use client';

import React, { useState } from 'react';
import clsx from 'clsx';
import {
  X,
  FileText,
  Edit3,
  Trash2,
  CheckCircle2,
  Loader2,
  AlertTriangle,
  Paperclip,
  Download,
  UserCheck,
  History,
  Calendar,
  RotateCw,
} from 'lucide-react';
import {
  EDCSAvailability,
  EDCSDocument,
  computeValidityStatus,
  getDocumentDisplayTitle,
} from '@/lib/edcsTypes';
import { updateEDCSDocumentWithFiles } from '@/app/(dashboard)/library/actions/edcsActions';
import { useLanguage } from '@/components/layout/LanguageProvider';
import { EDCSAvailabilityBadge, EDCSValidityBadge } from '@/components/library/EDCSBadges';
import EDCSAttachmentEditor from '@/components/library/EDCSAttachmentEditor';

interface EDCSRowDetailModalProps {
  isOpen: boolean;
  document: EDCSDocument | null;
  initialEditing?: boolean;
  canEdit: boolean;
  canRenew?: boolean;
  canSoftDelete: boolean;
  onClose: () => void;
  onUpdated: (updated: EDCSDocument) => void;
  onRequestRenew?: (doc: EDCSDocument, isEditing: boolean) => void;
  onRequestDelete: (doc: EDCSDocument) => void;
}

export default function EDCSRowDetailModal({
  isOpen,
  document,
  initialEditing = false,
  canEdit,
  canRenew = false,
  canSoftDelete,
  onClose,
  onUpdated,
  onRequestRenew,
  onRequestDelete,
}: EDCSRowDetailModalProps) {
  if (!isOpen || !document) return null;

  return (
    <EDCSRowDetailModalBody
      key={`${document.id}-${document.updatedAt}-${initialEditing ? 'edit' : 'view'}`}
      document={document}
      initialEditing={initialEditing}
      canEdit={canEdit}
      canRenew={canRenew}
      canSoftDelete={canSoftDelete}
      onClose={onClose}
      onUpdated={onUpdated}
      onRequestRenew={onRequestRenew}
      onRequestDelete={onRequestDelete}
    />
  );
}

function EDCSRowDetailModalBody({
  document,
  initialEditing,
  canEdit,
  canRenew,
  canSoftDelete,
  onClose,
  onUpdated,
  onRequestRenew,
  onRequestDelete,
}: {
  document: EDCSDocument;
  initialEditing: boolean;
  canEdit: boolean;
  canRenew: boolean;
  canSoftDelete: boolean;
  onClose: () => void;
  onUpdated: (updated: EDCSDocument) => void;
  onRequestRenew?: (doc: EDCSDocument, isEditing: boolean) => void;
  onRequestDelete: (doc: EDCSDocument) => void;
}) {
  const { t, lang } = useLanguage();
  const [isEditing, setIsEditing] = useState(initialEditing);

  // Edit state
  const [classificationCode, setClassificationCode] = useState(document.classificationCode || '');
  const [company, setCompany] = useState(document.company || '');
  const [documentType, setDocumentType] = useState(document.documentType || '');
  const [availability, setAvailability] = useState<EDCSAvailability>(
    document.availability || 'Unspecified'
  );
  const [reference, setReference] = useState(document.reference || '');
  const [issuedBy, setIssuedBy] = useState(document.issuedBy || '');
  const [subject, setSubject] = useState(document.subject || '');
  const [revision, setRevision] = useState(
    document.revision !== null && document.revision !== undefined
      ? String(document.revision)
      : ''
  );
  const [issueDate, setIssueDate] = useState(document.issueDate || '');
  const [validUntil, setValidUntil] = useState(document.validUntil || '');
  const [sourceLastUpdated, setSourceLastUpdated] = useState(document.sourceLastUpdated || '');
  const [remarks, setRemarks] = useState(document.remarks || '');
  const [editNote, setEditNote] = useState('');
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [removedAttachmentIds, setRemovedAttachmentIds] = useState<Set<string>>(new Set());

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentVersion =
    document.versions?.find((v) => v.isCurrent) || document.versions?.[0] || null;
  const currentAttachments = currentVersion?.attachments || [];
  const liveValidity = computeValidityStatus(validUntil || null);

  const toggleRemoveExisting = (attId: string) => {
    setRemovedAttachmentIds((prev) => {
      const next = new Set(prev);
      if (next.has(attId)) next.delete(attId);
      else next.add(attId);
      return next;
    });
  };

  const formatDateTime = (iso?: string | null) => {
    if (!iso) return '—';
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Muscat',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date(iso));
    } catch {
      return iso.slice(0, 16).replace('T', ' ');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEditing) return;
    setError(null);

    if (revision.trim() !== '') {
      const parsed = Number(revision.trim());
      if (!Number.isInteger(parsed) || parsed < 0) {
        setError(
          t(
            'Revision must be a whole number >= 0.',
            'رقم المراجعة يجب أن يكون عدداً صحيحاً 0 أو أكثر.'
          )
        );
        return;
      }
    }

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('docId', document.id);
      fd.append('classificationCode', classificationCode);
      fd.append('company', company);
      fd.append('documentType', documentType);
      fd.append('availability', availability);
      fd.append('reference', reference);
      fd.append('issuedBy', issuedBy);
      fd.append('subject', subject);
      fd.append('revision', revision.trim());
      fd.append('issueDate', issueDate);
      fd.append('validUntil', validUntil);
      fd.append('sourceLastUpdated', sourceLastUpdated);
      fd.append('remarks', remarks);
      fd.append('editNote', editNote);
      fd.append('removeAttachmentIds', JSON.stringify(Array.from(removedAttachmentIds)));
      newFiles.forEach((f) => fd.append('files', f));

      const res = await updateEDCSDocumentWithFiles(fd);

      if (res.success && res.document) {
        onUpdated(res.document);
        setNewFiles([]);
        setRemovedAttachmentIds(new Set());
        setIsEditing(false);
      } else {
        setError(res.error || t('Update failed.', 'فشل حفظ التعديلات.'));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  };

  const eventsNewestFirst = [...(document.events || [])].reverse();

  return (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
    >
      <div className="relative w-full max-w-4xl rounded-2xl border border-[#BDCEE0] dark:border-zinc-800 bg-white dark:bg-[#121820] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#D2E3F0] dark:border-zinc-800 bg-[#F0F6FA] dark:bg-zinc-900/60">
          <div className="flex items-start gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-teal-500/15 border border-teal-500/30 text-[#0F766E] dark:text-teal-400 shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-bold text-[#0F766E] dark:text-teal-300 bg-white dark:bg-zinc-800 px-2 py-0.5 rounded border border-[#BDCEE0] dark:border-zinc-700">
                  {document.classificationCode}
                </span>
                <span className="text-xs font-bold text-[#173B63] dark:text-white bg-teal-500/15 px-2 py-0.5 rounded border border-teal-500/30 font-mono">
                  {document.currentVersionLabel}
                </span>
                {isEditing && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30">
                    {t('Editing Mode', 'وضع التعديل')}
                  </span>
                )}
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#173B63] dark:text-white mt-1 break-words">
                {getDocumentDisplayTitle(document)}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-[#173B63] dark:hover:text-white hover:bg-zinc-200/60 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form
          id="row-detail-edit-form"
          onSubmit={handleSave}
          className="flex-1 overflow-y-auto p-6 space-y-5 text-xs custom-scrollbar"
        >
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {!isEditing ? (
            <>
              {/* Status Strip */}
              <div className="p-3.5 rounded-xl border border-[#D2E3F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-zinc-900/60 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-wrap">
                  <EDCSValidityBadge
                    status={document.status}
                    daysUntilExpiry={document.daysUntilExpiry}
                  />
                  <EDCSAvailabilityBadge availability={document.availability} />
                </div>
                <div className="text-[11px] text-[#475569] dark:text-zinc-400 flex items-center gap-4 flex-wrap">
                  <span className="flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400" />
                    {t('Entered by:', 'أُدخلت بواسطة:')}{' '}
                    <strong className="text-[#173B63] dark:text-white">
                      {document.createdByName || t('Excel Import', 'استيراد Excel')}
                    </strong>
                  </span>
                  <span className="flex items-center gap-1">
                    <Edit3 className="w-3.5 h-3.5 text-blue-500" />
                    {t('Last modified by:', 'آخر تعديل بواسطة:')}{' '}
                    <strong className="text-[#173B63] dark:text-white">
                      {document.updatedByName || '—'}
                    </strong>
                  </span>
                </div>
              </div>

              {/* Saved Data Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800">
                  <span className="text-[#475569] dark:text-zinc-400 block mb-0.5">
                    {t('Classification Code', 'رمز التصنيف')}
                  </span>
                  <span className="font-mono font-bold text-[#173B63] dark:text-white">
                    {document.classificationCode}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800">
                  <span className="text-[#475569] dark:text-zinc-400 block mb-0.5">
                    {t('Company', 'الشركة')}
                  </span>
                  <span className="font-bold text-[#173B63] dark:text-white">{document.company}</span>
                </div>
                <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800">
                  <span className="text-[#475569] dark:text-zinc-400 block mb-0.5">
                    {t('Document Type', 'نوع الوثيقة')}
                  </span>
                  <span className="font-bold text-[#173B63] dark:text-white">
                    {document.documentType}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800">
                  <span className="text-[#475569] dark:text-zinc-400 block mb-0.5">
                    {t('Reference', 'المرجع')}
                  </span>
                  <span className="font-mono text-[#173B63] dark:text-zinc-200">
                    {document.reference || '—'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800">
                  <span className="text-[#475569] dark:text-zinc-400 block mb-0.5">
                    {t('Issued By', 'جهة الإصدار')}
                  </span>
                  <span className="font-semibold text-[#173B63] dark:text-zinc-200">
                    {document.issuedBy || '—'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800">
                  <span className="text-[#475569] dark:text-zinc-400 block mb-0.5">
                    {t('Revision', 'المراجعة')}
                  </span>
                  <span className="font-mono font-bold text-[#173B63] dark:text-white">
                    {document.revision !== null && document.revision !== undefined
                      ? document.revision
                      : '—'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800">
                  <span className="text-[#475569] dark:text-zinc-400 block mb-0.5">
                    {t('Date of Issue', 'تاريخ الإصدار')}
                  </span>
                  <span className="font-mono text-[#173B63] dark:text-zinc-200">
                    {document.issueDate || '—'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800">
                  <span className="text-[#475569] dark:text-zinc-400 block mb-0.5">
                    {t('Valid Till', 'صالح حتى')}
                  </span>
                  <span className="font-mono font-bold text-[#173B63] dark:text-white">
                    {document.validUntil || t('No Expiry Date', 'بدون تاريخ انتهاء')}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800">
                  <span className="text-[#475569] dark:text-zinc-400 block mb-0.5">
                    {t('Source Last Updated', 'آخر تحديث في المصدر')}
                  </span>
                  <span className="font-mono text-[#173B63] dark:text-zinc-200">
                    {document.sourceLastUpdated || '—'}
                  </span>
                </div>
              </div>

              {document.subject && (
                <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/60 border border-[#D2E3F0] dark:border-zinc-800">
                  <span className="text-[#475569] dark:text-zinc-400 font-semibold block mb-1">
                    {t('Subject', 'الموضوع')}
                  </span>
                  <p className="text-[#173B63] dark:text-zinc-200 whitespace-pre-line">
                    {document.subject}
                  </p>
                </div>
              )}

              {document.remarks && (
                <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/60 border border-[#D2E3F0] dark:border-zinc-800">
                  <span className="text-[#475569] dark:text-zinc-400 font-semibold block mb-1">
                    {t('Remarks', 'ملاحظات')}
                  </span>
                  <p className="text-[#173B63] dark:text-zinc-300 whitespace-pre-line">
                    {document.remarks}
                  </p>
                </div>
              )}

              {/* Current Attachments */}
              {currentAttachments.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-bold text-[#173B63] dark:text-white flex items-center gap-1.5">
                    <Paperclip className="w-4 h-4 text-[#0F766E] dark:text-teal-400" />
                    <span>{t('Attachments', 'المرفقات')} ({currentAttachments.length})</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {currentAttachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900 border border-[#D2E3F0] dark:border-zinc-800"
                      >
                        <span className="truncate font-semibold text-[#173B63] dark:text-white">
                          {att.fileName}
                        </span>
                        <a
                          href={`/api/library/attachments/${att.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0F766E] text-white font-bold text-[11px] shrink-0"
                        >
                          <Download className="w-3 h-3" />
                          <span>{t('Download', 'تحميل')}</span>
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Embedded History / Audit Log */}
              <div className="space-y-2.5 pt-2 border-t border-[#D2E3F0] dark:border-zinc-800">
                <h4 className="font-extrabold text-[#173B63] dark:text-white flex items-center gap-2">
                  <History className="w-4 h-4 text-[#0F766E] dark:text-teal-400" />
                  <span>{t('Entry & Edit History', 'سجل الإدخال والتعديلات (History)')}</span>
                </h4>
                {eventsNewestFirst.length === 0 ? (
                  <p className="text-[#475569] dark:text-zinc-500">
                    {t('No history events recorded.', 'لا توجد أحداث مسجلة.')}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {eventsNewestFirst.map((ev) => (
                      <div
                        key={ev.id}
                        className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-500/15 text-[#0F766E] dark:text-teal-300 border border-teal-500/30 font-mono">
                              {ev.action}
                            </span>
                            {ev.versionLabel && (
                              <span className="font-mono text-[11px] font-bold text-[#173B63] dark:text-zinc-200">
                                {ev.versionLabel}
                              </span>
                            )}
                            <span className="font-semibold text-[#173B63] dark:text-white">
                              {ev.actorType === 'EXCEL_IMPORT'
                                ? t('Imported from Excel (No user in source)', 'استيراد من Excel')
                                : ev.performedByName || t('System User', 'مستخدم النظام')}
                            </span>
                          </div>
                          <span className="font-mono text-[11px] text-[#475569] dark:text-zinc-400 flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {formatDateTime(ev.createdAt)}
                          </span>
                        </div>
                        {ev.notes && (
                          <p className="text-[11px] text-[#475569] dark:text-zinc-400">{ev.notes}</p>
                        )}
                        {ev.changes && ev.changes.length > 0 && (
                          <div className="mt-1.5 rounded-lg border border-[#D2E3F0] dark:border-zinc-800 overflow-hidden">
                            <table className="w-full text-[11px] text-start border-collapse">
                              <thead className="bg-[#F0F6FA] dark:bg-zinc-900">
                                <tr>
                                  <th className="px-2.5 py-1 text-start">{t('Field', 'الحقل')}</th>
                                  <th className="px-2.5 py-1 text-start">{t('Before', 'قبل')}</th>
                                  <th className="px-2.5 py-1 text-start">{t('After', 'بعد')}</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#D2E3F0] dark:divide-zinc-800">
                                {ev.changes.map((c, i) => (
                                  <tr key={i}>
                                    <td className="px-2.5 py-1 font-bold">{t(c.labelEn, c.labelAr)}</td>
                                    <td className="px-2.5 py-1 font-mono text-rose-600 dark:text-rose-300">
                                      {c.before ?? '—'}
                                    </td>
                                    <td className="px-2.5 py-1 font-mono text-emerald-700 dark:text-emerald-300">
                                      {c.after ?? '—'}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            /* INLINE EDIT MODE */
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                    {t('Classification Code', 'رمز التصنيف')} *
                  </label>
                  <input
                    type="text"
                    required
                    value={classificationCode}
                    onChange={(e) => setClassificationCode(e.target.value)}
                    className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                    {t('Company', 'الشركة')} *
                  </label>
                  <input
                    type="text"
                    required
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                    {t('Document Type', 'نوع الوثيقة')} *
                  </label>
                  <input
                    type="text"
                    required
                    value={documentType}
                    onChange={(e) => setDocumentType(e.target.value)}
                    className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                    {t('Availability', 'توفر النسخة المحدثة')}
                  </label>
                  <select
                    value={availability}
                    onChange={(e) => setAvailability(e.target.value as EDCSAvailability)}
                    className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2"
                  >
                    <option value="Available">{t('Available', 'متوفر')}</option>
                    <option value="Unavailable">{t('Unavailable', 'غير متوفر')}</option>
                    <option value="Unspecified">{t('Unspecified', 'غير محدد')}</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                    {t('Reference', 'المرجع')}
                  </label>
                  <input
                    type="text"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                    {t('Revision', 'المراجعة')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={revision}
                    onChange={(e) => setRevision(e.target.value)}
                    className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                    {t('Issued By', 'جهة الإصدار')}
                  </label>
                  <input
                    type="text"
                    value={issuedBy}
                    onChange={(e) => setIssuedBy(e.target.value)}
                    className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                    {t('Subject', 'الموضوع')}
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                    {t('Date of Issue', 'تاريخ الإصدار')}
                  </label>
                  <input
                    type="date"
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 font-mono"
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
                    className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                    {t('Source Last Updated', 'آخر تحديث في المصدر')}
                  </label>
                  <input
                    type="date"
                    value={sourceLastUpdated}
                    onChange={(e) => setSourceLastUpdated(e.target.value)}
                    className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800 flex items-center justify-between">
                <span className="font-semibold text-[#475569] dark:text-zinc-400">
                  {t('Computed Expiry Status:', 'حالة الصلاحية المحسوبة:')}
                </span>
                <EDCSValidityBadge
                  status={liveValidity.status}
                  daysUntilExpiry={liveValidity.daysUntilExpiry}
                />
              </div>

              <div>
                <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                  {t('Remarks', 'ملاحظات')}
                </label>
                <textarea
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                  {t('Edit Note (Optional)', 'ملاحظة التعديل (اختياري)')}
                </label>
                <input
                  type="text"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2"
                />
              </div>

              <EDCSAttachmentEditor
                versionLabel={document.currentVersionLabel}
                existingAttachments={currentAttachments}
                removedAttachmentIds={removedAttachmentIds}
                onToggleRemoveExisting={toggleRemoveExisting}
                newFiles={newFiles}
                onAddFiles={(picked) => setNewFiles((prev) => [...prev, ...picked])}
                onRemoveNewFile={(idx) => setNewFiles((prev) => prev.filter((_, i) => i !== idx))}
              />
            </div>
          )}
        </form>

        {/* Footer Buttons */}
        <div
          className={clsx(
            'flex items-center justify-between gap-3 px-6 py-3.5 border-t border-[#D2E3F0] dark:border-zinc-800 bg-[#F0F6FA] dark:bg-zinc-900/50 text-xs'
          )}
        >
          <div className="flex items-center gap-2">
            {isEditing && canSoftDelete && (
              <button
                key="row-delete-btn"
                type="button"
                onClick={() => {
                  onClose();
                  onRequestDelete(document);
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>{t('Delete', 'حذف')}</span>
              </button>
            )}
            {isEditing && canRenew && onRequestRenew && (
              <button
                key="row-renew-edit-btn"
                type="button"
                onClick={() => {
                  onClose();
                  onRequestRenew(document, true);
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-500/15 hover:bg-teal-500 text-[#0F766E] dark:text-teal-300 hover:text-white border border-teal-500/35 font-bold cursor-pointer transition-colors"
              >
                <RotateCw className="w-4 h-4" />
                <span>{t('Renew', 'تجديد')}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {!isEditing ? (
              <>
                <button
                  key="row-cancel-view-btn"
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-[#BDCEE0] dark:border-zinc-700 text-[#173B63] dark:text-zinc-300 font-bold cursor-pointer"
                >
                  {t('Cancel', 'إلغاء')}
                </button>
                {canRenew && onRequestRenew && (
                  <button
                    key="row-renew-view-btn"
                    type="button"
                    onClick={() => {
                      onClose();
                      onRequestRenew(document, false);
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-500/15 hover:bg-teal-500 text-[#0F766E] dark:text-teal-300 hover:text-white border border-teal-500/35 font-bold cursor-pointer transition-colors"
                  >
                    <RotateCw className="w-4 h-4" />
                    <span>{t('Renew', 'تجديد')}</span>
                  </button>
                )}
                {canEdit && (
                  <button
                    key="row-open-edit-btn"
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setIsEditing(true);
                    }}
                    className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#173B63] hover:bg-[#0F766E] text-white font-bold cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span>{t('Edit', 'تعديل')}</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  key="row-cancel-edit-btn"
                  type="button"
                  onClick={() => {
                    setIsEditing(false);
                    setError(null);
                  }}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl border border-[#BDCEE0] dark:border-zinc-700 text-[#173B63] dark:text-zinc-300 font-bold cursor-pointer"
                >
                  {t('Cancel', 'إلغاء')}
                </button>
                <button
                  key="row-save-edit-btn"
                  type="submit"
                  form="row-detail-edit-form"
                  disabled={saving}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0F766E] hover:bg-[#14B8A6] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>{t('Save Changes', 'حفظ التعديلات')}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
