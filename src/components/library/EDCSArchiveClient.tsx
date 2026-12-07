'use client';

import React, { useMemo, useState } from 'react';
import { Search, History, FolderArchive } from 'lucide-react';
import { EDCSDocument, getDocumentDisplayTitle } from '@/lib/edcsTypes';
import { useLanguage } from '@/components/layout/LanguageProvider';
import EDCSHeader from '@/components/library/EDCSHeader';
import EDCSSampleBanner from '@/components/library/EDCSSampleBanner';
import { EDCSAvailabilityBadge, EDCSValidityBadge } from '@/components/library/EDCSBadges';
import EDCSTimelineModal from '@/components/library/EDCSTimelineModal';

interface EDCSArchiveClientProps {
  initialDocuments: EDCSDocument[];
  canResetPreview: boolean;
  schemaMissing?: boolean;
}

export default function EDCSArchiveClient({
  initialDocuments,
  canResetPreview,
  schemaMissing = false,
}: EDCSArchiveClientProps) {
  const { t, lang } = useLanguage();

  const [searchQuery, setSearchQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState('all');
  const [timelineDoc, setTimelineDoc] = useState<EDCSDocument | null>(null);

  const companies = useMemo(
    () => Array.from(new Set(initialDocuments.map((d) => d.company).filter(Boolean))).sort(),
    [initialDocuments]
  );

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return initialDocuments.filter((doc) => {
      if (companyFilter !== 'all' && doc.company !== companyFilter) return false;
      if (!q) return true;
      return (
        doc.classificationCode.toLowerCase().includes(q) ||
        (doc.subject || '').toLowerCase().includes(q) ||
        (doc.reference || '').toLowerCase().includes(q) ||
        doc.documentType.toLowerCase().includes(q)
      );
    });
  }, [initialDocuments, companyFilter, searchQuery]);

  return (
    <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className="flex flex-col gap-6">
      <EDCSHeader
        titleEn="Document Archive"
        titleAr="أرشيف الوثائق"
        subtitleEn="Inspect full document lifecycle timelines: initial imported version, renewals, computed version expiry milestones, and metadata edits. Double-click any row or click View History."
        subtitleAr="استعراض السجل الزمني الرأسي لكل وثيقة: الإصدار الأول المستورد، التجديدات، تواريخ انتهاء الإصدارات المحسوبة، والتعديلات. انقر مرتين على أي صف أو اضغط «عرض السجل»."
      />

      <EDCSSampleBanner canReset={canResetPreview} schemaMissing={schemaMissing} />

      <div className="rounded-2xl border border-[#D4E8E7] dark:border-zinc-800 bg-white dark:bg-[#121820]/90 p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#475569] dark:text-zinc-400">
            <FolderArchive className="w-4 h-4 text-[#0F766E] dark:text-teal-400" />
            <span>
              {t(
                'Double-click any document row to open its vertical timeline.',
                'انقر نقراً مزدوجاً على أي صف لفتح السجل الزمني الرأسي للوثيقة.'
              )}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative min-w-[230px]">
              <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('Search archive...', 'بحث في أرشيف الوثائق...')}
                className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 ps-9 pe-3 py-2 text-xs"
              />
            </div>

            <select
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value)}
              className="rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 text-xs font-semibold text-[#173B63] dark:text-zinc-200"
            >
              <option value="all">{t('All Companies', 'كل الشركات')}</option>
              {companies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#D2E3F0] dark:border-zinc-800">
          <table className="w-full text-start border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#D2E3F0] dark:border-zinc-800 bg-[#F0F6FA] dark:bg-zinc-900/70 text-[#173B63] dark:text-zinc-300 font-bold">
                <th className="px-3.5 py-3 text-start">{t('Code', 'الرمز')}</th>
                <th className="px-3.5 py-3 text-start">{t('Document Title', 'اسم الوثيقة')}</th>
                <th className="px-3.5 py-3 text-start">{t('Company', 'الشركة')}</th>
                <th className="px-3.5 py-3 text-start">{t('Availability', 'التوفر')}</th>
                <th className="px-3.5 py-3 text-center">{t('Versions', 'الإصدارات')}</th>
                <th className="px-3.5 py-3 text-center">{t('Timeline Events', 'الأحداث')}</th>
                <th className="px-3.5 py-3 text-start">{t('Source Updated', 'تحديث المصدر')}</th>
                <th className="px-3.5 py-3 text-start">{t('Current Status', 'الحالة الحالية')}</th>
                <th className="px-3.5 py-3 text-center">{t('History', 'السجل')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D2E3F0] dark:divide-zinc-800/70">
              {filteredDocs.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-[#475569] dark:text-zinc-500">
                    {t('No archived documents match your search.', 'لا توجد وثائق مطابقة.')}
                  </td>
                </tr>
              ) : (
                filteredDocs.map((doc) => (
                  <tr
                    key={doc.id}
                    onDoubleClick={() => setTimelineDoc(doc)}
                    title={t('Double-click to open timeline', 'انقر مرتين لفتح السجل الزمني')}
                    className="hover:bg-[#F0FDFA] dark:hover:bg-zinc-800/40 cursor-pointer transition-colors select-none"
                  >
                    <td className="px-3.5 py-3 font-mono font-bold text-[#0F766E] dark:text-teal-300 whitespace-nowrap">
                      {doc.classificationCode}
                    </td>
                    <td className="px-3.5 py-3 max-w-[260px]">
                      <div className="font-bold text-[#173B63] dark:text-white truncate">
                        {getDocumentDisplayTitle(doc)}
                      </div>
                      <div className="text-[11px] text-[#475569] dark:text-zinc-400 truncate">
                        {doc.documentType}
                      </div>
                    </td>
                    <td className="px-3.5 py-3 text-[#173B63] dark:text-zinc-200 whitespace-nowrap">
                      {doc.company}
                    </td>
                    <td className="px-3.5 py-3">
                      <EDCSAvailabilityBadge availability={doc.availability} />
                    </td>
                    <td className="px-3.5 py-3 text-center font-mono font-bold text-[#173B63] dark:text-white">
                      {doc.versions?.length || 1} ({doc.currentVersionLabel})
                    </td>
                    <td className="px-3.5 py-3 text-center font-mono text-[#475569] dark:text-zinc-300">
                      {doc.events?.length || 0}
                    </td>
                    <td className="px-3.5 py-3 font-mono text-[#475569] dark:text-zinc-300 whitespace-nowrap">
                      {doc.sourceLastUpdated || '—'}
                    </td>
                    <td className="px-3.5 py-3">
                      <EDCSValidityBadge
                        status={doc.status}
                        daysUntilExpiry={doc.daysUntilExpiry}
                      />
                    </td>
                    <td className="px-3.5 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => setTimelineDoc(doc)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#173B63] hover:bg-[#0F766E] text-white font-bold text-[11px] cursor-pointer transition-colors"
                      >
                        <History className="w-3.5 h-3.5" />
                        <span>{t('View History', 'عرض السجل')}</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <EDCSTimelineModal
        isOpen={!!timelineDoc}
        document={timelineDoc}
        onClose={() => setTimelineDoc(null)}
      />
    </div>
  );
}
