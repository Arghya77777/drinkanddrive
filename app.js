import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.172.0/build/three.module.js';
import { VARIANTS } from './data/variants.js';

const PACK_CAPACITY = 12;

function loadPersistedCart() {
  try {
    const raw = localStorage.getItem('solis_cart_v1');
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const state = {
  activeStageIdx: 0,
  wheelProgress: 0,
  splashIdx: 3, // Start on Spiced Mango Chili ("Bursting with fresh mango.")
  packCounts: Object.fromEntries(VARIANTS.map((v) => [v.id, 0])),
  cart: loadPersistedCart(),
};

// Radial Bloom layout offsets relative to each can's current wheel center
const FRUIT_LAYOUT = [
  { cls: 'slot-bg-top',        txVw: -15, tyVh: -26, rot: -18, depth: 0.24, flip: false, fg: false },
  { cls: 'slot-bg-left',       txVw: -37, tyVh: 15,  rot: 16,  depth: 0.30, flip: true,  fg: false },
  { cls: 'slot-mid-left',      txVw: -25, tyVh: -12, rot: -14, depth: 0.65, flip: false, fg: false },
  { cls: 'slot-mid-top-right', txVw: 31,  tyVh: -24, rot: 22,  depth: 0.48, flip: true,  fg: false },
  { cls: 'slot-mid-right',     txVw: 26,  tyVh: 12,  rot: 15,  depth: 0.72, flip: true,  fg: false },
  { cls: 'slot-fg-left',       txVw: -42, tyVh: -4,  rot: 18,  depth: 1.20, flip: false, fg: true  },
  { cls: 'slot-fg-right',      txVw: 42,  tyVh: 20,  rot: -20, depth: 1.30, flip: true,  fg: true  },
];

const SPARKLE_LAYOUT = [
  { type: 'star',   sz: 44, txVw: 10,  tyVh: -28, depth: 0.35 },
  { type: 'star',   sz: 28, txVw: 19,  tyVh: -18, depth: 0.50 },
  { type: 'star',   sz: 36, txVw: -16, tyVh: -20, depth: 0.40 },
  { type: 'star',   sz: 24, txVw: -12, tyVh: 24,  depth: 0.45 },
  { type: 'star',   sz: 30, txVw: 44,  tyVh: -8,  depth: 0.30 },
  { type: 'bubble', sz: 26, txVw: -14, tyVh: 8,   depth: 0.35 },
  { type: 'bubble', sz: 18, txVw: -30, tyVh: -22, depth: 0.28 },
  { type: 'bubble', sz: 14, txVw: 22,  tyVh: -22, depth: 0.32 },
  { type: 'bubble', sz: 16, txVw: -15, tyVh: 22,  depth: 0.25 },
  { type: 'bubble', sz: 20, txVw: -38, tyVh: -4,  depth: 0.22 },
];

const loadedImgMap = new Map();

function preloadAllAssets() {
  const urls = [];
  VARIANTS.forEach((v) => {
    urls.push(v.canImage, v.canBackImage, v.propImage, v.propBlurImage);
  });

  const bar = document.getElementById('preloader-bar');
  let done = 0;

  const jobs = urls.map(
    (src) =>
      new Promise((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        img.src = src;
        const finish = () => {
          loadedImgMap.set(src, img);
          done++;
          if (bar) bar.style.width = `${Math.round((done / urls.length) * 100)}%`;
          resolve();
        };
        img.onload = () => {
          if (img.decode) img.decode().catch(() => {}).finally(finish);
          else finish();
        };
        img.onerror = finish;
      })
  );

  return Promise.race([
    Promise.all(jobs),
    new Promise((r) => setTimeout(r, 3000)),
  ]);
}

// ------------------------------------------------------------
// 1. REAL 3D THREE.JS UNIFIED CIRCULAR WHEEL SCENE
// ------------------------------------------------------------
function createStudioEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x1a1a22);

  const panelGeo = new THREE.PlaneGeometry(10, 22);
  const softMat = (hex, intensity) =>
    new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(intensity), side: THREE.DoubleSide });

  const leftStrip = new THREE.Mesh(panelGeo, softMat(0xffffff, 2.8));
  leftStrip.position.set(-9, 2, 5);
  leftStrip.lookAt(0, 0, 0);
  envScene.add(leftStrip);

  const rightStrip = new THREE.Mesh(panelGeo, softMat(0xffe8d6, 2.2));
  rightStrip.position.set(9, 1, 4);
  rightStrip.lookAt(0, 0, 0);
  envScene.add(rightStrip);

  const topSoftbox = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), softMat(0xffffff, 2.0));
  topSoftbox.position.set(0, 12, 2);
  topSoftbox.lookAt(0, 0, 0);
  envScene.add(topSoftbox);

  const rimBack = new THREE.Mesh(panelGeo, softMat(0xe0ecff, 1.8));
  rimBack.position.set(0, 2, -10);
  rimBack.lookAt(0, 0, 0);
  envScene.add(rimBack);

  const envTex = pmrem.fromScene(envScene, 0.04).texture;
  pmrem.dispose();
  return envTex;
}

