import {
  ACESFilmicToneMapping,
  CanvasTexture,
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
  VideoTexture,
  WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/**
 * Escena de la intro 3D: la laptop (public/intro3d/laptop.glb, generada con
 * scripts/build-laptop-glb.mjs) en un estudio blanco. Es la misma laptop del hero: al final aterriza
 * exactamente sobre la del hero (misma posición y tamaño en pantalla, con el primer fotograma de su
 * video) y la intro se funde con él. Todo depende de un número, el progreso del scroll (0–1):
 *   0–0,15 cerrada, vista desde arriba (isotipo) · 0,15–0,45 giro de 360° en Y · 0,45–0,75 apertura
 *   por la bisagra · 0,75–0,90 de frente, se enciende la pantalla · 0,90–1 acercamiento hasta el hero.
 * Se renderiza solo cuando el progreso cambia (sin bucle permanente).
 */

/** Medidas del modelo (unidades de 10 cm): deben coincidir con scripts/build-laptop-glb.mjs. */
const W = 3.126;
const D = 1.83;
const HB = 0.093;
const OPEN_DEG = 90; // como la laptop del hero: tapa vertical
const CLOSED_TARGET = new Vector3(0, 0.05, 0);

/** Laptop del hero (su tapa), medida en el DOM: centro y ancho en px, con el hero arriba del todo. */
export type HeroLidRect = { cx: number; cy: number; w: number };

export type LaptopScene = {
  setProgress: (p: number) => void;
  /** Con la intro ya fundida en el hero no se dibuja nada (el video sigue en el hero). */
  setVisible: (v: boolean) => void;
  resize: () => void;
  dispose: () => void;
};

type Options = {
  canvas: HTMLCanvasElement;
  modelUrl: string;
  screenUrl: string;
  /** El video de la laptop del hero: la pantalla 3D lo muestra en vivo (es la misma laptop). */
  screenVideo: HTMLVideoElement | null;
  mobile: boolean;
  heroLid: () => HeroLidRect | null;
  onFirstFrame: () => void;
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const seg = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
const smooth = (t: number) => t * t * (3 - 2 * t);
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export async function createLaptopScene({ canvas, modelUrl, screenUrl, screenVideo, mobile, heroLid, onFirstFrame }: Options): Promise<LaptopScene> {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  // Nitidez completa (hasta 2×); baja sola si los fotogramas tardan demasiado.
  let dprCap = 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, dprCap));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setClearColor(0xffffff, 0);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.035).texture;
  scene.environment = env;
  pmrem.dispose();

  // Luz de estudio: clave suave arriba a la izquierda, contraluz para los cantos y relleno blanco.
  const key = new DirectionalLight(0xffffff, 1.5);
  key.position.set(-3, 6, 5);
  const rim = new DirectionalLight(0xffffff, 0.9);
  rim.position.set(4, 3, -6);
  scene.add(key, rim, new HemisphereLight(0xffffff, 0xdedfe2, 0.5));

  // Plano cercano lejos de 0: más precisión de profundidad (sin parpadeos entre capas finas).
  const camera = new PerspectiveCamera(28, 1, 0.5, 80);

  // ── Modelo ────────────────────────────────────────────────────────────────────────────────
  const gltf = await new GLTFLoader().loadAsync(modelUrl);
  const laptop = gltf.scene.getObjectByName("Laptop") ?? gltf.scene;
  const lid = laptop.getObjectByName("Lid") as Object3D;
  const screenObj = laptop.getObjectByName("Screen") as Object3D;
  // Con la tapa cerrada el interior no se ve: se omite (menos trabajo y sin filtraciones entre capas).
  const inner = ["Keys", "KeyboardWell", "Trackpad", "Bezel", "Screen"].map((n) => laptop.getObjectByName(n)).filter(Boolean) as Object3D[];
  const rig = new Group(); // gira en Y alrededor del centro de la base
  rig.add(gltf.scene);
  scene.add(rig);

  const screenMat = new MeshBasicMaterial({ color: 0x000000, toneMapped: false });
  const materials: Record<string, MeshStandardMaterial | MeshPhysicalMaterial | MeshBasicMaterial> = {
    // Aluminio gris espacial: acabado fino, reflejos suaves del estudio.
    Aluminum: new MeshPhysicalMaterial({ color: "#5a5d63", metalness: 1, roughness: 0.34, clearcoat: 0.35, clearcoatRoughness: 0.35 }),
    KeyboardWell: new MeshStandardMaterial({ color: "#1b1c1f", metalness: 0.4, roughness: 0.65 }),
    Keys: new MeshStandardMaterial({ color: "#0d0e10", metalness: 0.15, roughness: 0.5 }),
    Trackpad: new MeshPhysicalMaterial({ color: "#64676d", metalness: 0.9, roughness: 0.24, clearcoat: 0.7 }),
    // Marco: el mismo negro de la laptop del hero.
    Bezel: new MeshPhysicalMaterial({ color: "#0d0d0f", metalness: 0, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.12 }),
    Screen: screenMat,
    // Isotipo negro metálico.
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
  // Capas que van casi pegadas a otra superficie: siempre por delante, sin parpadeo.
  for (const [name, units] of [["Bezel", -2], ["Screen", -4], ["Logo", -2], ["Trackpad", -2], ["KeyboardWell", -1]] as const) {
    const m = materials[name];
    m.polygonOffset = true;
    m.polygonOffsetFactor = units;
    m.polygonOffsetUnits = units;
  }

  // Sombra de contacto suave (textura difusa generada; sin mapas de sombra en tiempo real).
  const shadowTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(128, 128, 10, 128, 128, 128);
    grad.addColorStop(0, "rgba(0,0,0,0.5)");
    grad.addColorStop(0.55, "rgba(0,0,0,0.2)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    return new CanvasTexture(c);
  })();
  const shadowMat = new MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, toneMapped: false });
  const shadow = new Mesh(new PlaneGeometry(1, 1), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.006;
  rig.add(shadow);

  // Pantalla: el video de la laptop del hero en vivo; sin video, su póster (el primer fotograma).
  // Cada fotograma nuevo del video pide un render (no hay bucle permanente).
  let poster: Texture | null = null;
  const videoTex = screenVideo ? new VideoTexture(screenVideo) : null;
  if (videoTex) videoTex.colorSpace = SRGBColorSpace;
  else
    new TextureLoader().load(screenUrl, (t) => {
      t.colorSpace = SRGBColorSpace;
      t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      poster = t;
      request();
    });
  // Con video, la pantalla usa siempre su textura (su primer fotograma es el póster): cambiar entre
  // textura de video e imagen obliga a compilar otro shader y provoca un tirón al abrir o cerrar.
  // El póster solo se usa si no hay video (hasta tener datos, la textura de video se ve negra, y la
  // pantalla aún está apagada).
  const pickScreen = () => {
    const map = videoTex ?? poster;
    if (screenMat.map !== map) {
      if (!screenMat.map !== !map) screenMat.needsUpdate = true;
      screenMat.map = map;
    }
  };
  type FrameVideo = HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number; cancelVideoFrameCallback?: (h: number) => void };
  const vid = screenVideo as FrameVideo | null;
  let vfc = 0;
  let videoTimer = 0;
  const onVideoFrame = () => {
    if (screenOn && visible) needFrame();
    vfc = vid?.requestVideoFrameCallback?.(onVideoFrame) ?? 0;
  };
  if (vid?.requestVideoFrameCallback) vfc = vid.requestVideoFrameCallback(onVideoFrame);
  else if (vid) videoTimer = window.setInterval(() => !vid.paused && screenOn && visible && needFrame(), 1000 / 30);
  const onVideoState = () => request();
  vid?.addEventListener("playing", onVideoState);
  vid?.addEventListener("seeked", onVideoState);
  vid?.addEventListener("loadeddata", onVideoState);
  let screenOn = false;
  let visible = true;

  // ── Cámara ────────────────────────────────────────────────────────────────────────────────
  const screenCenter = new Vector3();
  const mid = new Vector3();
  const target = new Vector3();
  const pos = new Vector3();
  const tmp = new Vector3();
  let vw = 1;
  let vh = 1;
  let aspect = 1;
  let lidRect: HeroLidRect | null = null;

  /** Distancia para que un objeto de w × h quepa en el encuadre ocupando `fill`. */
  const fit = (w: number, h: number, fill: number) => {
    const t = Math.tan(MathUtils.degToRad(camera.fov / 2));
    return Math.max(h / (2 * t), w / (2 * t * aspect)) / fill;
  };
  const orbit = (elev: number, dist: number, at: Vector3, out: Vector3) => {
    const e = MathUtils.degToRad(elev);
    return out.set(0, Math.sin(e), Math.cos(e)).multiplyScalar(dist).add(at);
  };

  /**
   * Pose final: la laptop ocupa en pantalla el mismo lugar y tamaño que la del hero. Cámara a la
   * altura de la base mirando de frente (como el dibujo del hero) y desplazamiento de encuadre
   * para poner la tapa sobre la del hero.
   */
  const final = { pos: new Vector3(), target: new Vector3(), offX: 0, offY: 0, dist: 0, ok: false };
  function solveFinal() {
    final.ok = false;
    if (!lidRect || lidRect.w < 40) return;
    const t = Math.tan(MathUtils.degToRad(camera.fov / 2));
    const dist = (W * vh) / (2 * t * lidRect.w);
    final.dist = dist;
    final.target.set(0, HB + 0.004, screenCenter.z);
    final.pos.set(0, HB + 0.004, screenCenter.z + dist);
    camera.position.copy(final.pos);
    camera.lookAt(final.target);
    camera.clearViewOffset();
    camera.updateMatrixWorld();
    // Centro de la tapa: el de la pantalla, corrido hacia la bisagra por el marco inferior más alto.
    const lidCenter = tmp.copy(screenCenter);
    lidCenter.y -= (W * (2.1 - 1.25)) / 84 / 2;
    lidCenter.project(camera);
    final.offX = (lidCenter.x * 0.5 + 0.5) * vw - lidRect.cx;
    final.offY = (-lidCenter.y * 0.5 + 0.5) * vh - lidRect.cy;
    final.ok = true;
  }

  const front = { pos: new Vector3(), target: new Vector3() };
  function pose(p: number) {
    // Giro de 360° (0,15–0,45) y apertura por la bisagra (0,45–0,75).
    rig.rotation.y = inOut(seg(p, 0.15, 0.45)) * Math.PI * 2;
    const open = inOut(seg(p, 0.45, 0.75));
    lid.rotation.x = -MathUtils.degToRad(OPEN_DEG) * open;
    inner.forEach((o) => (o.visible = open > 0.004));
    shadow.scale.set(W * 1.22, D * (1.32 + 0.45 * open), 1);
    shadow.position.z = -0.22 * open;
    shadowMat.opacity = 0.75 - 0.2 * open;

    // Pantalla: se enciende al terminar de abrir.
    const light = smooth(seg(p, 0.5, 0.6));
    screenMat.color.setScalar(light);
    screenOn = light > 0;
    pickScreen();

    gltf.scene.updateMatrixWorld(true);
    screenObj.getWorldPosition(screenCenter);

    const portrait = aspect < 1;
    const dTop = fit(W, D, portrait ? 0.82 : 0.5);
    const dSide = fit(3.4, 2, portrait ? 0.8 : 0.56);
    // De frente queda algo más lejos que la laptop del hero: el último tramo es un acercamiento.
    const dFront = final.ok ? final.dist / 0.8 : fit(3.3, 2.6, portrait ? 0.8 : 0.6);
    mid.copy(screenCenter).multiplyScalar(0.55);

    let offX = 0;
    let offY = 0;
    if (p < 0.15) {
      orbit(89.5, dTop, CLOSED_TARGET, pos);
      target.copy(CLOSED_TARGET);
    } else if (p < 0.45) {
      const t = inOut(seg(p, 0.15, 0.45));
      orbit(MathUtils.lerp(89.5, 24, t), MathUtils.lerp(dTop, dSide, t), CLOSED_TARGET, pos);
      target.copy(CLOSED_TARGET);
    } else if (p < 0.75) {
      const t = inOut(seg(p, 0.45, 0.75));
      target.copy(CLOSED_TARGET).lerp(mid, t);
      orbit(MathUtils.lerp(24, 14, t), MathUtils.lerp(dSide, dFront, t), target, pos);
    } else {
      // De frente (0,75–0,90) y acercamiento hasta la laptop del hero (0,90–1).
      const t = inOut(seg(p, 0.75, 0.9));
      front.target.copy(mid).lerp(screenCenter, t);
      orbit(MathUtils.lerp(14, 6, t), dFront, front.target, front.pos);
      const k = inOut(seg(p, 0.9, 1));
      if (k > 0 && final.ok) {
        pos.copy(front.pos).lerp(final.pos, k);
        target.copy(front.target).lerp(final.target, k);
        offX = final.offX * k;
        offY = final.offY * k;
      } else {
        pos.copy(front.pos);
        target.copy(front.target);
      }
    }

    camera.position.copy(pos);
    camera.lookAt(target);
    if (offX || offY) camera.setViewOffset(vw, vh, offX, offY, vw, vh);
    else camera.clearViewOffset();
  }

  // ── Render bajo demanda con interpolación suave ────────────────────────────────────────────
  let progress = 0;
  let goal = 0;
  let raf = 0;
  let last = 0;
  let first = true;
  let slow = 0;
  function frame(now: number) {
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    // Seguimiento críticamente amortiguado: sin saltos aunque el scroll llegue a tirones.
    progress += (goal - progress) * (1 - Math.exp(-dt * 10));
    if (Math.abs(goal - progress) < 0.0003) progress = goal;
    pose(progress);
    renderer.render(scene, camera);
    if (first) {
      first = false;
      onFirstFrame();
    }
    // Si los fotogramas tardan más de ~24 ms de forma sostenida, se baja la resolución.
    if (dt > 0.024) slow++;
    else slow = Math.max(0, slow - 1);
    if (slow > 10 && dprCap > 1) {
      dprCap = Math.max(1, dprCap - 0.25);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, dprCap));
      slow = 0;
    }
    raf = progress === goal ? 0 : requestAnimationFrame(frame);
    if (!raf) last = 0;
  }
  function request() {
    if (!raf) raf = requestAnimationFrame(frame);
  }
  /** Un render más aunque el progreso no cambie (fotograma nuevo del video). */
  function needFrame() {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      pose(progress);
      renderer.render(scene, camera);
    });
  }

  function resize() {
    vw = canvas.clientWidth || window.innerWidth;
    vh = canvas.clientHeight || window.innerHeight;
    aspect = vw / vh;
    camera.aspect = aspect;
    // En vertical se abre el campo de visión para que la laptop no quede diminuta.
    camera.fov = aspect < 1 ? 40 : mobile ? 32 : 28;
    camera.updateProjectionMatrix();
    renderer.setSize(vw, vh, false);
    // La pose final se resuelve con la laptop de frente y la tapa abierta del todo.
    lidRect = heroLid();
    const keepRot = rig.rotation.y;
    const keepLid = lid.rotation.x;
    rig.rotation.y = 0;
    lid.rotation.x = -MathUtils.degToRad(OPEN_DEG);
    gltf.scene.updateMatrixWorld(true);
    screenObj.getWorldPosition(screenCenter);
    solveFinal();
    rig.rotation.y = keepRot;
    lid.rotation.x = keepLid;
    request();
  }

  // Shaders compilados de antemano (con todo visible y la pantalla con su textura): sin compilaciones
  // síncronas a mitad del recorrido, que se notan como un tirón al abrir la laptop.
  renderer.debug.checkShaderErrors = false;
  inner.forEach((o) => (o.visible = true));
  if (videoTex) screenMat.map = videoTex;
  screenMat.needsUpdate = true;
  resize();
  pose(0.85);
  inner.forEach((o) => (o.visible = true));
  // En paralelo donde el navegador lo permite (KHR_parallel_shader_compile); si no, de una vez aquí.
  if (renderer.extensions.has("KHR_parallel_shader_compile")) await renderer.compileAsync(scene, camera).catch(() => undefined);
  else renderer.compile(scene, camera);
  pose(0);
  request();

  return {
    setProgress(p) {
      goal = clamp01(p);
      request();
    },
    setVisible(v) {
      visible = v;
      if (v) request();
    },
    resize,
    dispose() {
      cancelAnimationFrame(raf);
      if (vfc) vid?.cancelVideoFrameCallback?.(vfc);
      window.clearInterval(videoTimer);
      vid?.removeEventListener("playing", onVideoState);
      vid?.removeEventListener("seeked", onVideoState);
      vid?.removeEventListener("loadeddata", onVideoState);
      videoTex?.dispose();
      poster?.dispose();
      renderer.dispose();
      env.dispose();
      shadowTex.dispose();
      Object.values(materials).forEach((m) => m.dispose());
      gltf.scene.traverse((o) => (o as Mesh).geometry?.dispose());
    },
  };
}
