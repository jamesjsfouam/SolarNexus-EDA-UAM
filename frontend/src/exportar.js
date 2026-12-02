// Exportación de datos a JSON, Excel (.xlsx) y PDF.
//
// Cada conjunto se describe una sola vez como un «documento»: metadatos + tablas tipadas.
// Luego cada formato adapta la forma de los datos a su uso:
//   JSON  → para máquinas: valores crudos, fechas ISO 8601 en UTC, unidades y metadatos aparte.
//   Excel → para análisis: celdas tipadas (fecha, número, porcentaje) con formato, una hoja por tabla.
//   PDF   → para leer e imprimir: cifras en formato es-NI, hora local de Managua, fondo claro (manual p. 26);
//           un historial largo se resume por día (`pdfTablas`).
// Las librerías de Excel y PDF se cargan solo al exportar (import dinámico).

const ZONA = 'America/Managua'
const nf = (d) => new Intl.NumberFormat('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always', signDisplay: 'negative' })

/** Hora local de Managua de un instante ISO: { texto: '2026-12-02 14:00', fechaExcel: Date } */
function horaLocal(iso) {
  const partes = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(iso)).map((p) => [p.type, p.value]))
  const texto = `${partes.year}-${partes.month}-${partes.day} ${partes.hour}:${partes.minute}`
  // Excel no guarda zona horaria: se escribe la hora local como si fuera UTC para que la celda muestre la hora de Managua.
  const fechaExcel = new Date(Date.UTC(+partes.year, +partes.month - 1, +partes.day, +partes.hour, +partes.minute))
  return { texto, fechaExcel }
}

/** Texto de una celda para el PDF. */
function textoCelda(col, v) {
  if (v === null || v === undefined || v === '') return '—'
  if (col.tipo === 'fecha') return horaLocal(v).texto
  if (col.tipo === 'pct') return `${nf(col.decimales ?? 1).format(v * 100)} %`
  if (col.tipo === 'num') return nf(col.decimales ?? 2).format(v)
  return String(v)
}

const encabezado = (col) => (col.unidad ? `${col.titulo} (${col.unidad})` : col.titulo)

function nombreArchivo(doc, ext) {
  const sello = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')
  return `solarnexus-${doc.archivo}-${sello}.${ext}`
}

function descargar(blob, nombre) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

// ── JSON ─────────────────────────────────────────────────────────────────────
function aTablasJson(tablas) {
  return Object.fromEntries(tablas.map((t) => [t.clave, {
    unidades: Object.fromEntries(t.columnas.filter((c) => c.unidad).map((c) => [c.clave, c.unidad])),
    filas: t.filas.map((f) => Object.fromEntries(t.columnas.map((c) => [c.clave, f[c.clave] ?? null]))),
  }]))
}

function aJson(doc) {
  const cuerpo = {
    conjunto: doc.archivo,
    titulo: doc.titulo,
    naturaleza: doc.naturaleza, // medido | esperado | modelo
    generado: new Date().toISOString(),
    zona_horaria_original: 'UTC (ISO 8601)',
    metadatos: Object.fromEntries(doc.metadatos),
    ...(doc.json ?? { tablas: aTablasJson(doc.tablas) }),
  }
  descargar(new Blob([JSON.stringify(cuerpo, null, 2)], { type: 'application/json' }), nombreArchivo(doc, 'json'))
}

