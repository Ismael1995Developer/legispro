/**
 * SEC-004 (docs/reliability/SECURITY.md) — IP do cliente, num lugar só.
 *
 * Antes: três cópias pegavam o valor MAIS À ESQUERDA de `X-Forwarded-For`
 * (escrito pelo próprio cliente) e caíam para `CF-Connecting-IP`/`X-Real-IP`
 * sem checar quem os escreveu. Um IP forjado por tentativa contornava todo
 * limite por IP.
 *
 * Contrato de confiança EXPLÍCITO (`LEGISPRO_TRUSTED_PROXY`), nunca
 * implícito. Nenhum cabeçalho vale sem ele:
 *   - `x-real-ip`   → só `X-Real-IP`. Seguro quando o proxy SOBRESCREVE o
 *                     cabeçalho (Nginx Proxy Manager: `proxy_set_header
 *                     X-Real-IP $remote_addr`) e o app só é alcançável pelo
 *                     proxy (porta em 127.0.0.1 + rede `legispro_proxy`).
 *   - `xff:N`       → a N-ésima entrada a partir da DIREITA de
 *                     `X-Forwarded-For` (N proxies confiáveis que anexam).
 *                     Nunca a da esquerda.
 *   - `cloudflare`  → só `CF-Connecting-IP`. Seguro SÓ se a origem aceitar
 *                     conexões apenas da Cloudflare.
 *   - `none`/vazio  → nenhum cabeçalho. Resultado: `unknown`.
 *
 * Origem não validável (sem contrato, cabeçalho ausente, malformado, longo
 * demais) → `unknown`: todos dividem o mesmo balde de limite (o limite
 * continua valendo — falha fechada; o login ainda tem o limite por conta).
 *
 * IPv6 vira o prefixo /64 (`2001:db8:1:2::/64`): quem controla um /64
 * troca de endereço à vontade, então o limite precisa ser por bloco. Também
 * reduz o dado pessoal gravado (LGPD, minimização).
 */
import { isIPv4, isIPv6 } from "node:net";

export const UNKNOWN_CLIENT_IP = "unknown";

/** Tamanho máximo aceito de um cabeçalho de IP (bytes ≈ caracteres). */
const MAX_HEADER_LENGTH = 512;
/** Máximo de saltos em `X-Forwarded-For` (mais que isso é abuso). */
const MAX_XFF_HOPS = 20;
/** Maior endereço textual válido (IPv6 com IPv4 embutido). */
const MAX_IP_LENGTH = 45;

export type TrustedProxyMode =
  | { kind: "none" }
  | { kind: "x-real-ip" }
  | { kind: "cloudflare" }
  | { kind: "xff"; hops: number };

/** Lê o contrato. Valor desconhecido é tratado como `none` (seguro). */
export function parseTrustedProxy(raw: string | undefined): TrustedProxyMode {
  const value = (raw ?? "").trim().toLowerCase();
  if (value === "x-real-ip") return { kind: "x-real-ip" };
  if (value === "cloudflare") return { kind: "cloudflare" };
  const xff = /^xff:(\d{1,2})$/.exec(value);
  if (xff) {
    const hops = Number(xff[1]);
    if (hops >= 1 && hops <= 10) return { kind: "xff", hops };
  }
  return { kind: "none" };
}

/**
 * Normaliza e valida UM endereço. `null` se não for IPv4/IPv6 válido.
 * Aceita IPv6 entre colchetes, remove zona (`%eth0`) e converte IPv4
 * mapeado (`::ffff:1.2.3.4`) para IPv4. Recusa porta, espaços e lixo.
 */
export function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let value = raw.trim();
  if (!value || value.length > MAX_IP_LENGTH + 2) return null;
  if (value.startsWith("[") && value.endsWith("]")) value = value.slice(1, -1);
  const zone = value.indexOf("%");
  if (zone >= 0) value = value.slice(0, zone);
  if (value.length > MAX_IP_LENGTH) return null;

  if (isIPv4(value)) return value;
  if (!isIPv6(value)) return null;

  const lower = value.toLowerCase();
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(lower);
  if (mapped && isIPv4(mapped[1])) return mapped[1];
  return lower;
}

/** IPv6 → prefixo /64 (as 4 primeiras palavras de 16 bits). */
export function ipv6Prefix64(ip: string): string {
  const [head, tail = ""] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const missing = 8 - left.length - right.length;
  const full = [...left, ...Array(Math.max(missing, 0)).fill("0"), ...right];
  const prefix = full
    .slice(0, 4)
    .map((part) => (parseInt(part || "0", 16) || 0).toString(16))
    .join(":");
  return `${prefix}::/64`;
}

/** Endereço já validado → chave usada em limite e registro. */
export function clientIpKey(ip: string): string {
  return isIPv6(ip) ? ipv6Prefix64(ip) : ip;
}

type HeaderSource = { get(name: string): string | null };

function headerValue(headers: HeaderSource, name: string): string | null {
  const value = headers.get(name);
  if (value === null || value.length > MAX_HEADER_LENGTH) return null;
  return value;
}

/** IP do cliente segundo o contrato, ou `null` se não der para validar. */
export function resolveClientIp(
  headers: HeaderSource,
  mode: TrustedProxyMode,
): string | null {
  switch (mode.kind) {
    case "x-real-ip":
      return normalizeIp(headerValue(headers, "x-real-ip"));
    case "cloudflare":
      return normalizeIp(headerValue(headers, "cf-connecting-ip"));
    case "xff": {
      const raw = headerValue(headers, "x-forwarded-for");
      if (!raw) return null;
      const hops = raw.split(",").map((part) => part.trim());
      if (hops.length > MAX_XFF_HOPS || hops.length < mode.hops) return null;
      // A entrada escrita pelo proxy confiável mais externo. O que está à
      // esquerda dela veio do cliente e nunca é usado.
      return normalizeIp(hops[hops.length - mode.hops]);
    }
    default:
      return null;
  }
}

/**
 * IP do cliente para limite de tentativas e registro: endereço IPv4,
 * prefixo /64 de IPv6, ou `unknown` quando a origem não pode ser validada.
 */
export function getClientIp(
  request: { headers: HeaderSource },
  env: { LEGISPRO_TRUSTED_PROXY?: string; NODE_ENV?: string } = process.env,
): string {
  const mode = parseTrustedProxy(env.LEGISPRO_TRUSTED_PROXY);
  if (mode.kind === "none" && env.NODE_ENV === "production") warnNoContract();
  const ip = resolveClientIp(request.headers, mode);
  return ip ? clientIpKey(ip) : UNKNOWN_CLIENT_IP;
}

let warned = false;
/** Produção sem contrato: todos os clientes dividem um balde de limite.
 * Avisa uma vez por processo (configuração esperada: deploy/legispro). */
function warnNoContract(): void {
  if (warned) return;
  warned = true;
  console.warn(
    "[seguranca] LEGISPRO_TRUSTED_PROXY não definido: o IP do cliente não é confiável e todos dividem o mesmo balde de limite. Ver docs/reliability/SECURITY.md (SEC-004).",
  );
}
