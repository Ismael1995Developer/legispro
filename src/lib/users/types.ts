/** Feature-049.5B: excluir exige o usuário desativado antes. */
export const DELETABLE_STATUSES: readonly string[] = ["INACTIVE", "SUSPENDED"];
export const DEACTIVATE_FIRST_MESSAGE = "Desative o usuário antes de excluir.";

export interface UserListItemDTO {
  id: number;
  /** HUMAN | AI (agente de IA). */
  kind: string;
  name: string;
  email: string;
  jobRoleId: number | null;
  jobRoleName: string | null;
  primaryDepartmentName: string | null;
  managerName: string | null;
  status: string;
  bookable: boolean;
  hasCustomPermissions: boolean;
  /** PR 1B: vínculo restrito (PENDING/REVIEW) — sem acesso até um
   * administrador deste escritório salvar o cadastro (revisão). */
  accessUnderReview: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface PendingItemsSummary {
  actions: number;
  processes: number;
  deadlines: number;
  hearings: number;
  agreements: number;
  attendances: number;
}

export interface UserDetailDTO {
  id: number;
  /** HUMAN | AI (agente de IA). */
  kind: string;
  name: string;
  email: string;
  phone: string | null;
  status: string;
  bookable: boolean;
  adminNotes: string | null;
  jobRoleId: number | null;
  jobRoleName: string | null;
  primaryDepartmentId: number | null;
  primaryDepartmentName: string | null;
  additionalDepartmentIds: number[];
  managerId: number | null;
  managerName: string | null;
  /** PR 1B: vínculo restrito (PENDING/REVIEW) neste escritório. */
  accessUnderReview: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  postCount: number;
  /** resource:action -> {granted, scope, isOverride} — já resolvido (template
   * + overrides), pronto para a matriz de permissões. */
  permissions: Record<
    string,
    { granted: boolean; scope: string; isOverride: boolean }
  >;
  pendingItems: PendingItemsSummary;
}

/** O que a tela precisa saber para oferecer (ou não) o cadastro de agentes.
 * Só orienta a interface: o servidor decide de novo em cada gravação. */
export interface AgentCapabilityDTO {
  /** Recurso contratado (`ai_connect`). */
  enabled: boolean;
  /** Quem pergunta é administrador do escritório. */
  canManage: boolean;
  limit: number;
  used: number;
}

export interface DesiredPermissionGrant {
  resource: string;
  action: string;
  granted: boolean;
  scope: string;
}
