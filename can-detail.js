import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.172.0/build/three.module.js';
import { VARIANTS } from './data/variants.js';

const params = new URLSearchParams(window.location.search);
const requestedId = params.get('id');
const activeIdx = Math.max(
  0,
  VARIANTS.findIndex((v) => v.id === requestedId)
);
const variant = VARIANTS[activeIdx];

function loadPersistedCart() {
  try {
    const raw = localStorage.getItem('solis_cart_v1');
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const detailState = {
  qty: 1,
  cart: loadPersistedCart(),
  showingBack: false,
};

function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast || !window.gsap) return;
  toast.textContent = message;
  window.gsap.killTweensOf(toast);
  window.gsap.fromTo(toast, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.22, ease: 'power3.out' });
  setTimeout(() => {
    window.gsap.to(toast, { opacity: 0, y: 16, duration: 0.22 });
  }, 2200);
}

function renderCart() {
  try {
    localStorage.setItem('solis_cart_v1', JSON.stringify(detailState.cart));
  } catch {
    // Ignore storage quota errors
  }

  const listEl = document.getElementById('cart-items-list');
  const badgeEl = document.getElementById('cart-count-badge');
  const subEl = document.getElementById('cart-subtotal');

  const totalCount = detailState.cart.reduce((acc, item) => acc + item.qty, 0);
  const subtotal = detailState.cart.reduce((acc, item) => acc + item.unitPrice * item.qty, 0);
  if (badgeEl) badgeEl.textContent = String(totalCount);
  if (subEl) subEl.textContent = `$${subtotal.toFixed(2)}`;
  if (!listEl) return;

  if (detailState.cart.length === 0) {
    listEl.innerHTML = `<div class="cart-empty">Your Tasting Box is empty.</div>`;
    return;
  }

  listEl.innerHTML = '';
  detailState.cart.forEach((item, idx) => {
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
      if (item.qty <= 0) detailState.cart.splice(idx, 1);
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

function populateCanDetails() {
  document.title = `SOLIS — ${variant.name} | Can Details`;
  document.documentElement.style.setProperty('--detail-accent', variant.accent);

  const bgEl = document.getElementById('detail-bg');
  if (bgEl) {
    bgEl.style.background = `radial-gradient(circle at 68% 42%, ${variant.bgCenter} 0%, ${variant.bgEdge} 52%, #09090d 100%)`;
  }

  const wmEl = document.getElementById('detail-watermark');
  if (wmEl) wmEl.textContent = variant.shortName.toUpperCase();

  document.getElementById('detail-code').textContent = `${variant.code} / 0${VARIANTS.length}`;
  document.getElementById('detail-eyebrow').textContent = variant.eyebrow;
  document.getElementById('detail-title').innerHTML = `${variant.titleLine1} ${variant.titleLine2}`;
  document.getElementById('detail-tagline').textContent = variant.tagline;
  document.getElementById('detail-description').textContent = variant.description;

  const botsEl = document.getElementById('detail-botanicals');
  botsEl.innerHTML = variant.botanicals
    .map((b) => `<span class="detail-botanical-pill">${b}</span>`)
    .join('');

  document.getElementById('detail-stat-cal').textContent = `${variant.calories} cal`;
  document.getElementById('detail-stat-sugar').textContent = variant.sugar;
  document.getElementById('detail-stat-price').textContent = `$${variant.price.toFixed(2)}`;

  const propBg = document.getElementById('detail-prop-bg');
  const propFg = document.getElementById('detail-prop-fg');
  if (propBg) propBg.src = variant.propBlurImage;
  if (propFg) propFg.src = variant.propImage;

  document.getElementById('detail-note-aroma').textContent = variant.tastingNotes.aroma;
  document.getElementById('detail-note-palate').textContent = variant.tastingNotes.palate;
  document.getElementById('detail-note-finish').textContent = variant.tastingNotes.finish;
  document.getElementById('detail-pairing').textContent = variant.pairing;
  document.getElementById('detail-serve-temp').textContent = `Serve Chilled • ${variant.specs.servingTemp}`;

  // Sensory intensity bars
  const barsEl = document.getElementById('detail-sensory-bars');
  const barMetrics = [
    { label: 'Sweetness', val: variant.sensoryBars.sweetness },
    { label: 'Bright Acidity', val: variant.sensoryBars.acidity },
    { label: 'Effervescence', val: variant.sensoryBars.effervescence },
    { label: 'Botanical Depth', val: variant.sensoryBars.botanical },
  ];
  barsEl.innerHTML = barMetrics
    .map(
      (m) => `
      <div class="sensory-row">
        <div class="sensory-row-head">
          <span>${m.label}</span>
          <strong>${m.val}%</strong>
        </div>
        <div class="sensory-track">
          <div class="sensory-fill" data-target-pct="${m.val}" style="background:${variant.accent};"></div>
        </div>
      </div>`
    )
    .join('');

  // Specs definition list
  const specsEl = document.getElementById('detail-specs-list');
  const specRows = [
    ['Carbonation', variant.specs.carbonation],
    ['Ideal Serving Temp', variant.specs.servingTemp],
    ['Caffeine Content', variant.specs.caffeine],
    ['Craft Batch', variant.specs.batchOrigin],
    ['Vessel Format', '330ml Recyclable Brushed Aluminum Tin'],
  ];
  specsEl.innerHTML = specRows
    .map(([k, val]) => `<div class="detail-dl-row"><dt>${k}</dt><dd>${val}</dd></div>`)
    .join('');

  // Nutrition Facts
  document.getElementById('detail-nutri-serving').textContent = `Serving Size: ${variant.nutrition.servingSize}`;
  document.getElementById('detail-nutri-cal').textContent = String(variant.calories);
  const nutriRows = [
    ['Total Carbohydrate', variant.nutrition.totalCarbs],
    ['Total Sugars', variant.sugar],
    ['Added Sugars', variant.nutrition.addedSugar],
    ['Sodium', variant.nutrition.sodium],
    ['Potassium', variant.nutrition.potassium],
    ['Vitamin C', variant.nutrition.vitaminC],
  ];
  document.getElementById('detail-nutrition-list').innerHTML = nutriRows
    .map(([k, val]) => `<div class="nutri-row"><dt>${k}</dt><dd>${val}</dd></div>`)
    .join('');
  document.getElementById('detail-nutri-ingredients').textContent = `Key Botanicals: ${variant.botanicals.join(', ')}.`;

  // Top nav pills & Bottom Prev/Next cards
  const navPills = document.getElementById('detail-nav-pills');
  navPills.innerHTML = VARIANTS.map(
    (v, i) => `
      <button type="button" class="detail-nav-pill${i === activeIdx ? ' is-active' : ''}" data-nav-id="${v.id}">
        ${v.shortName}
      </button>`
  ).join('');
  navPills.querySelectorAll('.detail-nav-pill').forEach((btn) => {
    btn.addEventListener('click', () => navigateToFlavor(btn.dataset.navId));
  });

  const prevV = VARIANTS[(activeIdx - 1 + VARIANTS.length) % VARIANTS.length];
  const nextV = VARIANTS[(activeIdx + 1) % VARIANTS.length];
  const pagerGrid = document.getElementById('detail-pager-grid');
  pagerGrid.innerHTML = `
    <button type="button" class="detail-pager-card" data-nav-id="${prevV.id}">
      <img src="${prevV.canImage}" alt="${prevV.name}" />
      <div>
        <span class="detail-card-kicker">← PREVIOUS TIN (${prevV.code})</span>
        <strong>${prevV.name}</strong>
      </div>
    </button>
    <button type="button" class="detail-pager-card detail-pager-next" data-nav-id="${nextV.id}">
      <div>
        <span class="detail-card-kicker">NEXT TIN (${nextV.code}) →</span>
        <strong>${nextV.name}</strong>
      </div>
      <img src="${nextV.canImage}" alt="${nextV.name}" />
    </button>
  `;
  pagerGrid.querySelectorAll('.detail-pager-card').forEach((card) => {
    card.addEventListener('click', () => navigateToFlavor(card.dataset.navId));
  });
}

function updateAddBtnLabel() {
  const addBtn = document.getElementById('detail-add-btn');
  const qtyEl = document.getElementById('detail-qty-val');
  if (qtyEl) qtyEl.textContent = String(detailState.qty);
  if (addBtn) {
    addBtn.textContent = `Add ${detailState.qty} to Tasting Box — $${(variant.price * detailState.qty).toFixed(2)}`;
  }
}

function navigateToFlavor(targetId) {
  if (!targetId || targetId === variant.id) return;
  const nextUrl = `./can.html?id=${encodeURIComponent(targetId)}`;
  if (window.gsap) {
    window.gsap.to('#detail-main', {
      opacity: 0,
      y: -18,
      duration: 0.28,
      ease: 'power2.in',
      onComplete: () => {
        window.location.href = nextUrl;
      },
    });
  } else {
    window.location.href = nextUrl;
  }
}

function createStudioEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x16161e);

  const softMat = (hex, intensity) =>
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(hex).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });

  const panelGeo = new THREE.PlaneGeometry(10, 22);
  const leftStrip = new THREE.Mesh(panelGeo, softMat(0xffffff, 2.8));
  leftStrip.position.set(-9, 2, 5);
  leftStrip.lookAt(0, 0, 0);
  envScene.add(leftStrip);

  const rightStrip = new THREE.Mesh(panelGeo, softMat(0xffe9d2, 2.2));
  rightStrip.position.set(9, 1, 4);
  rightStrip.lookAt(0, 0, 0);
  envScene.add(rightStrip);

  const topSoftbox = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), softMat(0xffffff, 2.1));
  topSoftbox.position.set(0, 12, 2);
  topSoftbox.lookAt(0, 0, 0);
  envScene.add(topSoftbox);

  const envTex = pmrem.fromScene(envScene, 0.04).texture;
  pmrem.dispose();
  return envTex;
}

