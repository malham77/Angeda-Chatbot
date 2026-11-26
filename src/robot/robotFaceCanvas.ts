import * as THREE from 'three';
import type { RobotEmotion } from '../types/robot';

export type RobotInteractionPhase = 'idle' | 'listening' | 'thinking' | 'speaking';

export interface FaceCanvasHandle {
  texture: THREE.CanvasTexture;
  chestTexture: THREE.CanvasTexture;
  update: (
    emotion: RobotEmotion,
    mouthOpen: number,
    blinkAmount: number,
    time: number,
    energy: number,
    accentHex: string,
    phase?: RobotInteractionPhase,
  ) => void;
  dispose: () => void;
}

export function createRobotScreens(maxAnisotropy: number): FaceCanvasHandle {
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = 512;
  faceCanvas.height = 256;
  const fCtx = faceCanvas.getContext('2d')!;

  const texture = new THREE.CanvasTexture(faceCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;

  const chestCanvas = document.createElement('canvas');
  chestCanvas.width = 256;
  chestCanvas.height = 128;
  const cCtx = chestCanvas.getContext('2d')!;

  const chestTexture = new THREE.CanvasTexture(chestCanvas);
  chestTexture.colorSpace = THREE.SRGBColorSpace;
  chestTexture.anisotropy = maxAnisotropy;

  function drawStar(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    spikes: number,
    outerR: number,
    innerR: number,
    color: string,
  ) {
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color: string) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.moveTo(0, size * 0.35);
    ctx.bezierCurveTo(-size, -size * 0.3, -size * 0.55, -size, 0, -size * 0.45);
    ctx.bezierCurveTo(size * 0.55, -size, size, -size * 0.3, 0, size * 0.35);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  function update(
    emotion: RobotEmotion,
    mouthOpen: number,
    blinkAmount: number,
    time: number,
    energy: number,
    accentHex: string,
    phase: RobotInteractionPhase = 'idle',
  ) {
    const bgGrad = fCtx.createLinearGradient(0, 0, 0, 256);
    bgGrad.addColorStop(0, '#0F1C36');
    bgGrad.addColorStop(1, '#16284C');
    fCtx.fillStyle = bgGrad;
    fCtx.fillRect(0, 0, 512, 256);

    fCtx.strokeStyle =
      phase === 'listening'
        ? 'rgba(56, 189, 248, 0.72)'
        : phase === 'thinking'
        ? 'rgba(250, 204, 21, 0.65)'
        : 'rgba(125, 211, 252, 0.35)';
    fCtx.lineWidth = phase === 'idle' ? 6 : 8;
    fCtx.strokeRect(4, 4, 504, 248);

    const eyeGlow =
      phase === 'listening'
        ? '#38BDF8'
        : phase === 'thinking'
        ? '#FDE047'
        : emotion === 'empathetic'
        ? '#F9A8D4'
        : emotion === 'singing' || emotion === 'dancing'
        ? '#38BDF8'
        : emotion === 'excited' || emotion === 'proud'
        ? '#FDE047'
        : emotion === 'curious'
        ? '#6EE7B7'
        : '#7DD3FC';

    const leftX = 160;
    const rightX = 352;
    const eyeY = 98;
    const openScale = Math.max(0.1, 1 - blinkAmount);

    fCtx.fillStyle = 'rgba(251, 113, 133, 0.48)';
    fCtx.beginPath();
    fCtx.ellipse(98, 152, 28, 15, 0, 0, Math.PI * 2);
    fCtx.ellipse(414, 152, 28, 15, 0, 0, Math.PI * 2);
    fCtx.fill();

    // Listening soundwave arcs along left/right visor edges
    if (phase === 'listening') {
      for (let ring = 0; ring < 3; ring++) {
        const waveAlpha = 0.3 + 0.65 * Math.abs(Math.sin(time * 5.5 - ring * 0.8));
        fCtx.strokeStyle = `rgba(56, 189, 248, ${waveAlpha.toFixed(2)})`;
        fCtx.lineWidth = 5;
        const r = 20 + ring * 13;
        fCtx.beginPath();
        fCtx.arc(46, 128, r, -0.7, 0.7);
        fCtx.stroke();
        fCtx.beginPath();
        fCtx.arc(466, 128, r, Math.PI - 0.7, Math.PI + 0.7);
        fCtx.stroke();
      }
    }

    fCtx.strokeStyle = eyeGlow;
    fCtx.fillStyle = eyeGlow;
    fCtx.lineCap = 'round';
    fCtx.lineJoin = 'round';

    if (phase === 'thinking') {
      // Thoughtful upward-glancing eyes + animated thinking dots
      const gazeX = Math.sin(time * 2.8) * 10;
      for (const ex of [leftX, rightX]) {
        fCtx.fillStyle = '#FDE047';
        fCtx.beginPath();
        fCtx.ellipse(ex, eyeY, 32, 34 * openScale, 0, 0, Math.PI * 2);
        fCtx.fill();
        fCtx.fillStyle = '#FFFFFF';
        fCtx.beginPath();
        fCtx.arc(ex + gazeX, eyeY - 12 * openScale, 11, 0, Math.PI * 2);
        fCtx.fill();
      }
      // Three bouncing thinking orbs at top-center
      for (let d = 0; d < 3; d++) {
        const bounce = Math.abs(Math.sin(time * 5.2 - d * 0.65)) * 10;
        fCtx.fillStyle = d === 1 ? '#38BDF8' : '#FDE047';
        fCtx.beginPath();
        fCtx.arc(228 + d * 28, 36 - bounce, 7.5, 0, Math.PI * 2);
        fCtx.fill();
      }
    } else if (phase === 'listening') {
      const pulse = 1 + Math.sin(time * 6) * 0.08;
      for (const ex of [leftX, rightX]) {
        fCtx.fillStyle = '#38BDF8';
        fCtx.beginPath();
        fCtx.ellipse(ex, eyeY, 36 * pulse, 42 * openScale * pulse, 0, 0, Math.PI * 2);
        fCtx.fill();
        fCtx.fillStyle = '#FFFFFF';
        fCtx.beginPath();
        fCtx.arc(ex - 10, eyeY - 13 * openScale, 12, 0, Math.PI * 2);
        fCtx.fill();
      }
    } else if (emotion === 'excited') {
      const pulse = 1 + Math.sin(time * 8) * 0.08;
      drawStar(fCtx, leftX, eyeY, 5, 40 * pulse * openScale, 18 * pulse * openScale, '#FDE047');
      drawStar(fCtx, rightX, eyeY, 5, 40 * pulse * openScale, 18 * pulse * openScale, '#FDE047');
    } else if (emotion === 'proud' || emotion === 'singing') {
      fCtx.lineWidth = 17;
      for (const ex of [leftX, rightX]) {
        fCtx.beginPath();
        fCtx.arc(ex, eyeY + 14, 34, Math.PI * 1.15, Math.PI * 1.85);
        fCtx.stroke();
      }
      if (emotion === 'singing') {
        const floatY = Math.sin(time * 5) * 8;
        fCtx.font = 'bold 34px sans-serif';
        fCtx.fillStyle = '#FDE047';
        fCtx.fillText('♪', 54, 74 + floatY);
        fCtx.fillText('♫', 430, 88 - floatY);
      }
    } else if (emotion === 'sleepy') {
      fCtx.lineWidth = 13;
      for (const ex of [leftX, rightX]) {
        fCtx.beginPath();
        fCtx.arc(ex, eyeY - 2, 32, Math.PI * 0.15, Math.PI * 0.85);
        fCtx.stroke();
      }
    } else if (emotion === 'empathetic') {
      for (const ex of [leftX, rightX]) {
        fCtx.beginPath();
        fCtx.ellipse(ex, eyeY, 32, 36 * openScale, 0, 0, Math.PI * 2);
        fCtx.fill();
        fCtx.fillStyle = '#FFFFFF';
        fCtx.beginPath();
        fCtx.arc(ex - 10, eyeY - 12 * openScale, 11, 0, Math.PI * 2);
        fCtx.fill();
        fCtx.fillStyle = eyeGlow;
      }
      drawHeart(fCtx, 444, 62 + Math.sin(time * 3) * 4, 20, '#F472B6');
    } else if (emotion === 'curious') {
      fCtx.beginPath();
      fCtx.ellipse(leftX, eyeY, 35, 40 * openScale, 0, 0, Math.PI * 2);
      fCtx.fill();
      fCtx.beginPath();
      fCtx.ellipse(rightX, eyeY + 4, 26, 28 * openScale, 0, 0, Math.PI * 2);
      fCtx.fill();
      fCtx.fillStyle = '#FFFFFF';
      fCtx.beginPath();
      fCtx.arc(leftX - 10, eyeY - 12 * openScale, 11, 0, Math.PI * 2);
      fCtx.arc(rightX - 7, eyeY - 5 * openScale, 8, 0, Math.PI * 2);
      fCtx.fill();
      fCtx.lineWidth = 10;
      fCtx.beginPath();
      fCtx.arc(leftX, eyeY - 42, 24, Math.PI * 1.15, Math.PI * 1.85);
      fCtx.stroke();
    } else if (emotion === 'surprised') {
      fCtx.lineWidth = 12;
      for (const ex of [leftX, rightX]) {
        fCtx.beginPath();
        fCtx.arc(ex, eyeY, 34, 0, Math.PI * 2);
        fCtx.stroke();
        fCtx.beginPath();
        fCtx.arc(ex, eyeY, 15, 0, Math.PI * 2);
        fCtx.fill();
      }
    } else {
      const rScale = emotion === 'dancing' ? 1 + Math.sin(time * 10) * 0.07 : 1;
      for (const ex of [leftX, rightX]) {
        fCtx.fillStyle = eyeGlow;
        fCtx.beginPath();
        fCtx.ellipse(ex, eyeY, 34 * rScale, 40 * openScale * rScale, 0, 0, Math.PI * 2);
        fCtx.fill();
        if (openScale > 0.35) {
          fCtx.fillStyle = '#FFFFFF';
          fCtx.beginPath();
          fCtx.arc(ex - 11, eyeY - 13 * openScale, 11, 0, Math.PI * 2);
          fCtx.fill();
          fCtx.beginPath();
          fCtx.arc(ex + 11, eyeY + 10 * openScale, 5, 0, Math.PI * 2);
          fCtx.fill();
        }
      }
    }

    const mouthY = 182;
    fCtx.strokeStyle = '#E0F2FE';
    fCtx.fillStyle = '#7DD3FC';
    fCtx.lineWidth = 12;

    if (mouthOpen > 0.12) {
      const h = 12 + mouthOpen * 28;
      const w = 42 + mouthOpen * 14;
      fCtx.beginPath();
      fCtx.ellipse(256, mouthY + 2, w, h, 0, 0, Math.PI * 2);
      fCtx.fill();
      fCtx.fillStyle = '#FB7185';
      fCtx.beginPath();
      fCtx.ellipse(256, mouthY + 2 + h * 0.35, w * 0.56, h * 0.42, 0, 0, Math.PI);
      fCtx.fill();
    } else if (phase === 'thinking') {
      fCtx.beginPath();
      fCtx.moveTo(222, mouthY + 4);
      fCtx.quadraticCurveTo(256, mouthY - 8, 288, mouthY + 4);
      fCtx.stroke();
    } else if (phase === 'listening') {
      fCtx.beginPath();
      fCtx.ellipse(256, mouthY + 2, 16, 12, 0, 0, Math.PI * 2);
      fCtx.stroke();
    } else if (emotion === 'surprised') {
      fCtx.beginPath();
      fCtx.ellipse(256, mouthY + 2, 18, 22, 0, 0, Math.PI * 2);
      fCtx.stroke();
    } else if (emotion === 'curious') {
      fCtx.beginPath();
      fCtx.moveTo(224, mouthY);
      fCtx.quadraticCurveTo(256, mouthY - 8, 286, mouthY + 4);
      fCtx.stroke();
    } else if (emotion === 'sleepy') {
      fCtx.beginPath();
      fCtx.ellipse(256, mouthY + 2, 14, 9, 0, 0, Math.PI * 2);
      fCtx.stroke();
    } else {
      fCtx.beginPath();
      fCtx.arc(256, mouthY - 18, 50, Math.PI * 0.18, Math.PI * 0.82);
      fCtx.stroke();
    }

    texture.needsUpdate = true;

    cCtx.fillStyle = '#0F172A';
    cCtx.fillRect(0, 0, 256, 128);
    drawStar(cCtx, 38, 64, 5, 22, 10, accentHex);

    const barCount = 9;
    const baseX = 78;
    const barW = 12;
    const gap = 6;
    for (let i = 0; i < barCount; i++) {
      const listeningWave =
        phase === 'listening' ? 0.35 + 0.45 * Math.abs(Math.sin(time * 7 + i * 0.9)) : 0;
      const thinkingWave =
        phase === 'thinking' ? 0.25 + 0.35 * Math.abs(Math.sin(time * 4 + i * 0.7)) : 0;
      const wave =
        0.18 +
        listeningWave +
        thinkingWave +
        energy * (0.45 + 0.55 * Math.abs(Math.sin(time * 9 + i * 0.85))) +
        mouthOpen * (0.4 * Math.abs(Math.cos(time * 12 + i * 1.1)));
      const clamped = Math.min(1, wave);
      const bh = 12 + clamped * 72;
      const bx = baseX + i * (barW + gap);
      const by = 104 - bh;
      cCtx.fillStyle =
        phase === 'listening'
          ? '#38BDF8'
          : phase === 'thinking'
          ? '#FACC15'
          : i % 2 === 0
          ? '#38BDF8'
          : accentHex;
      if (typeof cCtx.roundRect === 'function') {
        cCtx.beginPath();
        cCtx.roundRect(bx, by, barW, bh, 4);
        cCtx.fill();
      } else {
        cCtx.fillRect(bx, by, barW, bh);
      }
    }

    chestTexture.needsUpdate = true;
  }

  update('happy', 0, 0, 0, 0, '#F59E0B', 'idle');

  return {
    texture,
    chestTexture,
    update,
    dispose: () => {
      texture.dispose();
      chestTexture.dispose();
    },
  };
}
