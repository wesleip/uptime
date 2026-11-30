import { createContext, useContext } from "react";
import { DEFAULT_BRAND, type BrandConfig } from "../config/brand";

export interface BrandContextValue extends BrandConfig {
  /** Indica que a marca difere do padrão do projeto. */
  isCustom: boolean;
}

export const BrandContext = createContext<BrandContextValue>({
  ...DEFAULT_BRAND,
  isCustom: false,
});

export function useBrand() {
  return useContext(BrandContext);
}
