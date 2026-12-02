# Bloques

Un Minecraft en el navegador hecho con **three.js** + TypeScript + Vite. Sin recursos externos: todas las texturas, el terreno y los sonidos se generan por código.

**Jugar:** https://alexitous.github.io/bloques/

## Modos

- **Supervivencia** (por defecto): vida, hambre, aire, daño por caída, picar con tiempo según herramienta, objetos que caen al suelo, fabricación, horno, cofres, cerdos y zombis.
- **Creativo**: romper al instante, volar, paleta con todos los bloques y objetos.

El modo y la dificultad (Normal / Pacífico) se cambian en el menú de pausa. "Nuevo mundo…" deja elegir el modo.

## Supervivencia: cómo empezar

1. Pica un tronco a mano (mantén clic izquierdo) y recógelo.
2. **E** → rejilla 2×2: tronco → 4 tablones; 2 tablones en vertical → 4 palos; 2×2 tablones → mesa de trabajo.
3. Pon la mesa y ábrela (clic derecho): rejilla 3×3 para picos, hachas, palas y espadas.
4. Con pico de madera sacas roca y carbón; con roca: herramientas de piedra, **horno** (8 de roca) y cofre (8 tablones).
5. Carbón + palo = 4 **antorchas** (iluminan de verdad). La mena de hierro necesita pico de piedra; diamante y oro, pico de hierro.
6. Horno: funde hierro/oro, arena → cristal, roca → piedra, cocina chuletas, tronco → carbón, arcilla → ladrillo.

Comida: manzanas (hojas), chuletas de cerdo (mejor cocinadas), carne podrida (zombis). De noche y en cuevas oscuras aparecen zombis; arden al sol.

### Recetas

| Resultado | Receta |
|---|---|
| 4 tablones | 1 tronco |
| 4 palos | 2 tablones (vertical) |
| Mesa de trabajo | 2×2 tablones |
| Horno | 8 roca en anillo |
| Cofre | 8 tablones en anillo |
| 4 antorchas | carbón sobre palo |
| Pico / hacha / pala / espada | madera, roca, hierro o diamante + palos (formas de Minecraft) |
| 4 ladrillos de piedra | 2×2 piedra |
| Ladrillos | 2×2 ladrillo |
| Librería | 3 tablones / 3 palos / 3 tablones |
| Bloques de hierro/oro/diamante | 9 lingotes/diamantes (y al revés) |

## Controles (PC)

| Tecla | Acción |
|---|---|
| WASD | moverse |
| Ratón | mirar |
| Espacio | saltar (creativo: doble = volar) |
| Shift | agacharse (no te caes de bordes) |
| Ctrl o doble W | correr |
| Clic izq. (mantener) | picar / atacar |
| Clic der. | poner / usar mesa, horno, cofre / comer |
| Clic central | copiar bloque (creativo) |
| 1-9, rueda | elegir casilla |
| E | inventario y fabricación |
| Q / Ctrl+Q | tirar uno / la pila |
| F | volar (creativo) |
| F3 | depuración |
| Esc | pausa y opciones |

En el inventario: clic coge/deja la pila, clic derecho coge la mitad o deja uno, Mayús+clic mueve rápido.

**Móvil:** joystick a la izquierda, arrastrar a la derecha para mirar, toque = usar/poner/comer, mantener = picar/atacar, ⤒ saltar, ▦ inventario.

URL: `?seed=123` fija la semilla, `?rd=8` la distancia de visión, `?mode=creative` fuerza el modo.

## Desarrollo

```bash
npm install
npm run dev        # servidor local
npm test           # pruebas (mundo, mallado, física, recetas, minado, horno, vida/hambre, luz)
npm run build
xvfb-run -a node tools/shot.mjs       # prueba de humo (creativo) con capturas en shots/
xvfb-run -a node tools/survival.mjs   # prueba de supervivencia: talar, fabricar, horno, comer, caída, zombis
```
