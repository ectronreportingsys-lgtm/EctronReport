'use client';

import React, { useState } from 'react';
import { X, Edit3, Loader2, AlertTriangle, CheckCircle2, RotateCw } from 'lucide-react';
import {
  EDCSAvailability,
  EDCSDocument,
  computeValidityStatus,
} from '@/lib/edcsTypes';
import { updateEDCSDocumentWithFiles } from '@/app/(dashboard)/library/actions/edcsActions';
import { useLanguage } from '@/components/layout/LanguageProvider';
import { EDCSValidityBadge } from '@/components/library/EDCSBadges';
import EDCSAttachmentEditor from '@/components/library/EDCSAttachmentEditor';

interface EDCSEditDocumentModalProps {
  isOpen: boolean;
  document: EDCSDocument | null;
  canRenew?: boolean;
  onClose: () => void;
  onSuccess: (updated: EDCSDocument) => void;
  onRequestRenew?: (doc: EDCSDocument) => void;
}

export default function EDCSEditDocumentModal({
  isOpen,
  document,
  canRenew = false,
  onClose,
  onSuccess,
  onRequestRenew,
}: EDCSEditDocumentModalProps) {
  if (!isOpen || !document) return null;

  return (
    <EDCSEditDocumentModalBody
      key={`${document.id}-${document.updatedAt}`}
      document={document}
      canRenew={canRenew}
      onClose={onClose}
      onSuccess={onSuccess}
      onRequestRenew={onRequestRenew}
    />
  );
}

function EDCSEditDocumentModalBody({
  document,
  canRenew,
  onClose,
  onSuccess,
  onRequestRenew,
}: {
  document: EDCSDocument;
  canRenew: boolean;
  onClose: () => void;
  onSuccess: (updated: EDCSDocument) => void;
  onRequestRenew?: (doc: EDCSDocument) => void;
}) {
  const { t, lang } = useLanguage();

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

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentVersion =
    document.versions?.find((v) => v.isCurrent) || document.versions?.[0] || null;
  const existingAttachments = currentVersion?.attachments || [];
  const liveValidity = computeValidityStatus(validUntil || null);

  const toggleRemoveExisting = (attId: string) => {
    setRemovedAttachmentIds((prev) => {
      const next = new Set(prev);
      if (next.has(attId)) next.delete(attId);
      else next.add(attId);
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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

    setLoading(true);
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
        onSuccess(res.document);
        onClose();
      } else {
        setError(res.error || t('Update failed.', 'فشل التحديث.'));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error updating document.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
    >
      <div className="relative w-full max-w-2xl rounded-2xl border border-[#BDCEE0] dark:border-zinc-800 bg-white dark:bg-[#121820] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#D2E3F0] dark:border-zinc-800 bg-[#F0F6FA] dark:bg-zinc-900/60">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-500/15 border border-teal-500/30 text-[#0F766E] dark:text-teal-400">
              <Edit3 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#173B63] dark:text-white">
                {t('Edit Document Metadata', 'تعديل بيانات الوثيقة')}
              </h3>
              <p className="text-xs text-[#475569] dark:text-zinc-400">
                {t(
                  'Changed fields will be recorded with before & after values in the audit timeline.',
                  'سيتم تسجيل الحقول المتغيرة وقيمها قبل وبعد في السجل الزمني للوثيقة.'
                )}
              </p>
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

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs custom-scrollbar">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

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
                className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 font-mono text-[#173B63] dark:text-white"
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
                className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 text-[#173B63] dark:text-white"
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
                className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 text-[#173B63] dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                {t('Availability', 'توفر نسخة محدثة')}
              </label>
              <select
                value={availability}
                onChange={(e) => setAvailability(e.target.value as EDCSAvailability)}
                className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 text-[#173B63] dark:text-white"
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
                className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 font-mono text-[#173B63] dark:text-white"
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
                placeholder={t('e.g. 0', 'مثال: 0')}
                className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 font-mono text-[#173B63] dark:text-white"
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
                className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 text-[#173B63] dark:text-white"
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
                className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 text-[#173B63] dark:text-white"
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
                className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 font-mono text-[#173B63] dark:text-white"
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
                className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 font-mono text-[#173B63] dark:text-white"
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
                className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 font-mono text-[#173B63] dark:text-white"
              />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800 flex items-center justify-between">
            <span className="font-semibold text-[#475569] dark:text-zinc-400">
              {t('Computed Expiry Status (Muscat):', 'حالة الصلاحية المحسوبة (توقيت مسقط):')}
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
              className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 text-[#173B63] dark:text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
              {t('Edit Reason / Audit Note (Optional)', 'سبب التعديل (اختياري)')}
            </label>
            <input
              type="text"
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              placeholder={t(
                'e.g. Corrected reference number from updated scan',
                'مثال: تصحيح الرقم المرجعي أو تحديث الملف المرفق'
              )}
              className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 text-[#173B63] dark:text-white"
            />
          </div>

          <EDCSAttachmentEditor
            versionLabel={document.currentVersionLabel}
            existingAttachments={existingAttachments}
            removedAttachmentIds={removedAttachmentIds}
            onToggleRemoveExisting={toggleRemoveExisting}
            newFiles={newFiles}
            onAddFiles={(picked) => setNewFiles((prev) => [...prev, ...picked])}
            onRemoveNewFile={(idx) => setNewFiles((prev) => prev.filter((_, i) => i !== idx))}
          />

          <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#D2E3F0] dark:border-zinc-800">
            <div>
              {canRenew && onRequestRenew && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequestRenew(document);
                  }}
                  disabled={loading}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-500/15 hover:bg-teal-500 text-[#0F766E] dark:text-teal-300 hover:text-white border border-teal-500/35 font-bold cursor-pointer transition-colors disabled:opacity-50"
                >
                  <RotateCw className="w-4 h-4" />
                  <span>{t('Renew', 'تجديد')}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="px-4 py-2 rounded-xl border border-[#BDCEE0] dark:border-zinc-700 text-[#173B63] dark:text-zinc-300 font-bold cursor-pointer"
              >
                {t('Cancel', 'إلغاء')}
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#0F766E] hover:bg-[#14B8A6] text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>{t('Save Changes', 'حفظ التعديلات')}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