function buildAluminumCanGeometry() {
  const bodyGeo = new THREE.CylinderGeometry(0.62, 0.62, 2.58, 72, 1, true);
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
  const topGeo = new THREE.LatheGeometry(topPts, 72);

  const botPts = [
    new THREE.Vector2(0.0, -1.55),
    new THREE.Vector2(0.46, -1.57),
    new THREE.Vector2(0.53, -1.60),
    new THREE.Vector2(0.56, -1.55),
    new THREE.Vector2(0.60, -1.42),
    new THREE.Vector2(0.62, -1.29),
  ];
  const botGeo = new THREE.LatheGeometry(botPts, 72);
  const tabGeo = new THREE.TorusGeometry(0.11, 0.022, 12, 24);
  tabGeo.rotateX(Math.PI / 2);
  return { bodyGeo, topGeo, botGeo, tabGeo };
}

function loadCanLabelTexture(frontUrl, backUrl, maxAniso) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#18181f';
  ctx.fillRect(0, 0, 1024, 1024);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.wrapS = THREE.RepeatWrapping;

  const loadImg = (src) =>
    new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });

  Promise.all([loadImg(frontUrl), loadImg(backUrl)]).then(([frontImg, backImg]) => {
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
    tex.needsUpdate = true;
  });

  return tex;
}

