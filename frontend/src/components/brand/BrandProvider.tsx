import { useEffect, useState } from "react";
import {
  BRAND_CONFIG_URL,
  DEFAULT_BRAND,
  parseBrandConfig,
  resolveBrandAsset,
  shade,
  type BrandConfig,
} from "../../config/brand";
import { BrandContext } from "../../contexts/brand";

function applyBrand(brand: BrandConfig) {
  const root = document.documentElement.style;
  root.setProperty("--color-primary", brand.primaryColor);
  root.setProperty("--color-primary-dark", shade(brand.primaryColor, 0.82));
  root.setProperty("--color-primary-light", shade(brand.primaryColor, 1.35));
  document.title = brand.name;
  if (brand.icon) {
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (link) link.href = resolveBrandAsset(brand.icon);
  }
}

export function BrandProvider({ children }: { children: React.ReactNode }) {
  const [brand, setBrand] = useState<BrandConfig>(DEFAULT_BRAND);

  useEffect(() => {
    let cancelled = false;
    fetch(BRAND_CONFIG_URL, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const next = parseBrandConfig(data);
        setBrand(next);
        applyBrand(next);
      })
      .catch(() => {
        // Sem /brand/config.json: mantém a marca padrão do projeto.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <BrandContext.Provider
      value={{ ...brand, isCustom: brand.primaryColor !== DEFAULT_BRAND.primaryColor }}
    >
      {children}
    </BrandContext.Provider>
  );
}
