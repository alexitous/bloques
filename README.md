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

## IA que juega (aprendizaje por refuerzo)

En el menú, **🤖 Ver jugar a la IA** abre un mundo nuevo (no toca tu partida) donde una red neuronal controla al jugador. Su objetivo: talar, hacer tablones, palos y mesa, ponerla, fabricar un pico de madera, cavar hasta la piedra y fabricar un pico de piedra. El panel muestra lo que hace y lo que ya ha conseguido.

- **Qué ve:** un cubo de 9×9×6 bloques a su alrededor (simplificado en 8 tipos: aire, tierra, piedra, tronco, hojas, agua, mesa, otros), lo que tiene en la mira, su inventario y dos "brújulas" que apuntan al tronco y a la piedra más cercanos. No ve píxeles.
- **Qué puede hacer:** 23 acciones: moverse, girar, mirar arriba/abajo, saltar, picar, subir poniendo un bloque bajo los pies, fabricar/poner (mesa, picos, horno) y usar el horno (la fabricación usa las recetas reales del juego).
- **Cómo aprendió:** PPO (PyTorch, en CPU) con el juego simulado sin gráficos en Node (`src/rl/env.ts`), usando el mismo código de mundo, física, minado y recetas que el juego. Recompensa por cada logro y un pequeño empujón por acercarse al objetivo.
- En el navegador la red se ejecuta en JS puro (`src/rl/policy.ts`, pesos en `public/agent.json`).

Entrenar de nuevo:

```bash
python3 -m venv ~/rl-venv && ~/rl-venv/bin/pip install torch numpy --index-url https://download.pytorch.org/whl/cpu
npx rolldown src/rl/worker.ts --platform node --format esm -o rl/worker.mjs
~/rl-venv/bin/python rl/train.py --steps 15000000 --out rl/run1      # registro en rl/run1/log.jsonl
npx rolldown src/rl/eval.ts --platform node --format esm -o rl/eval.mjs && node rl/eval.mjs rl/run1/agent.json 50
cp rl/run1/agent.json public/agent.json
```

Resultado actual (200 partidas en mundos nuevos): el 90 % consigue el pico de hierro (madera → mesa → pico de madera → roca → pico de piedra → horno → mena de hierro → fundir → pico de hierro), en unos 2,5 min de juego; el 99 % llega al pico de piedra. La IA puede fabricar si su mesa está a 6 bloques o menos (el jugador llega a 4,5).

## IA constructora: la mansión

En el menú, **🏰 Ver a la IA construir una mansión** allana una explanada en un mundo nuevo y una segunda red neuronal levanta, bloque a bloque, una mansión de unos 5.000 bloques: 25×20, tres plantas con escaleras interiores, ventanas, tejado a cuatro aguas y cuatro torres con almenas (plano en `src/rl/mansion.ts`). Se puede acelerar (x1, x4, x16) y cambiar a una cámara exterior que gira alrededor de la obra.

- **Qué decide la IA:** por dónde andar, adónde mirar, cuándo saltar, cuándo poner un bloque y cuándo subir con andamios (bloques amarillos que desaparecen solos cuando se aleja). Qué bloque va en cada sitio lo dice el plano: la IA no diseña la mansión, la construye.
- **Reglas:** solo puede poner un bloque del plano que esté a su alcance (4,5 bloques), cerca del centro de su mirada y apoyado en otro bloque o en el suelo. Bloques ilimitados (modo creativo).
- **Qué ve:** un cubo de 11×11×8 alrededor (aire, suelo, andamio, bloque del plano por poner / sin apoyo / ya puesto) y brújulas hacia lo próximo que se puede construir.
- **Si se queda atascada** (60 s de juego sin poner nada, p. ej. encerrada en una torre) se la recoloca junto a la obra; el panel muestra cuántas veces ha pasado.
- Entrenar: `npx rolldown src/rl/buildworker.ts --platform node --format esm -o rl/buildworker.mjs && ~/rl-venv/bin/python rl/train.py --task build --steps 30000000 --out rl/build1`; evaluar: `node rl/buildeval.mjs rl/build1/agent.json 3`.

## Desarrollo

```bash
npm install
npm run dev        # servidor local
npm test           # pruebas (mundo, mallado, física, recetas, minado, horno, vida/hambre, luz)
npm run build
xvfb-run -a node tools/shot.mjs       # prueba de humo (creativo) con capturas en shots/
xvfb-run -a node tools/survival.mjs   # prueba de supervivencia: talar, fabricar, horno, comer, caída, zombis
```
