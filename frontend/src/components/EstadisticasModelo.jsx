import { useEffect, useRef, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CircleCheck, Download, OctagonAlert, RefreshCw, TriangleAlert, X } from 'lucide-react'
import { cargarEstadisticas } from '../api.js'
import { kwh } from '../formato.js'

// Números con el formato del manual (coma decimal) y los decimales fijos de la salida de EViews.
const nfs = {}
function n(v, d = 4) {
  if (v === null || v === undefined) return '—'
  nfs[d] ??= new Intl.NumberFormat('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always', signDisplay: 'negative' })
  return nfs[d].format(v)
}
const prob = (p) => (p === null || p === undefined ? '—' : p < 0.0001 ? '0,0000' : n(p, 4))

const PESTANAS = [
  { id: 'ecuacion', nombre: 'Ecuación' },
  { id: 'residuos', nombre: 'Residuos' },
  { id: 'ajuste', nombre: 'Real vs. ajustado' },
  { id: 'tb', nombre: 'Selección de Tb' },
  { id: 'evaluacion', nombre: 'Evaluación' },
]
const EJE = { fill: 'var(--text-2)', fontSize: 11, fontFamily: 'var(--font-mono)' }

function Fila({ a, b }) {
  return <div className="eq-fila"><span>{a}</span><span className="tabular">{b}</span></div>
}

