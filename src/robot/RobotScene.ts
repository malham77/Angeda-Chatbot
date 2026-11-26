import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { BeatState } from '../audio/musicEngine';
import type {
  CameraPreset,
  DanceStyle,
  RobotAction,
  RobotEmotion,
  RobotFinishTheme,
} from '../types/robot';
import { createRobotScreens, type RobotInteractionPhase } from './robotFaceCanvas';
import { buildRobotModel, THEME_PALETTES } from './robotModel';

export interface RobotSceneCallbacks {
  onPartTap?: (part: 'head' | 'chest' | 'hand') => void;
  getAudioEnergy?: (dt: number) => number;
  getBeatState?: (dt: number) => BeatState;
}

export interface RobotSceneController {
  setEmotion: (emotion: RobotEmotion) => void;
  setAction: (action: RobotAction, danceStyle?: DanceStyle) => void;
  setSpeaking: (speaking: boolean) => void;
  setThinking: (thinking: boolean) => void;
  setListening: (listening: boolean) => void;
  pulseMouth: () => void;
  setTheme: (theme: RobotFinishTheme) => void;
  setCameraPreset: (preset: CameraPreset) => void;
  dispose: () => void;
}

const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _pointer = new THREE.Vector2();

function createStageFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFDF9';
  ctx.fillRect(0, 0, 512, 512);

  const cx = 256;
  const cy = 256;
  const rings = [
    { r: 248, color: '#1E3A8A' },
    { r: 238, color: '#FFFFFF' },
    { r: 204, color: '#EFF6FF' },
    { r: 194, color: '#FDE68A' },
    { r: 184, color: '#F8FAFC' },
  ];
  for (const ring of rings) {
    ctx.beginPath();
    ctx.arc(cx, cy, ring.r, 0, Math.PI * 2);
    ctx.fillStyle = ring.color;
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, 132, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.45)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.16)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function mount2DFallbackRobot(
  container: HTMLElement,
  initialTheme: RobotFinishTheme,
  callbacks: RobotSceneCallbacks,
): RobotSceneController {
  const canvas = document.createElement('canvas');
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  canvas.style.cursor = 'pointer';
  container.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  const bgImg = new Image();
  bgImg.src = '/assets/aistudio/file_00000000c5fc820892803ae04840a130_363191a2.png';

  let emotion: RobotEmotion = 'happy';
  let action: RobotAction = 'idle';
  let theme: RobotFinishTheme = initialTheme;
  let speaking = false;
  let thinking = false;
  let listening = false;
  let mouthPulse = 0;
  let disposed = false;
  let rafId = 0;
  let lastT = performance.now();

  const onResize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(container.clientWidth * dpr));
    canvas.height = Math.max(1, Math.floor(container.clientHeight * dpr));
  };
  onResize();
  window.addEventListener('resize', onResize);

  const onTap = () => callbacks.onPartTap?.('chest');
  canvas.addEventListener('click', onTap);

  const render = (now: number) => {
    if (disposed) return;
    const dt = Math.min(0.08, (now - lastT) / 1000);
    lastT = now;
    const t = now / 1000;

    if (speaking) mouthPulse = Math.max(mouthPulse, 0.35 + Math.abs(Math.sin(t * 14)) * 0.55);
    mouthPulse *= Math.exp(-10 * dt);

    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#DBEAFE';
      ctx.fillRect(0, 0, w, h);

      if (bgImg.complete && bgImg.naturalWidth > 0) {
        const scale = Math.max(w / bgImg.naturalWidth, h / bgImg.naturalHeight);
        const dw = bgImg.naturalWidth * scale;
        const dh = bgImg.naturalHeight * scale;
        ctx.drawImage(bgImg, (w - dw) / 2, (h - dh) * 0.42, dw, dh);
      }

      const cx = w / 2;
      const cy = h * 0.52;
      const u = Math.min(w, h) * 0.0024;
      const beat = callbacks.getBeatState ? callbacks.getBeatState(dt) : { isPlaying: false, beatPulse: 0, energy: 0 };
      const bounce = action === 'dance' || action === 'play_song' || action === 'cheer'
        ? Math.abs(Math.sin(t * 6.2)) * 22 * u
        : Math.sin(t * 2.2) * 5 * u;

      const palette = THEME_PALETTES[theme];
      const shirtHex = `#${palette.shirt.toString(16).padStart(6, '0')}`;
      const shortsHex = `#${palette.shorts.toString(16).padStart(6, '0')}`;
      ctx.save();
      ctx.translate(cx, cy - bounce);

      // Floor shadow
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, 128 * u + bounce, 68 * u, 16 * u, 0, 0, Math.PI * 2);
      ctx.fill();

      // Legs (Navy Shorts + Black Shoes)
      ctx.fillStyle = shortsHex;
      ctx.fillRect(-34 * u, 42 * u, 26 * u, 36 * u);
      ctx.fillRect(8 * u, 42 * u, 26 * u, 36 * u);
      ctx.fillStyle = '#111827';
      ctx.fillRect(-36 * u, 78 * u, 28 * u, 28 * u);
      ctx.fillRect(8 * u, 78 * u, 28 * u, 28 * u);

      // Peach Shirt Torso + Collar
      ctx.fillStyle = shirtHex;
      drawRoundedRect(ctx, -48 * u, -24 * u, 96 * u, 72 * u, 16 * u);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, -18 * u, 16 * u, 0, Math.PI);
      ctx.fill();

      // Arms
      const armWave = action === 'wave' || action === 'dance' || action === 'play_song'
        ? Math.sin(t * 8) * 0.45
        : Math.sin(t * 2) * 0.08;
      ctx.save();
      ctx.translate(-52 * u, -10 * u);
      ctx.rotate(-0.35 - armWave);
      ctx.fillStyle = shirtHex;
      drawRoundedRect(ctx, -14 * u, 0, 22 * u, 58 * u, 10 * u);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(52 * u, -10 * u);
      ctx.rotate(0.35 + armWave);
      ctx.fillStyle = shirtHex;
      drawRoundedRect(ctx, -8 * u, 0, 22 * u, 58 * u, 10 * u);
      ctx.fill();
      ctx.restore();

      // Head + Screen Face
      ctx.fillStyle = '#F8FAFC';
      drawRoundedRect(ctx, -56 * u, -112 * u, 112 * u, 82 * u, 22 * u);
      ctx.fill();
      ctx.fillStyle = '#0F1C36';
      drawRoundedRect(ctx, -44 * u, -100 * u, 88 * u, 58 * u, 14 * u);
      ctx.fill();

      // Eyes & Mouth
      ctx.fillStyle = listening ? '#38BDF8' : thinking ? '#FDE047' : '#7DD3FC';
      ctx.beginPath();
      ctx.arc(-20 * u, -76 * u, 8 * u, 0, Math.PI * 2);
      ctx.arc(20 * u, -76 * u, 8 * u, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = emotion === 'empathetic' ? '#F9A8D4' : '#7DD3FC';
      ctx.lineWidth = Math.max(2, 4 * u);
      ctx.beginPath();
      if (mouthPulse > 0.15) {
        ctx.ellipse(0, -56 * u, 12 * u, Math.max(4 * u, mouthPulse * 10 * u), 0, 0, Math.PI * 2);
      } else {
        ctx.arc(0, -60 * u, 14 * u, 0.2, Math.PI - 0.2);
      }
      ctx.stroke();

      if (beat.isPlaying) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = Math.max(2, 3 * u);
        ctx.beginPath();
        ctx.ellipse(0, 128 * u + bounce, (76 + beat.beatPulse * 14) * u, 18 * u, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    rafId = requestAnimationFrame(render);
  };
  rafId = requestAnimationFrame(render);

  return {
    setEmotion: (e) => { emotion = e; },
    setAction: (a) => { action = a; },
    setSpeaking: (s) => { speaking = s; },
    setThinking: (th) => { thinking = th; },
    setListening: (l) => { listening = l; },
    pulseMouth: () => { mouthPulse = 0.92; },
    setTheme: (th) => { theme = th; },
    setCameraPreset: () => {},
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('click', onTap);
      if (canvas.parentNode === container) container.removeChild(canvas);
    },
  };
}

