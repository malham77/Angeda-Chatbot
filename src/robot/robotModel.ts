import * as THREE from 'three';
import type { RobotFinishTheme } from '../types/robot';
import type { FaceCanvasHandle } from './robotFaceCanvas';

export interface ThemePalette {
  shell: number;
  shirt: number;
  shorts: number;
  shoe: number;
  trim: number;
  accent: number;
  accentHex: string;
  joint: number;
  glow: number;
}

export const THEME_PALETTES: Record<RobotFinishTheme, ThemePalette> = {
  angeda_uniform: {
    shell: 0xf8fafc,
    shirt: 0xffb088, // Warm Peach Shirt
    shorts: 0x172554, // Deep Navy Blue Shorts
    shoe: 0x111827, // Crisp Black Shoes
    trim: 0x1e3a8a,
    accent: 0xf59e0b,
    accentHex: '#F59E0B',
    joint: 0x334155,
    glow: 0x38bdf8,
  },
  sky_azure: {
    shell: 0xf8fafc,
    shirt: 0xfdba74,
    shorts: 0x1e3a8a,
    shoe: 0x111827,
    trim: 0x0284c7,
    accent: 0xfacc15,
    accentHex: '#FACC15',
    joint: 0x475569,
    glow: 0x38bdf8,
  },
  mint_sprout: {
    shell: 0xfafaf9,
    shirt: 0xfecdd3,
    shorts: 0x172554,
    shoe: 0x111827,
    trim: 0x059669,
    accent: 0xf97316,
    accentHex: '#F97316',
    joint: 0x3f3f46,
    glow: 0x34d399,
  },
  coral_sunrise: {
    shell: 0xfffbf7,
    shirt: 0xfca58b,
    shorts: 0x1e3a8a,
    shoe: 0x111827,
    trim: 0xe11d48,
    accent: 0x0ea5e9,
    accentHex: '#0EA5E9',
    joint: 0x475569,
    glow: 0xfb7185,
  },
};

export interface RobotRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  neckGroup: THREE.Group;
  shoulderL: THREE.Group;
  elbowL: THREE.Group;
  wristL: THREE.Group;
  shoulderR: THREE.Group;
  elbowR: THREE.Group;
  wristR: THREE.Group;
  hipL: THREE.Group;
  hipR: THREE.Group;
  footL: THREE.Group;
  footR: THREE.Group;
  antennaL: THREE.Group;
  antennaR: THREE.Group;
  materials: {
    shell: THREE.MeshPhysicalMaterial;
    shirt: THREE.MeshStandardMaterial;
    shorts: THREE.MeshStandardMaterial;
    shoe: THREE.MeshStandardMaterial;
    trim: THREE.MeshStandardMaterial;
    accent: THREE.MeshStandardMaterial;
    joint: THREE.MeshStandardMaterial;
    glow: THREE.MeshStandardMaterial;
    visorGlass: THREE.MeshPhysicalMaterial;
  };
  applyTheme: (theme: RobotFinishTheme) => void;
}

