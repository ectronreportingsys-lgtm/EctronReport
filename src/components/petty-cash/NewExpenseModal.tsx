'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  AlertTriangle,
  Loader2,
  Plus,
  Trash2,
  CheckCircle2,
  Edit3,
  Paperclip,
  ExternalLink,
  Layers,
  Save,
} from 'lucide-react';
import clsx from 'clsx';
import {
  getFormData,
  createExpense,
  updateExpense,
  getNextExpenseNoAction,
} from '@/app/(dashboard)/petty-cash/actions/pettyCashActions';
import type { PettyCashBatch } from '@/app/(dashboard)/petty-cash/actions/batchesActions';
import { useLanguage } from '@/components/layout/LanguageProvider';

interface CategoryOption {
  id: string;
  name: string;
}

interface ProfileOption {
  id: string;
  full_name?: string | null;
  username?: string | null;
}

interface ProjectOption {
  id: string;
  name: string;
}

interface RecurringDescOption {
  id: string;
  text: string;
}

interface FormDataOptions {
  categories: CategoryOption[];
  profiles: ProfileOption[];
  projects: ProjectOption[];
  recurringDescriptions: RecurringDescOption[];
  batches: PettyCashBatch[];
  nextExpenseNo: string;
}

interface SavedExpenseRecord {
  id: string;
  expense_no: string;
  expense_date: string;
  request_description: string;
  category_id: string;
  employee_id: string;
  project_id?: string | null;
  amount: number;
  attachment_url?: string | null;
  petty_cash_categories?: { name?: string | null } | null;
  profiles?: { full_name?: string | null; username?: string | null } | null;
  projects?: { name?: string | null } | null;
}

interface ModalProps {
  isOpen: boolean;
  batches?: PettyCashBatch[];
  onClose: () => void;
  onSuccess: () => void;
  onSaved?: () => void;
}

type ModalMode = 'create' | 'saved' | 'edit';

export default function NewExpenseModal({
  isOpen,
  batches = [],
  onClose,
  onSuccess,
  onSaved,
}: ModalProps) {
  if (!isOpen || typeof document === 'undefined') return null;

  return (
    <NewExpenseModalBody
      batches={batches}
      onClose={onClose}
      onSuccess={onSuccess}
      onSaved={onSaved}
    />
  );
}

function buildCombinedProjectText(
  allocations: Array<{ projectId: string; percentage: number }>,
  projects: ProjectOption[]
): string {
  const valid = allocations.filter((a) => a.projectId);
  if (valid.length === 0) return '';
  if (valid.length === 1 && Number(valid[0].percentage) === 100) {
    const p = projects.find((item) => item.id === valid[0].projectId);
    return p ? p.name : '';
  }
  return valid
    .map((a) => {
      const p = projects.find((item) => item.id === a.projectId);
      const pName = p ? p.name : 'Project';
      return `${pName} ${a.percentage}%`;
    })
    .join(', ');
}

