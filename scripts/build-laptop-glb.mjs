/**
 * Genera public/intro3d/laptop.glb: la laptop de la intro 3D, con geometría real. Es la misma laptop
 * del hero: mismas proporciones que LaptopFrame (pantalla 16:9, marcos y franja de la base), con
 * medidas físicas de una portátil de 31,3 × 18,3 cm, base de 0,93 cm y tapa de 0,5 cm. 1 unidad = 10 cm.
 *
 *   node scripts/build-laptop-glb.mjs
 *
 * Nodos con nombre para la animación y los materiales del componente (src/components/intro3d):
 *   Laptop › Base (Body, KeyboardWell, Keys, Trackpad, Feet) · Hinge (bisagra visible)
 *          › Lid (pivote en el eje de la bisagra; rota en X) › LidShell, Bezel, Screen, Logo
 * El isotipo sale de src/components/brandPaths.ts (la firma vectorizada del manual), sin redibujar.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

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

// Proporciones de la laptop del hero (LaptopFrame/laptop.css): pantalla 16:9, marcos de 1,25/84 del
// ancho a los lados y arriba y 2,1/84 abajo. Así, vista de frente, coincide con la del hero.
const W = 3.126; // ancho (31,3 cm)
const SW = (W * 81.5) / 84; // ancho de la pantalla
const SH = (SW * 9) / 16; // alto de la pantalla (16:9)
const B_SIDE = (W * 1.25) / 84;
const B_CHIN = (W * 2.1) / 84;
const D = B_SIDE + SH + B_CHIN; // fondo de la tapa y de la base (≈ 18,3 cm)
const HB = 0.093; // alto de la base (≈ 0,93 cm, como la franja inferior del hero)
const HL = 0.05; // grosor de la tapa
const R = 0.085; // radio de las esquinas en planta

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

/**
 * Placa con esquinas redondeadas y canto biselado, acostada en XZ: y ∈ [0, h].
 * Normales con pliegue: curvas suaves en esquinas y biseles, caras planas nítidas.
 */
function slab(w, d, h, r, bevel, curve = 14) {
  let g = new THREE.ExtrudeGeometry(roundedRect(w - bevel * 2, d - bevel * 2, Math.max(0.001, r - bevel)), {
    depth: h - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: curve,
  });
  g.rotateX(-Math.PI / 2); // extrusión en +Y; la forma queda en XZ (y de la forma → −z)
  g.translate(0, bevel, 0);
  g.deleteAttribute("uv");
  g = toCreasedNormals(g, Math.PI / 5);
  return g;
}

function mesh(name, geo, material, pos = [0, 0, 0]) {
  // Solo la pantalla usa textura: el resto va sin UV (archivo más liviano).
  if (name !== "Screen" && geo.getAttribute("uv")) geo.deleteAttribute("uv");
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
base.add(mesh("Body", slab(W, D, HB, R, 0.024), M.aluminum));

// Hueco del teclado (oscuro) y teclas (fusionadas en una sola malla).
const wellW = 2.74;
const wellD = 0.96;
const wellZ = -D / 2 + 0.11 + wellD / 2;
base.add(mesh("KeyboardWell", slab(wellW, wellD, 0.004, 0.03, 0.001, 6), M.well, [0, HB - 0.0035, wellZ]));
{
  const rows = [14, 14, 14, 13, 12, 9];
  const gap = 0.02;
  const keyH = (wellD - gap * (rows.length + 1)) / rows.length;
  const parts = [];
  const key = (w, h, x, z) => {
    const k = new THREE.BoxGeometry(w, 0.01, h);
    k.translate(x, 0, z);
    parts.push(k);
  };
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
        key(unit * u, h, x + (unit * u) / 2, zz);
        x += unit * u + gap;
      });
      return;
    }
    const kw = (wellW - gap * (n + 1)) / n;
    for (let i = 0; i < n; i++) key(kw, h, -wellW / 2 + gap + kw / 2 + i * (kw + gap), zz);
  });
  base.add(mesh("Keys", mergeGeometries(parts), M.keys, [0, HB + 0.002, 0]));
}

// Trackpad: vidrio a ras con un leve rebaje.
base.add(mesh("Trackpad", slab(1.2, 0.56, 0.003, 0.04, 0.0012, 6), M.trackpad, [0, HB - 0.0015, D / 2 - 0.1 - 0.28]));

