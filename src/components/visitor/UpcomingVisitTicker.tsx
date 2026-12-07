'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Building2, Calendar, Plus } from 'lucide-react';
import { VisitRecord, extractOrganizationGroups } from '@/lib/visitorTypes';
import { fetchVisitsList } from '@/app/visitor/actions/visitorActions';
import { useLanguage } from '@/components/layout/LanguageProvider';

interface UpcomingVisitTickerProps {
  visits?: VisitRecord[];
  onSelectVisit?: (visit: VisitRecord) => void;
  onScheduleVisit?: () => void;
  className?: string;
}

export default function UpcomingVisitTicker({
  visits: externalVisits,
  onSelectVisit,
  onScheduleVisit,
  className = '',
}: UpcomingVisitTickerProps) {
  const { t, lang } = useLanguage();
  const isAr = lang === 'ar';
  const router = useRouter();
  const [fetchedVisits, setFetchedVisits] = useState<VisitRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(externalVisits === undefined);

  useEffect(() => {
    if (externalVisits !== undefined) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    fetchVisitsList()
      .then((data) => {
        if (!cancelled && Array.isArray(data)) {
          setFetchedVisits(data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFetchedVisits([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [externalVisits]);

  const sourceVisits = externalVisits !== undefined ? externalVisits : fetchedVisits;

  const upcomingVisits = useMemo(() => {
    const todayStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Muscat',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());

    const upcoming = sourceVisits
      .filter((v) => v.visit_date && v.visit_date >= todayStr)
      .sort((a, b) => {
        if (a.visit_date !== b.visit_date) {
          return a.visit_date.localeCompare(b.visit_date);
        }
        return (a.time_in || '').localeCompare(b.time_in || '');
      });

    return upcoming.map((v) => {
      const parsedDate = new Date(`${v.visit_date}T12:00:00+04:00`);
      const dayName = Number.isNaN(parsedDate.getTime())
        ? v.visit_date
        : new Intl.DateTimeFormat(isAr ? 'ar-OM' : 'en-US', {
            weekday: 'long',
            timeZone: 'Asia/Muscat',
          }).format(parsedDate);

      const orgGroups = extractOrganizationGroups(v);
      const companyName = isAr
        ? (orgGroups.map((g) => g.organization_ar || g.organization_en).filter(Boolean).join(' / ') ||
            v.organization_ar ||
            v.organization_en ||
            '—')
        : (orgGroups.map((g) => g.organization_en || g.organization_ar).filter(Boolean).join(' / ') ||
            v.organization_en ||
            v.organization_ar ||
            '—');

      return {
        visit: v,
        dayName,
        date: v.visit_date,
        companyName,
        isToday: v.visit_date === todayStr,
      };
    });
  }, [sourceVisits, isAr]);

  const upcomingVisitInfo = upcomingVisits[0] || null;

  const handleVisitClick = (visit: VisitRecord) => {
    if (onSelectVisit) {
      onSelectVisit(visit);
    } else {
      router.push('/visitor/dashboard');
    }
  };

  const handleScheduleClick = () => {
    if (onScheduleVisit) {
      onScheduleVisit();
    } else {
      router.push('/visitor/new?type=visit');
    }
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className={`visitor-banner w-full rounded-3xl bg-gradient-to-r from-[#07343C] to-[#087C82] dark:bg-none dark:bg-zinc-900/70 p-4 sm:p-5 border border-[#D4E8E7]/20 dark:border-zinc-800 shadow-sm overflow-hidden ${className}`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center gap-4">
        {/* Pinned Title & Badge */}
        <div className="flex items-center gap-3.5 shrink-0">
          <div className="visitor-banner-icon w-11 h-11 rounded-2xl bg-white/15 border border-white/25 dark:bg-teal-500/20 dark:border-teal-500/30 text-white dark:text-teal-400 flex items-center justify-center shadow-sm shrink-0">
            <Calendar className="w-5 h-5 text-white dark:text-teal-400" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="visitor-banner-title text-base sm:text-lg font-extrabold text-white whitespace-nowrap">
                {t('Upcoming Visit', 'الزيارة القادمة')}
              </h2>
              {upcomingVisitInfo && (
                <span className="visitor-banner-badge text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-white/18 text-white border border-white/30 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800 whitespace-nowrap">
                  {upcomingVisitInfo.isToday
                    ? t('Today', 'اليوم')
                    : upcomingVisitInfo.visit.visit_number}
                </span>
              )}
              {upcomingVisits.length > 1 && (
                <span className="visitor-banner-desc text-xs font-semibold text-[#E1F5F4] dark:text-zinc-400 whitespace-nowrap">
                  ({upcomingVisits.length} {t('scheduled', 'مجدولة')})
                </span>
              )}
            </div>
            <p className="visitor-banner-desc text-xs text-[#E1F5F4] dark:text-zinc-400 font-medium mt-0.5 whitespace-nowrap">
              {isLoading
                ? t('Loading upcoming visits...', 'جاري تحميل الزيارات القادمة...')
                : upcomingVisitInfo
                ? t('Hover to pause • Click to view details', 'مرّر المؤشر للإيقاف • انقر للتفاصيل')
                : t('No upcoming visits scheduled yet', 'لا توجد زيارة قادمة مجدولة حالياً')}
            </p>
          </div>
        </div>

        {/* Single Non-Duplicated Wrapping Ticker (RTL: Right-to-Left for Arabic, LTR: Left-to-Right for English) */}
        {isLoading ? (
          <div className="flex-1 flex items-center">
            <div className="h-10 w-full max-w-md rounded-2xl bg-white/10 animate-pulse" />
          </div>
        ) : upcomingVisitInfo ? (
          <div className="visitor-ticker-viewport w-full lg:w-auto flex-1 min-w-0">
            <div
              dir="ltr"
              className={`visitor-ticker-track items-center gap-6 ${
                isAr ? 'visitor-ticker-track--rtl' : 'visitor-ticker-track--ltr'
              }`}
              style={{
                animationDuration: `${Math.max(24, upcomingVisits.length * 16)}s`,
              }}
            >
              {upcomingVisits.map((item) => (
                <button
                  key={item.visit.id}
                  type="button"
                  dir={isAr ? 'rtl' : 'ltr'}
                  onClick={() => handleVisitClick(item.visit)}
                  className="visitor-banner-pill flex items-center gap-3 sm:gap-4 px-4 py-2.5 rounded-2xl bg-white/12 hover:bg-white/20 dark:bg-zinc-800/70 dark:hover:bg-zinc-800 border border-white/20 dark:border-zinc-700/70 transition-colors cursor-pointer shrink-0 text-start"
                >
                  <span className="visitor-banner-badge text-[11px] font-mono font-extrabold px-2 py-0.5 rounded-lg bg-white/18 text-white border border-white/25 whitespace-nowrap">
                    {item.isToday ? t('Today', 'اليوم') : item.visit.visit_number}
                  </span>

                  {/* Day */}
                  <div className="flex items-center gap-1.5 whitespace-nowrap">
                    <span className="visitor-banner-desc text-[11px] font-bold text-[#E1F5F4] dark:text-zinc-400">
                      {t('Day:', 'اليوم:')}
                    </span>
                    <span className="visitor-banner-title text-sm font-extrabold text-white dark:text-teal-400">
                      {item.dayName}
                    </span>
                  </div>

                  <span className="visitor-banner-desc opacity-50">•</span>

                  {/* Date */}
                  <div className="flex items-center gap-1.5 whitespace-nowrap">
                    <span className="visitor-banner-desc text-[11px] font-bold text-[#E1F5F4] dark:text-zinc-400">
                      {t('Date:', 'التاريخ:')}
                    </span>
                    <span className="visitor-banner-title text-sm font-extrabold font-mono text-white">
                      {item.date}
                    </span>
                    {item.visit.time_in && (
                      <span className="visitor-banner-desc text-xs font-mono font-bold text-[#E1F5F4] dark:text-zinc-400">
                        ({item.visit.time_in})
                      </span>
                    )}
                  </div>

                  <span className="visitor-banner-desc opacity-50">•</span>

                  {/* Company */}
                  <div className="flex items-center gap-1.5 whitespace-nowrap">
                    <Building2 className="visitor-banner-title w-4 h-4 text-white dark:text-teal-400 shrink-0" />
                    <span className="visitor-banner-desc text-[11px] font-bold text-[#E1F5F4] dark:text-zinc-400">
                      {t('Company:', 'الشركة:')}
                    </span>
                    <span className="visitor-banner-title text-sm font-extrabold text-white">
                      {item.companyName}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-1 items-center justify-between gap-4 min-w-0">
            <div className="visitor-ticker-viewport w-full lg:w-auto flex-1 min-w-0">
              <div
                dir="ltr"
                className={`visitor-ticker-track items-center ${
                  isAr ? 'visitor-ticker-track--rtl' : 'visitor-ticker-track--ltr'
                }`}
              >
                <span dir={isAr ? 'rtl' : 'ltr'} className="visitor-banner-desc text-sm font-bold text-[#E1F5F4] whitespace-nowrap">
                  {t('No upcoming visits scheduled — click Schedule Visit to add one', 'لا توجد زيارة قادمة مجدولة حالياً — اضغط إضافة زيارة لجدولة زيارة جديدة')}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleScheduleClick}
              className="visitor-btn-primary px-4 py-2.5 rounded-xl bg-white hover:bg-[#F0FAF9] text-[#07343C] dark:bg-gradient-to-r dark:from-[#173B63] dark:to-[#0F766E] dark:text-white border border-white/90 dark:border-transparent text-xs sm:text-sm font-extrabold flex items-center gap-2 transition-colors shadow-sm cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{t('Schedule Visit', 'إضافة زيارة')}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
