'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  Building2, 
  Users, 
  Calendar, 
  Clock, 
  Search, 
  Filter, 
  Download, 
  Printer, 
  Plus, 
  Eye, 
  Edit3, 
  Trash2, 
  QrCode, 
  FileSpreadsheet, 
  ArrowUpDown,
  CheckCircle2,
  X,
  ExternalLink,
  ChevronDown,
  Globe2,
  Upload,
  RefreshCw,
  PhoneCall,
  UserPlus,
  LayoutList,
  LayoutGrid,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  User
} from 'lucide-react';
import { VisitRecord, OrganizationGroup, VisitorItem, extractOrganizationGroups } from '@/lib/visitorTypes';
import { 
  updateTimeOut, 
  removeVisit, 
  updateVisitDetails, 
  fetchVisitsList,
  removeMultipleVisits,
  updateMultipleTimeOut
} from '@/app/visitor/actions/visitorActions';
import { exportVisitsListToExcel, exportDetailedVisitorsToExcel, printVisitsReport } from '@/lib/visitorExporter';
import { useLanguage } from '@/components/layout/LanguageProvider';
import { TimePicker12 } from './TimePicker12';
import UpcomingVisitTicker from './UpcomingVisitTicker';

interface VisitorDashboardViewProps {
  initialVisits: VisitRecord[];
  initialYears: number[];
  initialSelectedYear: number;
  mode?: 'dashboard' | 'manage';
}

type VisitorKpiMetricKey = 'totalVisits' | 'totalVisitors' | 'totalOrganizations' | 'averageVisitors';

const VISITOR_KPI_THEME: Record<
  VisitorKpiMetricKey,
  {
    tone: string;
    cardClass: string;
    iconBoxClass: string;
  }
> = {
  totalVisits: {
    tone: 'Mint',
    cardClass: 'bg-[#CCFBF1] border-[#BDCEE0] dark:bg-gradient-to-br dark:from-zinc-900/80 dark:to-zinc-800/60 dark:border-zinc-800',
    iconBoxClass: 'bg-[#08776E] text-white',
  },
  totalVisitors: {
    tone: 'Aqua',
    cardClass: 'bg-[#E0EEF8] border-[#BDCEE0] dark:bg-gradient-to-br dark:from-zinc-900/80 dark:to-zinc-800/60 dark:border-zinc-800',
    iconBoxClass: 'bg-[#007A80] text-white',
  },
  totalOrganizations: {
    tone: 'Powder',
    cardClass: 'bg-[#F0F6FA] border-[#BDCEE0] dark:bg-gradient-to-br dark:from-zinc-900/80 dark:to-zinc-800/60 dark:border-zinc-800',
    iconBoxClass: 'bg-[#173B63] text-white',
  },
  averageVisitors: {
    tone: 'Pastel Teal',
    cardClass: 'bg-[#F0FDFA] border-[#BDCEE0] dark:bg-gradient-to-br dark:from-zinc-900/80 dark:to-zinc-800/60 dark:border-zinc-800',
    iconBoxClass: 'bg-[#0F766E] text-white',
  },
};

