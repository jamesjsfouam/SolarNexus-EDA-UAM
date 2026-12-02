"""Integración real entre el componente estadístico y el backend REST (sin Internet).

Levanta la API de verdad (uvicorn en un proceso aparte, con SQLite temporal y clave
compartida) y recorre el flujo de operación:

    subir historial → leer mediciones → validar y pronosticar → POST /forecasts
    → POST /dispatch/plan
"""

import os
import socket
import subprocess
import sys
import time
from pathlib import Path

import pytest

pytest.importorskip("uvicorn")
pytest.importorskip("sqlalchemy")

from solarnexus import datos  # noqa: E402
from solarnexus.estadistica import a_contrato, escenario_climatologico, pronosticar_dia, validar  # noqa: E402
from solarnexus.estadistica import cliente  # noqa: E402
from solarnexus.oraculo import seleccionar_por_aic  # noqa: E402

RAIZ = Path(__file__).resolve().parents[1]
CLAVE = "clave-de-prueba-solo-para-integracion-0123456789"


def _puerto_libre() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@pytest.fixture(scope="module")
def backend(tmp_path_factory):
    db = tmp_path_factory.mktemp("backend") / "integracion.db"
    puerto = _puerto_libre()
    env = {**os.environ, "SOLARNEXUS_API_KEY": CLAVE,
           "SOLARNEXUS_DATABASE_URL": f"sqlite:///{db.as_posix()}", "SOLARNEXUS_ENV": "development"}
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "solarnexus.api.main:app", "--port", str(puerto), "--log-level", "warning"],
        cwd=RAIZ, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
    )
    base = f"http://127.0.0.1:{puerto}"
    try:
        for _ in range(100):
            try:
                cliente._peticion(cliente._url(base, "/api/v1/health"))
                break
            except cliente.ErrorAPI:
                if proc.poll() is not None:
                    pytest.fail("El backend no arrancó:\n" + proc.stdout.read().decode(errors="replace"))
                time.sleep(0.2)
        else:
            pytest.fail("El backend no respondió a /health")
        yield base
    finally:
        proc.terminate()
        proc.wait(timeout=10)


@pytest.fixture
def con_clave(monkeypatch):
    monkeypatch.setenv("SOLARNEXUS_API_KEY", CLAVE)


def test_flujo_completo(backend, con_clave):
    # 1. Subir 40 días de historial (con clima; sin clima se completaría con las APIs).
    serie = datos.generar(40, semilla=21, fecha_inicial="2026-09-01")
    assert cliente.subir_mediciones(backend, serie) == 960

    # 2. No se pueden duplicar horas.
    with pytest.raises(cliente.ErrorAPI, match="409"):
        cliente.subir_mediciones(backend, serie.dia(0))

    # 3. Leer lo guardado: mismas horas locales y mismos valores.
    leida = cliente.leer_mediciones(backend)
    assert len(leida) == 960
    assert str(leida.fechas[0]) == "2026-09-01T00" and str(leida.fechas[-1]) == "2026-10-10T23"
    assert leida.observaciones.consumo[100] == pytest.approx(serie.observaciones.consumo[100], abs=1e-3)
    assert leida.observaciones.humedad[100] == pytest.approx(serie.observaciones.humedad[100], abs=1e-4)

    # 4. Validar, pronosticar el día siguiente y enviar al backend.
    reporte = validar(leida, "2026-10-01", dias_prueba=10)
    modelo, _ = seleccionar_por_aic(leida.observaciones, range(22, 31))
    pron = pronosticar_dia(modelo, escenario_climatologico(leida, "2026-10-11"),
                           factor_calibracion=reporte.factor_calibracion,
                           factor_duan=reporte.diagnosticos.factor_duan)
    enviado = cliente.enviar_pronostico(backend, a_contrato([pron], notes="prueba de integración"))
    assert enviado["id"] >= 1 and len(enviado["points"]) == 24
    # El backend guarda en UTC: 00:00 en Managua = 06:00 UTC.
    assert enviado["points"][0]["interval_start"].startswith("2026-10-11T06:00")

    # 5. El backend planifica el despacho con ese pronóstico.
    plan = cliente._peticion(cliente._url(backend, "/api/v1/dispatch/plan"), {
        "forecast_run_id": enviado["id"],
        "battery": {"capacity_kwh": 1500, "power_kw": 300, "initial_soc_kwh": 150, "min_soc_kwh": 150},
    }, clave=CLAVE)
    assert len(plan["points"]) == 24
    regimenes = {p["regime"] for p in plan["points"]}
    assert regimenes <= {"carga", "peak_shaving", "descarga_tras_pico", "exportacion", "autoconsumo"}
    for p in plan["points"]:  # balance: C = G + PV + Bd − Bc − X
        balance = (p["grid_import_kwh"] + p["pv_generation_kwh"] + p["battery_discharge_kwh"]
                   - p["battery_charge_kwh"] - p["export_kwh"])
        assert balance == pytest.approx(p["demand_kwh"], abs=1e-6)


def test_sin_clave_el_backend_rechaza(backend, monkeypatch):
    monkeypatch.delenv("SOLARNEXUS_API_KEY", raising=False)
    with pytest.raises(cliente.ErrorAPI, match="401"):
        cliente.leer_mediciones(backend)


def test_la_clave_no_viaja_a_servicios_externos(monkeypatch):
    """La clave del backend nunca debe enviarse a Open-Meteo ni a NASA POWER."""
    from solarnexus.estadistica import fuentes
    llamadas = []
    monkeypatch.setenv("SOLARNEXUS_API_KEY", CLAVE)
    monkeypatch.setattr(fuentes, "_peticion", lambda url, datos=None, clave=None: llamadas.append(clave) or {
        "hourly": {"time": ["2026-10-01T00:00"], "temperature_2m": [25], "relative_humidity_2m": [80],
                   "shortwave_radiation": [0]}})
    fuentes.open_meteo_historico("2026-10-01", "2026-10-01")
    assert llamadas == [None]


def test_serie_sin_clima_no_se_sube(backend, con_clave):
    serie = datos.generar(1, semilla=2, fecha_inicial="2026-12-01")
    sin_clima = datos.cargar_csv(
        "\n".join(",".join(c for i, c in enumerate(l.split(",")) if i not in (1, 2))
                  for l in datos.a_csv(serie).splitlines()),
        clima_opcional=True)
    with pytest.raises(ValueError, match="completa el clima"):
        cliente.subir_mediciones(backend, sin_clima)
