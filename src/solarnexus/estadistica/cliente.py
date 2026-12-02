"""Cliente HTTP mínimo (solo biblioteca estándar) para la API del backend.

- GET  /api/v1/measurements  → SerieCampus (hora local de Managua, humedad en fracción)
- POST /api/v1/forecasts     → envía el pronóstico en el formato del contrato

Conversión de unidades (docs/API_CONTRACT.md):
- humidity_pct viene en %, el modelo usa fracción.
- activity_index puede ser 0, pero el modelo usa ln ACT: se acota a ACTIVIDAD_MINIMA.
- temperature_c y humidity_pct pueden faltar (sin estación Copérnico): quedan en NaN y la
  línea de comandos las completa con Open-Meteo o NASA POWER.
"""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime

import numpy as np

from ..datos import SerieCampus
from ..oraculo import Observaciones
from .pronostico import ZONA_MANAGUA

ACTIVIDAD_MINIMA = 0.01
PAGINA = 1000
TIEMPO_ESPERA_S = 30


class ErrorAPI(RuntimeError):
    pass


def _url(base: str, ruta: str, params: dict | None = None) -> str:
    partes = urllib.parse.urlparse(base)
    if partes.scheme not in ("http", "https") or not partes.netloc:
        raise ValueError(f"URL de API no válida: {base!r} (usa http:// o https://)")
    url = base.rstrip("/") + ruta
    return url + ("?" + urllib.parse.urlencode(params) if params else "")


def clave_backend() -> str | None:
    """Clave compartida del backend (misma variable que usa la API: SOLARNEXUS_API_KEY).

    Se lee del entorno y no de un argumento para que no quede en el historial de la
    terminal ni en la lista de procesos.
    """
    return os.environ.get("SOLARNEXUS_API_KEY", "").strip() or None


def _peticion(url: str, datos: dict | None = None, clave: str | None = None) -> object:
    """Petición JSON. `clave` solo debe pasarse en llamadas al backend de SolarNexus,
    nunca a servicios externos (Open-Meteo, NASA POWER)."""
    cuerpo = None if datos is None else json.dumps(datos).encode("utf-8")
    cabeceras = {"Content-Type": "application/json", "Accept": "application/json"}
    if clave:
        cabeceras["X-API-Key"] = clave
    req = urllib.request.Request(url, data=cuerpo, method="GET" if datos is None else "POST", headers=cabeceras)
    try:
        with urllib.request.urlopen(req, timeout=TIEMPO_ESPERA_S) as r:  # noqa: S310 (esquema validado en _url)
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        detalle = e.read().decode("utf-8", "replace")[:500]
        raise ErrorAPI(f"HTTP {e.code} en {url}: {detalle}") from None
    except urllib.error.URLError as e:
        raise ErrorAPI(f"No se pudo conectar con {url}: {e.reason}") from None


def mediciones_a_serie(registros: list[dict]) -> SerieCampus:
    """Convierte registros de /measurements (cualquier orden) en una serie horaria local."""
    filas = [r for r in registros if r.get("consumption_kwh") is not None]
    if len(filas) < 24:
        raise ValueError("Hacen falta al menos 24 mediciones con consumo")
    locales = []
    for r in filas:
        instante = datetime.fromisoformat(r["interval_start"].replace("Z", "+00:00"))
        if instante.tzinfo is None:
            raise ValueError("Las mediciones deben traer zona horaria")
        locales.append(np.datetime64(instante.astimezone(ZONA_MANAGUA).replace(tzinfo=None), "h"))
    fechas = np.array(locales)
    orden = np.argsort(fechas, kind="stable")
    if np.any(np.diff(fechas[orden]) == np.timedelta64(0, "h")):
        raise ValueError("Hay mediciones repetidas para la misma hora")

    def col(nombre: str, defecto: float | None = None) -> np.ndarray:
        return np.array([float(r[nombre] if r.get(nombre) is not None else defecto) for r in filas])[orden]

    return SerieCampus(
        fechas=fechas[orden],
        observaciones=Observaciones(
            # Sin Copérnico pueden venir vacías: quedan en NaN y se completan con fuentes.completar_clima.
            temperatura=col("temperature_c", float("nan")),
            humedad=col("humidity_pct", float("nan")) / 100,
            actividad=np.maximum(col("activity_index"), ACTIVIDAD_MINIMA),
            area=col("conditioned_area_m2"),
            consumo=col("consumption_kwh"),
        ),
        pv=col("pv_generation_kwh", 0.0),
    )


