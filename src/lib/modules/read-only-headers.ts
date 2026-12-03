/**
 * Cabeçalhos internos do modo somente leitura (A5.6). Arquivo SEM dependências:
 * o middleware roda no Edge e não pode importar `read-only.ts` (que importa a
 * autenticação, com `node:crypto`).
 */
export const MUTATION_HEADER = "x-lp-mutation";
export const PATH_HEADER = "x-lp-path";
