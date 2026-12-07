'use client';

import React, { useState } from 'react';
import clsx from 'clsx';
import {
  X,
  Settings2,
  Plus,
  Edit2,
  Trash2,
  Check,
  Loader2,
  Building2,
  FileText,
  Landmark,
  Tag,
  MessageSquare,
} from 'lucide-react';
import { EDCSResourceCategory, EDCSResourcesMap } from '@/lib/edcsTypes';
import {
  addEDCSResourceItem,
  deleteEDCSResourceItem,
  updateEDCSResourceItem,
} from '@/app/(dashboard)/library/actions/edcsActions';
import { useLanguage } from '@/components/layout/LanguageProvider';

interface EDCSResourcesModalProps {
  isOpen: boolean;
  resources: EDCSResourcesMap;
  onClose: () => void;
  onResourcesUpdated: (updated: EDCSResourcesMap) => void;
}

const RESOURCE_TABS: Array<{
  key: EDCSResourceCategory;
  labelEn: string;
  labelAr: string;
  placeholderEn: string;
  placeholderAr: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: 'companies',
    labelEn: 'Companies',
    labelAr: 'الشركات',
    placeholderEn: 'e.g. Platform for Smart Mfg. or PSM',
    placeholderAr: 'مثال: PSM أو اسم الشركة الجديدة',
    icon: Building2,
  },
  {
    key: 'documentTypes',
    labelEn: 'Document Types',
    labelAr: 'نوع الوثيقة',
    placeholderEn: 'e.g. Commercial Registration',
    placeholderAr: 'مثال: السجل التجاري أو نوع وثيقة جديد',
    icon: FileText,
  },
  {
    key: 'issuedBy',
    labelEn: 'Issued By',
    labelAr: 'جهة الإصدار',
    placeholderEn: 'e.g. Ministry of Commerce & Industry',
    placeholderAr: 'مثال: وزارة التجارة والصناعة',
    icon: Landmark,
  },
  {
    key: 'subjects',
    labelEn: 'Subjects',
    labelAr: 'الموضوع',
    placeholderEn: 'Add preset Subject option...',
    placeholderAr: 'إضافة خيار جاهز لحقل الموضوع...',
    icon: Tag,
  },
  {
    key: 'remarks',
    labelEn: 'Remarks',
    labelAr: 'الملاحظات',
    placeholderEn: 'Add preset Remark option...',
    placeholderAr: 'إضافة خيار جاهز لحقل الملاحظات...',
    icon: MessageSquare,
  },
];

