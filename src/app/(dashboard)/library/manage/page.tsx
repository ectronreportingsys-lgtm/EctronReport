import React from 'react';
import { requireEDCSPermission } from '@/lib/edcsAuth';
import { EDCS_PERMISSIONS, hasEDCSPermission } from '@/lib/edcsPermissions';
import {
  getEDCSDocuments,
  getEDCSTrashedDocuments,
} from '@/app/(dashboard)/library/actions/edcsActions';
import EDCSManageClient from '@/components/library/EDCSManageClient';
import EDCSAccessDenied from '@/components/library/EDCSAccessDenied';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Data Management | EDCS | ECTRON',
  description: 'Manage documents, edit metadata, renew versions, and manage Trash Archive',
};

export default async function LibraryManagePage() {
  const auth = await requireEDCSPermission(EDCS_PERMISSIONS.MANAGE_VIEW);
  if (!auth.authorized || !auth.context) {
    return (
      <EDCSAccessDenied
        pageTitleEn="Data Management"
        pageTitleAr="إدارة البيانات"
        requiredPermissionEn="library_registry"
        requiredPermissionAr="عرض صفحة إدارة البيانات"
      />
    );
  }

  const { permissions, roleName } = auth.context;
  const canViewTrash = hasEDCSPermission(permissions, roleName, EDCS_PERMISSIONS.TRASH_VIEW);

  const [docsRes, trashRes] = await Promise.all([
    getEDCSDocuments(),
    canViewTrash
      ? getEDCSTrashedDocuments()
      : Promise.resolve({ success: true, documents: [], schemaMissing: false }),
  ]);

  return (
    <EDCSManageClient
      initialDocuments={docsRes.documents || []}
      initialTrashedDocuments={trashRes.documents || []}
      schemaMissing={Boolean(docsRes.schemaMissing || trashRes.schemaMissing)}
      permissions={{
        canEdit: hasEDCSPermission(permissions, roleName, EDCS_PERMISSIONS.EDIT),
        canRenew: hasEDCSPermission(permissions, roleName, EDCS_PERMISSIONS.RENEW),
        canSoftDelete: hasEDCSPermission(permissions, roleName, EDCS_PERMISSIONS.SOFT_DELETE),
        canViewTrash,
        canHardDelete: hasEDCSPermission(permissions, roleName, EDCS_PERMISSIONS.HARD_DELETE),
        canViewArchive: hasEDCSPermission(permissions, roleName, EDCS_PERMISSIONS.ARCHIVE_VIEW),
        canResetPreview: hasEDCSPermission(permissions, roleName, [
          EDCS_PERMISSIONS.ADMIN,
          EDCS_PERMISSIONS.IMPORT_BULK,
        ]),
      }}
    />
  );
}