function init3DCanAndGSAP() {
  const canvas = document.getElementById('detail-can-canvas');
  const stageCol = document.getElementById('detail-stage-col');
  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;
  if (!canvas || !stageCol || !gsap || !ScrollTrigger) return;

  gsap.registerPlugin(ScrollTrigger);
  gsap.config({ force3D: true });
  gsap.ticker.lagSmoothing(0);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  });

  const camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 0.1, 40);
  camera.position.set(0, 0.06, 8.4);
  camera.lookAt(0, 0, 0);

  let halfViewW = 8.4 * Math.tan(THREE.MathUtils.degToRad(16)) * camera.aspect;
  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    halfViewW = 8.4 * Math.tan(THREE.MathUtils.degToRad(16)) * camera.aspect;
  };

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const envTex = createStudioEnvironment(renderer);
  const scene = new THREE.Scene();
  scene.environment = envTex;

  resize();
  window.addEventListener('resize', resize);

  const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
  keyLight.position.set(4, 6, 6);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(new THREE.Color(variant.accent), 2.4);
  rimLight.position.set(-5, 3, -4);
  scene.add(rimLight);

  const fillLight = new THREE.AmbientLight(0xffffff, 0.68);
  scene.add(fillLight);

  const geos = buildAluminumCanGeometry();
  const aluminumMat = new THREE.MeshStandardMaterial({
    color: 0xe6ebf2,
    metalness: 0.94,
    roughness: 0.16,
    envMap: envTex,
    envMapIntensity: 1.35,
  });

  const labelTex = loadCanLabelTexture(variant.canImage, variant.canBackImage, maxAniso);
  const labelMat = new THREE.MeshPhysicalMaterial({
    map: labelTex,
    metalness: 0.28,
    roughness: 0.24,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
    envMap: envTex,
    envMapIntensity: 0.95,
  });

  const canGroup = new THREE.Group();
  const body = new THREE.Mesh(geos.bodyGeo, labelMat);
  body.rotation.y = -Math.PI * 0.5;
  canGroup.add(body);
  canGroup.add(new THREE.Mesh(geos.topGeo, aluminumMat));
  canGroup.add(new THREE.Mesh(geos.botGeo, aluminumMat));
  const tab = new THREE.Mesh(geos.tabGeo, aluminumMat);
  tab.position.set(0, 1.59, 0.08);
  tab.scale.set(0.95, 1, 1.35);
  canGroup.add(tab);
  scene.add(canGroup);

  const baseTiltRad = THREE.MathUtils.degToRad(-variant.baseTilt);
  // GSAP-animated rig state: entrance + pointer + drag + scroll-choreographed zig-zag flow
  const rig = {
    entryY: -2.2,
    entryRotY: -Math.PI * 2,
    entryScale: 0.55,
    normX: 0.44,
    offsetY: 0.0,
    scrollScale: 1.0,
    baseRotY: 0,
    dragRotY: 0,
    scrollRotY: 0,
    scrollRotZ: baseTiltRad,
    tiltX: 0,
    tiltZOffset: 0,
    floatPhase: 0,
  };

  // 1) Hero GSAP Entrance Choreography (unhurried 120fps drop & 360° spin so motion feels weighted)
  const heroTl = gsap.timeline({ defaults: { ease: 'power3.out' } });
  heroTl
    .fromTo('#detail-bg', { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 1.45 }, 0)
    .fromTo('#detail-watermark', { x: -80, opacity: 0 }, { x: 0, opacity: 0.055, duration: 1.65 }, 0)
    .fromTo(
      '.detail-copy-col > *',
      { y: 30, opacity: 0 },
      { y: 0, opacity: 1, stagger: 0.09, duration: 1.05 },
      0.12
    )
    .fromTo(
      '.detail-prop',
      { scale: 0.45, opacity: 0, rotation: -24 },
      { scale: 1, opacity: 1, rotation: 0, stagger: 0.16, duration: 1.35, ease: 'back.out(1.25)' },
      0.24
    )
    .to(rig, { entryY: 0, entryRotY: 0, entryScale: 1, duration: 1.9, ease: 'power3.out' }, 0.08);

  // Continuous slow zero-gravity levitation wave on can & fruits
  gsap.to(rig, { floatPhase: Math.PI * 2, duration: 7.5, repeat: -1, ease: 'none' });
  gsap.to('#detail-prop-fg', { y: -12, rotation: 6, duration: 4.4, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  gsap.to('#detail-prop-bg', { y: 10, rotation: -8, duration: 5.2, yoyo: true, repeat: -1, ease: 'sine.inOut' });

  // 2) Drag-to-rotate 3D can with weighted GSAP inertia settle
  let dragging = false;
  let lastX = 0;
  stageCol.addEventListener('pointerdown', (e) => {
    dragging = true;
    lastX = e.clientX;
    stageCol.setPointerCapture?.(e.pointerId);
  });
  window.addEventListener('pointermove', (e) => {
    if (dragging) {
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      gsap.to(rig, { dragRotY: rig.dragRotY + dx * 0.014, duration: 0.42, ease: 'power2.out', overwrite: 'auto' });
      return;
    }
    const nx = (e.clientX / window.innerWidth - 0.5) * 2;
    const ny = (e.clientY / window.innerHeight - 0.5) * 2;
    gsap.to(rig, {
      tiltX: ny * 0.14,
      tiltZOffset: nx * -0.07,
      duration: 0.72,
      ease: 'power2.out',
    });
  });
  window.addEventListener('pointerup', () => {
    dragging = false;
  });

  // 3) Button actions: Slow Cinematic 360° Spin & Flip Front/Back Nutrition Label
  const flipBtn = document.getElementById('detail-flip-btn');
  const toggleBackLabel = () => {
    detailState.showingBack = !detailState.showingBack;
    const target = detailState.showingBack ? Math.PI : 0;
    gsap.to(rig, { baseRotY: target, dragRotY: 0, duration: 1.45, ease: 'power3.inOut' });
    if (flipBtn) {
      flipBtn.textContent = detailState.showingBack ? '⇄ Return to Front Artwork' : '⇄ Inspect Back Nutrition Label';
    }
  };

  document.getElementById('detail-spin-btn')?.addEventListener('click', () => {
    gsap.to(rig, { baseRotY: rig.baseRotY + Math.PI * 2, duration: 1.65, ease: 'power2.inOut' });
  });
  flipBtn?.addEventListener('click', toggleBackLabel);
  document.getElementById('detail-nutri-flip-btn')?.addEventListener('click', () => {
    if (!detailState.showingBack) toggleBackLabel();
  });

  // 4) ScrollTrigger reveals & Sensory Bar GSAP animations
  gsap.utils.toArray('.gs-reveal').forEach((card) => {
    gsap.fromTo(
      card,
      { y: 38, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 1.0,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: card,
          start: 'top 86%',
          once: true,
        },
      }
    );
  });

  gsap.utils.toArray('.sensory-fill').forEach((bar) => {
    const pct = Number(bar.dataset.targetPct || 50) / 100;
    gsap.fromTo(
      bar,
      { scaleX: 0 },
      {
        scaleX: pct,
        duration: 1.4,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: bar,
          start: 'top 90%',
          once: true,
        },
      }
    );
  });

  // 5) GSAP ScrollTrigger Zig-Zag Can Choreography (slow weighted 120fps inertia)
  const flowTl = gsap.timeline({
    scrollTrigger: {
      trigger: '#detail-main',
      start: 'top top',
      end: 'bottom bottom',
      scrub: 1.8,
    },
  });

  flowTl
    // Sweep Down-Left into Tasting & Sensory Architecture section
    .to(rig, {
      normX: -0.52,
      offsetY: -0.14,
      scrollRotY: Math.PI * 0.78,
      scrollRotZ: 0.16,
      scrollScale: 0.94,
      duration: 1.0,
      ease: 'sine.inOut',
    })
    // Sweep Down-Right into Craft Specs & Back Nutrition section
    .to(rig, {
      normX: 0.52,
      offsetY: -0.06,
      scrollRotY: Math.PI * 1.15,
      scrollRotZ: -0.15,
      scrollScale: 0.94,
      duration: 1.0,
      ease: 'sine.inOut',
    })
    // Glide gracefully to Center-Top above Prev / Next Flavor Switcher
    .to(rig, {
      normX: 0.0,
      offsetY: 0.42,
      scrollRotY: Math.PI * 2.0,
      scrollRotZ: 0.0,
      scrollScale: 0.80,
      duration: 0.75,
      ease: 'power2.out',
    });

  // 120fps WebGL render loop
  const bgEl = document.getElementById('detail-bg');
  gsap.ticker.add(() => {
    const isDesktop = window.innerWidth > 960;
    const xSpread = isDesktop ? 1.0 : 0.16;
    const worldX = rig.normX * xSpread * halfViewW;
    const floatY = Math.sin(rig.floatPhase) * 0.075;

    if (bgEl) {
      const gx = (50 + rig.normX * 36 * xSpread).toFixed(1);
      bgEl.style.background = `radial-gradient(circle at ${gx}% 46%, ${variant.bgCenter} 0%, ${variant.bgEdge} 54%, #09090d 100%)`;
    }

    canGroup.position.set(worldX, rig.entryY + rig.offsetY + floatY, 0);
    canGroup.scale.setScalar(rig.entryScale * rig.scrollScale);
    canGroup.rotation.y = rig.entryRotY + rig.baseRotY + rig.dragRotY + rig.scrollRotY;
    canGroup.rotation.x = rig.tiltX;
    canGroup.rotation.z = rig.scrollRotZ + rig.tiltZOffset;
    renderer.render(scene, camera);
  });
}

