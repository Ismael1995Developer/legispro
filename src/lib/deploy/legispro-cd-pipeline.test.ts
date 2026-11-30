import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

// Fase 1.3C (DELIVERY-2/CD-1) — prova, por leitura estática dos artefatos de
// CD reais (não simulados), as propriedades exigidas do pipeline: SHA
// imutável, `:latest` publicada a partir da MESMA imagem testada (sem
// rebuild) e Watchtower com escopo restrito. Desde 2026-11-13 não existe
// mais a promoção manual `:stable` (docker-promote-stable.yml removido): o
// app roda `:latest`. Leitura de texto simples (sem parser de YAML) de
// propósito — nenhuma dependência nova só para isto.

const repoRoot = path.resolve(__dirname, "../../..");

// \r\n -> \n: o Windows (core.autocrlf) normaliza esses arquivos para CRLF
// no working tree dependendo de qual comando de git tocou neles por último
// — as regexes abaixo assumem LF, então isso teria que ser refeito em cada
// arquivo lido, então centralizamos aqui.
function readNormalized(relativePath: string): string {
  return readFileSync(path.join(repoRoot, relativePath), "utf-8").replace(
    /\r\n/g,
    "\n",
  );
}

const dockerPublish = readNormalized(".github/workflows/docker-publish.yml");
const dockerCompose = readNormalized("deploy/legispro/docker-compose.yml");

/** Extrai o bloco de um serviço do docker-compose.yml (services: indentado 2 espaços). */
function extractServiceBlock(compose: string, serviceName: string): string {
  const pattern = new RegExp(
    `\\n  ${serviceName}:\\n([\\s\\S]*?)(?=\\n  [A-Za-z_][\\w-]*:\\n|\\nnetworks:\\n|\\nvolumes:\\n|$)`,
  );
  const match = compose.match(pattern);
  if (!match) {
    throw new Error(
      `Bloco do serviço "${serviceName}" não encontrado no docker-compose.yml`,
    );
  }
  return match[0];
}

/** Remove linhas de comentário (YAML `#`) — os comentários deste arquivo
 * explicam a configuração em prosa e mencionam termos (ex.: "watchtower",
 * "legispro_internal") que não são config ativa; checagens de AUSÊNCIA
 * precisam olhar só para as linhas de configuração de verdade. */
function stripComments(block: string): string {
  return block
    .split("\n")
    .filter((line) => !line.trim().startsWith("#"))
    .join("\n");
}

describe("docker-publish.yml (SHA imutável + :latest da mesma imagem)", () => {
  it("1. não usa mais :stable (promoção removida em 2026-11-13)", () => {
    expect(stripComments(dockerPublish)).not.toContain(":stable");
    expect(
      existsSync(
        path.join(repoRoot, ".github/workflows/docker-promote-stable.yml"),
      ),
    ).toBe(false);
  });

  it("publica a tag do commit SHA", () => {
    expect(dockerPublish).toMatch(
      /IMAGE:\s*ismaelcodedev\/legispro:\$\{\{\s*github\.sha\s*\}\}/,
    );
    expect(dockerPublish).toMatch(/docker push\s+"\$IMAGE"/);
  });

  it("2. :latest é só uma etiqueta da imagem já testada (docker tag, sem rebuild)", () => {
    const active = stripComments(dockerPublish);
    expect(active).toMatch(
      /docker tag "\$IMAGE" ismaelcodedev\/legispro:latest/,
    );
    expect(active).toMatch(/docker push ismaelcodedev\/legispro:latest/);
    // Um único build no workflow, e ele não publica (push: false + load).
    expect(active.match(/build-push-action/g) ?? []).toHaveLength(1);
    expect(active).toMatch(/push:\s*false/);
  });

  it("3. :latest sai DEPOIS do push do SHA e dos testes da imagem", () => {
    const active = stripComments(dockerPublish);
    const testes = active.indexOf("Testar imagem");
    const pushSha = active.search(/docker push\s+"\$IMAGE"/);
    const pushLatest = active.indexOf(
      "docker push ismaelcodedev/legispro:latest",
    );
    expect(testes).toBeGreaterThan(-1);
    expect(pushSha).toBeGreaterThan(testes);
    expect(pushLatest).toBeGreaterThan(pushSha);
  });

  it("4. publicar :latest fica desligado por padrão (não é deploy) e, mesmo ligado, só vale na main (Feature-031.6)", () => {
    const input = dockerPublish.match(/publicar_latest:\n([\s\S]*?)(?=\n\S)/);
    expect(input).not.toBeNull();
    expect(input![0]).toMatch(/type:\s*boolean/);
    expect(input![0]).toMatch(/default:\s*false/);
    // Padrão desligado: `:latest` não é deploy. O Watchtower do LegisPro está
    // parado desde 30/11/2026. Mesmo com publicar_latest ligado, só vale na main.
    expect(dockerPublish).toMatch(
      /if:\s*\$\{\{\s*inputs\.publicar_latest\s*&&\s*github\.ref\s*==\s*'refs\/heads\/main'\s*\}\}/,
    );
  });

  it("public_url padrão é o domínio de produção (nunca 127.0.0.1)", () => {
    const input = dockerPublish.match(/public_url:\n([\s\S]*?)(?=\n {6}\S)/);
    expect(input![0]).toMatch(
      /default:\s*"https:\/\/legispro\.leadforgedigital\.com\.br"/,
    );
    expect(stripComments(dockerPublish)).not.toContain("127.0.0.1");
  });
});

