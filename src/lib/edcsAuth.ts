import { createClient } from '@/lib/supabase-server';
import { hasEDCSPermission } from '@/lib/edcsPermissions';

export interface EDCSAuthContext {
  userId: string;
  username: string;
  fullName: string;
  roleName: string;
  permissions: string[];
}

export async function getCurrentEDCSAuthContext(): Promise<EDCSAuthContext | null> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return null;

    const { data: profileData } = await supabase
      .from('profiles')
      .select('id, username, full_name, role_id, roles(name)')
      .eq('id', user.id)
      .maybeSingle();

    const roleRaw = profileData?.roles as
      | { name?: string }
      | Array<{ name?: string }>
      | null
      | undefined;
    const roleObj = roleRaw ? (Array.isArray(roleRaw) ? roleRaw[0] : roleRaw) : null;

    const roleName = roleObj?.name || '';
    let permissions: string[] = [];

    if (profileData) {
      const { data: userPerms } = await supabase
        .from('user_permissions')
        .select('permissions(page_key)')
        .eq('user_id', user.id);

      type PermRow = { permissions?: { page_key?: string } | Array<{ page_key?: string }> | null };
      const extractKey = (row: PermRow): string | undefined => {
        const p = row.permissions;
        if (!p) return undefined;
        return Array.isArray(p) ? p[0]?.page_key : p.page_key;
      };

      if (userPerms && userPerms.length > 0) {
        permissions = (userPerms as PermRow[])
          .map(extractKey)
          .filter((k): k is string => Boolean(k) && k !== 'no_access');
      } else if (profileData.role_id) {
        const { data: rolePerms } = await supabase
          .from('role_permissions')
          .select('permissions(page_key)')
          .eq('role_id', profileData.role_id);

        if (rolePerms) {
          permissions = (rolePerms as PermRow[])
            .map(extractKey)
            .filter((k): k is string => Boolean(k) && k !== 'no_access');
        }
      }
    }

    return {
      userId: user.id,
      username: profileData?.username || user.email?.split('@')[0] || 'user',
      fullName: profileData?.full_name || profileData?.username || user.email || 'User',
      roleName,
      permissions,
    };
  } catch (err) {
    console.error('Failed to resolve EDCS auth context:', err);
    return null;
  }
}

export async function requireEDCSPermission(
  required: string | string[]
): Promise<{
  authorized: boolean;
  context: EDCSAuthContext | null;
  error?: string;
}> {
  const context = await getCurrentEDCSAuthContext();
  if (!context) {
    return {
      authorized: false,
      context: null,
      error: 'Authentication required. Please sign in again.',
    };
  }

  const allowed = hasEDCSPermission(context.permissions, context.roleName, required);
  if (!allowed) {
    return {
      authorized: false,
      context,
      error: 'You do not have permission to perform this EDCS action.',
    };
  }

  return { authorized: true, context };
}
