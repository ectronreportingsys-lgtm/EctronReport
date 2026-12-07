import React from 'react';
import { requireEDCSPermission } from '@/lib/edcsAuth';
import { EDCS_PERMISSIONS, hasEDCSPermission } from '@/lib/edcsPermissions';
import { getEDCSDocuments } from '@/app/(dashboard)/library/actions/edcsActions';
import EDCSArchiveClient from '@/components/library/EDCSArchiveClient';
import EDCSAccessDenied from '@/components/library/EDCSAccessDenied';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Document Archive | EDCS | ECTRON',
  description: 'Vertical lifecycle timeline of documents, versions, renewals, and edits',
};

export default async function LibraryArchivePage() {
  const auth = await requireEDCSPermission(EDCS_PERMISSIONS.ARCHIVE_VIEW);
  if (!auth.authorized || !auth.context) {
    return (
      <EDCSAccessDenied
        pageTitleEn="Document Archive"
        pageTitleAr="أرشيف الوثائق"
        requiredPermissionEn="library_archive_view"
        requiredPermissionAr="عرض أرشيف الوثائق والسجل الزمني"
      />
    );
  }

  const docsRes = await getEDCSDocuments();
  const canResetPreview = hasEDCSPermission(auth.context.permissions, auth.context.roleName, [
    EDCS_PERMISSIONS.ADMIN,
    EDCS_PERMISSIONS.IMPORT_BULK,
  ]);

  return (
    <EDCSArchiveClient
      initialDocuments={docsRes.documents || []}
      canResetPreview={canResetPreview}
      schemaMissing={Boolean(docsRes.schemaMissing)}
    />
  );
}
