import fs from "fs";
// src/blocks.ts
const TILE_NAMES = [
	"grass_top",
	"grass_side",
	"dirt",
	"stone",
	"cobblestone",
	"planks",
	"log_side",
	"log_top",
	"leaves",
	"sand",
	"water",
	"glass",
	"bricks",
	"snow",
	"coal_ore",
	"iron_ore",
	"gold_ore",
	"diamond_ore",
	"bedrock",
	"gravel",
	"cactus_side",
	"cactus_top",
	"tallgrass",
	"rose",
	"dandelion",
	"stone_bricks",
	"obsidian",
	"wool_white",
	"wool_red",
	"wool_blue",
	"wool_yellow",
	"bookshelf",
	"crafting_top",
	"crafting_side",
	"crafting_front",
	"furnace_front",
	"furnace_side",
	"furnace_top",
	"chest_top",
	"chest_side",
	"chest_front",
	"torch",
	"iron_block",
	"gold_block",
	"diamond_block",
	"clay"
];
const T = (n) => TILE_NAMES.indexOf(n);
const B = {
	AIR: 0,
	GRASS: 1,
	DIRT: 2,
	STONE: 3,
	COBBLE: 4,
	PLANKS: 5,
	LOG: 6,
	LEAVES: 7,
	SAND: 8,
	WATER: 9,
	GLASS: 10,
	BRICKS: 11,
	SNOW: 12,
	COAL: 13,
	IRON: 14,
	GOLD: 15,
	DIAMOND: 16,
	BEDROCK: 17,
	GRAVEL: 18,
	CACTUS: 19,
	TALLGRASS: 20,
	ROSE: 21,
	DANDELION: 22,
	STONE_BRICKS: 23,
	OBSIDIAN: 24,
	WOOL_WHITE: 25,
	WOOL_RED: 26,
	WOOL_BLUE: 27,
	WOOL_YELLOW: 28,
	BOOKSHELF: 29,
	CRAFTING_TABLE: 30,
	FURNACE: 31,
	CHEST: 32,
	TORCH: 33,
	IRON_BLOCK: 34,
	GOLD_BLOCK: 35,
	DIAMOND_BLOCK: 36,
	CLAY: 37
};
const Kind = {
	Cube: 0,
	Cross: 1,
	Water: 2,
	Torch: 3
};
const BLOCKS = [];
const SOLID = /* @__PURE__ */ new Uint8Array(256);
const OPAQUE = /* @__PURE__ */ new Uint8Array(256);
const OCCL = /* @__PURE__ */ new Uint8Array(256);
const SHADOW = /* @__PURE__ */ new Uint8Array(256);
const KIND = /* @__PURE__ */ new Uint8Array(256);
const CUTOUT = /* @__PURE__ */ new Uint8Array(256);
const EMIT = /* @__PURE__ */ new Uint8Array(256);
const FRONT = (/* @__PURE__ */ new Int16Array(256)).fill(-1);
const TILES = [];
OPAQUE[255] = 1;
SOLID[255] = 1;
function def(id, name, tiles, o = {}) {
	const t = typeof tiles === "string" ? [
		T(tiles),
		T(tiles),
		T(tiles)
	] : tiles.map(T);
	const d = {
		id,
		name,
		tiles: t,
		front: o.front ? T(o.front) : -1,
		kind: o.kind ?? Kind.Cube,
		solid: o.solid ?? true,
		opaque: o.opaque ?? true,
		cutout: o.cutout ?? false,
		emit: o.emit ?? 0
	};
	BLOCKS[id] = d;
	TILES[id] = t;
	SOLID[id] = +d.solid;
	OPAQUE[id] = +d.opaque;
	KIND[id] = d.kind;
	CUTOUT[id] = +d.cutout;
	EMIT[id] = d.emit;
	FRONT[id] = d.front;
	OCCL[id] = +(d.opaque || id === B.LEAVES);
	SHADOW[id] = +(d.opaque || id === B.LEAVES);
}
const plant = {
	kind: Kind.Cross,
	solid: false,
	opaque: false,
	cutout: true
};
def(B.AIR, "Aire", "stone", {
	solid: false,
	opaque: false
});
TILES[0] = [
	0,
	0,
	0
];
def(B.GRASS, "Hierba", [
	"grass_top",
	"dirt",
	"grass_side"
]);
def(B.DIRT, "Tierra", "dirt");
def(B.STONE, "Piedra", "stone");
def(B.COBBLE, "Roca", "cobblestone");
def(B.PLANKS, "Tablones", "planks");
def(B.LOG, "Tronco", [
	"log_top",
	"log_top",
	"log_side"
]);
def(B.LEAVES, "Hojas", "leaves", {
	opaque: false,
	cutout: true
});
def(B.SAND, "Arena", "sand");
def(B.WATER, "Agua", "water", {
	kind: Kind.Water,
	solid: false,
	opaque: false
});
def(B.GLASS, "Cristal", "glass", {
	opaque: false,
	cutout: true
});
def(B.BRICKS, "Ladrillos", "bricks");
def(B.SNOW, "Nieve", "snow");
def(B.COAL, "Mena de carbón", "coal_ore");
def(B.IRON, "Mena de hierro", "iron_ore");
def(B.GOLD, "Mena de oro", "gold_ore");
def(B.DIAMOND, "Mena de diamante", "diamond_ore");
def(B.BEDROCK, "Lecho de roca", "bedrock");
def(B.GRAVEL, "Grava", "gravel");
def(B.CACTUS, "Cactus", [
	"cactus_top",
	"cactus_top",
	"cactus_side"
]);
def(B.TALLGRASS, "Hierba alta", "tallgrass", plant);
def(B.ROSE, "Rosa", "rose", plant);
def(B.DANDELION, "Diente de león", "dandelion", plant);
def(B.STONE_BRICKS, "Ladrillos de piedra", "stone_bricks");
def(B.OBSIDIAN, "Obsidiana", "obsidian");
def(B.WOOL_WHITE, "Lana blanca", "wool_white");
def(B.WOOL_RED, "Lana roja", "wool_red");
def(B.WOOL_BLUE, "Lana azul", "wool_blue");
def(B.WOOL_YELLOW, "Lana amarilla", "wool_yellow");
def(B.BOOKSHELF, "Librería", [
	"planks",
	"planks",
	"bookshelf"
]);
def(B.CRAFTING_TABLE, "Mesa de trabajo", [
	"crafting_top",
	"planks",
	"crafting_side"
], { front: "crafting_front" });
def(B.FURNACE, "Horno", [
	"furnace_top",
	"furnace_top",
	"furnace_side"
], { front: "furnace_front" });
def(B.CHEST, "Cofre", [
	"chest_top",
	"chest_top",
	"chest_side"
], { front: "chest_front" });
def(B.TORCH, "Antorcha", "torch", {
	kind: Kind.Torch,
	solid: false,
	opaque: false,
	cutout: true,
	emit: 14
});
def(B.IRON_BLOCK, "Bloque de hierro", "iron_block");
def(B.GOLD_BLOCK, "Bloque de oro", "gold_block");
def(B.DIAMOND_BLOCK, "Bloque de diamante", "diamond_block");
def(B.CLAY, "Arcilla", "clay");
BLOCKS.filter((b) => b && b.id !== B.AIR).map((b) => b.id);
B.GRASS, B.DIRT, B.STONE, B.COBBLE, B.PLANKS, B.LOG, B.GLASS, B.TORCH, B.CRAFTING_TABLE;
// src/items.ts
const I = {
	STICK: 256,
	COAL: 257,
	IRON_INGOT: 258,
	GOLD_INGOT: 259,
	DIAMOND: 260,
	APPLE: 261,
	PORK_RAW: 262,
	PORK_COOKED: 263,
	ROTTEN_FLESH: 264,
	CLAY_BALL: 265,
	BRICK: 266,
	WOOD_PICK: 270,
	STONE_PICK: 271,
	IRON_PICK: 272,
	DIAMOND_PICK: 273,
	WOOD_AXE: 274,
	STONE_AXE: 275,
	IRON_AXE: 276,
	DIAMOND_AXE: 277,
	WOOD_SHOVEL: 278,
	STONE_SHOVEL: 279,
	IRON_SHOVEL: 280,
	DIAMOND_SHOVEL: 281,
	WOOD_SWORD: 282,
	STONE_SWORD: 283,
	IRON_SWORD: 284,
	DIAMOND_SWORD: 285
};
const ITEMS$1 = /* @__PURE__ */ new Map();
let spriteN = 0;
function item(id, name, o = {}) {
	ITEMS$1.set(id, {
		id,
		name,
		stack: 64,
		block: false,
		damage: 1,
		durability: 0,
		sprite: spriteN++,
		...o
	});
}
item(I.STICK, "Palo");
item(I.COAL, "Carbón");
item(I.IRON_INGOT, "Lingote de hierro");
item(I.GOLD_INGOT, "Lingote de oro");
item(I.DIAMOND, "Diamante");
item(I.APPLE, "Manzana", { food: {
	hunger: 4,
	sat: 2.4
} });
item(I.PORK_RAW, "Chuleta cruda", { food: {
	hunger: 3,
	sat: 1.8
} });
item(I.PORK_COOKED, "Chuleta cocinada", { food: {
	hunger: 8,
	sat: 12.8
} });
item(I.ROTTEN_FLESH, "Carne podrida", { food: {
	hunger: 4,
	sat: .8
} });
item(I.CLAY_BALL, "Bola de arcilla");
item(I.BRICK, "Ladrillo");
const MATERIALS = [
	{
		key: "WOOD",
		name: "madera",
		tier: 1,
		speed: 2,
		dur: 59,
		color: "#a07d48",
		dark: "#5e4426"
	},
	{
		key: "STONE",
		name: "piedra",
		tier: 2,
		speed: 4,
		dur: 131,
		color: "#8f8f8f",
		dark: "#555555"
	},
	{
		key: "IRON",
		name: "hierro",
		tier: 3,
		speed: 6,
		dur: 250,
		color: "#e2e2e2",
		dark: "#8c8c8c"
	},
	{
		key: "DIAMOND",
		name: "diamante",
		tier: 4,
		speed: 8,
		dur: 1561,
		color: "#55ece0",
		dark: "#1f9c93"
	}
];
const TOOL_TYPES = [
	{
		type: "pickaxe",
		key: "PICK",
		name: "Pico",
		dmg: 1
	},
	{
		type: "axe",
		key: "AXE",
		name: "Hacha",
		dmg: 2
	},
	{
		type: "shovel",
		key: "SHOVEL",
		name: "Pala",
		dmg: 0
	},
	{
		type: "sword",
		key: "SWORD",
		name: "Espada",
		dmg: 3
	}
];
for (const t of TOOL_TYPES) for (const m of MATERIALS) item(I[`${m.key}_${t.key}`], `${t.name} de ${m.name}`, {
	stack: 1,
	tool: {
		type: t.type,
		tier: m.tier,
		speed: m.speed
	},
	durability: m.dur,
	damage: 1 + m.tier + t.dmg
});
function itemDef(id) {
	const d = ITEMS$1.get(id);
	if (d) return d;
	const b = BLOCKS[id];
	const def = {
		id,
		name: b ? b.name : "?",
		stack: 64,
		block: true,
		damage: 1,
		durability: 0,
		sprite: -1
	};
	ITEMS$1.set(id, def);
	return def;
}
const maxStack = (id) => itemDef(id).stack;
[...BLOCKS.filter((b) => b && b.id !== B.AIR).map((b) => b.id), ...[...ITEMS$1.keys()].filter((k) => k >= 256)];
const MINE = {};
const m = (ids, hardness, tool, tier = 0, drops) => {
	for (const id of ids) MINE[id] = {
		hardness,
		tool,
		tier,
		drops
	};
};
m([
	B.DIRT,
	B.SAND,
	B.CLAY
], .5, "shovel");
m([B.GRASS], .6, "shovel", 0, () => [[B.DIRT, 1]]);
m([B.GRAVEL], .6, "shovel");
m([B.CLAY], .6, "shovel", 0, () => [[I.CLAY_BALL, 4]]);
m([B.SNOW], .2, "shovel");
m([B.STONE], 1.5, "pickaxe", 1, () => [[B.COBBLE, 1]]);
m([
	B.COBBLE,
	B.BRICKS,
	B.STONE_BRICKS
], 2, "pickaxe", 1);
m([B.FURNACE], 3.5, "pickaxe", 1);
m([B.COAL], 3, "pickaxe", 1, () => [[I.COAL, 1]]);
m([B.IRON], 3, "pickaxe", 2);
m([B.GOLD], 3, "pickaxe", 3);
m([B.DIAMOND], 3, "pickaxe", 3, () => [[I.DIAMOND, 1]]);
m([B.IRON_BLOCK], 5, "pickaxe", 2);
m([B.GOLD_BLOCK, B.DIAMOND_BLOCK], 5, "pickaxe", 3);
m([B.OBSIDIAN], 50, "pickaxe", 4);
m([
	B.PLANKS,
	B.LOG,
	B.CRAFTING_TABLE,
	B.CHEST
], 2, "axe");
m([B.BOOKSHELF], 1.5, "axe", 0, () => [[B.PLANKS, 3]]);
m([B.LEAVES], .2, void 0, 0, (r) => {
	const v = r();
	return v < .06 ? [[I.APPLE, 1]] : v < .1 ? [[I.STICK, 1]] : [];
});
m([B.GLASS], .3, void 0, 0, () => []);
m([B.CACTUS], .4);
m([
	B.WOOL_WHITE,
	B.WOOL_RED,
	B.WOOL_BLUE,
	B.WOOL_YELLOW
], .8);
m([B.TALLGRASS], 0, void 0, 0, () => []);
m([
	B.ROSE,
	B.DANDELION,
	B.TORCH
], 0);
m([B.BEDROCK, B.WATER], -1);
function mineInfo(id) {
	return MINE[id] ?? {
		hardness: 1,
		tier: 0
	};
}
/** ¿Se obtiene algo al romperlo con esta herramienta? */
function canHarvest(block, held) {
	const mi = mineInfo(block);
	if (mi.tier === 0) return true;
	const t = itemDef(held).tool;
	return !!t && t.type === mi.tool && t.tier >= mi.tier;
}
/** Segundos para romper un bloque en supervivencia (Infinity = irrompible). */
function breakTime(block, held) {
	const mi = mineInfo(block);
	if (mi.hardness < 0) return 1e400;
	if (mi.hardness === 0) return 0;
	const t = itemDef(held).tool;
	let speed = !!t && t.type === mi.tool ? t.speed : 1;
	if (t?.type === "sword" && (block === B.LEAVES || block === B.CACTUS)) speed = 1.5;
	return mi.hardness * (canHarvest(block, held) ? 1.5 : 5) / speed;
}
function harvestDrops(block, held, rnd = Math.random) {
	if (!canHarvest(block, held)) return [];
	const mi = mineInfo(block);
	if (mi.drops) return mi.drops(rnd);
	if (BLOCKS[block]?.kind === Kind.Water) return [];
	return [[block, 1]];
}
const RECIPES = [
	{
		out: [B.PLANKS, 4],
		shapeless: [B.LOG]
	},
	{
		out: [I.STICK, 4],
		shape: ["#", "#"],
		key: { "#": B.PLANKS }
	},
	{
		out: [B.CRAFTING_TABLE, 1],
		shape: ["##", "##"],
		key: { "#": B.PLANKS }
	},
	{
		out: [B.FURNACE, 1],
		shape: [
			"###",
			"# #",
			"###"
		],
		key: { "#": B.COBBLE }
	},
	{
		out: [B.CHEST, 1],
		shape: [
			"###",
			"# #",
			"###"
		],
		key: { "#": B.PLANKS }
	},
	{
		out: [B.TORCH, 4],
		shape: ["c", "|"],
		key: {
			c: I.COAL,
			"|": I.STICK
		}
	},
	{
		out: [B.STONE_BRICKS, 4],
		shape: ["##", "##"],
		key: { "#": B.STONE }
	},
	{
		out: [B.BRICKS, 1],
		shape: ["##", "##"],
		key: { "#": I.BRICK }
	},
	{
		out: [B.CLAY, 1],
		shape: ["##", "##"],
		key: { "#": I.CLAY_BALL }
	},
	{
		out: [B.BOOKSHELF, 1],
		shape: [
			"###",
			"|||",
			"###"
		],
		key: {
			"#": B.PLANKS,
			"|": I.STICK
		}
	},
	{
		out: [B.IRON_BLOCK, 1],
		shape: [
			"###",
			"###",
			"###"
		],
		key: { "#": I.IRON_INGOT }
	},
	{
		out: [B.GOLD_BLOCK, 1],
		shape: [
			"###",
			"###",
			"###"
		],
		key: { "#": I.GOLD_INGOT }
	},
	{
		out: [B.DIAMOND_BLOCK, 1],
		shape: [
			"###",
			"###",
			"###"
		],
		key: { "#": I.DIAMOND }
	},
	{
		out: [I.IRON_INGOT, 9],
		shapeless: [B.IRON_BLOCK]
	},
	{
		out: [I.GOLD_INGOT, 9],
		shapeless: [B.GOLD_BLOCK]
	},
	{
		out: [I.DIAMOND, 9],
		shapeless: [B.DIAMOND_BLOCK]
	}
];
const MAT_ITEM = {
	WOOD: B.PLANKS,
	STONE: B.COBBLE,
	IRON: I.IRON_INGOT,
	DIAMOND: I.DIAMOND
};
const TOOL_SHAPES = {
	PICK: [
		"XXX",
		" | ",
		" | "
	],
	AXE: [
		"XX",
		"X|",
		" |"
	],
	SHOVEL: [
		"X",
		"|",
		"|"
	],
	SWORD: [
		"X",
		"X",
		"|"
	]
};
for (const t of TOOL_TYPES) for (const mt of MATERIALS) RECIPES.push({
	out: [I[`${mt.key}_${t.key}`], 1],
	shape: TOOL_SHAPES[t.key],
	key: {
		X: MAT_ITEM[mt.key],
		"|": I.STICK
	}
});
/** Busca la receta que encaja con la rejilla (w x w de ids; 0 = vacío). */
function matchRecipe(grid, w) {
	const cells = [];
	grid.forEach((id, i) => {
		if (id) cells.push([
			i % w,
			Math.floor(i / w),
			id
		]);
	});
	if (!cells.length) return null;
	const minX = Math.min(...cells.map((c) => c[0])), maxX = Math.max(...cells.map((c) => c[0]));
	const minY = Math.min(...cells.map((c) => c[1])), maxY = Math.max(...cells.map((c) => c[1]));
	const bw = maxX - minX + 1, bh = maxY - minY + 1;
	const at = (x, y) => grid[(y + minY) * w + x + minX];
	for (const r of RECIPES) {
		if (r.shapeless) {
			const need = [...r.shapeless].sort(), have = cells.map((c) => c[2]).sort();
			if (need.length === have.length && need.every((v, i) => v === have[i])) return r;
			continue;
		}
		const s = r.shape;
		const sh = s.length, sw = Math.max(...s.map((l) => l.length));
		if (sw !== bw || sh !== bh) continue;
		for (const mirror of [false, true]) {
			let ok = true;
			for (let y = 0; y < sh && ok; y++) for (let x = 0; x < sw && ok; x++) {
				const ch = s[y][mirror ? sw - 1 - x : x] ?? " ";
				const want = ch === " " ? 0 : r.key[ch];
				if (at(x, y) !== want) ok = false;
			}
			if (ok) return r;
		}
	}
	return null;
}
const SMELT = {
	[B.IRON]: I.IRON_INGOT,
	[B.GOLD]: I.GOLD_INGOT,
	[B.SAND]: B.GLASS,
	[B.COBBLE]: B.STONE,
	[I.PORK_RAW]: I.PORK_COOKED,
	[B.LOG]: I.COAL,
	[I.CLAY_BALL]: I.BRICK,
	[B.CLAY]: B.BRICKS
};
const FUEL = {
	[I.COAL]: 80,
	[B.LOG]: 15,
	[B.PLANKS]: 15,
	[I.STICK]: 5,
	[B.CRAFTING_TABLE]: 15,
	[B.BOOKSHELF]: 15,
	[B.CHEST]: 15,
	[I.WOOD_PICK]: 10,
	[I.WOOD_AXE]: 10,
	[I.WOOD_SHOVEL]: 10,
	[I.WOOD_SWORD]: 10
};
// src/inventory.ts
const mk = (id, n = 1, dmg = 0) => ({
	id,
	n,
	dmg
});
const HOTBAR = [
	0,
	1,
	2,
	3,
	4,
	5,
	6,
	7,
	8
];
const MAIN = Array.from({ length: 27 }, (_, i) => i + 9);
[...HOTBAR, ...MAIN];
var Furnace = class Furnace {
	input = null;
	fuel = null;
	output = null;
	burn = 0;
	burnMax = 0;
	cook = 0;
	result() {
		if (!this.input) return null;
		const r = SMELT[this.input.id];
		if (r === void 0) return null;
		if (this.output && (this.output.id !== r || this.output.n >= maxStack(r))) return null;
		return r;
	}
	get lit() {
		return this.burn > 0;
	}
	tick(dt) {
		const r = this.result();
		if (this.burn <= 0 && r !== null && this.fuel && FUEL[this.fuel.id]) {
			this.burn = this.burnMax = FUEL[this.fuel.id];
			this.fuel.n--;
			if (this.fuel.n <= 0) this.fuel = null;
		}
		if (this.burn > 0) {
			this.burn = Math.max(0, this.burn - dt);
			if (r !== null) {
				this.cook += dt;
				if (this.cook >= 8) {
					this.cook -= 8;
					this.input.n--;
					if (this.input.n <= 0) this.input = null;
					if (this.output) this.output.n++;
					else this.output = mk(r, 1);
				}
			} else this.cook = 0;
		} else this.cook = Math.max(0, this.cook - dt * 2);
	}
	toJSON() {
		return {
			input: this.input,
			fuel: this.fuel,
			output: this.output,
			burn: this.burn,
			burnMax: this.burnMax,
			cook: this.cook
		};
	}
	static from(o) {
		const f = new Furnace();
		Object.assign(f, o);
		return f;
	}
};
// src/player.ts
const PW = .3;
const PH = 1.8;
const EYE = 1.62;
const JUMP_V = 8.7;
var Body = class {
	hw;
	h;
	p = [
		0,
		80,
		0
	];
	v = [
		0,
		0,
		0
	];
	onGround = false;
	hitWall = false;
	inWater = false;
	/** distancia de la última caída al tocar suelo (la consume quien la use) */
	landed = 0;
	peakY = 0;
	airborne = false;
	sneaking = false;
	constructor(hw = PW, h = PH) {
		this.hw = hw;
		this.h = h;
	}
	collides(w) {
		const p = this.p, e = 1e-4, hw = this.hw;
		for (let y = Math.floor(p[1] + e); y <= Math.floor(p[1] + this.h - e); y++) for (let z = Math.floor(p[2] - hw + e); z <= Math.floor(p[2] + hw - e); z++) for (let x = Math.floor(p[0] - hw + e); x <= Math.floor(p[0] + hw - e); x++) if (SOLID[w.getBlock(x, y, z)]) return true;
		return false;
	}
	/** Integra la velocidad con subpasos y resuelve colisiones. */
	integrate(dt, w, noFall = false) {
		const p = this.p, v = this.v;
		const wasGround = this.onGround;
		const dist = Math.max(Math.abs(v[0]), Math.abs(v[1]), Math.abs(v[2])) * dt;
		const n = Math.max(1, Math.ceil(dist / .35)), sdt = dt / n;
		this.onGround = false;
		this.hitWall = false;
		for (let i = 0; i < n; i++) {
			this.moveAxis(1, v[1] * sdt, w);
			this.moveAxis(0, v[0] * sdt, w, wasGround);
			this.moveAxis(2, v[2] * sdt, w, wasGround);
		}
		if (this.onGround || this.inWater || noFall) {
			if (this.airborne && this.onGround && !this.inWater && !noFall) this.landed = Math.max(0, this.peakY - p[1]);
			this.airborne = false;
			this.peakY = p[1];
		} else {
			if (!this.airborne) {
				this.airborne = true;
				this.peakY = p[1];
			}
			this.peakY = Math.max(this.peakY, p[1]);
		}
	}
	moveAxis(a, d, w, wasGround = false) {
		if (d === 0) return;
		const p = this.p, e = 1e-4, hw = this.hw;
		const prev = p[a];
		p[a] += d;
		if (a !== 1 && this.sneaking && wasGround) {
			p[1] -= .6;
			const support = this.collides(w);
			p[1] += .6;
			if (!support) {
				p[a] = prev;
				this.v[a] = 0;
				return;
			}
		}
		let hit = false, best = d > 0 ? 1e400 : -1e400;
		for (let y = Math.floor(p[1] + e); y <= Math.floor(p[1] + this.h - e); y++) for (let z = Math.floor(p[2] - hw + e); z <= Math.floor(p[2] + hw - e); z++) for (let x = Math.floor(p[0] - hw + e); x <= Math.floor(p[0] + hw - e); x++) {
			if (!SOLID[w.getBlock(x, y, z)]) continue;
			hit = true;
			const c = a === 0 ? x : a === 1 ? y : z;
			best = d > 0 ? Math.min(best, c) : Math.max(best, c);
		}
		if (!hit) return;
		const lo = a === 1 ? 0 : hw, hi = a === 1 ? this.h : hw;
		p[a] = d > 0 ? best - hi : best + 1 + lo;
		this.v[a] = 0;
		if (a === 1 && d < 0) this.onGround = true;
		if (a !== 1) this.hitWall = true;
	}
	/** ¿Se solapa la caja con el bloque (x,y,z)? */
	overlaps(x, y, z) {
		const p = this.p, hw = this.hw;
		return p[0] + hw > x && p[0] - hw < x + 1 && p[1] + this.h > y && p[1] < y + 1 && p[2] + hw > z && p[2] - hw < z + 1;
	}
	/** Intersección rayo-caja: distancia o -1. */
	rayHit(o, d, maxD) {
		const p = this.p, hw = this.hw;
		const mn = [
			p[0] - hw,
			p[1],
			p[2] - hw
		], mx = [
			p[0] + hw,
			p[1] + this.h,
			p[2] + hw
		];
		let t0 = 0, t1 = maxD;
		for (let a = 0; a < 3; a++) {
			if (Math.abs(d[a]) < 1e-9) {
				if (o[a] < mn[a] || o[a] > mx[a]) return -1;
				continue;
			}
			let ta = (mn[a] - o[a]) / d[a], tb = (mx[a] - o[a]) / d[a];
			if (ta > tb) [ta, tb] = [tb, ta];
			t0 = Math.max(t0, ta);
			t1 = Math.min(t1, tb);
			if (t0 > t1) return -1;
		}
		return t0;
	}
};
var Player = class extends Body {
	yaw = 0;
	pitch = 0;
	flying = false;
	eyeInWater = false;
	autoJump = false;
	sprinting = false;
	canSprint = true;
	walked = 0;
	jumps = 0;
	update(dt, inp, w) {
		const p = this.p, v = this.v;
		let f = Math.max(-1, Math.min(1, inp.f)), r = Math.max(-1, Math.min(1, inp.r));
		const len = Math.hypot(f, r);
		if (len > 1) {
			f /= len;
			r /= len;
		}
		const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
		const wx = -sy * f + cy * r, wz = -cy * f - sy * r;
		this.inWater = w.getBlock(p[0], p[1] + .4, p[2]) === B.WATER;
		this.eyeInWater = w.getBlock(p[0], p[1] + EYE, p[2]) === B.WATER;
		this.sprinting = inp.sprint && f > .3 && (this.canSprint || this.flying);
		this.sneaking = !this.flying && inp.down && !this.inWater;
		const speed = this.flying ? this.sprinting ? 21 : 10.9 : this.inWater ? 3 : this.sprinting ? 5.6 : this.sneaking ? 1.4 : 4.3;
		const acc = this.flying ? 8 : this.onGround ? 18 : this.inWater ? 6 : 5;
		const k = 1 - Math.exp(-acc * dt);
		v[0] += (wx * speed - v[0]) * k;
		v[2] += (wz * speed - v[2]) * k;
		if (this.flying) {
			const ty = ((inp.jump ? 1 : 0) - (inp.down ? 1 : 0)) * speed * .75;
			v[1] += (ty - v[1]) * k;
		} else if (this.inWater) {
			v[1] -= 12 * dt;
			v[1] *= Math.exp(-2.5 * dt);
			if (inp.jump) v[1] = Math.min(v[1] + 30 * dt, 3.8);
			v[1] = Math.max(v[1], -4.5);
		} else {
			v[1] = Math.max(-60, v[1] - 32 * dt);
			if (inp.jump && this.onGround) {
				v[1] = JUMP_V;
				this.jumps++;
			}
		}
		const ox = p[0], oz = p[2];
		this.integrate(dt, w, this.flying);
		if (this.onGround) this.walked += Math.hypot(p[0] - ox, p[2] - oz);
		if (this.autoJump && this.hitWall && this.onGround && !this.flying && len > .2) {
			v[1] = JUMP_V;
			this.jumps++;
		}
		if (this.flying && this.onGround) this.flying = false;
	}
};
/** Recorrido de vóxeles (Amanatides & Woo). */
function raycast(w, o, d, maxD, pick) {
	let x = Math.floor(o[0]), y = Math.floor(o[1]), z = Math.floor(o[2]);
	const sx = Math.sign(d[0]), sy = Math.sign(d[1]), sz = Math.sign(d[2]);
	const tdx = sx ? Math.abs(1 / d[0]) : 1e400, tdy = sy ? Math.abs(1 / d[1]) : 1e400, tdz = sz ? Math.abs(1 / d[2]) : 1e400;
	let tmx = sx > 0 ? (x + 1 - o[0]) * tdx : sx < 0 ? (o[0] - x) * tdx : 1e400;
	let tmy = sy > 0 ? (y + 1 - o[1]) * tdy : sy < 0 ? (o[1] - y) * tdy : 1e400;
	let tmz = sz > 0 ? (z + 1 - o[2]) * tdz : sz < 0 ? (o[2] - z) * tdz : 1e400;
	let nx = 0, ny = 0, nz = 0, t = 0;
	for (let i = 0; i < 256 && t <= maxD; i++) {
		const id = w.getBlock(x, y, z);
		if (id && pick(id)) return {
			x,
			y,
			z,
			id,
			nx,
			ny,
			nz,
			t
		};
		if (tmx < tmy && tmx < tmz) {
			x += sx;
			t = tmx;
			tmx += tdx;
			nx = -sx;
			ny = 0;
			nz = 0;
		} else if (tmy < tmz) {
			y += sy;
			t = tmy;
			tmy += tdy;
			nx = 0;
			ny = -sy;
			nz = 0;
		} else {
			z += sz;
			t = tmz;
			tmz += tdz;
			nx = 0;
			ny = 0;
			nz = -sz;
		}
	}
	return null;
}
// src/noise.ts
function mulberry32(a) {
	return () => {
		a |= 0;
		a = a + 0x6d2b79f5 | 0;
		let t = Math.imul(a ^ a >>> 15, 1 | a);
		t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
		return ((t ^ t >>> 14) >>> 0) / 4294967296;
	};
}
function hash2(x, z, seed) {
	let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 0x55fdc781) | 0;
	h = Math.imul(h ^ h >>> 13, 0x4bf19f61);
	h ^= h >>> 16;
	return (h >>> 0) / 4294967296;
}
function hash3(x, y, z, seed) {
	let h = Math.imul(x, 374761393) + Math.imul(y, 0x41c64e6d) + Math.imul(z, 668265263) + Math.imul(seed, 0x55fdc781) | 0;
	h = Math.imul(h ^ h >>> 13, 0x4bf19f61);
	h = Math.imul(h ^ h >>> 15, 0x85ebca77);
	h ^= h >>> 16;
	return (h >>> 0) / 4294967296;
}
const G = new Float32Array([
	1,
	1,
	0,
	-1,
	1,
	0,
	1,
	-1,
	0,
	-1,
	-1,
	0,
	1,
	0,
	1,
	-1,
	0,
	1,
	1,
	0,
	-1,
	-1,
	0,
	-1,
	0,
	1,
	1,
	0,
	-1,
	1,
	0,
	1,
	-1,
	0,
	-1,
	-1
]);
const F2 = .5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;
const F3 = 1 / 3;
const G3 = 1 / 6;
var Simplex = class {
	perm = /* @__PURE__ */ new Uint8Array(512);
	pm = /* @__PURE__ */ new Uint8Array(512);
	constructor(seed) {
		const r = mulberry32(seed);
		const p = /* @__PURE__ */ new Uint8Array(256);
		for (let i = 0; i < 256; i++) p[i] = i;
		for (let i = 255; i > 0; i--) {
			const j = Math.floor(r() * (i + 1));
			const t = p[i];
			p[i] = p[j];
			p[j] = t;
		}
		for (let i = 0; i < 512; i++) {
			this.perm[i] = p[i & 255];
			this.pm[i] = this.perm[i] % 12;
		}
	}
	noise2(xin, yin) {
		const perm = this.perm, pm = this.pm;
		const s = (xin + yin) * F2;
		const i = Math.floor(xin + s), j = Math.floor(yin + s);
		const t = (i + j) * G2;
		const x0 = xin - (i - t), y0 = yin - (j - t);
		const i1 = x0 > y0 ? 1 : 0, j1 = x0 > y0 ? 0 : 1;
		const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2;
		const x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
		const ii = i & 255, jj = j & 255;
		let n = 0;
		let t0 = .5 - x0 * x0 - y0 * y0;
		if (t0 > 0) {
			const g = pm[ii + perm[jj]] * 3;
			t0 *= t0;
			n += t0 * t0 * (G[g] * x0 + G[g + 1] * y0);
		}
		let t1 = .5 - x1 * x1 - y1 * y1;
		if (t1 > 0) {
			const g = pm[ii + i1 + perm[jj + j1]] * 3;
			t1 *= t1;
			n += t1 * t1 * (G[g] * x1 + G[g + 1] * y1);
		}
		let t2 = .5 - x2 * x2 - y2 * y2;
		if (t2 > 0) {
			const g = pm[ii + 1 + perm[jj + 1]] * 3;
			t2 *= t2;
			n += t2 * t2 * (G[g] * x2 + G[g + 1] * y2);
		}
		return 70 * n;
	}
	noise3(xin, yin, zin) {
		const perm = this.perm, pm = this.pm;
		const s = (xin + yin + zin) * F3;
		const i = Math.floor(xin + s), j = Math.floor(yin + s), k = Math.floor(zin + s);
		const t = (i + j + k) * G3;
		const x0 = xin - (i - t), y0 = yin - (j - t), z0 = zin - (k - t);
		let i1, j1, k1, i2, j2, k2;
		if (x0 >= y0) {
			if (y0 >= z0) {
				i1 = 1;
				j1 = 0;
				k1 = 0;
				i2 = 1;
				j2 = 1;
				k2 = 0;
			} else if (x0 >= z0) {
				i1 = 1;
				j1 = 0;
				k1 = 0;
				i2 = 1;
				j2 = 0;
				k2 = 1;
			} else {
				i1 = 0;
				j1 = 0;
				k1 = 1;
				i2 = 1;
				j2 = 0;
				k2 = 1;
			}
		} else if (y0 < z0) {
			i1 = 0;
			j1 = 0;
			k1 = 1;
			i2 = 0;
			j2 = 1;
			k2 = 1;
		} else if (x0 < z0) {
			i1 = 0;
			j1 = 1;
			k1 = 0;
			i2 = 0;
			j2 = 1;
			k2 = 1;
		} else {
			i1 = 0;
			j1 = 1;
			k1 = 0;
			i2 = 1;
			j2 = 1;
			k2 = 0;
		}
		const x1 = x0 - i1 + G3, y1 = y0 - j1 + G3, z1 = z0 - k1 + G3;
		const x2 = x0 - i2 + 2 * G3, y2 = y0 - j2 + 2 * G3, z2 = z0 - k2 + 2 * G3;
		const x3 = x0 - 1 + 3 * G3, y3 = y0 - 1 + 3 * G3, z3 = z0 - 1 + 3 * G3;
		const ii = i & 255, jj = j & 255, kk = k & 255;
		let n = 0;
		let t0 = .6 - x0 * x0 - y0 * y0 - z0 * z0;
		if (t0 > 0) {
			const g = pm[ii + perm[jj + perm[kk]]] * 3;
			t0 *= t0;
			n += t0 * t0 * (G[g] * x0 + G[g + 1] * y0 + G[g + 2] * z0);
		}
		let t1 = .6 - x1 * x1 - y1 * y1 - z1 * z1;
		if (t1 > 0) {
			const g = pm[ii + i1 + perm[jj + j1 + perm[kk + k1]]] * 3;
			t1 *= t1;
			n += t1 * t1 * (G[g] * x1 + G[g + 1] * y1 + G[g + 2] * z1);
		}
		let t2 = .6 - x2 * x2 - y2 * y2 - z2 * z2;
		if (t2 > 0) {
			const g = pm[ii + i2 + perm[jj + j2 + perm[kk + k2]]] * 3;
			t2 *= t2;
			n += t2 * t2 * (G[g] * x2 + G[g + 1] * y2 + G[g + 2] * z2);
		}
		let t3 = .6 - x3 * x3 - y3 * y3 - z3 * z3;
		if (t3 > 0) {
			const g = pm[ii + 1 + perm[jj + 1 + perm[kk + 1]]] * 3;
			t3 *= t3;
			n += t3 * t3 * (G[g] * x3 + G[g + 1] * y3 + G[g + 2] * z3);
		}
		return 32 * n;
	}
	fbm2(x, z, oct) {
		let sum = 0, amp = 1, f = 1, norm = 0;
		for (let o = 0; o < oct; o++) {
			sum += amp * this.noise2(x * f, z * f);
			norm += amp;
			amp *= .5;
			f *= 2;
		}
		return sum / norm;
	}
};
const smoothstep = (a, b, x) => {
	const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
	return t * t * (3 - 2 * t);
};
const Biome = {
	Ocean: 0,
	Plains: 1,
	Desert: 2,
	Mountain: 3,
	Snow: 4,
	Forest: 5
};
const cidx = (x, y, z) => (y * 16 + z) * 16 + x;
const ckey = (cx, cz) => cx + "," + cz;
var Chunk = class {
	cx;
	cz;
	data = /* @__PURE__ */ new Uint8Array(32768);
	constructor(cx, cz) {
		this.cx = cx;
		this.cz = cz;
	}
};
var World = class {
	seed;
	chunks = /* @__PURE__ */ new Map();
	edits = /* @__PURE__ */ new Map();
	dirty = /* @__PURE__ */ new Set();
	/** fuentes de luz por chunk (índices cidx) */
	emitters = /* @__PURE__ */ new Map();
	/** orientación de bloques con frente: "x,y,z" -> cara (0..5) */
	facing = /* @__PURE__ */ new Map();
	nCont;
	nDet;
	nRidge;
	nTemp;
	nForest;
	nCaveA;
	nCaveB;
	nCheese;
	constructor(seed) {
		this.seed = seed;
		this.nCont = new Simplex(seed);
		this.nDet = new Simplex(seed + 1);
		this.nRidge = new Simplex(seed + 2);
		this.nTemp = new Simplex(seed + 3);
		this.nForest = new Simplex(seed + 4);
		this.nCaveA = new Simplex(seed + 5);
		this.nCaveB = new Simplex(seed + 6);
		this.nCheese = new Simplex(seed + 7);
	}
	/** Altura del terreno y bioma de una columna (función pura de la semilla). */
	column(x, z) {
		const c = this.nCont.fbm2(x * .0022, z * .0022, 4);
		const e = this.nDet.fbm2(x * .012, z * .012, 3);
		const r = 1 - Math.abs(this.nRidge.fbm2(x * .005, z * .005, 3));
		const m = smoothstep(.02, .4, c);
		let h = 43 + c * 22 + e * 5 + m * r * r * 52;
		h = Math.floor(Math.max(3, Math.min(104, h)));
		let biome;
		if (h <= 41) biome = Biome.Ocean;
		else if (h > 84) biome = Biome.Snow;
		else if (h > 74) biome = Biome.Mountain;
		else if (this.nTemp.fbm2(x * .0018, z * .0018, 2) > .22) biome = Biome.Desert;
		else if (this.nForest.fbm2(x * .008, z * .008, 2) > .12) biome = Biome.Forest;
		else biome = Biome.Plains;
		return {
			h,
			biome
		};
	}
	/** Ruido de cuevas muestreado cada 4 bloques e interpolado (mucho más barato que por vóxel). */
	caveField(x0, z0, maxY) {
		const NY = (maxY >> 2) + 2, N = 5;
		const A = new Float32Array(25 * NY), Bn = new Float32Array(25 * NY), Cn = new Float32Array(25 * NY);
		for (let gy = 0; gy < NY; gy++) for (let gz = 0; gz < N; gz++) for (let gx = 0; gx < N; gx++) {
			const x = x0 + gx * 4, y = gy * 4, z = z0 + gz * 4, i = (gy * N + gz) * N + gx;
			A[i] = this.nCaveA.noise3(x * .04, y * .07, z * .04);
			Bn[i] = this.nCaveB.noise3(x * .04, y * .07, z * .04);
			Cn[i] = y < 40 ? this.nCheese.noise3(x * .02, y * .045, z * .02) : -1;
		}
		const lerp3 = (G, lx, y, lz) => {
			const gx = lx >> 2, gy = y >> 2, gz = lz >> 2, fx = (lx & 3) / 4, fy = (y & 3) / 4, fz = (lz & 3) / 4;
			const i = (gy * N + gz) * N + gx, dy = 25, dz = N;
			const c00 = G[i] + (G[i + 1] - G[i]) * fx, c01 = G[i + dz] + (G[i + dz + 1] - G[i + dz]) * fx;
			const c10 = G[i + dy] + (G[i + dy + 1] - G[i + dy]) * fx, c11 = G[i + dy + dz] + (G[i + dy + dz + 1] - G[i + dy + dz]) * fx;
			const c0 = c00 + (c01 - c00) * fz;
			return c0 + (c10 + (c11 - c10) * fz - c0) * fy;
		};
		return (lx, y, lz) => {
			const a = lerp3(A, lx, y, lz), b = lerp3(Bn, lx, y, lz);
			if (a * a + b * b < .011) return true;
			return y < 34 && lerp3(Cn, lx, y, lz) > .6;
		};
	}
	/** Olvida la caché del último chunk (llamar al borrar o regenerar chunks). */
	forget() {
		this.lch = void 0;
		this.lcx = this.lcz = NaN;
	}
	getChunk(cx, cz) {
		return this.chunks.get(ckey(cx, cz));
	}
	lcx = NaN;
	lcz = NaN;
	lch;
	getBlock(x, y, z) {
		if (y < 0) return B.BEDROCK;
		if (y >= 128) return B.AIR;
		x = Math.floor(x);
		y = Math.floor(y);
		z = Math.floor(z);
		const cx = x >> 4, cz = z >> 4;
		let ch = this.lch;
		if (cx !== this.lcx || cz !== this.lcz || !ch) {
			ch = this.chunks.get(ckey(cx, cz));
			if (ch) {
				this.lcx = cx;
				this.lcz = cz;
				this.lch = ch;
			}
		}
		return ch ? ch.data[cidx(x & 15, y, z & 15)] : B.AIR;
	}
	setBlock(x, y, z, id) {
		x = Math.floor(x);
		y = Math.floor(y);
		z = Math.floor(z);
		if (y < 0 || y >= 128) return false;
		const cx = x >> 4, cz = z >> 4, k = ckey(cx, cz);
		const ch = this.chunks.get(k);
		if (!ch) return false;
		const lx = x & 15, lz = z & 15, i = cidx(lx, y, lz);
		const old = ch.data[i];
		if (old === id) return false;
		ch.data[i] = id;
		let e = this.edits.get(k);
		if (!e) {
			e = /* @__PURE__ */ new Map();
			this.edits.set(k, e);
		}
		e.set(i, id);
		if (EMIT[old] || EMIT[id]) {
			let s = this.emitters.get(k);
			if (!s) {
				s = /* @__PURE__ */ new Set();
				this.emitters.set(k, s);
			}
			if (EMIT[id]) s.add(i);
			else s.delete(i);
		}
		this.dirty.add(k);
		const lit = EMIT[old] || EMIT[id] || this.lightSources(cx, cz).length > 0;
		for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
			if (!dx && !dz) continue;
			const ex = dx < 0 ? lx + 1 : dx > 0 ? 16 - lx : 0, ez = dz < 0 ? lz + 1 : dz > 0 ? 16 - lz : 0;
			if ((dx === 0 || ex === 1) && (dz === 0 || ez === 1) || lit && Math.max(ex, ez) <= 15) this.dirty.add(ckey(cx + dx, cz + dz));
		}
		return true;
	}
	/** Fuentes de luz en el chunk y sus 8 vecinos: [x, y, z, nivel, ...] en coordenadas de mundo. */
	lightSources(cx, cz) {
		const out = [];
		for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
			const s = this.emitters.get(ckey(cx + dx, cz + dz));
			const ch = this.chunks.get(ckey(cx + dx, cz + dz));
			if (!s || !ch) continue;
			for (const i of s) {
				const id = ch.data[i];
				if (!EMIT[id]) continue;
				out.push((cx + dx) * 16 + (i & 15), i >> 8, (cz + dz) * 16 + (i >> 4 & 15), EMIT[id]);
			}
		}
		return out;
	}
	/** Luz de bloque aproximada (0..15) para entidades: distancia Manhattan a la antorcha más cercana. */
	blockLightAt(x, y, z) {
		const s = this.lightSources(Math.floor(x) >> 4, Math.floor(z) >> 4);
		let best = 0;
		for (let i = 0; i < s.length; i += 4) {
			const d = Math.abs(s[i] + .5 - x) + Math.abs(s[i + 1] + .5 - y) + Math.abs(s[i + 2] + .5 - z);
			best = Math.max(best, s[i + 3] - d);
		}
		return Math.max(0, Math.min(15, best));
	}
	exportEdits() {
		const out = {};
		for (const [k, m] of this.edits) {
			const a = [];
			for (const [i, id] of m) a.push(i, id);
			if (a.length) out[k] = a;
		}
		return out;
	}
	importEdits(o) {
		if (!o) return;
		for (const k in o) {
			const m = /* @__PURE__ */ new Map();
			const a = o[k];
			for (let i = 0; i + 1 < a.length; i += 2) m.set(a[i], a[i + 1]);
			this.edits.set(k, m);
		}
	}
	generate(cx, cz) {
		const ch = new Chunk(cx, cz);
		const d = ch.data, x0 = cx * 16, z0 = cz * 16, seed = this.seed;
		const hs = /* @__PURE__ */ new Int16Array(256), bs = /* @__PURE__ */ new Uint8Array(256);
		let maxH = 0;
		for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
			const c = this.column(x0 + lx, z0 + lz);
			hs[lz * 16 + lx] = c.h;
			bs[lz * 16 + lx] = c.biome;
			if (c.h > maxH) maxH = c.h;
		}
		const isCave = this.caveField(x0, z0, maxH + 1);
		for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
			const wx = x0 + lx, wz = z0 + lz;
			const h = hs[lz * 16 + lx], biome = bs[lz * 16 + lx];
			let top = B.GRASS, sub = B.DIRT;
			if (biome === Biome.Ocean) {
				top = sub = h < 35 ? hash2(wx >> 2, wz >> 2, seed) < .4 ? B.GRAVEL : B.DIRT : B.SAND;
				if (h < 39 && hash2(wx >> 2, wz >> 2, seed + 21) < .18) top = B.CLAY;
			} else if (biome === Biome.Desert) top = sub = B.SAND;
			else if (biome === Biome.Mountain) {
				top = sub = B.STONE;
				if (hash2(wx, wz, seed + 9) < .35) top = B.GRASS;
			} else if (biome === Biome.Snow) {
				top = B.SNOW;
				sub = B.STONE;
			}
			const depth = biome === Biome.Desert ? 5 : 3;
			for (let y = 0; y <= Math.max(h, 40); y++) {
				let id;
				if (y === 0 || y <= 3 && hash3(wx, y, wz, seed) < .45 - y * .1) id = B.BEDROCK;
				else if (y < h - depth) id = B.STONE;
				else if (y < h) id = sub;
				else if (y === h) id = top;
				else id = B.WATER;
				d[cidx(lx, y, lz)] = id;
			}
			for (let y = 1; y < h; y++) {
				const i = cidx(lx, y, lz);
				if (d[i] === B.STONE) {
					const r = hash3(wx >> 1, y >> 1, wz >> 1, seed + 11);
					if (hash3(wx, y, wz, seed + 12) < .55) {
						if (r < .006 && y < 16) d[i] = B.DIAMOND;
						else if (r < .014 && y < 32) d[i] = B.GOLD;
						else if (r < .04 && y < 64) d[i] = B.IRON;
						else if (r < .08) d[i] = B.COAL;
					}
				}
				if (d[i] !== B.BEDROCK && y > 3 && !(biome === Biome.Ocean && y > h - 5) && y <= h && isCave(lx, y, lz)) {
					if (y === h || y >= 38 && biome === Biome.Ocean) continue;
					d[i] = B.AIR;
				}
			}
			if (isCave(lx, h, lz) && biome !== Biome.Ocean && h > 41) d[cidx(lx, h, lz)] = B.AIR;
		}
		const inside = (x, z) => x >= x0 && x < x0 + 16 && z >= z0 && z < z0 + 16;
		const put = (x, y, z, id, replace = false) => {
			if (y < 0 || y >= 128 || !inside(x, z)) return;
			const i = cidx(x - x0, y, z - z0);
			if (replace || d[i] === B.AIR) d[i] = id;
		};
		for (let wz = z0 - 2; wz < z0 + 16 + 2; wz++) for (let wx = x0 - 2; wx < x0 + 16 + 2; wx++) {
			const r = hash2(wx, wz, seed + 7);
			if (r > .05) continue;
			const { h, biome } = inside(wx, wz) ? {
				h: hs[(wz - z0) * 16 + wx - x0],
				biome: bs[(wz - z0) * 16 + wx - x0]
			} : this.column(wx, wz);
			if (inside(wx, wz) && d[cidx(wx - x0, h, wz - z0)] === B.AIR) continue;
			if (biome === Biome.Plains && r < .005 || biome === Biome.Forest && r < .045 || biome === Biome.Mountain && r < .004 && h < 80) {
				const top = h + (4 + Math.floor(hash2(wx, wz, seed + 8) * 3));
				for (let ly = top - 2; ly <= top + 1; ly++) {
					const rad = ly <= top - 1 ? 2 : 1;
					for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
						if (rad === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2 && hash3(wx + dx, ly, wz + dz, seed) < .6) continue;
						if (ly === top + 1 && Math.abs(dx) + Math.abs(dz) === 2) continue;
						put(wx + dx, ly, wz + dz, B.LEAVES);
					}
				}
				for (let y = h + 1; y <= top; y++) put(wx, y, wz, B.LOG, true);
				put(wx, h, wz, B.DIRT, true);
			} else if (biome === Biome.Desert && r < .004 && inside(wx, wz)) {
				const ht = 1 + Math.floor(hash2(wx, wz, seed + 8) * 3);
				for (let y = h + 1; y <= h + ht; y++) put(wx, y, wz, B.CACTUS);
			}
		}
		for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
			const h = hs[lz * 16 + lx];
			if (h + 1 >= 128 || d[cidx(lx, h, lz)] !== B.GRASS || d[cidx(lx, h + 1, lz)] !== B.AIR) continue;
			const r = hash2(x0 + lx, z0 + lz, seed + 13);
			const id = r < .1 ? B.TALLGRASS : r < .108 ? B.ROSE : r < .118 ? B.DANDELION : 0;
			if (id) d[cidx(lx, h + 1, lz)] = id;
		}
		const e = this.edits.get(ckey(cx, cz));
		this.emitters.delete(ckey(cx, cz));
		if (e) for (const [i, id] of e) {
			d[i] = id;
			if (EMIT[id]) {
				let s = this.emitters.get(ckey(cx, cz));
				if (!s) {
					s = /* @__PURE__ */ new Set();
					this.emitters.set(ckey(cx, cz), s);
				}
				s.add(i);
			}
		}
		this.chunks.set(ckey(cx, cz), ch);
		this.forget();
		return ch;
	}
	/** Superficie (primer bloque sólido de arriba abajo) en un chunk ya generado. */
	surface(x, z) {
		for (let y = 127; y > 0; y--) {
			const id = this.getBlock(x, y, z);
			if (id && KIND[id] !== Kind.Cross) return y;
		}
		return 0;
	}
};
const CAT = (/* @__PURE__ */ new Uint8Array(256)).fill(7);
CAT[B.AIR] = 0;
for (const id of [
	B.TALLGRASS,
	B.ROSE,
	B.DANDELION,
	B.TORCH
]) CAT[id] = 0;
for (const id of [
	B.GRASS,
	B.DIRT,
	B.SAND,
	B.GRAVEL,
	B.SNOW,
	B.CLAY
]) CAT[id] = 1;
for (const id of [
	B.STONE,
	B.COBBLE,
	B.COAL,
	B.IRON,
	B.GOLD,
	B.DIAMOND
]) CAT[id] = 2;
CAT[B.LOG] = 3;
CAT[B.LEAVES] = 4;
CAT[B.WATER] = 5;
CAT[B.CRAFTING_TABLE] = 6;
const ITEMS = [
	B.LOG,
	B.PLANKS,
	I.STICK,
	B.CRAFTING_TABLE,
	I.WOOD_PICK,
	B.COBBLE,
	I.STONE_PICK
];
const NA = 23;
const ITEMS2 = [
	B.IRON,
	I.IRON_INGOT,
	B.FURNACE,
	I.IRON_PICK,
	I.COAL
];
const NX = 11 + ITEMS.length + 1 + 2 + 8 + 18 + 1 + ITEMS2.length + 4 + 2 + 8 + 5;
const YAW_STEP = Math.PI / 6;
const PITCH_STEP = Math.PI / 6;
const STEP_DT = .15;
var AgentBody = class AgentBody {
	world;
	player;
	inv;
	hooks;
	mining = null;
	target = null;
	compass = [
		/* @__PURE__ */ new Float32Array(4),
		/* @__PURE__ */ new Float32Array(4),
		/* @__PURE__ */ new Float32Array(4),
		/* @__PURE__ */ new Float32Array(4)
	];
	furnaces = [];
	fobj = null;
	scanT = 0;
	constructor(world, player, inv, hooks) {
		this.world = world;
		this.player = player;
		this.inv = inv;
		this.hooks = hooks;
	}
	bestTool(block) {
		if (block === B.STONE || block === B.COBBLE || block === B.COAL || block === B.IRON || block === B.FURNACE) {
			if (this.inv.count(I.IRON_PICK)) return I.IRON_PICK;
			if (this.inv.count(I.STONE_PICK)) return I.STONE_PICK;
			if (this.inv.count(I.WOOD_PICK)) return I.WOOD_PICK;
		}
		return 0;
	}
	near = false;
	/** mesas que ha puesto el agente (para no rastrear el mundo entero) */
	tables = [];
	/** ¿Hay una mesa a 6 bloques o menos? (un poco más que el alcance del jugador, 4,5) */
	tableNear() {
		const p = this.player.p, w = this.world;
		for (let dy = -1; dy <= 2; dy++) for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) if (w.getBlock(p[0] + dx, p[1] + dy, p[2] + dz) === B.CRAFTING_TABLE) return true;
		this.tables = this.tables.filter((t) => w.getBlock(t[0], t[1], t[2]) === B.CRAFTING_TABLE);
		for (const t of this.tables) {
			const dx = t[0] + .5 - p[0], dy = t[1] + .5 - (p[1] + .9), dz = t[2] + .5 - p[2];
			if (dx * dx + dy * dy + dz * dz <= 36) return true;
		}
		return false;
	}
	/** Recetas en forma de rejilla: se comprueban con el mismo buscador de recetas del juego. */
	static craftOK(grid, w, out) {
		const r = matchRecipe(grid, w);
		return !!r && r.out[0] === out;
	}
	canAct(a) {
		const c = (id) => this.inv.count(id);
		switch (a) {
			case 11: return c(B.LOG) >= 1;
			case 12: return c(B.PLANKS) >= 2;
			case 13: return c(B.PLANKS) >= 4;
			case 14: return c(B.CRAFTING_TABLE) >= 1 && !!this.target;
			case 15: return c(B.PLANKS) >= 3 && c(I.STICK) >= 2 && this.near;
			case 16: return c(B.COBBLE) >= 3 && c(I.STICK) >= 2 && this.near;
			case 17: {
				const p = this.player.p;
				return this.pillarBlock() > 0 && this.player.onGround && !this.player.inWater && !SOLID[this.world.getBlock(p[0], p[1] + 2.2, p[2])];
			}
			case 18: return c(B.COBBLE) >= 8 && this.near;
			case 19: return c(B.FURNACE) >= 1 && !!this.target;
			case 20: {
				const f = this.fobj;
				return !!f && c(B.IRON) >= 1 && this.ironTotal() >= 3 && (!f.input || f.input.id === B.IRON) && this.fuelFor(f, c(B.IRON)) !== null;
			}
			case 21: return !!this.fobj?.output;
			case 22: return c(I.IRON_INGOT) >= 3 && c(I.STICK) >= 2 && this.near;
			default: return true;
		}
	}
	/** Hierro reunido: menas y lingotes encima más lo que hay en sus hornos. */
	ironTotal() {
		let n = this.inv.count(B.IRON) + this.inv.count(I.IRON_INGOT);
		for (const t of this.furnaces) {
			const f = this.hooks.furnace(t[0], t[1], t[2]);
			if (f) n += (f.input?.id === B.IRON ? f.input.n : 0) + (f.output?.id === I.IRON_INGOT ? f.output.n : 0);
		}
		return n;
	}
	/** Combustible necesario para fundir n más: [id, unidades] o null si no hay bastante. */
	fuelFor(f, n) {
		const queued = (f.input?.n ?? 0) + n;
		const have = f.burn + (f.fuel ? (FUEL[f.fuel.id] ?? 0) * f.fuel.n : 0);
		const need = queued * 8 - have;
		if (need <= 0) return [0, 0];
		for (const id of [
			I.COAL,
			B.LOG,
			B.PLANKS
		]) {
			if (f.fuel && f.fuel.id !== id) continue;
			const units = Math.ceil(need / FUEL[id]);
			if (this.inv.count(id) >= units) return [id, units];
		}
		return null;
	}
	furnaceNear() {
		const p = this.player.p, w = this.world;
		this.furnaces = this.furnaces.filter((t) => w.getBlock(t[0], t[1], t[2]) === B.FURNACE);
		this.fobj = null;
		for (const t of this.furnaces) {
			const dx = t[0] + .5 - p[0], dy = t[1] + .5 - (p[1] + .9), dz = t[2] + .5 - p[2];
			if (dx * dx + dy * dy + dz * dz <= 36) {
				this.fobj = this.hooks.furnace(t[0], t[1], t[2]);
				if (this.fobj) return;
			}
		}
	}
	loadFurnace() {
		const f = this.fobj, n = this.inv.count(B.IRON);
		if (!f || n < 1 || f.input && f.input.id !== B.IRON) return;
		const fuel = this.fuelFor(f, n);
		if (!fuel) return;
		this.inv.remove(B.IRON, n);
		if (f.input) f.input.n += n;
		else f.input = mk(B.IRON, n);
		if (fuel[1] > 0) {
			this.inv.remove(fuel[0], fuel[1]);
			if (f.fuel) f.fuel.n += fuel[1];
			else f.fuel = mk(fuel[0], fuel[1]);
		}
	}
	takeFurnace() {
		const f = this.fobj;
		if (!f?.output) return;
		this.inv.add(f.output.id, f.output.n);
		f.output = null;
	}
	/** Bloque que usaría para subir: tierra primero; roca solo si sobra (la necesita para el pico). */
	pillarBlock() {
		for (const id of [
			B.DIRT,
			B.SAND,
			B.GRAVEL
		]) if (this.inv.count(id) > 0) return id;
		if (this.inv.count(B.COBBLE) > (this.inv.count(I.STONE_PICK) ? 0 : 3)) return B.COBBLE;
		return 0;
	}
	/** Salta y pone un bloque donde tenía los pies (para salir de un pozo). */
	pillar() {
		const pl = this.player, p = pl.p, id = this.pillarBlock();
		const fx = Math.floor(p[0]), fy = Math.floor(p[1] + .01), fz = Math.floor(p[2]);
		pl.v[0] = pl.v[2] = 0;
		pl.v[1] = JUMP_V;
		pl.jumps++;
		const still = {
			f: 0,
			r: 0,
			jump: false,
			down: false,
			sprint: false
		};
		for (let i = 0; i < 24 && p[1] < fy + 1; i++) pl.update(.0125, still, this.world);
		const cur = this.world.getBlock(fx, fy, fz);
		if (p[1] >= fy + 1 - .001 && !SOLID[cur] && !pl.overlaps(fx, fy, fz)) {
			if (this.hooks.placeBlock(fx, fy, fz, id)) this.inv.remove(id, 1);
		}
	}
	craft(a) {
		const P = B.PLANKS, S = I.STICK, C = B.COBBLE, inv = this.inv;
		const run = (grid, w, out, n, cost) => {
			if (!AgentBody.craftOK(grid, w, out)) return;
			for (const [id, k] of cost) inv.remove(id, k);
			inv.add(out, n);
		};
		if (a === 11) run([
			B.LOG,
			0,
			0,
			0
		], 2, P, 4, [[B.LOG, 1]]);
		if (a === 12) run([
			P,
			0,
			P,
			0
		], 2, S, 4, [[P, 2]]);
		if (a === 13) run([
			P,
			P,
			P,
			P
		], 2, B.CRAFTING_TABLE, 1, [[P, 4]]);
		if (a === 15) run([
			P,
			P,
			P,
			0,
			S,
			0,
			0,
			S,
			0
		], 3, I.WOOD_PICK, 1, [[P, 3], [S, 2]]);
		if (a === 16) run([
			C,
			C,
			C,
			0,
			S,
			0,
			0,
			S,
			0
		], 3, I.STONE_PICK, 1, [[C, 3], [S, 2]]);
		if (a === 18) run([
			C,
			C,
			C,
			C,
			0,
			C,
			C,
			C,
			C
		], 3, B.FURNACE, 1, [[C, 8]]);
		const N = I.IRON_INGOT;
		if (a === 22) run([
			N,
			N,
			N,
			0,
			S,
			0,
			0,
			S,
			0
		], 3, I.IRON_PICK, 1, [[N, 3], [S, 2]]);
	}
	/** Aplica una acción durante STEP_DT segundos. */
	act(a) {
		const pl = this.player;
		if (!this.canAct(a)) a = 0;
		const inp = {
			f: 0,
			r: 0,
			jump: false,
			down: false,
			sprint: false
		};
		if (a === 1) inp.f = 1;
		else if (a === 2) inp.f = -1;
		else if (a === 3) inp.r = -1;
		else if (a === 4) inp.r = 1;
		else if (a === 5) pl.yaw += YAW_STEP;
		else if (a === 6) pl.yaw -= YAW_STEP;
		else if (a === 7) pl.pitch = Math.min(PITCH_STEP * 2, pl.pitch + PITCH_STEP);
		else if (a === 8) pl.pitch = Math.max(-PITCH_STEP * 3, pl.pitch - PITCH_STEP);
		else if (a === 9) {
			inp.f = 1;
			inp.jump = true;
		}
		pl.yaw = (pl.yaw % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
		if (a === 17) this.pillar();
		else for (let i = 0; i < 3; i++) pl.update(STEP_DT / 3, inp, this.world);
		pl.landed = 0;
		this.updateTarget();
		if (a === 10) this.mine();
		else if (a >= 11 && a <= 16 && a !== 14 || a === 18 || a === 22) this.craft(a);
		else if (a === 14) this.placeTable(B.CRAFTING_TABLE);
		else if (a === 19) this.placeTable(B.FURNACE);
		else if (a === 20) this.loadFurnace();
		else if (a === 21) this.takeFurnace();
	}
	updateTarget() {
		const pl = this.player, cp = Math.cos(pl.pitch);
		const dir = [
			-Math.sin(pl.yaw) * cp,
			Math.sin(pl.pitch),
			-Math.cos(pl.yaw) * cp
		];
		this.target = raycast(this.world, [
			pl.p[0],
			pl.p[1] + EYE,
			pl.p[2]
		], dir, 4.5, (id) => id !== B.WATER);
		const t = this.target, m = this.mining;
		this.near = this.tableNear();
		this.furnaceNear();
		if (m && (!t || t.x !== m.x || t.y !== m.y || t.z !== m.z)) this.mining = null;
	}
	mine() {
		const t = this.target;
		if (!t) return;
		const bt = breakTime(t.id, this.bestTool(t.id));
		if (bt === 1e400) return;
		if (!this.mining) this.mining = {
			x: t.x,
			y: t.y,
			z: t.z,
			prog: 0
		};
		this.mining.prog += bt === 0 ? 1 : STEP_DT / bt;
		if (this.mining.prog < 1) return;
		const held = this.bestTool(t.id);
		for (const [id, n] of harvestDrops(t.id, held)) this.inv.add(id, n);
		if (held && itemDef(held).durability) {}
		this.hooks.breakBlock(t.x, t.y, t.z);
		this.mining = null;
		this.updateTarget();
	}
	placeTable(id) {
		const t = this.target;
		if (!t) return;
		const x = t.x + t.nx, y = t.y + t.ny, z = t.z + t.nz;
		const cur = this.world.getBlock(x, y, z);
		if (SOLID[cur] || cur === B.WATER || this.player.overlaps(x, y, z)) return;
		if (this.hooks.placeBlock(x, y, z, id)) {
			this.inv.remove(id, 1);
			(id === B.FURNACE ? this.furnaces : this.tables).push([
				x,
				y,
				z
			]);
		}
		this.updateTarget();
	}
	/** Mesa más cercana: las que puso el agente (sin límite de profundidad) o, si no, buscando alrededor. */
	nearestTable() {
		const p = this.player.p, w = this.world;
		let best = null, bd = 1e400;
		for (const t of this.tables) {
			if (w.getBlock(t[0], t[1], t[2]) !== B.CRAFTING_TABLE) continue;
			const d = (t[0] + .5 - p[0]) ** 2 + (t[1] + .5 - p[1]) ** 2 + (t[2] + .5 - p[2]) ** 2;
			if (d < bd) {
				bd = d;
				best = [
					t[0] + .5,
					t[1] + .5,
					t[2] + .5
				];
			}
		}
		return best ?? this.nearest([B.CRAFTING_TABLE], 20, 12);
	}
	/** Busca el bloque más cercano de unos tipos (para las "brújulas" de árbol y piedra). */
	nearest(ids, R, ry) {
		const p = this.player.p, w = this.world;
		const px = Math.floor(p[0]), py = Math.floor(p[1]), pz = Math.floor(p[2]);
		const want = /* @__PURE__ */ new Uint8Array(256);
		for (const id of ids) want[id] = 1;
		let best = null, bd = 1e400;
		const y0 = Math.max(0, py - ry), y1 = Math.min(127, py + ry);
		for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
			const h2 = dx * dx + dz * dz;
			if (h2 >= bd) continue;
			const x = px + dx, z = pz + dz;
			const ch = w.getChunk(x >> 4, z >> 4);
			if (!ch) continue;
			const d = ch.data, base = cidx(x & 15, 0, z & 15), stride = 256;
			for (let y = y0; y <= y1; y++) {
				if (!want[d[base + y * stride]]) continue;
				const dd = h2 + (y - py) * (y - py) * 2;
				if (dd < bd) {
					bd = dd;
					best = [
						x + .5,
						y + .5,
						z + .5
					];
				}
			}
		}
		return best;
	}
	scan(force = false) {
		if (!force && --this.scanT > 0) return;
		this.scanT = 4;
		const p = this.player.p;
		const write = (out, q) => {
			if (!q) {
				out.fill(0);
				return;
			}
			const dx = q[0] - p[0], dy = q[1] - (p[1] + 1), dz = q[2] - p[2];
			const sy = Math.sin(this.player.yaw), cy = Math.cos(this.player.yaw);
			const fwd = -sy * dx - cy * dz, right = cy * dx - sy * dz, d = Math.hypot(dx, dy, dz) || 1;
			out[0] = fwd / d;
			out[1] = right / d;
			out[2] = Math.max(-1, Math.min(1, dy / 8));
			out[3] = Math.min(1, d / 24);
		};
		write(this.compass[0], this.nearest([B.LOG], 20, 6));
		const back = this.inv.count(B.COBBLE) >= 3 && (this.inv.count(I.WOOD_PICK) > 0 || this.inv.count(I.STONE_PICK) > 0);
		const stoneQ = () => this.nearest([B.STONE, B.COBBLE], 10, 8);
		const c = (id) => this.inv.count(id);
		if (!c(I.STONE_PICK) && !c(I.IRON_PICK)) {
			write(this.compass[1], back ? this.nearestTable() : stoneQ());
			write(this.compass[2], null);
		} else {
			const furnaceExists = c(B.FURNACE) > 0 || this.furnaces.length > 0;
			write(this.compass[1], !furnaceExists && c(B.COBBLE) < 8 ? stoneQ() : this.nearestTable());
			write(this.compass[2], this.ironTotal() < 3 ? this.nearest([B.IRON], 28, 24) : null);
		}
		let fq = null, fd = 1e400;
		for (const t of this.furnaces) {
			const d = (t[0] - p[0]) ** 2 + (t[1] - p[1]) ** 2 + (t[2] - p[2]) ** 2;
			if (d < fd) {
				fd = d;
				fq = [
					t[0] + .5,
					t[1] + .5,
					t[2] + .5
				];
			}
		}
		write(this.compass[3], fq);
	}
	/** Rellena la observación: rejilla (categorías) y extras. */
	observe(grid, x, timeFrac) {
		const pl = this.player, w = this.world, p = pl.p;
		const yaw = Math.round(pl.yaw / YAW_STEP) * YAW_STEP;
		const sy = Math.sin(yaw), cy = Math.cos(yaw);
		let i = 0;
		for (let dy = -2; dy <= 3; dy++) for (let f = -4; f <= 4; f++) for (let r = -4; r <= 4; r++) {
			const wx = p[0] - sy * f + cy * r, wz = p[2] - cy * f - sy * r;
			grid[i++] = CAT[w.getBlock(wx, p[1] + .01 + dy, wz)];
		}
		this.scan();
		let k = 0;
		x[k++] = pl.pitch / (Math.PI / 2);
		const t = this.target;
		for (let c = 0; c < 8; c++) x[k++] = t ? CAT[t.id] === c ? 1 : 0 : c === 0 ? 1 : 0;
		x[k++] = t ? t.t / 4.5 : 1;
		x[k++] = this.mining ? this.mining.prog : 0;
		for (const id of ITEMS) x[k++] = Math.min(this.inv.count(id), 8) / 4;
		x[k++] = this.near ? 1 : 0;
		x[k++] = pl.onGround ? 1 : 0;
		x[k++] = pl.inWater ? 1 : 0;
		for (let ci = 0; ci < 2; ci++) for (let j = 0; j < 4; j++) x[k++] = this.compass[ci][j];
		for (let a = 0; a < 18; a++) x[k++] = this.canAct(a) ? 1 : 0;
		x[k++] = timeFrac;
		for (const id of ITEMS2) x[k++] = Math.min(this.inv.count(id), 8) / 4;
		const f = this.fobj;
		x[k++] = f ? 1 : 0;
		x[k++] = f?.input ? Math.min(f.input.n, 6) / 3 : 0;
		x[k++] = f?.output ? Math.min(f.output.n, 6) / 3 : 0;
		x[k++] = f?.lit ? 1 : 0;
		x[k++] = t?.id === B.IRON ? 1 : 0;
		x[k++] = t?.id === B.FURNACE ? 1 : 0;
		for (let ci = 2; ci < 4; ci++) for (let j = 0; j < 4; j++) x[k++] = this.compass[ci][j];
		for (let a = 18; a < NA; a++) x[k++] = this.canAct(a) ? 1 : 0;
		if (k !== NX) throw new Error(`NX ${k} != ${NX}`);
	}
};
/** Etapas del objetivo (para recompensas y para mostrar el progreso). */
const STAGES = [
	"tronco",
	"tablones",
	"palos",
	"mesa",
	"mesa puesta",
	"pico de madera",
	"roca",
	"pico de piedra",
	"horno",
	"horno puesto",
	"mena de hierro",
	"lingote de hierro",
	"pico de hierro"
];
// src/rl/env.ts
var MapInv = class {
	m = /* @__PURE__ */ new Map();
	count(id) {
		return this.m.get(id) ?? 0;
	}
	add(id, n) {
		this.m.set(id, this.count(id) + n);
	}
	remove(id, n) {
		this.m.set(id, Math.max(0, this.count(id) - n));
	}
};
const MAX_STEPS = 3e3;
const GOAL = STAGES.length - 1;
var Env = class {
	rnd;
	world;
	player;
	inv;
	body;
	furnaces = /* @__PURE__ */ new Map();
	t = 0;
	stage = 0;
	logs = 0;
	cobble = 0;
	iron = 0;
	ingots = 0;
	ret = 0;
	phi = 0;
	prog = /* @__PURE__ */ new Map();
	lastPhase = 0;
	dug = 0;
	constructor(rnd = Math.random) {
		this.rnd = rnd;
	}
	ensureChunks(r = 2) {
		const cx = Math.floor(this.player.p[0] / 16), cz = Math.floor(this.player.p[2] / 16);
		for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (!this.world.chunks.has(ckey(cx + dx, cz + dz))) this.world.generate(cx + dx, cz + dz);
	}
	reset() {
		for (let tries = 0;; tries++) {
			this.world = new World(Math.floor(this.rnd() * 2 ** 31));
			this.furnaces = /* @__PURE__ */ new Map();
			const wantForest = this.rnd() < .75;
			let sx = 0, sz = 0, found = false;
			for (let k = 0; k < 300 && !found; k++) {
				sx = Math.floor((this.rnd() - .5) * 6e3);
				sz = Math.floor((this.rnd() - .5) * 6e3);
				const c = this.world.column(sx, sz);
				found = c.h > 41 && c.h < 72 && (c.biome === Biome.Forest || !wantForest && c.biome === Biome.Plains);
			}
			if (!found && tries < 50) continue;
			this.player = new Player();
			this.player.p = [
				sx + .5,
				100,
				sz + .5
			];
			this.ensureChunks();
			const top = this.world.surface(sx, sz), id = this.world.getBlock(sx, top, sz);
			if ((id === B.LEAVES || id === B.LOG || id === B.WATER) && tries < 50) continue;
			this.player.p[1] = top + 1.01;
			this.player.yaw = Math.floor(this.rnd() * 12) * (Math.PI / 6);
			this.player.pitch = 0;
			this.inv = new MapInv();
			const fur = this.furnaces;
			this.body = new AgentBody(this.world, this.player, this.inv, {
				breakBlock: (x, y, z) => {
					this.world.setBlock(x, y, z, B.AIR);
					fur.delete(`${x},${y},${z}`);
				},
				placeBlock: (x, y, z, bid) => {
					const ok = this.world.setBlock(x, y, z, bid);
					if (ok && bid === B.FURNACE) fur.set(`${x},${y},${z}`, new Furnace());
					return ok;
				},
				furnace: (x, y, z) => fur.get(`${x},${y},${z}`) ?? null
			});
			this.body.scan(true);
			if (this.body.compass[0][3] === 0 && tries < 20) continue;
			break;
		}
		this.t = 0;
		this.stage = 0;
		this.logs = 0;
		this.cobble = 0;
		this.iron = 0;
		this.ingots = 0;
		this.ret = 0;
		this.prog.clear();
		this.dug = 0;
		this.body.updateTarget();
		[this.lastPhase, this.phi] = this.potential();
	}
	/** Fase del objetivo y potencial para guiar hacia el siguiente sitio (árbol, piedra, mesa, hierro, horno). */
	potential() {
		const c = (id) => this.inv.count(id), cp = this.body.compass;
		const pot = (q, k) => q[3] === 0 ? 0 : -q[3] * 24 * k;
		if (!c(I.WOOD_PICK) && !c(I.STONE_PICK) && !c(I.IRON_PICK)) return this.logs < 3 ? [0, pot(cp[0], .03)] : [1, 0];
		if (!c(I.STONE_PICK) && !c(I.IRON_PICK)) return [c(B.COBBLE) >= 3 ? 3 : 2, pot(cp[1], .1)];
		if (!(c(B.FURNACE) > 0 || this.body.furnaces.length > 0)) return [c(B.COBBLE) >= 8 ? 5 : 4, pot(cp[1], .05)];
		if (this.body.ironTotal() < 3) return [6, pot(cp[2], .1)];
		if (c(I.IRON_INGOT) < 3) return [7, pot(cp[3], .2)];
		return [8, pot(cp[1], .25)];
	}
	step(a) {
		const inv = this.inv, c = (id) => inv.count(id);
		const before = {
			log: c(B.LOG),
			cob: c(B.COBBLE),
			iron: c(B.IRON),
			ing: c(I.IRON_INGOT)
		};
		this.body.act(a);
		for (const f of this.furnaces.values()) f.tick(STEP_DT);
		this.ensureChunks();
		this.t++;
		let r = 0;
		const m = this.body.mining, tg = this.body.target;
		if (a === 10 && m && tg) {
			const hasPick = c(I.WOOD_PICK) + c(I.STONE_PICK) + c(I.IRON_PICK) > 0;
			const stonePick = c(I.STONE_PICK) + c(I.IRON_PICK) > 0;
			const soft = tg.id === B.DIRT || tg.id === B.GRASS || tg.id === B.SAND || tg.id === B.GRAVEL;
			const digDown = soft && this.dug < 6 && hasPick && this.cobble < 3 && tg.y < this.player.p[1] - .01 && this.body.compass[1][2] < 0;
			if (tg.id === B.LOG ? this.logs < 5 : tg.id === B.STONE || tg.id === B.COBBLE ? hasPick && this.cobble < 11 : tg.id === B.IRON ? stonePick && this.iron < 3 : digDown) {
				const k = `${m.x},${m.y},${m.z}`, prev = this.prog.get(k) ?? 0;
				if (m.prog > prev) {
					r += (tg.id === B.IRON ? .6 : .3) * (Math.min(1, m.prog) - prev);
					this.prog.set(k, Math.min(1, m.prog));
					if (soft && !prev) this.dug++;
				}
			}
		}
		const gotLog = c(B.LOG) - before.log, gotCob = c(B.COBBLE) - before.cob, gotIron = c(B.IRON) - before.iron, gotIng = c(I.IRON_INGOT) - before.ing;
		for (let i = 0; i < gotLog; i++) {
			const n = this.logs + i;
			r += n < 3 ? 1 : n < 5 ? .5 : 0;
		}
		for (let i = 0; i < gotCob; i++) {
			const n = this.cobble + i;
			r += n < 3 ? 1 : n < 11 ? .3 : 0;
		}
		for (let i = 0; i < gotIron; i++) if (this.iron + i < 3) r += 2;
		for (let i = 0; i < gotIng; i++) if (this.ingots + i < 3) r += 1.5;
		if (gotLog > 0) this.logs += gotLog;
		if (gotCob > 0) this.cobble += gotCob;
		if (gotIron > 0) this.iron += gotIron;
		if (gotIng > 0) this.ingots += gotIng;
		const ach = (s, cond, rew) => {
			if (cond && !(this.stage & 1 << s)) {
				this.stage |= 1 << s;
				r += rew;
			}
		};
		ach(0, this.logs > 0, 0);
		ach(1, c(B.PLANKS) > 0, .5);
		ach(2, c(I.STICK) > 0, .5);
		ach(3, c(B.CRAFTING_TABLE) > 0 || (this.stage & 16) > 0, 1);
		ach(4, a === 14 && c(B.CRAFTING_TABLE) === 0 && this.body.tableNear(), 1);
		ach(5, c(I.WOOD_PICK) > 0, 2);
		ach(6, this.cobble > 0, 0);
		ach(7, c(I.STONE_PICK) > 0, 5);
		ach(8, c(B.FURNACE) > 0 || this.body.furnaces.length > 0, 2);
		ach(9, this.body.furnaces.length > 0, 1);
		ach(10, this.iron > 0, 0);
		ach(11, this.ingots > 0, 0);
		ach(12, c(I.IRON_PICK) > 0, 10 + 5 * (1 - this.t / MAX_STEPS));
		if (a === 20 && !(this.stage & 8192)) {
			this.stage |= 8192;
			r += 1;
		}
		const [ph0] = this.potential();
		if (ph0 !== this.lastPhase) this.body.scan(true);
		const [ph, phi] = this.potential();
		if (ph === this.lastPhase) r += .997 * phi - this.phi;
		this.phi = phi;
		this.lastPhase = ph;
		if (this.player.p[1] < 1) r -= 1;
		const done = (this.stage & 1 << GOAL) !== 0 || this.t >= 3e3 || this.player.p[1] < 1;
		this.ret += r;
		return {
			r,
			done
		};
	}
	/** Etapa más alta alcanzada (0 = nada, 13 = pico de hierro). */
	bestStage() {
		let s = 0;
		for (let i = 0; i <= GOAL; i++) if (this.stage & 1 << i) s = i + 1;
		return s;
	}
	observe(grid, x) {
		this.body.observe(grid, x, this.t / MAX_STEPS);
	}
};
// src/rl/policy.ts
const f32 = (b64) => {
	const s = atob(b64), u = new Uint8Array(s.length);
	for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
	return new Float32Array(u.buffer);
};
const i8 = (b64) => {
	const s = atob(b64), u = new Int8Array(s.length);
	for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) << 24 >> 24;
	return u;
};
// src/rl/eval.ts
const pol = new class Policy {
	h;
	embQ;
	embS;
	xw;
	xb;
	w1;
	b1;
	pw;
	pb;
	z0;
	z1;
	probs = new Float32Array(NA);
	constructor(raw) {
		if (raw.grid !== 486 || raw.ncat !== 8 || raw.nx !== NX || raw.na !== NA) throw new Error("agente incompatible");
		this.h = raw.h;
		this.embQ = i8(raw.emb_q);
		this.embS = f32(raw.emb_s);
		this.xw = f32(raw.xin_w);
		this.xb = f32(raw.xin_b);
		this.w1 = f32(raw.h1_w);
		this.b1 = f32(raw.h1_b);
		this.pw = f32(raw.pi_w);
		this.pb = f32(raw.pi_b);
		this.z0 = new Float32Array(this.h);
		this.z1 = new Float32Array(this.h);
	}
	static async load(url) {
		const r = await fetch(url);
		if (!r.ok) throw new Error(`${r.status}`);
		return new Policy(await r.json());
	}
	/** Probabilidades de cada acción (las acciones no válidas quedan a 0). */
	forward(grid, x, mask) {
		const h = this.h, z0 = this.z0, z1 = this.z1;
		for (let j = 0; j < h; j++) {
			let s = this.xb[j];
			const o = j * NX;
			for (let k = 0; k < NX; k++) s += this.xw[o + k] * x[k];
			z0[j] = s;
		}
		for (let c = 0; c < 486; c++) {
			const row = c * 8 + grid[c], sc = this.embS[row], o = row * h;
			for (let j = 0; j < h; j++) z0[j] += this.embQ[o + j] * sc;
		}
		for (let j = 0; j < h; j++) if (z0[j] < 0) z0[j] = 0;
		for (let j = 0; j < h; j++) {
			let s = this.b1[j];
			const o = j * h;
			for (let k = 0; k < h; k++) s += this.w1[o + k] * z0[k];
			z1[j] = s > 0 ? s : 0;
		}
		let mx = -1e400;
		const p = this.probs;
		for (let a = 0; a < NA; a++) {
			if (!mask(a)) {
				p[a] = -1e400;
				continue;
			}
			let s = this.pb[a];
			const o = a * h;
			for (let k = 0; k < h; k++) s += this.pw[o + k] * z1[k];
			p[a] = s;
			if (s > mx) mx = s;
		}
		let sum = 0;
		for (let a = 0; a < NA; a++) {
			p[a] = p[a] === -1e400 ? 0 : Math.exp(p[a] - mx);
			sum += p[a];
		}
		for (let a = 0; a < NA; a++) p[a] /= sum;
		return p;
	}
	sample(p, rnd = Math.random) {
		let u = rnd(), a = 0;
		for (; a < 22; a++) {
			u -= p[a];
			if (u <= 0) break;
		}
		return a;
	}
}(JSON.parse(fs.readFileSync(process.argv[2], "utf8")));
const n = Number(process.argv[3] || 20);
let seed = Number(process.argv[4] || 4242) >>> 0;
const rnd = () => {
	seed = seed + 0x6d2b79f5 >>> 0;
	let t = seed;
	t = Math.imul(t ^ t >>> 15, t | 1);
	t ^= t + Math.imul(t ^ t >>> 7, t | 61);
	return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
Math.random = rnd;
const env = new Env(rnd);
const g = /* @__PURE__ */ new Uint8Array(486);
const x = new Float32Array(NX);
const reach = new Array(STAGES.length + 1).fill(0);
const lens = [];
const t0 = performance.now();
for (let e = 0; e < n; e++) {
	env.reset();
	let done = false;
	while (!done) {
		env.observe(g, x);
		const p = pol.forward(g, x, (a) => env.body.canAct(a));
		done = env.step(pol.sample(p, rnd)).done;
	}
	const s = env.bestStage();
	for (let k = 0; k <= s; k++) reach[k]++;
	lens.push(env.t);
	process.stdout.write(`ep ${e}: etapa ${s} en ${env.t} pasos inv=${JSON.stringify([...env.inv.m].filter((kv) => kv[1]))} mesa=${env.body.compass[1][3].toFixed(2)} y=${env.player.p[1].toFixed(0)}\n`);
}
console.log(JSON.stringify({
	n,
	reach: reach.slice(1).map((r) => +(r / n).toFixed(2)),
	meanLen: Math.round(lens.reduce((a, b) => a + b, 0) / n),
	sec: Math.round((performance.now() - t0) / 1e3)
}));
export {};
