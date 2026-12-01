/**
 * Genera public/intro3d/laptop.glb: la laptop de Fary Labs (intro 3D y hero), con geometría real.
 * 1 unidad = 10 cm. Portátil de 31 × 19 cm, pantalla 16:9 de 29,8 cm, base de 1 cm y tapa de 0,5 cm.
 *
 *   node scripts/build-laptop-glb.mjs
 *
 * Detalle: carcasa en dos piezas (con su junta), esquinas y cantos redondeados con normales suaves,
 * teclado con teclas de bordes redondeados, rejillas de altavoz, trackpad de vidrio, puertos USB-C y
 * jack, bisagra con tapas de aluminio, tapa con vidrio de borde a borde, cámara e isotipo integrado.
 * Nodos con nombre para el componente (src/components/intro3d/scene.ts):
 *   Laptop › Base (…) · Hinge · Lid (pivote en el eje de la bisagra; rota en X) › Shell, Glass, Screen, Logo…
 * El isotipo sale de src/components/brandPaths.ts (la firma vectorizada del manual), sin redibujar.
 * Después se optimiza con gltf-transform (weld + meshopt, que incluye cuantización).
 */
import { execFileSync } from "node:child_process";
import { readFileSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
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

// ── Medidas (deben coincidir con src/components/intro3d/dimensions.ts) ───────────────────────
const W = 3.1; // ancho
const SW = 2.98; // ancho de pantalla
const TOP = 0.07; // marco superior
const CHIN = 0.16; // marco inferior (lado de la bisagra)
const HB = 0.1; // alto de la base
const HL = 0.05; // grosor de la tapa
const R = 0.1; // radio de las esquinas en planta
const SH = (SW * 9) / 16;
const D = TOP + SH + CHIN;

const mat = (name) => new THREE.MeshStandardMaterial({ name });
const M = Object.fromEntries(
  ["Aluminum", "KeyboardWell", "Keys", "Grille", "Trackpad", "Glass", "Screen", "Logo", "Rubber", "Hinge", "Port", "Camera"].map((n) => [n, mat(n)]),
);

function roundedRect(w, d, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + d - r);
  s.absarc(x + w - r, y + d - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + d);
  s.absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** Placa redondeada en planta con canto biselado suave, acostada en XZ: y ∈ [0, h]. */
function slab(w, d, h, r, bevel, curve = 24, bevelSegments = 6) {
  let g = new THREE.ExtrudeGeometry(roundedRect(w - bevel * 2, d - bevel * 2, Math.max(0.002, r - bevel)), {
    depth: Math.max(0.0005, h - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments,
    curveSegments: curve,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, bevel, 0);
  g.deleteAttribute("uv");
  g = toCreasedNormals(g, Math.PI / 6);
  return g;
}

function mesh(name, geo, material, pos = [0, 0, 0], keepUv = false) {
  if (!keepUv && geo.getAttribute("uv")) geo.deleteAttribute("uv");
  const m = new THREE.Mesh(geo, material);
  m.name = name;
  m.position.set(...pos);
  return m;
}
const flat = (g) => (g.index ? g.toNonIndexed() : g);

const laptop = new THREE.Group();
laptop.name = "Laptop";

// ── Base ──────────────────────────────────────────────────────────────────────────────────────
const base = new THREE.Group();
base.name = "Base";
laptop.add(base);
// Carcasa superior y bandeja inferior (algo más estrecha): la junta se ve en el canto.
base.add(mesh("TopCase", slab(W, D, HB * 0.66, R, 0.024), M.Aluminum, [0, HB * 0.34, 0]));
base.add(mesh("BottomCase", slab(W - 0.01, D - 0.01, HB * 0.38, R - 0.005, 0.016), M.Aluminum));

// Teclado: hueco oscuro y teclas redondeadas (una sola malla).
const KB = { w: 2.62, d: 0.98, z: -D / 2 + 0.11 };
const wellZ = KB.z + KB.d / 2;
base.add(mesh("KeyboardWell", slab(KB.w + 0.04, KB.d + 0.04, 0.003, 0.035, 0.001, 10, 1), M.KeyboardWell, [0, HB - 0.0022, wellZ]));
{
  const gap = 0.019;
  const rows = [{ n: 14, h: 0.55 }, { n: 14 }, { n: 14, first: 1.45 }, { n: 13, first: 1.75, last: 1.75 }, { n: 12, first: 2.25, last: 2.25 }, { spec: [1, 1, 1, 1.25, 4.9, 1.25, 1, 1, 1] }];
  const unitH = (KB.d - gap * (rows.length + 1)) / (rows.length - 0.45);
  const parts = [];
  const key = (w, h, x, z) => {
    const g = new RoundedBoxGeometry(w, 0.011, h, 2, 0.0038);
    g.translate(x, 0, z);
    parts.push(flat(g));
  };
  let z = KB.z + gap;
  for (const row of rows) {
    const h = unitH * (row.h ?? 1);
    let widths;
    if (row.spec) widths = row.spec;
    else {
      widths = Array(row.n).fill(1);
      if (row.first) widths[0] = row.first;
      if (row.last) widths[widths.length - 1] = row.last;
    }
    const unit = (KB.w - gap * (widths.length + 1)) / widths.reduce((a, b) => a + b, 0);
    let x = -KB.w / 2 + gap;
    widths.forEach((u, i) => {
      const kw = unit * u;
      // Flechas en T invertida al final de la última fila.
      if (row.spec && i >= widths.length - 3) {
        key(kw, h * 0.47, x + kw / 2, z + h * 0.735);
        if (i === widths.length - 2) key(kw, h * 0.47, x + kw / 2, z + h * 0.265);
      } else key(kw, h, x + kw / 2, z + h / 2);
      x += kw + gap;
    });
    z += h + gap;
  }
  base.add(mesh("Keys", mergeGeometries(parts), M.Keys, [0, HB + 0.0035, 0]));
}

// Rejillas de altavoz a los lados del teclado (con UV para el patrón de perforaciones).
{
  const gw = (W - KB.w - 0.04) / 2 - 0.1;
  for (const s of [-1, 1]) {
    const g = new THREE.PlaneGeometry(gw, KB.d);
    g.rotateX(-Math.PI / 2);
    base.add(mesh(s < 0 ? "GrilleL" : "GrilleR", g, M.Grille, [s * (KB.w / 2 + 0.02 + 0.05 + gw / 2), HB + 0.0004, wellZ], true));
  }
}

// Trackpad de vidrio, a ras, con un canto apenas visible.
const TP = { w: 1.32, d: 0.6 };
base.add(mesh("Trackpad", slab(TP.w, TP.d, 0.003, 0.04, 0.0012, 12, 2), M.Trackpad, [0, HB - 0.0018, D / 2 - 0.12 - TP.d / 2]));

// Patas de goma.
{
  const feet = [];
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const f = new THREE.CylinderGeometry(0.06, 0.06, 0.008, 28);
    f.translate(x * (W / 2 - 0.3), -0.003, z * (D / 2 - 0.22));
    feet.push(flat(f));
  }
  base.add(mesh("Feet", mergeGeometries(feet), M.Rubber));
}

// Puertos: dos USB-C a la izquierda; USB-C y jack a la derecha.
{
  const parts = [];
  const usbc = (x, z) => {
    const g = new RoundedBoxGeometry(0.012, 0.028, 0.085, 2, 0.006);
    g.translate(x, HB * 0.42, z);
    parts.push(flat(g));
  };
  usbc(-W / 2 + 0.002, -0.35);
  usbc(-W / 2 + 0.002, -0.2);
  usbc(W / 2 - 0.002, -0.3);
  const jack = new THREE.CylinderGeometry(0.018, 0.018, 0.012, 20);
  jack.rotateZ(Math.PI / 2);
  jack.translate(W / 2 - 0.002, HB * 0.42, -0.1);
  parts.push(flat(jack));
  base.add(mesh("Ports", mergeGeometries(parts), M.Port));
}

// Bisagra: barra oscura con tapas de aluminio en los extremos.
{
  const len = W - 0.62;
  const bar = new THREE.CylinderGeometry(0.03, 0.03, len, 32);
  bar.rotateZ(Math.PI / 2);
  laptop.add(mesh("Hinge", bar, M.Hinge, [0, HB - 0.004, -D / 2 + 0.035]));
  const caps = [];
  for (const s of [-1, 1]) {
    const c = new THREE.CylinderGeometry(0.031, 0.031, 0.03, 32);
    c.rotateZ(Math.PI / 2);
    c.translate(s * (len / 2 + 0.015), 0, 0);
    caps.push(flat(c));
  }
  laptop.add(mesh("HingeCaps", mergeGeometries(caps), M.Aluminum, [0, HB - 0.004, -D / 2 + 0.035]));
}

// ── Tapa (pivote en el eje de la bisagra) ────────────────────────────────────────────────────
const lid = new THREE.Group();
lid.name = "Lid";
lid.position.set(0, HB + 0.006, -D / 2 + 0.035);
laptop.add(lid);
const lidOff = D / 2 - 0.035; // del eje al centro de la tapa (z local)

lid.add(mesh("Shell", slab(W, D, HL, R, 0.018), M.Aluminum, [0, 0.004, lidOff]));

// Vidrio de borde a borde (deja ver un filo de aluminio de 0,6 mm) y pantalla; hacia −Y con la
// tapa cerrada. Capas separadas lo justo para que no parpadeen entre sí en GPUs móviles.
{
  const glass = new THREE.ShapeGeometry(roundedRect(W - 0.012, D - 0.012, R - 0.006), 24);
  glass.rotateX(Math.PI / 2);
  lid.add(mesh("Glass", glass, M.Glass, [0, 0.0028, lidOff]));

  const screen = new THREE.PlaneGeometry(SW, SH);
  screen.rotateX(Math.PI / 2); // normal → −Y; +V del plano → +Z (borde libre)
  const zCenter = lidOff - D / 2 + CHIN + SH / 2;
  lid.add(mesh("Screen", screen, M.Screen, [0, 0.0012, zCenter], true));

  // Cámara: lente pequeña centrada en el marco superior.
  const cam = new THREE.CircleGeometry(0.011, 24);
  cam.rotateX(Math.PI / 2);
  lid.add(mesh("Camera", cam, M.Camera, [0, 0.0016, lidOff + D / 2 - TOP / 2]));
}

// Isotipo en la cara exterior de la tapa, integrado (sobresale 0,1 mm), con la flecha a la derecha.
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
  const g = new THREE.ExtrudeGeometry(shapes, { depth: 1, bevelEnabled: false, curveSegments: 6 });
  g.translate(-92.5, 100, 0); // viewBox 0 1 185 198 → centrado
  const s = 0.44 / 198; // alto del isotipo ≈ 4,4 cm
  g.scale(s, s, 0.001);
  g.rotateX(-Math.PI / 2); // plano XY → XZ, mirando hacia +Y (cara exterior de la tapa cerrada)
  g.computeVertexNormals();
  lid.add(mesh("Logo", g, M.Logo, [0, 0.004 + HL - 0.0002, lidOff]));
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
// Optimización: vértices soldados y compresión Meshopt (EXT_meshopt_compression, con cuantización);
// en el navegador la decodifica MeshoptDecoder (three/examples/jsm/libs/meshopt_decoder.module.js).
try {
  const gt = (...a) => execFileSync("npx", ["--yes", "@gltf-transform/cli@4", ...a], { stdio: "inherit" });
  gt("weld", file, file);
  gt("meshopt", file, file, "--level", "medium");
  console.log("optimizado:", (statSync(file).size / 1024).toFixed(0), "KB");
} catch {
  console.warn("Sin @gltf-transform/cli (npx): el modelo queda sin optimizar.");
}
