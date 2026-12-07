'use client';

import clsx from 'clsx';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  MinusCircle,
  FileCheck2,
  FileX2,
  HelpCircle,
} from 'lucide-react';
import { EDCSAvailability, EDCSValidityStatus } from '@/lib/edcsTypes';
import { useLanguage } from '@/components/layout/LanguageProvider';

export function EDCSValidityBadge({
  status,
  daysUntilExpiry,
  showDays = true,
}: {
  status: EDCSValidityStatus;
  daysUntilExpiry: number | null;
  showDays?: boolean;
}) {
  const { t } = useLanguage();

  if (status === 'No Expiry') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-500/15 text-slate-600 dark:text-slate-300 border border-slate-500/30 whitespace-nowrap">
        <MinusCircle className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
        <span>{t('No Expiry', 'بدون تاريخ انتهاء')}</span>
      </span>
    );
  }

  if (status === 'Expired') {
    const absDays = Math.abs(daysUntilExpiry ?? 0);
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/40 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
        <span>
          {showDays
            ? t(`Expired (${absDays}d ago)`, `منتهية (${absDays} يوم)`)
            : t('Expired', 'منتهية')}
        </span>
      </span>
    );
  }

  if (status === 'Expiring Soon') {
    const d = daysUntilExpiry ?? 0;
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/40 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 text-amber-500" />
        <span>
          {showDays
            ? t(`Expiring in ${d}d`, `تنتهي خلال ${d} يوم`)
            : t('Expiring Soon', 'تنتهي قريباً')}
        </span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 whitespace-nowrap">
      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
      <span>
        {showDays && daysUntilExpiry !== null
          ? t(`Active (${daysUntilExpiry}d)`, `سارية (${daysUntilExpiry} يوم)`)
          : t('Active', 'سارية')}
      </span>
    </span>
  );
}

export function EDCSAvailabilityBadge({ availability }: { availability: EDCSAvailability }) {
  const { t } = useLanguage();

  if (availability === 'Available') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30 whitespace-nowrap">
        <FileCheck2 className="w-3 h-3" />
        <span>{t('Available', 'متوفر')}</span>
      </span>
    );
  }

  if (availability === 'Unavailable') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/30 whitespace-nowrap">
        <FileX2 className="w-3 h-3" />
        <span>{t('Unavailable', 'غير متوفر')}</span>
      </span>
    );
  }

  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border border-zinc-500/25 whitespace-nowrap'
      )}
    >
      <HelpCircle className="w-3 h-3" />
      <span>{t('Unspecified', 'غير محدد')}</span>
    </span>
  );
}