export function mountRobotScene(
  container: HTMLElement,
  initialTheme: RobotFinishTheme,
  callbacks: RobotSceneCallbacks,
): RobotSceneController {
  const glProbe = (() => {
    try {
      const c = document.createElement('canvas');
      const ctx = (c.getContext('webgl2') ||
        c.getContext('webgl') ||
        c.getContext('experimental-webgl')) as WebGLRenderingContext | WebGL2RenderingContext | null;
      if (!ctx) return { supported: false, isSoftwareGl: true, isWebGL2: false };
      const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && ctx instanceof WebGL2RenderingContext;
      const ext = ctx.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : ctx.RENDERER;
      const gpu = String(ctx.getParameter(param) || '');
      ctx.getExtension('WEBGL_lose_context')?.loseContext();
      return {
        supported: true,
        isSoftwareGl: /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu),
        isWebGL2,
      };
    } catch {
      return { supported: false, isSoftwareGl: true, isWebGL2: false };
    }
  })();

  if (!glProbe.supported) {
    return mount2DFallbackRobot(container, initialTheme, callbacks);
  }

  const isSoftwareGl = glProbe.isSoftwareGl;
  const width = Math.max(1, container.clientWidth);
  const height = Math.max(1, container.clientHeight);

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: true,
    });
  } catch {
    return mount2DFallbackRobot(container, initialTheme, callbacks);
  }
  renderer.setSize(width, height);
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdbeafe);

  // Load provided Angeda Stars school building picture as crisp aspect-covered 3D background
  let bgPhotoAspect = 3 / 4;
  const updateBackgroundCover = (viewW: number, viewH: number) => {
    if (!(scene.background instanceof THREE.Texture)) return;
    const viewAspect = viewW / Math.max(1, viewH);
    const tex = scene.background;
    if (viewAspect > bgPhotoAspect) {
      const ratio = bgPhotoAspect / viewAspect;
      tex.repeat.set(1, ratio);
      tex.offset.set(0, (1 - ratio) * 0.42);
    } else {
      const ratio = viewAspect / bgPhotoAspect;
      tex.repeat.set(ratio, 1);
      tex.offset.set((1 - ratio) * 0.5, 0);
    }
    tex.needsUpdate = true;
  };

  const bgPhotoTex = new THREE.TextureLoader().load(
    '/assets/aistudio/file_00000000c5fc820892803ae04840a130_363191a2.png',
    (loadedTex) => {
      const img = loadedTex.image as { width?: number; height?: number } | undefined;
      if (img?.width && img?.height) {
        bgPhotoAspect = img.width / img.height;
      }
      loadedTex.colorSpace = THREE.SRGBColorSpace;
      loadedTex.anisotropy = maxAniso;
      scene.background = loadedTex;
      updateBackgroundCover(
        Math.max(1, container.clientWidth),
        Math.max(1, container.clientHeight),
      );
    },
  );
  bgPhotoTex.colorSpace = THREE.SRGBColorSpace;
  bgPhotoTex.anisotropy = maxAniso;
  scene.background = bgPhotoTex;
  updateBackgroundCover(width, height);

  const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
  camera.position.set(0.15, 1.72, 4.15);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  scene.environment = pmremGenerator.fromScene(roomEnv, 0.04).texture;
  roomEnv.dispose();
  pmremGenerator.dispose();

  // Outdoor sunlight & sky hemisphere matching the bright Angeda Stars campus courtyard
  const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0xfde68a, 1.05);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.85);
  keyLight.position.set(3.4, 5.8, 4.2);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = 1024;
  keyLight.shadow.mapSize.height = 1024;
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 18;
  const d = 3.2;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.85);
  rimLight.position.set(-3.5, 3.4, -3.6);
  scene.add(rimLight);

  // Subtle shadow-catcher courtyard plane so shadows fall naturally onto the school courtyard photo
  const shadowCatcher = new THREE.Mesh(
    new THREE.CircleGeometry(6, 48),
    new THREE.ShadowMaterial({ opacity: 0.28 }),
  );
  shadowCatcher.rotation.x = -Math.PI / 2;
  shadowCatcher.position.y = -0.035;
  shadowCatcher.receiveShadow = true;
  scene.add(shadowCatcher);

  // Raised circular Angeda Stars stage pad cleanly grounding StarBot in the courtyard
  const stageTex = createStageFloorTexture(maxAniso);
  const stageMat = new THREE.MeshStandardMaterial({
    map: stageTex,
    roughness: 0.65,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const stageDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.56, 0.055, 48), stageMat);
  stageDisc.position.y = -0.028;
  stageDisc.receiveShadow = true;
  scene.add(stageDisc);

  const stageGoldRim = new THREE.Mesh(
    new THREE.TorusGeometry(1.52, 0.04, 12, 48),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.35 }),
  );
  stageGoldRim.rotation.x = Math.PI / 2;
  stageGoldRim.position.y = -0.008;
  scene.add(stageGoldRim);

  // Beat-reactive glowing stage light ring
  const beatRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.16,
  });
  const beatRing = new THREE.Mesh(new THREE.RingGeometry(1.58, 1.68, 48), beatRingMat);
  beatRing.rotation.x = -Math.PI / 2;
  beatRing.position.y = -0.02;
  scene.add(beatRing);

  const shadowTex = createContactShadowTexture();
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.56,
  });
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.55), contactShadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.003;
  scene.add(contactShadow);

  // Robot assembly
  const screens = createRobotScreens(maxAniso);
  const rig = buildRobotModel(screens, initialTheme, maxAniso);
  scene.add(rig.root);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 2.2;
  controls.maxDistance = 6.8;
  controls.minPolarAngle = Math.PI * 0.24;
  controls.maxPolarAngle = Math.PI * 0.52;
  controls.target.set(0, 1.06, 0);
  controls.update();

  let currentEmotion: RobotEmotion = 'happy';
  let currentAction: RobotAction = 'idle';
  let currentDance: DanceStyle = 'star_shuffle';
  let currentTheme: RobotFinishTheme = initialTheme;
  let activeCameraPreset: CameraPreset = 'companion';
  let isSpeaking = false;
  let isThinking = false;
  let isListening = false;
  let mouthImpulse = 0;
  let blinkTimer = 2.4;
  let cameraTransitionActive = false;

  const computeResponsivePreset = (preset: CameraPreset, aspect: number) => {
    const isPortrait = aspect < 0.96;
    const zoomFactor = isPortrait
      ? Math.min(1.65, Math.max(1.04, 1.02 / Math.max(0.45, aspect)))
      : 1.0;
    controls.maxDistance = Math.max(6.8, 4.8 * zoomFactor);

    if (preset === 'closeup') {
      _camTargetPos.set(0.05, 1.84, 2.45 * Math.min(1.38, zoomFactor));
      _camLookTarget.set(0, isPortrait ? 1.54 : 1.66, 0);
    } else if (preset === 'stage') {
      _camTargetPos.set(1.55 * zoomFactor, 2.08 + (zoomFactor - 1) * 0.35, 4.8 * zoomFactor);
      _camLookTarget.set(0, isPortrait ? 0.94 : 1.04, 0);
    } else {
      _camTargetPos.set(0.12, 1.66 + (zoomFactor - 1) * 0.25, 4.15 * zoomFactor);
      _camLookTarget.set(0, isPortrait ? 0.93 : 1.06, 0);
    }
  };

  computeResponsivePreset(activeCameraPreset, width / height);
  camera.position.copy(_camTargetPos);
  controls.target.copy(_camLookTarget);
  controls.update();

  const onControlsStart = () => {
    cameraTransitionActive = false;
  };
  controls.addEventListener('start', onControlsStart);

  const raycaster = new THREE.Raycaster();
  raycaster.layers.set(1);
  let pointerDownTime = 0;
  let pointerDownX = 0;
  let pointerDownY = 0;

  const onPointerDown = (e: PointerEvent) => {
    pointerDownTime = performance.now();
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
  };

  const onPointerUp = (e: PointerEvent) => {
    const dt = performance.now() - pointerDownTime;
    const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
    if (dt > 320 || dist > 10) return;

    const rect = renderer.domElement.getBoundingClientRect();
    _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(_pointer, camera);
    const hits = raycaster.intersectObject(rig.root, true);
    if (hits.length > 0) {
      const part = (hits[0].object.userData.part as 'head' | 'chest' | 'hand') || 'chest';
      callbacks.onPartTap?.(part);
    }
  };

  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);

  const onContextLost = (e: Event) => {
    e.preventDefault();
  };
  const onContextRestored = () => {
    handleResize();
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost);
  renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

  const handleResize = () => {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    updateBackgroundCover(w, h);
    computeResponsivePreset(activeCameraPreset, w / h);
    cameraTransitionActive = true;
  };
  const resizeObserver =
    typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
  resizeObserver?.observe(container);
  window.addEventListener('resize', handleResize);

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  const clock = new THREE.Clock();
  let frameId = 0;
  let disposed = false;

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as Partial<WebGL2RenderingContext> | null;
    if (!gl || typeof gl.fenceSync !== 'function' || typeof gl.getSyncParameter !== 'function') {
      frameId = window.setTimeout(cb, 32);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE!, 0);
    gl.flush?.();
    const poll = () => {
      if (disposed) return;
      const state = sync && gl.getSyncParameter?.(sync, gl.SYNC_STATUS!);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync?.(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  function tick() {
    if (disposed) return;
    const dt = Math.min(0.08, clock.getDelta());
    const t = clock.getElapsedTime();

    if (cameraTransitionActive) {
      const k = 1 - Math.exp(-5.5 * dt);
      camera.position.lerp(_camTargetPos, k);
      controls.target.lerp(_camLookTarget, k);
      if (camera.position.distanceTo(_camTargetPos) < 0.015) {
        cameraTransitionActive = false;
      }
    }
    controls.update();

    blinkTimer -= dt;
    let blinkAmt = 0;
    if (blinkTimer <= 0) {
      blinkAmt = Math.sin(((0.16 + blinkTimer) / 0.16) * Math.PI);
      if (blinkTimer < -0.16) {
        blinkTimer = 2.6 + (Math.sin(t * 7.3) + 1) * 1.4;
        blinkAmt = 0;
      }
    }

    if (isSpeaking) {
      mouthImpulse = Math.max(mouthImpulse, 0.35 + Math.abs(Math.sin(t * 14)) * 0.55);
    }
    mouthImpulse = THREE.MathUtils.damp(mouthImpulse, 0, 12, dt);

    const beatState: BeatState = callbacks.getBeatState
      ? callbacks.getBeatState(dt)
      : {
          isPlaying: false,
          bpm: 118,
          beatPhase: 0,
          beatCount: 0,
          beatPulse: 0,
          energy: callbacks.getAudioEnergy ? callbacks.getAudioEnergy(dt) : 0,
        };
    const energy = beatState.energy;

    const phase: RobotInteractionPhase = isListening
      ? 'listening'
      : isThinking
      ? 'thinking'
      : isSpeaking
      ? 'speaking'
      : 'idle';

    screens.update(
      currentEmotion,
      mouthImpulse,
      Math.max(0, blinkAmt),
      t,
      energy,
      THEME_PALETTES[currentTheme].accentHex,
      phase,
    );

    // Beat-reactive / listening-reactive stage light ring & glow color
    if (isListening) {
      beatRingMat.opacity = 0.28 + Math.abs(Math.sin(t * 5.2)) * 0.35;
      beatRingMat.color.setHex(0x38bdf8);
      rig.materials.glow.emissive.setHex(0x38bdf8);
      rig.materials.glow.emissiveIntensity = 1.6 + Math.sin(t * 7) * 0.4;
    } else if (isThinking) {
      beatRingMat.opacity = 0.22 + Math.abs(Math.sin(t * 3.8)) * 0.25;
      beatRingMat.color.setHex(0xfacc15);
      rig.materials.glow.emissive.setHex(0xfacc15);
      rig.materials.glow.emissiveIntensity = 1.5 + Math.sin(t * 5) * 0.35;
    } else {
      beatRingMat.opacity = beatState.isPlaying ? 0.22 + beatState.beatPulse * 0.58 : 0.14;
      beatRingMat.color.setHex(THEME_PALETTES[currentTheme].glow);
      rig.materials.glow.emissive.setHex(THEME_PALETTES[currentTheme].glow);
      rig.materials.glow.emissiveIntensity = 1.35;
    }

    // Default open, confident, OUTWARD-BENDING stance
    // NOTE for hanging limbs (-Y):
    //   Left arm/leg (x < 0): NEGATIVE rotation.z bends OUTWARD (-X)
    //   Right arm/leg (x > 0): POSITIVE rotation.z bends OUTWARD (+X)
    let targetBodyY = 0.72 + Math.sin(t * 2.1) * 0.015;
    let targetBodyRotY = Math.sin(t * 0.65) * 0.06;
    let targetBodyRotZ = 0;
    let targetTorsoRotX = 0;
    let targetHeadRotX = Math.sin(t * 1.4) * 0.04;
    let targetHeadRotY = Math.sin(t * 0.85) * 0.08;
    let targetHeadRotZ = 0;

    let shL_X = -0.18;
    let shL_Z = -0.34 - Math.sin(t * 1.9) * 0.04; // OUTWARD (-X)
    let elL_X = -0.52 + Math.sin(t * 2.1) * 0.04;
    let wrL_X = 0.15;
    let wrL_Z = -0.12 - Math.sin(t * 2.1) * 0.05; // OUTWARD (-X)

    let shR_X = -0.18;
    let shR_Z = 0.34 + Math.sin(t * 1.9) * 0.04; // OUTWARD (+X)
    let elR_X = -0.52 + Math.sin(t * 2.1) * 0.04;
    let wrR_X = 0.15;
    let wrR_Z = 0.12 + Math.sin(t * 2.1) * 0.05; // OUTWARD (+X)

    let hipL_X = 0;
    let hipR_X = 0;
    let hipL_Z = -0.04; // Subtle natural outward stance (-X)
    let hipR_Z = 0.04;  // Subtle natural outward stance (+X)

    if (isListening || currentAction === 'listen') {
      // Attentive listening pose: leans slightly with head tilted, right hand cupped near ear pod, left arm open outward
      targetBodyY = 0.72 + Math.sin(t * 3.2) * 0.015;
      targetTorsoRotX = 0.06;
      targetHeadRotZ = -0.18;
      targetHeadRotY = 0.24;
      targetHeadRotX = 0.05;
      shR_X = -0.75;
      shR_Z = 1.48 + Math.sin(t * 4) * 0.06; // Out & up toward right ear
      elR_X = -1.32;
      wrR_Z = 0.32;
      shL_Z = -0.44;
      elL_X = -0.62;
    } else if (isThinking || currentAction === 'think') {
      // Thinking animation: pondering head tilt, right hand up to chin, gentle rhythmic sway
      targetBodyRotY = Math.sin(t * 1.3) * 0.12;
      targetHeadRotZ = 0.16;
      targetHeadRotY = -0.22;
      targetHeadRotX = -0.08 + Math.sin(t * 2.5) * 0.04;
      shR_X = -1.18;
      shR_Z = 0.32; // bends smoothly upward/outward without cutting into chest
      elR_X = -1.38 + Math.sin(t * 3.8) * 0.08;
      wrR_X = 0.35;
      shL_Z = -0.42 - Math.sin(t * 2.4) * 0.06;
      elL_X = -0.68;
      hipL_Z = -0.06;
      hipR_Z = 0.06;
    } else if (currentAction === 'wave') {
      // Friendly wave: right arm raises OUTWARD & UPWARD (+Z) cleanly beside the head!
      shR_Z = 2.32;
      shR_X = -0.32;
      elR_X = -0.48 + Math.sin(t * 9.5) * 0.38;
      wrR_Z = Math.sin(t * 11) * 0.42;
      shL_Z = -0.40;
      targetHeadRotZ = 0.12;
      targetBodyRotZ = 0.05;
    } else if (currentAction === 'cheer') {
      // Big open V-cheer with arms flaring OUTWARD & UPWARD
      const hop = Math.abs(Math.sin(t * 6.2)) * 0.14;
      targetBodyY = 0.72 + hop;
      shL_Z = -2.38 - Math.sin(t * 8) * 0.18;
      shR_Z = 2.38 + Math.sin(t * 8) * 0.18;
      elL_X = -0.35;
      elR_X = -0.35;
      wrL_Z = -Math.sin(t * 9) * 0.35;
      wrR_Z = Math.sin(t * 9) * 0.35;
      hipL_Z = -0.10;
      hipR_Z = 0.10;
      targetHeadRotX = -0.1;
    } else if (currentAction === 'nod') {
      targetHeadRotX = Math.sin(t * 7.5) * 0.22;
      shL_Z = -0.38;
      shR_Z = 0.38;
      elL_X = -0.75;
      elR_X = -0.75;
    } else if (currentAction === 'hug') {
      shL_X = -1.05;
      shR_X = -1.05;
      shL_Z = -0.22 + Math.sin(t * 4) * 0.08;
      shR_Z = 0.22 - Math.sin(t * 4) * 0.08;
      elL_X = -0.82;
      elR_X = -0.82;
      targetTorsoRotX = 0.08;
    } else if (currentAction === 'dance' || currentAction === 'play_song') {
      const totalBeats = beatState.isPlaying
        ? beatState.beatCount + beatState.beatPhase
        : t * 2.0;
      const bAngle = totalBeats * Math.PI * 2;
      const halfAngle = totalBeats * Math.PI;
      const bounce = beatState.isPlaying
        ? Math.sin(beatState.beatPhase * Math.PI)
        : Math.abs(Math.sin(halfAngle));
      const pulse = beatState.isPlaying ? beatState.beatPulse : Math.pow(Math.max(0, Math.sin(bAngle)), 2);

      if (currentDance === 'robot_groove') {
        targetBodyY = 0.72 + bounce * 0.10;
        targetBodyRotY = Math.sin(halfAngle * 0.5) * 0.42;
        targetBodyRotZ = Math.sin(halfAngle) * 0.11;
        shL_X = -0.58 + Math.sin(halfAngle) * 0.75;
        shR_X = -0.58 - Math.sin(halfAngle) * 0.75;
        shL_Z = -0.86 - Math.abs(Math.sin(halfAngle)) * 0.28; // Outward!
        shR_Z = 0.86 + Math.abs(Math.cos(halfAngle)) * 0.28;  // Outward!
        elL_X = -1.08 + Math.cos(halfAngle) * 0.40;
        elR_X = -1.08 - Math.cos(halfAngle) * 0.40;
        wrL_X = Math.sin(bAngle) * 0.5;
        wrR_X = -Math.sin(bAngle) * 0.5;
        hipL_X = -Math.sin(halfAngle) * 0.24;
        hipR_X = Math.sin(halfAngle) * 0.24;
        hipL_Z = -0.09;
        hipR_Z = 0.09;
      } else if (currentDance === 'jump_cheer') {
        targetBodyY = 0.72 + bounce * 0.21;
        targetBodyRotY = Math.sin(halfAngle * 0.5) * 0.26;
        shL_X = -0.25;
        shR_X = -0.25;
        shL_Z = -2.02 - Math.sin(bAngle) * 0.44; // Wide V-arms OUTWARD & UPWARD
        shR_Z = 2.02 + Math.sin(bAngle) * 0.44;
        elL_X = -0.45 - pulse * 0.35;
        elR_X = -0.45 - pulse * 0.35;
        wrL_Z = -Math.sin(bAngle) * 0.45;
        wrR_Z = Math.sin(bAngle) * 0.45;
        hipL_Z = -0.16 * bounce - 0.04; // Outward star jump legs!
        hipR_Z = 0.16 * bounce + 0.04;
      } else if (currentDance === 'gentle_sway') {
        targetBodyY = 0.72 + Math.sin(halfAngle) * 0.045;
        targetBodyRotZ = Math.sin(halfAngle * 0.5) * 0.12;
        targetHeadRotZ = -Math.sin(halfAngle * 0.5) * 0.14;
        shL_X = -0.35;
        shR_X = -0.35;
        shL_Z = -0.74 - Math.abs(Math.sin(halfAngle * 0.5)) * 0.40; // Sway outward!
        shR_Z = 0.74 + Math.abs(Math.cos(halfAngle * 0.5)) * 0.40;
        elL_X = -0.78 + Math.sin(halfAngle) * 0.22;
        elR_X = -0.78 - Math.sin(halfAngle) * 0.22;
        wrL_Z = -0.18 + Math.sin(halfAngle) * 0.28;
        wrR_Z = 0.18 + Math.sin(halfAngle) * 0.28;
        hipL_Z = -0.06;
        hipR_Z = 0.06;
      } else {
        // 'star_shuffle': energetic clap & outward wide party groove
        const isClapBeat = (beatState.beatCount % 2 === 1) && pulse > 0.35;
        targetBodyY = 0.72 + bounce * 0.12;
        targetBodyRotZ = Math.sin(halfAngle) * 0.13;
        targetBodyRotY = Math.sin(halfAngle * 0.5) * 0.34;
        if (isClapBeat) {
          shL_X = -0.95;
          shR_X = -0.95;
          shL_Z = -0.18;
          shR_Z = 0.18;
          elL_X = -0.92;
          elR_X = -0.92;
          wrL_Z = -0.25;
          wrR_Z = 0.25;
        } else {
          shL_X = -0.35;
          shR_X = -0.35;
          shL_Z = -1.32 - Math.abs(Math.sin(halfAngle)) * 0.68; // Outward high arms!
          shR_Z = 1.32 + Math.abs(Math.cos(halfAngle)) * 0.68;
          elL_X = -0.68 + pulse * 0.28;
          elR_X = -0.68 + pulse * 0.28;
          wrL_Z = -0.22 - Math.sin(bAngle) * 0.35;
          wrR_Z = 0.22 + Math.sin(bAngle) * 0.35;
        }
        hipL_X = Math.sin(halfAngle) * 0.24;
        hipR_X = -Math.sin(halfAngle) * 0.24;
        hipL_Z = -0.08 - bounce * 0.06;
        hipR_Z = 0.08 + bounce * 0.06;
      }
      targetHeadRotZ += Math.sin(halfAngle) * 0.12;
      targetHeadRotX += pulse * 0.08;
    }

    // Add expressive outward conversational speaking gestures when talking in non-dance poses
    if (isSpeaking && currentAction !== 'dance' && currentAction !== 'play_song' && currentAction !== 'hug') {
      const speakWave = Math.sin(t * 5.8);
      const speakWaveAlt = Math.cos(t * 4.6);
      targetBodyY += Math.abs(speakWave) * 0.018;
      targetHeadRotX += speakWave * 0.06;
      targetHeadRotY += speakWaveAlt * 0.07;
      if (currentAction !== 'wave' && currentAction !== 'cheer') {
        shL_Z = -0.46 - Math.abs(speakWave) * 0.24; // Open outward speaking arms
        shR_Z = 0.46 + Math.abs(speakWaveAlt) * 0.24;
        elL_X = -0.82 - speakWave * 0.22;
        elR_X = -0.82 - speakWaveAlt * 0.22;
        wrL_Z = -0.22 - speakWave * 0.18;
        wrR_Z = 0.22 + speakWaveAlt * 0.18;
      }
    }

    const dRate = 12;
    rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, targetBodyY, dRate, dt);
    rig.bodyPivot.rotation.y = THREE.MathUtils.damp(rig.bodyPivot.rotation.y, targetBodyRotY, dRate, dt);
    rig.bodyPivot.rotation.z = THREE.MathUtils.damp(rig.bodyPivot.rotation.z, targetBodyRotZ, dRate, dt);
    rig.torsoGroup.rotation.x = THREE.MathUtils.damp(rig.torsoGroup.rotation.x, targetTorsoRotX, dRate, dt);

    rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, targetHeadRotX, dRate, dt);
    rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, targetHeadRotY, dRate, dt);
    rig.headGroup.rotation.z = THREE.MathUtils.damp(rig.headGroup.rotation.z, targetHeadRotZ, dRate, dt);

    rig.shoulderL.rotation.x = THREE.MathUtils.damp(rig.shoulderL.rotation.x, shL_X, dRate, dt);
    rig.shoulderL.rotation.z = THREE.MathUtils.damp(rig.shoulderL.rotation.z, shL_Z, dRate, dt);
    rig.elbowL.rotation.x = THREE.MathUtils.damp(rig.elbowL.rotation.x, elL_X, dRate, dt);
    rig.wristL.rotation.x = THREE.MathUtils.damp(rig.wristL.rotation.x, wrL_X, dRate, dt);
    rig.wristL.rotation.z = THREE.MathUtils.damp(rig.wristL.rotation.z, wrL_Z, dRate, dt);

    rig.shoulderR.rotation.x = THREE.MathUtils.damp(rig.shoulderR.rotation.x, shR_X, dRate, dt);
    rig.shoulderR.rotation.z = THREE.MathUtils.damp(rig.shoulderR.rotation.z, shR_Z, dRate, dt);
    rig.elbowR.rotation.x = THREE.MathUtils.damp(rig.elbowR.rotation.x, elR_X, dRate, dt);
    rig.wristR.rotation.x = THREE.MathUtils.damp(rig.wristR.rotation.x, wrR_X, dRate, dt);
    rig.wristR.rotation.z = THREE.MathUtils.damp(rig.wristR.rotation.z, wrR_Z, dRate, dt);

    rig.hipL.rotation.x = THREE.MathUtils.damp(rig.hipL.rotation.x, hipL_X, dRate, dt);
    rig.hipR.rotation.x = THREE.MathUtils.damp(rig.hipR.rotation.x, hipR_X, dRate, dt);
    rig.hipL.rotation.z = THREE.MathUtils.damp(rig.hipL.rotation.z, hipL_Z, dRate, dt);
    rig.hipR.rotation.z = THREE.MathUtils.damp(rig.hipR.rotation.z, hipR_Z, dRate, dt);

    const lift = Math.max(0, rig.bodyPivot.position.y - 0.72);
    contactShadowMat.opacity = Math.max(0.24, 0.56 - lift * 0.9);
    const shadowScale = 1 - lift * 0.45;
    contactShadow.scale.set(shadowScale, shadowScale, 1);

    rig.antennaL.rotation.z = 0.22 + Math.sin(t * 4.5) * 0.08 + (beatState.beatPulse || energy) * 0.16;
    rig.antennaR.rotation.z = -0.22 - Math.sin(t * 4.5) * 0.08 - (beatState.beatPulse || energy) * 0.16;

    renderer.render(scene, camera);

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }
  }

  tick();

  return {
    setEmotion: (emotion) => {
      currentEmotion = emotion;
    },
    setAction: (action, danceStyle) => {
      currentAction = action;
      if (danceStyle) currentDance = danceStyle;
    },
    setSpeaking: (speaking) => {
      isSpeaking = speaking;
    },
    setThinking: (thinking) => {
      isThinking = thinking;
    },
    setListening: (listening) => {
      isListening = listening;
    },
    pulseMouth: () => {
      mouthImpulse = 0.92;
    },
    setTheme: (theme) => {
      currentTheme = theme;
      rig.applyTheme(theme);
    },
    setCameraPreset: (preset) => {
      activeCameraPreset = preset;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      computeResponsivePreset(preset, w / h);
      cameraTransitionActive = true;
    },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('start', onControlsStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      screens.dispose();
      bgPhotoTex.dispose();
      stageTex.dispose();
      shadowTex.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
