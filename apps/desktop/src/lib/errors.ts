export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const FRIENDLY: Record<string, string> = {
  UNAUTHORIZED: "A sessão com o servidor local expirou. Feche e abra o ConfigIT de novo.",
  NOT_FOUND: "Esse item não existe mais.",
  INVALID_INPUT: "Confira os dados informados.",
};

export function friendlyError(error: unknown): string {
  if (error instanceof ApiError) return FRIENDLY[error.code] ?? "O servidor local não conseguiu concluir a ação.";
  if (error instanceof TypeError) return "Não foi possível falar com o servidor local.";
  return "Algo deu errado. Tente de novo.";
}
