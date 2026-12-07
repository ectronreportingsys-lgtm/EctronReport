import React from 'react';
import { requireEDCSPermission } from '@/lib/edcsAuth';
import { EDCS_PERMISSIONS, hasEDCSPermission } from '@/lib/edcsPermissions';
import { getEDCSResourcesAndNextCode } from '@/app/(dashboard)/library/actions/edcsActions';
import EDCSAddDocumentClient from '@/components/library/EDCSAddDocumentClient';
import EDCSAccessDenied from '@/components/library/EDCSAccessDenied';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Add New Document | EDCS | ECTRON',
  description: 'Add a document or import certificates & permits via Excel and ZIP',
};

export default async function LibraryNewDocumentPage() {
  const auth = await requireEDCSPermission([
    EDCS_PERMISSIONS.CREATE_SINGLE,
    EDCS_PERMISSIONS.IMPORT_BULK,
  ]);

  if (!auth.authorized || !auth.context) {
    return (
      <EDCSAccessDenied
        pageTitleEn="Add New Document"
        pageTitleAr="إضافة وثيقة جديدة"
        requiredPermissionEn="library_create or library_import"
        requiredPermissionAr="إضافة مستند أو استيراد Excel"
      />
    );
  }

  const canCreateSingle = hasEDCSPermission(
    auth.context.permissions,
    auth.context.roleName,
    EDCS_PERMISSIONS.CREATE_SINGLE
  );
  const canImportBulk = hasEDCSPermission(
    auth.context.permissions,
    auth.context.roleName,
    EDCS_PERMISSIONS.IMPORT_BULK
  );

  const metaRes = await getEDCSResourcesAndNextCode();

  return (
    <EDCSAddDocumentClient
      canCreateSingle={canCreateSingle}
      canImportBulk={canImportBulk}
      initialResources={metaRes.resources}
      initialNextCode={metaRes.nextSuggestedCode}
      schemaMissing={Boolean(metaRes.schemaMissing)}
    />
  );
}