function createCylindricalLabelTexture(frontSrc, backSrc, maxAniso) {
  const frontImg = loadedImgMap.get(frontSrc);
  const backImg = loadedImgMap.get(backSrc);

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#18181f';
  ctx.fillRect(0, 0, 1024, 1024);

  if (frontImg && frontImg.naturalWidth > 0) {
    const sy = Math.round(frontImg.naturalHeight * 0.09);
    const sh = Math.round(frontImg.naturalHeight * 0.84);
    ctx.drawImage(frontImg, 0, sy, frontImg.naturalWidth, sh, 0, 0, 512, 1024);
  }
  if (backImg && backImg.naturalWidth > 0) {
    const sy = Math.round(backImg.naturalHeight * 0.09);
    const sh = Math.round(backImg.naturalHeight * 0.84);
    ctx.drawImage(backImg, 0, sy, backImg.naturalWidth, sh, 512, 0, 512, 1024);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function buildAluminumCanGeometry() {
  const bodyGeo = new THREE.CylinderGeometry(0.62, 0.62, 2.58, 64, 1, true);

  const topPts = [
    new THREE.Vector2(0.62, 1.29),
    new THREE.Vector2(0.605, 1.38),
    new THREE.Vector2(0.555, 1.50),
    new THREE.Vector2(0.535, 1.57),
    new THREE.Vector2(0.560, 1.62),
    new THREE.Vector2(0.542, 1.66),
    new THREE.Vector2(0.510, 1.64),
    new THREE.Vector2(0.490, 1.57),
    new THREE.Vector2(0.0, 1.56),
  ];
  const topGeo = new THREE.LatheGeometry(topPts, 64);

  const botPts = [
    new THREE.Vector2(0.0, -1.55),
    new THREE.Vector2(0.46, -1.57),
    new THREE.Vector2(0.53, -1.60),
    new THREE.Vector2(0.56, -1.55),
    new THREE.Vector2(0.60, -1.42),
    new THREE.Vector2(0.62, -1.29),
  ];
  const botGeo = new THREE.LatheGeometry(botPts, 64);

  const tabGeo = new THREE.TorusGeometry(0.11, 0.022, 12, 24);
  tabGeo.rotateX(Math.PI * 0.5);

  return { bodyGeo, topGeo, botGeo, tabGeo };
}

function initThreeWheelEngine() {
  const canvas = document.getElementById('can-3d-canvas');
  if (!canvas) return null;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const envTex = createStudioEnvironment(renderer);
  const sharedGeos = buildAluminumCanGeometry();

  const aluminumMat = new THREE.MeshStandardMaterial({
    color: 0xdce2ea,
    metalness: 0.94,
    roughness: 0.19,
    envMap: envTex,
    envMapIntensity: 1.25,
  });

  const scene = new THREE.Scene();
  scene.environment = envTex;

  const keyLight = new THREE.DirectionalLight(0xffffff, 2.3);
  keyLight.position.set(4, 6, 8);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xfff1e6, 1.7);
  rimLight.position.set(-5, 3, -4);
  scene.add(rimLight);

  const fillLight = new THREE.AmbientLight(0xffffff, 0.65);
  scene.add(fillLight);

  const camera = new THREE.PerspectiveCamera(
    34,
    window.innerWidth / window.innerHeight,
    0.1,
    60
  );
  camera.position.set(0, 0, 9.0);

  window.addEventListener('resize', () => {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  });

  const canMeshes = VARIANTS.map((v) => {
    const canGroup = new THREE.Group();

    const labelTex = createCylindricalLabelTexture(v.canImage, v.canBackImage, maxAniso);
    const labelMat = new THREE.MeshStandardMaterial({
      map: labelTex,
      metalness: 0.28,
      roughness: 0.34,
      envMap: envTex,
      envMapIntensity: 0.75,
    });

    const bodyMesh = new THREE.Mesh(sharedGeos.bodyGeo, labelMat);
    bodyMesh.rotation.y = -Math.PI * 0.5;
    canGroup.add(bodyMesh);

    canGroup.add(new THREE.Mesh(sharedGeos.topGeo, aluminumMat));
    canGroup.add(new THREE.Mesh(sharedGeos.botGeo, aluminumMat));

    const tabMesh = new THREE.Mesh(sharedGeos.tabGeo, aluminumMat);
    tabMesh.position.set(0, 1.59, 0.08);
    tabMesh.scale.set(0.95, 1, 1.35);
    canGroup.add(tabMesh);

    scene.add(canGroup);
    return canGroup;
  });

  return { renderer, scene, camera, canMeshes };
}

// ------------------------------------------------------------
// 2. RENDER CIRCULAR WHEEL LAYERS (BACKDROPS, FRUITS, SPARKLES, DOTS)
// ------------------------------------------------------------
function buildSparkleHTML(s) {
  if (s.type === 'bubble') {
    return `<span class="bubble-ring wheel-deco-item" data-tx="${s.txVw}" data-ty="${s.tyVh}" data-depth="${s.depth}" style="--sz:${s.sz}px; left:50%; top:50%;"></span>`;
  }
  return `
    <svg class="sparkle wheel-deco-item" data-tx="${s.txVw}" data-ty="${s.tyVh}" data-depth="${s.depth}" style="--sz:${s.sz}px; left:50%; top:50%;" viewBox="0 0 64 64" fill="currentColor" aria-hidden="true">
      <path d="M32 0C34.5 20.5 43.5 29.5 64 32C43.5 34.5 34.5 43.5 32 64C29.5 43.5 20.5 34.5 0 32C20.5 29.5 29.5 20.5 32 0Z"/>
    </svg>
  `;
}

function buildFruitSlotHTML(cfg, v, idx) {
  const src = cfg.fg ? v.propBlurImage : v.propImage;
  const flipCss = cfg.flip && idx % 2 === 1 ? 'scaleX(-1)' : '';
  return `
    <div
      class="fruit-slot ${cfg.cls}"
      data-tx="${cfg.txVw}"
      data-ty="${cfg.tyVh}"
      data-rot="${cfg.rot}"
      data-depth="${cfg.depth}"
    >
      <img
        src="${src}"
        alt=""
        class="fruit-prop"
        data-depth="${cfg.depth}"
        style="${flipCss ? `transform:${flipCss};` : ''}"
      />
    </div>
  `;
}

function renderWheelLayers() {
  const bgStack = document.getElementById('wheel-bg-stack');
  const layersBg = document.getElementById('wheel-layers-bg');
  const layersFg = document.getElementById('wheel-layers-fg');
  const pillDots = document.getElementById('pill-dots');

  if (!bgStack || !layersBg || !layersFg || !pillDots) return;

  bgStack.innerHTML = '';
  layersBg.innerHTML = '';
  layersFg.innerHTML = '';
  pillDots.innerHTML = '';

  const bgLayers = [];
  const flavorGroups = [];

  VARIANTS.forEach((v, idx) => {
    // Backdrop layer
    const bg = document.createElement('div');
    bg.className = 'wheel-bg-layer';
    bg.style.setProperty('--bg-center', v.bgCenter);
    bg.style.setProperty('--bg-edge', v.bgEdge);
    bg.style.opacity = idx === 0 ? '1' : '0';
    bgStack.appendChild(bg);
    bgLayers.push(bg);

    // Behind-can fruits + sparkles group
    const bgGroup = document.createElement('div');
    bgGroup.className = 'wheel-flavor-group';
    bgGroup.innerHTML =
      SPARKLE_LAYOUT.map(buildSparkleHTML).join('') +
      FRUIT_LAYOUT.filter((c) => !c.fg).map((c) => buildFruitSlotHTML(c, v, idx)).join('');
    layersBg.appendChild(bgGroup);

    // In-front-of-can DoF fruits group
    const fgGroup = document.createElement('div');
    fgGroup.className = 'wheel-flavor-group';
    fgGroup.innerHTML = FRUIT_LAYOUT.filter((c) => c.fg)
      .map((c) => buildFruitSlotHTML(c, v, idx))
      .join('');
    layersFg.appendChild(fgGroup);

    const fruitNodes = [
      ...Array.from(bgGroup.querySelectorAll('.fruit-slot')),
      ...Array.from(fgGroup.querySelectorAll('.fruit-slot')),
    ].map((el) => ({
      el,
      img: el.querySelector('.fruit-prop'),
      txVw: Number(el.dataset.tx),
      tyVh: Number(el.dataset.ty),
      rot: Number(el.dataset.rot),
      depth: Number(el.dataset.depth),
    }));

    const decoNodes = Array.from(bgGroup.querySelectorAll('.wheel-deco-item')).map((el) => ({
      el,
      txVw: Number(el.dataset.tx),
      tyVh: Number(el.dataset.ty),
      depth: Number(el.dataset.depth),
    }));

    flavorGroups.push({ bgGroup, fgGroup, fruitNodes, decoNodes });

    // Top pill dot
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = `pill-dot${idx === 0 ? ' is-active' : ''}`;
    dot.title = v.name;
    dot.setAttribute('aria-label', `Jump to ${v.name}`);
    dot.addEventListener('click', () => scrollToWheelFlavor(idx));
    pillDots.appendChild(dot);
  });

  return { bgLayers, flavorGroups };
}

function updateHUDForFlavor(idx, animateText = true) {
  if (idx === state.activeStageIdx && animateText) return;
  state.activeStageIdx = idx;
  const v = VARIANTS[idx];

  const catEl = document.getElementById('hud-category');
  const idxEl = document.getElementById('wheel-index');
  const titleEl = document.getElementById('wheel-title');
  const statEl = document.getElementById('wheel-stat');
  const addBtn = document.getElementById('wheel-add-btn');
  const prevBtn = document.getElementById('prev-flavor-btn');
  const nextLabel = document.getElementById('next-flavor-label');

  if (catEl) catEl.textContent = v.eyebrow;
  if (idxEl) idxEl.textContent = `${v.code} / 0${VARIANTS.length}`;
  if (titleEl) titleEl.innerHTML = `${v.titleLine1}<br />${v.titleLine2}`;
  if (statEl) statEl.textContent = v.statLine;
  if (addBtn) addBtn.textContent = `+ Add Tin ($${v.price.toFixed(2)})`;
  if (prevBtn) prevBtn.classList.toggle('is-disabled', idx === 0);
  if (nextLabel) nextLabel.textContent = idx < VARIANTS.length - 1 ? 'Next flavor' : 'All 6 cans';

  document.querySelectorAll('.pill-dot').forEach((dot, i) => {
    dot.classList.toggle('is-active', i === idx);
  });

  if (animateText && window.gsap) {
    window.gsap.fromTo(
      '#wheel-info > *',
      { y: 14, opacity: 0.25 },
      { y: 0, opacity: 1, stagger: 0.035, duration: 0.35, ease: 'power3.out', overwrite: true }
    );
  }
}

let wheelScrollTrigger = null;

function scrollToWheelFlavor(idx) {
  if (idx >= VARIANTS.length) {
    document.getElementById('lineup-scroll')?.scrollIntoView({ behavior: 'smooth' });
    return;
  }
  const clamped = Math.max(0, Math.min(VARIANTS.length - 1, idx));
  if (!wheelScrollTrigger) return;
  const targetY =
    wheelScrollTrigger.start +
    (wheelScrollTrigger.end - wheelScrollTrigger.start) * (clamped / (VARIANTS.length - 1));
  window.scrollTo({ top: targetY, behavior: 'smooth' });
}

// ------------------------------------------------------------
// 3. 120FPS LINEUP ORBIT & POUR IMAGE-SCROLL STAGE
// ------------------------------------------------------------
function renderLineupCans() {
  const container = document.getElementById('lineup-cans-stage');
  if (!container) return;
  container.innerHTML = '';

  VARIANTS.forEach((v, idx) => {
    const wrap = document.createElement('div');
    wrap.className = 'lineup-can-item';
    wrap.dataset.idx = String(idx);
    wrap.dataset.variantId = v.id;
    wrap.setAttribute('role', 'link');
    wrap.setAttribute('tabindex', '0');
    wrap.setAttribute('aria-label', `Inspect ${v.name} details`);
    wrap.style.setProperty('--can-accent', v.accent);
    wrap.innerHTML = `
      <div class="can-3d-spinner" style="width:100%;">
        <img src="${v.canImage}" alt="${v.name}" class="can-face can-face-front" />
        <img src="${v.canBackImage}" alt="${v.name} Back" class="can-face can-face-back" />
      </div>
      <span class="lineup-can-cta">${v.shortName} ↗</span>
    `;

    const spinner = wrap.querySelector('.can-3d-spinner');
    const openDetailPage = () => {
      const targetUrl = `./can.html?id=${encodeURIComponent(v.id)}`;
      if (window.gsap) {
        window.gsap.to(spinner, {
          y: -26,
          scale: 1.14,
          rotationY: 220,
          duration: 0.58,
          ease: 'power3.inOut',
          onComplete: () => {
            window.location.href = targetUrl;
          },
        });
      } else {
        window.location.href = targetUrl;
      }
    };

    wrap.addEventListener('pointerenter', () => {
      if (window.gsap) {
        window.gsap.to(spinner, { y: -14, scale: 1.07, rotationY: 16, duration: 0.55, ease: 'power3.out' });
      }
    });
    wrap.addEventListener('pointerleave', () => {
      if (window.gsap) {
        window.gsap.to(spinner, { y: 0, scale: 1, rotationY: 0, duration: 0.62, ease: 'power3.out' });
      }
    });
    wrap.addEventListener('click', openDetailPage);
    wrap.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openDetailPage();
      }
    });

    container.appendChild(wrap);
  });
}

