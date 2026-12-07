'use client';

import React, { useState } from 'react';
import {
  X,
  RotateCw,
  History,
  AlertTriangle,
  Loader2,
  Paperclip,
  Trash2,
} from 'lucide-react';
import {
  EDCSAvailability,
  EDCSDocument,
  computeValidityStatus,
  formatFileSize,
  getDocumentDisplayTitle,
  getMuscatTodayISO,
} from '@/lib/edcsTypes';
import { renewEDCSDocument } from '@/app/(dashboard)/library/actions/edcsActions';
import { useLanguage } from '@/components/layout/LanguageProvider';
import { EDCSValidityBadge } from '@/components/library/EDCSBadges';

interface EDCSRenewDocumentModalProps {
  isOpen: boolean;
  document: EDCSDocument | null;
  onClose: () => void;
  onSuccess: (updatedDoc: EDCSDocument) => void;
}

export default function EDCSRenewDocumentModal({
  isOpen,
  document,
  onClose,
  onSuccess,
}: EDCSRenewDocumentModalProps) {
  if (!isOpen || !document) return null;

  return (
    <EDCSRenewDocumentModalBody
      key={`${document.id}-${document.currentVersionNumber}`}
      document={document}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
}

function EDCSRenewDocumentModalBody({
  document,
  onClose,
  onSuccess,
}: {
  document: EDCSDocument;
  onClose: () => void;
  onSuccess: (updatedDoc: EDCSDocument) => void;
}) {
  const { t, lang } = useLanguage();

  const [issueDate, setIssueDate] = useState(getMuscatTodayISO());
  const [validUntil, setValidUntil] = useState('');
  const [reference, setReference] = useState(document.reference || '');
  const [issuedBy, setIssuedBy] = useState(document.issuedBy || '');
  const [subject, setSubject] = useState(document.subject || '');
  const [availability, setAvailability] = useState<EDCSAvailability>('Available');
  const [revision, setRevision] = useState(
    document.revision !== null && document.revision !== undefined
      ? String(document.revision + 1)
      : '1'
  );
  const [notes, setNotes] = useState('');
  const [files, setFiles] = useState<File[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nextVerLabel = `v${(document.currentVersionNumber || document.versions?.length || 1) + 1}`;
  const liveValidity = computeValidityStatus(validUntil || null);

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    if (picked.length > 0) {
      setFiles((prev) => [...prev, ...picked]);
    }
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!validUntil) {
      setError(
        t('New Valid Till date is required for renewal.', 'تاريخ الانتهاء الجديد مطلوب للتجديد.')
      );
      return;
    }

    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('docId', document.id);
      fd.append('issueDate', issueDate);
      fd.append('validUntil', validUntil);
      fd.append('reference', reference);
      fd.append('issuedBy', issuedBy);
      fd.append('subject', subject);
      fd.append('availability', availability);
      fd.append('revision', revision);
      fd.append('remarks', document.remarks || '');
      fd.append('notes', notes);
      files.forEach((f) => fd.append('files', f));

      const res = await renewEDCSDocument(fd);
      if (res.success && res.document) {
        onSuccess(res.document);
        onClose();
      } else {
        setError(res.error || t('Renewal failed.', 'فشل تجديد الوثيقة.'));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Renewal error.');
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
              <RotateCw className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#173B63] dark:text-white">
                {t('Renew Document', 'تجديد الوثيقة')}
              </h3>
              <p className="text-xs text-[#475569] dark:text-zinc-400">
                {document.classificationCode} — {getDocumentDisplayTitle(document)}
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

        <div className="px-6 py-3 bg-teal-500/10 border-b border-teal-500/20 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#0F766E] dark:text-teal-300 font-bold">
            <History className="w-4 h-4" />
            <span>
              {t('New Version:', 'الإصدار الجديد:')}{' '}
              <span className="font-mono">{document.currentVersionLabel}</span> &rarr;{' '}
              <span className="font-mono text-[#173B63] dark:text-white">{nextVerLabel}</span>
            </span>
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-teal-500/15 text-[#0F766E] dark:text-teal-300 border border-teal-500/30">
            {t(
              'Previous version, dates & attachments preserved',
              'يتم الاحتفاظ بالإصدار السابق وتواريخه ومرفقاته'
            )}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs custom-scrollbar">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900 border border-[#D2E3F0] dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[#475569] dark:text-zinc-400">
              {t('Previous Valid Till:', 'تاريخ الانتهاء السابق:')}{' '}
              <strong className="font-mono text-[#173B63] dark:text-white">
                {document.validUntil || t('None', 'بدون')}
              </strong>
            </span>
            <span className="text-[#475569] dark:text-zinc-400">
              {t('Previous Attachments:', 'مرفقات الإصدار السابق:')}{' '}
              <strong className="font-mono">
                {document.versions?.[0]?.attachments?.length || 0}
              </strong>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                {t('New Date of Issue', 'تاريخ الإصدار الجديد')}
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
                {t('New Valid Till', 'تاريخ الانتهاء الجديد')} <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 font-mono text-[#173B63] dark:text-white"
              />
            </div>

            <div>
              <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                {t('New Revision', 'رقم المراجعة الجديد')}
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={revision}
                onChange={(e) => setRevision(e.target.value)}
                className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 font-mono text-[#173B63] dark:text-white"
              />
            </div>
          </div>

          {validUntil && (
            <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800 flex items-center justify-between">
              <span className="text-[#475569] dark:text-zinc-400 font-semibold">
                {t('New Computed Expiry Status:', 'حالة الصلاحية الجديدة:')}
              </span>
              <EDCSValidityBadge
                status={liveValidity.status}
                daysUntilExpiry={liveValidity.daysUntilExpiry}
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                {t('Availability', 'توفر النسخة المحدثة')}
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

          <div>
            <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
              {t(
                'Renewed Version Attachments (Multiple Files Allowed)',
                'مرفقات الإصدار المجدد (يمكن اختيار عدة ملفات)'
              )}
            </label>
            <div className="border-2 border-dashed border-[#BDCEE0] dark:border-zinc-700 rounded-xl p-4 text-center hover:border-[#14B8A6] bg-[#F8FAFC] dark:bg-zinc-900/40 relative">
              <input
                type="file"
                multiple
                onChange={handleFilesSelected}
                accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
              <div className="flex flex-col items-center gap-1 pointer-events-none">
                <Paperclip className="w-5 h-5 text-[#0F766E] dark:text-teal-400" />
                <span className="font-semibold text-[#173B63] dark:text-zinc-300">
                  {t(
                    'Click or drop files to attach to',
                    'اضغط أو اسحب الملفات لإرفاقها بالإصدار'
                  )}{' '}
                  {nextVerLabel}
                </span>
              </div>
            </div>

            {files.length > 0 && (
              <div className="mt-2 space-y-1.5">
                {files.map((f, i) => (
                  <div
                    key={`${f.name}-${i}`}
                    className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#F0F6FA] dark:bg-zinc-900 border border-[#D2E3F0] dark:border-zinc-800"
                  >
                    <span className="truncate font-medium text-[#173B63] dark:text-zinc-200">
                      {f.name} ({formatFileSize(f.size)})
                    </span>
                    <button
                      type="button"
                      onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))}
                      className="text-rose-500 hover:text-rose-400 cursor-pointer p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
              {t('Renewal Notes', 'ملاحظات التجديد')}
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t(
                'e.g. Renewed after annual compliance inspection...',
                'مثال: تم التجديد بعد الفحص السنوي...'
              )}
              className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 text-[#173B63] dark:text-white"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#D2E3F0] dark:border-zinc-800">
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
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCw className="w-4 h-4" />}
              <span>{t('Confirm Renewal', 'تأكيد التجديد')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
