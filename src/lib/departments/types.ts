export interface DepartmentDTO {
  id: number;
  name: string;
  code: string;
  description: string | null;
  managerId: number | null;
  managerName: string | null;
  isActive: boolean;
  /** A5.1A: departamento principal do escritório. */
  isPrimary: boolean;
  userCount: number;
  /** A5.1A: clientes e processos sob responsabilidade dele. */
  clientCount: number;
  processCount: number;
  createdAt: string;
  updatedAt: string;
}
