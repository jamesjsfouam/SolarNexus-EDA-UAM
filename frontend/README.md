# SolarNexus · Dashboard frontend

Dashboard React + Vite que consume la API REST descrita en `docs/API_CONTRACT.md`.

## Puesta en marcha

Desde la carpeta `frontend/`:

```bash
cp .env.example .env        # Windows: Copy-Item .env.example .env
npm install
npm run dev                 # http://localhost:5173
```

Desde la raíz del repositorio, levanta la API en otra terminal:

```bash
python -m pip install -e ".[dev]"
uvicorn solarnexus.api.main:app --reload
```

El frontend usa por defecto `/api/v1` y Vite reenvía esas peticiones a
`http://127.0.0.1:8000`. Así el desarrollo local no depende de CORS ni de
que el navegador conozca la dirección interna del backend.

## Configuración y seguridad

- `VITE_API_URL`: URL base consumida por el navegador. Déjala en `/api/v1`
  para utilizar el proxy de desarrollo.
- `SOLARNEXUS_API_PROXY_TARGET`: dirección del backend a la que Vite reenvía
  las peticiones. Usa la IP o hostname correcto si la API está en otro equipo.
- `SOLARNEXUS_API_KEY`: opcional; Vite la lee solo en el servidor de desarrollo
  y añade `X-API-Key` al reenviar las peticiones. No la escribas con prefijo
  `VITE_` ni la incluyas en el bundle del navegador.

El proxy de Vite solo sirve para desarrollo. En producción utiliza un reverse
proxy/backend del mismo origen que proteja la clave compartida. Si se define
una URL absoluta en `VITE_API_URL`, las peticiones salen directamente desde
el navegador y el proxy local no se utiliza.

Si la API no responde, el dashboard presenta datos de ejemplo. Si el backend
responde pero aún no tiene un pronóstico, permite cargar datos de demostración
(48 h de mediciones si no hay ninguna, un pronóstico y su despacho). Si ya
existe un pronóstico sin despacho, calcula el despacho sobre ese mismo
pronóstico sin duplicarlo.

## Comandos

```bash
npm run dev       # servidor de desarrollo
npm run lint      # oxlint
npm run build     # compilación de producción
npm run preview   # sirve la compilación
```

## Trabajo en equipo

- Una rama por tarea, creada desde la rama de integración vigente: `feat/…`, `fix/…`, `docs/…`
  (no `frontend/…`: ya existe una rama llamada `frontend`).
- Commits con el formato `tipo(ámbito): descripción` (`feat(frontend): …`, `fix(api): …`).
- Antes de abrir el PR: `npm run lint` y `npm run build` sin errores; en el backend, `pytest`.
- Todo entra por PR revisado; nada de `push --force` a ramas compartidas.
- No se suben `.env`, bases `*.db` ni `.claude/`.

## Estructura

| Archivo | Contenido |
| --- | --- |
| `src/main.jsx` | Punto de entrada: tokens de marca, estilos y `<Raiz />` |
| `src/Raiz.jsx` | Enrutado por hash (`#/login`) y sesión guardada |
| `src/App.jsx` | Panel principal: resumen, pronóstico, despacho, mediciones y red DC |
| `src/api.js` | Cliente HTTP, errores, login, historial, estadísticas y recálculo del despacho |
| `src/exportar.js` | Exportación a Excel, JSON y PDF de cada conjunto de datos |
| `src/mock.js` | Datos sintéticos para modo sin API |
| `src/formato.js` | Formato de horas y números (es-NI), regímenes y glosario |
| `src/components/Login.jsx` | Pantalla de inicio de sesión |
| `src/components/EstadisticasModelo.jsx` | Salida estadística del modelo 3P al estilo de EViews |
| `src/components/MenuExportar.jsx` | Botón «Exportar» con menú de formatos accesible |
| `src/components/Marca.jsx`, `IconosMarca.jsx` | Logo, fondo aurora e iconos propios del dominio |
| `src/components/SelectorTema.jsx` | Selector de tema oscuro / claro |
| `src/components/Graficos.jsx` | Gráficos horarios de demanda, despacho, batería y mediciones (Recharts) |
| `src/components/DiaCampus.jsx` | "El día del campus" (cielo de 24 h) y tramos de operación con nombre |
| `src/components/Ayuda.jsx` | Ícono de ayuda con la explicación de cada término técnico |
| `src/components/RedMesh.jsx` | Diagrama y tabla de red Mesh DC |
| `vite.config.js` | Proxy local para la API, encabezado de servicio opcional y acceso a `../marca` |

