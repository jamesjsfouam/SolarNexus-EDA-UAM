import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  BATERIA_DEFECTO, PLANO_MESH, RED_MESH_DEFECTO, cargarDashboard, cargarEstadisticas, cargarHistorialMediciones, recalcularDespacho, sembrarDemo,
} from './api.js'
import { docDespacho, docMediciones, docPronostico } from './exportar.js'
import MenuExportar from './components/MenuExportar.jsx'
import * as mock from './mock.js'
import { fechaLocal, GLOSARIO, horaLocal, kwh, num1, pct, REGIMENES, usd } from './formato.js'
import Ayuda from './components/Ayuda.jsx'
import { DiaCampus } from './components/DiaCampus.jsx'
import EstadisticasModelo from './components/EstadisticasModelo.jsx'
import Guia from './components/Guia.jsx'
import SelectorTema from './components/SelectorTema.jsx'
import { Aurora, Logo } from './components/Marca.jsx'
import {
  IconoAlertaPico, IconoBateriaCargando, IconoHumedad, IconoNodoDC, IconoPronostico, IconoSol, IconoTermometro, IconoTorreRed,
} from './components/IconosMarca.jsx'
import {
  Activity, BookOpen, Calculator, ChartColumn, CircleCheck, DatabaseZap, Menu, OctagonAlert, RefreshCw,
  Sigma, Table, TriangleAlert, WifiOff, X, Zap,
} from 'lucide-react'
import {
  GraficoBateria, GraficoDespacho, GraficoMedicionesEnergia, GraficoPronostico, GraficoTemperatura,
} from './components/Graficos.jsx'
import RedMesh from './components/RedMesh.jsx'

// Secciones de la página: la cabecera las enlaza (manual de marca, p. 37).
const SECCIONES = [
  { id: 'resumen', nombre: 'Resumen' },
  { id: 'pronostico', nombre: 'Pronóstico' },
  { id: 'despacho', nombre: 'Despacho' },
  { id: 'mediciones', nombre: 'Mediciones' },
  { id: 'red-dc', nombre: 'Red DC' },
]

// Configuración completa del último despacho guardado; el back guarda también la ventana pico y alpha/delta.
function bateriaDesdeDespacho(despacho) {
  return {
    ...BATERIA_DEFECTO,
    capacity_kwh: despacho.battery_capacity_kwh,
    power_kw: despacho.battery_power_kw,
    initial_soc_kwh: despacho.initial_soc_kwh,
    min_soc_kwh: despacho.min_soc_kwh,
    charge_efficiency: despacho.charge_efficiency,
    peak_start_hour: despacho.peak_start_hour ?? BATERIA_DEFECTO.peak_start_hour,
    peak_end_hour: despacho.peak_end_hour ?? BATERIA_DEFECTO.peak_end_hour,
    alpha: despacho.alpha ?? BATERIA_DEFECTO.alpha,
    delta: despacho.delta ?? BATERIA_DEFECTO.delta,
  }
}

function descripcionClima(code) {
  if (code === 0) return 'Despejado'
  if ([1, 2, 3].includes(code)) return 'Parcialmente nublado'
  if ([45, 48].includes(code)) return 'Neblina'
  if ([51, 53, 55, 56, 57].includes(code)) return 'Llovizna'
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'Lluvia'
  if ([95, 96, 99].includes(code)) return 'Tormenta'
  return 'Condiciones variables'
}

function horaClima(value, tz) {
  return new Intl.DateTimeFormat('es-NI', { hour: '2-digit', hourCycle: 'h23', timeZone: tz }).format(new Date(value))
}

