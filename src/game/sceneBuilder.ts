import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ProceduralTextureSet } from './textures';
import { UpgradeId } from './types';

export interface MotherRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  hairLeft: THREE.Mesh;
  hairRight: THREE.Mesh;
  armLeft: THREE.Group;
  armRight: THREE.Group;
  candleFlame: THREE.Mesh;
  candleLight: THREE.PointLight;
  eyeLeft: THREE.Mesh;
  eyeRight: THREE.Mesh;
  shadowPlane: THREE.Mesh;
}

export interface BuiltScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  doorPivot: THREE.Group;
  doorGapGlow: THREE.Mesh;
  doorShadowBlocker: THREE.Mesh;
  blanketGroup: THREE.Group;
  blanketMat: THREE.MeshStandardMaterial;
  veladoraLight: THREE.PointLight;
  veladoraFlames: THREE.Mesh[];
  veladoraExtras: THREE.Group;
  moonLight: THREE.DirectionalLight;
  lightningLight: THREE.DirectionalLight;
  hallBulbLight: THREE.PointLight;
  hallBulbMesh: THREE.Mesh;
  hallSpillLight: THREE.PointLight;
  hallEndLight: THREE.PointLight;
  flashlight: THREE.SpotLight;
  flashlightTarget: THREE.Object3D;
  starDomeGroup: THREE.Group;
  starProjectorLight: THREE.PointLight;
  latchUpgradeGroup: THREE.Group;
  talismanUpgradeGroup: THREE.Group;
  curtainLeft: THREE.Mesh;
  curtainRight: THREE.Mesh;
  mobileGroup: THREE.Group;
  teddyHead: THREE.Group;
  dustPoints: THREE.Points;
  clockCanvas: HTMLCanvasElement;
  clockCtx: CanvasRenderingContext2D;
  clockTexture: THREE.CanvasTexture;
  mother: MotherRig;
  applyUpgradesVisual: (upgrades: Record<UpgradeId, number>) => void;
  updateClockDisplay: (text: string) => void;
  dispose: () => void;
}

export const DOOR_CENTER = new THREE.Vector3(0.75, 1.18, -3.14);

