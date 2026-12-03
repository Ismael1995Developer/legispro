/**
 * Mensagens de limite atingido (A5.6). Arquivo folha: `quotas.ts` e
 * `limits.ts` importam daqui, sem ciclo.
 */

export type LimitResource =
  | "users"
  | "activeProcesses"
  | "storage"
  | "djenOabs"
  | "sijOabs";

/** Mensagem de limite atingido, com o caminho de contratação. */
export function limitReachedMessage(resource: LimitResource): string {
  switch (resource) {
    case "users":
      return "O plano não inclui mais usuários. Contrate um usuário adicional ou faça upgrade para continuar.";
    case "activeProcesses":
      return "O plano não inclui mais processos ativos. Arquive processos encerrados, contrate monitoramento adicional ou faça upgrade para continuar.";
    case "storage":
      return "O armazenamento do plano está esgotado. Libere espaço, contrate espaço adicional ou faça upgrade para continuar.";
    case "djenOabs":
      return "Seu plano não inclui mais OABs nas publicações judiciais. Contrate OAB adicional para cadastrar mais.";
    case "sijOabs":
      return "Seu plano não inclui mais OABs no monitoramento jurídico. Contrate OAB adicional para continuar.";
  }
}
