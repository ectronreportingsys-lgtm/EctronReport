'use client';

import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { useLanguage } from '@/components/layout/LanguageProvider';

export default function EDCSSampleBanner({
  schemaMissing = false,
}: {
  canReset?: boolean;
  schemaMissing?: boolean;
  onResetComplete?: () => void;
}) {
  const { t } = useLanguage();

  if (!schemaMissing) {
    return null;
  }

  return (
    <div className="rounded-xl border border-amber-500/40 bg-amber-50 dark:bg-amber-950/25 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
      <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-semibold">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span>
          {t(
            'Supabase EDCS tables are not initialized yet. Run edcs_migration.sql in your Supabase SQL Editor to enable Documents storage.',
            'جداول نظام الوثائق غير منشأة في Supabase بعد. يرجى تشغيل ملف edcs_migration.sql في Supabase SQL Editor لتفعيل النظام.'
          )}
        </span>
      </div>
    </div>
  );
}
