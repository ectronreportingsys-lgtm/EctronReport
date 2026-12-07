'use client';

import { FolderArchive, ChevronRight, Info } from 'lucide-react';
import { useLanguage } from '@/components/layout/LanguageProvider';

interface EDCSHeaderProps {
  titleEn: string;
  titleAr: string;
  subtitleEn?: string;
  subtitleAr?: string;
  hintEn?: string;
  hintAr?: string;
  rightSlot?: React.ReactNode;
  bottomSlot?: React.ReactNode;
}

export default function EDCSHeader({
  titleEn,
  titleAr,
  subtitleEn,
  subtitleAr,
  hintEn,
  hintAr,
  rightSlot,
  bottomSlot,
}: EDCSHeaderProps) {
  const { t } = useLanguage();
  const hintText = hintEn || hintAr ? t(hintEn || '', hintAr || '') : undefined;

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0F766E] dark:text-[#14B8A6] uppercase tracking-wider mb-1">
            <span>{t('ECTRON Factory Core', 'منظومة إكترون')}</span>
            <ChevronRight className="w-3.5 h-3.5 text-zinc-400 rtl:rotate-180" />
            <span>{t('Document Control (EDCS)', 'إدارة الوثائق (EDCS)')}</span>
          </div>

          <div className="relative inline-flex items-center gap-2 group">
            <h1
              title={hintText}
              className="text-2xl sm:text-3xl font-extrabold text-[#173B63] dark:text-white tracking-tight flex items-center gap-2.5 cursor-default"
            >
              <FolderArchive className="w-7 h-7 text-[#0F766E] dark:text-[#14B8A6] shrink-0" />
              <span>{t(titleEn, titleAr)}</span>
              {hintText && (
                <Info className="w-4 h-4 text-[#0F766E]/70 dark:text-teal-400/70 shrink-0" />
              )}
            </h1>

            {hintText && (
              <div
                role="tooltip"
                className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute top-full start-0 mt-2 z-40 w-max max-w-md rounded-xl border border-[#14B8A6]/40 bg-[#173B63] dark:bg-zinc-900 px-3.5 py-2.5 text-xs font-medium text-white shadow-xl"
              >
                {hintText}
              </div>
            )}
          </div>

          {(subtitleEn || subtitleAr) && (
            <p className="text-xs sm:text-sm text-[#475569] dark:text-zinc-400 mt-1">
              {t(subtitleEn || '', subtitleAr || '')}
            </p>
          )}
        </div>

        {rightSlot && <div className="flex items-center gap-2.5 flex-wrap">{rightSlot}</div>}
      </div>

      {bottomSlot && <div className="flex items-center gap-2.5 flex-wrap">{bottomSlot}</div>}
    </div>
  );
}
