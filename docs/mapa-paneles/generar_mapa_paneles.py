"""
Mapa de los paneles solares del campus UAM (Managua).

Parte del plano 3D del proyecto Unexuam (`docs/mapa-campus/campus-osm.json`, datos de OpenStreetMap)
y se queda solo con las estructuras que tienen paneles. Cada arreglo se comprobó con la imagen
satelital Esri World Imagery (consultada el 2 de diciembre de 2026). Los que OpenStreetMap no tiene
se trazaron a mano sobre esa imagen.

Produce en esta carpeta:
  - paneles-uam.json      sitios, arreglos, áreas, kWp estimados y grupos (lo usa el dashboard)
  - mapa-paneles-uam.svg  vista 3D (axonométrica) con los colores del manual de marca

Coordenadas en metros: x hacia el este, y hacia el sur, con origen en la esquina noroeste del
contorno del campus en OSM (lat 12.1096532, lon −86.2590792).

Uso:  python docs/mapa-paneles/generar_mapa_paneles.py
"""

from __future__ import annotations

import json
import math
from pathlib import Path

AQUI = Path(__file__).parent

LAT0, LON0 = 12.1096532, -86.2590792
M_POR_GRADO_LAT = 110574.0
M_POR_GRADO_LON = math.cos(math.radians(LAT0)) * 111320.0

# kWp por m² de arreglo trazado: módulo de ~550 W y 2,58 m² (0,213 kWp/m²) por una ocupación
# del ~75 % dentro del contorno trazado (pasillos y separaciones entre filas).
KWP_POR_M2 = 0.16

# Contorno del campus (OSM, vía 70193885).
CAMPUS = [[271.6, 0.6], [280.8, 0.4], [286.6, 0.0], [295.5, 95.1], [369.8, 95.3], [370.2, 161.0],
          [373.6, 223.9], [317.2, 222.2], [298.3, 304.5], [36.0, 375.3], [32.9, 341.1], [25.2, 256.8],
          [19.6, 196.2], [5.5, 58.1], [3.0, 33.6], [2.1, 25.2], [0.0, 3.9], [81.3, 2.6], [132.4, 1.8],
          [265.2, 0.6]]


def R(x0: float, y0: float, x1: float, y1: float) -> list[list[float]]:
    """Rectángulo como cuadrilátero (noroeste, noreste, sureste, suroeste)."""
    return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]


# id, nombre, tipo, grupo, osm_id, altura (m), huella del edificio (None: la cubierta es el arreglo), arreglos
SITIOS = [
    ("edificio-n", "Edificio N", "techo", "Edificio N", "527270729", 8,
     [[196.6, 183.8], [196.9, 213.6], [255.3, 213.0], [255.2, 197.1], [214.4, 197.5], [214.1, 172.4],
      [190.4, 172.6], [190.4, 179.5], [196.5, 179.5]],
     [R(200.5, 173.2, 214.3, 194.8), R(213.6, 199.0, 245.7, 209.3), R(198.3, 199.0, 211.4, 212.4),
      R(245.7, 207.0, 255.0, 212.0)]),
    ("anexo-n", "Anexo oeste del Edificio N", "techo", "Edificio N", None, 4,
     R(173.0, 201.0, 196.5, 214.0), [R(173.8, 202.0, 196.1, 213.0)]),
    ("edificio-o", "Edificio O", "techo", "Edificio O", "1333922788", 8,
     [[155.9, 206.7], [164.4, 206.5], [164.5, 211.6], [172.4, 211.5], [172.4, 214.3], [177.8, 214.2],
      [178.1, 232.0], [156.4, 232.3]],
     [R(159.7, 213.7, 175.7, 229.8)]),
    ("copernico", "Edificio P · Copérnico", "techo", "Copérnico", "1547515040", 12,
     [[177.2, 246.8], [177.4, 257.8], [258.5, 256.4], [258.3, 245.4]],
     [R(183.7, 246.0, 244.2, 253.4)]),
    ("parqueo-sur-1", "Cubierta del parqueo sur (norte)", "parqueo", "Parqueo sur", None, 4, None,
     [R(188.1, 213.6, 255.2, 220.3)]),
    ("parqueo-sur-2", "Cubierta del parqueo sur (centro)", "parqueo", "Parqueo sur", None, 4, None,
     [R(187.4, 231.6, 247.9, 238.8)]),
    ("parqueo-c", "Cubierta del parqueo del Edificio C", "parqueo", "Parqueo del Edificio C", None, 4, None,
     [R(200.5, 152.5, 261.0, 157.4)]),
    ("parqueo-este-1", "Cubierta del parqueo este 1", "parqueo", "Parqueo este", "1334322230", 4, None,
     [[[313.5, 97.5], [365.2, 95.8], [365.3, 100.1], [313.7, 101.8]]]),
    ("parqueo-este-2", "Cubierta del parqueo este 2", "parqueo", "Parqueo este", "1334322233", 4, None,
     [[[299.3, 118.1], [349.3, 116.5], [349.5, 124.6], [299.6, 126.2]]]),
    ("parqueo-este-3", "Cubierta del parqueo este 3", "parqueo", "Parqueo este", "1334322234", 4, None,
     [[[299.2, 137.2], [349.1, 135.6], [349.4, 143.7], [299.4, 145.3]]]),
    ("parqueo-este-4", "Cubierta del parqueo este 4", "parqueo", "Parqueo este", "1334322232", 4, None,
     [[[320.5, 156.7], [347.1, 156.0], [347.2, 160.1], [320.6, 160.8]]]),
    ("cubierta-norte", "Cubierta del acceso norte", "parqueo", "Acceso norte", None, 4, None,
     [R(140.0, 2.2, 189.5, 7.0)]),
    ("techo-norte-e", "Techo al norte del Edificio E", "techo", "Acceso norte", None, 4,
     R(180.0, 34.0, 193.0, 50.0), [R(181.0, 34.0, 192.0, 40.0)]),
]


