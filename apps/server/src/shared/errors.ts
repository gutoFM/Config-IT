import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { ZodError } from "zod";

export class AppError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const unauthorized = () => new AppError(401, "UNAUTHORIZED", "Credencial ausente ou inválida.");
export const notFound = (what: string) => new AppError(404, "NOT_FOUND", `${what} não encontrado.`);

export function handleError(error: Error, c: Context): Response {
  if (error instanceof AppError) {
    return c.json({ error: { code: error.code, message: error.message } }, error.status);
  }
  if (error instanceof ZodError) {
    return c.json({ error: { code: "INVALID_INPUT", message: "Dados inválidos.", issues: error.issues } }, 400);
  }
  console.error("[server]", error);
  return c.json({ error: { code: "INTERNAL", message: "Erro interno no servidor." } }, 500);
}
