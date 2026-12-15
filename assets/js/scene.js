/* mokurdy: the scroll-driven three.js story (three r128).
   One renderer, one instanced set of paper sheets. Paper is the "before": in Shipped the sheets tile
   into product screens and flip to show the real interfaces; in Routed they become packets on a route.
   Scroll position is the only timeline. Selection is a scroll position too, so the two cannot disagree.
   Chapters: 0 Loose, 1 Sorted, 2 Shipped, 3 Routed, 4 Filed, 5 Signed. */
(function () {
  'use strict';
  var root = document.documentElement;
  var stage = document.getElementById('story');
  var pin = document.getElementById('pin');
  var canvas = document.getElementById('scene');
  var THREE = window.THREE;
  function noGL() { root.classList.add('no-gl'); }
  if (!stage || !pin || !canvas || !THREE) { noGL(); return; }

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var coarse = window.matchMedia('(pointer: coarse)').matches;
  var LOW = coarse || Math.min(window.innerWidth, window.innerHeight) < 560;
  var N = LOW ? 480 : 960;
  var TAU = Math.PI * 2, DESK = -2.4, SW = 0.42, SH = 0.594;
  var i, k;
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function ease(x) { return x * x * (3 - 2 * x); }
  function back(x) { var c = 1.9; x = clamp01(x) - 1; return 1 + (c + 1) * x * x * x + c * x * x; }

  /* ---------- timeline: a hold per chapter, a morph between holds ---------- */
  var HOLD = [0.3, 0.5, 2.2, 2.8, 0.5, 0.3], GAP = 0.6, START = [], TOTAL = 0;
  for (k = 0; k < 6; k++) { START[k] = TOTAL; TOTAL += HOLD[k] + (k < 5 ? GAP : 0); }

  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) { noGL(); return; }
  root.classList.add('has-gl');
  stage.style.setProperty('--units', TOTAL.toFixed(2));
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, LOW ? 1.5 : 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.shadowMap.enabled = !LOW;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  var scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xeef0f4, 15, 36);
  var camera = new THREE.PerspectiveCamera(32, 1, 0.1, 110);

  var hemi = new THREE.HemisphereLight(0xffffff, 0xb4bccf, 0.92);
  var key = new THREE.DirectionalLight(0xffffff, 0.7);
  key.position.set(-7, 13, 9);
  key.castShadow = !LOW;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -15; key.shadow.camera.right = 15;
  key.shadow.camera.top = 15; key.shadow.camera.bottom = -15;
  key.shadow.camera.near = 1; key.shadow.camera.far = 48;
  key.shadow.bias = -0.0008; key.shadow.normalBias = 0.03;
  scene.add(hemi, key);

  var deskMat = new THREE.ShadowMaterial({ opacity: 0.16 });
  var desk = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), deskMat);
  desk.rotation.x = -Math.PI / 2; desk.position.y = DESK; desk.receiveShadow = true;
  scene.add(desk);

  /* ---------- sheet textures: four kinds of document ---------- */
  function rnd(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function docTexture(kind) {
    var c = document.createElement('canvas'); c.width = 256; c.height = 362;
    var g = c.getContext('2d'), R = rnd(11 + kind * 7), n, y;
    function ink(a) { return 'rgba(14,19,32,' + a + ')'; }
    g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 362);
    g.fillStyle = ink(0.9); g.fillRect(22, 24, kind === 0 ? 64 : 92, 9);
    g.fillStyle = ink(0.35); g.fillRect(22, 38, 40, 4); g.fillRect(184, 26, 50, 4);
    if (kind === 0) {
      g.fillStyle = ink(0.22); g.fillRect(22, 58, 212, 1);
      g.fillStyle = ink(0.4); g.fillRect(22, 74, 72, 4); g.fillRect(22, 84, 50, 4);
      g.fillStyle = ink(0.3);
      for (n = 0; n < 12; n++) { if (n === 7) continue; g.fillRect(22, 110 + n * 13, 120 + Math.floor(R() * 92), 4); }
      g.strokeStyle = ink(0.85); g.lineWidth = 2; g.beginPath(); g.moveTo(26, 306);
      g.bezierCurveTo(44, 270, 56, 330, 72, 296); g.bezierCurveTo(84, 276, 92, 320, 116, 300); g.stroke();
      g.strokeStyle = '#c2361d'; g.lineWidth = 3; g.beginPath(); g.arc(198, 298, 27, 0, TAU); g.stroke();
      g.lineWidth = 1.5; g.beginPath(); g.arc(198, 298, 20, 0, TAU); g.stroke();
      g.fillStyle = '#c2361d'; g.fillRect(184, 295, 28, 5);
    } else if (kind === 1) {
      for (n = 0; n < 5; n++) {
        y = 66 + n * 42;
        g.fillStyle = ink(0.45); g.fillRect(22, y, 44 + Math.floor(R() * 30), 4);
        g.strokeStyle = ink(0.35); g.lineWidth = 1.5; g.strokeRect(22.5, y + 9.5, 211, 22);
        g.fillStyle = ink(0.28); g.fillRect(30, y + 18, 60 + Math.floor(R() * 110), 4);
      }
      for (n = 0; n < 3; n++) {
        g.strokeStyle = ink(0.5); g.strokeRect(22.5 + n * 62, 286.5, 12, 12);
        g.fillStyle = ink(0.3); g.fillRect(40 + n * 62, 290, 32, 4);
      }
      g.fillStyle = '#2238e8'; g.fillRect(86, 288, 9, 9);
      g.save(); g.translate(190, 326); g.rotate(-0.12); g.strokeStyle = '#c2361d'; g.lineWidth = 2.5;
      g.strokeRect(-36, -13, 72, 26); g.fillStyle = '#c2361d'; g.fillRect(-26, -3, 52, 6); g.restore();
    } else if (kind === 2) {
      g.fillStyle = ink(0.88); g.fillRect(22, 52, 212, 16);
      for (n = 0; n < 13; n++) {
        y = 68 + n * 19;
        g.fillStyle = ink(0.16); g.fillRect(22, y + 18, 212, 1);
        g.fillStyle = ink(0.34); g.fillRect(28, y + 7, 36 + Math.floor(R() * 26), 4);
        g.fillRect(104, y + 7, 22 + Math.floor(R() * 20), 4); g.fillRect(158, y + 7, 30, 4);
        g.fillStyle = (n === 3 || n === 9) ? '#c2361d' : '#2238e8';
        g.beginPath(); g.arc(222, y + 9, 3.5, 0, TAU); g.fill();
      }
      g.fillStyle = ink(0.85); g.fillRect(158, 328, 76, 7);
    } else {
      var hs = [58, 92, 46, 112, 74, 98, 54];
      for (n = 0; n < 7; n++) { g.fillStyle = n === 3 ? ink(0.88) : '#2238e8'; g.fillRect(26 + n * 30, 196 - hs[n], 20, hs[n]); }
      g.fillStyle = ink(0.4); g.fillRect(22, 197, 212, 1.5);
      g.lineWidth = 13; g.strokeStyle = ink(0.16); g.beginPath(); g.arc(74, 276, 34, 0, TAU); g.stroke();
      g.strokeStyle = '#2238e8'; g.beginPath(); g.arc(74, 276, 34, -Math.PI / 2, Math.PI * 0.85); g.stroke();
      g.fillStyle = ink(0.32);
      for (n = 0; n < 4; n++) g.fillRect(138, 252 + n * 15, 50 + Math.floor(R() * 44), 4);
    }
    var t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  }

  /* ---------- the four shipped systems: screens made of sheet tiles ---------- */
  var SCR = [
    { cols: 8, rows: 4, url: 'trackingapprovals.vercel.app', src: '/assets/images/work/tracking-dashboard-960.jpg' },
    { cols: 8, rows: 4, url: 'charityngoweb.vercel.app', src: '/assets/images/work/charity-dashboard-960.jpg' },
    { cols: 8, rows: 4, url: 'crmwebapp-xi.vercel.app', src: '/assets/images/work/crm-dashboard-960.jpg' },
    { cols: 3, rows: 4, phone: true, src: '/assets/images/work/habakam-screen-500.jpg' }
  ];
  var TW = SW, TH = 0.525, AT = 2048;
  var REG = [[0, 0, 1024, 640], [1024, 0, 1024, 640], [0, 1024, 1024, 640], [1024, 1024, 384, 640]];
  var tileOf = new Int8Array(N), packOf = new Int16Array(N), tileX = new Float32Array(N), tileY = new Float32Array(N),
      tileD = new Float32Array(N), tileUV = new Float32Array(N * 4);
  for (i = 0; i < N; i++) { tileOf[i] = -1; packOf[i] = -1; }
  var nextId = 1, NPACK = 80;
  SCR.forEach(function (s, j) {
    s.w = s.cols * TW; s.h = s.rows * TH;
    var rg = REG[j], r, c, id;
    for (r = 0; r < s.rows; r++) for (c = 0; c < s.cols; c++) {
      id = nextId++;
      tileOf[id] = j; tileX[id] = (c - (s.cols - 1) / 2) * TW; tileY[id] = ((s.rows - 1) / 2 - r) * TH;
      tileD[id] = (c / s.cols) * 0.5 + (r / s.rows) * 0.2;
      tileUV[id * 4] = (rg[0] + c * rg[2] / s.cols) / AT;
      tileUV[id * 4 + 1] = 1 - (rg[1] + (r + 1) * rg[3] / s.rows) / AT;
      tileUV[id * 4 + 2] = rg[2] / s.cols / AT;
      tileUV[id * 4 + 3] = rg[3] / s.rows / AT;
    }
  });
  for (i = 1; i <= NPACK; i++) packOf[i] = i - 1;

  // one atlas holds the four real screenshots; the back of each tile samples its piece of it
  var atlasCv = document.createElement('canvas'); atlasCv.width = atlasCv.height = AT;
  var actx = atlasCv.getContext('2d');
  REG.forEach(function (rg) {
    actx.fillStyle = '#eef1f6'; actx.fillRect(rg[0], rg[1], rg[2], rg[3]);
    actx.fillStyle = 'rgba(14,19,32,.1)';
    for (var n = 0; n < 6; n++) actx.fillRect(rg[0] + 40, rg[1] + 60 + n * 90, rg[2] * (0.4 + 0.08 * (n % 3)), 34);
  });
  var atlas = new THREE.CanvasTexture(atlasCv);
  atlas.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  SCR.forEach(function (s, j) {
    var im = new Image();
    im.onload = function () {
      var rg = REG[j], sc = Math.max(rg[2] / im.naturalWidth, rg[3] / im.naturalHeight);
      var dw = im.naturalWidth * sc, dh = im.naturalHeight * sc;
      actx.save(); actx.beginPath(); actx.rect(rg[0], rg[1], rg[2], rg[3]); actx.clip();
      actx.drawImage(im, rg[0] + (rg[2] - dw) / 2, rg[1], dw, dh); actx.restore();
      atlas.needsUpdate = true;
    };
    im.src = s.src;
  });
  var shotUniform = { value: atlas };
  function patch(shader) {
    shader.uniforms.uShots = shotUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aTile;\nvarying vec4 vTile;\nvarying float vFaceZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTile = aTile;\nvFaceZ = normal.z;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uShots;\nvarying vec4 vTile;\nvarying float vFaceZ;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nvec3 shotCol = vec3(0.0);\nif (vFaceZ < -0.5 && vTile.z > 0.00001) {\n  shotCol = sRGBToLinear(texture2D(uShots, vTile.xy + vUv * vTile.zw)).rgb;\n  diffuseColor.rgb = vec3(0.0);\n}')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += shotCol;');
  }

  /* ---------- instances ---------- */
  var K = 4, per = N / K;
  var baseGeo = new THREE.BoxGeometry(SW, SH, 0.006);
  var meshes = [];
  for (k = 0; k < K; k++) {
    var arr = new Float32Array(per * 4);
    for (i = k; i < N; i += K) arr.set(tileUV.subarray(i * 4, i * 4 + 4), ((i / K) | 0) * 4);
    var g0 = baseGeo.clone();
    g0.setAttribute('aTile', new THREE.InstancedBufferAttribute(arr, 4));
    var mat = new THREE.MeshStandardMaterial({ map: docTexture(k), roughness: 0.92, metalness: 0 });
    mat.onBeforeCompile = patch;
    var mesh = new THREE.InstancedMesh(g0, mat, per);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = mesh.receiveShadow = !LOW;
    mesh.frustumCulled = false;
    scene.add(mesh); meshes.push(mesh);
  }

  var R0 = rnd(20260112);
  var r1 = new Float32Array(N), r2 = new Float32Array(N), r3 = new Float32Array(N),
      r4 = new Float32Array(N), r5 = new Float32Array(N), r6 = new Float32Array(N),
      delay = new Float32Array(N), cls = new Uint8Array(N), slot = new Uint16Array(N);
  var tint = [new THREE.Color('#ffffff'), new THREE.Color('#d6dbe6'), new THREE.Color('#2238e8'), new THREE.Color('#d2452c')];
  tint.forEach(function (c) { c.convertSRGBToLinear(); });
  var order = [];
  for (i = 0; i < N; i++) {
    r1[i] = R0(); r2[i] = R0(); r3[i] = R0(); r4[i] = R0(); r5[i] = R0(); r6[i] = R0();
    delay[i] = 0.62 * R0() + 0.38 * (i / N);
    var cc = R0(); cls[i] = cc < 0.016 ? 3 : cc < 0.095 ? 2 : cc < 0.17 ? 1 : 0;
    if (i === 0) cls[i] = 0;
    meshes[i % K].setColorAt((i / K) | 0, tint[cls[i]]);
    order.push(i);
  }
  meshes.forEach(function (m) { m.instanceColor.needsUpdate = true; });
  order.sort(function (a, b) { return (cls[b] - cls[a]) || (r1[a] - r1[b]); });
  order.forEach(function (id, s) { slot[id] = s; });

  /* ---------- device bodies for the screens ---------- */
  function barTexture(url) {
    var c = document.createElement('canvas'); c.width = 512; c.height = 36;
    function draw() {
      var g = c.getContext('2d');
      g.fillStyle = '#10162a'; g.fillRect(0, 0, 512, 36);
      g.fillStyle = '#3a4568'; [16, 32, 48].forEach(function (x) { g.beginPath(); g.arc(x, 18, 4.5, 0, TAU); g.fill(); });
      g.fillStyle = '#1c2542'; g.fillRect(96, 7, 320, 22);
      g.fillStyle = '#b4bdd6'; g.font = '500 15px "IBM Plex Mono", ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(url, 256, 19);
    }
    draw();
    var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { draw(); t.needsUpdate = true; });
    return t;
  }
  var bodies = [], slabs = [];
  SCR.forEach(function (s, j) {
    var grp = new THREE.Group(), barH = s.phone ? 0.2 : 0.26, pad = 0.07;
    var slab = new THREE.Mesh(new THREE.BoxGeometry(s.w + pad * 2, s.h + pad * 2 + barH, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x060a14, roughness: 0.8, emissive: 0x2238e8, emissiveIntensity: 0 }));
    slab.position.set(0, barH / 2, -0.055); slab.castShadow = !LOW; slab.userData.sys = j;
    grp.add(slab);
    var top = s.phone
      ? new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.05), new THREE.MeshBasicMaterial({ color: 0x3a4568 }))
      : new THREE.Mesh(new THREE.PlaneGeometry(s.w, barH - 0.04), new THREE.MeshBasicMaterial({ map: barTexture(s.url) }));
    top.position.set(0, s.h / 2 + barH / 2 + 0.01, -0.012);
    grp.add(top);
    grp.visible = false; scene.add(grp); bodies.push(grp); slabs.push(slab);
  });

  /* ---------- the route: a line through five stations ---------- */
  var RY = DESK + 0.075;
  // six stops, oldest first: school, Halabja Glory, Five One Labs, Bed Art Group, Islamic Relief, HTS-HQ
  var STN = [[-7.6, 2.3], [-4.6, -1.4], [-1.6, 2.0], [1.5, -1.6], [4.6, 1.8], [7.6, -1.1]], NSEG = STN.length - 1;
  var rpts = [new THREE.Vector3(-12.2, RY, 0.6)];
  STN.forEach(function (p) { rpts.push(new THREE.Vector3(p[0], RY, p[1])); });
  rpts.push(new THREE.Vector3(12.4, RY, 0.8));
  var curve = new THREE.CatmullRomCurve3(rpts, false, 'catmullrom', 0.5);
  var LUT = 400, lutP = new Float32Array((LUT + 1) * 3), lutT = new Float32Array((LUT + 1) * 3), tv = new THREE.Vector3();
  for (i = 0; i <= LUT; i++) {
    curve.getPointAt(i / LUT, tv); lutP[i * 3] = tv.x; lutP[i * 3 + 1] = tv.y; lutP[i * 3 + 2] = tv.z;
    curve.getTangentAt(i / LUT, tv); lutT[i * 3] = tv.x; lutT[i * 3 + 1] = tv.y; lutT[i * 3 + 2] = tv.z;
  }
  function sample(u, p, t) {
    var x = Math.max(0, Math.min(0.99999, u)) * LUT, a = x | 0, f = x - a, b = a + 1;
    p.set(lutP[a * 3] + (lutP[b * 3] - lutP[a * 3]) * f, lutP[a * 3 + 1] + (lutP[b * 3 + 1] - lutP[a * 3 + 1]) * f, lutP[a * 3 + 2] + (lutP[b * 3 + 2] - lutP[a * 3 + 2]) * f);
    if (t) t.set(lutT[a * 3] + (lutT[b * 3] - lutT[a * 3]) * f, lutT[a * 3 + 1] + (lutT[b * 3 + 1] - lutT[a * 3 + 1]) * f, lutT[a * 3 + 2] + (lutT[b * 3 + 2] - lutT[a * 3 + 2]) * f).normalize();
  }
  var stU = STN.map(function (p) {
    var best = 0, bd = 1e9;
    for (var n = 0; n <= LUT; n++) { var dx = lutP[n * 3] - p[0], dz = lutP[n * 3 + 2] - p[1], d = dx * dx + dz * dz; if (d < bd) { bd = d; best = n; } }
    return best / LUT;
  });
  var NS = 300, bedPos = new Float32Array((NS + 1) * 6), bedNrm = new Float32Array((NS + 1) * 6), bedIdx = [], bp = new THREE.Vector3(), bt = new THREE.Vector3();
  for (i = 0; i <= NS; i++) {
    sample(i / NS, bp, bt);
    var sxn = bt.z, szn = -bt.x, sl = Math.sqrt(sxn * sxn + szn * szn) || 1; sxn /= sl; szn /= sl;
    bedPos.set([bp.x + sxn * 0.5, DESK + 0.022, bp.z + szn * 0.5, bp.x - sxn * 0.5, DESK + 0.022, bp.z - szn * 0.5], i * 6);
    bedNrm.set([0, 1, 0, 0, 1, 0], i * 6);
    if (i < NS) bedIdx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  var bedGeo = new THREE.BufferGeometry();
  bedGeo.setAttribute('position', new THREE.BufferAttribute(bedPos, 3));
  bedGeo.setAttribute('normal', new THREE.BufferAttribute(bedNrm, 3));
  bedGeo.setIndex(bedIdx);
  var bed = new THREE.Mesh(bedGeo, new THREE.MeshStandardMaterial({ color: 0x10162a, roughness: 0.95 }));
  bed.receiveShadow = !LOW; bed.frustumCulled = false;
  var lineMat = new THREE.MeshBasicMaterial({ color: 0x2238e8 });
  var poleMat = new THREE.MeshBasicMaterial({ color: 0x0e1320 });
  var tubeGeo = new THREE.TubeGeometry(curve, NS, 0.05, 6, false);
  var tube = new THREE.Mesh(tubeGeo, lineMat); tube.frustumCulled = false;
  var routeGroup = new THREE.Group(); routeGroup.add(bed, tube); routeGroup.visible = false; scene.add(routeGroup);
  var stations = STN.map(function (p) {
    var grp = new THREE.Group(); grp.position.set(p[0], DESK, p[1]);
    var disc = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.07, 40), new THREE.MeshStandardMaterial({ color: 0xfbfcfe, roughness: 0.7 }));
    disc.position.y = 0.075; disc.castShadow = !LOW;
    var ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.03, 8, 56), lineMat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.09;
    var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.5, 6), poleMat); pole.position.y = 0.85;
    grp.add(disc, ring, pole); grp.userData.ring = ring; grp.scale.setScalar(0.0001);
    routeGroup.add(grp); return grp;
  });
  var traveler = new THREE.Group();
  traveler.add(new THREE.Mesh(new THREE.SphereGeometry(0.15, 24, 16), lineMat));
  var halo = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.3, 48), new THREE.MeshBasicMaterial({ color: 0x2238e8, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
  halo.rotation.x = -Math.PI / 2; halo.position.y = -0.1; traveler.add(halo);
  routeGroup.add(traveler);

  /* ---------- formations: each writes P, Q and the scale SCX/SCY for sheet n ---------- */
  var P = new THREE.Vector3(), Q = new THREE.Quaternion(), SCX = 1, SCY = 1;
  var E = new THREE.Euler(), T = new THREE.Vector3(), B = new THREE.Vector3(), Nn = new THREE.Vector3(),
      UP = new THREE.Vector3(0, 1, 0), YAX = new THREE.Vector3(0, 1, 0), MB = new THREE.Matrix4(), QT = new THREE.Quaternion();
  var wide = 1;
  var COLS = LOW ? 20 : 30, ROWS = N / COLS;
  var SP = [], SQ = [], SS = [1, 1, 1, 1], foc = [1, 0, 0, 0], shipReveal = 0;
  for (k = 0; k < 4; k++) { SP.push(new THREE.Vector3()); SQ.push(new THREE.Quaternion()); }

  function loose(n, t) {
    var a = r1[n] * TAU + t * (0.03 + 0.09 * r4[n]);
    var rad = 0.7 + Math.pow(r2[n], 0.8) * 3.5;
    P.set(Math.cos(a) * rad * 1.15 + 4.1 * wide, -1.7 + r3[n] * 5.0 + Math.sin(t * 0.5 + r5[n] * TAU) * 0.22, Math.sin(a) * rad * 0.9 - 0.6);
    E.set(r5[n] * TAU + t * (0.1 + 0.3 * r6[n]), r6[n] * TAU + t * (0.08 + 0.24 * r1[n]), r2[n] * TAU + t * 0.07);
    Q.setFromEuler(E); SCX = SCY = 1;
  }
  function sorted(n) {
    var s = slot[n], col = (s / ROWS) | 0, row = s % ROWS;
    P.set((col - (COLS - 1) / 2) * 0.5, DESK + 0.012 + r3[n] * 0.004, 5.4 - row * 0.68);
    E.set(-Math.PI / 2, 0, (r4[n] - 0.5) * 0.05); Q.setFromEuler(E); SCX = SCY = 1;
  }
  function shipped(n) {
    var j = tileOf[n];
    if (j < 0) { sorted(n); return; }
    var s = SS[j], a = Math.PI * ease(clamp01((shipReveal * 1.6 - tileD[n]) / 0.9));
    P.set(tileX[n] * s, tileY[n] * s, (Math.sin(a) * 0.25 + 0.004) * s).applyQuaternion(SQ[j]).add(SP[j]);
    Q.copy(SQ[j]).multiply(QT.setFromAxisAngle(YAX, a));
    SCX = s; SCY = s * TH / SH;
  }
  function routed(n, t) {
    var q = packOf[n];
    if (q < 0) { sorted(n); SCX = SCY = 0.15; return; }      // the floor of documents shrinks to a dot grid, like map paper
    var u = (q / NPACK + t * 0.012) % 1, hop = 0;
    sample(u, P, T);
    B.crossVectors(T, UP).normalize(); Nn.crossVectors(B, T).normalize();
    for (var s = 0; s < STN.length; s++) { var du = (u - stU[s]) / 0.012; hop += Math.exp(-du * du); }
    P.addScaledVector(B, 0.24); P.y = DESK + 0.1 + hop * 0.22;
    MB.makeBasis(B, T, Nn); Q.setFromRotationMatrix(MB);
    SCX = SCY = 0.42 * Math.min(1, u / 0.04, (1 - u) / 0.04);
  }
  function filed(n, t) {
    var d = n % 5, j = (n / 5) | 0, cnt = N / 5;
    var wave = ((t * 24 + d * 61) % (cnt + 70)) - 35, dj = j - wave;
    var g = Math.exp(-(dj * dj) / 90);
    P.set((d - 2) * 1.55, DESK + SH / 2 + 0.02 + g * 0.17, 3.4 - j * (12.5 / cnt));
    E.set(-0.2 - 0.95 * g, (r4[n] - 0.5) * 0.05, (r5[n] - 0.5) * 0.03); Q.setFromEuler(E); SCX = SCY = 1;
  }
  function signed(n, t) {
    var bx = 2.7 * wide;
    if (n === 0) {
      P.set(bx - 0.15, DESK + 2.5 + Math.sin(t * 0.9) * 0.06, 0.9);
      E.set(-0.16 + Math.sin(t * 0.7) * 0.03, -0.34 * wide, 0.05); Q.setFromEuler(E); SCX = SCY = 2.3; return;
    }
    var s = n & 3, l = n >> 2;
    P.set(bx + (s & 1 ? 0.33 : -0.33), DESK + 0.01 + l * (1.2 / per), (s & 2 ? 0.465 : -0.465));
    E.set(-Math.PI / 2, 0, (r4[n] - 0.5) * 0.014); Q.setFromEuler(E); SCX = SCY = 1.5;
  }
  var forms = [loose, sorted, shipped, routed, filed, signed];

  // where each screen sits: one is presented, the others wait in a dock on the floor
  var DOCK_X = [0.1, 1.8, 3.5, 4.75], DOCK_XN = [-2.3, -0.65, 1.0, 2.25];
  function layoutScreens() {
    for (var j = 0; j < 4; j++) {
      var f = ease(foc[j]), nr = 1 - wide;
      var ds = 0.42, fs = wide > 0.5 ? (SCR[j].phone ? 1.45 : 1.36) : 1.45;
      var dx = wide > 0.5 ? DOCK_X[j] : DOCK_XN[j], fx = 2.45 * wide;
      var dy = DESK + 0.03 + SCR[j].h * ds / 2, fy = 0.8 - 0.45 * nr;
      SS[j] = ds + (fs - ds) * f;
      SP[j].set(dx + (fx - dx) * f, dy + (fy - dy) * f, 2.4 + (0.9 - 2.4) * f + Math.sin(Math.PI * f) * 1.3);
      E.set(-0.03, -0.14 * f * wide, 0); SQ[j].setFromEuler(E);
    }
  }
  function uCur(h) {
    var s = clamp01(h) * NSEG, a = Math.min(NSEG - 1, Math.floor(s)), f = ease(clamp01(((s - a) - 0.3) / 0.4));
    return stU[a] + (stU[a + 1] - stU[a]) * f;
  }
  var CAM = [[0, 0.8, 16.0, 0, 0.5, 0], [0, 4.0, 12.0, 0, -1.0, -2.5], [0, 0.15, 14.5, 0, 0.4, 0], null, [3.2, 4.2, 12.0, 0.4, -0.6, -2.5], [0, 0.6, 11.0, 0, -0.5, 0]];
  var C3 = new THREE.Vector3();
  function camFor(ch, h, o) {
    if (ch === 3) {
      sample(uCur(h), C3);
      o[0] = C3.x + 1.2 * wide; o[1] = 6.6; o[2] = C3.z + 12.8; o[3] = C3.x - 3.3 * wide; o[4] = -0.2; o[5] = C3.z - 0.6;
    } else { var c = CAM[ch]; o[0] = c[0] * wide; o[1] = c[1]; o[2] = c[2]; o[3] = c[3] * wide; o[4] = c[4]; o[5] = c[5]; }
  }

  /* ---------- DOM that follows the scene ---------- */
  var chapters = [].slice.call(pin.querySelectorAll('.chapter'));
  var railBtns = [].slice.call(pin.querySelectorAll('.rail button'));
  var cue = pin.querySelector('.cue');
  var sysTabs = [].slice.call(pin.querySelectorAll('.sys__tab')), sysPanes = [].slice.call(pin.querySelectorAll('.sys__pane'));
  var stopPanes = [].slice.call(pin.querySelectorAll('.stop')), yearTags = [].slice.call(pin.querySelectorAll('.tag3d[data-year]'));
  function total() { return Math.max(1, stage.offsetHeight - pin.offsetHeight); }
  function barH() { return parseFloat(getComputedStyle(pin).top) || 0; }
  function scrollToHold(ch, h) {
    var top = stage.getBoundingClientRect().top + window.pageYOffset - barH() + total() * (START[ch] + HOLD[ch] * h) / TOTAL;
    window.scrollTo({ top: top, behavior: reduce ? 'auto' : 'smooth' });
  }
  function goChapter(ch) { scrollToHold(ch, ch === 2 ? 0.125 : ch === 3 ? 0.02 : 0.5); }
  railBtns.forEach(function (b) { b.addEventListener('click', function () { goChapter(+b.getAttribute('data-k')); }); });
  // links that jump inside the story; without the scene they stay ordinary links to the sections below
  [].slice.call(pin.querySelectorAll('[data-goto]')).forEach(function (b) {
    b.addEventListener('click', function (e) { e.preventDefault(); goChapter(+b.getAttribute('data-goto')); });
  });
  var curSys = -1, curStop = -1;
  function setSys(j) {
    if (j === curSys) return; curSys = j;
    sysTabs.forEach(function (t, n) { t.setAttribute('aria-selected', n === j ? 'true' : 'false'); });
    sysPanes.forEach(function (p, n) { p.hidden = n !== j; });
  }
  function setStop(j) {
    if (j === curStop) return; curStop = j;
    stopPanes.forEach(function (p, n) { p.hidden = n !== j; });
    yearTags.forEach(function (t, n) { t.classList.toggle('is-on', n === j); });
  }
  setSys(0); setStop(0);
  sysTabs.forEach(function (t, n) { t.addEventListener('click', function () { scrollToHold(2, (n + 0.5) / 4); }); });
  yearTags.forEach(function (t, n) { t.addEventListener('click', function () { scrollToHold(3, n / NSEG); }); });

  var px = 0, py = 0, sx = 0, sy = 0, pointerIn = false, inShip = false, hoverSys = -1;
  var ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  if (!coarse && !reduce) {
    pin.addEventListener('pointermove', function (e) {
      var r = pin.getBoundingClientRect();
      px = ((e.clientX - r.left) / r.width) * 2 - 1; py = -(((e.clientY - r.top) / r.height) * 2 - 1); pointerIn = true;
    });
    pin.addEventListener('pointerleave', function () { pointerIn = false; });
  }
  // a click on a device selects that system. Hover only highlights: nothing moves under the pointer.
  pin.addEventListener('click', function (e) {
    if (!inShip || (e.target.closest && e.target.closest('button,a'))) return;
    var r = pin.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
    ray.setFromCamera(ndc, camera);
    var hit = ray.intersectObjects(slabs, false)[0];
    if (hit) scrollToHold(2, (hit.object.userData.sys + 0.5) / 4);
  });

  function applyDesk() {
    var night = root.getAttribute('data-desk') === 'night';
    var cs = getComputedStyle(root);
    scene.fog.color.set(cs.getPropertyValue('--paper').trim() || '#eef0f4');
    lineMat.color.set(cs.getPropertyValue('--carbon').trim() || '#2238e8');
    halo.material.color.copy(lineMat.color);
    poleMat.color.set(cs.getPropertyValue('--ink').trim() || '#0e1320');
    hemi.intensity = night ? 0.5 : 0.92; hemi.groundColor.set(night ? 0x1a2238 : 0xb4bccf);
    key.intensity = night ? 0.62 : 0.7; key.color.set(night ? 0xfff0dc : 0xffffff);
    deskMat.opacity = night ? 0.5 : 0.16;
  }
  applyDesk();
  document.addEventListener('deskchange', applyDesk);

  function resize() {
    var w = pin.clientWidth, h = pin.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    wide = Math.max(0, Math.min(1, (camera.aspect - 0.9) / 0.5));
  }
  if (window.ResizeObserver) new ResizeObserver(resize).observe(pin); else window.addEventListener('resize', resize);
  resize();

  /* ---------- frame ---------- */
  var PA = new THREE.Vector3(), QA = new THREE.Quaternion(), S3 = new THREE.Vector3(), MX = new THREE.Matrix4(),
      V = new THREE.Vector3(), D = new THREE.Vector3(), O = new THREE.Vector3(), LOOK = new THREE.Vector3(), W3 = new THREE.Vector3(),
      QS = new THREE.Quaternion(), AX = new THREE.Vector3(), CR = new THREE.Vector3(), CU = new THREE.Vector3(), LP = new THREE.Vector3();
  var CA = [0, 0, 0, 0, 0, 0], CB = [0, 0, 0, 0, 0, 0];
  var uT = 0, uS = 0, time = 0, last = 0, running = false, visible = true, lastK = -1, lensX = 0.4, lensY = 0.1,
      stScale = STN.map(function () { return 0; }), ringS = STN.map(function () { return 1; });

  function place(el, wx, wy, wz, w) {
    if (w <= 0.01) { if (el.style.visibility !== 'hidden') { el.style.opacity = '0'; el.style.visibility = 'hidden'; } return; }
    W3.set(wx, wy, wz).project(camera);
    el.style.visibility = 'visible'; el.style.opacity = w.toFixed(2);
    el.style.transform = 'translate(' + ((W3.x * 0.5 + 0.5) * pin.clientWidth).toFixed(1) + 'px,' + ((-W3.y * 0.5 + 0.5) * pin.clientHeight).toFixed(1) + 'px) translate(-50%,-100%)';
  }

  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    if (!reduce) time += dt;
    uT = clamp01((barH() - stage.getBoundingClientRect().top) / total()) * TOTAL;
    uS = reduce ? uT : uS + (uT - uS) * (1 - Math.exp(-dt * 7));

    // where are we: chapter ka holding (m = 0), or morphing from ka to ka + 1
    var ka = 5, m = 0, h = 1, c, n, j;
    for (c = 0; c < 6; c++) {
      if (uS <= START[c] + HOLD[c] || c === 5) { ka = c; m = 0; h = clamp01((uS - START[c]) / HOLD[c]); break; }
      if (uS < START[c + 1]) { ka = c; m = (uS - START[c] - HOLD[c]) / GAP; h = 1; break; }
    }
    var kb = Math.min(5, ka + 1);
    var ship = ka === 2 ? (m > 0 ? 1 - m : 1) : (ka === 1 ? m : 0);
    var route = ka === 3 ? (m > 0 ? 1 - m : 1) : (ka === 2 ? m : 0);
    inShip = ka === 2 && m === 0;

    // Shipped: which system is presented is a function of scroll
    var sel = ka === 2 ? Math.min(3, Math.floor(h * 4)) : (ka < 2 ? 0 : 3);
    if (ka === 1 || ka === 2) setSys(sel);
    for (j = 0; j < 4; j++) { var ft = j === sel ? 1 : 0; foc[j] = reduce ? ft : foc[j] + (ft - foc[j]) * (1 - Math.exp(-dt * 5)); }
    shipReveal = (ka === 2 && m > 0) ? clamp01(1 - m * 2.4) : clamp01((ship - 0.5) / 0.5);
    var bodyA = (ka === 2 && m > 0) ? ease(clamp01(1 - m * 2.2)) : ease(clamp01((ship - 0.3) / 0.45));
    if (ship > 0) layoutScreens();
    for (j = 0; j < 4; j++) {
      bodies[j].visible = bodyA > 0.01;
      if (bodies[j].visible) { bodies[j].position.copy(SP[j]); bodies[j].quaternion.copy(SQ[j]); bodies[j].scale.setScalar(SS[j] * bodyA); }
    }

    // Routed: the marker and the camera travel stop to stop
    var hh = ka === 3 ? h : (ka < 3 ? 0 : 1), s4 = clamp01(hh) * NSEG, sa = Math.min(NSEG - 1, Math.floor(s4));
    var stopNow = (s4 - sa) < 0.5 ? sa : sa + 1;
    if (ka === 2 || ka === 3) setStop(stopNow);
    routeGroup.visible = route > 0.001;
    if (routeGroup.visible) {
      var ra = ease(route), ph = (time * 0.9) % 1;
      bedGeo.setDrawRange(0, Math.floor(ra * NS) * 6); tubeGeo.setDrawRange(0, Math.floor(ra * NS) * 36);
      for (n = 0; n < STN.length; n++) {
        var ap = back(clamp01((ra * 1.25 - stU[n]) / 0.14));
        ringS[n] += ((n === stopNow ? 1.45 : 1) - ringS[n]) * (1 - Math.exp(-dt * 8));
        stations[n].scale.setScalar(Math.max(0.0001, ap));
        stations[n].userData.ring.scale.setScalar(ringS[n] + (n === stopNow && !reduce ? Math.sin(time * 3) * 0.05 : 0));
        stScale[n] = ap;
      }
      sample(uCur(hh), LP); traveler.position.set(LP.x, RY + 0.2, LP.z);
      traveler.scale.setScalar(Math.max(0.0001, clamp01((route - 0.8) / 0.2)));
      halo.scale.setScalar(1 + (reduce ? 0.2 : ph) * 1.2); halo.material.opacity = reduce ? 0.4 : 0.55 * (1 - ph);
    } else { for (n = 0; n < STN.length; n++) stScale[n] = 0; }

    // camera: blend the two chapter cameras, then frame for narrow screens
    camFor(ka, h, CA);
    var ce = 0;
    if (m > 0) { camFor(kb, 0, CB); ce = ease(m); for (n = 0; n < 6; n++) CA[n] += (CB[n] - CA[n]) * ce; }
    var fit = Math.max(1, Math.min(2.0, 1.15 / camera.aspect)), narrow = 1 - wide;
    scene.fog.near = 15 * fit; scene.fog.far = 36 * fit;
    var sideA = (ka === 0 || ka === 5) ? 1 : 0, sideB = (kb === 0 || kb === 5) ? 1 : 0, side = sideA + (sideB - sideA) * ce;
    var drop = (side * 2.7 - (1 - side) * 1.6) * narrow;
    sx += (px * (pointerIn ? 1 : 0) - sx) * (1 - Math.exp(-dt * 4)); sy += (py * (pointerIn ? 1 : 0) - sy) * (1 - Math.exp(-dt * 4));
    LOOK.set(CA[3], CA[4] - drop, CA[5]);
    camera.position.set(LOOK.x + (CA[0] - CA[3]) * fit + sx * 0.6, CA[4] + (CA[1] - CA[4]) * fit + sy * 0.3 - drop * 0.4, LOOK.z + (CA[2] - CA[5]) * fit);
    camera.lookAt(LOOK); camera.updateMatrixWorld();

    // hero: a lens of order. It follows the pointer, or drifts on its own.
    var lens = ka === 0 ? 1 - m : 0;
    if (lens > 0) {
      var tx = pointerIn ? px : (0.42 * wide + 0.17 * Math.sin(time * 0.31));
      var ty = pointerIn ? py : (0.08 + 0.42 * narrow + 0.26 * Math.sin(time * 0.23 + 1) * (1 - 0.5 * narrow));
      lensX += (tx - lensX) * (1 - Math.exp(-dt * 5)); lensY += (ty - lensY) * (1 - Math.exp(-dt * 5));
      O.copy(camera.position); D.set(lensX, lensY, 0.5).unproject(camera).sub(O).normalize();
      CR.set(1, 0, 0).applyQuaternion(camera.quaternion); CU.set(0, 1, 0).applyQuaternion(camera.quaternion);
    }

    var fa = forms[ka], fb = forms[kb];
    for (i = 0; i < N; i++) {
      var e = m <= 0 ? 0 : m >= 1 ? 1 : ease(clamp01((m - delay[i] * 0.45) / 0.55));
      if (e <= 0) { fa(i, time); }
      else if (e >= 1) { fb(i, time); }
      else {
        fa(i, time); PA.copy(P); QA.copy(Q); var ax = SCX, ay = SCY;
        fb(i, time);
        var still = PA.distanceToSquared(P) < 0.0004;
        var arc = (reduce || still) ? 0 : Math.sin(Math.PI * e);
        P.lerpVectors(PA, P, e); P.y += arc * (0.5 + r2[i] * 1.5);
        Q.copy(QA.slerp(Q, e));
        if (arc > 0) { AX.set(r1[i] - 0.5, r3[i] - 0.5, r5[i] - 0.5).normalize(); Q.multiply(QS.setFromAxisAngle(AX, arc * (r6[i] - 0.5) * 4)); }
        SCX = ax + (SCX - ax) * e; SCY = ay + (SCY - ay) * e;
      }
      if (lens > 0) {
        V.subVectors(P, O); var pr = V.dot(D);
        if (pr > 0) {
          V.addScaledVector(D, -pr); var dl = V.length();
          if (dl < 2.3) {
            var q = ease(clamp01(1.25 * (1 - dl / 2.3))) * lens;
            var ox = V.dot(CR), oy = V.dot(CU);
            P.addScaledVector(CR, (Math.round(ox / 0.5) * 0.5 - ox) * q); P.addScaledVector(CU, (Math.round(oy / 0.68) * 0.68 - oy) * q);
            Q.slerp(camera.quaternion, q);
          }
        }
      }
      S3.set(SCX, SCY, 1); MX.compose(P, Q, S3);
      meshes[i % K].setMatrixAt((i / K) | 0, MX);
    }
    for (n = 0; n < K; n++) meshes[n].instanceMatrix.needsUpdate = true;

    // device hover: highlight only
    if (inShip && pointerIn) {
      ndc.set(px, py); ray.setFromCamera(ndc, camera);
      var hv = ray.intersectObjects(slabs, false)[0], hs = hv ? hv.object.userData.sys : -1;
      if (hs !== hoverSys) { hoverSys = hs; pin.style.cursor = hs >= 0 ? 'pointer' : ''; slabs.forEach(function (sl, idx) { sl.material.emissiveIntensity = idx === hs ? 0.9 : 0; }); }
    } else if (hoverSys !== -1) { hoverSys = -1; pin.style.cursor = ''; slabs.forEach(function (sl) { sl.material.emissiveIntensity = 0; }); }

    renderer.render(scene, camera);

    // copy, rail and labels follow the same numbers
    for (c = 0; c < chapters.length; c++) {
      var w = c === ka ? (m > 0 ? clamp01(1 - m / 0.3) : 1) : (c === kb && m > 0 ? clamp01((m - 0.7) / 0.3) : 0), el = chapters[c];
      if (el._w !== w) {
        el._w = w; el.style.opacity = w.toFixed(3);
        el.style.transform = reduce ? 'none' : 'translateY(' + ((c === ka ? -1 : 1) * (1 - w) * 18).toFixed(1) + 'px)';
        el.style.pointerEvents = w > 0.6 ? 'auto' : 'none';
        if (w > 0.6) el.removeAttribute('inert'); else el.setAttribute('inert', '');
      }
    }
    if (cue) { var cw = clamp01(1 - uS * 4).toFixed(2); if (cue.style.opacity !== cw) cue.style.opacity = cw; }
    var kNow = m < 0.5 ? ka : kb;
    if (kNow !== lastK) {
      lastK = kNow;
      railBtns.forEach(function (bt, bi) { if (bi === kNow) bt.setAttribute('aria-current', 'true'); else bt.removeAttribute('aria-current'); });
    }
    var w3 = clamp01((route - 0.75) / 0.25);
    for (n = 0; n < yearTags.length; n++) {
      var tw = w3 * clamp01(stScale[n]);
      if (tw > 0 && n !== stopNow) {   // keep the copy column and the screen edges clear (x in clip space, -1 to 1)
        W3.set(STN[n][0], DESK + 1.72, STN[n][1]).project(camera);
        if (wide > 0.5 ? (W3.x < 0.02 || W3.x > 0.78) : (W3.x < -0.8 || W3.x > 0.8)) tw = 0;
      }
      place(yearTags[n], STN[n][0], DESK + 1.72, STN[n][1], tw);
      yearTags[n].style.pointerEvents = w3 > 0.6 ? 'auto' : 'none';
    }
  }

  function start() { if (running || !visible || document.hidden) return; running = true; last = performance.now(); requestAnimationFrame(frame); }
  function stop() { running = false; }
  if (window.IntersectionObserver) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) start(); else stop(); }, { rootMargin: '120px' }).observe(stage);
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); stop(); });
  canvas.addEventListener('webglcontextrestored', start);
  start();
})();
