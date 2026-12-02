import { useEffect, useState } from 'react'
import App from './App.jsx'
import Login from './components/Login.jsx'

const CLAVE = 'solarnexus-sesion'
// Mientras el backend no tenga POST /auth/login, el acceso es opcional: VITE_REQUIERE_LOGIN=true lo exige.
const REQUIERE_LOGIN = import.meta.env.VITE_REQUIERE_LOGIN === 'true'

function leerSesion() {
  try {
    const crudo = sessionStorage.getItem(CLAVE) ?? localStorage.getItem(CLAVE)
    const sesion = crudo ? JSON.parse(crudo) : null
    if (sesion?.expira && Date.now() > sesion.expira) return { expirada: true }
    return sesion
  } catch {
    return null
  }
}

function guardarSesion(sesion, recordar) {
  try {
    const expira = sesion.expires_in ? Date.now() + sesion.expires_in * 1000 : null
    ;(recordar ? localStorage : sessionStorage).setItem(CLAVE, JSON.stringify({ ...sesion, expira }))
  } catch { /* sin almacenamiento la sesión dura solo esta visita */ }
}

/** Decide entre la pantalla de acceso y el dashboard. `#/login` muestra siempre el acceso (para revisarlo). */
export default function Raiz() {
  const [ruta, setRuta] = useState(() => location.hash)
  const [sesion, setSesion] = useState(leerSesion)

  useEffect(() => {
    const cambio = () => setRuta(location.hash)
    window.addEventListener('hashchange', cambio)
    return () => window.removeEventListener('hashchange', cambio)
  }, [])

  const verLogin = ruta === '#/login' || (REQUIERE_LOGIN && (!sesion || sesion.expirada))
  if (verLogin) {
    return (
      <Login motivo={sesion?.expirada ? 'expirada' : null} onEntrar={(nueva, recordar) => {
        guardarSesion(nueva, recordar)
        setSesion(nueva)
        history.replaceState(null, '', location.pathname)
        setRuta('')
      }} />
    )
  }
  return <App />
}