// ── Excel ────────────────────────────────────────────────────────────────────
const NOCHE = 'FF151B2E'
async function aExcel(doc) {
  const { default: ExcelJS } = await import('exceljs')
  const libro = new ExcelJS.Workbook()
  libro.creator = 'SolarNexus'
  libro.created = new Date()

  const meta = libro.addWorksheet('Metadatos')
  meta.columns = [{ header: 'Campo', key: 'k', width: 34 }, { header: 'Valor', key: 'v', width: 70 }]
  meta.addRow({ k: 'Conjunto', v: doc.titulo })
  meta.addRow({ k: 'Naturaleza', v: doc.naturaleza })
  meta.addRow({ k: 'Exportado', v: horaLocal(new Date().toISOString()).texto + ' (hora de Managua)' })
  doc.metadatos.forEach(([k, v]) => meta.addRow({ k, v: String(v) }))
  meta.addRow({})
  meta.addRow({ k: 'Fechas', v: 'Hora local de Managua (UTC−6). En JSON se exportan en UTC (ISO 8601).' })

  for (const t of doc.tablas) {
    const hoja = libro.addWorksheet(t.nombre.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] })
    hoja.columns = t.columnas.map((c) => ({
      header: encabezado(c), key: c.clave,
      width: Math.max(12, encabezado(c).length + 2, c.tipo === 'fecha' ? 18 : 0, c.tipo === 'texto' ? 22 : 0),
      style: {
        numFmt: c.tipo === 'fecha' ? 'yyyy-mm-dd hh:mm' : c.tipo === 'pct' ? `0.${'0'.repeat(c.decimales ?? 1)}%`
          : c.tipo === 'num' ? `#,##0${(c.decimales ?? 2) > 0 ? '.' + '0'.repeat(c.decimales ?? 2) : ''}` : undefined,
      },
    }))
    for (const f of t.filas) {
      hoja.addRow(Object.fromEntries(t.columnas.map((c) => {
        const v = f[c.clave]
        return [c.clave, v === null || v === undefined ? null : c.tipo === 'fecha' ? horaLocal(v).fechaExcel : v]
      })))
    }
    const cab = hoja.getRow(1)
    cab.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cab.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NOCHE } }
    cab.alignment = { vertical: 'middle' }
    hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: t.columnas.length } }
  }
  for (const h of [meta]) {
    h.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
    h.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NOCHE } }
  }
  const buffer = await libro.xlsx.writeBuffer()
  descargar(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nombreArchivo(doc, 'xlsx'))
}

// ── PDF ──────────────────────────────────────────────────────────────────────
// Colores del tema claro del manual (impresión): tinta #191919, texto-2 #5E635C, acento #1B64BE, plano #F6F7F5.
const TINTA = [25, 25, 25]
const TEXTO2 = [94, 99, 92]
const ACENTO = [27, 100, 190]
const PLANO = [246, 247, 245]
const BORDE = [218, 221, 215]

function isotipo(pdf, x, y, s) {
  // Geometría del isotipo (retícula 64): sol r7 en (44,16) y trazo de dos arcos r12, grosor 9.
  const u = s / 64
  pdf.setFillColor(...ACENTO)
  pdf.circle(x + 44 * u, y + 16 * u, 7 * u, 'F')
  pdf.setDrawColor(...ACENTO)
  pdf.setLineWidth(9 * u)
  pdf.setLineCap('round')
  const arco = (cx, cy, r, a0, a1) => {
    const pasos = 24
    const pts = []
    for (let i = 0; i <= pasos; i++) {
      const a = a0 + ((a1 - a0) * i) / pasos
      pts.push([x + (cx + r * Math.cos(a)) * u, y + (cy + r * Math.sin(a)) * u])
    }
    for (let i = 1; i < pts.length; i++) pdf.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1])
  }
  arco(30, 20, 12, -Math.PI / 2, -Math.PI * 1.5) // de arriba a abajo por la izquierda
  arco(30, 44, 12, -Math.PI / 2, Math.PI) // de arriba a la izquierda por la derecha y abajo
}

async function aPdf(doc) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const tablas = doc.pdfTablas ?? doc.tablas
  const anchoTablas = Math.max(...tablas.map((t) => t.columnas.length))
  const pdf = new jsPDF({ orientation: anchoTablas > 6 ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' })
  const W = pdf.internal.pageSize.getWidth()
  const M = 16

  isotipo(pdf, M, 12, 10)
  pdf.setFont('helvetica', 'bold').setFontSize(13).setTextColor(...TINTA)
  pdf.text('SolarNexus', M + 13, 19)
  pdf.setFont('helvetica', 'normal').setFontSize(9).setTextColor(...TEXTO2)
  pdf.text(`Exportado ${horaLocal(new Date().toISOString()).texto} · hora de Managua`, W - M, 19, { align: 'right' })
  pdf.setDrawColor(...ACENTO).setLineWidth(0.6).line(M, 25, W - M, 25)

  pdf.setFont('helvetica', 'bold').setFontSize(18).setTextColor(...TINTA)
  pdf.text(doc.titulo, M, 36)
  let y = 42
  pdf.setFont('helvetica', 'normal').setFontSize(9.5).setTextColor(...TEXTO2)
  for (const [k, v] of [['Naturaleza', doc.naturaleza], ...doc.metadatos]) {
    const linea = pdf.splitTextToSize(`${k}: ${v}`, W - 2 * M)
    pdf.text(linea, M, y)
    y += 4.6 * linea.length
  }

  for (const t of tablas) {
    y += 6
    if (y > pdf.internal.pageSize.getHeight() - 40) { pdf.addPage(); y = 20 }
    pdf.setFont('helvetica', 'bold').setFontSize(11.5).setTextColor(...TINTA)
    pdf.text(t.nombre, M, y)
    autoTable(pdf, {
      startY: y + 3,
      margin: { left: M, right: M },
      head: [t.columnas.map(encabezado)],
      body: t.filas.map((f) => t.columnas.map((c) => textoCelda(c, f[c.clave]))),
      styles: { font: 'helvetica', fontSize: 8.5, textColor: TINTA, cellPadding: 1.6, lineColor: BORDE, lineWidth: 0.1 },
      headStyles: { fillColor: ACENTO, textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: PLANO },
      columnStyles: Object.fromEntries(t.columnas.map((c, i) => [i, { halign: c.tipo === 'num' || c.tipo === 'pct' ? 'right' : 'left' }])),
    })
    y = pdf.lastAutoTable.finalY
  }

  const paginas = pdf.getNumberOfPages()
  for (let p = 1; p <= paginas; p++) {
    pdf.setPage(p)
    pdf.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...TEXTO2)
    pdf.text(`SolarNexus · ${doc.titulo}`, M, pdf.internal.pageSize.getHeight() - 8)
    pdf.text(`${p} / ${paginas}`, W - M, pdf.internal.pageSize.getHeight() - 8, { align: 'right' })
  }
  pdf.save(nombreArchivo(doc, 'pdf'))
}

