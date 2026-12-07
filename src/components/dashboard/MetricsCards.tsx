'use client';

import { Target, CheckCircle2, TrendingUp, AlertCircle, Zap } from 'lucide-react';
import clsx from 'clsx';
import { useLanguage } from '@/components/layout/LanguageProvider';

interface MetricsProps {
  target: number;
  achieved: number;
  remaining: number;
  achievement: number;
  efficiency: number;
}

export default function MetricsCards({ metrics }: { metrics: MetricsProps }) {
  const { t } = useLanguage();
  const isWarning = metrics.efficiency < 90;
  const isExcellent = metrics.achieved >= metrics.target;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
      <MetricCard 
        title={t("Target", "المستهدف")} 
        value={metrics.target.toLocaleString()} 
        icon={Target} 
        color="dark:text-[#2DD4BF]" 
        bg="dark:bg-[#173B63]/25"
        tone="Mint"
      />
      <MetricCard 
        title={t("Achieved", "المحقق")} 
        value={metrics.achieved.toLocaleString()} 
        icon={CheckCircle2} 
        color="dark:text-emerald-400" 
        bg="dark:bg-emerald-500/10"
        tone="Aqua"
      />
      <MetricCard 
        title={t("Achievement", "نسبة الإنجاز")} 
        value={`${metrics.achievement}%`} 
        icon={TrendingUp} 
        color={isExcellent ? "dark:text-emerald-400" : "dark:text-[#14B8A6]"} 
        bg={isExcellent ? "dark:bg-emerald-500/10" : "dark:bg-[#0F766E]/20"}
        tone="Powder"
      />
      <MetricCard 
        title={t("Remaining", "المتبقي")} 
        value={metrics.remaining.toLocaleString()} 
        icon={AlertCircle} 
        color="dark:text-yellow-400" 
        bg="dark:bg-yellow-500/10"
        tone="Pastel Teal"
      />
      <MetricCard 
        title={t("Efficiency", "الكفاءة")} 
        value={`${metrics.efficiency}%`} 
        icon={Zap} 
        color={isWarning ? "dark:text-danger" : "dark:text-emerald-400"} 
        bg={isWarning ? "dark:bg-danger/10" : "dark:bg-emerald-500/10"}
        glow={isWarning ? "shadow-[0_0_15px_rgba(239,68,68,0.2)]" : ""}
        tone="Mint"
      />
    </div>
  );
}

interface MetricCardProps {
  title: string;
  value: string | number;
  icon: React.ElementType;
  color: string;
  bg: string;
  glow?: string;
}

function MetricCard({ title, value, icon: Icon, color, bg, glow = "", tone }: MetricCardProps & { tone: 'Mint' | 'Aqua' | 'Powder' | 'Pastel Teal' }) {
  return (
    <div
      data-tone={tone}
      className={clsx(
        "visitor-kpi-card p-5 rounded-2xl border border-[#D4E8E7] dark:bg-none dark:bg-[#18181b]/70 dark:border-border flex items-center gap-4 transition-all hover:shadow-md",
        glow
      )}
    >
      <div className={clsx("visitor-kpi-icon w-12 h-12 rounded-xl flex items-center justify-center shrink-0 shadow-xs", bg)}>
        <Icon className={clsx("w-6 h-6 text-white dark:text-current", color)} />
      </div>
      <div>
        <p className="text-[#426068] dark:text-zinc-400 text-sm font-semibold">{title}</p>
        <h3 className="visitor-kpi-value text-2xl font-bold text-[#07565B] dark:text-white mt-1">{value}</h3>
      </div>
    </div>
  );
}
