import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/** Box with slightly bevelled edges, so edges catch the light like real parts. */
export function bevelBox(w: number, h: number, d: number, bevel = 0.022): THREE.BufferGeometry {
  return new RoundedBoxGeometry(w, h, d, 2, Math.min(bevel, Math.min(w, h, d) * 0.3));
}

/** Ribs and corner posts of a steel transport case, as one part. */
export function createCaseFrame(): THREE.BufferGeometry {
  const parts = [-0.18, 0, 0.18].map((y) => bevelBox(0.465, 0.045, 0.465, 0.012).translate(0, y, 0));
  for (const x of [-0.21, 0.21]) {
    for (const z of [-0.21, 0.21]) parts.push(bevelBox(0.05, 0.42, 0.05, 0.012).translate(x, 0, z));
  }
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

/** Repeats a texture by real size (one tile per `tile` units) instead of stretching it. */
export function scaleUv<T extends THREE.BufferGeometry>(geo: T, w: number, d: number, tile = 2.6): T {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * d) / tile);
  return geo;
}

type Painter = (ctx: CanvasRenderingContext2D, size: number) => void;

function canvasTexture(size: number, paint: Painter, repeat = 1, color = true): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paint(canvas.getContext('2d')!, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 4;
  if (color) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft stains, drawn wrapped around the edges so the texture tiles without seams. */
function stains(ctx: CanvasRenderingContext2D, size: number, count: number, alpha: number): void {
  for (let i = 0; i < count; i++) {
    const r = size * (0.05 + Math.random() * 0.16);
    const x = Math.random() * size;
    const y = Math.random() * size;
    const tone = Math.random() < 0.6 ? '0,0,0' : '255,255,255';
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        g.addColorStop(0, `rgba(${tone},${alpha})`);
        g.addColorStop(1, `rgba(${tone},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
  }
}

function grain(ctx: CanvasRenderingContext2D, size: number, count: number, alpha: number, max = 2): void {
  for (let i = 0; i < count; i++) {
    const v = Math.random() < 0.5 ? 0 : 255;
    ctx.fillStyle = `rgba(${v},${v},${v},${Math.random() * alpha})`;
    const s = 0.5 + Math.random() * max;
    ctx.fillRect(Math.random() * size, Math.random() * size, s, s);
  }
}

/** Textures shared by all scenes; painted once at start-up, no image downloads. */
export interface RealisticTextures {
  concrete: THREE.CanvasTexture;
  concreteRough: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  cladding: THREE.CanvasTexture;
  wear: THREE.CanvasTexture;
  cardboard: THREE.CanvasTexture;
  cardboardTop: THREE.CanvasTexture;
  chainLink: THREE.CanvasTexture;
  facade: THREE.CanvasTexture;
  sky: THREE.CanvasTexture;
  contact: THREE.CanvasTexture;
}

export function createRealisticTextures(): RealisticTextures {
  const cardboardBase: Painter = (ctx, s) => {
    ctx.fillStyle = '#b98a5a';
    ctx.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 4) {
      ctx.fillStyle = `rgba(70,40,15,${0.04 + Math.random() * 0.07})`;
      ctx.fillRect(x, 0, 2, s);
    }
    stains(ctx, s, 5, 0.07);
    ctx.strokeStyle = 'rgba(70,40,15,0.45)';
    ctx.lineWidth = 5;
    ctx.strokeRect(0, 0, s, s);
  };
  return {
    concrete: canvasTexture(1024, (ctx, s) => {
      ctx.fillStyle = '#85878a';
      ctx.fillRect(0, 0, s, s);
      stains(ctx, s, 46, 0.07);
      grain(ctx, s, 26000, 0.1);
      ctx.fillStyle = 'rgba(35,37,40,0.75)'; // expansion joints
      ctx.fillRect(0, 0, s, 4);
      ctx.fillRect(0, 0, 4, s);
    }, 6),
    concreteRough: canvasTexture(512, (ctx, s) => {
      ctx.fillStyle = '#a4a4a4';
      ctx.fillRect(0, 0, s, s);
      stains(ctx, s, 34, 0.16);
      grain(ctx, s, 9000, 0.14);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, s, 2);
      ctx.fillRect(0, 0, 2, s);
    }, 6, false),
    asphalt: canvasTexture(512, (ctx, s) => {
      ctx.fillStyle = '#4b4d50';
      ctx.fillRect(0, 0, s, s);
      stains(ctx, s, 16, 0.09);
      grain(ctx, s, 24000, 0.28);
    }),
    grass: canvasTexture(512, (ctx, s) => {
      ctx.fillStyle = '#5f7442';
      ctx.fillRect(0, 0, s, s);
      stains(ctx, s, 24, 0.06);
      for (let i = 0; i < 15000; i++) {
        const v = Math.random();
        ctx.fillStyle = `rgba(${60 + v * 70},${85 + v * 75},${35 + v * 40},0.5)`;
        ctx.fillRect(Math.random() * s, Math.random() * s, 1.5, 2 + Math.random() * 5);
      }
    }, 24),
    cladding: canvasTexture(256, (ctx, s) => {
      for (let x = 0; x < s; x++) {
        const v = 170 + Math.round(38 * Math.max(-0.7, Math.min(0.7, Math.sin((x / s) * Math.PI * 16))));
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, 0, 1, s);
      }
      stains(ctx, s, 8, 0.05);
    }, 1),
    wear: canvasTexture(512, (ctx, s) => {
      ctx.fillStyle = '#8c8c8c';
      ctx.fillRect(0, 0, s, s);
      stains(ctx, s, 26, 0.16);
      for (let i = 0; i < 90; i++) {
        ctx.strokeStyle = `rgba(255,255,255,${Math.random() * 0.22})`;
        ctx.lineWidth = 0.6;
        const x = Math.random() * s;
        const y = Math.random() * s;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (Math.random() - 0.5) * 110, y + (Math.random() - 0.5) * 24);
        ctx.stroke();
      }
    }, 1, false),
    cardboard: canvasTexture(256, (ctx, s) => {
      cardboardBase(ctx, s);
      ctx.fillStyle = 'rgba(226,205,165,0.75)'; // tape running down the side
      ctx.fillRect(s * 0.42, 0, s * 0.16, s * 0.2);
      ctx.fillStyle = '#ece9e1'; // shipping label
      ctx.fillRect(s * 0.1, s * 0.52, s * 0.42, s * 0.32);
      ctx.fillStyle = '#26262a';
      for (let x = 0; x < 30; x++) {
        if (Math.random() < 0.6) ctx.fillRect(s * 0.13 + x * 3, s * 0.68, 2, s * 0.12);
      }
      ctx.fillRect(s * 0.13, s * 0.56, s * 0.26, 4);
      ctx.fillRect(s * 0.13, s * 0.61, s * 0.18, 4);
      ctx.fillStyle = 'rgba(50,28,12,0.8)'; // "this way up" arrows
      for (const x of [0.66, 0.82]) {
        ctx.beginPath();
        ctx.moveTo(s * x, s * 0.54);
        ctx.lineTo(s * (x + 0.06), s * 0.66);
        ctx.lineTo(s * (x - 0.06), s * 0.66);
        ctx.fill();
        ctx.fillRect(s * (x - 0.02), s * 0.66, s * 0.04, s * 0.14);
      }
    }),
    cardboardTop: canvasTexture(256, (ctx, s) => {
      cardboardBase(ctx, s);
      ctx.fillStyle = 'rgba(226,205,165,0.85)';
      ctx.fillRect(s * 0.42, 0, s * 0.16, s);
      ctx.fillStyle = 'rgba(60,35,15,0.55)';
      ctx.fillRect(s * 0.495, 0, 2, s);
    }),
    chainLink: canvasTexture(64, (ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      ctx.strokeStyle = '#b9bec4';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(s, s);
      ctx.moveTo(s, 0);
      ctx.lineTo(0, s);
      ctx.stroke();
    }),
    facade: canvasTexture(256, (ctx, s) => {
      ctx.fillStyle = '#a7a39b';
      ctx.fillRect(0, 0, s, s);
      grain(ctx, s, 3000, 0.08);
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          const g = 60 + Math.random() * 45;
          ctx.fillStyle = `rgb(${g},${g + 14},${g + 26})`;
          ctx.fillRect(x * 64 + 14, y * 64 + 12, 36, 38);
          ctx.fillStyle = 'rgba(255,255,255,0.5)';
          ctx.fillRect(x * 64 + 12, y * 64 + 50, 40, 3);
        }
      }
    }),
    sky: canvasTexture(256, (ctx, s) => {
      const g = ctx.createLinearGradient(0, 0, 0, s * 0.52);
      g.addColorStop(0, '#4f7fae');
      g.addColorStop(0.7, '#a9c3d8');
      g.addColorStop(1, '#d5dbdc');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    }),
    contact: canvasTexture(128, (ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      ctx.fillStyle = 'rgba(0,0,0,0.075)'; // stacked rectangles make a soft edge
      for (let i = 0; i < 28; i++) {
        const inset = s * (0.04 + i * 0.011);
        ctx.fillRect(inset, inset, s - inset * 2, s - inset * 2);
      }
    }),
  };
}

export type StageKind = 'hall' | 'yard' | 'street';

/** Many copies of one part in a single draw call. */
export function copies(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  places: [number, number, number, number?][],
  shadow = false
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, places.length);
  const m = new THREE.Matrix4();
  places.forEach(([x, y, z, rotY = 0], i) => {
    mesh.setMatrixAt(i, m.makeRotationY(rotY).setPosition(x, y, z));
  });
  mesh.castShadow = mesh.receiveShadow = shadow;
  mesh.computeBoundingSphere();
  return mesh;
}

function tiled(tex: THREE.Texture, x: number, y: number): THREE.Texture {
  const t = tex.clone();
  t.repeat.set(x, y);
  return t;
}

/** Surroundings for a scene. Walls face inwards only, so the camera never gets blocked. */
export function buildStage(kind: StageKind, tex: RealisticTextures): THREE.Group {
  const stage = new THREE.Group();
  const plane = (w: number, h: number, mat: THREE.Material) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);

  const outdoor = kind !== 'hall';
  const ground = plane(
    outdoor ? 120 : 30,
    outdoor ? 120 : 30,
    new THREE.MeshStandardMaterial({
      map: kind === 'street' ? tex.grass : outdoor ? tiled(tex.concrete, 24, 24) : tex.concrete,
      roughnessMap: outdoor ? null : tex.concreteRough,
      color: kind === 'street' ? '#ffffff' : '#c9c8c3',
      roughness: outdoor ? 0.95 : 0.72,
      metalness: 0,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  stage.add(ground);

  if (outdoor) {
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(70, 24, 16),
      new THREE.MeshBasicMaterial({ map: tex.sky, side: THREE.BackSide, fog: false })
    );
    stage.add(sky);
    const blocks: [number, number, number, number, number][] = [
      [-24, -20, 9, 7, 8], [-12, -26, 10, 11, 8], [1, -27, 9, 8, 7], [14, -26, 11, 13, 8], [26, -18, 8, 9, 10],
      [-28, -5, 8, 10, 10], [-27, 10, 8, 7, 11], [28, 0, 8, 12, 11], [-14, 27, 11, 9, 8], [4, 28, 12, 11, 8], [22, 24, 10, 8, 9],
    ];
    for (const [x, z, w, h, d] of blocks) {
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshLambertMaterial({ map: tiled(tex.facade, w / 4, h / 4) })
      );
      b.position.set(x, h / 2, z);
      stage.add(b);
    }
    return stage;
  }

  // Backdrops use the cheap Lambert model; they cover much of the screen
  const wallMat = new THREE.MeshLambertMaterial({ map: tiled(tex.cladding, 10, 1), color: '#8d99a3' });
  const dadoMat = new THREE.MeshLambertMaterial({ color: '#4d5a66' });
  const glassMat = new THREE.MeshBasicMaterial({ color: '#c9dcea' });
  const steel = new THREE.MeshLambertMaterial({ color: '#59636c' });
  for (let i = 0; i < 4; i++) {
    const side = new THREE.Group();
    side.rotation.y = (i * Math.PI) / 2;
    const wall = plane(30, 9, wallMat);
    wall.position.set(0, 4.5, -15);
    const dado = plane(30, 1.5, dadoMat);
    dado.position.set(0, 0.75, -14.97);
    side.add(wall, dado);
    for (let x = -10; x <= 10; x += 5) {
      const pane = plane(3.4, 1.5, glassMat);
      pane.position.set(x, 6.2, -14.95);
      side.add(pane);
    }
    side.add(copies(new THREE.BoxGeometry(0.35, 9, 0.35), steel, [-12.5, -7.5, -2.5, 2.5, 7.5, 12.5].map((x) => [x, 4.5, -14.8])));
    side.add(copies(new THREE.BoxGeometry(0.08, 1.5, 0.08), steel, [-10, -5, 0, 5, 10].map((x) => [x, 6.2, -14.9])));
    stage.add(side);
  }

  // Pallet racking along the two walls behind the machines
  const rackBlue = new THREE.MeshLambertMaterial({ color: '#2f5f8f' });
  const rackOrange = new THREE.MeshLambertMaterial({ color: '#c8642b' });
  const stockMat = new THREE.MeshLambertMaterial({ map: tex.cardboard });
  for (const rot of [0, Math.PI / 2]) {
    const rack = new THREE.Group();
    rack.rotation.y = rot;
    const posts: [number, number, number][] = [];
    const beams: [number, number, number][] = [];
    const stock: [number, number, number, number][] = [];
    for (let bay = 0; bay <= 5; bay++) {
      const x = -7.5 + bay * 3;
      posts.push([x, 1.9, -13.6], [x, 1.9, -12.6]);
      if (bay === 5) break;
      for (const y of [0.25, 1.5, 2.75]) {
        beams.push([x + 1.5, y, -13.6], [x + 1.5, y, -12.6]);
        for (const dx of [0.7, 1.5, 2.3]) {
          if (Math.random() < 0.72) stock.push([x + dx, y + 0.42, -13.1, (Math.random() - 0.5) * 0.15]);
        }
      }
    }
    rack.add(copies(new THREE.BoxGeometry(0.09, 3.8, 0.09), rackBlue, posts));
    rack.add(copies(new THREE.BoxGeometry(2.95, 0.12, 0.06), rackOrange, beams));
    rack.add(copies(new THREE.BoxGeometry(0.72, 0.7, 0.8), stockMat, stock));
    stage.add(rack);
  }

  // High-bay lamps, kept clear of the centre so the top view stays open
  const lamps: [number, number, number][] = [];
  for (const x of [-6, 6]) for (const z of [-9, -3, 3, 9]) lamps.push([x, 7.6, z]);
  stage.add(copies(new THREE.BoxGeometry(0.5, 0.1, 2.4), new THREE.MeshBasicMaterial({ color: '#fff6e0' }), lamps));
  return stage;
}

/** Soft dark patch that visually seats a machine on the floor. */
export function contactShadow(tex: RealisticTextures, w: number, d: number, x: number, z: number, y = 0.006): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 1.35, d * 1.35),
    new THREE.MeshBasicMaterial({ map: tex.contact, transparent: true, opacity: 0.5, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  return mesh;
}
