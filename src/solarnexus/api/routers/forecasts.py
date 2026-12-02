"""Ingestion and retrieval of forecasts produced by the statistics component."""
from datetime import timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload
from ...estadistica.cliente import mediciones_a_serie
from ...estadistica.informe import informe_modelo
from ...estadistica.pronostico import ZONA_MANAGUA
from ..database import get_db
from ..models import ForecastPoint, ForecastRun, Measurement
from ..schemas import ForecastRunCreate, ForecastRunRead, MeasurementRead
router = APIRouter(prefix="/forecasts", tags=["Forecasts"])
@router.post("", response_model=ForecastRunRead, status_code=201)
def create_forecast(payload: ForecastRunCreate, db: Session = Depends(get_db)) -> ForecastRun:
    run = ForecastRun(
        model_name=payload.model_name,
        model_version=payload.model_version,
        source=payload.source,
        notes=payload.notes,
        points=[ForecastPoint(**point.model_dump()) for point in payload.points],
    )
    db.add(run)
    db.commit()
    return db.scalar(select(ForecastRun).options(selectinload(ForecastRun.points)).where(ForecastRun.id == run.id))
@router.get("/latest", response_model=ForecastRunRead)
def latest_forecast(db: Session = Depends(get_db)) -> ForecastRun:
    run = db.scalar(
        select(ForecastRun).options(selectinload(ForecastRun.points))
        .order_by(ForecastRun.generated_at.desc(), ForecastRun.id.desc()).limit(1)
    )
    if run is None:
        raise HTTPException(status_code=404, detail="Todavía no hay pronósticos registrados")
    return run
@router.get("/{forecast_id}", response_model=ForecastRunRead)
def get_forecast(forecast_id: int, db: Session = Depends(get_db)) -> ForecastRun:
    run = db.scalar(select(ForecastRun).options(selectinload(ForecastRun.points)).where(ForecastRun.id == forecast_id))
    if run is None:
        raise HTTPException(status_code=404, detail="Pronóstico no encontrado")
    return run
@router.get("/{forecast_id}/statistics")
def forecast_statistics(
    forecast_id: int,
    dias: int = Query(default=28, ge=7, le=90, description="Días del backtest de calibración"),
    delta: float = Query(default=0.10, gt=0, le=1, description="Margen admisible en ln C (0,10 ≈ ±10 %)"),
    db: Session = Depends(get_db),
) -> dict:
    """Salida estadística del modelo 3P del pronóstico, al estilo de EViews.

    Reestima el modelo con las mediciones anteriores al primer día pronosticado, con el mismo
    procedimiento que `python -m solarnexus.estadistica pronosticar` (Tb por AIC, backtest de
    calibración, errores HAC de Newey-West y diagnósticos de los residuos).
    """
    run = db.scalar(select(ForecastRun).options(selectinload(ForecastRun.points)).where(ForecastRun.id == forecast_id))
    if run is None:
        raise HTTPException(status_code=404, detail="Pronóstico no encontrado")
    if not run.points:
        raise HTTPException(status_code=422, detail="El pronóstico no tiene puntos")
    inicio = min(p.interval_start for p in run.points)  # tal como está guardado (SQLite lo devuelve sin zona, en UTC)
    primero = inicio if inicio.tzinfo is not None else inicio.replace(tzinfo=timezone.utc)
    fecha = primero.astimezone(ZONA_MANAGUA).date().isoformat()
    filas = db.scalars(select(Measurement).where(Measurement.interval_start < inicio).order_by(Measurement.interval_start)).all()
    registros = [MeasurementRead.model_validate(m).model_dump(mode="json") for m in filas]
    try:
        serie = mediciones_a_serie(registros)
        informe = informe_modelo(serie, fecha, dias=dias, delta=delta)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    informe["forecast_id"] = run.id
    informe["modelo"] = {"nombre": run.model_name, "version": run.model_version}
    return informe
