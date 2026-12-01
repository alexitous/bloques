# Bloques

Un Minecraft en el navegador hecho con **three.js** + TypeScript + Vite. Sin recursos externos: todas las texturas, el terreno y los sonidos se generan por código.

**Jugar:** https://alexitous.github.io/bloques/

## Qué tiene

- Mundo infinito por chunks (16×16×128) con semilla: llanuras, bosques, desiertos con cactus, montañas, picos nevados, playas y océanos.
- Cuevas (túneles y cavernas), minerales (carbón, hierro, oro, diamante) y lecho de roca.
- Árboles, hierba alta y flores.
- Romper, poner y copiar bloques (modo creativo), 29 bloques con inventario (E).
- Física: gravedad, saltos, colisiones, nadar, agacharse sin caerse de los bordes, correr y volar.
- Oclusión ambiental por vértice, sombras de cielo bajo árboles y techos, niebla.
- Ciclo de día y noche (20 min) con sol, luna, estrellas y nubes.
- Partículas al romper, bloque en la mano con animación y sonidos sintetizados.
- Guardado automático en el navegador (localStorage).
- Controles táctiles para móvil (joystick, arrastrar para mirar, tocar = poner, mantener = romper).

## Controles (PC)

| Tecla | Acción |
|---|---|
| WASD | moverse |
| Ratón | mirar |
| Espacio | saltar / subir volando |
| Shift | agacharse / bajar volando |
| Ctrl o doble W | correr |
| F o doble Espacio | volar |
| Clic izq. / der. / central | romper / poner / copiar bloque |
| 1-9, rueda | elegir bloque |
| E | inventario |
| F3 | depuración |
| Esc | pausa y opciones |

URL: `?seed=123` fija la semilla, `?rd=8` la distancia de visión.

## Desarrollo

```bash
npm install
npm run dev        # servidor local
npm test           # pruebas (mundo, mallado, física)
npm run build
xvfb-run -a node tools/shot.mjs   # prueba de humo con capturas en shots/
```