## Diseño

El dashboard sigue el **manual de marca SolarNexus v1.0** ([`../marca/README.md`](../marca/README.md)).

- Tokens: `src/main.jsx` importa `../marca/tokens/solarnexus.css` (fuente única); `src/index.css`
  solo los usa. No se escriben hex sueltos en los componentes.
- Tema oscuro por defecto; el claro se elige en el selector y se recuerda en el navegador.
- Fondo aurora, cabecera fija de vidrio y gráficos sobre placa opaca (`.card`); vidrio
  nivel 2 para tarjetas que no son gráficos (`.vidrio`).
- Logo e iconos propios del dominio en `src/components/Marca.jsx` e `IconosMarca.jsx`;
  el resto de iconos, de [`lucide-react`](https://lucide.dev).
- Cifras en formato es-NI (`1.655.940`, `0,95`) y tabulares en KPI y tablas.
- Colores de datos con significado fijo: demanda, red, solar, batería; chips de régimen
  según el manual. Contrastes WCAG AA en ambos temas.
- `vite.config.js` permite servir `../marca` en desarrollo (`server.fs.allow`).

## Inicio de sesión

La pantalla de acceso (`src/components/Login.jsx`) sigue el manual: aurora completa, panel de vidrio
nivel 1, logo apilado, campos de 44 px y errores con icono y texto. Se ve en `/#/login`.

El backend **todavía no tiene usuarios**. Contrato que debe implementar:

```
POST /api/v1/auth/login   { "email", "password", "remember" }
200 → { "access_token", "token_type": "bearer", "expires_in", "user": { "name", "email", "role" } }
401 → credenciales incorrectas (no decir cuál de las dos)
429 → demasiados intentos, con cabecera Retry-After en segundos
```

Mientras tanto el acceso es opcional. Con `VITE_REQUIERE_LOGIN=true` el dashboard exige iniciar
sesión; en desarrollo, si el endpoint no existe, la pantalla lo dice y ofrece «Continuar en modo
desarrollo». La sesión se guarda en `sessionStorage` (o `localStorage` con «Recordar este equipo»).

## Datos

El consumo se importa (no se lee de los medidores). Con la API vacía, el botón «Cargar demo» siembra 48 h de mediciones, un pronóstico y su despacho.
Para un año completo, importa el Excel de demostración desde la raíz del repositorio:

```bash
python -m solarnexus.estadistica subir --excel datos_demo/consumo_campus_365_dias.xlsx --destino http://localhost:8000
```

La tabla de columnas obligatorias está en el README de la raíz («Datos que hay que importar»).

## Estadísticas del modelo

En Pronóstico, «Estadísticas del modelo» abre la salida al estilo de EViews que sirve
`GET /api/v1/forecasts/{id}/statistics`: ecuación con errores MCO y HAC (Newey-West), estadísticos
de la regresión, pruebas de residuos, correlograma, real vs. ajustado, selección de la temperatura
base y evaluación ASHRAE 14. Solo aparece con datos de la API.

## Exportar

Cada sección tiene un botón «Exportar» a Excel, JSON o PDF (`src/exportar.js`):

| Sección | Naturaleza | Contenido |
| --- | --- | --- |
| Pronóstico | esperado | Pronóstico horario **y las tablas estadísticas del modelo** (ecuación, estadísticos, pruebas, Tb, correlograma, evaluación) |
| Despacho | esperado | Plan horario de la batería con régimen, red, solar y estado de carga |
| Mediciones | medido | Historial completo de mediciones horarias |
| Estadísticas del modelo | modelo | Solo la salida estadística |

Cada formato adapta la forma de los datos: JSON con valores crudos, fechas UTC y, en el pronóstico,
el informe estadístico completo (`informe_modelo`); Excel con celdas tipadas en hora de Managua y una
hoja por tabla; PDF como informe legible (un historial largo se resume por día). Si la API no puede
calcular las estadísticas, el pronóstico se exporta solo y los metadatos lo indican.

## Clima

El dashboard consulta `GET /api/v1/weather` a través del proxy de Vite. No se
necesita una clave de Open-Meteo. Si el servicio meteorológico no responde,
el resto del dashboard sigue disponible y muestra un aviso no bloqueante.
