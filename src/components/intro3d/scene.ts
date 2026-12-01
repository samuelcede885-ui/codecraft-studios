import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  BackSide,
  Box3,
  BoxGeometry,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector3,
  VideoTexture,
  WebGLRenderer,
  WebGLRenderTarget,
  type Material,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { HorizontalBlurShader } from "three/examples/jsm/shaders/HorizontalBlurShader.js";
import { VerticalBlurShader } from "three/examples/jsm/shaders/VerticalBlurShader.js";
import { FINAL_DIST, LAPTOP, OPEN_DEG } from "./dimensions";

/**
 * Escena de la intro 3D: la laptop de Fary Labs (public/intro3d/laptop.glb) en un estudio blanco,
 * iluminada con un entorno HDR de estudio (cajas de luz de alta intensidad en una sala clara,
 * generado aquí y filtrado con PMREM) y una sombra de contacto calculada en cada pose. No anima por sí misma: LaptopIntro la mueve con una única
 * timeline de GSAP (ScrollTrigger) a través de `setState`, y solo se dibuja cuando algo cambia.
 * Es la misma laptop del hero: en la pose final queda exactamente sobre su render fijo.
 */

/** Estado que anima la timeline. Todo en 0–1 salvo la elevación (grados) y `frame` (0–3). */
export type LaptopState = {
  /** Giro (0 → 1 recorre de rotStart a rotEnd). */
  rot: number;
  /** Apertura de la tapa. */
  open: number;
  /** Elevación de la cámara en grados (89,5 = cenital). */
  elev: number;
  /** Encuadre: 0 cenital · 1 tres cuartos · 2 abriendo · 3 de frente (interpolado). */
  frame: number;
  /** Punto de mira: 0 centro de la base · 1 entre base y pantalla · 2 centro de la pantalla. */
  aim: number;
  /** Pantalla encendida. */
  light: number;
  /** Aterrizaje sobre la laptop del hero. */
  land: number;
};

/** Pantalla de la laptop del hero en px de la ventana, con el hero arriba del todo. */
export type HeroScreenRect = { cx: number; cy: number; w: number };

export type DeviceTier = { dpr: number; antialias: boolean; shadow: number };

export type LaptopScene = {
  setState: (s: LaptopState) => void;
  resize: () => void;
  /** Con la intro ya fundida en el hero no se dibuja nada. */
  setVisible: (v: boolean) => void;
  /** Render fijo de la pose final (para generar la imagen del hero). */
  still: (width: number, height: number) => { screen: { x: number; y: number; w: number; h: number } };
  dispose: () => void;
};

type Options = {
  canvas: HTMLCanvasElement;
  modelUrl: string;
  screenUrl: string;
  screenVideo: HTMLVideoElement | null;
  tier: DeviceTier;
  /** Giro inicial y final (rad). En vertical la laptop empieza a lo largo de la pantalla. */
  rotStart: number;
  rotEnd: number;
  heroScreen: () => HeroScreenRect | null;
  onFirstFrame: () => void;
};

const CLOSED_TARGET = new Vector3(0, 0.05, 0);
const lerp = MathUtils.lerp;
const piece = (v: number, values: number[]) => {
  const i = Math.min(values.length - 2, Math.max(0, Math.floor(v)));
  return lerp(values[i], values[i + 1], Math.min(1, Math.max(0, v - i)));
};

