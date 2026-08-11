export interface RolePermissionDTO {
  resource: string;
  action: string;
  scope: string;
}

export interface RoleDTO {
  id: number;
  name: string;
  description: string | null;
  isSystem: boolean;
  isActive: boolean;
  userCount: number;
  permissions: RolePermissionDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface RoleSummaryDTO {
  id: number;
  name: string;
  isActive: boolean;
  isSystem: boolean;
  userCount: number;
}