// ------------------------------------------------------------
// 4. 120FPS CIRCULAR WHEEL + BEHIND-CAN BURST CHOREOGRAPHY
// ------------------------------------------------------------
function init120FpsWheelGSAP(threeEngine, wheelDOM) {
  if (!window.gsap || !window.ScrollTrigger) return null;
  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;

  gsap.registerPlugin(ScrollTrigger);
  gsap.config({ force3D: true });
  gsap.ticker.lagSmoothing(0);

  const { bgLayers, flavorGroups } = wheelDOM;
  const wheelEl = document.getElementById('wheel-showcase');

  // Pre-create quickSetters for every fruit node & deco node so 120fps ticker does zero allocations
  const groupSetters = flavorGroups.map((grp) => ({
    bgGroup: grp.bgGroup,
    fgGroup: grp.fgGroup,
    fruits: grp.fruitNodes.map((n) => ({
      ...n,
      setX: gsap.quickSetter(n.el, 'x', 'px'),
      setY: gsap.quickSetter(n.el, 'y', 'px'),
      setScale: gsap.quickSetter(n.el, 'scale'),
      setRot: gsap.quickSetter(n.el, 'rotation', 'deg'),
      setOp: gsap.quickSetter(n.el, 'opacity'),
      mouseX: gsap.quickSetter(n.img, 'x', 'px'),
      mouseY: gsap.quickSetter(n.img, 'y', 'px'),
    })),
    decos: grp.decoNodes.map((n) => ({
      ...n,
      setX: gsap.quickSetter(n.el, 'x', 'px'),
      setY: gsap.quickSetter(n.el, 'y', 'px'),
      setScale: gsap.quickSetter(n.el, 'scale'),
      setOp: gsap.quickSetter(n.el, 'opacity'),
    })),
  }));

  // Zero-layout-thrash centering once at startup
  gsap.set('.fruit-slot, .wheel-deco-item', { xPercent: -50, yPercent: -50 });

  // Opening burst factor for Flavor 01 (0 -> 1 on load)
  const introState = { burst: 0, spinOffset: -Math.PI * 2 };

  // Pinned Circular Wheel ScrollTrigger across all 6 flavors (slow cinematic 120fps scrub)
  const wheelObj = { progress: 0, smoothProgress: 0 };
  wheelScrollTrigger = ScrollTrigger.create({
    trigger: '#wheel-showcase',
    start: 'top top',
    end: () => `+=${Math.round(window.innerHeight * (VARIANTS.length - 1) * 1.4)}`,
    pin: true,
    scrub: 1.5,
    onUpdate: (self) => {
      wheelObj.progress = self.progress * (VARIANTS.length - 1);
      state.wheelProgress = wheelObj.progress;

      const nearest = Math.min(
        VARIANTS.length - 1,
        Math.max(0, Math.round(wheelObj.progress))
      );
      if (nearest !== state.activeStageIdx) {
        updateHUDForFlavor(nearest, true);
      }
    },
  });

  // Mouse parallax tracking
  let targetMouseX = 0;
  let targetMouseY = 0;
  let curMouseX = 0;
  let curMouseY = 0;

  window.addEventListener(
    'pointermove',
    (e) => {
      targetMouseX = (e.clientX / window.innerWidth - 0.5) * 2;
      targetMouseY = (e.clientY / window.innerHeight - 0.5) * 2;
    },
    { passive: true }
  );

  // Reusable projection vector for exact can screen position -> fruit origin behind can!
  const projVec = new THREE.Vector3();

  // Single 120fps frame ticker updating circular wheel cans, background crossfade, and radial behind-can fruits
  gsap.ticker.add(() => {
    const dt = Math.min(0.05, gsap.ticker.deltaRatio() / 120);
    const smoothLerp = 1 - Math.exp(-5.5 * dt);
    const mouseLerp = 1 - Math.exp(-4.2 * dt);

    curMouseX += (targetMouseX - curMouseX) * mouseLerp;
    curMouseY += (targetMouseY - curMouseY) * mouseLerp;
    wheelObj.smoothProgress += (state.wheelProgress - wheelObj.smoothProgress) * smoothLerp;

    const p = wheelObj.smoothProgress;
    const winW = window.innerWidth;
    const winH = window.innerHeight;

    // Crossfade vibrant background layers cleanly
    const i0 = Math.min(VARIANTS.length - 1, Math.floor(p));
    const i1 = Math.min(VARIANTS.length - 1, i0 + 1);
    const frac = p - i0;
    for (let i = 0; i < bgLayers.length; i++) {
      if (i === i0) bgLayers[i].style.opacity = i0 === i1 ? '1' : String(1 - frac);
      else if (i === i1) bgLayers[i].style.opacity = String(frac);
      else bgLayers[i].style.opacity = '0';
    }

    // Wheel stays visible across ALL 6 pinned flavors + unpin exit (zero premature cutoff!)
    const wheelVisible = !wheelScrollTrigger || window.scrollY <= wheelScrollTrigger.end + winH;
    const wheelRadius = 6.3;
    const anglePerStep = 0.96; // ~55 deg per flavor along the bottom circular arc

    for (let i = 0; i < VARIANTS.length; i++) {
      const v = VARIANTS[i];
      const delta = i - p; // +1 = next flavor (bottom-right), 0 = center, -1 = previous flavor (bottom-left)
      const absDelta = Math.abs(delta);
      const visibleOnWheel = wheelVisible && absDelta < 1.25;

      // 1) Position & spin 3D cylindrical aluminum can along the circular arc
      if (threeEngine) {
        const canGroup = threeEngine.canMeshes[i];
        canGroup.visible = visibleOnWheel;
        if (visibleOnWheel) {
          const arcAngle = delta * anglePerStep;
          const wx = Math.sin(arcAngle) * wheelRadius;
          const wy = (Math.cos(arcAngle) - 1) * wheelRadius * 0.85;
          const wz = -absDelta * 1.15;

          const baseTiltRad = THREE.MathUtils.degToRad(-v.baseTilt);
          const extraIntroSpin = i === 0 ? introState.spinOffset : 0;

          canGroup.position.set(
            wx + (absDelta < 0.5 ? curMouseX * 0.14 * (1 - absDelta * 2) : 0),
            wy,
            wz
          );
          // Circular wheel tangent tilt + 360° self-spin around vertical axis!
          canGroup.rotation.z = baseTiltRad - arcAngle * 0.56;
          canGroup.rotation.y = delta * Math.PI * 2 + extraIntroSpin + curMouseX * 0.16 * Math.max(0, 1 - absDelta * 2);
          canGroup.rotation.x = curMouseY * 0.1 * Math.max(0, 1 - absDelta * 2);
          const sc = Math.max(0.45, 1.0 - absDelta * 0.36);
          canGroup.scale.setScalar(sc);
        }
      }

      // 2) Project this can's current circular-arc center to screen pixels so fruits burst OUT FROM BEHIND IT!
      const gs = groupSetters[i];
      if (!visibleOnWheel || absDelta >= 0.92) {
        gs.bgGroup.style.opacity = '0';
        gs.fgGroup.style.opacity = '0';
        continue;
      }

      gs.bgGroup.style.opacity = '1';
      gs.fgGroup.style.opacity = '1';

      let canScreenOffsetX = 0;
      let canScreenOffsetY = 0;
      if (threeEngine) {
        projVec.copy(threeEngine.canMeshes[i].position);
        projVec.project(threeEngine.camera);
        canScreenOffsetX = projVec.x * (winW * 0.5);
        canScreenOffsetY = -projVec.y * (winH * 0.5);
      }

      // Bloom factor: 1 at center (delta=0), eases down to 0 behind the moving can as |delta| -> 0.85
      let bloom = Math.max(0, 1 - absDelta / 0.85);
      bloom = 1 - Math.pow(1 - bloom, 2.2);
      if (i === 0) bloom *= introState.burst;

      for (let f = 0; f < gs.fruits.length; f++) {
        const fn = gs.fruits[f];
        const targetX = (fn.txVw / 100) * winW;
        const targetY = (fn.tyVh / 100) * winH;

        fn.setX(canScreenOffsetX + targetX * bloom);
        fn.setY(canScreenOffsetY + targetY * bloom);
        fn.setScale(0.14 + 0.86 * bloom);
        fn.setRot(fn.rot * bloom + delta * -28);
        fn.setOp(bloom);

        fn.mouseX(curMouseX * -28 * fn.depth * bloom);
        fn.mouseY(curMouseY * -22 * fn.depth * bloom);
      }

      for (let d = 0; d < gs.decos.length; d++) {
        const dn = gs.decos[d];
        const targetX = (dn.txVw / 100) * winW;
        const targetY = (dn.tyVh / 100) * winH;

        dn.setX(canScreenOffsetX + targetX * bloom);
        dn.setY(canScreenOffsetY + targetY * bloom);
        dn.setScale(0.1 + 0.9 * bloom);
        dn.setOp(bloom);
      }
    }

    if (threeEngine && wheelVisible) {
      threeEngine.renderer.render(threeEngine.scene, threeEngine.camera);
    }
  });

  // SECTION 7: 120fps Lineup Fan-Out (leisurely staggered glide)
  const lineupCans = Array.from(document.querySelectorAll('.lineup-can-item'));
  const lineupTl = gsap.timeline({
    scrollTrigger: {
      trigger: '#lineup-scroll',
      start: 'top top',
      end: '+=170%',
      pin: true,
      scrub: 1.45,
    },
  });

  lineupCans.forEach((can, i) => {
    const norm = (i - 2.5) / 2.5;
    const dist = Math.abs(norm);
    lineupTl.fromTo(
      can,
      {
        x: 0,
        y: 110 + dist * 50,
        scale: 0.55,
        rotationY: -32,
        rotation: -24,
        opacity: 0,
      },
      {
        x: `${norm * 36}vw`,
        y: dist * 34,
        scale: 1.05 - dist * 0.18,
        rotationY: 0,
        rotation: norm * 11,
        opacity: 1,
        ease: 'power2.out',
        duration: 1.4,
      },
      i * 0.08
    );
  });

  // SECTION 8: 120fps 3D Liquid Crown Splash & Can Plunge
  initSplashSection(gsap, ScrollTrigger);

  // Return opening entrance timeline for Flavor 01
  const stage0Entrance = gsap.timeline({ paused: true });
  stage0Entrance.to(
    introState,
    { burst: 1, spinOffset: 0, duration: 1.85, ease: 'power3.out' },
    0
  );
  return stage0Entrance;
}

