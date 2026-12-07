/**
 * Valida e higieniza URLs externas contra injeção de protocolos perigosos (javascript:, data:, vbscript:).
 */
export function sanitizeHttpUrl(
  rawUrl: string | null | undefined
): { url: string | null; error?: string } {
  const trimmed = (rawUrl ?? "").trim();
  if (!trimmed) return { url: null };

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return {
        url: null,
        error: "A URL precisa começar com https:// ou http://.",
      };
    }
    return { url: parsed.toString() };
  } catch {
    return {
      url: null,
      error: "URL inválida. Copie o endereço completo da barra do navegador.",
    };
  }
}

/**
 * Proteção contra Open Redirect em callbacks de autenticação.
 * Permite apenas caminhos relativos internos (ex.: "/edital", "/onboarding").
 */
export function sanitizeRedirectPath(rawPath: string | null | undefined): string {
  const trimmed = (rawPath ?? "").trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return "/";
  }
  // Bloqueia tentativas de backslash ou esquema embutido
  if (trimmed.includes("\\") || /^\/[a-zA-Z]+:/.test(trimmed)) {
    return "/";
  }
  return trimmed;
}
