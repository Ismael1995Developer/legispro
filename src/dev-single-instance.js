// eslint-disable-next-line @typescript-eslint/no-require-imports
const net = require("net");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { spawn } = require("child_process");

// 3200 por padrão: o painel da LeadForge usa a 3000 no mesmo computador
// (Feature-030.1). `PORT` no ambiente troca.
const PORT = Number(process.env.PORT) || 3200;
const HOST = "127.0.0.1";
// SEC-023: o Next escuta só nesta máquina, salvo LEGISPRO_DEV_HOST.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { resolveDevHost } = require("./dev-host");
const DEV = resolveDevHost(process.env);

function startNextDev() {
  if (DEV.exposed) {
    console.warn(
      `[dev] ATENÇÃO: servidor aberto na rede (${DEV.host}:${PORT}). Qualquer máquina da rede local acessa public/ e a API.`,
    );
  }
  // Use npx to start next dev in a cross-platform way via a shell.
  // Using shell:true avoids spawn EINVAL on Windows when resolving npx.exe/.cmd.
  // Prefer to use local project installation without auto-installing different Next versions.
  // `--no-install` makes npx fail if `next` is not installed locally, avoiding accidental installation.
  const child = spawn(
    "npx",
    ["--no-install", "next", "dev", "-p", String(PORT), "-H", DEV.host],
    {
      stdio: "inherit",
      shell: true,
    },
  );

  child.on("error", (err) => {
    console.error(
      "[dev] Falha ao iniciar next via npx --no-install:",
      err.message,
    );
    console.error(
      "[dev] Verifique se 'next' está instalado localmente. Execute: npm install",
    );
    process.exit(1);
  });

  child.on("exit", (code) => {
    process.exit(code ?? 0);
  });
}

const server = net.createServer();

server.once("error", (error) => {
  if (error && error.code === "EADDRINUSE") {
    console.error(
      `[dev] Porta ${PORT} já está em uso. Feche a outra instância de "npm run dev" antes de iniciar novamente.`,
    );
    process.exit(1);
  }

  console.error("[dev] Falha ao validar porta de desenvolvimento:", error);
  process.exit(1);
});

server.once("listening", () => {
  server.close(() => {
    startNextDev();
  });
});

server.listen(PORT, HOST);
