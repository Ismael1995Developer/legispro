export interface DepartmentDTO {
  id: number;
  name: string;
  code: string;
  description: string | null;
  managerId: number | null;
  managerName: string | null;
  isActive: boolean;
  userCount: number;
  createdAt: string;
  updatedAt: string;
}
