import { createApp } from "./app";
import { loadConfig } from "./config/env";
import { openDatabase } from "./db/connection";

// Tudo que o servidor criar (banco, WAL, pastas) nasce visível só para o dono.
process.umask(0o077);

const config = loadConfig();
const db = openDatabase(config.dbPath);
const app = createApp({ db, adminToken: config.adminToken, skillDirs: config.skillDirs, publicUrl: `http://127.0.0.1:${config.port}` });

const server = Bun.serve({ hostname: "127.0.0.1", port: config.port, fetch: app.fetch });
console.log(`[configit] servidor em http://127.0.0.1:${server.port}`);

function shutdown(): never {
  server.stop();
  db.close();
  process.exit(0);
}

for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, shutdown);

// Quando roda dentro do app desktop, o fim do stdin significa que o app fechou (ou travou).
if (process.env.CONFIGIT_PARENT_STDIN === "1") {
  (async () => {
    for await (const _ of Bun.stdin.stream()) {
      // descarta: só interessa o fim do stream
    }
    shutdown();
  })();
}
