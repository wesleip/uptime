import { useTheme } from "../../contexts/ThemeContext";
import { useBrand } from "../../contexts/brand";
import { resolveBrandAsset } from "../../config/brand";

/** Marca padrão do projeto: pulso de uptime num quadrado arredondado. */
export function BrandMark({ size = 32 }: { size?: number }) {
  const { icon } = useBrand();
  if (icon) {
    return (
      <img src={resolveBrandAsset(icon)} alt="" style={{ height: size }} aria-hidden="true" />
    );
  }
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect x="1" y="1" width="30" height="30" rx="8" fill="var(--color-primary)" />
      <path
        d="M6 17h5l2.5-6 4 12 3-8H26"
        stroke="#ffffff"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Logo do produto. Usa a imagem configurada em /brand/config.json quando
 * existir; caso contrário, mostra a marca padrão com o nome do produto.
 */
export default function BrandLogo({
  size = 32,
  showName = true,
  className = "",
}: {
  size?: number;
  showName?: boolean;
  className?: string;
}) {
  const { name, logo, logoDark } = useBrand();
  const { dark } = useTheme();

  const src = dark && logoDark ? logoDark : logo;
  if (src) {
    return (
      <img
        src={resolveBrandAsset(src)}
        alt={name}
        style={{ height: size }}
        className={className}
      />
    );
  }

  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <BrandMark size={size} />
      {showName && (
        <span
          className="font-bold tracking-tight text-secondary"
          style={{ fontSize: Math.round(size * 0.58) }}
        >
          {name}
        </span>
      )}
    </span>
  );
}
