import * as THREE from 'three';

export interface ProceduralTextureSet {
  woodFloor: THREE.CanvasTexture;
  woodFloorBump: THREE.CanvasTexture;
  childWallpaper: THREE.CanvasTexture;
  hallWall: THREE.CanvasTexture;
  doorWood: THREE.CanvasTexture;
  cobija: THREE.CanvasTexture;
  portrait: THREE.CanvasTexture;
  childDrawing: THREE.CanvasTexture;
  veladoraLabel: THREE.CanvasTexture;
  clockFace: THREE.CanvasTexture;
  starProjection: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureColor(tex: THREE.CanvasTexture, maxAniso: number, rx = 1, ry = 1): THREE.CanvasTexture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAniso: number): ProceduralTextureSet {
  const created: THREE.Texture[] = [];
  const track = <T extends THREE.Texture>(t: T): T => {
    created.push(t);
    return t;
  };

  // 1. Worn wooden floorboards (albedo + bump)
  const [wfC, wf] = makeCanvas(512, 512);
  const [wfbC, wfb] = makeCanvas(512, 512);
  wf.fillStyle = '#251a14';
  wf.fillRect(0, 0, 512, 512);
  wfb.fillStyle = '#808080';
  wfb.fillRect(0, 0, 512, 512);

  const planks = 8;
  const plankH = 512 / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * plankH;
    const tone = 30 + ((i * 19) % 18);
    wf.fillStyle = `rgb(${tone + 18}, ${tone + 6}, ${tone - 6})`;
    wf.fillRect(0, y + 1, 512, plankH - 2);
    wfb.fillStyle = `rgb(${120 + (i % 3) * 14}, ${120 + (i % 3) * 14}, ${120 + (i % 3) * 14})`;
    wfb.fillRect(0, y + 2, 512, plankH - 4);

    // Grain lines
    for (let g = 0; g < 18; g++) {
      const gy = y + 3 + Math.random() * (plankH - 6);
      wf.strokeStyle = `rgba(12, 7, 4, ${0.12 + Math.random() * 0.22})`;
      wf.lineWidth = 1 + Math.random() * 1.4;
      wf.beginPath();
      wf.moveTo(0, gy);
      wf.bezierCurveTo(170, gy + (Math.random() - 0.5) * 6, 340, gy + (Math.random() - 0.5) * 6, 512, gy);
      wf.stroke();
    }
    // Seam line
    wf.fillStyle = '#0d0806';
    wf.fillRect(0, y, 512, 2);
    wfb.fillStyle = '#181818';
    wfb.fillRect(0, y, 512, 2);

    // Staggered vertical plank joint
    const jx = ((i * 173) % 420) + 40;
    wf.fillStyle = '#0d0806';
    wf.fillRect(jx, y, 2, plankH);
    wfb.fillStyle = '#181818';
    wfb.fillRect(jx, y, 2, plankH);
  }
  const woodFloor = track(configureColor(new THREE.CanvasTexture(wfC), maxAniso, 3, 3));
  const woodFloorBump = track(new THREE.CanvasTexture(wfbC));
  woodFloorBump.wrapS = THREE.RepeatWrapping;
  woodFloorBump.wrapT = THREE.RepeatWrapping;
  woodFloorBump.repeat.set(3, 3);
  woodFloorBump.anisotropy = maxAniso;

  // 2. Child's bedroom faded dark teal/blue wallpaper with subtle star border & wear
  const [cwC, cw] = makeCanvas(512, 512);
  const cwGrad = cw.createLinearGradient(0, 0, 0, 512);
  cwGrad.addColorStop(0, '#18212e');
  cwGrad.addColorStop(0.58, '#1e2736');
  cwGrad.addColorStop(1, '#11161f');
  cw.fillStyle = cwGrad;
  cw.fillRect(0, 0, 512, 512);
  // Subtle vertical stripes
  for (let x = 0; x < 512; x += 32) {
    cw.fillStyle = x % 64 === 0 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.06)';
    cw.fillRect(x, 0, 14, 512);
  }
  // Tiny faded painted stars & moons (childish yet eerie in dark)
  cw.fillStyle = 'rgba(210, 200, 160, 0.14)';
  for (let s = 0; s < 42; s++) {
    const sx = (s * 97) % 512;
    const sy = (s * 61) % 390;
    const sr = 2.5 + (s % 4) * 1.4;
    cw.beginPath();
    for (let p = 0; p < 5; p++) {
      const a = (p * Math.PI * 2) / 5 - Math.PI / 2;
      const b = a + Math.PI / 5;
      if (p === 0) cw.moveTo(sx + Math.cos(a) * sr, sy + Math.sin(a) * sr);
      else cw.lineTo(sx + Math.cos(a) * sr, sy + Math.sin(a) * sr);
      cw.lineTo(sx + Math.cos(b) * (sr * 0.45), sy + Math.sin(b) * (sr * 0.45));
    }
    cw.closePath();
    cw.fill();
  }
  // Damp plaster aging marks
  for (let d = 0; d < 14; d++) {
    const dx = Math.random() * 512;
    const dy = Math.random() * 512;
    const rg = cw.createRadialGradient(dx, dy, 4, dx, dy, 40 + Math.random() * 50);
    rg.addColorStop(0, 'rgba(6, 9, 13, 0.25)');
    rg.addColorStop(1, 'rgba(6, 9, 13, 0)');
    cw.fillStyle = rg;
    cw.fillRect(0, 0, 512, 512);
  }
  // Wainscoting chair rail band near bottom
  cw.fillStyle = '#211915';
  cw.fillRect(0, 392, 512, 120);
  cw.fillStyle = '#2f241d';
  cw.fillRect(0, 386, 512, 8);
  const childWallpaper = track(configureColor(new THREE.CanvasTexture(cwC), maxAniso, 2, 1));

  // 3. Long colonial hallway aged plaster wall
  const [hwC, hw] = makeCanvas(512, 512);
  hw.fillStyle = '#1f1916';
  hw.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 60; i++) {
    hw.fillStyle = `rgba(${10 + (i % 15)}, ${8 + (i % 10)}, ${7 + (i % 8)}, 0.16)`;
    hw.fillRect(Math.random() * 512, Math.random() * 512, 40 + Math.random() * 90, 20 + Math.random() * 60);
  }
  // Subtle damp vertical cracks
  hw.strokeStyle = 'rgba(0,0,0,0.35)';
  hw.lineWidth = 1.5;
  for (let c = 0; c < 4; c++) {
    let cx = 60 + c * 120;
    let cy = 0;
    hw.beginPath();
    hw.moveTo(cx, cy);
    for (let k = 0; k < 10; k++) {
      cx += (Math.random() - 0.5) * 18;
      cy += 38;
      hw.lineTo(cx, cy);
    }
    hw.stroke();
  }
  hw.fillStyle = '#19120e';
  hw.fillRect(0, 395, 512, 117);
  hw.fillStyle = '#2d2019';
  hw.fillRect(0, 390, 512, 6);
  const hallWall = track(configureColor(new THREE.CanvasTexture(hwC), maxAniso, 3, 1));

  // 4. Recessed wooden bedroom door
  const [dC, d] = makeCanvas(256, 512);
  d.fillStyle = '#2f1f16';
  d.fillRect(0, 0, 256, 512);
  for (let x = 0; x < 256; x += 6) {
    d.fillStyle = x % 12 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,220,180,0.02)';
    d.fillRect(x, 0, 3, 512);
  }
  const drawPanel = (px: number, py: number, pw: number, ph: number) => {
    d.fillStyle = '#20140d';
    d.fillRect(px, py, pw, ph);
    d.strokeStyle = '#473022';
    d.lineWidth = 4;
    d.strokeRect(px + 2, py + 2, pw - 4, ph - 4);
    d.strokeStyle = '#140c08';
    d.lineWidth = 3;
    d.strokeRect(px + 10, py + 10, pw - 20, ph - 20);
  };
  drawPanel(28, 30, 88, 195);
  drawPanel(140, 30, 88, 195);
  drawPanel(28, 265, 88, 210);
  drawPanel(140, 265, 88, 210);
  const doorWood = track(configureColor(new THREE.CanvasTexture(dC), maxAniso));

  // 5. Woven Mexican blanket (cobija) texture
  const [cbC, cb] = makeCanvas(512, 512);
  const stripes = [
    '#1b2a4a', '#21365e', '#7b1e28', '#d49a3a', '#1b2a4a', '#162038', '#4f161f', '#1b2a4a',
  ];
  const sh = 512 / stripes.length;
  stripes.forEach((col, i) => {
    cb.fillStyle = col;
    cb.fillRect(0, i * sh, 512, sh);
    // Woven diamond motifs along gold & crimson bands
    if (i === 2 || i === 3 || i === 6) {
      cb.fillStyle = i === 3 ? '#1e1619' : '#e0aa4b';
      for (let x = 0; x < 512; x += 32) {
        cb.beginPath();
        cb.moveTo(x + 16, i * sh + 8);
        cb.lineTo(x + 28, i * sh + sh / 2);
        cb.lineTo(x + 16, i * sh + sh - 8);
        cb.lineTo(x + 4, i * sh + sh / 2);
        cb.closePath();
        cb.fill();
      }
    }
  });
  // Soft wool fiber noise
  for (let y = 0; y < 512; y += 3) {
    cb.fillStyle = y % 6 === 0 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.04)';
    cb.fillRect(0, y, 512, 1);
  }
  const cobija = track(configureColor(new THREE.CanvasTexture(cbC), maxAniso, 1, 1));

  // 6. Eerie vintage family portrait
  const [pC, p] = makeCanvas(256, 320);
  p.fillStyle = '#181311';
  p.fillRect(0, 0, 256, 320);
  p.fillStyle = '#2d241f';
  p.fillRect(20, 20, 216, 280);
  // Sepia shadowed figure (woman in shawl)
  p.fillStyle = '#15100f';
  p.beginPath();
  p.ellipse(128, 255, 72, 105, 0, 0, Math.PI * 2);
  p.fill();
  p.fillStyle = '#8b7b6e';
  p.beginPath();
  p.ellipse(128, 128, 34, 46, 0, 0, Math.PI * 2);
  p.fill();
  p.fillStyle = '#0d0909';
  p.beginPath();
  p.ellipse(115, 124, 6, 4, 0, 0, Math.PI * 2);
  p.ellipse(141, 124, 6, 4, 0, 0, Math.PI * 2);
  p.fill();
  p.fillStyle = '#0e0a0a';
  p.beginPath();
  p.arc(128, 114, 38, Math.PI, Math.PI * 2);
  p.fill();
  const portrait = track(configureColor(new THREE.CanvasTexture(pC), maxAniso));

  // 7. Child's crayon drawing ("Mamá" + dark hallway doorway)
  const [cdC, cd] = makeCanvas(256, 256);
  cd.fillStyle = '#cbc1ae';
  cd.fillRect(0, 0, 256, 256);
  cd.strokeStyle = '#332924';
  cd.lineWidth = 4;
  // Stick child in bed
  cd.fillStyle = '#36558f';
  cd.fillRect(36, 172, 74, 42);
  cd.beginPath();
  cd.arc(54, 158, 14, 0, Math.PI * 2);
  cd.stroke();
  // Tall black figure by door
  cd.fillStyle = '#161113';
  cd.beginPath();
  cd.moveTo(175, 224);
  cd.lineTo(192, 92);
  cd.lineTo(214, 92);
  cd.lineTo(228, 224);
  cd.closePath();
  cd.fill();
  cd.beginPath();
  cd.arc(203, 74, 18, 0, Math.PI * 2);
  cd.fill();
  cd.fillStyle = '#9b2226';
  cd.fillRect(195, 70, 5, 5);
  cd.fillRect(206, 70, 5, 5);
  cd.fillStyle = '#3b2421';
  cd.font = 'bold 20px sans-serif';
  cd.fillText('DUERME', 26, 46);
  const childDrawing = track(configureColor(new THREE.CanvasTexture(cdC), maxAniso));

  // 8. Veladora glass jar label
  const [vC, v] = makeCanvas(256, 256);
  v.fillStyle = '#2d1c12';
  v.fillRect(0, 0, 256, 256);
  v.fillStyle = '#d49a3a';
  v.fillRect(24, 54, 208, 148);
  v.fillStyle = '#1a1210';
  v.fillRect(34, 64, 188, 128);
  v.strokeStyle = '#f59e0b';
  v.lineWidth = 3;
  v.beginPath();
  v.ellipse(128, 128, 48, 52, 0, 0, Math.PI * 2);
  v.stroke();
  v.fillStyle = '#f3d28f';
  v.beginPath();
  v.arc(128, 128, 14, 0, Math.PI * 2);
  v.fill();
  const veladoraLabel = track(configureColor(new THREE.CanvasTexture(vC), maxAniso));

  // 9. Bedside alarm clock face (luminous digits style)
  const [clC, cl] = makeCanvas(256, 128);
  cl.fillStyle = '#09090d';
  cl.fillRect(0, 0, 256, 128);
  cl.fillStyle = '#ef4444';
  cl.font = 'bold 64px monospace';
  cl.textAlign = 'center';
  cl.textBaseline = 'middle';
  cl.fillText('12:00', 128, 66);
  const clockFace = track(configureColor(new THREE.CanvasTexture(clC), maxAniso));

  // 10. Star projection map for nightlight upgrade
  const [spC, sp] = makeCanvas(256, 256);
  sp.fillStyle = '#000000';
  sp.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 45; i++) {
    const sx = Math.random() * 256;
    const sy = Math.random() * 256;
    const r = 1.5 + Math.random() * 3.8;
    const gr = sp.createRadialGradient(sx, sy, 0.2, sx, sy, r * 2.4);
    gr.addColorStop(0, i % 3 === 0 ? '#fde68a' : '#bfdbfe');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    sp.fillStyle = gr;
    sp.beginPath();
    sp.arc(sx, sy, r * 2.4, 0, Math.PI * 2);
    sp.fill();
  }
  const starProjection = track(configureColor(new THREE.CanvasTexture(spC), maxAniso));

  // 11. Soft radial contact shadow
  const [csC, cs] = makeCanvas(128, 128);
  const csGrad = cs.createRadialGradient(64, 64, 8, 64, 64, 62);
  csGrad.addColorStop(0, 'rgba(0,0,0,0.68)');
  csGrad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  csGrad.addColorStop(1, 'rgba(0,0,0,0)');
  cs.fillStyle = csGrad;
  cs.fillRect(0, 0, 128, 128);
  const contactShadow = track(new THREE.CanvasTexture(csC));

  return {
    woodFloor,
    woodFloorBump,
    childWallpaper,
    hallWall,
    doorWood,
    cobija,
    portrait,
    childDrawing,
    veladoraLabel,
    clockFace,
    starProjection,
    contactShadow,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}