// ------------------------------------------------------------
// 4B. 120FPS THREE.JS 3D LIQUID CROWN SPLASH + CAN PLUNGE
// ------------------------------------------------------------
function buildDropletGeometry() {
  const geo = new THREE.SphereGeometry(0.072, 20, 16);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const normY = y / 0.072; // -1..1
    const taper = normY < 0 ? 1.0 - 0.34 * (-normY) : 1.0 + 0.06 * (1 - normY);
    pos.setXYZ(i, x * taper, y * 1.28, z * taper);
  }
  geo.computeVertexNormals();
  return geo;
}

function createLiquidStudioEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  // Deep neutral studio void so rich Cherry/Mango/Berry/Blueberry hues never turn orange or pastel
  envScene.background = new THREE.Color(0x0d0d12);

  const softMat = (hex, intensity) =>
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(hex).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });

  // Narrow curved overhead-back specular ribbon (sleek studio rim along curved crown lips)
  const overheadRibbon = new THREE.Mesh(new THREE.PlaneGeometry(18, 3.2), softMat(0xffffff, 2.2));
  overheadRibbon.position.set(0, 11, -3);
  overheadRibbon.lookAt(0, 0, 0);
  envScene.add(overheadRibbon);

  // Thin tall left & right edge kickers (sharp grazing wet highlights without flooding flat surfaces)
  const leftStrip = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 20), softMat(0xffffff, 2.4));
  leftStrip.position.set(-11, 3.5, 4);
  leftStrip.lookAt(0, 0, 0);
  envScene.add(leftStrip);

  const rightStrip = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 20), softMat(0xf4f4f8, 1.9));
  rightStrip.position.set(11, 2.5, 3);
  rightStrip.lookAt(0, 0, 0);
  envScene.add(rightStrip);

  // Soft overhead-front key fill card
  const keyFill = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), softMat(0xffffff, 1.35));
  keyFill.position.set(4, 9, 8);
  keyFill.lookAt(0, 0, 0);
  envScene.add(keyFill);

  const envTex = pmrem.fromScene(envScene, 0.04).texture;
  pmrem.dispose();
  return envTex;
}

