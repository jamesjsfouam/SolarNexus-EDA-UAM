import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'

const CLAVE = 'solarnexus-tema'
// Manual de marca: el dashboard es oscuro por defecto; el claro existe para informes e impresión.
const OPCIONES = [
  { valor: 'dark', nombre: 'Oscuro', Icono: Moon },
  { valor: 'light', nombre: 'Claro', Icono: Sun },
]

function leer() {
  try {
    return localStorage.getItem(CLAVE) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

/** Selector de tema oscuro/claro; la elección se recuerda en el navegador. */
export default function SelectorTema() {
  const [tema, setTema] = useState(leer)

  useEffect(() => {
    document.documentElement.dataset.theme = tema
    try {
      if (tema === 'dark') localStorage.removeItem(CLAVE)
      else localStorage.setItem(CLAVE, tema)
    } catch { /* sin localStorage la elección dura solo esta visita */ }
  }, [tema])

  return (
    <div className="selector-tema" role="radiogroup" aria-label="Tema de color">
      {OPCIONES.map(({ valor, nombre, Icono }) => (
        <button key={valor} type="button" role="radio" aria-checked={tema === valor} title={`Tema ${nombre.toLowerCase()}`}
          className={tema === valor ? 'activo' : ''} onClick={() => setTema(valor)}>
          <Icono size={18} aria-hidden="true" />
          <span className="solo-lectores">{nombre}</span>
        </button>
      ))}
    </div>
  )
}
