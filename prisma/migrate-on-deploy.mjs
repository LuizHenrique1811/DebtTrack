// Aplica as migrations pendentes quando a Vercel publica em produção.
// Roda no fim do `pnpm build`, para não mexer no banco se o build falhar. Em
// previews, no CI e no computador de quem desenvolve, não faz nada.
//
// Se a migration falhar, o build falha junto e a versão anterior continua no ar.

import { spawnSync } from "node:child_process";

const TIMEOUT_MS = 2 * 60 * 1000;

if (process.env.VERCEL_ENV !== "production") {
    console.log("Migrations: só rodam na publicação em produção da Vercel.");
    process.exit(0);
}

const result = spawnSync("pnpm exec prisma migrate deploy", {
    shell: true,
    stdio: "inherit",
    timeout: TIMEOUT_MS,
});

if (result.status !== 0) {
    console.error("Migrations: falharam ou passaram do tempo limite. A publicação foi interrompida.");
    process.exit(1);
}
