import { useId } from 'react'

// Geometría del manual de marca (retícula 64 × 64): sol r7 separado del trazo y dos arcos r12.
const SOL = { cx: 44, cy: 16, r: 7 }
const TRAZO = 'M30 8A12 12 0 0 0 30 32A12 12 0 1 1 18 44'
const LOGOTIPO = 'M10.5 7A7.5 7.5 0 0 0 10.5 22A7.5 7.5 0 1 1 3 29.5M29 27A10 10 0 1 0 49 27A10 10 0 1 0 29 27M60 7V37M71 27A10 10 0 1 0 91 27A10 10 0 1 0 71 27M91 17V37M102 37V17M102 27A10 10 0 0 1 112 17M121 37V7L143 37V7M154 27H174A10 10 0 1 0 171.07 34.07M184 17L202 37M202 17L184 37M212 17V27A10 10 0 0 0 232 27M232 17V37M248 17A5 5 0 0 0 248 27A5 5 0 1 1 243 32'

function Degradado({ id }) {
  return (
    <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="6" y1="58" x2="58" y2="6">
      <stop offset="0" style={{ stopColor: 'var(--logo-grad-start)' }} />
      <stop offset="1" style={{ stopColor: 'var(--logo-grad-end)' }} />
    </linearGradient>
  )
}

/** Isotipo Flujo DC. `plano` lo pinta en el color de acento (por debajo de 24 px, siempre plano). */
export function Isotipo({ size = 32, plano = false, className = '' }) {
  const id = `iso${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const color = plano ? 'var(--color-accent)' : `url(#${id})`
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      {!plano && <defs><Degradado id={id} /></defs>}
      <circle cx={SOL.cx} cy={SOL.cy} r={SOL.r} fill={color} />
      <path d={TRAZO} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" />
    </svg>
  )
}

/** Logotipo horizontal: alto 28–32 px en cabecera (24 px en móvil). Lleva su propio nombre accesible. */
export function Logo({ alto = 28, className = '' }) {
  const id = `logo${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  return (
    <svg className={`logo ${className}`} height={alto} width={(alto * 317) / 72} viewBox="0 0 317 72" role="img" aria-label="SolarNexus">
      <defs><Degradado id={id} /></defs>
      <g transform="translate(-15 0) scale(1.125)">
        <circle cx={SOL.cx} cy={SOL.cy} r={SOL.r} fill={`url(#${id})`} />
        <path d={TRAZO} fill="none" stroke={`url(#${id})`} strokeWidth="9" strokeLinecap="round" />
      </g>
      <path transform="translate(61 14)" d={LOGOTIPO} fill="none" stroke="var(--logo-ink)" strokeWidth="6"
        strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Logotipo apilado (manual p. 08 y 11): portadas, pantalla de carga y acceso. Ancho mínimo 72 px. */
export function LogoApilado({ ancho = 180, className = '' }) {
  const id = `apil${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  return (
    <svg className={`logo ${className}`} width={ancho} height={(ancho * 144) / 256} viewBox="0 0 256 144" role="img" aria-label="SolarNexus">
      <defs><Degradado id={id} /></defs>
      <g transform="translate(79.6 -5) scale(1.5)">
        <circle cx={SOL.cx} cy={SOL.cy} r={SOL.r} fill={`url(#${id})`} />
        <path d={TRAZO} fill="none" stroke={`url(#${id})`} strokeWidth="9" strokeLinecap="round" />
      </g>
      <path transform="translate(0 103.75)" d={LOGOTIPO} fill="none" stroke="var(--logo-ink)" strokeWidth="6"
        strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/**
 * Fondo de marca (manual, p. 25–26): degradado azul noche, 5 manchas de aurora, retícula de puntos 5 %,
 * grano 3 % y el isotipo gigante como marca de agua (el mismo patrón de las portadillas del manual).
 */
export function Aurora() {
  return (
    <div className="aurora" aria-hidden="true">
      <i /><i /><i /><i /><i />
      <svg className="aurora-isotipo" viewBox="0 0 64 64">
        <circle cx={SOL.cx} cy={SOL.cy} r={SOL.r} />
        <path d={TRAZO} fill="none" strokeWidth="9" strokeLinecap="round" />
      </svg>
      <div className="aurora-puntos" />
      <div className="aurora-grano" />
    </div>
  )
}