function createSplashTextures(maxAniso) {
  const size = 512;
  const PI2 = Math.PI * 2;

  // 1. Silky vertical liquid flow normalMap (zero artificial horizontal zigzags)
  const heightGrid = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const sheetFade = Math.sin(Math.min(1, v / 0.72) * Math.PI);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Smooth longitudinal liquid flow channels stretched vertically into fingers
      const flow =
        Math.sin(PI2 * 15 * u + 0.55 * Math.sin(PI2 * v)) * 0.48 +
        Math.sin(PI2 * 30 * u - 0.35 * Math.cos(PI2 * 2 * v)) * 0.18 +
        Math.cos(PI2 * 7 * u + 0.4 * Math.sin(PI2 * 3 * u)) * 0.22;
      heightGrid[y * size + x] = flow * (0.25 + 0.75 * Math.max(0, sheetFade));
    }
  }

  const normalData = new Uint8Array(size * size * 4);
  const strength = 1.05; // Gentle organic undulation, silky photography gloss
  for (let y = 0; y < size; y++) {
    const ym1 = Math.max(0, y - 1);
    const yp1 = Math.min(size - 1, y + 1);
    for (let x = 0; x < size; x++) {
      const xm1 = (x - 1 + size) % size;
      const xp1 = (x + 1) % size;
      const dX = (heightGrid[y * size + xp1] - heightGrid[y * size + xm1]) * strength;
      const dY = (heightGrid[yp1 * size + x] - heightGrid[ym1 * size + x]) * strength;
      const nx = -dX;
      const ny = -dY;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      const idx = (y * size + x) * 4;
      normalData[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      normalData[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      normalData[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      normalData[idx + 3] = 255;
    }
  }
  const crownNormalMap = new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat);
  crownNormalMap.wrapS = THREE.RepeatWrapping;
  crownNormalMap.wrapT = THREE.ClampToEdgeWrapping;
  crownNormalMap.anisotropy = Math.min(8, maxAniso);
  crownNormalMap.needsUpdate = true;

  // 2. Neutral depth-shading liquid albedo map (pure grayscale so flavor colors stay true)
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, size, 0, 0);
  grad.addColorStop(0.0, '#6e6e6e');
  grad.addColorStop(0.22, '#a8a8a8');
  grad.addColorStop(0.55, '#ededed');
  grad.addColorStop(0.70, '#ffffff');
  grad.addColorStop(0.86, '#bcbcbc');
  grad.addColorStop(1.0, '#626262');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Ultra-subtle stretched fluid sheen variations
  for (let i = 0; i < 90; i++) {
    const sx = (i * 79) % size;
    const sw = 2.0 + (i % 5) * 1.5;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.05)';
    ctx.fillRect(sx, size * 0.14, sw, size * 0.68);
  }

  const crownMap = new THREE.CanvasTexture(albedoCanvas);
  crownMap.colorSpace = THREE.SRGBColorSpace;
  crownMap.wrapS = THREE.RepeatWrapping;
  crownMap.wrapT = THREE.ClampToEdgeWrapping;
  crownMap.anisotropy = Math.min(8, maxAniso);
  crownMap.needsUpdate = true;

  // 3. Smooth wet roughness map (uniform glossy sheen 0.05..0.11)
  const roughData = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const h = heightGrid[y * size + x];
      const val = Math.max(18, Math.min(72, Math.round(30 + Math.abs(h) * 20)));
      const idx = (y * size + x) * 4;
      roughData[idx] = val;
      roughData[idx + 1] = val;
      roughData[idx + 2] = val;
      roughData[idx + 3] = 255;
    }
  }
  const crownRoughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  crownRoughnessMap.wrapS = THREE.RepeatWrapping;
  crownRoughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  crownRoughnessMap.needsUpdate = true;

  // 4. Subtle concentric ripple normalMap & smooth fade alphaMap for base liquid sea
  const poolNormalData = new Uint8Array(size * size * 4);
  const poolAlphaData = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const dy = (y / (size - 1)) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const dx = (x / (size - 1)) * 2 - 1;
      const r = Math.hypot(dx, dy);
      const theta = Math.atan2(dy, dx);
      const wavePhase = r * 30.0 + 0.5 * Math.sin(theta * 4.0);
      const decay = Math.exp(-r * 3.4) * (1.0 - Math.min(1, r));
      const dWave = Math.cos(wavePhase) * 0.24 * decay;
      const rx = r > 1e-4 ? (dx / r) * dWave : 0;
      const ry = r > 1e-4 ? (dy / r) * dWave : 0;
      const len = Math.hypot(-rx, -ry, 1.0);

      const idx = (y * size + x) * 4;
      poolNormalData[idx] = Math.round(((-rx / len) * 0.5 + 0.5) * 255);
      poolNormalData[idx + 1] = Math.round(((-ry / len) * 0.5 + 0.5) * 255);
      poolNormalData[idx + 2] = Math.round(((1.0 / len) * 0.5 + 0.5) * 255);
      poolNormalData[idx + 3] = 255;

      const edgeFade = Math.max(0, Math.pow(1 - Math.min(1, r / 0.85), 2.2));
      const aVal = Math.round(edgeFade * 255);
      poolAlphaData[idx] = aVal;
      poolAlphaData[idx + 1] = aVal;
      poolAlphaData[idx + 2] = aVal;
      poolAlphaData[idx + 3] = 255;
    }
  }
  const poolNormalMap = new THREE.DataTexture(poolNormalData, size, size, THREE.RGBAFormat);
  poolNormalMap.anisotropy = Math.min(8, maxAniso);
  poolNormalMap.needsUpdate = true;

  const poolAlphaMap = new THREE.DataTexture(poolAlphaData, size, size, THREE.RGBAFormat);
  poolAlphaMap.needsUpdate = true;

  return { crownNormalMap, crownMap, crownRoughnessMap, poolNormalMap, poolAlphaMap };
}