function Ecuacion({ d }) {
  const [cov, setCov] = useState('hac')
  const r = d.resumen
  return (
    <>
      <div className="eq-cabecera mono">
        <Fila a="Variable dependiente" b={d.variable_dependiente} />
        <Fila a="Método" b={d.metodo} />
        <Fila a="Muestra" b={`${d.muestra.desde} — ${d.muestra.hasta}`} />
        <Fila a="Observaciones incluidas" b={kwh(d.muestra.observaciones)} />
        <Fila a="Covarianza de los coeficientes" b={cov === 'hac' ? d.covarianza_hac : 'MCO (homocedástica)'} />
      </div>
      <div className="eq-conmutador" role="radiogroup" aria-label="Errores estándar">
        <button type="button" role="radio" aria-checked={cov === 'hac'} className={cov === 'hac' ? 'activo' : ''} onClick={() => setCov('hac')}>HAC Newey-West</button>
        <button type="button" role="radio" aria-checked={cov === 'mco'} className={cov === 'mco' ? 'activo' : ''} onClick={() => setCov('mco')}>MCO</button>
      </div>
      <div className="tabla-scroll eq-tabla">
        <table>
          <caption className="solo-lectores">Coeficientes del modelo 3P</caption>
          <thead><tr><th scope="col">Variable</th><th scope="col">Coeficiente</th><th scope="col">Error est.</th><th scope="col">Estadístico t</th><th scope="col">Prob.</th></tr></thead>
          <tbody>
            {d.coeficientes.map((c) => (
              <tr key={c.variable}>
                <td className="mono">{c.variable}</td><td>{n(c.coeficiente, 6)}</td>
                <td>{n(c[cov].error_estandar, 6)}</td><td>{n(c[cov].t, 4)}</td>
                <td className={c[cov].p < 0.05 ? 'p-sig' : 'p-nosig'}>{prob(c[cov].p)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="eq-resumen mono">
        <div>
          <Fila a="R²" b={n(r.r2, 6)} />
          <Fila a="R² ajustado" b={n(r.r2_ajustado, 6)} />
          <Fila a="Error est. de la regresión" b={n(r.error_estandar_regresion, 6)} />
          <Fila a="Suma de cuadrados de residuos" b={n(r.suma_cuadrados_residuos, 4)} />
          <Fila a="Log verosimilitud" b={n(r.log_verosimilitud, 3)} />
          <Fila a="Estadístico F" b={n(r.estadistico_f, 2)} />
          <Fila a="Prob(F)" b={prob(r.prob_f)} />
        </div>
        <div>
          <Fila a="Media var. dependiente" b={n(r.media_dependiente, 6)} />
          <Fila a="D.E. var. dependiente" b={n(r.de_dependiente, 6)} />
          <Fila a="Criterio de Akaike" b={n(r.akaike, 6)} />
          <Fila a="Criterio de Schwarz" b={n(r.schwarz, 6)} />
          <Fila a="Criterio de Hannan-Quinn" b={n(r.hannan_quinn, 6)} />
          <Fila a="Durbin-Watson" b={n(r.durbin_watson, 6)} />
          <Fila a="Factor de Duan" b={n(d.factor_duan, 6)} />
        </div>
      </div>
      <p className="eq-sustituida mono">{d.ecuacion}</p>
    </>
  )
}

function Veredicto({ rechaza, siNo }) {
  return rechaza
    ? <span className="pill pill-aviso"><TriangleAlert size={14} aria-hidden="true" />{siNo[0]}</span>
    : <span className="pill pill-ok"><CircleCheck size={14} aria-hidden="true" />{siNo[1]}</span>
}

function Residuos({ d }) {
  const s = d.descriptivos_residuos
  const hist = d.histograma_residuos.map((h) => ({ ...h, centro: (h.desde + h.hasta) / 2 }))
  const maxAc = Math.max(0.05, ...d.correlograma.map((c) => Math.abs(c.ac)))
  const banda = 2 / Math.sqrt(s.observaciones)
  return (
    <>
      <h3 className="eq-titulo">Pruebas sobre los residuos</h3>
      <div className="tabla-scroll eq-tabla">
        <table>
          <thead><tr><th scope="col">Prueba</th><th scope="col">Hipótesis nula</th><th scope="col">Estadístico</th><th scope="col">Prob.</th><th scope="col">Al 5 %</th></tr></thead>
          <tbody>
            {d.pruebas_residuos.map((p) => (
              <tr key={p.nombre}>
                <td>{p.nombre}</td><td className="izq">{p.hipotesis_nula}</td><td>{n(p.estadistico, 4)}</td><td>{prob(p.p)}</td>
                <td><Veredicto rechaza={p.rechaza_5pct} siNo={['Se rechaza', 'No se rechaza']} /></td>
              </tr>
            ))}
            <tr><td>Durbin-Watson</td><td className="izq">sin autocorrelación de orden 1 (≈ 2)</td><td>{n(d.resumen.durbin_watson, 4)}</td><td>—</td>
              <td><Veredicto rechaza={d.resumen.durbin_watson < 1.5 || d.resumen.durbin_watson > 2.5} siNo={['Fuera de 1,5–2,5', 'Dentro de 1,5–2,5']} /></td></tr>
          </tbody>
        </table>
      </div>
      {d.avisos.length > 0 && <ul className="eq-avisos">{d.avisos.map((a) => <li key={a}><TriangleAlert size={16} aria-hidden="true" />{a}</li>)}</ul>}

      <div className="eq-histo">
        <div className="placa-grafico eq-grafico">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={hist} margin={{ top: 12, right: 12, bottom: 4, left: 0 }} barCategoryGap={1}>
              <CartesianGrid stroke="var(--grid)" vertical={false} />
              <XAxis dataKey="centro" tick={EJE} tickFormatter={(v) => n(v, 2)} axisLine={{ stroke: 'var(--grid)' }} tickLine={false} interval={4} />
              <YAxis tick={EJE} axisLine={false} tickLine={false} width={44} />
              <Tooltip cursor={{ fill: 'var(--grid)' }} content={({ active, payload }) => active && payload?.length ? (
                <div className="tooltip"><div className="t-title">{n(payload[0].payload.desde, 3)} a {n(payload[0].payload.hasta, 3)}</div>
                  <div className="t-row"><span>Horas</span><span>{kwh(payload[0].payload.n)}</span></div></div>) : null} />
              <Bar dataKey="n" fill="var(--color-data-extra)" radius={[2, 2, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="eq-cabecera mono eq-descriptivos">
          <Fila a="Media" b={n(s.media, 6)} />
          <Fila a="Mediana" b={n(s.mediana, 6)} />
          <Fila a="Máximo" b={n(s.maximo, 6)} />
          <Fila a="Mínimo" b={n(s.minimo, 6)} />
          <Fila a="Desv. estándar" b={n(s.desviacion, 6)} />
          <Fila a="Asimetría" b={n(s.asimetria, 6)} />
          <Fila a="Curtosis" b={n(s.curtosis, 6)} />
          <Fila a="Jarque-Bera" b={n(s.jarque_bera, 4)} />
          <Fila a="Probabilidad" b={prob(s.prob_jarque_bera)} />
        </div>
      </div>

      <h3 className="eq-titulo">Correlograma de los residuos <span className="sub">banda ±2/√T = ±{n(banda, 3)}</span></h3>
      <div className="tabla-scroll eq-tabla eq-correlograma">
        <table>
          <thead><tr><th scope="col">Rezago</th><th scope="col">Autocorrelación</th><th scope="col">AC</th><th scope="col">PAC</th><th scope="col">Q</th><th scope="col">Prob.</th></tr></thead>
          <tbody>
            {d.correlograma.map((c) => (
              <tr key={c.rezago}>
                <td className="mono">{c.rezago}</td>
                <td className="izq">
                  <span className="ac-barra" aria-hidden="true">
                    <i style={{ left: c.ac < 0 ? `${50 - (Math.abs(c.ac) / maxAc) * 50}%` : '50%', width: `${(Math.abs(c.ac) / maxAc) * 50}%`,
                      background: Math.abs(c.ac) > banda ? 'var(--color-warn)' : 'var(--color-data-grid)' }} />
                  </span>
                </td>
                <td>{n(c.ac, 3)}</td><td>{n(c.pac, 3)}</td><td>{n(c.q, 2)}</td><td>{prob(c.p)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

function Ajuste({ d }) {
  const datos = d.real_ajustado_diario.map((p, i) => ({ ...p, i }))
  const tick = (i) => datos[i]?.dia.slice(5) ?? ''
  const ejeX = { dataKey: 'i', type: 'number', domain: [0, datos.length - 1], tick: EJE, tickFormatter: tick,
    axisLine: { stroke: 'var(--grid)' }, tickLine: false, ticks: datos.filter((p) => p.dia.endsWith('-01')).map((p) => p.i) }
  const caja = ({ active, payload }) => active && payload?.length ? (
    <div className="tooltip"><div className="t-title">{payload[0].payload.dia}</div>
      <div className="t-row"><span><i className="sw" style={{ background: 'var(--s-demanda)' }} />Real</span><span>{kwh(payload[0].payload.real)} kWh</span></div>
      <div className="t-row"><span><i className="sw" style={{ background: 'var(--color-accent)' }} />Ajustado</span><span>{kwh(payload[0].payload.ajustado)} kWh</span></div>
      <div className="t-row"><span>Residuo</span><span>{kwh(payload[0].payload.residuo)} kWh</span></div></div>) : null
  return (
    <>
      <p className="sub">Consumo diario real y ajustado por el modelo (kWh, con la corrección de Duan) y su residuo. Dos gráficos con el mismo eje X: el manual no admite dos ejes Y.</p>
      <ul className="legend">
        <li><span className="sw line" style={{ background: 'var(--s-demanda)' }} />Real</li>
        <li><span className="sw line" style={{ background: 'var(--color-accent)', backgroundImage: 'none' }} />Ajustado (discontinua)</li>
      </ul>
      <ResponsiveContainer className="placa-grafico" width="100%" height={260}>
        <LineChart data={datos} margin={{ top: 12, right: 12, bottom: 0, left: 0 }} syncId="ajuste">
          <CartesianGrid stroke="var(--grid)" vertical={false} />
          <XAxis {...ejeX} />
          <YAxis tick={EJE} axisLine={false} tickLine={false} width={60} tickFormatter={kwh} domain={['auto', 'auto']} />
          <Tooltip content={caja} cursor={{ stroke: 'var(--text-2)', strokeDasharray: '3 3' }} />
          <Line dataKey="real" stroke="var(--s-demanda)" strokeWidth={1.5} dot={false} isAnimationActive={false} />
          <Line dataKey="ajustado" stroke="var(--color-accent)" strokeWidth={1.5} strokeDasharray="6 4" dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
      <h3 className="eq-titulo">Residuo diario <span className="sub mono">kWh</span></h3>
      <ResponsiveContainer className="placa-grafico" width="100%" height={150}>
        <BarChart data={datos} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} syncId="ajuste" barCategoryGap={0}>
          <CartesianGrid stroke="var(--grid)" vertical={false} />
          <XAxis {...ejeX} />
          <YAxis tick={EJE} axisLine={false} tickLine={false} width={60} tickFormatter={kwh} />
          <ReferenceLine y={0} stroke="var(--color-border-strong)" />
          <Tooltip content={caja} cursor={{ fill: 'var(--grid)' }} />
          <Bar dataKey="residuo" isAnimationActive={false}>
            {datos.map((p) => <Cell key={p.i} fill={p.residuo >= 0 ? 'var(--color-data-grid)' : 'var(--color-data-battery)'} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </>
  )
}

function SeleccionTb({ d }) {
  return (
    <>
      <p className="sub">El modelo se estima para cada temperatura base (Tb) de la rejilla y se queda con la de menor criterio de Akaike (forma normalizada de EViews: (−2ℓ + 2k)/T).</p>
      <ResponsiveContainer className="placa-grafico" width="100%" height={220}>
        <BarChart data={d.seleccion_tb} margin={{ top: 12, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--grid)" vertical={false} />
          <XAxis dataKey="tb" tick={EJE} tickFormatter={(v) => `${v} °C`} axisLine={{ stroke: 'var(--grid)' }} tickLine={false} />
          <YAxis tick={EJE} axisLine={false} tickLine={false} width={60} tickFormatter={(v) => n(v, 2)} domain={['auto', 'auto']} />
          <Tooltip cursor={{ fill: 'var(--grid)' }} content={({ active, payload }) => active && payload?.length ? (
            <div className="tooltip"><div className="t-title">Tb = {payload[0].payload.tb} °C</div>
              <div className="t-row"><span>Akaike</span><span>{n(payload[0].payload.akaike, 6)}</span></div>
              <div className="t-row"><span>R²</span><span>{n(payload[0].payload.r2, 6)}</span></div></div>) : null} />
          <Bar dataKey="akaike" isAnimationActive={false} radius={[3, 3, 0, 0]}>
            {d.seleccion_tb.map((t) => <Cell key={t.tb} fill={t.elegido ? 'var(--color-data-threshold)' : 'var(--color-border-strong)'} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <div className="tabla-scroll eq-tabla">
        <table>
          <thead><tr><th scope="col">Tb</th><th scope="col">Akaike</th><th scope="col">R²</th><th scope="col">Elegida</th></tr></thead>
          <tbody>
            {d.seleccion_tb.map((t) => (
              <tr key={t.tb} className={t.elegido ? 'fila-elegida' : ''}>
                <td className="mono">{t.tb} °C</td><td>{n(t.akaike, 6)}</td><td>{n(t.r2, 6)}</td>
                <td>{t.elegido ? <span className="pill pill-ok"><CircleCheck size={14} aria-hidden="true" />Mínimo AIC</span> : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

function Evaluacion({ d }) {
  const ev = d.evaluacion
  const c = ev.calibracion
  const filas = [
    ['Dentro de muestra (horario)', ev.dentro_muestra, '30 %'],
    ['Fuera de muestra (horario)', ev.fuera_muestra_horario, '30 %'],
    ['Fuera de muestra (diario)', ev.fuera_muestra_diario, '15 %'],
  ]
  return (
    <>
      <div className="eq-apto">
        {ev.apto_para_despacho
          ? <span className="pill pill-ok"><CircleCheck size={16} aria-hidden="true" />Apto para despacho</span>
          : <span className="pill pill-aviso"><TriangleAlert size={16} aria-hidden="true" />No apto para despacho</span>}
        <span className="sub">Backtest de {ev.backtest.dias} días desde el {ev.backtest.inicio} · margen δ = {n(ev.backtest.delta, 2)} en ln C (≈ ±{Math.round(ev.backtest.delta * 100)} %)</span>
      </div>
      <h3 className="eq-titulo">Criterios ASHRAE Guideline 14</h3>
      <div className="tabla-scroll eq-tabla">
        <table>
          <thead><tr><th scope="col">Muestra</th><th scope="col">n</th><th scope="col">CV(RMSE)</th><th scope="col">NMBE</th><th scope="col">MAPE</th><th scope="col">R²</th><th scope="col">ASHRAE 14</th></tr></thead>
          <tbody>
            {filas.map(([nombre, m, lim]) => (
              <tr key={nombre}>
                <td className="izq">{nombre}</td><td>{kwh(m.n)}</td><td>{n(m.cv_rmse_pct, 2)} %</td><td>{n(m.nmbe_pct, 2)} %</td>
                <td>{n(m.mape_pct, 2)} %</td><td>{n(m.r2, 4)}</td>
                <td><Veredicto rechaza={!m.cumple_ashrae} siNo={['No cumple', `Cumple (CV ≤ ${lim})`]} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 className="eq-titulo">Calibración de la probabilidad en el margen</h3>
      <div className="eq-resumen mono">
        <div>
          <Fila a="Prob. media sin calibrar" b={`${n(c.prob_media_sin_calibrar * 100, 1)} %`} />
          <Fila a="Frecuencia observada en el margen" b={`${n(c.frecuencia_en_margen * 100, 1)} %`} />
          <Fila a="Prob. media calibrada" b={`${n(c.prob_media_calibrada * 100, 1)} %`} />
        </div>
        <div>
          <Fila a="Factor de calibración k" b={n(c.factor_k, 4)} />
          <Fila a="Cobertura del intervalo 95 %" b={`${n(c.cobertura_intervalo_95 * 100, 1)} %`} />
        </div>
      </div>
      <div className="tabla-scroll eq-tabla">
        <table>
          <caption className="solo-lectores">Tabla de fiabilidad</caption>
          <thead><tr><th scope="col">Prob. pronosticada</th><th scope="col">Horas</th><th scope="col">Prob. media</th><th scope="col">Frecuencia real</th></tr></thead>
          <tbody>
            {c.fiabilidad.map((f) => (
              <tr key={f.desde}>
                <td className="mono">{Math.round(f.desde * 100)}–{Math.round(f.hasta * 100)} %</td><td>{kwh(f.n)}</td>
                <td>{n(f.prob_media * 100, 1)} %</td><td>{n(f.frecuencia_observada * 100, 1)} %</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

/** Diálogo con la salida estadística completa del modelo del pronóstico, al estilo de EViews. */
export default function EstadisticasModelo({ abierta, onCerrar, forecastId }) {
  const ref = useRef(null)
  const [pestana, setPestana] = useState('ecuacion')
  // { id, d } o { id, error }: el id dice de qué pronóstico es la respuesta; si no coincide, se está cargando.
  const [resultado, setResultado] = useState({ id: null })

  useEffect(() => {
    const dlg = ref.current
    if (!dlg) return
    if (abierta && !dlg.open) dlg.showModal()
    if (!abierta && dlg.open) dlg.close()
  }, [abierta])

  const vigente = resultado.id === forecastId
  useEffect(() => {
    if (!abierta || !forecastId || vigente) return undefined
    let activo = true
    cargarEstadisticas(forecastId)
      .then((d) => activo && setResultado({ id: forecastId, d }))
      .catch((err) => activo && setResultado({ id: forecastId, error: err.message }))
    return () => { activo = false }
  }, [abierta, forecastId, vigente])
  const estado = vigente ? resultado : { cargando: Boolean(abierta && forecastId) }

  function descargar() {
    const blob = new Blob([JSON.stringify(estado.d, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `solarnexus-modelo-pronostico-${forecastId}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const d = estado.d
  return (
    <dialog ref={ref} className="guia estadisticas" aria-labelledby="est-titulo" onClose={onCerrar}
      onClick={(e) => { if (e.target === ref.current) onCerrar() }}>
      <div className="guia-cabecera">
        <div>
          <h2 id="est-titulo">Estadísticas del modelo</h2>
          <p className="sub">{d ? `Modelo 3P del pronóstico #${d.forecast_id} · ${d.modelo.nombre} v${d.modelo.version} · día ${d.fecha_pronostico}` : 'Salida de ecuación al estilo de EViews'}</p>
        </div>
        <div className="row-acciones">
          {d && <button type="button" className="btn btn-secundario" onClick={descargar}><Download size={18} aria-hidden="true" />JSON</button>}
          <button type="button" className="btn btn-secundario" onClick={onCerrar} aria-label="Cerrar las estadísticas"><X size={18} aria-hidden="true" />Cerrar</button>
        </div>
      </div>
      <div className="est-pestanas" role="tablist" aria-label="Secciones de la salida estadística">
        {PESTANAS.map((p) => (
          <button key={p.id} type="button" role="tab" id={`tab-${p.id}`} aria-selected={pestana === p.id} aria-controls="est-panel"
            className={pestana === p.id ? 'activa' : ''} onClick={() => setPestana(p.id)}>{p.nombre}</button>
        ))}
      </div>
      <div className="est-cuerpo" id="est-panel" role="tabpanel" aria-labelledby={`tab-${pestana}`}>
        {estado.cargando && (
          <div className="est-estado"><RefreshCw size={20} aria-hidden="true" className="girando" />Reestimando el modelo con el historial…</div>
        )}
        {estado.error && (
          <div className="aviso glass-3 aviso-critico" role="alert"><OctagonAlert size={20} aria-hidden="true" />
            <div><strong>No se pudo calcular la salida estadística</strong>{estado.error}</div></div>
        )}
        {d && pestana === 'ecuacion' && <Ecuacion d={d} />}
        {d && pestana === 'residuos' && <Residuos d={d} />}
        {d && pestana === 'ajuste' && <Ajuste d={d} />}
        {d && pestana === 'tb' && <SeleccionTb d={d} />}
        {d && pestana === 'evaluacion' && <Evaluacion d={d} />}
      </div>
    </dialog>
  )
}
