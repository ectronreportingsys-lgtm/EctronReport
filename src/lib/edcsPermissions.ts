export const EDCS_PERMISSIONS = {
  DASHBOARD: 'library_dashboard',
  MANAGE_VIEW: 'library_registry',
  CREATE_SINGLE: 'library_create',
  IMPORT_BULK: 'library_import',
  EDIT: 'library_edit',
  RENEW: 'library_renew',
  SOFT_DELETE: 'library_soft_delete',
  TRASH_VIEW: 'library_trash_view',
  HARD_DELETE: 'library_hard_delete',
  ARCHIVE_VIEW: 'library_archive_view',
  ADMIN: 'library_admin',
} as const;

export type EDCSPermissionKey = (typeof EDCS_PERMISSIONS)[keyof typeof EDCS_PERMISSIONS];

export const EDCS_PERMISSION_DEFINITIONS: Array<{
  key: EDCSPermissionKey;
  labelEn: string;
  labelAr: string;
  descriptionEn: string;
  descriptionAr: string;
}> = [
  {
    key: EDCS_PERMISSIONS.DASHBOARD,
    labelEn: 'Documents Dashboard (View Only)',
    labelAr: 'لوحة الوثائق (عرض فقط)',
    descriptionEn: 'View expiry reminders, KPI cards, and read-only documents table',
    descriptionAr: 'عرض تذكيرات الانتهاء وجدول الوثائق وتفاصيلها للعرض فقط',
  },
  {
    key: EDCS_PERMISSIONS.CREATE_SINGLE,
    labelEn: 'Add Single Document',
    labelAr: 'إضافة مستند واحد',
    descriptionEn: 'Create a single document record with attachments',
    descriptionAr: 'إنشاء وثيقة واحدة مع إرفاق ملفات متعددة',
  },
  {
    key: EDCS_PERMISSIONS.IMPORT_BULK,
    labelEn: 'Bulk Import (Excel & ZIP)',
    labelAr: 'استيراد جماعي (Excel و ZIP)',
    descriptionEn: 'Download template, preview Excel data, and save bulk imports',
    descriptionAr: 'تنزيل القالب ومعاينة ملف الإكسل ورفع حزمة المرفقات وحفظ الدفعة',
  },
  {
    key: EDCS_PERMISSIONS.MANAGE_VIEW,
    labelEn: 'Data Management (View)',
    labelAr: 'إدارة البيانات (عرض الجدول)',
    descriptionEn: 'Open Data Management page and view active registry table',
    descriptionAr: 'فتح صفحة إدارة البيانات واستعراض الجدول الرئيسي',
  },
  {
    key: EDCS_PERMISSIONS.EDIT,
    labelEn: 'Edit Document Metadata',
    labelAr: 'تعديل بيانات الوثيقة',
    descriptionEn: 'Edit document metadata and record before/after audit changes',
    descriptionAr: 'تعديل حقول الوثيقة وتسجيل التغييرات قبل وبعد',
  },
  {
    key: EDCS_PERMISSIONS.RENEW,
    labelEn: 'Renew Document & New Version',
    labelAr: 'تجديد الوثيقة وإنشاء إصدار جديد',
    descriptionEn: 'Renew documents while preserving prior versions and attachments',
    descriptionAr: 'تجديد الوثائق مع الاحتفاظ بالإصدار السابق ومرفقاته',
  },
  {
    key: EDCS_PERMISSIONS.SOFT_DELETE,
    labelEn: 'Move to Trash / Restore',
    labelAr: 'نقل إلى المحذوفات / استعادة',
    descriptionEn: 'Soft-delete documents to Trash Archive or restore them',
    descriptionAr: 'حذف منطقي بنقل الوثيقة إلى أرشيف المحذوفات أو استعادتها',
  },
  {
    key: EDCS_PERMISSIONS.TRASH_VIEW,
    labelEn: 'View Trash Archive',
    labelAr: 'عرض أرشيف المحذوفات',
    descriptionEn: 'Access Trash Archive list and see who deleted documents',
    descriptionAr: 'فتح أرشيف المحذوفات ومعاينة اسم من حذف الوثيقة وتاريخ الحذف',
  },
  {
    key: EDCS_PERMISSIONS.HARD_DELETE,
    labelEn: 'Permanent Delete (From Trash)',
    labelAr: 'الحذف النهائي (من المحذوفات)',
    descriptionEn: 'Permanently purge documents and attachments from Trash Archive',
    descriptionAr: 'حذف الوثيقة ومرفقاتها نهائياً من أرشيف المحذوفات',
  },
  {
    key: EDCS_PERMISSIONS.ARCHIVE_VIEW,
    labelEn: 'Document Archive & Timeline',
    labelAr: 'أرشيف الوثائق والسجل الزمني',
    descriptionEn: 'View Document Archive page and inspect full vertical timelines',
    descriptionAr: 'فتح صفحة أرشيف الوثائق واستعراض الخط الزمني وتفاصيل الأحداث',
  },
  {
    key: EDCS_PERMISSIONS.ADMIN,
    labelEn: 'EDCS Full Administration',
    labelAr: 'الإدارة الكاملة لنظام الوثائق (EDCS)',
    descriptionEn: 'Full access to all EDCS pages and actions',
    descriptionAr: 'صلاحية كاملة لجميع صفحات وإجراءات إدارة الوثائق',
  },
];

/**
 * Checks whether a user has the required permission(s).
 * Supports single key or array (OR logic: any matching key grants access).
 */
export function hasEDCSPermission(
  userPermissions: string[] = [],
  roleName = '',
  required?: string | string[]
): boolean {
  if (!required || (Array.isArray(required) && required.length === 0)) return true;
  if (roleName === 'Admin') return true;
  if (userPermissions.includes(EDCS_PERMISSIONS.ADMIN)) return true;

  const keys = Array.isArray(required) ? required : [required];
  return keys.some((k) => userPermissions.includes(k));
}
