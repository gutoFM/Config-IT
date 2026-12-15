import type { OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import type { OAuthClientInformationMixed, OAuthClientMetadata, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";
import { randomBytes } from "node:crypto";
import type { ConnectorsRepository } from "./connectors.repository";

/**
 * Provedor OAuth de um conector, guardado no banco. O SDK do MCP faz a descoberta,
 * o registro automático do cliente, o PKCE e a renovação; aqui só se guarda e devolve.
 */
export class StoredOAuthProvider implements OAuthClientProvider {
  /** Preenchido quando o servidor pede login no navegador. */
  authorizationUrl: URL | null = null;

  constructor(
    private readonly repo: ConnectorsRepository,
    private readonly connectorId: string,
    private readonly callbackUrl: string,
  ) {}

  get redirectUrl(): string {
    return this.callbackUrl;
  }

  get clientMetadata(): OAuthClientMetadata {
    return {
      client_name: "ConfigIT",
      redirect_uris: [this.callbackUrl],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    };
  }

  /** `state` aleatório por tentativa: o retorno do navegador só é aceito com ele. */
  state(): string {
    const state = randomBytes(24).toString("base64url");
    this.repo.patch(this.connectorId, { oauthState: state });
    return state;
  }

  clientInformation(): OAuthClientInformationMixed | undefined {
    return this.repo.get(this.connectorId)?.clientInfo ?? undefined;
  }

  saveClientInformation(info: OAuthClientInformationMixed): void {
    this.repo.patch(this.connectorId, { clientInfo: info });
  }

  tokens(): OAuthTokens | undefined {
    return this.repo.get(this.connectorId)?.tokens ?? undefined;
  }

  saveTokens(tokens: OAuthTokens): void {
    this.repo.patch(this.connectorId, { tokens });
  }

  redirectToAuthorization(url: URL): void {
    this.authorizationUrl = url;
  }

  saveCodeVerifier(verifier: string): void {
    this.repo.patch(this.connectorId, { codeVerifier: verifier });
  }

  codeVerifier(): string {
    const verifier = this.repo.get(this.connectorId)?.codeVerifier;
    if (!verifier) throw new Error("Verificador PKCE ausente: comece a autorização de novo.");
    return verifier;
  }

  invalidateCredentials(scope: "all" | "client" | "tokens" | "verifier"): void {
    if (scope === "all" || scope === "client") this.repo.patch(this.connectorId, { clientInfo: null });
    if (scope === "all" || scope === "tokens") this.repo.patch(this.connectorId, { tokens: null });
    if (scope === "all" || scope === "verifier") this.repo.patch(this.connectorId, { codeVerifier: null });
  }
}
