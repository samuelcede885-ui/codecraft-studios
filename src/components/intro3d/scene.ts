import {
  ACESFilmicToneMapping,
  CanvasTexture,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector3,
  WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/**
 * Escena de la intro 3D: la laptop (public/intro3d/laptop.glb, generada con
 * scripts/build-laptop-glb.mjs) en un estudio blanco. Todo depende de un solo número, el progreso
 * del scroll (0–1), así que la animación es reversible y no acumula estado:
 *   0–0,15 cerrada, vista desde arriba (isotipo) · 0,15–0,45 giro de 360° en Y · 0,45–0,75 apertura
 *   por la bisagra · 0,75–0,90 de frente, la pantalla muestra la web · 0,90–1 acercamiento a la pantalla.
 * Se renderiza solo cuando el progreso cambia (sin bucle permanente).
 */

/** Medidas del modelo (unidades de 10 cm): deben coincidir con scripts/build-laptop-glb.mjs. */
const SCREEN = { w: 2.98, h: 2.98 / 1.6 };
const OPEN_DEG = 108;
const CLOSED_TARGET = new Vector3(0, 0.06, 0);

export type LaptopScene = {
  setProgress: (p: number) => void;
  resize: () => void;
  /** Pantalla en alta resolución (carga progresiva). */
  upgradeScreen: () => void;
  dispose: () => void;
};

type Options = {
  canvas: HTMLCanvasElement;
  modelUrl: string;
  screenUrls: { low: string; high: string };
  mobile: boolean;
  onFirstFrame: () => void;
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const seg = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
const smooth = (t: number) => t * t * (3 - 2 * t);
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export async function createLaptopScene({ canvas, modelUrl, screenUrls, mobile, onFirstFrame }: Options): Promise<LaptopScene> {
  const renderer = new WebGLRenderer({ canvas, antialias: !mobile, alpha: true, powerPreference: "high-performance" });
  // Resolución adaptativa: tope de 1,75× en escritorio y 1,35× en móvil; baja sola si un fotograma tarda.
  let dprCap = mobile ? 1.35 : 1.75;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, dprCap));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0xffffff, 0);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  pmrem.dispose();

  // Luz de estudio: clave suave desde arriba a la izquierda y relleno del cielo blanco.
  const key = new DirectionalLight(0xffffff, 1.6);
  key.position.set(-3, 6, 4);
  scene.add(key, new HemisphereLight(0xffffff, 0xd9dadc, 0.55));

  const camera = new PerspectiveCamera(mobile ? 34 : 28, 1, 0.05, 80);

  // ── Modelo ────────────────────────────────────────────────────────────────────────────────
  const gltf = await new GLTFLoader().loadAsync(modelUrl);
  const laptop = gltf.scene.getObjectByName("Laptop") ?? gltf.scene;
  const lid = laptop.getObjectByName("Lid") as Object3D;
  // Con la tapa cerrada el teclado no se ve: se omite (menos trabajo y sin filtraciones entre capas).
  const inner = ["Keys", "KeyboardWell", "Trackpad", "Bezel", "Screen"].map((n) => laptop.getObjectByName(n)).filter(Boolean) as Object3D[];
  const rig = new Group(); // gira en Y alrededor del centro de la base
  rig.add(gltf.scene);
  scene.add(rig);

  const aluminum = new MeshPhysicalMaterial({ color: "#55585e", metalness: 1, roughness: 0.4, clearcoat: 0.3, clearcoatRoughness: 0.45, envMapIntensity: 1 });
  const screenMat = new MeshBasicMaterial({ color: 0x000000, toneMapped: false });
  const materials: Record<string, MeshStandardMaterial | MeshPhysicalMaterial | MeshBasicMaterial> = {
    Aluminum: aluminum,
    KeyboardWell: new MeshStandardMaterial({ color: "#1d1e21", metalness: 0.4, roughness: 0.7 }),
    Keys: new MeshStandardMaterial({ color: "#0c0d0f", metalness: 0.1, roughness: 0.55 }),
    Trackpad: new MeshPhysicalMaterial({ color: "#6f7279", metalness: 0.85, roughness: 0.26, clearcoat: 0.6 }),
    Bezel: new MeshPhysicalMaterial({ color: "#050506", metalness: 0, roughness: 0.12, clearcoat: 1 }),
    Screen: screenMat,
    // Isotipo negro metálico, pulido: refleja el estudio sin perder su forma.
    Logo: new MeshStandardMaterial({ color: "#0e0f11", metalness: 0.9, roughness: 0.3, envMapIntensity: 0.45 }),
    Rubber: new MeshStandardMaterial({ color: "#121314", roughness: 0.9 }),
    Hinge: new MeshStandardMaterial({ color: "#2b2c30", metalness: 0.9, roughness: 0.35 }),
  };
  gltf.scene.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const name = (m.material as { name?: string }).name ?? "";
    if (materials[name]) m.material = materials[name];
  });

  // Sombra de contacto suave (textura difusa generada; sin mapas de sombra en tiempo real).
  const shadowTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(128, 128, 10, 128, 128, 128);
    grad.addColorStop(0, "rgba(0,0,0,0.55)");
    grad.addColorStop(0.55, "rgba(0,0,0,0.22)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    return new CanvasTexture(c);
  })();
  const shadowMat = new MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, toneMapped: false });
  const shadow = new Mesh(new PlaneGeometry(1, 1), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.006;
  shadow.scale.set(3.126 * 1.22, 2.212 * 1.32, 1);
  rig.add(shadow);

  // Pantalla: primero la versión ligera; la nítida cuando se pide (antes de verse de cerca).
  const loader = new TextureLoader();
  const prepare = (t: Texture) => {
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  };
  let highRequested = false;
  loader.load(screenUrls.low, (t) => {
    if (screenMat.map) return; // ya llegó la nítida
    screenMat.map = prepare(t);
    screenMat.needsUpdate = true;
    request();
  });
  const upgradeScreen = () => {
    if (highRequested) return;
    highRequested = true;
    loader.load(screenUrls.high, (t) => {
      screenMat.map?.dispose();
      screenMat.map = prepare(t);
      screenMat.needsUpdate = true;
      request();
    });
  };

  // ── Cámara y poses ────────────────────────────────────────────────────────────────────────
  const screenCenter = new Vector3();
  const screenNormal = new Vector3();
  const tmp = new Vector3();
  const target = new Vector3();
  const pos = new Vector3();
  let aspect = 1;

  /** Distancia para que un objeto de w × h quepa en el encuadre ocupando `fill`. */
  const fit = (w: number, h: number, fill: number) => {
    const t = Math.tan(MathUtils.degToRad(camera.fov / 2));
    return Math.max(h / (2 * t), w / (2 * t * aspect)) / fill;
  };
  /**
   * Distancia final del acercamiento: en horizontal la pantalla cubre todo el encuadre (sin marco);
   * en vertical ocupa todo el ancho, para no recortar la web a una franja.
   */
  const cover = () => {
    const t = Math.tan(MathUtils.degToRad(camera.fov / 2));
    const byH = SCREEN.h / (2 * t);
    const byW = SCREEN.w / (2 * t * aspect);
    return (aspect < 1 ? byW : Math.min(byH, byW)) * 0.998;
  };

  let progress = 0;
  function pose(p: number) {
    // Giro de 360° (0,15–0,45) y apertura por la bisagra (0,45–0,75).
    rig.rotation.y = inOut(seg(p, 0.15, 0.45)) * Math.PI * 2;
    const open = inOut(seg(p, 0.45, 0.75));
    lid.rotation.x = -MathUtils.degToRad(OPEN_DEG) * open;
    inner.forEach((o) => (o.visible = open > 0.004));
    // La sombra se alarga un poco hacia atrás al abrir la tapa.
    shadow.scale.z = 2.212 * (1.32 + 0.4 * open);
    shadow.position.z = -0.25 * open;
    shadowMat.opacity = 0.75 - 0.2 * open;

    // Pantalla: se enciende al terminar de abrir.
    const on = smooth(seg(p, 0.66, 0.8));
    screenMat.color.setScalar(on);

    // Centro y normal de la pantalla en el mundo (sigue a la tapa).
    gltf.scene.updateMatrixWorld(true);
    const scr = lid.getObjectByName("Screen") as Object3D;
    scr.getWorldPosition(screenCenter);
    screenNormal.set(0, -1, 0).transformDirection(scr.matrixWorld);

    // Encuadres por fase (elevación en grados, distancia, punto de mira).
    const closedTarget = CLOSED_TARGET;
    const portrait = aspect < 1;
    const dTop = fit(3.126, 2.212, portrait ? 0.82 : 0.5);
    const dSide = fit(3.4, 2.2, portrait ? 0.8 : 0.56);
    const dFront = fit(3.3, 2.9, portrait ? 0.78 : 0.62);
    const mid = tmp.copy(screenCenter).multiplyScalar(0.55);
    const elevNormal = MathUtils.radToDeg(Math.asin(MathUtils.clamp(screenNormal.y, -1, 1)));

    let elev: number;
    let dist: number;
    if (p < 0.15) {
      elev = 89.5;
      dist = dTop;
      target.copy(closedTarget);
    } else if (p < 0.45) {
      const t = inOut(seg(p, 0.15, 0.45));
      elev = MathUtils.lerp(89.5, 24, t);
      dist = MathUtils.lerp(dTop, dSide, t);
      target.copy(closedTarget);
    } else if (p < 0.75) {
      const t = inOut(seg(p, 0.45, 0.75));
      elev = MathUtils.lerp(24, 15, t);
      dist = MathUtils.lerp(dSide, dFront, t);
      target.copy(closedTarget).lerp(mid, t);
    } else if (p < 0.9) {
      const t = inOut(seg(p, 0.75, 0.9));
      elev = MathUtils.lerp(15, elevNormal, t);
      dist = dFront;
      target.copy(mid).lerp(screenCenter, t);
    } else {
      const t = inOut(seg(p, 0.9, 1));
      elev = elevNormal;
      dist = MathUtils.lerp(dFront, cover(), t);
      target.copy(screenCenter);
    }

    // De frente la cámara se alinea con la normal de la pantalla; antes, órbita por elevación.
    const e = MathUtils.degToRad(elev);
    pos.set(0, Math.sin(e), Math.cos(e)).multiplyScalar(dist).add(target);
    camera.position.copy(pos);
    // Vista cenital (89,5°): "arriba" de la imagen es el fondo de la laptop, la bisagra.
    camera.lookAt(target);
  }

  // ── Render bajo demanda con interpolación suave ────────────────────────────────────────────
  let goal = 0;
  let raf = 0;
  let last = 0;
  let first = true;
  let slow = 0;
  function frame(now: number) {
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    // Seguimiento críticamente amortiguado: sin saltos aunque el scroll llegue a tirones.
    progress += (goal - progress) * (1 - Math.exp(-dt * 9));
    if (Math.abs(goal - progress) < 0.0004) progress = goal;
    pose(progress);
    renderer.render(scene, camera);
    if (first) {
      first = false;
      onFirstFrame();
    }
    // Si un fotograma tarda más de ~28 ms varias veces seguidas, se baja la resolución.
    if (dt > 0.028) slow++;
    else slow = Math.max(0, slow - 1);
    if (slow > 12 && dprCap > 1) {
      dprCap = Math.max(1, dprCap - 0.25);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, dprCap));
      resize();
      slow = 0;
    }
    raf = progress === goal ? 0 : requestAnimationFrame(frame);
    if (!raf) last = 0;
  }
  function request() {
    if (!raf) raf = requestAnimationFrame(frame);
  }

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    aspect = w / h;
    camera.aspect = aspect;
    // En vertical se abre el campo de visión para que la laptop no quede diminuta.
    camera.fov = aspect < 1 ? 40 : mobile ? 34 : 28;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    request();
  }

  resize();
  pose(0);
  request();

  return {
    setProgress(p) {
      goal = clamp01(p);
      if (goal > 0.55) upgradeScreen();
      request();
    },
    resize,
    upgradeScreen,
    dispose() {
      cancelAnimationFrame(raf);
      renderer.dispose();
      env.dispose();
      shadowTex.dispose();
      screenMat.map?.dispose();
      Object.values(materials).forEach((m) => m.dispose());
      gltf.scene.traverse((o) => (o as Mesh).geometry?.dispose());
      scene.background = new Color(0xffffff);
    },
  };
}