# ---------------------------------------------------------------- geometría

def area(p: list[list[float]]) -> float:
    return abs(sum(p[i][0] * p[i - 1][1] - p[i - 1][0] * p[i][1] for i in range(len(p)))) / 2


def centro(polys: list[list[list[float]]]) -> tuple[float, float]:
    """Centro ponderado por área de varios polígonos."""
    tot = sum(area(p) for p in polys)
    cx = sum(area(p) * sum(q[0] for q in p) / len(p) for p in polys) / tot
    cy = sum(area(p) * sum(q[1] for q in p) / len(p) for p in polys) / tot
    return cx, cy


def latlon(x: float, y: float) -> tuple[float, float]:
    return round(LAT0 - y / M_POR_GRADO_LAT, 7), round(LON0 + x / M_POR_GRADO_LON, 7)


def r1(v: float) -> float:
    return round(v, 1)


# ---------------------------------------------------------------- datos

def datos() -> dict:
    sitios = []
    for sid, nombre, tipo, grupo, osm_id, altura, huella, arreglos in SITIOS:
        a = sum(area(p) for p in arreglos)
        cx, cy = centro(arreglos)
        lat, lon = latlon(cx, cy)
        sitios.append({
            "id": sid, "nombre": nombre, "tipo": tipo, "grupo": grupo,
            "fuente_huella": f"OSM {osm_id}" if osm_id else "trazado sobre imagen satelital",
            "altura_m": altura, "huella": huella, "arreglos": arreglos,
            "area_paneles_m2": r1(a), "kwp_estimado": r1(a * KWP_POR_M2),
            "centro": {"x": r1(cx), "y": r1(cy), "lat": lat, "lon": lon},
        })
    grupos = []
    for g in dict.fromkeys(s["grupo"] for s in sitios):
        ss = [s for s in sitios if s["grupo"] == g]
        cx, cy = centro([p for s in ss for p in s["arreglos"]])
        grupos.append({
            "nombre": g, "sitios": [s["id"] for s in ss],
            "area_paneles_m2": r1(sum(s["area_paneles_m2"] for s in ss)),
            "kwp_estimado": r1(sum(s["kwp_estimado"] for s in ss)),
            "centro": {"x": r1(cx), "y": r1(cy)},
        })
    total_a = sum(s["area_paneles_m2"] for s in sitios)
    return {
        "titulo": "Paneles solares del campus UAM",
        "unidades": "metros; x hacia el este, y hacia el sur",
        "origen": {"lat": LAT0, "lon": LON0},
        "fuentes": [
            "Huellas de edificios y contorno: © OpenStreetMap contributors (ODbL), vía el plano de Unexuam",
            "Ubicación de los paneles: imagen satelital Esri World Imagery, consultada el 2026-12-02",
        ],
        "kwp_por_m2": KWP_POR_M2,
        "nota": ("kWp estimados por área (módulos de ~550 W, ~75 % de ocupación). Contrastar con la potencia "
                 "instalada oficial: la prensa de 2026 cita 730 kW."),
        "total": {"sitios": len(sitios), "area_paneles_m2": r1(total_a), "kwp_estimado": r1(total_a * KWP_POR_M2)},
        "campus": CAMPUS,
        "grupos": grupos,
        "sitios": sitios,
    }