function createStarShape(outerR: number, innerR: number, points = 5): THREE.Shape {
  const shape = new THREE.Shape();
  const step = Math.PI / points;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = i * step - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function tagInteractive(obj: THREE.Object3D, part: 'head' | 'chest' | 'hand') {
  obj.traverse((child) => {
    child.userData.part = part;
    if ((child as THREE.Mesh).isMesh) {
      child.layers.enable(1);
    }
  });
}

export function buildRobotModel(
  screens: FaceCanvasHandle,
  initialTheme: RobotFinishTheme,
  maxAnisotropy: number,
): RobotRig {
  const palette = THEME_PALETTES[initialTheme];

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: palette.shell,
    roughness: 0.22,
    metalness: 0.08,
    clearcoat: 0.65,
    clearcoatRoughness: 0.16,
  });

  // Soft woven cotton feel for the Peach Shirt
  const shirtMat = new THREE.MeshStandardMaterial({
    color: palette.shirt,
    roughness: 0.78,
    metalness: 0.02,
  });

  // Crisp school uniform fabric feel for the Navy Blue Shorts
  const shortsMat = new THREE.MeshStandardMaterial({
    color: palette.shorts,
    roughness: 0.72,
    metalness: 0.04,
  });

  // Sleek polished Black Shoes
  const shoeMat = new THREE.MeshStandardMaterial({
    color: palette.shoe,
    roughness: 0.34,
    metalness: 0.12,
  });

  const shoeSoleMat = new THREE.MeshStandardMaterial({
    color: 0x1f2937,
    roughness: 0.85,
    metalness: 0.04,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: palette.trim,
    roughness: 0.38,
    metalness: 0.28,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: palette.accent,
    roughness: 0.22,
    metalness: 0.82,
  });

  const jointMat = new THREE.MeshStandardMaterial({
    color: palette.joint,
    roughness: 0.68,
    metalness: 0.16,
  });

  const glowMat = new THREE.MeshStandardMaterial({
    color: palette.glow,
    emissive: palette.glow,
    emissiveIntensity: 1.35,
    roughness: 0.25,
    metalness: 0.1,
  });

  // Ultra-clear subtle visor glass so facial eyes/smile remain 100% vivid and visible
  const visorGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.05,
    metalness: 0,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
  });

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.72;
  root.add(bodyPivot);

  // --- NAVY BLUE SHORTS (Pelvis + Waistband + Shorts Leg Cuffs) ---
  const shortsShape = createRoundedRectShape(0.76, 0.24, 0.11);
  const shortsWaistGeo = new THREE.ExtrudeGeometry(shortsShape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.08,
    bevelThickness: 0.08,
  });
  shortsWaistGeo.center();
  const shortsWaist = new THREE.Mesh(shortsWaistGeo, shortsMat);
  shortsWaist.position.y = 0.01;
  shortsWaist.castShadow = true;
  shortsWaist.receiveShadow = true;
  bodyPivot.add(shortsWaist);

  const beltGeo = new THREE.TorusGeometry(0.36, 0.028, 12, 32);
  const belt = new THREE.Mesh(beltGeo, accentMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.06, 0.78, 1);
  belt.position.y = 0.11;
  bodyPivot.add(belt);

  function buildLeg(side: -1 | 1): { hip: THREE.Group; foot: THREE.Group } {
    const hip = new THREE.Group();
    hip.position.set(side * 0.21, -0.05, 0);
    bodyPivot.add(hip);

    const hipJoint = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 16), jointMat);
    hip.add(hipJoint);

    // Navy Blue Shorts leg sleeve
    const shortsSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.16, 0.24, 22),
      shortsMat,
    );
    shortsSleeve.position.y = -0.14;
    shortsSleeve.castShadow = true;
    shortsSleeve.receiveShadow = true;
    hip.add(shortsSleeve);

    const shortsHem = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.014, 8, 22), accentMat);
    shortsHem.rotation.x = Math.PI / 2;
    shortsHem.position.y = -0.255;
    hip.add(shortsHem);

    // Knee & lower shin
    const kneeRing = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.06, 18), jointMat);
    kneeRing.position.y = -0.32;
    hip.add(kneeRing);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.102, 0.22, 18), shellMat);
    shin.position.y = -0.44;
    shin.castShadow = true;
    hip.add(shin);

    const foot = new THREE.Group();
    foot.position.set(0, -0.58, 0.03);
    hip.add(foot);

    // Crisp Black School Shoe upper
    const shoeUpperGeo = new THREE.SphereGeometry(0.148, 22, 18);
    shoeUpperGeo.scale(0.96, 0.64, 1.48);
    const shoeUpper = new THREE.Mesh(shoeUpperGeo, shoeMat);
    shoeUpper.position.set(0, 0.012, 0.035);
    shoeUpper.castShadow = true;
    foot.add(shoeUpper);

    // Subtle school-shoe tongue/strap detail
    const shoeStrap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.032, 0.07), shoeMat);
    shoeStrap.position.set(0, 0.075, 0.06);
    shoeStrap.rotation.x = 0.2;
    foot.add(shoeStrap);

    // Dark rubber outsole flush at bottom
    const soleGeo = new THREE.CylinderGeometry(0.145, 0.16, 0.055, 22);
    soleGeo.scale(0.97, 1, 1.48);
    const sole = new THREE.Mesh(soleGeo, shoeSoleMat);
    sole.position.set(0, -0.062, 0.035);
    sole.castShadow = true;
    sole.receiveShadow = true;
    foot.add(sole);

    // Crisp dark-gray welt trim
    const toeTrim = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.012, 8, 20, Math.PI), jointMat);
    toeTrim.rotation.x = Math.PI / 2;
    toeTrim.position.set(0, -0.025, 0.115);
    foot.add(toeTrim);

    return { hip, foot };
  }

  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  // --- PEACH SHIRT TORSO + OFFICIAL ANGEDA STARS SCHOOL BADGE ---
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.12;
  bodyPivot.add(torsoGroup);

  const torsoShape = createRoundedRectShape(0.78, 0.72, 0.22);
  const torsoGeo = new THREE.ExtrudeGeometry(torsoShape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelSegments: 5,
    steps: 1,
    bevelSize: 0.095,
    bevelThickness: 0.095,
  });
  torsoGeo.center();
  const torsoMesh = new THREE.Mesh(torsoGeo, shirtMat);
  torsoMesh.position.y = 0.38;
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoGroup.add(torsoMesh);

  const placketMat = new THREE.MeshStandardMaterial({
    color: 0xfca072,
    roughness: 0.8,
    metalness: 0.02,
  });

  // Tailored Peach School Uniform Collar (inner neck band + rolled back collar + pointed front lapels)
  const collarGroup = new THREE.Group();
  collarGroup.position.set(0, 0.77, 0);
  torsoGroup.add(collarGroup);

  const innerNeckBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.165, 0.195, 0.085, 22),
    placketMat,
  );
  innerNeckBand.position.set(0, 0.015, 0);
  innerNeckBand.castShadow = true;
  collarGroup.add(innerNeckBand);

  // Rolled folded collar wrapping back and sides of the neck, leaving the front V-opening clear
  const backCollarFold = new THREE.Mesh(
    new THREE.TorusGeometry(0.205, 0.056, 14, 28, Math.PI * 1.48),
    shirtMat,
  );
  backCollarFold.rotation.x = Math.PI / 2 + 0.14;
  backCollarFold.rotation.z = Math.PI * 0.76;
  backCollarFold.position.set(0, 0.032, -0.012);
  backCollarFold.scale.set(1.08, 1.0, 1.06);
  backCollarFold.castShadow = true;
  backCollarFold.receiveShadow = true;
  collarGroup.add(backCollarFold);

  function buildCollarFlap(side: -1 | 1): THREE.Mesh {
    // Explicit outward-facing vertices per side so normals stay outward without negative scaling
    const flapShape = new THREE.Shape();
    flapShape.moveTo(0, 0.025);
    flapShape.lineTo(side * 0.175, 0.045);
    flapShape.lineTo(side * 0.205, -0.068);
    flapShape.lineTo(side * 0.055, -0.105);
    flapShape.closePath();

    const flapGeo = new THREE.ExtrudeGeometry(flapShape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.009,
      bevelThickness: 0.009,
    });
    const flapMesh = new THREE.Mesh(flapGeo, shirtMat);
    flapMesh.position.set(side * 0.028, 0.008, 0.242);
    flapMesh.rotation.x = -0.34;
    flapMesh.rotation.y = side * 0.22;
    flapMesh.rotation.z = -side * 0.08;
    flapMesh.castShadow = true;
    flapMesh.receiveShadow = true;
    return flapMesh;
  }

  collarGroup.add(buildCollarFlap(-1));
  collarGroup.add(buildCollarFlap(1));

  // Crisp subtle navy/peach under-collar crease line framing the front V-opening
  const collarTrimArc = new THREE.Mesh(
    new THREE.TorusGeometry(0.185, 0.011, 8, 24, Math.PI * 1.45),
    placketMat,
  );
  collarTrimArc.rotation.x = Math.PI / 2 + 0.14;
  collarTrimArc.rotation.z = Math.PI * 0.775;
  collarTrimArc.position.set(0, 0.056, -0.01);
  collarGroup.add(collarTrimArc);

  const placket = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.54, 0.018), placketMat);
  placket.position.set(0, 0.47, 0.272);
  torsoGroup.add(placket);

  // 4 Crisp Uniform Shirt Buttons down the center placket
  const buttonOuterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.28,
    metalness: 0.08,
  });
  const buttonYPositions = [0.68, 0.55, 0.42, 0.29];
  for (const by of buttonYPositions) {
    const btnGroup = new THREE.Group();
    btnGroup.position.set(0, by, 0.283);

    const btnDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 20), buttonOuterMat);
    btnDisc.rotation.x = Math.PI / 2;
    btnGroup.add(btnDisc);

    const btnRim = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.005, 8, 20), shortsMat);
    btnRim.position.z = 0.004;
    btnGroup.add(btnRim);

    // Subtle navy thread center dot
    const threadDot = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.014, 10), shortsMat);
    threadDot.rotation.x = Math.PI / 2;
    threadDot.position.z = 0.002;
    btnGroup.add(threadDot);

    torsoGroup.add(btnGroup);
  }

  // Official Angeda Stars School Badge pinned on the Peach Shirt chest
  const badgeGroup = new THREE.Group();
  badgeGroup.position.set(0.21, 0.56, 0.275);
  torsoGroup.add(badgeGroup);

  const badgeBacking = new THREE.Mesh(
    new THREE.CylinderGeometry(0.132, 0.132, 0.018, 32),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }),
  );
  badgeBacking.rotation.x = Math.PI / 2;
  badgeGroup.add(badgeBacking);

  const badgeRim = new THREE.Mesh(new THREE.TorusGeometry(0.133, 0.01, 10, 32), accentMat);
  badgeRim.position.z = 0.008;
  badgeGroup.add(badgeRim);

  const badgeTexture = new THREE.TextureLoader().load('/assets/aistudio/image_d1948bb9.png');
  badgeTexture.colorSpace = THREE.SRGBColorSpace;
  badgeTexture.anisotropy = maxAnisotropy;

  const badgeFront = new THREE.Mesh(
    new THREE.CircleGeometry(0.125, 32),
    new THREE.MeshBasicMaterial({
      map: badgeTexture,
      transparent: true,
      toneMapped: false,
    }),
  );
  badgeFront.position.z = 0.011;
  badgeGroup.add(badgeFront);

  // Compact equalizer display neatly below the shirt buttons
  const chestBezel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.15, 0.04), shortsMat);
  chestBezel.position.set(0, 0.11, 0.265);
  torsoGroup.add(chestBezel);

  const chestScreenMat = new THREE.MeshBasicMaterial({ map: screens.chestTexture, toneMapped: false });
  const chestScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.37, 0.11), chestScreenMat);
  chestScreen.position.set(0, 0.11, 0.288);
  torsoGroup.add(chestScreen);

  // Backpack power core
  const packGeo = new THREE.CylinderGeometry(0.18, 0.20, 0.40, 20);
  const pack = new THREE.Mesh(packGeo, shortsMat);
  pack.position.set(0, 0.40, -0.27);
  pack.castShadow = true;
  torsoGroup.add(pack);

  const packGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.24, 16), glowMat);
  packGlow.position.set(0, 0.40, -0.35);
  torsoGroup.add(packGlow);

  tagInteractive(torsoGroup, 'chest');

  // --- ARMS (Peach Short-Sleeve Caps + Bright Articulated Hands & Fingers) ---
  function buildArm(side: -1 | 1): { shoulder: THREE.Group; elbow: THREE.Group; wrist: THREE.Group } {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.56, 0.64, 0);
    torsoGroup.add(shoulder);

    const sleeveCap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 18), shirtMat);
    sleeveCap.scale.set(1, 1.15, 1);
    sleeveCap.castShadow = true;
    shoulder.add(sleeveCap);

    const sleeveCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.13, 18), shirtMat);
    sleeveCuff.position.y = -0.09;
    sleeveCuff.castShadow = true;
    shoulder.add(sleeveCuff);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.16, 8, 14), shellMat);
    upperArm.position.y = -0.19;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.32, 0);
    shoulder.add(elbow);

    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.08, 14, 14), jointMat);
    elbow.add(elbowJoint);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.088, 0.22, 16), shellMat);
    forearm.position.y = -0.14;
    forearm.castShadow = true;
    elbow.add(forearm);

    const wrist = new THREE.Group();
    wrist.position.y = -0.27;
    elbow.add(wrist);

    // Bright gold wrist band so hands pop visibly from any distance
    const wristRing = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 10, 20), accentMat);
    wristRing.rotation.x = Math.PI / 2;
    wristRing.position.y = 0.015;
    wrist.add(wristRing);

    const hand = new THREE.Group();
    hand.position.y = -0.075;
    wrist.add(hand);

    // Large, clean pearl-white rounded palm so hands never blend into dark shorts
    const palmGeo = new THREE.SphereGeometry(0.118, 18, 18);
    palmGeo.scale(0.95, 1.05, 0.62);
    const palm = new THREE.Mesh(palmGeo, shellMat);
    palm.castShadow = true;
    hand.add(palm);

    // Contrasting peach heart/pad on inner palm for instant hand orientation readability
    const palmPad = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.02, 16), shirtMat);
    palmPad.rotation.x = Math.PI / 2;
    palmPad.position.set(0, 0, 0.064);
    hand.add(palmPad);

    // Sculpted thumb pointing inward/forward
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.065, 6, 10), accentMat);
    thumb.position.set(-side * 0.105, 0.025, 0.035);
    thumb.rotation.z = side * 0.68;
    thumb.rotation.x = -0.25;
    thumb.castShadow = true;
    hand.add(thumb);

    // Three expressive rounded fingers along bottom/tip of hand
    const fingerGeo = new THREE.CapsuleGeometry(0.027, 0.068, 6, 10);
    for (const fIdx of [-1, 0, 1]) {
      const finger = new THREE.Mesh(fingerGeo, shellMat);
      finger.position.set(fIdx * 0.056, -0.115 - (fIdx === 0 ? 0.014 : 0), 0.018);
      finger.rotation.x = -0.22;
      finger.rotation.z = -fIdx * 0.08;
      finger.castShadow = true;
      hand.add(finger);

      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), accentMat);
      tip.position.set(fIdx * 0.06, -0.165 - (fIdx === 0 ? 0.015 : 0), 0.03);
      hand.add(tip);
    }

    tagInteractive(wrist, 'hand');
    return { shoulder, elbow, wrist };
  }

  const armL = buildArm(-1);
  const armR = buildArm(1);

  // --- NECK & HIGH-VISIBILITY HEAD ---
  const neckGroup = new THREE.Group();
  neckGroup.position.set(0, 0.80, 0);
  torsoGroup.add(neckGroup);

  const neckCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.14, 18), jointMat);
  neckCyl.position.y = 0.04;
  neckGroup.add(neckCyl);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.36, 0);
  neckGroup.add(headGroup);

  const headShape = createRoundedRectShape(1.02, 0.68, 0.28);
  const headGeo = new THREE.ExtrudeGeometry(headShape, {
    depth: 0.42,
    bevelEnabled: true,
    bevelSegments: 6,
    steps: 1,
    bevelSize: 0.11,
    bevelThickness: 0.11,
  });
  headGeo.center();
  const headMesh = new THREE.Mesh(headGeo, shellMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  const faceBacking = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.50, 0.04), jointMat);
  faceBacking.position.set(0, 0, 0.305);
  headGroup.add(faceBacking);

  // Un-tonemapped bright facial display so eyes & mouth are crystal clear
  const faceMat = new THREE.MeshBasicMaterial({ map: screens.texture, toneMapped: false });
  const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.46), faceMat);
  facePlane.position.set(0, 0, 0.328);
  headGroup.add(facePlane);

  const visorShape = createRoundedRectShape(0.90, 0.48, 0.14);
  const visorGeo = new THREE.ExtrudeGeometry(visorShape, {
    depth: 0.015,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: 0.015,
    bevelThickness: 0.015,
  });
  visorGeo.center();
  const visor = new THREE.Mesh(visorGeo, visorGlassMat);
  visor.position.set(0, 0, 0.348);
  visor.renderOrder = 3;
  headGroup.add(visor);

  for (const side of [-1, 1] as const) {
    const earPod = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.10, 20), shortsMat);
    earPod.rotation.z = Math.PI / 2;
    earPod.position.set(side * 0.63, 0, 0);
    earPod.castShadow = true;
    headGroup.add(earPod);

    const earGlow = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 8, 22), glowMat);
    earGlow.rotation.y = Math.PI / 2;
    earGlow.position.set(side * 0.685, 0, 0);
    headGroup.add(earGlow);
  }

  const starGeo = new THREE.ExtrudeGeometry(createStarShape(0.085, 0.038, 5), {
    depth: 0.024,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.008,
    bevelThickness: 0.008,
  });
  starGeo.center();

  function buildAntenna(side: -1 | 1): THREE.Group {
    const ant = new THREE.Group();
    ant.position.set(side * 0.28, 0.43, -0.02);
    ant.rotation.z = -side * 0.22;
    headGroup.add(ant);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.05, 14), shortsMat);
    ant.add(base);

    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.22, 12), jointMat);
    stalk.position.y = 0.13;
    ant.add(stalk);

    const starTip = new THREE.Mesh(starGeo, accentMat);
    starTip.position.y = 0.28;
    ant.add(starTip);

    const tipGlow = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 12), glowMat);
    tipGlow.position.set(0, 0.28, 0.022);
    ant.add(tipGlow);

    return ant;
  }

  const antennaL = buildAntenna(-1);
  const antennaR = buildAntenna(1);

  tagInteractive(headGroup, 'head');

  const applyTheme = (theme: RobotFinishTheme) => {
    const p = THEME_PALETTES[theme];
    shellMat.color.setHex(p.shell);
    shirtMat.color.setHex(p.shirt);
    shortsMat.color.setHex(p.shorts);
    shoeMat.color.setHex(p.shoe);
    trimMat.color.setHex(p.trim);
    accentMat.color.setHex(p.accent);
    jointMat.color.setHex(p.joint);
    glowMat.color.setHex(p.glow);
    glowMat.emissive.setHex(p.glow);
  };

  return {
    root,
    bodyPivot,
    torsoGroup,
    headGroup,
    neckGroup,
    shoulderL: armL.shoulder,
    elbowL: armL.elbow,
    wristL: armL.wrist,
    shoulderR: armR.shoulder,
    elbowR: armR.elbow,
    wristR: armR.wrist,
    hipL: legL.hip,
    hipR: legR.hip,
    footL: legL.foot,
    footR: legR.foot,
    antennaL,
    antennaR,
    materials: {
      shell: shellMat,
      shirt: shirtMat,
      shorts: shortsMat,
      shoe: shoeMat,
      trim: trimMat,
      accent: accentMat,
      joint: jointMat,
      glow: glowMat,
      visorGlass: visorGlassMat,
    },
    applyTheme,
  };
}