function bootDetailPage() {
  populateCanDetails();
  updateAddBtnLabel();
  renderCart();
  init3DCanAndGSAP();

  document.getElementById('detail-qty-dec')?.addEventListener('click', () => {
    if (detailState.qty > 1) {
      detailState.qty -= 1;
      updateAddBtnLabel();
    }
  });
  document.getElementById('detail-qty-inc')?.addEventListener('click', () => {
    if (detailState.qty < 24) {
      detailState.qty += 1;
      updateAddBtnLabel();
    }
  });
  document.getElementById('detail-add-btn')?.addEventListener('click', () => {
    const existing = detailState.cart.find((c) => c.id === variant.id);
    if (existing) {
      existing.qty += detailState.qty;
    } else {
      detailState.cart.push({
        id: variant.id,
        name: variant.name,
        image: variant.canImage,
        unitPrice: variant.price,
        qty: detailState.qty,
        subtitle: 'Single 330ml Tin',
      });
    }
    renderCart();
    openCartDrawer();
    showToast(`Added ${detailState.qty}× ${variant.name} to Tasting Box`);
  });

  document.getElementById('open-cart-btn')?.addEventListener('click', openCartDrawer);
  document.getElementById('close-cart-btn')?.addEventListener('click', closeCartDrawer);
  document.getElementById('cart-backdrop')?.addEventListener('click', closeCartDrawer);
  document.getElementById('checkout-btn')?.addEventListener('click', () => {
    if (detailState.cart.length === 0) {
      showToast('Your Tasting Box is empty!');
      return;
    }
    detailState.cart = [];
    renderCart();
    closeCartDrawer();
    showToast('Order placed! Cold cans shipping soon.');
  });
}

bootDetailPage();
