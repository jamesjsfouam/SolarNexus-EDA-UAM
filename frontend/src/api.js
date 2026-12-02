// Cliente de la API de C. Santana (docs/API_CONTRACT.md, rama C.santana).
// Si la API no responde, el dashboard usa datos de ejemplo con el mismo formato.
import * as mock from './mock.js'
import PANELES from '../../docs/mapa-paneles/paneles-uam.json'

// Por defecto la misma ruta del sitio: en desarrollo el proxy de Vite la reenvía al back (vite.config.js).
const BASE = (import.meta.env.VITE_API_URL ?? '/api/v1').replace(/\/+$/, '')

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

async function request(path, options = {}) {
  const headers = new Headers(options.headers ?? {})
  if (options.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const res = await fetch(BASE + path, {
    ...options,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    const rawDetail = data.detail
    const detail = Array.isArray(rawDetail)
      ? rawDetail.map((item) => {
          const location = Array.isArray(item.loc) ? item.loc.filter((part) => part !== 'body').join('.') : ''
          return `${location ? `${location}: ` : ''}${item.msg ?? 'Dato inválido'}`
        }).join('; ')
      : typeof rawDetail === 'string'
        ? rawDetail
        : rawDetail?.message ?? res.statusText
    throw new ApiError(res.status, detail || `HTTP ${res.status}`)
  }
  return res.json()
}

// Configuración de batería por defecto (la misma de la demo de Python).
export const BATERIA_DEFECTO = {
  capacity_kwh: 1500,
  power_kw: 300,
  initial_soc_kwh: 500,
  min_soc_kwh: 100,
  charge_efficiency: 0.95,
  peak_start_hour: 14,
  peak_end_hour: 17,
  alpha: 0.05,
  delta: 0.1,
}

// Red mesh DC sobre los paneles reales del campus (docs/mapa-paneles): un nodo por grupo de paneles.
// Genera lo que daría una hora de mediodía (0,8 kWh por kWp estimado); las demandas son de ejemplo
// hasta que haya medición por edificio. Las cubiertas de parqueo solo generan.
const DEMANDA_MEDIODIA = { 'Edificio N': 150, 'Edificio O': 90, 'Copérnico': 120 }
const ENLACES_MESH = [
  ['Parqueo este', 'Edificio N'], ['Parqueo del Edificio C', 'Edificio N'], ['Acceso norte', 'Edificio N'],
  ['Parqueo sur', 'Edificio N'], ['Parqueo sur', 'Copérnico'], ['Parqueo sur', 'Edificio O'],
  ['Edificio N', 'Edificio O'], ['Edificio N', 'Copérnico'], ['Copérnico', 'Edificio O'],
]
const centroGrupo = Object.fromEntries(PANELES.grupos.map((g) => [g.nombre, g.centro]))
const distancia = (a, b) => Math.hypot(centroGrupo[a].x - centroGrupo[b].x, centroGrupo[a].y - centroGrupo[b].y)

export const RED_MESH_DEFECTO = {
  nodes: PANELES.grupos.map((g) => ({
    name: g.nombre,
    generation_kwh: Math.round(g.kwp_estimado * 0.8),
    demand_kwh: DEMANDA_MEDIODIA[g.nombre] ?? 0,
  })),
  // Costo y pérdidas crecen con la distancia del cable DC (≈ 1 % de pérdida cada 100 m).
  links: ENLACES_MESH.map(([origin, destination]) => {
    const m = distancia(origin, destination)
    return {
      origin, destination, capacity_kwh: 150,
      transfer_cost_per_kwh: Math.round((0.005 + m * 0.0001) * 1000) / 1000,
      loss_fraction: Math.round((0.01 + m * 0.0001) * 1000) / 1000,
      switch_cost: 0,
    }
  }),
  central_cycling_cost_per_kwh: 0.12,
}

/** Posición real (m; x al este, y al sur) de cada nodo y el plano de paneles, para dibujar la red. */
export const PLANO_MESH = { centros: centroGrupo, sitios: PANELES.sitios, campus: PANELES.campus }

const notFoundToNull = (err) => {
  if (err instanceof ApiError && err.status === 404) return null
  throw err
}

/** Carga todo lo que muestra el dashboard. Devuelve { fuente, ...datos }. */
export async function cargarDashboard() {
  try {
    const health = await request('/health')
    const [campus, mediciones, pronostico, despacho, meshResult, weatherResult] = await Promise.all([
      request('/campus'),
      request('/measurements?limit=48'), // llegan de la más reciente a la más antigua
      request('/forecasts/latest').catch(notFoundToNull),
      request('/dispatch/latest').catch(notFoundToNull),
      // Si la red mesh falla, el resto del dashboard sigue funcionando.
      request('/mesh/solve', { method: 'POST', body: RED_MESH_DEFECTO })
        .then((mesh) => ({ mesh, meshError: null }))
        .catch((err) => ({ mesh: null, meshError: err.message })),
      request('/weather').then((weather) => ({ weather, weatherError: null }))
        .catch((err) => ({ weather: null, weatherError: err.message })),
    ])
    mediciones.reverse()
    return {
      fuente: 'api', health, campus, medicion: mediciones.at(-1) ?? null, mediciones, pronostico, despacho, ...meshResult, ...weatherResult,
    }
  } catch (err) {
    if (err instanceof ApiError) throw err // la API respondió con un error real
    return { fuente: 'ejemplo', ...mock.dashboard(BATERIA_DEFECTO) }
  }
}

/**
 * Prepara una API sin datos: sube mediciones si no hay, un pronóstico si no se pasa uno existente,
 * y calcula su despacho. Con un pronóstico existente no lo duplica.
 */
export async function sembrarDemo(forecastRunId = null) {
  const existentes = await request('/measurements?limit=1')
  if (existentes.length === 0) {
    await request('/measurements/batch', { method: 'POST', body: { records: mock.medicionesParaSubir() } })
  }
  let runId = forecastRunId
  if (!runId) {
    const pronostico = await request('/forecasts', { method: 'POST', body: mock.pronosticoParaSubir() })
    runId = pronostico.id
  }
  return request('/dispatch/plan', {
    method: 'POST',
    body: { forecast_run_id: runId, battery: BATERIA_DEFECTO },
  })
}

/**
 * Inicio de sesión. Contrato que debe implementar el backend:
 *   POST /api/v1/auth/login  { email, password, remember }
 *   200 → { access_token, token_type: "bearer", expires_in, user: { name, email, role } }
 *   401 → credenciales incorrectas (sin decir cuál de las dos) · 429 → demasiados intentos (Retry-After en s)
 * Devuelve la sesión o lanza un Error con `codigo`: credenciales | bloqueado | no_disponible | conexion.
 */
export async function iniciarSesion(email, password, remember) {
  let res
  try {
    res = await fetch(`${BASE}/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, remember }),
    })
  } catch {
    throw Object.assign(new Error('No se pudo conectar con el servidor. Revise su conexión e inténtelo de nuevo.'), { codigo: 'conexion' })
  }
  if (res.ok) return res.json()
  if (res.status === 401) throw Object.assign(new Error('El correo o la contraseña no son correctos.'), { codigo: 'credenciales' })
  if (res.status === 429) {
    const minutos = Math.max(1, Math.ceil(Number(res.headers.get('Retry-After') ?? 300) / 60))
    throw Object.assign(new Error(`Demasiados intentos fallidos. Espere ${minutos} min antes de volver a intentarlo.`), { codigo: 'bloqueado' })
  }
  if (res.status === 404 || res.status === 405 || res.status === 501) {
    throw Object.assign(new Error('Este servidor todavía no tiene el inicio de sesión activo (falta POST /api/v1/auth/login).'), { codigo: 'no_disponible' })
  }
  throw Object.assign(new Error(`El servidor respondió con un error (HTTP ${res.status}). Inténtelo en unos minutos.`), { codigo: 'conexion' })
}

/** Historial completo de mediciones (lo medido), de la más antigua a la más reciente, paginando de 1000 en 1000. */
export async function cargarHistorialMediciones() {
  const todas = []
  for (;;) {
    const lote = await request(`/measurements?limit=1000&offset=${todas.length}`)
    todas.push(...lote)
    if (lote.length < 1000) break
  }
  return todas.reverse()
}

/** Salida estadística del modelo 3P de un pronóstico, al estilo de EViews (GET /forecasts/{id}/statistics). */
export function cargarEstadisticas(forecastRunId) {
  return request(`/forecasts/${forecastRunId}/statistics`)
}

/** Recalcula el despacho del último pronóstico con otra configuración de batería. */
export function recalcularDespacho(forecastRunId, battery) {
  return request('/dispatch/plan', { method: 'POST', body: { forecast_run_id: forecastRunId, battery } })
}
