'use client';

import React, { useState } from 'react';
import { X, Edit3, CheckCircle2, Loader2, AlertTriangle } from 'lucide-react';
import { EDCSAvailability, EDCSDocument } from '@/lib/edcsTypes';
import { bulkUpdateEDCSDocuments } from '@/app/(dashboard)/library/actions/edcsActions';
import { useLanguage } from '@/components/layout/LanguageProvider';

interface EDCSBulkEditModalProps {
  isOpen: boolean;
  selectedDocs: EDCSDocument[];
  onClose: () => void;
  onSuccess: (updatedDocs: EDCSDocument[]) => void;
}

export default function EDCSBulkEditModal({
  isOpen,
  selectedDocs,
  onClose,
  onSuccess,
}: EDCSBulkEditModalProps) {
  const { t, lang } = useLanguage();

  const [applyCompany, setApplyCompany] = useState(false);
  const [company, setCompany] = useState('');

  const [applyDocType, setApplyDocType] = useState(false);
  const [documentType, setDocumentType] = useState('');

  const [applyAvailability, setApplyAvailability] = useState(false);
  const [availability, setAvailability] = useState<EDCSAvailability>('Available');

  const [applyIssuedBy, setApplyIssuedBy] = useState(false);
  const [issuedBy, setIssuedBy] = useState('');

  const [applyValidUntil, setApplyValidUntil] = useState(false);
  const [validUntil, setValidUntil] = useState('');

  const [applyRemarks, setApplyRemarks] = useState(false);
  const [remarks, setRemarks] = useState('');

  const [editNote, setEditNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || selectedDocs.length === 0) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (
      !applyCompany &&
      !applyDocType &&
      !applyAvailability &&
      !applyIssuedBy &&
      !applyValidUntil &&
      !applyRemarks
    ) {
      setError(t('Select at least one field to update.', 'يرجى تحديد حقل واحد على الأقل للتعديل.'));
      return;
    }

    setSaving(true);
    try {
      const res = await bulkUpdateEDCSDocuments(
        selectedDocs.map((d) => d.id),
        {
          ...(applyCompany ? { company } : {}),
          ...(applyDocType ? { documentType } : {}),
          ...(applyAvailability ? { availability } : {}),
          ...(applyIssuedBy ? { issuedBy } : {}),
          ...(applyValidUntil ? { validUntil: validUntil || null } : {}),
          ...(applyRemarks ? { remarks } : {}),
          editNote,
        }
      );

      if (res.success && res.updatedDocuments) {
        onSuccess(res.updatedDocuments);
        onClose();
      } else {
        setError(res.error || t('Bulk edit failed.', 'فشل التعديل الجماعي.'));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Bulk edit failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
    >
      <div className="w-full max-w-xl rounded-2xl border border-[#BDCEE0] dark:border-zinc-800 bg-white dark:bg-[#121820] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-xs">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#D2E3F0] dark:border-zinc-800 bg-[#F0F6FA] dark:bg-zinc-900/60">
          <div className="flex items-center gap-2.5">
            <Edit3 className="w-5 h-5 text-[#0F766E] dark:text-teal-400" />
            <div>
              <h3 className="text-base font-extrabold text-[#173B63] dark:text-white">
                {t('Bulk Edit Selected Documents', 'تعديل جماعي للوثائق المحددة')} ({selectedDocs.length})
              </h3>
              <p className="text-[11px] text-[#475569] dark:text-zinc-400">
                {t(
                  'Check the fields you want to apply to all selected rows.',
                  'فعّل الحقول التي تريد تعديلها على جميع الصفوف المحددة.'
                )}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-zinc-500 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-3.5 custom-scrollbar">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Company */}
          <div className="p-3 rounded-xl border border-[#D2E3F0] dark:border-zinc-800 space-y-2">
            <label className="flex items-center gap-2 font-bold text-[#173B63] dark:text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={applyCompany}
                onChange={(e) => setApplyCompany(e.target.checked)}
                className="w-4 h-4 accent-[#0F766E]"
              />
              <span>{t('Company', 'الشركة')}</span>
            </label>
            {applyCompany && (
              <input
                type="text"
                required
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder={t('New company name...', 'اسم الشركة الجديد...')}
                className="w-full rounded-lg border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2"
              />
            )}
          </div>

          {/* Document Type */}
          <div className="p-3 rounded-xl border border-[#D2E3F0] dark:border-zinc-800 space-y-2">
            <label className="flex items-center gap-2 font-bold text-[#173B63] dark:text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={applyDocType}
                onChange={(e) => setApplyDocType(e.target.checked)}
                className="w-4 h-4 accent-[#0F766E]"
              />
              <span>{t('Document Type', 'نوع الوثيقة')}</span>
            </label>
            {applyDocType && (
              <input
                type="text"
                required
                value={documentType}
                onChange={(e) => setDocumentType(e.target.value)}
                placeholder={t('New document type...', 'نوع الوثيقة الجديد...')}
                className="w-full rounded-lg border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2"
              />
            )}
          </div>

          {/* Availability */}
          <div className="p-3 rounded-xl border border-[#D2E3F0] dark:border-zinc-800 space-y-2">
            <label className="flex items-center gap-2 font-bold text-[#173B63] dark:text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={applyAvailability}
                onChange={(e) => setApplyAvailability(e.target.checked)}
                className="w-4 h-4 accent-[#0F766E]"
              />
              <span>{t('Updated Document Availability', 'توفر نسخة محدثة')}</span>
            </label>
            {applyAvailability && (
              <select
                value={availability}
                onChange={(e) => setAvailability(e.target.value as EDCSAvailability)}
                className="w-full rounded-lg border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2"
              >
                <option value="Available">{t('Available', 'متوفر')}</option>
                <option value="Unavailable">{t('Unavailable', 'غير متوفر')}</option>
                <option value="Unspecified">{t('Unspecified', 'غير محدد')}</option>
              </select>
            )}
          </div>

          {/* Issued By */}
          <div className="p-3 rounded-xl border border-[#D2E3F0] dark:border-zinc-800 space-y-2">
            <label className="flex items-center gap-2 font-bold text-[#173B63] dark:text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={applyIssuedBy}
                onChange={(e) => setApplyIssuedBy(e.target.checked)}
                className="w-4 h-4 accent-[#0F766E]"
              />
              <span>{t('Issued By', 'جهة الإصدار')}</span>
            </label>
            {applyIssuedBy && (
              <input
                type="text"
                value={issuedBy}
                onChange={(e) => setIssuedBy(e.target.value)}
                className="w-full rounded-lg border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2"
              />
            )}
          </div>

          {/* Valid Till */}
          <div className="p-3 rounded-xl border border-[#D2E3F0] dark:border-zinc-800 space-y-2">
            <label className="flex items-center gap-2 font-bold text-[#173B63] dark:text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={applyValidUntil}
                onChange={(e) => setApplyValidUntil(e.target.checked)}
                className="w-4 h-4 accent-[#0F766E]"
              />
              <span>{t('Valid Till', 'صالح حتى')}</span>
            </label>
            {applyValidUntil && (
              <input
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="w-full rounded-lg border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 font-mono"
              />
            )}
          </div>

          {/* Remarks */}
          <div className="p-3 rounded-xl border border-[#D2E3F0] dark:border-zinc-800 space-y-2">
            <label className="flex items-center gap-2 font-bold text-[#173B63] dark:text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={applyRemarks}
                onChange={(e) => setApplyRemarks(e.target.checked)}
                className="w-4 h-4 accent-[#0F766E]"
              />
              <span>{t('Remarks', 'ملاحظات')}</span>
            </label>
            {applyRemarks && (
              <textarea
                rows={2}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className="w-full rounded-lg border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2"
              />
            )}
          </div>

          <div>
            <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
              {t('Edit Note (Optional)', 'سبب التعديل (اختياري)')}
            </label>
            <input
              type="text"
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#D2E3F0] dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 rounded-xl border border-[#BDCEE0] dark:border-zinc-700 font-bold cursor-pointer"
            >
              {t('Cancel', 'إلغاء')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0F766E] hover:bg-[#14B8A6] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>{t('Save Changes', 'حفظ التعديلات')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
