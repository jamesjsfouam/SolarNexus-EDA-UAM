"""Importación de mediciones horarias desde Excel (.xlsx)."""

import io
from datetime import datetime
from pathlib import Path

import numpy as np
import pytest

openpyxl = pytest.importorskip("openpyxl")

from solarnexus import datos  # noqa: E402
from solarnexus.estadistica.__main__ import main  # noqa: E402

DEMO = Path(__file__).resolve().parents[1] / "datos_demo" / "consumo_campus_365_dias.xlsx"


def _libro(serie, hoja="Mediciones", fechas_como_texto=False, extra_hojas=(), humedad_pct=True):
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = hoja
    ws.append(list(datos.COLUMNAS))
    o = serie.observaciones
    for i in range(len(serie)):
        f = serie.fechas[i].astype("datetime64[h]").astype(datetime)
        ws.append([
            f.strftime("%Y-%m-%d %H:%M") if fechas_como_texto else f,
            float(o.temperatura[i]), float(o.humedad[i]) * (100 if humedad_pct else 1),
            float(o.actividad[i]), float(o.area[i]), float(o.consumo[i]), float(serie.pv[i]),
        ])
    ws.append([None] * len(datos.COLUMNAS))  # filas vacías al final: se ignoran
    for nombre in extra_hojas:
        wb.create_sheet(nombre).append(["nada"])
    salida = io.BytesIO()
    wb.save(salida)
    return salida.getvalue()


@pytest.fixture(scope="module")
def tres_dias():
    return datos.generar(3, semilla=11)


@pytest.mark.parametrize("fechas_como_texto", [False, True])
def test_excel_ida_y_vuelta(tres_dias, fechas_como_texto):
    s = datos.cargar_excel(_libro(tres_dias, fechas_como_texto=fechas_como_texto))
    assert len(s) == 72
    assert (s.fechas == tres_dias.fechas).all()
    np.testing.assert_allclose(s.observaciones.consumo, tres_dias.observaciones.consumo)
    # La humedad en % se convierte a fracción, igual que en el CSV.
    np.testing.assert_allclose(s.observaciones.humedad, tres_dias.observaciones.humedad)
    np.testing.assert_allclose(s.pv, tres_dias.pv)


def test_excel_desde_archivo_y_hoja_unica(tres_dias, tmp_path):
    ruta = tmp_path / "otra.xlsx"
    ruta.write_bytes(_libro(tres_dias, hoja="Hoja1"))
    assert len(datos.cargar_excel(ruta)) == 72  # una sola hoja: se usa aunque no se llame «Mediciones»


def test_excel_errores_claros(tres_dias):
    with pytest.raises(ValueError, match="Mediciones"):
        datos.cargar_excel(_libro(tres_dias, hoja="Datos", extra_hojas=("Notas",)))
    wb = openpyxl.Workbook()
    wb.active.append(["fecha", "actividad", "area"])
    for h in range(24):
        wb.active.append([f"2026-10-01T{h:02d}:00", 0.5, 5000])
    sin_consumo = io.BytesIO()
    wb.save(sin_consumo)
    with pytest.raises(ValueError, match="consumo"):
        datos.cargar_excel(sin_consumo.getvalue(), clima_opcional=True)
    with pytest.raises(ValueError, match="No se pudo abrir"):
        datos.cargar_excel(b"esto no es un xlsx")


def test_cli_exportar_desde_excel(tres_dias, tmp_path, capsys):
    ruta = tmp_path / "mediciones.xlsx"
    ruta.write_bytes(_libro(tres_dias))
    csv = tmp_path / "salida.csv"
    assert main(["exportar", "--excel", str(ruta), "--salida", str(csv), "--clima-historial", "ninguno"]) == 0
    assert len(datos.cargar_csv(csv.read_text(encoding="utf-8"))) == 72
    with pytest.raises(SystemExit):
        main(["exportar", "--excel", str(ruta), "--csv", str(csv), "--salida", str(csv)])


@pytest.mark.skipif(not DEMO.exists(), reason="sin el Excel demo")
def test_excel_demo_365_dias():
    s = datos.cargar_excel(DEMO)
    assert len(s) == 365 * 24
    assert str(s.fechas[0]) == "2025-12-02T00" and str(s.fechas[-1]) == "2026-12-01T23"
    assert not np.isnan(s.observaciones.temperatura).any()