# ---------------------------------------------------------------- SVG 3D

FONDO, SUPERFICIE, BORDE = "#0A1022", "#151B2E", "#2A3247"
TEXTO, TEXTO2, ACENTO = "#F3F5F7", "#A9B4C8", "#7FA8FF"
SOLAR, PANEL, PANEL_LINEA = "#2DD4AE", "#12305C", "#64A8F5"
MURO_IZQ, MURO_DER, TECHO = "#1E2740", "#252F4B", "#2E3854"
FUENTE = "Geist, 'Segoe UI', Arial, sans-serif"
MONO = "'Geist Mono', Consolas, monospace"

ANG = math.radians(16)
K = 0.58
CA, SA = math.cos(ANG), math.sin(ANG)
ALTURA = 1.6  # exageración vertical para que se lea el 3D

W, H = 1600, 1120
ESC, OX, OY = 1.0, 0.0, 0.0


def P(x: float, y: float, z: float = 0.0) -> tuple[float, float]:
    xr = x * CA - y * SA
    yr = x * SA + y * CA
    return (xr * ESC + OX, (yr * K - z * ALTURA) * ESC + OY)


def profundidad(x: float, y: float) -> float:
    return x * SA + y * CA


def encajar() -> None:
    """Encuadra la zona con paneles (no todo el campus): así se leen los arreglos."""
    global ESC, OX, OY
    puntos = [q for s in SITIOS for poly in ([s[6]] if s[6] else []) + s[7] for q in poly]
    xs = [p[0] * CA - p[1] * SA for p in puntos]
    ys = [(p[0] * SA + p[1] * CA) * K for p in puntos]
    ESC = min((W - 560) / (max(xs) - min(xs)), (H - 560) / (max(ys) - min(ys)))
    OX = (W - (max(xs) - min(xs)) * ESC) / 2 - min(xs) * ESC
    OY = 320 - min(ys) * ESC


def pts(ps) -> str:
    return " ".join(f"{a:.1f},{b:.1f}" for a, b in ps)


