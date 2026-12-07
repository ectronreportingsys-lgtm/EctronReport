'use client';

import React, { useMemo, useState } from 'react';
import clsx from 'clsx';
import {
  Search,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Files,
  Eye,
  FilterX,
  FileText,
} from 'lucide-react';
import {
  EDCSDocument,
  EDCSValidityStatus,
  getDocumentDisplayTitle,
} from '@/lib/edcsTypes';
import { useLanguage } from '@/components/layout/LanguageProvider';
import EDCSHeader from '@/components/library/EDCSHeader';
import EDCSSampleBanner from '@/components/library/EDCSSampleBanner';
import { EDCSAvailabilityBadge, EDCSValidityBadge } from '@/components/library/EDCSBadges';
import EDCSViewDocumentModal from '@/components/library/EDCSViewDocumentModal';

interface EDCSDashboardClientProps {
  initialDocuments: EDCSDocument[];
  canResetPreview: boolean;
  schemaMissing?: boolean;
}

export default function EDCSDashboardClient({
  initialDocuments,
  canResetPreview,
  schemaMissing = false,
}: EDCSDashboardClientProps) {
  const { t, lang } = useLanguage();

  const [documents] = useState<EDCSDocument[]>(initialDocuments);
  const [searchQuery, setSearchQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState('all');
  const [docTypeFilter, setDocTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | EDCSValidityStatus>('all');
  const [viewingDoc, setViewingDoc] = useState<EDCSDocument | null>(null);

  const metrics = useMemo(() => {
    let active = 0;
    let expiringSoon = 0;
    let expired = 0;
    let noExpiry = 0;
    for (const d of documents) {
      if (d.status === 'Active') active++;
      else if (d.status === 'Expiring Soon') expiringSoon++;
      else if (d.status === 'Expired') expired++;
      else noExpiry++;
    }
    return { total: documents.length, active, expiringSoon, expired, noExpiry };
  }, [documents]);

  const companies = useMemo(() => {
    return Array.from(new Set(documents.map((d) => d.company).filter(Boolean))).sort();
  }, [documents]);

  const docTypes = useMemo(() => {
    return Array.from(new Set(documents.map((d) => d.documentType).filter(Boolean))).sort();
  }, [documents]);

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      if (statusFilter !== 'all' && doc.status !== statusFilter) return false;
      if (companyFilter !== 'all' && doc.company !== companyFilter) return false;
      if (docTypeFilter !== 'all' && doc.documentType !== docTypeFilter) return false;
      if (!q) return true;
      return (
        doc.classificationCode.toLowerCase().includes(q) ||
        (doc.subject || '').toLowerCase().includes(q) ||
        (doc.reference || '').toLowerCase().includes(q) ||
        doc.documentType.toLowerCase().includes(q)
      );
    });
  }, [documents, statusFilter, companyFilter, docTypeFilter, searchQuery]);

  const toggleStatusCard = (target: 'all' | EDCSValidityStatus) => {
    setStatusFilter((prev) => (prev === target ? 'all' : target));
  };

  return (
    <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className="flex flex-col gap-6">
      <EDCSHeader
        titleEn="Documents Dashboard"
        titleAr="لوحة الوثائق"
        subtitleEn="Read-only overview of certificates, permits, 14-day expiry reminders, and validity status (Asia/Muscat)"
        subtitleAr="عرض شامل للشهادات والتراخيص، تذكيرات الانتهاء خلال 14 يوماً، وحالة الصلاحية بتوقيت مسقط (للعرض فقط)"
      />

      <EDCSSampleBanner canReset={canResetPreview} schemaMissing={schemaMissing} />

      {/* Top Priority Reminders: Expiring Within 14 Days & Expired */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => toggleStatusCard('Expiring Soon')}
          className={clsx(
            'text-start rounded-2xl border p-5 transition-all cursor-pointer flex items-center justify-between gap-4 shadow-sm',
            statusFilter === 'Expiring Soon'
              ? 'border-amber-500 ring-2 ring-amber-500/30 bg-amber-50 dark:bg-amber-500/10'
              : 'border-amber-500/35 bg-white dark:bg-[#121820]/90 hover:border-amber-500'
          )}
        >
          <div className="flex items-center gap-4">
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-500">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                {t('Expiring Within 14 Days', 'تنتهي خلال 14 يوماً')}
              </p>
              <p className="text-xs text-[#475569] dark:text-zinc-400 mt-0.5">
                {t('Click to filter documents expiring in 0–14 days', 'اضغط لفلترة الوثائق التي تنتهي خلال 14 يوماً')}
              </p>
            </div>
          </div>
          <div className="text-3xl font-black font-mono text-amber-600 dark:text-amber-400">
            {metrics.expiringSoon}
          </div>
        </button>

        <button
          type="button"
          onClick={() => toggleStatusCard('Expired')}
          className={clsx(
            'text-start rounded-2xl border p-5 transition-all cursor-pointer flex items-center justify-between gap-4 shadow-sm',
            statusFilter === 'Expired'
              ? 'border-rose-500 ring-2 ring-rose-500/30 bg-rose-50 dark:bg-rose-500/10'
              : 'border-rose-500/35 bg-white dark:bg-[#121820]/90 hover:border-rose-500'
          )}
        >
          <div className="flex items-center gap-4">
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-500">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-rose-700 dark:text-rose-300">
                {t('Expired Documents', 'وثائق منتهية')}
              </p>
              <p className="text-xs text-[#475569] dark:text-zinc-400 mt-0.5">
                {t('Click to filter documents with expired Valid Till date', 'اضغط لفلترة الوثائق المنتهية صلاحيتها')}
              </p>
            </div>
          </div>
          <div className="text-3xl font-black font-mono text-rose-600 dark:text-rose-400">
            {metrics.expired}
          </div>
        </button>
      </div>

      {/* Compact Secondary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={clsx(
            'p-3.5 rounded-xl border text-start transition-all cursor-pointer',
            statusFilter === 'all'
              ? 'border-[#087C82] ring-2 ring-[#087C82]/25 bg-[#D3EFE4] dark:bg-teal-500/10'
              : 'border-[#D4E8E7] dark:border-zinc-800 bg-[#D3EFE4] dark:bg-[#121820]/80'
          )}
        >
          <div className="flex items-center justify-between text-xs text-[#14323A] dark:text-zinc-400 font-semibold">
            <span>{t('Total Active Records', 'إجمالي الوثائق')}</span>
            <Files className="w-4 h-4 text-[#07565B] dark:text-teal-400" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-[#07565B] dark:text-white mt-1">
            {metrics.total}
          </div>
        </button>

        <button
          type="button"
          onClick={() => toggleStatusCard('Active')}
          className={clsx(
            'p-3.5 rounded-xl border text-start transition-all cursor-pointer shadow-xs',
            statusFilter === 'Active'
              ? 'border-[#087C82] ring-2 ring-[#087C82]/25 bg-[#C4E9EC] dark:bg-emerald-500/10'
              : 'border-[#D4E8E7] dark:border-zinc-800 bg-[#C4E9EC] dark:bg-[#121820]/80'
          )}
        >
          <div className="flex items-center justify-between text-xs text-[#14323A] dark:text-zinc-400 font-semibold">
            <span>{t('Valid (> 14d)', 'سارية (> 14 يوم)')}</span>
            <CheckCircle2 className="w-4 h-4 text-[#007A80] dark:text-emerald-500" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-[#07565B] dark:text-emerald-400 mt-1">
            {metrics.active}
          </div>
        </button>

        <button
          type="button"
          onClick={() => toggleStatusCard('No Expiry')}
          className={clsx(
            'p-3.5 rounded-xl border text-start transition-all cursor-pointer col-span-2 sm:col-span-2 shadow-xs',
            statusFilter === 'No Expiry'
              ? 'border-[#087C82] ring-2 ring-[#087C82]/25 bg-[#DCECEF] dark:bg-slate-500/10'
              : 'border-[#D4E8E7] dark:border-zinc-800 bg-[#DCECEF] dark:bg-[#121820]/80'
          )}
        >
          <div className="flex items-center justify-between text-xs text-[#14323A] dark:text-zinc-400 font-semibold">
            <span>{t('No Expiry Date', 'بدون تاريخ انتهاء')}</span>
            <FileText className="w-4 h-4 text-[#006B73] dark:text-slate-400" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-[#07565B] dark:text-slate-300 mt-1">
            {metrics.noExpiry}
          </div>
        </button>
      </div>

      {/* Read-Only Table Card */}
      <div className="rounded-2xl border border-[#D4E8E7] dark:border-zinc-800 bg-white dark:bg-[#121820]/90 p-5 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 flex-wrap">
          {/* Search by Code, Subject, Reference */}
          <div className="relative flex-1 min-w-[260px]">
            <Search className="absolute start-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(
                'Search by classification code, subject, or reference...',
                'البحث برمز التصنيف أو الموضوع أو المرجع...'
              )}
              className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 ps-10 pe-4 py-2 text-xs text-[#173B63] dark:text-white"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value)}
              className="rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 text-xs font-semibold text-[#173B63] dark:text-zinc-200 max-w-[190px]"
            >
              <option value="all">{t('All Companies', 'كل الشركات')}</option>
              {companies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={docTypeFilter}
              onChange={(e) => setDocTypeFilter(e.target.value)}
              className="rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 text-xs font-semibold text-[#173B63] dark:text-zinc-200 max-w-[190px]"
            >
              <option value="all">{t('All Document Types', 'كل أنواع الوثائق')}</option>
              {docTypes.map((dt) => (
                <option key={dt} value={dt}>
                  {dt}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | EDCSValidityStatus)}
              className="rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 text-xs font-semibold text-[#173B63] dark:text-zinc-200"
            >
              <option value="all">{t('All Validity Statuses', 'كل حالات الصلاحية')}</option>
              <option value="Active">{t('Active (> 14d)', 'سارية (> 14 يوم)')}</option>
              <option value="Expiring Soon">{t('Expiring Soon (0-14d)', 'تنتهي قريباً (0-14 يوم)')}</option>
              <option value="Expired">{t('Expired (< 0d)', 'منتهية')}</option>
              <option value="No Expiry">{t('No Expiry Date', 'بدون تاريخ انتهاء')}</option>
            </select>

            {(searchQuery || companyFilter !== 'all' || docTypeFilter !== 'all' || statusFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCompanyFilter('all');
                  setDocTypeFilter('all');
                  setStatusFilter('all');
                }}
                className="flex items-center gap-1 px-3 py-2 rounded-xl border border-[#BDCEE0] dark:border-zinc-700 text-xs font-bold text-[#0F766E] dark:text-teal-300 hover:bg-[#F0FDFA] dark:hover:bg-zinc-800 cursor-pointer"
              >
                <FilterX className="w-3.5 h-3.5" />
                <span>{t('Reset', 'مسح الفلاتر')}</span>
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#D2E3F0] dark:border-zinc-800">
          <table className="w-full text-start border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#D2E3F0] dark:border-zinc-800 bg-[#F0F6FA] dark:bg-zinc-900/70 text-[#173B63] dark:text-zinc-300 font-bold">
                <th className="px-3.5 py-3 text-start">{t('Code', 'الرمز')}</th>
                <th className="px-3.5 py-3 text-start">{t('Document Title & Type', 'العنوان ونوع الوثيقة')}</th>
                <th className="px-3.5 py-3 text-start">{t('Company', 'الشركة')}</th>
                <th className="px-3.5 py-3 text-start">{t('Reference', 'المرجع')}</th>
                <th className="px-3.5 py-3 text-start">{t('Availability', 'توفر النسخة')}</th>
                <th className="px-3.5 py-3 text-start">{t('Valid Till', 'تاريخ الانتهاء')}</th>
                <th className="px-3.5 py-3 text-start">{t('Days Remaining', 'الأيام المتبقية')}</th>
                <th className="px-3.5 py-3 text-center">{t('View', 'عرض')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D2E3F0] dark:divide-zinc-800/70">
              {filteredDocuments.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-[#475569] dark:text-zinc-500">
                    {t('No matching documents found.', 'لا توجد وثائق مطابقة للبحث أو الفلاتر.')}
                  </td>
                </tr>
              ) : (
                filteredDocuments.map((doc) => (
                  <tr
                    key={doc.id}
                    onClick={() => setViewingDoc(doc)}
                    className="hover:bg-[#F0FDFA] dark:hover:bg-zinc-800/40 cursor-pointer transition-colors"
                  >
                    <td className="px-3.5 py-3 font-mono font-bold text-[#0F766E] dark:text-teal-300 whitespace-nowrap">
                      {doc.classificationCode}
                    </td>
                    <td className="px-3.5 py-3 max-w-[280px]">
                      <div className="font-bold text-[#173B63] dark:text-white truncate">
                        {getDocumentDisplayTitle(doc)}
                      </div>
                      <div className="text-[11px] text-[#475569] dark:text-zinc-400 truncate">
                        {doc.documentType}
                        {doc.revision !== null && doc.revision !== undefined
                          ? ` • Rev ${doc.revision}`
                          : ''}
                      </div>
                    </td>
                    <td className="px-3.5 py-3 text-[#173B63] dark:text-zinc-200 whitespace-nowrap">
                      {doc.company}
                    </td>
                    <td className="px-3.5 py-3 font-mono text-[#475569] dark:text-zinc-300 max-w-[160px] truncate">
                      {doc.reference || '—'}
                    </td>
                    <td className="px-3.5 py-3">
                      <EDCSAvailabilityBadge availability={doc.availability} />
                    </td>
                    <td className="px-3.5 py-3 font-mono text-[#173B63] dark:text-zinc-200 whitespace-nowrap">
                      {doc.validUntil || '—'}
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
                        onClick={(e) => {
                          e.stopPropagation();
                          setViewingDoc(doc);
                        }}
                        className="p-1.5 rounded-lg bg-[#F0F6FA] dark:bg-zinc-800 hover:bg-[#CCFBF1] dark:hover:bg-zinc-700 text-[#0F766E] dark:text-teal-300 cursor-pointer"
                        title={t('View Document Details', 'عرض تفاصيل المستند')}
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Read-only details modal */}
      <EDCSViewDocumentModal
        isOpen={!!viewingDoc}
        document={viewingDoc}
        onClose={() => setViewingDoc(null)}
      />
    </div>
  );
}