export async function createLaptopScene(o: Options): Promise<LaptopScene> {
  const { canvas, tier } = o;
  const renderer = new WebGLRenderer({ canvas, antialias: tier.antialias, alpha: true, powerPreference: "high-performance" });
  let dprCap = tier.dpr;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, dprCap));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.setClearColor(0xffffff, 0);
  renderer.debug.checkShaderErrors = false;

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.5, 80);

  // ── Recursos: modelo (Meshopt) y HDRI de estudio, en paralelo ─────────────────────────────────
  const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await gltfLoader.loadAsync(o.modelUrl);
  const pmrem = new PMREMGenerator(renderer);
  const studio = studioScene();
  const env = pmrem.fromScene(studio, 0.02).texture;
  pmrem.dispose();
  studio.traverse((obj) => (obj as Mesh).geometry?.dispose());
  scene.environment = env;
  scene.environmentIntensity = 1;

  const laptop = gltf.scene.getObjectByName("Laptop") ?? gltf.scene;
  const lid = laptop.getObjectByName("Lid") as Object3D;
  const screenObj = laptop.getObjectByName("Screen") as Mesh;
  const inner = ["Keys", "KeyboardWell", "Trackpad", "Glass", "Screen", "Camera", "GrilleL", "GrilleR"]
    .map((n) => laptop.getObjectByName(n))
    .filter(Boolean) as Object3D[];
  const rig = new Group();
  rig.add(gltf.scene);
  scene.add(rig);

  // ── Materiales PBR ────────────────────────────────────────────────────────────────────────
  const grilleTex = dotsTexture();
  const screenMat = new MeshBasicMaterial({ color: 0x000000, toneMapped: false });
  const materials: Record<string, Material> = {
    // Aluminio gris espacial, microgranallado: reflejos amplios y suaves, sin brillo de espejo.
    Aluminum: new MeshPhysicalMaterial({ color: "#8c8e93", metalness: 1, roughness: 0.34, clearcoat: 0.1, clearcoatRoughness: 0.5 }),
    KeyboardWell: new MeshStandardMaterial({ color: "#0d0e10", metalness: 0.2, roughness: 0.7 }),
    Keys: new MeshPhysicalMaterial({ color: "#16171a", metalness: 0.05, roughness: 0.55, clearcoat: 0.15, clearcoatRoughness: 0.6 }),
    Grille: new MeshStandardMaterial({ color: "#8c8e93", metalness: 1, roughness: 0.4, map: grilleTex }),
    Trackpad: new MeshPhysicalMaterial({ color: "#6e7075", metalness: 0.85, roughness: 0.3, clearcoat: 0.35, clearcoatRoughness: 0.25 }),
    // Vidrio negro de borde a borde.
    Glass: new MeshPhysicalMaterial({ color: "#050506", metalness: 0, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03 }),
    Screen: screenMat,
    // Isotipo negro metálico brillante.
    Logo: new MeshPhysicalMaterial({ color: "#08080a", metalness: 1, roughness: 0.12, clearcoat: 0.5, clearcoatRoughness: 0.08 }),
    Rubber: new MeshStandardMaterial({ color: "#1b1b1c", roughness: 0.9 }),
    Hinge: new MeshStandardMaterial({ color: "#1f2023", metalness: 0.7, roughness: 0.32 }),
    Port: new MeshStandardMaterial({ color: "#060607", roughness: 0.85 }),
    Camera: new MeshPhysicalMaterial({ color: "#0b0d14", metalness: 0.4, roughness: 0.15, clearcoat: 1 }),
  };
  gltf.scene.traverse((obj) => {
    const m = obj as Mesh;
    if (!m.isMesh) return;
    const name = (m.material as { name?: string }).name ?? "";
    if (materials[name]) m.material = materials[name];
  });
  // Capas casi pegadas a otra superficie: siempre por delante, sin parpadeo.
  for (const [name, units] of [["Glass", -2], ["Screen", -4], ["Camera", -5], ["Logo", -2], ["Trackpad", -2], ["KeyboardWell", -1], ["Grille", -2]] as const) {
    const m = materials[name];
    m.polygonOffset = true;
    m.polygonOffsetFactor = units;
    m.polygonOffsetUnits = units;
  }
  // Reflejo del vidrio sobre la pantalla: una capa aditiva que solo suma los reflejos del estudio.
  const screenGlass = new Mesh(
    screenObj.geometry,
    new MeshPhysicalMaterial({ color: 0x000000, roughness: 0.42, metalness: 0, transparent: true, blending: AdditiveBlending, depthWrite: false, envMapIntensity: 0.08, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }),
  );
  screenGlass.name = "ScreenGlass";
  screenGlass.position.copy(screenObj.position);
  screenObj.parent!.add(screenGlass);
  inner.push(screenGlass);

  // ── Pantalla: el mismo <video> del hero (es la misma laptop); sin video, su póster ─────────
  let poster: Texture | null = null;
  const videoTex = o.screenVideo ? new VideoTexture(o.screenVideo) : null;
  // Nitidez de la pantalla: con la tapa inclinada o lejos, la imagen se reduce mucho. Sin mipmaps
  // se muestrea "a saltos" (se ve pixelada y titila); con mipmaps + anisotropía se ve limpia.
  const sharpen = (t: Texture) => {
    t.colorSpace = SRGBColorSpace;
    t.generateMipmaps = true;
    t.minFilter = LinearMipmapLinearFilter;
    t.magFilter = LinearFilter;
    t.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  };
  if (videoTex) sharpen(videoTex);
  else
    new TextureLoader().load(o.screenUrl, (t) => {
      sharpen(t);
      poster = t;
      screenMat.map = t;
      screenMat.needsUpdate = true;
      requestRender();
    });
  if (videoTex) screenMat.map = videoTex;

  // ── Sombra de contacto (como una foto de producto): profundidad vista desde el suelo, difuminada ─
  const SH_SIZE = 6;
  const SH_HEIGHT = 1.4;
  const shadowRT = new WebGLRenderTarget(tier.shadow, tier.shadow);
  shadowRT.texture.generateMipmaps = false;
  const blurRT = new WebGLRenderTarget(tier.shadow, tier.shadow);
  blurRT.texture.generateMipmaps = false;
  const shadowCam = new OrthographicCamera(-SH_SIZE / 2, SH_SIZE / 2, SH_SIZE / 2, -SH_SIZE / 2, 0, SH_HEIGHT);
  shadowCam.rotation.x = Math.PI / 2; // mira hacia arriba desde el suelo
  shadowCam.position.y = -0.006;
  const depthMat = new MeshDepthMaterial();
  depthMat.onBeforeCompile = (shader) => {
    shader.uniforms.darkness = { value: 1.15 };
    shader.fragmentShader = `uniform float darkness;\n${shader.fragmentShader.replace(
      "gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );",
      "gl_FragColor = vec4( vec3( 0.0 ), ( 1.0 - fragCoordZ ) * darkness );",
    )}`;
  };
  depthMat.depthTest = depthMat.depthWrite = false;
  const blurH = new ShaderMaterial({ ...HorizontalBlurShader, depthTest: false });
  const blurV = new ShaderMaterial({ ...VerticalBlurShader, depthTest: false });
  const blurPlane = new Mesh(new PlaneGeometry(), blurH);
  const blurScene = new Scene();
  blurScene.add(blurPlane);
  const blurCam = new OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0, 1);
  blurCam.position.z = 0.5;
  const shadowMat = new MeshBasicMaterial({ map: shadowRT.texture, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false });
  const shadowPlane = new Mesh(new PlaneGeometry(SH_SIZE, SH_SIZE).rotateX(Math.PI / 2), shadowMat);
  shadowPlane.scale.y = -1; // el render se ve desde abajo: espejo para que coincida
  shadowPlane.position.y = -0.006;
  shadowPlane.renderOrder = -1;
  scene.add(shadowPlane);

  function blur(amount: number) {
    blurPlane.material = blurH;
    blurH.uniforms.tDiffuse.value = shadowRT.texture;
    blurH.uniforms.h.value = amount / 256;
    renderer.setRenderTarget(blurRT);
    renderer.render(blurScene, blurCam);
    blurPlane.material = blurV;
    blurV.uniforms.tDiffuse.value = blurRT.texture;
    blurV.uniforms.v.value = amount / 256;
    renderer.setRenderTarget(shadowRT);
    renderer.render(blurScene, blurCam);
  }
  function renderShadow() {
    const bg = scene.background;
    const env0 = scene.environment;
    scene.background = null;
    scene.environment = null;
    scene.overrideMaterial = depthMat;
    shadowPlane.visible = false;
    const prevClear = renderer.getClearAlpha();
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(shadowRT);
    renderer.clear();
    renderer.render(scene, shadowCam);
    scene.overrideMaterial = null;
    blur(2.2);
    blur(0.9);
    renderer.setRenderTarget(null);
    renderer.setClearAlpha(prevClear);
    shadowPlane.visible = true;
    scene.background = bg;
    scene.environment = env0;
  }

  // ── Cámara y poses ──────────────────────────────────────────────────────────────────────────
  const screenCenter = new Vector3();
  const normal = new Vector3();
  const target = new Vector3();
  const pos = new Vector3();
  const tmp = new Vector3();
  const tmp2 = new Vector3();
  let vw = 1;
  let vh = 1;
  let aspect = 1;
  let baseFov = 30;
  const final = { ok: false, dist: 10, offX: 0, offY: 0 };
  const W = LAPTOP.W;
  const D = LAPTOP.D;

  const fit = (w: number, h: number, fill: number) => {
    const t = Math.tan(MathUtils.degToRad(baseFov / 2));
    return Math.max(h / (2 * t), w / (2 * t * aspect)) / fill;
  };

  /** Pantalla con la tapa abierta del todo y de frente (para la pose final). */
  function openScreen() {
    const r = rig.rotation.y;
    const l = lid.rotation.x;
    rig.rotation.y = o.rotEnd;
    lid.rotation.x = -MathUtils.degToRad(OPEN_DEG);
    gltf.scene.updateMatrixWorld(true);
    screenObj.getWorldPosition(screenCenter);
    normal.set(0, -1, 0).transformDirection(screenObj.matrixWorld);
    rig.rotation.y = r;
    lid.rotation.x = l;
    gltf.scene.updateMatrixWorld(true);
  }

  /**
   * Pose final: la pantalla 3D ocupa en la ventana el mismo lugar y tamaño que la pantalla de la
   * laptop del hero. Misma dirección de mirada que su render fijo (perpendicular a la pantalla),
   * mismo campo de visión que el resto del recorrido (sin efecto de zoom de distancia) y un
   * desplazamiento de encuadre para colocarla.
   */
  function solveFinal() {
    const rect = o.heroScreen();
    final.ok = false;
    if (!rect || rect.w < 40) return;
    openScreen();
    const t = Math.tan(MathUtils.degToRad(baseFov / 2));
    final.dist = (LAPTOP.SW * vh) / (2 * t * rect.w);
    final.offX = vw / 2 - rect.cx;
    final.offY = vh / 2 - rect.cy;
    final.ok = true;
  }

  let state: LaptopState = { rot: 0, open: 0, elev: 89.5, frame: 0, aim: 0, light: 0, land: 0 };
  function pose() {
    const s = state;
    rig.rotation.y = lerp(o.rotStart, o.rotEnd, s.rot);
    lid.rotation.x = -MathUtils.degToRad(OPEN_DEG) * s.open;
    inner.forEach((m) => (m.visible = s.open > 0.003));
    screenMat.color.setScalar(s.light);
    gltf.scene.updateMatrixWorld(true);
    screenObj.getWorldPosition(screenCenter);

    // Encuadres: en vertical la laptop empieza a lo largo de la pantalla (cenital).
    const vertical = Math.abs(Math.sin(o.rotStart)) > 0.5;
    const portrait = aspect < 1;
    const dTop = vertical ? fit(D, W, 0.84) : fit(W, D, portrait ? 0.82 : 0.52);
    const dSide = fit(3.6, 2.4, portrait ? 0.72 : 0.56); // en diagonal, a media vuelta, ocupa más
    const dOpen = fit(3.4, 2.7, portrait ? 0.82 : 0.56);
    const dFront = final.ok ? final.dist / 0.82 : fit(3.3, 2.6, portrait ? 0.8 : 0.6);
    const dist = piece(s.frame, [dTop, dSide, dOpen, dFront]);

    tmp.copy(screenCenter).multiplyScalar(0.55);
    if (s.aim <= 1) target.copy(CLOSED_TARGET).lerp(tmp, s.aim);
    else target.copy(tmp).lerp(screenCenter, s.aim - 1);

    const e = MathUtils.degToRad(s.elev);
    pos.set(0, Math.sin(e), Math.cos(e)).multiplyScalar(dist).add(target);

    let offX = 0;
    let offY = 0;
    if (s.land > 0 && final.ok) {
      // Hacia la pose final: perpendicular a la pantalla, a la distancia de la laptop del hero.
      openScreen();
      tmp2.copy(normal).multiplyScalar(final.dist).add(screenCenter);
      pos.lerp(tmp2, s.land);
      target.lerp(screenCenter, s.land);
      offX = final.offX * s.land;
      offY = final.offY * s.land;
      screenObj.getWorldPosition(screenCenter);
    }
    camera.position.copy(pos);
    camera.lookAt(target);
    if (offX || offY) camera.setViewOffset(vw, vh, offX, offY, vw, vh);
    else camera.clearViewOffset();
  }

  // ── Render bajo demanda ──────────────────────────────────────────────────────────────────────
  let raf = 0;
  let asked = 0; // cuándo se pidió el render pendiente
  let visible = true;
  let first = true;
  let slow = 0;
  function draw(now: number) {
    raf = 0;
    if (!visible) return;
    pose();
    renderShadow();
    renderer.render(scene, camera);
    if (first) {
      first = false;
      o.onFirstFrame();
    }
    // Resolución adaptativa: si un fotograma pedido tarda en llegar de forma sostenida, se baja el
    // DPR. Se mide la espera desde que se pidió (no el intervalo entre renders: con el video, los
    // renders llegan cada ~33 ms a propósito y eso no es lentitud).
    const dt = asked ? performance.now() - asked : 16;
    asked = 0;
    if (dt > 34 && dt < 200) slow++;
    else slow = Math.max(0, slow - 1);
    if (slow > 12 && dprCap > 1) {
      dprCap = Math.max(1, dprCap - 0.25);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, dprCap));
      slow = 0;
    }
  }
  function requestRender() {
    if (raf) return;
    asked = performance.now();
    raf = requestAnimationFrame(draw);
  }

  // Cada fotograma nuevo del video pide un render (no hay bucle permanente).
  type FrameVideo = HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number; cancelVideoFrameCallback?: (h: number) => void };
  const vid = o.screenVideo as FrameVideo | null;
  let vfc = 0;
  let timer = 0;
  const onVideoFrame = () => {
    if (state.light > 0 && visible) requestRender();
    vfc = vid?.requestVideoFrameCallback?.(onVideoFrame) ?? 0;
  };
  if (vid?.requestVideoFrameCallback) vfc = vid.requestVideoFrameCallback(onVideoFrame);
  else if (vid) timer = window.setInterval(() => !vid.paused && state.light > 0 && visible && requestRender(), 1000 / 30);

  function resize() {
    vw = canvas.clientWidth || window.innerWidth;
    vh = canvas.clientHeight || window.innerHeight;
    aspect = vw / vh;
    camera.aspect = aspect;
    baseFov = aspect < 1 ? 40 : 30;
    camera.fov = baseFov;
    camera.updateProjectionMatrix();
    renderer.setSize(vw, vh, false);
    solveFinal();
    requestRender();
  }

  // Shaders compilados de antemano (todo visible): sin compilaciones a mitad del recorrido.
  resize();
  inner.forEach((m) => (m.visible = true));
  if (renderer.extensions.has("KHR_parallel_shader_compile")) await renderer.compileAsync(scene, camera).catch(() => undefined);
  else renderer.compile(scene, camera);
  requestRender();

  return {
    setState(s) {
      state = s;
      requestRender();
    },
    setVisible(v) {
      visible = v;
      if (v) requestRender();
    },
    resize,
    still(width, height) {
      // Pose final con una distancia fija y un encuadre amplio; devuelve la pantalla en px. Después
      // la escena queda congelada (ningún render posterior pisa la imagen).
      cancelAnimationFrame(raf);
      raf = 0;
      visible = false;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      renderer.setPixelRatio(1);
      renderer.setSize(width, height, false);
      vw = width;
      vh = height;
      aspect = width / height;
      state = { rot: 1, open: 1, elev: 10, frame: 3, aim: 2, light: 1, land: 0 };
      pose();
      openScreen();
      const covered = 4.2; // unidades visibles a lo ancho (la laptop y su sombra)
      camera.fov = MathUtils.radToDeg(2 * Math.atan(covered / 2 / FINAL_DIST / aspect));
      camera.aspect = aspect;
      camera.clearViewOffset();
      camera.position.copy(normal).multiplyScalar(FINAL_DIST).add(screenCenter);
      camera.lookAt(screenCenter);
      camera.updateMatrixWorld();
      // La mirada va al centro de la pantalla; el encuadre se desplaza para centrar la laptop entera.
      const toPx = (v: Vector3) => {
        const q = v.clone().project(camera);
        return { x: (q.x * 0.5 + 0.5) * width, y: (-q.y * 0.5 + 0.5) * height };
      };
      gltf.scene.updateMatrixWorld(true);
      const box = new Box3().setFromObject(laptop);
      const pts = [box.min, box.max, new Vector3(box.min.x, box.max.y, box.max.z), new Vector3(box.max.x, box.min.y, box.max.z)].map(toPx);
      const ys = pts.map((p) => p.y);
      const midY = (Math.min(...ys) + Math.max(...ys)) / 2;
      camera.setViewOffset(width, height, 0, midY - height / 2, width, height);
      camera.updateProjectionMatrix();
      renderShadow();
      renderer.render(scene, camera);
      // Esquinas de la pantalla proyectadas (caja real de la geometría: con la cuantización del
      // modelo, la escala está en el nodo, no en las medidas nominales).
      screenObj.geometry.computeBoundingBox();
      const gb = screenObj.geometry.boundingBox!;
      const corners = [
        new Vector3(gb.min.x, 0, gb.min.z),
        new Vector3(gb.max.x, 0, gb.max.z),
      ].map((v) => toPx(v.applyMatrix4(screenObj.matrixWorld)));
      const x = Math.min(corners[0].x, corners[1].x);
      const y = Math.min(corners[0].y, corners[1].y);
      return { screen: { x, y, w: Math.abs(corners[1].x - corners[0].x), h: Math.abs(corners[1].y - corners[0].y) } };
    },
    dispose() {
      cancelAnimationFrame(raf);
      if (vfc) vid?.cancelVideoFrameCallback?.(vfc);
      window.clearInterval(timer);
      videoTex?.dispose();
      poster?.dispose();
      grilleTex.dispose();
      shadowRT.dispose();
      blurRT.dispose();
      env.dispose();
      Object.values(materials).forEach((m) => m.dispose());
      gltf.scene.traverse((obj) => (obj as Mesh).geometry?.dispose());
      renderer.dispose();
    },
  };
}