describe("Fase 1.3C — docker-compose.yml (imagens/labels/rede)", () => {
  it("5. legispro_app usa a imagem :latest (a que o Watchtower observa)", () => {
    const block = extractServiceBlock(dockerCompose, "legispro_app");
    expect(block).toMatch(/<<:\s*\*legispro-image-latest/);
    const anchor = dockerCompose.match(
      /x-legispro-image-latest:[\s\S]*?image:\s*"([^"]+)"/,
    );
    expect(anchor![1]).toMatch(/:latest"?$/);
    expect(stripComments(dockerCompose)).not.toContain(":stable");
  });

  it("6. migrate usa a imagem SHA explícita (LEGISPRO_IMAGE_TAG)", () => {
    const block = extractServiceBlock(dockerCompose, "migrate");
    expect(block).toMatch(/<<:\s*\*legispro-image-sha/);
    const anchor = dockerCompose.match(
      /x-legispro-image-sha:[\s\S]*?image:\s*"([^"]+)"/,
    );
    expect(anchor![1]).toContain("LEGISPRO_IMAGE_TAG");
  });

  it("7. bootstrap_master usa a imagem SHA explícita (LEGISPRO_IMAGE_TAG)", () => {
    const block = extractServiceBlock(dockerCompose, "bootstrap_master");
    expect(block).toMatch(/<<:\s*\*legispro-image-sha/);
  });

  it("8. legispro_watchtower tem --label-enable (WATCHTOWER_LABEL_ENABLE=true)", () => {
    const block = extractServiceBlock(dockerCompose, "legispro_watchtower");
    expect(block).toMatch(/WATCHTOWER_LABEL_ENABLE:\s*"true"/);
  });

  it("9. legispro_watchtower tem scope=legispro (WATCHTOWER_SCOPE=legispro)", () => {
    const block = extractServiceBlock(dockerCompose, "legispro_watchtower");
    expect(block).toMatch(/WATCHTOWER_SCOPE:\s*"legispro"/);
  });

  it("10. somente legispro_app tem a label watchtower.enable=true no compose inteiro", () => {
    const matches =
      dockerCompose.match(/com\.centurylinklabs\.watchtower\.enable/g) ?? [];
    expect(matches).toHaveLength(1);
    const appBlock = extractServiceBlock(dockerCompose, "legispro_app");
    expect(appBlock).toMatch(
      /com\.centurylinklabs\.watchtower\.enable:\s*"true"/,
    );
    expect(appBlock).toMatch(
      /com\.centurylinklabs\.watchtower\.scope:\s*"legispro"/,
    );
  });

  it("11. legispro_postgres não tem nenhuma label/env do Watchtower — não pode ser atualizado", () => {
    const block = stripComments(
      extractServiceBlock(dockerCompose, "legispro_postgres"),
    );
    expect(block).not.toMatch(/watchtower/i);
  });

  it("12. migrate e bootstrap_master não têm nenhuma label/env do Watchtower — não podem ser observados", () => {
    const migrateBlock = stripComments(
      extractServiceBlock(dockerCompose, "migrate"),
    );
    const bootstrapBlock = stripComments(
      extractServiceBlock(dockerCompose, "bootstrap_master"),
    );
    expect(migrateBlock).not.toMatch(/watchtower/i);
    expect(bootstrapBlock).not.toMatch(/watchtower/i);
  });

  it("legispro_watchtower está pinado por versão E digest (nunca latest)", () => {
    const block = extractServiceBlock(dockerCompose, "legispro_watchtower");
    expect(block).toMatch(
      /image:\s*"nickfedor\/watchtower:\d+\.\d+\.\d+@sha256:[0-9a-f]{64}"/,
    );
    expect(block).not.toContain(":latest");
  });

  it("legispro_watchtower não publica porta e não usa --cleanup", () => {
    const block = stripComments(
      extractServiceBlock(dockerCompose, "legispro_watchtower"),
    );
    expect(block).not.toMatch(/\n\s*ports:/);
    expect(block).not.toMatch(/WATCHTOWER_CLEANUP/);
  });

  it("legispro_watchtower nunca está na rede legispro_internal (isolamento de rede)", () => {
    const block = stripComments(
      extractServiceBlock(dockerCompose, "legispro_watchtower"),
    );
    expect(block).not.toContain("legispro_internal");
    expect(block).toContain("legispro_watchtower_net");
  });

  it("legispro_postgres nunca publica porta no host", () => {
    const block = extractServiceBlock(dockerCompose, "legispro_postgres");
    expect(block).not.toMatch(/\n\s*ports:/);
  });

  it("nenhum serviço tem `build:` (a VPS nunca constrói a imagem)", () => {
    expect(dockerCompose).not.toMatch(/^\s*build:/m);
  });
});