function buildLiquidCrownGeometry() {
  const uSegs = 192;
  const vSegs = 56; // Continuous C2 profile: flat skirt -> hyperbolic waist -> U-scallop fingers -> inner vortex
  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];
  const crownTips = [];

  // 15 organic slender Gaussian liquid fingers (wide smooth U-troughs between fingers, zero sawtooth)
  const fingers = Array.from({ length: 15 }, (_, k) => ({
    angle: (k / 15) * Math.PI * 2 + 0.10 * Math.sin(k * 2.3 + 0.5),
    amp: 0.62 + 0.34 * Math.sin(k * 1.7 + 1.1) + 0.14 * Math.cos(k * 3.1),
    width: 0.135 + 0.025 * Math.cos(k * 2.9),
  }));

  const getFinger = (theta) => {
    let sum = 0;
    for (let i = 0; i < fingers.length; i++) {
      const f = fingers[i];
      const d = Math.atan2(Math.sin(theta - f.angle), Math.cos(theta - f.angle));
      if (Math.abs(d) < f.width * 3.2) {
        sum += f.amp * Math.exp(-(d * d) / (f.width * f.width));
      }
    }
    return sum;
  };

  for (let iv = 0; iv <= vSegs; iv++) {
    const t = iv / vSegs; // 0..1
    for (let iu = 0; iu <= uSegs; iu++) {
      const uFrac = iu / uSegs;
      const u = uFrac * Math.PI * 2;
      const f = getFinger(u);
      const asym = 0.16 * Math.sin(2 * u + 0.6) + 0.08 * Math.cos(3 * u - 0.5);

      let r = 1.0;
      let y = 0.0;
      let depthTone = 1.0;

      if (t <= 0.18) {
        // C2 continuous flaring skirt dipping cleanly under the rippled pool sheet (zero seam)
        const p = t / 0.18;
        r = 4.85 - 3.17 * Math.sin(p * Math.PI * 0.5);
        y = -2.26 + 0.64 * (1 - Math.cos(p * Math.PI * 0.5));
        depthTone = 0.44 + 0.16 * p;
      } else if (t <= 0.64) {
        // Smooth concave goblet sheet rising into slender curled liquid fingers
        const p = (t - 0.18) / 0.46;
        const rimWaveY = Math.pow(p, 2.25) * (0.88 * f + asym);
        r = 1.68 + 2.08 * Math.pow(p, 1.85) + Math.pow(p, 2.4) * (0.42 * f);
        y = -1.62 + 2.34 * Math.sin(p * Math.PI * 0.5) + rimWaveY;
        depthTone = 0.60 + 0.44 * Math.pow(p, 1.3) + 0.10 * f * p;
      } else if (t <= 0.74) {
        // Thick glossy surface-tension rolled rim
        const p = (t - 0.64) / 0.10;
        const ang = p * Math.PI;
        const rimR = 3.76 + 0.42 * f;
        const rimY = 0.72 + 0.88 * f + asym;
        const lipThickness = 0.115 + 0.025 * f;
        r = rimR - lipThickness * (1 - Math.cos(ang));
        y = rimY + lipThickness * Math.sin(ang);
        depthTone = 1.06 + 0.06 * Math.sin(ang);
      } else {
        // Deep concave vortex bowl descending in shadow around submerged can
        const p = (t - 0.74) / 0.26;
        const lipThickness = 0.115 + 0.025 * f;
        const rimR = 3.76 + 0.42 * f - 2.0 * lipThickness;
        const rimY = 0.72 + 0.88 * f + asym;
        const innerSwirl = 0.05 * Math.sin(5 * u + p * 3.5) * p;
        r = rimR * Math.pow(1 - p, 0.88) + 0.45 * p + innerSwirl;
        y = rimY * Math.pow(1 - p, 1.15) - 1.35 * Math.pow(p, 0.75);
        depthTone = 1.02 * (1 - p * 0.62);
      }

      positions.push(Math.cos(u) * r, y, Math.sin(u) * r);
      uvs.push(uFrac * 2.0, t);
      const lum = Math.min(1.06, Math.max(0.32, depthTone));
      colors.push(lum, lum, lum);
    }
  }

  const rowStride = uSegs + 1;
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * rowStride + iu;
      const b = a + 1;
      const c = a + rowStride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  // Nestle organic liquid droplets at each finger peak tip
  fingers.forEach((fInfo) => {
    const theta = fInfo.angle;
    const f = getFinger(theta);
    const asym = 0.16 * Math.sin(2 * theta + 0.6) + 0.08 * Math.cos(3 * theta - 0.5);
    const r = 3.76 + 0.42 * f - 0.05;
    const y = 0.72 + 0.88 * f + asym + 0.10;
    crownTips.push({ x: Math.cos(theta) * r, y, z: Math.sin(theta) * r, theta, strength: f });
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return { geo, crownTips };
}

function initSplashSection(gsap, ScrollTrigger) {
  const canvas = document.getElementById('splash-3d-canvas');
  const pillBar = document.getElementById('splash-pill-bar');
  const bgEl = document.getElementById('splash-bg');
  const headlineEl = document.getElementById('splash-headline');
  const subEl = document.getElementById('splash-sub');
  if (!canvas || !pillBar) return;

  // Render bottom pill selector for all 6 flavors
  pillBar.innerHTML = '';
  VARIANTS.forEach((v, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `splash-pill-btn${idx === state.splashIdx ? ' is-active' : ''}`;
    btn.textContent = v.name;
    btn.addEventListener('click', () => selectSplashFlavor(idx));
    pillBar.appendChild(btn);
  });

  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const liquidEnvTex = createLiquidStudioEnvironment(renderer);
  const canEnvTex = createStudioEnvironment(renderer);
  const textures = createSplashTextures(maxAniso);

  const scene = new THREE.Scene();
  scene.environment = liquidEnvTex;

  // Heroic low-angle studio lens looking across the rim into the swirling bowl
  const camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 0.1, 60);
  camera.position.set(0, 0.58, 11.4);
  camera.lookAt(0, -0.38, 0);

  window.addEventListener('resize', () => {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  });

  // Calibrated photography lighting (preserves deep saturated flavor colors without whitewashing)
  const activeV = VARIANTS[state.splashIdx];
  const hemiLight = new THREE.HemisphereLight(0xfffaf5, new THREE.Color(activeV.splashBgEdge), 0.58);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
  keyLight.position.set(5, 7.5, 5.5);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xffffff, 1.65);
  rimLight.position.set(-5.5, 5.0, -6.5);
  scene.add(rimLight);

  // Silky saturated physical liquid material
  const liquidMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(activeV.liquidColor),
    map: textures.crownMap,
    normalMap: textures.crownNormalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughnessMap: textures.crownRoughnessMap,
    roughness: 0.14,
    metalness: 0.0,
    ior: 1.35,
    specularIntensity: 0.78,
    clearcoat: 0.92,
    clearcoatRoughness: 0.06,
    vertexColors: true,
    envMap: liquidEnvTex,
    envMapIntensity: 0.58,
    side: THREE.DoubleSide,
  });

  // Seamless dark-matched liquid floor skirt (zero white glare halo)
  const poolMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(activeV.splashBgEdge).lerp(new THREE.Color(activeV.liquidColor), 0.35),
    normalMap: textures.poolNormalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    alphaMap: textures.poolAlphaMap,
    transparent: true,
    opacity: 0.92,
    roughness: 0.24,
    metalness: 0.0,
    clearcoat: 0.42,
    clearcoatRoughness: 0.18,
    envMap: liquidEnvTex,
    envMapIntensity: 0.25,
  });

  // Rich flavor-matched droplet material (glossy, never pastel pink/white)
  const dropMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(activeV.liquidColor),
    roughness: 0.08,
    metalness: 0.0,
    ior: 1.35,
    specularIntensity: 0.85,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMap: liquidEnvTex,
    envMapIntensity: 0.65,
  });

  // Build 3D Crown Splash Group
  const splashGroup = new THREE.Group();
  const { geo: crownGeo, crownTips } = buildLiquidCrownGeometry();
  const crownMesh = new THREE.Mesh(crownGeo, liquidMat);
  splashGroup.add(crownMesh);

  // Subtle seamless sea skirt beneath flared column (covers skirt rim smoothly)
  const poolGeo = new THREE.PlaneGeometry(14, 14, 1, 1);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMesh = new THREE.Mesh(poolGeo, poolMat);
  poolMesh.position.y = -2.245;
  splashGroup.add(poolMesh);

  // Churned base collar ring where the can breaks the liquid pool
  const collarGeo = new THREE.TorusGeometry(0.88, 0.13, 18, 48);
  collarGeo.rotateX(Math.PI / 2);
  const collarMesh = new THREE.Mesh(collarGeo, dropMat);
  collarMesh.position.y = -1.12;
  splashGroup.add(collarMesh);

  // Small natural teardrop beads nestled cleanly onto the rounded finger tips
  const dropGeo = buildDropletGeometry();
  crownTips.forEach((pt, idx) => {
    const bead = new THREE.Mesh(dropGeo, dropMat);
    bead.position.set(pt.x, pt.y, pt.z);
    const sz = 0.72 + 0.32 * pt.strength + (idx % 2) * 0.1;
    bead.scale.set(sz * 0.85, sz * 1.1, sz * 0.85);
    bead.rotation.order = 'YXZ';
    bead.rotation.y = -pt.theta + Math.PI * 0.5;
    bead.rotation.x = 0.32;
    splashGroup.add(bead);
  });

  // 28 varied fine spray & flying liquid droplets arcing organically above rim
  const airDroplets = [];
  for (let i = 0; i < 28; i++) {
    const theta = (i / 28) * Math.PI * 2 + 0.35 * Math.sin(i * 2.1);
    const drop = new THREE.Mesh(dropGeo, dropMat);
    const isFineMist = i % 2 === 0;
    const sz = isFineMist ? 0.28 + (i % 4) * 0.11 : 0.45 + (i % 4) * 0.18;
    drop.scale.set(sz, sz * (isFineMist ? 1.0 : 1.25), sz);
    const baseR = 3.55 + (i % 5) * 0.48 + 0.25 * Math.cos(i * 1.7);
    const baseY = 1.05 + (i % 5) * 0.36 + 0.2 * Math.sin(i * 2.3);
    drop.userData = { theta, baseR, baseY };
    drop.rotation.order = 'YXZ';
    drop.rotation.y = -theta + Math.PI * 0.5;
    drop.rotation.x = 0.44;
    splashGroup.add(drop);
    airDroplets.push(drop);
  }

  scene.add(splashGroup);

  // Build 6 3D wet-sheen SOLIS Aluminum Cans (swap visibility cleanly on flavor change)
  const sharedGeos = buildAluminumCanGeometry();
  const aluminumMat = new THREE.MeshStandardMaterial({
    color: 0xe6ebf2,
    metalness: 0.94,
    roughness: 0.15,
    envMap: canEnvTex,
    envMapIntensity: 1.4,
  });

  const canAnchor = new THREE.Group();
  const splashCans = VARIANTS.map((v, idx) => {
    const g = new THREE.Group();
    const labelTex = createCylindricalLabelTexture(v.canImage, v.canBackImage, maxAniso);
    const labelMat = new THREE.MeshPhysicalMaterial({
      map: labelTex,
      metalness: 0.28,
      roughness: 0.22,
      clearcoat: 0.85,
      clearcoatRoughness: 0.08,
      envMap: canEnvTex,
      envMapIntensity: 0.95,
    });
    const body = new THREE.Mesh(sharedGeos.bodyGeo, labelMat);
    body.rotation.y = -Math.PI * 0.5;
    g.add(body);
    g.add(new THREE.Mesh(sharedGeos.topGeo, aluminumMat));
    g.add(new THREE.Mesh(sharedGeos.botGeo, aluminumMat));
    const tab = new THREE.Mesh(sharedGeos.tabGeo, aluminumMat);
    tab.position.set(0, 1.59, 0.08);
    tab.scale.set(0.95, 1, 1.35);
    g.add(tab);

    g.scale.setScalar(1.18);
    g.visible = idx === state.splashIdx;
    canAnchor.add(g);
    return g;
  });
  scene.add(canAnchor);

  const splashState = {
    scrollProgress: 0,
    burstOverride: 0, // 0..1 when clicking pill/arrows
  };

  function updateSplashUI(idx) {
    const v = VARIANTS[idx];
    if (bgEl) {
      bgEl.style.background = `radial-gradient(circle at 50% 42%, ${v.splashBgCenter} 0%, ${v.splashBgEdge} 100%)`;
    }
    if (headlineEl) headlineEl.innerHTML = v.splashHeadline;
    if (subEl) subEl.textContent = v.splashCopy;

    pillBar.querySelectorAll('.splash-pill-btn').forEach((b, i) => {
      b.classList.toggle('is-active', i === idx);
    });
    splashCans.forEach((c, i) => {
      c.visible = i === idx;
    });
    liquidMat.color.set(v.liquidColor);
    poolMat.color.set(v.splashBgEdge).lerp(new THREE.Color(v.liquidColor), 0.35);
    dropMat.color.set(v.liquidColor);
    hemiLight.groundColor.set(v.splashBgEdge);
  }

  function selectSplashFlavor(idx) {
    const nextIdx = (idx + VARIANTS.length) % VARIANTS.length;
    state.splashIdx = nextIdx;
    updateSplashUI(nextIdx);

    // Trigger smooth liquid splash bounce & text slide
    gsap.fromTo(
      '#splash-text-block > *',
      { y: 22, opacity: 0.2 },
      { y: 0, opacity: 1, stagger: 0.08, duration: 0.85, ease: 'power3.out' }
    );
    gsap.fromTo(
      splashState,
      { burstOverride: -0.65 },
      { burstOverride: 0, duration: 1.35, ease: 'elastic.out(1, 0.48)' }
    );
  }

  document.getElementById('splash-prev-btn')?.addEventListener('click', () => {
    selectSplashFlavor(state.splashIdx - 1);
  });
  document.getElementById('splash-next-btn')?.addEventListener('click', () => {
    selectSplashFlavor(state.splashIdx + 1);
  });

  updateSplashUI(state.splashIdx);

  let smoothSplashP = 0;
  const splashST = ScrollTrigger.create({
    trigger: '#splash-section',
    start: 'top top',
    end: '+=240%',
    pin: true,
    scrub: 1.6,
    onUpdate: (self) => {
      splashState.scrollProgress = self.progress;
    },
  });

  // 120fps render loop (only runs while #splash-section is near/in viewport!)
  let mouseX = 0;
  let mouseY = 0;
  window.addEventListener(
    'pointermove',
    (e) => {
      mouseX = (e.clientX / window.innerWidth - 0.5) * 2;
      mouseY = (e.clientY / window.innerHeight - 0.5) * 2;
    },
    { passive: true }
  );

  gsap.ticker.add(() => {
    const sy = window.scrollY;
    const winH = window.innerHeight;
    if (sy < splashST.start - winH - 40 || sy > splashST.end + winH + 40) return;

    const dt = Math.min(0.05, gsap.ticker.deltaRatio() / 120);
    smoothSplashP += (splashState.scrollProgress - smoothSplashP) * (1 - Math.exp(-5.0 * dt));
    const p = smoothSplashP;
    // Eruption curve: starts calm pool at p=0, plunges can p=0..0.3, erupts crown p=0.2..0.85
    const plunge = Math.min(1, p / 0.3);
    const eruptRaw = Math.max(0, Math.min(1, (p - 0.18) / 0.65));
    const erupt = Math.max(0.14, 1 - Math.pow(1 - eruptRaw, 2.5) + splashState.burstOverride * 0.45);
    const desktopOffsetX = window.innerWidth > 900 ? 0.82 : 0;

    // Gentle upward liquid tension flow over scroll
    textures.crownNormalMap.offset.y = -p * 0.22;

    // 3D Liquid Crown scale & rotation
    const crownSY = 0.18 + 0.92 * erupt;
    const crownSXZ = 0.55 + 0.48 * erupt;
    splashGroup.scale.set(crownSXZ, crownSY, crownSXZ);
    splashGroup.position.set(desktopOffsetX, -0.35 + (1 - crownSY) * -0.9, 0);
    splashGroup.rotation.y = p * 0.75 + mouseX * 0.12;

    // Airborne droplets expand outward from splash
    for (let i = 0; i < airDroplets.length; i++) {
      const d = airDroplets[i];
      const u = d.userData;
      const spread = 0.44 + 0.56 * erupt;
      d.position.set(
        Math.cos(u.theta) * u.baseR * spread,
        u.baseY * (0.25 + 0.75 * erupt),
        Math.sin(u.theta) * u.baseR * spread
      );
      d.visible = erupt > 0.30;
    }

    // 3D SOLIS Can plunges down and locks front-facing SOLIS emblem cleanly toward camera
    const canY =
      p < 0.3
        ? 3.2 * (1 - plunge) - 0.55 * plunge
        : -0.55 + 0.72 * Math.min(1, (p - 0.3) / 0.55);
    const spinEase = 1 - Math.pow(1 - Math.min(1, p / 0.55), 3);
    canAnchor.position.set(desktopOffsetX + mouseX * 0.16, canY + splashState.burstOverride * 0.7, 0.15);
    canAnchor.rotation.z = -0.11 + p * 0.05;
    canAnchor.rotation.y = -Math.PI * 2 * (1 - spinEase) + mouseX * 0.22;
    canAnchor.rotation.x = mouseY * 0.10;

    renderer.render(scene, camera);
  });
}

