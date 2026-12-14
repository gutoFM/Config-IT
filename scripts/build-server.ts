// Compila o servidor num executável único e coloca onde o Tauri espera o sidecar:
// apps/desktop/src-tauri/binaries/configit-server-<target-triple>[.exe]
import { $ } from "bun";
import { join } from "node:path";

const BUN_TARGETS: Record<string, string> = {
  "aarch64-apple-darwin": "bun-darwin-arm64",
  "x86_64-apple-darwin": "bun-darwin-x64",
  "x86_64-unknown-linux-gnu": "bun-linux-x64",
  "aarch64-unknown-linux-gnu": "bun-linux-arm64",
  "x86_64-pc-windows-msvc": "bun-windows-x64",
};

const root = join(import.meta.dir, "..");
const hostTriple = (await $`rustc --print host-tuple`.text()).trim();
const triple = process.argv.find((arg) => arg.startsWith("--target="))?.slice(9) ?? hostTriple;
const bunTarget = BUN_TARGETS[triple];
if (!bunTarget) throw new Error(`Alvo não suportado: ${triple}`);

const ext = triple.includes("windows") ? ".exe" : "";
const outfile = join(root, "apps/desktop/src-tauri/binaries", `configit-server-${triple}${ext}`);

await $`bun build --compile --minify --target=${bunTarget} ${join(root, "apps/server/src/index.ts")} --outfile ${outfile}`;
console.log(`[build-server] ${outfile}`);
