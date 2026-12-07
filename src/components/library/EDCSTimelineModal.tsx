'use client';

import React, { useMemo, useState } from 'react';
import clsx from 'clsx';
import {
  X,
  History,
  UserCheck,
  FileSpreadsheet,
  Clock,
  Download,
  Paperclip,
  ChevronRight,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  RotateCw,
  Edit3,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import {
  EDCSDocument,
  EDCSTimelineNode,
  buildTimelineEntries,
  getDocumentDisplayTitle,
} from '@/lib/edcsTypes';
import { useLanguage } from '@/components/layout/LanguageProvider';

interface EDCSTimelineModalProps {
  isOpen: boolean;
  document: EDCSDocument | null;
  onClose: () => void;
}

export default function EDCSTimelineModal({
  isOpen,
  document,
  onClose,
}: EDCSTimelineModalProps) {
  const { t, lang } = useLanguage();
  const [selectedNode, setSelectedNode] = useState<EDCSTimelineNode | null>(null);

  const nodes = useMemo(() => {
    if (!document) return [];
    return buildTimelineEntries(document);
  }, [document]);

  if (!isOpen || !document) return null;

  const getNodeIcon = (node: EDCSTimelineNode) => {
    if (node.kind === 'COMPUTED_EXPIRY') {
      return node.isExpiredMilestone ? AlertTriangle : Clock;
    }
    if (node.kind === 'SOURCE_IMPORT') return FileSpreadsheet;
    switch (node.action) {
      case 'RENEW':
        return RotateCw;
      case 'UPDATE':
        return Edit3;
      case 'SOFT_DELETE':
        return Trash2;
      case 'RESTORE':
        return RotateCcw;
      default:
        return CheckCircle2;
    }
  };

  const formatDateDisplay = (iso: string) => {
    if (!iso) return '—';
    if (iso.length <= 10) return iso;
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

  return (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
    >
      <div className="relative w-full max-w-4xl rounded-2xl border border-[#BDCEE0] dark:border-zinc-800 bg-white dark:bg-[#121820] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#D2E3F0] dark:border-zinc-800 bg-[#F0F6FA] dark:bg-zinc-900/60">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-teal-500/15 border border-teal-500/30 text-[#0F766E] dark:text-teal-400">
              <History className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-bold text-[#0F766E] dark:text-teal-300 bg-white dark:bg-zinc-800 px-2 py-0.5 rounded border border-[#BDCEE0] dark:border-zinc-700">
                  {document.classificationCode}
                </span>
                <span className="text-xs font-bold text-[#173B63] dark:text-white bg-teal-500/15 px-2 py-0.5 rounded border border-teal-500/30 font-mono">
                  {document.currentVersionLabel}
                </span>
              </div>
              <h3 className="text-base font-extrabold text-[#173B63] dark:text-white mt-1 truncate">
                {t('Document Timeline', 'السجل الزمني للوثيقة')}: {getDocumentDisplayTitle(document)}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedNode(null);
              onClose();
            }}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-[#173B63] dark:hover:text-white hover:bg-zinc-200/60 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Legend distinguishing User Actions vs Source Import vs Computed Expiry */}
        <div className="px-6 py-2.5 bg-[#F8FAFC] dark:bg-zinc-950/60 border-b border-[#D2E3F0] dark:border-zinc-800 flex flex-wrap items-center gap-4 text-[11px]">
          <span className="flex items-center gap-1.5 font-semibold text-[#0F766E] dark:text-teal-300">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0F766E] dark:bg-teal-400" />
            {t('User Action (with account & time)', 'حدث مستخدم (مع الحساب والتوقيت)')}
          </span>
          <span className="flex items-center gap-1.5 font-semibold text-blue-700 dark:text-blue-300">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
            {t('Excel Source Import (no fabricated user)', 'استيراد من المصدر (دون نسب مستخدم غير مذكور)')}
          </span>
          <span className="flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            {t('Computed Version Expiry Date', 'تاريخ انتهاء محسوب من بيانات الإصدار')}
          </span>
        </div>

        {/* Vertical Timeline */}
        <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
          {nodes.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500">
              {t('No timeline events recorded for this document.', 'لا توجد أحداث مسجلة لهذه الوثيقة.')}
            </div>
          ) : (
            <div className="relative ps-8 space-y-5">
              {/* Vertical rail */}
              <div className="absolute top-2 bottom-2 start-3.5 w-0.5 bg-[#BDCEE0] dark:bg-zinc-800" />

              {nodes.map((node, index) => {
                const Icon = getNodeIcon(node);
                const isComputed = node.kind === 'COMPUTED_EXPIRY';
                const isSource = node.kind === 'SOURCE_IMPORT';
                const isLatestEvent = index === 0;

                return (
                  <div key={node.id} className="relative">
                    {/* Timeline dot */}
                    <span
                      className={clsx(
                        'absolute -start-8 top-3 w-7 h-7 rounded-full flex items-center justify-center border-2 shadow-sm',
                        isComputed
                          ? node.isExpiredMilestone
                            ? 'bg-rose-500/20 border-rose-500 text-rose-500'
                            : 'bg-amber-500/20 border-amber-500 text-amber-500'
                          : isSource
                            ? 'bg-blue-500/20 border-blue-500 text-blue-500'
                            : 'bg-teal-500/20 border-[#0F766E] dark:border-teal-400 text-[#0F766E] dark:text-teal-300'
                      )}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>

                    {/* Clickable Timeline Card */}
                    <button
                      type="button"
                      onClick={() => setSelectedNode(node)}
                      className={clsx(
                        'w-full text-start p-4 rounded-xl border transition-all cursor-pointer group',
                        'bg-[#F8FAFC] hover:bg-[#F0FDFA] dark:bg-zinc-900/70 dark:hover:bg-zinc-800/80',
                        'border-[#D2E3F0] hover:border-[#14B8A6] dark:border-zinc-800 dark:hover:border-teal-500/60'
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={clsx(
                              'px-2 py-0.5 rounded-full text-[10px] font-bold border',
                              isComputed
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                                : isSource
                                  ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30'
                                  : 'bg-teal-500/15 text-[#0F766E] dark:text-teal-300 border-teal-500/30'
                            )}
                          >
                            {isComputed
                              ? t('Computed Expiry Milestone', 'موعد انتهاء محسوب')
                              : isSource
                                ? t('Excel Source Import', 'استيراد من Excel')
                                : t('User Action', 'حدث مستخدم')}
                          </span>
                          {node.versionLabel && (
                            <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-white dark:bg-zinc-800 border border-[#BDCEE0] dark:border-zinc-700 text-[#173B63] dark:text-zinc-200">
                              {node.versionLabel}
                            </span>
                          )}
                          {isLatestEvent && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                              {t('Latest / Active', 'الأحدث / النشط')}
                            </span>
                          )}
                          <h4 className="text-sm font-extrabold text-[#173B63] dark:text-white group-hover:text-[#0F766E] dark:group-hover:text-teal-300">
                            {t(node.titleEn, node.titleAr)}
                          </h4>
                        </div>

                        <div className="flex items-center gap-2 text-[11px] font-mono text-[#475569] dark:text-zinc-400">
                          <Calendar className="w-3.5 h-3.5" />
                          <span>{formatDateDisplay(node.dateISO)}</span>
                          <ChevronRight className="w-4 h-4 text-[#0F766E] dark:text-teal-400 rtl:rotate-180" />
                        </div>
                      </div>

                      <p className="text-xs text-[#475569] dark:text-zinc-400 mt-1.5">
                        {t(node.subtitleEn, node.subtitleAr)}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-[#475569] dark:text-zinc-400">
                        {node.actorType === 'USER' && node.actorName && (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#173B63] dark:text-zinc-200">
                            <UserCheck className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400" />
                            {node.actorName}
                            {node.actorUsername ? ` (@${node.actorUsername})` : ''}
                          </span>
                        )}
                        {node.changes && node.changes.length > 0 && (
                          <span className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25 font-semibold">
                            {node.changes.length} {t('field change(s)', 'حقول متغيرة')}
                          </span>
                        )}
                        {node.versionData && node.versionData.attachments?.length > 0 && (
                          <span className="inline-flex items-center gap-1 text-[#0F766E] dark:text-teal-300 font-semibold">
                            <Paperclip className="w-3 h-3" />
                            {node.versionData.attachments.length} {t('attachment(s)', 'مرفقات')}
                          </span>
                        )}
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between px-6 py-3 border-t border-[#D2E3F0] dark:border-zinc-800 bg-[#F0F6FA] dark:bg-zinc-900/40 text-xs">
          <span className="text-[#475569] dark:text-zinc-400">
            {t('Click any timeline point to inspect version snapshot, attachments, and diffs.', 'اضغط على أي نقطة لعرض تفاصيل الحدث وبيانات الإصدار والمرفقات والتغييرات.')}
          </span>
          <button
            type="button"
            onClick={() => {
              setSelectedNode(null);
              onClose();
            }}
            className="px-4 py-2 rounded-xl bg-white dark:bg-zinc-800 border border-[#BDCEE0] dark:border-zinc-700 text-[#173B63] dark:text-zinc-200 font-bold cursor-pointer"
          >
            {t('Close', 'إغلاق')}
          </button>
        </div>
      </div>

      {/* Node Details Sub-Modal */}
      {selectedNode && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="relative w-full max-w-2xl rounded-2xl border border-[#BDCEE0] dark:border-zinc-700 bg-white dark:bg-[#161e29] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#D2E3F0] dark:border-zinc-800 bg-[#F0F6FA] dark:bg-zinc-900">
              <div>
                <span className="text-[11px] font-bold text-[#0F766E] dark:text-teal-400 uppercase">
                  {selectedNode.kind === 'COMPUTED_EXPIRY'
                    ? t('Computed Expiry Milestone', 'موعد انتهاء محسوب')
                    : selectedNode.kind === 'SOURCE_IMPORT'
                      ? t('Imported Source Record', 'سجل مستورد من المصدر')
                      : t('User Action Details', 'تفاصيل إجراء المستخدم')}
                </span>
                <h4 className="text-base font-extrabold text-[#173B63] dark:text-white mt-0.5">
                  {t(selectedNode.titleEn, selectedNode.titleAr)}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNode(null)}
                className="p-1.5 rounded-lg text-zinc-500 hover:text-[#173B63] dark:hover:text-white hover:bg-zinc-200/60 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs custom-scrollbar">
              {/* Event Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900 border border-[#D2E3F0] dark:border-zinc-800">
                  <span className="text-[#475569] dark:text-zinc-400 block mb-0.5">
                    {t('Event Date / Timestamp', 'تاريخ وتوقيت الحدث')}
                  </span>
                  <span className="font-mono font-bold text-[#173B63] dark:text-white">
                    {formatDateDisplay(selectedNode.dateISO)}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900 border border-[#D2E3F0] dark:border-zinc-800">
                  <span className="text-[#475569] dark:text-zinc-400 block mb-0.5">
                    {t('Performed By', 'المنفذ')}
                  </span>
                  <span className="font-bold text-[#173B63] dark:text-white">
                    {selectedNode.kind === 'SOURCE_IMPORT'
                      ? t('Imported from Excel (Not specified in source)', 'مستورد من Excel (لم يحدد المصدر مستخدماً)')
                      : selectedNode.kind === 'COMPUTED_EXPIRY'
                        ? t('Computed automatically from version data', 'محسوب آلياً من بيانات الإصدار')
                        : selectedNode.actorName
                          ? `${selectedNode.actorName}${selectedNode.actorUsername ? ` (${selectedNode.actorUsername})` : ''}`
                          : t('System User', 'مستخدم النظام')}
                  </span>
                </div>
              </div>

              {selectedNode.notes && (
                <div className="p-3 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900 border border-[#D2E3F0] dark:border-zinc-800">
                  <span className="text-[#475569] dark:text-zinc-400 font-semibold block mb-1">
                    {t('Notes', 'الملاحظات')}
                  </span>
                  <p className="text-[#173B63] dark:text-zinc-200">{selectedNode.notes}</p>
                </div>
              )}

              {/* Before / After Diffs */}
              {selectedNode.changes && selectedNode.changes.length > 0 && (
                <div className="space-y-2">
                  <h5 className="font-bold text-[#173B63] dark:text-white">
                    {t('Changed Fields (Before & After)', 'الحقول المتغيرة (قبل وبعد)')}
                  </h5>
                  <div className="rounded-xl border border-[#D2E3F0] dark:border-zinc-800 overflow-hidden">
                    <table className="w-full text-start border-collapse text-[11px]">
                      <thead className="bg-[#F0F6FA] dark:bg-zinc-900 text-[#173B63] dark:text-zinc-300">
                        <tr>
                          <th className="px-3 py-2 text-start">{t('Field', 'الحقل')}</th>
                          <th className="px-3 py-2 text-start">{t('Before', 'قبل')}</th>
                          <th className="px-3 py-2 text-start">{t('After', 'بعد')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D2E3F0] dark:divide-zinc-800">
                        {selectedNode.changes.map((c, idx) => (
                          <tr key={idx}>
                            <td className="px-3 py-2 font-bold text-[#173B63] dark:text-white">
                              {t(c.labelEn, c.labelAr)}
                            </td>
                            <td className="px-3 py-2 font-mono text-rose-600 dark:text-rose-300 bg-rose-500/5">
                              {c.before ?? '—'}
                            </td>
                            <td className="px-3 py-2 font-mono text-emerald-700 dark:text-emerald-300 bg-emerald-500/5">
                              {c.after ?? '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Version Snapshot & Attachments */}
              {selectedNode.versionData && (
                <div className="space-y-3">
                  <h5 className="font-bold text-[#173B63] dark:text-white">
                    {t('Version Details', 'بيانات الإصدار')} ({selectedNode.versionData.versionLabel})
                  </h5>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-zinc-900/70 border border-[#D2E3F0] dark:border-zinc-800">
                    <div>
                      <span className="text-[10px] text-[#475569] dark:text-zinc-400 block">
                        {t('Revision', 'المراجعة')}
                      </span>
                      <span className="font-mono font-bold text-[#173B63] dark:text-white">
                        {selectedNode.versionData.revision !== null &&
                        selectedNode.versionData.revision !== undefined
                          ? selectedNode.versionData.revision
                          : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#475569] dark:text-zinc-400 block">
                        {t('Reference', 'المرجع')}
                      </span>
                      <span className="font-mono text-[#173B63] dark:text-white">
                        {selectedNode.versionData.reference || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#475569] dark:text-zinc-400 block">
                        {t('Availability', 'التوفر')}
                      </span>
                      <span className="font-semibold text-[#173B63] dark:text-white">
                        {selectedNode.versionData.availability}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#475569] dark:text-zinc-400 block">
                        {t('Date of Issue', 'تاريخ الإصدار')}
                      </span>
                      <span className="font-mono text-[#173B63] dark:text-white">
                        {selectedNode.versionData.issueDate || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#475569] dark:text-zinc-400 block">
                        {t('Valid Till', 'صالح حتى')}
                      </span>
                      <span className="font-mono font-bold text-[#173B63] dark:text-white">
                        {selectedNode.versionData.validUntil || t('No Expiry', 'بدون انتهاء')}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#475569] dark:text-zinc-400 block">
                        {t('Source Last Updated', 'تحديث المصدر')}
                      </span>
                      <span className="font-mono text-[#173B63] dark:text-white">
                        {selectedNode.versionData.sourceLastUpdated || '—'}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h6 className="font-bold text-[#173B63] dark:text-white mb-1.5 flex items-center gap-1.5">
                      <Paperclip className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400" />
                      <span>
                        {t('Version Attachments', 'مرفقات هذا الإصدار')} (
                        {selectedNode.versionData.attachments?.length || 0})
                      </span>
                    </h6>
                    {(!selectedNode.versionData.attachments ||
                      selectedNode.versionData.attachments.length === 0) ? (
                      <p className="text-[11px] text-[#475569] dark:text-zinc-500">
                        {t('No files attached to this version.', 'لا توجد مرفقات لهذا الإصدار.')}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {selectedNode.versionData.attachments.map((att) => (
                          <div
                            key={att.id}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F0F6FA] dark:bg-zinc-900 border border-[#D2E3F0] dark:border-zinc-800"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-[#173B63] dark:text-white truncate">
                                {att.fileName}
                              </p>
                              <p className="text-[10px] text-[#475569] dark:text-zinc-400">
                                {att.fileSizeLabel}
                              </p>
                            </div>
                            <a
                              href={`/api/library/attachments/${att.id}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0F766E] hover:bg-[#14B8A6] text-white font-bold text-[11px] shrink-0"
                            >
                              <Download className="w-3 h-3" />
                              <span>{t('Download', 'تحميل')}</span>
                            </a>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end px-5 py-3 border-t border-[#D2E3F0] dark:border-zinc-800 bg-[#F0F6FA] dark:bg-zinc-900/50">
              <button
                type="button"
                onClick={() => setSelectedNode(null)}
                className="px-4 py-1.5 rounded-xl bg-[#173B63] text-white font-bold text-xs cursor-pointer"
              >
                {t('Close Details', 'إغلاق التفاصيل')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
