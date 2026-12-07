'use client';

import React from 'react';
import {
  X,
  FileText,
  Download,
  Paperclip,
  Calendar,
  Building2,
  Hash,
  User,
  Clock,
  Info,
  History,
} from 'lucide-react';
import { EDCSDocument, getDocumentDisplayTitle } from '@/lib/edcsTypes';
import { useLanguage } from '@/components/layout/LanguageProvider';
import { EDCSAvailabilityBadge, EDCSValidityBadge } from '@/components/library/EDCSBadges';

interface EDCSViewDocumentModalProps {
  isOpen: boolean;
  document: EDCSDocument | null;
  onClose: () => void;
  onOpenTimeline?: (doc: EDCSDocument) => void;
}

export default function EDCSViewDocumentModal({
  isOpen,
  document,
  onClose,
  onOpenTimeline,
}: EDCSViewDocumentModalProps) {
  const { t, lang } = useLanguage();

  if (!isOpen || !document) return null;

  const displayTitle = getDocumentDisplayTitle(document);
  const currentVersion =
    document.versions?.find((v) => v.isCurrent) || document.versions?.[0] || null;
  const currentAttachments = currentVersion?.attachments || [];

  return (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
    >
      <div className="relative w-full max-w-3xl rounded-2xl border border-[#BDCEE0] dark:border-zinc-800 bg-white dark:bg-[#121820] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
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
                {document.revision !== null && document.revision !== undefined && (
                  <span className="text-xs font-mono font-semibold text-[#475569] dark:text-zinc-300 bg-white dark:bg-zinc-800 px-2 py-0.5 rounded border border-[#BDCEE0] dark:border-zinc-700">
                    {t('Rev', 'مراجعة')}: {document.revision}
                  </span>
                )}
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#173B63] dark:text-white mt-1.5 break-words">
                {displayTitle}
              </h3>
              <p className="text-xs text-[#475569] dark:text-zinc-400 mt-0.5">
                {document.company} • {document.documentType}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-[#173B63] dark:hover:text-white hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs custom-scrollbar">
          {/* Status & Availability Bar */}
          <div className="p-4 rounded-xl border border-[#D2E3F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-zinc-900/60 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-wrap">
              <div>
                <span className="text-[11px] text-[#475569] dark:text-zinc-400 block mb-1">
                  {t('Validity Status (Asia/Muscat)', 'حالة الصلاحية (توقيت مسقط)')}
                </span>
                <EDCSValidityBadge
                  status={document.status}
                  daysUntilExpiry={document.daysUntilExpiry}
                />
              </div>
              <div className="h-8 w-px bg-[#D2E3F0] dark:bg-zinc-800 hidden sm:block" />
              <div>
                <span className="text-[11px] text-[#475569] dark:text-zinc-400 block mb-1">
                  {t('Updated Document Availability', 'توفر نسخة محدثة')}
                </span>
                <EDCSAvailabilityBadge availability={document.availability} />
              </div>
            </div>

            {onOpenTimeline && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenTimeline(document);
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#173B63] hover:bg-[#0F766E] text-white font-bold text-xs transition-colors cursor-pointer"
              >
                <History className="w-3.5 h-3.5" />
                <span>{t('Open Timeline', 'فتح السجل الزمني')}</span>
              </button>
            )}
          </div>

          {/* Fields Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800">
              <span className="text-[#475569] dark:text-zinc-400 font-semibold flex items-center gap-1 mb-1">
                <Hash className="w-3.5 h-3.5" />
                {t('Classification Code', 'رمز التصنيف')}
              </span>
              <span className="font-mono font-bold text-[#173B63] dark:text-white">
                {document.classificationCode}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800">
              <span className="text-[#475569] dark:text-zinc-400 font-semibold flex items-center gap-1 mb-1">
                <Building2 className="w-3.5 h-3.5" />
                {t('Company', 'الشركة')}
              </span>
              <span className="font-bold text-[#173B63] dark:text-white">{document.company}</span>
            </div>

            <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800">
              <span className="text-[#475569] dark:text-zinc-400 font-semibold block mb-1">
                {t('Document Type', 'نوع الوثيقة')}
              </span>
              <span className="font-bold text-[#173B63] dark:text-white">
                {document.documentType}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800">
              <span className="text-[#475569] dark:text-zinc-400 font-semibold block mb-1">
                {t('Reference', 'المرجع')}
              </span>
              <span className="font-mono text-[#173B63] dark:text-zinc-200 break-all">
                {document.reference || '—'}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800">
              <span className="text-[#475569] dark:text-zinc-400 font-semibold block mb-1">
                {t('Issued By', 'جهة الإصدار')}
              </span>
              <span className="font-semibold text-[#173B63] dark:text-zinc-200">
                {document.issuedBy || '—'}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800">
              <span className="text-[#475569] dark:text-zinc-400 font-semibold block mb-1">
                {t('Revision', 'رقم المراجعة')}
              </span>
              <span className="font-mono font-bold text-[#173B63] dark:text-zinc-200">
                {document.revision !== null && document.revision !== undefined
                  ? document.revision
                  : '—'}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800">
              <span className="text-[#475569] dark:text-zinc-400 font-semibold flex items-center gap-1 mb-1">
                <Calendar className="w-3.5 h-3.5" />
                {t('Date of Issue', 'تاريخ الإصدار')}
              </span>
              <span className="font-mono text-[#173B63] dark:text-zinc-200">
                {document.issueDate || '—'}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800">
              <span className="text-[#475569] dark:text-zinc-400 font-semibold flex items-center gap-1 mb-1">
                <Clock className="w-3.5 h-3.5" />
                {t('Valid Till', 'صالح حتى')}
              </span>
              <span className="font-mono font-bold text-[#173B63] dark:text-white">
                {document.validUntil || t('No Expiry Date', 'بدون تاريخ انتهاء')}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800">
              <span className="text-[#475569] dark:text-zinc-400 font-semibold block mb-1">
                {t('Source Last Updated', 'آخر تحديث في المصدر')}
              </span>
              <span className="font-mono text-[#173B63] dark:text-zinc-200">
                {document.sourceLastUpdated || '—'}
              </span>
            </div>
          </div>

          {/* Subject & Remarks */}
          {document.subject && (
            <div className="p-3.5 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/60 border border-[#D2E3F0] dark:border-zinc-800">
              <span className="text-[#475569] dark:text-zinc-400 font-semibold block mb-1">
                {t('Subject', 'الموضوع')}
              </span>
              <p className="text-[#173B63] dark:text-zinc-200 whitespace-pre-line">
                {document.subject}
              </p>
            </div>
          )}

          {document.remarks && (
            <div className="p-3.5 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/60 border border-[#D2E3F0] dark:border-zinc-800">
              <span className="text-[#475569] dark:text-zinc-400 font-semibold flex items-center gap-1 mb-1">
                <Info className="w-3.5 h-3.5" />
                {t('Remarks', 'ملاحظات')}
              </span>
              <p className="text-[#173B63] dark:text-zinc-300 whitespace-pre-line">
                {document.remarks}
              </p>
            </div>
          )}

          {/* System Audit Metadata (separate from Source Last Updated) */}
          <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/50 border border-[#D2E3F0] dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#475569] dark:text-zinc-400">
            <span className="flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400" />
              <span>
                {t('System Updated By:', 'آخر تحديث في النظام بواسطة:')}{' '}
                <strong className="text-[#173B63] dark:text-zinc-200">
                  {document.updatedByName || t('System', 'النظام')}
                </strong>
              </span>
            </span>
            <span className="font-mono">
              {t('System Updated At:', 'وقت التحديث في النظام:')}{' '}
              {document.updatedAt ? document.updatedAt.slice(0, 19).replace('T', ' ') : '—'}
            </span>
          </div>

          {/* Current Version Attachments */}
          <div className="space-y-2">
            <h4 className="font-bold text-[#173B63] dark:text-white flex items-center gap-1.5">
              <Paperclip className="w-4 h-4 text-[#0F766E] dark:text-teal-400" />
              <span>
                {t('Current Version Attachments', 'مرفقات الإصدار الحالي')} (
                {currentAttachments.length})
              </span>
            </h4>
            {currentAttachments.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-[#BDCEE0] dark:border-zinc-800 text-center text-[#475569] dark:text-zinc-500">
                {t('No files attached to this version.', 'لا توجد مرفقات مرتبطة بهذا الإصدار.')}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {currentAttachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900/80 border border-[#D2E3F0] dark:border-zinc-800"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#173B63] dark:text-white truncate">
                        {att.fileName}
                      </p>
                      <p className="text-[11px] text-[#475569] dark:text-zinc-400">
                        {att.fileSizeLabel}
                      </p>
                    </div>
                    <a
                      href={`/api/library/attachments/${att.id}`}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#14B8A6] text-white font-bold text-[11px] shrink-0 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{t('Download', 'تحميل')}</span>
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-6 py-3 border-t border-[#D2E3F0] dark:border-zinc-800 bg-[#F0F6FA] dark:bg-zinc-900/40">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white dark:bg-zinc-800 border border-[#BDCEE0] dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-[#173B63] dark:text-zinc-200 text-xs font-bold cursor-pointer"
          >
            {t('Close', 'إغلاق')}
          </button>
        </div>
      </div>
    </div>
  );
}
