import * as THREE from "three";
import { ENEMIES, TAN_HALF_FOV, getEnv } from "@/lib/engine/content";
import type { Enemy, EnemyType, GameState, RenderView } from "@/lib/engine/types";

/** WebGL2 check. Three.js r163+ needs WebGL2. */
export function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!c.getContext("webgl2");
  } catch {
    return false;
  }
}

function makeGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,0.75)");
  g.addColorStop(0.55, "rgba(255,255,255,0.22)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCloudTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,0.85)");
  g.addColorStop(0.45, "rgba(255,255,255,0.35)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface EnemyVisual {
  group: THREE.Group;
  glow: THREE.Sprite;
  glowMat: THREE.SpriteMaterial;
  bodyMats: THREE.MeshStandardMaterial[];
  extras: THREE.Object3D[];
  created: number;
}

const _v = new THREE.Vector3();
const _from = new THREE.Vector3();
const _to = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

export class ThreeView implements RenderView {
  readonly mode = "3d" as const;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private quality: "low" | "high";
  private w = 1;
  private h = 1;
  private time = 0;

  private glowTex = makeGlowTexture();
  private cloudTex = makeCloudTexture();
  private sky!: THREE.Mesh;
  private skyMat!: THREE.ShaderMaterial;
  private sunSprite!: THREE.Sprite;
  private sunLight!: THREE.DirectionalLight;
  private hemi!: THREE.HemisphereLight;
  private terrain!: THREE.Mesh;
  private terrainWire!: THREE.Mesh;
  private clouds: THREE.Mesh[] = [];
  private cloudMat!: THREE.MeshBasicMaterial;
  private stars!: THREE.Points;
  private rain: THREE.Points | null = null;
  private rainVel: Float32Array | null = null;
  private planet: THREE.Group;
  private cockpit = new THREE.Group();
  private envId: string;
  private fovDeg: number;

  private enemyGeos = new Map<EnemyType, THREE.BufferGeometry[]>();
  private enemyTexMats = new Map<EnemyType, THREE.MeshStandardMaterial[]>();
  private visuals = new Map<number, EnemyVisual>();

  private tracerPool: THREE.Mesh[] = [];
  private tracerMats: { player: THREE.MeshBasicMaterial; enemy: THREE.MeshBasicMaterial };
  private fxSprites: THREE.Sprite[] = [];
  private fxMats: { [key: string]: THREE.SpriteMaterial } = {};
  private debrisPos!: THREE.BufferGeometry;
  private debris: { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number }[] = [];
  private debrisPoints!: THREE.Points;
  private debrisData!: Float32Array;

