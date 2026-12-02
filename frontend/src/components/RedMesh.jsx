import { kwh, num1, usd } from '../formato.js'

// Plano real del campus (m; x al este, y al sur) encuadrado en la zona con paneles.
const W = 560
const H = 600
const R = 12
const VISTA = { x0: 125, y0: -12, x1: 380, y1: 272 }
const ESC = Math.min((W - 40) / (VISTA.x1 - VISTA.x0), (H - 40) / (VISTA.y1 - VISTA.y0))
const px = ([x, y]) => [20 + (x - VISTA.x0) * ESC, 20 + (y - VISTA.y0) * ESC]
const puntos = (poly) => poly.map((q) => px(q).map((v) => v.toFixed(1)).join(',')).join(' ')

// Dónde va el rótulo de cada nodo para que no tape a sus vecinos: [dx, dy, alineación].
const ROTULO = {
  'Acceso norte': [0, 32, 'middle'], 'Parqueo este': [0, -20, 'middle'], 'Parqueo del Edificio C': [0, -20, 'middle'],
  'Edificio N': [18, -10, 'start'], 'Parqueo sur': [18, 12, 'start'], 'Edificio O': [-18, 5, 'end'], 'Copérnico': [0, 32, 'middle'],
}

// λ muy pequeños salen como −0,000 del solver: se muestran como 0.
const lambda = (resultado, nombre) => Math.max(0, Math.round((resultado.shadow_prices[nombre] ?? 0) * 1000) / 1000)

/** Red mesh DC sobre el plano de paneles: cada nodo es un grupo de paneles en su posición real. */
export default function RedMesh({ red, resultado, plano }) {
  const pos = Object.fromEntries(red.nodes.map((n) => {
    const c = plano.centros[n.name]
    const [x, y] = px([c.x, c.y])
    return [n.name, { x, y }]
  }))
  const flujo = Object.fromEntries(resultado.flows.map((f) => [`${f.origin}→${f.destination}`, f.energy_kwh]))
  const cerrado = new Set(resultado.switches_closed.map((s) => `${s.origin}→${s.destination}`))
  const activos = resultado.flows.filter((f) => cerrado.has(`${f.origin}→${f.destination}`) && f.energy_kwh > 0.05)
  const maxFlujo = Math.max(1, ...activos.map((f) => f.energy_kwh))

  return (
    <>
      <svg className="mesh-svg mesh-plano" viewBox={`0 0 ${W} ${H}`} role="img"
        aria-label="Plano de la red mesh DC: grupos de paneles del campus y la energía que se pasan">
        <defs>
          <marker id="flecha" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="var(--s-solar)" />
          </marker>
          <clipPath id="vista-mesh"><rect x="0" y="0" width={W} height={H} rx="16" /></clipPath>
        </defs>
        <g clipPath="url(#vista-mesh)" aria-hidden="true">
          <polygon className="plano-campus" points={puntos(plano.campus)} />
          {plano.sitios.filter((s) => s.huella).map((s) => <polygon key={`h-${s.id}`} className="plano-huella" points={puntos(s.huella)} />)}
          {plano.sitios.flatMap((s) => s.arreglos.map((q, i) => <polygon key={`${s.id}-${i}`} className="plano-panel" points={puntos(q)} />))}
        </g>
        {red.links.map((l) => {
          const a = pos[l.origin]
          const b = pos[l.destination]
          const dx = b.x - a.x
          const dy = b.y - a.y
          const len = Math.hypot(dx, dy)
          const [ux, uy] = [dx / len, dy / len]
          const clave = `${l.origin}→${l.destination}`
          const activo = cerrado.has(clave)
          return (
            <g key={clave}>
              <line className={`enlace ${activo ? '' : 'abierto'}`} markerEnd={activo ? 'url(#flecha)' : undefined}
                strokeWidth={activo ? 1.5 + 4 * ((flujo[clave] ?? 0) / maxFlujo) : undefined}
                x1={a.x + ux * R} y1={a.y + uy * R} x2={b.x - ux * (R + 4)} y2={b.y - uy * (R + 4)} />
            </g>
          )
        })}
        {red.nodes.map((n) => {
          const p = pos[n.name]
          const [dx, dy, ancla] = ROTULO[n.name] ?? [0, -30, 'middle']
          return (
            <g key={n.name}>
              <circle className={`nodo ${n.demand_kwh > 0 ? 'consume' : ''}`} cx={p.x} cy={p.y} r={R} />
              <text className="nodo-nombre" x={p.x + dx} y={p.y + dy} textAnchor={ancla}>{n.name}</text>
            </g>
          )
        })}
      </svg>
      {activos.length > 0 && (
        <ul className="mesh-flujos" aria-label="Energía que se pasan los grupos por enlaces DC">
          {activos.map((f) => (
            <li key={`${f.origin}→${f.destination}`}>
              <span>{f.origin} → {f.destination}</span><span className="mono">{num1(f.energy_kwh)} kWh</span>
            </li>
          ))}
        </ul>
      )}
      <div className="tabla-scroll">
        <table>
          <thead>
            <tr>
              <th>Grupo de paneles</th><th>Genera (kWh)</th><th>Consume (kWh)</th>
              <th>Desde inversor central (kWh)</th><th>Sobra (kWh)</th><th>Precio sombra λ (USD/kWh)</th>
            </tr>
          </thead>
          <tbody>
            {red.nodes.map((n) => (
              <tr key={n.name}>
                <td>{n.name}</td>
                <td>{kwh(n.generation_kwh)}</td>
                <td>{kwh(n.demand_kwh)}</td>
                <td>{num1(resultado.central_supply_kwh[n.name] ?? 0)}</td>
                <td>{num1(resultado.curtailment_kwh?.[n.name] ?? 0)}</td>
                <td>{usd(lambda(resultado, n.name))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