def prisma(poly, h: float, techo: str) -> list[str]:
    """Muros visibles (de atrás hacia adelante) y techo de una huella extruida."""
    out = []
    n = len(poly)
    muros = []
    for i in range(n):
        a, b = poly[i], poly[(i + 1) % n]
        pa, pb = P(*a), P(*b)
        # Muro visible si su normal hacia afuera apunta a la cámara (hacia abajo en pantalla).
        sentido = sum(poly[j][0] * poly[j - 1][1] - poly[j - 1][0] * poly[j][1] for j in range(n))
        nx, ny = (b[1] - a[1], a[0] - b[0]) if sentido < 0 else (a[1] - b[1], b[0] - a[0])
        if nx * SA + ny * CA <= 0:
            continue
        cara = [pa, pb, P(b[0], b[1], h), P(a[0], a[1], h)]
        color = MURO_DER if nx * CA - ny * SA > 0 else MURO_IZQ
        muros.append((profundidad((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), cara, color))
    for _, cara, color in sorted(muros):
        out.append(f'<polygon points="{pts(cara)}" fill="{color}" stroke="{BORDE}" stroke-width="0.8"/>')
    out.append(f'<polygon points="{pts(P(x, y, h) for x, y in poly)}" fill="{techo}" stroke="{BORDE}" stroke-width="1"/>')
    return out


def arreglo(q, z: float) -> list[str]:
    """Arreglo de paneles (cuadrilátero) con su retícula de módulos."""
    (ax, ay), (bx, by), (cx, cy), (dx, dy) = q
    largo = math.hypot(bx - ax, by - ay)
    ancho = math.hypot(dx - ax, dy - ay)
    nu, nv = max(1, round(largo / 4.6)), max(1, round(ancho / 2.3))

    def L(u: float, v: float) -> tuple[float, float]:
        x = (1 - u) * (1 - v) * ax + u * (1 - v) * bx + u * v * cx + (1 - u) * v * dx
        y = (1 - u) * (1 - v) * ay + u * (1 - v) * by + u * v * cy + (1 - u) * v * dy
        return P(x, y, z)

    out = [f'<polygon points="{pts(L(u, v) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1)))}" fill="{PANEL}"/>']
    lineas = [(L(i / nu, 0), L(i / nu, 1)) for i in range(1, nu)] + [(L(0, j / nv), L(1, j / nv)) for j in range(1, nv)]
    if lineas:
        d = " ".join(f"M{a[0]:.1f} {a[1]:.1f}L{b[0]:.1f} {b[1]:.1f}" for a, b in lineas)
        out.append(f'<path d="{d}" stroke="{PANEL_LINEA}" stroke-opacity="0.45" stroke-width="0.6" fill="none"/>')
    out.append(f'<polygon points="{pts(L(u, v) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1)))}" fill="none" '
               f'stroke="{SOLAR}" stroke-width="1.4"/>')
    return out


def cubierta(q, h: float) -> list[str]:
    """Cubierta de parqueo: columnas finas y el arreglo como techo."""
    out = []
    for x, y in (q[2], q[3]):  # columnas del frente (las de atrás quedan ocultas)
        a, b = P(x, y, 0), P(x, y, h)
        out.append(f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" stroke="{TEXTO2}" stroke-width="1.2"/>')
    sombra = [P(x + 1.2, y + 1.6, 0) for x, y in q]
    out.insert(0, f'<polygon points="{pts(sombra)}" fill="#000" fill-opacity="0.28"/>')
    return out + arreglo(q, h)


# Posición de la etiqueta de cada grupo respecto al centro proyectado (px).
ETIQUETAS = {
    "Acceso norte": (-40, -90), "Parqueo este": (60, -150), "Parqueo del Edificio C": (60, -150),
    "Edificio N": (230, -40), "Parqueo sur": (250, 70), "Edificio O": (-200, -90), "Copérnico": (-170, 90),
}


def svg(d: dict) -> str:
    encajar()
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" '
         f'aria-label="{d["titulo"]}"><title>{d["titulo"]}</title>',
         '<defs><radialGradient id="fondo" cx="20%" cy="0%" r="90%"><stop offset="0" stop-color="#1B2A52"/>'
         f'<stop offset="1" stop-color="{FONDO}"/></radialGradient></defs>',
         f'<rect width="{W}" height="{H}" fill="url(#fondo)"/>']

    # Cabecera con el isotipo de marca.
    o.append('<g transform="translate(64 52) scale(0.9)"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" '
             'x1="6" y1="58" x2="58" y2="6"><stop offset="0" stop-color="#60A5FA"/><stop offset="1" stop-color="#C4B5FD"/>'
             '</linearGradient></defs><g fill="url(#g)" stroke="url(#g)"><circle cx="44" cy="16" r="7" stroke="none"/>'
             '<path d="M30 8A12 12 0 0 0 30 32A12 12 0 1 1 18 44" fill="none" stroke-width="9" stroke-linecap="round"/></g></g>')
    t = d["total"]
    o.append(f'<text x="136" y="86" fill="{TEXTO}" font-family="{FUENTE}" font-size="34" font-weight="600">{d["titulo"]}</text>')
    o.append(f'<text x="136" y="120" fill="{TEXTO2}" font-family="{FUENTE}" font-size="18">{t["sitios"]} arreglos · '
             f'{fmt(t["area_paneles_m2"])} m² de paneles · ≈ {fmt(t["kwp_estimado"])} kWp estimados</text>')

    # Suelo: contorno del campus, recortado al marco del mapa.
    o.append(f'<clipPath id="marco"><rect x="40" y="150" width="{W - 80}" height="{H - 230}" rx="24"/></clipPath>')
    o.append(f'<polygon clip-path="url(#marco)" points="{pts(P(x, y) for x, y in CAMPUS)}" fill="{SUPERFICIE}" '
             f'fill-opacity="0.85" stroke="{ACENTO}" stroke-opacity="0.35" stroke-width="1.5" stroke-dasharray="6 6"/>')

    # Estructuras de atrás hacia adelante.
    elementos = []
    for s in d["sitios"]:
        if s["huella"]:
            prof = max(profundidad(x, y) for x, y in s["huella"])
            partes = prisma(s["huella"], s["altura_m"], TECHO)
            for q in s["arreglos"]:
                partes += arreglo(q, s["altura_m"] + 0.3)
        else:
            q = s["arreglos"][0]
            prof = max(profundidad(x, y) for x, y in q)
            partes = cubierta(q, s["altura_m"])
        elementos.append((prof, partes))
    for _, partes in sorted(elementos, key=lambda e: e[0]):
        o += partes

    # Etiquetas por grupo.
    for g in d["grupos"]:
        ss = [s for s in d["sitios"] if s["grupo"] == g["nombre"]]
        h = max(s["altura_m"] for s in ss)
        ax, ay = P(g["centro"]["x"], g["centro"]["y"], h)
        dx, dy = ETIQUETAS.get(g["nombre"], (0, -80))
        lx, ly = ax + dx, ay + dy
        ancho = max(len(g["nombre"]) * 10.5, 150) + 28
        o.append(f'<line x1="{ax:.1f}" y1="{ay:.1f}" x2="{lx:.1f}" y2="{ly:.1f}" stroke="{SOLAR}" stroke-width="1.2"/>')
        o.append(f'<circle cx="{ax:.1f}" cy="{ay:.1f}" r="4" fill="{SOLAR}"/>')
        bx = lx - ancho / 2
        o.append(f'<rect x="{bx:.1f}" y="{ly - 30:.1f}" width="{ancho:.1f}" height="56" rx="10" fill="{SUPERFICIE}" '
                 f'stroke="{SOLAR}" stroke-opacity="0.7"/>')
        o.append(f'<text x="{lx:.1f}" y="{ly - 7:.1f}" text-anchor="middle" fill="{TEXTO}" font-family="{FUENTE}" '
                 f'font-size="17" font-weight="600">{g["nombre"]}</text>')
        o.append(f'<text x="{lx:.1f}" y="{ly + 15:.1f}" text-anchor="middle" fill="{SOLAR}" font-family="{MONO}" '
                 f'font-size="14">≈ {fmt(g["kwp_estimado"])} kWp · {fmt(g["area_paneles_m2"])} m²</text>')

    # Norte, leyenda y fuentes.
    nx0, ny0 = P(150, 90)
    nx1, ny1 = P(150, 70)
    o.append(f'<line x1="{nx0:.1f}" y1="{ny0:.1f}" x2="{nx1:.1f}" y2="{ny1:.1f}" stroke="{TEXTO}" stroke-width="2"/>')
    o.append(f'<text x="{nx1:.1f}" y="{ny1 - 8:.1f}" text-anchor="middle" fill="{TEXTO}" font-family="{FUENTE}" '
             f'font-size="16" font-weight="600">N</text>')
    ly = H - 120
    o.append(f'<rect x="64" y="{ly}" width="22" height="14" fill="{PANEL}" stroke="{SOLAR}" stroke-width="1.4"/>')
    o.append(f'<text x="96" y="{ly + 12}" fill="{TEXTO2}" font-family="{FUENTE}" font-size="15">Paneles (techo o cubierta de parqueo)</text>')
    o.append(f'<rect x="64" y="{ly + 26}" width="22" height="14" fill="{TECHO}" stroke="{BORDE}"/>')
    o.append(f'<text x="96" y="{ly + 38}" fill="{TEXTO2}" font-family="{FUENTE}" font-size="15">Edificio con paneles en el techo</text>')
    o.append(f'<text x="64" y="{H - 44}" fill="{TEXTO2}" font-family="{FUENTE}" font-size="13">Huellas: © OpenStreetMap contributors (ODbL) · '
             'Paneles comprobados con imagen satelital Esri World Imagery (2026-12-02) · Altura exagerada ×1,6 · '
             f'kWp estimados con {str(KWP_POR_M2).replace(".", ",")} kWp/m²</text>')
    o.append("</svg>")
    return "\n".join(o)


def fmt(v: float) -> str:
    """Formato es-NI: punto de miles y sin decimales."""
    return f"{round(v):,}".replace(",", ".")


def main() -> None:
    d = datos()
    (AQUI / "paneles-uam.json").write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (AQUI / "mapa-paneles-uam.svg").write_text(svg(d) + "\n", encoding="utf-8")
    t = d["total"]
    print(f"{t['sitios']} arreglos · {t['area_paneles_m2']} m² · ≈ {t['kwp_estimado']} kWp")
    for g in d["grupos"]:
        print(f"  {g['nombre']:<24} {g['area_paneles_m2']:>8} m²  ≈ {g['kwp_estimado']:>6} kWp")


if __name__ == "__main__":
    main()
