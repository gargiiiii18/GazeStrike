"use client";

import * as THREE from "three";

/**
 * Landing hero Three.js scene: cloud sea, dawn sky, and a fighter flyby.
 * Loaded on demand by the hero component. No Phaser, no game logic.
 */
export function startHero3D(canvas: HTMLCanvasElement, container: HTMLElement): () => void {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x243c5c, 0.0026);

  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 2200);
  camera.position.set(0, 5, 12);
  camera.lookAt(0, 2, -40);

  // sky dome
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      topColor: { value: new THREE.Color("#050d20") },
      midColor: { value: new THREE.Color("#1a3c78") },
      bottomColor: { value: new THREE.Color("#ff9a62") },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 bottomColor;
      varying vec3 vDir;
      void main() {
        float h = vDir.y;
        vec3 low = mix(bottomColor, midColor, smoothstep(-0.02, 0.24, h));
        vec3 col = mix(low, topColor, smoothstep(0.2, 0.72, h));
        // warm glow toward the sun side (low, left)
        float sun = pow(max(0.0, dot(normalize(vDir), normalize(vec3(-0.35, 0.08, -1.0)))), 18.0);
        col += vec3(1.0, 0.62, 0.32) * sun * 0.85;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), skyMat);
  scene.add(sky);

  // lights
  scene.add(new THREE.HemisphereLight(0x9fc4ff, 0x33301f, 0.95));
  const sun = new THREE.DirectionalLight(0xffc89a, 2.4);
  sun.position.set(-80, 40, -100);
  scene.add(sun);

  // glow texture
  const gc = document.createElement("canvas");
  gc.width = gc.height = 128;
  const gctx = gc.getContext("2d")!;
  const grad = gctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.3, "rgba(255,255,255,0.55)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, 128, 128);
  const glowTex = new THREE.CanvasTexture(gc);

  // sun glow
  const sunSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, color: 0xffb070, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.95 })
  );
  sunSprite.position.set(-360, 55, -820);
  sunSprite.scale.set(420, 420, 1);
  scene.add(sunSprite);

  // cloud sea plane
  const seaGeo = new THREE.PlaneGeometry(3200, 3200, 40, 40);
  const seaMat = new THREE.MeshStandardMaterial({ color: 0x1a3a66, roughness: 0.75, metalness: 0.25, flatShading: true });
  const sea = new THREE.Mesh(seaGeo, seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -34;
  scene.add(sea);
  const seaWire = new THREE.Mesh(
    seaGeo,
    new THREE.MeshBasicMaterial({ color: 0x3fd2ee, wireframe: true, transparent: true, opacity: 0.08, fog: true })
  );
  seaWire.rotation.x = -Math.PI / 2;
  seaWire.position.y = -33.5;
  scene.add(seaWire);

  // clouds
  const cloudMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffd9c2, transparent: true, opacity: 0.34, depthWrite: false, fog: true });
  const clouds: { s: THREE.Sprite; speed: number }[] = [];
  for (let i = 0; i < 54; i++) {
    const s = new THREE.Sprite(cloudMat);
    const size = 90 + Math.random() * 230;
    s.scale.set(size * 1.8, size * 0.9, 1);
    s.position.set((Math.random() - 0.5) * 1100, -26 + Math.random() * 70, -820 + Math.random() * 800);
    clouds.push({ s, speed: 10 + Math.random() * 26 });
    scene.add(s);
  }

  // fighter (simple vector jet)
  const jet = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x24384f, roughness: 0.35, metalness: 0.8, flatShading: true });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x22e6ff, emissive: 0x22e6ff, emissiveIntensity: 1.2, roughness: 0.4 });
  const fuselage = new THREE.Mesh(new THREE.ConeGeometry(1.4, 14, 6), bodyMat);
  fuselage.rotation.x = -Math.PI / 2;
  jet.add(fuselage);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x22e6ff, emissiveIntensity: 0.4, roughness: 0.1, metalness: 0.6 }));
  canopy.position.set(0, 0.85, 1.4);
  canopy.scale.set(0.8, 0.55, 1.6);
  jet.add(canopy);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(17, 0.28, 4.2), bodyMat);
  wing.position.set(0, -0.1, 1.6);
  wing.rotation.y = 0.12;
  jet.add(wing);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.4, 2.4), bodyMat);
  tail.position.set(0, 1.7, 5.6);
  tail.rotation.x = -0.25;
  jet.add(tail);
  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(7, 0.22, 2), bodyMat);
  tailWing.position.set(0, 0.2, 6);
  jet.add(tailWing);
  const engine = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, color: 0xff9a4d, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.95 })
  );
  engine.position.set(0, 0, 8);
  engine.scale.set(11, 11, 1);
  jet.add(engine);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 6), accentMat);
  stripe.position.set(0, 0.5, 1.5);
  jet.add(stripe);
  jet.scale.setScalar(1.9);
  scene.add(jet);

  const clock = new THREE.Clock();
  let raf = 0;
  let t = 0;
  const resize = () => {
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(container);

  const render = () => {
    raf = requestAnimationFrame(render);
    const dt = Math.min(clock.getDelta(), 0.05);
    t += reduced ? dt * 0.25 : dt;
    sky.position.copy(camera.position);
    camera.position.x = Math.sin(t * 0.12) * 2.2;
    camera.position.y = 5 + Math.sin(t * 0.19) * 0.6;
    camera.lookAt(0, 2.4, -40);

    sea.position.z = (t * 16) % 100;
    seaWire.position.z = sea.position.z;

    for (const c of clouds) {
      c.s.position.z += c.speed * dt;
      if (c.s.position.z > 30) {
        c.s.position.z = -840;
        c.s.position.x = (Math.random() - 0.5) * 1100;
        c.s.position.y = -26 + Math.random() * 70;
      }
    }

    // fighter flyby: loops every ~13 seconds
    const u = (t * 0.075) % 1;
    const k = u * u * (3 - 2 * u);
    jet.position.set(-170 + k * 330, 10 + Math.sin(u * Math.PI) * 16, -95 - Math.sin(u * Math.PI) * 35);
    jet.rotation.set(0.05, -0.55, Math.sin(u * Math.PI) * -0.85 + 0.15);
    jet.visible = u < 0.97;

    renderer.render(scene, camera);
  };
  render();

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else if (mat) mat.dispose();
    });
    glowTex.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
}

