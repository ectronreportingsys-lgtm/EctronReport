'use client';

import React, { useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import {
  Search,
  Edit3,
  RotateCw,
  History,
  Trash2,
  Eye,
  RotateCcw,
  AlertTriangle,
  Loader2,
  ArrowLeft,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  X,
} from 'lucide-react';
import {
  EDCSAvailability,
  EDCSDocument,
  EDCSValidityStatus,
  getDocumentDisplayTitle,
} from '@/lib/edcsTypes';
import {
  bulkSoftDeleteEDCSDocuments,
  getEDCSTrashedDocuments,
  hardDeleteEDCSDocument,
  restoreEDCSDocument,
  softDeleteEDCSDocument,
} from '@/app/(dashboard)/library/actions/edcsActions';
import { useLanguage } from '@/components/layout/LanguageProvider';
import EDCSHeader from '@/components/library/EDCSHeader';
import EDCSSampleBanner from '@/components/library/EDCSSampleBanner';
import { EDCSAvailabilityBadge, EDCSValidityBadge } from '@/components/library/EDCSBadges';
import EDCSViewDocumentModal from '@/components/library/EDCSViewDocumentModal';
import EDCSEditDocumentModal from '@/components/library/EDCSEditDocumentModal';
import EDCSRenewDocumentModal from '@/components/library/EDCSRenewDocumentModal';
import EDCSTimelineModal from '@/components/library/EDCSTimelineModal';
import EDCSRowDetailModal from '@/components/library/EDCSRowDetailModal';
import EDCSBulkEditModal from '@/components/library/EDCSBulkEditModal';

interface EDCSManageClientProps {
  initialDocuments: EDCSDocument[];
  initialTrashedDocuments: EDCSDocument[];
  schemaMissing?: boolean;
  permissions: {
    canEdit: boolean;
    canRenew: boolean;
    canSoftDelete: boolean;
    canViewTrash: boolean;
    canHardDelete: boolean;
    canViewArchive: boolean;
    canResetPreview: boolean;
  };
}

type SortField =
  | 'classificationCode'
  | 'title'
  | 'company'
  | 'availability'
  | 'version'
  | 'validUntil'
  | 'validity';

export default function EDCSManageClient({
  initialDocuments,
  initialTrashedDocuments,
  schemaMissing = false,
  permissions,
}: EDCSManageClientProps) {
  const { t, lang } = useLanguage();

  const [documents, setDocuments] = useState<EDCSDocument[]>(initialDocuments);
  const [trashedDocs, setTrashedDocs] = useState<EDCSDocument[]>(initialTrashedDocuments);
  const [viewMode, setViewMode] = useState<'active' | 'trash'>('active');

  // Filters & Sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState('all');
  const [docTypeFilter, setDocTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | EDCSValidityStatus>('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | EDCSAvailability>('all');

  const [sortField, setSortField] = useState<SortField | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  // Multi-row Selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isBulkEditOpen, setIsBulkEditOpen] = useState(false);
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
  const [bulkDeleteReason, setBulkDeleteReason] = useState('');
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // Row Modals
  const [viewingDoc, setViewingDoc] = useState<EDCSDocument | null>(null);
  const [doubleClickDoc, setDoubleClickDoc] = useState<EDCSDocument | null>(null);
  const [doubleClickInitialEditing, setDoubleClickInitialEditing] = useState(false);
  const [editingDoc, setEditingDoc] = useState<EDCSDocument | null>(null);
  const [renewingDoc, setRenewingDoc] = useState<EDCSDocument | null>(null);
  const [timelineDoc, setTimelineDoc] = useState<EDCSDocument | null>(null);
  const renewReturnTargetRef = useRef<'none' | 'rowDetail' | 'rowDetailEdit' | 'editModal'>('none');
  const savedRenewReturnDocRef = useRef<EDCSDocument | null>(null);

  // Soft delete modal
  const [softDeleteTarget, setSoftDeleteTarget] = useState<EDCSDocument | null>(null);
  const [softDeleteReason, setSoftDeleteReason] = useState('');
  const [softDeleting, setSoftDeleting] = useState(false);

  // Hard delete modal (History/Trash only)
  const [hardDeleteTarget, setHardDeleteTarget] = useState<EDCSDocument | null>(null);
  const [hardDeleteConfirmInput, setHardDeleteConfirmInput] = useState('');
  const [hardDeleting, setHardDeleting] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const companies = useMemo(
    () => Array.from(new Set(documents.map((d) => d.company).filter(Boolean))).sort(),
    [documents]
  );
  const docTypes = useMemo(
    () => Array.from(new Set(documents.map((d) => d.documentType).filter(Boolean))).sort(),
    [documents]
  );

  const handleSortToggle = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3.5 h-3.5 opacity-60 shrink-0" />;
    }
    return sortDirection === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400 shrink-0" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400 shrink-0" />
    );
  };

  const filteredActive = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = documents.filter((doc) => {
      if (companyFilter !== 'all' && doc.company !== companyFilter) return false;
      if (docTypeFilter !== 'all' && doc.documentType !== docTypeFilter) return false;
      if (statusFilter !== 'all' && doc.status !== statusFilter) return false;
      if (availabilityFilter !== 'all' && doc.availability !== availabilityFilter) return false;
      if (!q) return true;
      return (
        doc.classificationCode.toLowerCase().includes(q) ||
        (doc.subject || '').toLowerCase().includes(q) ||
        (doc.reference || '').toLowerCase().includes(q) ||
        (doc.issuedBy || '').toLowerCase().includes(q) ||
        doc.documentType.toLowerCase().includes(q)
      );
    });

    if (!sortField) return list;

    return [...list].sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'classificationCode':
          cmp = a.classificationCode.localeCompare(b.classificationCode, undefined, {
            numeric: true,
            sensitivity: 'base',
          });
          break;
        case 'title':
          cmp = getDocumentDisplayTitle(a).localeCompare(getDocumentDisplayTitle(b), undefined, {
            sensitivity: 'base',
          });
          break;
        case 'company':
          cmp = a.company.localeCompare(b.company, undefined, { sensitivity: 'base' });
          break;
        case 'availability':
          cmp = a.availability.localeCompare(b.availability, undefined, { sensitivity: 'base' });
          break;
        case 'version':
          cmp = (a.currentVersionNumber || 1) - (b.currentVersionNumber || 1);
          break;
        case 'validUntil':
          cmp = (a.validUntil || '9999-12-31').localeCompare(b.validUntil || '9999-12-31');
          break;
        case 'validity': {
          const dA = a.daysUntilExpiry ?? 999999;
          const dB = b.daysUntilExpiry ?? 999999;
          cmp = dA - dB;
          break;
        }
      }
      return sortDirection === 'asc' ? cmp : -cmp;
    });
  }, [
    documents,
    companyFilter,
    docTypeFilter,
    statusFilter,
    availabilityFilter,
    searchQuery,
    sortField,
    sortDirection,
  ]);

  const filteredTrash = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return trashedDocs.filter((doc) => {
      if (!q) return true;
      return (
        doc.classificationCode.toLowerCase().includes(q) ||
        (doc.subject || '').toLowerCase().includes(q) ||
        (doc.reference || '').toLowerCase().includes(q) ||
        (doc.deletedByName || '').toLowerCase().includes(q)
      );
    });
  }, [trashedDocs, searchQuery]);

  const selectedDocuments = useMemo(
    () => documents.filter((d) => selectedIds.has(d.id)),
    [documents, selectedIds]
  );

  const allFilteredSelected =
    filteredActive.length > 0 && filteredActive.every((d) => selectedIds.has(d.id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        filteredActive.forEach((d) => next.delete(d.id));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        filteredActive.forEach((d) => next.add(d.id));
        return next;
      });
    }
  };

  const toggleRowSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openTrashView = async () => {
    if (!permissions.canViewTrash) return;
    setViewMode('trash');
    const res = await getEDCSTrashedDocuments();
    if (res.success) {
      setTrashedDocs(res.documents);
    }
  };

  const handleUpdatedOrRenewed = (updated: EDCSDocument) => {
    setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  };

  const handleBulkUpdated = (updatedList: EDCSDocument[]) => {
    const map = new Map(updatedList.map((d) => [d.id, d]));
    setDocuments((prev) => prev.map((d) => map.get(d.id) || d));
    setSelectedIds(new Set());
    setFeedback({
      type: 'ok',
      text: t(
        `Updated ${updatedList.length} selected document(s).`,
        `تم تعديل ${updatedList.length} وثيقة محددة بنجاح.`
      ),
    });
  };

  const handleConfirmBulkSoftDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedDocuments.length === 0) return;
    setBulkDeleting(true);
    setFeedback(null);
    try {
      const ids = selectedDocuments.map((d) => d.id);
      const res = await bulkSoftDeleteEDCSDocuments(ids, bulkDeleteReason);
      if (res.success) {
        const idSet = new Set(ids);
        setDocuments((prev) => prev.filter((d) => !idSet.has(d.id)));
        setSelectedIds(new Set());
        if (permissions.canViewTrash) {
          const trashRes = await getEDCSTrashedDocuments();
          if (trashRes.success) setTrashedDocs(trashRes.documents);
        }
        setFeedback({
          type: 'ok',
          text: t(
            `Moved ${res.deletedCount} document(s) to History.`,
            `تم نقل ${res.deletedCount} وثيقة إلى الهيستوري.`
          ),
        });
        setIsBulkDeleteOpen(false);
        setBulkDeleteReason('');
      } else {
        setFeedback({ type: 'err', text: res.error || 'Bulk delete failed.' });
      }
    } finally {
      setBulkDeleting(false);
    }
  };

  const handleConfirmSoftDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!softDeleteTarget) return;
    setSoftDeleting(true);
    setFeedback(null);

    try {
      const res = await softDeleteEDCSDocument(softDeleteTarget.id, softDeleteReason);
      if (res.success) {
        setDocuments((prev) => prev.filter((d) => d.id !== softDeleteTarget.id));
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(softDeleteTarget.id);
          return next;
        });
        if (permissions.canViewTrash) {
          const trashRes = await getEDCSTrashedDocuments();
          if (trashRes.success) setTrashedDocs(trashRes.documents);
        }
        setFeedback({
          type: 'ok',
          text: t(
            `Moved "${getDocumentDisplayTitle(softDeleteTarget)}" to History.`,
            `تم نقل "${getDocumentDisplayTitle(softDeleteTarget)}" إلى الهيستوري.`
          ),
        });
        setSoftDeleteTarget(null);
        setSoftDeleteReason('');
      } else {
        setFeedback({ type: 'err', text: res.error || 'Soft delete failed.' });
      }
    } finally {
      setSoftDeleting(false);
    }
  };

  const handleRestoreFromTrash = async (doc: EDCSDocument) => {
    setFeedback(null);
    const res = await restoreEDCSDocument(doc.id);
    if (res.success) {
      setTrashedDocs((prev) => prev.filter((d) => d.id !== doc.id));
      const restored: EDCSDocument = {
        ...doc,
        deletedAt: null,
        deletedById: null,
        deletedByName: null,
        deleteReason: null,
      };
      setDocuments((prev) => [restored, ...prev]);
      setFeedback({
        type: 'ok',
        text: t(
          `Restored "${getDocumentDisplayTitle(doc)}" back to Data Management.`,
          `تمت استعادة "${getDocumentDisplayTitle(doc)}" إلى إدارة البيانات.`
        ),
      });
    } else {
      setFeedback({ type: 'err', text: res.error || 'Restore failed.' });
    }
  };

  const handleConfirmHardDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hardDeleteTarget) return;
    setHardDeleting(true);
    setFeedback(null);

    try {
      const res = await hardDeleteEDCSDocument(hardDeleteTarget.id, hardDeleteConfirmInput);
      if (res.success) {
        setTrashedDocs((prev) => prev.filter((d) => d.id !== hardDeleteTarget.id));
        setFeedback({
          type: 'ok',
          text: t(
            `Permanently deleted "${getDocumentDisplayTitle(hardDeleteTarget)}" and all associated versions/attachments.`,
            `تم الحذف النهائي للوثيقة "${getDocumentDisplayTitle(hardDeleteTarget)}" وجميع إصداراتها ومرفقاتها.`
          ),
        });
        setHardDeleteTarget(null);
        setHardDeleteConfirmInput('');
      } else {
        setFeedback({ type: 'err', text: res.error || 'Permanent delete failed.' });
      }
    } finally {
      setHardDeleting(false);
    }
  };

  const formatMuscatDateTime = (iso?: string | null) => {
    if (!iso) return '—';
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Muscat',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date(iso));
    } catch {
      return iso.slice(0, 16).replace('T', ' ');
    }
  };

  const expectedHardDeletePhrase = hardDeleteTarget
    ? getDocumentDisplayTitle(hardDeleteTarget)
    : '';

  return (
    <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className="flex flex-col gap-6">
      <EDCSHeader
        titleEn={viewMode === 'trash' ? 'History' : 'Data Management'}
        titleAr={viewMode === 'trash' ? 'هيستوري' : 'إدارة البيانات'}
        hintEn={
          viewMode === 'trash'
            ? 'Soft-deleted documents preserving versions, timeline, and deletion audit. Permanent deletion is restricted to this view.'
            : 'Edit document metadata with change tracking, renew documents into new versions, open timeline history, or move records to Trash.'
        }
        hintAr={
          viewMode === 'trash'
            ? 'الوثائق المحذوفة منطقياً مع الاحتفاظ بإصداراتها وسجلها ومرفقاتها. الحذف النهائي متاح من هنا فقط.'
            : 'تعديل البيانات مع تسجيل التغييرات، تجديد الوثائق مع حفظ الإصدارات السابقة، فتح السجل الزمني، أو الحذف إلى المحذوفات.'
        }
        rightSlot={
          permissions.canViewTrash ? (
            viewMode === 'active' ? (
              <button
                type="button"
                onClick={openTrashView}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-700 dark:text-rose-300 font-bold text-xs cursor-pointer transition-colors"
                title={t('Deleted Documents History', 'هيستوري المحذوفات')}
              >
                <History className="w-4 h-4" />
                <span>{lang === 'ar' ? 'هيستوري' : 'History'}</span>
                <span className="px-1.5 py-0.5 rounded-full bg-rose-500/20 font-mono text-[10px]">
                  {trashedDocs.length}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setViewMode('active')}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#173B63] hover:bg-[#0F766E] text-white font-bold text-xs cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
                <span>{t('Back to Data Management', 'العودة إلى إدارة البيانات')}</span>
              </button>
            )
          ) : undefined
        }
      />

      <EDCSSampleBanner canReset={permissions.canResetPreview} schemaMissing={schemaMissing} />

      {feedback && (
        <div
          className={clsx(
            'p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between',
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
          )}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            &times;
          </button>
        </div>
      )}

      {viewMode === 'active' ? (
        <div className="rounded-2xl border border-[#D4E8E7] dark:border-zinc-800 bg-white dark:bg-[#121820]/90 p-5 shadow-sm space-y-4">
          {/* Toolbar */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 flex-wrap">
            <div className="relative flex-1 min-w-[260px]">
              <Search className="absolute start-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t(
                  'Search by code, subject, reference, or issuer...',
                  'البحث بالرمز، الموضوع، المرجع، أو جهة الإصدار...'
                )}
                className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 ps-10 pe-4 py-2 text-xs text-[#173B63] dark:text-white"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={companyFilter}
                onChange={(e) => setCompanyFilter(e.target.value)}
                className="rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 text-xs font-semibold text-[#173B63] dark:text-zinc-200 max-w-[175px]"
              >
                <option value="all">{t('All Companies', 'كل الشركات')}</option>
                {companies.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={docTypeFilter}
                onChange={(e) => setDocTypeFilter(e.target.value)}
                className="rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 text-xs font-semibold text-[#173B63] dark:text-zinc-200 max-w-[175px]"
              >
                <option value="all">{t('All Document Types', 'كل الأنواع')}</option>
                {docTypes.map((dt) => (
                  <option key={dt} value={dt}>
                    {dt}
                  </option>
                ))}
              </select>

              <select
                value={availabilityFilter}
                onChange={(e) =>
                  setAvailabilityFilter(e.target.value as 'all' | EDCSAvailability)
                }
                className="rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 text-xs font-semibold text-[#173B63] dark:text-zinc-200"
              >
                <option value="all">{t('All Availability', 'كل حالات التوفر')}</option>
                <option value="Available">{t('Available', 'متوفر')}</option>
                <option value="Unavailable">{t('Unavailable', 'غير متوفر')}</option>
                <option value="Unspecified">{t('Unspecified', 'غير محدد')}</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | EDCSValidityStatus)
                }
                className="rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2 text-xs font-semibold text-[#173B63] dark:text-zinc-200"
              >
                <option value="all">{t('All Validity', 'كل حالات الصلاحية')}</option>
                <option value="Active">{t('Active', 'سارية')}</option>
                <option value="Expiring Soon">{t('Expiring Soon', 'تنتهي قريباً')}</option>
                <option value="Expired">{t('Expired', 'منتهية')}</option>
                <option value="No Expiry">{t('No Expiry', 'بدون تاريخ انتهاء')}</option>
              </select>
            </div>
          </div>

          {/* Bulk Selection Action Bar */}
          {selectedDocuments.length > 0 && (
            <div className="p-3 rounded-xl bg-[#F0FDFA] dark:bg-teal-950/30 border border-[#14B8A6]/40 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-bold text-[#0F766E] dark:text-teal-300">
                {t(
                  `${selectedDocuments.length} document(s) selected`,
                  `تم تحديد ${selectedDocuments.length} وثيقة`
                )}
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                {permissions.canEdit && (
                  <button
                    type="button"
                    onClick={() => setIsBulkEditOpen(true)}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{t('Bulk Edit', 'تعديل جماعي')}</span>
                  </button>
                )}
                {permissions.canSoftDelete && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsBulkDeleteOpen(true);
                      setBulkDeleteReason('');
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t('Delete Selected', 'حذف المحدد')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="px-3 py-1.5 rounded-lg border border-[#BDCEE0] dark:border-zinc-700 text-[#173B63] dark:text-zinc-300 font-semibold cursor-pointer"
                >
                  {t('Clear Selection', 'إلغاء التحديد')}
                </button>
              </div>
            </div>
          )}

          {/* Main Table */}
          <div className="overflow-x-auto rounded-xl border border-[#D2E3F0] dark:border-zinc-800">
            <table className="w-full text-start border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#D2E3F0] dark:border-zinc-800 bg-[#F0F6FA] dark:bg-zinc-900/70 text-[#173B63] dark:text-zinc-300 font-bold">
                  <th className="px-3 py-3 text-center w-10">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAllFiltered}
                      title={t('Select all visible rows', 'تحديد جميع الصفوف الظاهرة')}
                      className="w-4 h-4 accent-[#0F766E] cursor-pointer"
                    />
                  </th>
                  <th className="px-3.5 py-3 text-start">
                    <button
                      type="button"
                      onClick={() => handleSortToggle('classificationCode')}
                      className="inline-flex items-center gap-1.5 font-bold hover:text-[#0F766E] dark:hover:text-teal-300 cursor-pointer"
                    >
                      <span>{t('Code', 'الرمز')}</span>
                      {renderSortIcon('classificationCode')}
                    </button>
                  </th>
                  <th className="px-3.5 py-3 text-start">
                    <button
                      type="button"
                      onClick={() => handleSortToggle('title')}
                      className="inline-flex items-center gap-1.5 font-bold hover:text-[#0F766E] dark:hover:text-teal-300 cursor-pointer"
                    >
                      <span>{t('Title & Type', 'العنوان والنوع')}</span>
                      {renderSortIcon('title')}
                    </button>
                  </th>
                  <th className="px-3.5 py-3 text-start">
                    <button
                      type="button"
                      onClick={() => handleSortToggle('company')}
                      className="inline-flex items-center gap-1.5 font-bold hover:text-[#0F766E] dark:hover:text-teal-300 cursor-pointer"
                    >
                      <span>{t('Company', 'الشركة')}</span>
                      {renderSortIcon('company')}
                    </button>
                  </th>
                  <th className="px-3.5 py-3 text-start">
                    <button
                      type="button"
                      onClick={() => handleSortToggle('availability')}
                      className="inline-flex items-center gap-1.5 font-bold hover:text-[#0F766E] dark:hover:text-teal-300 cursor-pointer"
                    >
                      <span>{t('Availability', 'التوفر')}</span>
                      {renderSortIcon('availability')}
                    </button>
                  </th>
                  <th className="px-3.5 py-3 text-start">
                    <button
                      type="button"
                      onClick={() => handleSortToggle('version')}
                      className="inline-flex items-center gap-1.5 font-bold hover:text-[#0F766E] dark:hover:text-teal-300 cursor-pointer"
                    >
                      <span>{t('Version / Rev', 'الإصدار / المراجعة')}</span>
                      {renderSortIcon('version')}
                    </button>
                  </th>
                  <th className="px-3.5 py-3 text-start">
                    <button
                      type="button"
                      onClick={() => handleSortToggle('validUntil')}
                      className="inline-flex items-center gap-1.5 font-bold hover:text-[#0F766E] dark:hover:text-teal-300 cursor-pointer"
                    >
                      <span>{t('Valid Till', 'صالح حتى')}</span>
                      {renderSortIcon('validUntil')}
                    </button>
                  </th>
                  <th className="px-3.5 py-3 text-start">
                    <button
                      type="button"
                      onClick={() => handleSortToggle('validity')}
                      className="inline-flex items-center gap-1.5 font-bold hover:text-[#0F766E] dark:hover:text-teal-300 cursor-pointer"
                    >
                      <span>{t('Validity', 'الصلاحية')}</span>
                      {renderSortIcon('validity')}
                    </button>
                  </th>
                  <th className="px-3.5 py-3 text-center">{t('Actions', 'الإجراءات')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D2E3F0] dark:divide-zinc-800/70">
                {filteredActive.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-[#475569] dark:text-zinc-500">
                      {t('No documents found.', 'لا توجد وثائق.')}
                    </td>
                  </tr>
                ) : (
                  filteredActive.map((doc) => {
                    const isChecked = selectedIds.has(doc.id);
                    return (
                      <tr
                        key={doc.id}
                        onDoubleClick={() => {
                          setDoubleClickInitialEditing(false);
                          setDoubleClickDoc(doc);
                        }}
                        title={t(
                          'Double-click to view full data, history & edit',
                          'انقر مرتين لعرض البيانات الكاملة والسجل والتعديل'
                        )}
                        className={clsx(
                          'transition-colors cursor-pointer select-none',
                          isChecked
                            ? 'bg-teal-500/10'
                            : 'hover:bg-[#F0FDFA] dark:hover:bg-zinc-800/35'
                        )}
                      >
                        <td
                          className="px-3 py-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                          onDoubleClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleRowSelect(doc.id)}
                            className="w-4 h-4 accent-[#0F766E] cursor-pointer"
                          />
                        </td>
                        <td className="px-3.5 py-3 font-mono font-bold text-[#0F766E] dark:text-teal-300 whitespace-nowrap">
                          {doc.classificationCode}
                        </td>
                        <td className="px-3.5 py-3 max-w-[260px]">
                          <div className="font-bold text-[#173B63] dark:text-white truncate">
                            {getDocumentDisplayTitle(doc)}
                          </div>
                          <div className="text-[11px] text-[#475569] dark:text-zinc-400 truncate">
                            {doc.documentType} • {doc.reference || '—'}
                          </div>
                        </td>
                        <td className="px-3.5 py-3 text-[#173B63] dark:text-zinc-200 whitespace-nowrap">
                          {doc.company}
                        </td>
                        <td className="px-3.5 py-3">
                          <EDCSAvailabilityBadge availability={doc.availability} />
                        </td>
                        <td className="px-3.5 py-3 font-mono whitespace-nowrap text-[#173B63] dark:text-zinc-200">
                          <span className="font-bold text-[#0F766E] dark:text-teal-300">
                            {doc.currentVersionLabel}
                          </span>
                          {' / '}
                          <span>
                            {doc.revision !== null && doc.revision !== undefined
                              ? `Rev ${doc.revision}`
                              : 'Rev —'}
                          </span>
                        </td>
                        <td className="px-3.5 py-3 font-mono whitespace-nowrap text-[#173B63] dark:text-zinc-200">
                          {doc.validUntil || '—'}
                        </td>
                        <td className="px-3.5 py-3">
                          <EDCSValidityBadge
                            status={doc.status}
                            daysUntilExpiry={doc.daysUntilExpiry}
                          />
                        </td>
                        <td
                          className="px-3.5 py-3"
                          onDoubleClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewingDoc(doc)}
                              className="p-1.5 rounded-lg bg-[#F0F6FA] dark:bg-zinc-800 hover:bg-[#CCFBF1] dark:hover:bg-zinc-700 text-[#173B63] dark:text-zinc-200 cursor-pointer"
                              title={t('View Details', 'عرض التفاصيل')}
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>

                            {permissions.canEdit && (
                              <button
                                type="button"
                                onClick={() => setEditingDoc(doc)}
                                className="p-1.5 rounded-lg bg-blue-500/15 hover:bg-blue-500 text-blue-700 dark:text-blue-300 hover:text-white border border-blue-500/30 cursor-pointer"
                                title={t('Edit Metadata', 'تعديل البيانات')}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {permissions.canRenew && (
                              <button
                                type="button"
                                onClick={() => {
                                  renewReturnTargetRef.current = 'none';
                                  savedRenewReturnDocRef.current = null;
                                  setRenewingDoc(doc);
                                }}
                                className="p-1.5 rounded-lg bg-teal-500/15 hover:bg-teal-500 text-[#0F766E] dark:text-teal-300 hover:text-white border border-teal-500/30 cursor-pointer"
                                title={t('Renew Document', 'تجديد الوثيقة')}
                              >
                                <RotateCw className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {permissions.canViewArchive && (
                              <button
                                type="button"
                                onClick={() => setTimelineDoc(doc)}
                                className="p-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500 text-indigo-700 dark:text-indigo-300 hover:text-white border border-indigo-500/30 cursor-pointer"
                                title={t('Open Timeline', 'فتح السجل الزمني')}
                              >
                                <History className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {permissions.canSoftDelete && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSoftDeleteTarget(doc);
                                  setSoftDeleteReason('');
                                }}
                                className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500 text-rose-700 dark:text-rose-300 hover:text-white border border-rose-500/30 cursor-pointer"
                                title={t('Move to History', 'حذف إلى المحذوفات')}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* DELETED HISTORY VIEW */
        <div className="rounded-2xl border border-rose-500/30 bg-white dark:bg-[#121820]/90 p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-rose-500/20 pb-3">
            <div>
              <h2 className="text-base font-extrabold text-rose-700 dark:text-rose-300">
                {t('Deleted Documents History', 'هيستوري المحذوفات (الحذف المنطقي)')}
              </h2>
              <p className="text-xs text-[#475569] dark:text-zinc-400">
                {t(
                  'Hidden from Dashboard and Document Archive. Versions, timeline, and attachments remain preserved until Permanent Delete.',
                  'مخفية من اللوحة والجداول العادية مع الاحتفاظ بالإصدارات والسجل والمرفقات. الحذف النهائي متاح بصلاحية مستقلة.'
                )}
              </p>
            </div>
            <div className="relative min-w-[240px]">
              <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('Search History...', 'بحث في المحذوفات...')}
                className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 ps-9 pe-3 py-1.5 text-xs"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#D2E3F0] dark:border-zinc-800">
            <table className="w-full text-start border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#D2E3F0] dark:border-zinc-800 bg-[#F0F6FA] dark:bg-zinc-900/70 text-[#173B63] dark:text-zinc-300 font-bold">
                  <th className="px-3.5 py-3 text-start">{t('Code', 'الرمز')}</th>
                  <th className="px-3.5 py-3 text-start">{t('Document Title', 'اسم الوثيقة')}</th>
                  <th className="px-3.5 py-3 text-start">{t('Company', 'الشركة')}</th>
                  <th className="px-3.5 py-3 text-start">{t('Deleted By', 'حُذفت بواسطة')}</th>
                  <th className="px-3.5 py-3 text-start">{t('Deleted At (Muscat)', 'تاريخ الحذف')}</th>
                  <th className="px-3.5 py-3 text-start">{t('Versions', 'الإصدارات')}</th>
                  <th className="px-3.5 py-3 text-center">{t('Actions', 'الإجراءات')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D2E3F0] dark:divide-zinc-800/70">
                {filteredTrash.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-[#475569] dark:text-zinc-500">
                      {t('History is empty.', 'هيستوري المحذوفات فارغ.')}
                    </td>
                  </tr>
                ) : (
                  filteredTrash.map((doc) => (
                    <tr key={doc.id} className="hover:bg-rose-500/5">
                      <td className="px-3.5 py-3 font-mono font-bold text-[#0F766E] dark:text-teal-300">
                        {doc.classificationCode}
                      </td>
                      <td className="px-3.5 py-3 max-w-[260px]">
                        <div className="font-bold text-[#173B63] dark:text-white truncate">
                          {getDocumentDisplayTitle(doc)}
                        </div>
                        {doc.deleteReason && (
                          <div className="text-[11px] text-rose-600 dark:text-rose-300 truncate">
                            {t('Reason:', 'السبب:')} {doc.deleteReason}
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-3 text-[#173B63] dark:text-zinc-200">
                        {doc.company}
                      </td>
                      <td className="px-3.5 py-3 font-semibold text-[#173B63] dark:text-white">
                        {doc.deletedByName || '—'}
                      </td>
                      <td className="px-3.5 py-3 font-mono text-[#475569] dark:text-zinc-300 whitespace-nowrap">
                        {formatMuscatDateTime(doc.deletedAt)}
                      </td>
                      <td className="px-3.5 py-3 font-mono text-[#173B63] dark:text-zinc-200">
                        {doc.versions?.length || 1}
                      </td>
                      <td className="px-3.5 py-3">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewingDoc(doc)}
                            className="p-1.5 rounded-lg bg-[#F0F6FA] dark:bg-zinc-800 text-[#173B63] dark:text-zinc-200 cursor-pointer"
                            title={t('View Preserved Dossier', 'عرض تفاصيل الوثيقة المحفوظة')}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {permissions.canViewArchive && (
                            <button
                              type="button"
                              onClick={() => setTimelineDoc(doc)}
                              className="p-1.5 rounded-lg bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 cursor-pointer"
                              title={t('View Preserved Timeline', 'عرض السجل الزمني المحفوظ')}
                            >
                              <History className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {permissions.canSoftDelete && (
                            <button
                              type="button"
                              onClick={() => handleRestoreFromTrash(doc)}
                              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 text-emerald-700 dark:text-emerald-300 hover:text-white border border-emerald-500/30 font-bold text-[11px] cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>{t('Restore', 'استعادة')}</span>
                            </button>
                          )}

                          {permissions.canHardDelete && (
                            <button
                              type="button"
                              onClick={() => {
                                setHardDeleteTarget(doc);
                                setHardDeleteConfirmInput('');
                              }}
                              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>{t('Permanent Delete', 'الحذف النهائي')}</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Bulk Soft Delete Modal */}
      {isBulkDeleteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmBulkSoftDelete}
            className="w-full max-w-md rounded-2xl border border-[#BDCEE0] dark:border-zinc-800 bg-white dark:bg-[#121820] p-6 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#173B63] dark:text-white">
                {t('Delete Selected Documents', 'حذف الوثائق المحددة')} ({selectedDocuments.length})
              </h3>
              <button
                type="button"
                onClick={() => setIsBulkDeleteOpen(false)}
                className="text-zinc-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-[#475569] dark:text-zinc-300">
              {t(
                `Move ${selectedDocuments.length} selected document(s) to History? All versions, attachments, and timelines will be preserved.`,
                `هل تريد نقل ${selectedDocuments.length} وثيقة محددة إلى الهيستوري؟ سيتم الاحتفاظ بكافة الإصدارات والمرفقات والسجل الزمني.`
              )}
            </p>
            <div>
              <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                {t('Reason (Optional)', 'سبب الحذف (اختياري)')}
              </label>
              <input
                type="text"
                value={bulkDeleteReason}
                onChange={(e) => setBulkDeleteReason(e.target.value)}
                className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsBulkDeleteOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#BDCEE0] dark:border-zinc-700 font-bold cursor-pointer"
              >
                {t('Cancel', 'إلغاء')}
              </button>
              <button
                type="submit"
                disabled={bulkDeleting}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {bulkDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                <span>{t('Move to History', 'نقل إلى المحذوفات')}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Single Soft Delete Modal */}
      {softDeleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmSoftDelete}
            className="w-full max-w-md rounded-2xl border border-[#BDCEE0] dark:border-zinc-800 bg-white dark:bg-[#121820] p-6 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#173B63] dark:text-white">
                {t('Move Document to History', 'نقل الوثيقة إلى المحذوفات')}
              </h3>
              <button
                type="button"
                onClick={() => setSoftDeleteTarget(null)}
                className="text-zinc-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-[#475569] dark:text-zinc-300">
              {t(
                `Move "${getDocumentDisplayTitle(softDeleteTarget)}" (${softDeleteTarget.classificationCode}) to History? All versions, attachments, and timeline history will be preserved.`,
                `هل تريد نقل "${getDocumentDisplayTitle(softDeleteTarget)}" (${softDeleteTarget.classificationCode}) إلى المحذوفات؟ سيتم الاحتفاظ بكافة الإصدارات والمرفقات والسجل الزمني.`
              )}
            </p>
            <div>
              <label className="block font-bold text-[#173B63] dark:text-zinc-300 mb-1">
                {t('Reason (Optional)', 'سبب الحذف (اختياري)')}
              </label>
              <input
                type="text"
                value={softDeleteReason}
                onChange={(e) => setSoftDeleteReason(e.target.value)}
                placeholder={t('e.g. Superseded or entered by mistake', 'مثال: وثيقة مكررة أو ملغاة')}
                className="w-full rounded-xl border border-[#BDCEE0] dark:border-zinc-700 bg-[#F0F6FA] dark:bg-zinc-900 px-3 py-2"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSoftDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-[#BDCEE0] dark:border-zinc-700 font-bold cursor-pointer"
              >
                {t('Cancel', 'إلغاء')}
              </button>
              <button
                type="submit"
                disabled={softDeleting}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {softDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                <span>{t('Move to History', 'نقل إلى المحذوفات')}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Permanent Delete Modal */}
      {hardDeleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmHardDelete}
            className="w-full max-w-lg rounded-2xl border border-rose-500/50 bg-white dark:bg-[#121820] p-6 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-500/20 text-rose-500 shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-rose-600 dark:text-rose-400">
                  {t('Confirm Permanent Deletion', 'تأكيد الحذف النهائي')}
                </h3>
                <p className="text-[#475569] dark:text-zinc-300 mt-1">
                  {t(
                    `You are about to permanently delete "${expectedHardDeletePhrase}" (${hardDeleteTarget.classificationCode}) along with all ${hardDeleteTarget.versions?.length || 1} version(s) and attachments. This cannot be undone.`,
                    `أنت على وشك الحذف النهائي للوثيقة "${expectedHardDeletePhrase}" (${hardDeleteTarget.classificationCode}) مع جميع إصداراتها ومرفقاتها. لا يمكن التراجع عن هذا الإجراء.`
                  )}
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25">
              <label className="block font-bold text-[#173B63] dark:text-zinc-200 mb-1.5">
                {t(
                  `Type the document name "${expectedHardDeletePhrase}" to confirm:`,
                  `اكتب اسم الوثيقة "${expectedHardDeletePhrase}" للتأكيد:`
                )}
              </label>
              <input
                type="text"
                required
                value={hardDeleteConfirmInput}
                onChange={(e) => setHardDeleteConfirmInput(e.target.value)}
                placeholder={expectedHardDeletePhrase}
                className="w-full rounded-xl border border-rose-500/40 bg-white dark:bg-zinc-900 px-3 py-2 font-semibold text-[#173B63] dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setHardDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-[#BDCEE0] dark:border-zinc-700 font-bold cursor-pointer"
              >
                {t('Cancel', 'إلغاء')}
              </button>
              <button
                type="submit"
                disabled={
                  hardDeleting ||
                  (hardDeleteConfirmInput.trim() !== expectedHardDeletePhrase &&
                    hardDeleteConfirmInput.trim() !== hardDeleteTarget.classificationCode.trim())
                }
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer disabled:opacity-40"
              >
                {hardDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                <span>{t('Permanently Delete', 'تأكيد الحذف النهائي')}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Double-Click Full Detail + History + Inline Edit/Delete Modal */}
      <EDCSRowDetailModal
        isOpen={!!doubleClickDoc}
        document={doubleClickDoc}
        initialEditing={doubleClickInitialEditing}
        canEdit={permissions.canEdit}
        canRenew={permissions.canRenew}
        canSoftDelete={permissions.canSoftDelete}
        onClose={() => {
          setDoubleClickDoc(null);
          setDoubleClickInitialEditing(false);
        }}
        onUpdated={(updated) => {
          handleUpdatedOrRenewed(updated);
          setDoubleClickDoc(updated);
        }}
        onRequestRenew={(doc, wasEditing) => {
          renewReturnTargetRef.current = wasEditing ? 'rowDetailEdit' : 'rowDetail';
          savedRenewReturnDocRef.current = doc;
          setDoubleClickDoc(null);
          setDoubleClickInitialEditing(false);
          setRenewingDoc(doc);
        }}
        onRequestDelete={(doc) => {
          setSoftDeleteTarget(doc);
          setSoftDeleteReason('');
        }}
      />

      {/* Bulk Edit Modal */}
      <EDCSBulkEditModal
        isOpen={isBulkEditOpen}
        selectedDocs={selectedDocuments}
        onClose={() => setIsBulkEditOpen(false)}
        onSuccess={handleBulkUpdated}
      />

      {/* Existing Outside Row Action Modals */}
      <EDCSViewDocumentModal
        isOpen={!!viewingDoc}
        document={viewingDoc}
        onClose={() => setViewingDoc(null)}
        onOpenTimeline={permissions.canViewArchive ? (d) => setTimelineDoc(d) : undefined}
      />

      <EDCSEditDocumentModal
        isOpen={!!editingDoc}
        document={editingDoc}
        canRenew={permissions.canRenew}
        onClose={() => setEditingDoc(null)}
        onSuccess={handleUpdatedOrRenewed}
        onRequestRenew={(doc) => {
          renewReturnTargetRef.current = 'editModal';
          savedRenewReturnDocRef.current = doc;
          setEditingDoc(null);
          setRenewingDoc(doc);
        }}
      />

      <EDCSRenewDocumentModal
        isOpen={!!renewingDoc}
        document={renewingDoc}
        onClose={() => {
          setRenewingDoc(null);
          const returnTo = renewReturnTargetRef.current;
          const returnDoc = savedRenewReturnDocRef.current;
          renewReturnTargetRef.current = 'none';
          savedRenewReturnDocRef.current = null;
          if (returnDoc) {
            if (returnTo === 'rowDetail' || returnTo === 'rowDetailEdit') {
              setDoubleClickInitialEditing(returnTo === 'rowDetailEdit');
              setDoubleClickDoc(returnDoc);
            } else if (returnTo === 'editModal') {
              setEditingDoc(returnDoc);
            }
          }
        }}
        onSuccess={(updated) => {
          renewReturnTargetRef.current = 'none';
          savedRenewReturnDocRef.current = null;
          handleUpdatedOrRenewed(updated);
        }}
      />

      <EDCSTimelineModal
        isOpen={!!timelineDoc}
        document={timelineDoc}
        onClose={() => setTimelineDoc(null)}
      />
    </div>
  );
}
