import { Hono } from "hono";
import { z } from "zod";
import { notFound } from "../../shared/errors";
import { type ConnectorsRepository, toView } from "./connectors.repository";
import type { ConnectorsService } from "./connectors.service";

/** HTTPS sempre; HTTP só para servidor na própria máquina. */
const serverUrl = z
  .string()
  .trim()
  .url()
  .refine((value) => {
    const url = new URL(value);
    return url.protocol === "https:" || (url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname));
  }, "Use um endereço https (http só para servidor local).");

const createSchema = z.object({ name: z.string().trim().min(1).max(40), url: serverUrl });

export function connectorsRoutes(repo: ConnectorsRepository, service: ConnectorsService) {
  const view = (id: string) => {
    const connector = repo.get(id);
    if (!connector) throw notFound("Conector");
    return toView(connector);
  };

  return new Hono()
    .get("/", (c) => c.json({ connectors: repo.list().map(toView) }))
    .post("/", async (c) => {
      const { name, url } = createSchema.parse(await c.req.json());
      const connector = repo.create(name, url);
      const authorizationUrl = await service.start(connector.id).catch(() => null);
      return c.json({ connector: view(connector.id), authorizationUrl }, 201);
    })
    .post("/:id/connect", async (c) => {
      const authorizationUrl = await service.start(c.req.param("id"));
      return c.json({ connector: view(c.req.param("id")), authorizationUrl });
    })
    .post("/:id/refresh", async (c) => {
      await service.refreshTools(c.req.param("id")).catch(() => undefined);
      return c.json({ connector: view(c.req.param("id")) });
    })
    .delete("/:id", async (c) => {
      if (!(await service.remove(c.req.param("id")))) throw notFound("Conector");
      return c.json({ ok: true });
    });
}

const page = (title: string, message: string): string => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>ConfigIT</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0b0c;color:#ededef;font:15px/1.5 system-ui,sans-serif}
main{max-width:420px;padding:32px}b{display:inline-block;background:#e6dcc4;color:#0b0b0c;font:500 12px ui-monospace,monospace;padding:5px 9px;transform:rotate(-2deg)}
h1{font-size:20px;font-weight:500;margin:18px 0 6px}p{color:#9a9aa1;margin:0}</style></head>
<body><main><b>ConfigIT</b><h1>${title}</h1><p>${message}</p></main></body></html>`;

const callbackSchema = z.object({
  state: z.string().min(1).max(200),
  code: z.string().min(1).max(4000).optional(),
  error: z.string().max(200).optional(),
});

/** Retorno do login no navegador. Público, mas só aceita o `state` que o ConfigIT gerou. */
export function oauthCallbackRoutes(service: ConnectorsService) {
  return new Hono().get("/callback", async (c) => {
    const parsed = callbackSchema.safeParse(c.req.query());
    if (!parsed.success || !parsed.data.code) {
      return c.html(page("Autorização não concluída", "O serviço não devolveu a permissão. Volte ao ConfigIT e tente religar."), 400);
    }
    try {
      const connector = await service.finish(parsed.data.state, parsed.data.code);
      return connector.status === "connected"
        ? c.html(page(`${escapeHtml(connector.name)} ligado`, "Pode fechar esta aba e voltar ao ConfigIT. As ferramentas já estão com os seus agentes."))
        : c.html(page("Quase lá", "A permissão chegou, mas o serviço não respondeu. Volte ao ConfigIT e tente religar."), 502);
    } catch {
      return c.html(page("Autorização desconhecida", "Este link já foi usado ou expirou. Volte ao ConfigIT e tente religar."), 400);
    }
  });
}

const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] as string);