def leer_mediciones(base: str, inicio: datetime | None = None, fin: datetime | None = None) -> SerieCampus:
    """Descarga todas las mediciones del rango (paginando de 1000 en 1000)."""
    params: dict = {"limit": PAGINA}
    for nombre, valor in (("start", inicio), ("end", fin)):
        if valor is not None:
            if valor.tzinfo is None:
                valor = valor.replace(tzinfo=ZONA_MANAGUA)
            params[nombre] = valor.isoformat()
    registros: list[dict] = []
    clave = clave_backend()
    while True:
        lote = _peticion(_url(base, "/api/v1/measurements", {**params, "offset": len(registros)}), clave=clave)
        if not isinstance(lote, list):
            raise ErrorAPI("Respuesta inesperada de /measurements")
        registros.extend(lote)
        if len(lote) < PAGINA:
            break
    return mediciones_a_serie(registros)


def enviar_pronostico(base: str, cuerpo: dict) -> dict:
    """POST /api/v1/forecasts. Devuelve la respuesta del backend (incluye el id del pronóstico)."""
    respuesta = _peticion(_url(base, "/api/v1/forecasts"), cuerpo, clave=clave_backend())
    if not isinstance(respuesta, dict):
        raise ErrorAPI("Respuesta inesperada de /forecasts")
    return respuesta


def serie_a_mediciones(serie: SerieCampus, fuente: str = "solarnexus-estadistica") -> list[dict]:
    """Convierte una serie local en registros de POST /api/v1/measurements/batch.

    La API exige temperatura y humedad: la serie debe venir con el clima completo
    (fuentes.completar_clima). La humedad se envía en %, como pide el contrato.
    """
    o = serie.observaciones
    if np.isnan(o.temperatura).any() or np.isnan(o.humedad).any():
        raise ValueError("La API exige temperatura y humedad: completa el clima antes de subir")
    registros = []
    for i, local in enumerate(serie.fechas):
        instante = local.astype(object).replace(tzinfo=ZONA_MANAGUA)
        registros.append({
            "interval_start": instante.isoformat(),
            "temperature_c": round(float(o.temperatura[i]), 2),
            "humidity_pct": round(min(max(float(o.humedad[i]) * 100, 0.0), 100.0), 2),
            "activity_index": round(min(max(float(o.actividad[i]), 0.0), 1.0), 4),
            "conditioned_area_m2": round(float(o.area[i]), 2),
            "consumption_kwh": None if o.consumo is None else round(float(o.consumo[i]), 3),
            "pv_generation_kwh": round(max(float(serie.pv[i]), 0.0), 3),
            "source": fuente,
        })
    return registros


def subir_mediciones(base: str, serie: SerieCampus, fuente: str = "solarnexus-estadistica") -> int:
    """Sube la serie a POST /api/v1/measurements/batch en lotes de 1000. Devuelve cuántas subió.

    Si alguna hora ya existe, el backend responde 409 y se detiene: no sobrescribe datos.
    """
    registros = serie_a_mediciones(serie, fuente)
    clave = clave_backend()
    for i in range(0, len(registros), PAGINA):
        lote = registros[i:i + PAGINA]
        try:
            _peticion(_url(base, "/api/v1/measurements/batch"), {"records": lote}, clave=clave)
        except ErrorAPI as e:
            raise ErrorAPI(f"Se subieron {i} de {len(registros)} horas y el lote siguiente falló: {e}") from None
    return len(registros)
