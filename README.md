<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="marca/svg/solarnexus-horizontal-oscuro.svg">
  <img src="marca/svg/solarnexus-horizontal.svg" alt="SolarNexus" width="320">
</picture>

### Pronóstico de demanda, despacho de batería con *peak shaving* y red mesh DC para el campus UAM (Managua)

![Estado](https://img.shields.io/badge/Estado-En%20desarrollo-1B64BE?style=flat-square)
![Modelo](https://img.shields.io/badge/Modelo-3P%20ASHRAE%2014-2DD4AE?style=flat-square)
![Despacho](https://img.shields.io/badge/Despacho-Peak%20shaving-FF8A4C?style=flat-square)
![Red](https://img.shields.io/badge/Red-Mesh%20DC%20%C2%B7%20MILP-64A8F5?style=flat-square)

*El modelo econométrico de punto de cambio para enfriamiento (**3P**) deja de ser una herramienta de auditoría y pasa a pronosticar el consumo de las próximas 24 horas para decidir qué hace la batería. Basado en el whitepaper «Optimización ambiental sin hardware en el campus UAM (Managua)».*

</div>

---

## Contenido

1. [Qué hace](#qué-hace)
2. [Arquitectura](#arquitectura)
3. [Datos: se importa el consumo](#datos-se-importa-el-consumo)
4. [Balance energético](#balance-energético)
5. [Modelo econométrico 3P](#modelo-econométrico-3p)
6. [Despacho de la batería (*peak shaving*)](#despacho-de-la-batería-peak-shaving)
7. [Red mesh DC](#red-mesh-dc)
8. [Puesta en marcha](#puesta-en-marcha)
9. [API REST](#api-rest)
10. [Dashboard](#dashboard)
11. [Estructura del repositorio](#estructura-del-repositorio)
12. [Trabajo en equipo](#trabajo-en-equipo)

---

## Qué hace

Con el historial horario de consumo del campus, el clima y el calendario académico, SolarNexus:

1. **Estima el modelo 3P** (MCO con errores HAC) y elige la temperatura base por mínimo AIC.
2. **Pronostica las próximas 24 horas** de demanda y de generación solar, con la probabilidad calibrada de que el consumo real caiga dentro del margen.
3. **Planifica la batería** hora a hora: cargar al mediodía, descargar en la franja pico (14–17 h) o dejar que el excedente se exporte cuando no hay pico.
4. **Reparte energía entre edificios** por una red mesh DC (MILP con precios sombra).
5. **Lo muestra en un dashboard** con las estadísticas del modelo al estilo de EViews y exportación a Excel, JSON y PDF.

> [!IMPORTANT]
> El objetivo es reducir la compra a la red en horas pico, cuando la generación marginal del SIN es térmica a búnker, sin ampliar el hardware del campus.

---

## Arquitectura

```mermaid
flowchart LR
    subgraph Datos["1 · Datos"]
        XL["Excel / CSV horario<br/>consumo, actividad, área, PV"]
        CL["Clima<br/>Copérnico o Open-Meteo / NASA POWER"]
    end

    subgraph API["2 · API REST (FastAPI)"]
        M[("Mediciones")]
        F[("Pronósticos")]
        D[("Despachos")]
    end

    subgraph Est["3 · Estadística (Python · R)"]
        O["Modelo 3P<br/>MCO + HAC, Tb por AIC"]
        P["Pronóstico 24 h<br/>+ probabilidad calibrada"]
    end

    subgraph Ctl["4 · Despacho"]
        B["Controlador de batería<br/>carga · peak shaving · exporta"]
        MS["Red mesh DC<br/>MILP + precios sombra"]
    end

    UI["5 · Dashboard (React)<br/>estadísticas · exportar"]

    XL -->|"importar"| M
    CL -->|"completa huecos"| M
    M --> O --> P --> F
    F --> B --> D
    F --> MS
    M & F & D --> UI

    classDef dato fill:#151B2E,stroke:#64A8F5,color:#F3F5F7
    classDef est fill:#151B2E,stroke:#7FA8FF,color:#F3F5F7
    classDef ctl fill:#151B2E,stroke:#FF8A4C,color:#F3F5F7
    classDef ui fill:#1B64BE,stroke:#7FA8FF,color:#FFFFFF
    class XL,CL,M,F,D dato
    class O,P est
    class B,MS ctl
    class UI ui
```

---

## Datos: se importa el consumo

El consumo **no se lee de los medidores en tiempo real**: se importa en Excel o CSV, una fila por hora (hora local de Managua).

| Columna | Qué es | Unidad | Obligatoria |
|---|---|---|---|
| `fecha` | Inicio de la hora | `AAAA-MM-DD HH:00` | Sí |
| `temperatura` | Temperatura exterior | °C | Sí (o se completa con APIs) |
| `humedad` | Humedad relativa | % o fracción 0–1 | Sí (o se completa con APIs) |
| `actividad` | Índice de actividad académica (1 = campus lleno, ~0,05 = cerrado) | 0–1 | Sí |
| `area` | Área climatizada en uso | m² | Sí |
| `consumo` | Energía consumida por el campus en esa hora | kWh | Sí |
| `pv` | Energía generada por la planta solar en esa hora | kWh | No |

- En Excel se lee la hoja «Mediciones»; la fecha puede ser una celda de fecha. Requiere `pip install -e ".[excel]"`.
- Si faltan `temperatura` o `humedad`, se completan con ERA5 de Open-Meteo, luego con sus pronósticos archivados y por último con NASA POWER. Un valor medido nunca se sustituye.
- [`datos_demo/consumo_campus_365_dias.xlsx`](datos_demo/consumo_campus_365_dias.xlsx) trae 365 días simulados (8.760 horas, del 2 de diciembre de 2025 al 1 de diciembre de 2026): clima de Managua, calendario con vacaciones, generación solar y consumo del modelo 3P.

---

## Balance energético

Sin almacenamiento, el consumo del campus en la hora $t$ es:

$$C_t = G_t + PV_t - X_t$$

Con la batería:

$$C_t = G_t + PV_t + B^{\text{descarga}}_t - B^{\text{carga}}_t - X_t$$

| Símbolo | Variable | Papel en el despacho |
| :--- | :--- | :--- |
| $C_t$ | Consumo del campus (kWh) | Lo pronostica el modelo 3P. |
| $G_t$ | Compra a la red (SIN) | Se minimiza en la franja pico. |
| $PV_t$ | Generación solar (planta Solar Jaguar) | Autoconsumo, carga o intercambio DC. |
| $X_t$ | Exportación al SIN | Solo si no se prevé pico. |
| $B^{\text{carga}}_t$ | Carga de la batería | Al mediodía, cuando se anticipa pico ($X_t = 0$). |
| $B^{\text{descarga}}_t$ | Descarga de la batería | *Peak shaving* en 14–17 h. |

`balance.py` comprueba que cada hora cuadre.

---

## Modelo econométrico 3P

### Especificación

$$\ln C_t = \beta_0 + \beta_1\,CDD_t(T_b) + \beta_2\,HUM_t + \beta_3 \ln ACT_t + \beta_4 \ln AREA_t + \varepsilon_t$$

con grados-hora de enfriamiento $CDD_t(T_b) = \max(T_t - T_b,\,0)$, humedad en fracción y actividad acotada a $ACT_t \ge 0{,}01$ antes del logaritmo.

| Variable | Significado | Interpretación |
| :--- | :--- | :--- |
| $CDD_t(T_b)$ | Grados-hora sobre la temperatura base | Semielasticidad: carga térmica sensible. |
| $HUM_t$ | Humedad relativa (0–1) | Semielasticidad: carga latente de deshumidificación. |
| $\ln ACT_t$ | Actividad académica | Elasticidad del consumo respecto a la ocupación. |
| $\ln AREA_t$ | Área climatizada en uso | Elasticidad respecto a la superficie refrigerada. |

### Estimación

- **MCO** con errores **HAC de Newey-West** (Bartlett, 10 rezagos).
- **Temperatura base** $T_b$ elegida en una rejilla por mínimo AIC, en la forma de EViews:

$$\text{AIC} = \frac{-2\ell + 2k}{T}$$

- **Pronóstico de la demanda** en kWh con la corrección de Duan, porque $e^{\widehat{\ln C}}$ subestima la media:

$$\hat C_t = e^{\widehat{\ln C}_t}\cdot \frac{1}{n}\sum_i e^{\hat\varepsilon_i}$$

### Probabilidad dentro del margen (calibrada)

$$P\left(\left|\ln C_t - \widehat{\ln C}_t\right| \le \delta\right) = P\left(|Z| \le \frac{\delta}{k\,\hat\sigma_f}\right), \qquad \delta = 0{,}10 \;(\approx \pm 10\,\%)$$

El factor $k$ se ajusta en el backtest para que la probabilidad prometida coincida con la frecuencia observada. Sin calibrar ($k = 1$) el modelo promete ~99 % y solo acierta el ~70 %. La compuerta de exportación usa la probabilidad calibrada.

### Resultado con la demo de 365 días

```
LOG(CONSUMO) = 2.0175 + 0.0800*CDD(Tb=27) + 0.2959*HUMEDAD + 0.2505*LOG(ACTIVIDAD) + 0.3484*LOG(AREA)
```

| Medida | Valor |
| :--- | ---: |
| Observaciones | 8.760 h |
| $T_b$ elegida | 27 °C |
| $R^2$ | 0,996 |
| Durbin-Watson | 1,98 |
| Breusch-Godfrey (24 rezagos) · p | 0,90 |
| CV(RMSE) fuera de muestra, horario | 13,2 % (ASHRAE 14: ≤ 30 %) |
| NMBE fuera de muestra | 0,6 % (ASHRAE 14: ±10 %) |
| Factor de calibración $k$ | 2,43 |

El dashboard muestra la salida completa (ecuación, pruebas de residuos, correlograma, real vs. ajustado, selección de $T_b$ y evaluación) en «Estadísticas del modelo», servida por `GET /api/v1/forecasts/{id}/statistics`.

El análisis exploratorio (quiebres de Bai-Perron, raíz unitaria, informe) se hace en R, en [`analisis/`](analisis/README.md); `analisis/contraste_python.R` comprueba que R y Python estiman lo mismo.

---

## Despacho de la batería (*peak shaving*)

```mermaid
flowchart TD
    P["Pronóstico 24 h<br/>demanda y PV"] --> Q{"¿Pico en 14–17 h<br/>mayor que la PV?"}
    Q -->|"Sí · mediodía"| C["Carga<br/>X = 0 · B carga"]
    Q -->|"Sí · franja pico"| S["Peak shaving<br/>B descarga · baja G"]
    Q -->|"No, con P calibrada ≥ 1−α"| E["Exporta<br/>batería en reposo · X > 0"]
    Q -->|"Otras horas"| A["Autoconsumo"]

    classDef base fill:#151B2E,stroke:#7FA8FF,color:#F3F5F7
    classDef carga fill:#151B2E,stroke:#2DD4AE,color:#F3F5F7
    classDef bat fill:#151B2E,stroke:#FF8A4C,color:#F3F5F7
    classDef red fill:#151B2E,stroke:#64A8F5,color:#F3F5F7
    class P,Q,A base
    class C carga
    class S bat
    class E red
```

| Régimen | Cuándo | Qué hace |
| :--- | :--- | :--- |
| **Carga** | Se prevé un pico vespertino mayor que la PV. | Bloquea la exportación y guarda el excedente del mediodía. |
| ***Peak shaving*** | Dentro de la franja pico. | Descarga la batería y reduce la compra a la red. |
| **Exporta** | El modelo descarta el pico con probabilidad calibrada ≥ $1-\alpha$ (fines de semana, vacaciones). | Batería en reposo y excedente al SIN. |
| **Autoconsumo** | Resto de horas. | La PV cubre lo que puede; el resto se compra. |

Tras el pico, la batería usa lo que le quede para el déficit de la tarde-noche (`descarga_tras_pico`, desactivable en `Parametros`).

---

## Red mesh DC

Los edificios son nodos de un grafo dirigido unidos por enlaces DC. `mesh.py` resuelve un **MILP** con switches binarios y obtiene los **precios sombra** $\lambda_i$ como duales del PL con los switches fijos. Un enlace se cierra cuando:

$$\text{Costo}_{\text{transferencia}}(i \to j) < \text{Costo}_{\text{ciclado}}(\text{batería central / inversor})$$

```mermaid
flowchart LR
    A["Edificio con excedente<br/>λ bajo"] -->|"enlace DC directo"| B["Pabellón con carga térmica<br/>λ alto"]
    A -.->|"más caro: doble conversión"| INV["Inversor / batería central"]
    INV -.-> B

    classDef nodo fill:#151B2E,stroke:#2DD4AE,color:#F3F5F7
    classDef central fill:#151B2E,stroke:#FF8A4C,color:#F3F5F7
    class A,B nodo
    class INV central
```

Endpoint: `POST /api/v1/mesh/solve`.

---

## Puesta en marcha

Requisitos: Python 3.10+ y Node 20.19+ (Vite 8).

```bash
python -m pip install -e ".[dev]"          # incluye openpyxl para Excel
uvicorn solarnexus.api.main:app --reload   # API en http://localhost:8000 (docs en /docs)
```

Cargar la demo de 365 días y pronosticar el día siguiente:

```bash
python -m solarnexus.estadistica subir --excel datos_demo/consumo_campus_365_dias.xlsx --destino http://localhost:8000
python -m solarnexus.estadistica pronosticar --api http://localhost:8000 --enviar
```

Dashboard, en otra terminal:

```bash
cd frontend
cp .env.example .env      # Windows: Copy-Item .env.example .env
npm install
npm run dev               # http://localhost:5173
```

En el dashboard, «Calcular el despacho» genera el plan de batería del pronóstico.

### CLI de estadística

| Comando | Qué hace |
| :--- | :--- |
| `validar` | ASHRAE 14, diagnósticos (DW, BG, BP, JB, HAC) y calibración. `--desde` descarta datos anteriores a un quiebre. |
| `pronosticar` | Pronóstico en el formato de `POST /api/v1/forecasts`; `--api … --enviar` lee `/measurements` y lo envía. |
| `subir` | Sube el historial (`--csv` o `--excel`) al backend, completando antes el clima. |
| `exportar` | Exporta los datos a CSV para el análisis en R. |
| `clima` | Descarga el clima horario de Managua a CSV. |

Con clave de API, se toma de `SOLARNEXUS_API_KEY` y se envía como `X-API-Key` solo al backend.

### Otros comandos

```bash
python -m solarnexus                  # demostración: pronóstico + despacho de un día laborable
python -m solarnexus --dia finde      # día de fin de semana (régimen de exportación)
python -m pytest                      # pruebas
docker compose up --build             # API + PostgreSQL (copia antes .env.example a .env)
```

---

## API REST

FastAPI + SQLAlchemy (SQLite en local, PostgreSQL configurable) y migraciones Alembic. Prefijo `/api/v1`; contrato completo en [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md).

| Método | Ruta | Para qué |
|---|---|---|
| GET | `/health` | Estado de la API y la base de datos |
| GET / PUT | `/campus` | Configuración del campus |
| POST | `/measurements/batch` | Importar de 1 a 1.000 horas de mediciones |
| GET | `/measurements`, `/measurements/latest` | Historial y última medición |
| POST | `/forecasts` | Guardar un pronóstico del módulo estadístico |
| GET | `/forecasts/latest`, `/forecasts/{id}` | Leer pronósticos |
| GET | `/forecasts/{id}/statistics` | Salida estadística del modelo al estilo de EViews |
| POST | `/dispatch/plan` | Calcular y guardar un plan de despacho |
| GET | `/dispatch/latest`, `/dispatch/{id}` | Leer planes |
| POST | `/mesh/solve` | Optimizar la red mesh DC |
| GET | `/dashboard/summary` | Indicadores agregados |
| GET | `/weather` | Clima actual y 24 h (Open-Meteo, caché de 10 min) |

> [!WARNING]
> Es un backend de desarrollo: clave de servicio opcional, **sin cuentas de usuario todavía** (el contrato de `POST /auth/login` está en [`frontend/README.md`](frontend/README.md#inicio-de-sesión)) y sin control de equipos físicos. No debe exponerse a Internet con datos reales.

- Con `SOLARNEXUS_ENV=production` el servicio exige una clave de al menos 32 caracteres.
- La clave compartida nunca va en el bundle del frontend: usar un proxy del mismo origen.
- Ubicación del clima: `SOLARNEXUS_WEATHER_LATITUDE`, `SOLARNEXUS_WEATHER_LONGITUDE`, `SOLARNEXUS_WEATHER_TIMEZONE`.

---

## Dashboard

React 19 + Vite en [`frontend/`](frontend/README.md), con el **manual de marca v1.0** ([`marca/`](marca/README.md)): tokens como fuente única, fondo aurora, tema oscuro y claro, cifras en formato es-NI.

- Resumen del pico, pronóstico, despacho por hora, mediciones y red DC.
- «Estadísticas del modelo»: ecuación MCO/HAC, residuos, real vs. ajustado, selección de $T_b$ y evaluación.
- «Exportar» a Excel, JSON o PDF: lo medido, lo esperado (el pronóstico incluye sus tablas estadísticas) y el modelo.
- Inicio de sesión en `/#/login`, listo para el backend de usuarios.

La web antigua en `src/solarnexus/web/` (`solarnexus-web`, con indicadores de sostenibilidad entre periodos y test de Chow) sigue disponible mientras se migra al dashboard.

---

## Estructura del repositorio

| Ruta | Contenido |
| :--- | :--- |
| `src/solarnexus/config.py` | Ventana pico (14–17 h), $\alpha$, $\delta$ y rejilla de $T_b$. |
| `src/solarnexus/balance.py` | Ecuaciones de balance; `FlujosEnergia` valida cada intervalo. |
| `src/solarnexus/oraculo.py` | Modelo 3P por MCO, $T_b$ por AIC, $\hat\sigma_f$ y probabilidad dentro del margen. |
| `src/solarnexus/despacho.py` | Batería y controlador de regímenes. |
| `src/solarnexus/mesh.py` | Red mesh DC como MILP y precios sombra. |
| `src/solarnexus/periodos.py` | Comparación entre periodos: Chow, coeficientes, AIC y ahorro normalizado. |
| `src/solarnexus/indicadores.py` | Indicadores anuales de sostenibilidad. |
| `src/solarnexus/datos.py` | Simulador de datos, carga CSV y Excel (`cargar_excel`). |
| `src/solarnexus/estadistica/` | Validación, diagnósticos, calibración, pronóstico, informe tipo EViews y cliente del backend. |
| `src/solarnexus/api/` | API REST (routers, modelos, esquemas). |
| `src/solarnexus/web/` | Web antigua (FastAPI + Chart.js). |
| `frontend/` | Dashboard React. |
| `marca/` | Manual de marca: tokens, logos e iconos SVG. |
| `analisis/` | Análisis econométrico en R. |
| `datos_demo/` | Excel de demostración de 365 días. |
| `migrations/` | Migraciones Alembic. |
| `tests/` | Pruebas con pytest. |

> [!NOTE]
> Decisiones a revisar: los intervalos son horarios (el $CDD$ son grados-hora) y, en régimen de carga, el excedente que no cabe en la batería se exporta en vez de perderse.

---

## Trabajo en equipo

- `main` es la rama estable; se integra solo por PR revisado.
- Una rama por tarea, desde la rama de integración vigente: `feat/…`, `fix/…`, `docs/…`. No `frontend/…` ni `backend/…`: ya existe una rama llamada `frontend`.
- Commits `tipo(ámbito): descripción`, por ejemplo `feat(api): importar Excel desde la web`.
- Antes del PR: `python -m pytest`, `npm run lint` y `npm run build` sin errores.
- Nada de `push --force` en ramas compartidas. No se suben `.env`, bases `*.db` ni `.claude/`.
- Todo lo visual sigue [`marca/README.md`](marca/README.md).

---

**Documento base:** *Whitepaper: Optimización ambiental sin hardware en el campus UAM (Managua)*.
