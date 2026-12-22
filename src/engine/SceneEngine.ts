import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type {
  CharacterClass, EnemyDefinition, EquippedLoadout, GameOptions,
  GenderVariant, GraphicsQuality, ItemDefinition, KingdomDefinition, SubMapDefinition
} from '../types/game';

const gltfLoader = new GLTFLoader();

/* -------------------- WEB AUDIO ENGINE -------------------- */
class DarkAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private amb: GainNode | null = null;
  private sfx: GainNode | null = null;
  private started = false;
  private timer: number | null = null;
  private opts = { muted: false, masterVolume: 0.7, ambienceVolume: 0.5, sfxVolume: 0.8 };

  private ensure() {
    if (this.opts.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.amb = this.ctx.createGain();
      this.sfx = this.ctx.createGain();
      this.amb.connect(this.master);
      this.sfx.connect(this.master);
      this.master.connect(this.ctx.destination);
      this.apply();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  configure(o: Pick<GameOptions, 'muted' | 'masterVolume' | 'ambienceVolume' | 'sfxVolume'>) {
    this.opts = o;
    this.apply();
  }

  private apply() {
    if (!this.ctx || !this.master || !this.amb || !this.sfx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.opts.muted ? 0 : this.opts.masterVolume, t, 0.05);
    this.amb.gain.setTargetAtTime(this.opts.ambienceVolume, t, 0.05);
    this.sfx.gain.setTargetAtTime(this.opts.sfxVolume, t, 0.05);
  }

  startAmbience() {
    if (this.started) return;
    const ctx = this.ensure();
    if (!ctx || !this.amb) return;
    this.started = true;
    const buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;

    const wind = ctx.createBufferSource(); wind.buffer = buf; wind.loop = true;
    const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 175; wf.Q.value = 2.5;
    const wg = ctx.createGain(); wg.gain.value = 0.14;
    wind.connect(wf).connect(wg).connect(this.amb); wind.start();

    const fire = ctx.createBufferSource(); fire.buffer = buf; fire.loop = true;
    const ff = ctx.createBiquadFilter(); ff.type = 'lowpass'; ff.frequency.value = 125;
    const fg = ctx.createGain(); fg.gain.value = 0.2;
    fire.connect(ff).connect(fg).connect(this.amb); fire.start();

    this.timer = window.setInterval(() => {
      if (this.opts.muted || !this.ctx || !this.amb || document.hidden || Math.random() > 0.45) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
      osc.type = 'square'; osc.frequency.setValueAtTime(900 + Math.random() * 1800, now);
      g.gain.setValueAtTime(0.03, now); g.gain.exponentialRampToValueAtTime(0.0005, now + 0.025);
      osc.connect(g).connect(this.amb); osc.start(now); osc.stop(now + 0.03);
    }, 270);
  }

  private tone(f: number, d: number, type: OscillatorType, vol: number, delay = 0, endF?: number) {
    const ctx = this.ensure();
    if (!ctx || !this.sfx) return;
    const s = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, s);
    if (endF) o.frequency.exponentialRampToValueAtTime(endF, s + d);
    g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(0.0008, s + d);
    o.connect(g).connect(this.sfx); o.start(s); o.stop(s + d + 0.01);
  }

  click() { this.startAmbience(); this.tone(440, 0.045, 'triangle', 0.08, 0, 310); }
  steelClash() { this.tone(1200, 0.08, 'sawtooth', 0.12, 0, 400); this.tone(180, 0.18, 'triangle', 0.15, 0, 70); }
  spellCast() { this.tone(330, 0.25, 'sine', 0.14, 0, 960); this.tone(660, 0.28, 'triangle', 0.09, 0.04, 1320); }
  enemyHit() { this.tone(145, 0.22, 'sawtooth', 0.15, 0, 58); }
  chestOpen() { [293.66, 369.99, 440, 587.33, 739.99].forEach((n, i) => this.tone(n, 0.3, 'triangle', 0.13, i * 0.08)); }
  levelUp() { [261.63, 329.63, 392, 523.25, 659.25].forEach((n, i) => this.tone(n, 0.4, 'sine', 0.14, i * 0.08)); }
  dispose() { if (this.timer) clearInterval(this.timer); this.ctx?.close().catch(() => {}); }
}
export const AudioEngine = new DarkAudio();

