import { useEffect, useId, useRef, useState } from 'react'
import { CircleCheck, Download, FileJson, FileSpreadsheet, FileText, OctagonAlert, RefreshCw } from 'lucide-react'
import { exportar, FORMATOS } from '../exportar.js'

const ICONOS = { xlsx: FileSpreadsheet, json: FileJson, pdf: FileText }

/**
 * Botón «Exportar» con menú de formatos (Excel, JSON, PDF). `obtener` devuelve (o promete) el documento
 * a exportar; se llama al elegir el formato, así el historial completo solo se descarga si se pide.
 */
export default function MenuExportar({ obtener, etiqueta = 'Exportar', descripcion }) {
  const [abierto, setAbierto] = useState(false)
  const [estado, setEstado] = useState(null) // { tipo: 'ocupado'|'ok'|'error', texto }
  const raiz = useRef(null)
  const id = useId()

  useEffect(() => {
    if (!abierto) return undefined
    const fuera = (e) => { if (!raiz.current?.contains(e.target)) setAbierto(false) }
    const tecla = (e) => { if (e.key === 'Escape') setAbierto(false) }
    document.addEventListener('pointerdown', fuera)
    document.addEventListener('keydown', tecla)
    raiz.current?.querySelector('[role="menuitem"]')?.focus()
    return () => { document.removeEventListener('pointerdown', fuera); document.removeEventListener('keydown', tecla) }
  }, [abierto])

  useEffect(() => {
    if (estado?.tipo !== 'ok') return undefined
    const t = setTimeout(() => setEstado(null), 4000)
    return () => clearTimeout(t)
  }, [estado])

  async function elegir(formato) {
    setAbierto(false)
    const nombre = FORMATOS.find((f) => f.id === formato).nombre
    setEstado({ tipo: 'ocupado', texto: `Preparando ${nombre}…` })
    try {
      await exportar(await obtener(), formato)
      setEstado({ tipo: 'ok', texto: `${nombre} descargado` })
    } catch (err) {
      setEstado({ tipo: 'error', texto: `No se pudo exportar: ${err.message}` })
    }
  }

  const ocupado = estado?.tipo === 'ocupado'
  return (
    <div className="exportar" ref={raiz}>
      <button type="button" className="btn btn-secundario" aria-haspopup="menu" aria-expanded={abierto} aria-controls={id}
        disabled={ocupado} aria-busy={ocupado} onClick={() => setAbierto(!abierto)} title={descripcion}>
        {ocupado ? <RefreshCw size={18} aria-hidden="true" className="girando" /> : <Download size={18} aria-hidden="true" />}
        {etiqueta}
      </button>
      {abierto && (
        <ul className="exportar-menu" role="menu" id={id} aria-label="Formato de exportación">
          {FORMATOS.map((f) => {
            const Icono = ICONOS[f.id]
            return (
              <li key={f.id} role="none">
                <button type="button" role="menuitem" onClick={() => elegir(f.id)}
                  onKeyDown={(e) => {
                    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
                    e.preventDefault()
                    const items = [...raiz.current.querySelectorAll('[role="menuitem"]')]
                    const i = items.indexOf(e.currentTarget)
                    items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus()
                  }}>
                  <Icono size={20} aria-hidden="true" />
                  <span><strong>{f.nombre}</strong><small>{f.detalle}</small></span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <span className="exportar-estado" role="status" aria-live="polite">
        {estado?.tipo === 'ok' && <><CircleCheck size={14} aria-hidden="true" />{estado.texto}</>}
        {estado?.tipo === 'error' && <><OctagonAlert size={14} aria-hidden="true" />{estado.texto}</>}
      </span>
    </div>
  )
}
