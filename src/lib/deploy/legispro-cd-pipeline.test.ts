import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

// Fase 1.3C (DELIVERY-2/CD-1) — prova, por leitura estática dos artefatos de
// CD reais (não simulados), as 15 propriedades exigidas do novo pipeline:
// SHA imutável, promoção `stable` sem rebuild, e Watchtower com escopo
// restrito. Leitura de texto simples (sem parser de YAML) de propósito —
// nenhuma dependência nova só para isto, e o formato dos 3 arquivos é
// estável o bastante para regex/extração de bloco.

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
const dockerPromoteStable = readNormalized(
  ".github/workflows/docker-promote-stable.yml",
);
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

describe("Fase 1.3C — docker-publish.yml (build, SHA-only)", () => {
  it("1. nunca publica :stable", () => {
    expect(stripComments(dockerPublish)).not.toContain(":stable");
  });

  it("2. nunca publica :latest", () => {
    expect(stripComments(dockerPublish)).not.toContain(":latest");
  });

  it("publica exclusivamente a tag do commit SHA", () => {
    expect(dockerPublish).toMatch(
      /IMAGE:\s*ismaelcodedev\/legispro:\$\{\{\s*github\.sha\s*\}\}/,
    );
    expect(dockerPublish).toMatch(/docker push\s+"\$IMAGE"/);
  });
});

describe("Fase 1.3C — docker-promote-stable.yml (promoção sem rebuild)", () => {
  it("3. exige image_sha como input obrigatório", () => {
    const inputBlock = dockerPromoteStable.match(
      /image_sha:\n([\s\S]*?)(?=\n {6}\S|\n {4}\S)/,
    );
    expect(inputBlock).not.toBeNull();
    expect(inputBlock![0]).toMatch(/required:\s*true/);
  });

  it("exige migration_status como choice controlado (não texto livre)", () => {
    const inputBlock = dockerPromoteStable.match(
      /migration_status:\n([\s\S]*?)(?=\npermissions:)/,
    );
    expect(inputBlock).not.toBeNull();
    expect(inputBlock![0]).toMatch(/required:\s*true/);
    expect(inputBlock![0]).toMatch(/type:\s*choice/);
    expect(inputBlock![0]).toContain("NO_MIGRATION");
    expect(inputBlock![0]).toContain("MIGRATION_ALREADY_APPLIED");
  });

  it("valida migration_status de novo no job (defesa em profundidade, não só a UI do choice)", () => {
    expect(dockerPromoteStable).toMatch(/case "\$MIGRATION_STATUS" in/);
  });

  it("4. nunca reconstrói a imagem (nenhum docker build/buildx build/build-push-action)", () => {
    const active = stripComments(dockerPromoteStable);
    expect(active).not.toMatch(/docker\s+build/);
    expect(active).not.toMatch(/buildx\s+build/);
    expect(active).not.toContain("build-push-action");
  });

  it("promove via pull → tag → push do MESMO SHA, com verificação de digest", () => {
    expect(dockerPromoteStable).toMatch(
      /docker pull "\$\{IMAGE_REPO\}:\$\{TARGET_SHA\}"/,
    );
    expect(dockerPromoteStable).toMatch(
      /docker tag "\$\{IMAGE_REPO\}:\$\{TARGET_SHA\}" "\$\{IMAGE_REPO\}:stable"/,
    );
    expect(dockerPromoteStable).toMatch(
      /docker push "\$\{IMAGE_REPO\}:stable"/,
    );
    expect(dockerPromoteStable).toMatch(/NEW_DIGEST.*!=.*TARGET_DIGEST/);
  });

  it("confirma CI do SHA via GitHub Checks API antes de promover", () => {
    expect(dockerPromoteStable).toContain("/check-runs");
  });

  it("exclui os próprios check-runs (execução atual E tentativas anteriores) do gate de CI", () => {
    // Regressão: sem isso, (a) a execução atual sempre aparece como
    // "in_progress" enquanto roda, e (b) uma tentativa anterior que falhou
    // (por este mesmo motivo, ou qualquer outro) deixa um check-run
    // "failure" permanentemente associado ao SHA — ambos bloqueiam a
    // promoção para sempre (paradoxo de autorreferência). Filtrar só pela
    // execução atual (ex.: GITHUB_RUN_ID) não basta — precisa ser pelo nome
    // do job, fixo em toda execução deste workflow.
    expect(dockerPromoteStable).toContain('SELF_NAME="Validar e promover');
    expect(dockerPromoteStable).toMatch(/select\(\.name != \$self\)/);
  });

  it("registra TARGET_SHA/TARGET_DIGEST/MIGRATION_STATUS no log, sem imprimir secrets", () => {
    expect(dockerPromoteStable).toContain("TARGET_SHA");
    expect(dockerPromoteStable).toContain("TARGET_DIGEST");
    expect(dockerPromoteStable).toContain("MIGRATION_STATUS");
    expect(dockerPromoteStable).not.toMatch(
      /secrets\.DOCKERHUB_TOKEN\s*\}\}[^\n]*echo/,
    );
  });
});

describe("Fase 1.3C — docker-compose.yml (imagens/labels/rede)", () => {
  it("5. legispro_app usa a imagem :stable", () => {
    const block = extractServiceBlock(dockerCompose, "legispro_app");
    expect(block).toMatch(/<<:\s*\*legispro-image-stable/);
    const anchor = dockerCompose.match(
      /x-legispro-image-stable:[\s\S]*?image:\s*"([^"]+)"/,
    );
    expect(anchor![1]).toMatch(/:stable"?$/);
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
  it("13. docker-promote-stable.yml não faz nenhuma referência à Karine", () => {
    expect(dockerPromoteStable.toLowerCase()).not.toContain("karine");
  });

  it("14. nenhum SSH/deploy para VPS nos workflows de build/promoção", () => {
    for (const content of [dockerPublish, dockerPromoteStable]) {
      expect(content).not.toMatch(/uses:\s*\S*ssh\S*/i);
      expect(content).not.toMatch(/ssh\s+[\w.-]+@[\w.-]+/);
      expect(content).not.toMatch(/appleboy\/ssh-action/i);
    }
  });

  it("15. nenhum secret do Docker Hub hardcoded nos workflows", () => {
    for (const content of [dockerPublish, dockerPromoteStable]) {
      expect(content).not.toMatch(/dckr_pat_[A-Za-z0-9_-]+/);
      // username/password do docker/login-action sempre vêm de secrets.*
      const loginBlocks = content.match(/username:.*\n\s*password:.*/g) ?? [];
      for (const block of loginBlocks) {
        expect(block).toMatch(/secrets\.DOCKERHUB_USER/);
        expect(block).toMatch(/secrets\.DOCKERHUB_TOKEN/);
      }
    }
  });

  it("nenhum dos dois workflows dispara automaticamente em push (só workflow_dispatch)", () => {
    for (const content of [dockerPublish, dockerPromoteStable]) {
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