// ------------------------------------------------------------
// 5. 12-PACK BUILDER & SLIDE-OVER BOX DRAWER
// ------------------------------------------------------------
function getTotalPackCans() {
  return Object.values(state.packCounts).reduce((a, b) => a + b, 0);
}

function updatePackSlot(variantId, delta) {
  const currentTotal = getTotalPackCans();
  const nextVal = state.packCounts[variantId] + delta;
  if (nextVal < 0) return;
  if (delta > 0 && currentTotal >= PACK_CAPACITY) {
    showToast('Your 12-pack tray is full!');
    return;
  }
  state.packCounts[variantId] = nextVal;
  renderPackBuilderState(true);
}

function applyPackPreset(preset) {
  VARIANTS.forEach((v) => (state.packCounts[v.id] = 0));
  if (preset === 'balanced') {
    VARIANTS.forEach((v) => (state.packCounts[v.id] = 2));
  } else if (preset === 'citrus') {
    state.packCounts['blood-orange-yuzu'] = 4;
    state.packCounts['crisp-lime-mint'] = 4;
    state.packCounts['spiced-mango-chili'] = 4;
  } else if (preset === 'berries') {
    state.packCounts['wild-berry-hibiscus'] = 4;
    state.packCounts['blueberry-lavender'] = 4;
    state.packCounts['black-cherry-vanilla'] = 4;
  }
  renderPackBuilderState(true);
}

function renderBuilderCatalog() {
  const catalog = document.getElementById('builder-catalog');
  if (!catalog) return;
  catalog.innerHTML = '';

  VARIANTS.forEach((v) => {
    const item = document.createElement('div');
    item.className = 'builder-item-card';
    item.innerHTML = `
      <div class="builder-thumb-wrap" style="background: radial-gradient(circle, ${v.bgCenter}, ${v.bgEdge});">
        <img src="${v.canImage}" alt="${v.name}" class="builder-thumb" loading="lazy" />
      </div>
      <div class="builder-item-info">
        <h4>${v.name}</h4>
        <p class="builder-item-meta">${v.calories} cal • ${v.sugar} sugar • $${v.price.toFixed(2)}</p>
        <div class="qty-controls">
          <button class="qty-btn" type="button" data-action="dec" aria-label="Remove ${v.name}">−</button>
          <span class="qty-count" id="pack-qty-${v.id}">0</span>
          <button class="qty-btn" type="button" data-action="inc" aria-label="Add ${v.name}">+</button>
        </div>
      </div>
    `;
    item.querySelector('[data-action="dec"]').addEventListener('click', () => updatePackSlot(v.id, -1));
    item.querySelector('[data-action="inc"]').addEventListener('click', () => updatePackSlot(v.id, 1));
    catalog.appendChild(item);
  });
}

function renderPackBuilderState(animateSlots = false) {
  const total = getTotalPackCans();
  VARIANTS.forEach((v) => {
    const el = document.getElementById(`pack-qty-${v.id}`);
    if (el) el.textContent = String(state.packCounts[v.id]);
  });

  const titleEl = document.getElementById('tray-count-title');
  const pctEl = document.getElementById('tray-progress-pct');
  const priceEl = document.getElementById('tray-total-price');
  const addCaseBtn = document.getElementById('add-case-to-cart-btn');
  const slotsWrap = document.getElementById('tray-slots');

  if (titleEl) titleEl.textContent = `${total} / ${PACK_CAPACITY} Cans Selected`;
  if (pctEl) pctEl.textContent = `${Math.round((total / PACK_CAPACITY) * 100)}%`;

  let rawSum = 0;
  const filledList = [];
  VARIANTS.forEach((v) => {
    const qty = state.packCounts[v.id];
    rawSum += qty * v.price;
    for (let i = 0; i < qty; i++) filledList.push(v);
  });

  const finalPrice = total === PACK_CAPACITY ? rawSum * 0.85 : rawSum;
  if (priceEl) priceEl.textContent = `$${finalPrice.toFixed(2)}`;
  if (addCaseBtn) {
    addCaseBtn.disabled = total === 0;
    addCaseBtn.textContent =
      total === PACK_CAPACITY
        ? `Add 12-Pack Case (15% Off) — $${finalPrice.toFixed(2)}`
        : `Add ${total} Selected Tin${total === 1 ? '' : 's'} — $${finalPrice.toFixed(2)}`;
  }

  if (slotsWrap) {
    slotsWrap.innerHTML = '';
    for (let i = 0; i < PACK_CAPACITY; i++) {
      const slot = document.createElement('div');
      const v = filledList[i];
      if (v) {
        slot.className = 'tray-slot is-filled';
        slot.style.setProperty('--slot-accent', v.bgCenter);
        slot.style.background = `radial-gradient(circle, ${v.bgCenter}44, #121218)`;
        slot.innerHTML = `<img src="${v.canImage}" alt="${v.name}" title="${v.name}" />`;
      } else {
        slot.className = 'tray-slot';
        slot.innerHTML = `<span class="tray-slot-empty-num">${String(i + 1).padStart(2, '0')}</span>`;
      }
      slotsWrap.appendChild(slot);
    }
    if (animateSlots && window.gsap) {
      window.gsap.fromTo(
        '.tray-slot.is-filled img',
        { scale: 0.72, opacity: 0.6 },
        { scale: 1, opacity: 1, duration: 0.25, stagger: 0.014, ease: 'back.out(1.6)' }
      );
    }
  }
}

