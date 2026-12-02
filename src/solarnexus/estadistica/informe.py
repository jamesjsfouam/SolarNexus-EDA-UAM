"""Informe estadístico del modelo 3P al estilo de la salida de ecuación de EViews.

Reproduce el mismo procedimiento que `python -m solarnexus.estadistica pronosticar` usa para
un día dado (escenario climatológico):

1. Backtest de los `dias` previos para calibrar la probabilidad en el margen.
2. Modelo final con todo el historial anterior al día, Tb elegida por AIC.
3. Diagnósticos de los residuos y errores HAC de Newey-West.

y lo devuelve como un diccionario serializable a JSON (para la API y el dashboard).
"""

from __future__ import annotations

import math
from collections.abc import Iterable

import numpy as np
from scipy import stats

from ..datos import SerieCampus
from ..oraculo import seleccionar_por_aic
from .diagnosticos import diagnosticar, residuos
from .validacion import validar

REJILLA_TB = range(22, 31)
REZAGOS_CORRELOGRAMA = 24
BINS_HISTOGRAMA = 30


def _f(v) -> float | None:
    """Número finito para JSON (NaN/inf → None)."""
    v = float(v)
    return v if math.isfinite(v) else None


def _sumar_dias(fecha: str, n: int) -> str:
    return str(np.datetime64(fecha, "D") + np.timedelta64(n, "D"))


def correlograma(e: np.ndarray, rezagos: int = REZAGOS_CORRELOGRAMA) -> list[dict]:
    """Autocorrelación (AC), autocorrelación parcial (PAC) y Q de Ljung-Box, como el correlograma de EViews."""
    n = len(e)
    c = e - e.mean()
    var = float(c @ c)
    ac = np.array([float(c[k:] @ c[:-k]) / var for k in range(1, rezagos + 1)])
    # PAC por Durbin-Levinson.
    pac = np.zeros(rezagos)
    phi = np.zeros((rezagos + 1, rezagos + 1))
    for k in range(1, rezagos + 1):
        num = ac[k - 1] - sum(phi[k - 1, j] * ac[k - 1 - j] for j in range(1, k))
        den = 1 - sum(phi[k - 1, j] * ac[j - 1] for j in range(1, k))
        phi[k, k] = num / den if den else 0.0
        for j in range(1, k):
            phi[k, j] = phi[k - 1, j] - phi[k, k] * phi[k - 1, k - j]
        pac[k - 1] = phi[k, k]
    filas, q = [], 0.0
    for k in range(1, rezagos + 1):
        q += ac[k - 1] ** 2 / (n - k)
        qk = n * (n + 2) * q
        filas.append({"rezago": k, "ac": _f(ac[k - 1]), "pac": _f(pac[k - 1]), "q": _f(qk), "p": _f(stats.chi2.sf(qk, k))})
    return filas