// Patas de goma.
{
  const feet = [];
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const f = new THREE.CylinderGeometry(0.045, 0.045, 0.008, 20);
    f.translate(x * (W / 2 - 0.25), -0.002, z * (D / 2 - 0.18));
    feet.push(f);
  }
  base.add(mesh("Feet", mergeGeometries(feet), M.rubber));
}

// Bisagra visible (cilindro oscuro entre base y tapa).
{
  const h = new THREE.CylinderGeometry(0.026, 0.026, W - 0.5, 24);
  h.rotateZ(Math.PI / 2);
  laptop.add(mesh("Hinge", h, M.hinge, [0, HB - 0.006, -D / 2 + 0.03]));
}

// ── Tapa (pivote en el eje de la bisagra) ────────────────────────────────────────────────────
const lid = new THREE.Group();
lid.name = "Lid";
lid.position.set(0, HB + 0.008, -D / 2 + 0.03); // ≈ 1 mm de holgura sobre el teclado
laptop.add(lid);
const lidOff = D / 2 - 0.03; // del eje al centro de la tapa (en z local)

lid.add(mesh("LidShell", slab(W, D, HL, R, 0.014), M.aluminum, [0, 0.004, lidOff]));

// Marco negro (vidrio) y pantalla: hacia −Y con la tapa cerrada. Capas separadas lo suficiente
// (≈ 0,15 mm) para que no parpadeen entre sí en GPUs móviles.
{
  const bezel = new THREE.ShapeGeometry(roundedRect(W - 0.03, D - 0.03, R - 0.015), 14);
  bezel.rotateX(Math.PI / 2); // normal → −Y
  lid.add(mesh("Bezel", bezel, M.bezel, [0, 0.0028, lidOff]));

  // Pantalla 16:9 con sus UV (arriba de la imagen = borde libre de la tapa). El marco inferior
  // (lado de la bisagra) es más alto, como en el hero.
  const screen = new THREE.PlaneGeometry(SW, SH);
  screen.rotateX(Math.PI / 2); // normal → −Y; +V del plano → +Z (borde libre)
  const zCenter = lidOff - D / 2 + B_CHIN + SH / 2;
  lid.add(mesh("Screen", screen, M.screen, [0, 0.0012, zCenter]));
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
  const g = new THREE.ExtrudeGeometry(shapes, { depth: 1, bevelEnabled: false, curveSegments: 4 });
  // viewBox 0 1 185 198 → centrado.
  g.translate(-92.5, 100, 0);
  const s = 0.4 / 198; // alto del isotipo ≈ 4 cm
  g.scale(s, s, 0.0012);
  // Plano XY → XZ, mirando hacia +Y (cara exterior de la tapa cerrada).
  g.rotateX(-Math.PI / 2);
  g.computeVertexNormals();
  lid.add(mesh("Logo", g, M.logo, [0, 0.004 + HL - 0.0004, lidOff]));
}

// ── Exportar ─────────────────────────────────────────────────────────────────────────────────
const scene = new THREE.Scene();
scene.add(laptop);
const out = join(process.cwd(), "public/intro3d");
mkdirSync(out, { recursive: true });
const glb = await new GLTFExporter().parseAsync(scene, { binary: true });
const file = join(out, "laptop.glb");
writeFileSync(file, Buffer.from(glb));
console.log("exportado:", (glb.byteLength / 1024).toFixed(0), "KB");
// Optimización: vértices soldados (índices) y cuantización KHR_mesh_quantization, que GLTFLoader
// lee sin decodificador extra. ≈ 438 KB → 178 KB sin cambio visible (posiciones a 14 bits ≈ 0,02 mm).
try {
  const gt = (...a) => execFileSync("npx", ["--yes", "@gltf-transform/cli@4", ...a], { stdio: "inherit" });
  gt("weld", file, file);
  gt("quantize", file, file, "--quantize-position", "14", "--quantize-normal", "10");
  console.log("optimizado:", (statSync(file).size / 1024).toFixed(0), "KB");
} catch {
  console.warn("Sin @gltf-transform/cli (npx): el modelo queda sin optimizar.");
}