export default function EDCSResourcesModal({
  isOpen,
  resources,
  onClose,
  onResourcesUpdated,
}: EDCSResourcesModalProps) {
  const { t, lang } = useLanguage();
  const [activeTab, setActiveTab] = useState<EDCSResourceCategory>('companies');
  const [newValue, setNewValue] = useState('');
  const [editingItem, setEditingItem] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const currentTab = RESOURCE_TABS.find((tab) => tab.key === activeTab) || RESOURCE_TABS[0];
  const currentList = resources[activeTab] || [];

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newValue.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await addEDCSResourceItem(activeTab, newValue);
      if (res.success && res.resources) {
        onResourcesUpdated(res.resources);
        setNewValue('');
      } else {
        setError(res.error || t('Failed to add item.', 'فشلت الإضافة.'));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSaveEdit = async (oldVal: string) => {
    if (!editingText.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await updateEDCSResourceItem(activeTab, oldVal, editingText);
      if (res.success && res.resources) {
        onResourcesUpdated(res.resources);
        setEditingItem(null);
        setEditingText('');
      } else {
        setError(res.error || t('Failed to update item.', 'فشل التعديل.'));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (val: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await deleteEDCSResourceItem(activeTab, val);
      if (res.success && res.resources) {
        onResourcesUpdated(res.resources);
      } else {
        setError(res.error || t('Failed to delete item.', 'فشل الحذف.'));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
    >
      <div className="relative w-full max-w-2xl rounded-2xl border border-[#BDCEE0] dark:border-zinc-800 bg-white dark:bg-[#121820] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#D2E3F0] dark:border-zinc-800 bg-[#F0F6FA] dark:bg-zinc-900/60">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-500/15 border border-teal-500/30 text-[#0F766E] dark:text-teal-400">
              <Settings2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#173B63] dark:text-white">
                {lang === 'ar' ? 'المصادر' : 'Resources'}
              </h3>
              <p className="text-xs text-[#475569] dark:text-zinc-400">
                {t(
                  'Manage ready-to-select lists for Companies, Document Types, and other form columns.',
                  'إدارة القوائم الجاهزة للاختيار (الشركات، أنواع الوثائق، جهات الإصدار، وبقية الأعمدة).'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-[#173B63] dark:hover:text-white hover:bg-zinc-200/60 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Category Tabs */}
        <div className="px-6 pt-4 pb-2 border-b border-[#D2E3F0] dark:border-zinc-800 flex items-center gap-2 flex-wrap">
          {RESOURCE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            const count = (resources[tab.key] || []).length;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setActiveTab(tab.key);
                  setEditingItem(null);
                  setError(null);
                }}
                className={clsx(
                  'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer',
                  active
                    ? 'bg-[#173B63] text-white border-[#173B63]'
                    : 'bg-[#F0F6FA] dark:bg-zinc-900 text-[#173B63] dark:text-zinc-300 border-[#BDCEE0] dark:border-zinc-700 hover:border-[#14B8A6]'
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t(tab.labelEn, tab.labelAr)}</span>
                <span
                  className={clsx(
                    'text-[10px] px-1.5 rounded-full font-mono',
                    active ? 'bg-white/20 text-white' : 'bg-white dark:bg-zinc-800 text-[#0F766E] dark:text-teal-300'
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs custom-scrollbar">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 font-semibold">
              {error}
            </div>
          )}

          {/* Add New Value Form */}
          <form onSubmit={handleAdd} className="flex items-center gap-2">
            <input
              type="text"
              value={newValue}
              onChange={(e) => setNewValue(e.target.value)}
              placeholder={t(currentTab.placeholderEn, currentTab.placeholderAr)}
              className="flex-1 rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3.5 py-2.5 text-[#173B63] dark:text-white"
            />
            <button
              type="submit"
              disabled={loading || !newValue.trim()}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#14B8A6] text-white font-bold cursor-pointer disabled:opacity-50 shrink-0"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              <span>{t('Add', 'إضافة')}</span>
            </button>
          </form>

          {/* Items List */}
          <div className="rounded-xl border border-[#D2E3F0] dark:border-zinc-800 divide-y divide-[#D2E3F0] dark:divide-zinc-800">
            {currentList.length === 0 ? (
              <div className="p-6 text-center text-[#475569] dark:text-zinc-500">
                {t(
                  'No preset options added yet for this column. Add an option above to make it selectable in the form.',
                  'لا توجد خيارات مضافة لهذا الحقل بعد. أضف خياراً أعلاه ليظهر في قائمة الاختيار بالنموذج.'
                )}
              </div>
            ) : (
              currentList.map((item) => {
                const isEditing = editingItem === item;
                return (
                  <div
                    key={item}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-[#F8FAFC] dark:hover:bg-zinc-900/50"
                  >
                    {isEditing ? (
                      <div className="flex-1 flex items-center gap-2">
                        <input
                          type="text"
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          className="flex-1 rounded-lg border border-[#14B8A6] bg-white dark:bg-zinc-900 px-3 py-1.5 text-[#173B63] dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(item)}
                          disabled={loading}
                          className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItem(null);
                            setEditingText('');
                          }}
                          className="p-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="font-semibold text-[#173B63] dark:text-zinc-200">
                          {item}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingItem(item);
                              setEditingText(item);
                            }}
                            className="p-1.5 rounded-lg text-zinc-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-500/10 cursor-pointer"
                            title={t('Edit', 'تعديل')}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            disabled={loading}
                            className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                            title={t('Remove from Resources list', 'حذف من قائمة المصادر')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="flex items-center justify-end px-6 py-3 border-t border-[#D2E3F0] dark:border-zinc-800 bg-[#F0F6FA] dark:bg-zinc-900/40">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#173B63] text-white font-bold text-xs cursor-pointer"
          >
            {t('Done', 'تم')}
          </button>
        </div>
      </div>
    </div>
  );
}