/* -------------------- PROCEDURAL PBR TEXTURES -------------------- */
function makeTex(size: number, draw: (c: CanvasRenderingContext2D, s: number) => void, rep = 1, srgb = true) {
  const cv = document.createElement('canvas'); cv.width = size; cv.height = size;
  draw(cv.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep, rep);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function createGroundPBR(tint: string) {
  const map = makeTex(256, (c, s) => {
    c.fillStyle = tint; c.fillRect(0, 0, s, s);
    for (let i = 0; i < 2400; i++) {
      c.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.16)';
      c.fillRect(Math.random() * s, Math.random() * s, 4, 4);
    }
  }, 18, true);
  const bumpMap = makeTex(256, (c, s) => {
    c.fillStyle = '#808080'; c.fillRect(0, 0, s, s);
    for (let i = 0; i < 1800; i++) {
      const v = 85 + Math.floor(Math.random() * 90);
      c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(Math.random() * s, Math.random() * s, 5, 5);
    }
  }, 18, false);
  return { map, bumpMap };
}

function createStoneMat() {
  const map = makeTex(256, (c, s) => {
    c.fillStyle = '#383a3f'; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(10,10,12,0.8)'; c.lineWidth = 3;
    for (let r = 0; r < 8; r++) {
      for (let x = -32; x < s; x += 64) {
        const g = 48 + Math.floor(Math.random() * 26);
        c.fillStyle = `rgb(${g},${g + 1},${g + 3})`;
        c.fillRect(x + (r % 2) * 32, r * 32, 64, 32);
        c.strokeRect(x + (r % 2) * 32, r * 32, 64, 32);
      }
    }
  }, 2, true);
  const bumpMap = makeTex(256, (c, s) => {
    c.fillStyle = '#909090'; c.fillRect(0, 0, s, s);
    c.strokeStyle = '#202020'; c.lineWidth = 4;
    for (let r = 0; r < 8; r++) {
      for (let x = -32; x < s; x += 64) {
        c.strokeRect(x + (r % 2) * 32, r * 32, 64, 32);
      }
    }
  }, 2, false);
  return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 0.14, roughness: 0.84, metalness: 0.1 });
}

/* -------------------- 3D HERO & ENEMY RIG BUILDER -------------------- */
interface HeroRig {
  root: THREE.Group;
  body: THREE.Group;
  armR: THREE.Group;
  armL: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
}

function resolveAssetUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path;
  const base = import.meta.env.BASE_URL || '/';
  return `${base}${path.replace(/^\/+/, '')}`;
}

function tryGLTF(parent: THREE.Group, path?: string, scale = 1) {
  if (!path) return;
  gltfLoader.load(resolveAssetUrl(path), (g) => {
    parent.clear(); g.scene.scale.setScalar(scale);
    g.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    parent.add(g.scene);
  }, undefined, () => {});
}