/** 2D fallback hero: gradient sky, sun, drifting clouds and a simple jet silhouette. */
export function startHero2D(canvas: HTMLCanvasElement, container: HTMLElement): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  let raf = 0;
  let t = 0;
  let last = performance.now();
  let w = 1;
  let h = 1;
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = container.clientWidth || 1;
    h = container.clientHeight || 1;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(container);

  const draw = (now: number) => {
    raf = requestAnimationFrame(draw);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    t += reduced ? dt * 0.25 : dt;
    const horizon = h * 0.6;
    const g = ctx.createLinearGradient(0, 0, 0, horizon);
    g.addColorStop(0, "#050d20");
    g.addColorStop(0.55, "#1a3c78");
    g.addColorStop(1, "#ff9a62");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, horizon + 1);
    ctx.fillStyle = "#122c50";
    ctx.fillRect(0, horizon, w, h - horizon);

    const sunX = w * 0.24;
    const sunY = horizon - 26;
    const sg = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, 190);
    sg.addColorStop(0, "rgba(255,226,190,0.95)");
    sg.addColorStop(0.25, "rgba(255,170,100,0.45)");
    sg.addColorStop(1, "rgba(255,150,80,0)");
    ctx.fillStyle = sg;
    ctx.fillRect(sunX - 200, sunY - 200, 400, 400);

    // clouds
    for (let i = 0; i < 9; i++) {
      const speed = 10 + i * 3;
      const x = ((i * 271 + t * speed) % (w + 400)) - 200;
      const y = horizon - 30 - ((i * 41) % Math.max(60, horizon * 0.45));
      const cw = 160 + (i % 4) * 60;
      ctx.fillStyle = `rgba(255,220,200,${0.1 + (i % 3) * 0.04})`;
      ctx.beginPath();
      ctx.ellipse(x, y, cw, cw * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(60,210,240,0.1)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 7; i++) {
      const y = horizon + (((i * 43 + t * 60) % (h - horizon)) / (h - horizon)) ** 1.7 * (h - horizon);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // jet
    const u = (t * 0.075) % 1;
    if (u < 0.97) {
      const k = u * u * (3 - 2 * u);
      const jx = w * (0.15 + k * 0.75);
      const jy = horizon * (0.72 - Math.sin(u * Math.PI) * 0.42);
      const s = Math.min(w, h) * 0.052;
      ctx.save();
      ctx.translate(jx, jy);
      ctx.rotate(-0.12 + Math.sin(u * Math.PI) * 0.2);
      ctx.fillStyle = "rgba(255,150,70,0.8)";
      ctx.beginPath();
      ctx.ellipse(-s * 1.7, 0, s * 1.1, s * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1c3149";
      ctx.beginPath();
      ctx.moveTo(s * 1.7, 0);
      ctx.lineTo(-s * 0.9, s * 0.26);
      ctx.lineTo(-s * 0.5, 0);
      ctx.lineTo(-s * 0.9, -s * 0.26);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(s * 0.2, 0);
      ctx.lineTo(-s * 0.6, -s * 0.95);
      ctx.lineTo(-s * 0.95, -s * 0.95);
      ctx.lineTo(-s * 0.55, 0);
      ctx.lineTo(-s * 0.95, s * 0.75);
      ctx.lineTo(-s * 0.6, s * 0.75);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(80,220,255,0.75)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(s * 1.2, -s * 0.04);
      ctx.lineTo(-s * 0.4, -s * 0.03);
      ctx.stroke();
      ctx.restore();
    }
  };
  raf = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
  };
}
