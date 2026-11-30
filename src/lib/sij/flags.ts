/**
 * Bloco A1 (MJ-001): liga a ingestão central do SIJ. Desligada (padrão) = o
 * cron segue chamando a sincronização por escritório, como hoje. Ligar só
 * depois do backfill de `MonitoredOab` e da confirmação das OABs ACTIVE pela
 * plataforma (docs/monitoramento-juridico/RUNBOOK-A1.md).
 */
export function isCentralSijSyncEnabled(): boolean {
  return (process.env.SIJ_CENTRAL_SYNC ?? "").trim() === "1";
}