function buildHeroRig(cls: CharacterClass, gender: GenderVariant, eq: EquippedLoadout, items: ItemDefinition[]): HeroRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const armor = items.find((i) => i.id === eq.armorId);
  const weapon = items.find((i) => i.id === eq.weaponId);
  const acc = items.find((i) => i.id === eq.accessoryId);
  const isF = gender === 'Female';
  const tw = isF ? 0.56 : 0.68;
  const sh = isF ? 0.42 : 0.5;
  body.scale.set(1, isF ? 0.96 : 1.02, 1);

  const armorKey = armor?.model_or_style_key || '';
  const isDalton = armorKey === 'armor_dalton_tokyo' || armorKey === 'armor_dalton_uniform' || armor?.id === 'armor_dalton_tokyo';
  const isMetal = ['armor_upgraded', 'armor_rare', 'armor_legendary', 'armor_chainmail', 'armor_sapphire'].includes(armorKey);
  const aMat = new THREE.MeshStandardMaterial({
    color: armor?.colorHex || (cls === 'Wizard' ? '#2c2340' : '#57534e'),
    roughness: isMetal ? 0.28 : 0.78,
    metalness: isMetal ? 0.78 : 0.14
  });
  const tMat = new THREE.MeshStandardMaterial({ color: armor?.accentHex || '#cbd5e1', roughness: 0.22, metalness: 0.88 });
  const skin = new THREE.MeshStandardMaterial({ color: '#d8b496', roughness: 0.72, metalness: 0.02 });
  const boot = new THREE.MeshStandardMaterial({ color: '#29221d', roughness: 0.8, metalness: 0.08 });
  const hair = new THREE.MeshStandardMaterial({ color: eq.hairColor || '#2b211c', roughness: 0.72, metalness: 0.05 });

  const makeLeg = (x: number) => {
    const p = new THREE.Group(); p.position.set(x, 0.92, 0);
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.52, 6, 8), isDalton ? aMat : boot);
    m.position.y = -0.34; m.castShadow = true; m.receiveShadow = true; p.add(m);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.32), boot);
    b.position.set(0, -0.78, 0.05); b.castShadow = true; p.add(b);
    return p;
  };
  const legL = makeLeg(-0.18), legR = makeLeg(0.18);
  body.add(legL, legR);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.88, 0.38), aMat);
  torso.position.y = 1.36; torso.castShadow = true; torso.receiveShadow = true; body.add(torso);

  if (cls === 'Wizard' && !isDalton) {
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.56, 0.92, 12), aMat);
    robe.position.y = 0.64; robe.castShadow = true; robe.receiveShadow = true; body.add(robe);
  } else if (isDalton) {
    const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.41), new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.82 }));
    shirt.position.set(0, 1.54, 0.01);
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.43), new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.55 }));
    tie.position.set(0, 1.46, 0.02);
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), tMat);
    crest.position.set(0.17, 1.55, 0.21);
    body.add(shirt, tie, crest);
  }

  const headG = new THREE.Group(); headG.position.set(0, 2.04, 0); body.add(headG);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 16), skin); head.castShadow = true; headG.add(head);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.268, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hair); cap.position.y = 0.02; headG.add(cap);
  const hs = (eq.hairStyle || 'short').toLowerCase();
  if (hs.includes('braid')) {
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.035, 0.56, 8), hair);
    br.position.set(0, -0.22, -0.23); br.rotation.x = 0.25; headG.add(br);
  } else if (hs.includes('long')) {
    const lh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.55, 0.16), hair);
    lh.position.set(0, -0.18, -0.18); headG.add(lh);
  } else if (hs.includes('spik')) {
    for (let i = -2; i <= 2; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.24, 6), hair);
      sp.position.set(i * 0.08, 0.26, -0.02); sp.rotation.z = -i * 0.22; headG.add(sp);
    }
  } else if (hs.includes('hood')) {
    const hd = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.55, 12), aMat);
    hd.position.set(0, 0.24, -0.04); hd.rotation.x = -0.18; headG.add(hd);
  }

  const armL = new THREE.Group(); armL.position.set(-sh, 1.66, 0);
  const aML = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.44, 6, 8), aMat); aML.position.y = -0.28; aML.castShadow = true; armL.add(aML);
  if (cls === 'Warrior') {
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.68, 0.48), tMat);
    shield.position.set(-0.14, -0.42, 0.16); shield.castShadow = true; armL.add(shield);
  }
  body.add(armL);

  const armR = new THREE.Group(); armR.position.set(sh, 1.66, 0);
  const aMR = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.44, 6, 8), aMat); aMR.position.y = -0.28; aMR.castShadow = true; armR.add(aMR);
  const wepSlot = new THREE.Group(); wepSlot.position.set(0.04, -0.52, 0.18); armR.add(wepSlot);

  const isRareWeapon = weapon?.rarity === 'Rare' || weapon?.rarity === 'Extremely Rare';
  const wMat = new THREE.MeshStandardMaterial({
    color: weapon?.colorHex || '#cbd5e1',
    roughness: 0.18,
    metalness: 0.92,
    emissive: isRareWeapon ? new THREE.Color(weapon?.accentHex || '#f59e0b') : new THREE.Color('#000000'),
    emissiveIntensity: weapon?.rarity === 'Extremely Rare' ? 1.4 : weapon?.rarity === 'Rare' ? 0.65 : 0
  });
  if (cls === 'Wizard' || weapon?.model_or_style_key?.includes('staff')) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.042, 1.9, 10), new THREE.MeshStandardMaterial({ color: weapon?.colorHex || '#6d4c3d', roughness: 0.78, metalness: 0.08 }));
    st.rotation.x = Math.PI * 0.42; st.position.set(0, 0.1, 0.35); st.castShadow = true;
    const orbColor = new THREE.Color(weapon?.accentHex || '#38bdf8');
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 1),
      new THREE.MeshStandardMaterial({ color: orbColor, emissive: orbColor, emissiveIntensity: 1.8, roughness: 0.15, metalness: 0.1 })
    );
    orb.position.set(0, 0.34, 1.24); wepSlot.add(st, orb);
  } else {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, weapon?.rarity === 'Extremely Rare' ? 1.48 : 1.05), wMat);
    blade.position.set(0, 0, 0.65); blade.castShadow = true;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.08), tMat); guard.position.set(0, 0, 0.12);
    wepSlot.add(blade, guard);
  }
  if (weapon?.modelPath) tryGLTF(wepSlot, weapon.modelPath);
  body.add(armR);

  if (acc) {
    const accMat = new THREE.MeshStandardMaterial({ color: acc.colorHex || '#785a3a', roughness: 0.65, metalness: 0.15 });
    if (acc.model_or_style_key === 'acc_backpack') {
      const pk = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.24), accMat); pk.position.set(0, 1.38, -0.32); pk.castShadow = true; body.add(pk);
    } else if (acc.model_or_style_key === 'acc_bottle' || acc.model_or_style_key === 'acc_water_bottle') {
      const bt = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.34, 12), new THREE.MeshStandardMaterial({ color: acc.colorHex || '#0284c7', roughness: 0.2, metalness: 0.25 }));
      bt.position.set(-0.32, 1.02, -0.12); body.add(bt);
    } else if (acc.model_or_style_key === 'acc_pencils') {
      for (let i = -1; i <= 1; i++) {
        const pn = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.42, 6), accMat);
        pn.position.set(0.18 + i * 0.04, 1.48, -0.25); pn.rotation.z = -0.35 + i * 0.1; body.add(pn);
      }
    }
  }
  return { root, body, armR, armL, legL, legR };
}

