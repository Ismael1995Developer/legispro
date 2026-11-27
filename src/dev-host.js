/**
 * SEC-023 (docs/reliability/SECURITY.md) — em que interface o `next dev`
 * escuta. Antes, sem `-H`, o Next escutava em todas as interfaces: `public/`
 * e a API ficavam acessíveis a qualquer máquina da rede local (foi o caminho
 * possível de exposição do SEC-001).
 *
 * Padrão: só esta máquina (127.0.0.1). Rede local só quando pedida de
 * propósito: `LEGISPRO_DEV_HOST=0.0.0.0 npm run dev` (ex.: testar no celular).
 * O valor vai para um shell (`spawn` com `shell: true`), então só aceita
 * caracteres de host/IP — nunca espaço, `;`, `&`, `|`, aspas.
 */
const LOOPBACK = "127.0.0.1";
const SAFE_HOST = /^[A-Za-z0-9.:[\]-]{1,253}$/;

function resolveDevHost(env) {
  const raw = ((env && env.LEGISPRO_DEV_HOST) || "").trim();
  if (!raw) return { host: LOOPBACK, exposed: false };
  if (!SAFE_HOST.test(raw)) {
    throw new Error(
      `[dev] LEGISPRO_DEV_HOST inválido: use um IP ou nome de host (ex.: 0.0.0.0).`,
    );
  }
  const loopback = raw === LOOPBACK || raw === "localhost" || raw === "::1";
  return { host: raw, exposed: !loopback };
}

module.exports = { resolveDevHost, LOOPBACK };
