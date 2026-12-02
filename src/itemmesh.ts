// Geometría y materiales de objetos (bloque en miniatura o sprite plano) para la mano y los objetos soltados.
import * as THREE from 'three';
import { BLOCKS, Kind } from './blocks';
import { itemDef, isBlockItem } from './items';
import { tileUV } from './mesher';
import { ITEM_COLS } from './itemart';

export class ItemMeshes {
  blockMat: THREE.MeshBasicMaterial;
  spriteMat: THREE.MeshBasicMaterial;
  private cache = new Map<number, THREE.BufferGeometry>();
  private rows: number;

  constructor(blockTex: THREE.Texture, itemTex: THREE.Texture, itemCanvas: HTMLCanvasElement) {
    this.blockMat = new THREE.MeshBasicMaterial({ map: blockTex, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
    this.spriteMat = new THREE.MeshBasicMaterial({ map: itemTex, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
    this.rows = itemCanvas.height / 16;
  }

  /** ¿Se dibuja como sprite plano? */
  flat(id: number): boolean {
    if (!isBlockItem(id)) return true;
    const k = BLOCKS[id].kind;
    return k === Kind.Cross || k === Kind.Torch;
  }
  material(id: number): THREE.MeshBasicMaterial { return isBlockItem(id) ? this.blockMat : this.spriteMat; }

  geometry(id: number): THREE.BufferGeometry {
    let g = this.cache.get(id);
    if (g) return g;
    if (isBlockItem(id)) {
      const b = BLOCKS[id];
      if (this.flat(id)) {
        g = new THREE.PlaneGeometry(1, 1);
        const uv = g.getAttribute('uv') as THREE.BufferAttribute;
        for (let i = 0; i < uv.count; i++) { const [u, v] = tileUV(b.tiles[2], uv.getX(i), uv.getY(i)); uv.setXY(i, u, v); }
        g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(uv.count * 3).fill(1), 3));
      } else {
        g = new THREE.BoxGeometry(1, 1, 1);
        const uv = g.getAttribute('uv') as THREE.BufferAttribute;
        const col: number[] = [];
        const slots = [2, 2, 0, 1, 2, 2], shades = [0.75, 0.75, 1, 0.5, 0.9, 0.9];
        for (let i = 0; i < uv.count; i++) {
          const f = Math.floor(i / 4);
          const tile = f === 4 && b.front >= 0 ? b.front : b.tiles[slots[f]];
          const [u, v] = tileUV(tile, uv.getX(i), uv.getY(i));
          uv.setXY(i, u, v);
          const s = shades[f] ** 2.2; col.push(s, s, s);
        }
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      }
    } else {
      const s = itemDef(id).sprite;
      g = new THREE.PlaneGeometry(1, 1);
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      const c = s % ITEM_COLS, r = Math.floor(s / ITEM_COLS);
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, (c + 0.001 + uv.getX(i) * 0.998) / ITEM_COLS, 1 - (r + 1 - 0.001 - uv.getY(i) * 0.998) / this.rows);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(uv.count * 3).fill(1), 3));
    }
    this.cache.set(id, g);
    return g;
  }
}
