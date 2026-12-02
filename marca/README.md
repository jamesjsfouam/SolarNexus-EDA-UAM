# Marca SolarNexus · reglas para el frontend

Resumen operativo del **Manual de marca v1.0** (55 páginas, tema oscuro). Toda actualización del
dashboard (React) o de la web (`src/solarnexus/web/estatico`) debe seguir estas reglas. Ante la
duda, gana el valor de `tokens/solarnexus.css`.

## Archivos

| Ruta | Qué es |
|---|---|
| `tokens/solarnexus.css` | Variables CSS (`:root` = oscuro, `[data-theme="light"]` = claro) y utilidades `.glass-1/2/3`, `.plate`, `:focus-visible` |
| `tokens/solarnexus.tokens.json` | Los mismos tokens en formato W3C Design Tokens (`$value` oscuro, `$extensions.light` claro) |
| `svg/solarnexus-*.svg` | Logo: isotipo, horizontal (claro/oscuro), vertical, monocromos, icono de app |
| `svg/favicon.svg` | Favicon que cambia solo entre claro y oscuro |
| `svg/iconos/*.svg` | 12 iconos del dominio, 24 px, trazo 2, `currentColor`, compatibles con Lucide |
| `svg/grain.svg` | Textura de grano para el fondo aurora |

## Reglas obligatorias

1. **Nada de hex sueltos.** Los componentes usan `var(--color-*)`, `var(--space-*)`, `var(--radius-*)`.
2. **Tema:** oscuro por defecto (`<html data-theme="dark">`); claro solo para informes e impresión.
3. **Logo:** solo desde `svg/`. Cabecera 28–32 px de alto (24 px en móvil), margen libre = alto ÷ 4.
   Por debajo de 24 px, isotipo plano en acento. Nunca deformar, girar, recolorear ni añadir efectos.
4. **Tipografía:** Geist (400/500/600) y Geist Mono (400/500) de Google Fonts. Cifras de KPI y tablas con
   `font-variant-numeric: tabular-nums`. Formato es-NI: `1.655.940 kWh`, `0,95`, `12,5 %`, `−3,2 %`.
   Usar `new Intl.NumberFormat('es-ES', { useGrouping: 'always' })`, no `'es-NI'`.
5. **Color de datos con significado fijo:** demanda = `--color-data-demand`, red = `--color-data-grid`,
   solar = `--color-data-solar`, batería = `--color-data-battery`, periodos A/B = `--color-data-period-a/b`.
   Nunca se usan como acento ni para otra cosa.
6. **Estados siempre con icono + texto** (correcto, aviso, crítico); nunca solo color.
7. **Contraste:** texto ≥ 4,5:1, gráficos ≥ 3:1. Sobre vidrio, si no llega, se sube la opacidad del
   vidrio (+0,10 hasta 0,96); nunca se aclara el texto. Gráficos y tablas van sobre `.plate`.
8. **Vidrio:** tres niveles (`.glass-1` panel r28, `.glass-2` tarjeta r16, `.glass-3` flotante r12),
   máximo dos apilados. Sin `backdrop-filter`, superficies sólidas (ya incluido en el CSS).
9. **Fondo aurora:** 5 manchas (índigo, ámbar, cian, esmeralda, violeta) con blur 140–160 px, grano 3 %,
   puntos 5 %. En pantallas con datos, opacidad × 0,5. Fondo plano en tablas largas, impresión e informes.
10. **Interacción:** área táctil mínima 44 px; foco `outline: 2px solid var(--color-focus); outline-offset: 2px`.
    Botones: 44 px de alto, padding 0 20 px, radio 8, Geist 500 15 px.
11. **Gráficos:** líneas de 2 px, puntos ≥ 8 px, rejilla horizontal `rgba(255,255,255,.08)`, ejes en
    Geist Mono 11 px, estimado discontinuo `6 4`, banda del 95 % sin borde. **Nunca dos ejes Y.**
12. **Movimiento:** 120 / 200 / 320 ms, `--ease-standard`, `--ease-enter`, `--ease-exit`; entrada escalonada
    40 ms × índice (máx. 6). Solo `opacity`, `transform` y colores. Respetar `prefers-reduced-motion`.
13. **Retícula:** 8 pt; contenedor 1200 px; 12 / 8 / 4 columnas; breakpoints 375 / 768 / 1024 / 1440;
    márgenes 16 px en móvil; sin scroll horizontal (`overflow-x: clip` en `body`, tablas con su propio scroll).
14. **Tono de voz:** usted, voz activa, frases ≤ 20 palabras, botones en infinitivo («Generar pronóstico»),
    avisos que dicen qué pasa, cuándo y qué hacer; sin exclamaciones ni emojis.

## Uso rápido

```html
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/marca/tokens/solarnexus.css">
<link rel="icon" href="/marca/svg/favicon.svg" type="image/svg+xml">
```

```jsx
// React: importar una vez en el layout raíz
import '../marca/tokens/solarnexus.css';
```

El manual completo, con ejemplos visuales de cada regla, vive en el lienzo de diseño del proyecto
(privado; pedir acceso al equipo).
