/* Paper to system: the scroll-driven story, realistic edition (three r128).

   Motion. Paper moves the way paper moves: gusts lift sheets off the desk, they glide and swing down like
   falling leaves, bend in the air and settle flat with a little curl. Between chapters every sheet flies on
   a lifted, swaying path with flutter and flex, then lands and slides to a stop. The pointer is a breath of
   air that pushes nearby sheets around.

   Rendering. Physically based: a studio environment for soft fill and reflections, a key light (a desk lamp
   at night) with soft shadows, paper that is slightly translucent and fibrous, metal device bodies on stands,
   real product screens, depth of field focused on the subject, a gentle tone curve and film grain.

   Pacing. Every unit of scroll moves the scene by a similar amount: chapter holds keep a slow camera drift,
   systems and route stops advance continuously with scroll, and the picture follows the scroll through a
   spring with a speed limit, so nothing stalls and nothing races to catch up. Big jumps cut instead. */
(function () {
  'use strict';
  var root = document.documentElement;
  var stage = document.getElementById('prototype') || document.getElementById('story');
  var pin = document.getElementById('pin');
  var canvas = document.getElementById('scene');
  var view = document.getElementById('view') || (canvas && canvas.parentElement);
  var THREE = window.THREE;
  function noGL() { root.classList.add('no-gl'); }
  if (!stage || !pin || !canvas || !view || !THREE) { noGL(); return; }

  var params = new URLSearchParams(window.location.search);
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var coarse = window.matchMedia('(pointer: coarse)').matches;
  var LOW = coarse || Math.min(window.innerWidth, window.innerHeight) < 560;
  var N = LOW ? 480 : 960;
  var TAU = Math.PI * 2, DESK = -2.4, SW = 0.42, SH = 0.594;
  var i, j, k, n;
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function smooth(x) { x = clamp01(x); return x * x * (3 - 2 * x); }
  function smoother(x) { x = clamp01(x); return x * x * x * (x * (x * 6 - 15) + 10); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function lin(hex) { return new THREE.Color(hex).convertSRGBToLinear(); }
  function hash(a, b) { var x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); }
  function rnd(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /* ---------------------------------------------------------------- DOM and timeline */
  var chapters = [].slice.call(pin.querySelectorAll('.chapter'));
  var railBtns = [].slice.call(pin.querySelectorAll('.rail button'));
  var sysTabs = [].slice.call(pin.querySelectorAll('.sys__tab')), sysPanes = [].slice.call(pin.querySelectorAll('.sys__pane'));
  var stopPanes = [].slice.call(pin.querySelectorAll('.stop')), yearTags = [].slice.call(pin.querySelectorAll('.tag3d[data-year]'));
  var cue = pin.querySelector('.cue');
  var hudForm = document.getElementById('hud-form'), hudN = document.getElementById('hud-n'), hudM = document.getElementById('hud-m');
  var NAMES = ['Loose', 'Sorted', 'Shipped', 'Routed', 'Filed', 'Signed'];
  var NSYS = 4, NST = Math.max(2, yearTags.length || stopPanes.length || 6);
  var SHOTS = (stage.getAttribute('data-shots') || 'img/tracking.jpg,img/charity.jpg,img/crm.jpg,img/habakam.jpg').split(',');

  // One unit of the timeline is the same scroll distance everywhere (CSS: --unit). Moves between chapters take
  // one unit; inside Shipped and Routed each system or stop has a short dwell and a longer move.
  var MOVE = 1.0, DW_S = 0.25, SW_S = 0.65, DW_R = 0.22, MV_R = 0.45;
  var HOLD = [0.5, 0.45, NSYS * DW_S + (NSYS - 1) * SW_S, NST * DW_R + (NST - 1) * MV_R, 0.5, 0.55];
  var START = [], TOTAL = 0;
  for (k = 0; k < 6; k++) { START[k] = TOTAL; TOTAL += HOLD[k] + (k < 5 ? MOVE : 0); }
  function stepAt(x, count, dwell, move) {            // which item, and how far into the move to the next one
    var period = dwell + move, a = Math.floor(Math.max(0, x) / period);
    if (a >= count - 1) return [count - 1, 0];
    var r = x - a * period;
    return [a, r <= dwell ? 0 : (r - dwell) / move];
  }
  function holdOf(ch, item) {                          // hold position (0-1) at the middle of an item's dwell
    if (ch === 2) return (item * (DW_S + SW_S) + DW_S / 2) / HOLD[2];
    if (ch === 3) return (item * (DW_R + MV_R) + DW_R / 2) / HOLD[3];
    return 0.5;
  }

  /* ---------------------------------------------------------------- renderer, quality */
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (e) { noGL(); return; }
  root.classList.add('has-gl');
  stage.style.setProperty('--units', TOTAL.toFixed(2));
  renderer.physicallyCorrectLights = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // a gentle tone curve: linear below 0.78, soft shoulder above, hue kept (used when there is no post pass)
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
    'vec3 CustomToneMapping( vec3 color ) { return color; }',
    'vec3 CustomToneMapping( vec3 color ) { color *= toneMappingExposure; float l = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) ); float t = l < 0.78 ? l : 0.78 + 0.22 * ( 1.0 - exp( -( l - 0.78 ) / 0.22 ) ); return color * ( l > 1e-5 ? t / l : 1.0 ); }');
  var gl2 = renderer.capabilities.isWebGL2;
  var floatRT = gl2 && !!renderer.extensions.get('EXT_color_buffer_float');
  // tier 2: depth of field and grain in a post pass; 1: direct render with shadows; 0: lighter still
  var tier = LOW ? 1 : (floatRT ? 2 : 1);
  if (params.has('q')) tier = Math.max(0, Math.min(2, +params.get('q') || 0));
  if (tier === 2 && !floatRT) tier = 1;
  var lockTier = params.has('q');

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(30, 1, 0.1, 120);
  var U = { time: { value: 0 }, far: { value: 70 }, trans: { value: 0.3 }, shots: { value: null }, shotGain: { value: 1 }, shotOn: { value: 0 } };
  var allMats = [], envMats = [];

  /* ---------------------------------------------------------------- material patches */
  // every material writes its view depth into alpha, which the post pass reads for depth of field
  function withDepth(mat, key) {
    var prev = mat.onBeforeCompile;
    mat.onBeforeCompile = function (sh) {
      if (prev && prev !== THREE.Material.prototype.onBeforeCompile) prev.call(this, sh);
      sh.uniforms.uFar = U.far;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vMkZ;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvMkZ = -mvPosition.z;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFar;\nvarying float vMkZ;')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a = clamp( vMkZ / uFar, 0.0, 1.0 );');
    };
    mat.customProgramCacheKey = function () { return 'mk-depth-' + (key || 'plain'); };
    allMats.push(mat);
    if (mat.isMeshStandardMaterial) envMats.push([mat, mat.envMapIntensity]);
    return mat;
  }
  var HH = (SH / 2).toFixed(5), HW = (SW / 2).toFixed(5);
  var BEND_GLSL = [
    'attribute vec4 aBend;',
    'uniform float uTime;',
    'float mkDz( vec3 p ) {',
    '  float y = p.y / ' + HH + ';',
    '  float x = p.x / ' + HW + ';',
    '  float w = aBend.w + uTime * 4.2;',
    '  return aBend.x * y * y * ' + HH + ' + aBend.y * x * x * ' + HW + ' + aBend.z * sin( y * 2.4 + w ) * ( y * 0.5 + 0.5 ) * ' + HH + ';',
    '}',
    'vec3 mkNormal( vec3 p ) {',
    '  float e = 0.01;',
    '  float dx = ( mkDz( p + vec3( e, 0.0, 0.0 ) ) - mkDz( p - vec3( e, 0.0, 0.0 ) ) ) / ( 2.0 * e );',
    '  float dy = ( mkDz( p + vec3( 0.0, e, 0.0 ) ) - mkDz( p - vec3( 0.0, e, 0.0 ) ) ) / ( 2.0 * e );',
    '  return normalize( vec3( -dx, -dy, 1.0 ) );',
    '}'].join('\n');
  function patchPaper(sh) {
    sh.uniforms.uTime = U.time; sh.uniforms.uFar = U.far; sh.uniforms.uTrans = U.trans; sh.uniforms.uShots = U.shots; sh.uniforms.uShotGain = U.shotGain; sh.uniforms.uShotOn = U.shotOn;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aTile;\nvarying vec4 vTile;\nvarying float vMkZ;\n' + BEND_GLSL)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = mkNormal( position );\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3( tangent.xyz );\n#endif')
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3( position );\ntransformed.z += mkDz( position );\nvTile = aTile;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvMkZ = -mvPosition.z;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uShots;\nuniform float uFar;\nuniform float uTrans;\nuniform float uShotGain;\nuniform float uShotOn;\nvarying vec4 vTile;\nvarying float vMkZ;')
      .replace('#include <map_fragment>', [
        'vec3 mkShot = vec3( 0.0 );',
        '#ifdef USE_MAP',
        'if ( gl_FrontFacing ) {',
        '  diffuseColor *= mapTexelToLinear( texture2D( map, vUv ) );',
        '} else if ( vTile.z > 0.00001 && uShotOn > 0.5 ) {',
        '  mkShot = sRGBToLinear( texture2D( uShots, vTile.xy + vec2( 1.0 - vUv.x, vUv.y ) * vTile.zw ) ).rgb;',
        '  diffuseColor.rgb = vec3( 0.015 );',
        '} else {',
        '  vec3 mkBack = mapTexelToLinear( texture2D( map, vec2( 1.0 - vUv.x, vUv.y ) ) ).rgb;',
        '  diffuseColor.rgb *= mix( vec3( 1.0 ), mkBack, 0.14 );',
        '}',
        '#endif'].join('\n'))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += mkShot * uShotGain;')
      .replace('#include <lights_fragment_end>', [
        '#include <lights_fragment_end>',
        '#if NUM_DIR_LIGHTS > 0',
        '{ float mkT = saturate( dot( -normal, directionalLights[ 0 ].direction ) );',
        '  reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[ 0 ].color * mkT * uTrans; }',
        '#endif'].join('\n'))
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a = clamp( vMkZ / uFar, 0.0, 1.0 );');
  }
  function patchPaperDepth(sh) {
    sh.uniforms.uTime = U.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + BEND_GLSL)
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3( position );\ntransformed.z += mkDz( position );');
  }

  /* ---------------------------------------------------------------- procedural textures */
  function fiberNormal(size, fibers, strength, seed) {
    var c = document.createElement('canvas'); c.width = c.height = size;
    var g = c.getContext('2d'), R = rnd(seed), x, y;
    g.fillStyle = '#808080'; g.fillRect(0, 0, size, size);
    for (var f = 0; f < fibers; f++) {
      x = R() * size; y = R() * size; var a = R() * TAU, l = 4 + R() * 18;
      g.strokeStyle = 'rgba(' + (R() < 0.5 ? '255,255,255' : '0,0,0') + ',' + (0.05 + R() * 0.1) + ')';
      g.lineWidth = 0.6 + R(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    var h = g.getImageData(0, 0, size, size).data, out = g.createImageData(size, size), o = out.data;
    function H(px, py) { px = (px + size) % size; py = (py + size) % size; return h[(py * size + px) * 4] / 255; }
    for (y = 0; y < size; y++) for (x = 0; x < size; x++) {
      var dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      var len = Math.sqrt(dx * dx + dy * dy + 1), p = (y * size + x) * 4;
      o[p] = (-dx / len * 0.5 + 0.5) * 255; o[p + 1] = (-dy / len * 0.5 + 0.5) * 255; o[p + 2] = (1 / len * 0.5 + 0.5) * 255; o[p + 3] = 255;
    }
    g.putImageData(out, 0, 0);
    var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  function paperTexture(kind) {
    var W = 512, H = 724, c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d'), R = rnd(11 + kind * 7), m, y;
    g.fillStyle = '#fbfbfa'; g.fillRect(0, 0, W, H);
    for (m = 0; m < 160; m++) { g.fillStyle = 'rgba(128,128,124,' + (0.009 * R()) + ')'; g.beginPath(); g.arc(R() * W, R() * H, 8 + R() * 46, 0, TAU); g.fill(); }
    g.save(); g.scale(2, 2);
    function ink(a) { return 'rgba(22,26,36,' + a + ')'; }
    function words(x, y0, w, a, hgt) { var cx = x; while (cx < x + w - 5) { var len = Math.min(5 + R() * 20, x + w - cx); g.fillStyle = ink(a * (0.85 + R() * 0.3)); g.fillRect(cx, y0, len, hgt); cx += len + 2.6 + R() * 1.6; } }
    g.fillStyle = ink(0.88); g.fillRect(22, 24, kind === 0 ? 64 : 92, 8);
    words(22, 37, 46, 0.42, 3); g.fillStyle = ink(0.32); g.fillRect(184, 26, 50, 3.5);
    if (kind === 0) {
      g.fillStyle = ink(0.18); g.fillRect(22, 58, 212, 0.8);
      words(22, 72, 80, 0.45, 3.2); words(22, 82, 56, 0.45, 3.2);
      for (m = 0; m < 13; m++) { if (m === 7) continue; words(22, 106 + m * 12, 118 + R() * 94, 0.36, 3); }
      g.strokeStyle = 'rgba(28,40,120,0.82)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(26, 306);
      g.bezierCurveTo(44, 270, 56, 330, 72, 296); g.bezierCurveTo(84, 276, 92, 320, 118, 300); g.bezierCurveTo(124, 296, 130, 304, 136, 298); g.stroke();
      g.save(); g.translate(198, 298); g.rotate(-0.18);
      g.strokeStyle = 'rgba(194,54,29,0.78)'; g.lineWidth = 2.6; g.beginPath(); g.arc(0, 0, 27, 0, TAU); g.stroke();
      g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0, 20, 0, TAU); g.stroke();
      g.fillStyle = 'rgba(194,54,29,0.75)'; g.fillRect(-14, -3, 28, 5); g.restore();
    } else if (kind === 1) {
      for (m = 0; m < 5; m++) {
        y = 66 + m * 42; words(22, y, 50 + R() * 30, 0.5, 3.2);
        g.strokeStyle = ink(0.34); g.lineWidth = 0.9; g.strokeRect(22.5, y + 9.5, 211, 22);
        g.save(); g.translate(30, y + 24); g.rotate((R() - 0.5) * 0.02);
        g.fillStyle = 'rgba(30,44,150,0.7)'; g.font = 'italic 11px "Segoe Script", "Comic Sans MS", cursive'; g.fillText(['Approved', 'Sulaimaniyah', '2026-03-14', 'Halabja', 'HTS-HQ'][m], 0, 0); g.restore();
      }
      for (m = 0; m < 3; m++) { g.strokeStyle = ink(0.5); g.strokeRect(22.5 + m * 62, 286.5, 11, 11); words(40 + m * 62, 290, 30, 0.4, 3); }
      g.strokeStyle = 'rgba(30,44,150,0.85)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(85, 291); g.lineTo(89, 296); g.lineTo(97, 285); g.stroke();
      g.save(); g.translate(190, 326); g.rotate(-0.12); g.strokeStyle = 'rgba(194,54,29,0.8)'; g.lineWidth = 2.2;
      g.strokeRect(-36, -12, 72, 24); g.fillStyle = 'rgba(194,54,29,0.75)'; g.font = 'bold 11px "IBM Plex Mono", monospace'; g.textAlign = 'center'; g.fillText('RECEIVED', 0, 4); g.restore();
    } else if (kind === 2) {
      g.fillStyle = ink(0.85); g.fillRect(22, 52, 212, 15);
      for (m = 0; m < 13; m++) {
        y = 68 + m * 19; g.fillStyle = ink(0.12); g.fillRect(22, y + 18, 212, 0.8);
        words(28, y + 7, 36 + R() * 26, 0.42, 3); words(104, y + 7, 22 + R() * 20, 0.42, 3); words(158, y + 7, 30, 0.42, 3);
        g.fillStyle = (m === 3 || m === 9) ? 'rgba(194,54,29,0.85)' : 'rgba(34,56,232,0.8)'; g.beginPath(); g.arc(222, y + 9, 3.2, 0, TAU); g.fill();
      }
      g.fillStyle = ink(0.8); g.fillRect(158, 328, 76, 6);
    } else {
      var hs = [58, 92, 46, 112, 74, 98, 54];
      for (m = 0; m < 7; m++) { g.fillStyle = m === 3 ? ink(0.82) : 'rgba(34,56,232,0.78)'; g.fillRect(26 + m * 30, 196 - hs[m], 20, hs[m]); }
      g.fillStyle = ink(0.4); g.fillRect(22, 197, 212, 1.2);
      g.lineWidth = 12; g.strokeStyle = ink(0.12); g.beginPath(); g.arc(74, 276, 34, 0, TAU); g.stroke();
      g.strokeStyle = 'rgba(34,56,232,0.78)'; g.beginPath(); g.arc(74, 276, 34, -Math.PI / 2, Math.PI * 0.85); g.stroke();
      for (m = 0; m < 4; m++) words(138, 252 + m * 15, 50 + R() * 44, 0.38, 3);
    }
    g.restore();
    // toner and fibre grain
    var id = g.getImageData(0, 0, W, H), d = id.data;
    for (m = 0; m < d.length; m += 4) { var nz = (R() - 0.5) * 7; d[m] += nz; d[m + 1] += nz; d[m + 2] += nz; }
    g.putImageData(id, 0, 0);
    var t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  }
  function kraftTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var g = c.getContext('2d'), R = rnd(77);
    g.fillStyle = '#b08a5c'; g.fillRect(0, 0, 256, 256);
    for (var f = 0; f < 900; f++) { g.strokeStyle = 'rgba(' + (R() < 0.5 ? '90,62,30' : '210,180,140') + ',' + (0.08 + R() * 0.12) + ')'; g.lineWidth = 0.6; var x = R() * 256, y = R() * 256, a = (R() - 0.5) * 0.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14); g.stroke(); }
    var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  /* ---------------------------------------------------------------- environment and lights */
  function studioEnv(night) {
    var s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.BoxGeometry(24, 14, 24), new THREE.MeshBasicMaterial({ color: night ? lin('#141a28') : lin('#9ba2ae'), side: THREE.BackSide })));
    function panel(w, h, x, y, z, rx, ry, r, gg, b) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(r, gg, b), side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m);
    }
    if (!night) {
      panel(12, 8, -1, 6.9, 1, Math.PI / 2, 0, 4.4, 4.3, 4.1);        // ceiling softbox
      panel(7, 5, -11.9, 3, 2, 0, Math.PI / 2, 3.2, 3.15, 3.0);      // window, left
      panel(5, 4, 11.9, 2, -2, 0, -Math.PI / 2, 1.1, 1.18, 1.32);    // cool fill, right
      panel(10, 3, 0, 1.5, 11.9, 0, Math.PI, 0.9, 0.9, 0.9);         // bounce card, front
    } else {
      panel(3, 3, -4, 6.9, 4, Math.PI / 2, 0, 3.2, 2.2, 1.3);         // lamp shade glow
      panel(8, 4, 11.9, 3, 0, 0, -Math.PI / 2, 0.08, 0.11, 0.2);     // night window
    }
    var pm = new THREE.PMREMGenerator(renderer);
    var tex = pm.fromScene(s, 0.04).texture;
    pm.dispose();
    return tex;
  }
  var envDay = studioEnv(false), envNight = null;
  scene.environment = envDay;

  var hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 0.3);
  hemi.color.copy(lin('#3d434d')); hemi.groundColor.copy(lin('#eef0f3'));
  var key = new THREE.DirectionalLight(lin('#fffaf3'), 2.4);
  key.position.set(-6.5, 12, 7.5);
  key.castShadow = true;
  key.shadow.mapSize.set(LOW ? 1024 : 2048, LOW ? 1024 : 2048);
  key.shadow.camera.left = -14; key.shadow.camera.right = 14; key.shadow.camera.top = 14; key.shadow.camera.bottom = -14;
  key.shadow.camera.near = 1; key.shadow.camera.far = 50;
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  var lamp = new THREE.SpotLight(lin('#ffcf96'), 0, 40, 1.0, 0.9, 2);
  lamp.position.set(-3.5, 10.5, 6.5); lamp.target.position.set(1, DESK, -0.5);
  lamp.shadow.mapSize.set(LOW ? 1024 : 2048, LOW ? 1024 : 2048); lamp.shadow.bias = -0.0005; lamp.shadow.normalBias = 0.02;
  scene.add(hemi, key, key.target, lamp, lamp.target);
  var LF = new THREE.Vector3();

  var deskNormal = fiberNormal(256, 1400, 2.2, 5); deskNormal.repeat.set(36, 36);
  var floorMat = withDepth(new THREE.MeshStandardMaterial({ color: lin('#dde1e8'), roughness: 0.93, metalness: 0, normalMap: deskNormal, normalScale: new THREE.Vector2(0.05, 0.05), envMapIntensity: 0.7 }), 'floor');
  var floor = new THREE.Mesh(new THREE.PlaneGeometry(170, 170), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.y = DESK; floor.receiveShadow = true;
  scene.add(floor);
  scene.fog = new THREE.Fog(0xffffff, 26, 64);

  /* ---------------------------------------------------------------- the four systems, as screens */
  var SCR = [{ cols: 8, rows: 4, url: 'trackingapprovals.vercel.app' }, { cols: 8, rows: 4, url: 'charityngoweb.vercel.app' },
             { cols: 8, rows: 4, url: 'crmwebapp-xi.vercel.app' }, { cols: 3, rows: 4, phone: true }];
  var TW = SW, TH = 0.525, AT = 2048;
  var REG = [[0, 0, 1024, 640], [1024, 0, 1024, 640], [0, 1024, 1024, 640], [1024, 1024, 384, 640]];
  var tileOf = new Int8Array(N), tileX = new Float32Array(N), tileY = new Float32Array(N), tileD = new Float32Array(N), tileUV = new Float32Array(N * 4);
  var cardOf = new Int8Array(N), stackOf = new Int8Array(N), stackLayer = new Int16Array(N);
  for (i = 0; i < N; i++) { tileOf[i] = -1; cardOf[i] = -1; }
  var nextId = 1;
  SCR.forEach(function (s, jj) {
    s.w = s.cols * TW; s.h = s.rows * TH;
    var rg = REG[jj], r, c, id;
    for (r = 0; r < s.rows; r++) for (c = 0; c < s.cols; c++) {
      id = nextId++;
      tileOf[id] = jj; tileX[id] = (c - (s.cols - 1) / 2) * TW; tileY[id] = ((s.rows - 1) / 2 - r) * TH;
      tileD[id] = (c / s.cols) * 0.5 + (r / s.rows) * 0.2;
      tileUV[id * 4] = (rg[0] + c * rg[2] / s.cols) / AT; tileUV[id * 4 + 1] = 1 - (rg[1] + (r + 1) * rg[3] / s.rows) / AT;
      tileUV[id * 4 + 2] = rg[2] / s.cols / AT; tileUV[id * 4 + 3] = rg[3] / s.rows / AT;
    }
  });
  for (i = 0; i < NST; i++) cardOf[nextId + i] = i;
  // filing order: sheets go into the boxes back to front, cards last at the front
  var FX = 17, SBX = 17, SBZ = 4.8, CNT5 = Math.ceil(N / 5);
  var fileBox = new Int8Array(N), fileSlot = new Int16Array(N), fileRank = new Int16Array(N), fillOrder = [];
  for (i = 0; i < N; i++) if (cardOf[i] < 0) fillOrder.push(i);
  fillOrder.sort(function (a, b) { return hash(a, 41) - hash(b, 41); });
  for (i = 0; i < N; i++) if (cardOf[i] >= 0) fillOrder.push(i);
  fillOrder.forEach(function (id, r) { fileRank[id] = r; fileBox[id] = r % 5; fileSlot[id] = CNT5 - 1 - Math.floor(r / 5); });
  // unfiling takes the front sheet of each box in turn, and lays them on the bundle in that order (letter last, on top)
  var outOrder = [], bundleIdx = new Int16Array(N);
  for (i = 1; i < N; i++) outOrder.push(i);
  outOrder.sort(function (a, b) { return (fileSlot[a] - fileSlot[b]) || (fileBox[a] - fileBox[b]); });
  outOrder.forEach(function (id, r) { bundleIdx[id] = r; });
  // stacks on the desk during the route: the next sheet to be filed is always on top
  var NSTACK = 8, stackCount = [], stackRows = [];
  for (i = 0; i < NSTACK; i++) { stackCount.push(0); stackRows.push([]); }
  fillOrder.forEach(function (id, r) { if (cardOf[id] < 0) stackRows[r % NSTACK].push(id); });
  stackRows.forEach(function (row, q) { stackCount[q] = row.length; row.forEach(function (id, kk) { stackOf[id] = q; stackLayer[id] = row.length - 1 - kk; }); });
  var maxLayer = Math.max.apply(null, stackCount) - 1;
  var STK = [];
  for (i = 0; i < NSTACK; i++) STK.push([9.0 + (i % 4) * 0.78 + (hash(i, 2) - 0.5) * 0.12, -4.3 - (i >> 2) * 0.95 + (hash(i, 5) - 0.5) * 0.12, (hash(i, 9) - 0.5) * 0.22]);

  var atlasCv = document.createElement('canvas'); atlasCv.width = atlasCv.height = AT;
  var actx = atlasCv.getContext('2d');
  REG.forEach(function (rg) { actx.fillStyle = '#e8ebf1'; actx.fillRect(rg[0], rg[1], rg[2], rg[3]); });
  var atlas = new THREE.CanvasTexture(atlasCv);
  atlas.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  U.shots.value = atlas;
  var screenTex = [];
  SHOTS.forEach(function (src, jj) {
    var tex = new THREE.Texture(); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    screenTex.push(tex);
    var im = new Image();
    im.onload = function () {
      var rg = REG[jj], sc = Math.max(rg[2] / im.naturalWidth, rg[3] / im.naturalHeight), dw = im.naturalWidth * sc, dh = im.naturalHeight * sc;
      actx.save(); actx.beginPath(); actx.rect(rg[0], rg[1], rg[2], rg[3]); actx.clip(); actx.drawImage(im, rg[0] + (rg[2] - dw) / 2, rg[1], dw, dh); actx.restore();
      atlas.needsUpdate = true;
      tex.image = im; tex.needsUpdate = true;
    };
    im.src = src;
  });

  /* ---------------------------------------------------------------- paper sheets */
  var SEGX = LOW ? 3 : 6, SEGY = LOW ? 4 : 8;
  var baseGeo = new THREE.PlaneGeometry(SW, SH, SEGX, SEGY);
  var K = 4, per = N / K;
  var fiber = fiberNormal(256, 2600, 1.4, 3);
  var depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depthMat.onBeforeCompile = patchPaperDepth; depthMat.customProgramCacheKey = function () { return 'mk-paper-depth'; };
  var meshes = [], bendAttrs = [];
  for (k = 0; k < K; k++) {
    var arr = new Float32Array(per * 4);
    for (i = k; i < N; i += K) arr.set(tileUV.subarray(i * 4, i * 4 + 4), ((i / K) | 0) * 4);
    var geo = baseGeo.clone();
    geo.setAttribute('aTile', new THREE.InstancedBufferAttribute(arr, 4));
    var bend = new THREE.InstancedBufferAttribute(new Float32Array(per * 4), 4);
    bend.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aBend', bend); bendAttrs.push(bend);
    var mat = new THREE.MeshStandardMaterial({ map: paperTexture(k), roughness: 0.86, metalness: 0, side: THREE.DoubleSide, normalMap: fiber, normalScale: new THREE.Vector2(0.22, 0.22), envMapIntensity: 0.85 });
    mat.onBeforeCompile = patchPaper; mat.customProgramCacheKey = function () { return 'mk-paper'; };
    allMats.push(mat); envMats.push([mat, 0.85]);
    var mesh = new THREE.InstancedMesh(geo, mat, per);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.customDepthMaterial = depthMat;
    mesh.frustumCulled = false;
    scene.add(mesh); meshes.push(mesh);
  }

  var R0 = rnd(20260112);
  var r1 = new Float32Array(N), r2 = new Float32Array(N), r3 = new Float32Array(N), r4 = new Float32Array(N), r5 = new Float32Array(N), r6 = new Float32Array(N);
  var delay = new Float32Array(N), cls = new Uint8Array(N), slot = new Uint16Array(N);
  // real multipart-form colours: mostly white, some grey copies, pale blue and pink carbonless copies
  var tint = [lin('#ffffff'), lin('#e4e7ee'), lin('#d6defc'), lin('#f3e0dc')];
  var order = [];
  for (i = 0; i < N; i++) {
    r1[i] = R0(); r2[i] = R0(); r3[i] = R0(); r4[i] = R0(); r5[i] = R0(); r6[i] = R0();
    delay[i] = 0.62 * R0() + 0.38 * (i / N);
    var cc = R0(); cls[i] = cc < 0.03 ? 3 : cc < 0.12 ? 2 : cc < 0.2 ? 1 : 0;
    if (i === 0 || tileOf[i] >= 0 || cardOf[i] >= 0) cls[i] = 0;
    meshes[i % K].setColorAt((i / K) | 0, tint[cls[i]]);
    order.push(i);
  }
  meshes.forEach(function (mm) { mm.instanceColor.needsUpdate = true; });
  order.sort(function (a, b) { return (cls[b] - cls[a]) || (r1[a] - r1[b]); });
  order.forEach(function (id, s) { slot[id] = s; });

  /* ---------------------------------------------------------------- devices, stands */
  function roundedSlab(w, h, r, depth) {
    var s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    var g = new THREE.ExtrudeGeometry(s, { depth: depth, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 6 });
    g.translate(0, 0, -depth - 0.03);
    return g;
  }
  function barTexture(url) {
    var c = document.createElement('canvas'); c.width = 1024; c.height = 64;
    function draw() {
      var g = c.getContext('2d');
      g.fillStyle = '#151a26'; g.fillRect(0, 0, 1024, 64);
      [['#ff5f57', 30], ['#febc2e', 56], ['#28c840', 82]].forEach(function (d) { g.fillStyle = d[0]; g.beginPath(); g.arc(d[1], 32, 8, 0, TAU); g.fill(); });
      g.fillStyle = '#232a3b'; g.fillRect(200, 13, 624, 38);
      g.fillStyle = '#c3cadc'; g.font = '500 26px "IBM Plex Mono", ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(url, 512, 33);
    }
    draw();
    var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { draw(); t.needsUpdate = true; });
    return t;
  }
  var bezelMat = withDepth(new THREE.MeshStandardMaterial({ color: lin('#1d212b'), metalness: 0.55, roughness: 0.32, envMapIntensity: 1.1 }), 'bezel');
  var alumMat = withDepth(new THREE.MeshStandardMaterial({ color: lin('#c8ccd4'), metalness: 1, roughness: 0.3, envMapIntensity: 1.0 }), 'alum');
  var devices = [], slabs = [];
  SCR.forEach(function (s, jj) {
    var grp = new THREE.Group(), barH = s.phone ? 0.16 : 0.24, pad = s.phone ? 0.09 : 0.07;
    var bw = s.w + pad * 2, bh = s.h + pad * 2 + barH;
    var body = new THREE.Mesh(roundedSlab(bw, bh, s.phone ? 0.2 : 0.06, 0.05), bezelMat);
    body.position.y = barH / 2; body.castShadow = true; body.receiveShadow = true; body.userData.sys = jj;
    grp.add(body);
    var top = s.phone
      ? new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.045), withDepth(new THREE.MeshBasicMaterial({ color: lin('#30384a') }), 'basic'))
      : new THREE.Mesh(new THREE.PlaneGeometry(s.w, barH - 0.03), withDepth(new THREE.MeshBasicMaterial({ map: barTexture(s.url) }), 'basic'));
    top.position.set(0, s.h / 2 + barH / 2, 0.0);
    grp.add(top);
    var screen = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), withDepth(new THREE.MeshBasicMaterial({ map: screenTex[jj] }), 'basic'));
    screen.position.z = 0.012; screen.visible = false;
    grp.add(screen);
    var neck = new THREE.Mesh(new THREE.BoxGeometry(s.phone ? 0.1 : 0.16, 1, 0.06), alumMat); neck.castShadow = true;
    var base = new THREE.Mesh(new THREE.BoxGeometry(s.phone ? 0.5 : 1.05, 0.03, s.phone ? 0.36 : 0.6), alumMat); base.castShadow = true; base.receiveShadow = true;
    grp.add(neck); grp.add(base);
    grp.visible = false; scene.add(grp);
    devices.push({ grp: grp, screen: screen, neck: neck, base: base }); slabs.push(body);
  });

  /* ---------------------------------------------------------------- the route: cards, pins and a thread */
  var STN = [];
  for (i = 0; i < NST; i++) STN.push([lerp(-7.6, 7.6, i / (NST - 1)), i % 2 ? -1.5 : 2.0 - (i % 4 === 0 ? 0 : 0.3)]);
  var PIN_Y = DESK + 0.13;
  var rpts = [new THREE.Vector3(-12.4, DESK + 0.006, 0.6)];
  STN.forEach(function (p, ii) {
    if (ii > 0) { var q = STN[ii - 1]; rpts.push(new THREE.Vector3((p[0] + q[0]) / 2, DESK + 0.007, (p[1] + q[1]) / 2 + 0.25)); }
    rpts.push(new THREE.Vector3(p[0], PIN_Y - 0.02, p[1]));
  });
  rpts.push(new THREE.Vector3(12.6, DESK + 0.006, 0.8));
  var curve = new THREE.CatmullRomCurve3(rpts, false, 'centripetal');
  var LUT = 500, lutP = new Float32Array((LUT + 1) * 3), tvv = new THREE.Vector3();
  for (i = 0; i <= LUT; i++) { curve.getPointAt(i / LUT, tvv); lutP[i * 3] = tvv.x; lutP[i * 3 + 1] = tvv.y; lutP[i * 3 + 2] = tvv.z; }
  function sample(u, out) {
    var x = Math.max(0, Math.min(0.99999, u)) * LUT, a = x | 0, f = x - a, b = a + 1;
    return out.set(lutP[a * 3] + (lutP[b * 3] - lutP[a * 3]) * f, lutP[a * 3 + 1] + (lutP[b * 3 + 1] - lutP[a * 3 + 1]) * f, lutP[a * 3 + 2] + (lutP[b * 3 + 2] - lutP[a * 3 + 2]) * f);
  }
  var stU = STN.map(function (p) {
    var best = 0, bd = 1e9;
    for (var q = 0; q <= LUT; q++) { var dx = lutP[q * 3] - p[0], dz = lutP[q * 3 + 2] - p[1], dd = dx * dx + dz * dz; if (dd < bd) { bd = dd; best = q; } }
    return best / LUT;
  });
  var NSEG_T = 420;
  var threadGeo = new THREE.TubeGeometry(curve, NSEG_T, 0.012, 6, false);
  var threadMat = withDepth(new THREE.MeshStandardMaterial({ color: lin('#2238e8'), roughness: 0.78, metalness: 0, envMapIntensity: 0.6 }), 'thread');
  var thread = new THREE.Mesh(threadGeo, threadMat); thread.castShadow = true; thread.frustumCulled = false;
  var headMat = withDepth(new THREE.MeshPhysicalMaterial({ color: lin('#c2361d'), roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1.0 }), 'pinhead');
  var needleMat = withDepth(new THREE.MeshStandardMaterial({ color: lin('#d9dce2'), metalness: 1, roughness: 0.22 }), 'needle');
  var routeGroup = new THREE.Group(); routeGroup.add(thread);
  var pins = STN.map(function (p) {
    var g = new THREE.Group(); g.position.set(p[0], DESK, p[1]);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.055, 24, 16), headMat); head.position.y = 0.15; head.castShadow = true;
    var collar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.05, 20), headMat); collar.position.y = 0.1; collar.castShadow = true;
    var needle = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.12, 8), needleMat); needle.position.y = 0.04; needle.castShadow = true;
    g.add(head, collar, needle); routeGroup.add(g); return g;
  });
  routeGroup.visible = false; scene.add(routeGroup);

  /* ---------------------------------------------------------------- the file boxes */
  // Sheets stand in the boxes at a tight pitch, so 192 of them take about 1.3 units: the proportions of a real
  // document box. Sides slope from a low front (you can see the files) to a tall back (they lean on it).
  var BOXW = 0.5, BOXZ0 = 0.68, BOXZ1 = -0.68, BOXH = 0.38, WALL = 0.02, HF = BOXH * 0.72, HB = BOXH * 1.25;
  var kraft = withDepth(new THREE.MeshStandardMaterial({ map: kraftTexture(), roughness: 0.95, metalness: 0, envMapIntensity: 0.6 }), 'kraft');
  var boxGroup = new THREE.Group(), BOXP = [];
  var zf = BOXZ0 + 0.08 + WALL / 2, zb = BOXZ1 - 0.08 - WALL / 2;
  var sideShape = new THREE.Shape();
  sideShape.moveTo(zb, 0); sideShape.lineTo(zf, 0); sideShape.lineTo(zf, HF); sideShape.lineTo(zb, HB); sideShape.lineTo(zb, 0);
  var sideGeo = new THREE.ExtrudeGeometry(sideShape, { depth: WALL, bevelEnabled: false });
  sideGeo.rotateY(-Math.PI / 2);                       // shape x becomes z, extrusion runs along -x
  for (i = 0; i < 5; i++) {
    var yaw = (hash(i, 61) - 0.5) * 0.07, bp = { x: FX + (i - 2) * 1.0 + (hash(i, 62) - 0.5) * 0.05, z: (hash(i, 63) - 0.5) * 0.12, c: Math.cos(yaw), s: Math.sin(yaw), q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw) };
    BOXP.push(bp);
    var bg = new THREE.Group(); bg.position.set(bp.x, DESK, bp.z); bg.rotation.y = yaw; boxGroup.add(bg);
    var len = zf - zb, cz = (zf + zb) / 2;
    [[BOXW + WALL * 2, WALL, len, 0, WALL / 2, cz], [BOXW + WALL * 2, HF, WALL, 0, HF / 2, zf - WALL / 2], [BOXW + WALL * 2, HB, WALL, 0, HB / 2, zb + WALL / 2]].forEach(function (b) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(b[0], b[1], b[2]), kraft); m.position.set(b[3], b[4], b[5]); m.castShadow = m.receiveShadow = true; bg.add(m);
    });
    [-1, 1].forEach(function (sd) {
      var m = new THREE.Mesh(sideGeo, kraft); m.position.set(sd < 0 ? -BOXW / 2 : BOXW / 2 + WALL, 0, 0); m.castShadow = m.receiveShadow = true; bg.add(m);
    });
  }
  scene.add(boxGroup);

  /* ---------------------------------------------------------------- poses */
  var P = new THREE.Vector3(), Q = new THREE.Quaternion(), B = [0, 0, 0, 0], SX = 1, SY = 1;
  var PA = new THREE.Vector3(), QA = new THREE.Quaternion(), BA = [0, 0, 0, 0], SXA = 1, SYA = 1;
  var tq = new THREE.Quaternion(), tq2 = new THREE.Quaternion(), AXIS = new THREE.Vector3(), V = new THREE.Vector3();
  var XAX = new THREE.Vector3(1, 0, 0), YAX = new THREE.Vector3(0, 1, 0);
  var QFLAT = new THREE.Quaternion().setFromAxisAngle(XAX, -Math.PI / 2), QDOWN = new THREE.Quaternion().setFromAxisAngle(YAX, Math.PI);
  function flat(q, yaw, down) { q.setFromAxisAngle(YAX, yaw).multiply(QFLAT); if (down) q.multiply(QDOWN); return q; }
  function setB(a, b, c, d) { B[0] = a; B[1] = b; B[2] = c; B[3] = d; }
  var wide = 1, time = 0;
  var COLS = LOW ? 20 : 30, ROWS = N / COLS;
  var SP = [], SQ = [], SS = [1, 1, 1, 1], foc = [1, 0, 0, 0], shipReveal = 0, fileH = 0, signH = 0;
  for (k = 0; k < 4; k++) { SP.push(new THREE.Vector3()); SQ.push(new THREE.Quaternion()); }
  var ox = new Float32Array(N), oy = new Float32Array(N), oz = new Float32Array(N), vx = new Float32Array(N), vy = new Float32Array(N), vz = new Float32Array(N);
  var RA = [0, 0, 0, 0], RB = [0, 0, 0, 0];

  function restOf(nn, kk, out) {                      // where sheet nn lies after its kk-th gust
    var a = hash(nn, kk), b = hash(nn + 0.31, kk + 7.3);
    out[0] = -4.6 + 9.2 * a;
    out[1] = r6[nn] < 0.07 ? 3.6 + 3.4 * b : -3.8 + 7.2 * b;
    out[2] = hash(nn + 0.77, kk + 1.9) * TAU;
    out[3] = hash(nn + 0.53, kk + 4.1) < 0.22 ? 1 : 0;
  }
  // 01 Loose: sheets rest on the desk; every so often a gust lifts one, and it glides and swings down like a leaf
  function loose(nn, t) {
    var T = 21 + 15 * r1[nn], F = 6.4 + 3.6 * r2[nn];
    var cyc = t / T + r3[nn] * 7.0, kk = Math.floor(cyc), s = (cyc - kk) * T;
    restOf(nn, kk, RA); restOf(nn, kk + 1, RB);
    var ry = DESK + 0.0016 + (nn % 11) * 0.0011, restCurl = 0.012 + 0.014 * r4[nn];
    SX = SY = 1;
    if (s >= F) { P.set(RB[0], ry, RB[1]); flat(Q, RB[2], RB[3]); setB(RB[3] ? -restCurl : restCurl, 0.004, 0, 0); return 0; }
    var u = s / F, uL = 0.15;
    var apX = lerp(RA[0], RB[0], 0.3), apZ = lerp(RA[1], RB[1], 0.3), apY = DESK + 2.4 + 2.9 * r5[nn];
    var flips = RA[3] !== RB[3] ? 1 : 2;
    AXIS.set(apZ - RA[1], 0, -(apX - RA[0])); if (AXIS.lengthSq() < 1e-6) AXIS.set(1, 0, 0); AXIS.normalize();
    if (u < uL) {                                      // the gust: up and over
      var g = u / uL, eo = 1 - (1 - g) * (1 - g), sg = Math.sin(g * Math.PI);
      P.set(lerp(RA[0], apX, eo), lerp(ry, apY, Math.sin(g * Math.PI / 2)), lerp(RA[1], apZ, eo));
      flat(tq, RA[2], RA[3]); Q.setFromAxisAngle(AXIS, flips * Math.PI * smooth(g)).multiply(tq);
      var c0 = RA[3] ? -restCurl : restCurl;
      setB(lerp(c0, 0.26, sg), 0.05 * sg, 0.03 * sg, r5[nn] * TAU);
      return 1;
    }
    var gd = (u - uL) / (1 - uL), tau = (u - uL) * F;     // the fall: steady, with a pendulum swing
    var om = TAU / (1.9 + 1.3 * r4[nn]), ph = r6[nn] * TAU, ramp = smooth(tau / 0.8);
    var amp = (0.5 + 0.65 * r5[nn]) * (1 - gd * gd) * ramp;
    var sw = Math.sin(om * tau + ph) - Math.sin(ph);
    var dA = r1[nn] * TAU + kk, ddx = Math.cos(dA), ddz = Math.sin(dA);
    var vyp = gd < 0.9 ? gd / 0.9 * 0.94 : 0.94 + 0.06 * smooth((gd - 0.9) / 0.1);
    P.set(lerp(apX, RB[0], smooth(gd)) + ddx * amp * sw, lerp(apY, ry, vyp) + 0.09 * amp * Math.abs(Math.cos(om * tau + ph)), lerp(apZ, RB[1], smooth(gd)) + ddz * amp * sw * 0.8);
    flat(tq, RA[2], RA[3]); tq2.setFromAxisAngle(AXIS, flips * Math.PI).multiply(tq);
    flat(tq, RB[2], RB[3]); Q.copy(tq2).slerp(tq, smooth(gd));
    AXIS.set(-ddz, 0, ddx);
    tq.setFromAxisAngle(AXIS, 0.78 * (amp / 1.15) * Math.cos(om * tau + ph)); Q.premultiply(tq);
    AXIS.set(ddx, 0, ddz); tq.setFromAxisAngle(AXIS, 0.22 * (amp / 1.15) * Math.sin(2 * om * tau + ph)); Q.premultiply(tq);
    var curl = lerp(0.06 + 0.09 * Math.abs(Math.sin(om * tau + ph)), restCurl, smooth((gd - 0.85) / 0.15));
    setB(RB[3] ? -curl : curl, 0.02 * (1 - gd), 0.028 * (1 - gd), r5[nn] * TAU);
    return gd < 0.97 ? 1 : 0;
  }
  // 02 Sorted: laid out flat in a grid, grouped by colour, column by column
  function sorted(nn) {
    var s = slot[nn], col = (s / ROWS) | 0, row = s % ROWS;
    P.set((col - (COLS - 1) / 2) * 0.47 + (r5[nn] - 0.5) * 0.05, DESK + 0.0015 + ((col + row) % 3) * 0.0012, 5.2 - row * 0.64 + (r6[nn] - 0.5) * 0.05);
    flat(Q, (r4[nn] - 0.5) * 0.09, 0); setB(0.01 + 0.012 * r3[nn], 0.003, 0, 0); SX = SY = 1;
  }
  // 03 Shipped: tiles of each screen flip over to show the product; other sheets stay in the grid
  function shipped(nn) {
    var jj = tileOf[nn];
    if (jj < 0) { sorted(nn); return; }
    var s = SS[jj], fl = clamp01((shipReveal * 1.6 - tileD[nn]) / 0.9), a = Math.PI * smoother(fl);
    P.set(tileX[nn] * s, tileY[nn] * s, (Math.sin(a) * 0.2 + 0.006) * s).applyQuaternion(SQ[jj]).add(SP[jj]);
    Q.copy(SQ[jj]).multiply(tq.setFromAxisAngle(YAX, a));
    setB(0, 0.16 * Math.sin(a), 0, 0); SX = s; SY = s * TH / SH;
  }
  // 04 Routed: one card per stop, pinned; the rest stacked at the back of the desk
  function routed(nn) {
    var c = cardOf[nn]; SX = SY = 1;
    if (c >= 0) { P.set(STN[c][0] + 0.05, DESK + 0.0035, STN[c][1] + 0.3); flat(Q, (hash(c, 3) - 0.5) * 0.45, 0); setB(0.012, 0.004, 0, 0); SX = SY = 1.4; return; }
    var q = stackOf[nn], l = stackLayer[nn];
    P.set(STK[q][0] + (r5[nn] - 0.5) * 0.025, DESK + 0.0018 + l * 0.0024, STK[q][1] + (r6[nn] - 0.5) * 0.025);
    flat(Q, STK[q][2] + (r4[nn] - 0.5) * 0.07, 0); setB(0.003, 0, 0, 0);
  }
  // 05 Filed: standing in five file boxes; scrolling riffles through them front to back
  function filed(nn, t) {
    var d = fileBox[nn], f = fileSlot[nn] / (CNT5 - 1), bp = BOXP[d];
    var z = lerp(BOXZ0 - 0.04, BOXZ1 + 0.06, f);
    var rp = lerp(-0.08, 1.06, fileH) + (reduce ? 0 : 0.015 * Math.sin(t * 0.8 + d * 1.7));
    var lean = lerp(0.3, -0.18, smooth((f - rp + 0.035) / 0.07)) + (r4[nn] - 0.5) * 0.02;
    var lx = (r5[nn] - 0.5) * 0.01, lz = z + Math.sin(lean) * SH / 2;
    P.set(bp.x + lx * bp.c + lz * bp.s, DESK + WALL + Math.cos(lean) * SH / 2, bp.z - lx * bp.s + lz * bp.c);
    Q.setFromAxisAngle(XAX, lean).premultiply(bp.q); setB(0.006, 0.01 + 0.01 * r3[nn], 0, 0); SX = SY = 1;
  }
  // 06 Signed: a bundle; the letter slides off the top towards the reader as you scroll
  function signed(nn) {
    var bx = SBX; SX = SY = 1;
    var top = DESK + 0.002 + (per + 1) * 0.0022;
    if (nn === 0) {
      var g = smoother(signH);
      P.set(lerp(bx, bx - 0.35, g), lerp(top + 0.002, DESK + 0.003, smooth((g - 0.55) / 0.45)) + 0.05 * Math.sin(Math.PI * g), lerp(SBZ, SBZ + 1.3, g));
      flat(Q, lerp(0.05, -0.22, g), 0); setB(0.012 + 0.04 * Math.sin(Math.PI * g), 0.004, 0, 0);
      return;
    }
    var b = bundleIdx[nn], s = b & 3, l = b >> 2;
    P.set(bx + (s & 1 ? 0.225 : -0.225), DESK + 0.002 + l * 0.0022, SBZ + (s & 2 ? 0.31 : -0.31));
    flat(Q, (r4[nn] - 0.5) * 0.02, 0); setB(0.002, 0, 0, 0);
  }
  var forms = [loose, sorted, shipped, routed, filed, signed];

  // who moves first in each transition, so stacks build bottom up and the next sheet to move is always on top
  function delayOf(ka, nn) {
    if (ka === 2) return cardOf[nn] >= 0 ? 0.25 * r2[nn] : stackLayer[nn] / Math.max(1, maxLayer);
    if (ka === 3) return fileRank[nn] / (N - 1);
    if (ka === 4) return nn === 0 ? 1 : bundleIdx[nn] / (N - 2);
    return delay[nn];
  }
  // filing: lift the top sheet off its stack, carry it upright over the rim, lower it straight down into its slot
  var UPV = new THREE.Vector3(), PB = new THREE.Vector3(), QB = new THREE.Quaternion(), CLEAR = 0.62;
  function intoBox(nn, e) {
    if (e <= 0) { P.copy(PA); Q.copy(QA); B[0] = BA[0]; B[1] = BA[1]; B[2] = BA[2]; B[3] = BA[3]; SX = SXA; SY = SYA; return; }
    if (e >= 1) return;
    PB.copy(P); QB.copy(Q); UPV.set(0, 1, 0).applyQuaternion(QB);
    var b0 = B[0], b1 = B[1], g;
    if (e < 0.12) { g = smooth(e / 0.12); P.set(PA.x, PA.y + 0.22 * g, PA.z); Q.copy(QA); B[0] = lerp(BA[0], 0.03, g); B[1] = BA[1]; B[2] = 0; }
    else if (e < 0.7) {
      g = (e - 0.12) / 0.58; var s2 = smooth(g);
      P.set(lerp(PA.x, PB.x + UPV.x * CLEAR, s2), lerp(PA.y + 0.22, PB.y + UPV.y * CLEAR, s2) + Math.sin(Math.PI * g) * 0.55, lerp(PA.z, PB.z + UPV.z * CLEAR, s2));
      Q.copy(QA).slerp(QB, smooth(g * 1.25));
      B[0] = 0.03 + 0.05 * Math.sin(Math.PI * g); B[1] = 0.01; B[2] = reduce ? 0 : 0.012 * Math.sin(Math.PI * g);
    } else {
      g = smooth((e - 0.7) / 0.3);
      P.set(PB.x + UPV.x * CLEAR * (1 - g), PB.y + UPV.y * CLEAR * (1 - g), PB.z + UPV.z * CLEAR * (1 - g));
      Q.copy(QB); B[0] = lerp(0.03, b0, g); B[1] = lerp(0.01, b1, g); B[2] = 0;
    }
    B[3] = r5[nn] * TAU; SX = lerp(SXA, 1, smooth(e * 2)); SY = lerp(SYA, 1, smooth(e * 2));
  }
  // unfiling: pull the sheet straight up out of its slot until it clears the rim, carry it over, lay it on the bundle
  function outOfBox(nn, e) {
    if (e <= 0) { P.copy(PA); Q.copy(QA); B[0] = BA[0]; B[1] = BA[1]; B[2] = BA[2]; B[3] = BA[3]; SX = SXA; SY = SYA; return; }
    if (e >= 1) return;
    PB.copy(P); QB.copy(Q); UPV.set(0, 1, 0).applyQuaternion(QA);
    var b0 = B[0], g;
    if (e < 0.3) { g = smooth(e / 0.3); P.set(PA.x + UPV.x * CLEAR * g, PA.y + UPV.y * CLEAR * g, PA.z + UPV.z * CLEAR * g); Q.copy(QA); B[0] = BA[0]; B[1] = BA[1]; B[2] = 0; }
    else if (e < 0.84) {
      g = (e - 0.3) / 0.54; var s2 = smooth(g);
      P.set(lerp(PA.x + UPV.x * CLEAR, PB.x, s2), lerp(PA.y + UPV.y * CLEAR, PB.y + 0.32, s2) + Math.sin(Math.PI * g) * 0.45, lerp(PA.z + UPV.z * CLEAR, PB.z, s2));
      Q.copy(QA).slerp(QB, smooth(g * 1.2));
      B[0] = 0.03 + 0.05 * Math.sin(Math.PI * g); B[1] = 0.01; B[2] = reduce ? 0 : 0.012 * Math.sin(Math.PI * g);
    } else {
      g = smooth((e - 0.84) / 0.16);
      P.set(PB.x, PB.y + 0.32 * (1 - g), PB.z); Q.copy(QB); B[0] = lerp(0.03, b0, g); B[1] = 0; B[2] = 0;
    }
    B[3] = r5[nn] * TAU; SX = SY = 1;
  }

  // a lifted, swaying flight from pose A to pose B, with flutter and flex; lands, then slides to a stop
  function flight(nn, e) {
    if (e <= 0) { P.copy(PA); Q.copy(QA); B[0] = BA[0]; B[1] = BA[1]; B[2] = BA[2]; B[3] = BA[3]; SX = SXA; SY = SYA; return; }
    if (e >= 1) return;
    var dx = P.x - PA.x, dz = P.z - PA.z, dy = P.y - PA.y, hd = Math.sqrt(dx * dx + dz * dz), dist = Math.sqrt(hd * hd + dy * dy);
    var ev = smoother(e / 0.86), eh = 1 - Math.pow(1 - e, 2.4), air = Math.sin(Math.PI * e), far = Math.min(1, dist / 2);
    var px = hd > 1e-4 ? -dz / hd : 1, pz = hd > 1e-4 ? dx / hd : 0;
    var lift = (0.22 + 0.24 * Math.pow(dist, 0.75)) * (0.7 + 0.6 * r2[nn]);
    var sway = reduce ? 0 : (0.1 + 0.22 * r3[nn]) * Math.sin(Math.PI * ev) * Math.sin(ev * Math.PI * (2 + 2 * r4[nn]) + r5[nn] * TAU) * far;
    tq.copy(QA).slerp(Q, smoother(e));
    AXIS.set(px, 0, pz);
    tq2.setFromAxisAngle(AXIS, reduce ? 0 : (0.26 + 0.3 * r6[nn]) * Math.sin(Math.PI * ev) * Math.sin(ev * Math.PI * 3 + r1[nn] * TAU) * far);
    Q.copy(tq2).multiply(tq);
    B[0] = lerp(BA[0], B[0], e) + air * (0.09 + 0.1 * r2[nn]) * far;
    B[1] = lerp(BA[1], B[1], e) + air * 0.03 * far;
    B[2] = air * 0.035 * far; B[3] = r5[nn] * TAU;
    SX = lerp(SXA, SX, e); SY = lerp(SYA, SY, e);
    P.set(lerp(PA.x, P.x, eh) + px * sway, lerp(PA.y, P.y, ev) + lift * Math.sin(Math.PI * ev), lerp(PA.z, P.z, eh) + pz * sway);
  }

  // where each screen sits: one stands on the desk facing you, the others wait in a row at the back
  var DOCK_X = [-2.5, -0.85, 0.8, 2.3];
  function layoutScreens() {
    for (var jj = 0; jj < 4; jj++) {
      var f = 0.35 * foc[jj] + 0.65 * smooth(foc[jj]), s = SCR[jj];
      var ds = 0.42, fs = s.phone ? 1.4 : 1.3;
      var dxp = DOCK_X[jj], fxp = 0;
      SS[jj] = lerp(ds, fs, f);
      var halfH = (s.h / 2 + 0.08) * SS[jj];
      var standH = lerp(0.1, 0.42, f);
      SP[jj].set(lerp(dxp, fxp, f), DESK + standH + halfH, lerp(-2.6, 0.8, f) + Math.sin(Math.PI * f) * 0.9);
      SQ[jj].setFromAxisAngle(YAX, lerp(-0.05, -0.08, f));
    }
  }
  function routeAt(h) {                                // camera position along the thread, from hold progress
    var st = stepAt(h * HOLD[3], NST, DW_R, MV_R);
    var a = st[0], f = st[1];
    return a >= NST - 1 ? stU[NST - 1] : lerp(stU[a], stU[a + 1], smooth(f) * 0.86 + f * 0.14);
  }

  /* ---------------------------------------------------------------- cameras */
  var C3 = new THREE.Vector3();
  function camFor(ch, h, o) {                          // [pos xyz, target xyz, aperture]
    if (ch === 0) { o[0] = 0.4; o[1] = 4.4 + 0.3 * h; o[2] = 15.2 - 1.4 * h; o[3] = 0; o[4] = -1.2; o[5] = 0.2; o[6] = 1.0; }
    else if (ch === 1) { o[0] = 1.0 * h; o[1] = 7.0 - 0.5 * h; o[2] = 11.8 - 1.8 * h; o[3] = 0.6 * h; o[4] = -2.3; o[5] = -1.2; o[6] = 0.55; }
    else if (ch === 2) { o[0] = (h - 0.5) * 1.2; o[1] = 0.35; o[2] = 12.4; o[3] = 0; o[4] = -0.75; o[5] = 0; o[6] = 0.8; }
    else if (ch === 3) { sample(routeAt(h), C3); o[0] = C3.x + 0.6; o[1] = 0.5; o[2] = C3.z + 5.9; o[3] = C3.x - 0.2; o[4] = -2.2; o[5] = C3.z - 0.15; o[6] = 1.25; }
    else if (ch === 4) { o[3] = FX + 0.1 - 0.3 * h; o[4] = -2.05; o[5] = 0.0; o[0] = o[3] + 1.5 - 1.3 * h; o[1] = o[4] + 5.2 - 0.35 * h; o[2] = o[5] + 7.9 - 0.5 * h; o[6] = 1.1; }
    else { o[3] = SBX - 0.1 - 0.25 * h; o[4] = lerp(-2.08, -2.3, h); o[5] = lerp(SBZ + 0.1, SBZ + 1.0, h); o[0] = o[3] + 0.6; o[1] = o[4] + 2.95 - 0.35 * h; o[2] = o[5] + 4.7 - 0.9 * h; o[6] = 1.35; }
  }

  /* ---------------------------------------------------------------- page wiring */
  var stageTop = 0, travel = 1, barPx = 0, vW = 1, vH = 1;
  function measure() {
    barPx = parseFloat(getComputedStyle(pin).top) || 0;
    stageTop = stage.getBoundingClientRect().top + window.pageYOffset - barPx;
    travel = Math.max(1, stage.offsetHeight - pin.offsetHeight);
  }
  function scrollToHold(ch, h) {
    measure();
    window.scrollTo({ top: stageTop + travel * (START[ch] + HOLD[ch] * h) / TOTAL, behavior: reduce ? 'auto' : 'smooth' });
  }
  railBtns.forEach(function (b) { b.addEventListener('click', function () { var ch = +b.getAttribute('data-k'); scrollToHold(ch, ch === 2 || ch === 3 ? holdOf(ch, 0) : 0.5); }); });
  [].slice.call(pin.querySelectorAll('[data-goto]')).forEach(function (b) {
    b.addEventListener('click', function (e) { e.preventDefault(); var ch = +b.getAttribute('data-goto'); scrollToHold(ch, ch === 2 || ch === 3 ? holdOf(ch, 0) : 0.5); });
  });
  var curSys = -1, curStop = -1;
  function setSys(jj) { if (jj === curSys) return; curSys = jj; sysTabs.forEach(function (t, q) { t.setAttribute('aria-selected', q === jj ? 'true' : 'false'); }); sysPanes.forEach(function (p, q) { p.hidden = q !== jj; }); }
  function setStop(jj) { if (jj === curStop) return; curStop = jj; stopPanes.forEach(function (p, q) { p.hidden = q !== jj; }); yearTags.forEach(function (t, q) { t.classList.toggle('is-on', q === jj); }); }
  setSys(0); setStop(0);
  sysTabs.forEach(function (t, q) { t.addEventListener('click', function () { scrollToHold(2, holdOf(2, q)); }); });
  yearTags.forEach(function (t, q) { t.addEventListener('click', function () { scrollToHold(3, holdOf(3, q)); }); });
  if (hudN) hudN.textContent = String(N);

  var px = 0, py = 0, pvx = 0, pvy = 0, pointerIn = false, lastPt = 0, inShip = false, hoverSys = -1;
  var ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  if (!coarse && !reduce) {
    view.addEventListener('pointermove', function (e) {
      var r = view.getBoundingClientRect(), now = performance.now();
      var nx = ((e.clientX - r.left) / r.width) * 2 - 1, ny = -(((e.clientY - r.top) / r.height) * 2 - 1);
      var dt = Math.max(8, now - lastPt) / 1000;
      if (pointerIn && dt < 0.2) { pvx = lerp(pvx, (nx - px) / dt, 0.5); pvy = lerp(pvy, (ny - py) / dt, 0.5); }
      px = nx; py = ny; lastPt = now; pointerIn = true;
    });
    view.addEventListener('pointerleave', function () { pointerIn = false; pvx = pvy = 0; });
  }
  view.addEventListener('click', function (e) {
    if (!inShip || (e.target.closest && e.target.closest('button,a'))) return;
    var r = view.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
    ray.setFromCamera(ndc, camera);
    var hit = ray.intersectObjects(slabs, false)[0];
    if (hit) scrollToHold(2, holdOf(2, hit.object.userData.sys));
  });

  /* ---------------------------------------------------------------- post pass: depth of field, tone, grain */
  var post = null;
  var POST_FS = [
    'uniform sampler2D tColor; uniform vec2 uRes; uniform float uFar, uFocus, uBlur, uMaxR, uTime, uGrain, uVig, uExposure;',
    'varying vec2 vUv;',
    'float hash12( vec2 p ) { vec3 p3 = fract( vec3( p.xyx ) * 0.1031 ); p3 += dot( p3, p3.yzx + 33.33 ); return fract( ( p3.x + p3.y ) * p3.z ); }',
    'float coc( float a ) { float z = max( a * uFar, 0.1 ); return min( abs( 1.0 / uFocus - 1.0 / z ) * uBlur, uMaxR ); }',
    'vec3 toSRGB( vec3 c ) { return mix( c * 12.92, 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) ); }',
    'void main() {',
    '  vec4 c0 = texture2D( tColor, vUv );',
    '  float r0 = coc( c0.a );',
    '  vec3 acc = c0.rgb; float wsum = 1.0;',
    '  float rot = hash12( gl_FragCoord.xy ) * 6.2831853;',
    '  for ( int i = 0; i < 24; i ++ ) {',
    '    float fi = float( i ) + 0.5; float rr = sqrt( fi / 24.0 ); float th = fi * 2.3999632 + rot;',
    '    float d = rr * uMaxR;',
    '    vec4 s = texture2D( tColor, vUv + vec2( cos( th ), sin( th ) ) * d / uRes );',
    '    float rs = coc( s.a );',
    '    float w = s.a > c0.a + 0.003 ? clamp( min( rs, r0 ) - d + 1.0, 0.0, 1.0 ) : clamp( rs - d + 1.0, 0.0, 1.0 );',
    '    acc += s.rgb * w; wsum += w;',
    '  }',
    '  vec3 col = acc / wsum * uExposure;',
    '  float l = dot( col, vec3( 0.2126, 0.7152, 0.0722 ) );',
    '  float t = l < 0.78 ? l : 0.78 + 0.22 * ( 1.0 - exp( -( l - 0.78 ) / 0.22 ) );',
    '  col *= l > 1e-5 ? t / l : 1.0;',
    '  vec2 q = vUv - 0.5; col *= 1.0 - uVig * dot( q, q ) * 1.5;',
    '  vec3 o = toSRGB( clamp( col, 0.0, 1.0 ) );',
    '  o += ( hash12( gl_FragCoord.xy + fract( uTime * 7.31 ) * 719.0 ) - 0.5 ) * uGrain;',
    '  gl_FragColor = vec4( o, 1.0 );',
    '}'].join('\n');
  function makePost() {
    if (post) return;
    var rt = new THREE.WebGLMultisampleRenderTarget(4, 4, { format: THREE.RGBAFormat, type: THREE.HalfFloatType });
    rt.samples = 4;
    var mat = new THREE.ShaderMaterial({
      uniforms: { tColor: { value: rt.texture }, uRes: { value: new THREE.Vector2(4, 4) }, uFar: U.far, uFocus: { value: 16 }, uBlur: { value: 30 }, uMaxR: { value: 8 }, uTime: { value: 0 }, uGrain: { value: 0.035 }, uVig: { value: 0.32 }, uExposure: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader: POST_FS, depthTest: false, depthWrite: false
    });
    var quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
    var ps = new THREE.Scene(); ps.add(quad);
    post = { rt: rt, mat: mat, scene: ps, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
  }

  /* ---------------------------------------------------------------- day and night */
  var PAL = {
    day: { clear: '#e9ecf1', floor: '#dce0e7', key: 2.6, keyColor: '#fffaf3', hemi: 1.1, env: 0.32, lamp: 0, exposure: 1.0, trans: 0.42, grain: 0.03 },
    night: { clear: '#0b0f19', floor: '#1d2332', key: 0.16, keyColor: '#9fb2ff', hemi: 0.05, env: 0.07, lamp: 420, exposure: 1.1, trans: 0.1, grain: 0.045 }
  };
  var pal = PAL.day, clearLin = new THREE.Color();
  function applyDesk() {
    var night = root.getAttribute('data-desk') === 'night';
    pal = night ? PAL.night : PAL.day;
    if (night && !envNight) envNight = studioEnv(true);
    scene.environment = night ? envNight : envDay;
    clearLin.copy(lin(pal.clear)); scene.fog.color.copy(clearLin); setClear();
    floorMat.color.copy(lin(pal.floor));
    key.intensity = pal.key; key.color.copy(lin(pal.keyColor)); key.castShadow = !night;
    lamp.intensity = pal.lamp; lamp.castShadow = night;
    hemi.intensity = pal.hemi;
    envMats.forEach(function (e) { e[0].envMapIntensity = e[1] * pal.env; });
    U.trans.value = pal.trans; U.shotGain.value = night ? 0.9 : 1.0;
    renderer.toneMappingExposure = pal.exposure;
    allMats.forEach(function (m) { m.needsUpdate = true; });
  }
  function setClear() { renderer.setClearColor(tier === 2 ? clearLin : new THREE.Color(pal.clear), 1); }
  function applyTier() {
    root.classList.toggle('gl-lite', tier === 0);
    var dpr = Math.min(window.devicePixelRatio || 1, tier === 0 ? 1 : 1.5);
    renderer.setPixelRatio(dpr);
    renderer.shadowMap.enabled = tier > 0;
    if (tier === 2) { makePost(); renderer.toneMapping = THREE.NoToneMapping; renderer.outputEncoding = THREE.LinearEncoding; }
    else { renderer.toneMapping = THREE.CustomToneMapping; renderer.outputEncoding = THREE.sRGBEncoding; }
    allMats.forEach(function (m) { m.needsUpdate = true; });
    setClear(); resize();
  }
  function resize() {
    var w = view.clientWidth, h = view.clientHeight; if (!w || !h) return;
    vW = w; vH = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    measureFree();
    wide = Math.max(0, Math.min(1, (camera.aspect - 0.9) / 0.5));
    if (post) {
      var pr = renderer.getPixelRatio();
      post.rt.setSize(Math.round(w * pr), Math.round(h * pr));
      post.mat.uniforms.uRes.value.set(Math.round(w * pr), Math.round(h * pr));
      post.mat.uniforms.uMaxR.value = Math.round(8 * pr * Math.max(0.8, h / 900));
    }
    measure();
  }
  // The animation knows where the glass is. For each chapter, measure its card (every system and stop variant,
  // since they swap while the chapter is open), the rail and the hud, and keep the open part of the screen. The
  // camera centres its subject in that space, and 3D labels never sit under glass.
  var narrowMQ = window.matchMedia('(max-aspect-ratio: 1/1), (max-width: 760px) and (min-height: 561px)');
  var railEl = pin.querySelector('.rail'), hudEl = pin.querySelector('.hud');
  var FREE = [], CARD = [], RAILB = null, HUDB = null, lastFr = '';
  function boxOf(el) {                                 // layout box inside the pin, transforms ignored
    var x = 0, y = 0, e = el;
    while (e && e !== pin) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; }
    return [x, y, x + el.offsetWidth, y + el.offsetHeight];
  }
  function shown(el) { return el && el.offsetParent !== null && getComputedStyle(el).display !== 'none'; }
  function measureFree() {
    var W = view.clientWidth, H = view.clientHeight; if (!W || !H) return;
    var narrow = narrowMQ.matches, pr = pin.getBoundingClientRect(), gap = Math.max(12, Math.min(32, W * 0.022));
    var rb = shown(railEl) ? railEl.getBoundingClientRect() : null;
    RAILB = rb ? [rb.left - pr.left, rb.top - pr.top, rb.right - pr.left, rb.bottom - pr.top] : null;
    HUDB = shown(hudEl) ? boxOf(hudEl) : null;
    chapters.forEach(function (ch, k) {
      var copy = ch.querySelector('.chapter__copy'); if (!copy) return;
      var vars = [].slice.call(copy.querySelectorAll('.sys__pane, .stop')), was = vars.map(function (v) { return v.hidden; }), box = null;
      function grow() { var b = boxOf(copy); box = box ? [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])] : b; }
      if (vars.length) { vars.forEach(function (v, q) { vars.forEach(function (o, r) { o.hidden = r !== q; }); grow(); }); vars.forEach(function (v, q) { v.hidden = was[q]; }); }
      else grow();
      CARD[k] = box;
      var f = narrow
        ? [gap * 0.5, box[3] + gap * 0.6, W - gap * 0.5, (RAILB ? RAILB[1] : H) - gap * 0.4]
        : [box[2] + gap, gap, (RAILB ? RAILB[0] - gap * 0.5 : W - gap), H - (HUDB ? H - HUDB[1] + gap * 0.5 : gap)];
      if (f[2] - f[0] < W * 0.3) f[0] = Math.max(0, f[2] - W * 0.3);     // never squeeze the subject into a sliver:
      if (f[3] - f[1] < H * 0.26) f[1] = Math.max(0, f[3] - H * 0.26);   // widen away from the glass instead
      FREE[k] = f;
    });
    lastFr = '';
  }
  // the full canvas is a window onto a frame centred on the open space: the subject sits there, the rest of the
  // scene carries on under the glass
  function setFrame(x0, y0, x1, y1) {
    var w = Math.max(40, x1 - x0), h = Math.max(40, y1 - y0);
    var key = x0.toFixed(1) + ',' + y0.toFixed(1) + ',' + w.toFixed(1) + ',' + h.toFixed(1) + ',' + vW + ',' + vH;
    if (key === lastFr) return; lastFr = key;
    camera.aspect = w / h;
    camera.setViewOffset(w, h, -x0, -y0, vW, vH);
  }
  function underGlass(x, y) {
    var c = CARD[lastK < 0 ? 0 : lastK];
    if (c && x > c[0] - 56 && x < c[2] + 56 && y > c[1] - 8 && y < c[3] + 48) return true;
    if (RAILB && x > RAILB[0] - 56 && x < RAILB[2] + 56 && y > RAILB[1] - 8 && y < RAILB[3] + 48) return true;
    if (HUDB && x > HUDB[0] - 56 && x < HUDB[2] + 56 && y > HUDB[1] - 8) return true;
    return x < 20 || x > vW - 20 || y < 40;
  }
  document.addEventListener('deskchange', applyDesk);
  if (window.ResizeObserver) { new ResizeObserver(resize).observe(view); new ResizeObserver(measure).observe(document.body); }
  else window.addEventListener('resize', resize);
  window.addEventListener('load', function () { measureFree(); measure(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measureFree(); measure(); });
  applyDesk(); applyTier();

  /* ---------------------------------------------------------------- frame */
  var S3 = new THREE.Vector3(), MX = new THREE.Matrix4(), LOOK = new THREE.Vector3(), W3 = new THREE.Vector3(), O = new THREE.Vector3(), D = new THREE.Vector3(),
      CR = new THREE.Vector3(), CU = new THREE.Vector3(), FOCUS = new THREE.Vector3(), LP = new THREE.Vector3();
  var CA = [0, 0, 0, 0, 0, 0, 0], CB = [0, 0, 0, 0, 0, 0, 0];
  var uT = 0, uS = 0, vS = 0, last = 0, running = false, visible = true, started = false, lastK = -1, stScale = STN.map(function () { return 0; });
  var frameAvg = 16, frames = 0, slowFor = 0;
  var VMAX = 1.8;                                       // timeline units per second: sheets never race

  function place(el, wx, wy, wz, w) {
    if (w <= 0.01) { if (el.style.visibility !== 'hidden') { el.style.opacity = '0'; el.style.visibility = 'hidden'; } return; }
    W3.set(wx, wy, wz).project(camera);
    el.style.visibility = 'visible'; el.style.opacity = w.toFixed(2);
    el.style.transform = 'translate(' + ((W3.x * 0.5 + 0.5) * vW).toFixed(1) + 'px,' + ((-W3.y * 0.5 + 0.5) * vH).toFixed(1) + 'px) translate(-50%,-100%)';
  }
  function cut() { canvas.classList.add('is-cut'); setTimeout(function () { canvas.classList.remove('is-cut'); }, 60); }

  function follow(dt) {
    uT = clamp01((window.pageYOffset - stageTop) / travel) * TOTAL;
    if (!started || reduce) { uS = uT; vS = 0; started = true; return; }
    var gap = uT - uS;
    if (Math.abs(gap) > 1.6) { cut(); uS = uT; vS = 0; return; }   // a long jump cuts instead of racing through
    var w = 11, a = w * w * gap - 2 * w * vS;                     // critically damped follow, with a speed limit
    vS = Math.max(-VMAX, Math.min(VMAX, vS + a * dt));
    uS += vS * dt;
    if (Math.abs(uT - uS) < 1e-4 && Math.abs(vS) < 1e-3) { uS = uT; vS = 0; }
  }

  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    var raw = (now - last) / 1000 || 0.016, dt = Math.min(0.1, raw); last = now;   // keeps real time down to 10 fps
    if (!reduce) time += dt;
    U.time.value = time;
    follow(dt);

    // quality: step down when frames are slow for a while
    frameAvg = frameAvg * 0.95 + Math.min(raw, 0.25) * 1000 * 0.05; frames++;
    if (!lockTier && frames > 90) { if (frameAvg > 27) slowFor += dt; else slowFor = 0; if (slowFor > 1.5 && tier > 0) { tier--; slowFor = 0; frames = 0; applyTier(); } }

    // where we are: chapter ka holding (m = 0), or moving from ka to ka + 1
    var ka = 5, m = 0, h = 1, c;
    for (c = 0; c < 6; c++) {
      if (uS <= START[c] + HOLD[c] || c === 5) { ka = c; m = 0; h = clamp01((uS - START[c]) / HOLD[c]); break; }
      if (uS < START[c + 1]) { ka = c; m = (uS - START[c] - HOLD[c]) / MOVE; h = 1; break; }
    }
    var kb = Math.min(5, ka + 1);
    var ship = ka === 2 ? (m > 0 ? 1 - m : 1) : (ka === 1 ? m : 0);
    var route = ka === 3 ? (m > 0 ? 1 - m : 1) : (ka === 2 ? m : 0);
    inShip = ka === 2 && m === 0;
    U.shotOn.value = ship > 0 ? 1 : 0;

    // Shipped: the presented system follows scroll continuously
    var hs = ka === 2 ? h : (ka < 2 ? 0 : 1), st2 = stepAt(hs * HOLD[2], NSYS, DW_S, SW_S);
    for (j = 0; j < 4; j++) foc[j] = 0;
    foc[st2[0]] = 1 - st2[1]; if (st2[0] < NSYS - 1) foc[st2[0] + 1] = st2[1];
    if (ka <= 2) setSys(st2[1] < 0.5 ? st2[0] : st2[0] + 1);
    shipReveal = (ka === 2 && m > 0) ? clamp01(1 - m * 1.8) : clamp01((ship - 0.4) / 0.6);
    var bodyA = (ka === 2 && m > 0) ? smooth(1 - m * 1.4) : smooth((ship - 0.2) / 0.65);
    if (ship > 0) layoutScreens();
    for (j = 0; j < 4; j++) {
      var dv = devices[j], on = bodyA > 0.01;
      dv.grp.visible = on;
      if (on) {
        var sc = SS[j] * bodyA;
        dv.grp.position.copy(SP[j]); dv.grp.quaternion.copy(SQ[j]); dv.grp.scale.setScalar(Math.max(1e-4, sc));
        var bottomLocal = -(SCR[j].h / 2 + 0.08), neckLen = Math.max(0.01, (SP[j].y + bottomLocal * sc - DESK) / Math.max(sc, 1e-4));
        dv.neck.scale.y = neckLen; dv.neck.position.set(0, bottomLocal - neckLen / 2, -0.08);
        dv.base.position.set(0, bottomLocal - neckLen + 0.015, 0.02);
        dv.screen.visible = shipReveal > 0.985 && ka === 2;
      }
    }

    // Routed: the stop follows scroll; the thread is drawn up to where the camera is
    var hr = ka === 3 ? h : (ka < 3 ? 0 : 1), st3 = stepAt(hr * HOLD[3], NST, DW_R, MV_R);
    var stopNow = st3[1] < 0.5 ? st3[0] : st3[0] + 1;
    if (ka === 2 || ka === 3) setStop(stopNow);
    routeGroup.visible = route > 0.001;
    if (routeGroup.visible) {
      var ra = smooth(route), uc = routeAt(hr);
      threadGeo.setDrawRange(0, Math.floor(Math.min(1, uc + 0.025 * ra) * ra * NSEG_T) * 36);
      for (n = 0; n < NST; n++) { var ap = clamp01((ra * 1.15 - stU[n]) / 0.12); stScale[n] = ap; pins[n].visible = ap > 0.001; pins[n].position.y = DESK + (1 - smooth(ap)) * 0.9; }
    } else { for (n = 0; n < NST; n++) stScale[n] = 0; }
    fileH = ka === 4 ? h : (ka < 4 ? 0 : 1);
    signH = ka === 5 ? h : 0;

    // camera: blend the two chapter cameras, lift a little on the way, frame for narrow screens
    // (while filing, the camera reaches the boxes early, so you watch them fill)
    camFor(ka, h, CA);
    var ce = 0;
    if (m > 0) { camFor(kb, 0, CB); ce = ka === 3 ? smooth(Math.min(1, m / 0.62)) : 0.45 * m + 0.55 * smooth(m); for (n = 0; n < 7; n++) CA[n] += (CB[n] - CA[n]) * ce; CA[1] += Math.sin(Math.PI * m) * 0.7; }
    var fA = FREE[ka], fB = FREE[kb] || fA;
    if (fA) { var fe = m > 0 ? ce : 0; setFrame(lerp(fA[0], fB[0], fe), lerp(fA[1], fB[1], fe), lerp(fA[2], fB[2], fe), lerp(fA[3], fB[3], fe)); }
    var fit = Math.max(1, Math.min(2.0, 1.15 / camera.aspect));
    scene.fog.near = 26 * fit; scene.fog.far = 64 * fit;
    var drop = 0;
    var hand = reduce ? 0 : 1;
    LOOK.set(CA[3], CA[4] - drop, CA[5]);
    camera.position.set(LOOK.x + (CA[0] - CA[3]) * fit + Math.sin(time * 0.37) * 0.025 * hand, CA[4] + (CA[1] - CA[4]) * fit - drop * 0.4 + Math.sin(time * 0.51 + 1) * 0.018 * hand, LOOK.z + (CA[2] - CA[5]) * fit);
    camera.lookAt(LOOK); camera.updateMatrixWorld();
    FOCUS.set(CA[3], CA[4], CA[5]);
    // the lights follow the work: the key's shadow frustum and the night lamp's pool stay on the subject
    LF.set(FOCUS.x, DESK, FOCUS.z);
    key.position.set(LF.x - 6.5, 12, LF.z + 7.5); key.target.position.copy(LF);
    lamp.position.set(LF.x - 4.5, 10.5, LF.z + 7); lamp.target.position.set(LF.x + 0.6, DESK, LF.z - 0.4);

    // pointer air: pushes sheets near the pointer in the direction it moves
    var air = (ka === 0 ? 1 - m : 0) * (pointerIn ? 1 : 0);
    pvx *= Math.exp(-dt * 6); pvy *= Math.exp(-dt * 6);
    if (air > 0) {
      O.copy(camera.position); D.set(px, py, 0.5).unproject(camera).sub(O).normalize();
      CR.set(1, 0, 0).applyQuaternion(camera.quaternion); CU.set(0, 1, 0).applyQuaternion(camera.quaternion);
    }

    // sheets
    var fa = forms[ka], fb = forms[kb], STAG = ka === 3 || ka === 4 ? 0.7 : 0.45;
    for (n = 0; n < N; n++) {
      var e = m <= 0 ? 0 : m >= 1 ? 1 : smooth((m - delayOf(ka, n) * STAG) / (1 - STAG)), flying = 0;
      if (e <= 0) { flying = fa(n, time) || 0; }
      else if (e >= 1) { fb(n, time); }
      else {
        flying = fa(n, time) || 0; PA.copy(P); QA.copy(Q); BA[0] = B[0]; BA[1] = B[1]; BA[2] = B[2]; BA[3] = B[3]; SXA = SX; SYA = SY;
        fb(n, time);
        if (ka === 3) intoBox(n, e); else if (ka === 4) outOfBox(n, e); else flight(n, e);
      }
      if (ka === 0 && (air > 0 || ox[n] !== 0 || oy[n] !== 0 || oz[n] !== 0)) {
        var fx = 0, fy = 0, fz = 0;
        if (air > 0) {
          V.subVectors(P, O); var pr = V.dot(D);
          if (pr > 0) {
            V.addScaledVector(D, -pr); var dl = V.length();
            if (dl < 2.2) {
              var q = (1 - dl / 2.2); q = q * q * air * (flying ? 1 : 0.25);
              var spd = Math.min(6, Math.sqrt(pvx * pvx + pvy * pvy));
              fx = (CR.x * pvx + CU.x * pvy) * q * 2.2 + (dl > 1e-4 ? V.x / dl : 0) * q * spd * 0.6;
              fy = flying ? (CR.y * pvx + CU.y * pvy) * q * 2.2 + q * spd * 0.5 : 0;
              fz = (CR.z * pvx + CU.z * pvy) * q * 2.2 + (dl > 1e-4 ? V.z / dl : 0) * q * spd * 0.6;
            }
          }
        }
        var kk2 = flying ? 2.2 : 3.5, cd = flying ? 1.6 : 4.0;
        vx[n] += (fx - kk2 * ox[n] - cd * vx[n]) * dt; vy[n] += (fy - kk2 * oy[n] - cd * vy[n]) * dt; vz[n] += (fz - kk2 * oz[n] - cd * vz[n]) * dt;
        ox[n] += vx[n] * dt; oy[n] += vy[n] * dt; oz[n] += vz[n] * dt;
        if (!flying && P.y + oy[n] < DESK + 0.0016) oy[n] = DESK + 0.0016 - P.y;
        if (Math.abs(ox[n]) + Math.abs(oy[n]) + Math.abs(oz[n]) + Math.abs(vx[n]) + Math.abs(vy[n]) + Math.abs(vz[n]) < 1e-4) { ox[n] = oy[n] = oz[n] = vx[n] = vy[n] = vz[n] = 0; }
        P.x += ox[n]; P.y += oy[n]; P.z += oz[n];
        if (ox[n] !== 0 || oz[n] !== 0) { AXIS.set(vz[n], 0, -vx[n]); var av = AXIS.length(); if (av > 1e-4) { AXIS.multiplyScalar(1 / av); tq.setFromAxisAngle(AXIS, Math.min(0.6, av * 0.25)); Q.premultiply(tq); } }
      }
      S3.set(SX, SY, 1); MX.compose(P, Q, S3);
      var mi = n % K, ii = (n / K) | 0;
      meshes[mi].setMatrixAt(ii, MX);
      bendAttrs[mi].setXYZW(ii, B[0], B[1], B[2], B[3]);
    }
    for (n = 0; n < K; n++) { meshes[n].instanceMatrix.needsUpdate = true; bendAttrs[n].needsUpdate = true; }

    // device hover: pointer only
    if (inShip && pointerIn) {
      ndc.set(px, py); ray.setFromCamera(ndc, camera);
      var hv = ray.intersectObjects(slabs, false)[0], hsys = hv ? hv.object.userData.sys : -1;
      if (hsys !== hoverSys) { hoverSys = hsys; view.style.cursor = hsys >= 0 ? 'pointer' : ''; }
    } else if (hoverSys !== -1) { hoverSys = -1; view.style.cursor = ''; }

    // render
    if (tier === 2) {
      var pu = post.mat.uniforms, fd = camera.position.distanceTo(FOCUS);
      pu.uFocus.value = fd; pu.uBlur.value = CA[6] * 80 * renderer.getPixelRatio() * Math.max(0.8, vH / 900);
      pu.uTime.value = time; pu.uGrain.value = pal.grain; pu.uExposure.value = pal.exposure;
      renderer.setRenderTarget(post.rt); renderer.render(scene, camera);
      renderer.setRenderTarget(null); renderer.render(post.scene, post.cam);
    } else {
      renderer.setRenderTarget(null); renderer.render(scene, camera);
    }

    // copy, rail and labels follow the same progress
    for (c = 0; c < chapters.length; c++) {
      var wgt = c === ka ? (m > 0 ? clamp01(1 - m / 0.35) : 1) : (c === kb && m > 0 ? clamp01((m - 0.65) / 0.35) : 0), el = chapters[c];
      if (el._w !== wgt) {
        el._w = wgt; el.style.opacity = wgt.toFixed(3);
        el.style.transform = reduce ? 'none' : 'translateY(' + ((c === ka ? -1 : 1) * (1 - wgt) * 16).toFixed(1) + 'px)';
        (el._cp || (el._cp = el.querySelector('.chapter__copy') || el)).style.pointerEvents = wgt > 0.6 ? 'auto' : 'none';
        if (wgt > 0.6) el.removeAttribute('inert'); else el.setAttribute('inert', '');
      }
    }
    if (cue) { var cw = clamp01(1 - uS * 3).toFixed(2); if (cue.style.opacity !== cw) cue.style.opacity = cw; }
    var kNow = m < 0.5 ? ka : kb;
    if (kNow !== lastK) {
      lastK = kNow;
      railBtns.forEach(function (bt, bi) { if (bi === kNow) bt.setAttribute('aria-current', 'true'); else bt.removeAttribute('aria-current'); });
      if (hudForm) hudForm.textContent = '0' + (kNow + 1) + ' ' + NAMES[kNow];
    }
    if (hudM) {
      var mt = m > 0 ? 'moving ' + Math.round(m * 100) + '%' : ka === 2 ? 'system ' + (st2[1] < 0.5 ? st2[0] + 1 : st2[0] + 2) + ' of 4' : ka === 3 ? 'stop ' + (stopNow + 1) + ' of ' + NST : 'hold';
      if (hudM.textContent !== mt) hudM.textContent = mt;
    }
    var w3 = clamp01((route - 0.75) / 0.25);
    for (n = 0; n < yearTags.length && n < NST; n++) {
      var tw = w3 * clamp01(stScale[n]);
      if (tw > 0) {                                      // labels never sit under the glass or run off the screen
        W3.set(STN[n][0], PIN_Y + 0.6, STN[n][1]).project(camera);
        var lx = (W3.x * 0.5 + 0.5) * vW, ly = (-W3.y * 0.5 + 0.5) * vH;
        if (W3.z > 1 || (n !== stopNow && underGlass(lx, ly))) tw = 0;
        else {
          var xr = RAILB && ly > RAILB[1] - 60 && ly < RAILB[3] + 60 ? RAILB[0] : vW;     // the rail counts as an edge
          tw *= clamp01((Math.min(lx, xr - lx) - 52) / 40) * clamp01((ly - 56) / 30);
        }
      }
      place(yearTags[n], STN[n][0], PIN_Y + 0.6, STN[n][1], tw);
      yearTags[n].style.pointerEvents = w3 > 0.6 ? 'auto' : 'none';
    }
  }

  function start() { if (running || !visible || document.hidden) return; running = true; started = false; last = performance.now(); measure(); requestAnimationFrame(frame); }
  function stop() { running = false; }
  if (window.IntersectionObserver) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) start(); else stop(); }, { rootMargin: '120px' }).observe(stage);
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); stop(); });
  canvas.addEventListener('webglcontextrestored', start);
  if (params.has('debug')) window.__mk = { U: U, key: key, hemi: hemi, mats: allMats, snap: function () { uS = uT; vS = 0; }, state: function () { return { uT: uT, uS: uS, tier: tier, frameAvg: frameAvg, total: TOTAL, start: START, hold: HOLD }; },
    aware: function () { W3.copy(FOCUS).project(camera); return { focus: [(W3.x * 0.5 + 0.5) * vW, (-W3.y * 0.5 + 0.5) * vH], free: FREE, card: CARD, rail: RAILB, hud: HUDB, k: lastK, view: [vW, vH] }; } };
  start();
})();