  constructor(canvas: HTMLCanvasElement, state: GameState, quality: "low" | "high") {
    this.quality = quality;
    this.envId = state.env;
    const env = getEnv(state.env);

    const gl = canvas.getContext("webgl2");
    if (!gl) throw new Error("WebGL2 context unavailable");
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: quality === "high",
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === "low" ? 0.75 : 1.5));
    this.renderer.setClearColor(new THREE.Color(env.skyBottom), 1);

    this.fovDeg = 62;
    this.camera = new THREE.PerspectiveCamera(this.fovDeg, 1, 0.5, 1400);
    this.camera.position.set(0, 0, 0);
    this.scene.add(this.camera);

    this.scene.fog = new THREE.FogExp2(new THREE.Color(env.fog), env.fogDensity);

    // ---- sky dome
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new THREE.Color(env.skyTop) },
        bottomColor: { value: new THREE.Color(env.skyBottom) },
        flash: { value: 0 },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform float flash;
        varying vec3 vDir;
        void main() {
          float t = clamp(vDir.y * 1.5 + 0.22, 0.0, 1.0);
          vec3 col = mix(bottomColor, topColor, t);
          col += vec3(0.55, 0.65, 0.85) * flash;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), this.skyMat);
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);

    // ---- lights
    this.hemi = new THREE.HemisphereLight(new THREE.Color(env.skyTop), new THREE.Color(env.terrain), env.ambient);
    this.scene.add(this.hemi);
    this.sunLight = new THREE.DirectionalLight(new THREE.Color(env.sun), env.sunIntensity);
    this.sunLight.position.set(60, 80, 40);
    this.scene.add(this.sunLight);

    // ---- sun sprite
    const sunMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: new THREE.Color(env.sun),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      fog: false,
      transparent: true,
    });
    this.sunSprite = new THREE.Sprite(sunMat);
    this.sunSprite.scale.set(150, 150, 1);
    this.sunSprite.renderOrder = -5;
    this.scene.add(this.sunSprite);

    // ---- terrain
    const terrainGeo = this.buildTerrainGeometry(env.id === "desert" ? 26 : env.id === "orbital" ? 6 : 14);
    const terrainMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(env.terrain),
      roughness: 0.95,
      metalness: 0.05,
      flatShading: true,
    });
    this.terrain = new THREE.Mesh(terrainGeo, terrainMat);
    this.terrain.rotation.x = -Math.PI / 2;
    this.terrain.position.y = -58;
    this.scene.add(this.terrain);
    const wireMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(env.terrainLine),
      wireframe: true,
      transparent: true,
      opacity: 0.16,
      fog: true,
    });
    this.terrainWire = new THREE.Mesh(terrainGeo, wireMat);
    this.terrainWire.rotation.x = -Math.PI / 2;
    this.terrainWire.position.y = -57.5;
    this.scene.add(this.terrainWire);

    // ---- clouds
    this.cloudMat = new THREE.MeshBasicMaterial({
      map: this.cloudTex,
      transparent: true,
      opacity: state.env === "storm" ? 0.55 : 0.42,
      color: new THREE.Color(env.cloud),
      depthWrite: false,
      fog: true,
    });
    const cloudGeo = new THREE.PlaneGeometry(1, 1);
    const cloudCount = Math.round(env.cloudCount * (quality === "low" ? 0.55 : 1));
    for (let i = 0; i < cloudCount; i++) {
      const m = new THREE.Mesh(cloudGeo, this.cloudMat);
      const s = 90 + Math.random() * 240;
      m.scale.set(s * 1.7, s, 1);
      m.position.set((Math.random() - 0.5) * 700, -30 + Math.random() * 110, -760 + Math.random() * 720);
      m.userData.speed = 34 + Math.random() * 46;
      this.clouds.push(m);
      this.scene.add(m);
    }

    // ---- stars
    this.stars = this.buildStars();
    this.stars.visible = env.stars;
    this.scene.add(this.stars);

    // ---- planet (orbital)
    this.planet = this.buildPlanet();
    this.planet.visible = env.planet;
    this.scene.add(this.planet);

    // ---- rain (storm)
    if (env.rain) this.buildRain();

    // ---- cockpit (child of camera so it always frames the view)
    this.buildCockpit();
    this.camera.add(this.cockpit);

    // ---- shared pools
    const tracerGeo = new THREE.BoxGeometry(0.22, 0.22, 1);
    tracerGeo.translate(0, 0, 0.5);
    this.tracerMats = {
      player: new THREE.MeshBasicMaterial({
        color: new THREE.Color("#22E6FF"),
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
      enemy: new THREE.MeshBasicMaterial({
        color: new THREE.Color("#FF8A3D"),
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    };
    for (let i = 0; i < 48; i++) {
      const m = new THREE.Mesh(tracerGeo, this.tracerMats.enemy);
      m.visible = false;
      m.frustumCulled = false;
      this.tracerPool.push(m);
      this.scene.add(m);
    }

    const fxGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 40; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.glowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
        fog: false,
        opacity: 0,
      });
      const s = new THREE.Sprite(mat);
      s.visible = false;
      this.fxSprites.push(s);
      this.scene.add(s);
    }
    void fxGeo;

    this.debrisData = new Float32Array(240 * 3);
    this.debrisPos = new THREE.BufferGeometry();
    this.debrisPos.setAttribute("position", new THREE.BufferAttribute(this.debrisData, 3));
    this.debrisPoints = new THREE.Points(
      this.debrisPos,
      new THREE.PointsMaterial({
        color: new THREE.Color("#FFD166"),
        size: 1.2,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    );
    this.debrisPoints.frustumCulled = false;
    this.scene.add(this.debrisPoints);

    this.applyEnv(state);
    this.resize(window.innerWidth, window.innerHeight);
  }

  // ------------------------------------------------------------------ builders

  private buildTerrainGeometry(amp: number): THREE.BufferGeometry {
    const geo = new THREE.PlaneGeometry(2600, 2600, 48, 48);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const n =
        Math.sin(x * 0.011) * Math.cos(y * 0.013) * 0.55 +
        Math.sin(x * 0.027 + 1.3) * Math.sin(y * 0.021 + 0.4) * 0.3 +
        Math.sin((x + y) * 0.006) * 0.35;
      pos.setZ(i, n * amp);
    }
    geo.computeVertexNormals();
    return geo;
  }

  private buildStars(): THREE.Points {
    const n = 700;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(0.02 + Math.random() * 0.98);
      const r = 720;
      arr[i * 3] = Math.sin(ph) * Math.cos(th) * r;
      arr[i * 3 + 1] = Math.cos(ph) * r * 0.9 + 20;
      arr[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
    return new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xeaf4ff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 })
    );
  }

  private buildPlanet(): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(150, 32, 24),
      new THREE.MeshBasicMaterial({ color: new THREE.Color("#2A3F8F"), fog: false })
    );
    const lines = new THREE.Mesh(
      new THREE.SphereGeometry(150.6, 20, 14),
      new THREE.MeshBasicMaterial({ color: new THREE.Color("#8FB4FF"), wireframe: true, transparent: true, opacity: 0.16, fog: false })
    );
    g.add(body, lines);
    g.position.set(150, -210, -560);
    return g;
  }

  private buildRain(): void {
    const n = this.quality === "low" ? 450 : 900;
    const arr = new Float32Array(n * 3);
    this.rainVel = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 160;
      arr[i * 3 + 1] = Math.random() * 90 - 40;
      arr[i * 3 + 2] = -Math.random() * 160 - 5;
      this.rainVel[i] = 110 + Math.random() * 70;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
    this.rain = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xbfe3ff, size: 0.5, transparent: true, opacity: 0.55, depthWrite: false, fog: false })
    );
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);
  }

  private buildCockpit(): void {
    const dark = new THREE.MeshStandardMaterial({ color: new THREE.Color("#0B1729"), roughness: 0.6, metalness: 0.5, fog: false });
    const frame = new THREE.MeshStandardMaterial({ color: new THREE.Color("#13243D"), roughness: 0.4, metalness: 0.7, fog: false });
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color("#22E6FF"), fog: false, transparent: true, opacity: 0.75 });

    // dashboard
    const dash = new THREE.Mesh(new THREE.BoxGeometry(17, 2.6, 3.2), dark);
    dash.position.set(0, -4.55, -5.2);
    dash.rotation.x = 0.32;
    this.cockpit.add(dash);
    const dashTop = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.16, 0.5), frame);
    dashTop.position.set(0, -3.36, -4.95);
    this.cockpit.add(dashTop);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.05, 0.06), glow);
    strip.position.set(0, -3.25, -4.85);
    this.cockpit.add(strip);
    const stripL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 0.06), glow);
    stripL.position.set(-5.6, -3.25, -4.85);
    this.cockpit.add(stripL);
    const stripR = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 0.06), glow);
    stripR.position.set(5.6, -3.25, -4.85);
    this.cockpit.add(stripR);

    // canopy struts
    for (const side of [-1, 1]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.34, 13.5, 0.34), frame);
      strut.position.set(side * 5.6, -0.2, -5.9);
      strut.rotation.z = side * 0.34;
      this.cockpit.add(strut);
      const lowRail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 3.4), dark);
      lowRail.position.set(side * 6.9, -3.2, -4.4);
      this.cockpit.add(lowRail);
    }
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.42, 0.42), frame);
    topBar.position.set(0, 5.55, -5.9);
    this.cockpit.add(topBar);
    const topGlow = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.06, 0.06), glow);
    topGlow.position.set(0, 5.3, -5.62);
    this.cockpit.add(topGlow);

    // nose (the player's aircraft ahead and below)
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.72, 15, 10),
      new THREE.MeshStandardMaterial({ color: new THREE.Color("#1D3557"), roughness: 0.45, metalness: 0.6, fog: false })
    );
    nose.rotation.x = -Math.PI / 2;
    nose.position.set(0, -3.9, -12.5);
    this.cockpit.add(nose);
    const noseTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 2.4, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color("#22E6FF"), fog: false })
    );
    noseTip.rotation.x = -Math.PI / 2;
    noseTip.position.set(0, -3.9, -21.2);
    this.cockpit.add(noseTip);
  }

  private enemyTemplate(type: EnemyType): { geos: THREE.BufferGeometry[]; mats: THREE.MeshStandardMaterial[] } {
    const cached = this.enemyGeos.get(type);
    if (cached && this.enemyTexMats.get(type)) return { geos: cached, mats: this.enemyTexMats.get(type)! };
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.MeshStandardMaterial[] = [];
    const body = new THREE.MeshStandardMaterial({ color: new THREE.Color("#22344F"), roughness: 0.45, metalness: 0.65, flatShading: true });
    const accent = new THREE.MeshStandardMaterial({
      color: new THREE.Color(ENEMIES[type].color),
      emissive: new THREE.Color(ENEMIES[type].color),
      emissiveIntensity: 0.85,
      roughness: 0.4,
      metalness: 0.3,
      flatShading: true,
    });
    mats.push(body, accent);

    const add = (geo: THREE.BufferGeometry) => {
      geos.push(geo);
      return geo;
    };

    switch (type) {
      case "scout":
        add(new THREE.ConeGeometry(1.2, 6.2, 4));
        add(new THREE.BoxGeometry(5.4, 0.18, 1.3));
        break;
      case "fighter":
        add(new THREE.BoxGeometry(2.2, 1.1, 6.4));
        add(new THREE.BoxGeometry(9.2, 0.22, 2.2));
        add(new THREE.BoxGeometry(0.2, 2.1, 1.5));
        break;
      case "heavy":
        add(new THREE.BoxGeometry(4.8, 2.8, 11));
        add(new THREE.BoxGeometry(20, 0.45, 4));
        add(new THREE.CylinderGeometry(0.9, 0.9, 4.5, 8));
        break;
      case "interceptor":
        add(new THREE.ConeGeometry(0.95, 9, 5));
        add(new THREE.BoxGeometry(8.6, 0.14, 1.1));
        break;
      case "jammer":
        add(new THREE.OctahedronGeometry(3.1, 0));
        add(new THREE.TorusGeometry(5, 0.22, 6, 22));
        break;
      case "weakpoint":
        add(new THREE.SphereGeometry(2.1, 14, 10));
        break;
      case "boss":
        add(new THREE.BoxGeometry(34, 9.5, 18));
        add(new THREE.BoxGeometry(9, 6.5, 22));
        add(new THREE.BoxGeometry(9, 6.5, 22));
        add(new THREE.SphereGeometry(4.5, 14, 10));
        break;
    }
    this.enemyGeos.set(type, geos);
    this.enemyTexMats.set(type, mats);
    return { geos, mats };
  }

  private createEnemyVisual(e: Enemy): EnemyVisual {
    const { geos, mats } = this.enemyTemplate(e.type);
    const [body, accent] = mats;
    const group = new THREE.Group();
    const extras: THREE.Object3D[] = [];

    const put = (geoIndex: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
      const m = new THREE.Mesh(geos[geoIndex], mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.scale.set(sx, sy, sz);
      group.add(m);
      return m;
    };

    switch (e.type) {
      case "scout":
        put(0, body, 0, 0, 0, -Math.PI / 2);
        put(1, accent, 0, 0, 1.2);
        break;
      case "fighter":
        put(0, body, 0, 0, 0);
        put(1, body, 0, 0, 0.4);
        put(2, accent, 0, 1.2, 1.6);
        break;
      case "heavy":
        put(0, body, 0, 0, 0);
        put(1, body, 0, 0.2, 0.6);
        put(2, accent, -5, 0, 3, Math.PI / 2);
        put(2, accent, 5, 0, 3, Math.PI / 2);
        break;
      case "interceptor":
        put(0, body, 0, 0, 0, -Math.PI / 2);
        put(1, accent, 0, 0, 1.6);
        break;
      case "jammer": {
        put(0, body, 0, 0, 0);
        const ring = put(1, accent, 0, 0, 0, Math.PI / 2);
        extras.push(ring);
        break;
      }
      case "weakpoint": {
        put(0, accent, 0, 0, 0);
        const halo = new THREE.Mesh(
          new THREE.SphereGeometry(2.8, 10, 8),
          new THREE.MeshBasicMaterial({ color: new THREE.Color("#22E6FF"), wireframe: true, transparent: true, opacity: 0.55, fog: false })
        );
        group.add(halo);
        extras.push(halo);
        break;
      }
      case "boss":
        put(0, body, 0, 0, 0);
        put(1, body, -24, 0, 2);
        put(2, body, 24, 0, 2);
        put(3, accent, 0, 0, 9.8);
        break;
    }

    const glowMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: new THREE.Color(ENEMIES[e.type].color),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.55,
    });
    const glow = new THREE.Sprite(glowMat);
    const baseSize = ENEMIES[e.type].worldRadius * 4.2;
    glow.scale.set(baseSize, baseSize, 1);
    group.add(glow);

    this.scene.add(group);
    return { group, glow, glowMat, bodyMats: [body, accent], extras, created: this.time };
  }

  private applyEnv(state: GameState): void {
    const env = getEnv(state.env);
    this.envId = env.id;
    this.skyMat.uniforms.topColor.value.set(env.skyTop);
    this.skyMat.uniforms.bottomColor.value.set(env.skyBottom);
    (this.scene.fog as THREE.FogExp2).color.set(env.fog);
    (this.scene.fog as THREE.FogExp2).density = env.fogDensity;
    this.hemi.color.set(env.skyTop);
    this.hemi.groundColor.set(env.terrain);
    this.hemi.intensity = env.ambient;
    this.sunLight.color.set(env.sun);
    this.sunLight.intensity = env.sunIntensity;
    (this.terrain.material as THREE.MeshStandardMaterial).color.set(env.terrain);
    (this.terrainWire.material as THREE.MeshBasicMaterial).color.set(env.terrainLine);
    this.cloudMat.color.set(env.cloud);
    this.cloudMat.opacity = env.id === "storm" ? 0.55 : 0.42;
    this.stars.visible = env.stars;
    this.planet.visible = env.planet;
    this.renderer.setClearColor(new THREE.Color(env.skyBottom), 1);
    (this.sunSprite.material as THREE.SpriteMaterial).color.set(env.sun);
  }

  // ------------------------------------------------------------------- RenderView

  resize(w: number, h: number): void {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    // Update the canvas CSS size too. Without this the canvas grows by the pixel
    // ratio and the 3D ships no longer line up with the HUD overlay.
    this.renderer.setSize(this.w, this.h, true);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
  }

  render(state: GameState, dt: number): void {
    if (state.env !== this.envId) this.applyEnv(state);
    const d = Math.min(Math.max(dt, 0), 0.05);
    this.time += d;
    const t = this.time;
    const s = state;
    const cam = this.camera;

    // camera pose: slight turn toward gaze, bank, bob and shake
    const shake = s.camera.shake;
    const sx = (Math.random() - 0.5) * shake * 1.2;
    const sy = (Math.random() - 0.5) * shake * 1.2;
    cam.position.set(Math.sin(t * 0.6) * 0.25 + sx, Math.sin(t * 0.83) * 0.18 + sy, 0);
    cam.rotation.set(s.camera.pitch + Math.sin(t * 0.47) * 0.004, -s.camera.yaw + Math.sin(t * 0.39) * 0.005, s.camera.roll + sx * 0.02, "YXZ");
    cam.updateMatrixWorld(true);

    // sky and sun follow the camera
    this.sky.position.copy(cam.position);
    this.stars.position.copy(cam.position);
    this.sunSprite.position.set(cam.position.x + 190, cam.position.y + 110, cam.position.z - 600);
    this.planet.position.set(cam.position.x + 150, cam.position.y - 210, cam.position.z - 560);

    // terrain scroll (fake forward flight)
    const shift = (t * 36) % 108;
    this.terrain.position.z = shift - 54;
    this.terrainWire.position.z = shift - 54;

    // clouds drift toward the player
    for (const c of this.clouds) {
      c.position.z += (c.userData.speed as number) * d;
      if (c.position.z > 30) {
        c.position.z = -820;
        c.position.x = (Math.random() - 0.5) * 700;
        c.position.y = -30 + Math.random() * 110;
      }
    }

    // rain
    if (this.rain && this.rainVel) {
      const pos = this.rain.geometry.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const n = this.rainVel.length;
      for (let i = 0; i < n; i++) {
        arr[i * 3 + 1] -= this.rainVel[i] * d;
        arr[i * 3] -= 26 * d;
        if (arr[i * 3 + 1] < -45) {
          arr[i * 3 + 1] = 50;
          arr[i * 3] = (Math.random() - 0.5) * 160;
          arr[i * 3 + 2] = -Math.random() * 160 - 5;
        }
      }
      pos.needsUpdate = true;
    }

    // storm lightning
    const env = getEnv(s.env);
    let flash = 0;
    if (env.rain) {
      const n1 = Math.sin(t * 6.7) * Math.sin(t * 2.9 + 1.3) * Math.sin(t * 0.71);
      if (n1 > 0.82) flash = (n1 - 0.82) * 6;
    }
    this.skyMat.uniforms.flash.value = flash;
    this.sunLight.intensity = env.sunIntensity * (1 + flash * 2);
    this.hemi.intensity = env.ambient * (1 + flash * 1.5);

    // enemies: sync meshes, project to screen
    const focal = this.h / (2 * TAN_HALF_FOV);
    const seen = new Set<number>();
    const lockedId = s.lock.state === "LOCKED" ? s.lock.candidateId : null;
    const candId = s.lock.candidateId;

    for (const e of s.enemies) {
      if (!e.alive) continue;
      seen.add(e.id);
      let v = this.visuals.get(e.id);
      if (!v) {
        v = this.createEnemyVisual(e);
        this.visuals.set(e.id, v);
      }
      const g = v.group;
      g.position.set(e.pos.x, e.pos.y, e.pos.z);
      if (e.type === "jammer") {
        g.rotation.y = t * 0.9;
        g.rotation.z = Math.sin(t * 1.7) * 0.25;
        if (v.extras[0]) v.extras[0].rotation.z = t * 2.2;
      } else if (e.type === "weakpoint") {
        const pulse = 1 + Math.sin(t * 6 + e.id) * 0.12;
        g.scale.setScalar(e.lockable ? pulse : 0.85);
        g.rotation.y = t * 1.4;
      } else if (e.type === "boss") {
        g.rotation.z = Math.sin(t * 0.4) * 0.06;
        g.rotation.y = Math.sin(t * 0.23) * 0.12;
      } else {
        g.rotation.z = Math.sin(t * 1.5 + e.id * 1.3) * 0.35;
        g.rotation.x = Math.cos(t * 1.1 + e.id) * 0.08;
      }

      // look: hit flash, lock glow, candidate glow
      const def = ENEMIES[e.type];
      const col = def.color;
      let glowScale = def.worldRadius * 4.2;
      let glowOpacity = 0.42 + Math.sin(t * 3 + e.id) * 0.06;
      if (e.hitFlash > 0.02) {
        v.glowMat.color.set("#FFFFFF");
        glowOpacity = Math.min(1, e.hitFlash * 1.4);
        glowScale *= 1.25;
      } else if (lockedId === e.id) {
        v.glowMat.color.set("#22E6FF");
        glowOpacity = 0.95;
        glowScale *= 1.4;
      } else if (candId === e.id) {
        v.glowMat.color.set("#FFD166");
        glowOpacity = 0.8;
        glowScale *= 1.2;
      } else if (e.type === "weakpoint") {
        v.glowMat.color.set(e.lockable ? "#22E6FF" : "#55657F");
        glowOpacity = e.lockable ? 0.85 : 0.25;
      } else {
        v.glowMat.color.set(col);
        if (e.type === "boss") {
          glowOpacity = 0.5;
          glowScale = 96;
        }
      }
      v.glowMat.opacity = glowOpacity;
      v.glow.scale.set(glowScale, glowScale, 1);
      const accent = v.bodyMats[1];
      accent.emissiveIntensity = e.hitFlash > 0.02 ? 2.4 : e.type === "weakpoint" && !e.lockable ? 0.25 : 0.85;
      accent.emissive.set(e.hitFlash > 0.25 ? "#FFFFFF" : e.type === "weakpoint" && e.lockable ? "#22E6FF" : col);

      // project to screen pixels (what the player sees)
      _v.set(e.pos.x, e.pos.y, e.pos.z).project(cam);
      const px = (_v.x * 0.5 + 0.5) * this.w;
      const py = (0.5 - _v.y * 0.5) * this.h;
      const dist = -e.pos.z;
      e.screen.x = px;
      e.screen.y = py;
      e.screen.dist = dist;
      e.screen.radius = dist > 0.5 ? (def.worldRadius / dist) * focal : 0;
      e.screen.visible = _v.z > -1 && _v.z < 1 && px > -140 && px < this.w + 140 && py > -140 && py < this.h + 140;
    }

    // remove visuals for dead or removed enemies
    for (const [id, v] of this.visuals) {
      if (!seen.has(id)) {
        this.scene.remove(v.group);
        v.glowMat.dispose();
        this.visuals.delete(id);
      }
    }

    // tracers
    let ti = 0;
    for (const p of s.projectiles) {
      if (ti >= this.tracerPool.length) break;
      const m = this.tracerPool[ti++];
      const k = Math.min(1, p.age / p.life);
      _from.set(p.from.x, p.from.y, p.from.z);
      _to.set(p.to.x, p.to.y, p.to.z);
      const px = _from.x + (_to.x - _from.x) * k;
      const py = _from.y + (_to.y - _from.y) * k;
      const pz = _from.z + (_to.z - _from.z) * k;
      m.position.set(px, py, pz);
      // keep the tracer oriented along its travel and short
      _to.set(p.to.x, p.to.y, p.to.z);
      const remaining = Math.hypot(_to.x - px, _to.y - py, _to.z - pz);
      const len = Math.min(remaining, p.player ? 14 : 9) + 0.5;
      _from.set(px + (_to.x - px) / Math.max(0.001, remaining), py + (_to.y - py) / Math.max(0.001, remaining), pz + (_to.z - pz) / Math.max(0.001, remaining));
      m.position.set(px, py, pz);
      const dot = _to.clone().sub(m.position);
      if (dot.lengthSq() < 1e-6) dot.set(0, 0, -1);
      dot.normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dot);
      m.quaternion.copy(q);
      m.scale.set(1, 1, len);
      m.material = p.player ? this.tracerMats.player : this.tracerMats.enemy;
      m.visible = true;
    }
    for (let i = ti; i < this.tracerPool.length; i++) this.tracerPool[i].visible = false;

    // fx sprites (explosions, hits)
    let fi = 0;
    for (const f of s.fx) {
      if (fi >= this.fxSprites.length) break;
      const sp = this.fxSprites[fi++];
      const k = Math.max(0, Math.min(1, f.age / f.life));
      const base = f.kind === "explosion" ? 26 : 8;
      const size = (base + k * base * 2.4) * f.size;
      sp.position.set(f.pos.x, f.pos.y, f.pos.z);
      sp.scale.set(size, size, 1);
      const mat = sp.material as THREE.SpriteMaterial;
      mat.color.set(f.color);
      mat.opacity = (1 - k) * (f.kind === "explosion" ? 0.95 : 0.85);
      sp.visible = true;
    }
    for (let i = fi; i < this.fxSprites.length; i++) this.fxSprites[i].visible = false;

    // new explosions spawn debris
    for (const f of s.fx) {
      if (f.kind !== "explosion") continue;
      const key = `fx:${f.id}`;
      if (this.fxMats[key]) continue;
      this.fxMats[key] = this.fxMats[key] ?? (null as unknown as THREE.SpriteMaterial);
      const count = this.quality === "low" ? 6 : 14;
      for (let i = 0; i < count && this.debris.length < 240; i++) {
        this.debris.push({
          p: new THREE.Vector3(f.pos.x, f.pos.y, f.pos.z),
          v: new THREE.Vector3((Math.random() - 0.5) * 26 * f.size, (Math.random() - 0.5) * 22 * f.size, (Math.random() - 0.5) * 22),
          life: 0,
          max: 0.5 + Math.random() * 0.5,
        });
      }
    }
    // prune the de-dupe map (and stale keys)
    if (Object.keys(this.fxMats).length > 80) this.fxMats = {};

    // debris update
    {
      const arr = this.debrisData;
      let n = 0;
      for (const p of this.debris) {
        p.life += d;
        p.v.y -= 20 * d;
        p.p.addScaledVector(p.v, d);
        if (p.life < p.max && n < 240) {
          arr[n * 3] = p.p.x;
          arr[n * 3 + 1] = p.p.y;
          arr[n * 3 + 2] = p.p.z;
          n++;
        }
      }
      this.debris = this.debris.filter((p) => p.life < p.max);
      for (let i = n; i < 240; i++) {
        arr[i * 3] = 0;
        arr[i * 3 + 1] = -9999;
        arr[i * 3 + 2] = 0;
      }
      (this.debrisPos.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    for (const [, v] of this.visuals) {
      this.scene.remove(v.group);
      v.glowMat.dispose();
    }
    this.visuals.clear();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });
    for (const m of this.enemyGeos.values()) m.forEach((g) => g.dispose());
    for (const m of this.enemyTexMats.values()) m.forEach((x) => x.dispose());
    this.glowTex.dispose();
    this.cloudTex.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    void _up;
  }
}