function NewExpenseModalBody({
  batches: propBatches = [],
  onClose,
  onSuccess,
  onSaved,
}: Omit<ModalProps, 'isOpen'>) {
  const { t, lang } = useLanguage();
  const [mode, setMode] = useState<ModalMode>('create');
  const [loading, setLoading] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);
  const [formDataOptions, setFormDataOptions] = useState<FormDataOptions | null>(null);

  const [expenseNo, setExpenseNo] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [amount, setAmount] = useState('');
  const [batchId, setBatchId] = useState('');
  const [projectAllocations, setProjectAllocations] = useState<
    Array<{ projectId: string; percentage: number }>
  >([{ projectId: '', percentage: 100 }]);
  const [customProjectText, setCustomProjectText] = useState('');
  const [isCustomText, setIsCustomText] = useState(false);
  const [attachmentName, setAttachmentName] = useState('');

  const [savedExpense, setSavedExpense] = useState<SavedExpenseRecord | null>(null);
  const [savedBatchId, setSavedBatchId] = useState<string>('');
  const [saveNotice, setSaveNotice] = useState<string>('');
  const [batchWarning, setBatchWarning] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [duplicateWarning, setDuplicateWarning] = useState(false);

  const availableBatches: PettyCashBatch[] = useMemo(() => {
    const list: PettyCashBatch[] = formDataOptions?.batches?.length
      ? formDataOptions.batches
      : propBatches;
    const orderRank = (s: string) =>
      s === 'Open' ? 0 : s === 'In Progress' ? 1 : s === 'Ready' ? 2 : 3;
    return [...list].sort((a, b) => {
      const rankDiff = orderRank(a.status) - orderRank(b.status);
      if (rankDiff !== 0) return rankDiff;
      if (b.year !== a.year) return b.year - a.year;
      if (b.month !== a.month) return b.month - a.month;
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [formDataOptions, propBatches]);

  const combinedProjectText = useMemo(() => {
    if (isCustomText) return customProjectText;
    return buildCombinedProjectText(projectAllocations, formDataOptions?.projects || []);
  }, [isCustomText, customProjectText, projectAllocations, formDataOptions]);

  const resetFormFields = (nextNo: string, todayDate: string) => {
    setExpenseNo(nextNo);
    setDate(todayDate);
    setDescription('');
    setCategoryId('');
    setEmployeeId('');
    setAmount('');
    setBatchId('');
    setProjectAllocations([{ projectId: '', percentage: 100 }]);
    setCustomProjectText('');
    setIsCustomText(false);
    setAttachmentName('');
    setError(null);
    setDuplicateWarning(false);
    const input = document.getElementById('file-upload') as HTMLInputElement | null;
    if (input) input.value = '';
  };

  useEffect(() => {
    let active = true;
    const todayDate = new Date().toISOString().split('T')[0];
    getFormData(todayDate)
      .then((data) => {
        if (!active) return;
        setFormDataOptions(data as FormDataOptions);
        resetFormFields(data.nextExpenseNo, todayDate);
        setDataLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        console.error(err);
        setError('Failed to load form data');
        setDataLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleAddProjectRow = () => {
    const currentTotal = projectAllocations.reduce(
      (sum, p) => sum + (Number(p.percentage) || 0),
      0
    );
    const remaining = Math.max(0, 100 - currentTotal);
    setIsCustomText(false);
    setProjectAllocations((prev) => [
      ...prev,
      { projectId: '', percentage: remaining > 0 ? remaining : 0 },
    ]);
  };

  const handleRemoveProjectRow = (index: number) => {
    if (projectAllocations.length <= 1) return;
    setIsCustomText(false);
    setProjectAllocations((prev) => prev.filter((_, i) => i !== index));
  };

  const handleProjectChange = (index: number, newProjectId: string) => {
    setIsCustomText(false);
    setProjectAllocations((prev) =>
      prev.map((item, i) => (i === index ? { ...item, projectId: newProjectId } : item))
    );
  };

  const handlePercentageChange = (index: number, val: string) => {
    const num = val === '' ? 0 : Number(val);
    setIsCustomText(false);
    setProjectAllocations((prev) =>
      prev.map((item, i) => (i === index ? { ...item, percentage: num } : item))
    );
  };

  const handleDateChange = async (newDate: string) => {
    setDate(newDate);
    if (mode === 'edit') return;
    try {
      const nextNo = await getNextExpenseNoAction(newDate);
      if (nextNo) {
        setExpenseNo(nextNo);
      }
    } catch (e) {
      console.error('Error updating expense number on date change:', e);
    }
  };

  const prepareAttachmentFile = async (): Promise<{
    file: File | Blob | null;
    fileName: string;
    note: string;
  }> => {
    const input = document.getElementById('file-upload') as HTMLInputElement | null;
    if (!input || !input.files || input.files.length === 0) {
      return {
        file: null,
        fileName: '',
        note: t('Expense recorded successfully.', 'تم حفظ الفاتورة بنجاح.'),
      };
    }

    const originalFile = input.files[0];
    let fileToUpload: File | Blob = originalFile;
    let note = t('Expense recorded successfully.', 'تم حفظ الفاتورة بنجاح.');

    if (originalFile.type.startsWith('image/')) {
      try {
        const imageCompression = (await import('browser-image-compression')).default;
        const compressed = await imageCompression(originalFile, {
          maxSizeMB: 1,
          maxWidthOrHeight: 1920,
          useWebWorker: true,
        });
        fileToUpload = compressed;
        if (compressed.size < originalFile.size) {
          const origSize = (originalFile.size / 1024 / 1024).toFixed(2);
          const compSize = (compressed.size / 1024 / 1024).toFixed(2);
          note = t(
            `Attachment compressed from ${origSize}MB to ${compSize}MB and saved successfully.`,
            `تم ضغط المرفق من ${origSize}MB إلى ${compSize}MB وتم الحفظ بنجاح.`
          );
        }
      } catch (err) {
        console.error('Error compressing image', err);
        fileToUpload = originalFile;
      }
    } else if (originalFile.type === 'application/pdf') {
      note = t(
        `Expense recorded successfully. (PDF saved at ${(originalFile.size / 1024 / 1024).toFixed(2)}MB)`,
        `تم حفظ الفاتورة بنجاح. (ملف الـ PDF محفوظ بحجم ${(originalFile.size / 1024 / 1024).toFixed(2)}MB)`
      );
    }

    return { file: fileToUpload, fileName: originalFile.name, note };
  };

  const handleSubmit = async (e: React.FormEvent, confirmDuplicate = false) => {
    e.preventDefault();
    setError(null);
    setBatchWarning(null);

    const activeAllocations = projectAllocations.filter((p) => p.projectId);
    if (!isCustomText && activeAllocations.length > 0) {
      const sum = activeAllocations.reduce((s, p) => s + (Number(p.percentage) || 0), 0);
      if (sum !== 100) {
        setError(
          t(
            `Project allocation percentages must equal 100% (Current total: ${sum}%)`,
            `مجموع نسب المشاريع يجب أن يكون 100% (المجموع الحالي: ${sum}%)`
          )
        );
        return;
      }
    }

    setLoading(true);

    try {
      const formData = new FormData();
      formData.append('expense_no', expenseNo);
      formData.append('expense_date', date);
      formData.append('request_description', description);
      formData.append('category_id', categoryId);
      formData.append('employee_id', employeeId);
      formData.append('amount', amount);
      formData.append('batch_id', batchId);

      if (combinedProjectText.trim()) {
        formData.append('project_text', combinedProjectText.trim());
      } else if (mode === 'edit') {
        formData.append('project_text', '');
      }
      if (!isCustomText && activeAllocations.length > 0) {
        formData.append('project_allocations', JSON.stringify(activeAllocations));
      }
      if (confirmDuplicate) formData.append('confirm_duplicate', 'true');

      const { file, fileName, note } = await prepareAttachmentFile();
      if (file) {
        formData.append('attachment', file, fileName);
      }

      if (mode === 'edit' && savedExpense?.id) {
        const result = (await updateExpense(savedExpense.id, formData)) as {
          error?: string;
          success?: boolean;
          expense?: SavedExpenseRecord | null;
          batchId?: string | null;
        };
        if (result.error) {
          setError(result.error);
        } else if (result.success) {
          setSavedExpense(
            result.expense || {
              ...savedExpense,
              expense_date: date,
              request_description: description,
              category_id: categoryId,
              employee_id: employeeId,
              amount: parseFloat(amount),
            }
          );
          setSavedBatchId(result.batchId !== undefined ? result.batchId || '' : batchId);
          setSaveNotice(t('Invoice changes saved successfully.', 'تم حفظ تعديلات الفاتورة بنجاح.'));
          setMode('saved');
          onSaved?.();
        }
      } else {
        const result = (await createExpense(formData)) as {
          error?: string;
          message?: string;
          success?: boolean;
          expense?: SavedExpenseRecord | null;
          data?: SavedExpenseRecord[];
          batchId?: string | null;
          batchWarning?: string;
        };
        if (result.error) {
          if (result.error === 'DUPLICATE_WARNING') {
            setDuplicateWarning(true);
            setError(result.message || 'Duplicate detected');
          } else {
            setError(result.error);
          }
        } else if (result.success) {
          const created = result.expense || result.data?.[0] || null;
          setSavedExpense(created);
          setSavedBatchId(result.batchId || '');
          setSaveNotice(note);
          if (result.batchWarning) {
            setBatchWarning(result.batchWarning);
          }
          setMode('saved');
          onSaved?.();
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleStartEditSaved = () => {
    if (!savedExpense) return;
    setError(null);
    setDuplicateWarning(false);
    setExpenseNo(savedExpense.expense_no || expenseNo);
    setDate(savedExpense.expense_date || date);
    setDescription(savedExpense.request_description || '');
    setCategoryId(savedExpense.category_id || '');
    setEmployeeId(savedExpense.employee_id || '');
    setAmount(savedExpense.amount !== undefined ? String(savedExpense.amount) : '');
    setBatchId(savedBatchId || '');
    const projName = savedExpense.projects?.name || '';
    setIsCustomText(Boolean(projName));
    setCustomProjectText(projName);
    setProjectAllocations([{ projectId: savedExpense.project_id || '', percentage: 100 }]);
    setAttachmentName('');
    setMode('edit');
  };

  const handleAddAnother = async () => {
    setDataLoading(true);
    setMode('create');
    setSavedExpense(null);
    setSavedBatchId('');
    setSaveNotice('');
    setBatchWarning(null);
    const todayDate = new Date().toISOString().split('T')[0];
    try {
      const data = (await getFormData(todayDate)) as FormDataOptions;
      setFormDataOptions(data);
      resetFormFields(data.nextExpenseNo, todayDate);
    } catch {
      const nextNo = await getNextExpenseNoAction(todayDate).catch(() => '');
      resetFormFields(nextNo || '', todayDate);
    } finally {
      setDataLoading(false);
    }
  };

  const handleCloseModal = () => {
    if (mode === 'saved') {
      onSuccess();
      return;
    }
    onClose();
  };

  const allProjects = formDataOptions?.projects || [];
  const baseProjects = allProjects.filter((p) => !p.name.includes('%'));
  const comboProjects = allProjects.filter((p) => p.name.includes('%'));
  const totalPercentage = projectAllocations.reduce(
    (sum, p) => sum + (Number(p.percentage) || 0),
    0
  );

  const savedBatchObj = availableBatches.find((b) => b.id === savedBatchId) || null;
  const savedCategoryName =
    savedExpense?.petty_cash_categories?.name ||
    formDataOptions?.categories?.find((c) => c.id === savedExpense?.category_id)?.name ||
    'N/A';
  const savedEmployeeName =
    savedExpense?.profiles?.full_name ||
    savedExpense?.profiles?.username ||
    (() => {
      const p = formDataOptions?.profiles?.find((u) => u.id === savedExpense?.employee_id);
      return p ? p.full_name || p.username || 'N/A' : 'N/A';
    })();
  const savedProjectName = savedExpense?.projects?.name || combinedProjectText || t('None', 'بدون');

  const getBatchStatusLabel = (status: string) => {
    if (status === 'Open') return t('Open', 'مفتوح');
    if (status === 'In Progress') return t('In Progress', 'قيد العمل');
    if (status === 'Ready') return t('Ready', 'جاهز للرفع');
    return t('Submitted', 'تم الرفع');
  };

  return createPortal(
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[100] flex items-start justify-center p-4 sm:p-6 pt-8 sm:pt-14 bg-black/60 backdrop-blur-sm overflow-y-auto"
    >
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-xl shadow-2xl flex flex-col max-h-[86vh]">
        <div className="flex justify-between items-center px-5 py-4 border-b border-zinc-800 shrink-0">
          <h2 className="text-lg font-bold text-white">
            {mode === 'saved'
              ? t('Invoice Saved Successfully', 'تم حفظ الفاتورة بنجاح')
              : mode === 'edit'
                ? t(`Edit Expense: ${expenseNo}`, `تعديل الفاتورة: ${expenseNo}`)
                : t('New Petty Cash Expense', 'إضافة فاتورة مصروف جديدة')}
          </h2>
          <button
            type="button"
            onClick={handleCloseModal}
            className="text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto custom-scrollbar flex-1">
          {dataLoading ? (
            <div className="flex flex-col items-center justify-center h-40">
              <Loader2 className="w-8 h-8 text-[#0F766E] dark:text-[#2DD4BF] animate-spin mb-4" />
              <p className="text-zinc-400">{t('Loading form data...', 'جاري تحميل بيانات النموذج...')}</p>
            </div>
          ) : mode === 'saved' && savedExpense ? (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 flex items-center gap-2.5 text-sm font-semibold">
                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
                <span>{saveNotice}</span>
              </div>

              {batchWarning && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 flex items-center gap-2 text-xs">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{batchWarning}</span>
                </div>
              )}

              <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 space-y-3 text-sm">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pb-3 border-b border-zinc-800">
                  <div>
                    <p className="text-[11px] uppercase text-zinc-500 font-semibold">
                      {t('Expense No', 'رقم الفاتورة')}
                    </p>
                    <p className="font-mono font-bold text-[#2DD4BF] mt-0.5">
                      {savedExpense.expense_no}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase text-zinc-500 font-semibold">
                      {t('Date', 'التاريخ')}
                    </p>
                    <p className="font-mono font-semibold text-white mt-0.5">
                      {savedExpense.expense_date}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase text-zinc-500 font-semibold">
                      {t('Amount', 'المبلغ')}
                    </p>
                    <p className="font-bold text-emerald-400 mt-0.5">
                      OMR {Number(savedExpense.amount || 0).toFixed(3)}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-[11px] uppercase text-zinc-500 font-semibold">
                    {t('Request Description', 'وصف المصروف')}
                  </p>
                  <p className="text-zinc-200 mt-1 bg-zinc-900 border border-zinc-800 rounded-lg p-2.5 whitespace-pre-wrap text-xs sm:text-sm">
                    {savedExpense.request_description}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <p className="text-[11px] uppercase text-zinc-500 font-semibold">
                      {t('Category', 'التصنيف')}
                    </p>
                    <p className="font-medium text-white mt-0.5">{savedCategoryName}</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase text-zinc-500 font-semibold">
                      {t('Employee', 'الموظف')}
                    </p>
                    <p className="font-medium text-white mt-0.5">{savedEmployeeName}</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase text-zinc-500 font-semibold">
                      {t('Project', 'المشروع')}
                    </p>
                    <p className="font-medium text-white mt-0.5">{savedProjectName}</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase text-zinc-500 font-semibold">
                      {t('Batch', 'المجموعة (Batch)')}
                    </p>
                    <p className="font-medium text-white mt-0.5 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-[#14B8A6]" />
                      <span>
                        {savedBatchObj
                          ? `${savedBatchObj.name} (${getBatchStatusLabel(savedBatchObj.status)})`
                          : t('Unassigned (None)', 'غير مخصص (بدون باتش)')}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-zinc-800">
                  <p className="text-[11px] uppercase text-zinc-500 font-semibold mb-1">
                    {t('Attachment', 'المرفق')}
                  </p>
                  {savedExpense.attachment_url ? (
                    <a
                      href={savedExpense.attachment_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-[#2DD4BF] border border-zinc-700"
                    >
                      <Paperclip className="w-3.5 h-3.5" />
                      <span className="truncate max-w-xs">
                        {savedExpense.attachment_url.split('/').pop()?.split('?')[0] ||
                          t('View Attachment', 'عرض المرفق')}
                      </span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <p className="text-xs text-zinc-500 italic">
                      {t('No attachment uploaded', 'لا يوجد مرفق')}
                    </p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <form id="expense-form" onSubmit={(e) => handleSubmit(e, false)} className="space-y-4">
              {error && (
                <div
                  className={`p-4 rounded-xl flex items-start gap-3 ${
                    duplicateWarning
                      ? 'bg-yellow-500/10 border border-yellow-500/20 text-yellow-400'
                      : 'bg-danger/10 border border-danger/20 text-danger'
                  }`}
                >
                  <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium text-sm">{error}</p>
                    {duplicateWarning && (
                      <button
                        type="button"
                        onClick={(e) => handleSubmit(e, true)}
                        className="mt-2 bg-yellow-500/20 hover:bg-yellow-500/30 text-yellow-400 px-3 py-1.5 rounded-lg text-sm transition-colors cursor-pointer"
                      >
                        {t('Yes, save anyway', 'نعم، احفظ على أي حال')}
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">
                    {t('Expense No', 'رقم الفاتورة')}
                  </label>
                  <input
                    type="text"
                    value={expenseNo}
                    readOnly
                    className="w-full bg-zinc-800/50 border border-zinc-700 rounded-xl px-3.5 py-2 text-sm text-zinc-300 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">
                    {t('Date', 'التاريخ')} <span className="text-danger">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => handleDateChange(e.target.value)}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#14B8A6]"
                  />
                </div>
              </div>

              {/* Optional Batch Selection */}
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">
                  {t('Assign to Batch (Optional)', 'إضافة إلى باتش (اختياري)')}
                </label>
                <select
                  value={batchId}
                  onChange={(e) => setBatchId(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#14B8A6]"
                >
                  <option value="">
                    {t('None / Leave Empty (Unassigned)', 'بدون باتش (تركه فارغاً)')}
                  </option>
                  {availableBatches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} — {getBatchStatusLabel(b.status)} ({b.month}/{b.year})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
                  <label className="block text-xs font-medium text-zinc-400">
                    {t('Request Description', 'وصف المصروف')} <span className="text-danger">*</span>
                  </label>
                  {formDataOptions?.recurringDescriptions &&
                    formDataOptions.recurringDescriptions.length > 0 && (
                      <select
                        onChange={(e) => {
                          if (e.target.value) {
                            setDescription(e.target.value);
                            e.target.value = '';
                          }
                        }}
                        defaultValue=""
                        className="text-xs bg-zinc-900 hover:bg-zinc-800 text-[#173B63] dark:text-[#2DD4BF] border border-[#BDCEE0] dark:border-[#14B8A6]/30 rounded-lg px-2.5 py-1 focus:outline-none cursor-pointer"
                      >
                        <option value="" disabled>
                          {t('⚡ Select from recurring descriptions...', '⚡ اختيار من الأوصاف المتكررة...')}
                        </option>
                        {formDataOptions.recurringDescriptions.map((item) => (
                          <option key={item.id} value={item.text} className="bg-zinc-800 text-white">
                            {item.text}
                          </option>
                        ))}
                      </select>
                    )}
                </div>
                <textarea
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t(
                    'Write expense description here (or select from recurring above)...',
                    'اكتب وصف المصروف هنا (أو اختر من الأوصاف المتكررة أعلاه)...'
                  )}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-3.5 py-2 text-white focus:outline-none focus:border-[#14B8A6] min-h-[60px] resize-y text-sm"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">
                    {t('Category', 'التصنيف')} <span className="text-danger">*</span>
                  </label>
                  <select
                    required
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#14B8A6]"
                  >
                    <option value="">{t('Select Category', 'اختر التصنيف')}</option>
                    {formDataOptions?.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">
                    {t('Employee', 'الموظف')} <span className="text-danger">*</span>
                  </label>
                  <select
                    required
                    value={employeeId}
                    onChange={(e) => setEmployeeId(e.target.value)}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#14B8A6]"
                  >
                    <option value="">{t('Select Employee', 'اختر الموظف')}</option>
                    {formDataOptions?.profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name || p.username}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">
                  {t('Amount (OMR)', 'المبلغ (ر.ع)')} <span className="text-danger">*</span>
                </label>
                <input
                  type="number"
                  required
                  min="0.001"
                  step="0.001"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.000 (e.g. 2.835)"
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#14B8A6] font-medium"
                />
              </div>

              {/* Multi-Project Allocation Section */}
              <div className="bg-zinc-800/40 border border-zinc-700/60 rounded-xl p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <label className="block text-sm font-semibold text-white">
                      {t('Project Allocation', 'المشاريع والنسب المئوية')}
                    </label>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {t(
                        'Select 100% for a single project or add multiple projects to split.',
                        'اختر مشروعاً بنسبة 100% افتراضياً أو أضف أكثر من مشروع لتوزيع النسب'
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={clsx(
                        'text-xs px-2.5 py-1 rounded-full font-bold transition-colors border',
                        totalPercentage === 100
                          ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                          : totalPercentage === 0
                            ? 'bg-zinc-700/50 text-zinc-400 border-zinc-600/40'
                            : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                      )}
                    >
                      Total: {totalPercentage}% {totalPercentage === 100 && '✓'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5">
                  {projectAllocations.map((alloc, idx) => {
                    const parsedAmount = parseFloat(amount);
                    const shareAmount =
                      !isNaN(parsedAmount) && parsedAmount > 0
                        ? (parsedAmount * ((Number(alloc.percentage) || 0) / 100)).toFixed(3)
                        : null;

                    return (
                      <div key={idx} className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                        <div className="flex-1 min-w-[200px]">
                          <select
                            value={alloc.projectId}
                            onChange={(e) => handleProjectChange(idx, e.target.value)}
                            className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#14B8A6]"
                          >
                            <option value="">
                              {t('None / Select Project (Optional)', 'None / Select Project (اختياري)')}
                            </option>
                            {baseProjects.length > 0 && (
                              <optgroup label={t('Projects', 'Projects (المشاريع الأساسية)')}>
                                {baseProjects.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {comboProjects.length > 0 && (
                              <optgroup label="Pre-defined Splits">
                                {comboProjects.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </select>
                        </div>

                        <div className="relative w-28 flex-shrink-0">
                          <input
                            type="number"
                            min="1"
                            max="100"
                            step="1"
                            value={alloc.percentage === 0 ? '' : alloc.percentage}
                            onChange={(e) => handlePercentageChange(idx, e.target.value)}
                            placeholder="100"
                            className="w-full bg-zinc-800 border border-zinc-700 rounded-xl pl-3 pr-7 py-2 text-sm text-white focus:outline-none focus:border-[#14B8A6] text-center font-bold"
                          />
                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-zinc-400 pointer-events-none">
                            %
                          </span>
                        </div>

                        {shareAmount && alloc.projectId && (
                          <div
                            className="text-xs text-zinc-400 font-mono whitespace-nowrap bg-zinc-900/80 px-2.5 py-2 rounded-xl border border-zinc-800 flex-shrink-0"
                            title={t('Calculated share in OMR', 'الحصة التقديرية بالريال')}
                          >
                            OMR {shareAmount}
                          </div>
                        )}

                        {projectAllocations.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveProjectRow(idx)}
                            className="p-2 rounded-xl text-zinc-400 hover:text-danger hover:bg-danger/10 transition-colors flex-shrink-0 cursor-pointer"
                            title={t('Delete project row', 'حذف هذا المشروع')}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between pt-1 flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleAddProjectRow}
                    className="flex items-center gap-1.5 text-xs font-semibold text-[#173B63] dark:text-[#2DD4BF] hover:text-[#0F766E] dark:hover:text-[#5EEAD4] bg-[#F0F6FA] dark:bg-[#173B63]/20 hover:bg-[#E0EEF8] dark:hover:bg-[#173B63]/35 px-3 py-1.5 rounded-lg transition-colors border border-[#BDCEE0] dark:border-[#14B8A6]/30 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('+ Add Another Project', '+ إضافة مشروع آخر')}</span>
                  </button>

                  {totalPercentage !== 100 && totalPercentage > 0 && !isCustomText && (
                    <span className="text-xs text-amber-400/90 font-medium">
                      {t('⚠️ Total percentages must equal 100%', '⚠️ مجموع النسب يجب أن يساوي 100%')}
                    </span>
                  )}
                </div>

                <div className="pt-2 border-t border-zinc-800 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-medium text-zinc-400">
                      {t('Combined Project Text:', 'النص المجمّع للمشروع:')}
                    </label>
                    {isCustomText && (
                      <button
                        type="button"
                        onClick={() => setIsCustomText(false)}
                        className="text-xs text-[#0F766E] dark:text-[#2DD4BF] hover:underline cursor-pointer"
                      >
                        {t('Reset Auto-generation', 'إعادة التوليد التلقائي')}
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={combinedProjectText}
                    onChange={(e) => {
                      setIsCustomText(true);
                      setCustomProjectText(e.target.value);
                    }}
                    placeholder={t(
                      'e.g. Ectron 80%, AAMU 20% or Head Office',
                      'e.g. Ectron 80%, AAMU 20% أو Head Office'
                    )}
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3.5 py-2 text-sm text-[#0F766E] dark:text-[#2DD4BF] font-medium focus:outline-none focus:border-[#14B8A6]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">
                  {t('Receipt / Attachment (Optional)', 'إرفاق الفاتورة / الإيصال (اختياري)')}
                </label>
                <div
                  className="w-full h-20 bg-zinc-800/50 border-2 border-dashed border-zinc-700 rounded-xl flex flex-col items-center justify-center text-zinc-400 hover:border-[#14B8A6] hover:text-[#0F766E] dark:hover:text-[#2DD4BF] transition-colors cursor-pointer"
                  onClick={() => document.getElementById('file-upload')?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                      const file = e.dataTransfer.files[0];
                      const input = document.getElementById('file-upload') as HTMLInputElement;
                      if (input) {
                        const dataTransfer = new DataTransfer();
                        dataTransfer.items.add(file);
                        input.files = dataTransfer.files;
                        setAttachmentName(file.name);
                      }
                    }
                  }}
                >
                  <input
                    id="file-upload"
                    type="file"
                    className="hidden"
                    name="attachment"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        setAttachmentName(e.target.files[0].name);
                      }
                    }}
                  />
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-6 h-6 mb-1"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                    />
                  </svg>
                  <p className="text-sm font-medium px-4 text-center truncate w-full">
                    {attachmentName || t('Click to browse or drag and drop', 'اضغط للاختيار أو اسحب الملف هنا')}
                  </p>
                </div>
              </div>
            </form>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-800 flex flex-wrap justify-end gap-2.5 bg-zinc-900/50 rounded-b-2xl shrink-0">
          {mode === 'saved' ? (
            <>
              <button
                key="saved-cancel-btn"
                type="button"
                onClick={handleCloseModal}
                className="px-4 py-2 rounded-xl text-sm font-medium text-zinc-300 hover:bg-zinc-800 border border-zinc-700 transition-colors cursor-pointer"
              >
                {t('Cancel', 'إلغاء')}
              </button>
              <button
                key="saved-edit-btn"
                type="button"
                onClick={handleStartEditSaved}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 transition-colors cursor-pointer"
              >
                <Edit3 className="w-4 h-4" />
                <span>{t('Edit', 'تعديل')}</span>
              </button>
              <button
                key="saved-add-another-btn"
                type="button"
                onClick={handleAddAnother}
                className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-sm font-semibold bg-[#0F766E] hover:bg-[#14B8A6] text-white transition-colors shadow-lg shadow-[#0F766E]/25 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{t('Add Another Invoice', 'إضافة فاتورة أخرى')}</span>
              </button>
            </>
          ) : mode === 'edit' ? (
            <>
              <button
                key="edit-cancel-btn"
                type="button"
                onClick={() => {
                  setError(null);
                  setMode('saved');
                }}
                disabled={loading}
                className="px-4 py-2 rounded-xl text-sm font-medium text-zinc-300 hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                {t('Cancel', 'إلغاء')}
              </button>
              <button
                key="edit-save-btn"
                type="submit"
                form="expense-form"
                disabled={loading || dataLoading}
                className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-5 py-2 rounded-xl text-sm font-semibold transition-colors shadow-lg disabled:opacity-50 cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>{t('Save Changes', 'حفظ التعديلات')}</span>
              </button>
            </>
          ) : (
            <>
              <button
                key="create-cancel-btn"
                type="button"
                onClick={handleCloseModal}
                className="px-4 py-2 rounded-xl text-sm font-medium text-zinc-300 hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                {t('Cancel', 'إلغاء')}
              </button>
              <button
                key="create-save-btn"
                type="submit"
                form="expense-form"
                disabled={loading || dataLoading || duplicateWarning}
                className="flex items-center gap-2 btn-primary-gradient bg-[#173B63] hover:bg-[#0F766E] text-white px-5 py-2 rounded-xl text-sm font-medium transition-colors shadow-lg shadow-[#173B63]/20 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                <span>{t('Save Expense', 'حفظ الفاتورة')}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
