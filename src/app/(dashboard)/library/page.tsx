import { redirect } from 'next/navigation';
import { getCurrentEDCSAuthContext } from '@/lib/edcsAuth';
import { EDCS_PERMISSIONS, hasEDCSPermission } from '@/lib/edcsPermissions';
import EDCSAccessDenied from '@/components/library/EDCSAccessDenied';

export const dynamic = 'force-dynamic';

export default async function LibraryIndexPage() {
  const ctx = await getCurrentEDCSAuthContext();
  if (!ctx) {
    redirect('/');
  }

  if (hasEDCSPermission(ctx.permissions, ctx.roleName, EDCS_PERMISSIONS.DASHBOARD)) {
    redirect('/library/dashboard');
  }
  if (hasEDCSPermission(ctx.permissions, ctx.roleName, EDCS_PERMISSIONS.MANAGE_VIEW)) {
    redirect('/library/manage');
  }
  if (
    hasEDCSPermission(ctx.permissions, ctx.roleName, [
      EDCS_PERMISSIONS.CREATE_SINGLE,
      EDCS_PERMISSIONS.IMPORT_BULK,
    ])
  ) {
    redirect('/library/new');
  }
  if (hasEDCSPermission(ctx.permissions, ctx.roleName, EDCS_PERMISSIONS.ARCHIVE_VIEW)) {
    redirect('/library/archive');
  }

  return (
    <EDCSAccessDenied
      pageTitleEn="Document Control (EDCS)"
      pageTitleAr="إدارة الوثائق (EDCS)"
      requiredPermissionEn="Any EDCS Library Permission"
      requiredPermissionAr="أي صلاحية من صلاحيات إدارة الوثائق"
    />
  );
}
