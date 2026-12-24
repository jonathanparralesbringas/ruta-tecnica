interface LogoProps {
  nombre?: string;
}

/** Marca: un camino con un punto de destino. */
export function Logo({ nombre = 'Ruta Técnica' }: LogoProps) {
  return (
    <span className="rt-logo">
      <svg width="30" height="30" viewBox="0 0 32 32" role="img" aria-label="" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="var(--rt-ink)" />
        <path
          d="M9 23c0-5 5-4 7-7s-2-6 2-8"
          fill="none"
          stroke="#fff"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="22.5" cy="8.5" r="3.2" fill="var(--rt-primary-bright)" />
      </svg>
      {nombre}
    </span>
  );
}