/**
 * Estudio fotográfico en HDR: sala clara y neutra con una caja de luz grande arriba, dos tiras
 * laterales (clave a la izquierda, relleno a la derecha) y un contraluz. Los valores por encima de 1
 * son luz de alto rango: dan los reflejos amplios y suaves del aluminio de una foto de producto.
 */
function studioScene() {
  const s = new Scene();
  const light = (k: number) => new MeshBasicMaterial({ color: new Color(1, 1, 1).multiplyScalar(k), toneMapped: false });
  const room = new Mesh(new BoxGeometry(16, 9, 16), new MeshBasicMaterial({ color: new Color(0.62, 0.62, 0.63), side: BackSide }));
  room.position.y = 3;
  s.add(room);
  const box = (w: number, h: number, k: number, x: number, y: number, z: number) => {
    const m = new Mesh(new PlaneGeometry(w, h), light(k));
    m.position.set(x, y, z);
    m.lookAt(0, 0.3, 0);
    s.add(m);
  };
  box(5, 2.6, 5, 0, 6.6, -2.6); // cenital, algo hacia atrás: desde arriba la tapa toma un degradado
  box(1.6, 5, 6, -5.5, 2.6, 3.2); // clave, delante a la izquierda
  box(1.4, 4, 3.2, 5.6, 2.2, 2.4); // relleno a la derecha
  box(6, 1.4, 2.4, 0, 2.4, -6.5); // contraluz
  box(5, 1.2, 1.6, 0, 0.8, 7); // reflejo frontal bajo (cantos y teclado)
  return s;
}

/** Perforaciones de las rejillas de altavoz (textura generada). */
function dotsTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#1a1a1a";
  const step = 8;
  for (let y = step / 2; y < c.height; y += step)
    for (let x = step / 2 + ((y / step) % 2) * (step / 2); x < c.width; x += step) {
      g.beginPath();
      g.arc(x, y, 1.6, 0, Math.PI * 2);
      g.fill();
    }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}