function addSingleTinToCart(variant) {
  const existing = state.cart.find((c) => c.id === variant.id);
  if (existing) {
    existing.qty += 1;
  } else {
    state.cart.push({
      id: variant.id,
      name: variant.name,
      image: variant.canImage,
      unitPrice: variant.price,
      qty: 1,
      subtitle: 'Single 330ml Tin',
    });
  }
  renderCart();
  showToast(`Added ${variant.name} to Box`);
}

function addCustomPackToCart() {
  const total = getTotalPackCans();
  if (total === 0) return;

  let rawSum = 0;
  const breakdown = [];
  VARIANTS.forEach((v) => {
    const qty = state.packCounts[v.id];
    if (qty > 0) {
      rawSum += qty * v.price;
      breakdown.push(`${qty}× ${v.shortName}`);
    }
  });
  const isFullCase = total === PACK_CAPACITY;
  const casePrice = Number((isFullCase ? rawSum * 0.85 : rawSum).toFixed(2));
  const coverVariant = VARIANTS.find((v) => state.packCounts[v.id] > 0) || VARIANTS[0];

  state.cart.push({
    id: `pack-${Date.now()}`,
    name: isFullCase ? 'Custom SOLIS 12-Pack (15% Off)' : `Custom Mix (${total} Tins)`,
    image: coverVariant.canImage,
    unitPrice: casePrice,
    qty: 1,
    subtitle: breakdown.join(', '),
  });

  applyPackPreset('clear');
  renderCart();
  openCartDrawer();
  showToast('Custom Tasting Case added!');
}

function renderCart() {
  try {
    localStorage.setItem('solis_cart_v1', JSON.stringify(state.cart));
  } catch {
    // Ignore storage quota errors
  }
  const listEl = document.getElementById('cart-items-list');
  const badgeEl = document.getElementById('cart-count-badge');
  const subEl = document.getElementById('cart-subtotal');

  const totalCount = state.cart.reduce((acc, item) => acc + item.qty, 0);
  const subtotal = state.cart.reduce((acc, item) => acc + item.unitPrice * item.qty, 0);

  if (badgeEl) badgeEl.textContent = String(totalCount);
  if (subEl) subEl.textContent = `$${subtotal.toFixed(2)}`;
  if (!listEl) return;

  if (state.cart.length === 0) {
    listEl.innerHTML = `<div class="cart-empty">Your Tasting Box is empty.</div>`;
    return;
  }

  listEl.innerHTML = '';
  state.cart.forEach((item, idx) => {
    const row = document.createElement('div');
    row.className = 'cart-item-row';
    row.innerHTML = `
      <img src="${item.image}" alt="${item.name}" />
      <div class="cart-item-meta">
        <h4>${item.name}</h4>
        <span>${item.subtitle} • $${(item.unitPrice * item.qty).toFixed(2)}</span>
      </div>
      <div class="qty-controls">
        <button class="qty-btn" type="button" data-cart-dec="${idx}">−</button>
        <span class="qty-count">${item.qty}</span>
        <button class="qty-btn" type="button" data-cart-inc="${idx}">+</button>
      </div>
    `;
    row.querySelector(`[data-cart-dec="${idx}"]`).addEventListener('click', () => {
      item.qty -= 1;
      if (item.qty <= 0) state.cart.splice(idx, 1);
      renderCart();
    });
    row.querySelector(`[data-cart-inc="${idx}"]`).addEventListener('click', () => {
      item.qty += 1;
      renderCart();
    });
    listEl.appendChild(row);
  });
}

function openCartDrawer() {
  const drawer = document.getElementById('cart-drawer');
  const backdrop = document.getElementById('cart-backdrop');
  if (!drawer || !backdrop) return;
  drawer.hidden = false;
  backdrop.hidden = false;
  if (window.gsap) {
    window.gsap.fromTo(backdrop, { opacity: 0 }, { opacity: 1, duration: 0.2 });
    window.gsap.fromTo(drawer, { x: '100%' }, { x: '0%', duration: 0.28, ease: 'power3.out' });
  }
}

function closeCartDrawer() {
  const drawer = document.getElementById('cart-drawer');
  const backdrop = document.getElementById('cart-backdrop');
  if (!drawer || !backdrop) return;
  if (window.gsap) {
    window.gsap.to(backdrop, { opacity: 0, duration: 0.16 });
    window.gsap.to(drawer, {
      x: '100%',
      duration: 0.22,
      ease: 'power2.in',
      onComplete: () => {
        drawer.hidden = true;
        backdrop.hidden = true;
      },
    });
  } else {
    drawer.hidden = true;
    backdrop.hidden = true;
  }
}

let toastTimer = null;
function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  clearTimeout(toastTimer);
  if (window.gsap) {
    window.gsap.killTweensOf(toast);
    window.gsap.fromTo(
      toast,
      { opacity: 0, y: 20 },
      { opacity: 1, y: 0, duration: 0.22, ease: 'power3.out' }
    );
    toastTimer = setTimeout(() => {
      window.gsap.to(toast, { opacity: 0, y: 16, duration: 0.22 });
    }, 2200);
  }
}

// ------------------------------------------------------------
// 6. BOOTSTRAP
// ------------------------------------------------------------
async function boot() {
  const wheelDOM = renderWheelLayers();
  renderLineupCans();
  renderBuilderCatalog();
  renderPackBuilderState(false);
  renderCart();
  updateHUDForFlavor(0, false);

  document.getElementById('wheel-add-btn')?.addEventListener('click', () => {
    addSingleTinToCart(VARIANTS[state.activeStageIdx]);
  });
  document.getElementById('prev-flavor-btn')?.addEventListener('click', () => {
    scrollToWheelFlavor(state.activeStageIdx - 1);
  });
  document.getElementById('next-flavor-btn')?.addEventListener('click', () => {
    scrollToWheelFlavor(state.activeStageIdx + 1);
  });

  document.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => applyPackPreset(btn.dataset.preset));
  });
  document.getElementById('add-case-to-cart-btn')?.addEventListener('click', addCustomPackToCart);
  document.getElementById('open-cart-btn')?.addEventListener('click', openCartDrawer);
  document.getElementById('close-cart-btn')?.addEventListener('click', closeCartDrawer);
  document.getElementById('cart-backdrop')?.addEventListener('click', closeCartDrawer);
  document.getElementById('checkout-btn')?.addEventListener('click', () => {
    if (state.cart.length === 0) {
      showToast('Add a flavor or 12-pack first!');
      return;
    }
    state.cart = [];
    renderCart();
    closeCartDrawer();
    showToast('Order placed! Cold-pack dispatch queued.');
  });

  await preloadAllAssets();
  const threeEngine = initThreeWheelEngine();
  const stage0Entrance = init120FpsWheelGSAP(threeEngine, wheelDOM);

  const preloader = document.getElementById('preloader');
  if (preloader && window.gsap) {
    window.gsap.to(preloader, {
      yPercent: -100,
      duration: 0.65,
      ease: 'power4.inOut',
      onComplete: () => {
        preloader.style.display = 'none';
        if (window.ScrollTrigger) window.ScrollTrigger.refresh();
        if (stage0Entrance) stage0Entrance.play();
      },
    });
  } else {
    if (preloader) preloader.style.display = 'none';
    if (window.ScrollTrigger) window.ScrollTrigger.refresh();
    if (stage0Entrance) stage0Entrance.play();
  }
}

boot();