export const FORMATOS = [
  { id: 'xlsx', nombre: 'Excel', detalle: 'Celdas tipadas, una hoja por tabla' },
  { id: 'json', nombre: 'JSON', detalle: 'Datos crudos con fechas ISO en UTC' },
  { id: 'pdf', nombre: 'PDF', detalle: 'Informe para leer e imprimir' },
]

export async function exportar(doc, formato) {
  if (formato === 'json') return aJson(doc)
  if (formato === 'xlsx') return aExcel(doc)
  if (formato === 'pdf') return aPdf(doc)
  throw new Error(`Formato desconocido: ${formato}`)
}

// ── Documentos de cada conjunto ──────────────────────────────────────────────
const col = (clave, titulo, tipo = 'num', unidad, decimales) => ({ clave, titulo, tipo, unidad, decimales })

/** Resumen diario de las mediciones: el PDF es para leer, no para miles de filas horarias. */
function resumenDiario(mediciones) {
  const dias = new Map()
  for (const m of mediciones) {
    const dia = horaLocal(m.interval_start).texto.slice(0, 10)
    const d = dias.get(dia) ?? { dia, horas: 0, t: 0, h: 0, consumo: 0, pv: 0 }
    d.horas += 1
    d.t += m.temperature_c
    d.h += m.humidity_pct
    d.consumo += m.consumption_kwh ?? 0
    d.pv += m.pv_generation_kwh ?? 0
    dias.set(dia, d)
  }
  return [...dias.values()].map((d) => ({
    dia: d.dia, horas: d.horas, temperatura: d.t / d.horas, humedad: d.h / d.horas, consumo: d.consumo, pv: d.pv,
  }))
}

/** Lo medido: historial completo de mediciones horarias del campus. */
export function docMediciones(mediciones, campus) {
  const muchas = mediciones.length > 24 * 31
  return {
    // En PDF, más de un mes de horas se resume por día (Excel y JSON conservan cada hora).
    pdfTablas: muchas ? [{
      clave: 'diario', nombre: 'Resumen diario (el detalle horario está en Excel y JSON)',
      columnas: [col('dia', 'Día', 'texto'), col('horas', 'Horas', 'num', null, 0), col('temperatura', 'Temp. media', 'num', '°C', 1),
        col('humedad', 'Humedad media', 'num', '%', 1), col('consumo', 'Consumo', 'num', 'kWh', 0), col('pv', 'Generación solar', 'num', 'kWh', 0)],
      filas: resumenDiario(mediciones),
    }] : null,
    archivo: 'mediciones', titulo: 'Mediciones del campus', naturaleza: 'medido',
    metadatos: [['Campus', campus?.campus_name ?? 'Campus'], ['Horas', mediciones.length],
      ['Desde', mediciones.length ? horaLocal(mediciones[0].interval_start).texto : '—'],
      ['Hasta', mediciones.length ? horaLocal(mediciones.at(-1).interval_start).texto : '—']],
    tablas: [{
      clave: 'mediciones', nombre: 'Mediciones horarias',
      columnas: [col('interval_start', 'Hora', 'fecha'), col('temperature_c', 'Temperatura', 'num', '°C', 1),
        col('humidity_pct', 'Humedad', 'num', '%', 1), col('activity_index', 'Actividad', 'num', '0–1', 3),
        col('conditioned_area_m2', 'Área climatizada', 'num', 'm²', 0), col('consumption_kwh', 'Consumo', 'num', 'kWh', 2),
        col('pv_generation_kwh', 'Generación solar', 'num', 'kWh', 2), col('source', 'Fuente', 'texto')],
      filas: mediciones,
    }],
  }
}

