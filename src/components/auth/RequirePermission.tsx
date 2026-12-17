import React from 'react';
import { useApp } from '@/app/providers/AppContext';
import type { Permission } from '@/domain/policies';
import { AccessDenied } from '@/components/ui';

interface RequirePermissionProps {
  permission: Permission | null;
  moduleName: string;
  children: React.ReactElement;
}

export const RequirePermission: React.FC<RequirePermissionProps> = ({
  permission,
  moduleName,
  children,
}) => {
  const { can } = useApp();
  if (permission && !can(permission)) {
    return <AccessDenied moduleName={moduleName} />;
  }
  return children;
};

export default RequirePermission;