function buildEnemy(def: EnemyDefinition): THREE.Group {
  const g = new THREE.Group(); g.scale.setScalar(def.scale || 1);
  const p = new THREE.MeshStandardMaterial({ color: def.primaryColor, roughness: 0.38, metalness: 0.62 });
  const a = new THREE.MeshStandardMaterial({ color: def.accentColor, emissive: new THREE.Color(def.accentColor), emissiveIntensity: 1.7, roughness: 0.2 });
  const body = new THREE.Mesh(def.silhouette === 'mage' ? new THREE.ConeGeometry(0.65, 2.1, 12) : new THREE.BoxGeometry(0.84, 1.3, 0.55), p);
  body.position.y = 1.25; body.castShadow = true; body.receiveShadow = true;
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), p); head.position.y = 2.2; head.castShadow = true;
  const eL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), a); eL.position.set(-0.11, 2.24, 0.27);
  const eR = eL.clone(); eR.position.x = 0.11;
  g.add(body, head, eL, eR);
  if (def.modelPath) tryGLTF(g, def.modelPath, def.scale);
  return g;
}

/* -------------------- MAIN THREE.JS SCENE ENGINE -------------------- */
export interface WorldCallbacks {
  onApproachPortal?: (kingdom: KingdomDefinition | null) => void;
  onEnterPortal?: (kingdom: KingdomDefinition) => void;
  onApproachChest?: (near: boolean) => void;
  onApproachEnemy?: (near: boolean) => void;
}

