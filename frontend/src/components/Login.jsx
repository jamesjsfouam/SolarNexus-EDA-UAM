import { useId, useRef, useState } from 'react'
import { Eye, EyeOff, LogIn, OctagonAlert, RefreshCw, TriangleAlert } from 'lucide-react'
import { iniciarSesion } from '../api.js'
import { Aurora, LogoApilado } from './Marca.jsx'

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validar({ email, password }) {
  const e = {}
  if (!email.trim()) e.email = 'Escriba su correo.'
  else if (!CORREO.test(email.trim())) e.email = 'Revise el formato del correo (nombre@dominio).'
  if (!password) e.password = 'Escriba su contraseña.'
  return e
}

function ErrorCampo({ id, texto }) {
  return texto ? <span className="login-error-campo" id={id}><OctagonAlert size={14} aria-hidden="true" />{texto}</span> : null
}

/**
 * Pantalla de acceso (manual de marca: aurora completa, vidrio nivel 1, logo apilado, campos de 44 px).
 * `onEntrar(sesion)` recibe la respuesta de POST /auth/login. `motivo` muestra un aviso previo
 * (p. ej. «expirada»). En desarrollo, si el backend aún no tiene el endpoint, ofrece continuar sin sesión.
 */
export default function Login({ onEntrar, motivo }) {
  const [datos, setDatos] = useState({ email: '', password: '', remember: false })
  const [errores, setErrores] = useState({})
  const [verClave, setVerClave] = useState(false)
  const [estado, setEstado] = useState({ enviando: false, error: null })
  const form = useRef(null)
  const id = useId()

  async function enviar(e) {
    e.preventDefault()
    const errs = validar(datos)
    setErrores(errs)
    if (Object.keys(errs).length) {
      form.current.querySelector(`[name="${Object.keys(errs)[0]}"]`)?.focus()
      return
    }
    setEstado({ enviando: true, error: null })
    try {
      const sesion = await iniciarSesion(datos.email.trim(), datos.password, datos.remember)
      onEntrar(sesion, datos.remember)
    } catch (err) {
      setEstado({ enviando: false, error: err })
      if (err.codigo === 'credenciales') setDatos((d) => ({ ...d, password: '' }))
    }
  }

  const cambiar = (campo) => (e) => {
    const valor = e.target.type === 'checkbox' ? e.target.checked : e.target.value
    setDatos((d) => ({ ...d, [campo]: valor }))
    if (errores[campo]) setErrores((er) => ({ ...er, [campo]: undefined }))
  }
  const error = estado.error

  return (
    <div className="login">
      <Aurora />
      <main className="login-centro">
        <section className="login-panel glass-1" aria-labelledby={`${id}-titulo`}>
          <LogoApilado ancho={168} className="login-logo" />
          <div className="login-encabezado">
            <h1 id={`${id}-titulo`}>Iniciar sesión</h1>
            <p>Acceda al pronóstico de demanda y al plan de batería del campus.</p>
          </div>

          {motivo === 'expirada' && !error && (
            <div className="aviso glass-3" role="status">
              <TriangleAlert size={20} aria-hidden="true" />
              <div><strong>Su sesión se cerró por inactividad.</strong>Vuelva a iniciar sesión para continuar donde lo dejó.</div>
            </div>
          )}
          {error && (
            <div className={`aviso glass-3 ${error.codigo === 'no_disponible' ? '' : 'aviso-critico'}`} role="alert">
              {error.codigo === 'no_disponible' ? <TriangleAlert size={20} aria-hidden="true" /> : <OctagonAlert size={20} aria-hidden="true" />}
              <div>
                <strong>{error.codigo === 'credenciales' ? 'No pudimos iniciar su sesión' : error.codigo === 'bloqueado' ? 'Acceso bloqueado temporalmente'
                  : error.codigo === 'no_disponible' ? 'Inicio de sesión no disponible' : 'Sin conexión con el servidor'}</strong>
                {error.message}
                {error.codigo === 'no_disponible' && import.meta.env.DEV && (
                  <button type="button" className="login-enlace" onClick={() => onEntrar({ user: { name: 'Modo desarrollo', role: 'desarrollo' } }, false)}>
                    Continuar en modo desarrollo
                  </button>
                )}
              </div>
            </div>
          )}

          <form ref={form} className="login-form" noValidate onSubmit={enviar}>
            <div className={`login-campo ${errores.email ? 'con-error' : ''}`}>
              <label htmlFor={`${id}-email`}>Correo institucional</label>
              <input id={`${id}-email`} name="email" type="email" autoComplete="username" inputMode="email" spellCheck="false"
                placeholder="nombre@dominio.edu.ni" value={datos.email} onChange={cambiar('email')}
                aria-invalid={Boolean(errores.email)} aria-describedby={errores.email ? `${id}-email-err` : undefined} />
              <ErrorCampo id={`${id}-email-err`} texto={errores.email} />
            </div>

            <div className={`login-campo ${errores.password ? 'con-error' : ''}`}>
              <div className="login-etiquetas">
                <label htmlFor={`${id}-clave`}>Contraseña</label>
                <a href="#/recuperar" className="login-enlace">¿Olvidó su contraseña?</a>
              </div>
              <div className="login-clave">
                <input id={`${id}-clave`} name="password" type={verClave ? 'text' : 'password'} autoComplete="current-password"
                  value={datos.password} onChange={cambiar('password')}
                  aria-invalid={Boolean(errores.password)} aria-describedby={errores.password ? `${id}-clave-err` : undefined} />
                <button type="button" className="login-ver" onClick={() => setVerClave(!verClave)}
                  aria-label={verClave ? 'Ocultar la contraseña' : 'Mostrar la contraseña'} aria-pressed={verClave}>
                  {verClave ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
                </button>
              </div>
              <ErrorCampo id={`${id}-clave-err`} texto={errores.password} />
            </div>

            <label className="login-recordar">
              <input type="checkbox" checked={datos.remember} onChange={cambiar('remember')} />
              <span className="login-check" aria-hidden="true" />
              Recordar este equipo durante 30 días
            </label>

            <button type="submit" className="btn btn-primary login-entrar" disabled={estado.enviando} aria-busy={estado.enviando}>
              {estado.enviando ? <RefreshCw size={18} aria-hidden="true" className="girando" /> : <LogIn size={18} aria-hidden="true" />}
              {estado.enviando ? 'Iniciando sesión…' : 'Iniciar sesión'}
            </button>
          </form>

          <p className="login-pie">Acceso para ingeniería, gestión energética y estudiantes. ¿No tiene cuenta? Pídala al equipo de gestión energética.</p>
        </section>
        <p className="login-version mono">SolarNexus · pronóstico energético del campus · Managua</p>
      </main>
    </div>
  )
}