describe("Fase 1.3C — higiene geral dos workflows/compose", () => {
  it("13. a configuração ativa do docker-publish.yml não referencia a Karine (comentários históricos à parte)", () => {
    expect(stripComments(dockerPublish).toLowerCase()).not.toContain("karine");
  });

  it("14. nenhum SSH/deploy para VPS no workflow de publicação", () => {
    for (const content of [dockerPublish]) {
      expect(content).not.toMatch(/uses:\s*\S*ssh\S*/i);
      expect(content).not.toMatch(/ssh\s+[\w.-]+@[\w.-]+/);
      expect(content).not.toMatch(/appleboy\/ssh-action/i);
    }
  });

  it("15. nenhum secret do Docker Hub hardcoded no workflow", () => {
    for (const content of [dockerPublish]) {
      expect(content).not.toMatch(/dckr_pat_[A-Za-z0-9_-]+/);
      // username/password do docker/login-action sempre vêm de secrets.*
      const loginBlocks = content.match(/username:.*\n\s*password:.*/g) ?? [];
      for (const block of loginBlocks) {
        expect(block).toMatch(/secrets\.DOCKERHUB_USER/);
        expect(block).toMatch(/secrets\.DOCKERHUB_TOKEN/);
      }
    }
  });

  it("o workflow de publicação não dispara automaticamente em push (só workflow_dispatch)", () => {
    for (const content of [dockerPublish]) {
      const onBlock = content.match(/\non:\n([\s\S]*?)\n\S/);
      expect(onBlock).not.toBeNull();
      expect(onBlock![1]).toContain("workflow_dispatch");
      expect(onBlock![1]).not.toMatch(/^\s*push:/m);
    }
  });
});

describe("Fase 1.3C — Dockerfile (rastreabilidade OCI)", () => {
  const dockerfile = readNormalized("Dockerfile");

  it("grava o commit SHA como label OCI revision, a partir de um build-arg", () => {
    expect(dockerfile).toMatch(/ARG GIT_SHA=unknown/);
    expect(dockerfile).toMatch(
      /org\.opencontainers\.image\.revision=\$GIT_SHA/,
    );
    expect(dockerfile).toMatch(
      /org\.opencontainers\.image\.source="https:\/\/github\.com\/Ismael1995Developer\/legispro"/,
    );
  });

  it("docker-publish.yml passa GIT_SHA=github.sha como build-arg", () => {
    expect(dockerPublish).toMatch(/GIT_SHA=\$\{\{\s*github\.sha\s*\}\}/);
  });
});

describe("Feature-031.6 — o app migra antes de subir e o cron tem agendador", () => {
  it("legispro_app roda `migrate deploy` e só então o servidor (se a migration falhar, não sobe)", () => {
    const block = stripComments(
      extractServiceBlock(dockerCompose, "legispro_app"),
    );
    const command = block.match(/command:[\s\S]*?(?=\n {4}\S)/);
    expect(command).not.toBeNull();
    expect(command![0]).toMatch(/migrate deploy && exec node server\.js/);
  });

  it("legispro_cron chama as 4 rotas de cron, sem label do Watchtower", () => {
    const block = extractServiceBlock(dockerCompose, "legispro_cron");
    for (const route of [
      "agenda-reminders",
      "financial-recurrences",
      "sij-publications",
      "crm-retention",
    ]) {
      expect(block).toContain(route);
    }
    expect(block).toContain("x-cron-secret");
    expect(stripComments(block)).not.toMatch(/watchtower/);
  });

  it("o compose repassa ao app as variáveis da ponte e do SIJ", () => {
    const block = stripComments(
      extractServiceBlock(dockerCompose, "legispro_app"),
    );
    for (const name of [
      "LEGISPRO_PLATFORM_SECRET",
      "LEADFORGE_BRIDGE_URL",
      "SIJ_API_TOKEN",
      "GOOGLE_OAUTH_CLIENT_ID",
      "GOOGLE_OAUTH_CLIENT_SECRET",
      "CRON_SECRET",
    ]) {
      expect(block).toContain(name);
    }
  });
});
