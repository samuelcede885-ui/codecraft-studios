/**
 * Genera public/intro3d/laptop.glb: la laptop de la intro 3D, con geometría real y proporciones de
 * una portátil de 14" (31,3 × 22,1 cm; base ≈ 1 cm y tapa ≈ 0,55 cm). 1 unidad = 10 cm.
 *
 *   node scripts/build-laptop-glb.mjs
 *
 * Nodos con nombre para la animación y los materiales del componente (src/components/intro3d):
 *   Laptop › Base (Body, KeyboardWell, Keys, Trackpad, Feet) · Hinge (bisagra visible)
 *          › Lid (pivote en el eje de la bisagra; rota en X) › LidShell, Bezel, Screen, Logo
 * El isotipo sale de src/components/brandPaths.ts (la firma vectorizada del manual), sin redibujar.
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// GLTFExporter usa FileReader para el binario; en Node basta con Blob.arrayBuffer().
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((b) => {
      this.result = b;
      this.onloadend?.();
    });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((b) => {
      this.result = `data:${blob.type};base64,${Buffer.from(b).toString("base64")}`;
      this.onloadend?.();
    });
  }
};

const W = 3.126; // ancho
const D = 2.212; // fondo
const HB = 0.1; // alto de la base
const HL = 0.055; // grosor de la tapa
const R = 0.11; // radio de las esquinas en planta

const mat = (name) => new THREE.MeshStandardMaterial({ name });
const M = {
  aluminum: mat("Aluminum"),
  well: mat("KeyboardWell"),
  keys: mat("Keys"),
  trackpad: mat("Trackpad"),
  bezel: mat("Bezel"),
  screen: mat("Screen"),
  logo: mat("Logo"),
  rubber: mat("Rubber"),
  hinge: mat("Hinge"),
};

function roundedRect(w, d, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** Placa con esquinas redondeadas y canto biselado, acostada en XZ: y ∈ [0, h]. */
function slab(w, d, h, r, bevel) {
  const g = new THREE.ExtrudeGeometry(roundedRect(w - bevel * 2, d - bevel * 2, Math.max(0.001, r - bevel)), {
    depth: h - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 7,
  });
  g.rotateX(-Math.PI / 2); // extrusión en +Y; la forma queda en XZ (y de la forma → −z)
  g.translate(0, bevel, 0);
  g.computeVertexNormals();
  return g;
}

function mesh(name, geo, material, pos = [0, 0, 0]) {
  // Solo la pantalla usa textura: el resto va sin UV (archivo más liviano).
  if (name !== "Screen") geo.deleteAttribute("uv");
  const m = new THREE.Mesh(geo, material);
  m.name = name;
  m.position.set(...pos);
  return m;
}

const laptop = new THREE.Group();
laptop.name = "Laptop";

// ── Base ──────────────────────────────────────────────────────────────────────────────────────
const base = new THREE.Group();
base.name = "Base";
laptop.add(base);
base.add(mesh("Body", slab(W, D, HB, R, 0.022), M.aluminum));

// Hueco del teclado (oscuro) y teclas (fusionadas en una sola malla).
const wellW = 2.72;
const wellD = 1.12;
const wellZ = -D / 2 + 0.2 + wellD / 2;
base.add(mesh("KeyboardWell", slab(wellW, wellD, 0.004, 0.03, 0.001), M.well, [0, HB - 0.0035, wellZ]));
{
  const rows = [14, 14, 14, 13, 12, 9];
  const gap = 0.022;
  const keyH = (wellD - gap * (rows.length + 1)) / rows.length;
  const parts = [];
  rows.forEach((n, ri) => {
    const z = wellZ - wellD / 2 + gap + keyH / 2 + ri * (keyH + gap);
    // Fila de funciones más baja; la de abajo con barra espaciadora ancha.
    const h = ri === 0 ? keyH * 0.55 : keyH;
    const zz = ri === 0 ? z - keyH * 0.22 : z;
    if (ri === rows.length - 1) {
      const widths = [1, 1, 1, 1.25, 4.9, 1.25, 1, 1, 1];
      const unit = (wellW - gap * (widths.length + 1)) / widths.reduce((a, b) => a + b, 0);
      let x = -wellW / 2 + gap;
      widths.forEach((u) => {
        const kw = unit * u;
        const k = new THREE.BoxGeometry(kw, 0.012, h);
        k.translate(x + kw / 2, 0, zz);
        parts.push(k);
        x += kw + gap;
      });
      return;
    }
    const kw = (wellW - gap * (n + 1)) / n;
    for (let i = 0; i < n; i++) {
      const k = new THREE.BoxGeometry(kw, 0.012, h);
      k.translate(-wellW / 2 + gap + kw / 2 + i * (kw + gap), 0, zz);
      parts.push(k);
    }
  });
  base.add(mesh("Keys", mergeGeometries(parts), M.keys, [0, HB + 0.002, 0]));
}

