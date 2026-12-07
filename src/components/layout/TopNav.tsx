'use client';

import { Search, Bell, LogOut } from 'lucide-react';
import { createClient } from '@/lib/supabase';
import { useRouter, usePathname } from 'next/navigation';
import { ThemeToggleSwitch } from './ThemeProvider';
import { LanguageToggleSwitch, useLanguage } from './LanguageProvider';

interface TopNavProps {
  profile?: any;
  roleName?: string;
}

export default function TopNav({ profile, roleName }: TopNavProps) {
  const fullName = profile?.full_name || 'User';
  const displayInitial = fullName.charAt(0).toUpperCase();
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useLanguage();

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/');
    router.refresh();
  };

  // Extract section from pathname
  const parts = pathname.split('/');
  const section = parts[1] || '';
  
  let sectionTitle = '';
  if (section === 'water') sectionTitle = t('Water Siconia', 'مياه سكونيا');
  else if (section === 'electricity') sectionTitle = t('Electricity M212', 'كهرباء M212');
  else if (section === 'electricity-ecs1100') sectionTitle = t('Electricity ECS1100', 'كهرباء ECS1100');
  else if (section === 'petty-cash') sectionTitle = t('Petty Cash Management', 'إدارة النثريات والمصاريف');
  else if (section === 'visits' || section === 'visitor') sectionTitle = t('Visitor Management', 'إدارة الزوار');
  else if (section === 'library') sectionTitle = t('Document Control System (EDCS)', 'نظام مراقبة وإدارة الوثائق (المكتبة)');
  else if (section === 'admin') sectionTitle = t('Admin Panel', 'لوحة الإدارة');
  else if (section === 'home') sectionTitle = t('Home', 'الرئيسية');

  return (
    <header className="h-16 border-b border-border bg-[var(--topnav)]/90 dark:bg-card/80 backdrop-blur-md flex items-center justify-between px-6 sticky top-0 z-30 glass print:hidden transition-colors duration-300">
      <div className="flex items-center flex-1 max-w-3xl gap-6">
        {sectionTitle && (
          <h2 className="text-lg font-extrabold whitespace-nowrap text-[#14323A] dark:text-[#00a99d]">
            {sectionTitle}
          </h2>
        )}
        <div className="relative w-full max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#426068] dark:text-zinc-400" />
          <input 
            type="text" 
            placeholder={t('Search by Date, Week, Month, Stage...', 'البحث حسب التاريخ، الأسبوع، الشهر، المرحلة...')}
            className="w-full bg-[#F7FBFB] dark:bg-zinc-900/50 border border-[#D4E8E7] dark:border-zinc-700/50 rounded-full pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#087C82]/30 focus:border-[#087C82] dark:focus:ring-[#00a99d]/50 text-[#14323A] dark:text-zinc-200 placeholder:text-[#426068]/75 dark:placeholder:text-zinc-500 transition-all"
          />
        </div>
      </div>

      <div className="flex items-center gap-3">
        {/* Theme Mode Switch (Dark / Light) */}
        <ThemeToggleSwitch />

        {/* Language Switch (EN / AR) - Placed behind/beside the Mode Switch */}
        <LanguageToggleSwitch />

        <button className="relative p-2 rounded-full transition-colors hover:bg-[#F0FAF9] dark:hover:bg-zinc-800/50 text-[#426068] dark:text-zinc-400 hover:text-[#07565B] dark:hover:text-zinc-100">
          <Bell className="w-5 h-5" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full border border-card bg-[#087C82] dark:bg-[#00a99d]"></span>
        </button>
        
        <div className="flex items-center gap-3 pl-4 border-l border-[#D4E8E7] dark:border-zinc-800">
          <div className="flex flex-col items-end">
            <span className="text-sm font-semibold text-[#14323A] dark:text-zinc-200">{fullName}</span>
            <span className="text-xs font-medium text-[#07565B] dark:text-[#00a99d]">{roleName || 'User'}</span>
          </div>
          <div className="w-9 h-9 rounded-full flex items-center justify-center text-white font-semibold shadow-inner bg-gradient-to-tr from-[#07343C] to-[#087C82] dark:from-[#1b497f] dark:to-[#00a99d]">
            {displayInitial}
          </div>
          
          <button 
            onClick={handleLogout}
            className="ml-2 p-2 rounded-full hover:bg-red-500/10 text-red-500 dark:text-red-400 hover:text-red-600 dark:hover:text-red-300 transition-colors"
            title={t('Logout', 'تسجيل الخروج')}
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>
    </header>
  );
}
