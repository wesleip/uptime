// Configuração de marca do projeto. O usuário final pode sobrescrever
// qualquer campo via /brand/config.json (montado como volume no container).

export interface BrandConfig {
  /** Nome do produto exibido na UI e no título da aba. */
  name: string;
  /** Cor de destaque (hex). Deriva as variantes dark/light. */
  primaryColor: string;
  /** Caminho (URL) do logo completo. Vazio = logo padrão embutido. */
  logo?: string;
  /** Caminho (URL) do logo completo para o modo escuro. */
  logoDark?: string;
  /** Caminho (URL) do ícone quadrado (favicon). Vazio = ícone padrão. */
  icon?: string;
}

export const DEFAULT_BRAND: BrandConfig = {
  name: "Uptime Monitor",
  primaryColor: "#6366F1",
};

export const BRAND_CONFIG_URL = "/brand/config.json";

/** Lê e valida o conteúdo de /brand/config.json. */
export function parseBrandConfig(data: unknown): BrandConfig {
  if (!data || typeof data !== "object") return DEFAULT_BRAND;
  const raw = data as Record<string, unknown>;
  const str = (value: unknown) =>
    typeof value === "string" && value.trim() ? value.trim() : undefined;
  return {
    name: str(raw.name) ?? DEFAULT_BRAND.name,
    primaryColor: str(raw.primaryColor) ?? DEFAULT_BRAND.primaryColor,
    logo: str(raw.logo),
    logoDark: str(raw.logoDark),
    icon: str(raw.icon),
  };
}

/** Caminhos relativos dentro de /brand/ viram URLs absolutas do mesmo diretório. */
export function resolveBrandAsset(path: string): string {
  if (/^(https?:)?\/\//.test(path) || path.startsWith("/")) return path;
  return `/brand/${path}`;
}

/** Escurece (fator < 1) ou clareia (fator > 1) uma cor hex de 6 dígitos. */
export function shade(hex: string, factor: number): string {
  const raw = hex.replace("#", "").trim();
  const full = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return hex;
  const value = parseInt(full, 16);
  const channel = (c: number) =>
    Math.max(0, Math.min(255, Math.round(factor > 1 ? c + (255 - c) * (factor - 1) : c * factor)));
  const r = channel((value >> 16) & 255);
  const g = channel((value >> 8) & 255);
  const b = channel(value & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}