def informe_modelo(serie: SerieCampus, fecha: str, dias: int = 28, delta: float = 0.10,
                   rejilla_tb: Iterable[float] = REJILLA_TB) -> dict:
    """Salida tipo EViews del modelo con el que se pronostica el día `fecha` (AAAA-MM-DD)."""
    rejilla_tb = list(rejilla_tb)
    historico = serie.antes_de(fecha)
    if len(historico) < 24 * (dias + 14):
        raise ValueError(f"Hacen falta al menos {dias + 14} días de mediciones antes del {fecha}")

    r = validar(historico, _sumar_dias(fecha, -dias), dias_prueba=dias, rejilla_tb=rejilla_tb, delta=delta)
    obs = historico.observaciones
    modelo, candidatos = seleccionar_por_aic(obs, rejilla_tb)
    diag = diagnosticar(modelo, obs)
    x, e = residuos(modelo, obs)
    y = np.log(np.asarray(obs.consumo, dtype=float))
    n, k = modelo.n, modelo.k
    ll = modelo.log_verosimilitud

    # ── Ecuación (bloque superior de EViews) ──────────────────────────────────
    gl = n - k
    nombres = ["C", f"CDD(Tb={modelo.tb:g})", "HUMEDAD", "LOG(ACTIVIDAD)", "LOG(AREA)"]
    coeficientes = []
    for nombre, c in zip(nombres, diag.coeficientes):
        t_mco = c.valor / c.ee_mco
        coeficientes.append({
            "variable": nombre, "coeficiente": _f(c.valor),
            "mco": {"error_estandar": _f(c.ee_mco), "t": _f(t_mco), "p": _f(2 * stats.t.sf(abs(t_mco), gl))},
            "hac": {"error_estandar": _f(c.ee_hac), "t": _f(c.t_hac), "p": _f(c.p_valor_hac)},
        })
    r2 = modelo.r2
    f_stat = (r2 / (k - 1)) / ((1 - r2) / gl) if r2 < 1 else float("inf")
    resumen = {
        "r2": _f(r2),
        "r2_ajustado": _f(1 - (1 - r2) * (n - 1) / gl),
        "error_estandar_regresion": _f(math.sqrt(modelo.sigma2)),
        "suma_cuadrados_residuos": _f(modelo.ssr),
        "log_verosimilitud": _f(ll),
        "estadistico_f": _f(f_stat),
        "prob_f": _f(stats.f.sf(f_stat, k - 1, gl)),
        "media_dependiente": _f(y.mean()),
        "de_dependiente": _f(y.std(ddof=1)),
        "akaike": _f(modelo.aic_eviews),
        "schwarz": _f((-2 * ll + k * math.log(n)) / n),
        "hannan_quinn": _f((-2 * ll + 2 * k * math.log(math.log(n))) / n),
        "durbin_watson": _f(diag.durbin_watson),
    }
    ecuacion = ("LOG(CONSUMO) = " + " + ".join(
        f"{c['coeficiente']:.6f}" + ("" if c["variable"] == "C" else f"*{c['variable']}") for c in coeficientes
    )).replace("+ -", "- ")

    # ── Residuos: normalidad, correlograma y serie real/ajustado ─────────────
    jb = diag.jarque_bera
    descriptivos = {
        "media": _f(e.mean()), "mediana": _f(np.median(e)), "maximo": _f(e.max()), "minimo": _f(e.min()),
        "desviacion": _f(e.std(ddof=1)), "asimetria": _f(stats.skew(e)), "curtosis": _f(stats.kurtosis(e, fisher=False)),
        "jarque_bera": _f(jb.estadistico), "prob_jarque_bera": _f(jb.p_valor), "observaciones": n,
    }
    conteos, bordes = np.histogram(e, bins=BINS_HISTOGRAMA)
    histograma = [{"desde": _f(a), "hasta": _f(b), "n": int(c)} for a, b, c in zip(bordes[:-1], bordes[1:], conteos)]

    ajustado_kwh = np.exp(x @ modelo.beta) * diag.factor_duan
    real_kwh = np.asarray(obs.consumo, dtype=float)
    dias_cal = historico.fechas.astype("datetime64[D]")
    unicos, inv = np.unique(dias_cal, return_inverse=True)
    real_dia = np.bincount(inv, weights=real_kwh)
    ajust_dia = np.bincount(inv, weights=ajustado_kwh)
    serie_diaria = [
        {"dia": str(d), "real": _f(a), "ajustado": _f(b), "residuo": _f(a - b)}
        for d, a, b in zip(unicos, real_dia, ajust_dia)
    ]

    def met(m) -> dict:
        return {"n": m.n, "cv_rmse_pct": _f(m.cv_rmse_pct), "nmbe_pct": _f(m.nmbe_pct), "r2": _f(m.r2),
                "mape_pct": _f(m.mape_pct), "cumple_ashrae": m.cumple_ashrae}

    return {
        "fecha_pronostico": fecha,
        "variable_dependiente": "LOG(CONSUMO)",
        "metodo": "Mínimos cuadrados ordinarios (MCO)",
        "muestra": {"desde": str(historico.fechas[0]), "hasta": str(historico.fechas[-1]), "observaciones": n},
        "covarianza_hac": f"Newey-West (Bartlett), {diag.rezagos_hac} rezagos",
        "ecuacion": ecuacion,
        "coeficientes": coeficientes,
        "resumen": resumen,
        "seleccion_tb": [
            {"tb": m.tb, "akaike": _f(m.aic_eviews), "r2": _f(m.r2), "elegido": m.tb == modelo.tb} for m in candidatos
        ],
        "pruebas_residuos": [
            {"nombre": p.nombre, "estadistico": _f(p.estadistico), "p": _f(p.p_valor), "hipotesis_nula": p.hipotesis_nula,
             "rechaza_5pct": p.rechaza()}
            for p in (diag.breusch_godfrey, diag.breusch_pagan, diag.jarque_bera)
        ],
        "avisos": diag.avisos(),
        "factor_duan": _f(diag.factor_duan),
        "descriptivos_residuos": descriptivos,
        "histograma_residuos": histograma,
        "correlograma": correlograma(e),
        "real_ajustado_diario": serie_diaria,
        "evaluacion": {
            "backtest": {"inicio": r.inicio_prueba, "dias": r.dias_prueba, "delta": delta},
            "dentro_muestra": met(r.dentro_muestra),
            "fuera_muestra_horario": met(r.fuera_horario),
            "fuera_muestra_diario": met(r.fuera_diario),
            "calibracion": {
                "prob_media_sin_calibrar": _f(r.prob_media_sin_calibrar),
                "frecuencia_en_margen": _f(r.frecuencia_en_margen),
                "factor_k": _f(r.factor_calibracion),
                "prob_media_calibrada": _f(r.prob_media_calibrada),
                "cobertura_intervalo_95": _f(r.cobertura_95),
                "fiabilidad": [
                    {"desde": f.desde, "hasta": f.hasta, "n": f.n, "prob_media": _f(f.prob_media),
                     "frecuencia_observada": _f(f.frecuencia_observada)} for f in r.fiabilidad
                ],
            },
            "apto_para_despacho": r.apto_para_despacho,
        },
    }