export default function VisitorDashboardView({
  initialVisits,
  initialYears,
  initialSelectedYear,
  mode = 'dashboard',
}: VisitorDashboardViewProps) {
  const isManageMode = mode === 'manage';
  const { t, lang } = useLanguage();
  const isAr = lang === 'ar';
  const router = useRouter();
  const [visits, setVisits] = useState<VisitRecord[]>(initialVisits);
  const [selectedYear, setSelectedYear] = useState<number>(initialSelectedYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(0); // 0 = all
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSource, setSelectedSource] = useState<string>('all');
  const [selectedCountry, setSelectedCountry] = useState<string>('all');
  const [selectedCoordination, setSelectedCoordination] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  // View presentation & pagination states
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [pageSize, setPageSize] = useState<number>(15);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Multi-selection & Bulk Actions state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [bulkDeleteModalOpen, setBulkDeleteModalOpen] = useState(false);
  const [bulkTimeOutModalOpen, setBulkTimeOutModalOpen] = useState(false);
  const [bulkTimeOutValue, setBulkTimeOutValue] = useState('');

  // Reset page and selection when any filter changes
  useEffect(() => {
    setCurrentPage(1);
    setSelectedIds(new Set());
  }, [searchTerm, selectedCoordination, selectedSource, selectedCountry, selectedMonth, selectedYear, dateFrom, dateTo]);

  useEffect(() => {
    setVisits(initialVisits);
  }, [initialVisits]);

  const handleRefreshData = async () => {
    setIsRefreshing(true);
    try {
      const fresh = await fetchVisitsList();
      if (fresh) {
        setVisits(fresh);
      }
      router.refresh();
      setSuccessToast(t('Data refreshed from database successfully', 'تم تحديث البيانات من قاعدة البيانات بنجاح'));
      setTimeout(() => setSuccessToast(null), 3000);
    } catch (e: any) {
      setErrorToast(t('Failed to refresh data', 'تعذر تحديث البيانات'));
      setTimeout(() => setErrorToast(null), 3000);
    } finally {
      setIsRefreshing(false);
    }
  };

  // Modals state
  const [selectedVisitModal, setSelectedVisitModal] = useState<VisitRecord | null>(null);
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [editForm, setEditForm] = useState<VisitRecord | null>(null);
  const [editCustomCoordination, setEditCustomCoordination] = useState<string>('');
  const [timeOutModal, setTimeOutModal] = useState<{ isOpen: boolean; visitId: string; time: string }>({
    isOpen: false,
    visitId: '',
    time: ''
  });
  const [deleteConfirm, setDeleteConfirm] = useState<{ isOpen: boolean; visitId: string; visitNumber: string }>({
    isOpen: false,
    visitId: '',
    visitNumber: ''
  });
  const [isAddChoiceModalOpen, setIsAddChoiceModalOpen] = useState<boolean>(false);

  const [isUpdating, setIsUpdating] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);

  // Available countries from data
  const availableCountries = useMemo(() => {
    const s = new Set<string>();
    visits.forEach(v => { if (v.country) s.add(v.country); });
    return Array.from(s).sort();
  }, [visits]);

  // Sister company helper
  const sisterCompaniesList = ['Ectron', 'NEC', 'AAMU', 'Tadoom', 'TadoomX', 'Other'];

  const renderCoordinationBadge = (coordRaw?: string) => {
    const coord = (coordRaw || 'Ectron').trim();
    const cLower = coord.toLowerCase();

    if (cLower === 'ectron') {
      return (
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs sm:text-sm font-extrabold bg-teal-50 text-[#0F766E] border border-teal-200 dark:bg-teal-950/40 dark:text-teal-400 dark:border-teal-800">
          {t('Ectron', 'إلكترون (Ectron)')}
        </span>
      );
    }
    if (cLower === 'nec') {
      return (
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs sm:text-sm font-extrabold bg-[#F0F6FA] text-[#173B63] border border-[#BDCEE0] dark:bg-[#173B63]/30 dark:text-[#2DD4BF] dark:border-[#14B8A6]/30">
          NEC
        </span>
      );
    }
    if (cLower === 'aamu') {
      return (
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs sm:text-sm font-extrabold bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800">
          AAMU
        </span>
      );
    }
    if (cLower === 'tadoom') {
      return (
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs sm:text-sm font-extrabold bg-cyan-50 text-cyan-700 border border-cyan-200 dark:bg-cyan-950/40 dark:text-cyan-300 dark:border-cyan-800">
          {t('Tadoom', 'تدوم (Tadoom)')}
        </span>
      );
    }
    if (cLower === 'tadoomx') {
      return (
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs sm:text-sm font-extrabold bg-[#F0FDFA] text-[#0F766E] border border-[#14B8A6]/40 dark:bg-[#0F766E]/25 dark:text-[#2DD4BF] dark:border-[#14B8A6]/30">
          {t('TadoomX', 'تدوم إكس (TadoomX)')}
        </span>
      );
    }

    return (
      <span className="inline-flex items-center px-3 py-1 rounded-full text-xs sm:text-sm font-extrabold bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800" title={coord}>
        {coord}
      </span>
    );
  };

  // Filtered Visits
  const filteredVisits = useMemo(() => {
    return visits.filter(v => {
      // Year filter (0 = all years)
      if (selectedYear && selectedYear > 0) {
        const y = parseInt(v.visit_date.substring(0, 4), 10);
        if (y !== selectedYear) return false;
      }

      // Month filter
      if (selectedMonth > 0) {
        const parts = v.visit_date.split('-');
        if (parseInt(parts[1], 10) !== selectedMonth) return false;
      }

      // Source filter
      if (selectedSource !== 'all' && v.registration_source !== selectedSource) {
        return false;
      }

      // Country filter
      if (selectedCountry !== 'all' && (v.country || '').toLowerCase() !== selectedCountry.toLowerCase()) {
        return false;
      }

      // Coordination filter
      if (selectedCoordination !== 'all') {
        const coord = (v.coordination_by || 'Ectron').toLowerCase();
        if (selectedCoordination === 'Other') {
          const known = ['ectron', 'nec', 'aamu', 'tadoom', 'tadoomx'];
          if (known.includes(coord)) return false;
        } else {
          if (coord !== selectedCoordination.toLowerCase()) return false;
        }
      }

      // Date range filter
      if (dateFrom && v.visit_date < dateFrom) return false;
      if (dateTo && v.visit_date > dateTo) return false;

      // Text Search
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase().trim();
        const matchNumber = v.visit_number.toLowerCase().includes(q);
        const matchOrgEn = (v.organization_en || '').toLowerCase().includes(q);
        const matchOrgAr = (v.organization_ar || '').includes(q);
        const matchReason = (v.visit_reason || '').toLowerCase().includes(q);
        const matchCoord = (v.coordination_by || '').toLowerCase().includes(q);
        const matchVisitor = (v.visitors || []).some(
          vis => (vis.full_name_en || '').toLowerCase().includes(q) ||
                 (vis.full_name_ar || '').includes(q) ||
                 (vis.phone_number || '').includes(q)
        );
        return matchNumber || matchOrgEn || matchOrgAr || matchReason || matchCoord || matchVisitor;
      }

      return true;
    });
  }, [visits, selectedYear, selectedMonth, selectedSource, selectedCountry, selectedCoordination, dateFrom, dateTo, searchTerm]);

  // Pagination Calculations
  const totalItems = filteredVisits.length;
  const effectivePageSize = pageSize === -1 ? (totalItems || 1) : pageSize;
  const totalPages = Math.max(1, Math.ceil(totalItems / effectivePageSize));
  const validCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedVisits = useMemo(() => {
    if (pageSize === -1) return filteredVisits;
    const startIndex = (validCurrentPage - 1) * pageSize;
    return filteredVisits.slice(startIndex, startIndex + pageSize);
  }, [filteredVisits, validCurrentPage, pageSize]);

  // Dashboard Stats Calculations for filtered subset
  const stats = useMemo(() => {
    const totalVisits = filteredVisits.length;
    let totalVisitors = 0;
    const orgsSet = new Set<string>();

    filteredVisits.forEach(v => {
      const count = v.visitors && v.visitors.length > 0 ? v.visitors.length : 1;
      totalVisitors += count;

      const orgGroups = extractOrganizationGroups(v);
      if (orgGroups.length > 0) {
        orgGroups.forEach(og => {
          const k = (og.organization_en || og.organization_ar || '').trim().toLowerCase();
          if (k) orgsSet.add(k);
        });
      } else {
        const orgKey = (v.organization_en || v.organization_ar || '').trim().toLowerCase();
        if (orgKey) orgsSet.add(orgKey);
      }
    });

    const totalOrganizations = orgsSet.size;
    const averageVisitors = totalVisits > 0 ? (totalVisitors / totalVisits).toFixed(1) : '0';

    return {
      totalVisits,
      totalVisitors,
      totalOrganizations,
      averageVisitors
    };
  }, [filteredVisits]);

  // Handle Quick Time Out
  const handleOpenTimeOut = (visit: VisitRecord) => {
    const nowTime = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Muscat',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(new Date());

    setTimeOutModal({
      isOpen: true,
      visitId: visit.id,
      time: visit.time_out || nowTime
    });
  };

  const handleSaveTimeOut = async () => {
    if (!timeOutModal.visitId || !timeOutModal.time) return;
    setIsUpdating(true);
    try {
      const res = await updateTimeOut(timeOutModal.visitId, timeOutModal.time);
      if (res.success) {
        setVisits(prev =>
          prev.map(v => (v.id === timeOutModal.visitId ? { ...v, time_out: timeOutModal.time } : v))
        );
        setTimeOutModal({ isOpen: false, visitId: '', time: '' });
      }
    } finally {
      setIsUpdating(false);
    }
  };

  // Handle Delete
  const handleConfirmDelete = async () => {
    if (!deleteConfirm.visitId) return;
    setIsUpdating(true);
    try {
      const res = await removeVisit(deleteConfirm.visitId);
      if (res.success) {
        setVisits(prev =>
          prev.filter(
            v =>
              v.id !== deleteConfirm.visitId &&
              (deleteConfirm.visitNumber ? v.visit_number !== deleteConfirm.visitNumber : true)
          )
        );
        if (
          selectedVisitModal &&
          (selectedVisitModal.id === deleteConfirm.visitId ||
            selectedVisitModal.visit_number === deleteConfirm.visitNumber)
        ) {
          setSelectedVisitModal(null);
          setIsEditMode(false);
        }
        setDeleteConfirm({ isOpen: false, visitId: '', visitNumber: '' });
      } else {
        alert(res.error || t('Failed to delete visit', 'تعذر حذف الزيارة'));
      }
    } catch (err: any) {
      alert(err?.message || t('Error deleting visit', 'حدث خطأ أثناء حذف الزيارة'));
    } finally {
      setIsUpdating(false);
    }
  };

  // Multi-selection helpers
  const currentPageIds = useMemo(() => paginatedVisits.map(v => v.id), [paginatedVisits]);
  const isAllCurrentSelected = currentPageIds.length > 0 && currentPageIds.every(id => selectedIds.has(id));
  const isSomeCurrentSelected = currentPageIds.some(id => selectedIds.has(id));

  const handleToggleSelectAll = () => {
    if (isAllCurrentSelected) {
      setSelectedIds(prev => {
        const next = new Set(prev);
        currentPageIds.forEach(id => next.delete(id));
        return next;
      });
    } else {
      setSelectedIds(prev => {
        const next = new Set(prev);
        currentPageIds.forEach(id => next.add(id));
        return next;
      });
    }
  };

  const handleToggleSelectOne = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleConfirmBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    setIsBulkDeleting(true);
    try {
      const idsArray = Array.from(selectedIds);
      const res = await removeMultipleVisits(idsArray);
      if (res.success) {
        setVisits(prev => prev.filter(v => !selectedIds.has(v.id)));
        setSuccessToast(t(`Successfully deleted ${res.deletedCount} visits`, `تم حذف ${res.deletedCount} زيارة بنجاح`));
        setSelectedIds(new Set());
        setBulkDeleteModalOpen(false);
        setTimeout(() => setSuccessToast(null), 3500);
      } else {
        alert(res.errors?.join('\n') || t('Failed to delete some visits', 'تعذر حذف بعض الزيارات'));
      }
    } catch (err: any) {
      alert(err?.message || t('Error deleting visits', 'حدث خطأ أثناء حذف الزيارات'));
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleBulkExportExcel = async () => {
    const selectedVisits = visits.filter(v => selectedIds.has(v.id));
    if (selectedVisits.length === 0) return;
    await exportVisitsListToExcel(selectedVisits, `ECTRON_Selected_Visits_${selectedVisits.length}.xlsx`);
    setSuccessToast(t(`Exported ${selectedVisits.length} visits to Excel`, `تم تصدير ${selectedVisits.length} زيارة محددة إلى إكسل`));
    setTimeout(() => setSuccessToast(null), 3000);
  };

  const handleOpenBulkTimeOut = () => {
    const nowTime = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Muscat',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(new Date());

    setBulkTimeOutValue(nowTime);
    setBulkTimeOutModalOpen(true);
  };

  const handleConfirmBulkTimeOut = async () => {
    if (selectedIds.size === 0 || !bulkTimeOutValue) return;
    setIsUpdating(true);
    try {
      const idsArray = Array.from(selectedIds);
      const res = await updateMultipleTimeOut(idsArray, bulkTimeOutValue);
      if (res.success) {
        setVisits(prev =>
          prev.map(v => (selectedIds.has(v.id) ? { ...v, time_out: bulkTimeOutValue } : v))
        );
        setSuccessToast(t(`Updated check-out time for ${res.updatedCount} visits`, `تم تسجيل وقت الخروج لـ ${res.updatedCount} زيارة بنجاح`));
        setBulkTimeOutModalOpen(false);
        setSelectedIds(new Set());
        setTimeout(() => setSuccessToast(null), 3000);
      }
    } catch (err: any) {
      alert(err?.message || t('Error updating time out', 'حدث خطأ أثناء تحديث وقت الخروج'));
    } finally {
      setIsUpdating(false);
    }
  };

  // Open unified visit modal in view mode or edit mode
  const handleOpenVisitModal = (visit: VisitRecord, editMode = false) => {
    const v: VisitRecord = JSON.parse(JSON.stringify(visit));
    if (!v.organizations || v.organizations.length === 0) {
      v.organizations = extractOrganizationGroups(v);
    }
    setSelectedVisitModal(v);
    setEditForm(JSON.parse(JSON.stringify(v)));
    setIsEditMode(isManageMode && editMode);
    const coord = v.coordination_by || 'Ectron';
    setEditCustomCoordination(sisterCompaniesList.includes(coord) ? '' : coord);
  };

  // Edit Organization & Visitors Handlers
  const handleAddOrgInEdit = () => {
    if (!editForm) return;
    const currentOrgs: OrganizationGroup[] = editForm.organizations && editForm.organizations.length > 0
      ? [...editForm.organizations]
      : extractOrganizationGroups(editForm);

    currentOrgs.push({
      organization_en: '',
      organization_ar: '',
      visitors: [{ full_name_en: '', full_name_ar: '', phone_number: '' }]
    });
    setEditForm({ ...editForm, organizations: currentOrgs });
  };

  const handleRemoveOrgFromEdit = (oIndex: number) => {
    if (!editForm) return;
    const currentOrgs: OrganizationGroup[] = editForm.organizations && editForm.organizations.length > 0
      ? [...editForm.organizations]
      : extractOrganizationGroups(editForm);

    if (currentOrgs.length <= 1) return;
    const updated = currentOrgs.filter((_, idx) => idx !== oIndex);
    setEditForm({ ...editForm, organizations: updated });
  };

  const handleUpdateOrgInEdit = (oIndex: number, field: 'organization_en' | 'organization_ar', value: string) => {
    if (!editForm) return;
    const currentOrgs: OrganizationGroup[] = editForm.organizations && editForm.organizations.length > 0
      ? [...editForm.organizations]
      : extractOrganizationGroups(editForm);

    currentOrgs[oIndex] = { ...currentOrgs[oIndex], [field]: value };
    setEditForm({ ...editForm, organizations: currentOrgs });
  };

  const handleAddVisitorToOrgInEdit = (oIndex: number) => {
    if (!editForm) return;
    const currentOrgs: OrganizationGroup[] = editForm.organizations && editForm.organizations.length > 0
      ? [...editForm.organizations]
      : extractOrganizationGroups(editForm);

    const org = currentOrgs[oIndex];
    org.visitors = [...(org.visitors || []), { full_name_en: '', full_name_ar: '', phone_number: '' }];
    setEditForm({ ...editForm, organizations: currentOrgs });
  };

  const handleRemoveVisitorFromOrgInEdit = (oIndex: number, vIndex: number) => {
    if (!editForm) return;
    const currentOrgs: OrganizationGroup[] = editForm.organizations && editForm.organizations.length > 0
      ? [...editForm.organizations]
      : extractOrganizationGroups(editForm);

    const org = currentOrgs[oIndex];
    if ((org.visitors || []).length <= 1) return;
    org.visitors = org.visitors.filter((_, idx) => idx !== vIndex);
    setEditForm({ ...editForm, organizations: currentOrgs });
  };

  const handleUpdateVisitorInOrgInEdit = (oIndex: number, vIndex: number, field: keyof VisitorItem, value: string) => {
    if (!editForm) return;
    const currentOrgs: OrganizationGroup[] = editForm.organizations && editForm.organizations.length > 0
      ? [...editForm.organizations]
      : extractOrganizationGroups(editForm);

    const org = currentOrgs[oIndex];
    const newVisitors = [...(org.visitors || [])];
    newVisitors[vIndex] = { ...newVisitors[vIndex], [field]: value };
    org.visitors = newVisitors;
    setEditForm({ ...editForm, organizations: currentOrgs });
  };

  // Handle Edit Save
  const handleSaveModalEdit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!editForm) return;
    setIsUpdating(true);
    setErrorToast(null);
    try {
      const finalCoordination = editForm.coordination_by === 'Other'
        ? (editCustomCoordination.trim() || 'Other')
        : editForm.coordination_by;

      const currentOrgs: OrganizationGroup[] = editForm.organizations && editForm.organizations.length > 0
        ? editForm.organizations
        : extractOrganizationGroups(editForm);

      // Validate and clean organizations
      const validOrgs: OrganizationGroup[] = currentOrgs.map(org => ({
        organization_en: (org.organization_en || '').trim(),
        organization_ar: (org.organization_ar || '').trim(),
        visitors: (org.visitors || []).filter(vis => (vis.full_name_ar || '').trim() || (vis.full_name_en || '').trim())
      })).filter(org => (org.organization_en || org.organization_ar) || org.visitors.length > 0);

      const summaryEn = validOrgs.map(o => o.organization_en).filter(Boolean).join(' / ');
      const summaryAr = validOrgs.map(o => o.organization_ar).filter(Boolean).join(' / ');

      // Flatten visitors
      const flattenedVisitors: VisitorItem[] = [];
      validOrgs.forEach(org => {
        org.visitors.forEach(vis => {
          flattenedVisitors.push({
            ...vis,
            organization_en: org.organization_en,
            organization_ar: org.organization_ar
          });
        });
      });

      const updatedPayload: Partial<VisitRecord> = {
        organization_en: summaryEn || editForm.organization_en,
        organization_ar: summaryAr || editForm.organization_ar,
        country: editForm.country,
        coordination_by: finalCoordination,
        visit_reason: editForm.visit_reason,
        time_in: editForm.time_in,
        time_out: editForm.time_out,
        visit_date: editForm.visit_date,
        notes: editForm.notes,
        organizations: validOrgs.length > 0 ? validOrgs : undefined,
        visitors: flattenedVisitors.length > 0 ? flattenedVisitors : undefined
      };

      const res = await updateVisitDetails(editForm.id, updatedPayload);
      if (res.success) {
        const updatedRecord: VisitRecord = {
          ...editForm,
          coordination_by: finalCoordination,
          organization_en: updatedPayload.organization_en,
          organization_ar: updatedPayload.organization_ar,
          country: updatedPayload.country,
          visit_reason: updatedPayload.visit_reason,
          time_in: updatedPayload.time_in || editForm.time_in,
          time_out: updatedPayload.time_out,
          visit_date: updatedPayload.visit_date || editForm.visit_date,
          notes: updatedPayload.notes,
          organizations: validOrgs.length > 0 ? validOrgs : editForm.organizations,
          visitors: flattenedVisitors.length > 0 ? flattenedVisitors : editForm.visitors
        };
        setVisits(prev =>
          prev.map(v => (v.id === editForm.id ? updatedRecord : v))
        );
        setSelectedVisitModal(updatedRecord);
        setEditForm(JSON.parse(JSON.stringify(updatedRecord)));
        setIsEditMode(false);
        setSuccessToast(t('Visit details updated successfully!', 'تم التعديل بنجاح'));
        setTimeout(() => setSuccessToast(null), 4000);
      } else {
        setErrorToast(res.error || t('Failed to save changes', 'فشل في حفظ التعديلات'));
        setTimeout(() => setErrorToast(null), 5000);
      }
    } catch (err: any) {
      setErrorToast(err?.message || t('Failed to save changes', 'فشل في حفظ التعديلات'));
      setTimeout(() => setErrorToast(null), 5000);
    } finally {
      setIsUpdating(false);
    }
  };

  const months = useMemo(() => [
    { num: 0, name: t('All Year', 'جميع الأشهر (All Year)') },
    { num: 1, name: t('January', 'يناير (January)') },
    { num: 2, name: t('February', 'فبراير (February)') },
    { num: 3, name: t('March', 'مارس (March)') },
    { num: 4, name: t('April', 'أبريل (April)') },
    { num: 5, name: t('May', 'مايو (May)') },
    { num: 6, name: t('June', 'يونيو (June)') },
    { num: 7, name: t('July', 'يوليو (July)') },
    { num: 8, name: t('August', 'أغسطس (August)') },
    { num: 9, name: t('September', 'سبتمبر (September)') },
    { num: 10, name: t('October', 'أكتوبر (October)') },
    { num: 11, name: t('November', 'نوفمبر (November)') },
    { num: 12, name: t('December', 'ديسمبر (December)') }
  ], [t]);

  const kpiCards: Array<{
    key: VisitorKpiMetricKey;
    title: string;
    value: number | string;
    unit: string;
    footerLeft: string;
    footerRight: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      key: 'totalVisits',
      title: t('Total Visits', 'إجمالي الزيارات'),
      value: stats.totalVisits,
      unit: t('Recorded Visits', 'زيارة مسجلة'),
      footerLeft: selectedYear > 0 ? t(`For Year ${selectedYear}`, `لعام ${selectedYear}`) : t('All Recorded Years', 'لكل السنوات المسجلة'),
      footerRight: t('100% Documented', '100% موثقة'),
      icon: Calendar,
    },
    {
      key: 'totalVisitors',
      title: t('Total Visitors', 'إجمالي الزوار'),
      value: stats.totalVisitors,
      unit: t('Persons / Visitors', 'شخص / زائر'),
      footerLeft: t('Delegations & Individuals', 'شامل الوفود والأفراد'),
      footerRight: t('+ Multiple Delegations', '+ وفود متعددة'),
      icon: Users,
    },
    {
      key: 'totalOrganizations',
      title: t('Organizations & Companies', 'المؤسسات والشركات'),
      value: stats.totalOrganizations,
      unit: t('Organizations', 'مؤسسة مستقلة'),
      footerLeft: t('Government & Private', 'جهات حكومية وخاصة'),
      footerRight: t('Diverse Partners', 'تنوع الشركاء'),
      icon: Building2,
    },
    {
      key: 'averageVisitors',
      title: t('Avg Visitors / Visit', 'متوسط الزوار لكل زيارة'),
      value: stats.averageVisitors,
      unit: t('Visitors / Visit', 'زائر / زيارة'),
      footerLeft: t('Average Delegation Size', 'معدل حجم الوفود'),
      footerRight: t('Key Metric', 'مؤشر دقيق'),
      icon: Users,
    },
  ];

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="w-full space-y-6 pb-16">
      
      {/* 1. Header & Quick Actions Banner */}
      <div className="visitor-banner flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-gradient-to-r from-[#07343C] to-[#087C82] dark:bg-none dark:bg-zinc-900/70 p-6 rounded-3xl border border-[#D4E8E7]/20 dark:border-border shadow-sm">
        <div>
          <div className="flex items-center gap-3.5">
            <div className="visitor-banner-icon w-14 h-14 rounded-2xl bg-white/15 border border-white/25 dark:bg-gradient-to-tr dark:from-[#173B63] dark:to-[#0F766E] dark:border-transparent flex items-center justify-center text-white shadow-md shrink-0">
              <Users className="w-7 h-7" />
            </div>
            <div>
              <h1 className="visitor-banner-title text-2xl sm:text-3xl font-extrabold text-white">
                {isManageMode
                  ? t('Manage Visits List', 'إدارة قائمة الزيارات')
                  : t('Visitor Dashboard', 'لوحة تحكم الزوار')}
              </h1>
              <p className="visitor-banner-desc text-sm sm:text-base text-[#E1F5F4] dark:text-zinc-400 font-medium mt-0.5">
                {isManageMode
                  ? t('Manage, edit, export, and record check-outs for all registered visits', 'إدارة ومراجعة وتعديل وتصدير وتسجيل خروج الزيارات والوفود')
                  : t('Monitor and track on-site visits, self-registrations, and delegations', 'متابعة وإحصائيات الزيارات الميدانية وتسجيلات الدخول الذاتية والداخلية')}
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Refresh Data from DB button - available in BOTH Dashboard and Manage List */}
          <button
            type="button"
            onClick={handleRefreshData}
            disabled={isRefreshing}
            title={t('Refresh Data from Database', 'تحديث البيانات من الداتابيس')}
            className="visitor-btn-outline px-4 py-3 rounded-xl bg-transparent dark:bg-zinc-800 text-white dark:text-zinc-200 border border-white dark:border-zinc-700 hover:bg-white/15 dark:hover:bg-zinc-700 text-sm sm:text-base font-bold transition-colors flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
          >
            <RefreshCw className={`w-5 h-5 text-white dark:text-teal-400 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? t('Refreshing...', 'جاري التحديث...') : t('Refresh Data', 'تحديث البيانات')}</span>
          </button>

          {isManageMode ? (
            <>
              <button
                type="button"
                onClick={() => setIsAddChoiceModalOpen(true)}
                className="visitor-btn-primary px-5 py-3 rounded-xl bg-white hover:bg-[#F0FAF9] text-[#07343C] dark:bg-gradient-to-r dark:from-[#173B63] dark:to-[#0F766E] dark:hover:from-[#132f4f] dark:hover:to-[#0c5c56] dark:text-white text-sm sm:text-base font-extrabold shadow-md transition-all flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-5 h-5" />
                <span>{t('Add Visit / Visitor', 'إضافة زيارة / زائر')}</span>
              </button>

              <Link
                href="/visitor/qrcode"
                className="visitor-btn-outline px-4 py-3 rounded-xl bg-white/10 dark:bg-zinc-800 text-white dark:text-[#00a99d] border border-white/60 dark:border-[#14B8A6]/40 hover:bg-white/20 dark:hover:bg-zinc-700 text-sm sm:text-base font-bold transition-colors flex items-center gap-2"
              >
                <QrCode className="w-5 h-5" />
                <span>{t('QR Code', 'رمز الاستجابة QR')}</span>
              </Link>

              <Link
                href="/visitor/import"
                className="visitor-btn-outline px-4 py-3 rounded-xl bg-white/10 dark:bg-zinc-800 text-white dark:text-zinc-300 border border-white/60 dark:border-zinc-700 hover:bg-white/20 dark:hover:bg-zinc-700 text-sm sm:text-base font-bold transition-colors flex items-center gap-2"
              >
                <Upload className="w-5 h-5" />
                <span>{t('Import Excel', 'استيراد إكسل')}</span>
              </Link>

              {/* Export Buttons */}
              <div className="flex items-center gap-2 border-s border-white/30 dark:border-zinc-700 ps-3">
                <button
                  onClick={() => exportDetailedVisitorsToExcel(filteredVisits)}
                  title={t('Download Visitors List', 'تنزيل قائمة الزوار')}
                  className="visitor-btn-outline px-4 py-3 rounded-xl border border-white/60 dark:border-emerald-800 bg-white/10 hover:bg-white/20 dark:bg-emerald-950/40 text-white dark:text-emerald-300 text-sm sm:text-base font-bold flex items-center gap-2 transition-colors shadow-xs cursor-pointer"
                >
                  <FileSpreadsheet className="w-5 h-5 text-white dark:text-emerald-400" />
                  <span>{t('Download Visitors List', 'تنزيل قائمة الزوار')}</span>
                </button>

                <button
                  onClick={() => printVisitsReport()}
                  title={t('Print Visits Report', 'طباعة تقرير الزيارات')}
                  className="visitor-btn-outline p-3 rounded-xl border border-white/60 dark:border-zinc-700 bg-white/10 dark:bg-zinc-800 hover:bg-white/20 dark:hover:bg-zinc-700 text-white dark:text-zinc-200 text-sm font-bold transition-colors cursor-pointer"
                >
                  <Printer className="w-5 h-5 text-white dark:text-zinc-400" />
                </button>
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setIsAddChoiceModalOpen(true)}
              className="visitor-btn-primary px-5 py-3 rounded-xl bg-white hover:bg-[#F0FAF9] text-[#07343C] dark:bg-gradient-to-r dark:from-[#173B63] dark:to-[#0F766E] dark:hover:from-[#132f4f] dark:hover:to-[#0c5c56] dark:text-white text-sm sm:text-base font-extrabold shadow-md transition-all flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-5 h-5" />
              <span>{t('Add Visit / Visitor', 'إضافة زيارة / زائر')}</span>
            </button>
          )}
        </div>
      </div>

      {/* 1.5 Upcoming Visit Marquee / Ticker Banner (Shared Component) */}
      {!isManageMode && (
        <UpcomingVisitTicker
          visits={visits}
          onSelectVisit={(visit) => handleOpenVisitModal(visit, false)}
          onScheduleVisit={() => setIsAddChoiceModalOpen(true)}
        />
      )}

      {/* 2. Year & Month Period Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-zinc-900/60 p-4 sm:p-5 rounded-2xl border border-[#D4E8E7] dark:border-border shadow-sm glass">
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-sm font-bold text-[#14323A] dark:text-zinc-200 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-[#07565B] dark:text-teal-400" />
            {t('Statistical Period:', 'الفترة الإحصائية:')}
          </span>

          {/* Year selector */}
          <div className="flex items-center gap-1.5 bg-[#F7FBFB] dark:bg-zinc-800 p-1.5 rounded-xl border border-[#D4E8E7] dark:border-zinc-700">
            <button
              type="button"
              onClick={() => setSelectedYear(0)}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-all cursor-pointer ${
                selectedYear === 0
                  ? 'visitor-year-active bg-[#07565B] text-white dark:bg-gradient-to-r dark:from-[#173B63] dark:to-[#0F766E] shadow-sm'
                  : 'text-[#426068] dark:text-zinc-400 hover:text-[#14323A] dark:hover:text-white hover:bg-white/80 dark:hover:bg-zinc-700/50'
              }`}
            >
              {t('All Years', 'كل السنوات')}
            </button>
            {initialYears.map(yr => (
              <button
                key={yr}
                type="button"
                onClick={() => setSelectedYear(yr)}
                className={`px-4 py-2 rounded-lg text-sm font-bold transition-all cursor-pointer ${
                  selectedYear === yr
                    ? 'visitor-year-active bg-[#07565B] text-white dark:bg-gradient-to-r dark:from-[#173B63] dark:to-[#0F766E] shadow-sm'
                    : 'text-[#426068] dark:text-zinc-400 hover:text-[#14323A] dark:hover:text-white hover:bg-white/80 dark:hover:bg-zinc-700/50'
                }`}
              >
                {yr}
              </button>
            ))}
          </div>

          {/* Month filter */}
          <select
            value={selectedMonth}
            onChange={e => setSelectedMonth(Number(e.target.value))}
            className="px-4 py-2 rounded-xl border border-[#D4E8E7] dark:border-zinc-700 bg-[#F7FBFB] dark:bg-zinc-800 text-sm font-semibold text-[#14323A] dark:text-foreground focus:outline-none focus:ring-2 focus:ring-[#087C82] focus:border-[#087C82] cursor-pointer"
          >
            {months.map(m => (
              <option key={m.num} value={m.num}>{m.name}</option>
            ))}
          </select>
        </div>

        <div className="text-sm font-medium text-[#426068] dark:text-zinc-300">
          {t('Showing', 'عرض')} <span className="font-extrabold text-[#07565B] dark:text-teal-400 text-base">{filteredVisits.length}</span> {t('of', 'من إجمالي')} <span className="font-bold text-[#14323A] dark:text-white">{visits.length}</span> {t('recorded visits', 'زيارة مسجلة')}
        </div>
      </div>

      {/* 3. Summary Cards (Color-bound by metric ID) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const themeTokens = VISITOR_KPI_THEME[card.key];
          return (
            <div
              key={card.key}
              data-metric={card.key}
              data-tone={themeTokens.tone}
              className={`visitor-kpi-card p-6 rounded-3xl border shadow-sm transition-all hover:scale-[1.01] hover:shadow-md ${themeTokens.cardClass}`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-bold text-[#14323A] dark:text-zinc-300">{card.title}</span>
                <div className={`visitor-kpi-icon w-12 h-12 rounded-2xl flex items-center justify-center shadow-sm ${themeTokens.iconBoxClass}`}>
                  <Icon className="w-6 h-6 text-white" />
                </div>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="visitor-kpi-value text-4xl sm:text-5xl font-black text-[#07565B] dark:text-teal-400">
                  {card.value}
                </span>
                <span className="text-sm text-[#426068] dark:text-zinc-400 font-bold">{card.unit}</span>
              </div>
              <div className="mt-4 text-xs text-[#426068] dark:text-zinc-400 border-t border-[#14323A]/10 dark:border-zinc-700/60 pt-2.5 flex items-center justify-between gap-2 font-medium">
                <span>{card.footerLeft}</span>
                <span className="text-[#07565B] dark:text-teal-400 font-bold shrink-0">{card.footerRight}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* 4. Search and Filter Bar */}
      <div className="bg-white dark:bg-zinc-900/60 p-5 rounded-3xl border border-[#D4E8E7] dark:border-border shadow-sm glass space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-center">
          
          {/* Search Input */}
          <div className="md:col-span-4 relative">
            <Search className="w-5 h-5 text-[#426068] dark:text-slate-400 absolute start-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder={t('Search by visitor name, organization, visit #, coordination agency...', 'بحث باسم الزائر، المؤسسة، رقم الزيارة، جهة التنسيق...')}
              className="w-full h-12 ps-12 pe-4 rounded-2xl border border-[#D4E8E7] dark:border-zinc-700 bg-[#F7FBFB] dark:bg-zinc-800/80 text-[#14323A] dark:text-foreground placeholder:text-[#426068]/75 dark:placeholder:text-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-[#087C82] focus:border-[#087C82]"
            />
          </div>

          {/* Coordination by Sister Company filter */}
          <div className="md:col-span-2">
            <select
              value={selectedCoordination}
              onChange={e => setSelectedCoordination(e.target.value)}
              className="w-full h-12 px-3 rounded-2xl border border-[#D4E8E7] dark:border-zinc-700 bg-[#F7FBFB] dark:bg-zinc-800/80 text-[#14323A] dark:text-foreground text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#087C82] focus:border-[#087C82] cursor-pointer truncate"
            >
              <option value="all">{t('All Coordination Agencies', 'كل جهات التنسيق')}</option>
              <option value="Ectron">Ectron</option>
              <option value="NEC">NEC</option>
              <option value="AAMU">AAMU</option>
              <option value="Tadoom">Tadoom</option>
              <option value="TadoomX">TadoomX</option>
              <option value="Other">{t('Other', 'أخرى')}</option>
            </select>
          </div>

          {/* Source filter */}
          <div className="md:col-span-2">
            <select
              value={selectedSource}
              onChange={e => setSelectedSource(e.target.value)}
              className="w-full h-12 px-3 rounded-2xl border border-[#D4E8E7] dark:border-zinc-700 bg-[#F7FBFB] dark:bg-zinc-800/80 text-[#14323A] dark:text-foreground text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#087C82] focus:border-[#087C82] cursor-pointer truncate"
            >
              <option value="all">{t('All Sources', 'كل المصادر')}</option>
              <option value="public">{t('Public QR', 'ذاتي QR')}</option>
              <option value="internal">{t('Internal', 'داخلي')}</option>
              <option value="import">{t('Imported', 'مستورد')}</option>
            </select>
          </div>

          {/* Country filter */}
          <div className="md:col-span-2">
            <select
              value={selectedCountry}
              onChange={e => setSelectedCountry(e.target.value)}
              className="w-full h-12 px-3 rounded-2xl border border-[#D4E8E7] dark:border-zinc-700 bg-[#F7FBFB] dark:bg-zinc-800/80 text-[#14323A] dark:text-foreground text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#087C82] focus:border-[#087C82] cursor-pointer truncate"
            >
              <option value="all">{t('All Countries', 'كل الدول')}</option>
              {availableCountries.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {/* Clear filters button */}
          <div className="md:col-span-2 flex items-center">
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setSelectedCoordination('all');
                setSelectedSource('all');
                setSelectedCountry('all');
                setSelectedMonth(0);
                setDateFrom('');
                setDateTo('');
              }}
              className="w-full h-12 rounded-2xl border border-[#D4E8E7] dark:border-zinc-700 bg-[#F7FBFB] dark:bg-transparent hover:bg-[#F0FAF9] dark:hover:bg-zinc-800 text-sm font-bold text-[#14323A] dark:text-zinc-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 text-[#07565B] dark:text-zinc-300" />
              <span>{t('Reset', 'إعادة ضبط')}</span>
            </button>
          </div>

        </div>
      </div>

      {/* 5. Visits List Section (Table / Cards) */}
      <div className="bg-white dark:bg-zinc-900/60 rounded-3xl border border-[#D4E8E7] dark:border-border shadow-sm overflow-hidden glass">
        {/* Header Bar with View Toggle & Page Size */}
        <div className="p-4 sm:p-5 border-b border-[#D4E8E7] dark:border-border flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-lg sm:text-xl font-extrabold text-[#14323A] dark:text-white">
              {t('Visits Log', 'سجل الزيارات')}
            </h2>
            <span className="text-xs sm:text-sm px-2.5 py-0.5 rounded-full bg-[#D3EFE4] dark:bg-teal-950/40 text-[#07565B] dark:text-teal-400 font-extrabold border border-[#D4E8E7] dark:border-teal-800">
              {filteredVisits.length} {t('Visits', 'زيارة')}
            </span>
          </div>

          <div className="flex items-center flex-wrap gap-2.5">
            {/* View Mode Toggle */}
            <div className="flex items-center bg-[#F7FBFB] dark:bg-zinc-800/80 p-1 rounded-xl border border-[#D4E8E7] dark:border-zinc-700">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-zinc-700 text-[#07565B] dark:text-teal-400 shadow-xs'
                    : 'text-[#426068] dark:text-zinc-400 hover:text-[#14323A] dark:hover:text-white'
                }`}
                title={t('Table View', 'عرض الجدول')}
              >
                <LayoutList className="w-4 h-4" />
                <span>{t('Table', 'جدول')}</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewMode === 'cards'
                    ? 'bg-white dark:bg-zinc-700 text-[#07565B] dark:text-teal-400 shadow-xs'
                    : 'text-[#426068] dark:text-zinc-400 hover:text-[#14323A] dark:hover:text-white'
                }`}
                title={t('Cards View', 'عرض البطاقات')}
              >
                <LayoutGrid className="w-4 h-4" />
                <span>{t('Cards', 'بطاقات')}</span>
              </button>
            </div>

            {/* Rows Per Page */}
            <div className="flex items-center gap-1.5 text-xs text-[#426068] dark:text-zinc-400">
              <span>{t('Show', 'عرض')}:</span>
              <select
                value={pageSize}
                onChange={e => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="px-2.5 py-1.5 rounded-xl border border-[#D4E8E7] dark:border-zinc-700 bg-[#F7FBFB] dark:bg-zinc-800 text-[#14323A] dark:text-foreground text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#087C82] focus:border-[#087C82] cursor-pointer"
              >
                <option value={10}>10</option>
                <option value={15}>15</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={-1}>{t('All', 'الكل')}</option>
              </select>
            </div>
          </div>
        </div>

        {/* Presentation: Table View or Cards View */}
        {viewMode === 'table' ? (
          <div className="overflow-x-auto overflow-y-auto max-h-[68vh] relative bg-white dark:bg-transparent">
            <table className="w-full text-start text-xs sm:text-sm border-collapse">
              <thead className="sticky top-0 z-10 bg-[#DCECEF] dark:bg-zinc-800/95 backdrop-blur-md border-b border-[#D4E8E7] dark:border-border text-[#14323A] dark:text-zinc-200 font-bold">
                <tr>
                  {isManageMode && (
                    <th className="py-3 px-3 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={isAllCurrentSelected}
                        ref={input => {
                          if (input) input.indeterminate = isSomeCurrentSelected && !isAllCurrentSelected;
                        }}
                        onChange={handleToggleSelectAll}
                        className="w-4 h-4 rounded text-[#087C82] focus:ring-[#087C82] border-[#D4E8E7] dark:border-zinc-700 cursor-pointer"
                        title={t('Select All on this page', 'تحديد الكل في هذه الصفحة')}
                      />
                    </th>
                  )}
                  <th className="py-3 px-3 whitespace-nowrap">{t('Visit #', 'رقم الزيارة')}</th>
                  <th className="py-3 px-3 whitespace-nowrap">{t('Date', 'التاريخ')}</th>
                  <th className="py-3 px-3 min-w-[160px]">{t('Organization / Company', 'المؤسسة / الشركة')}</th>
                  <th className="py-3 px-3 min-w-[150px]">{t('Visitors', 'الزوار')}</th>
                  <th className="py-3 px-3 whitespace-nowrap">{t('Country', 'الدولة')}</th>
                  <th className="py-3 px-3 whitespace-nowrap">{t('Coordination by', 'عن طريق')}</th>
                  <th className="py-3 px-3 min-w-[140px]">{t('Visit Reason', 'سبب الزيارة')}</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">{t('Source', 'المصدر')}</th>
                  {isManageMode && (
                    <th className="py-3 px-3 text-center whitespace-nowrap">{t('Actions', 'الإجراءات')}</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D4E8E7] dark:divide-border">
                {paginatedVisits.length === 0 ? (
                  <tr>
                    <td colSpan={isManageMode ? 10 : 8} className="py-14 text-center text-[#426068] dark:text-zinc-500 text-base">
                      {t('No visits found matching the current search criteria', 'لا توجد زيارات مطابقة لمعايير البحث الحالية')}
                    </td>
                  </tr>
                ) : (
                  paginatedVisits.map((visit) => {
                    const orgGroups = extractOrganizationGroups(visit);
                    const visitorsList = visit.visitors || [];
                    const visitorNames = visitorsList
                      .map(v => v.full_name_ar || v.full_name_en)
                      .filter(Boolean);
                    const visitorNamesStr = visitorNames.join('، ');
                    const isSelected = selectedIds.has(visit.id);

                    return (
                      <tr
                        key={visit.id}
                        onDoubleClick={() => handleOpenVisitModal(visit, false)}
                        className={`transition-colors group cursor-pointer select-none ${
                          isSelected
                            ? 'visitor-row-selected bg-[#D3EFE4]/55 dark:bg-teal-950/30'
                            : 'bg-white dark:bg-transparent hover:bg-[#F0FAF9] dark:hover:bg-zinc-800/60'
                        }`}
                        title={t('Double-click to view full details', 'انقر نقراً مزدوجاً لعرض التفاصيل الكاملة')}
                      >
                        {/* Checkbox (Only in Manage Mode) */}
                        {isManageMode && (
                          <td className="py-3.5 px-3 w-10 text-center" onClick={e => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleSelectOne(visit.id)}
                              className="w-4 h-4 rounded text-[#087C82] focus:ring-[#087C82] border-[#D4E8E7] dark:border-zinc-700 cursor-pointer"
                            />
                          </td>
                        )}

                        {/* Visit Number */}
                        <td className="py-3.5 px-3 font-mono font-extrabold text-xs sm:text-sm text-[#07565B] dark:text-teal-400 whitespace-nowrap">
                          <div 
                            className="flex items-center gap-1.5 cursor-pointer hover:underline"
                            onClick={() => handleOpenVisitModal(visit, false)}
                            title={t('Click to view full details', 'انقر لعرض التفاصيل الكاملة')}
                          >
                            <span>{visit.visit_number}</span>
                            {orgGroups.length > 1 && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#F0F6FA] text-[#173B63] dark:bg-[#173B63]/30 dark:text-[#2DD4BF] font-extrabold border border-[#BDCEE0] dark:border-[#14B8A6]/30" title={t('Joint Delegation', 'وفد مشترك')}>
                                {orgGroups.length}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Date (Clean - time is hidden from list and visible in details) */}
                        <td className="py-3.5 px-3 font-bold text-[#173B63] dark:text-zinc-100 whitespace-nowrap text-xs sm:text-sm">
                          {visit.visit_date}
                        </td>

                        {/* Organization */}
                        <td className="py-3.5 px-3 min-w-[160px] max-w-[240px]">
                          <div>
                            <div className="font-extrabold text-[#173B63] dark:text-white text-xs sm:text-sm truncate" title={visit.organization_ar || visit.organization_en || '—'}>
                              {visit.organization_ar || visit.organization_en || '—'}
                            </div>
                            {orgGroups.length > 1 ? (
                              <div className="text-[10px] text-[#0F766E] dark:text-[#2DD4BF] font-bold mt-0.5">
                                ({orgGroups.length} {t('orgs', 'مؤسسات مشتركة')})
                              </div>
                            ) : (
                              visit.organization_ar && visit.organization_en && (
                                <div className="text-[11px] text-[#475569] dark:text-slate-400 truncate mt-0.5">{visit.organization_en}</div>
                              )
                            )}
                          </div>
                        </td>

                        {/* Visitors (Names only - without count) */}
                        <td className="py-3.5 px-3 min-w-[150px] max-w-[220px]">
                          <div className="text-xs text-[#173B63] dark:text-zinc-200 font-medium truncate" title={visitorNamesStr || '—'}>
                            {visitorNamesStr || '—'}
                          </div>
                        </td>

                        {/* Country */}
                        <td className="py-3.5 px-3 text-[#475569] dark:text-zinc-300 font-medium whitespace-nowrap text-xs sm:text-sm">
                          {visit.country || 'Oman'}
                        </td>

                        {/* Coordination By */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          {renderCoordinationBadge(visit.coordination_by)}
                        </td>

                        {/* Reason */}
                        <td className="py-3.5 px-3 max-w-[150px] truncate text-[#475569] dark:text-zinc-300 font-medium text-xs sm:text-sm" title={visit.visit_reason || '—'}>
                          {visit.visit_reason || '—'}
                        </td>

                        {/* Source */}
                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                            visit.registration_source === 'public'
                              ? 'bg-[#F0FDFA] text-[#0F766E] border border-[#14B8A6]/40 dark:bg-[#0F766E]/25 dark:text-[#2DD4BF] dark:border-[#14B8A6]/30'
                              : visit.registration_source === 'internal'
                              ? 'bg-[#F0F6FA] text-[#173B63] border border-[#BDCEE0] dark:bg-[#173B63]/30 dark:text-[#2DD4BF] dark:border-[#14B8A6]/30'
                              : 'bg-slate-100 text-slate-700 border border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700'
                          }`}>
                            {visit.registration_source === 'public'
                              ? t('Public (QR)', 'ذاتي QR')
                              : visit.registration_source === 'internal'
                              ? t('Internal', 'داخلي')
                              : t('Imported', 'إكسل')}
                          </span>
                        </td>

                        {/* Actions (Only in Manage Mode) */}
                        {isManageMode && (
                          <td className="py-3.5 px-3 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1" onClick={e => e.stopPropagation()}>
                              {/* View Details */}
                              <button
                                type="button"
                                onClick={() => handleOpenVisitModal(visit, false)}
                                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-600 dark:text-zinc-300 hover:text-[#0F766E] transition-colors cursor-pointer"
                                title={t('View Full Details', 'عرض التفاصيل الكاملة')}
                              >
                                <Eye className="w-4 h-4" />
                              </button>

                              {/* Edit Visit */}
                              <button
                                type="button"
                                onClick={() => handleOpenVisitModal(visit, true)}
                                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-600 dark:text-zinc-300 hover:text-[#0F766E] dark:hover:text-[#2DD4BF] transition-colors cursor-pointer"
                                title={t('Edit Visit', 'تعديل الزيارة')}
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>

                              {/* Quick Time Out */}
                              <button
                                type="button"
                                onClick={() => handleOpenTimeOut(visit)}
                                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-600 dark:text-zinc-300 hover:text-amber-600 transition-colors cursor-pointer"
                                title={t('Record/Update Time Out', 'تسجيل/تحديث وقت الخروج')}
                              >
                                <Clock className="w-4 h-4" />
                              </button>

                              {/* Delete Visit */}
                              <button
                                type="button"
                                onClick={() => setDeleteConfirm({ isOpen: true, visitId: visit.id, visitNumber: visit.visit_number })}
                                className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                                title={t('Delete Visit', 'حذف الزيارة')}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* Cards Grid View */
          paginatedVisits.length === 0 ? (
            <div className="py-14 text-center text-slate-400 dark:text-zinc-500 text-base">
              {t('No visits found matching the current search criteria', 'لا توجد زيارات مطابقة لمعايير البحث الحالية')}
            </div>
          ) : (
            <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {paginatedVisits.map((visit) => {
                const orgGroups = extractOrganizationGroups(visit);
                const visitorsList = visit.visitors || [];
                const visitorNames = visitorsList
                  .map(v => v.full_name_ar || v.full_name_en)
                  .filter(Boolean);
                const visitorNamesStr = visitorNames.join('، ');
                const isSelected = selectedIds.has(visit.id);

                return (
                  <div
                    key={visit.id}
                    onDoubleClick={() => handleOpenVisitModal(visit, false)}
                    className={`rounded-2xl border p-4 sm:p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between gap-3 group ${
                      isSelected
                        ? 'border-[#0F766E] bg-[#CCFBF1]/55 dark:bg-teal-950/20 shadow-[#0F766E]/10'
                        : 'border-[#BDCEE0] dark:border-zinc-800 bg-white dark:bg-zinc-900/70 hover:border-[#0F766E]/60 dark:hover:border-teal-600/60'
                    }`}
                  >
                    {/* Top Header with Checkbox */}
                    <div className="flex items-start justify-between gap-2 border-b border-[#BDCEE0] dark:border-border pb-3">
                      <div className="flex items-start gap-2.5">
                        {isManageMode && (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={e => {
                              e.stopPropagation();
                              handleToggleSelectOne(visit.id);
                            }}
                            className="w-4 h-4 mt-1 rounded text-[#0F766E] focus:ring-[#0F766E] border-[#BDCEE0] dark:border-zinc-700 cursor-pointer"
                          />
                        )}
                        <div>
                          <span className="font-mono text-base font-extrabold text-[#0F766E] dark:text-teal-400">
                            {visit.visit_number}
                          </span>
                          <div className="flex items-center gap-1.5 text-xs text-[#475569] dark:text-zinc-400 mt-1">
                            <Calendar className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400 flex-shrink-0" />
                            <span>{visit.visit_date}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1.5">
                        {renderCoordinationBadge(visit.coordination_by)}
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          visit.registration_source === 'public'
                            ? 'bg-[#F0FDFA] text-[#0F766E] border border-[#14B8A6]/40 dark:bg-[#0F766E]/25 dark:text-[#2DD4BF] dark:border-[#14B8A6]/30'
                            : visit.registration_source === 'internal'
                            ? 'bg-[#F0F6FA] text-[#173B63] border border-[#BDCEE0] dark:bg-[#173B63]/30 dark:text-[#2DD4BF] dark:border-[#14B8A6]/30'
                            : 'bg-slate-100 text-slate-700 border border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700'
                        }`}>
                          {visit.registration_source === 'public'
                            ? t('Public QR', 'ذاتي QR')
                            : visit.registration_source === 'internal'
                            ? t('Internal', 'داخلي')
                            : t('Imported', 'إكسل')}
                        </span>
                      </div>
                    </div>

                    {/* Organization & Country */}
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-[#173B63] dark:text-white font-bold text-sm">
                        <Building2 className="w-4 h-4 text-[#475569] dark:text-slate-400 flex-shrink-0" />
                        <span className="truncate">{visit.organization_ar || visit.organization_en || '—'}</span>
                        {orgGroups.length > 1 && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#F0F6FA] text-[#173B63] dark:bg-[#173B63]/30 dark:text-[#2DD4BF] font-extrabold border border-[#BDCEE0] dark:border-[#14B8A6]/30 flex-shrink-0">
                            {orgGroups.length} {t('orgs', 'مؤسسات')}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-[#475569] dark:text-zinc-400 ps-6">
                        <Globe2 className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>{visit.country || 'Oman'}</span>
                      </div>
                    </div>

                    {/* Visitors */}
                    {visitorNames.length > 0 && (
                      <div className="flex items-center gap-1.5 text-xs text-[#173B63] dark:text-zinc-300 font-medium pt-1">
                        <Users className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400 flex-shrink-0" />
                        <span className="truncate" title={visitorNamesStr}>
                          {visitorNamesStr}
                        </span>
                      </div>
                    )}

                    {/* Visit Reason */}
                    {visit.visit_reason && (
                      <div className="text-xs bg-[#F8FAFC] dark:bg-zinc-800/40 p-2.5 rounded-xl border border-[#BDCEE0] dark:border-zinc-800 text-[#475569] dark:text-zinc-300">
                        <span className="font-bold text-[#173B63] dark:text-zinc-200">{t('Reason', 'سبب الزيارة')}: </span>
                        <span>{visit.visit_reason}</span>
                      </div>
                    )}

                    {/* Card Actions Footer */}
                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#BDCEE0] dark:border-border">
                      <button
                        type="button"
                        onClick={() => handleOpenVisitModal(visit, false)}
                        className="flex-1 py-2 px-3 rounded-xl bg-[#CCFBF1] hover:bg-[#E0EEF8] dark:bg-teal-950/40 dark:hover:bg-teal-900/40 text-[#0F766E] dark:text-teal-300 text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{t('View Details', 'عرض التفاصيل')}</span>
                      </button>

                      {isManageMode && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenVisitModal(visit, true)}
                            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:text-[#0F766E] dark:hover:text-[#2DD4BF] transition-colors cursor-pointer"
                            title={t('Edit', 'تعديل')}
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenTimeOut(visit)}
                            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:text-amber-600 transition-colors cursor-pointer"
                            title={t('Check Out', 'تسجيل الخروج')}
                          >
                            <Clock className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirm({ isOpen: true, visitId: visit.id, visitNumber: visit.visit_number })}
                            className="p-2 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/40 text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                            title={t('Delete', 'حذف')}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}

        {/* 5. Pagination Footer */}
        <div className="p-4 sm:p-5 border-t border-[#BDCEE0] dark:border-border flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-[#475569] dark:text-zinc-400 bg-white dark:bg-transparent">
          <div className="flex items-center gap-2">
            <span>
              {t('Showing', 'عرض')}{' '}
              <strong className="text-[#173B63] dark:text-white font-bold">
                {filteredVisits.length === 0 ? 0 : (validCurrentPage - 1) * (pageSize === -1 ? filteredVisits.length : pageSize) + 1}
              </strong>{' '}
              -{' '}
              <strong className="text-[#173B63] dark:text-white font-bold">
                {pageSize === -1 ? filteredVisits.length : Math.min(validCurrentPage * pageSize, filteredVisits.length)}
              </strong>{' '}
              {t('of', 'من أصل')}{' '}
              <strong className="text-[#0F766E] dark:text-teal-400 font-extrabold">{filteredVisits.length}</strong>{' '}
              {t('visits', 'زيارة')}
            </span>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              {/* First Page */}
              <button
                type="button"
                disabled={validCurrentPage === 1}
                onClick={() => setCurrentPage(1)}
                className="p-2 rounded-xl border border-[#BDCEE0] dark:border-zinc-700 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-[#F0FDFA] dark:hover:bg-zinc-800 text-[#173B63] dark:text-zinc-200 transition-colors cursor-pointer"
                title={t('First Page', 'الصفحة الأولى')}
              >
                {isAr ? <ChevronsRight className="w-4 h-4" /> : <ChevronsLeft className="w-4 h-4" />}
              </button>

              {/* Prev Page */}
              <button
                type="button"
                disabled={validCurrentPage === 1}
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                className="p-2 rounded-xl border border-[#BDCEE0] dark:border-zinc-700 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-[#F0FDFA] dark:hover:bg-zinc-800 text-[#173B63] dark:text-zinc-200 transition-colors cursor-pointer"
                title={t('Previous Page', 'الصفحة السابقة')}
              >
                {isAr ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </button>

              {/* Current / Total */}
              <div className="flex items-center gap-1 px-3 py-1 rounded-xl bg-[#F8FAFC] dark:bg-zinc-800 border border-[#BDCEE0] dark:border-zinc-700 font-mono text-xs font-bold text-[#173B63] dark:text-white">
                <span>{validCurrentPage}</span>
                <span className="text-[#475569] dark:text-slate-400">/</span>
                <span>{totalPages}</span>
              </div>

              {/* Next Page */}
              <button
                type="button"
                disabled={validCurrentPage === totalPages}
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                className="p-2 rounded-xl border border-[#BDCEE0] dark:border-zinc-700 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-[#F0FDFA] dark:hover:bg-zinc-800 text-[#173B63] dark:text-zinc-200 transition-colors cursor-pointer"
                title={t('Next Page', 'الصفحة التالية')}
              >
                {isAr ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>

              {/* Last Page */}
              <button
                type="button"
                disabled={validCurrentPage === totalPages}
                onClick={() => setCurrentPage(totalPages)}
                className="p-2 rounded-xl border border-[#BDCEE0] dark:border-zinc-700 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-[#F0FDFA] dark:hover:bg-zinc-800 text-[#173B63] dark:text-zinc-200 transition-colors cursor-pointer"
                title={t('Last Page', 'الصفحة الأخيرة')}
              >
                {isAr ? <ChevronsLeft className="w-4 h-4" /> : <ChevronsRight className="w-4 h-4" />}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* MODAL 1: Unified View & Edit Visit Modal */}
      {selectedVisitModal && (() => {
        const detailsOrgGroups = selectedVisitModal.organizations && selectedVisitModal.organizations.length > 0
          ? selectedVisitModal.organizations
          : extractOrganizationGroups(selectedVisitModal);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white dark:bg-zinc-900 rounded-3xl max-w-4xl w-full p-6 sm:p-8 border border-border shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
              
              {/* Header Bar */}
              <div className="flex items-start justify-between gap-4 mb-6 pb-4 border-b border-border">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-[#173B63] to-[#0F766E] flex items-center justify-center text-white shadow-md flex-shrink-0">
                    <Building2 className="w-7 h-7" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-mono font-bold text-[#0F766E] dark:text-teal-400">
                        {selectedVisitModal.visit_number}
                      </span>
                      {detailsOrgGroups.length > 1 && (
                        <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-[#F0F6FA] text-[#173B63] dark:bg-[#173B63]/30 dark:text-[#2DD4BF] border border-[#BDCEE0] dark:border-[#14B8A6]/30">
                          {t('Joint Delegation', 'وفد مشترك')} ({detailsOrgGroups.length} {t('orgs', 'مؤسسات')})
                        </span>
                      )}
                      {isEditMode && (
                        <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                          {t('Edit Mode', 'وضع التعديل')}
                        </span>
                      )}
                    </div>
                    <h3 className="text-xl sm:text-2xl font-extrabold text-[#173B63] dark:text-white mt-1">
                      {isEditMode
                        ? `${t('Edit Visit Details', 'تعديل بيانات الزيارة')} (${selectedVisitModal.visit_number})`
                        : (selectedVisitModal.organization_ar || selectedVisitModal.organization_en || t('Visit Details', 'تفاصيل الزيارة'))
                      }
                    </h3>
                  </div>
                </div>

                {/* Top Corner Action Controls */}
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedVisitModal(null);
                      setIsEditMode(false);
                    }}
                    className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 transition-colors"
                    title={t('Close', 'إغلاق')}
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Success Notification Inside Modal */}
              {successToast && (
                <div className="mb-6 p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 flex items-center justify-between shadow-sm animate-in fade-in slide-in-from-top-2">
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                    <span className="text-sm font-bold">{successToast}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSuccessToast(null)}
                    className="p-1 rounded-lg text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Error Notification Inside Modal */}
              {errorToast && (
                <div className="mb-6 p-4 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 flex items-center justify-between shadow-sm animate-in fade-in slide-in-from-top-2">
                  <div className="flex items-center gap-3">
                    <X className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0" />
                    <span className="text-sm font-bold">{errorToast}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setErrorToast(null)}
                    className="p-1 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* VIEW MODE */}
              {!isEditMode && (
                <div className="space-y-6">
                  {/* General Info Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-5 bg-slate-50 dark:bg-zinc-800/60 p-5 rounded-2xl border border-border text-base">
                    <div>
                      <span className="block text-slate-400 font-semibold mb-1 text-sm">{t('Visit Date', 'تاريخ الزيارة')}</span>
                      <span className="font-bold text-base text-slate-800 dark:text-zinc-100">{selectedVisitModal.visit_date}</span>
                    </div>
                    <div>
                      <span className="block text-slate-400 font-semibold mb-1 text-sm">{t('Time In', 'وقت الدخول')}</span>
                      <span className="font-extrabold text-base text-[#0F766E] dark:text-teal-400 font-mono">{selectedVisitModal.time_in}</span>
                    </div>
                    <div>
                      <span className="block text-slate-400 font-semibold mb-1 text-sm">{t('Time Out', 'وقت الخروج')}</span>
                      <span className="font-bold text-base text-slate-800 dark:text-zinc-100 font-mono">{selectedVisitModal.time_out || t('Not recorded yet', 'لم يسجل بعد')}</span>
                    </div>
                    <div>
                      <span className="block text-slate-400 font-semibold mb-1 text-sm">{t('Country', 'الدولة')}</span>
                      <span className="font-bold text-base text-slate-800 dark:text-zinc-100">{selectedVisitModal.country || 'Oman'}</span>
                    </div>
                    <div>
                      <span className="block text-slate-400 font-semibold mb-1 text-sm">{t('Coordination by', 'عن طريق')}</span>
                      <div>{renderCoordinationBadge(selectedVisitModal.coordination_by)}</div>
                    </div>
                    <div>
                      <span className="block text-slate-400 font-semibold mb-1 text-sm">{t('Registration Source', 'مصدر التسجيل')}</span>
                      <span className="font-bold text-base capitalize text-slate-800 dark:text-zinc-100">{selectedVisitModal.registration_source}</span>
                    </div>
                    <div className="col-span-2 sm:col-span-3">
                      <span className="block text-slate-400 font-semibold mb-1 text-sm">{t('Visit Reason', 'سبب الزيارة')}</span>
                      <span className="font-bold text-base text-slate-800 dark:text-zinc-100">{selectedVisitModal.visit_reason || '—'}</span>
                    </div>
                  </div>

                  {/* Notes */}
                  {selectedVisitModal.notes && (
                    <div className="p-4 rounded-2xl bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200/60 dark:border-amber-900/50 text-sm">
                      <span className="font-bold text-amber-800 dark:text-amber-300 block mb-1">{t('Visit Notes:', 'ملاحظات الزيارة:')}</span>
                      <p className="text-slate-800 dark:text-zinc-200 leading-relaxed font-medium">{selectedVisitModal.notes}</p>
                    </div>
                  )}

                  {/* Organizations & Associated Visitors */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-lg font-extrabold text-[#173B63] dark:text-white flex items-center gap-2">
                        <Users className="w-5 h-5 text-[#0F766E]" />
                        <span>{t('Participating Organizations & Visitors', 'المؤسسات والزوار المشاركون')} ({selectedVisitModal.visitors?.length || 0} {t('visitors', 'زائر')})</span>
                      </h4>
                      {detailsOrgGroups.length > 1 && (
                        <span className="text-xs px-3 py-1 rounded-full bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-400 border border-teal-200 dark:border-teal-800 font-extrabold">
                          {detailsOrgGroups.length} {t('participating organizations', 'مؤسسات مشاركة')}
                        </span>
                      )}
                    </div>

                    {detailsOrgGroups.map((org, oIdx) => (
                      <div key={oIdx} className="border border-border rounded-2xl overflow-hidden bg-slate-50/50 dark:bg-zinc-800/40 shadow-sm">
                        {/* Organization sub-header */}
                        <div className="p-3.5 bg-gradient-to-r from-[#F0F7FC] to-[#F0FBF9] dark:from-zinc-800 dark:to-zinc-800/80 border-b border-border flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-teal-100 dark:bg-teal-900/40 text-[#0F766E] dark:text-teal-400 flex items-center justify-center font-bold text-sm">
                              {oIdx + 1}
                            </div>
                            <div>
                              <span className="text-base font-extrabold text-[#173B63] dark:text-white">
                                {org.organization_ar || org.organization_en || t('Organization / Entity', 'المؤسسة / الجهة')}
                              </span>
                              {org.organization_ar && org.organization_en && (
                                <span className="text-xs text-slate-500 dark:text-zinc-400 font-medium mr-2">
                                  ({org.organization_en})
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="text-xs px-2.5 py-1 rounded-full bg-white dark:bg-zinc-700 text-[#0F766E] dark:text-teal-400 font-extrabold border border-teal-200/60 dark:border-teal-800 shadow-sm">
                            {org.visitors?.length || 0} {t('visitors', 'زائر')}
                          </span>
                        </div>

                        {/* Visitors table for this organization */}
                        <table className="w-full text-start text-sm">
                          <thead className="bg-[#F0F6FA] dark:bg-zinc-800/60 text-[#173B63] dark:text-zinc-300 font-bold border-b border-[#BDCEE0] dark:border-border">
                            <tr>
                              <th className="py-2.5 px-3.5 w-12 text-center">#</th>
                              <th className="py-2.5 px-3.5">{t('Name (Arabic)', 'الاسم بالعربية')}</th>
                              <th className="py-2.5 px-3.5">{t('Name (English)', 'الاسم بالإنجليزية')}</th>
                              <th className="py-2.5 px-3.5">{t('Phone Number', 'رقم الهاتف')}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border bg-white dark:bg-zinc-900">
                            {(!org.visitors || org.visitors.length === 0) ? (
                              <tr>
                                <td colSpan={4} className="py-4 text-center text-slate-400 text-xs">{t('No visitors registered for this organization', 'لا يوجد زوار مسجلون لهذه المؤسسة')}</td>
                              </tr>
                            ) : (
                              org.visitors.map((vis, vIdx) => (
                                <tr key={vis.id || vIdx} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40 font-medium">
                                  <td className="py-2.5 px-3.5 text-center font-bold text-slate-400">{vIdx + 1}</td>
                                  <td className="py-2.5 px-3.5 font-bold text-slate-900 dark:text-zinc-100">{vis.full_name_ar || '—'}</td>
                                  <td className="py-2.5 px-3.5 text-slate-700 dark:text-zinc-300">{vis.full_name_en || '—'}</td>
                                  <td className="py-2.5 px-3.5 font-mono text-slate-700 dark:text-zinc-300">
                                    {vis.phone_number ? (
                                      <a href={`tel:${vis.phone_number}`} className="text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-1 font-bold">
                                        <PhoneCall className="w-3.5 h-3.5" />
                                        <span>{vis.phone_number}</span>
                                      </a>
                                    ) : '—'}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    ))}
                  </div>

                  {/* Bottom View Actions */}
                  <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
                    {isManageMode && (
                      <button
                        type="button"
                        onClick={() => setIsEditMode(true)}
                        className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#173B63] to-[#0F766E] text-white text-sm font-bold shadow hover:opacity-95 flex items-center gap-2 transition-all"
                      >
                        <Edit3 className="w-4 h-4" />
                        <span>{t('Edit Visit', 'تعديل بيانات الزيارة')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedVisitModal(null);
                        setIsEditMode(false);
                      }}
                      className="px-6 py-2.5 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-200 text-sm font-bold transition-colors"
                    >
                      {t('Close', 'إغلاق النافذة')}
                    </button>
                  </div>
                </div>
              )}

              {/* EDIT MODE */}
              {isEditMode && editForm && (() => {
                const currentOrgs = editForm.organizations && editForm.organizations.length > 0
                  ? editForm.organizations
                  : extractOrganizationGroups(editForm);

                return (
                  <form onSubmit={handleSaveModalEdit} className="space-y-6">
                    {/* General Visit Info */}
                    <div className="bg-slate-50/70 dark:bg-zinc-800/40 p-4 sm:p-5 rounded-2xl border border-border space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                        <div>
                          <label className="block text-xs sm:text-sm font-bold mb-1">{t('Visit Date', 'تاريخ الزيارة')}</label>
                          <input
                            type="date"
                            required
                            value={editForm.visit_date}
                            onChange={e => setEditForm({ ...editForm, visit_date: e.target.value })}
                            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm font-semibold"
                          />
                        </div>
                        <div>
                          <TimePicker12
                            label={t('Time In', 'وقت الدخول')}
                            required
                            compact
                            value={editForm.time_in}
                            onChange={val => setEditForm({ ...editForm, time_in: val })}
                          />
                        </div>
                        <div>
                          <TimePicker12
                            label={t('Time Out', 'وقت الخروج')}
                            compact
                            allowClear
                            value={editForm.time_out || ''}
                            onChange={val => setEditForm({ ...editForm, time_out: val })}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs sm:text-sm font-bold mb-1.5">{t('Country', 'الدولة')}</label>
                          <input
                            type="text"
                            value={editForm.country || ''}
                            onChange={e => setEditForm({ ...editForm, country: e.target.value })}
                            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-xs sm:text-sm font-bold mb-1.5">{t('Coordination by', 'عن طريق')}</label>
                          <select
                            value={
                              sisterCompaniesList.includes(editForm.coordination_by || 'Ectron')
                                ? (editForm.coordination_by || 'Ectron')
                                : 'Other'
                            }
                            onChange={e => {
                              const val = e.target.value;
                              if (val === 'Other') {
                                setEditForm({ ...editForm, coordination_by: 'Other' });
                                if (!editCustomCoordination) setEditCustomCoordination(editForm.coordination_by || '');
                              } else {
                                setEditForm({ ...editForm, coordination_by: val });
                              }
                            }}
                            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm font-bold"
                          >
                            <option value="Ectron">Ectron</option>
                            <option value="NEC">NEC</option>
                            <option value="AAMU">AAMU</option>
                            <option value="Tadoom">Tadoom</option>
                            <option value="TadoomX">TadoomX</option>
                            <option value="Other">{t('Other', 'أخرى (تحديد جهة التنسيق)')}</option>
                          </select>
                        </div>
                      </div>

                      {((editForm.coordination_by === 'Other') || (!sisterCompaniesList.includes(editForm.coordination_by || 'Ectron'))) && (
                        <div>
                          <label className="block text-xs sm:text-sm font-bold mb-1.5">{t('Specify Coordination Agency', 'تحديد جهة التنسيق')}</label>
                          <input
                            type="text"
                            value={editCustomCoordination || editForm.coordination_by || ''}
                            onChange={e => {
                              setEditCustomCoordination(e.target.value);
                              setEditForm({ ...editForm, coordination_by: e.target.value });
                            }}
                            placeholder={t('Type coordination agency name...', 'اكتب اسم جهة التنسيق...')}
                            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm font-medium"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-xs sm:text-sm font-bold mb-1.5">{t('Visit Reason', 'سبب الزيارة')}</label>
                        <input
                          type="text"
                          value={editForm.visit_reason || ''}
                          onChange={e => setEditForm({ ...editForm, visit_reason: e.target.value })}
                          className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm font-medium"
                        />
                      </div>

                      <div>
                        <label className="block text-xs sm:text-sm font-bold mb-1.5">{t('Notes', 'ملاحظات')}</label>
                        <textarea
                          rows={2}
                          value={editForm.notes || ''}
                          onChange={e => setEditForm({ ...editForm, notes: e.target.value })}
                          className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm font-medium"
                        />
                      </div>
                    </div>

                    {/* Multi-Organizations Section */}
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="text-base sm:text-lg font-extrabold text-[#173B63] dark:text-white flex items-center gap-2">
                            <Building2 className="w-5 h-5 text-[#0F766E]" />
                            <span>{t('Organizations & Visitors', 'المؤسسات والزوار التابعين لها')}</span>
                          </h4>
                          <p className="text-xs text-slate-500">{t('Edit names and visitors under each organization', 'يمكنك تعديل أسماء المؤسسات والزوار التابعين لكل مؤسسة')}</p>
                        </div>

                        <button
                          type="button"
                          onClick={handleAddOrgInEdit}
                          className="px-3.5 py-2 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-400 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 text-xs sm:text-sm font-bold flex items-center gap-1.5"
                        >
                          <Plus className="w-4 h-4" />
                          <span>{t('Add Another Organization', 'إضافة مؤسسة أخرى')}</span>
                        </button>
                      </div>

                      {currentOrgs.map((org, oIdx) => (
                        <div key={oIdx} className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800/60 shadow-sm space-y-4">
                          {/* Organization Header */}
                          <div className="flex items-center justify-between pb-3 border-b border-border">
                            <div className="flex items-center gap-2">
                              <span className="w-7 h-7 rounded-lg bg-teal-100 dark:bg-teal-900/50 text-[#0F766E] dark:text-teal-400 font-extrabold text-xs flex items-center justify-center">
                                {oIdx + 1}
                              </span>
                              <span className="text-sm sm:text-base font-extrabold text-[#173B63] dark:text-white">
                                {t('Organization', 'المؤسسة رقم')} #{oIdx + 1}
                              </span>
                            </div>

                            {currentOrgs.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveOrgFromEdit(oIdx)}
                                className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                                title={t('Delete this organization', 'حذف هذه المؤسسة')}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>

                          {/* Organization Names */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div>
                              <label className="block text-xs font-bold mb-1 text-slate-600 dark:text-zinc-300">
                                {t('Organization Name (Arabic)', 'اسم المؤسسة بالعربية')}
                              </label>
                              <input
                                type="text"
                                value={org.organization_ar || ''}
                                onChange={e => handleUpdateOrgInEdit(oIdx, 'organization_ar', e.target.value)}
                                placeholder={t('e.g. Nama Supply', 'مثال: نماء لتزويد الكهرباء')}
                                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-sm font-medium"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-bold mb-1 text-slate-600 dark:text-zinc-300">
                                {t('Organization Name (English)', 'اسم المؤسسة بالإنجليزية')}
                              </label>
                              <input
                                type="text"
                                value={org.organization_en || ''}
                                onChange={e => handleUpdateOrgInEdit(oIdx, 'organization_en', e.target.value)}
                                placeholder="e.g. Nama Supply"
                                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-sm font-medium"
                              />
                            </div>
                          </div>

                          {/* Visitors for this org */}
                          <div className="pt-2 border-t border-slate-100 dark:border-zinc-700/50 space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-zinc-300">
                                {t('Visitors for this Organization', 'الزوار التابعين لهذه المؤسسة')} ({org.visitors?.length || 0})
                              </span>
                              <button
                                type="button"
                                onClick={() => handleAddVisitorToOrgInEdit(oIdx)}
                                className="px-2.5 py-1 rounded-lg text-xs font-bold text-[#0F766E] dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 border border-teal-200/60 dark:border-teal-800 flex items-center gap-1"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>{t('Add Visitor', 'إضافة زائر')}</span>
                              </button>
                            </div>

                            {(org.visitors || []).map((vis, vIdx) => (
                              <div key={vis.id || vIdx} className="p-3 rounded-xl bg-slate-50/80 dark:bg-zinc-800/90 border border-slate-200/80 dark:border-zinc-700/60 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                                <div className="sm:col-span-4">
                                  <input
                                    type="text"
                                    placeholder={t('Name in Arabic', 'الاسم بالعربية')}
                                    value={vis.full_name_ar || ''}
                                    onChange={e => handleUpdateVisitorInOrgInEdit(oIdx, vIdx, 'full_name_ar', e.target.value)}
                                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold"
                                  />
                                </div>
                                <div className="sm:col-span-4">
                                  <input
                                    type="text"
                                    placeholder={t('Name in English', 'Name in English')}
                                    value={vis.full_name_en || ''}
                                    onChange={e => handleUpdateVisitorInOrgInEdit(oIdx, vIdx, 'full_name_en', e.target.value)}
                                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-medium"
                                  />
                                </div>
                                <div className="sm:col-span-3">
                                  <input
                                    type="tel"
                                    placeholder={t('Phone Number', 'رقم الهاتف')}
                                    value={vis.phone_number || ''}
                                    onChange={e => handleUpdateVisitorInOrgInEdit(oIdx, vIdx, 'phone_number', e.target.value)}
                                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-mono font-medium"
                                  />
                                </div>
                                <div className="sm:col-span-1 flex justify-center">
                                  {(org.visitors || []).length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveVisitorFromOrgInEdit(oIdx, vIdx)}
                                      className="p-1 rounded-md text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                                      title={t('Delete this visitor', 'حذف هذا الزائر')}
                                    >
                                      <X className="w-4 h-4" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Bottom Edit Actions */}
                    <div className="flex items-center justify-between pt-4 border-t border-border">
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteConfirm({
                            isOpen: true,
                            visitId: editForm.id,
                            visitNumber: editForm.visit_number,
                          });
                        }}
                        className="px-4 py-2.5 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 text-xs sm:text-sm font-bold hover:bg-red-100 dark:hover:bg-red-900/50 transition-colors flex items-center gap-1.5"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>{t('Delete Visit', 'حذف هذه الزيارة')}</span>
                      </button>

                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditForm(JSON.parse(JSON.stringify(selectedVisitModal)));
                            setIsEditMode(false);
                          }}
                          className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-zinc-700 text-sm font-semibold text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800"
                        >
                          {t('Cancel', 'إلغاء')}
                        </button>
                        <button
                          type="submit"
                          disabled={isUpdating}
                          className="px-7 py-2.5 rounded-xl bg-gradient-to-r from-[#173B63] to-[#0F766E] text-white text-sm font-bold shadow hover:opacity-95 disabled:opacity-50 flex items-center gap-2"
                        >
                        {isUpdating ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin" />
                            <span>{t('Saving...', 'جاري الحفظ...')}</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            <span>{t('Save Changes', 'حفظ التعديلات')}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </form>
                );
              })()}

            </div>
          </div>
        );
      })()}

      {/* MODAL 2: Quick Time Out Modal */}
      {timeOutModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-zinc-900 rounded-3xl max-w-sm w-full p-6 border border-border shadow-2xl text-center">
            <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-400 flex items-center justify-center mx-auto mb-3">
              <Clock className="w-6 h-6" />
            </div>

            <h3 className="text-lg font-bold text-[#173B63] dark:text-white mb-1">
              {t('Record Time Out', 'تسجيل وقت المغادرة (Time Out)')}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              {t('Enter visit departure time for visitors', 'أدخل وقت انتهاء الزيارة ومغادرة الزوار')}
            </p>

            <div className="mb-4">
              <TimePicker12
                label={t('Time Out', 'وقت المغادرة')}
                required
                value={timeOutModal.time}
                onChange={val => setTimeOutModal(prev => ({ ...prev, time: val }))}
              />
            </div>

            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setTimeOutModal({ isOpen: false, visitId: '', time: '' })}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-semibold text-slate-600 dark:text-zinc-300"
              >
                {t('Cancel', 'إلغاء')}
              </button>
              <button
                type="button"
                disabled={isUpdating}
                onClick={handleSaveTimeOut}
                className="px-6 py-2 rounded-xl bg-gradient-to-r from-[#173B63] to-[#0F766E] text-white text-xs font-bold shadow hover:opacity-95 disabled:opacity-50"
              >
                {isUpdating ? t('Saving...', 'جاري الحفظ...') : t('Save Time Out', 'حفظ وقت الخروج')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Delete Confirmation */}
      {deleteConfirm.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-zinc-900 rounded-3xl max-w-sm w-full p-6 border border-red-200 dark:border-red-900/50 shadow-2xl text-center">
            <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 flex items-center justify-center mx-auto mb-3">
              <Trash2 className="w-6 h-6" />
            </div>

            <h3 className="text-lg font-bold text-red-600 mb-1">
              {t('Confirm Visit Deletion', 'تأكيد حذف الزيارة')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-zinc-400 mb-4">
              {t('Are you sure you want to delete visit', 'هل أنت متأكد من رغبتك في حذف الزيارة رقم')} <span className="font-mono font-bold text-slate-800 dark:text-zinc-200">{deleteConfirm.visitNumber}</span> {t('and all associated visitors? This action cannot be undone.', 'وجميع الزوار المرتبطين بها؟ هذا الإجراء لا يمكن التراجع عنه.')}
            </p>

            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirm({ isOpen: false, visitId: '', visitNumber: '' })}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-semibold text-slate-600 dark:text-zinc-300"
              >
                {t('Cancel', 'إلغاء')}
              </button>
              <button
                type="button"
                disabled={isUpdating}
                onClick={handleConfirmDelete}
                className="px-6 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow disabled:opacity-50"
              >
                {isUpdating ? t('Deleting...', 'جاري الحذف...') : t('Yes, Delete Visit', 'نعم، حذف الزيارة')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: Add Choice Modal (إضافة زيارة أو إضافة زائر) */}
      {isAddChoiceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-zinc-900 rounded-3xl max-w-lg w-full p-6 sm:p-8 border border-[#BDCEE0] dark:border-zinc-800 shadow-2xl relative">
            <button
              type="button"
              onClick={() => setIsAddChoiceModalOpen(false)}
              className="absolute top-5 end-5 p-2 rounded-xl text-[#475569] dark:text-slate-400 hover:text-[#173B63] dark:hover:text-zinc-200 hover:bg-[#F0FDFA] dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center mb-6">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-[#173B63] to-[#0F766E] text-white flex items-center justify-center mx-auto mb-3 shadow-md">
                <Users className="w-7 h-7 text-white" />
              </div>
              <h3 className="text-xl sm:text-2xl font-extrabold text-[#173B63] dark:text-white">
                {t('Choose Registration Type', 'اختر نوع التسجيل')}
              </h3>
              <p className="text-xs sm:text-sm text-[#475569] dark:text-zinc-400 mt-1">
                {t('Select whether you want to register a full delegation or a single visitor', 'حدد ما إذا كنت تريد تسجيل زيارة وفد/مؤسسة كاملة أو إضافة زائر فردي سريع')}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
              {/* Option 1: إضافة زيارة */}
              <Link
                href="/visitor/new?type=visit"
                onClick={() => setIsAddChoiceModalOpen(false)}
                className="group p-5 rounded-2xl border-2 border-[#BDCEE0] dark:border-zinc-800 hover:border-[#0F766E] dark:hover:border-teal-500 bg-[#F8FAFC] dark:bg-zinc-800/40 hover:bg-[#CCFBF1]/40 dark:hover:bg-zinc-800 transition-all flex flex-col items-center text-center shadow-xs hover:shadow-md cursor-pointer"
              >
                <div className="w-12 h-12 rounded-xl bg-[#173B63] text-white flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                  <Building2 className="w-6 h-6 text-white" />
                </div>
                <h4 className="text-base font-bold text-[#173B63] dark:text-white group-hover:text-[#0F766E] dark:group-hover:text-teal-400">
                  {t('Add Visit', 'إضافة زيارة')}
                </h4>
                <span className="text-[11px] font-semibold text-[#0F766E] dark:text-teal-400 mt-0.5">
                  {t('(Delegations & Orgs)', '(وفود ومؤسسات)')}
                </span>
                <p className="text-xs text-[#475569] dark:text-zinc-400 mt-2 leading-relaxed">
                  {t('Register formal delegation visits with multiple organizations and multiple visitors.', 'تسجيل زيارة رسمية تشمل مؤسسات وجهات متعددة وزوار متعددين.')}
                </p>
              </Link>

              {/* Option 2: إضافة زائر */}
              <Link
                href="/visitor/new?type=visitor"
                onClick={() => setIsAddChoiceModalOpen(false)}
                className="group p-5 rounded-2xl border-2 border-[#BDCEE0] dark:border-zinc-800 hover:border-[#0F766E] dark:hover:border-teal-500 bg-[#F8FAFC] dark:bg-zinc-800/40 hover:bg-[#E0EEF8]/40 dark:hover:bg-zinc-800 transition-all flex flex-col items-center text-center shadow-xs hover:shadow-md cursor-pointer"
              >
                <div className="w-12 h-12 rounded-xl bg-[#08776E] text-white flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                  <UserPlus className="w-6 h-6 text-white" />
                </div>
                <h4 className="text-base font-bold text-[#173B63] dark:text-white group-hover:text-[#0F766E] dark:group-hover:text-teal-400">
                  {t('Add Visitor', 'إضافة زائر')}
                </h4>
                <span className="text-[11px] font-semibold text-[#0F766E] dark:text-teal-400 mt-0.5">
                  {t('(Individual Visitor)', '(زائر فردي)')}
                </span>
                <p className="text-xs text-[#475569] dark:text-zinc-400 mt-2 leading-relaxed">
                  {t('Fast single visitor entry without complexity for swift on-site registration.', 'نموذج سريع ومباشر لتسجيل بيانات زائر واحد بدون تعقيد.')}
                </p>
              </Link>
            </div>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setIsAddChoiceModalOpen(false)}
                className="px-6 py-2.5 rounded-xl border border-[#BDCEE0] dark:border-zinc-700 text-xs font-bold text-[#475569] dark:text-zinc-300 hover:bg-[#F0FDFA] dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                {t('Cancel', 'إلغاء')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Bulk Action Bar */}
      {isManageMode && selectedIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-[#173B63] dark:bg-zinc-800 text-white px-5 py-3.5 rounded-2xl shadow-2xl border border-[#0F766E]/50 flex items-center gap-3.5 flex-wrap animate-in slide-in-from-bottom duration-200">
          <div className="flex items-center gap-2 pe-2 border-e border-white/25 dark:border-zinc-700">
            <CheckCircle2 className="w-5 h-5 text-teal-400" />
            <span className="font-bold text-sm">
              {t('Selected', 'تم تحديد')}{' '}
              <span className="font-extrabold text-teal-300 font-mono text-base px-1">
                {selectedIds.size}
              </span>{' '}
              {t('visits', 'زيارة')}
            </span>
          </div>

          {/* Action: Delete Selected */}
          <button
            type="button"
            onClick={() => setBulkDeleteModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-all shadow cursor-pointer"
            title={t('Delete selected visits', 'حذف الزيارات المحددة')}
          >
            <Trash2 className="w-4 h-4" />
            <span>{t('Delete Selected', 'حذف المحدد')}</span>
          </button>

          {/* Action: Bulk Time Out */}
          <button
            type="button"
            onClick={handleOpenBulkTimeOut}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-all shadow cursor-pointer"
            title={t('Record check-out for selected visits', 'تسجيل خروج للزيارات المحددة')}
          >
            <Clock className="w-4 h-4" />
            <span>{t('Record Check-Out', 'تسجيل خروج جماعي')}</span>
          </button>

          {/* Action: Export Selected */}
          <button
            type="button"
            onClick={handleBulkExportExcel}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow cursor-pointer"
            title={t('Export selected visits to Excel', 'تصدير الزيارات المحددة إلى إكسل')}
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>{t('Export Excel', 'تصدير إكسل')}</span>
          </button>

          {/* Action: Clear Selection */}
          <button
            type="button"
            onClick={handleClearSelection}
            className="p-1.5 rounded-xl hover:bg-slate-700 dark:hover:bg-zinc-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
            title={t('Clear Selection', 'إلغاء التحديد')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* MODAL: Bulk Delete Confirmation */}
      {bulkDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-zinc-900 rounded-3xl max-w-md w-full p-6 sm:p-8 border border-border shadow-2xl relative text-center">
            <div className="w-14 h-14 rounded-2xl bg-red-100 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto mb-4 shadow-inner">
              <Trash2 className="w-7 h-7" />
            </div>

            <h3 className="text-xl font-black text-slate-900 dark:text-white mb-2">
              {t('Confirm Bulk Deletion', 'تأكيد الحذف الجماعي')}
            </h3>

            <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 mb-6 leading-relaxed">
              {t(
                `Are you sure you want to permanently delete the selected ${selectedIds.size} visit(s) and all associated visitor records? This action cannot be undone.`,
                `هل أنت متأكد من رغبتك في حذف ${selectedIds.size} زيارة محددة نهائياً مع كافة بيانات الزوار المرتبطة بها؟ هذا الإجراء لا يمكن التراجع عنه.`
              )}
            </p>

            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={isBulkDeleting}
                onClick={handleConfirmBulkDelete}
                className="flex-1 py-3 px-4 rounded-2xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold text-xs sm:text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {isBulkDeleting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>{t('Deleting...', 'جارٍ الحذف...')}</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>{t('Yes, Delete All', 'نعم، حذف الزيارات المحددة')}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isBulkDeleting}
                onClick={() => setBulkDeleteModalOpen(false)}
                className="flex-1 py-3 px-4 rounded-2xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 font-bold text-xs sm:text-sm transition-colors cursor-pointer"
              >
                {t('Cancel', 'إلغاء')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Bulk Time Out */}
      {bulkTimeOutModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-zinc-900 rounded-3xl max-w-md w-full p-6 sm:p-8 border border-border shadow-2xl relative text-center">
            <div className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto mb-4 shadow-inner">
              <Clock className="w-7 h-7" />
            </div>

            <h3 className="text-xl font-black text-slate-900 dark:text-white mb-2">
              {t('Bulk Check Out', 'تسجيل خروج جماعي')}
            </h3>

            <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 mb-4 leading-relaxed">
              {t(
                `Set the check-out time for ${selectedIds.size} selected visit(s):`,
                `حدد وقت الخروج لـ ${selectedIds.size} زيارة محددة:`
              )}
            </p>

            <div className="mb-6 flex justify-center">
              <TimePicker12
                value={bulkTimeOutValue}
                onChange={setBulkTimeOutValue}
                className="w-full"
              />
            </div>

            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={isUpdating || !bulkTimeOutValue}
                onClick={handleConfirmBulkTimeOut}
                className="flex-1 py-3 px-4 rounded-2xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-xs sm:text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {isUpdating ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>{t('Saving...', 'جارٍ الحفظ...')}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{t('Save Check-Out', 'تأكيد وحفظ')}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isUpdating}
                onClick={() => setBulkTimeOutModalOpen(false)}
                className="flex-1 py-3 px-4 rounded-2xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 font-bold text-xs sm:text-sm transition-colors cursor-pointer"
              >
                {t('Cancel', 'إلغاء')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification Floating Banner */}
      {successToast && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[70] bg-emerald-600 text-white px-6 py-3 rounded-2xl shadow-2xl flex items-center gap-3 text-sm font-bold animate-in fade-in slide-in-from-top-4">
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          <span>{successToast}</span>
        </div>
      )}
      {errorToast && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[70] bg-red-600 text-white px-6 py-3 rounded-2xl shadow-2xl flex items-center gap-3 text-sm font-bold animate-in fade-in slide-in-from-top-4">
          <X className="w-5 h-5 flex-shrink-0" />
          <span>{errorToast}</span>
        </div>
      )}

    </div>
  );
}