function TarjetaClima({ weather, error, timezone }) {
  if (!weather) return (
    <section className="card vidrio weather-card" aria-labelledby="titulo-clima">
      <div className="card-head"><div><h2 id="titulo-clima"><IconoSol size={20} aria-hidden="true" />Clima y recurso solar</h2>
        <div className="sub">{error ? 'El servicio meteorológico no respondió; el resto del panel sigue disponible.' : 'Cargando condiciones…'}</div></div></div>
    </section>
  )
  const now = weather.current
  const hours = weather.hourly.slice(0, 12)
  const peak = [...weather.hourly].sort((a, b) => (b.shortwave_radiation_w_m2 ?? 0) - (a.shortwave_radiation_w_m2 ?? 0))[0]
  return (
    <section className="card vidrio weather-card" aria-labelledby="titulo-clima">
      <div className="weather-main">
        <div>
          <h2 id="titulo-clima" className="etiqueta">Condiciones actuales en el campus</h2>
          <div className="weather-temp tabular">{Math.round(now.temperature_c)}<span>°C</span></div>
          <div className="weather-description">{descripcionClima(now.weather_code)} · sensación {Math.round(now.feels_like_c)} °C</div>
        </div>
        <dl className="weather-stats">
          <div><dt><IconoHumedad size={16} aria-hidden="true" />Humedad</dt><dd className="tabular">{now.humidity_pct} %</dd></div>
          <div><dt><Activity size={16} aria-hidden="true" />Viento</dt><dd className="tabular">{Math.round(now.wind_speed_kmh)} km/h</dd></div>
          <div><dt><IconoSol size={16} aria-hidden="true" />Nubosidad</dt><dd className="tabular">{now.cloud_cover_pct} %</dd></div>
          <div><dt><IconoTermometro size={16} aria-hidden="true" />Lluvia</dt><dd className="tabular">{num1(now.precipitation_mm)} mm</dd></div>
        </dl>
      </div>
      <div className="weather-solar">
        <div>
          <span className="etiqueta">Recurso solar estimado</span>
          <strong className="tabular">{kwh(Math.round(peak?.shortwave_radiation_w_m2 ?? 0))} W/m²</strong>
          <small>Máximo de radiación horaria · {peak ? `${horaClima(peak.time, timezone)}:00` : '--'}</small>
        </div>
        <span className="weather-provider mono">Open-Meteo · {weather.cached ? 'en caché' : 'actualizado'}</span>
      </div>
      <ol className="weather-hours" aria-label="Próximas 12 horas">
        {hours.map((hour) => (
          <li className="weather-hour" key={hour.time}>
            <span className="mono">{horaClima(hour.time, timezone)} h</span>
            <strong className="tabular">{Math.round(hour.temperature_c)}°</strong>
            <small className="tabular">{kwh(Math.round(hour.shortwave_radiation_w_m2 ?? 0))} W/m²</small>
            <i style={{ height: `${Math.max(3, Math.min(100, (hour.shortwave_radiation_w_m2 ?? 0) / 9))}%` }} />
          </li>
        ))}
      </ol>
      {error && <p className="sub weather-note">No se pudo actualizar el clima; se muestran los últimos datos.</p>}
    </section>
  )
}

// Posición (slot) y etiquetas de hora de un intervalo; el siguiente se toma del punto que sigue o +1 h.
function intervalo(p, slot, points, tz) {
  const hora = horaLocal(p.interval_start, tz)
  const siguiente = points[slot + 1]?.interval_start
    ?? new Date(Date.parse(p.interval_start) + 60 * 60 * 1000).toISOString()
  const etiqueta = (h) => `${String(h).padStart(2, '0')}:00`
  return { slot, hora, horaLabel: etiqueta(hora), horaSiguienteLabel: etiqueta(horaLocal(siguiente, tz)) }
}

function Tile({ icono: Icono, label, valor, unidad, nota, ayuda, color }) {
  return (
    <div className="tile vidrio" style={{ '--c': color ?? 'var(--color-accent)' }}>
      <div className="label">
        <span className="tile-icono"><Icono size={18} aria-hidden="true" /></span>
        {label}{ayuda && <Ayuda texto={ayuda} etiqueta={`Qué es: ${label}`} />}
      </div>
      <div className="valor tabular">{valor}{unidad && <span className="unidad">{unidad}</span>}</div>
      {nota && <div className="nota">{nota}</div>}
    </div>
  )
}

// Silueta de la página mientras llega la primera respuesta: evita una pantalla vacía.
function Esqueleto() {
  return (
    <div className="esqueleto" aria-busy="true" aria-label="Cargando datos del despacho">
      <div className="hueso hueso-protagonista" />
      <div className="hueso hueso-dia" />
      <div className="tiles">
        {[0, 1, 2, 3].map((i) => <div key={i} className="hueso hueso-tile" />)}
      </div>
      <div className="grid-2">
        <div className="hueso hueso-grafico" />
        <div className="hueso hueso-grafico" />
      </div>
    </div>
  )
}

