import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createCrateSequence } from '../engine/crateSequence';
import { bevelBox, buildStage, contactShadow, copies, createCaseFrame, createRealisticTextures, scaleUv, type RealisticTextures, type StageKind } from './realism';
import type { FaultId, PLCSnapshot } from '../engine/PLCScanEngine';
import type { PLCAudioSynth } from '../engine/PLCAudioSynth';

export type FactorySceneId = 'conveyor' | 'tank' | 'gate' | 'traffic' | 'cabinet';
export type CameraPresetId = 'iso' | 'top' | 'front' | 'side';

export interface SceneIOInfo {
  address: string;
  label: string;
  kind: 'button' | 'toggle' | 'sensor' | 'actuator';
}

export interface FactorySceneDescriptor {
  id: FactorySceneId;
  name: string;
  shortName: string;
  description: string;
  inputs: SceneIOInfo[];
  outputs: SceneIOInfo[];
  analogSummary?: string;
  hi: { name: string; shortName: string; description: string };
}

export interface ProjectedTag {
  id: string;
  address: string;
  label: string;
  kind: 'input' | 'output' | 'analog';
  active: boolean;
  valueText?: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface ConveyorSortStats {
  metalPushed: number;
  cardboardPushed: number;
  metalPassed: number;
  cardboardPassed: number;
}

interface TagAnchor {
  id: string;
  address: string;
  label: string;
  kind: 'input' | 'output' | 'analog';
  worldPos: THREE.Vector3;
  objectRef?: THREE.Object3D;
  localOffset?: THREE.Vector3;
}

export const FACTORY_SCENE_DESCRIPTORS: Record<FactorySceneId, FactorySceneDescriptor> = {
  conveyor: {
    id: 'conveyor',
    name: '3D Conveyor & Dual-Sensor Sorter',
    shortName: 'Conveyor Sorter',
    description:
      'Motorized roller conveyor with IR optical sensor (I0.2), inductive metal coil (I0.4), VFD speed (QW0) & pneumatic diverter.',
    inputs: [
      { address: 'I0.0', label: 'Start Pushbutton', kind: 'button' },
      { address: 'I0.1', label: 'Stop / E-Stop', kind: 'button' },
      { address: 'I0.2', label: 'IR Optical Sensor', kind: 'sensor' },
      { address: 'I0.3', label: 'Manual Pusher Test', kind: 'button' },
      { address: 'I0.4', label: 'Inductive Metal Sensor', kind: 'sensor' },
    ],
    outputs: [
      { address: 'Q0.0', label: 'Conveyor Forward', kind: 'actuator' },
      { address: 'Q0.1', label: 'Conveyor Reverse', kind: 'actuator' },
      { address: 'Q0.2', label: 'Pneumatic Pusher', kind: 'actuator' },
      { address: 'Q0.3', label: 'Run Beacon Lamp', kind: 'actuator' },
    ],
    analogSummary: 'IW0: Line Load • QW0: VFD Motor Speed %',
    hi: {
      name: '3D कन्वेयर और दो-सेंसर सॉर्टर',
      shortName: 'कन्वेयर सॉर्टर',
      description:
        'मोटर वाला कन्वेयर: IR सेंसर (I0.2), धातु पहचानने वाला सेंसर (I0.4), VFD स्पीड (QW0) और न्यूमेटिक पुशर।',
    },
  },
  tank: {
    id: 'tank',
    name: '3D Automated Tank & PID Pump',
    shortName: 'Tank & Pump',
    description:
      'Glass process tank with live fluid shader, high/low float switches, proportional VFD fill pump (QW0) & level transmitter (IW0).',
    inputs: [
      { address: 'I0.0', label: 'Auto Mode / Start', kind: 'toggle' },
      { address: 'I0.1', label: 'Manual Drain Cmd', kind: 'button' },
      { address: 'I0.2', label: 'Low-Level Float (22%)', kind: 'sensor' },
      { address: 'I0.3', label: 'High-Level Float (82%)', kind: 'sensor' },
    ],
    outputs: [
      { address: 'Q0.0', label: 'Inlet Fill Pump', kind: 'actuator' },
      { address: 'Q0.1', label: 'Drain Solenoid Valve', kind: 'actuator' },
      { address: 'Q0.2', label: 'Overflow Alarm Strobe', kind: 'actuator' },
    ],
    analogSummary: 'IW0: Tank Level (0-1000) • QW0: Pump Flow %',
    hi: {
      name: '3D ऑटोमैटिक टैंक और PID पंप',
      shortName: 'टैंक और पंप',
      description:
        'काँच का टैंक: ऊपर और नीचे के फ़्लोट स्विच, VFD पंप (QW0) और लेवल ट्रांसमीटर (IW0)।',
    },
  },
  gate: {
    id: 'gate',
    name: '3D Factory Motorized Gate',
    shortName: 'Motorized Gate',
    description:
      'Hazard-striped sliding security gate with open/close limits, safety photo-eye (I0.4) & position transmitter (IW1).',
    inputs: [
      { address: 'I0.0', label: 'Open Gate Button', kind: 'button' },
      { address: 'I0.1', label: 'Close Gate Button', kind: 'button' },
      { address: 'I0.2', label: 'Opened Limit Switch', kind: 'sensor' },
      { address: 'I0.3', label: 'Closed Limit Switch', kind: 'sensor' },
      { address: 'I0.4', label: 'Safety Photo-Eye Beam', kind: 'sensor' },
    ],
    outputs: [
      { address: 'Q0.0', label: 'Gate Motor Open', kind: 'actuator' },
      { address: 'Q0.1', label: 'Gate Motor Close', kind: 'actuator' },
      { address: 'Q0.2', label: 'Gate Warning Beacon', kind: 'actuator' },
    ],
    analogSummary: 'IW1: Gate Position (0-1000)',
    hi: {
      name: '3D फ़ैक्टरी का मोटर वाला गेट',
      shortName: 'मोटर वाला गेट',
      description:
        'स्लाइडिंग गेट: खुले/बंद की लिमिट स्विच, सुरक्षा फ़ोटो-आई (I0.4) और पोज़िशन ट्रांसमीटर (IW1)।',
    },
  },
  traffic: {
    id: 'traffic',
    name: '3D Smart Traffic Intersection',
    shortName: 'Traffic Control',
    description:
      '2-way urban intersection with 3D signal heads, glowing lens halos, animated vehicles & emergency override.',
    inputs: [
      { address: 'I0.0', label: 'Pedestrian Crosswalk', kind: 'button' },
      { address: 'I0.1', label: 'Emergency All-Red', kind: 'toggle' },
    ],
    outputs: [
      { address: 'Q0.0', label: 'N/S Red Light', kind: 'actuator' },
      { address: 'Q0.1', label: 'N/S Yellow Light', kind: 'actuator' },
      { address: 'Q0.2', label: 'N/S Green Light', kind: 'actuator' },
      { address: 'Q0.3', label: 'E/W Red Light', kind: 'actuator' },
      { address: 'Q0.4', label: 'E/W Yellow Light', kind: 'actuator' },
      { address: 'Q0.5', label: 'E/W Green Light', kind: 'actuator' },
    ],
    hi: {
      name: '3D स्मार्ट ट्रैफ़िक चौराहा',
      shortName: 'ट्रैफ़िक कंट्रोल',
      description: 'दो सड़कों का चौराहा: 3D सिग्नल, चलती गाड़ियाँ और इमरजेंसी ऑल-रेड।',
    },
  },
  cabinet: {
    id: 'cabinet',
    name: '3D Control Cabinet Sandbox',
    shortName: 'Control Cabinet',
    description:
      'Brushed stainless PLC panel with 4 buttons, 2 toggles, interactive analog potentiometer (IW1), 4 pilot lamps, buzzer & 7-seg.',
    inputs: [
      { address: 'I0.0', label: 'Green Pushbutton', kind: 'button' },
      { address: 'I0.1', label: 'Red Pushbutton', kind: 'button' },
      { address: 'I0.2', label: 'Blue Pushbutton', kind: 'button' },
      { address: 'I0.3', label: 'Yellow Pushbutton', kind: 'button' },
      { address: 'I0.4', label: 'Selector Switch A', kind: 'toggle' },
      { address: 'I0.5', label: 'Selector Switch B', kind: 'toggle' },
    ],
    outputs: [
      { address: 'Q0.0', label: 'Green Pilot Lamp', kind: 'actuator' },
      { address: 'Q0.1', label: 'Amber Pilot Lamp', kind: 'actuator' },
      { address: 'Q0.2', label: 'Cyan Pilot Lamp', kind: 'actuator' },
      { address: 'Q0.3', label: 'Red Pilot Lamp', kind: 'actuator' },
      { address: 'Q0.4', label: 'Industrial Buzzer', kind: 'actuator' },
    ],
    analogSummary: 'IW1: 3D Rotary Potentiometer (0-100%)',
    hi: {
      name: '3D कंट्रोल कैबिनेट सैंडबॉक्स',
      shortName: 'कंट्रोल कैबिनेट',
      description:
        'PLC पैनल: 4 बटन, 2 टॉगल, घूमने वाला पोटेंशियोमीटर (IW1), 4 लैंप, बज़र और डिस्प्ले।',
    },
  },
};

interface InteractiveControl {
  mesh: THREE.Object3D;
  inputIndex: number;
  isToggle: boolean;
  isPotentiometer?: boolean;
  baseY: number;
  onToggleVisual?: (active: boolean) => void;
}

interface BoxEntity {
  mesh: THREE.Group;
  isMetal: boolean;
  x: number;
  z: number;
  vz: number;
  vy: number;
  y: number;
  rotX: number;
  rotZ: number;
  pushed: boolean;
  outcomeRecorded: boolean;
}

interface TrafficCar {
  mesh: THREE.Group;
  axis: 'NS' | 'EW';
  pos: number;
  speed: number;
  wheels: THREE.Mesh[];
  brakeMat: THREE.MeshStandardMaterial;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  r: number;
  g: number;
  b: number;
}

function createHazardStripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#111827';
  for (let i = -256; i < 512; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 24, 0);
    ctx.lineTo(i - 232, 256);
    ctx.lineTo(i - 256, 256);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBeltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#2c2d2f';
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 2600; i++) {
    const v = 30 + Math.random() * 45;
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 128, 1.5, 1.5);
  }
  ctx.strokeStyle = '#55575b';
  ctx.lineWidth = 4;
  for (let x = 0; x < 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 14, 64);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }
  // Subtle edge grip dots
  ctx.fillStyle = '#1b1c1e';
  for (let x = 8; x < 256; x += 16) {
    ctx.fillRect(x, 4, 4, 6);
    ctx.fillRect(x, 118, 4, 6);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBrushedMetalTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const shade = 115 + Math.floor(Math.random() * 55);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, 256, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createGlowSpriteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.28, 'rgba(255,255,255,0.65)');
  grad.addColorStop(0.65, 'rgba(255,255,255,0.16)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Cars drive a loop of this length and wait with the bonnet behind the stop line. */
const TRAFFIC_LOOP = 34;
const TRAFFIC_STOP_POS = -3.0;

export class FactoryScenes3D {
  private container: HTMLElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private audio: PLCAudioSynth;

  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private textures: RealisticTextures;
  private stages: Partial<Record<StageKind, THREE.Group>> = {};
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private brushedMetalTex: THREE.CanvasTexture | null = null;
  private glowSpriteTex: THREE.CanvasTexture | null = null;

  private activeSceneId: FactorySceneId = 'conveyor';
  private sceneGroup: THREE.Group = new THREE.Group();
  private interactiveControls: InteractiveControl[] = [];
  private tagAnchors: TagAnchor[] = [];
  private raycaster = new THREE.Raycaster();
  private pointerDownPos = new THREE.Vector2();
  private activePressControl: InteractiveControl | null = null;
  private activePotControl: InteractiveControl | null = null;

  // Smooth damped camera preset transitions & responsive framing
  private camLerpActive = false;
  private camLerpPos = new THREE.Vector3();
  private camLerpTarget = new THREE.Vector3();
  private lastPresetId: CameraPresetId = 'iso';
  private userOrbited = false;
  private contextLost = false;

  private resizeObserver: ResizeObserver;
  private rafId = 0;
  private frameSum = 0;
  private frameCount = 0;
  private lastTime = performance.now();
  private latestSnapshot: PLCSnapshot | null = null;
  private prevOutputs: boolean[] = Array(8).fill(false);

  private onManualInput: (index: number, state: boolean) => void;
  private onSensorUpdate: (sensors: boolean[]) => void;
  private onAnalogSensorUpdate?: (values: number[]) => void;
  private onManualAnalogUpdate?: (index: number, value: number) => void;
  private onSortEvent?: (stats: ConveyorSortStats) => void;
  private onContextLostChange?: (lost: boolean) => void;
  private handleContextLostBound = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.onContextLostChange?.(true);
  };
  private handleContextRestoredBound = (): void => {
    this.contextLost = false;
    // The reflection map only lived on the GPU, so it has to be rendered again
    this.buildEnvironment();
    this.handleResize();
    this.onContextLostChange?.(false);
  };

  // Lightweight pre-allocated particle pool (Zero-asset Three.Points)
  private readonly maxParticles = 140;
  private particlePool: ParticleSlot[] = [];
  private particlePositions: Float32Array;
  private particleColors: Float32Array;
  private particleGeo: THREE.BufferGeometry;
  private particlePoints: THREE.Points;

  // Scene 1: Conveyor state
  private conveyorBeltTex: THREE.CanvasTexture | null = null;
  private conveyorRollers: THREE.Mesh[] = [];
  private conveyorBoxes: BoxEntity[] = [];
  private boxSpawnTimer = 0;
  private binCrates: { mesh: THREE.Group; target: THREE.Vector3 }[] = [];
  private binSlot = 0;
  private nextCrateIsMetal = createCrateSequence();
  private sensorBeamMesh: THREE.Mesh | null = null;
  private sensorLedMesh: THREE.Mesh | null = null;
  private metalCoilMat: THREE.MeshStandardMaterial | null = null;
  private metalLedMesh: THREE.Mesh | null = null;
  private metalHaloSprite: THREE.Sprite | null = null;
  private pusherRodGroup: THREE.Group | null = null;
  private pusherExt = 0;
  private conveyorBeaconMat: THREE.MeshStandardMaterial | null = null;
  private conveyorBeaconHalo: THREE.Sprite | null = null;
  private conveyorBeaconLight: THREE.PointLight | null = null;
  private sortStats: ConveyorSortStats = {
    metalPushed: 0,
    cardboardPushed: 0,
    metalPassed: 0,
    cardboardPassed: 0,
  };

  // Scene 2: Tank state
  private tankLevel = 0.25;
  private waterShaderMat: THREE.ShaderMaterial | null = null;
  private waterMesh: THREE.Mesh | null = null;
  private waterStreamMesh: THREE.Mesh | null = null;
  private drainStreamMesh: THREE.Mesh | null = null;
  private pumpImpeller: THREE.Group | null = null;
  private drainValveHandle: THREE.Mesh | null = null;
  private lowFloatMesh: THREE.Group | null = null;
  private highFloatMesh: THREE.Group | null = null;
  private tankAlarmMat: THREE.MeshStandardMaterial | null = null;
  private tankAlarmHalo: THREE.Sprite | null = null;
  private tankAlarmLight: THREE.PointLight | null = null;
  private splashTimer = 0;

  // Scene 3: Gate state
  private gatePosition = 0; // 0 = closed, 1 = open
  private gateLeafGroup: THREE.Group | null = null;
  private gateOpenLed: THREE.MeshStandardMaterial | null = null;
  private gateClosedLed: THREE.MeshStandardMaterial | null = null;
  private gatePhotoBeamMat: THREE.MeshStandardMaterial | null = null;
  private gateBeaconMat: THREE.MeshStandardMaterial | null = null;
  private gateBeaconHalo: THREE.Sprite | null = null;
  private gateObstacleMesh: THREE.Group | null = null;
  private gateObstacleBlocking = false;
  private gateWheels: THREE.Mesh[] = [];
  /** Kept between visits: the shadow pass holds on to it and would upload it again. */
  private gateStripeTex: THREE.CanvasTexture | null = null;

  // Scene 4: Traffic state
  private trafficLenses: {
    nsRed?: THREE.MeshStandardMaterial;
    nsYellow?: THREE.MeshStandardMaterial;
    nsGreen?: THREE.MeshStandardMaterial;
    ewRed?: THREE.MeshStandardMaterial;
    ewYellow?: THREE.MeshStandardMaterial;
    ewGreen?: THREE.MeshStandardMaterial;
  } = {};
  private trafficHalos: {
    nsRed?: THREE.Sprite;
    nsYellow?: THREE.Sprite;
    nsGreen?: THREE.Sprite;
    ewRed?: THREE.Sprite;
    ewYellow?: THREE.Sprite;
    ewGreen?: THREE.Sprite;
  } = {};
  private trafficCars: TrafficCar[] = [];

  // Scene 5: Cabinet state
  private cabinetLampMats: THREE.MeshStandardMaterial[] = [];
  private cabinetLampHalos: THREE.Sprite[] = [];
  private cabinetBuzzerMesh: THREE.Mesh | null = null;
  private cabinetDisplayCanvas: HTMLCanvasElement | null = null;
  private cabinetDisplayTex: THREE.CanvasTexture | null = null;
  private cabinetPotKnobGroup: THREE.Group | null = null;
  private cabinetPotValue = 0.5; // 0..1 -> IW1 0..1000
  private toggleStates: Record<number, boolean> = {};

  private faultSparkTimer = 0;

  constructor(
    container: HTMLElement,
    audio: PLCAudioSynth,
    callbacks: {
      onManualInput: (index: number, state: boolean) => void;
      onSensorUpdate: (sensors: boolean[]) => void;
      onAnalogSensorUpdate?: (values: number[]) => void;
      onManualAnalogUpdate?: (index: number, value: number) => void;
      onSortEvent?: (stats: ConveyorSortStats) => void;
      onContextLostChange?: (lost: boolean) => void;
    }
  ) {
    this.container = container;
    this.audio = audio;
    this.onManualInput = callbacks.onManualInput;
    this.onSensorUpdate = callbacks.onSensorUpdate;
    this.onAnalogSensorUpdate = callbacks.onAnalogSensorUpdate;
    this.onManualAnalogUpdate = callbacks.onManualAnalogUpdate;
    this.onSortEvent = callbacks.onSortEvent;
    this.onContextLostChange = callbacks.onContextLostChange;

    this.scene = new THREE.Scene();
    this.textures = createRealisticTextures();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const initialAspect = width / height;
    const initialFov = 44 + (initialAspect < 1.1 ? Math.min(10, (1.1 - initialAspect) * 16) : 0);
    this.camera = new THREE.PerspectiveCamera(initialFov, initialAspect, 0.1, 100);
    this.camera.position.set(4.8, 4.1, 5.8);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestoredBound);
    container.appendChild(this.renderer.domElement);

    this.buildEnvironment();

    this.brushedMetalTex = createBrushedMetalTexture();
    this.glowSpriteTex = createGlowSpriteTexture();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.05;
    this.controls.minDistance = 3.0;
    this.controls.maxDistance = 15;
    this.controls.addEventListener('start', () => {
      // User manual orbit immediately yields preset transition
      this.camLerpActive = false;
      this.userOrbited = true;
    });

    // Initialize pre-allocated particle system
    this.particlePositions = new Float32Array(this.maxParticles * 3);
    this.particleColors = new Float32Array(this.maxParticles * 3);
    for (let i = 0; i < this.maxParticles; i++) {
      this.particlePool.push({
        active: false,
        x: 0,
        y: -99,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        r: 1,
        g: 1,
        b: 1,
      });
      this.particlePositions[i * 3 + 1] = -99;
    }
    this.particleGeo = new THREE.BufferGeometry();
    this.particleGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.particlePositions, 3)
    );
    this.particleGeo.setAttribute(
      'color',
      new THREE.BufferAttribute(this.particleColors, 3)
    );
    const particleMat = new THREE.PointsMaterial({
      size: 0.13,
      map: this.glowSpriteTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.particlePoints = new THREE.Points(this.particleGeo, particleMat);
    this.particlePoints.frustumCulled = false;
    this.scene.add(this.particlePoints);

    this.setupLighting();
    this.scene.add(this.sceneGroup);

    this.bindPointerEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.loadScene('conveyor');
    this.animate();
  }

  /** Studio PBR IBL environment via PMREMGenerator + RoomEnvironment. */
  private buildEnvironment(): void {
    this.envRenderTarget?.dispose();
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.55;
    roomEnv.dispose();
    pmremGenerator.dispose();
  }

  private setupLighting(): void {
    this.hemiLight = new THREE.HemisphereLight('#dfe9f2', '#5a554e', 0.7);
    this.scene.add(this.hemiLight);

    const sun = new THREE.DirectionalLight('#fff1dc', 2.4);
    sun.position.set(6, 10, 7);
    sun.castShadow = true;
    // Phones and tablets start with the smaller shadow map
    const shadowSize = window.matchMedia('(pointer: coarse)').matches ? 1024 : 2048;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 28;
    const d = 7;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 3;
    this.scene.add(sun);
    this.sunLight = sun;

    const fill = new THREE.DirectionalLight('#bcd4ea', 0.5);
    fill.position.set(-6, 5, -6);
    this.scene.add(fill);
  }

  /** Factory hall for indoor machines, daylight for the gate and the crossing. */
  private showStage(kind: StageKind): void {
    this.stages[kind] ??= buildStage(kind, this.textures);
    for (const stage of Object.values(this.stages)) this.scene.remove(stage);
    this.scene.add(this.stages[kind]);
    const outdoor = kind !== 'hall';
    const haze = outdoor ? '#c3cfd6' : '#59636b';
    this.scene.background = new THREE.Color(haze);
    this.scene.fog = new THREE.Fog(haze, outdoor ? 22 : 14, outdoor ? 62 : 46);
    this.hemiLight.intensity = outdoor ? 0.8 : 0.6;
    this.sunLight.intensity = outdoor ? 2.3 : 2.0;
  }

  private disposeTree(root: THREE.Object3D, withMaps = false): void {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      for (const mat of [mesh.material ?? []].flat()) {
        if (withMaps) (mat as THREE.MeshStandardMaterial).map?.dispose();
        mat.dispose();
      }
    });
  }

  private createHaloSprite(colorHex: string, scale = 0.45): THREE.Sprite {
    const mat = new THREE.SpriteMaterial({
      map: this.glowSpriteTex,
      color: colorHex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(scale, scale, 1);
    return sprite;
  }

  private emitParticles(
    count: number,
    x: number,
    y: number,
    z: number,
    spread: number,
    baseVy: number,
    baseVz: number,
    r: number,
    g: number,
    b: number,
    maxLife = 0.55
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.maxParticles && spawned < count; i++) {
      const p = this.particlePool[i];
      if (!p.active) {
        p.active = true;
        p.x = x + (Math.random() - 0.5) * 0.14;
        p.y = y + (Math.random() - 0.5) * 0.1;
        p.z = z + (Math.random() - 0.5) * 0.14;
        p.vx = (Math.random() - 0.5) * spread;
        p.vy = baseVy + Math.random() * spread * 0.7;
        p.vz = baseVz + (Math.random() - 0.5) * spread;
        p.life = 0;
        p.maxLife = maxLife * (0.75 + Math.random() * 0.5);
        p.r = r;
        p.g = g;
        p.b = b;
        spawned++;
      }
    }
  }

  private updateParticles(dt: number): void {
    let dirty = false;
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particlePool[i];
      const idx = i * 3;
      if (p.active) {
        dirty = true;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          this.particlePositions[idx + 1] = -99;
        } else {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          p.vy -= 2.6 * dt;
          const fade = 1 - p.life / p.maxLife;
          this.particlePositions[idx] = p.x;
          this.particlePositions[idx + 1] = p.y;
          this.particlePositions[idx + 2] = p.z;
          this.particleColors[idx] = p.r * fade;
          this.particleColors[idx + 1] = p.g * fade;
          this.particleColors[idx + 2] = p.b * fade;
        }
      }
    }
    if (dirty) {
      this.particleGeo.attributes.position.needsUpdate = true;
      this.particleGeo.attributes.color.needsUpdate = true;
    }
  }

  private bindPointerEvents(): void {
    const dom = this.renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      this.audio.unlock();
      this.pointerDownPos.set(e.clientX, e.clientY);
      const hit = this.pickInteractive(e);
      if (hit) {
        if (hit.isPotentiometer) {
          this.activePotControl = hit;
          this.controls.enabled = false;
          return;
        }
        if (!hit.isToggle) {
          this.activePressControl = hit;
          hit.mesh.position.y = hit.baseY - 0.035;
          this.onManualInput(hit.inputIndex, true);
          this.audio.playUiClick();
          this.controls.enabled = false;
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (this.activePotControl) {
        const dx = (e.clientX - this.pointerDownPos.x) * 0.006;
        this.pointerDownPos.set(e.clientX, e.clientY);
        this.setCabinetPotentiometer(Math.max(0, Math.min(1, this.cabinetPotValue + dx)));
        this.onManualAnalogUpdate?.(1, Math.round(this.cabinetPotValue * 1000));
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (this.activePotControl) {
        this.activePotControl = null;
        this.controls.enabled = true;
        return;
      }

      if (this.activePressControl) {
        this.activePressControl.mesh.position.y = this.activePressControl.baseY;
        this.onManualInput(this.activePressControl.inputIndex, false);
        this.activePressControl = null;
        this.controls.enabled = true;
        return;
      }

      const dist = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y
      );
      if (dist < 7) {
        const hit = this.pickInteractive(e);
        if (hit && hit.isToggle) {
          if (hit.inputIndex === -99) {
            this.gateObstacleBlocking = !this.gateObstacleBlocking;
            this.audio.playUiClick();
          } else {
            const next = !this.toggleStates[hit.inputIndex];
            this.toggleStates[hit.inputIndex] = next;
            this.onManualInput(hit.inputIndex, next);
            hit.onToggleVisual?.(next);
            this.audio.playUiClick();
          }
        }
      }
    };

    // The system took the touch away (call, app switch): let go, but never toggle
    const onPointerCancel = () => {
      if (this.activePressControl) {
        this.activePressControl.mesh.position.y = this.activePressControl.baseY;
        this.onManualInput(this.activePressControl.inputIndex, false);
      }
      this.activePressControl = null;
      this.activePotControl = null;
      this.controls.enabled = true;
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);

    (dom as unknown as { _cleanupPointers?: () => void })._cleanupPointers = () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
    };
  }

  private pickInteractive(e: PointerEvent): InteractiveControl | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const targets = this.interactiveControls.map((c) => c.mesh);
    const intersects = this.raycaster.intersectObjects(targets, true);
    if (intersects.length === 0) return null;

    let obj: THREE.Object3D | null = intersects[0].object;
    while (obj) {
      const found = this.interactiveControls.find((c) => c.mesh === obj);
      if (found) return found;
      obj = obj.parent;
    }
    return null;
  }

  private getAspectScale(): number {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const aspect = width / height;
    return aspect < 1 ? Math.min(1.55, 1.05 / Math.max(0.55, aspect)) : 1;
  }

  private handleResize(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.fov = 44 + (aspect < 1.1 ? Math.min(10, (1.1 - aspect) * 16) : 0);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (!this.userOrbited) {
      this.setCameraPreset(this.lastPresetId, true);
    }
  }

  public setCameraPreset(preset: CameraPresetId, immediate = false): void {
    this.lastPresetId = preset;
    const baseTarget = new THREE.Vector3(0, 0.9, 0);
    const isoPos = new THREE.Vector3(4.8, 4.1, 5.8);

    switch (this.activeSceneId) {
      case 'conveyor':
        baseTarget.set(0, 0.85, 0);
        isoPos.set(4.8, 4.1, 5.8);
        break;
      case 'tank':
        baseTarget.set(0, 1.45, 0);
        isoPos.set(4.2, 3.6, 5.2);
        break;
      case 'gate':
        baseTarget.set(0, 1.0, 0);
        isoPos.set(5.4, 3.8, 6.2);
        break;
      case 'traffic':
        baseTarget.set(0, 0.6, 0);
        isoPos.set(6.5, 5.8, 6.5);
        break;
      case 'cabinet':
        baseTarget.set(0, 1.5, 0);
        isoPos.set(0, 2.25, 4.8);
        break;
    }

    const pos = isoPos.clone();
    if (preset === 'top') {
      pos.set(baseTarget.x, baseTarget.y + 7.2, baseTarget.z + 0.45);
    } else if (preset === 'front') {
      pos.set(baseTarget.x, baseTarget.y + 1.3, baseTarget.z + 6.5);
    } else if (preset === 'side') {
      pos.set(baseTarget.x + 6.5, baseTarget.y + 1.5, baseTarget.z + 0.2);
    }

    // Pull camera back on portrait mobile aspects so full machine remains framed
    const aspectScale = this.getAspectScale();
    if (aspectScale > 1) {
      pos.sub(baseTarget).multiplyScalar(aspectScale).add(baseTarget);
    }

    if (immediate) {
      this.camLerpActive = false;
      this.camera.position.copy(pos);
      this.controls.target.copy(baseTarget);
      this.controls.update();
    } else {
      this.camLerpPos.copy(pos);
      this.camLerpTarget.copy(baseTarget);
      this.camLerpActive = true;
    }
  }

  public resetCamera(): void {
    this.userOrbited = false;
    this.setCameraPreset('iso', false);
  }

  public setCabinetPotentiometer(norm: number): void {
    this.cabinetPotValue = Math.max(0, Math.min(1, norm));
    if (this.cabinetPotKnobGroup) {
      // Sweep from -135 deg to +135 deg
      this.cabinetPotKnobGroup.rotation.z = (0.5 - this.cabinetPotValue) * 2.35 * 2;
    }
  }

  public resetSimulationState(): void {
    this.loadScene(this.activeSceneId);
  }

  /** Restarts sort counting; crates already at the sensors are left out of the score. */
  public resetSortStats(): void {
    this.sortStats = {
      metalPushed: 0,
      cardboardPushed: 0,
      metalPassed: 0,
      cardboardPassed: 0,
    };
    for (const box of this.conveyorBoxes) {
      if (box.x > -0.9) box.outcomeRecorded = true;
    }
  }

  public syncToggleVisual(inputIndex: number, active: boolean): void {
    this.toggleStates[inputIndex] = active;
    for (const ctrl of this.interactiveControls) {
      if (ctrl.isToggle && ctrl.inputIndex === inputIndex) {
        ctrl.onToggleVisual?.(active);
      }
    }
  }

  public getProjectedTags(): ProjectedTag[] {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width <= 0 || height <= 0) return [];

    const snap = this.latestSnapshot;
    const vec = new THREE.Vector3();

    return this.tagAnchors.map((a) => {
      if (a.objectRef) {
        a.objectRef.getWorldPosition(vec);
        if (a.localOffset) vec.add(a.localOffset);
      } else {
        vec.copy(a.worldPos);
      }

      vec.project(this.camera);
      const inFront = vec.z >= -1 && vec.z <= 1;
      const rawX = (vec.x * 0.5 + 0.5) * width;
      const rawY = (-vec.y * 0.5 + 0.5) * height;

      let active = false;
      let valueText: string | undefined;

      if (snap) {
        if (a.address.startsWith('I0.')) {
          active = snap.inputs[Number(a.address.slice(3))] ?? false;
        } else if (a.address.startsWith('Q0.')) {
          active = snap.outputs[Number(a.address.slice(3))] ?? false;
        } else if (a.address.startsWith('IW')) {
          const val = snap.analogInputs[Number(a.address.slice(2))] ?? 0;
          active = val > 0;
          valueText = `${(val / 10).toFixed(1)}%`;
        } else if (a.address.startsWith('QW')) {
          const val = snap.analogOutputs[Number(a.address.slice(2))] ?? 0;
          active = val > 0.5;
          valueText = `${Math.round(val)}%`;
        }
      }

      const displaySub = valueText ?? a.label;
      const estTagWidth = Math.min(148, Math.max(76, (a.address.length + displaySub.length) * 6.2 + 26));
      const estTagHeight = 24;
      const maxX = Math.max(8, width - estTagWidth - 8);
      const maxY = Math.max(44, height - 40);
      const clampedX = Math.max(8, Math.min(maxX, rawX - estTagWidth / 2));
      const clampedY = Math.max(44, Math.min(maxY, rawY - estTagHeight - 6));
      const onScreen =
        inFront && rawX >= -40 && rawX <= width + 40 && rawY >= -40 && rawY <= height + 40;

      return {
        id: a.id,
        address: a.address,
        label: a.label,
        kind: a.kind,
        active,
        valueText,
        x: clampedX,
        y: clampedY,
        visible: onScreen,
      };
    });
  }

  /** Builds a scene with its machine in the starting position. */
  public loadScene(id: FactorySceneId): void {
    this.activeSceneId = id;
    this.tankLevel = 0.25;
    this.gatePosition = 0;
    this.gateObstacleBlocking = false;
    this.pusherExt = 0;
    this.boxSpawnTimer = 0;
    this.userOrbited = false;
    this.clearSceneGroup();
    this.interactiveControls = [];
    this.tagAnchors = [];
    this.toggleStates = {};
    this.audio.setMotorHum(false);
    this.audio.setAlarmBuzzer(false);
    this.showStage(id === 'gate' ? 'yard' : id === 'traffic' ? 'street' : 'hall');

    switch (id) {
      case 'conveyor':
        this.buildConveyorScene();
        break;
      case 'tank':
        this.buildTankScene();
        break;
      case 'gate':
        this.buildGateScene();
        break;
      case 'traffic':
        this.buildTrafficScene();
        break;
      case 'cabinet':
        this.buildCabinetScene();
        break;
    }

    this.setCameraPreset('iso', true);
  }

  private clearSceneGroup(): void {
    while (this.sceneGroup.children.length > 0) {
      const child = this.sceneGroup.children[0];
      this.sceneGroup.remove(child);
      this.disposeTree(child);
    }
    this.conveyorRollers = [];
    this.conveyorBoxes = [];
    this.binCrates = [];
    this.trafficCars = [];
    this.cabinetLampMats = [];
    this.cabinetLampHalos = [];
    this.conveyorBeltTex?.dispose();
    this.conveyorBeltTex = null;
    this.cabinetDisplayTex?.dispose();
    this.cabinetDisplayTex = null;
    this.conveyorBeaconLight = null;
    this.tankAlarmLight = null;
  }

  private createPedestalButton(
    x: number,
    y: number,
    z: number,
    colorHex: string,
    inputIndex: number,
    isToggle = false
  ): THREE.Mesh {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 0.05, 24),
      new THREE.MeshStandardMaterial({
        color: '#9aa0a5',
        metalness: 0.85,
        roughness: 0.25,
        bumpMap: this.brushedMetalTex,
        bumpScale: 0.005,
      })
    );
    collar.position.set(x, y, z);
    this.sceneGroup.add(collar);

    const btn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.09, 24),
      new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.12,
        roughness: 0.3,
        metalness: 0.15,
      })
    );
    btn.position.set(x, y + 0.05, z);
    btn.castShadow = true;
    this.sceneGroup.add(btn);

    this.interactiveControls.push({
      mesh: btn,
      inputIndex,
      isToggle,
      baseY: y + 0.05,
      onToggleVisual: (active) => {
        (btn.material as THREE.MeshStandardMaterial).emissiveIntensity = active ? 0.95 : 0.2;
        btn.position.y = active ? y + 0.025 : y + 0.05;
      },
    });
    return btn;
  }

  // ===========================================================================
  // SCENE 1: CONVEYOR & DUAL-SENSOR BOX SORTER (IR I0.2 + INDUCTIVE I0.4)
  // ===========================================================================
  private buildConveyorScene(): void {
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#8b9299',
      metalness: 0.75,
      roughness: 0.55,
      roughnessMap: this.textures.wear,
      bumpMap: this.brushedMetalTex,
      bumpScale: 0.006,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: '#2b2e33',
      metalness: 0.4,
      roughness: 0.5,
    });

    // Painted safety line around the machine
    const paintMat = new THREE.MeshStandardMaterial({ color: '#d9a916', roughness: 0.75, roughnessMap: this.textures.wear });
    for (const [w, d, x, z] of [
      [8.4, 0.09, 0, -2.1],
      [8.4, 0.09, 0, 3.7],
      [0.09, 5.8, -4.2, 0.8],
      [0.09, 5.8, 4.2, 0.8],
    ]) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(w, d), paintMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(x, 0.01, z);
      line.receiveShadow = true;
      this.sceneGroup.add(line);
    }
    this.sceneGroup.add(
      contactShadow(this.textures, 7.2, 1.3, 0, 0),
      contactShadow(this.textures, 1.75, 1, 0.5, 3.03),
      contactShadow(this.textures, 1.15, 0.52, -2.2, 1.55)
    );

    // Main Conveyor Frame Rails (Brushed Aluminum)
    const railGeo = bevelBox(7.2, 0.18, 0.12);
    // The front rail is open where crates leave onto the chute
    for (const [x1, x2] of [[-3.6, -0.24], [1.24, 3.6]]) {
      const part = new THREE.Mesh(bevelBox(x2 - x1, 0.18, 0.12), steelMat);
      part.position.set((x1 + x2) / 2, 0.85, 0.65);
      part.castShadow = part.receiveShadow = true;
      this.sceneGroup.add(part);
    }
    const backRail = new THREE.Mesh(railGeo, steelMat);
    backRail.position.set(0, 0.85, -0.65);
    backRail.castShadow = true;
    this.sceneGroup.add(backRail);

    // Legs
    const legGeo = bevelBox(0.14, 0.85, 0.14);
    [-3.1, 0, 3.1].forEach((lx) => {
      [-0.62, 0.62].forEach((lz) => {
        const leg = new THREE.Mesh(legGeo, darkMat);
        leg.position.set(lx, 0.425, lz);
        leg.castShadow = true;
        const foot = new THREE.Mesh(bevelBox(0.26, 0.03, 0.26, 0.008), steelMat);
        foot.position.set(lx, 0.015, lz);
        this.sceneGroup.add(leg, foot);
      });
    });

    // Cross braces and geared drive motor
    [-3.1, 0, 3.1].forEach((x) => {
      const brace = new THREE.Mesh(bevelBox(0.07, 0.07, 1.2), darkMat);
      brace.position.set(x, 0.3, 0);
      this.sceneGroup.add(brace);
    });
    const motorMat = new THREE.MeshStandardMaterial({ color: '#3f6b57', roughness: 0.5, metalness: 0.3 });
    const gearbox = new THREE.Mesh(bevelBox(0.34, 0.36, 0.26), motorMat);
    gearbox.position.set(3.25, 0.76, -0.86);
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.5, 24), motorMat);
    motor.rotation.x = Math.PI / 2;
    motor.position.set(3.25, 0.76, -1.22);
    gearbox.castShadow = motor.castShadow = true;
    this.sceneGroup.add(gearbox, motor);
    for (let i = 0; i < 7; i++) {
      const fin = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.009, 6, 24), motorMat);
      fin.position.set(3.25, 0.76, -1.04 - i * 0.055);
      this.sceneGroup.add(fin);
    }

    // Animated Belt Surface
    this.conveyorBeltTex = createBeltTexture();
    const beltMat = new THREE.MeshStandardMaterial({
      map: this.conveyorBeltTex,
      roughness: 0.92,
      metalness: 0,
    });
    const beltMesh = new THREE.Mesh(bevelBox(7.0, 0.08, 1.15), beltMat);
    beltMesh.position.set(0, 0.86, 0);
    beltMesh.receiveShadow = true;
    this.sceneGroup.add(beltMesh);

    // Chrome end rollers (the ones in between are hidden by the belt)
    const rollerGeo = new THREE.CylinderGeometry(0.08, 0.08, 1.18, 16);
    const rollerMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.92,
      roughness: 0.16,
    });
    for (const rx of [-3.48, 3.48]) {
      const roller = new THREE.Mesh(rollerGeo, rollerMat);
      roller.rotation.x = Math.PI / 2;
      roller.position.set(rx, 0.8, 0);
      this.sceneGroup.add(roller);
      this.conveyorRollers.push(roller);
    }

    // Side Diverter Chute + Bin
    const chuteMat = new THREE.MeshStandardMaterial({
      color: '#a3a9ae',
      metalness: 0.85,
      roughness: 0.5,
      roughnessMap: this.textures.wear,
      bumpMap: this.brushedMetalTex,
      bumpScale: 0.005,
    });
    const chute = new THREE.Mesh(bevelBox(1.45, 0.08, 1.9), chuteMat);
    chute.position.set(0.5, 0.62, 1.6);
    chute.rotation.x = 0.22;
    chute.receiveShadow = chute.castShadow = true;
    this.sceneGroup.add(chute);
    for (const x of [-0.24, 1.24]) {
      const guard = new THREE.Mesh(bevelBox(0.05, 0.26, 1.9), chuteMat);
      guard.position.set(x, 0.74, 1.6);
      guard.rotation.x = 0.22;
      guard.castShadow = true;
      const post = new THREE.Mesh(bevelBox(0.08, 0.6, 0.08), darkMat);
      post.position.set(x, 0.3, 1.5);
      this.sceneGroup.add(guard, post);
    }

    // Open collection bin; diverted crates stay visible inside
    const binMat = new THREE.MeshStandardMaterial({ color: '#2f5d86', roughness: 0.6, metalness: 0.1 });
    for (const [w, h, d, x, y, z] of [
      [1.75, 0.05, 0.95, 0.5, 0.04, 3.03],
      [1.75, 0.36, 0.05, 0.5, 0.2, 2.56],
      [1.75, 0.5, 0.05, 0.5, 0.27, 3.5],
      [0.05, 0.5, 0.95, -0.37, 0.27, 3.03],
      [0.05, 0.5, 0.95, 1.37, 0.27, 3.03],
    ]) {
      const side = new THREE.Mesh(bevelBox(w, h, d), binMat);
      side.position.set(x, y, z);
      side.castShadow = side.receiveShadow = true;
      this.sceneGroup.add(side);
    }

    // 1) Infrared Optical Sensor Bridge (I0.2) at x = 0.25
    const sensorHousing = new THREE.Mesh(
      bevelBox(0.22, 0.38, 0.22),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.45, roughness: 0.35 })
    );
    sensorHousing.position.set(0.25, 1.08, -0.74);
    this.sceneGroup.add(sensorHousing);

    const sensorReflector = new THREE.Mesh(bevelBox(0.18, 0.24, 0.12), darkMat);
    sensorReflector.position.set(0.25, 1.08, 0.72);
    this.sceneGroup.add(sensorReflector);

    this.sensorBeamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 1.38, 8),
      new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.55 })
    );
    this.sensorBeamMesh.rotation.x = Math.PI / 2;
    this.sensorBeamMesh.position.set(0.25, 1.08, 0);
    this.sceneGroup.add(this.sensorBeamMesh);

    this.sensorLedMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 12, 12),
      new THREE.MeshBasicMaterial({ color: '#ef4444' })
    );
    this.sensorLedMesh.position.set(0.25, 1.3, -0.74);
    this.sceneGroup.add(this.sensorLedMesh);

    // 2) Inductive Metal Proximity Sensor (I0.4) mounted alongside at x = -0.35
    const metalMount = new THREE.Mesh(
      bevelBox(0.2, 0.42, 0.2),
      new THREE.MeshStandardMaterial({ color: '#0284c7', metalness: 0.65, roughness: 0.3 })
    );
    metalMount.position.set(-0.35, 1.08, -0.74);
    this.sceneGroup.add(metalMount);

    const metalProbeArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.38, 14),
      rollerMat
    );
    metalProbeArm.rotation.x = Math.PI / 2;
    metalProbeArm.position.set(-0.35, 1.12, -0.52);
    this.sceneGroup.add(metalProbeArm);

    this.metalCoilMat = new THREE.MeshStandardMaterial({
      color: '#06b6d4',
      emissive: '#06b6d4',
      emissiveIntensity: 0.35,
      roughness: 0.2,
    });
    const coilRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.085, 0.02, 12, 24),
      this.metalCoilMat
    );
    coilRing.position.set(-0.35, 1.12, -0.33);
    this.sceneGroup.add(coilRing);

    this.metalLedMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 12, 12),
      new THREE.MeshBasicMaterial({ color: '#0ea5e9' })
    );
    this.metalLedMesh.position.set(-0.35, 1.32, -0.74);
    this.sceneGroup.add(this.metalLedMesh);

    this.metalHaloSprite = this.createHaloSprite('#22d3ee', 0.48);
    this.metalHaloSprite.position.set(-0.35, 1.12, -0.32);
    this.sceneGroup.add(this.metalHaloSprite);

    // Pneumatic Pusher Piston (Q0.2) at x = 0.55
    const pistonMount = new THREE.Mesh(
      bevelBox(0.55, 0.42, 0.8),
      new THREE.MeshStandardMaterial({ color: '#aeb4b9', metalness: 0.7, roughness: 0.45, roughnessMap: this.textures.wear })
    );
    pistonMount.position.set(0.55, 1.08, -1.25);
    pistonMount.castShadow = true;
    const pistonStand = new THREE.Mesh(bevelBox(0.3, 0.87, 0.3), darkMat);
    pistonStand.position.set(0.55, 0.435, -1.25);
    pistonStand.castShadow = true;
    this.sceneGroup.add(pistonMount, pistonStand);
    // Air lines from the cylinder down to the floor
    for (const x of [0.42, 0.68]) {
      const hose = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(x, 1.28, -1.45),
            new THREE.Vector3(x, 1.42, -1.62),
            new THREE.Vector3(x + 0.08, 0.7, -1.78),
            new THREE.Vector3(x + 0.3, 0.02, -1.9),
          ]),
          24,
          0.018,
          8
        ),
        new THREE.MeshStandardMaterial({ color: '#2563a8', roughness: 0.4 })
      );
      hose.castShadow = true;
      this.sceneGroup.add(hose);
    }

    this.pusherRodGroup = new THREE.Group();
    this.pusherRodGroup.position.set(0.55, 1.08, -0.85);
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 1.05, 16),
      new THREE.MeshStandardMaterial({ color: '#f1f5f9', metalness: 0.96, roughness: 0.08 })
    );
    rod.rotation.x = Math.PI / 2;
    rod.position.z = -0.35;
    const plate = new THREE.Mesh(
      bevelBox(0.68, 0.34, 0.09),
      new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.35, metalness: 0.35 })
    );
    plate.position.z = 0.18;
    plate.castShadow = true;
    this.pusherRodGroup.add(rod, plate);
    this.sceneGroup.add(this.pusherRodGroup);

    // Control Pedestal with Start (I0.0), Stop (I0.1), Run Beacon (Q0.3)
    const pedestal = new THREE.Mesh(bevelBox(1.15, 1.05, 0.52), steelMat);
    pedestal.position.set(-2.2, 0.525, 1.55);
    pedestal.castShadow = true;
    this.sceneGroup.add(pedestal);

    this.createPedestalButton(-2.45, 1.05, 1.55, '#22c55e', 0, false);
    this.createPedestalButton(-1.95, 1.05, 1.55, '#ef4444', 1, false);

    this.conveyorBeaconMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      emissive: '#22c55e',
      emissiveIntensity: 0.08,
      roughness: 0.18,
    });
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.1, 0.22, 16),
      this.conveyorBeaconMat
    );
    beacon.position.set(-2.2, 1.18, 1.38);
    this.sceneGroup.add(beacon);

    this.conveyorBeaconHalo = this.createHaloSprite('#4ade80', 0.65);
    this.conveyorBeaconHalo.position.set(-2.2, 1.24, 1.38);
    this.sceneGroup.add(this.conveyorBeaconHalo);

    this.conveyorBeaconLight = new THREE.PointLight('#4ade80', 0, 2.8);
    this.conveyorBeaconLight.position.set(-2.2, 1.35, 1.38);
    this.sceneGroup.add(this.conveyorBeaconLight);

    // Tag anchors for 3D floating overlay
    this.tagAnchors = [
      { id: 'c-i00', address: 'I0.0', label: 'Start', kind: 'input', worldPos: new THREE.Vector3(-2.45, 1.36, 1.55) },
      { id: 'c-i01', address: 'I0.1', label: 'Stop', kind: 'input', worldPos: new THREE.Vector3(-1.95, 1.36, 1.55) },
      { id: 'c-i02', address: 'I0.2', label: 'IR Optical', kind: 'input', worldPos: new THREE.Vector3(0.25, 1.56, -0.74) },
      { id: 'c-i04', address: 'I0.4', label: 'Metal Coil', kind: 'input', worldPos: new THREE.Vector3(-0.35, 1.56, -0.74) },
      { id: 'c-q00', address: 'Q0.0', label: 'Belt Motor', kind: 'output', worldPos: new THREE.Vector3(-1.6, 1.25, 0) },
      { id: 'c-q02', address: 'Q0.2', label: 'Pusher', kind: 'output', worldPos: new THREE.Vector3(0.55, 1.55, -1.15) },
    ];

    this.resetSortStats();
    this.nextCrateIsMetal = createCrateSequence();
    this.spawnConveyorBox(-2.6);
    this.spawnConveyorBox(-1.1);
  }

  private spawnConveyorBox(xPos: number): void {
    const isMetal = this.nextCrateIsMetal();

    const grp = new THREE.Group();
    if (isMetal) {
      // Steel transport case: ribbed shell with corner posts
      const shellMat = new THREE.MeshStandardMaterial({
        color: '#b4bac0',
        roughness: 0.55,
        roughnessMap: this.textures.wear,
        metalness: 0.9,
        bumpMap: this.brushedMetalTex,
        bumpScale: 0.3,
      });
      const frameMat = new THREE.MeshStandardMaterial({ color: '#6d7479', roughness: 0.45, metalness: 0.8 });
      const shell = new THREE.Mesh(bevelBox(0.44, 0.41, 0.44), shellMat);
      shell.castShadow = shell.receiveShadow = true;
      grp.add(shell);
      grp.add(new THREE.Mesh(createCaseFrame(), frameMat));
    } else {
      // Corrugated cardboard box with tape, label and handling marks
      const side = new THREE.MeshStandardMaterial({ map: this.textures.cardboard, roughness: 0.92, metalness: 0 });
      const top = new THREE.MeshStandardMaterial({ map: this.textures.cardboardTop, roughness: 0.92, metalness: 0 });
      const boxMesh = new THREE.Mesh(bevelBox(0.46, 0.42, 0.46, 0.014), [side, side, top, top, side, side]);
      boxMesh.castShadow = boxMesh.receiveShadow = true;
      grp.add(boxMesh);
    }

    grp.position.set(xPos, 1.11, 0);
    this.sceneGroup.add(grp);
    this.conveyorBoxes.push({
      mesh: grp,
      isMetal,
      x: xPos,
      z: 0,
      vz: 0,
      vy: 0,
      y: 1.11,
      rotX: 0,
      rotZ: 0,
      pushed: false,
      outcomeRecorded: false,
    });
  }

  /** Diverted crates settle in the bin; the oldest is taken away when it is full. */
  private dropInBin(mesh: THREE.Group): void {
    const slot = this.binSlot++ % 3;
    if (this.binCrates.length === 3) {
      const oldest = this.binCrates.shift()!;
      this.sceneGroup.remove(oldest.mesh);
      this.disposeTree(oldest.mesh);
    }
    this.binCrates.push({ mesh, target: new THREE.Vector3(0.5 + (slot - 1) * 0.54, 0.28, 3.02) });
  }

  private updateConveyorScene(
    dt: number,
    elapsed: number,
    outputs: boolean[],
    analogOutputs: number[],
    faults: FaultId[]
  ): void {
    const fwd = outputs[0];
    const rev = outputs[1] && !fwd;
    const push = outputs[2];
    const beaconOn = outputs[3] || fwd;
    const pusherJammed = faults.includes('Q0_2_JAM');

    // Scale belt speed by QW0 VFD output if QW0 > 0, else nominal 100%
    const qw0 = analogOutputs[0] ?? 0;
    const vfdScale = qw0 > 0 ? 0.2 + (qw0 / 100) * 1.1 : 1.0;
    const beltSpeed = (fwd ? 1.55 : rev ? -1.55 : 0) * vfdScale;

    if (this.conveyorBeltTex && beltSpeed !== 0) {
      this.conveyorBeltTex.offset.x -= beltSpeed * dt * 0.45;
      for (const r of this.conveyorRollers) {
        r.rotation.y += beltSpeed * dt * 4.2;
      }
    }

    this.audio.setMotorHum(fwd || rev);

    if (push && !this.prevOutputs[2]) {
      this.audio.playPneumaticHiss();
      if (!pusherJammed) {
        this.emitParticles(18, 0.55, 1.12, -0.78, 0.9, 0.9, 0.4, 0.78, 0.92, 1.0, 0.45);
      }
    }

    // Pneumatic Pusher Piston (stalls & vibrates if Q0_2_JAM fault active!)
    let targetExt = push ? 0.75 : 0;
    if (push && pusherJammed) {
      targetExt = 0.14 + Math.sin(elapsed * 65) * 0.035;
      this.faultSparkTimer += dt;
      if (this.faultSparkTimer > 0.12) {
        this.faultSparkTimer = 0;
        this.emitParticles(8, 0.55, 1.12, -0.7, 1.2, 1.3, 0.4, 1.0, 0.55, 0.1, 0.35);
      }
    }
    this.pusherExt += (targetExt - this.pusherExt) * Math.min(1, dt * 18);
    if (this.pusherRodGroup) {
      this.pusherRodGroup.position.z = -0.85 + this.pusherExt;
    }

    // Beacon glow + PointLight + Halo
    if (this.conveyorBeaconMat) {
      this.conveyorBeaconMat.emissiveIntensity = beaconOn ? 1.4 : 0.06;
      this.conveyorBeaconMat.color.set(beaconOn ? '#4ade80' : '#1e293b');
    }
    if (this.conveyorBeaconHalo) {
      (this.conveyorBeaconHalo.material as THREE.SpriteMaterial).opacity = beaconOn ? 0.65 : 0;
    }
    if (this.conveyorBeaconLight) {
      this.conveyorBeaconLight.intensity = beaconOn ? 1.4 : 0;
    }

    // Spawn boxes continuously when belt moves forward
    if (fwd) {
      this.boxSpawnTimer += dt * vfdScale;
      if (this.boxSpawnTimer > 1.85 && this.conveyorBoxes.length < 6) {
        const hasNearStart = this.conveyorBoxes.some((b) => !b.pushed && b.x < -2.25);
        if (!hasNearStart) {
          this.spawnConveyorBox(-3.25);
          this.boxSpawnTimer = 0;
        }
      }
    }

    let irTriggered = false;
    let metalTriggered = false;
    let activeLineLoad = 0;
    const toRemove: number[] = [];

    for (let i = 0; i < this.conveyorBoxes.length; i++) {
      const box = this.conveyorBoxes[i];
      if (!box.pushed) {
        box.x += beltSpeed * dt;
        activeLineLoad += box.isMetal ? 180 : 110;

        // Check pusher collision (only succeeds when piston extends beyond 0.35 and not jammed)
        if (!pusherJammed && this.pusherExt > 0.35 && box.x > 0.1 && box.x < 0.98 && box.z < 0.35) {
          box.pushed = true;
          box.vz = 2.55;
          if (!box.outcomeRecorded) {
            box.outcomeRecorded = true;
            if (box.isMetal) this.sortStats.metalPushed += 1;
            else this.sortStats.cardboardPushed += 1;
            this.onSortEvent?.({ ...this.sortStats });
          }
        }

        // IR Optical Sensor I0.2 at x = 0.25 (detects BOTH cardboard & metal)
        if (Math.abs(box.x - 0.25) < 0.3 && Math.abs(box.z) < 0.4) {
          irTriggered = true;
        }

        // Inductive Metal Sensor I0.4 at x = -0.35 (detects ONLY metal crates)
        if (box.isMetal && Math.abs(box.x - -0.35) < 0.32 && Math.abs(box.z) < 0.4) {
          metalTriggered = true;
        }

        // Record passed boxes that cleared the diverter zone
        if (!box.outcomeRecorded && box.x > 1.35) {
          box.outcomeRecorded = true;
          if (box.isMetal) this.sortStats.metalPassed += 1;
          else this.sortStats.cardboardPassed += 1;
          this.onSortEvent?.({ ...this.sortStats });
        }

        if (box.x > 3.6 || box.x < -3.6) {
          toRemove.push(i);
        }
      } else {
        // Chute sliding & tilt physics
        box.z += box.vz * dt;
        if (box.z > 0.65) {
          // Follow the chute surface at its real slope
          box.y = 0.87 - (box.z - 1.6) * Math.tan(0.22);
          box.rotX = Math.min(0.22, box.rotX + dt * 2.5);
        }
        if (box.z > 2.8) {
          toRemove.push(i);
        }
      }
      box.mesh.position.set(box.x, box.y, box.z);
      box.mesh.rotation.set(box.rotX, 0, box.rotZ);
    }

    for (let i = toRemove.length - 1; i >= 0; i--) {
      const idx = toRemove[i];
      const { mesh: targetMesh, pushed } = this.conveyorBoxes[idx];
      this.conveyorBoxes.splice(idx, 1);
      if (pushed) {
        this.dropInBin(targetMesh);
        continue;
      }
      this.sceneGroup.remove(targetMesh);
      this.disposeTree(targetMesh);
    }

    for (const { mesh, target } of this.binCrates) {
      mesh.position.lerp(target, Math.min(1, dt * 9));
      mesh.rotation.x += (0 - mesh.rotation.x) * Math.min(1, dt * 9);
    }

    if (this.conveyorBoxes.length === 0) {
      this.spawnConveyorBox(-2.9);
    }

    // Sensor visuals
    if (this.sensorBeamMesh && this.sensorLedMesh) {
      const col = irTriggered ? '#22c55e' : '#ef4444';
      (this.sensorBeamMesh.material as THREE.MeshBasicMaterial).color.set(col);
      (this.sensorLedMesh.material as THREE.MeshBasicMaterial).color.set(col);
    }

    const metalFaulty = faults.includes('I0_4_MISALIGN');
    if (this.metalCoilMat && this.metalLedMesh && this.metalHaloSprite) {
      const mActive = metalTriggered && !metalFaulty;
      const col = metalFaulty ? '#f59e0b' : mActive ? '#22d3ee' : '#0284c7';
      this.metalCoilMat.color.set(col);
      this.metalCoilMat.emissive.set(col);
      this.metalCoilMat.emissiveIntensity = mActive ? 1.8 : 0.35;
      (this.metalLedMesh.material as THREE.MeshBasicMaterial).color.set(
        mActive ? '#22d3ee' : metalFaulty ? '#f59e0b' : '#1e293b'
      );
      (this.metalHaloSprite.material as THREE.SpriteMaterial).opacity = mActive ? 0.75 : 0.12;
    }

    const sensors = Array(8).fill(false);
    sensors[2] = irTriggered;
    sensors[4] = metalTriggered;
    this.onSensorUpdate(sensors);

    // Report IW0 = line load (0..1000)
    this.onAnalogSensorUpdate?.([Math.min(1000, activeLineLoad), Math.round(vfdScale * 500), 0, 0]);
  }

  // ===========================================================================
  // SCENE 2: AUTOMATED TANK & PUMP STATION (IW0 LEVEL + QW0 PROPORTIONAL PUMP)
  // ===========================================================================
  private buildTankScene(): void {
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#a9afb4',
      metalness: 0.85,
      roughness: 0.5,
      roughnessMap: this.textures.wear,
      bumpMap: this.brushedMetalTex,
      bumpScale: 0.005,
    });

    const base = new THREE.Mesh(
      bevelBox(4.4, 0.28, 3.2),
      new THREE.MeshStandardMaterial({ color: '#a5a49f', roughnessMap: this.textures.concreteRough, bumpMap: this.textures.concreteRough, bumpScale: 0.5, roughness: 1, metalness: 0 })
    );
    base.position.set(0, 0.14, 0);
    base.receiveShadow = base.castShadow = true;
    this.sceneGroup.add(base, contactShadow(this.textures, 4.4, 3.2, 0, 0));

    const bottomCap = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.15, 0.16, 32), steelMat);
    bottomCap.position.set(0, 0.36, 0);
    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, 0.12, 32), steelMat);
    topCap.position.set(0, 2.9, 0);
    bottomCap.castShadow = topCap.castShadow = true;
    this.sceneGroup.add(bottomCap, topCap);
    // Clamp rings, tie rods and level scale
    for (const y of [0.48, 1.65, 2.8]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.028, 10, 64), steelMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      ring.castShadow = true;
      this.sceneGroup.add(ring);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.5;
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.5, 10), steelMat);
      rod.position.set(Math.cos(a) * 1.1, 1.64, Math.sin(a) * 1.1);
      this.sceneGroup.add(rod);
    }
    const tickMat = new THREE.MeshBasicMaterial({ color: '#f4f4f0' });
    for (let i = 0; i <= 10; i++) {
      const tick = new THREE.Mesh(new THREE.BoxGeometry(i % 5 === 0 ? 0.2 : 0.11, 0.012, 0.01), tickMat);
      tick.position.set(0, 0.44 + i * 0.235, 1.05);
      this.sceneGroup.add(tick);
    }

    // Glass Tank with PBR reflections
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.22,
      roughness: 0.06,
      metalness: 0.05,
      reflectivity: 0.9,
      clearcoat: 1.0,
      depthWrite: false,
    });
    const glassTank = new THREE.Mesh(
      new THREE.CylinderGeometry(1.04, 1.04, 2.48, 32, 1, true),
      glassMat
    );
    glassTank.position.set(0, 1.64, 0);
    this.sceneGroup.add(glassTank);

    this.waterShaderMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uColorDeep: { value: new THREE.Color('#1c5a78') },
        uColorTop: { value: new THREE.Color('#5fa3b8') },
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying float vWave;
        varying vec3 vNormalV;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec3 pos = position;
          if (pos.y > 0.45) {
            float wave = sin(pos.x * 5.0 + uTime * 3.5) * 0.025 + cos(pos.z * 5.0 - uTime * 2.8) * 0.025;
            pos.y += wave;
            vWave = wave;
          } else {
            vWave = 0.0;
          }
          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          vViewPos = -mv.xyz;
          vNormalV = normalMatrix * normal;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColorDeep;
        uniform vec3 uColorTop;
        varying vec2 vUv;
        varying float vWave;
        varying vec3 vNormalV;
        varying vec3 vViewPos;
        void main() {
          float rim = pow(1.0 - abs(dot(normalize(vNormalV), normalize(vViewPos))), 3.0);
          vec3 col = mix(uColorDeep, uColorTop, clamp(vUv.y + vWave * 4.0, 0.0, 1.0));
          gl_FragColor = vec4(col + rim * 0.35, 0.72 + rim * 0.2);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    this.waterMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.98, 0.98, 1.0, 32, 4),
      this.waterShaderMat
    );
    this.waterMesh.position.set(0, 0.44, 0);
    this.sceneGroup.add(this.waterMesh);

    const pipeMat = new THREE.MeshStandardMaterial({ color: '#b3b8bc', metalness: 0.85, roughness: 0.4, roughnessMap: this.textures.wear });
    const inletVert = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.8, 16), pipeMat);
    inletVert.position.set(-1.55, 1.7, 0);
    const inletHoriz = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.25, 16), pipeMat);
    inletHoriz.rotation.z = Math.PI / 2;
    inletHoriz.position.set(-0.98, 3.06, 0);
    inletVert.castShadow = inletHoriz.castShadow = true;
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.125, 20, 16), pipeMat);
    elbow.position.set(-1.55, 3.06, 0);
    this.sceneGroup.add(inletVert, inletHoriz, elbow);
    for (const y of [1.05, 2.6]) {
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 20), steelMat);
      flange.position.set(-1.55, y, 0);
      this.sceneGroup.add(flange);
    }
    const pumpMotorMat = new THREE.MeshStandardMaterial({ color: '#2c5f8a', roughness: 0.5, metalness: 0.3 });
    const pumpMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.62, 24), pumpMotorMat);
    pumpMotor.rotation.x = Math.PI / 2;
    pumpMotor.position.set(-1.55, 0.65, -0.42);
    const pumpFoot = new THREE.Mesh(bevelBox(0.5, 0.18, 0.95), steelMat);
    pumpFoot.position.set(-1.55, 0.37, -0.25);
    pumpMotor.castShadow = pumpFoot.castShadow = true;
    this.sceneGroup.add(pumpMotor, pumpFoot);
    for (let i = 0; i < 8; i++) {
      const fin = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.01, 6, 24), pumpMotorMat);
      fin.position.set(-1.55, 0.65, -0.2 - i * 0.06);
      this.sceneGroup.add(fin);
    }

    this.pumpImpeller = new THREE.Group();
    this.pumpImpeller.position.set(-1.55, 0.65, 0.22);
    const pumpBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.22, 20),
      new THREE.MeshStandardMaterial({ color: '#0369a1', metalness: 0.55, roughness: 0.3 })
    );
    pumpBody.rotation.x = Math.PI / 2;
    pumpBody.position.set(-1.55, 0.65, 0);
    this.sceneGroup.add(pumpBody);

    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(
        bevelBox(0.32, 0.05, 0.04),
        new THREE.MeshStandardMaterial({ color: '#c9ced2', roughness: 0.3, metalness: 0.9 })
      );
      blade.rotation.z = (i * Math.PI) / 4;
      this.pumpImpeller.add(blade);
    }
    this.sceneGroup.add(this.pumpImpeller);

    this.waterStreamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 2.2, 12),
      new THREE.MeshStandardMaterial({ color: '#a8d3e0', roughness: 0.08, transparent: true, opacity: 0.6 })
    );
    this.waterStreamMesh.position.set(-0.38, 1.8, 0);
    this.waterStreamMesh.visible = false;
    this.sceneGroup.add(this.waterStreamMesh);

    const drainPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.0, 16), pipeMat);
    drainPipe.rotation.z = Math.PI / 2;
    drainPipe.position.set(1.42, 0.46, 0);
    this.sceneGroup.add(drainPipe);

    this.drainValveHandle = new THREE.Mesh(
      bevelBox(0.32, 0.06, 0.08),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.35 })
    );
    this.drainValveHandle.position.set(1.45, 0.62, 0);
    this.sceneGroup.add(this.drainValveHandle);

    this.drainStreamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 0.4, 12),
      new THREE.MeshStandardMaterial({ color: '#a8d3e0', roughness: 0.08, transparent: true, opacity: 0.6 })
    );
    this.drainStreamMesh.position.set(1.92, 0.3, 0);
    this.drainStreamMesh.visible = false;
    this.sceneGroup.add(this.drainStreamMesh);

    const createFloat = (y: number, col: string) => {
      const grp = new THREE.Group();
      grp.position.set(0.86, y, 0.45);
      const bob = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 14, 14),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.3 })
      );
      grp.add(bob);
      this.sceneGroup.add(grp);
      return grp;
    };
    this.lowFloatMesh = createFloat(0.44 + 0.22 * 2.3, '#f59e0b');
    this.highFloatMesh = createFloat(0.44 + 0.82 * 2.3, '#ec4899');

    this.tankAlarmMat = new THREE.MeshStandardMaterial({
      color: '#450a0a',
      emissive: '#ef4444',
      emissiveIntensity: 0.05,
    });
    const alarmBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 0.26, 16),
      this.tankAlarmMat
    );
    alarmBeacon.position.set(0, 3.09, 0);
    this.sceneGroup.add(alarmBeacon);

    this.tankAlarmHalo = this.createHaloSprite('#ef4444', 0.85);
    this.tankAlarmHalo.position.set(0, 3.16, 0);
    this.sceneGroup.add(this.tankAlarmHalo);

    this.tankAlarmLight = new THREE.PointLight('#ef4444', 0, 3.5);
    this.tankAlarmLight.position.set(0, 3.3, 0);
    this.sceneGroup.add(this.tankAlarmLight);

    const panel = new THREE.Mesh(bevelBox(1.1, 0.28, 0.56), steelMat);
    panel.position.set(0, 0.42, 1.35);
    this.sceneGroup.add(panel);
    this.createPedestalButton(-0.28, 0.56, 1.35, '#22c55e', 0, true);
    this.createPedestalButton(0.28, 0.56, 1.35, '#f97316', 1, false);

    this.tagAnchors = [
      { id: 't-iw0', address: 'IW0', label: 'Level', kind: 'analog', worldPos: new THREE.Vector3(0, 2.1, 0) },
      { id: 't-i00', address: 'I0.0', label: 'Auto', kind: 'input', worldPos: new THREE.Vector3(-0.28, 0.86, 1.35) },
      { id: 't-i01', address: 'I0.1', label: 'Drain Cmd', kind: 'input', worldPos: new THREE.Vector3(0.28, 0.86, 1.35) },
      { id: 't-i02', address: 'I0.2', label: 'Low Float', kind: 'input', worldPos: new THREE.Vector3(0.92, 1.05, 0.5) },
      { id: 't-i03', address: 'I0.3', label: 'High Float', kind: 'input', worldPos: new THREE.Vector3(0.92, 2.42, 0.5) },
      { id: 't-q00', address: 'Q0.0', label: 'Fill Pump', kind: 'output', worldPos: new THREE.Vector3(-1.55, 1.15, 0.2) },
      { id: 't-qw0', address: 'QW0', label: 'VFD Pump', kind: 'analog', worldPos: new THREE.Vector3(-1.55, 0.35, 0.2) },
    ];
  }

  private updateTankScene(
    dt: number,
    elapsed: number,
    outputs: boolean[],
    analogOutputs: number[],
    faults: FaultId[]
  ): void {
    const pumpDigital = outputs[0];
    const drainOn = outputs[1];
    const alarmOn = outputs[2];
    const qw0 = analogOutputs[0] ?? 0;
    const cavitation = faults.includes('Q0_0_CAVITATION');

    // Proportional VFD pump flow if QW0 > 0, or 100% if digital Q0.0 is ON
    const pumpEffort = qw0 > 0 ? qw0 / 100 : pumpDigital ? 1.0 : 0;
    const effectiveFlow = cavitation ? pumpEffort * 0.15 : pumpEffort;

    if (effectiveFlow > 0.01) {
      this.tankLevel += 0.25 * effectiveFlow * dt;
    }
    // Natural steady process bleed during proportional PID control or manual drain
    if (drainOn) {
      this.tankLevel -= 0.26 * dt;
    } else if (qw0 > 0) {
      // Small continuous process outflow so PID holds level dynamically
      this.tankLevel -= 0.08 * dt;
    }
    this.tankLevel = Math.max(0.03, Math.min(0.98, this.tankLevel));

    this.audio.setMotorHum(pumpEffort > 0.05);
    this.audio.setAlarmBuzzer(alarmOn);

    if (this.waterShaderMat) {
      this.waterShaderMat.uniforms.uTime.value = elapsed;
    }

    const waterH = Math.max(0.06, this.tankLevel * 2.35);
    if (this.waterMesh) {
      this.waterMesh.scale.y = waterH;
      this.waterMesh.position.y = 0.44 + waterH / 2;
    }

    const streamActive = effectiveFlow > 0.04;
    if (this.waterStreamMesh) {
      this.waterStreamMesh.visible = streamActive;
      this.waterStreamMesh.scale.set(
        0.5 + 0.6 * effectiveFlow,
        1,
        0.5 + 0.6 * effectiveFlow
      );
    }

    // Water splash droplet particles when filling
    if (streamActive) {
      this.splashTimer += dt * (0.4 + effectiveFlow);
      if (this.splashTimer > 0.07) {
        this.splashTimer = 0;
        const surfaceY = 0.44 + waterH;
        this.emitParticles(5, -0.38, surfaceY + 0.04, 0, 0.8, 1.35, 0, 0.45, 0.85, 1.0, 0.42);
      }
    }

    if (cavitation && pumpEffort > 0.05) {
      this.faultSparkTimer += dt;
      if (this.faultSparkTimer > 0.14) {
        this.faultSparkTimer = 0;
        this.emitParticles(6, -1.55, 0.65, 0.25, 0.9, 0.9, 0.6, 1.0, 0.65, 0.15, 0.35);
      }
    }

    if (this.drainStreamMesh) {
      this.drainStreamMesh.visible = drainOn && this.tankLevel > 0.05;
    }
    if (this.pumpImpeller && pumpEffort > 0.02) {
      const stutter = cavitation ? (Math.sin(elapsed * 42) > 0 ? 0.35 : 1.1) : 1.0;
      this.pumpImpeller.rotation.z -= dt * 15 * Math.max(0.25, pumpEffort) * stutter;
    }
    if (this.drainValveHandle) {
      this.drainValveHandle.rotation.y = drainOn ? Math.PI / 2 : 0;
    }

    const lowActive = this.tankLevel >= 0.22;
    const highActive = this.tankLevel >= 0.82;

    if (this.lowFloatMesh) {
      const m = (this.lowFloatMesh.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = lowActive ? 1.1 : 0.15;
    }
    if (this.highFloatMesh) {
      const m = (this.highFloatMesh.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = highActive ? 1.2 : 0.15;
    }

    const flash = alarmOn && Math.sin(elapsed * 14) > 0;
    if (this.tankAlarmMat) {
      this.tankAlarmMat.emissiveIntensity = flash ? 1.9 : 0.08;
      this.tankAlarmMat.color.set(flash ? '#ef4444' : '#450a0a');
    }
    if (this.tankAlarmHalo) {
      (this.tankAlarmHalo.material as THREE.SpriteMaterial).opacity = flash ? 0.85 : 0;
    }
    if (this.tankAlarmLight) {
      this.tankAlarmLight.intensity = flash ? 2.2 : 0;
    }

    const sensors = Array(8).fill(false);
    sensors[2] = lowActive;
    sensors[3] = highActive;
    this.onSensorUpdate(sensors);

    // IW0 = Tank level scaled 0..1000
    this.onAnalogSensorUpdate?.([Math.round(this.tankLevel * 1000), 0, 0, 0]);
  }

  // ===========================================================================
  // SCENE 3: FACTORY MOTORIZED GATE
  // ===========================================================================
  private buildGateScene(): void {
    const concreteMat = new THREE.MeshStandardMaterial({ map: this.textures.asphalt, roughness: 0.95 });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#8e959b',
      metalness: 0.7,
      roughness: 0.55,
      roughnessMap: this.textures.wear,
      bumpMap: this.brushedMetalTex,
      bumpScale: 0.005,
    });

    const road = new THREE.Mesh(scaleUv(new THREE.BoxGeometry(4.4, 0.12, 24), 4.4, 24), concreteMat);
    road.position.set(0, 0.06, 0);
    road.receiveShadow = true;
    this.sceneGroup.add(road);

    const pillarGeo = bevelBox(0.45, 2.2, 0.45);
    const leftPillar = new THREE.Mesh(pillarGeo, steelMat);
    leftPillar.position.set(-1.95, 1.1, 0);
    leftPillar.castShadow = true;
    const rightPillar = new THREE.Mesh(pillarGeo, steelMat);
    rightPillar.position.set(1.95, 1.1, 0);
    rightPillar.castShadow = true;
    this.sceneGroup.add(leftPillar, rightPillar);

    const track = new THREE.Mesh(bevelBox(7.2, 0.08, 0.16), steelMat);
    track.position.set(1.4, 0.14, 0);
    this.sceneGroup.add(track);

    this.gateLeafGroup = new THREE.Group();
    const stripeTex = (this.gateStripeTex ??= createHazardStripeTexture());
    stripeTex.repeat.set(4, 0.35);
    const part = (w: number, h: number, x: number, y: number, mat: THREE.Material, d = 0.1) => {
      const m = new THREE.Mesh(bevelBox(w, h, d), mat);
      m.position.set(x, y, 0);
      m.castShadow = m.receiveShadow = true;
      this.gateLeafGroup!.add(m);
    };
    const leafMat = new THREE.MeshStandardMaterial({ color: '#46525c', roughness: 0.5, metalness: 0.4 });
    part(3.4, 0.1, 0, 1.8, leafMat);
    part(3.4, 0.1, 0, 0.62, leafMat);
    part(0.1, 1.6, -1.65, 1.0, leafMat);
    part(0.1, 1.6, 1.65, 1.0, leafMat);
    const bars = Array.from({ length: 21 }, (_, i): [number, number, number] => [-1.5 + i * 0.15, 1.2, 0]);
    this.gateLeafGroup.add(copies(new THREE.BoxGeometry(0.035, 1.15, 0.035), leafMat, bars, true));
    part(3.4, 0.34, 0, 0.42, new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.6 }), 0.11);
    this.gateWheels = [-1.3, 1.3].map((x) => {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 6), leafMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(x, 0.24, 0);
      this.gateLeafGroup!.add(wheel);
      return wheel;
    });
    this.sceneGroup.add(this.gateLeafGroup);

    // Chain-link fence, drive unit and shadows under the posts
    const linkTex = this.textures.chainLink;
    linkTex.repeat.set(60, 11);
    const linkMat = new THREE.MeshStandardMaterial({ map: linkTex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.5 });
    for (const [x, z] of [[-7.2, 0], [7.2, -0.3]]) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.8), linkMat);
      mesh.position.set(x, 1.0, z);
      this.sceneGroup.add(mesh);
      for (let i = 0; i <= 4; i++) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.0, 10), steelMat);
        post.position.set(x - 5 + i * 2.5, 1.0, z);
        post.castShadow = true;
        this.sceneGroup.add(post);
      }
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 10, 10), steelMat);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(x, 1.9, z);
      this.sceneGroup.add(rail);
    }
    const drive = new THREE.Mesh(bevelBox(0.42, 0.55, 0.34, 0.05), new THREE.MeshStandardMaterial({ color: '#d5d2c8', roughness: 0.55 }));
    drive.position.set(2.5, 0.3, 0.42);
    drive.castShadow = true;
    this.sceneGroup.add(drive, contactShadow(this.textures, 1, 0.46, -2.3, 1.35, 0.13));

    this.gateOpenLed = new THREE.MeshStandardMaterial({ color: '#1e293b', emissive: '#22c55e', emissiveIntensity: 0.1 });
    this.gateClosedLed = new THREE.MeshStandardMaterial({ color: '#1e293b', emissive: '#22c55e', emissiveIntensity: 0.1 });
    const openLedMesh = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), this.gateOpenLed);
    openLedMesh.position.set(1.95, 2.25, 0.2);
    const closedLedMesh = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), this.gateClosedLed);
    closedLedMesh.position.set(-1.95, 2.25, 0.2);
    this.sceneGroup.add(openLedMesh, closedLedMesh);

    this.gatePhotoBeamMat = new THREE.MeshStandardMaterial({
      color: '#22c55e',
      emissive: '#22c55e',
      emissiveIntensity: 0.95,
    });
    const photoBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 3.5, 8), this.gatePhotoBeamMat);
    photoBeam.rotation.z = Math.PI / 2;
    photoBeam.position.set(0, 0.52, 0.35);
    this.sceneGroup.add(photoBeam);

    this.gateBeaconMat = new THREE.MeshStandardMaterial({
      color: '#451a03',
      emissive: '#f59e0b',
      emissiveIntensity: 0.05,
    });
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.24, 14), this.gateBeaconMat);
    beacon.position.set(-1.95, 2.34, -0.15);
    this.sceneGroup.add(beacon);

    this.gateBeaconHalo = this.createHaloSprite('#f59e0b', 0.65);
    this.gateBeaconHalo.position.set(-1.95, 2.4, -0.15);
    this.sceneGroup.add(this.gateBeaconHalo);

    this.gateObstacleMesh = new THREE.Group();
    const crate = new THREE.Mesh(
      bevelBox(0.55, 0.55, 0.55),
      new THREE.MeshStandardMaterial({ color: '#e2661c', roughness: 0.7, roughnessMap: this.textures.wear })
    );
    crate.castShadow = true;
    this.gateObstacleMesh.add(crate);
    this.gateObstacleMesh.position.set(0, 0.4, 1.45);
    this.sceneGroup.add(this.gateObstacleMesh);
    this.interactiveControls.push({
      mesh: this.gateObstacleMesh,
      inputIndex: -99,
      isToggle: true,
      baseY: 0.4,
    });

    const ped = new THREE.Mesh(bevelBox(1.0, 0.95, 0.46), steelMat);
    ped.position.set(-2.3, 0.475, 1.35);
    this.sceneGroup.add(ped);
    this.createPedestalButton(-2.52, 0.95, 1.35, '#22c55e', 0, false);
    this.createPedestalButton(-2.08, 0.95, 1.35, '#ef4444', 1, false);

    this.tagAnchors = [
      { id: 'g-i00', address: 'I0.0', label: 'Open', kind: 'input', worldPos: new THREE.Vector3(-2.52, 1.25, 1.35) },
      { id: 'g-i01', address: 'I0.1', label: 'Close', kind: 'input', worldPos: new THREE.Vector3(-2.08, 1.25, 1.35) },
      { id: 'g-i02', address: 'I0.2', label: 'Opened LS', kind: 'input', worldPos: new THREE.Vector3(1.95, 2.48, 0.2) },
      { id: 'g-i03', address: 'I0.3', label: 'Closed LS', kind: 'input', worldPos: new THREE.Vector3(-1.95, 2.48, 0.2) },
      { id: 'g-i04', address: 'I0.4', label: 'Photo-Eye', kind: 'input', worldPos: new THREE.Vector3(0, 0.85, 0.35) },
      { id: 'g-iw1', address: 'IW1', label: 'Pos', kind: 'analog', worldPos: new THREE.Vector3(0, 1.9, 0), objectRef: this.gateLeafGroup, localOffset: new THREE.Vector3(0, 2.0, 0) },
    ];
  }

  private updateGateScene(dt: number, elapsed: number, outputs: boolean[], faults: FaultId[]): void {
    const opening = outputs[0];
    const closing = outputs[1] && !opening;
    const beacon = outputs[2] || opening || closing;

    if (opening) this.gatePosition = Math.min(1, this.gatePosition + 0.45 * dt);
    if (closing) this.gatePosition = Math.max(0, this.gatePosition - 0.45 * dt);

    this.audio.setMotorHum(opening || closing);

    if (this.gateLeafGroup) {
      this.gateLeafGroup.position.x = this.gatePosition * 3.35;
      for (const wheel of this.gateWheels) wheel.rotation.y = (this.gatePosition * 3.35) / 0.09;
    }

    const isOpened = this.gatePosition >= 0.98;
    const isClosed = this.gatePosition <= 0.02;

    if (this.gateOpenLed) {
      this.gateOpenLed.emissiveIntensity = isOpened ? 1.5 : 0.1;
      this.gateOpenLed.color.set(isOpened ? '#4ade80' : '#1e293b');
    }
    if (this.gateClosedLed) {
      this.gateClosedLed.emissiveIntensity = isClosed ? 1.5 : 0.1;
      this.gateClosedLed.color.set(isClosed ? '#4ade80' : '#1e293b');
    }

    if (this.gateObstacleMesh) {
      const targetZ = this.gateObstacleBlocking ? 0.35 : 1.55;
      this.gateObstacleMesh.position.z += (targetZ - this.gateObstacleMesh.position.z) * Math.min(1, dt * 10);
    }

    const misaligned = faults.includes('I0_4_MISALIGN');
    if (this.gatePhotoBeamMat) {
      const col = misaligned ? '#f59e0b' : this.gateObstacleBlocking ? '#ef4444' : '#22c55e';
      this.gatePhotoBeamMat.color.set(col);
      this.gatePhotoBeamMat.emissive.set(col);
    }

    const flash = beacon && Math.sin(elapsed * 12) > 0;
    if (this.gateBeaconMat) {
      this.gateBeaconMat.emissiveIntensity = flash ? 1.8 : 0.08;
    }
    if (this.gateBeaconHalo) {
      (this.gateBeaconHalo.material as THREE.SpriteMaterial).opacity = flash ? 0.72 : 0;
    }

    const sensors = Array(8).fill(false);
    sensors[2] = isOpened;
    sensors[3] = isClosed;
    sensors[4] = this.gateObstacleBlocking;
    this.onSensorUpdate(sensors);
    this.onAnalogSensorUpdate?.([0, Math.round(this.gatePosition * 1000), 0, 0]);
  }

  // ===========================================================================
  // SCENE 4: SMART TRAFFIC INTERSECTION
  // ===========================================================================
  private buildTrafficScene(): void {
    const roadTex = this.textures.asphalt;
    const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.95 });
    const lineMat = new THREE.MeshStandardMaterial({ color: '#e6e6e0', roughness: 0.8 });

    const nsRoad = new THREE.Mesh(scaleUv(new THREE.BoxGeometry(2.6, 0.06, 40), 2.6, 40), roadMat);
    nsRoad.position.y = 0.03;
    nsRoad.receiveShadow = true;
    const ewRoad = new THREE.Mesh(scaleUv(new THREE.BoxGeometry(40, 0.06, 2.6), 40, 2.6), roadMat);
    ewRoad.position.y = 0.035;
    ewRoad.receiveShadow = true;
    this.sceneGroup.add(nsRoad, ewRoad);

    const markings = new Map<string, [number, number, number][]>();
    const mark = (w: number, d: number, x: number, z: number) => {
      const key = `${w}x${d}`;
      markings.set(key, [...(markings.get(key) ?? []), [x, 0.072, z]]);
    };
    for (const side of [-1, 1]) {
      for (let i = -1.08; i <= 1.09; i += 0.36) {
        mark(0.18, 0.65, i, side * 1.8);
        mark(0.65, 0.18, side * 1.8, i);
      }
      for (let p = 3; p < 18; p += 1.2) {
        mark(0.06, 0.6, 0, side * p);
        mark(0.6, 0.06, side * p, 0);
      }
    }
    mark(1.15, 0.12, -0.65, -2.3); // stop lines
    mark(0.12, 1.15, -2.3, 0.65);
    for (const [key, places] of markings) {
      const [w, d] = key.split('x').map(Number);
      const painted = copies(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), lineMat, places);
      painted.receiveShadow = true;
      this.sceneGroup.add(painted);
    }

    // Raised pavements with kerbs, and a few trees away from the camera corner
    const paveMat = new THREE.MeshStandardMaterial({ map: this.textures.concrete, color: '#d2cfc8', roughness: 0.95 });
    const kerbMat = new THREE.MeshStandardMaterial({ color: '#b5b3ac', roughness: 0.9 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#5b4633', roughness: 1 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#4f7038', roughness: 1, flatShading: true });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const kerb = new THREE.Mesh(bevelBox(3.3, 0.12, 3.3, 0.03), kerbMat);
        kerb.position.set(sx * 2.97, 0.06, sz * 2.97);
        const pave = new THREE.Mesh(scaleUv(bevelBox(3.12, 0.13, 3.12, 0.02), 1, 1, 6), paveMat);
        pave.position.set(sx * 2.97, 0.062, sz * 2.97);
        kerb.receiveShadow = pave.receiveShadow = true;
        this.sceneGroup.add(kerb, pave);
        if (sx > 0 && sz > 0) continue;
        for (const [dx, dz] of [[5.4, 2.4], [3.8, 5.2]]) {
          const h = 0.9 + Math.random() * 0.4;
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, h, 8), trunkMat);
          trunk.position.set(sx * dx, h / 2, sz * dz);
          trunk.castShadow = true;
          this.sceneGroup.add(trunk);
          for (const [ox, oy, r] of [[0, 0.25, 0.5], [0.25, 0, 0.36], [-0.24, 0.05, 0.38]]) {
            const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), leafMat);
            crown.position.set(sx * dx + ox, h + oy, sz * dz + ox * 0.6);
            crown.castShadow = true;
            this.sceneGroup.add(crown);
          }
        }
      }
    }

    const createSignalHead = (x: number, z: number, rotY: number, isNS: boolean) => {
      const grp = new THREE.Group();
      grp.position.set(x, 0, z);
      grp.rotation.y = rotY;
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.08, 2.4, 12),
        new THREE.MeshStandardMaterial({ color: '#5d6367', metalness: 0.7, roughness: 0.5 })
      );
      pole.position.y = 1.2;
      grp.add(pole);

      const box = new THREE.Mesh(
        bevelBox(0.36, 0.95, 0.28),
        new THREE.MeshStandardMaterial({ color: '#25282b', roughness: 0.6, metalness: 0.1 })
      );
      box.castShadow = pole.castShadow = true;
      box.position.y = 2.3;
      grp.add(box);

      const mkLens = (ly: number, color: string) => {
        const mat = new THREE.MeshStandardMaterial({
          color: '#111827',
          emissive: color,
          emissiveIntensity: 0.05,
        });
        const lens = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 14), mat);
        lens.position.set(0, ly, 0.1);
        const visor = new THREE.Mesh(
          new THREE.CylinderGeometry(0.125, 0.125, 0.09, 20, 1, true, Math.PI / 2, Math.PI),
          new THREE.MeshStandardMaterial({ color: '#1c1e20', roughness: 0.8, side: THREE.DoubleSide })
        );
        visor.rotation.x = Math.PI / 2;
        visor.position.set(0, ly, 0.18);
        visor.castShadow = true;
        // Same lamp on the rear, facing the oncoming traffic
        const rearLens = new THREE.Mesh(lens.geometry, mat);
        rearLens.position.set(0, ly, -0.1);
        grp.add(lens, visor, rearLens);

        const halo = this.createHaloSprite(color, 0.45);
        halo.position.set(0, ly, 0.22);
        grp.add(halo);
        return { mat, halo };
      };

      const r = mkLens(2.58, '#ef4444');
      const y = mkLens(2.3, '#f59e0b');
      const g = mkLens(2.02, '#22c55e');

      if (isNS) {
        this.trafficLenses.nsRed = r.mat;
        this.trafficLenses.nsYellow = y.mat;
        this.trafficLenses.nsGreen = g.mat;
        this.trafficHalos.nsRed = r.halo;
        this.trafficHalos.nsYellow = y.halo;
        this.trafficHalos.nsGreen = g.halo;
      } else {
        this.trafficLenses.ewRed = r.mat;
        this.trafficLenses.ewYellow = y.mat;
        this.trafficLenses.ewGreen = g.mat;
        this.trafficHalos.ewRed = r.halo;
        this.trafficHalos.ewYellow = y.halo;
        this.trafficHalos.ewGreen = g.halo;
      }

      this.sceneGroup.add(grp);
    };

    createSignalHead(-1.6, 1.6, 0, true);
    createSignalHead(1.6, -1.6, Math.PI / 2, false);

    const pedBox = new THREE.Mesh(
      bevelBox(0.95, 0.95, 0.45),
      new THREE.MeshStandardMaterial({ color: '#8b9299', metalness: 0.6, roughness: 0.55 })
    );
    pedBox.position.set(-2.3, 0.475, 2.3);
    this.sceneGroup.add(pedBox);
    this.createPedestalButton(-2.5, 0.95, 2.3, '#38bdf8', 0, false);
    this.createPedestalButton(-2.1, 0.95, 2.3, '#ef4444', 1, true);

    const mkCar = (color: string, axis: 'NS' | 'EW', startPos: number) => {
      const car = new THREE.Group();
      const paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 });
      const glass = new THREE.MeshStandardMaterial({ color: '#1b2328', roughness: 0.08, metalness: 0.4 });
      const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z);
        car.add(m);
        return m;
      };
      const body = add(bevelBox(0.54, 0.2, 1.16, 0.06), paint, 0, 0.21, 0);
      const cabin = add(bevelBox(0.47, 0.2, 0.62, 0.07), glass, 0, 0.36, -0.06);
      add(bevelBox(0.42, 0.03, 0.42, 0.012), paint, 0, 0.465, -0.07);
      body.castShadow = cabin.castShadow = true;
      const tyre = new THREE.MeshStandardMaterial({ color: '#17181a', roughness: 0.95 });
      const rim = new THREE.MeshStandardMaterial({ color: '#c2c6ca', roughness: 0.3, metalness: 0.9 });
      const wheels: THREE.Mesh[] = [];
      for (const x of [-0.25, 0.25]) {
        for (const z of [-0.36, 0.36]) {
          const w = add(new THREE.CylinderGeometry(0.105, 0.105, 0.09, 20), tyre, x, 0.105, z);
          w.rotation.z = Math.PI / 2;
          const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 5), rim);
          w.add(hub);
          wheels.push(w);
        }
        add(bevelBox(0.12, 0.05, 0.03), new THREE.MeshBasicMaterial({ color: '#fff7dd' }), x * 0.72, 0.24, 0.575);
      }
      const brakeMat = new THREE.MeshStandardMaterial({ color: '#5a0f0f', emissive: '#ff2a1a', emissiveIntensity: 0.1 });
      for (const x of [-0.18, 0.18]) add(bevelBox(0.12, 0.05, 0.03), brakeMat, x, 0.25, -0.575);

      if (axis === 'EW') car.rotation.y = Math.PI / 2;
      this.sceneGroup.add(car);
      this.trafficCars.push({ mesh: car, axis, pos: startPos, speed: 0, wheels, brakeMat });
    };

    mkCar('#2f6f9f', 'NS', -6);
    mkCar('#d8d9d6', 'NS', -11);
    mkCar('#a8322a', 'EW', -5);
    mkCar('#3a3d40', 'EW', -12.5);

    this.tagAnchors = [
      { id: 'tr-i00', address: 'I0.0', label: 'Crosswalk', kind: 'input', worldPos: new THREE.Vector3(-2.5, 1.25, 2.3) },
      { id: 'tr-i01', address: 'I0.1', label: 'All-Red', kind: 'input', worldPos: new THREE.Vector3(-2.1, 1.25, 2.3) },
      { id: 'tr-ns', address: 'Q0.2', label: 'N/S Signal', kind: 'output', worldPos: new THREE.Vector3(-1.6, 2.95, 1.6) },
      { id: 'tr-ew', address: 'Q0.5', label: 'E/W Signal', kind: 'output', worldPos: new THREE.Vector3(1.6, 2.95, -1.6) },
    ];
  }

  private updateTrafficScene(dt: number, outputs: boolean[]): void {
    const [nsR, nsY, nsG, ewR, ewY, ewG] = outputs;

    const applyLens = (
      mat: THREE.MeshStandardMaterial | undefined,
      halo: THREE.Sprite | undefined,
      on: boolean,
      hex: string
    ) => {
      if (mat) {
        mat.emissiveIntensity = on ? 2.0 : 0.05;
        mat.color.set(on ? hex : '#111827');
      }
      if (halo) {
        (halo.material as THREE.SpriteMaterial).opacity = on ? 0.65 : 0;
      }
    };

    applyLens(this.trafficLenses.nsRed, this.trafficHalos.nsRed, nsR, '#ef4444');
    applyLens(this.trafficLenses.nsYellow, this.trafficHalos.nsYellow, nsY, '#f59e0b');
    applyLens(this.trafficLenses.nsGreen, this.trafficHalos.nsGreen, nsG, '#22c55e');
    applyLens(this.trafficLenses.ewRed, this.trafficHalos.ewRed, ewR, '#ef4444');
    applyLens(this.trafficLenses.ewYellow, this.trafficHalos.ewYellow, ewY, '#f59e0b');
    applyLens(this.trafficLenses.ewGreen, this.trafficHalos.ewGreen, ewG, '#22c55e');

    for (const car of this.trafficCars) {
      // Brake smoothly for a red light or the car in front, then pull away again
      const canGo = car.axis === 'NS' ? nsG : ewG;
      let room = !canGo && car.pos < TRAFFIC_STOP_POS + 0.05 ? TRAFFIC_STOP_POS - car.pos : Infinity;
      for (const other of this.trafficCars) {
        if (other === car || other.axis !== car.axis) continue;
        const gap = (other.pos - car.pos + TRAFFIC_LOOP) % TRAFFIC_LOOP;
        room = Math.min(room, gap - 1.6);
      }
      const wanted = Math.min(2.8, Math.sqrt(2 * 2.6 * Math.max(0, room - 0.02)));
      const braking = wanted < car.speed - 0.01 || wanted < 0.05;
      car.speed = wanted < car.speed ? wanted : Math.min(wanted, car.speed + 1.7 * dt);
      car.pos += car.speed * dt;
      if (car.pos > TRAFFIC_LOOP / 2) car.pos -= TRAFFIC_LOOP;
      car.brakeMat.emissiveIntensity = braking ? 2.2 : 0.1;
      for (const wheel of car.wheels) wheel.rotation.x += (car.speed * dt) / 0.105;
      if (car.axis === 'NS') {
        car.mesh.position.set(-0.55, 0.06, car.pos);
      } else {
        car.mesh.position.set(car.pos, 0.06, 0.55);
      }
    }

    this.onSensorUpdate(Array(8).fill(false));
  }

  // ===========================================================================
  // SCENE 5: INDUSTRIAL CONTROL CABINET (WITH 3D ANALOG POTENTIOMETER IW1)
  // ===========================================================================
  private buildCabinetScene(): void {
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#b9bdbd',
      metalness: 0.35,
      roughness: 0.6,
      roughnessMap: this.textures.wear,
      bumpMap: this.brushedMetalTex,
      bumpScale: 0.006,
    });
    const darkTrim = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      metalness: 0.45,
      roughness: 0.5,
    });

    const stand = new THREE.Mesh(bevelBox(2.8, 0.65, 0.9), darkTrim);
    stand.position.set(0, 0.325, 0);
    this.sceneGroup.add(stand);

    const enclosure = new THREE.Mesh(bevelBox(3.2, 2.3, 1.05), steelMat);
    enclosure.position.set(0, 1.8, 0);
    enclosure.castShadow = true;
    this.sceneGroup.add(enclosure);

    const facePlate = new THREE.Mesh(
      bevelBox(2.92, 2.02, 0.05),
      new THREE.MeshStandardMaterial({
        color: '#a7acae',
        metalness: 0.6,
        roughness: 0.6,
        roughnessMap: this.textures.wear,
        bumpMap: this.brushedMetalTex,
        bumpScale: 0.004,
      })
    );
    facePlate.position.set(0, 1.8, 0.53);
    this.sceneGroup.add(facePlate, contactShadow(this.textures, 2.8, 0.9, 0, 0));
    // Face plate screws, door hinges, and cable conduits
    const boltMat = new THREE.MeshStandardMaterial({ color: '#6f7579', metalness: 0.9, roughness: 0.35 });
    for (const x of [-1.38, 1.38]) {
      for (const y of [0.88, 1.8, 2.72]) {
        const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.02, 6), boltMat);
        screw.rotation.x = Math.PI / 2;
        screw.position.set(x, y, 0.562);
        this.sceneGroup.add(screw);
      }
    }
    for (const y of [1.0, 2.6]) {
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 12), boltMat);
      hinge.position.set(-1.62, y, 0.45);
      this.sceneGroup.add(hinge);
    }
    for (const x of [-1.0, -0.75, -0.5]) {
      const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 5, 14), boltMat);
      conduit.position.set(x, 5.4, -0.2);
      this.sceneGroup.add(conduit);
    }

    const lampColors = ['#22c55e', '#f59e0b', '#38bdf8', '#ef4444'];
    lampColors.forEach((col, idx) => {
      const x = -0.96 + idx * 0.64;
      const mat = new THREE.MeshStandardMaterial({
        color: '#0f172a',
        emissive: col,
        emissiveIntensity: 0.08,
        roughness: 0.16,
      });
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 18), mat);
      lamp.position.set(x, 2.42, 0.58);
      const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 10, 28), steelMat);
      bezel.position.set(x, 2.42, 0.57);
      this.sceneGroup.add(lamp, bezel);
      this.cabinetLampMats.push(mat);

      const halo = this.createHaloSprite(col, 0.58);
      halo.position.set(x, 2.42, 0.68);
      this.sceneGroup.add(halo);
      this.cabinetLampHalos.push(halo);
    });

    this.cabinetDisplayCanvas = document.createElement('canvas');
    this.cabinetDisplayCanvas.width = 256;
    this.cabinetDisplayCanvas.height = 96;
    this.cabinetDisplayTex = new THREE.CanvasTexture(this.cabinetDisplayCanvas);
    const displayMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 0.42),
      new THREE.MeshBasicMaterial({ map: this.cabinetDisplayTex })
    );
    displayMesh.position.set(-0.62, 1.82, 0.565);
    this.sceneGroup.add(displayMesh);

    // Interactive 3D Analog Potentiometer Knob (IW1)
    const potBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.19, 0.04, 24),
      steelMat
    );
    potBase.rotation.x = Math.PI / 2;
    potBase.position.set(0.24, 1.82, 0.56);
    this.sceneGroup.add(potBase);

    this.cabinetPotKnobGroup = new THREE.Group();
    this.cabinetPotKnobGroup.position.set(0.24, 1.82, 0.6);
    const knobBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.13, 0.12, 24),
      new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.6, roughness: 0.35 })
    );
    knobBody.rotation.x = Math.PI / 2;
    const knobPointer = new THREE.Mesh(
      bevelBox(0.028, 0.1, 0.03),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 0.9 })
    );
    knobPointer.position.set(0, 0.05, 0.06);
    this.cabinetPotKnobGroup.add(knobBody, knobPointer);
    this.sceneGroup.add(this.cabinetPotKnobGroup);

    this.interactiveControls.push({
      mesh: this.cabinetPotKnobGroup,
      inputIndex: -1,
      isToggle: false,
      isPotentiometer: true,
      baseY: 1.82,
    });

    // Industrial Buzzer (Q0.4)
    this.cabinetBuzzerMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.2, 0.14, 20),
      new THREE.MeshStandardMaterial({ color: '#334155', emissive: '#ef4444', emissiveIntensity: 0.05 })
    );
    this.cabinetBuzzerMesh.rotation.x = Math.PI / 2;
    this.cabinetBuzzerMesh.position.set(0.88, 1.82, 0.59);
    this.sceneGroup.add(this.cabinetBuzzerMesh);

    const btnColors = ['#22c55e', '#ef4444', '#3b82f6', '#eab308'];
    btnColors.forEach((col, idx) => {
      const x = -0.96 + idx * 0.46;
      const btn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, 0.1, 20),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.25 })
      );
      btn.rotation.x = Math.PI / 2;
      btn.position.set(x, 1.18, 0.59);
      const btnRing = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.022, 10, 28), steelMat);
      btnRing.position.set(x, 1.18, 0.57);
      this.sceneGroup.add(btn, btnRing);
      this.interactiveControls.push({
        mesh: btn,
        inputIndex: idx,
        isToggle: false,
        baseY: 1.18,
      });
    });

    [4, 5].forEach((inputIdx, i) => {
      const x = 0.72 + i * 0.42;
      const leverGroup = new THREE.Group();
      leverGroup.position.set(x, 1.18, 0.57);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 16), steelMat);
      base.rotation.x = Math.PI / 2;
      const stick = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.04, 0.26, 12),
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.9, roughness: 0.15 })
      );
      stick.rotation.x = Math.PI / 2 - 0.55;
      stick.position.z = 0.12;
      stick.position.y = -0.05;
      leverGroup.add(base, stick);
      this.sceneGroup.add(leverGroup);

      this.interactiveControls.push({
        mesh: leverGroup,
        inputIndex: inputIdx,
        isToggle: true,
        baseY: 1.18,
        onToggleVisual: (active) => {
          stick.rotation.x = active ? Math.PI / 2 + 0.55 : Math.PI / 2 - 0.55;
          stick.position.y = active ? 0.05 : -0.05;
        },
      });
    });

    this.tagAnchors = [
      { id: 'cab-q0', address: 'Q0.0', label: 'Green', kind: 'output', worldPos: new THREE.Vector3(-0.96, 2.66, 0.58) },
      { id: 'cab-q1', address: 'Q0.1', label: 'Amber', kind: 'output', worldPos: new THREE.Vector3(-0.32, 2.66, 0.58) },
      { id: 'cab-q2', address: 'Q0.2', label: 'Cyan', kind: 'output', worldPos: new THREE.Vector3(0.32, 2.66, 0.58) },
      { id: 'cab-q3', address: 'Q0.3', label: 'Red', kind: 'output', worldPos: new THREE.Vector3(0.96, 2.66, 0.58) },
      { id: 'cab-iw1', address: 'IW1', label: 'Potentiometer', kind: 'analog', worldPos: new THREE.Vector3(0.24, 2.08, 0.62) },
    ];
  }

  private updateCabinetScene(
    elapsed: number,
    outputs: boolean[],
    snapshot: PLCSnapshot | null
  ): void {
    const lampCols = ['#22c55e', '#f59e0b', '#38bdf8', '#ef4444'];
    this.cabinetLampMats.forEach((mat, i) => {
      const on = outputs[i];
      mat.emissiveIntensity = on ? 1.9 : 0.06;
      mat.color.set(on ? lampCols[i] : '#0f172a');
      if (this.cabinetLampHalos[i]) {
        (this.cabinetLampHalos[i].material as THREE.SpriteMaterial).opacity = on ? 0.65 : 0;
      }
    });

    const buzzerOn = outputs[4];
    this.audio.setAlarmBuzzer(buzzerOn);
    if (this.cabinetBuzzerMesh) {
      const mat = this.cabinetBuzzerMesh.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = buzzerOn ? 1.25 : 0.05;
      this.cabinetBuzzerMesh.position.x = 0.88 + (buzzerOn ? Math.sin(elapsed * 55) * 0.015 : 0);
    }

    if (snapshot) {
      const iw1 = snapshot.analogInputs[1] ?? 0;
      this.setCabinetPotentiometer(iw1 / 1000);
    }

    if (this.cabinetDisplayCanvas && this.cabinetDisplayTex) {
      const ctx = this.cabinetDisplayCanvas.getContext('2d')!;
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, 256, 96);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, 252, 92);

      const cv = snapshot ? snapshot.counters.C0.cv : 0;
      const pv = snapshot ? snapshot.counters.C0.pv : 3;
      const iw1Pct = snapshot ? ((snapshot.analogInputs[1] ?? 0) / 10).toFixed(0) : '50';
      const activeBits = outputs.slice(0, 5).map((v, i) => (v ? `Q${i}` : '--')).join(' ');
      ctx.fillStyle = '#22c55e';
      ctx.font = 'bold 30px monospace';
      ctx.fillText(`C0:${String(cv).padStart(2, '0')}/${String(pv).padStart(2, '0')} P:${iw1Pct}%`, 14, 44);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 16px monospace';
      ctx.fillText(activeBits, 14, 76);
      this.cabinetDisplayTex.needsUpdate = true;
    }

    this.onSensorUpdate(Array(8).fill(false));
  }

  // ===========================================================================
  // RENDER LOOP & SNAPSHOT SYNC
  // ===========================================================================
  public applySnapshot(snapshot: PLCSnapshot): void {
    this.latestSnapshot = snapshot;
    for (let i = 0; i < 8; i++) {
      if (snapshot.outputs[i] !== this.prevOutputs[i]) {
        this.audio.playRelayClick(snapshot.outputs[i]);
      }
    }
  }

  /** Lowers resolution, then shadow detail, on devices that stay below ~35 fps. */
  private adaptQuality(frameMs: number): void {
    if (document.hidden || frameMs > 250) return; // tab was paused, not slow
    this.frameSum += frameMs;
    this.frameCount += 1;
    if (this.frameSum < 2000) return;
    const average = this.frameSum / this.frameCount;
    this.frameSum = this.frameCount = 0;
    if (average < 28) return;
    const ratio = this.renderer.getPixelRatio();
    const shadow = this.sunLight.shadow;
    if (ratio > 1) {
      this.renderer.setPixelRatio(Math.max(1, ratio * 0.75));
    } else if (shadow.mapSize.x > 1024) {
      shadow.mapSize.set(1024, 1024);
      shadow.map?.dispose();
      shadow.map = null;
    }
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);
    if (this.contextLost) return;
    const now = performance.now();
    this.adaptQuality(now - this.lastTime);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    const elapsed = now / 1000;

    const outputs = this.latestSnapshot?.outputs ?? Array(8).fill(false);
    const analogOutputs = this.latestSnapshot?.analogOutputs ?? [0, 0];
    const faults = this.latestSnapshot?.activeFaults ?? [];

    switch (this.activeSceneId) {
      case 'conveyor':
        this.updateConveyorScene(dt, elapsed, outputs, analogOutputs, faults);
        break;
      case 'tank':
        this.updateTankScene(dt, elapsed, outputs, analogOutputs, faults);
        break;
      case 'gate':
        this.updateGateScene(dt, elapsed, outputs, faults);
        break;
      case 'traffic':
        this.updateTrafficScene(dt, outputs);
        break;
      case 'cabinet':
        this.updateCabinetScene(elapsed, outputs, this.latestSnapshot);
        break;
    }

    this.updateParticles(dt);

    if (this.camLerpActive) {
      const alpha = Math.min(1, dt * 7);
      this.camera.position.lerp(this.camLerpPos, alpha);
      this.controls.target.lerp(this.camLerpTarget, alpha);
      if (
        this.camera.position.distanceTo(this.camLerpPos) < 0.03 &&
        this.controls.target.distanceTo(this.camLerpTarget) < 0.03
      ) {
        this.camera.position.copy(this.camLerpPos);
        this.controls.target.copy(this.camLerpTarget);
        this.camLerpActive = false;
      }
    }

    for (let i = 0; i < 8; i++) {
      this.prevOutputs[i] = outputs[i];
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestoredBound);
    const dom = this.renderer.domElement as unknown as { _cleanupPointers?: () => void };
    dom._cleanupPointers?.();
    this.clearSceneGroup();
    this.particleGeo.dispose();
    (this.particlePoints.material as THREE.Material).dispose();
    this.envRenderTarget?.dispose();
    for (const stage of Object.values(this.stages)) this.disposeTree(stage, true);
    Object.values(this.textures).forEach((t: THREE.Texture) => t.dispose());
    this.gateStripeTex?.dispose();
    this.brushedMetalTex?.dispose();
    this.glowSpriteTex?.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