/**
 * Lo esperado: pronóstico de demanda y generación solar. Si se pasan las estadísticas del modelo
 * (`GET /forecasts/{id}/statistics`), se añaden sus tablas (ecuación, estadísticos, pruebas, Tb,
 * correlograma y evaluación) detrás del pronóstico horario, y en JSON el informe completo.
 */
export function docPronostico(pronostico, estadisticas = null) {
  const est = estadisticas ? docEstadisticas(estadisticas) : null
  const tablaPronostico = {
    clave: 'pronostico', nombre: 'Pronóstico horario',
    columnas: [col('interval_start', 'Hora', 'fecha'), col('demand_kwh', 'Demanda prevista', 'num', 'kWh', 2),
      col('pv_generation_kwh', 'Generación solar prevista', 'num', 'kWh', 2),
      col('probability_within_margin', 'Prob. dentro del margen', 'pct', null, 1)],
    filas: pronostico.points,
  }
  const tablas = [tablaPronostico, ...(est?.tablas ?? [])]
  return {
    archivo: `pronostico-${pronostico.id}`, titulo: `Pronóstico #${pronostico.id}`, naturaleza: 'esperado',
    metadatos: [['Modelo', `${pronostico.model_name} v${pronostico.model_version}`],
      ['Generado', horaLocal(pronostico.generated_at).texto], ['Notas', pronostico.notes ?? '—'],
      ...(est ? est.metadatos : [['Estadísticas del modelo', 'No disponibles para este pronóstico']])],
    tablas,
    // En JSON: las tablas como en el resto de conjuntos y, además, el informe estadístico completo.
    ...(estadisticas ? { json: { tablas: aTablasJson(tablas), informe_modelo: estadisticas } } : {}),
  }
}

/** Lo planificado: despacho horario de la batería para el pronóstico. */
export function docDespacho(despacho, regimenes) {
  return {
    archivo: `despacho-${despacho.id ?? 'actual'}`, titulo: 'Plan de despacho de la batería', naturaleza: 'esperado',
    metadatos: [['Pronóstico', `#${despacho.forecast_run_id ?? '—'}`],
      ['Batería', `${despacho.battery_capacity_kwh} kWh · ${despacho.battery_power_kw} kW · reserva ${despacho.min_soc_kwh} kWh`],
      ['Franja pico', `${despacho.peak_start_hour ?? '—'}–${despacho.peak_end_hour ?? '—'} h`]],
    tablas: [{
      clave: 'despacho', nombre: 'Despacho horario',
      columnas: [col('interval_start', 'Hora', 'fecha'), col('regimen', 'Régimen', 'texto'),
        col('demand_kwh', 'Demanda', 'num', 'kWh', 2), col('pv_generation_kwh', 'Solar', 'num', 'kWh', 2),
        col('grid_import_kwh', 'Compra a la red', 'num', 'kWh', 2), col('battery_charge_kwh', 'Carga batería', 'num', 'kWh', 2),
        col('battery_discharge_kwh', 'Descarga batería', 'num', 'kWh', 2), col('export_kwh', 'Exportación', 'num', 'kWh', 2),
        col('soc_after_kwh', 'Energía en batería', 'num', 'kWh', 2), col('probability_within_margin', 'Prob. margen', 'pct', null, 1)],
      filas: despacho.points.map((p) => ({ ...p, regimen: regimenes[p.regime]?.nombre ?? p.regime })),
    }],
  }
}

