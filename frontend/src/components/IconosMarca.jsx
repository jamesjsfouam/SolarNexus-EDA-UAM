// Iconos propios del dominio (marca/svg/iconos): retícula 24, trazo 2 (1,5 a 16 px), compatibles con Lucide.
function Base({ d, size = 24, strokeWidth = 2, ...resto }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={size <= 16 ? 1.5 : strokeWidth} strokeLinecap="round" strokeLinejoin="round" {...resto}>
      <path d={d} />
    </svg>
  )
}

const BATERIA = 'M4 7h14a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM22 11v2'

export function IconoTorreRed(p) { return <Base {...p} d="M7 22L12 3l5 19M5 8h14M8 14h8M8.6 14L15 22M15.4 14L9 22" /> }
export function IconoNodoDC(p) { return <Base {...p} d="M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6zM5 3a2 2 0 1 0 0 4a2 2 0 1 0 0-4zM19 3a2 2 0 1 0 0 4a2 2 0 1 0 0-4zM12 19a2 2 0 1 0 0 4a2 2 0 1 0 0-4zM9.9 9.9L6.4 6.4M14.1 9.9l3.5-3.5M12 15v4" /> }
export function IconoPronostico(p) { return <Base {...p} d="M3 20h18M4 16l4-4 3 2 2.5-2.5M16 9l1.5-1.5M19.5 5.5L21 4" /> }
export function IconoAlertaPico(p) { return <Base {...p} d="M2 20l5-6 3 3 4-11 4 14M20 3v4M20 10v.01" /> }
export function IconoBateriaCargando(p) { return <Base {...p} d={`${BATERIA}M12 9l-3 3h4l-3 3`} /> }
export function IconoBateriaDescargando(p) { return <Base {...p} d={`${BATERIA}M6 12h8M11 9l3 3-3 3`} /> }
export function IconoSol(p) { return <Base {...p} d="M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" /> }
export function IconoTermometro(p) { return <Base {...p} d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0zM12 10v7" /> }
export function IconoHumedad(p) { return <Base {...p} d="M12 2.7c-2.5 3.3-6 7.4-6 11.3a6 6 0 0 0 12 0c0-3.9-3.5-8-6-11.3zM9 14.5a3 3 0 0 0 3 3" /> }
export function IconoEdificio(p) { return <Base {...p} d="M4 21V4a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v17M15 9h4a1 1 0 0 1 1 1v11M2 21h20M8 7h3M8 11h3M8 15h3" /> }
