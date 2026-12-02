# Mapa de paneles solares del campus UAM

![Paneles solares del campus UAM](mapa-paneles-uam.svg)

Plano de las estructuras del campus que tienen paneles, sacado del modelo 3D del proyecto Unexuam
(`docs/mapa-campus/campus-osm.json`, datos de OpenStreetMap) y limpiado: solo quedan los techos y
cubiertas con paneles. Cada arreglo se comprobó con la imagen satelital Esri World Imagery
(consultada el 2 de diciembre de 2026).

```bash
python docs/mapa-paneles/generar_mapa_paneles.py   # regenera paneles-uam.json y el SVG
```

## Qué hay

| Grupo | Dónde | Área de paneles | kWp estimados |
| :--- | :--- | ---: | ---: |
| Parqueo este | 4 cubiertas de parqueo al este (OSM) | 1.142 m² | ≈ 183 |
| Edificio N | Techo del Edificio N y su anexo oeste | 1.096 m² | ≈ 175 |
| Parqueo sur | 2 cubiertas entre el Edificio N y Copérnico | 885 m² | ≈ 142 |
| Copérnico | Techo del Edificio P · Copérnico | 448 m² | ≈ 72 |
| Acceso norte | Cubierta del acceso norte y un techo al norte del Edificio E | 304 m² | ≈ 49 |
| Parqueo del Edificio C | Cubierta al sur del Edificio C | 296 m² | ≈ 47 |
| Edificio O | Techo del Edificio O | 258 m² | ≈ 41 |
| **Total** | **13 arreglos** | **4.428 m²** | **≈ 708** |

Los kWp salen del área: módulos de ~550 W (0,213 kWp/m²) con un ~75 % de ocupación dentro de lo
trazado, es decir 0,16 kWp/m². El total (≈ 708 kWp) cuadra con los **730 kW** que cita la prensa
de 2026 (ver [`../investigacion-sistema-electrico-uam.md`](../investigacion-sistema-electrico-uam.md)).
Es una estimación: la potencia real por arreglo debe confirmarse con el inventario del inversor.

## Cómo se hizo

1. Se tomaron las huellas de OpenStreetMap del plano de Unexuam y se superpusieron a la imagen
   satelital del campus.
2. Se revisó todo el campus en busca de paneles. Seis arreglos están en edificios o cubiertas de OSM
   (Edificio N, Edificio O, Copérnico y las 4 cubiertas del parqueo este); los otros siete no están
   en OSM y se trazaron a mano sobre la imagen.
3. Se descartaron la torre al noreste (fuera del campus; en el techo tiene equipos de clima, no
   paneles) y el resto de edificios, que tienen techo sin paneles.

`paneles-uam.json` guarda cada sitio (huella, arreglos, área, kWp, centro en metros y en lat/lon)
y los grupos. El dashboard lo usa para dibujar la red mesh DC con los nodos en su lugar real.

Coordenadas en metros, x hacia el este e y hacia el sur, con origen en la esquina noroeste del
contorno del campus en OSM (lat 12,1096532, lon −86,2590792).

**Fuentes:** huellas © OpenStreetMap contributors (ODbL); ubicación de los paneles comprobada con
Esri World Imagery. La imagen satelital no se incluye en el repositorio.