// Mismas reglas que BatteryConfig en el back, con mensajes en lenguaje llano.
function erroresBateria(c) {
  const e = {}
  if (!(c.capacity_kwh > 0)) e.capacity_kwh = 'Debe ser mayor que 0'
  if (!(c.power_kw > 0)) e.power_kw = 'Debe ser mayor que 0'
  if (c.initial_soc_kwh > c.capacity_kwh) e.initial_soc_kwh = 'No puede superar la capacidad'
  if (c.min_soc_kwh > c.initial_soc_kwh) e.min_soc_kwh = 'No puede superar la carga inicial'
  if (!(c.peak_start_hour >= 0 && c.peak_start_hour <= 23)) e.peak_start_hour = 'Entre 0 y 23'
  if (!(c.peak_end_hour >= 1 && c.peak_end_hour <= 24)) e.peak_end_hour = 'Entre 1 y 24'
  else if (c.peak_start_hour >= c.peak_end_hour) e.peak_end_hour = 'Debe ser después del inicio'
  return e
}

function FormBateria({ inicial, onCalcular, ocupado }) {
  const [cfg, setCfg] = useState(inicial)
  const errores = erroresBateria(cfg)
  const valido = Object.keys(errores).length === 0
  const campo = (clave, label, max) => (
    <label className={errores[clave] ? 'con-error' : ''}>
      {label}
      <input type="number" min="0" max={max} value={Number.isNaN(cfg[clave]) ? '' : cfg[clave]}
        aria-invalid={Boolean(errores[clave])} aria-describedby={errores[clave] ? `err-${clave}` : undefined}
        onChange={(e) => setCfg({ ...cfg, [clave]: e.target.value === '' ? NaN : Number(e.target.value) })} />
      {errores[clave] && (
        <span className="error-campo" id={`err-${clave}`}><OctagonAlert size={14} aria-hidden="true" />{errores[clave]}</span>
      )}
    </label>
  )
  return (
    <form className="form-bateria" noValidate onSubmit={(e) => { e.preventDefault(); if (valido) onCalcular(cfg) }}>
      <h3 className="form-titulo">Probar otra batería</h3>
      <div className="form-campos">
        {campo('capacity_kwh', 'Capacidad (kWh)')}
        {campo('power_kw', 'Potencia (kW)')}
        {campo('initial_soc_kwh', 'Carga inicial (kWh)')}
        {campo('min_soc_kwh', 'Reserva mínima (kWh)')}
        {campo('peak_start_hour', 'Pico desde (h)', 23)}
        {campo('peak_end_hour', 'Pico hasta (h)', 24)}
        <button className="btn btn-primary" disabled={ocupado || !valido} aria-busy={ocupado}>
          {ocupado ? <RefreshCw size={18} aria-hidden="true" className="girando" /> : <Calculator size={18} aria-hidden="true" />}
          {ocupado ? 'Recalculando…' : 'Recalcular despacho'}
        </button>
      </div>
    </form>
  )
}

// Frase principal: qué parte del déficit de la franja pico cubrió la batería.
function Protagonista({ franja, pico }) {
  const deficit = franja.reduce((s, d) => s + Math.max(d.demanda - d.pv, 0), 0)
  const bateria = franja.reduce((s, d) => s + d.descarga, 0)
  const red = franja.reduce((s, d) => s + d.red, 0)
  const rango = `de ${pico.inicio} a ${pico.fin} h`
  let titulo
  let detalle
  if (deficit < 0.5) {
    titulo = `La energía solar cubre toda la franja pico ${rango}.`
    detalle = 'Ese día no hace falta descargar la batería para evitar la tarifa de máxima demanda.'
  } else if (red < 0.5) {
    titulo = `La batería cubrió el 100 % del pico ${rango}.`
    detalle = `Se evitó comprar ${kwh(bateria)} kWh a la red nacional en tarifa de máxima demanda.`
  } else {
    titulo = `La batería cubrió el ${pct(bateria / deficit)} del pico ${rango}.`
    detalle = `Evitó ${kwh(bateria)} kWh de compra en tarifa de máxima demanda; aún se compran ${kwh(red)} kWh en esa franja.`
  }
  return (
    <section className="protagonista glass-1" aria-label="Resultado del despacho en la franja pico">
      <span className="protagonista-icono"><IconoBateriaCargando size={28} aria-hidden="true" /></span>
      <div>
        <p className="protagonista-titulo">{titulo}</p>
        <p className="protagonista-detalle">{detalle}</p>
      </div>
      <div className="protagonista-cifra">
        <span className="tabular">{kwh(bateria)}<small className="mono"> kWh</small></span>
        <small>evitados en el pico</small>
      </div>
    </section>
  )
}