/** El modelo: salida estadística tipo EViews. En JSON se exporta la respuesta completa de la API. */
export function docEstadisticas(d) {
  const r = d.resumen
  return {
    archivo: `estadisticas-pronostico-${d.forecast_id}`, titulo: `Estadísticas del modelo 3P · pronóstico #${d.forecast_id}`,
    naturaleza: 'modelo',
    metadatos: [['Variable dependiente', d.variable_dependiente], ['Método', d.metodo],
      ['Muestra', `${d.muestra.desde} — ${d.muestra.hasta} (${d.muestra.observaciones} obs.)`],
      ['Covarianza HAC', d.covarianza_hac], ['Ecuación', d.ecuacion]],
    json: { informe: d },
    tablas: [
      { clave: 'coeficientes', nombre: 'Ecuación', columnas: [col('variable', 'Variable', 'texto'), col('coeficiente', 'Coeficiente', 'num', null, 6),
        col('ee_mco', 'EE MCO', 'num', null, 6), col('t_mco', 't MCO', 'num', null, 4), col('p_mco', 'Prob. MCO', 'num', null, 4),
        col('ee_hac', 'EE HAC', 'num', null, 6), col('t_hac', 't HAC', 'num', null, 4), col('p_hac', 'Prob. HAC', 'num', null, 4)],
        filas: d.coeficientes.map((c) => ({ variable: c.variable, coeficiente: c.coeficiente, ee_mco: c.mco.error_estandar, t_mco: c.mco.t,
          p_mco: c.mco.p, ee_hac: c.hac.error_estandar, t_hac: c.hac.t, p_hac: c.hac.p })) },
      { clave: 'resumen', nombre: 'Estadísticos de la regresión', columnas: [col('nombre', 'Estadístico', 'texto'), col('valor', 'Valor', 'num', null, 6)],
        filas: [['R²', r.r2], ['R² ajustado', r.r2_ajustado], ['Error est. de la regresión', r.error_estandar_regresion],
          ['Suma de cuadrados de residuos', r.suma_cuadrados_residuos], ['Log verosimilitud', r.log_verosimilitud],
          ['Estadístico F', r.estadistico_f], ['Prob(F)', r.prob_f], ['Media var. dependiente', r.media_dependiente],
          ['D.E. var. dependiente', r.de_dependiente], ['Criterio de Akaike', r.akaike], ['Criterio de Schwarz', r.schwarz],
          ['Criterio de Hannan-Quinn', r.hannan_quinn], ['Durbin-Watson', r.durbin_watson], ['Factor de Duan', d.factor_duan]]
          .map(([nombre, valor]) => ({ nombre, valor })) },
      { clave: 'pruebas', nombre: 'Pruebas de residuos', columnas: [col('nombre', 'Prueba', 'texto'), col('hipotesis_nula', 'Hipótesis nula', 'texto'),
        col('estadistico', 'Estadístico', 'num', null, 4), col('p', 'Prob.', 'num', null, 4), col('veredicto', 'Al 5 %', 'texto')],
        filas: d.pruebas_residuos.map((p) => ({ ...p, veredicto: p.rechaza_5pct ? 'Se rechaza' : 'No se rechaza' })) },
      { clave: 'seleccion_tb', nombre: 'Selección de Tb', columnas: [col('tb', 'Tb', 'num', '°C', 0), col('akaike', 'Akaike', 'num', null, 6),
        col('r2', 'R²', 'num', null, 6), col('elegida', 'Elegida', 'texto')],
        filas: d.seleccion_tb.map((t) => ({ ...t, elegida: t.elegido ? 'Sí' : '' })) },
      { clave: 'correlograma', nombre: 'Correlograma', columnas: [col('rezago', 'Rezago', 'num', null, 0), col('ac', 'AC', 'num', null, 3),
        col('pac', 'PAC', 'num', null, 3), col('q', 'Q', 'num', null, 2), col('p', 'Prob.', 'num', null, 4)], filas: d.correlograma },
      { clave: 'evaluacion', nombre: 'Evaluación ASHRAE 14', columnas: [col('muestra', 'Muestra', 'texto'), col('n', 'n', 'num', null, 0),
        col('cv_rmse_pct', 'CV(RMSE)', 'num', '%', 2), col('nmbe_pct', 'NMBE', 'num', '%', 2), col('mape_pct', 'MAPE', 'num', '%', 2),
        col('r2', 'R²', 'num', null, 4), col('cumple', 'ASHRAE 14', 'texto')],
        filas: [['Dentro de muestra (horario)', d.evaluacion.dentro_muestra], ['Fuera de muestra (horario)', d.evaluacion.fuera_muestra_horario],
          ['Fuera de muestra (diario)', d.evaluacion.fuera_muestra_diario]]
          .map(([muestra, m]) => ({ muestra, ...m, cumple: m.cumple_ashrae ? 'Cumple' : 'No cumple' })) },
    ],
  }
}