export class SceneEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;
  private quality: GraphicsQuality;

  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private moonLight: THREE.DirectionalLight;
  private clock = new THREE.Clock();
  private raf = 0;

  private stoneMat = createStoneMat();
  private worldGroup = new THREE.Group();
  private dynGroup = new THREE.Group();
  private heroRig: HeroRig | null = null;
  private heroPos = new THREE.Vector3(0, 0, 6.2);
  private heroYaw = Math.PI;
  private clickTarget: THREE.Vector3 | null = null;
  private keys = new Set<string>();
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  private fireLight: THREE.PointLight | null = null;
  private flames: THREE.Mesh[] = [];
  private embers: THREE.Points | null = null;
  private emberVel = new Float32Array(0);
  private portals: Array<{ kingdom: KingdomDefinition; pos: THREE.Vector3; ring: THREE.Mesh }> = [];
  private enemyMesh: THREE.Group | null = null;
  private chestGroup: THREE.Group | null = null;
  private spellOrb: THREE.Mesh | null = null;

  private mode: 'menu' | 'hub' | 'kingdom' = 'menu';
  private moveEnabled = false;
  private atkTimer = 0;
  private hitTimer = 0;
  private eAtkTimer = 0;
  private lastPortalId: string | null = null;
  private lastNearChest = false;
  private lastNearEnemy = false;
  private callbacks: WorldCallbacks;

  constructor(container: HTMLElement, quality: GraphicsQuality, callbacks: WorldCallbacks) {
    this.container = container;
    this.quality = quality;
    this.callbacks = callbacks;

    this.scene.background = new THREE.Color('#090b10');
    this.scene.fog = new THREE.FogExp2('#12161f', 0.021);
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 220);

    this.renderer = new THREE.WebGLRenderer({ antialias: quality !== 'low', powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Built-in PBR reflection environment (makes steel, gold, and armor gleam)
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmrem.compileEquirectangularShader();
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.45;

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    // Three-point dark-fantasy lighting (hemisphere + shadowed moon key + subtle rim light)
    this.scene.add(new THREE.HemisphereLight('#7c90b0', '#1c1917', 0.5));

    this.moonLight = new THREE.DirectionalLight('#b4c6e0', 0.85);
    this.moonLight.position.set(-18, 28, -14);
    this.moonLight.castShadow = true;
    this.moonLight.shadow.camera.near = 2;
    this.moonLight.shadow.camera.far = 90;
    this.moonLight.shadow.camera.left = -34;
    this.moonLight.shadow.camera.right = 34;
    this.moonLight.shadow.camera.top = 34;
    this.moonLight.shadow.camera.bottom = -34;
    this.moonLight.shadow.bias = -0.0005;
    this.moonLight.shadow.normalBias = 0.02;

    const rimLight = new THREE.DirectionalLight('#60a5fa', 0.35);
    rimLight.position.set(16, 12, 20);

    this.scene.add(this.moonLight, rimLight, this.worldGroup, this.dynGroup);

    // Scalable post-processing pipeline (Bloom + Tone-mapped OutputPass)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.45, 0.55, 0.8);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.applyQuality(quality);
    this.initEmbers(quality === 'low' ? 90 : quality === 'medium' ? 180 : 300);

    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.animate();
  }

  applyQuality(q: GraphicsQuality) {
    this.quality = q;
    const pixelRatio = q === 'low' ? 1 : q === 'medium' ? Math.min(window.devicePixelRatio, 1.5) : Math.min(window.devicePixelRatio, 2);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.shadowMap.enabled = q !== 'low';

    const shadowSize = q === 'high' ? 2048 : 1024;
    if (this.moonLight.shadow.mapSize.x !== shadowSize) {
      this.moonLight.shadow.mapSize.set(shadowSize, shadowSize);
      this.moonLight.shadow.map?.dispose();
      this.moonLight.shadow.map = null;
    }

    this.scene.environmentIntensity = q === 'low' ? 0.25 : q === 'medium' ? 0.45 : 0.6;

    if (this.composer && this.bloomPass) {
      this.composer.setPixelRatio(pixelRatio);
      this.composer.setSize(Math.max(1, this.container.clientWidth), Math.max(1, this.container.clientHeight));
      this.bloomPass.strength = q === 'high' ? 0.58 : 0.38;
      this.bloomPass.radius = q === 'high' ? 0.62 : 0.48;
      this.bloomPass.threshold = q === 'high' ? 0.76 : 0.84;
    }
  }

  setMovementEnabled(v: boolean) {
    this.moveEnabled = v;
    if (!v) { this.keys.clear(); this.clickTarget = null; }
  }

  updateHeroAppearance(cls: CharacterClass, gen: GenderVariant, eq: EquippedLoadout, items: ItemDefinition[]) {
    if (this.heroRig) this.dynGroup.remove(this.heroRig.root);
    this.heroRig = buildHeroRig(cls, gen, eq, items);
    this.heroRig.root.position.copy(this.heroPos);
    this.heroRig.root.rotation.y = this.heroYaw;
    this.dynGroup.add(this.heroRig.root);
  }

  loadHubWorld(kingdoms: KingdomDefinition[], menuOrbit = false) {
    this.mode = menuOrbit ? 'menu' : 'hub';
    this.enemyMesh = null; this.chestGroup = null; this.portals = []; this.flames = [];
    this.worldGroup.clear();
    this.scene.background = new THREE.Color('#090b10');
    this.scene.fog = new THREE.FogExp2('#12161f', 0.02);

    const gPBR = createGroundPBR('#292c27');
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(66, 48),
      new THREE.MeshStandardMaterial({ map: gPBR.map, bumpMap: gPBR.bumpMap, bumpScale: 0.22, roughness: 0.92, metalness: 0.04 })
    );
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
    this.worldGroup.add(ground);

    // Central Giant Roaring Bonfire Sanctuary
    const ash = new THREE.Mesh(
      new THREE.ConeGeometry(2.0, 0.75, 14),
      new THREE.MeshStandardMaterial({ color: '#221c1a', emissive: new THREE.Color('#c2410c'), emissiveIntensity: 0.9, roughness: 0.95 })
    );
    ash.position.y = 0.35; ash.receiveShadow = true;
    const iron = new THREE.MeshStandardMaterial({ color: '#27272a', metalness: 0.9, roughness: 0.28 });
    const sword = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.2, 0.08), iron); sword.position.y = 1.85; sword.rotation.z = 0.08; sword.castShadow = true;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.16), iron); guard.position.set(-0.08, 2.85, 0); guard.rotation.z = 0.08;
    const fOut = new THREE.Mesh(
      new THREE.ConeGeometry(1.35, 3.4, 10),
      new THREE.MeshStandardMaterial({ color: '#ea580c', emissive: new THREE.Color('#f97316'), emissiveIntensity: 1.6, transparent: true, opacity: 0.82, roughness: 1 })
    );
    fOut.position.y = 1.9;
    const fIn = new THREE.Mesh(
      new THREE.ConeGeometry(0.75, 2.5, 9),
      new THREE.MeshStandardMaterial({ color: '#fde047', emissive: new THREE.Color('#fef08a'), emissiveIntensity: 2.2, transparent: true, opacity: 0.92, roughness: 1 })
    );
    fIn.position.y = 1.55;
    this.flames.push(fOut, fIn);
    this.fireLight = new THREE.PointLight('#ff7b29', 95, 42, 1.5);
    this.fireLight.position.set(0, 3.2, 0);
    this.fireLight.castShadow = true;
    this.fireLight.shadow.bias = -0.001;
    this.worldGroup.add(ash, sword, guard, fOut, fIn, this.fireLight);

    // 7 Radiating Stone-Lined Paths & Kingdom Archways (D-A-L-T-O-N + Sealed Kingdom 7)
    kingdoms.forEach((k) => {
      const rad = (k.biome_config.angleDeg * Math.PI) / 180;
      const dx = Math.cos(rad), dz = Math.sin(rad);
      for (let d = 5; d <= 23; d += 2.1) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 1.5), this.stoneMat);
        slab.position.set(dx * d, 0.04, dz * d); slab.rotation.y = -rad + Math.PI / 2; slab.receiveShadow = true;
        this.worldGroup.add(slab);
      }
      const arch = new THREE.Group(); arch.position.set(dx * 25, 0, dz * 25); arch.rotation.y = -rad + Math.PI / 2;
      const pL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 5.4, 1.1), this.stoneMat); pL.position.set(-2.3, 2.7, 0); pL.castShadow = true; pL.receiveShadow = true;
      const pR = pL.clone(); pR.position.x = 2.3;
      const top = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.1, 1.4), this.stoneMat); top.position.set(0, 5.6, 0); top.castShadow = true; top.receiveShadow = true;
      const banner = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 2.2, 0.12),
        new THREE.MeshStandardMaterial({
          color: k.unlocked ? k.biome_config.accentColor : '#3f3f46',
          emissive: new THREE.Color(k.unlocked ? k.biome_config.accentColor : '#18181b'),
          emissiveIntensity: k.unlocked ? 1.15 : 0.08,
          roughness: 0.45
        })
      );
      banner.position.set(0, 4.1, 0.55);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.4, 1.9, 32),
        new THREE.MeshStandardMaterial({
          color: k.unlocked ? k.biome_config.accentColor : '#52525b',
          emissive: new THREE.Color(k.unlocked ? k.biome_config.accentColor : '#18181b'),
          emissiveIntensity: k.unlocked ? 1.35 : 0.1,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: k.unlocked ? 0.78 : 0.25
        })
      );
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08;
      arch.add(pL, pR, top, banner, ring);
      if (!k.unlocked) {
        for (let b = -1.4; b <= 1.41; b += 0.7) {
          const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 4.8, 8), iron);
          bar.position.set(b, 2.4, 0); bar.castShadow = true; arch.add(bar);
        }
      }
      this.worldGroup.add(arch);
      this.portals.push({ kingdom: k, pos: new THREE.Vector3(dx * 25, 0, dz * 25), ring });
    });

    this.heroPos.set(0, 0, 6.2); this.heroYaw = Math.PI; this.clickTarget = null;
    if (this.heroRig) { this.heroRig.root.position.copy(this.heroPos); this.heroRig.root.rotation.y = this.heroYaw; }
  }

  loadKingdomArena(k: KingdomDefinition, subMap: SubMapDefinition, enemyDef: EnemyDefinition | null, chestUnlocked: boolean) {
    this.mode = 'kingdom'; this.portals = []; this.flames = []; this.worldGroup.clear();
    const b = k.biome_config;
    this.scene.background = new THREE.Color(b.skyColor);
    this.scene.fog = new THREE.FogExp2(b.fogColor, b.fogDensity);
    const gPBR = createGroundPBR(b.groundTint);
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(46, 48),
      new THREE.MeshStandardMaterial({ map: gPBR.map, bumpMap: gPBR.bumpMap, bumpScale: 0.24, roughness: 0.9, metalness: 0.05 })
    );
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; this.worldGroup.add(ground);

    subMap.landmarks.forEach((lm) => {
      const m = new THREE.Mesh(
        lm.type === 'obelisk' ? new THREE.ConeGeometry(1.2, 7.5, 4) : new THREE.CylinderGeometry(0.7, 0.85, 5.2, 10),
        this.stoneMat
      );
      m.position.set(lm.x, lm.type === 'obelisk' ? 3.75 : 2.6, lm.z);
      m.scale.setScalar(lm.scale || 1);
      m.castShadow = true; m.receiveShadow = true;
      this.worldGroup.add(m);
    });

    this.fireLight = new THREE.PointLight(b.torchColor, 50, 38, 1.5);
    this.fireLight.position.set(0, 6, -8);
    this.fireLight.castShadow = true;
    this.worldGroup.add(this.fireLight);

    if (enemyDef && !chestUnlocked) {
      this.enemyMesh = buildEnemy(enemyDef); this.enemyMesh.position.set(0, 0, -5.5); this.worldGroup.add(this.enemyMesh);
    } else this.enemyMesh = null;

    // Map-End Treasure Box
    const chest = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: chestUnlocked ? '#4a2e16' : '#2c2c30', roughness: 0.74, metalness: 0.08 });
    const trim = new THREE.MeshStandardMaterial({
      color: chestUnlocked ? '#facc15' : '#52525b',
      metalness: 0.9,
      roughness: 0.22,
      emissive: chestUnlocked ? new THREE.Color('#f59e0b') : new THREE.Color('#000000'),
      emissiveIntensity: chestUnlocked ? 1.1 : 0
    });
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 1.05), wood); base.position.y = 0.45; base.castShadow = true; base.receiveShadow = true;
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 1.12), trim); clasp.position.y = 0.8; clasp.castShadow = true;
    chest.add(base, clasp);
    if (chestUnlocked) { const gl = new THREE.PointLight('#fbbf24', 22, 14); gl.position.y = 1.8; chest.add(gl); }
    chest.position.set(subMap.chestPosition.x, 0, subMap.chestPosition.z);
    this.chestGroup = chest; this.worldGroup.add(chest);

    this.heroPos.set(0, 0, 5.5); this.heroYaw = Math.PI; this.clickTarget = null;
    if (this.heroRig) { this.heroRig.root.position.copy(this.heroPos); this.heroRig.root.rotation.y = this.heroYaw; }
  }

  triggerHeroAttack(cls: CharacterClass) {
    this.atkTimer = 0.55; this.hitTimer = 0.45;
    if (cls === 'Wizard' && this.enemyMesh) {
      if (this.spellOrb) this.scene.remove(this.spellOrb);
      this.spellOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 12, 12),
        new THREE.MeshStandardMaterial({ color: '#93c5fd', emissive: new THREE.Color('#38bdf8'), emissiveIntensity: 2.4, roughness: 0.1 })
      );
      this.spellOrb.position.copy(this.heroPos).add(new THREE.Vector3(0, 1.4, -0.5));
      this.scene.add(this.spellOrb);
    }
  }

  triggerEnemyCounterattack() { this.eAtkTimer = 0.5; }

  private initEmbers(n: number) {
    const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 30; pos[i * 3 + 1] = Math.random() * 14; pos[i * 3 + 2] = (Math.random() - 0.5) * 30;
      vel[i * 3] = (Math.random() - 0.5) * 0.4; vel[i * 3 + 1] = 0.5 + Math.random() * 1.1; vel[i * 3 + 2] = (Math.random() - 0.5) * 0.4;
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.embers = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#ff9436', size: 0.16, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.emberVel = vel; this.scene.add(this.embers);
  }

  private onResize = () => {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.moveEnabled || ['INPUT', 'TEXTAREA', 'SELECT'].includes((document.activeElement?.tagName || '').toUpperCase())) return;
    this.keys.add(e.key.toLowerCase());
  };
  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase());
  private onPointerDown = (e: PointerEvent) => {
    if (!this.moveEnabled || e.button !== 0) return;
    const r = this.renderer.domElement.getBoundingClientRect();
    this.raycaster.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, hit) && hit.length() < 34) this.clickTarget = hit;
  };

  private animate = () => {
    this.raf = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05), t = this.clock.elapsedTime;
    if (this.fireLight) this.fireLight.intensity = (this.mode === 'kingdom' ? 50 : 95) + Math.sin(t * 11) * 10;
    this.flames.forEach((f, i) => f.scale.set(1 + Math.cos(t * 8 + i) * 0.08, 1 + Math.sin(t * 10 + i) * 0.12, 1));

    if (this.embers) {
      const p = this.embers.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i) + this.emberVel[i * 3 + 1] * dt;
        p.setXYZ(i, y > 14 ? (Math.random() - 0.5) * 20 : p.getX(i) + this.emberVel[i * 3] * dt, y > 14 ? 0.2 : y, y > 14 ? (Math.random() - 0.5) * 20 : p.getZ(i) + this.emberVel[i * 3 + 2] * dt);
      }
      p.needsUpdate = true;
    }

    let moving = false;
    if (this.moveEnabled && this.heroRig && this.mode !== 'menu') {
      const m = new THREE.Vector3();
      if (this.keys.has('w') || this.keys.has('arrowup')) m.z -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) m.z += 1;
      if (this.keys.has('a') || this.keys.has('arrowleft')) m.x -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) m.x += 1;
      if (m.lengthSq() > 0) { this.clickTarget = null; m.normalize(); }
      else if (this.clickTarget) {
        const d = this.clickTarget.clone().sub(this.heroPos); d.y = 0;
        if (d.length() > 0.35) m.copy(d.normalize()); else this.clickTarget = null;
      }
      if (m.lengthSq() > 0) {
        moving = true;
        const next = this.heroPos.clone().addScaledVector(m, 7.4 * dt);
        if (this.mode === 'hub' && next.length() < 3.1) next.setLength(3.1);
        const maxR = this.mode === 'hub' ? 28 : 19;
        if (next.length() > maxR) next.setLength(maxR);
        this.heroPos.copy(next); this.heroYaw = Math.atan2(m.x, m.z);
        this.heroRig.root.position.copy(this.heroPos); this.heroRig.root.rotation.y = this.heroYaw;
      }

      if (this.mode === 'hub') {
        let near: KingdomDefinition | null = null;
        for (const pm of this.portals) {
          const dist = this.heroPos.distanceTo(pm.pos);
          if (dist < 3.8) { near = pm.kingdom; if (dist < 2.2 && pm.kingdom.unlocked) { this.callbacks.onEnterPortal?.(pm.kingdom); break; } }
        }
        if ((near?.id || null) !== this.lastPortalId) { this.lastPortalId = near?.id || null; this.callbacks.onApproachPortal?.(near); }
      } else {
        const nc = Boolean(this.chestGroup && this.heroPos.distanceTo(this.chestGroup.position) < 3.8);
        if (nc !== this.lastNearChest) { this.lastNearChest = nc; this.callbacks.onApproachChest?.(nc); }
        const ne = Boolean(this.enemyMesh && this.heroPos.distanceTo(this.enemyMesh.position) < 4.5);
        if (ne !== this.lastNearEnemy) { this.lastNearEnemy = ne; this.callbacks.onApproachEnemy?.(ne); }
      }
    }

    if (this.heroRig) {
      if (this.atkTimer > 0) {
        this.atkTimer = Math.max(0, this.atkTimer - dt);
        this.heroRig.armR.rotation.x = -Math.sin((this.atkTimer / 0.55) * Math.PI) * 1.9;
      } else {
        const sw = moving ? Math.sin(t * 10) * 0.65 : 0;
        this.heroRig.legL.rotation.x = sw; this.heroRig.legR.rotation.x = -sw;
        this.heroRig.armL.rotation.x = -sw * 0.6; this.heroRig.armR.rotation.x = sw * 0.6;
      }
    }

    if (this.spellOrb && this.enemyMesh) {
      const target = this.enemyMesh.position.clone().add(new THREE.Vector3(0, 1.4, 0));
      this.spellOrb.position.lerp(target, Math.min(1, dt * 11));
      if (this.spellOrb.position.distanceTo(target) < 0.5) { this.scene.remove(this.spellOrb); this.spellOrb = null; }
    }

    if (this.enemyMesh) {
      this.enemyMesh.position.y = Math.sin(t * 2.4) * 0.1;
      if (this.hitTimer > 0) {
        this.hitTimer = Math.max(0, this.hitTimer - dt);
        this.enemyMesh.position.x = Math.sin(t * 45) * 0.18;
      } else {
        this.enemyMesh.position.x = 0;
      }
      if (this.eAtkTimer > 0) {
        this.eAtkTimer = Math.max(0, this.eAtkTimer - dt);
        this.enemyMesh.position.z = -5.5 + Math.sin((this.eAtkTimer / 0.5) * Math.PI) * 1.4;
      } else {
        this.enemyMesh.position.z = -5.5;
      }
    }

    // Camera framing: slow cinematic orbit on title menu, smooth third-person follow in gameplay
    if (this.mode === 'menu') {
      const a = t * 0.14;
      this.camera.position.set(Math.sin(a) * 14, 6.2, Math.cos(a) * 14);
      this.camera.lookAt(0, 2.0, 0);
    } else {
      const desired = new THREE.Vector3(this.heroPos.x, 7.2, this.heroPos.z + 10.5);
      this.camera.position.lerp(desired, Math.min(1, dt * 6));
      this.camera.lookAt(this.heroPos.x, 1.6, this.heroPos.z - 2.0);
    }

    if (this.quality !== 'low' && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.envRT.dispose();
    this.pmrem.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
