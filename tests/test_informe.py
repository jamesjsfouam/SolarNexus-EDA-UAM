"""Salida estadística tipo EViews del modelo 3P (informe y endpoint de la API)."""

import json
from datetime import datetime, timedelta, timezone

import numpy as np
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from solarnexus import datos
from solarnexus.api import main as main_module
from solarnexus.api.database import Base, get_db
from solarnexus.estadistica.cliente import serie_a_mediciones
from solarnexus.estadistica.informe import informe_modelo

MANAGUA = timezone(timedelta(hours=-6))


@pytest.fixture(scope="module")
def serie():
    return datos.generar(70, semilla=5, fecha_inicial="2026-01-05T00")


def test_informe_recupera_el_modelo_y_es_json(serie):
    d = informe_modelo(serie, "2026-03-15")
    assert d["muestra"]["observaciones"] == 69 * 24
    assert [t["tb"] for t in d["seleccion_tb"] if t["elegido"]] == [datos.TB_VERDADERA]
    coef = np.array([c["coeficiente"] for c in d["coeficientes"]])
    ee = np.array([c["hac"]["error_estandar"] for c in d["coeficientes"]])
    assert (np.abs(coef - datos.BETA_VERDADERO) < 3 * ee).all()  # el valor verdadero cae dentro de ±3 EE
    r = d["resumen"]
    assert 0.99 < r["r2"] <= 1 and r["r2_ajustado"] <= r["r2"]
    assert r["schwarz"] > r["akaike"]  # con n grande, ln n > 2
    assert r["prob_f"] < 1e-6
    assert len(d["correlograma"]) == 24
    assert sum(h["n"] for h in d["histograma_residuos"]) == d["muestra"]["observaciones"]
    assert len(d["real_ajustado_diario"]) == 69
    assert {"mco", "hac"} <= set(d["coeficientes"][0])
    json.dumps(d, allow_nan=False)  # sin NaN ni infinitos


def test_informe_exige_historial(serie):
    with pytest.raises(ValueError, match="días de mediciones"):
        informe_modelo(serie, "2026-02-01")


@pytest.fixture()
def client(monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    sesion = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = sesion()
        try:
            yield db
        finally:
            db.close()

    monkeypatch.setattr(main_module, "init_db", lambda: None)
    main_module.app.dependency_overrides[get_db] = override_get_db
    with TestClient(main_module.app) as c:
        yield c
    main_module.app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def _pronostico(dia: datetime) -> dict:
    return {"model_name": "ASHRAE-3P-log-linear", "model_version": "test", "points": [
        {"interval_start": (dia + timedelta(hours=h)).isoformat(), "demand_kwh": 300, "pv_generation_kwh": 0,
         "probability_within_margin": 0.7} for h in range(24)]}


def test_endpoint_estadisticas(client, serie):
    registros = serie_a_mediciones(serie.antes_de("2026-03-15"), "prueba")
    for i in range(0, len(registros), 1000):
        assert client.post("/api/v1/measurements/batch", json={"records": registros[i:i + 1000]}).status_code == 201
    run = client.post("/api/v1/forecasts", json=_pronostico(datetime(2026, 3, 15, tzinfo=MANAGUA))).json()

    r = client.get(f"/api/v1/forecasts/{run['id']}/statistics")
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["forecast_id"] == run["id"] and d["fecha_pronostico"] == "2026-03-15"
    assert d["muestra"]["observaciones"] == 69 * 24
    assert d["evaluacion"]["backtest"]["dias"] == 28

    assert client.get("/api/v1/forecasts/999/statistics").status_code == 404
    temprano = client.post("/api/v1/forecasts", json=_pronostico(datetime(2026, 1, 20, tzinfo=MANAGUA))).json()
    sin_historial = client.get(f"/api/v1/forecasts/{temprano['id']}/statistics")
    assert sin_historial.status_code == 422 and "días de mediciones" in sin_historial.json()["detail"]