export function buildHorrorScene(
  renderer: THREE.WebGLRenderer,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): BuiltScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05060b);
  scene.fog = new THREE.FogExp2(0x06070d, 0.088);

  // Studio PMREM reflection map so brass, wood sheen, glass veladora & eyes catch light naturally
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.28;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(
    64,
    window.innerWidth / Math.max(1, window.innerHeight),
    0.08,
    40,
  );
  camera.position.set(-0.92, 1.32, 1.65);

  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // --- Shared PBR materials ---
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.woodFloor,
      bumpMap: textures.woodFloorBump,
      bumpScale: 0.035,
      roughness: 0.72,
      metalness: 0.06,
    }),
  );

  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.childWallpaper,
      roughness: 0.92,
      metalness: 0.02,
    }),
  );

  const hallWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.hallWall,
      roughness: 0.94,
      metalness: 0.02,
    }),
  );

  const ceilingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f1219,
      roughness: 0.96,
      metalness: 0.0,
    }),
  );

  const darkWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2f1e15,
      roughness: 0.68,
      metalness: 0.05,
    }),
  );

  const trimWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x231610,
      roughness: 0.62,
      metalness: 0.06,
    }),
  );

  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc2954b,
      roughness: 0.34,
      metalness: 0.86,
    }),
  );

  const fabricWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8f8a82,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );

  // --- Lighting Rig (warm/cool contrast, <= 3 shadow casters) ---
  const hemi = new THREE.HemisphereLight(0x283654, 0x1a120d, 0.38);
  scene.add(hemi);

  // Moonlight streaming from bedroom window on the left wall
  const moonLight = new THREE.DirectionalLight(0x7aa2f7, 0.92);
  moonLight.position.set(-6.5, 4.2, -0.5);
  moonLight.target.position.set(1.2, 0.2, -0.8);
  scene.add(moonLight, moonLight.target);
  if (!isSoftwareGl) {
    moonLight.castShadow = true;
    moonLight.shadow.mapSize.set(1024, 1024);
    moonLight.shadow.camera.near = 1;
    moonLight.shadow.camera.far = 16;
    moonLight.shadow.camera.left = -5;
    moonLight.shadow.camera.right = 5;
    moonLight.shadow.camera.top = 5;
    moonLight.shadow.camera.bottom = -5;
    moonLight.shadow.bias = -0.0006;
    moonLight.shadow.normalBias = 0.02;
  }

  // Occasional storm lightning directional flash through window
  const lightningLight = new THREE.DirectionalLight(0xcfe4ff, 0.0);
  lightningLight.position.set(-5.8, 3.8, -0.6);
  scene.add(lightningLight);

  // --- BEDROOM GEOMETRY (X: -3.2..3.2, Z: -3.2..3.0, Y: 0..3.2) ---
  const roomFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.6, 0.16, 6.4)), floorMat);
  roomFloor.position.set(0, -0.08, -0.1);
  roomFloor.receiveShadow = true;
  scene.add(roomFloor);

  const ceiling = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.6, 0.16, 6.4)), ceilingMat);
  ceiling.position.set(0, 3.24, -0.1);
  scene.add(ceiling);

  // Rear bedroom wall with actual doorway cutout (X: 0.14..1.36, Y: 0..2.38)
  const backLeftWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.44, 3.2, 0.18)), wallMat);
  backLeftWall.position.set(-1.58, 1.6, -3.2);
  backLeftWall.receiveShadow = true;
  scene.add(backLeftWall);

  const backRightWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.94, 3.2, 0.18)), wallMat);
  backRightWall.position.set(2.33, 1.6, -3.2);
  backRightWall.receiveShadow = true;
  scene.add(backRightWall);

  const backHeaderWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.26, 0.84, 0.18)), wallMat);
  backHeaderWall.position.set(0.75, 2.79, -3.2);
  backHeaderWall.receiveShadow = true;
  scene.add(backHeaderWall);

  // Right wall
  const rightWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 3.2, 6.4)), wallMat);
  rightWall.position.set(3.25, 1.6, -0.1);
  rightWall.receiveShadow = true;
  scene.add(rightWall);

  // Wall behind bed
  const southWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.6, 3.2, 0.18)), wallMat);
  southWall.position.set(0, 1.6, 3.05);
  scene.add(southWall);

  // Left wall with window cutout (Z: -1.55..0.15, Y: 0.95..2.55)
  const leftRear = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 3.2, 1.75)), wallMat);
  leftRear.position.set(-3.25, 1.6, -2.42);
  leftRear.receiveShadow = true;
  scene.add(leftRear);

  const leftFront = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 3.2, 3.0)), wallMat);
  leftFront.position.set(-3.25, 1.6, 1.65);
  leftFront.receiveShadow = true;
  scene.add(leftFront);

  const leftBottom = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.96, 1.72)), wallMat);
  leftBottom.position.set(-3.25, 0.48, -0.7);
  scene.add(leftBottom);

  const leftTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.68, 1.72)), wallMat);
  leftTop.position.set(-3.25, 2.88, -0.7);
  scene.add(leftTop);

  // Baseboards around bedroom
  const addBaseboard = (w: number, d: number, x: number, z: number) => {
    const b = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.14, d)), trimWoodMat);
    b.position.set(x, 0.07, z);
    scene.add(b);
  };
  addBaseboard(3.4, 0.05, -1.58, -3.09);
  addBaseboard(1.9, 0.05, 2.33, -3.09);
  addBaseboard(0.05, 6.2, 3.14, -0.1);
  addBaseboard(0.05, 6.2, -3.14, -0.1);

  // --- Window exterior night backdrop + mullions + blowing curtains ---
  const nightSky = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(4.5, 4.5)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0x0c1426 })),
  );
  nightSky.rotation.y = Math.PI / 2;
  nightSky.position.set(-5.2, 1.8, -0.7);
  scene.add(nightSky);

  // Glowing full moon visible outside window
  const moonDisc = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.38, 24)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xdbeafe })),
  );
  moonDisc.rotation.y = Math.PI / 2;
  moonDisc.position.set(-5.1, 2.25, -1.05);
  scene.add(moonDisc);

  // Tree branch silhouette outside window
  const branchMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x05080f }));
  const branch1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.08, 2.4)), branchMat);
  branch1.position.set(-4.35, 1.82, -0.5);
  branch1.rotation.x = 0.28;
  scene.add(branch1);

  // Window frame & mullions
  const winFrameMat = darkWoodMat;
  const winSill = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.08, 1.84)), winFrameMat);
  winSill.position.set(-3.2, 0.96, -0.7);
  scene.add(winSill);
  const mullionV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 1.62, 0.05)), winFrameMat);
  mullionV.position.set(-3.25, 1.75, -0.7);
  mullionV.castShadow = !isSoftwareGl;
  scene.add(mullionV);
  const mullionH = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.05, 1.7)), winFrameMat);
  mullionH.position.set(-3.25, 1.75, -0.7);
  mullionH.castShadow = !isSoftwareGl;
  scene.add(mullionH);

  // Curtains softly swaying
  const curtainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262e3f,
      roughness: 0.9,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    }),
  );
  const curtainLeft = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.62, 2.05, 4, 8)), curtainMat);
  curtainLeft.rotation.y = Math.PI / 2;
  curtainLeft.position.set(-3.04, 1.7, -1.48);
  scene.add(curtainLeft);

  const curtainRight = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.62, 2.05, 4, 8)), curtainMat);
  curtainRight.rotation.y = Math.PI / 2;
  curtainRight.position.set(-3.04, 1.7, 0.08);
  scene.add(curtainRight);

  // --- BEDROOM DOOR FRAME & HINGED DOOR ---
  const jambL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 2.42, 0.26)), trimWoodMat);
  jambL.position.set(0.12, 1.21, -3.19);
  scene.add(jambL);
  const jambR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 2.42, 0.26)), trimWoodMat);
  jambR.position.set(1.38, 1.21, -3.19);
  scene.add(jambR);
  const jambTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.38, 0.11, 0.26)), trimWoodMat);
  jambTop.position.set(0.75, 2.42, -3.19);
  scene.add(jambTop);

  // Door pivot on left jamb (swings inward into room, negative Y rotation opens -X -> +Z)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(0.16, 0, -3.13);

  const doorPanelMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.doorWood,
      roughness: 0.72,
      metalness: 0.08,
    }),
  );
  const doorPanel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.18, 2.34, 0.085)), doorPanelMat);
  doorPanel.position.set(0.59, 1.19, 0);
  doorPanel.castShadow = !isSoftwareGl;
  doorPanel.receiveShadow = true;
  doorPivot.add(doorPanel);

  // Brass doorknob & plate (both sides)
  const knobPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.065, 0.2, 0.11)), brassMat);
  knobPlate.position.set(1.04, 1.02, 0);
  doorPivot.add(knobPlate);
  const knobIn = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.042, 12, 12)), brassMat);
  knobIn.position.set(1.04, 1.02, 0.085);
  doorPivot.add(knobIn);
  const knobOut = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.042, 12, 12)), brassMat);
  knobOut.position.set(1.04, 1.02, -0.085);
  doorPivot.add(knobOut);

  // Visible hinge cylinders
  [0.42, 1.2, 1.98].forEach((hy) => {
    const hinge = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.11, 8)), brassMat);
    hinge.position.set(0.01, hy, 0.05);
    doorPivot.add(hinge);
  });

  scene.add(doorPivot);

  // Door latch / brass chain upgrade mesh (visible when latch lv > 0)
  const latchUpgradeGroup = new THREE.Group();
  const chainPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.07, 0.03)), brassMat);
  chainPlate.position.set(1.14, 1.48, -3.05);
  const chainBar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 8)), brassMat);
  chainBar.rotation.z = Math.PI / 2;
  chainBar.position.set(1.26, 1.48, -3.04);
  latchUpgradeGroup.add(chainPlate, chainBar);
  latchUpgradeGroup.visible = false;
  scene.add(latchUpgradeGroup);

  // Warm crack of hallway light under the door
  const doorGapGlow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.18, 0.065)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffb35c,
        transparent: true,
        opacity: 0.72,
      }),
    ),
  );
  doorGapGlow.position.set(0.75, 0.035, -3.07);
  scene.add(doorGapGlow);

  // Shadow blocker plane under the door that darkens when La Madre stands outside
  const doorShadowBlocker = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.46, 0.072)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x050406,
        transparent: true,
        opacity: 0,
      }),
    ),
  );
  doorShadowBlocker.position.set(0.75, 0.036, -3.065);
  scene.add(doorShadowBlocker);

  // --- LONG MEXICAN COLONIAL HALLWAY (T-corridor + deep straight hall) ---
  const hallFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.5, 0.16, 2.3)), floorMat);
  hallFloor.position.set(0.75, -0.08, -4.35);
  hallFloor.receiveShadow = true;
  scene.add(hallFloor);

  const deepHallFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.5, 0.16, 14.0)), floorMat);
  deepHallFloor.position.set(0.75, -0.08, -11.5);
  deepHallFloor.receiveShadow = true;
  scene.add(deepHallFloor);

  // Runner rug down the long corridor
  const rugMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b181f,
      roughness: 0.96,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const hallRunner = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.15, 0.02, 13.0)), rugMat);
  hallRunner.position.set(0.75, 0.015, -10.5);
  scene.add(hallRunner);

  // Hallway ceiling & beams
  const hallCeiling = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.5, 0.16, 2.4)), ceilingMat);
  hallCeiling.position.set(0.75, 3.24, -4.35);
  scene.add(hallCeiling);

  const deepHallCeiling = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 0.16, 14.0)), ceilingMat);
  deepHallCeiling.position.set(0.75, 3.24, -11.5);
  scene.add(deepHallCeiling);

  for (let bz = -4.2; bz >= -16.5; bz -= 2.4) {
    const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 0.18, 0.22)), trimWoodMat);
    beam.position.set(0.75, 3.08, bz);
    scene.add(beam);
  }

  // Lateral hallway outer walls (left/right extension)
  const crossBackLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.0, 3.2, 0.2)), hallWallMat);
  crossBackLeft.position.set(-3.45, 1.6, -5.45);
  scene.add(crossBackLeft);

  const crossBackRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.0, 3.2, 0.2)), hallWallMat);
  crossBackRight.position.set(4.95, 1.6, -5.45);
  scene.add(crossBackRight);

  // Deep hallway side walls
  const deepLeftWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 3.2, 14.0)), hallWallMat);
  deepLeftWall.position.set(-0.5, 1.6, -12.3);
  deepLeftWall.receiveShadow = true;
  scene.add(deepLeftWall);

  const deepRightWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 3.2, 14.0)), hallWallMat);
  deepRightWall.position.set(2.0, 1.6, -12.3);
  deepRightWall.receiveShadow = true;
  scene.add(deepRightWall);

  const deepEndWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 3.2, 0.2)), hallWallMat);
  deepEndWall.position.set(0.75, 1.6, -18.2);
  scene.add(deepEndWall);

  // Distant colonial end-hallway framed portrait + faint gothic window glow
  const endFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.85, 1.05, 0.08)), darkWoodMat);
  endFrame.position.set(0.75, 1.85, -18.0);
  scene.add(endFrame);
  const endPortrait = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.72, 0.92)),
    trackMat(new THREE.MeshStandardMaterial({ map: textures.portrait, roughness: 0.7 })),
  );
  endPortrait.position.set(0.75, 1.85, -17.95);
  scene.add(endPortrait);

  // Framed pictures along hallway sides
  [-7.2, -11.4, -14.8].forEach((hz, idx) => {
    const f = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.72, 0.56)), darkWoodMat);
    f.position.set(idx % 2 === 0 ? -0.37 : 1.87, 1.72, hz);
    scene.add(f);
    const pic = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.46, 0.6)),
      trackMat(new THREE.MeshStandardMaterial({ map: textures.portrait, roughness: 0.8 })),
    );
    pic.position.set(idx % 2 === 0 ? -0.33 : 1.83, 1.72, hz);
    pic.rotation.y = idx % 2 === 0 ? Math.PI / 2 : -Math.PI / 2;
    scene.add(pic);
  });

  // Hanging tungsten hallway bulb (flickers dynamically!)
  const bulbCord = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.52, 6)), trimWoodMat);
  bulbCord.position.set(0.75, 2.94, -5.85);
  scene.add(bulbCord);

  const hallBulbMesh = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.085, 12, 12)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xffc97a })),
  );
  hallBulbMesh.position.set(0.75, 2.66, -5.85);
  scene.add(hallBulbMesh);

  const hallBulbLight = new THREE.PointLight(0xffb45c, 2.6, 16, 1.45);
  hallBulbLight.position.set(0.75, 2.55, -5.85);
  scene.add(hallBulbLight);

  // Spill light pouring into the bedroom as the door opens
  const hallSpillLight = new THREE.PointLight(0xffa94d, 0.15, 10, 1.6);
  hallSpillLight.position.set(0.75, 1.55, -3.55);
  scene.add(hallSpillLight);

  // Faint cold distant hallway light for eerie silhouette depth
  const hallEndLight = new THREE.PointLight(0x88444b, 1.15, 12, 1.5);
  hallEndLight.position.set(0.75, 2.2, -15.5);
  scene.add(hallEndLight);

  // --- CHILD'S BED & ANIMATED WOVEN COBIJA ---
  const bedGroup = new THREE.Group();
  bedGroup.position.set(-0.92, 0, 1.45);

  const bedFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.78, 0.42, 2.55)), darkWoodMat);
  bedFrame.position.y = 0.28;
  bedFrame.castShadow = !isSoftwareGl;
  bedFrame.receiveShadow = true;
  bedGroup.add(bedFrame);

  // Bed legs
  [
    [-0.8, -1.18],
    [0.8, -1.18],
    [-0.8, 1.18],
    [0.8, 1.18],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.16, 0.11)), trimWoodMat);
    leg.position.set(lx, 0.08, lz);
    bedGroup.add(leg);
  });

  // Headboard behind player
  const headboard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.86, 1.15, 0.12)), darkWoodMat);
  headboard.position.set(0, 0.72, 1.24);
  bedGroup.add(headboard);

  // Footboard facing the room
  const footboard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.84, 0.62, 0.1)), darkWoodMat);
  footboard.position.set(0, 0.48, -1.24);
  bedGroup.add(footboard);

  // Mattress
  const mattress = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.66, 0.22, 2.4)), fabricWhiteMat);
  mattress.position.y = 0.56;
  mattress.receiveShadow = true;
  bedGroup.add(mattress);

  // Pillow
  const pillow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.18, 0.18, 0.54)), fabricWhiteMat);
  pillow.position.set(0, 0.72, 0.92);
  bedGroup.add(pillow);

  scene.add(bedGroup);

  // Animated blanket (covers camera softly when player sleeps/hides)
  const blanketGroup = new THREE.Group();
  blanketGroup.position.set(-0.92, 0.74, 0.68);
  const blanketMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cobija,
      roughness: 0.92,
      metalness: 0.02,
      color: 0xffffff,
    }),
  );
  const blanketBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.74, 0.12, 1.68)), blanketMat);
  blanketBody.position.set(0, 0.04, 0);
  blanketBody.receiveShadow = true;
  blanketGroup.add(blanketBody);
  scene.add(blanketGroup);

  // --- NIGHTSTAND, VELADORA & ANALOG/DIGITAL ALARM CLOCK ---
  const nightstand = new THREE.Group();
  nightstand.position.set(-2.22, 0, 0.65);

  const nsBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.66, 0.62)), darkWoodMat);
  nsBody.position.y = 0.36;
  nsBody.castShadow = !isSoftwareGl;
  nsBody.receiveShadow = true;
  nightstand.add(nsBody);

  const nsTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.76, 0.06, 0.68)), trimWoodMat);
  nsTop.position.y = 0.71;
  nightstand.add(nsTop);

  const nsKnob = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.025, 8, 8)), brassMat);
  nsKnob.position.set(0.35, 0.42, 0);
  nightstand.add(nsKnob);

  // Primary Mexican glass veladora
  const veladoraFlames: THREE.Mesh[] = [];
  const createVeladora = (ox: number, oz: number, scale = 1) => {
    const g = new THREE.Group();
    g.position.set(ox, 0.74, oz);
    g.scale.setScalar(scale);

    const jar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.068, 0.058, 0.22, 14)),
      trackMat(
        new THREE.MeshStandardMaterial({
          map: textures.veladoraLabel,
          roughness: 0.3,
          metalness: 0.05,
        }),
      ),
    );
    jar.position.y = 0.11;
    g.add(jar);

    const flame = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.026, 0.088, 10)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0xffd275 })),
    );
    flame.position.y = 0.26;
    g.add(flame);
    veladoraFlames.push(flame);
    return g;
  };
  nightstand.add(createVeladora(0.06, -0.06, 1.0));

  // Upgrade veladora altar extras (revealed at veladora lv >= 1)
  const veladoraExtras = new THREE.Group();
  veladoraExtras.add(createVeladora(-0.14, 0.12, 0.85));
  veladoraExtras.add(createVeladora(-0.12, -0.18, 0.78));
  veladoraExtras.visible = false;
  nightstand.add(veladoraExtras);

  // Dynamic alarm clock showing 12:00 AM -> 6:00 AM
  const clockCanvas = document.createElement('canvas');
  clockCanvas.width = 256;
  clockCanvas.height = 128;
  const clockCtx = clockCanvas.getContext('2d')!;
  const clockTexture = new THREE.CanvasTexture(clockCanvas);
  clockTexture.colorSpace = THREE.SRGBColorSpace;
  disposables.push(clockTexture);

  const clockBox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, 0.13, 0.12)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x16161c, roughness: 0.45, metalness: 0.2 })),
  );
  clockBox.position.set(0.18, 0.8, 0.18);
  clockBox.rotation.y = 0.82;
  nightstand.add(clockBox);

  const clockScreen = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.2, 0.095)),
    trackMat(new THREE.MeshBasicMaterial({ map: clockTexture })),
  );
  clockScreen.position.set(0, 0.005, 0.062);
  clockBox.add(clockScreen);

  scene.add(nightstand);

  // Veladora flickering point light
  const veladoraLight = new THREE.PointLight(0xff9b38, 1.85, 8.5, 1.5);
  veladoraLight.position.set(-2.12, 1.15, 0.6);
  scene.add(veladoraLight);

  // --- CHILD'S ROOM PROPS (Wardrobe, Toy Chest, Blocks, Teddy Bear, Mobile, Drawings) ---
  // Tall wooden wardrobe (ropero) right of doorway, slightly ajar!
  const wardrobe = new THREE.Group();
  wardrobe.position.set(2.38, 0, -2.55);
  const wBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.38, 2.38, 0.72)), darkWoodMat);
  wBody.position.y = 1.19;
  wBody.castShadow = !isSoftwareGl;
  wBody.receiveShadow = true;
  wardrobe.add(wBody);
  const wCrack = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.16, 2.15)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0x020204 })),
  );
  wCrack.position.set(0, 1.18, 0.365);
  wardrobe.add(wCrack);
  const wDoorR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 2.18, 0.06)), trimWoodMat);
  wDoorR.position.set(0.36, 1.18, 0.41);
  wDoorR.rotation.y = 0.22; // Creepy slightly ajar door
  wardrobe.add(wDoorR);
  scene.add(wardrobe);

  // Toy chest & shelf on right wall
  const toyChest = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.95, 0.56, 0.55)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x3f2d21, roughness: 0.75 })),
  );
  toyChest.position.set(2.72, 0.28, -0.35);
  toyChest.rotation.y = -Math.PI / 2;
  toyChest.receiveShadow = true;
  scene.add(toyChest);

  // Colorful painted wooden alphabet blocks (muted under dark lighting)
  const blockSpecs: Array<[number, number, number, number, number]> = [
    [1.82, 0.12, -0.95, 0x9b2226, 0.35],
    [2.08, 0.12, -0.82, 0xca6702, -0.25],
    [1.94, 0.36, -0.89, 0x0a9396, 0.6],
    [1.56, 0.12, -1.25, 0xbb3e03, 0.18],
  ];
  blockSpecs.forEach(([bx, by, bz, col, rot]) => {
    const b = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.24, 0.24, 0.24)),
      trackMat(new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 })),
    );
    b.position.set(bx, by, bz);
    b.rotation.y = rot;
    b.castShadow = !isSoftwareGl;
    b.receiveShadow = true;
    scene.add(b);
  });

  // Stitched teddy bear (peluche) on toy chest whose head subtly rotates toward you!
  const teddyGroup = new THREE.Group();
  teddyGroup.position.set(2.68, 0.56, -0.32);
  teddyGroup.rotation.y = -Math.PI / 2 - 0.35;
  const bearFur = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c3d2e, roughness: 0.96 }));
  const buttonEyeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0a0a0d, roughness: 0.2, metalness: 0.4 }));
  const bearTorso = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.18, 12, 12)), bearFur);
  bearTorso.scale.set(1, 1.15, 0.85);
  bearTorso.position.y = 0.2;
  teddyGroup.add(bearTorso);
  const bearLegL = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.055, 0.22, 8)), bearFur);
  bearLegL.rotation.x = Math.PI / 2;
  bearLegL.position.set(-0.1, 0.07, 0.14);
  const bearLegR = bearLegL.clone();
  bearLegR.position.x = 0.1;
  teddyGroup.add(bearLegL, bearLegR);

  const teddyHead = new THREE.Group();
  teddyHead.position.set(0, 0.47, 0);
  const headSphere = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.145, 12, 12)), bearFur);
  const earL = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.05, 8, 8)), bearFur);
  earL.position.set(-0.11, 0.11, 0);
  const earR = earL.clone();
  earR.position.x = 0.11;
  const snout = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.055, 8, 8)), fabricWhiteMat);
  snout.position.set(0, -0.025, 0.12);
  const bEyeL = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.02, 8, 8)), buttonEyeMat);
  bEyeL.position.set(-0.055, 0.035, 0.125);
  const bEyeR = bEyeL.clone();
  bEyeR.position.x = 0.055;
  teddyHead.add(headSphere, earL, earR, snout, bEyeL, bEyeR);
  teddyGroup.add(teddyHead);
  scene.add(teddyGroup);

  // Star projector dome nightlight (revealed at nightlight lv >= 1)
  const starDomeGroup = new THREE.Group();
  starDomeGroup.position.set(2.68, 0.56, 0.35);
  const domeBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.14, 0.17, 0.12, 16)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.4, metalness: 0.3 })),
  );
  domeBase.position.y = 0.06;
  const domeCap = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.135, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: textures.starProjection,
        color: 0x93c5fd,
      }),
    ),
  );
  domeCap.position.y = 0.12;
  starDomeGroup.add(domeBase, domeCap);
  starDomeGroup.visible = false;
  scene.add(starDomeGroup);

  const starProjectorLight = new THREE.PointLight(0x60a5fa, 0, 9.5, 1.4);
  starProjectorLight.position.set(2.4, 1.4, 0.2);
  scene.add(starProjectorLight);

  // Hanging guardian talisman / rosary charm near bed (nerves upgrade)
  const talismanUpgradeGroup = new THREE.Group();
  talismanUpgradeGroup.position.set(-1.72, 1.95, 0.2);
  const cord = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.45, 6)), brassMat);
  const crossV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.032, 0.22, 0.02)), brassMat);
  crossV.position.y = -0.26;
  const crossH = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.032, 0.02)), brassMat);
  crossH.position.y = -0.21;
  talismanUpgradeGroup.add(cord, crossV, crossH);
  talismanUpgradeGroup.visible = false;
  scene.add(talismanUpgradeGroup);

  // Child's drawing taped on back-left wall
  const drawingMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.54, 0.54)),
    trackMat(new THREE.MeshStandardMaterial({ map: textures.childDrawing, roughness: 0.9 })),
  );
  drawingMesh.position.set(-1.15, 1.68, -3.09);
  drawingMesh.rotation.z = -0.04;
  scene.add(drawingMesh);

  // Soft rug under middle of bedroom floor
  const bedRug = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.6, 1.9)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x262030,
        roughness: 0.98,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    ),
  );
  bedRug.rotation.x = -Math.PI / 2;
  bedRug.position.set(0.45, 0.012, -1.1);
  bedRug.receiveShadow = true;
  scene.add(bedRug);

  // Ceiling star mobile gently swaying in the draft
  const mobileGroup = new THREE.Group();
  mobileGroup.position.set(0.15, 2.75, -0.5);
  const mobStem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.85, 6)), trimWoodMat);
  mobStem.position.y = 0.42;
  mobileGroup.add(mobStem);
  const mobBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.75, 0.025, 0.025)), brassMat);
  mobileGroup.add(mobBar);
  [-0.32, 0, 0.32].forEach((mx, i) => {
    const str = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.004, 0.004, 0.3 + i * 0.06, 4)), fabricWhiteMat);
    str.position.set(mx, -(0.15 + i * 0.03), 0);
    const star = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.075, 0)),
      trackMat(new THREE.MeshStandardMaterial({ color: i === 1 ? 0xd97706 : 0x60a5fa, roughness: 0.5 })),
    );
    star.position.set(mx, -(0.32 + i * 0.06), 0);
    mobileGroup.add(str, star);
  });
  scene.add(mobileGroup);

  // Floating dust motes illuminated by moonlight & doorway
  const dustCount = 90;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 6.0;
    dustPos[i * 3 + 1] = 0.35 + Math.random() * 2.6;
    dustPos[i * 3 + 2] = -3.0 + Math.random() * 5.2;
  }
  const dustGeo = trackGeo(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = trackMat(
    new THREE.PointsMaterial({
      color: 0xcbd5e1,
      size: 0.028,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
  );
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  // --- PLAYER FLASHLIGHT (dynamic SpotLight attached to camera) ---
  const flashlight = new THREE.SpotLight(0xdceeff, 0, 12, Math.PI * 0.19, 0.62, 1.4);
  if (!isSoftwareGl) {
    flashlight.castShadow = true;
    flashlight.shadow.mapSize.set(512, 512);
  }
  const flashlightTarget = new THREE.Object3D();
  scene.add(flashlight, flashlightTarget);
  flashlight.target = flashlightTarget;

  // --- LA MADRE (Japanese Yurei + Mexican Folklore Rebozo & Taper Candle) ---
  const mother = buildMotherRig(textures, trackGeo, trackMat, isSoftwareGl);
  mother.root.position.set(0.75, 0, -12.5);
  scene.add(mother.root);

  const applyUpgradesVisual = (upgrades: Record<UpgradeId, number>) => {
    veladoraExtras.visible = upgrades.veladora >= 1;
    latchUpgradeGroup.visible = upgrades.latch >= 1;
    talismanUpgradeGroup.visible = upgrades.nerves >= 1;
    starDomeGroup.visible = upgrades.nightlight >= 1;
    starProjectorLight.intensity = upgrades.nightlight >= 1 ? 0.6 + upgrades.nightlight * 0.14 : 0;

    // Richer warm blanket tint with blanket upgrades
    const warmth = Math.min(1, upgrades.blanket / 6);
    blanketMat.color.setRGB(1, 1 - warmth * 0.06, 1 - warmth * 0.12);
  };

  const updateClockDisplay = (text: string) => {
    clockCtx.fillStyle = '#07070b';
    clockCtx.fillRect(0, 0, 256, 128);
    clockCtx.fillStyle = '#ef4444';
    clockCtx.font = 'bold 62px monospace';
    clockCtx.textAlign = 'center';
    clockCtx.textBaseline = 'middle';
    clockCtx.fillText(text, 128, 66);
    clockTexture.needsUpdate = true;
  };
  updateClockDisplay('12:00');

  return {
    scene,
    camera,
    doorPivot,
    doorGapGlow,
    doorShadowBlocker,
    blanketGroup,
    blanketMat,
    veladoraLight,
    veladoraFlames,
    veladoraExtras,
    moonLight,
    lightningLight,
    hallBulbLight,
    hallBulbMesh,
    hallSpillLight,
    hallEndLight,
    flashlight,
    flashlightTarget,
    starDomeGroup,
    starProjectorLight,
    latchUpgradeGroup,
    talismanUpgradeGroup,
    curtainLeft,
    curtainRight,
    mobileGroup,
    teddyHead,
    dustPoints,
    clockCanvas,
    clockCtx,
    clockTexture,
    mother,
    applyUpgradesVisual,
    updateClockDisplay,
    dispose: () => {
      envTex.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}

function buildMotherRig(
  textures: ProceduralTextureSet,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  isSoftwareGl: boolean,
): MotherRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const gownMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0e0d13, roughness: 0.96, metalness: 0.0 }));
  const rebozoMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2d1018, roughness: 0.88, metalness: 0.04 }));
  const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd0c7c2, roughness: 0.62, metalness: 0.04 }));
  const hairMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x040407, roughness: 0.9, metalness: 0.08 }));
  const socketMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x0a0305 }));
  const eyeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff2b4a }));

  // Ground contact shadow plane
  const shadowPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.5, 1.5)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.65,
      }),
    ),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  root.add(shadowPlane);

  // Lower tattered gown skirt (tall unsettling silhouette: ~2.12m tall)
  const skirt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.56, 1.48, 16, 1, false)), gownMat);
  skirt.position.y = 0.74;
  skirt.castShadow = !isSoftwareGl;
  body.add(skirt);

  // Upper torso
  const torso = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.28, 0.62, 12)), gownMat);
  torso.position.y = 1.62;
  torso.castShadow = !isSoftwareGl;
  body.add(torso);

  // Mexican draped rebozo shawl around shoulders
  const shawl = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.25, 0.095, 10, 18)), rebozoMat);
  shawl.rotation.x = Math.PI / 2;
  shawl.scale.set(1.18, 0.86, 1.0);
  shawl.position.set(0, 1.84, 0.02);
  body.add(shawl);

  // Hanging shawl front drape
  const shawlTail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 0.65, 0.07)), rebozoMat);
  shawlTail.position.set(-0.22, 1.52, 0.17);
  shawlTail.rotation.z = 0.08;
  body.add(shawlTail);

  // Head group (pivots for eerie tilt while peeking into the bedroom!)
  const head = new THREE.Group();
  head.position.set(0, 2.02, 0.04);
  const skull = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.195, 16, 16)), skinMat);
  skull.scale.set(0.88, 1.12, 0.94);
  head.add(skull);

  // Long raven-black yurei hair crown + flanking curtains
  const hairTop = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.212, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58)), hairMat);
  hairTop.position.set(0, 0.03, -0.02);
  head.add(hairTop);

  const hairBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.39, 0.96, 0.14)), hairMat);
  hairBack.position.set(0, -0.35, -0.14);
  hairBack.rotation.x = 0.1;
  head.add(hairBack);

  const hairLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.78, 0.18)), hairMat);
  hairLeft.position.set(-0.155, -0.25, 0.03);
  hairLeft.rotation.z = 0.07;
  head.add(hairLeft);

  const hairRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.82, 0.18)), hairMat);
  hairRight.position.set(0.155, -0.27, 0.03);
  hairRight.rotation.z = -0.06;
  head.add(hairRight);

  // Sunken dark eyes + tiny ember pupils + shadowed open mouth
  const sockL = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.042, 10, 10)), socketMat);
  sockL.scale.set(1.15, 0.72, 0.5);
  sockL.position.set(-0.066, 0.02, 0.165);
  const sockR = sockL.clone();
  sockR.position.x = 0.066;
  head.add(sockL, sockR);

  const eyeLeft = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.015, 8, 8)), eyeMat);
  eyeLeft.position.set(-0.066, 0.022, 0.184);
  const eyeRight = eyeLeft.clone();
  eyeRight.position.x = 0.066;
  head.add(eyeLeft, eyeRight);

  const mouth = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.044, 10, 8)), socketMat);
  mouth.scale.set(0.72, 1.15, 0.4);
  mouth.position.set(0, -0.092, 0.158);
  head.add(mouth);

  body.add(head);

  // Left arm (grips doorway edge when peeking)
  const armLeft = new THREE.Group();
  armLeft.position.set(-0.28, 1.82, 0.04);
  const sleeveL = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.052, 0.62, 8)), gownMat);
  sleeveL.position.y = -0.28;
  const handL = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.048, 8, 8)), skinMat);
  handL.scale.set(0.8, 1.25, 0.6);
  handL.position.y = -0.62;
  armLeft.add(sleeveL, handL);
  body.add(armLeft);

  // Right arm holding thin glowing taper candle (under-lighting her face!)
  const armRight = new THREE.Group();
  armRight.position.set(0.28, 1.82, 0.04);
  const sleeveR = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.052, 0.62, 8)), gownMat);
  sleeveR.position.y = -0.28;
  const handR = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.048, 8, 8)), skinMat);
  handR.scale.set(0.8, 1.25, 0.6);
  handR.position.y = -0.62;

  const taper = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.016, 0.02, 0.26, 8)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xe7dfd3, roughness: 0.7 })),
  );
  taper.position.set(0.02, -0.5, 0.08);
  taper.rotation.x = 0.28;

  const candleFlame = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.024, 0.08, 8)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xffd07a })),
  );
  candleFlame.position.set(0.02, -0.34, 0.12);

  const candleLight = new THREE.PointLight(0xff9233, 1.35, 4.8, 1.8);
  candleLight.position.set(0.02, -0.32, 0.15);

  armRight.add(sleeveR, handR, taper, candleFlame, candleLight);
  body.add(armRight);

  return {
    root,
    body,
    head,
    hairLeft,
    hairRight,
    armLeft,
    armRight,
    candleFlame,
    candleLight,
    eyeLeft,
    eyeRight,
    shadowPlane,
  };
}