// Trackpad: vidrio a ras con un leve rebaje.
base.add(mesh("Trackpad", slab(1.3, 0.8, 0.003, 0.05, 0.0012), M.trackpad, [0, HB - 0.0015, D / 2 - 0.1 - 0.4]));

// Patas de goma.
{
  const feet = [];
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const f = new THREE.CylinderGeometry(0.05, 0.05, 0.008, 20);
    f.translate(x * (W / 2 - 0.25), -0.002, z * (D / 2 - 0.22));
    feet.push(f);
  }
  base.add(mesh("Feet", mergeGeometries(feet), M.rubber));
}

// Bisagra visible (cilindro oscuro entre base y tapa).
{
  const h = new THREE.CylinderGeometry(0.028, 0.028, W - 0.5, 24);
  h.rotateZ(Math.PI / 2);
  laptop.add(mesh("Hinge", h, M.hinge, [0, HB - 0.006, -D / 2 + 0.03]));
}

// ── Tapa (pivote en el eje de la bisagra) ────────────────────────────────────────────────────
const lid = new THREE.Group();
lid.name = "Lid";
lid.position.set(0, HB + 0.009, -D / 2 + 0.03); // 0,9 mm de holgura sobre el teclado
laptop.add(lid);
const lidOff = D / 2 - 0.03; // del eje al centro de la tapa (en z local)

lid.add(mesh("LidShell", slab(W, D, HL, R, 0.016), M.aluminum, [0, 0.002, lidOff]));

// Marco negro (vidrio) y pantalla: hacia −Y con la tapa cerrada.
{
  const bezel = new THREE.ShapeGeometry(roundedRect(W - 0.05, D - 0.05, R - 0.025), 10);
  bezel.rotateX(Math.PI / 2); // normal → −Y
  lid.add(mesh("Bezel", bezel, M.bezel, [0, 0.0012, lidOff]));

  // Pantalla 16:10 con sus UV (arriba de la imagen = borde libre de la tapa).
  const sw = 2.98;
  const sh = sw / 1.6;
  const screen = new THREE.PlaneGeometry(sw, sh);
  screen.rotateX(Math.PI / 2); // normal → −Y; +V del plano → +Z (borde libre)
  lid.add(mesh("Screen", screen, M.screen, [0, 0.0006, lidOff + 0.045]));
}

// Isotipo en la cara exterior de la tapa, a ras, centrado y con la flecha hacia la derecha.
{
  const src = readFileSync(join(process.cwd(), "src/components/brandPaths.ts"), "utf8");
  const block = src.slice(src.indexOf("MARK_PATHS"), src.indexOf("];", src.indexOf("MARK_PATHS")));
  const paths = [...block.matchAll(/"(M[^"]+)"/g)].map((m) => m[1]);
  const shapes = [];
  for (const d of paths) {
    const sp = new THREE.ShapePath();
    const tok = d.match(/[MLCZ]|-?\d*\.?\d+/g);
    let i = 0;
    let cmd = "";
    // El SVG tiene Y hacia abajo: se invierte al leer (no con escala negativa, que voltearía las caras).
    const x = () => parseFloat(tok[i++]);
    const y = () => -parseFloat(tok[i++]);
    while (i < tok.length) {
      if (/[MLCZ]/.test(tok[i])) cmd = tok[i++];
      if (cmd === "M") sp.moveTo(x(), y());
      else if (cmd === "L") sp.lineTo(x(), y());
      else if (cmd === "C") sp.bezierCurveTo(x(), y(), x(), y(), x(), y());
      else if (cmd === "Z") {
        sp.currentPath?.closePath?.();
        cmd = "";
      }
    }
    shapes.push(...sp.toShapes(false));
  }
  const g = new THREE.ExtrudeGeometry(shapes, { depth: 1, bevelEnabled: false, curveSegments: 3 });
  // viewBox 0 1 185 198 → centrado.
  g.translate(-92.5, 100, 0);
  const s = 0.42 / 198; // alto del isotipo ≈ 4,2 cm
  g.scale(s, s, 0.0012);
  // Plano XY → XZ, mirando hacia +Y (cara exterior de la tapa cerrada).
  g.rotateX(-Math.PI / 2);
  g.computeVertexNormals();
  lid.add(mesh("Logo", g, M.logo, [0, 0.002 + HL - 0.0004, lidOff]));
}

// ── Exportar ─────────────────────────────────────────────────────────────────────────────────
const scene = new THREE.Scene();
scene.add(laptop);
const out = join(process.cwd(), "public/intro3d");
mkdirSync(out, { recursive: true });
const glb = await new GLTFExporter().parseAsync(scene, { binary: true });
writeFileSync(join(out, "laptop.glb"), Buffer.from(glb));
console.log("listo:", join(out, "laptop.glb"), (glb.byteLength / 1024).toFixed(0), "KB");
