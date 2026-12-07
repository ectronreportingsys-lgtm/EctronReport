import React from 'react';
import { requireEDCSPermission } from '@/lib/edcsAuth';
import { EDCS_PERMISSIONS, hasEDCSPermission } from '@/lib/edcsPermissions';
import { getEDCSDocuments } from '@/app/(dashboard)/library/actions/edcsActions';
import EDCSDashboardClient from '@/components/library/EDCSDashboardClient';
import EDCSAccessDenied from '@/components/library/EDCSAccessDenied';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Documents Dashboard | EDCS | ECTRON',
  description: 'Read-only certificate & permit expiration monitoring dashboard',
};

export default async function LibraryDashboardPage() {
  const auth = await requireEDCSPermission(EDCS_PERMISSIONS.DASHBOARD);
  if (!auth.authorized || !auth.context) {
    return (
      <EDCSAccessDenied
        pageTitleEn="Documents Dashboard"
        pageTitleAr="لوحة الوثائق"
        requiredPermissionEn="library_dashboard"
        requiredPermissionAr="عرض لوحة الوثائق"
      />
    );
  }

  const docsRes = await getEDCSDocuments();
  const canResetPreview = hasEDCSPermission(auth.context.permissions, auth.context.roleName, [
    EDCS_PERMISSIONS.ADMIN,
    EDCS_PERMISSIONS.IMPORT_BULK,
  ]);

  return (
    <EDCSDashboardClient
      initialDocuments={docsRes.documents || []}
      canResetPreview={canResetPreview}
      schemaMissing={Boolean(docsRes.schemaMissing)}
    />
  );
}
