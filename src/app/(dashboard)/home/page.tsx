'use client';

import Link from 'next/link';
import { Zap, Droplet, PlusCircle, Banknote, MapPin, ShieldAlert, FolderArchive } from 'lucide-react';
import { useLanguage } from '@/components/layout/LanguageProvider';
import { useAuth } from '@/components/layout/ClientLayoutShell';
import UpcomingVisitTicker from '@/components/visitor/UpcomingVisitTicker';

export default function HomePage() {
  const { t, lang } = useLanguage();
  const isAr = lang === 'ar';
  const { hasPermission, roleName } = useAuth();

  const divisions = [
    {
      id: 'electricity',
      name: t('Electricity M212', 'الكهرباء M212'),
      description: t(
        'Manage reports, daily consumption, and AI insights',
        'إدارة التقارير، الاستهلاك اليومي، والذكاء الاصطناعي'
      ),
      permissions: ['electricity_dashboard', 'electricity_reports', 'electricity_daily_entry'],
      icon: Zap,
      tone: 'Mint',
      bgClass: 'bg-[#D3EFE4] dark:bg-[#1b497f]/10 dark:hover:bg-[#1b497f]/15',
      borderClass: 'border border-[#D4E8E7] hover:border-[#087C82] dark:border-[#1b497f]/25',
      iconBg: 'bg-[#08776E] dark:bg-[#1b497f]/15 dark:border dark:border-[#1b497f]/30',
      iconColor: 'text-white dark:text-[#00a99d]',
    },
    {
      id: 'electricity-ecs1100',
      name: t('Electricity ECS1100', 'الكهرباء ECS1100'),
      description: t(
        'Monitor ECS1100 electricity meters and productivity',
        'متابعة عدادات الكهرباء ECS1100 والإنتاجية'
      ),
      permissions: ['electricity-ecs1100_dashboard', 'electricity-ecs1100_reports', 'electricity-ecs1100_daily_entry'],
      icon: Zap,
      tone: 'Aqua',
      bgClass: 'bg-[#C4E9EC] dark:bg-[#00a99d]/10 dark:hover:bg-[#00a99d]/15',
      borderClass: 'border border-[#D4E8E7] hover:border-[#087C82] dark:border-[#00a99d]/25',
      iconBg: 'bg-[#007A80] dark:bg-[#00a99d]/15 dark:border dark:border-[#00a99d]/30',
      iconColor: 'text-white dark:text-[#00a99d]',
    },
    {
      id: 'water',
      name: t('Water Siconia', 'المياه Siconia'),
      description: t(
        'Manage reports, daily consumption, and AI insights',
        'إدارة التقارير، الاستهلاك اليومي، والذكاء الاصطناعي'
      ),
      permissions: ['water_dashboard', 'water_reports', 'water_daily_entry'],
      icon: Droplet,
      tone: 'Powder',
      bgClass: 'bg-[#DCECEF] dark:bg-[#00a99d]/10 dark:hover:bg-[#00a99d]/15',
      borderClass: 'border border-[#D4E8E7] hover:border-[#087C82] dark:border-[#00a99d]/25',
      iconBg: 'bg-[#006B73] dark:bg-[#00a99d]/15 dark:border dark:border-[#00a99d]/30',
      iconColor: 'text-white dark:text-[#00a99d]',
    },
    {
      id: 'petty-cash',
      name: t('Petty Cash', 'إدارة النثريات والمصاريف'),
      description: t(
        'Manage petty cash expenses, batches, and employee settlements',
        'إدارة النثريات، المصاريف، وتصفية العهد'
      ),
      permissions: ['petty_cash_dashboard', 'petty_cash_expenses', 'petty_cash_resources'],
      icon: Banknote,
      tone: 'Pastel Teal',
      bgClass: 'bg-[#E7F5F1] dark:bg-[#1b497f]/10 dark:hover:bg-[#1b497f]/15',
      borderClass: 'border border-[#D4E8E7] hover:border-[#087C82] dark:border-[#1b497f]/25',
      iconBg: 'bg-[#087C82] dark:bg-[#1b497f]/15 dark:border dark:border-[#1b497f]/30',
      iconColor: 'text-white dark:text-[#00a99d]',
    },
    {
      id: 'visitor',
      name: t('Visitor Management', 'إدارة الزوار'),
      description: t(
        'Self & reception visitor registration, track visits and delegations',
        'تسجيل الزوار ذاتياً وعبر الاستقبال، وتتبع إحصائيات الزيارات والوفود'
      ),
      permissions: ['visitor_dashboard', 'visitor_register', 'visitor_list', 'visitor_admin'],
      icon: MapPin,
      href: '/visitor/dashboard',
      tone: 'Mint',
      bgClass: 'bg-[#D3EFE4] dark:bg-[#00a99d]/10 dark:hover:bg-[#00a99d]/15',
      borderClass: 'border border-[#D4E8E7] hover:border-[#087C82] dark:border-[#00a99d]/25',
      iconBg: 'bg-[#08776E] dark:bg-[#00a99d]/15 dark:border dark:border-[#00a99d]/30',
      iconColor: 'text-white dark:text-[#00a99d]',
    },
    {
      id: 'library',
      name: t('Library (EDCS)', 'المكتبة والوثائق (EDCS)'),
      description: t(
        'Factory data repository, document control, expiration monitoring & 14-day alerts',
        'مكتبة بيانات المصنع، حفظ الأوراق الرسمية، ومراقبة الصلاحية والتنبيهات المبكرة'
      ),
      permissions: [
        'library_dashboard',
        'library_registry',
        'library_create',
        'library_import',
        'library_edit',
        'library_renew',
        'library_soft_delete',
        'library_trash_view',
        'library_hard_delete',
        'library_archive_view',
        'library_admin'
      ],
      icon: FolderArchive,
      href: '/library',
      tone: 'Aqua',
      bgClass: 'bg-[#C4E9EC] dark:bg-[#00a99d]/10 dark:hover:bg-[#00a99d]/15',
      borderClass: 'border border-[#D4E8E7] hover:border-[#087C82] dark:border-[#00a99d]/25',
      iconBg: 'bg-[#007A80] dark:bg-[#1b497f]/15 dark:border dark:border-[#1b497f]/30',
      iconColor: 'text-white dark:text-[#2DD4BF]',
    }
  ];

  const visibleDivisions = divisions.filter(div => {
    if (roleName === 'Admin') return true;
    return div.permissions.some(p => hasPermission(p));
  });

  const canAddDivision = roleName === 'Admin' || hasPermission('admin_panel');
  const canViewUpcomingVisits =
    roleName === 'Admin' ||
    ['visitor_dashboard', 'visitor_register', 'visitor_list', 'visitor_admin'].some(p => hasPermission(p));

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="max-w-6xl mx-auto py-12 px-6">
      <div className={`${canViewUpcomingVisits ? 'mb-6' : 'mb-12'} text-center sm:text-start flex flex-col sm:flex-row justify-between items-center gap-6`}>
        <div>
          <h1 className="text-3xl font-bold text-[#14323A] dark:text-white mb-2">
            {t('Welcome to the Main System', 'مرحباً بك في النظام الرئيسي')}
          </h1>
          <p className="text-[#426068] dark:text-zinc-400">
            {t('Please select the division you wish to manage', 'الرجاء اختيار القسم الذي ترغب في إدارته')}
          </p>
        </div>
      </div>

      {canViewUpcomingVisits && (
        <UpcomingVisitTicker className="mb-10" />
      )}

      {visibleDivisions.length === 0 ? (
        <div className="p-12 rounded-3xl glass border border-zinc-800 text-center max-w-lg mx-auto flex flex-col items-center">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/10 flex items-center justify-center mb-4 border border-amber-500/20 text-amber-400">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-white mb-2">
            {t('No Active Modules Assigned', 'لا توجد أقسام مفعلة بحسابك')}
          </h2>
          <p className="text-sm text-zinc-400">
            {t('You do not have permission to view any divisions currently. Please contact the system administrator to assign the required permissions.', 'ليس لديك صلاحية لعرض أي من الأقسام حالياً. يرجى التواصل مع مسؤول النظام لمنحك الصلاحيات المناسبة.')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleDivisions.map((div) => {
            const Icon = div.icon;
            return (
              <Link 
                key={div.id} 
                href={div.href || (div.id === 'electricity-ecs1100' ? '/coming-soon' : `/${div.id}/dashboard`)}
                data-tone={div.tone}
                className={`visitor-kpi-card group flex flex-col items-center justify-center p-10 rounded-3xl border ${div.borderClass} ${div.bgClass} transition-all duration-300 hover:scale-105 shadow-sm hover:shadow-md dark:shadow-xl`}
              >
                <div className={`visitor-kpi-icon w-20 h-20 rounded-2xl flex items-center justify-center mb-6 ${div.iconBg} shadow-sm transition-all`}>
                  <Icon className={`w-10 h-10 ${div.iconColor}`} />
                </div>
                <h2 className="text-2xl font-bold text-[#14323A] dark:text-white mb-2 text-center">{div.name}</h2>
                <p className="text-[#426068] dark:text-zinc-400 text-sm text-center">
                  {div.description}
                </p>
              </Link>
            );
          })}

          {/* Add New Section Card (Placeholder for UI) */}
          {canAddDivision && (
            <button className="group flex flex-col items-center justify-center p-10 rounded-3xl border-2 border-dashed border-[#D4E8E7] dark:border-zinc-700 bg-white dark:bg-zinc-900/30 hover:bg-[#F0FAF9] hover:border-[#087C82] dark:hover:bg-zinc-800/50 transition-all duration-300 shadow-sm">
              <div className="w-20 h-20 rounded-2xl flex items-center justify-center mb-6 bg-[#E7F5F1] dark:bg-zinc-800 group-hover:bg-[#D3EFE4] dark:group-hover:bg-zinc-700 transition-all">
                <PlusCircle className="w-10 h-10 text-[#07565B] dark:text-zinc-400 group-hover:text-[#087C82] dark:group-hover:text-[#00a99d] transition-colors" />
              </div>
              <h2 className="text-xl font-bold text-[#14323A] dark:text-zinc-400 group-hover:text-[#07565B] dark:group-hover:text-[#00a99d] mb-2 transition-colors">
                {t('Add New Division', 'إضافة قسم جديد')}
              </h2>
              <p className="text-[#426068] dark:text-zinc-500 text-sm text-center">
                {t('Add a new division to the system (Coming Soon)', 'إضافة قسم جديد للمنظومة (قريباً)')}
              </p>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
