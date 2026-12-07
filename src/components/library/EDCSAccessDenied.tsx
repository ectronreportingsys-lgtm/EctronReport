'use client';

import Link from 'next/link';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useLanguage } from '@/components/layout/LanguageProvider';

interface EDCSAccessDeniedProps {
  pageTitleEn: string;
  pageTitleAr: string;
  requiredPermissionEn: string;
  requiredPermissionAr: string;
}

export default function EDCSAccessDenied({
  pageTitleEn,
  pageTitleAr,
  requiredPermissionEn,
  requiredPermissionAr,
}: EDCSAccessDeniedProps) {
  const { t, lang } = useLanguage();

  return (
    <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className="max-w-xl mx-auto py-16 px-4">
      <div className="rounded-2xl border border-rose-500/30 bg-white dark:bg-[#121820] p-8 text-center shadow-xl space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-500 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-extrabold text-[#173B63] dark:text-white">
          {t('Access Denied', 'غير مصرح بالوصول')}: {t(pageTitleEn, pageTitleAr)}
        </h1>
        <p className="text-sm text-[#475569] dark:text-zinc-400">
          {t(
            `You do not have the required permission (${requiredPermissionEn}) to open this page. Contact your system administrator to grant access.`,
            `ليس لديك الصلاحية المطلوبة (${requiredPermissionAr}) لفتح هذه الصفحة. يرجى التواصل مع مسؤول النظام لمنحك الصلاحية.`
          )}
        </p>
        <div className="pt-2 flex items-center justify-center gap-3">
          <Link
            href="/home"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#173B63] hover:bg-[#0F766E] text-white text-xs font-bold transition-colors"
          >
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            <span>{t('Back to Home', 'العودة للصفحة الرئيسية')}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
