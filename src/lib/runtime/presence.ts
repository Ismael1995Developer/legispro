/**
 * Quem está no painel agora. O cookie de sessão dura dias e não diz se a
 * pessoa está usando o sistema. O painel manda um pulso; conta quem pingou
 * nos últimos 2 minutos. Some depois de 3. Vive na memória do processo:
 * um restart zera, que é o certo para “quem está aqui agora”.
 */

const ONLINE_MS = 2 * 60_000;
const PRUNE_MS = 3 * 60_000;

const seen = new Map<string, number>();

function prune(now: number): void {
  for (const [id, at] of seen) {
    if (now - at > PRUNE_MS) seen.delete(id);
  }
}

export function recordPresence(userId: string, now: number = Date.now()): void {
  const id = userId.trim();
  if (!id) return;
  seen.set(id, now);
  prune(now);
}

export function countOnline(now: number = Date.now()): number {
  prune(now);
  let online = 0;
  for (const at of seen.values()) {
    if (now - at <= ONLINE_MS) online += 1;
  }
  return online;
}

/** Só testes. */
export function resetPresenceForTests(): void {
  seen.clear();
}