function Aviso({ tipo = 'aviso', icono: Icono, titulo, children, rol = 'status' }) {
  return (
    <div className={`aviso glass-3 aviso-${tipo}`} role={rol}>
      <Icono size={20} aria-hidden="true" />
      <div><strong>{titulo}</strong>{children}</div>
    </div>
  )
}

export default function App() {
  const [estado, setEstado] = useState({ cargando: true })
  const [bateria, setBateria] = useState(BATERIA_DEFECTO)
  const [ocupado, setOcupado] = useState(false)
  const [verTabla, setVerTabla] = useState(false)
  const [cambio, setCambio] = useState(null) // { red: [antes, después], bateria: [antes, después] }
  const [guiaAbierta, setGuiaAbierta] = useState(false)
  const [menuAbierto, setMenuAbierto] = useState(false)
  const [estadisticasAbiertas, setEstadisticasAbiertas] = useState(false)

  useEffect(() => {
    if (!cambio) return undefined
    const t = setTimeout(() => setCambio(null), 6000)
    return () => clearTimeout(t)
  }, [cambio])

  const cargar = useCallback(async () => {
    setEstado((s) => ({ ...s, cargando: true, error: null }))
    try {
      const datos = await cargarDashboard()
      // El formulario parte de la batería con la que se calculó el último plan guardado.
      if (datos.fuente === 'api' && datos.despacho) setBateria(bateriaDesdeDespacho(datos.despacho))
      setEstado({ cargando: false, ...datos })
    } catch (err) {
      setEstado({ cargando: false, error: err.message })
    }
  }, [])

  useEffect(() => { cargar() }, [cargar])

  const { fuente, campus, medicion, mediciones, pronostico, despacho, mesh, meshError, weather, weatherError, health } = estado
  const tz = campus?.timezone ?? 'America/Managua'
  const pico = { inicio: bateria.peak_start_hour, fin: bateria.peak_end_hour }

  const serieDespacho = useMemo(() => (despacho?.points ?? []).slice(0, 24).map((p, slot, points) => ({
    ...intervalo(p, slot, points, tz),
    interval_start: p.interval_start,
    regimen: p.regime,
    solar: p.pv_generation_kwh - p.battery_charge_kwh - p.export_kwh,
    descarga: p.battery_discharge_kwh,
    red: p.grid_import_kwh,
    carga: p.battery_charge_kwh,
    exporta: p.export_kwh,
    soc: p.soc_after_kwh,
    demanda: p.demand_kwh,
    pv: p.pv_generation_kwh,
    prob: p.probability_within_margin,
  })), [despacho, tz])

  const seriePronostico = useMemo(() => (pronostico?.points ?? []).slice(0, 24).map((p, slot, points) => ({
    ...intervalo(p, slot, points, tz),
    demanda: p.demand_kwh,
    pv: p.pv_generation_kwh,
    prob: p.probability_within_margin,
  })), [pronostico, tz])

  const serieMediciones = useMemo(() => {
    const dia = new Intl.DateTimeFormat('es-NI', { weekday: 'short', timeZone: tz })
    return (mediciones ?? []).map((m, i) => {
      const h = horaLocal(m.interval_start, tz)
      const d = dia.format(new Date(m.interval_start))
      return {
        i,
        hora: h,
        corta: h === 0 ? d : `${h}h`,
        etiqueta: `${d} ${h}:00`,
        consumo: m.consumption_kwh,
        pv: m.pv_generation_kwh,
        temp: m.temperature_c,
        hum: m.humidity_pct,
      }
    })
  }, [mediciones, tz])

  const totales = useMemo(() => serieDespacho.reduce((t, d) => ({
    demanda: t.demanda + d.demanda, pv: t.pv + d.pv, red: t.red + d.red,
    descarga: t.descarga + d.descarga, exporta: t.exporta + d.exporta,
  }), { demanda: 0, pv: 0, red: 0, descarga: 0, exporta: 0 }), [serieDespacho])

  async function recalcular(cfg) {
    setOcupado(true)
    try {
      const nuevo = fuente === 'api' ? await recalcularDespacho(pronostico.id, cfg) : mock.dashboard(cfg).despacho
      const suma = (pts, k) => pts.reduce((s, p) => s + p[k], 0)
      setCambio({
        red: [suma(despacho.points, 'grid_import_kwh'), suma(nuevo.points, 'grid_import_kwh')],
        bateria: [suma(despacho.points, 'battery_discharge_kwh'), suma(nuevo.points, 'battery_discharge_kwh')],
      })
      setBateria(cfg)
      setEstado((s) => ({ ...s, despacho: nuevo, error: null }))
    } catch (err) {
      setEstado((s) => ({ ...s, error: err.message }))
    } finally {
      setOcupado(false)
    }
  }

  async function sembrar() {
    setOcupado(true)
    try {
      await sembrarDemo(pronostico?.id) // si ya hay pronóstico, solo calcula su despacho
      await cargar()
    } catch (err) {
      setEstado((s) => ({ ...s, error: err.message }))
    } finally {
      setOcupado(false)
    }
  }

  const sinDatos = fuente === 'api' && (!pronostico || !despacho)
  const horaPico = serieDespacho.filter((d) => d.hora >= pico.inicio && d.hora < pico.fin)
  const redEnPico = horaPico.reduce((s, d) => s + d.red, 0)
  const bateriaEnPico = horaPico.reduce((s, d) => s + d.descarga, 0)
  const hayPanel = !sinDatos && despacho

  const estadoConexion = fuente && (
    <span className={`pill ${fuente === 'api' ? 'pill-ok' : 'pill-aviso'}`}
      title={fuente === 'api' ? `API ${health?.version} · base de datos ${health?.database}` : ''}>
      {fuente === 'api' ? <CircleCheck size={16} aria-hidden="true" /> : <TriangleAlert size={16} aria-hidden="true" />}
      {fuente === 'api' ? 'Datos al día' : 'Datos de ejemplo'}
    </span>
  )

  return (
    <>
      <Aurora />
      <a className="saltar" href="#contenido">Saltar al contenido</a>

      <header className="topbar glass-1">
        <a href="#resumen" className="topbar-marca" aria-label="SolarNexus, ir al inicio"><Logo alto={28} /></a>
        <nav className={`topbar-nav ${menuAbierto ? 'abierta' : ''}`} id="nav-principal" aria-label="Secciones">
          {SECCIONES.map((s) => (
            <a key={s.id} href={`#${s.id}`} onClick={() => setMenuAbierto(false)}>{s.nombre}</a>
          ))}
          <button type="button" className="nav-guia" onClick={() => { setMenuAbierto(false); setGuiaAbierta(true) }} aria-haspopup="dialog">
            <BookOpen size={18} aria-hidden="true" />Guía de uso
          </button>
        </nav>
        <div className="topbar-acciones">
          {estadoConexion}
          <button className="btn btn-vidrio ocultar-movil" onClick={() => setGuiaAbierta(true)} aria-haspopup="dialog">
            <BookOpen size={18} aria-hidden="true" />Guía
          </button>
          <SelectorTema />
          <button className="btn btn-vidrio" onClick={cargar} disabled={estado.cargando} aria-busy={estado.cargando}>
            <RefreshCw size={18} aria-hidden="true" className={estado.cargando ? 'girando' : ''} />
            <span className="ocultar-movil">{estado.cargando ? 'Actualizando…' : 'Actualizar'}</span>
          </button>
          <button className="btn btn-icono solo-movil" aria-expanded={menuAbierto} aria-controls="nav-principal"
            aria-label={menuAbierto ? 'Cerrar el menú' : 'Abrir el menú'} onClick={() => setMenuAbierto(!menuAbierto)}>
            {menuAbierto ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
        </div>
      </header>
      <Guia abierta={guiaAbierta} onCerrar={() => setGuiaAbierta(false)} />
      <EstadisticasModelo abierta={estadisticasAbiertas} onCerrar={() => setEstadisticasAbiertas(false)} forecastId={pronostico?.id} />

      <main className="app" id="contenido">
        <div className="titulo-pagina" id="resumen">
          <div>
            <p className="etiqueta">{campus?.campus_name ?? 'Campus UAM'} · Managua</p>
            <h1>Despacho energético</h1>
            <p className="sub">
              {despacho?.points?.length ? fechaLocal(despacho.points[0].interval_start, tz) : 'Pronóstico y plan de batería de las próximas 24 horas'}
            </p>
          </div>
        </div>

        {estado.error && (
          <Aviso tipo="critico" icono={OctagonAlert} titulo="La API respondió con un error" rol="alert">{estado.error}</Aviso>
        )}
        {fuente === 'ejemplo' && (
          <Aviso icono={WifiOff} titulo="La API no está disponible: se muestran datos de ejemplo.">
            Levántela desde la raíz del repositorio con <code>uvicorn solarnexus.api.main:app --reload</code> y pulse Actualizar.
          </Aviso>
        )}
        {meshError && (
          <Aviso icono={IconoNodoDC} titulo="La red mesh no está disponible en este momento.">{meshError}</Aviso>
        )}

        {estado.cargando && !despacho && <Esqueleto />}

        {sinDatos && (
          <section className="vacio glass-1">
            <span className="vacio-icono"><DatabaseZap size={44} strokeWidth={1.5} aria-hidden="true" /></span>
            <h2>{pronostico ? 'Hay un pronóstico sin plan de despacho' : 'Aún no hay pronósticos ni planes de despacho'}</h2>
            <p>
              {pronostico
                ? 'Calcule el plan de la batería para el pronóstico guardado.'
                : 'La API está conectada pero no tiene datos. Cargue la demostración para ver el panel completo.'}
            </p>
            <button className="btn btn-primary" onClick={sembrar} disabled={ocupado} aria-busy={ocupado}>
              {ocupado ? <RefreshCw size={18} aria-hidden="true" className="girando" /> : <DatabaseZap size={18} aria-hidden="true" />}
              {ocupado ? 'Procesando…' : pronostico ? 'Calcular el despacho' : 'Cargar datos de demostración'}
            </button>
          </section>
        )}

        {hayPanel && <Protagonista franja={horaPico} pico={pico} />}

        {fuente === 'api' && <TarjetaClima weather={weather} error={weatherError} timezone={tz} />}

        {hayPanel && (
          <>
            <section className="card" aria-labelledby="titulo-dia">
              <div className="card-head">
                <div>
                  <h2 id="titulo-dia"><IconoSol size={20} aria-hidden="true" />El día del campus</h2>
                  <div className="sub">
                    El cielo sigue la producción solar prevista; la línea blanca es el consumo y abajo, qué hace el sistema en cada tramo
                    <Ayuda texto={GLOSARIO.franjaPico} etiqueta="Qué es la franja pico" />
                  </div>
                </div>
              </div>
              <DiaCampus datos={serieDespacho} pico={pico} />
            </section>

            <section className="tiles" aria-label="Totales de las próximas 24 horas">
              <Tile icono={Zap} label="Demanda prevista" valor={kwh(totales.demanda)} unidad="kWh" nota="Total de las primeras 24 horas" />
              <Tile icono={IconoSol} color="var(--color-data-solar)" label="Generación solar" valor={kwh(totales.pv)} unidad="kWh"
                nota={`${pct(totales.pv / totales.demanda)} de la demanda · ${kwh(totales.exporta)} kWh exportados`} />
              <Tile icono={IconoTorreRed} color="var(--color-data-grid)" label="Compra a la red" ayuda={GLOSARIO.sin} valor={kwh(totales.red)} unidad="kWh"
                nota={`${kwh(redEnPico)} kWh en la franja pico`} />
              <Tile icono={IconoBateriaCargando} color="var(--color-data-battery)" label="Aporte de la batería" ayuda={GLOSARIO.peakShaving}
                valor={kwh(totales.descarga)} unidad="kWh" nota={`${kwh(bateriaEnPico)} kWh en la franja pico`} />
            </section>

            <div className="grid-2" id="pronostico">
              <section className="card" aria-labelledby="titulo-pronostico">
                <div className="card-head">
                  <div>
                    <h2 id="titulo-pronostico"><IconoPronostico size={20} aria-hidden="true" />Pronóstico de 24 horas</h2>
                    <div className="sub">kWh por hora · modelo {pronostico.model_name} v{pronostico.model_version}</div>
                  </div>
                  <div className="row-acciones">
                    {fuente === 'api' && (
                      <button className="btn btn-secundario" onClick={() => setEstadisticasAbiertas(true)} aria-haspopup="dialog">
                        <Sigma size={18} aria-hidden="true" />Estadísticas del modelo
                      </button>
                    )}
                    <MenuExportar obtener={async () => docPronostico(pronostico, fuente === 'api' ? await cargarEstadisticas(pronostico.id).catch(() => null) : null)}
                      descripcion="Exportar el pronóstico (lo esperado) con las estadísticas del modelo" />
                  </div>
                </div>
                <GraficoPronostico datos={seriePronostico} pico={pico} />
              </section>

              <section className="card" aria-labelledby="titulo-bateria">
                <div className="card-head">
                  <div>
                    <h2 id="titulo-bateria"><IconoBateriaCargando size={20} aria-hidden="true" />Batería</h2>
                    <div className="sub">kWh guardados al final de cada hora · termina en {kwh(despacho.final_soc_kwh)} kWh</div>
                  </div>
                </div>
                <GraficoBateria datos={serieDespacho} capacidad={despacho.battery_capacity_kwh} minimo={despacho.min_soc_kwh} pico={pico} />
              </section>
            </div>

            <section className="card" id="despacho" aria-labelledby="titulo-despacho">
              <div className="card-head">
                <div>
                  <h2 id="titulo-despacho"><ChartColumn size={20} aria-hidden="true" />Despacho por hora</h2>
                  <div className="sub">kWh por hora · de dónde sale la energía que consume el campus y en qué modo opera el sistema</div>
                </div>
                <div className="row-acciones">
                  <button className="btn btn-secundario" aria-expanded={verTabla} onClick={() => setVerTabla(!verTabla)}>
                    <Table size={18} aria-hidden="true" />{verTabla ? 'Ocultar tabla' : 'Ver tabla'}
                  </button>
                  <MenuExportar obtener={() => docDespacho(despacho, REGIMENES)} descripcion="Exportar el plan de despacho (lo esperado)" />
                </div>
              </div>
              <GraficoDespacho datos={serieDespacho} pico={pico} />
              {verTabla && (
                <div className="tabla-scroll">
                  <table>
                    <caption className="solo-lectores">Despacho por hora, valores en kWh</caption>
                    <thead>
                      <tr>
                        <th scope="col">Hora</th><th scope="col">Modo</th><th scope="col">Demanda</th><th scope="col">Solar</th><th scope="col">Red</th>
                        <th scope="col">Carga bat.</th><th scope="col">Descarga bat.</th><th scope="col">Exporta</th><th scope="col">Batería</th>
                        <th scope="col">Prob. <Ayuda texto={GLOSARIO.probMargen} etiqueta="Qué es la probabilidad dentro del margen" /></th>
                      </tr>
                    </thead>
                    <tbody>
                      {serieDespacho.map((d) => {
                        const r = REGIMENES[d.regimen]
                        return (
                          <tr key={d.interval_start}>
                            <td className="mono">{d.horaLabel}</td>
                            <td><span className={`chip chip-${r?.tono ?? 'auto'}`}>{r?.corto ?? d.regimen}</span></td>
                            <td>{kwh(d.demanda)}</td><td>{kwh(d.pv)}</td><td>{kwh(d.red)}</td><td>{kwh(d.carga)}</td>
                            <td>{kwh(d.descarga)}</td><td>{kwh(d.exporta)}</td><td>{kwh(d.soc)}</td><td>{pct(d.prob)}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                  <div className="sub">Valores en kWh.</div>
                </div>
              )}
              <FormBateria key={JSON.stringify(bateria)} inicial={bateria} onCalcular={recalcular} ocupado={ocupado} />
              <div className="cambio" role="status" aria-live="polite">
                {cambio && (
                  <>
                    <CircleCheck size={18} aria-hidden="true" />
                    Despacho recalculado. Compra a la red: {kwh(cambio.red[0])} → {kwh(cambio.red[1])} kWh
                    ({cambio.red[1] - cambio.red[0] >= 0 ? '+' : '−'}{kwh(Math.abs(cambio.red[1] - cambio.red[0]))}) ·
                    batería: {kwh(cambio.bateria[0])} → {kwh(cambio.bateria[1])} kWh
                  </>
                )}
              </div>
            </section>

            <section className="card" id="mediciones" aria-labelledby="titulo-mediciones">
              <div className="card-head">
                <div>
                  <h2 id="titulo-mediciones"><Activity size={20} aria-hidden="true" />Mediciones recientes</h2>
                  <div className="sub">
                    {serieMediciones.length
                      ? `Últimas ${serieMediciones.length} horas registradas en el campus · ahora ${num1(medicion.temperature_c)} °C y ${kwh(medicion.humidity_pct)} % de humedad`
                      : 'Todavía no hay mediciones registradas'}
                  </div>
                </div>
                {serieMediciones.length > 0 && (
                  <MenuExportar etiqueta="Exportar historial" descripcion="Exportar todas las mediciones registradas (lo medido)"
                    obtener={async () => docMediciones(fuente === 'api' ? await cargarHistorialMediciones() : [...mediciones], campus)} />
                )}
              </div>
              {serieMediciones.length > 0 && (
                <div className="grid-2 interno">
                  <div>
                    <h3>Consumo y solar <span className="mono sub">kWh</span></h3>
                    <GraficoMedicionesEnergia datos={serieMediciones} />
                  </div>
                  <div>
                    <h3>Temperatura <span className="mono sub">°C</span></h3>
                    <GraficoTemperatura datos={serieMediciones} />
                  </div>
                </div>
              )}
            </section>

            {mesh && (
              <section className="card" id="red-dc" aria-labelledby="titulo-mesh">
                <div className="card-head">
                  <div>
                    <h2 id="titulo-mesh"><IconoNodoDC size={20} aria-hidden="true" />Red mesh DC<Ayuda texto={GLOSARIO.redMesh} etiqueta="Qué es la red mesh DC" /></h2>
                    <div className="sub">
                      Los {RED_MESH_DEFECTO.nodes.length} grupos de paneles del campus en su lugar real, en una hora de mediodía · costo {usd(mesh.total_cost)} ·
                      λ = precio sombra<Ayuda texto={GLOSARIO.precioSombra} etiqueta="Qué es el precio sombra" />
                    </div>
                  </div>
                </div>
                <RedMesh red={RED_MESH_DEFECTO} resultado={mesh} plano={PLANO_MESH} />
              </section>
            )}
          </>
        )}

        {hayPanel && horaPico.length > 0 && redEnPico > 0.5 && (
          <Aviso icono={IconoAlertaPico} titulo={`Aún se compran ${kwh(redEnPico)} kWh a la red en la franja pico.`}>
            Pruebe una batería con más capacidad o potencia en el formulario de Despacho por hora.
          </Aviso>
        )}
      </main>

      <footer className="pie">
        <div className="pie-marca"><Logo alto={24} /></div>
        <p className="mono">
          {pronostico?.generated_at
            ? `Pronóstico generado el ${new Intl.DateTimeFormat('es-NI', { dateStyle: 'medium', timeStyle: 'short', timeZone: tz }).format(new Date(pronostico.generated_at))}`
            : 'Sin pronóstico cargado'}
          {' · '}Datos {fuente === 'api' ? 'de la API' : 'de ejemplo'}
        </p>
      </footer>
    </>
  )
}
