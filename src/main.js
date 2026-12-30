import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { buildProceduralDeskDiorama } from './scene/DeskDioramaBuilder.js';
import { buildStraightMruTrack } from './scene/StraightMruTrackBuilder.js';
import { buildMicroKart } from './scene/MicroKartBuilder.js';
import { buildGoldenHourAtmosphere } from './scene/GoldenHourAtmosphere.js';
import { buildRoomEnvironment } from './scene/RoomEnvironmentBuilder.js';
import { createStraightMruPhysics, getSoloDivisorTable } from './physics/StraightMruPhysics.js';
import { createWebAudioSynth } from './audio/WebAudioSynth.js';
import { createKinematicsGraph } from './hud/KinematicsGraph.js';
import { createPostRunAnalysisModal } from './hud/PostRunAnalysisModal.js';
import { initPwaController } from './pwa/PwaController.js';
import { renderLatex } from './utils/latex.js';

async function initApp() {
  initPwaController();

  // Render authentic KaTeX LaTeX formulas on the Welcome Menu formula cards immediately
  const elWfD = document.getElementById('wf-katex-d');
  const elWfV = document.getElementById('wf-katex-v');
  const elWfT = document.getElementById('wf-katex-t');
  if (elWfD) elWfD.innerHTML = renderLatex('\\displaystyle \\textcolor{#38bdf8}{d} = \\textcolor{#f472b6}{v} \\cdot \\textcolor{#34d399}{t}', true);
  if (elWfV) elWfV.innerHTML = renderLatex('\\displaystyle \\textcolor{#fbbf24}{v} = \\frac{\\textcolor{#f472b6}{d}}{\\textcolor{#34d399}{t}}', true);
  if (elWfT) elWfT.innerHTML = renderLatex('\\displaystyle \\textcolor{#34d399}{t} = \\frac{\\textcolor{#f472b6}{d}}{\\textcolor{#fbbf24}{v}}', true);
  const kinematicsGraph = createKinematicsGraph();
  const postRunAnalysis = createPostRunAnalysisModal();
  const container = document.getElementById('canvas-container');

  // -------------------------------------------------------------------------
  // 1. THREE.JS SCENE, RENDERER & ACES FILMIC + UNREAL BLOOM POST-PROCESSING
  // -------------------------------------------------------------------------
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x181312);
  scene.fog = new THREE.FogExp2(0x181312, 0.018);

  const camera = new THREE.PerspectiveCamera(
    54,
    window.innerWidth / window.innerHeight,
    0.002, // 2mm near plane for 1:87 HO micro-scale closeups!
    12.0
  );

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  const urlParams = new URLSearchParams(window.location.search);
  const isScreenshotUrl = urlParams.get('screenshot') === '1';
  const isScreenshotMode = isScreenshotUrl;

  // Immediately initialize Welcome Button warmup state & grab keyboard focus into the iframe
  // so pressing Enter never triggers a parent-frame toolbar Reload button or flashes prematurely
  const earlyBtnWelcomeStart = document.getElementById('btn-welcome-start');
  const earlyWelcomeStartText = document.getElementById('welcome-start-text');
  const earlyWelcomeEnterKbd = document.getElementById('welcome-enter-kbd');
  const earlyWelcomeProgressFill = document.getElementById('welcome-btn-progress-fill');
  if (!isScreenshotMode && earlyBtnWelcomeStart) {
    earlyBtnWelcomeStart.classList.add('is-warming-up');
    if (earlyWelcomeProgressFill) earlyWelcomeProgressFill.style.width = '8%';
    if (earlyWelcomeStartText) earlyWelcomeStartText.textContent = 'CARGANDO PISTA...';
    if (earlyWelcomeEnterKbd) earlyWelcomeEnterKbd.textContent = '8%';
    try {
      window.focus();
      earlyBtnWelcomeStart.focus({ preventScroll: true });
    } catch (_e) {
      // Ignore cross-origin focus restrictions
    }
  }

  const ECO_MODE_STORAGE_KEY = 'deskRacer_ecoMode';
  let ecoModeStoredPref = null;
  try {
    ecoModeStoredPref = window.localStorage ? window.localStorage.getItem(ECO_MODE_STORAGE_KEY) : null;
  } catch (_e) {
    ecoModeStoredPref = null;
  }
  let ecoModeEnabled = !isScreenshotMode && ecoModeStoredPref !== '0';
  let rafId = 0;
  let pendingIdleFrames = 0;
  let lastRenderTimestamp = 0;
  let lastEcoAtmosTimestamp = -100;
  let lastEcoGraphTimestamp = -100;
  const clock = new THREE.Clock();

  const computeTargetPixelRatio = (useEco) => {
    if (isScreenshotUrl) return 1.0;
    if (useEco) return 1.0;
    return Math.min(window.devicePixelRatio || 1, 1.5);
  };

  let pixelRatio = computeTargetPixelRatio(ecoModeEnabled);
  renderer.setPixelRatio(pixelRatio);
  renderer.shadowMap.enabled = !ecoModeEnabled;
  renderer.shadowMap.autoUpdate = !ecoModeEnabled;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.68 + 0.08 * 1.15;
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (typeof wakeRenderLoop === 'function') {
      wakeRenderLoop(3);
    }
  });
  renderer.domElement.addEventListener('pointerdown', () => {
    try {
      if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) {
        document.activeElement.blur();
      }
      window.focus();
    } catch (_e) {
      // ignore focus restrictions
    }
  });
  container.appendChild(renderer.domElement);

  // Subtle 1-time PMREM studio environment so dark metallic/satin surfaces (monitor, BoYata, G915) have crisp reflections
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.08;

  const composer = new EffectComposer(renderer);
  const rtSize = renderer.getDrawingBufferSize(new THREE.Vector2());
  composer.renderTarget1.depthTexture = new THREE.DepthTexture(rtSize.x, rtSize.y, THREE.FloatType);
  composer.renderTarget2.depthTexture = new THREE.DepthTexture(rtSize.x, rtSize.y, THREE.FloatType);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bokehPass = new BokehPass(scene, camera, {
    focus: 0.12,
    aperture: 0.0065 * 0.35,
    maxblur: 0.0045 * 0.35,
  });
  const unusedDepthTarget = bokehPass._renderTargetDepth || bokehPass.renderTargetDepth;
  if (unusedDepthTarget) {
    unusedDepthTarget.dispose();
  }
  bokehPass.setSize = function (width, height) {
    this.materialBokeh.uniforms['aspect'].value = width / height;
  };

  // Single-pass hardware-depth BokehPass with a 25-tap Golden-Angle Vogel Spiral disc kernel:
  // - Reads hardware DepthTexture directly (DEPTH_PACKING = 0 -> zero MeshDepthMaterial geometry pass)
  // - Single render target pass (no extra downsample pass or dual-sampler branching)
  // - Uniform disc coverage at 40% fewer texture fetches than the stock 41-tap concentric ring shader
  bokehPass.materialBokeh.defines.DEPTH_PACKING = 0;
  bokehPass.materialBokeh.fragmentShader = /* glsl */ `
    #include <common>
    varying vec2 vUv;
    uniform sampler2D tColor;
    uniform sampler2D tDepth;
    uniform float maxblur;
    uniform float aperture;
    uniform float nearClip;
    uniform float farClip;
    uniform float focus;
    uniform float aspect;
    #include <packing>

    float getDepth( const in vec2 screenPosition ) {
      return texture2D( tDepth, screenPosition ).x;
    }

    float getViewZ( const in float depth ) {
      #if PERSPECTIVE_CAMERA == 1
        return perspectiveDepthToViewZ( depth, nearClip, farClip );
      #else
        return orthographicDepthToViewZ( depth, nearClip, farClip );
      #endif
    }

    void main() {
      vec2 aspectcorrect = vec2( 1.0, aspect );
      float viewZ = getViewZ( getDepth( vUv ) );
      float rawFactor = focus + viewZ;
      // Keep a generous crystal-sharp focal band (>= ±11mm in macro close-ups) so the entire 13mm
      // kart body, wheels, and helmet stay 100% tack-sharp while background props melt into bokeh
      float deadzone = max( 0.011, focus * 0.095 );
      float absDiff = max( 0.0, abs( rawFactor ) - deadzone );
      // Relative optical circle-of-confusion scaling so close-up macro shots (focus ~ 0.06m) and
      // wide shots (focus ~ 0.50m) both transition smoothly without sudden foreground clipping
      float normScale = 1.0 / max( 0.22, focus * 1.15 );
      float signedFactor = sign( rawFactor ) * absDiff * ( 0.42 + 0.16 * normScale );
      vec2 dofblur = vec2( clamp( signedFactor * aperture, -maxblur, maxblur ) );
      vec2 radius = dofblur * aspectcorrect;

      vec4 col = texture2D( tColor, vUv );
      float centerBlurMag = abs( dofblur.x );
      if ( centerBlurMag < 0.00020 ) {
        gl_FragColor = vec4( col.rgb, 1.0 );
        return;
      }

      // 48-point Golden-Angle Vogel spiral with depth-aware foreground occlusion protection
      // so sharp foreground objects (like the car) never bleed blurry halos onto the background behind them
      float ign = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
      float thetaJitter = ( ign - 0.5 ) * 0.45;
      float cj = cos( thetaJitter );
      float sj = sin( thetaJitter );
      mat2 rotMat = mat2( cj, -sj, sj, cj );

      vec4 acc = col;
      float totalWeight = 1.0;
      for ( int i = 1; i <= 48; i++ ) {
        float fi = float( i );
        float r = sqrt( fi / 48.5 );
        float theta = fi * 2.39996323;
        vec2 offset = rotMat * ( vec2( cos( theta ), sin( theta ) ) * r );
        vec2 sampleUv = vUv + offset * radius;
        float sampleViewZ = getViewZ( getDepth( sampleUv ) );
        float sampleDiff = max( 0.0, abs( focus + sampleViewZ ) - deadzone );

        // Prevent background pixels from sampling sharp closer foreground pixels across depth edges
        float fgReject = ( sampleViewZ > viewZ + 0.006 )
          ? smoothstep( 0.0, max( 0.008, absDiff * 0.55 ), sampleDiff )
          : 1.0;
        float w = ( 1.0 - 0.26 * r * r ) * fgReject;
        acc += texture2D( tColor, sampleUv ) * w;
        totalWeight += w;
      }

      gl_FragColor = vec4( acc.rgb / totalWeight, 1.0 );
    }
  `;
  bokehPass.materialBokeh.needsUpdate = true;

  composer.addPass(bokehPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.06, // strength (crisp glow for night scene LEDs, cyan mousepad & under-track strips)
    0.22, // radius
    1.15  // threshold (only HDR embers/LEDs > 1.15 bloom — prevents white helmet halo!)
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  const fxaaPass = new ShaderPass(FXAAShader);
  const drawSize = renderer.getDrawingBufferSize(new THREE.Vector2());
  fxaaPass.material.uniforms['resolution'].value.set(1.0 / drawSize.x, 1.0 / drawSize.y);
  composer.addPass(fxaaPass);

  const btnEcoModeHud = document.getElementById('btn-eco-mode');
  const btnEcoModeHudText = document.getElementById('btn-eco-mode-text');
  const btnEcoModeWelcome = document.getElementById('btn-eco-mode-welcome');
  const btnEcoModeWelcomeText = document.getElementById('btn-eco-mode-welcome-text');

  function syncEcoButtonsUI() {
    if (btnEcoModeHud) {
      btnEcoModeHud.classList.toggle('is-eco', ecoModeEnabled);
      btnEcoModeHud.setAttribute('aria-pressed', ecoModeEnabled ? 'true' : 'false');
      btnEcoModeHud.title = ecoModeEnabled
        ? 'Modo Ahorro de batería activo (30 FPS, sin posproceso). Clic para máxima calidad.'
        : 'Modo Alta Calidad activo (60 FPS + sombras). Clic para ahorrar batería.';
    }
    if (btnEcoModeHudText) {
      btnEcoModeHudText.textContent = ecoModeEnabled ? 'Ahorro' : 'Calidad';
    }
    if (btnEcoModeWelcome) {
      btnEcoModeWelcome.classList.toggle('is-eco', ecoModeEnabled);
      btnEcoModeWelcome.setAttribute('aria-pressed', ecoModeEnabled ? 'true' : 'false');
    }
    if (btnEcoModeWelcomeText) {
      btnEcoModeWelcomeText.textContent = ecoModeEnabled
        ? 'Ahorro de batería: ON'
        : 'Ahorro de batería: OFF';
    }
  }

  function applyEcoGraphicsSettings(nextEco, persist = false) {
    ecoModeEnabled = !isScreenshotMode && Boolean(nextEco);
    if (persist) {
      try {
        if (window.localStorage) {
          window.localStorage.setItem(ECO_MODE_STORAGE_KEY, ecoModeEnabled ? '1' : '0');
        }
      } catch (_e) {
        // Ignore storage quota / privacy mode restrictions
      }
    }

    pixelRatio = computeTargetPixelRatio(ecoModeEnabled);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (typeof composer.setPixelRatio === 'function') {
      composer.setPixelRatio(pixelRatio);
    }
    composer.setSize(window.innerWidth, window.innerHeight);
    const updatedDrawSize = renderer.getDrawingBufferSize(new THREE.Vector2());
    fxaaPass.material.uniforms['resolution'].value.set(
      1.0 / Math.max(1, updatedDrawSize.x),
      1.0 / Math.max(1, updatedDrawSize.y)
    );

    renderer.shadowMap.enabled = !ecoModeEnabled;
    renderer.shadowMap.autoUpdate = !ecoModeEnabled;
    if (!ecoModeEnabled) {
      renderer.shadowMap.needsUpdate = true;
    }

    lastEcoAtmosTimestamp = -100;
    lastEcoGraphTimestamp = -100;
    syncEcoButtonsUI();
    if (typeof wakeRenderLoop === 'function') {
      wakeRenderLoop(3);
    }
  }

  if (btnEcoModeHud) {
    btnEcoModeHud.addEventListener('click', (e) => {
      e.stopPropagation();
      applyEcoGraphicsSettings(!ecoModeEnabled, true);
      btnEcoModeHud.blur();
    });
  }
  if (btnEcoModeWelcome) {
    btnEcoModeWelcome.addEventListener('click', (e) => {
      e.stopPropagation();
      applyEcoGraphicsSettings(!ecoModeEnabled, true);
      btnEcoModeWelcome.blur();
    });
  }
  syncEcoButtonsUI();

  const orbitControls = new OrbitControls(camera, renderer.domElement);
  orbitControls.enableDamping = true;
  orbitControls.dampingFactor = 0.06;
  orbitControls.minDistance = 0.015;
  orbitControls.maxDistance = 2.2;
  orbitControls.target.set(0.0, 0.075, -0.03);
  orbitControls.enabled = false;
  orbitControls.addEventListener('change', () => {
    if (typeof wakeRenderLoop === 'function') {
      wakeRenderLoop(2);
    }
  });

  // -------------------------------------------------------------------------
  // 2. FETCH DESK MANIFEST
  // -------------------------------------------------------------------------
  const manifestRes = await fetch('/assets/data/desk_manifest.json');
  const manifest = await manifestRes.json();

  // -------------------------------------------------------------------------
  // 3. BUILD WARM NIGHT-TIME ATMOSPHERE, DESK MONUMENTS, HIGHWAY, 1:87 KART & BEDROOM
  // -------------------------------------------------------------------------
  const settings = {
    sunIntensity: 0.0,
    sunbeamIntensity: 0.0,
    lampIntensity: 1.15,
    trackGlowIntensity: 1.00,
    micGlowIntensity: 0.85,
    bloomStrength: 0.06,
    dofStrength: 0.35,
    toneMappingExposure: 0.68 + 0.08 * 1.15,
    showDustMotes: false,
    droneKartScale: false,
    panoKart100: true,
  };
  scene.environmentIntensity = 0.08 + 0.55 * settings.sunIntensity;

  const atmosphere = buildGoldenHourAtmosphere(scene);
  const diorama = buildProceduralDeskDiorama(manifest);
  scene.add(diorama.root);
  if (diorama.nightGlowGroup) {
    scene.add(diorama.nightGlowGroup);
  }

  const roomEnv = buildRoomEnvironment(scene, settings);
  scene.add(roomEnv.roomRoot);

  // Calibrated 3-Lane Straight MRU Arcade Highway (Single Track Mode)
  const straightTrack = buildStraightMruTrack(renderer);
  straightTrack.setVisible(true);
  scene.add(straightTrack.trackGroup);

  const microKart = buildMicroKart();
  microKart.kartRoot.scale.setScalar(0.38);
  scene.add(microKart.kartRoot);

  // Dedicated post-Bokeh scene for 3D Drift & Boost Sparks so airborne sparks
  // flying off the edge of the track in front of distant background walls use
  // their OWN 3D view-space depth (mvPosition.z) rather than being blurred by
  // the background wall's depth in readBuffer.depthTexture!
  const sparkScene = new THREE.Scene();
  sparkScene.add(microKart.sparkPoints);

  function syncKartScaleForCamera(mode) {
    const is1P = mode === 1 || mode === 2;
    const targetScale = is1P
      ? 0.38
      : settings.panoKart100
        ? 1.00
        : settings.droneKartScale
          ? 0.78
          : 0.58;
    microKart.kartRoot.scale.setScalar(targetScale);
  }

  // ZERO-GEOMETRY-PASS BOKEHPASS RENDER:
  // Because RenderPass already renders the opaque scene with a hardware DepthTexture attached to
  // readBuffer.depthTexture (and transparent sunbeams/dust/sparks/AO decals have depthWrite: false),
  // BokehPass reads readBuffer.depthTexture directly without re-rendering any 3D meshes!
  const renderBokehFullscreenQuad = (pass, rendererArg, mat) => {
    const fsQuad = pass._fsQuad || pass.fsQuad;
    if (fsQuad) {
      fsQuad.material = mat;
      fsQuad.render(rendererArg);
    } else if (pass.quad2 && pass.scene2 && pass.camera2) {
      pass.quad2.material = mat;
      rendererArg.render(pass.scene2, pass.camera2);
    }
  };

  bokehPass.render = function (rendererArg, writeBuffer, readBuffer /*, deltaTime, maskActive */) {
    this.uniforms['tColor'].value = readBuffer.texture;
    this.uniforms['tDepth'].value = readBuffer.depthTexture;
    this.uniforms['nearClip'].value = this.camera.near;
    this.uniforms['farClip'].value = this.camera.far;

    if (this.renderToScreen) {
      rendererArg.setRenderTarget(null);
      renderBokehFullscreenQuad(this, rendererArg, this.materialBokeh);
    } else {
      rendererArg.setRenderTarget(writeBuffer);
      if (this.clear) rendererArg.clear();
      renderBokehFullscreenQuad(this, rendererArg, this.materialBokeh);
    }

    if (microKart && microKart.sparkPoints && microKart.sparkPoints.visible) {
      const sMat = microKart.sparkPoints.material;
      if (sMat && sMat.uniforms) {
        sMat.uniforms.tSceneDepth.value = readBuffer.depthTexture;
        sMat.uniforms.uNearClip.value = this.camera.near;
        sMat.uniforms.uFarClip.value = this.camera.far;
        sMat.uniforms.uFocus.value = this.uniforms['focus'].value;
        sMat.uniforms.uAperture.value = this.uniforms['aperture'].value;
        sMat.uniforms.uMaxBlur.value = this.uniforms['maxblur'].value;
        sMat.uniforms.uResolution.value.set(
            readBuffer.width, readBuffer.height);
      }
      const prevAutoClear = rendererArg.autoClear;
      rendererArg.autoClear = false;
      rendererArg.render(sparkScene, this.camera);
      rendererArg.autoClear = prevAutoClear;
    }
  };

  // Helper to free GPU geometry buffers of hidden procedural fallback groups once a GLB replaces them
  function disposeGroupGeometries(group) {
    if (!group) return;
    group.traverse((child) => {
      if (child.isMesh && child.geometry) {
        child.geometry.dispose();
      }
    });
  }

  // Optional GLB Loader (Hybrid Architecture: seamlessly loads GLBs if/when present)
  const gltfLoader = new GLTFLoader();
  const loadedGlbStatus = {
    desk: false,
    kart: false,
    room: false,
  };
  const loadingGlbInProgress = {
    desk: false,
    kart: false,
    room: false,
  };
  const glbContainerGroup = new THREE.Group();
  glbContainerGroup.name = 'LoadedGLBAssetsGroup';
  scene.add(glbContainerGroup);

  // Bedroom furniture nodes (NeatUpholsteredBed, BoucleDeskChair, WalnutDresserAndGemini4Vignette,
  // BedroomDoorAndThermostat) are kept visible in ALL camera modes with Three.js frustum culling
  // enabled, while inside-volume GodRayCurtain planes are hidden in 1P.
  const highPolyRoomFurnitureNodes = [];

  function sync1PRoomAndCurtainVisibility(mode) {
    const is1P = mode === 1 || mode === 2;
    for (const node of highPolyRoomFurnitureNodes) {
      node.visible = true;
    }
    if (roomEnv.roomContactAoGroup) {
      roomEnv.roomContactAoGroup.visible = true;
    }
    if (roomEnv.edisonPointLight) {
      roomEnv.edisonPointLight.visible = true;
    }
    if (atmosphere.godRayCurtainGroup) {
      atmosphere.godRayCurtainGroup.visible = !is1P;
    }
  }

  function updateGlbBadge() {
    const badge = document.getElementById('glb-status-badge');
    if (!badge) return;
    const count =
      (loadedGlbStatus.desk ? 1 : 0) +
      (loadedGlbStatus.kart ? 1 : 0) +
      (loadedGlbStatus.room ? 1 : 0);
    if (count === 3) {
      badge.textContent = '3/3 GLB + HYBRID SHADERS ACTIVE';
    } else if (count > 0) {
      badge.textContent = `${count}/3 GLB + PROCEDURAL HYBRID`;
    } else {
      badge.textContent = 'HYBRID PROCEDURAL + GLB READY';
    }
  }

  let activeCameraMode = 1; // Default: 1:150 Low Chase Cam
  let glbPollInterval = null;
  const settledGlbStatus = {
    desk: false,
    kart: false,
    room: false,
  };
  const glbDownloadProgress = {
    desk: 0.0,
    kart: 0.0,
    room: 0.0,
  };
  const expectedGlbBytes = {
    desk: 4185040,
    kart: 197544,
    room: 4537988,
  };
  let audioPreloadProgress = 0.0;
  let isCircuitReady = isScreenshotMode;
  let pendingRaceStartAfterWarmup = false;
  let onCircuitWarmupProgressCallback = null;
  let onCircuitReadyCallback = null;

  const texPropNames = [
    'map',
    'normalMap',
    'roughnessMap',
    'metalnessMap',
    'emissiveMap',
    'aoMap',
    'alphaMap',
    'lightMap',
    'bumpMap',
    'envMap',
  ];
  const initializedTextures = new Set();

  function tryInitTex(tex) {
    if (tex && tex.isTexture && !initializedTextures.has(tex)) {
      initializedTextures.add(tex);
      try {
        renderer.initTexture(tex);
      } catch (_e) {
        // Ignore fallback texture init warnings
      }
    }
  }

  function initObjectTextures(rootObj) {
    if (isScreenshotMode || !rootObj) return;
    rootObj.traverse((obj) => {
      if (!obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        for (const prop of texPropNames) {
          if (mat[prop]) tryInitTex(mat[prop]);
        }
        if (mat.uniforms) {
          for (const uKey of Object.keys(mat.uniforms)) {
            const uVal = mat.uniforms[uKey] && mat.uniforms[uKey].value;
            if (uVal && uVal.isTexture) tryInitTex(uVal);
          }
        }
      }
    });
  }

  /**
   * Forces WebGL to upload all textures, vertex/index buffers (VBOs/IBOs), and compile + link
   * all active shader variants across all 360° sectors of the desk & room using a single
   * lightweight 64x64 off-screen render pass with frustum culling temporarily disabled.
   * Restores 100.0% of scene/camera state so Lap 1 has zero stutters and zero GPU spike.
   */
  function warmUpSceneOnGpu() {
    if (isScreenshotMode) return;
    let warmupTarget = null;
    try {
      if (scene.environment) {
        tryInitTex(scene.environment);
      }

      // Temporarily reveal race-time dynamic meshes (F1 start light pods, boost exhaust cones,
      // drift/boost sparks) so their shaders & VBOs are resident before Lap 1 begins
      const prevSparkVis = microKart.sparkPoints ? microKart.sparkPoints.visible : true;
      if (microKart.sparkPoints) {
        microKart.sparkPoints.visible = true;
      }

      const tempShownObjects = [];
      if (microKart.chassisGroup) {
        microKart.chassisGroup.traverse((c) => {
          if (c.userData && c.userData.jetMat && !c.visible) {
            tempShownObjects.push(c);
            c.visible = true;
          }
        });
      }
      if (atmosphere.godRayCurtainGroup && !atmosphere.godRayCurtainGroup.visible) {
        tempShownObjects.push(atmosphere.godRayCurtainGroup);
        atmosphere.godRayCurtainGroup.visible = true;
      }

      const savedFrustumCulled = new Map();
      const prepareActiveTree = (rootObj) => {
        if (!rootObj || !rootObj.visible) return;
        savedFrustumCulled.set(rootObj, rootObj.frustumCulled);
        rootObj.frustumCulled = false;

        if (rootObj.material) {
          const mats = Array.isArray(rootObj.material) ? rootObj.material : [rootObj.material];
          for (const mat of mats) {
            if (!mat) continue;
            for (const prop of texPropNames) {
              if (mat[prop]) tryInitTex(mat[prop]);
            }
            if (mat.uniforms) {
              for (const uKey of Object.keys(mat.uniforms)) {
                const uVal = mat.uniforms[uKey] && mat.uniforms[uKey].value;
                if (uVal && uVal.isTexture) tryInitTex(uVal);
              }
            }
          }
        }

        if (rootObj.children) {
          for (let i = 0; i < rootObj.children.length; i++) {
            prepareActiveTree(rootObj.children[i]);
          }
        }
      };

      prepareActiveTree(scene);
      prepareActiveTree(sparkScene);

      const prevTarget = renderer.getRenderTarget();
      const prevAutoClear = renderer.autoClear;
      const prevLampShadowUpdate = atmosphere.lampKeyLight
        ? atmosphere.lampKeyLight.shadow.needsUpdate
        : false;
      const prevSunShadowUpdate = atmosphere.sunLight
        ? atmosphere.sunLight.shadow.needsUpdate
        : false;
      if (atmosphere.lampKeyLight) atmosphere.lampKeyLight.shadow.needsUpdate = false;
      if (atmosphere.sunLight) atmosphere.sunLight.shadow.needsUpdate = false;

      // Single 64x64 off-screen draw pass with frustumCulled=false compiles all visible shaders
      // and uploads all VBOs/IBOs across 360° with negligible fragment cost
      warmupTarget = new THREE.WebGLRenderTarget(64, 64);
      renderer.setRenderTarget(warmupTarget);
      renderer.autoClear = true;
      renderer.render(scene, camera);

      if (
        microKart.sparkPoints &&
        microKart.sparkPoints.material &&
        microKart.sparkPoints.material.uniforms
      ) {
        const sMat = microKart.sparkPoints.material;
        const prevDepthTex = sMat.uniforms.tSceneDepth.value;
        sMat.uniforms.tSceneDepth.value = composer.renderTarget2.depthTexture;
        sMat.uniforms.uNearClip.value = camera.near;
        sMat.uniforms.uFarClip.value = camera.far;
        sMat.uniforms.uFocus.value = 0.12;
        sMat.uniforms.uAperture.value = 0.002;
        sMat.uniforms.uMaxBlur.value = 0.002;
        renderer.autoClear = false;
        renderer.render(sparkScene, camera);
        sMat.uniforms.tSceneDepth.value = prevDepthTex;
      }

      // Restore all saved states so the visible scene is 100.0% untouched
      for (const [obj, wasCulled] of savedFrustumCulled.entries()) {
        obj.frustumCulled = wasCulled;
      }
      for (const obj of tempShownObjects) {
        obj.visible = false;
      }
      if (microKart.sparkPoints) {
        microKart.sparkPoints.visible = prevSparkVis;
      }
      sync1PRoomAndCurtainVisibility(activeCameraMode);

      if (atmosphere.lampKeyLight) {
        atmosphere.lampKeyLight.shadow.needsUpdate = prevLampShadowUpdate || true;
      }
      if (atmosphere.sunLight) {
        atmosphere.sunLight.shadow.needsUpdate = prevSunShadowUpdate;
      }

      renderer.autoClear = prevAutoClear;
      renderer.setRenderTarget(prevTarget);
    } catch (err) {
      console.warn('GPU warmup warning:', err);
    } finally {
      if (warmupTarget) {
        warmupTarget.dispose();
      }
    }
  }

  function notifyWarmupProgress() {
    if (onCircuitWarmupProgressCallback) {
      onCircuitWarmupProgressCallback();
    }
  }

  function checkCircuitReady() {
    if (isCircuitReady) return;
    if (
      settledGlbStatus.desk &&
      settledGlbStatus.kart &&
      settledGlbStatus.room
    ) {
      warmUpSceneOnGpu();
      isCircuitReady = true;
      if (onCircuitReadyCallback) {
        onCircuitReadyCallback();
      }
      if (typeof wakeRenderLoop === 'function') {
        wakeRenderLoop(3);
      }
    }
  }

  const REMOTE_GLB_BASE_URL = 'https://www.gstatic.com/aistudio/starter-apps/desk-racer/models';
  const PROXY_GLB_BASE_URL = '/api/gstatic-models';
  const ASSETS_GLB_BASE_URL = '/assets/models';

  function tryLoadGlbAsset(fileName, key, onLoaded) {
    if (loadedGlbStatus[key] || loadingGlbInProgress[key]) return;
    loadingGlbInProgress[key] = true;

    const candidateUrls = [
      `${ASSETS_GLB_BASE_URL}/${fileName}`,
      `${PROXY_GLB_BASE_URL}/${fileName}`,
      `${REMOTE_GLB_BASE_URL}/${fileName}`,
    ];

    const handleLoaded = (gltf) => {
      loadingGlbInProgress[key] = false;
      if (loadedGlbStatus[key]) return;
      loadedGlbStatus[key] = true;
      settledGlbStatus[key] = true;
      glbDownloadProgress[key] = 1.0;
      gltf.scene.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = key !== 'room' && key !== 'kart';
          child.receiveShadow = key !== 'kart';
        }
      });
      try {
        onLoaded(gltf.scene);
        initObjectTextures(gltf.scene);
      } catch (err) {
        console.error(`GLB onLoaded warning for ${key}:`, err);
      }
      if (atmosphere.requestShadowMapUpdate) {
        atmosphere.requestShadowMapUpdate();
      }
      updateGlbBadge();
      notifyWarmupProgress();
      if (
        loadedGlbStatus.desk &&
        loadedGlbStatus.kart &&
        loadedGlbStatus.room
      ) {
        if (glbPollInterval) {
          clearInterval(glbPollInterval);
          glbPollInterval = null;
        }
      }
      if (isCircuitReady) {
        // If the user started early before this GLB settled, warm up the newly added GLB now
        warmUpSceneOnGpu();
        if (typeof wakeRenderLoop === 'function') {
          wakeRenderLoop(3);
        }
      } else {
        checkCircuitReady();
      }
    };

    const handleProgress = (xhr) => {
      if (xhr && xhr.loaded > 0) {
        const totalBytes = xhr.total > 0 ? xhr.total : (expectedGlbBytes[key] || 4000000);
        glbDownloadProgress[key] = Math.min(0.95, xhr.loaded / totalBytes);
        notifyWarmupProgress();
      }
    };

    const loadFromCandidateIndex = (idx) => {
      if (idx >= candidateUrls.length) {
        console.warn(`GLB load fallback for ${key}`);
        loadingGlbInProgress[key] = false;
        settledGlbStatus[key] = true;
        glbDownloadProgress[key] = 1.0;
        notifyWarmupProgress();
        checkCircuitReady();
        return;
      }
      gltfLoader.load(
        candidateUrls[idx],
        handleLoaded,
        handleProgress,
        () => loadFromCandidateIndex(idx + 1)
      );
    };

    loadFromCandidateIndex(0);
  }

  function checkAndLoadGlbModels() {
    tryLoadGlbAsset('desk_props.glb', 'desk', (glbScene) => {
      if (diorama.calibrateDeskPropsGlb) {
        diorama.calibrateDeskPropsGlb(glbScene);
      }
      if (diorama.updateLightingMaterials) {
        diorama.updateLightingMaterials(settings.sunIntensity ?? 0.0, settings.lampIntensity ?? 1.15);
      }
      diorama.root.visible = false;
      disposeGroupGeometries(diorama.root);
      glbContainerGroup.add(glbScene);
    });
    tryLoadGlbAsset('kart_1to87.glb', 'kart', (glbScene) => {
      microKart.attachGlbKart(glbScene);
      syncKartScaleForCamera(activeCameraMode);
    });
    tryLoadGlbAsset('room_environment.glb', 'room', (glbScene) => {
      if (roomEnv.calibrateRoomEnvironmentGlb) {
        roomEnv.calibrateRoomEnvironmentGlb(glbScene);
      }
      if (roomEnv.updateRoomLighting) {
        roomEnv.updateRoomLighting(settings.sunIntensity ?? 0.0, settings.lampIntensity ?? 1.15);
      }
      highPolyRoomFurnitureNodes.length = 0;
      glbScene.traverse((child) => {
        if (child.isMesh) {
          child.frustumCulled = true;
          if (child.geometry) {
            child.geometry.computeBoundingSphere();
          }
        }
        const n = (child.name || '').toLowerCase();
        if (
          n.includes('upholsteredbed') ||
          n.includes('boucledeskchair') ||
          n.includes('walnutdresser') ||
          n.includes('bedroomdoor')
        ) {
          highPolyRoomFurnitureNodes.push(child);
        }
      });
      roomEnv.proceduralRoomGroup.visible = false;
      disposeGroupGeometries(roomEnv.proceduralRoomGroup);
      glbContainerGroup.add(glbScene);
      sync1PRoomAndCurtainVisibility(activeCameraMode);
    });
  }

  const audioSynth = createWebAudioSynth();
  if (audioSynth.preload) {
    audioSynth.preload().finally(() => {
      audioPreloadProgress = 1.0;
      notifyWarmupProgress();
    });
  }

  checkAndLoadGlbModels();
  // Poll gently until all 3 GLBs are loaded
  glbPollInterval = setInterval(checkAndLoadGlbModels, 10000);

  // Generous safety fallback only if a network request genuinely stalls
  setTimeout(() => {
    if (!isCircuitReady) {
      settledGlbStatus.desk = true;
      settledGlbStatus.kart = true;
      settledGlbStatus.room = true;
      checkCircuitReady();
    }
  }, 15000);

  // -------------------------------------------------------------------------
  // 4. INITIALIZE STRAIGHT MRU PHYSICS CONTROLLER
  // -------------------------------------------------------------------------
  const straightPhysics = createStraightMruPhysics();

  let camShakeTimer = 0.0;
  let camShakeIntensity = 0.0;

  // -------------------------------------------------------------------------
  // 5. CAMERA MODES (1-4) & SMOOTH CHASE / POV / DIORAMA / DRON INTERPOLATION
  // -------------------------------------------------------------------------
  const initSt = straightPhysics.state;
  const camCurrentPos = initSt.position
    .clone()
    .addScaledVector(initSt.tangent, -0.0154)
    .addScaledVector(initSt.normal, 0.0074);
  const camCurrentLookAt = initSt.position
    .clone()
    .addScaledVector(initSt.tangent, 0.024)
    .addScaledVector(initSt.normal, 0.0030);
  const camCurrentUp = new THREE.Vector3(0, 1, 0);
  const camForward = initSt.tangent.clone();
  const _camTargetForward = new THREE.Vector3();

  const visorOverlay = document.getElementById('helmet-visor-overlay');
  const hudCornerVignette = document.getElementById('hud-corner-vignette');
  const hudBrandLogo = document.getElementById('hud-brand-logo');
  const chkHideLogoEl = document.getElementById('chk-hide-logo');
  const camButtons = document.querySelectorAll('.cam-pill');

  const _camDesiredPos = new THREE.Vector3();
  const _camDesiredLook = new THREE.Vector3();

  // Initialize 1P room & curtain visibility for default Mode 1
  sync1PRoomAndCurtainVisibility(activeCameraMode);

  function setCameraMode(rawMode) {
    const mode = rawMode === 6 ? 4 : rawMode;
    activeCameraMode = mode;
    sync1PRoomAndCurtainVisibility(mode);
    syncKartScaleForCamera(mode);
    if (microKart.setCockpitRoadOnly) {
      microKart.setCockpitRoadOnly(mode === 2);
    }
    if (diorama.setMonitorHighScoresVisible) {
      diorama.setMonitorHighScoresVisible(mode === 8);
    }
    if (hudBrandLogo) {
      const userHidLogo = (chkHideLogoEl && chkHideLogoEl.checked) ||
          urlParams.get('hidelogo') === '1';
      hudBrandLogo.classList.toggle('hidden', userHidLogo || mode === 8);
    }

    const targetNear = mode === 3 || mode === 8 ? 0.0004 :
        mode === 1 || mode === 2                ? 0.0018 :
                                                  0.025;
    const targetFov = mode === 1 || mode === 2 ? 41.5 : 46;
    if (
      Math.abs(camera.near - targetNear) > 1e-6 ||
      Math.abs(camera.fov - targetFov) > 1e-3
    ) {
      camera.near = targetNear;
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
    }

    camButtons.forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.cam) === mode);
    });

    if (visorOverlay) {
      visorOverlay.classList.add('hidden');
    }
    if (hudCornerVignette) {
      hudCornerVignette.classList.add('hidden');
    }

    if (mode === 3) {
      // Mode 3: Full Desk Diorama Cam (Free Orbit & Zoom)
      orbitControls.enabled = true;
      orbitControls.minDistance = 0.003;
      orbitControls.maxDistance = 3.2;
      camera.up.set(0, 1, 0);
      camera.position.set(0.015, 0.43, 0.55);
      orbitControls.target.set(0.0, 0.075, -0.045);
      orbitControls.update();
      camCurrentPos.copy(camera.position);
      camCurrentLookAt.copy(orbitControls.target);
    } else if (mode === 1 || mode === 2 || mode === 4) {
      orbitControls.enabled = false;
      snapStraightCamera(straightPhysics.state);
    } else if (mode === 5) {
      orbitControls.enabled = true;
      orbitControls.maxDistance = 3.8;
      camera.up.set(0, 1, 0);
      camera.position.set(0.52, 0.22, 1.28);
      orbitControls.target.set(-0.52, -0.22, 0.34);
      orbitControls.update();
      camCurrentPos.copy(camera.position);
      camCurrentLookAt.copy(orbitControls.target);
    } else if (mode === 7) {
      orbitControls.enabled = true;
      orbitControls.maxDistance = 3.8;
      camera.up.set(0, 1, 0);
      camera.position.set(-1.86, 0.72, -0.18);
      orbitControls.target.set(0.18, -0.08, 1.28);
      orbitControls.update();
      camCurrentPos.copy(camera.position);
      camCurrentLookAt.copy(orbitControls.target);
    } else if (mode === 8) {
      orbitControls.enabled = true;
      orbitControls.minDistance = 0.003;
      orbitControls.maxDistance = 3.2;
      camera.up.set(0, 1, 0);
      camera.position.set(0.010, 0.265, 0.185);
      orbitControls.target.set(0.010, 0.258, -0.233);
      orbitControls.update();
      camCurrentPos.copy(camera.position);
      camCurrentLookAt.copy(orbitControls.target);
    } else {
      orbitControls.enabled = false;
    }
    if (typeof wakeRenderLoop === 'function') {
      wakeRenderLoop(3);
    }
  }

  camButtons.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const camNum = Number(btn.dataset.cam);
      if (Number.isFinite(camNum)) {
        setCameraMode(camNum);
      }
    });
  });

  const heldNonDigitKeys = new Set();
  let lastNonDigitKeyTime = 0;

  window.addEventListener('keyup', (e) => {
    heldNonDigitKeys.delete(e.code);
  });

  window.addEventListener('blur', () => {
    heldNonDigitKeys.clear();
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName) && !e.target.readOnly) return;

    const isDigitKey = /^(Digit|Numpad)[1-9]$/.test(e.code);
    if (!isDigitKey) {
      heldNonDigitKeys.add(e.code);
      lastNonDigitKeyTime = performance.now();
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (e.code === 'KeyM') {
        const on = audioSynth.toggle();
        updateAudioButtonUI(on);
      }
      return;
    }

    // Reconcile OS-swallowed modifier keyups (e.g. after macOS Cmd+Shift+3 screenshot shortcut)
    if (!e.metaKey) {
      heldNonDigitKeys.delete('MetaLeft');
      heldNonDigitKeys.delete('MetaRight');
    }
    if (!e.shiftKey) {
      heldNonDigitKeys.delete('ShiftLeft');
      heldNonDigitKeys.delete('ShiftRight');
    }
    if (!e.ctrlKey) {
      heldNonDigitKeys.delete('ControlLeft');
      heldNonDigitKeys.delete('ControlRight');
    }
    if (!e.altKey) {
      heldNonDigitKeys.delete('AltLeft');
      heldNonDigitKeys.delete('AltRight');
    }

    // Only switch cameras when keys 1, 2, 3, 4 (or 6 alias -> 4) are pressed in complete isolation
    if (
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      e.shiftKey ||
      e.repeat ||
      (e.getModifierState &&
        (e.getModifierState('Meta') ||
          e.getModifierState('Shift') ||
          e.getModifierState('Control') ||
          e.getModifierState('Alt') ||
          e.getModifierState('OS'))) ||
      heldNonDigitKeys.size > 0 ||
      performance.now() - lastNonDigitKeyTime < 300 ||
      !/^[12346]$/.test(e.key)
    ) {
      return;
    }

    const keyNum = Number(e.key);
    setCameraMode(keyNum === 6 ? 4 : keyNum);
  });

  function computeStraightCameraTarget(st) {
    const centerZ = 0.248;
    const lat = st.lateralOffset || 0;
    const hop = st.hopHeight || 0;
    if (st.policeArrestActive) {
      // Dramatic 3/4 Front-Side Close-Up Arrest Camera sized tightly to the 1:1 micro-kart & police cruiser!
      const p = Math.max(0, Math.min(1, st.policeArrestProgress || 0));
      const orbitEase = 1 - Math.pow(1 - Math.min(1, p / 0.55), 3);
      const kScale = microKart.kartRoot.scale.x || 0.38;
      const focusShiftX = 0.011 * kScale;
      const camX = THREE.MathUtils.lerp(st.position.x - 0.026, st.position.x + 0.0175, orbitEase);
      const camY = THREE.MathUtils.lerp(0.036 + 0.0115, 0.036 + 0.0125, orbitEase);
      const camZ = THREE.MathUtils.lerp(centerZ + lat * 0.55, centerZ + 0.019, orbitEase);
      _camDesiredPos.set(camX, camY, camZ);
      _camDesiredLook.set(st.position.x + focusShiftX, 0.036 + 0.0022, centerZ + lat * 0.6);
    } else if (activeCameraMode === 2) {
      // Mode 2: Cabina (True 1st-Person Road POV matching original Desk Racer!)
      _camDesiredPos.set(st.position.x + 0.0022, st.position.y + 0.0040, st.position.z);
      _camDesiredLook.set(st.position.x + 0.055, st.position.y + 0.0022, st.position.z);
    } else if (activeCameraMode === 4) {
      // Mode 4: Vista Dron (Elevated side-angle tracking the kart + 260m approaching highway!)
      _camDesiredPos.set(-0.02, 0.118, 0.455);
      _camDesiredLook.set(-0.01, 0.038, centerZ);
    } else {
      // Mode 1: Persecución — keep normal chase framing while Police is far away,
      // and smoothly widen back ONLY as the Police physically closes within 20 m!
      const isPursuit = st.chaseMode === 'pursuit';
      const gapM = isPursuit ? Math.max(0, Number(st.policeGapM ?? st.pursuitHeadStartM ?? 200)) : 999;
      const closeFactor = isPursuit ? THREE.MathUtils.clamp(1 - gapM / 20, 0, 1) : 0;
      const followZ = centerZ + lat * 0.52;
      const lookZ = centerZ + lat * 0.22;
      const backX = 0.024 + closeFactor * 0.032;
      const camY = 0.036 + 0.0102 + closeFactor * 0.0062 + hop * 0.35;
      _camDesiredPos.set(st.position.x - backX, camY, followZ);
      _camDesiredLook.set(st.position.x + 0.068, 0.036 + 0.0042 + hop * 0.15, lookZ);
    }
  }

  function snapStraightCamera(st) {
    if (
      activeCameraMode === 3 ||
      activeCameraMode === 5 ||
      activeCameraMode === 7 ||
      activeCameraMode === 8
    ) {
      return;
    }
    orbitControls.enabled = false;
    computeStraightCameraTarget(st);
    camCurrentPos.copy(_camDesiredPos);
    camCurrentLookAt.copy(_camDesiredLook);
    camCurrentUp.set(0, 1, 0);
    camera.up.set(0, 1, 0);
    camera.position.copy(camCurrentPos);
    camera.lookAt(camCurrentLookAt);
  }

  function updateStraightCamera(dt, st) {
    if (
      activeCameraMode === 3 ||
      activeCameraMode === 5 ||
      activeCameraMode === 7 ||
      activeCameraMode === 8
    ) {
      orbitControls.maxDistance = 3.8;
      camera.up.set(0, 1, 0);
      orbitControls.update();
      camera.position.x = THREE.MathUtils.clamp(camera.position.x, -2.02, 1.28);
      camera.position.y = THREE.MathUtils.clamp(camera.position.y, -0.64, 1.65);
      camera.position.z = THREE.MathUtils.clamp(camera.position.z, -0.30, 2.48);
      if (camera.position.x > 0.68 && camera.position.z < 1.46) {
        camera.position.x = 0.68;
      }
      camCurrentPos.copy(camera.position);
      camCurrentLookAt.copy(orbitControls.target);
      return;
    }

    orbitControls.enabled = false;
    const isCockpit = activeCameraMode === 2;
    const is1P = activeCameraMode === 1 || activeCameraMode === 2;
    if (is1P) {
      // Dynamic speed-reactive FOV widening so accelerating (20 -> 100 m/s) feels genuinely fast & exhilarating!
      const speedExtra = st.running ? THREE.MathUtils.clamp((st.speedMs - 10) * 0.24, 0, 22) : 0;
      const desiredFov = 48.0 + speedExtra;
      if (Math.abs(camera.fov - desiredFov) > 0.05) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, desiredFov, 1 - Math.exp(-dt * 7.5));
        camera.updateProjectionMatrix();
      }
    }

    const smoothAlpha = isScreenshotMode
      ? 1.0
      : 1.0 - Math.exp(-dt * (isCockpit ? 24.0 : 16.0));
    computeStraightCameraTarget(st);
    camCurrentPos.lerp(_camDesiredPos, smoothAlpha);
    camCurrentLookAt.lerp(_camDesiredLook, smoothAlpha);

    // Subtle arcade impact shake on obstacle collision
    let shakeY = 0;
    let shakeZ = 0;
    if (camShakeTimer > 0) {
      camShakeTimer = Math.max(0, camShakeTimer - dt);
      const amp = (isCockpit ? 0.0014 : 0.0024) * camShakeIntensity * (camShakeTimer / 0.22);
      shakeY = (Math.random() - 0.5) * amp;
      shakeZ = (Math.random() - 0.5) * amp;
    }

    camCurrentUp.set(0, 1, 0);
    camera.up.set(0, 1, 0);
    camera.position.set(camCurrentPos.x, camCurrentPos.y + shakeY, camCurrentPos.z + shakeZ);
    camera.lookAt(camCurrentLookAt);
  }

  function updateCamera(dt, _elapsedTime, st) {
    updateStraightCamera(dt, st);
  }

  // -------------------------------------------------------------------------
  // 6. HUD TELEMETRY BINDINGS & AUDIO CONTROLS
  // -------------------------------------------------------------------------

  const btnAudio = document.getElementById('btn-toggle-audio');
  const txtAudio = document.getElementById('audio-btn-text');
  const chkEngineAudio = document.getElementById('chk-engine-audio');
  const btnMuteSound = document.getElementById('btn-mute-sound');
  const iconSoundOn = document.getElementById('icon-sound-on');
  const iconSoundOff = document.getElementById('icon-sound-off');
  function updateAudioButtonUI(on) {
    const enabled = Boolean(on);
    if (btnAudio) btnAudio.classList.toggle('autopilot-active', enabled);
    if (txtAudio)
      txtAudio.textContent = enabled ? 'Engine Audio: ON' : 'Engine Audio: OFF';
    if (chkEngineAudio) chkEngineAudio.checked = enabled;
    if (btnMuteSound) {
      btnMuteSound.classList.toggle('is-muted', !enabled);
      btnMuteSound.setAttribute('aria-pressed', enabled ? 'false' : 'true');
      btnMuteSound.title = enabled ? 'Mute Sound' : 'Unmute Sound';
    }
    if (iconSoundOn) iconSoundOn.classList.toggle('hidden', !enabled);
    if (iconSoundOff) iconSoundOff.classList.toggle('hidden', enabled);
  }
  if (btnAudio) {
    btnAudio.addEventListener('click', () => {
      const on = audioSynth.toggle();
      updateAudioButtonUI(on);
    });
  }
  if (btnMuteSound) {
    btnMuteSound.addEventListener('click', (e) => {
      e.stopPropagation();
      const on = audioSynth.toggle();
      updateAudioButtonUI(on);
      btnMuteSound.blur();
    });
  }
  if (chkEngineAudio) {
    chkEngineAudio.addEventListener('change', (e) => {
      const on = audioSynth.setEnabled(e.target.checked);
      updateAudioButtonUI(on);
    });
  }

  // Collapsible Top-Right Settings Popover (Toggled with Escape key)
  const btnSettingsCog = document.getElementById('btn-settings-cog');
  const settingsPopover = document.getElementById('settings-popover');
  if (settingsPopover) {
    if (btnSettingsCog) {
      btnSettingsCog.addEventListener('click', (e) => {
        e.stopPropagation();
        const isHidden = settingsPopover.classList.toggle('hidden');
        btnSettingsCog.classList.toggle('active', !isHidden);
      });
    }

    window.addEventListener('pointerdown', (e) => {
      if (
        !settingsPopover.classList.contains('hidden') &&
        !settingsPopover.contains(e.target) &&
        (!btnSettingsCog || !btnSettingsCog.contains(e.target))
      ) {
        settingsPopover.classList.add('hidden');
        if (btnSettingsCog) btnSettingsCog.classList.remove('active');
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        const isHidden = settingsPopover.classList.toggle('hidden');
        if (btnSettingsCog) btnSettingsCog.classList.toggle('active', !isHidden);
      }
    });
  }

  // Tweaker Sliders
  const sliderSun = document.getElementById('slider-sunbeams');
  const valSun = document.getElementById('val-sunbeams');
  if (sliderSun) {
    sliderSun.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      settings.sunIntensity = v;
      settings.sunbeamIntensity = v;
      scene.environmentIntensity = 0.08 + 0.55 * v;
      settings.toneMappingExposure = 0.68 + 0.08 * settings.lampIntensity + 0.14 * v;
      renderer.toneMappingExposure = settings.toneMappingExposure;
      if (valSun) valSun.textContent = `${v.toFixed(2)}x`;
      if (diorama.updateLightingMaterials) {
        diorama.updateLightingMaterials(v, settings.lampIntensity);
      }
      if (roomEnv.updateRoomLighting) {
        roomEnv.updateRoomLighting(v, settings.lampIntensity);
      }
    });
  }

  const sliderLamp = document.getElementById('slider-lamplight');
  const valLamp = document.getElementById('val-lamplight');
  if (sliderLamp) {
    sliderLamp.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      settings.lampIntensity = v;
      settings.toneMappingExposure = 0.68 + 0.08 * v + 0.14 * settings.sunIntensity;
      renderer.toneMappingExposure = settings.toneMappingExposure;
      if (valLamp) valLamp.textContent = `${v.toFixed(2)}x`;
      if (diorama.updateLightingMaterials) {
        diorama.updateLightingMaterials(settings.sunIntensity, v);
      }
      if (roomEnv.updateRoomLighting) {
        roomEnv.updateRoomLighting(settings.sunIntensity, v);
      }
    });
  }

  const sliderMic = document.getElementById('slider-micglow');
  const valMic = document.getElementById('val-micglow');
  if (sliderMic) {
    sliderMic.addEventListener('input', (e) => {
      settings.micGlowIntensity = parseFloat(e.target.value);
      if (valMic) valMic.textContent = `${settings.micGlowIntensity.toFixed(2)}x`;
      if (diorama.glbMicLedMaterials) {
        for (const m of diorama.glbMicLedMaterials) {
          m.emissiveIntensity = 1.15 * settings.micGlowIntensity;
        }
      } else if (diorama.micBlueLedRing) {
        diorama.micBlueLedRing.material.emissiveIntensity = 1.15 * settings.micGlowIntensity;
      }
    });
  }

  const sliderBloom = document.getElementById('slider-bloom');
  const valBloom = document.getElementById('val-bloom');
  if (sliderBloom) {
    sliderBloom.addEventListener('input', (e) => {
      settings.bloomStrength = parseFloat(e.target.value);
      bloomPass.strength = settings.bloomStrength;
      if (valBloom) valBloom.textContent = settings.bloomStrength.toFixed(2);
    });
  }

  const sliderFireLight = document.getElementById('slider-firelight');
  const valFireLight = document.getElementById('val-firelight');
  if (sliderFireLight) {
    sliderFireLight.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      if (microKart && typeof microKart.setFireLightMultiplier === 'function') {
        microKart.setFireLightMultiplier(v, true);
      }
      if (valFireLight) valFireLight.textContent = `${v.toFixed(2)}x`;
    });
  }

  const sliderDof = document.getElementById('slider-dof');
  const valDof = document.getElementById('val-dof');
  if (sliderDof) {
    sliderDof.addEventListener('input', (e) => {
      settings.dofStrength = parseFloat(e.target.value);
      if (valDof) valDof.textContent = `${settings.dofStrength.toFixed(2)}x`;
      bokehPass.enabled = settings.dofStrength > 0.01;
    });
  }

  const chkDust = document.getElementById('chk-dust-motes');
  if (chkDust) {
    chkDust.addEventListener('change', (e) => {
      settings.showDustMotes = e.target.checked;
    });
  }

  const chkDroneKartScale = document.getElementById('chk-drone-kart-scale');
  const chkPanoKart100 = document.getElementById('chk-pano-kart-100');
  if (chkDroneKartScale) {
    chkDroneKartScale.addEventListener('change', (e) => {
      settings.droneKartScale = e.target.checked;
      if (settings.droneKartScale) {
        settings.panoKart100 = false;
        if (chkPanoKart100) chkPanoKart100.checked = false;
      }
      syncKartScaleForCamera(activeCameraMode);
    });
  }
  if (chkPanoKart100) {
    chkPanoKart100.addEventListener('change', (e) => {
      settings.panoKart100 = e.target.checked;
      if (settings.panoKart100) {
        settings.droneKartScale = false;
        if (chkDroneKartScale) chkDroneKartScale.checked = false;
      }
      syncKartScaleForCamera(activeCameraMode);
    });
  }

  const chkHideLogo = document.getElementById('chk-hide-logo');
  const elBrandLogo = document.getElementById('hud-brand-logo');
  if (chkHideLogo && elBrandLogo) {
    if (urlParams.get('hidelogo') === '1') {
      chkHideLogo.checked = true;
      elBrandLogo.classList.add('hidden');
    }
    chkHideLogo.addEventListener('change', (e) => {
      elBrandLogo.classList.toggle('hidden', e.target.checked);
    });
  }

  const chkDofNearest = document.getElementById('chk-dof-nearest');
  settings.dofFocusNearest = urlParams.get('doffocus') === 'nearest';
  if (chkDofNearest) {
    chkDofNearest.checked = settings.dofFocusNearest;
    chkDofNearest.addEventListener('change', (e) => {
      settings.dofFocusNearest = e.target.checked;
    });
  }

  const btnReloadGlb = document.getElementById('btn-reload-glb');
  if (btnReloadGlb) {
    btnReloadGlb.addEventListener('click', () => {
      loadedGlbStatus.desk = false;
      loadedGlbStatus.kart = false;
      loadedGlbStatus.room = false;
      checkAndLoadGlbModels();
    });
  }

  // -------------------------------------------------------------------------
  // WELCOME DIALOG & START RACE BUTTON (SHOWN ON LAUNCH)
  // -------------------------------------------------------------------------
  const elWelcomeOverlay = document.getElementById('welcome-dialog-overlay');
  const btnWelcomeStart = document.getElementById('btn-welcome-start');
  const elWelcomeStartText = document.getElementById('welcome-start-text');
  const elWelcomeEnterKbd = document.getElementById('welcome-enter-kbd');
  const elWelcomeProgressFill = document.getElementById('welcome-btn-progress-fill');

  function focusWelcomeStartButton() {
    if (isScreenshotMode) return;
    if (elWelcomeOverlay && !elWelcomeOverlay.classList.contains('hidden') && btnWelcomeStart) {
      try {
        window.focus();
        btnWelcomeStart.focus({ preventScroll: true });
      } catch (_e) {
        // Ignore cross-origin focus restrictions
      }
    }
  }

  function updateWelcomeWarmupUI() {
    if (isScreenshotMode || !btnWelcomeStart) return;
    if (isCircuitReady) {
      btnWelcomeStart.classList.remove('is-warming-up', 'is-queued');
      if (elWelcomeProgressFill) elWelcomeProgressFill.style.width = '100%';
      if (elWelcomeStartText) {
        elWelcomeStartText.textContent = 'EMPEZAR CARRERA';
      }
      if (elWelcomeEnterKbd) elWelcomeEnterKbd.textContent = 'ENTER ↵';
      focusWelcomeStartButton();
      return;
    }

    const weightedFraction =
      glbDownloadProgress.desk * 0.34 +
      glbDownloadProgress.room * 0.44 +
      glbDownloadProgress.kart * 0.12 +
      audioPreloadProgress * 0.10;
    const pct = Math.max(8, Math.min(99, Math.round(weightedFraction * 100)));

    btnWelcomeStart.classList.add('is-warming-up');
    btnWelcomeStart.classList.toggle('is-queued', pendingRaceStartAfterWarmup);
    if (elWelcomeProgressFill) {
      elWelcomeProgressFill.style.width = `${pct}%`;
    }
    if (elWelcomeStartText) {
      elWelcomeStartText.textContent = pendingRaceStartAfterWarmup
        ? 'ARRANCANDO...'
        : 'CARGANDO PISTA...';
    }
    if (elWelcomeEnterKbd) {
      elWelcomeEnterKbd.textContent = `${pct}%`;
    }
  }

  onCircuitWarmupProgressCallback = updateWelcomeWarmupUI;
  onCircuitReadyCallback = () => {
    updateWelcomeWarmupUI();
    if (pendingRaceStartAfterWarmup) {
      pendingRaceStartAfterWarmup = false;
      dismissWelcomeAndStartRace();
    }
  };
  updateWelcomeWarmupUI();
  focusWelcomeStartButton();

  // Ensure moving the cursor into the preview iframe while Welcome Dialog is open pulls keyboard
  // focus away from any parent toolbar button (e.g. Reload) so Enter always starts the race
  window.addEventListener(
    'pointermove',
    () => {
      const manualEl = document.getElementById('mru-manual-overlay');
      const pwaModalEl = document.getElementById('pwa-ios-modal');
      if (
        (manualEl && !manualEl.classList.contains('hidden')) ||
        (pwaModalEl && !pwaModalEl.classList.contains('hidden'))
      ) {
        return;
      }
      if (
        elWelcomeOverlay &&
        !elWelcomeOverlay.classList.contains('hidden') &&
        document.activeElement !== btnWelcomeStart
      ) {
        focusWelcomeStartButton();
      }
    },
    { passive: true }
  );

  // Hide welcome dialog in headless screenshot mode unless ?welcome=1 is explicitly requested
  if (
    elWelcomeOverlay &&
    urlParams.get('screenshot') === '1' &&
    urlParams.get('welcome') !== '1'
  ) {
    elWelcomeOverlay.classList.add('hidden');
  }

  function showWelcomeDialog() {
    if (elWelcomeOverlay) {
      elWelcomeOverlay.classList.remove('hidden');
      focusWelcomeStartButton();
    }
    wakeRenderLoop(2);
  }

  function hideWelcomeDialog() {
    if (elWelcomeOverlay && !elWelcomeOverlay.classList.contains('hidden')) {
      elWelcomeOverlay.classList.add('hidden');
    }
    wakeRenderLoop(3);
  }

  if (elBrandLogo) {
    elBrandLogo.addEventListener('click', (e) => {
      e.stopPropagation();
      if (typeof openMenuFromHud === 'function') {
        openMenuFromHud(1);
      } else {
        showWelcomeDialog();
      }
    });
    elBrandLogo.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        if (typeof openMenuFromHud === 'function') {
          openMenuFromHud(1);
        } else {
          showWelcomeDialog();
        }
      }
    });
  }

  // -------------------------------------------------------------------------
  // ESCALATING MULTI-SECTOR MRU EXPEDITION HUD, PORTALS, JUMP & CALLBACKS
  // -------------------------------------------------------------------------
  const mruLabDockEl = document.getElementById('mru-lab-dock');
  const mruTopActionsEl = document.getElementById('mru-top-actions');
  const mruFreeSpeedBarEl = document.getElementById('mru-free-speed-bar');
  const elMruMissionBadge = document.getElementById('mru-mission-badge');
  const elMruSectorBarFill = document.getElementById('mru-sector-bar-fill');
  const elMruSectorProgText = document.getElementById('mru-sector-progress-text');
  const elMruCombo = document.getElementById('mru-combo-readout');
  const elMruShields = document.getElementById('mru-shields-readout');
  const elMruScore = document.getElementById('mru-score-readout');

  const mruLivesHudEl = document.getElementById('mru-lives-hud');
  const elMruLivesHearts = document.getElementById('mru-lives-hearts');
  const elMruLivesCount = document.getElementById('mru-lives-count');
  const elMruHudRings = document.getElementById('mru-hud-rings');
  const elMruHudScore = document.getElementById('mru-hud-score');
  const elMruHudCombo = document.getElementById('mru-hud-combo');
  let lastRenderedLivesKey = '';
  let livesHitTimer = null;
  let livesHealTimer = null;
  let scorePopTimer = null;
  let ringsPopTimer = null;

  const mruPursuitHudEl = document.getElementById('mru-pursuit-hud');
  const elPursuitBadge = document.getElementById('mru-pursuit-badge');
  const elPursuitPoliceDot = document.getElementById('mru-pursuit-police-dot');
  const elPursuitPlayerDot = document.getElementById('mru-pursuit-player-dot');
  const elPursuitGapText = document.getElementById('mru-pursuit-gap-text');
  const mruFxLayerEl = document.getElementById('mru-fx-layer');
  const _fxWorldVec = new THREE.Vector3();

  const mruToastEl = document.getElementById('mru-toast-banner');
  const mruArrestBannerEl = document.getElementById('mru-arrest-banner');
  const elMruArrestSub = document.getElementById('mru-arrest-sub');

  const mruSteerControlsEl = document.getElementById('mru-steer-controls');
  const btnMruSteerLeft = document.getElementById('btn-mru-steer-left');
  const btnMruJump = document.getElementById('btn-mru-jump');
  const btnMruSteerRight = document.getElementById('btn-mru-steer-right');

  const mruSectorBox = document.getElementById('mru-sector-box');
  const mruDistBox = document.getElementById('mru-dist-box');
  const mruSpeedBox = document.getElementById('mru-speed-box');

  const mruResultOverlay = document.getElementById('mru-result-overlay');
  const btnMruNext = document.getElementById('btn-mru-next');
  const btnMruRetry = document.getElementById('btn-mru-retry');

  const elMruFormulaD = document.getElementById('mru-formula-d');
  const elMruFormulaV = document.getElementById('mru-formula-v');
  const elMruFormulaT = document.getElementById('mru-formula-t');
  const elMruSpeedReadout = document.getElementById('mru-speed-readout');
  const elMruSpeedSlider = document.getElementById('mru-speed-slider');
  const btnMruRun = document.getElementById('btn-mru-run');
  const btnMruReset = document.getElementById('btn-mru-reset');
  const btnMruAnalyze = document.getElementById('btn-mru-analyze');
  const btnMruRunInline = document.getElementById('btn-mru-run-inline');
  const btnMruResetInline = document.getElementById('btn-mru-reset-inline');
  const mruPlayModeBtns = Array.from(document.querySelectorAll('[data-mru-playmode]'));
  const mruFocusBtns = Array.from(document.querySelectorAll('[data-mru-focus]'));
  const mruChaseBtns = Array.from(document.querySelectorAll('[data-mru-chase]'));
  const btnMruOpenMenu = document.getElementById('btn-mru-open-menu');
  const btnMruOpenMenuDock = document.getElementById('btn-mru-open-menu-dock');
  const mruPauseOverlayEl = document.getElementById('mru-pause-overlay');
  const btnPauseResume = document.getElementById('btn-pause-resume');
  const btnPauseRestart = document.getElementById('btn-pause-restart');
  const btnPauseMainMenu = document.getElementById('btn-pause-main-menu');
  const mruVerdictOverlayEl = document.getElementById('mru-verdict-overlay');
  const mruVerdictCardEl = document.getElementById('mru-verdict-card');
  const elVerdictBadge = document.getElementById('mru-verdict-badge');
  const elVerdictEyebrow = document.getElementById('mru-verdict-eyebrow');
  const elVerdictHeadline = document.getElementById('mru-verdict-headline');
  const elVerdictSubhead = document.getElementById('mru-verdict-subhead');
  const elVerdictPredLabel = document.getElementById('mru-verdict-pred-label');
  const elVerdictPredVal = document.getElementById('mru-verdict-pred-val');
  const elVerdictPredNote = document.getElementById('mru-verdict-pred-note');
  const elVerdictRealLabel = document.getElementById('mru-verdict-real-label');
  const elVerdictRealVal = document.getElementById('mru-verdict-real-val');
  const elVerdictRealNote = document.getElementById('mru-verdict-real-note');
  const elVerdictDetail = document.getElementById('mru-verdict-detail');
  const elVerdictMath = document.getElementById('mru-verdict-math');
  const btnVerdictGraph = document.getElementById('btn-verdict-graph');
  const btnVerdictRetry = document.getElementById('btn-verdict-retry');
  const btnVerdictMenu = document.getElementById('btn-verdict-menu');
  const btnMruBackVerdict = document.getElementById('btn-mru-back-verdict');
  const btnFormulaCardToggle = document.getElementById('btn-formula-card-toggle');
  const welcomeTabBtns = Array.from(document.querySelectorAll('[data-wtab]'));
  const welcomeTabPanels = Array.from(document.querySelectorAll('[data-wtab-panel]'));
  const wtabBtn2 = document.getElementById('wtab-btn-2');
  const elWtabVal1 = document.getElementById('wtab-val-1');
  const elWtabVal2 = document.getElementById('wtab-val-2');
  const elWtabVal3 = document.getElementById('wtab-val-3');
  const elWtabLabel3 = document.getElementById('wtab-label-3');
  const btnWelcomePrev = document.getElementById('btn-welcome-prev');
  const btnWelcomeNext = document.getElementById('btn-welcome-next');
  const welcomeStepFormulaEl = document.getElementById('welcome-step-formula');
  const elWelcomeConfigStepNum = document.getElementById('welcome-config-step-num');
  const elWelcomeConfigStepTitle = document.getElementById('welcome-config-step-title');
  const welcomeSoloSpeedConfigEl = document.getElementById('welcome-solo-speed-config');
  const welcomeSoloVelConfigEl = document.getElementById('welcome-solo-vel-config');
  const welcomeSoloTimeConfigEl = document.getElementById('welcome-solo-time-config');
  const welcomePursuitConfigEl = document.getElementById('welcome-pursuit-config');
  const welcomeFreeReadyBoxEl = document.getElementById('welcome-free-ready-box');
  const welcomePredictionBoxEl = document.getElementById('welcome-prediction-box');
  const elWpcPlayerSpeedLabel = document.getElementById('wpc-player-speed-label');
  const wpcPoliceSpeedGroupEl = document.getElementById('wpc-police-speed-group');
  const wpcPursuitTargetTimeGroupEl = document.getElementById('wpc-pursuit-target-time-group');
  const playerSpeedBtns = Array.from(document.querySelectorAll('[data-player-speed]'));
  const soloDistBtns = Array.from(document.querySelectorAll('[data-solo-dist]'));
  const soloVelTimePillsEl = document.getElementById('solo-vel-time-pills');
  const elSoloVelPrompt = document.getElementById('solo-vel-prompt');
  const soloVelSpeedInput = document.getElementById('solo-vel-speed-input');
  const elSoloTimeLadderHint = document.getElementById('solo-time-ladder-hint');
  const pursuitHeadStartBtns = Array.from(document.querySelectorAll('[data-pursuit-headstart]'));
  const pursuitPoliceSpeedBtns = Array.from(document.querySelectorAll('[data-pursuit-pspeed]'));
  const pursuitTargetTimeBtns = Array.from(document.querySelectorAll('[data-pursuit-ttime]'));
  const elWpredPromptTitle = document.getElementById('wpred-prompt-title');
  const wpredDistWrap = document.getElementById('wpred-dist-wrap');
  const wpredTimeWrap = document.getElementById('wpred-time-wrap');
  const wpredPvelWrap = document.getElementById('wpred-pvel-wrap');
  const elWpredPvelLabel = document.getElementById('wpred-pvel-label');
  const predDistInput = document.getElementById('pred-dist-input');
  const predTimeInput = document.getElementById('pred-time-input');
  const predPvelInput = document.getElementById('pred-pvel-input');
  const btnPredNever = document.getElementById('btn-pred-never');
  const elWfSubD = document.getElementById('wf-sub-d');
  const elWfSubV = document.getElementById('wf-sub-v');
  const elWfSubT = document.getElementById('wf-sub-t');
  const elWelcomeCtrlSpeedTitle = document.getElementById('welcome-ctrl-speed-title');
  const elWelcomeCtrlSpeedDesc = document.getElementById('welcome-ctrl-speed-desc');
  const mruSectorBtns = Array.from(document.querySelectorAll('[data-mru-sector]'));
  const mruDistBtns = Array.from(document.querySelectorAll('[data-mru-dist]'));
  const mruSpeedPresetBtns = Array.from(document.querySelectorAll('[data-mru-speed]'));

  const mruLiveFormulaCard = document.getElementById('mru-live-formula-card');
  const elMruLiveFormulaTag = document.getElementById('mru-live-formula-tag');
  const elMruLiveFormulaEq = document.getElementById('mru-live-formula-eq');
  const elMruLiveFormulaConst = document.getElementById('mru-live-formula-const');
  const elMruLiveFormulaChange = document.getElementById('mru-live-formula-change');
  const elMruLiveFormulaCompare = document.getElementById('mru-live-formula-compare');

  const mruLiveSpeedInteractiveEl = document.getElementById('mru-live-speed-interactive');
  const mruLiveSpeedLockedEl = document.getElementById('mru-live-speed-locked');
  const elMruLiveSpeedChips = document.getElementById('mru-live-speed-chips');
  const btnMruSpeedDown = document.getElementById('btn-mru-speed-down');
  const btnMruSpeedUp = document.getElementById('btn-mru-speed-up');

  let activeLearningFocus = 'd'; // 'd' (Distancia) | 'v' (Velocidad) | 't' (Tiempo)
  let activeWelcomeTab = 1; // 1 (Modalidad) | 2 (Fórmula) | 3 (Datos)
  let lastLiveLatexKey = '';
  let lastSpeedChipsKey = '';
  let lastSoloVelTimeTableDist = 0;

  function setWelcomeTab(tabNum) {
    const isFree = straightPhysics.state.raceModality === 'pursuit_free';
    let next = Number(tabNum) === 2 ? 2 : Number(tabNum) === 3 ? 3 : 1;
    if (isFree && next === 2) next = 3;
    activeWelcomeTab = next;

    for (const btn of welcomeTabBtns) {
      const n = Number(btn.dataset.wtab);
      const isAct = n === next;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    }
    for (const panel of welcomeTabPanels) {
      const n = Number(panel.dataset.wtabPanel);
      panel.classList.toggle('is-active', n === next);
    }
    if (btnWelcomePrev) {
      btnWelcomePrev.classList.toggle('hidden', next === 1);
    }
    if (btnWelcomeNext) {
      btnWelcomeNext.classList.toggle('hidden', next === 3);
      if (next === 1) {
        btnWelcomeNext.textContent = isFree ? 'Siguiente: ¡Jugar! →' : 'Siguiente: Fórmula →';
      } else if (next === 2) {
        btnWelcomeNext.textContent = 'Siguiente: Datos →';
      }
    }
  }

  for (const btn of welcomeTabBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      setWelcomeTab(Number(btn.dataset.wtab));
    });
  }
  if (btnWelcomePrev) {
    btnWelcomePrev.addEventListener('click', (e) => {
      e.stopPropagation();
      const isFree = straightPhysics.state.raceModality === 'pursuit_free';
      if (activeWelcomeTab === 3) setWelcomeTab(isFree ? 1 : 2);
      else setWelcomeTab(1);
    });
  }
  if (btnWelcomeNext) {
    btnWelcomeNext.addEventListener('click', (e) => {
      e.stopPropagation();
      const isFree = straightPhysics.state.raceModality === 'pursuit_free';
      if (activeWelcomeTab === 1) setWelcomeTab(isFree ? 3 : 2);
      else setWelcomeTab(3);
    });
  }

  // Collapsible live formula card (especially helpful on smartphones)
  if (btnFormulaCardToggle && mruLiveFormulaCard) {
    const setFormulaCardCollapsed = (collapsed) => {
      mruLiveFormulaCard.classList.toggle('is-collapsed', collapsed);
      btnFormulaCardToggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      btnFormulaCardToggle.textContent = collapsed ? 'Ver fórmula' : 'Ocultar';
    };
    btnFormulaCardToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = !mruLiveFormulaCard.classList.contains('is-collapsed');
      setFormulaCardCollapsed(next);
      btnFormulaCardToggle.blur();
      focusGameWindow();
    });
    if (window.innerWidth <= 680) {
      setFormulaCardCollapsed(true);
    }
  }

  function showPauseOverlay() {
    if (mruPauseOverlayEl) {
      mruPauseOverlayEl.classList.remove('hidden');
    }
    wakeRenderLoop(2);
  }

  function hidePauseOverlay() {
    if (mruPauseOverlayEl && !mruPauseOverlayEl.classList.contains('hidden')) {
      mruPauseOverlayEl.classList.add('hidden');
    }
    wakeRenderLoop(3);
  }

  const openMenuFromHud = (targetTab = 1) => {
    hidePauseOverlay();
    hideMruResultOverlay();
    if (straightPhysics.pauseRun) {
      straightPhysics.pauseRun();
    }
    if (straightPhysics.clearTouchSteer) {
      straightPhysics.clearTouchSteer();
    }
    if (straightPhysics.resetRun) {
      straightPhysics.resetRun(false);
    }
    syncGraphLabContext(straightPhysics.state);
    kinematicsGraph.reset(straightPhysics.state, false);
    snapStraightCamera(straightPhysics.state);
    setWelcomeTab(targetTab);
    showWelcomeDialog();
    updateMruLabUI(straightPhysics.state);
  };

  if (btnMruOpenMenu) {
    btnMruOpenMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      openMenuFromHud(1);
    });
  }

  // Manual Profesional Modal (HTML Viewer + Direct PDF & HTML Downloads)
  const mruManualOverlayEl = document.getElementById('mru-manual-overlay');
  const mruManualIframeEl = document.getElementById('mru-manual-iframe');
  const btnManualWelcome = document.getElementById('btn-manual-welcome');
  const btnManualHud = document.getElementById('btn-manual-hud');
  const btnManualClose = document.getElementById('btn-manual-close');
  let manualWasPausedByManual = false;

  function openManualModal() {
    if (!mruManualOverlayEl) return;
    if (straightPhysics.state.running && straightPhysics.pauseRun) {
      straightPhysics.pauseRun();
      manualWasPausedByManual = true;
      updateMruLabUI(straightPhysics.state);
    } else {
      manualWasPausedByManual = false;
    }
    if (mruManualIframeEl && !mruManualIframeEl.getAttribute('src')) {
      mruManualIframeEl.setAttribute('src', '/manual.html');
    }
    mruManualOverlayEl.classList.remove('hidden');
    wakeRenderLoop(2);
  }

  function closeManualModal() {
    if (!mruManualOverlayEl || mruManualOverlayEl.classList.contains('hidden')) return;
    mruManualOverlayEl.classList.add('hidden');
    if (manualWasPausedByManual && straightPhysics.startRun && !isMruRunEndedOrArresting()) {
      straightPhysics.startRun();
      updateMruLabUI(straightPhysics.state);
    }
    manualWasPausedByManual = false;
    wakeRenderLoop(3);
  }

  if (btnManualWelcome) {
    btnManualWelcome.addEventListener('click', (e) => {
      e.stopPropagation();
      openManualModal();
    });
  }
  if (btnManualHud) {
    btnManualHud.addEventListener('click', (e) => {
      e.stopPropagation();
      openManualModal();
    });
  }
  if (btnManualClose) {
    btnManualClose.addEventListener('click', (e) => {
      e.stopPropagation();
      closeManualModal();
    });
  }
  if (mruManualOverlayEl) {
    mruManualOverlayEl.addEventListener('click', (e) => {
      if (e.target === mruManualOverlayEl) {
        closeManualModal();
      }
    });
  }
  if (btnMruOpenMenuDock) {
    btnMruOpenMenuDock.addEventListener('click', (e) => {
      e.stopPropagation();
      openMenuFromHud(1);
    });
  }
  if (btnPauseResume) {
    btnPauseResume.addEventListener('click', (e) => {
      e.stopPropagation();
      hidePauseOverlay();
      focusGameWindow();
      if (!straightPhysics.state.running && !straightPhysics.state.finished) {
        straightPhysics.startRun();
      }
      updateMruLabUI(straightPhysics.state);
    });
  }
  if (btnPauseRestart) {
    btnPauseRestart.addEventListener('click', (e) => {
      e.stopPropagation();
      hidePauseOverlay();
      hideMruResultOverlay();
      focusGameWindow();
      straightPhysics.resetRun(true);
      syncGraphLabContext(straightPhysics.state);
      kinematicsGraph.reset(straightPhysics.state, false);
      snapStraightCamera(straightPhysics.state);
      updateMruLabUI(straightPhysics.state);
    });
  }
  if (btnPauseMainMenu) {
    btnPauseMainMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      openMenuFromHud(1);
    });
  }

  function renderLiveSpeedChips(st = straightPhysics.state) {
    const canEditLive = straightPhysics.canChangeSpeedLive ? straightPhysics.canChangeSpeedLive() : false;
    const isFreePursuit = st.raceModality === 'pursuit_free';
    const isWelcomeOpen = elWelcomeOverlay && !elWelcomeOverlay.classList.contains('hidden');
    const isAnalysisOpen = mruResultOverlay && !mruResultOverlay.classList.contains('hidden');
    const isPauseOpen = mruPauseOverlayEl && !mruPauseOverlayEl.classList.contains('hidden');
    const isVerdictOpen = mruVerdictOverlayEl && !mruVerdictOverlayEl.classList.contains('hidden');
    const isEnded = Boolean(st.policeArrestActive || st.policeCaught || st.finished || st.crashed);
    if (mruFreeSpeedBarEl) {
      const showFreeBar =
        canEditLive &&
        isFreePursuit &&
        !isWelcomeOpen &&
        !isAnalysisOpen &&
        !isPauseOpen &&
        !isVerdictOpen &&
        !isEnded;
      mruFreeSpeedBarEl.classList.toggle('hidden', !showFreeBar);
    }
    if (mruLiveSpeedInteractiveEl) {
      mruLiveSpeedInteractiveEl.classList.toggle('hidden', !canEditLive);
    }
    if (mruLiveSpeedLockedEl) {
      mruLiveSpeedLockedEl.classList.toggle('hidden', canEditLive);
    }
    if (!elMruLiveSpeedChips || !canEditLive) return;
    const focus = activeLearningFocus;
    const ladder = straightPhysics.getSpeedLadder
      ? straightPhysics.getSpeedLadder()
      : [10, 20, 30, 40, 50, 60, 80, 100];
    const currentV = Math.round(st.targetSpeedMs || ladder[0]);
    const chipsKey = `${focus}|${st.raceModality}|${ladder.join(',')}`;

    if (lastSpeedChipsKey !== chipsKey) {
      lastSpeedChipsKey = chipsKey;
      elMruLiveSpeedChips.innerHTML = ladder
        .map((spd) => {
          const tHint = !isFreePursuit && (focus === 'v' || focus === 't') ? ` (${Math.round(200 / spd)}s)` : '';
          return `<button type="button" class="mru-spd-chip" data-live-speed="${spd}">${spd} m/s${tHint}</button>`;
        })
        .join('');
      elMruLiveSpeedChips.querySelectorAll('[data-live-speed]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const val = Number(btn.dataset.liveSpeed);
          straightPhysics.setLiveSpeed(val);
          btn.blur();
          focusGameWindow();
        });
      });
    }

    elMruLiveSpeedChips.querySelectorAll('[data-live-speed]').forEach((btn) => {
      const val = Number(btn.dataset.liveSpeed);
      btn.classList.toggle('is-active', val === currentV);
    });
  }

  if (btnMruSpeedDown) {
    btnMruSpeedDown.addEventListener('click', (e) => {
      e.stopPropagation();
      straightPhysics.stepLiveSpeed(-1);
      btnMruSpeedDown.blur();
      focusGameWindow();
    });
  }
  if (btnMruSpeedUp) {
    btnMruSpeedUp.addEventListener('click', (e) => {
      e.stopPropagation();
      straightPhysics.stepLiveSpeed(1);
      btnMruSpeedUp.blur();
      focusGameWindow();
    });
  }

  function renderLiveLatexFormula(st = straightPhysics.state) {
    if (!mruLiveFormulaCard || !elMruLiveFormulaEq) return;
    const focus = activeLearningFocus;
    const modality = st.raceModality || 'solo';
    const isPursuit = st.chaseMode === 'pursuit';
    const isGuidedPursuit = modality === 'pursuit_guided';
    const isFreePursuit = modality === 'pursuit_free';
    const v = Math.round(st.targetSpeedMs || 20);
    const tInt = Math.floor(st.telemetryTime || 0);
    const secLen = Math.round(st.sectorLengthM || 200);
    const stageNum = st.sectorIndex || 1;
    const stageTimeRaw = st.stageExpectedTimeS || secLen / Math.max(1, v);
    const stageTimeStr = Math.abs(stageTimeRaw - Math.round(stageTimeRaw)) < 0.05 ? String(Math.round(stageTimeRaw)) : stageTimeRaw.toFixed(1);
    const secElapsedS = Math.min(stageTimeRaw, st.sectorTimeS || 0);
    const secRemS = Math.max(0, st.stageTimeRemainingS ?? (stageTimeRaw - secElapsedS));
    const secClockDec = Math.floor(secElapsedS * 5); // 0.2s crisp refresh for solo inverse timers
    const remClockDec = Math.floor(secRemS * 5);
    const nextV = Math.round(st.nextStageSpeedMs || v);
    const nextT = Math.max(1, Math.round(secLen / Math.max(1, nextV)));
    const prevV = st.prevStageSpeedMs || 0;
    const prevT = st.prevStageTimeS || 0;

    const d0 = Math.round(st.pursuitHeadStartM || 200);
    const vP = Math.round(st.policeSpeedMs || 40);
    const dPlayerAbs = Math.round(d0 + (st.totalDistanceM || 0));
    const dPoliceAbs = Math.round(st.policeDistM || 0);
    const gapM = Math.max(0, Math.round(st.policeGapM ?? d0));
    const pred = st.studentPrediction || {};
    const predKey = `${pred.distM ?? ''}_${pred.timeS ?? ''}_${pred.neverCatch ? 1 : 0}`;

    const cacheKey = `${focus}|${modality}|${d0}|${vP}|${gapM}|${stageNum}|${v}|${tInt}|${secLen}|${!isPursuit && focus !== 'd' ? `${secClockDec}_${remClockDec}` : 0}|${prevV}|${prevT}|${nextV}|${predKey}`;
    if (cacheKey === lastLiveLatexKey) return;
    lastLiveLatexKey = cacheKey;

    mruLiveFormulaCard.dataset.focus = focus;

    const formatPredictionSummary = () => {
      if (pred.neverCatch) return '🎯 Tu pronóstico: Nunca me alcanza';
      const bits = [];
      if (pred.distM !== null && pred.distM !== undefined) bits.push(`d = ${pred.distM} m`);
      if (pred.timeS !== null && pred.timeS !== undefined) bits.push(`t = ${pred.timeS} s`);
      return bits.length > 0 ? `🎯 Tu pronóstico: ${bits.join(' · ')}` : '🎯 Comprueba tu pronóstico en la gráfica';
    };

    if (isPursuit) {
      if (focus === 'd') {
        if (elMruLiveFormulaTag) {
          elMruLiveFormulaTag.textContent = isGuidedPursuit
            ? 'PERSECUCIÓN PRONÓSTICO · 2 FUNCIONES d(t)'
            : 'PERSECUCIÓN LIBRE · 2 FUNCIONES d(t)';
        }
        const hasSpeedChange = isFreePursuit && Array.isArray(st.sectorHistory) && st.sectorHistory.some((s) => Math.round(s.speedMs) !== v);
        const exactPlayerAtTInt = d0 + v * tInt;
        const exactPoliceAtTInt = vP * tInt;
        const tex = hasSpeedChange
          ? `\\displaystyle \\textcolor{#38bdf8}{d_J(${tInt}\\,\\text{s})} = ${dPlayerAbs}\\,\\text{m}` +
            ` \\quad\\Big|\\quad ` +
            `\\textcolor{#f87171}{d_P} = ${vP}\\cdot ${tInt} = ${exactPoliceAtTInt}\\,\\text{m}`
          : `\\displaystyle \\textcolor{#38bdf8}{d_J} = ${d0} + ${v}\\cdot ${tInt} = ${exactPlayerAtTInt}\\,\\text{m}` +
            ` \\quad\\Big|\\quad ` +
            `\\textcolor{#f87171}{d_P} = ${vP}\\cdot ${tInt} = ${exactPoliceAtTInt}\\,\\text{m}`;
        elMruLiveFormulaEq.innerHTML = renderLatex(tex, true);
        if (elMruLiveFormulaConst) {
          elMruLiveFormulaConst.textContent = `🔵 Jugador sale en d₀ = ${d0} m (v_J = ${v} m/s) · 🔴 Policía en 0 m (v_P = ${vP} m/s)`;
        }
        if (elMruLiveFormulaChange) {
          elMruLiveFormulaChange.textContent = isGuidedPursuit
            ? `${formatPredictionSummary()} · Separación actual: ${gapM} m`
            : vP > v
              ? `⚠️ El Policía recorta ${vP - v} m/s · Ventaja: ${gapM} m (¡acelera con ↑!)`
              : v > vP
                ? `🚀 ¡Escapas! Te alejas +${v - vP} m/s · Ventaja: ${gapM} m`
                : `⚖️ Misma velocidad (${v} m/s): rectas paralelas · Ventaja: ${gapM} m`;
        }
        if (elMruLiveFormulaCompare) {
          const dispJ = hasSpeedChange ? dPlayerAbs : exactPlayerAtTInt;
          const dispP = hasSpeedChange ? dPoliceAbs : exactPoliceAtTInt;
          elMruLiveFormulaCompare.innerHTML = renderLatex(
            `\\text{Separación: } d_J - d_P = ${dispJ} - ${dispP} = ${Math.max(0, dispJ - dispP)}\\,\\text{m}`,
            false
          );
        }
      } else if (focus === 'v') {
        const tMeta = st.pursuitTargetTimeS || 10;
        const dMeta = st.pursuitCaptureTargetM || d0 + v * tMeta;
        if (elMruLiveFormulaTag) {
          elMruLiveFormulaTag.textContent = isGuidedPursuit
            ? `RETO v = d/t · ATRAPAR EN ${tMeta} s`
            : 'PERSECUCIÓN LIBRE · 2 FUNCIONES v(t)';
        }
        const tex =
          `\\displaystyle \\textcolor{#38bdf8}{v_J} = ${v}\\,\\text{m/s}` +
          ` \\quad\\text{vs.}\\quad ` +
          `\\textcolor{#f87171}{v_P} = ${vP}\\,\\text{m/s}`;
        elMruLiveFormulaEq.innerHTML = renderLatex(tex, true);
        if (elMruLiveFormulaConst) {
          elMruLiveFormulaConst.textContent = isGuidedPursuit
            ? `🎯 Meta: capturar en t = ${tMeta} s (d = ${dMeta} m) · Tiempo actual: ${tInt} s`
            : `⚡ Cambia tu velocidad con ↑/↓ · Separación actual: ${gapM} m`;
        }
        if (elMruLiveFormulaChange) {
          elMruLiveFormulaChange.textContent = isGuidedPursuit
            ? `🔵 Jugador en ${dPlayerAbs} m · 🔴 Policía en ${dPoliceAbs} m · Separación: ${gapM} m`
            : v > vP
              ? `🚀 Vas más rápido que el Policía (${v} > ${vP} m/s) · ¡Te alejas!`
              : `⚠️ El Policía es más rápido (${vP} vs tus ${v} m/s) · ¡Acelera con ↑!`;
        }
        if (elMruLiveFormulaCompare) {
          elMruLiveFormulaCompare.innerHTML = renderLatex(
            `v_P = \\frac{d}{t} \\;\\Longrightarrow\\; \\text{Policía asignada: } ${vP}\\,\\text{m/s}`,
            false
          );
        }
      } else {
        if (elMruLiveFormulaTag) {
          elMruLiveFormulaTag.textContent = isGuidedPursuit
            ? 'PERSECUCIÓN RETO · 2 FUNCIONES t(d)'
            : 'PERSECUCIÓN LIBRE · 2 FUNCIONES t(d)';
        }
        const tex =
          `\\displaystyle \\textcolor{#38bdf8}{t_J} = \\frac{d - ${d0}}{${v}}` +
          ` \\quad\\text{vs.}\\quad ` +
          `\\textcolor{#f87171}{t_P} = \\frac{d}{${vP}}`;
        elMruLiveFormulaEq.innerHTML = renderLatex(tex, true);
        if (elMruLiveFormulaConst) {
          elMruLiveFormulaConst.textContent = `🔵 Jugador en ${dPlayerAbs} m · 🔴 Policía en ${dPoliceAbs} m · t = ${tInt} s`;
        }
        if (elMruLiveFormulaChange) {
          elMruLiveFormulaChange.textContent = isGuidedPursuit
            ? `${formatPredictionSummary()} · Separación: ${gapM} m`
            : v > vP
              ? `🚀 Menos tiempo por metro que el Policía · ¡Te escapas!`
              : `⚠️ El Policía cubre metros en menos tiempo · ¡Sube tu v con ↑!`;
        }
        if (elMruLiveFormulaCompare) {
          elMruLiveFormulaCompare.innerHTML = renderLatex(
            `t = \\frac{d}{v} \\;\\Longrightarrow\\; \\text{mayor } v \\uparrow \\text{ implica menor } t \\downarrow`,
            false
          );
        }
      }
      return;
    }

    // MODO SOLO (1 AUTO · LABORATORIO GUIADO)
    if (focus === 'd') {
      const dShow = v * tInt;
      if (elMruLiveFormulaTag) {
        elMruLiveFormulaTag.textContent = 'MODO SOLO · DISTANCIA (d = v · t)';
      }
      const tex =
        `\\displaystyle \\textcolor{#38bdf8}{d} = \\textcolor{#f472b6}{v} \\cdot \\textcolor{#34d399}{t} ` +
        `= \\textcolor{#f472b6}{${v}} \\cdot \\textcolor{#34d399}{${tInt}\\,\\text{s}} ` +
        `= \\textcolor{#38bdf8}{${dShow}\\,\\text{m}}`;
      elMruLiveFormulaEq.innerHTML = renderLatex(tex, true);
      if (elMruLiveFormulaConst) {
        elMruLiveFormulaConst.textContent = `🔒 Velocidad fija: v = ${v} m/s`;
      }
      if (elMruLiveFormulaChange) {
        elMruLiveFormulaChange.textContent = `⏱ Tiempo: ${tInt} s  ⇒  Distancia: ${dShow} m (+${v} m cada segundo)`;
      }
      if (elMruLiveFormulaCompare) {
        elMruLiveFormulaCompare.innerHTML = renderLatex(
          `1\\,\\text{s} \\to ${v}\\,\\text{m} \\;\\cdot\\; 2\\,\\text{s} \\to ${v * 2}\\,\\text{m} \\;\\cdot\\; 3\\,\\text{s} \\to ${v * 3}\\,\\text{m}`,
          false
        );
      }
    } else if (focus === 'v') {
      // SOLO v = d/t ACTIVE CHALLENGE: Student chose d, target time t, and calculated speed v!
      const goalDist = st.soloBlockDistM || 400;
      const goalTime = st.soloVelTargetTimeS || 10;
      const curD = Math.min(goalDist, Math.round(st.totalDistanceM || 0));
      if (elMruLiveFormulaTag) {
        elMruLiveFormulaTag.textContent = `RETO VELOCIDAD · META ${goalDist} m EN ${goalTime} s`;
      }
      const tex =
        `\\displaystyle \\textcolor{#fbbf24}{v} = \\frac{\\textcolor{#f472b6}{d}}{\\textcolor{#34d399}{t}} ` +
        `\\quad\\Big|\\quad \\text{Tu auto: } \\textcolor{#fbbf24}{${v}\\,\\text{m/s}}`;
      elMruLiveFormulaEq.innerHTML = renderLatex(tex, true);
      if (elMruLiveFormulaConst) {
        elMruLiveFormulaConst.textContent = `🎯 Meta fija: ${goalDist} m en ${goalTime} s · Avance: ${curD} / ${goalDist} m`;
      }
      if (elMruLiveFormulaChange) {
        elMruLiveFormulaChange.textContent = `⏱ Cronómetro: ${secElapsedS.toFixed(1)} s (meta: ${goalTime} s)`;
      }
      if (elMruLiveFormulaCompare) {
        elMruLiveFormulaCompare.innerHTML = renderLatex(
          `\\text{Comprueba si llegas a } ${goalDist}\\,\\text{m} \\text{ justo en } ${goalTime}\\,\\text{s}`,
          false
        );
      }
    } else {
      // SOLO t = d/v: Student chose fixed block distance (200/400/600 m); v rises by block -> t drops cleanly!
      const blockDist = st.soloBlockDistM || secLen || 400;
      const exactStageT = Math.round(blockDist / Math.max(1, v));
      if (elMruLiveFormulaTag) {
        elMruLiveFormulaTag.textContent = `BLOQUE ${stageNum} · TIEMPO (d = ${blockDist} m FIJOS)`;
      }
      const tex =
        `\\displaystyle \\textcolor{#34d399}{t} = \\frac{\\textcolor{#f472b6}{d}}{\\textcolor{#fbbf24}{v}} ` +
        `= \\frac{\\textcolor{#f472b6}{${blockDist}\\,\\text{m}}}{\\textcolor{#fbbf24}{${v}\\,\\text{m/s}}} ` +
        `= \\textcolor{#34d399}{${exactStageT}\\,\\text{s}}`;
      elMruLiveFormulaEq.innerHTML = renderLatex(tex, true);
      if (elMruLiveFormulaConst) {
        elMruLiveFormulaConst.textContent = `🔒 Distancia fija del bloque: d = ${blockDist} m`;
      }
      if (elMruLiveFormulaChange) {
        elMruLiveFormulaChange.textContent = `⏱ Cronómetro bloque: ${secElapsedS.toFixed(1)} s / ${exactStageT} s · Velocidad: ${v} m/s`;
      }
      if (elMruLiveFormulaCompare) {
        if (prevV > 0 && prevT > 0 && prevV !== v) {
          elMruLiveFormulaCompare.innerHTML = renderLatex(
            `\\frac{${blockDist}}{${prevV}} = ${prevT}\\,\\text{s} \\;\\longrightarrow\\; \\frac{${blockDist}}{${v}} = ${exactStageT}\\,\\text{s}`,
            false
          );
        } else if (nextV !== v) {
          const nextExactT = Math.round(blockDist / Math.max(1, nextV));
          elMruLiveFormulaCompare.innerHTML = renderLatex(
            `\\text{Siguiente bloque: } v = ${nextV}\\,\\text{m/s} \\uparrow \\;\\Rightarrow\\; t = ${nextExactT}\\,\\text{s} \\downarrow`,
            false
          );
        } else {
          elMruLiveFormulaCompare.innerHTML = renderLatex(
            `\\frac{${blockDist}\\,\\text{m}}{${v}\\,\\text{m/s}} = ${exactStageT}\\,\\text{s}`,
            false
          );
        }
      }
    }
  }

  function syncStudentPredictionFromInputs() {
    if (!straightPhysics.setStudentPrediction) return;
    const neverActive = btnPredNever ? btnPredNever.classList.contains('is-active') : false;
    const isDistFormula = activeLearningFocus === 'd';
    const isTimeFormula = activeLearningFocus === 't';
    straightPhysics.setStudentPrediction({
      distM: !neverActive && isDistFormula && predDistInput ? predDistInput.value : null,
      timeS: !neverActive && isTimeFormula && predTimeInput ? predTimeInput.value : null,
      neverCatch: neverActive,
    });
    lastLiveLatexKey = '';
  }

  if (predDistInput) {
    predDistInput.addEventListener('input', () => {
      if (btnPredNever && btnPredNever.classList.contains('is-active')) {
        btnPredNever.classList.remove('is-active');
      }
      syncStudentPredictionFromInputs();
    });
  }
  if (predTimeInput) {
    predTimeInput.addEventListener('input', () => {
      if (btnPredNever && btnPredNever.classList.contains('is-active')) {
        btnPredNever.classList.remove('is-active');
      }
      syncStudentPredictionFromInputs();
    });
  }
  if (btnPredNever) {
    btnPredNever.addEventListener('click', (e) => {
      e.stopPropagation();
      const nextActive = !btnPredNever.classList.contains('is-active');
      btnPredNever.classList.toggle('is-active', nextActive);
      if (predDistInput) {
        predDistInput.disabled = nextActive;
        if (nextActive) predDistInput.value = '';
      }
      if (predTimeInput) {
        predTimeInput.disabled = nextActive;
        if (nextActive) predTimeInput.value = '';
      }
      syncStudentPredictionFromInputs();
    });
  }

  if (soloVelSpeedInput) {
    soloVelSpeedInput.addEventListener('input', () => {
      const val = Number(soloVelSpeedInput.value);
      if (Number.isFinite(val) && val >= 5 && straightPhysics.setSoloVelStudentSpeed) {
        straightPhysics.setSoloVelStudentSpeed(val);
        lastLiveLatexKey = '';
        syncGraphLabContext(straightPhysics.state);
        if (!straightPhysics.state.running) {
          kinematicsGraph.reset(straightPhysics.state, false);
        }
        updateMruLabUI(straightPhysics.state);
      }
    });
  }

  if (predPvelInput) {
    predPvelInput.addEventListener('input', () => {
      const val = Number(predPvelInput.value);
      if (Number.isFinite(val) && val >= 5 && straightPhysics.setPoliceSpeed) {
        straightPhysics.setPoliceSpeed(val);
        lastLiveLatexKey = '';
        syncGraphLabContext(straightPhysics.state);
        if (!straightPhysics.state.running) {
          kinematicsGraph.reset(straightPhysics.state, false);
        }
        updateMruLabUI(straightPhysics.state);
      }
    });
  }

  for (const btn of soloDistBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const val = Number(btn.dataset.soloDist);
      if (straightPhysics.setSoloBlockDist) {
        straightPhysics.setSoloBlockDist(val);
      }
      lastLiveLatexKey = '';
      lastSoloVelTimeTableDist = 0;
      syncGraphLabContext(straightPhysics.state);
      if (!straightPhysics.state.running) {
        kinematicsGraph.reset(straightPhysics.state, false);
      }
      updateMruLabUI(straightPhysics.state);
    });
  }

  for (const btn of pursuitTargetTimeBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const val = Number(btn.dataset.pursuitTtime);
      if (straightPhysics.setPursuitTargetTime) {
        straightPhysics.setPursuitTargetTime(val);
      }
      lastLiveLatexKey = '';
      syncGraphLabContext(straightPhysics.state);
      if (!straightPhysics.state.running) {
        kinematicsGraph.reset(straightPhysics.state, false);
      }
      updateMruLabUI(straightPhysics.state);
    });
  }

  function renderSoloVelTimePills(st = straightPhysics.state) {
    if (!soloVelTimePillsEl) return;
    const dist = st.soloBlockDistM || 400;
    const table = getSoloDivisorTable(dist);
    if (lastSoloVelTimeTableDist !== dist) {
      lastSoloVelTimeTableDist = dist;
      const timesToShow = table.times;
      soloVelTimePillsEl.innerHTML = timesToShow
        .map(
          (tVal) =>
            `<button type="button" class="wpc-btn is-solo-btn" data-solo-vtime="${tVal}">${tVal} s</button>`
        )
        .join('');
      soloVelTimePillsEl.querySelectorAll('[data-solo-vtime]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const tVal = Number(btn.dataset.soloVtime);
          if (straightPhysics.setSoloVelTargetTime) {
            straightPhysics.setSoloVelTargetTime(tVal);
          }
          lastLiveLatexKey = '';
          updateMruLabUI(straightPhysics.state);
        });
      });
    }
    soloVelTimePillsEl.querySelectorAll('[data-solo-vtime]').forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.soloVtime) === Math.round(st.soloVelTargetTimeS || 10));
    });
  }

  function setChaseModeUI(mode) {
    const next =
      mode === 'pursuit_guided' || mode === 'pursuit_free'
        ? mode
        : mode === 'pursuit'
          ? 'pursuit_guided'
          : 'solo';
    lastLiveLatexKey = '';
    lastSpeedChipsKey = '';
    if (straightPhysics.setRaceModality) {
      straightPhysics.setRaceModality(next);
    } else if (straightPhysics.setChaseMode) {
      straightPhysics.setChaseMode(next);
    }
    if (next === 'pursuit_free') {
      activeLearningFocus = 'd';
      kinematicsGraph.setLearningFocus('d', true);
    }
    syncGraphLabContext(straightPhysics.state);
    if (!straightPhysics.state.running) {
      kinematicsGraph.reset(straightPhysics.state, false);
      snapStraightCamera(straightPhysics.state);
    }
    updateMruLabUI(straightPhysics.state);
  }

  for (const btn of mruChaseBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      hideMruResultOverlay();
      const chosen = btn.dataset.mruChase;
      setChaseModeUI(chosen);
      if (btn.closest('#welcome-step-modality')) {
        setWelcomeTab(chosen === 'pursuit_free' ? 3 : 2);
      }
    });
  }

  for (const btn of playerSpeedBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const val = Number(btn.dataset.playerSpeed);
      if (straightPhysics.setPlayerStartSpeed) {
        straightPhysics.setPlayerStartSpeed(val);
      }
      lastLiveLatexKey = '';
      syncGraphLabContext(straightPhysics.state);
      if (!straightPhysics.state.running) {
        kinematicsGraph.reset(straightPhysics.state, false);
      }
      updateMruLabUI(straightPhysics.state);
    });
  }

  for (const btn of pursuitHeadStartBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const val = Number(btn.dataset.pursuitHeadstart);
      if (straightPhysics.setPursuitHeadStart) {
        straightPhysics.setPursuitHeadStart(val);
      }
      lastLiveLatexKey = '';
      syncGraphLabContext(straightPhysics.state);
      if (!straightPhysics.state.running) {
        kinematicsGraph.reset(straightPhysics.state, false);
      }
      updateMruLabUI(straightPhysics.state);
    });
  }

  for (const btn of pursuitPoliceSpeedBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const val = Number(btn.dataset.pursuitPspeed);
      if (straightPhysics.setPoliceSpeed) {
        straightPhysics.setPoliceSpeed(val);
      }
      lastLiveLatexKey = '';
      syncGraphLabContext(straightPhysics.state);
      if (!straightPhysics.state.running) {
        kinematicsGraph.reset(straightPhysics.state, false);
      }
      updateMruLabUI(straightPhysics.state);
    });
  }

  function setLearningFocus(focus, expandLiveGraph = true) {
    activeLearningFocus = focus === 'v' || focus === 't' ? focus : 'd';
    lastLiveLatexKey = '';
    lastSpeedChipsKey = '';
    for (const btn of mruFocusBtns) {
      btn.classList.toggle('is-active', btn.dataset.mruFocus === activeLearningFocus);
    }
    if (elMruFormulaD) elMruFormulaD.classList.toggle('is-focus-var', activeLearningFocus === 'd');
    if (elMruFormulaV) elMruFormulaV.classList.toggle('is-focus-var', activeLearningFocus === 'v');
    if (elMruFormulaT) elMruFormulaT.classList.toggle('is-focus-var', activeLearningFocus === 't');

    if (straightPhysics.setLearningFocus) {
      straightPhysics.setLearningFocus(activeLearningFocus);
    }
    kinematicsGraph.setLearningFocus(activeLearningFocus, expandLiveGraph);
    syncGraphLabContext(straightPhysics.state);
    if (!straightPhysics.state.running && straightPhysics.state.telemetryTime === 0) {
      kinematicsGraph.reset(straightPhysics.state, false);
    }
    updateMruLabUI(straightPhysics.state);
  }

  for (const btn of mruFocusBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      hideMruResultOverlay();
      setLearningFocus(btn.dataset.mruFocus, true);
      if (btn.closest('#welcome-step-formula')) {
        setWelcomeTab(3);
      }
    });
  }

  let lastVerdictSummary = null;

  function fmtVerdictNum(n) {
    if (!Number.isFinite(n)) return '0';
    return Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1);
  }

  function isVerdictOverlayOpen() {
    return Boolean(mruVerdictOverlayEl && !mruVerdictOverlayEl.classList.contains('hidden'));
  }

  function buildRunVerdictData(summary) {
    if (!summary) return null;
    const pursuit = summary.pursuit && summary.pursuit.enabled ? summary.pursuit : null;

    if (pursuit) {
      const d0 = Math.round(pursuit.headStartM || 200);
      const vJ = Math.round(pursuit.playerInitialSpeedMs || 20);
      const vP = Math.round(pursuit.policeSpeedMs || 40);
      const caught = Boolean(pursuit.caught && pursuit.catchPoint);
      const realCatch = caught ? pursuit.catchPoint : pursuit.theoreticalCatch;
      const formulaMath =
        realCatch && vP > vJ
          ? `Fórmula MRU: t = d₀ / (v_P − v_J) = ${d0} / (${vP} − ${vJ}) = ${fmtVerdictNum(realCatch.t)} s · d = ${vP} × ${fmtVerdictNum(realCatch.t)} = ${Math.round(realCatch.d)} m`
          : `Como tu velocidad (${vJ} m/s) ≥ Policía (${vP} m/s), la patrulla nunca logra recortar los ${d0} m de ventaja.`;

      // 1) Persecución Libre (Arcade)
      if (pursuit.variant === 'free') {
        if (caught) {
          return {
            tone: 'loss',
            badge: '🚨',
            eyebrow: 'PERSECUCIÓN LIBRE · FIN DE LA CARRERA',
            headline: '¡PERDISTE!',
            subhead: 'TE ALCANZÓ LA POLICÍA',
            predLabel: 'TU RECORRIDO',
            predVal: `${Math.round(summary.totalDistanceM)} m`,
            predNote: `⭐ ${summary.score.toLocaleString()} pts · 🔵 ${summary.ringsCollected || 0} círculos`,
            realLabel: 'PUNTO DE CAPTURA',
            realVal: `d = ${Math.round(pursuit.catchPoint.d)} m`,
            realNote: `En t = ${fmtVerdictNum(pursuit.catchPoint.t)} s · Policía a ${vP} m/s`,
            detailHtml: `La patrulla te interceptó en el metro <strong>${Math.round(pursuit.catchPoint.d)} m</strong> a los <strong>${fmtVerdictNum(pursuit.catchPoint.t)} segundos</strong>. Puedes ver las dos gráficas en el plano cartesiano o intentarlo de nuevo.`,
            mathText: `Policía (d_P = ${vP} · t) alcanzó a tu auto en d = ${Math.round(pursuit.catchPoint.d)} m (t = ${fmtVerdictNum(pursuit.catchPoint.t)} s).`,
          };
        }
        const gapFinal = Math.max(0, Math.round(pursuit.playerEndDistM - pursuit.policeEndDistM));
        return {
          tone: 'win',
          badge: '🏆',
          eyebrow: 'PERSECUCIÓN LIBRE · FIN DE LA CARRERA',
          headline: '¡ESCAPASTE!',
          subhead: 'LA POLICÍA NO TE ALCANZÓ',
          predLabel: 'TU DISTANCIA FINAL',
          predVal: `${pursuit.playerEndDistM} m`,
          predNote: `⭐ ${summary.score.toLocaleString()} pts · 🔵 ${summary.ringsCollected || 0} círculos`,
          realLabel: 'VENTAJA SOBRE POLICÍA',
          realVal: `+${gapFinal} m`,
          realNote: `Policía llegó a ${pursuit.policeEndDistM} m en ${fmtVerdictNum(summary.totalTimeS)} s`,
          detailHtml: `Mantuviste tu ventaja de <strong>${gapFinal} m</strong> frente a la patrulla durante <strong>${fmtVerdictNum(summary.totalTimeS)} s</strong>.`,
          mathText: `Jugador en ${pursuit.playerEndDistM} m vs. Policía en ${pursuit.policeEndDistM} m (t = ${fmtVerdictNum(summary.totalTimeS)} s).`,
        };
      }

      // 2) Persecución Reto — Fórmula v = d / t
      if (pursuit.velChallenge) {
        const vc = pursuit.velChallenge;
        const tReal = caught ? pursuit.catchPoint.t : null;
        const isWin = caught && Math.abs(tReal - vc.targetTimeS) <= 0.6;
        if (isWin) {
          return {
            tone: 'win',
            badge: '🏆',
            eyebrow: 'PERSECUCIÓN RETO · FÓRMULA v = d / t',
            headline: '¡GANASTE!',
            subhead: '¡ACERTASTE TU CÁLCULO DE VELOCIDAD!',
            predLabel: 'VELOCIDAD QUE CALCULASTE',
            predVal: `${vc.studentPoliceSpeedMs} m/s`,
            predNote: `Meta: alcanzar en t = ${vc.targetTimeS} s`,
            realLabel: 'LO QUE PASÓ EN LA CARRERA',
            realVal: `t = ${fmtVerdictNum(tReal)} s`,
            realNote: `Te alcanzó en d = ${Math.round(pursuit.catchPoint.d)} m`,
            detailHtml: `¡Excelente! Calculaste <strong>v_P = ${vc.studentPoliceSpeedMs} m/s</strong> y la patrulla alcanzó tu auto justo en la meta (<strong>${fmtVerdictNum(tReal)} s</strong> en <strong>${Math.round(pursuit.catchPoint.d)} m</strong>).`,
            mathText: `Cálculo exacto: v_P = ${vc.targetDistM} m / ${vc.targetTimeS} s = ${vc.requiredPoliceSpeedMs} m/s`,
          };
        }
        const reason = !caught
          ? 'La patrulla fue demasiado lenta y nunca logró alcanzarte.'
          : tReal < vc.targetTimeS - 0.6
            ? `Te alcanzó demasiado rápido (en ${fmtVerdictNum(tReal)} s en vez de ${vc.targetTimeS} s).`
            : `Te alcanzó demasiado tarde (hasta ${fmtVerdictNum(tReal)} s en vez de ${vc.targetTimeS} s).`;
        return {
          tone: 'loss',
          badge: '❌',
          eyebrow: 'PERSECUCIÓN RETO · FÓRMULA v = d / t',
          headline: '¡PERDISTE!',
          subhead: 'TE EQUIVOCASTE EN TU CÁLCULO DE VELOCIDAD',
          predLabel: 'VELOCIDAD QUE PUSISTE',
          predVal: `${vc.studentPoliceSpeedMs} m/s`,
          predNote: `Meta era atrapar en ${vc.targetTimeS} s (${vc.targetDistM} m)`,
          realLabel: 'LO QUE PASÓ EN LA CARRERA',
          realVal: caught ? `t = ${fmtVerdictNum(tReal)} s` : 'No alcanzó',
          realNote: caught ? `En d = ${Math.round(pursuit.catchPoint.d)} m` : `Necesitabas ${vc.requiredPoliceSpeedMs} m/s`,
          detailHtml: `${reason} Para lograr la meta de <strong>${vc.targetDistM} m en ${vc.targetTimeS} s</strong>, la Policía necesitaba <strong>${vc.requiredPoliceSpeedMs} m/s</strong>.`,
          mathText: `Cálculo exacto: v_P = ${vc.targetDistM} m / ${vc.targetTimeS} s = ${vc.requiredPoliceSpeedMs} m/s`,
        };
      }

      // 3) Persecución Reto — Pronóstico de Distancia (d = v·t), Tiempo (t = d/v) o "Nunca me alcanza"
      const pred = pursuit.prediction || { distM: null, timeS: null, neverCatch: false };
      const hasPred = Boolean(pred.neverCatch || pred.distM !== null || pred.timeS !== null);

      if (!hasPred) {
        return {
          tone: 'neutral',
          badge: caught ? '🚨' : '🚀',
          eyebrow: 'MODO PERSECUCIÓN · FIN DE LA CARRERA',
          headline: caught ? '¡TE ALCANZÓ LA POLICÍA!' : '¡LA POLICÍA NO TE ALCANZÓ!',
          subhead: 'NO ANOTASTE TU PRONÓSTICO ANTES DE CORRER',
          predLabel: 'TU PRONÓSTICO',
          predVal: 'Sin dato',
          predNote: 'Escríbelo en el Menú Principal',
          realLabel: 'LO QUE PASÓ EN LA CARRERA',
          realVal: realCatch ? `${Math.round(realCatch.d)} m` : 'Nunca alcanza',
          realNote: realCatch ? `Te alcanzó en t = ${fmtVerdictNum(realCatch.t)} s` : `Tu auto (${vJ} m/s) ≥ Policía (${vP} m/s)`,
          detailHtml: realCatch
            ? `La patrulla te atrapó exactamente en <strong>${Math.round(realCatch.d)} m</strong> (a los <strong>${fmtVerdictNum(realCatch.t)} s</strong>). Vuelve al Menú Principal y anota tu pronóstico para ganar.`
            : `Como vas a <strong>${vJ} m/s</strong> y la Policía a <strong>${vP} m/s</strong>, nunca pudo alcanzarte. En la próxima carrera marca "Nunca me alcanza" para ganar.`,
          mathText: formulaMath,
        };
      }

      if (pred.neverCatch) {
        const isWin = !realCatch;
        return {
          tone: isWin ? 'win' : 'loss',
          badge: isWin ? '🏆' : '❌',
          eyebrow: 'MODO PERSECUCIÓN · RESULTADO DE TU PRONÓSTICO',
          headline: isWin ? '¡GANASTE!' : '¡PERDISTE!',
          subhead: isWin ? '¡ACERTASTE TU PRONÓSTICO!' : 'NO SE CUMPLIÓ TU PRONÓSTICO',
          predLabel: 'TU PRONÓSTICO',
          predVal: 'Nunca alcanza',
          predNote: 'Dijiste que la patrulla no te atraparía',
          realLabel: 'LO QUE PASÓ EN LA CARRERA',
          realVal: realCatch ? `${Math.round(realCatch.d)} m` : 'No te alcanzó',
          realNote: realCatch ? `¡Sí te atrapó en t = ${fmtVerdictNum(realCatch.t)} s!` : `Tu auto (${vJ} m/s) ≥ Policía (${vP} m/s)`,
          detailHtml: isWin
            ? `¡Acertaste! Pronosticaste que <strong>nunca te alcanzaría</strong> y efectivamente la patrulla (${vP} m/s) no pudo recortar tu ventaja de ${d0} m.`
            : `Pronosticaste <strong>"Nunca me alcanza"</strong>, pero la Policía sí te atrapó en el metro <strong>${Math.round(realCatch.d)} m</strong> (en <strong>t = ${fmtVerdictNum(realCatch.t)} s</strong>).`,
          mathText: formulaMath,
        };
      }

      // Distance prediction (d = v·t)
      if (pred.distM !== null) {
        const predD = Math.round(pred.distM);
        if (realCatch) {
          const realD = Math.round(realCatch.d);
          const diffD = Math.abs(predD - realD);
          const isWin = diffD <= 15 || diffD / Math.max(1, realD) <= 0.06;
          return {
            tone: isWin ? 'win' : 'loss',
            badge: isWin ? '🏆' : '❌',
            eyebrow: 'MODO PERSECUCIÓN · PRONÓSTICO DE DISTANCIA (d = v·t)',
            headline: isWin ? '¡GANASTE!' : '¡PERDISTE!',
            subhead: isWin ? '¡ACERTASTE TU PRONÓSTICO!' : 'NO SE CUMPLIÓ TU PRONÓSTICO',
            predLabel: 'TU PRONÓSTICO',
            predVal: `${predD} m`,
            predNote: 'Metro donde dijiste que te alcanzaría',
            realLabel: 'LO QUE PASÓ EN LA CARRERA',
            realVal: `${realD} m`,
            realNote: `Te alcanzó en t = ${fmtVerdictNum(realCatch.t)} s`,
            detailHtml: isWin
              ? `¡Excelente cálculo! Pronosticaste <strong>${predD} m</strong> y la Policía te alcanzó ${diffD === 0 ? 'exactamente' : 'prácticamente'} en <strong>${realD} m</strong> (t = ${fmtVerdictNum(realCatch.t)} s).`
              : `Pronosticaste que la Policía te alcanzaría en el metro <strong>${predD} m</strong>, pero en realidad te alcanzó en el metro <strong>${realD} m</strong> (en t = ${fmtVerdictNum(realCatch.t)} s). Diferencia: <strong>${diffD} m</strong>.`,
            mathText: formulaMath,
          };
        }
        return {
          tone: 'loss',
          badge: '❌',
          eyebrow: 'MODO PERSECUCIÓN · PRONÓSTICO DE DISTANCIA (d = v·t)',
          headline: '¡PERDISTE!',
          subhead: 'NO SE CUMPLIÓ TU PRONÓSTICO',
          predLabel: 'TU PRONÓSTICO',
          predVal: `${predD} m`,
          predNote: 'Dijiste que te alcanzaría ahí',
          realLabel: 'LO QUE PASÓ EN LA CARRERA',
          realVal: 'Nunca alcanza',
          realNote: `Tu auto (${vJ} m/s) ≥ Policía (${vP} m/s)`,
          detailHtml: `Pronosticaste que te alcanzaría en <strong>${predD} m</strong>, pero la patrulla <strong>nunca puede alcanzarte</strong> porque tu velocidad es mayor o igual.`,
          mathText: formulaMath,
        };
      }

      // Time prediction (t = d/v)
      if (pred.timeS !== null) {
        const predT = Number(pred.timeS);
        if (realCatch) {
          const realT = realCatch.t;
          const diffT = Math.abs(predT - realT);
          const isWin = diffT <= 0.8 || diffT / Math.max(1, realT) <= 0.06;
          return {
            tone: isWin ? 'win' : 'loss',
            badge: isWin ? '🏆' : '❌',
            eyebrow: 'MODO PERSECUCIÓN · PRONÓSTICO DE TIEMPO (t = d/v)',
            headline: isWin ? '¡GANASTE!' : '¡PERDISTE!',
            subhead: isWin ? '¡ACERTASTE TU PRONÓSTICO!' : 'NO SE CUMPLIÓ TU PRONÓSTICO',
            predLabel: 'TU PRONÓSTICO',
            predVal: `${fmtVerdictNum(predT)} s`,
            predNote: 'Segundo en que dijiste que te alcanzaría',
            realLabel: 'LO QUE PASÓ EN LA CARRERA',
            realVal: `${fmtVerdictNum(realT)} s`,
            realNote: `Te alcanzó en d = ${Math.round(realCatch.d)} m`,
            detailHtml: isWin
              ? `¡Excelente cálculo! Pronosticaste <strong>${fmtVerdictNum(predT)} s</strong> y la Policía te alcanzó justo en <strong>${fmtVerdictNum(realT)} s</strong> (d = ${Math.round(realCatch.d)} m).`
              : `Pronosticaste que la Policía te alcanzaría a los <strong>${fmtVerdictNum(predT)} s</strong>, pero en realidad te alcanzó a los <strong>${fmtVerdictNum(realT)} s</strong> (en d = ${Math.round(realCatch.d)} m). Diferencia: <strong>${fmtVerdictNum(diffT)} s</strong>.`,
            mathText: formulaMath,
          };
        }
        return {
          tone: 'loss',
          badge: '❌',
          eyebrow: 'MODO PERSECUCIÓN · PRONÓSTICO DE TIEMPO (t = d/v)',
          headline: '¡PERDISTE!',
          subhead: 'NO SE CUMPLIÓ TU PRONÓSTICO',
          predLabel: 'TU PRONÓSTICO',
          predVal: `${fmtVerdictNum(predT)} s`,
          predNote: 'Dijiste que te alcanzaría ahí',
          realLabel: 'LO QUE PASÓ EN LA CARRERA',
          realVal: 'Nunca alcanza',
          realNote: `Tu auto (${vJ} m/s) ≥ Policía (${vP} m/s)`,
          detailHtml: `Pronosticaste que te alcanzaría en <strong>${fmtVerdictNum(predT)} s</strong>, pero la patrulla <strong>nunca puede alcanzarte</strong>.`,
          mathText: formulaMath,
        };
      }
    }

    // 4) Solo v = d/t active challenge verdict
    if (summary.soloVelChallenge) {
      const vc = summary.soloVelChallenge;
      const diffT = vc.actualTimeS - vc.targetTimeS;
      const isWin = vc.reachedGoal && Math.abs(diffT) <= 0.5;
      return {
        tone: isWin ? 'win' : 'loss',
        badge: isWin ? '🏆' : '❌',
        eyebrow: 'UN SOLO AUTO · RETO DE VELOCIDAD (v = d / t)',
        headline: isWin ? '¡GANASTE!' : '¡PERDISTE!',
        subhead: isWin ? '¡CÁLCULO EXACTO CON v = d / t!' : vc.reachedGoal ? 'NO LLEGASTE EN EL TIEMPO META' : 'CARRERA INCOMPLETA',
        predLabel: 'VELOCIDAD QUE PUSISTE',
        predVal: `${vc.studentSpeedMs} m/s`,
        predNote: `Meta: ${vc.distM} m en ${vc.targetTimeS} s`,
        realLabel: 'TIEMPO REAL',
        realVal: vc.reachedGoal ? `${fmtVerdictNum(vc.actualTimeS)} s` : 'Chocaste',
        realNote: `Velocidad exacta: ${vc.requiredSpeedMs} m/s`,
        detailHtml: isWin
          ? `¡Exacto! Con <strong>v = ${vc.studentSpeedMs} m/s</strong> recorriste <strong>${vc.distM} m</strong> justo en <strong>${fmtVerdictNum(vc.actualTimeS)} s</strong>.`
          : `Con <strong>${vc.studentSpeedMs} m/s</strong> ${vc.reachedGoal ? `tardaste <strong>${fmtVerdictNum(vc.actualTimeS)} s</strong> (la meta era <strong>${vc.targetTimeS} s</strong>)` : 'no lograste completar el recorrido'}. Necesitabas <strong>${vc.requiredSpeedMs} m/s</strong>.`,
        mathText: `Fórmula: v = d / t = ${vc.distM} m / ${vc.targetTimeS} s = ${vc.requiredSpeedMs} m/s`,
      };
    }

    // 5) Solo crash-out (0 lives)
    if (summary.crashed) {
      return {
        tone: 'loss',
        badge: '💥',
        eyebrow: 'AUTOPISTA MRU · FIN DE LA CARRERA',
        headline: '¡PERDISTE!',
        subhead: 'TE QUEDASTE SIN VIDAS',
        predLabel: 'DISTANCIA RECORRIDA',
        predVal: `${Math.round(summary.totalDistanceM)} m`,
        predNote: `En ${fmtVerdictNum(summary.totalTimeS)} s`,
        realLabel: 'PUNTUACIÓN',
        realVal: `${summary.score.toLocaleString()} pts`,
        realNote: `🔵 ${summary.ringsCollected || 0} círculos recolectados`,
        detailHtml: `Chocaste todas tus vidas al recorrer <strong>${Math.round(summary.totalDistanceM)} m</strong>. Puedes analizar tu gráfica o volver a intentarlo.`,
        mathText: `Velocidad promedio: v = ${summary.avgSpeedMs} m/s · Tiempo: t = ${fmtVerdictNum(summary.totalTimeS)} s`,
      };
    }

    return null;
  }

  function showVerdictOverlay(summary, verdict) {
    if (!mruVerdictOverlayEl || !verdict) return;
    lastVerdictSummary = summary;
    hidePauseOverlay();
    postRunAnalysis.hide();

    if (mruVerdictCardEl) {
      mruVerdictCardEl.classList.remove('is-win', 'is-loss', 'is-neutral');
      mruVerdictCardEl.classList.add(
        verdict.tone === 'win' ? 'is-win' : verdict.tone === 'neutral' ? 'is-neutral' : 'is-loss'
      );
    }
    if (elVerdictBadge) elVerdictBadge.textContent = verdict.badge || '🏁';
    if (elVerdictEyebrow) elVerdictEyebrow.textContent = verdict.eyebrow || '';
    if (elVerdictHeadline) elVerdictHeadline.textContent = verdict.headline || '';
    if (elVerdictSubhead) elVerdictSubhead.textContent = verdict.subhead || '';
    if (elVerdictPredLabel) elVerdictPredLabel.textContent = verdict.predLabel || 'TU PRONÓSTICO';
    if (elVerdictPredVal) elVerdictPredVal.textContent = verdict.predVal || '—';
    if (elVerdictPredNote) elVerdictPredNote.textContent = verdict.predNote || '';
    if (elVerdictRealLabel) elVerdictRealLabel.textContent = verdict.realLabel || 'LO QUE PASÓ';
    if (elVerdictRealVal) elVerdictRealVal.textContent = verdict.realVal || '—';
    if (elVerdictRealNote) elVerdictRealNote.textContent = verdict.realNote || '';
    if (elVerdictDetail) elVerdictDetail.innerHTML = verdict.detailHtml || '';
    if (elVerdictMath) {
      elVerdictMath.textContent = verdict.mathText || '';
      elVerdictMath.classList.toggle('hidden', !verdict.mathText);
    }
    if (btnMruBackVerdict) {
      btnMruBackVerdict.classList.remove('hidden');
    }

    mruVerdictOverlayEl.classList.remove('hidden');
    updateMruLabUI(straightPhysics.state);
  }

  function hideVerdictOverlay(clearSaved = false) {
    if (mruVerdictOverlayEl) {
      mruVerdictOverlayEl.classList.add('hidden');
    }
    if (clearSaved) {
      lastVerdictSummary = null;
      if (btnMruBackVerdict) btnMruBackVerdict.classList.add('hidden');
    }
  }

  function hideMruResultOverlay() {
    hideVerdictOverlay(true);
    postRunAnalysis.hide();
  }

  function showMruResultOverlay(summary) {
    if (!summary) return;
    const verdict = buildRunVerdictData(summary);
    if (verdict && mruVerdictOverlayEl) {
      if (verdict.tone === 'win' && audioSynth.playLapChime) {
        audioSynth.playLapChime();
      }
      showVerdictOverlay(summary, verdict);
      return;
    }
    if (btnMruBackVerdict) btnMruBackVerdict.classList.add('hidden');
    postRunAnalysis.show(summary, straightPhysics.state.startSectorChoice, activeLearningFocus);
  }

  if (btnVerdictGraph) {
    btnVerdictGraph.addEventListener('click', (e) => {
      e.stopPropagation();
      const saved = lastVerdictSummary;
      hideVerdictOverlay(false);
      if (saved) {
        postRunAnalysis.show(saved, straightPhysics.state.startSectorChoice, activeLearningFocus);
      }
    });
  }
  if (btnVerdictRetry) {
    btnVerdictRetry.addEventListener('click', (e) => {
      e.stopPropagation();
      hideMruResultOverlay();
      focusGameWindow();
      straightPhysics.resetRun(true);
      syncGraphLabContext(straightPhysics.state);
      kinematicsGraph.reset(straightPhysics.state, false);
      snapStraightCamera(straightPhysics.state);
      updateMruLabUI();
    });
  }
  if (btnVerdictMenu) {
    btnVerdictMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      openMenuFromHud(1);
    });
  }
  if (btnMruBackVerdict) {
    btnMruBackVerdict.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!lastVerdictSummary) return;
      const verdict = buildRunVerdictData(lastVerdictSummary);
      if (verdict) {
        showVerdictOverlay(lastVerdictSummary, verdict);
      }
    });
  }

  function syncGraphLabContext(st = straightPhysics.state) {
    kinematicsGraph.setLabContext({
      mode: 'straight',
      distanceM: st.soloBlockDistM || st.sectorLengthM || 400,
      speedMs: st.targetSpeedMs || 20,
      target: null,
      chaseMode: st.chaseMode || 'solo',
      raceModality: st.raceModality || 'solo',
      pursuitHeadStartM: st.pursuitHeadStartM || 200,
      policeSpeedMs: st.policeSpeedMs || 40,
    });
  }

  function updateMruLabUI(st = straightPhysics.state) {
    const v = st.targetSpeedMs || 20;
    const isDriving = Boolean(st.running);
    const totalD = st.totalDistanceM || 0;
    const secD = Math.min(st.sectorLengthM, st.sectorDistanceM || 0);
    const secLen = st.sectorLengthM || 400;
    const t = st.telemetryTime || 0;

    if (mruLabDockEl) {
      mruLabDockEl.classList.toggle('is-driving', isDriving);
    }
    if (elMruMissionBadge) {
      elMruMissionBadge.textContent =
        st.playMode === 'free'
          ? `LAB LIBRE · ${v} m/s`
          : `SECTOR ${st.sectorIndex} · ${v} m/s`;
    }
    if (elMruSectorBarFill) {
      elMruSectorBarFill.style.width = `${Math.round((st.progressFrac || 0) * 100)}%`;
    }
    if (elMruSectorProgText) {
      elMruSectorProgText.textContent = `${Math.round(secD)} / ${secLen} m`;
    }
    if (elMruCombo) {
      elMruCombo.classList.toggle('hidden', st.combo <= 1);
      elMruCombo.textContent = `x${st.combo}`;
    }
    const livesNow = Math.max(0, Number(st.shields ?? st.lives ?? 5));
    const livesMax = Math.max(1, Number(st.maxShields ?? st.maxLives ?? 5));
    if (elMruShields) {
      elMruShields.textContent = `♥ Vidas ${livesNow}/${livesMax}`;
      elMruShields.classList.toggle('is-low', livesNow <= 1);
    }
    if (mruLivesHudEl) {
      mruLivesHudEl.classList.remove('hidden');
      mruLivesHudEl.classList.toggle('is-low', livesNow <= 1);
      const livesKey = `${livesNow}/${livesMax}`;
      if (elMruLivesHearts && livesKey !== lastRenderedLivesKey) {
        lastRenderedLivesKey = livesKey;
        let heartsHtml = '';
        for (let i = 0; i < livesMax; i++) {
          const alive = i < livesNow;
          heartsHtml +=
            `<svg class="mru-heart${alive ? '' : ' is-lost'}" viewBox="0 0 24 24" aria-hidden="true">` +
            `<path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>` +
            `</svg>`;
        }
        elMruLivesHearts.innerHTML = heartsHtml;
      }
      if (elMruLivesCount) {
        elMruLivesCount.textContent = livesKey;
      }
      if (elMruHudRings) {
        elMruHudRings.textContent = `🔵 ${st.ringsCollected || 0}`;
      }
      if (elMruHudScore) {
        elMruHudScore.textContent = `⭐ ${Math.round(st.score || 0).toLocaleString()} pts`;
      }
      if (elMruHudCombo) {
        elMruHudCombo.classList.toggle('hidden', (st.combo || 1) <= 1);
        elMruHudCombo.textContent = `x${st.combo || 1}`;
      }
    }
    if (elMruScore) {
      elMruScore.textContent = `${Math.round(st.score).toLocaleString()} pts`;
    }

    // Live 3-variable MRU telemetry bar (crisp whole meters & clean seconds!)
    if (elMruFormulaD) {
      const isPursuitBar = st.chaseMode === 'pursuit';
      const absDist = Math.round(isPursuitBar ? (st.pursuitHeadStartM || 200) + totalD : totalD);
      elMruFormulaD.textContent = isPursuitBar
        ? `d_J = ${absDist} m`
        : `d = ${absDist} m`;
    }
    if (elMruFormulaV) {
      elMruFormulaV.textContent = `v = ${Math.round(v)} m/s`;
    }
    if (elMruFormulaT) {
      elMruFormulaT.textContent = `t = ${t.toFixed(1)} s`;
    }

    renderLiveLatexFormula(st);
    renderLiveSpeedChips(st);

    // Event Toast Banner (Sector Level-Up / Combo / Shield Recharge)
    if (mruToastEl) {
      const showToast = Boolean(st.toastText) && !st.policeArrestActive;
      mruToastEl.classList.toggle('hidden', !showToast);
      if (showToast) {
        mruToastEl.textContent = st.toastText;
        mruToastEl.classList.toggle('is-good', st.toastTone === 'good');
        mruToastEl.classList.toggle('is-bad', st.toastTone === 'bad');
        mruToastEl.classList.toggle('is-sector', st.toastTone === 'sector');
      }
    }

    // Dramatic Police Arrest Banner (visible during the 3-second 3D box-in intercept sequence)
    if (mruArrestBannerEl) {
      const showArrest = Boolean(st.policeArrestActive);
      mruArrestBannerEl.classList.toggle('hidden', !showArrest);
      if (showArrest && elMruArrestSub && st.policeCatchPoint) {
        elMruArrestSub.textContent = `Te alcanzó en t = ${st.policeCatchPoint.t.toFixed(1)} s · d = ${st.policeCatchPoint.d.toLocaleString()} m · Verificando tu resultado...`;
      }
    }

    // Keep legacy dock controls hidden so dock stays minimal
    const isFree = st.playMode === 'free';
    if (mruSectorBox) mruSectorBox.classList.add('hidden');
    if (mruDistBox) mruDistBox.classList.toggle('hidden', !isFree);
    if (mruSpeedBox) mruSpeedBox.classList.toggle('hidden', !isFree);

    if (elMruSpeedReadout) {
      elMruSpeedReadout.textContent = `${st.freeSpeedMs} m/s`;
    }
    if (elMruSpeedSlider && Number(elMruSpeedSlider.value) !== st.freeSpeedMs) {
      elMruSpeedSlider.value = String(st.freeSpeedMs);
    }
    if (btnMruRun) {
      btnMruRun.classList.toggle('is-running', isDriving);
      btnMruRun.textContent = isDriving
        ? 'Pausar'
        : st.finished || st.crashed
          ? 'Reintentar'
          : st.paused
            ? 'Reanudar'
            : 'Arrancar';
    }
    if (btnMruRunInline) {
      btnMruRunInline.textContent = isDriving ? '⏸ Pausa' : '▶ Seguir';
    }
    if (mruTopActionsEl) {
      mruTopActionsEl.classList.remove('hidden');
    }

    // Pursuit Radar HUD (top-center below Lives) — True Proportional Distance (NO ETA spoiler in Reto!)
    const modality = st.raceModality || 'solo';
    const isPursuit = st.chaseMode === 'pursuit';
    const isGuidedPursuit = modality === 'pursuit_guided';
    const isFreePursuit = modality === 'pursuit_free';
    if (mruPursuitHudEl) {
      const showPursuitHud = isPursuit;
      mruPursuitHudEl.classList.toggle('hidden', !showPursuitHud);
      if (showPursuitHud) {
        const vP = Math.round(st.policeSpeedMs || 40);
        const gapM = Math.max(0, Math.round(st.policeGapM ?? st.pursuitHeadStartM ?? 200));
        const maxRadarM = Math.max(400, gapM);
        const gapFrac = Math.max(0, Math.min(1, gapM / maxRadarM));
        const playerPct = 88;
        const policePct = Math.max(8, Math.min(playerPct - 2, playerPct - gapFrac * 78));
        if (elPursuitPoliceDot) elPursuitPoliceDot.style.left = `${policePct.toFixed(1)}%`;
        if (elPursuitPlayerDot) elPursuitPlayerDot.style.left = `${playerPct}%`;
        mruPursuitHudEl.classList.toggle('is-danger', gapM <= 35 || Boolean(isFreePursuit && st.policeTurboActive));
        mruPursuitHudEl.classList.toggle('is-escaping', v > vP && gapM > 35 && !(isFreePursuit && st.policeTurboActive));
        if (elPursuitBadge) {
          if (isFreePursuit && st.policeTurboActive) {
            elPursuitBadge.textContent = `🚨 TURBO NV.${st.policeHeatLevel || 1}`;
          } else if (isFreePursuit) {
            elPursuitBadge.textContent = `POLICÍA · NV.${st.policeHeatLevel || 1}`;
          } else {
            elPursuitBadge.textContent = 'POLICÍA';
          }
        }
        if (elPursuitGapText) {
          if (st.policeCaught) {
            elPursuitGapText.textContent = '¡ALCANZADO!';
          } else if (isGuidedPursuit) {
            if (vP <= v) {
              elPursuitGapText.textContent = `🚀 Separación: ${gapM} m · La patrulla (${vP} m/s) nunca te alcanza · Pulsa "Ver Gráfica"`;
            } else {
              elPursuitGapText.textContent =
                gapM <= 30
                  ? `🚨 ¡Policía a ${gapM} m! · Tú ${v} vs. Policía ${vP} m/s`
                  : `Separación: ${gapM} m · Tú ${v} m/s vs. Policía ${vP} m/s`;
            }
          } else if (st.policeTurboActive) {
            const turboLeft = Math.max(0.1, st.policeTurboTimer || 0).toFixed(1);
            elPursuitGapText.textContent = `🚨 ¡TURBO POLICIAL (${vP} m/s · ${turboLeft}s)! A ${gapM} m`;
          } else if (st.crashSlowdownTimer > 0) {
            elPursuitGapText.textContent = `⚠️ ¡Motor dañado! Ventaja ${gapM} m · Policía a ${vP} m/s`;
          } else if ((st.overheatTimer || 0) >= (st.overheatMaxS || 7.5) * 0.58) {
            elPursuitGapText.textContent = `🔥 ¡Motor caliente! Recoge 🔵 · Ventaja ${gapM} m (Policía ${vP} m/s)`;
          } else if (vP > v) {
            const closing = vP - v;
            elPursuitGapText.textContent =
              gapM <= 35
                ? `🚨 ¡Policía a ${gapM} m! ¡Acelera con ↑!`
                : `Ventaja ${gapM} m · Se acerca ${closing} m/s (Policía ${vP} m/s)`;
          } else if (v > vP) {
            elPursuitGapText.textContent = `Ventaja ${gapM} m · ¡Escapas +${v - vP} m/s! (Policía ${vP} m/s)`;
          } else {
            elPursuitGapText.textContent = `Ventaja ${gapM} m · Misma velocidad (${vP} m/s)`;
          }
        }
        if (btnMruAnalyze) {
          btnMruAnalyze.classList.toggle(
            'is-ready-finish',
            isGuidedPursuit && vP <= v && t >= 4.0 && !st.policeCaught
          );
        }
      }
    }

    // Sync Welcome Dialog contextual setup panels (crystal-clear, zero clutter!)
    const isSolo = !isPursuit;
    const isPursuitVel = isGuidedPursuit && activeLearningFocus === 'v';
    const isPursuitTime = isGuidedPursuit && activeLearningFocus === 't';
    const isPursuitDist = isGuidedPursuit && activeLearningFocus === 'd';

    if (wtabBtn2) {
      wtabBtn2.classList.toggle('hidden', isFreePursuit);
    }
    if (elWtabLabel3) {
      elWtabLabel3.textContent = isFreePursuit ? '¡A jugar!' : 'Datos';
    }
    if (elWelcomeConfigStepNum) {
      elWelcomeConfigStepNum.textContent = isFreePursuit ? '2' : '3';
    }
    if (elWtabVal1) {
      elWtabVal1.textContent = isFreePursuit
        ? 'Persecución Libre'
        : isGuidedPursuit
          ? 'Persecución · Reto'
          : 'Solo · 1 Auto';
    }
    if (elWtabVal2) {
      elWtabVal2.textContent =
        activeLearningFocus === 'v' ? 'v = d / t' : activeLearningFocus === 't' ? 't = d / v' : 'd = v · t';
    }
    if (elWtabVal3) {
      if (isFreePursuit) {
        elWtabVal3.textContent = 'Listo';
      } else if (isSolo && activeLearningFocus === 'd') {
        elWtabVal3.textContent = `v = ${Math.round(st.playerStartSpeedMs || 20)} m/s`;
      } else if (isSolo && activeLearningFocus === 'v') {
        elWtabVal3.textContent = `${st.soloBlockDistM || 400} m en ${st.soloVelTargetTimeS || 10} s`;
      } else if (isSolo && activeLearningFocus === 't') {
        elWtabVal3.textContent = `Bloques ${st.soloBlockDistM || 400} m`;
      } else if (isPursuitVel) {
        elWtabVal3.textContent = `Meta ${st.pursuitTargetTimeS || 10} s`;
      } else {
        elWtabVal3.textContent = `d₀=${Math.round(st.pursuitHeadStartM || 200)}m`;
      }
    }
    if (isFreePursuit && activeWelcomeTab === 2) {
      setWelcomeTab(3);
    } else if (btnWelcomeNext && activeWelcomeTab === 1) {
      btnWelcomeNext.textContent = isFreePursuit ? 'Siguiente: ¡Jugar! →' : 'Siguiente: Fórmula →';
    }
    if (elWelcomeConfigStepTitle) {
      if (isFreePursuit) {
        elWelcomeConfigStepTitle.textContent = 'Modo Libre · Listo para arrancar';
      } else if (isSolo && activeLearningFocus === 'd') {
        elWelcomeConfigStepTitle.textContent = 'Elige tu velocidad fija (v)';
      } else if (isSolo && activeLearningFocus === 'v') {
        elWelcomeConfigStepTitle.textContent = 'Reto de velocidad (v = d / t)';
      } else if (isSolo && activeLearningFocus === 't') {
        elWelcomeConfigStepTitle.textContent = 'Elige la distancia fija de cada bloque (d)';
      } else if (isPursuitVel) {
        elWelcomeConfigStepTitle.textContent = 'Calcula la velocidad de la Policía (v = d / t)';
      } else if (isPursuitTime) {
        elWelcomeConfigStepTitle.textContent = 'Calcula en qué segundo te alcanza (t = d / v)';
      } else {
        elWelcomeConfigStepTitle.textContent = 'Calcula en qué metro te alcanza (d = v · t)';
      }
    }

    if (welcomeSoloSpeedConfigEl) {
      welcomeSoloSpeedConfigEl.classList.toggle('hidden', !(isSolo && activeLearningFocus === 'd'));
    }
    if (welcomeSoloVelConfigEl) {
      welcomeSoloVelConfigEl.classList.toggle('hidden', !(isSolo && activeLearningFocus === 'v'));
    }
    if (welcomeSoloTimeConfigEl) {
      welcomeSoloTimeConfigEl.classList.toggle('hidden', !(isSolo && activeLearningFocus === 't'));
    }
    if (welcomePursuitConfigEl) {
      welcomePursuitConfigEl.classList.toggle('hidden', !isGuidedPursuit);
    }
    if (welcomeFreeReadyBoxEl) {
      welcomeFreeReadyBoxEl.classList.toggle('hidden', !isFreePursuit);
    }

    // Update Solo v=d/t dynamic time pills & prompt
    if (isSolo && activeLearningFocus === 'v') {
      renderSoloVelTimePills(st);
      const goalD = st.soloBlockDistM || 400;
      const goalT = st.soloVelTargetTimeS || 10;
      if (elSoloVelPrompt) {
        elSoloVelPrompt.textContent = `🎯 Calcula v = d / t para recorrer ${goalD} m en ${goalT} s:`;
      }
      if (soloVelSpeedInput && document.activeElement !== soloVelSpeedInput) {
        soloVelSpeedInput.value = String(st.soloVelStudentSpeedMs || 25);
      }
    }

    // Update Solo t=d/v dynamic ladder hint
    if (isSolo && activeLearningFocus === 't' && elSoloTimeLadderHint) {
      const tbl = getSoloDivisorTable(st.soloBlockDistM || 400);
      elSoloTimeLadderHint.textContent = `Bloques de ${tbl.distM} m: la velocidad sube (${tbl.speeds.join(' → ')} m/s) y el tiempo baja exacto (${tbl.times.join(' → ')} s).`;
    }

    // Update Pursuit Guided formula-specific inputs
    if (isGuidedPursuit) {
      if (wpcPoliceSpeedGroupEl) wpcPoliceSpeedGroupEl.classList.toggle('hidden', isPursuitVel);
      if (wpcPursuitTargetTimeGroupEl) wpcPursuitTargetTimeGroupEl.classList.toggle('hidden', !isPursuitVel);
      if (welcomePredictionBoxEl) welcomePredictionBoxEl.classList.remove('hidden');
      if (wpredDistWrap) wpredDistWrap.classList.toggle('hidden', !isPursuitDist);
      if (wpredTimeWrap) wpredTimeWrap.classList.toggle('hidden', !isPursuitTime);
      if (wpredPvelWrap) wpredPvelWrap.classList.toggle('hidden', !isPursuitVel);
      if (btnPredNever) btnPredNever.classList.toggle('hidden', isPursuitVel);

      // Hide 40 m/s player button in Pursuit v=d/t so clean integer speeds stay intuitive
      playerSpeedBtns.forEach((btn) => {
        if (btn.dataset.hideInPvel) {
          btn.classList.toggle('hidden', isPursuitVel);
        }
      });

      const tMeta = st.pursuitTargetTimeS || 10;
      const d0Val = Math.round(st.pursuitHeadStartM || 200);
      const vJVal = Math.round(st.playerStartSpeedMs || 20);
      const targetCaptureM = d0Val + vJVal * tMeta;
      if (elWpredPromptTitle) {
        elWpredPromptTitle.textContent = isPursuitVel
          ? `🎯 Meta: atrapar al coche en t = ${tMeta} s (estará en ${targetCaptureM} m):`
          : isPursuitTime
            ? '🎯 Pronóstico con t = d / v:'
            : '🎯 Pronóstico con d = v · t:';
      }
      if (elWpredPvelLabel) {
        elWpredPvelLabel.textContent = `¿Qué velocidad v_P = d/t necesita la Policía?`;
      }
      if (predPvelInput && isPursuitVel && document.activeElement !== predPvelInput) {
        predPvelInput.value = String(Math.round(st.policeSpeedMs || 40));
      }
    }

    if (elWfSubD) {
      elWfSubD.textContent = isGuidedPursuit
        ? 'Calcula en qué METRO te alcanza la patrulla y comprueba el cruce de las 2 rectas.'
        : 'Tú eliges una velocidad fija y ves cómo avanza la distancia segundo a segundo.';
    }
    if (elWfSubV) {
      elWfSubV.textContent = isGuidedPursuit
        ? 'Calcula con v = d/t qué velocidad necesita la Policía para atraparte justo a tiempo.'
        : 'Eliges distancia fija y tiempo objetivo; calculas qué velocidad ponerle a tu auto.';
    }
    if (elWfSubT) {
      elWfSubT.textContent = isGuidedPursuit
        ? 'Calcula en qué SEGUNDO te alcanza la patrulla comparando ambas funciones de tiempo.'
        : 'Eliges la distancia fija por bloque; tu velocidad sube y el tiempo baja exacto.';
    }
    if (elWelcomeCtrlSpeedTitle) {
      elWelcomeCtrlSpeedTitle.textContent = isFreePursuit
        ? 'Acelerar / Frenar (ACTIVO)'
        : 'Velocidad guiada por el reto';
    }
    if (elWelcomeCtrlSpeedDesc) {
      elWelcomeCtrlSpeedDesc.textContent = isFreePursuit
        ? 'Usa ↑/↓ o los botones para escapar'
        : 'Fija durante la prueba';
    }

    for (const btn of mruChaseBtns) {
      btn.classList.toggle('is-active', btn.dataset.mruChase === modality);
    }
    for (const btn of playerSpeedBtns) {
      btn.classList.toggle('is-active', Number(btn.dataset.playerSpeed) === Math.round(st.playerStartSpeedMs || 20));
    }
    for (const btn of soloDistBtns) {
      btn.classList.toggle('is-active', Number(btn.dataset.soloDist) === Math.round(st.soloBlockDistM || 400));
    }
    for (const btn of pursuitHeadStartBtns) {
      btn.classList.toggle('is-active', Number(btn.dataset.pursuitHeadstart) === Math.round(st.pursuitHeadStartM || 200));
    }
    for (const btn of pursuitPoliceSpeedBtns) {
      btn.classList.toggle('is-active', Number(btn.dataset.pursuitPspeed) === Math.round(st.policeSpeedMs || 40));
    }
    for (const btn of pursuitTargetTimeBtns) {
      btn.classList.toggle('is-active', Number(btn.dataset.pursuitTtime) === Math.round(st.pursuitTargetTimeS || 10));
    }

    for (const btn of mruPlayModeBtns) {
      btn.classList.toggle('is-active', btn.dataset.mruPlaymode === st.playMode);
    }
    for (const btn of mruSectorBtns) {
      btn.classList.toggle('is-active', Number(btn.dataset.mruSector) === st.startSectorChoice);
    }
    for (const btn of mruDistBtns) {
      btn.classList.toggle('is-active', Number(btn.dataset.mruDist) === st.freeDistanceM);
    }
    for (const btn of mruSpeedPresetBtns) {
      btn.classList.toggle('is-active', Number(btn.dataset.mruSpeed) === st.freeSpeedMs);
    }
  }

  function initStraightModeLayout() {
    document.body.classList.add('is-straight-mru');
    straightTrack.setVisible(true);
    hideMruResultOverlay();

    if (mruLabDockEl) mruLabDockEl.classList.remove('hidden');
    if (mruTopActionsEl) mruTopActionsEl.classList.remove('hidden');
    if (mruLiveFormulaCard) mruLiveFormulaCard.classList.remove('hidden');
    if (mruSteerControlsEl) mruSteerControlsEl.classList.remove('hidden');
    if (mruLivesHudEl) mruLivesHudEl.classList.remove('hidden');

    straightPhysics.resetRun(false);
    straightTrack.syncFrame(straightPhysics.state, 0, microKart.kartRoot.scale.x);
    syncGraphLabContext(straightPhysics.state);
    kinematicsGraph.reset(straightPhysics.state, false);

    setCameraMode(activeCameraMode);
    updateWelcomeWarmupUI();
    updateMruLabUI();
    wakeRenderLoop(3);
  }

  straightPhysics.onSectorComplete((trial) => {
    if (audioSynth.playLapChime) {
      audioSynth.playLapChime();
    }
    kinematicsGraph.recordTrial(trial);
    syncGraphLabContext(straightPhysics.state);
    updateMruLabUI(straightPhysics.state);
  });

  if (straightPhysics.onSpeedChange) {
    straightPhysics.onSpeedChange((newSpeed, prevSpeed, st) => {
      if (audioSynth.playCountdownBeep) {
        audioSynth.playCountdownBeep(newSpeed > prevSpeed);
      }
      lastLiveLatexKey = '';
      syncGraphLabContext(st);
      updateMruLabUI(st);
    });
  }

  function clearArcadePopups() {
    if (mruFxLayerEl) mruFxLayerEl.innerHTML = '';
  }

  function getKartPopupScreenPos(extraY = 0) {
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    // In 1st-person cockpit view, spawn cleanly in upper-center windshield so it's unmistakable
    if (activeCameraMode === 2) {
      return { x: w * 0.5, y: h * 0.42 + extraY };
    }
    try {
      _fxWorldVec.copy(microKart.kartRoot.position);
      _fxWorldVec.y += 0.015;
      _fxWorldVec.project(camera);
      if (_fxWorldVec.z >= -1 && _fxWorldVec.z <= 1) {
        const sx = (_fxWorldVec.x * 0.5 + 0.5) * w;
        const sy = (-_fxWorldVec.y * 0.5 + 0.5) * h + extraY;
        if (Number.isFinite(sx) && Number.isFinite(sy)) {
          return {
            x: Math.max(90, Math.min(w - 90, sx)),
            y: Math.max(110, Math.min(h - 90, sy)),
          };
        }
      }
    } catch (_e) {
      // Fallback below
    }
    return { x: w * 0.5, y: h * 0.58 + extraY };
  }

  function spawnArcadePopup({ label, subLabel = '', tone = 'ring', burst = true, offsetY = 0, jitterX = 18 }) {
    if (!mruFxLayerEl) return;
    const pos = getKartPopupScreenPos(offsetY);
    const dx = jitterX > 0 ? (Math.random() - 0.5) * 2 * jitterX : 0;

    const anchor = document.createElement('div');
    anchor.className = 'mru-fx-anchor';
    anchor.style.left = `${Math.round(pos.x + dx)}px`;
    anchor.style.top = `${Math.round(pos.y)}px`;

    if (burst) {
      const ringEl = document.createElement('span');
      ringEl.className = `mru-fx-burst is-${tone}`;
      anchor.appendChild(ringEl);
    }

    const popup = document.createElement('div');
    popup.className = `mru-fx-popup is-${tone}`;

    const mainEl = document.createElement('span');
    mainEl.className = 'mru-fx-main';
    mainEl.textContent = label;
    popup.appendChild(mainEl);

    if (subLabel) {
      const subEl = document.createElement('span');
      subEl.className = 'mru-fx-sub';
      subEl.textContent = subLabel;
      popup.appendChild(subEl);
    }

    anchor.appendChild(popup);
    mruFxLayerEl.appendChild(anchor);

    let removed = false;
    const cleanup = () => {
      if (removed) return;
      removed = true;
      if (anchor.parentNode) anchor.parentNode.removeChild(anchor);
    };
    popup.addEventListener('animationend', cleanup, { once: true });
    setTimeout(cleanup, 1150);
  }

  function popScoreAndRingsHud(popRings = false) {
    if (elMruHudScore) {
      elMruHudScore.classList.remove('is-pop');
      void elMruHudScore.offsetWidth;
      elMruHudScore.classList.add('is-pop');
      if (scorePopTimer) clearTimeout(scorePopTimer);
      scorePopTimer = setTimeout(() => {
        if (elMruHudScore) elMruHudScore.classList.remove('is-pop');
      }, 360);
    }
    if (popRings && elMruHudRings) {
      elMruHudRings.classList.remove('is-pop');
      void elMruHudRings.offsetWidth;
      elMruHudRings.classList.add('is-pop');
      if (ringsPopTimer) clearTimeout(ringsPopTimer);
      ringsPopTimer = setTimeout(() => {
        if (elMruHudRings) elMruHudRings.classList.remove('is-pop');
      }, 360);
    }
  }

  function pulseLivesHealHud() {
    if (!mruLivesHudEl) return;
    mruLivesHudEl.classList.remove('is-hit');
    mruLivesHudEl.classList.remove('is-heal');
    void mruLivesHudEl.offsetWidth;
    mruLivesHudEl.classList.add('is-heal');
    if (livesHealTimer) clearTimeout(livesHealTimer);
    livesHealTimer = setTimeout(() => {
      if (mruLivesHudEl) mruLivesHudEl.classList.remove('is-heal');
    }, 580);
  }

  straightPhysics.onObstacleHit((st, dropInfo) => {
    if (audioSynth.playRailImpact) {
      audioSynth.playRailImpact(0.95);
    }
    camShakeTimer = 0.22;
    camShakeIntensity = 1.0;
    spawnArcadePopup({
      label: '−1 ♥',
      subLabel:
        dropInfo && dropInfo.speedDropFrom > dropInfo.speedDropTo
          ? `💥 ${dropInfo.speedDropFrom} → ${dropInfo.speedDropTo} m/s`
          : '',
      tone: 'hit',
      burst: true,
      offsetY: -18,
      jitterX: 8,
    });
    if (mruLivesHudEl) {
      mruLivesHudEl.classList.remove('is-heal');
      mruLivesHudEl.classList.remove('is-hit');
      // Force reflow so consecutive hits replay the shake cleanly
      void mruLivesHudEl.offsetWidth;
      mruLivesHudEl.classList.add('is-hit');
      if (livesHitTimer) clearTimeout(livesHitTimer);
      livesHitTimer = setTimeout(() => {
        if (mruLivesHudEl) mruLivesHudEl.classList.remove('is-hit');
      }, 480);
    }
    updateMruLabUI();
  });

  straightPhysics.onRingCollect((st, info = {}) => {
    if (audioSynth.playCountdownBeep) {
      audioSynth.playCountdownBeep(false);
    }
    const pts = Math.round(info.points || 150 * (st?.combo || 1));
    const comboNow = info.combo || st?.combo || 1;
    spawnArcadePopup({
      label: `+${pts}`,
      subLabel: comboNow > 1 && !info.comboUp ? `BONUS x${comboNow}` : '',
      tone: 'ring',
      burst: true,
      offsetY: -22,
      jitterX: 22,
    });
    if (info.comboUp) {
      setTimeout(() => {
        spawnArcadePopup({
          label: `⚡ COMBO x${comboNow}!`,
          tone: 'combo',
          burst: true,
          offsetY: -56,
          jitterX: 6,
        });
      }, 95);
    }
    popScoreAndRingsHud(true);
    updateMruLabUI();
  });

  straightPhysics.onShieldPickup((st, info = {}) => {
    if (audioSynth.playLapChime) {
      audioSynth.playLapChime();
    }
    if (info.healed) {
      spawnArcadePopup({
        label: '+1 ♥ VIDA',
        subLabel: `${info.shields || st?.shields || 5}/${info.maxShields || 5}`,
        tone: 'life',
        burst: true,
        offsetY: -28,
        jitterX: 6,
      });
      pulseLivesHealHud();
    } else {
      const pts = Math.round(info.points || 300 * (st?.combo || 1));
      spawnArcadePopup({
        label: `+${pts}`,
        subLabel: '♥ VIDAS AL MÁXIMO',
        tone: 'life',
        burst: true,
        offsetY: -28,
        jitterX: 6,
      });
      pulseLivesHealHud();
      popScoreAndRingsHud(false);
    }
    updateMruLabUI();
  });

  if (straightPhysics.onBarrierJump) {
    straightPhysics.onBarrierJump((st, info = {}) => {
      const pts = Math.round(info.points || 150 * (st?.combo || 1));
      spawnArcadePopup({
        label: `+${pts}`,
        subLabel: '¡SALTO!',
        tone: 'jump',
        burst: true,
        offsetY: -30,
        jitterX: 12,
      });
      popScoreAndRingsHud(false);
      updateMruLabUI();
    });
  }

  straightPhysics.onJump(() => {
    if (audioSynth.playCountdownBeep) {
      audioSynth.playCountdownBeep(true);
    }
  });

  straightPhysics.onStateChange((st) => {
    syncGraphLabContext(st);
    updateMruLabUI(st);
    wakeRenderLoop(3);
  });

  if (straightPhysics.onPoliceArrestStart) {
    straightPhysics.onPoliceArrestStart((st) => {
      if (audioSynth.playArrestBrake) {
        audioSynth.playArrestBrake();
      }
      camShakeTimer = 0.28;
      camShakeIntensity = 0.85;
      updateMruLabUI(st);
      wakeRenderLoop(4);
    });
  }

  straightPhysics.onRunEnd((summary) => {
    if (summary.success && audioSynth.playLapChime) {
      audioSynth.playLapChime();
    } else if (!summary.success && !summary.pursuit?.caught && audioSynth.playRailImpact) {
      audioSynth.playRailImpact(0.85);
    }
    updateMruLabUI(straightPhysics.state);
    showMruResultOverlay(summary);
    wakeRenderLoop(3);
  });

  // Wire Touch Steering & Jump Pads (Touch + Mouse friendly)
  function bindSteerPad(btnEl, dir) {
    if (!btnEl) return;
    const press = (e) => {
      e.preventDefault();
      e.stopPropagation();
      btnEl.classList.add('is-pressed');
      straightPhysics.setTouchSteer(dir, true);
    };
    const release = (e) => {
      if (e) e.stopPropagation();
      btnEl.classList.remove('is-pressed');
      straightPhysics.setTouchSteer(dir, false);
    };
    btnEl.addEventListener('pointerdown', press);
    btnEl.addEventListener('pointerup', release);
    btnEl.addEventListener('pointercancel', release);
    btnEl.addEventListener('pointerleave', release);
  }
  bindSteerPad(btnMruSteerLeft, 'left');
  bindSteerPad(btnMruSteerRight, 'right');

  if (btnMruJump) {
    btnMruJump.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      btnMruJump.classList.add('is-pressed');
      if (!straightPhysics.state.running) {
        launchOrToggleMruRun();
      } else {
        straightPhysics.triggerJump();
      }
    });
    const clearJumpPress = () => btnMruJump.classList.remove('is-pressed');
    btnMruJump.addEventListener('pointerup', clearJumpPress);
    btnMruJump.addEventListener('pointercancel', clearJumpPress);
    btnMruJump.addEventListener('pointerleave', clearJumpPress);
  }

  for (const btn of mruPlayModeBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      hideMruResultOverlay();
      straightPhysics.setPlayMode(btn.dataset.mruPlaymode);
      syncGraphLabContext(straightPhysics.state);
      kinematicsGraph.reset(straightPhysics.state, false);
      snapStraightCamera(straightPhysics.state);
      updateMruLabUI();
    });
  }
  for (const btn of mruSectorBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      hideMruResultOverlay();
      straightPhysics.setStartSector(Number(btn.dataset.mruSector) || 1);
      syncGraphLabContext(straightPhysics.state);
      kinematicsGraph.reset(straightPhysics.state, false);
      snapStraightCamera(straightPhysics.state);
      updateMruLabUI();
    });
  }
  for (const btn of mruDistBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      hideMruResultOverlay();
      straightPhysics.setFreeDistance(Number(btn.dataset.mruDist) || 800);
      syncGraphLabContext(straightPhysics.state);
      kinematicsGraph.reset(straightPhysics.state, false);
      updateMruLabUI();
    });
  }
  for (const btn of mruSpeedPresetBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      hideMruResultOverlay();
      straightPhysics.setFreeSpeed(Number(btn.dataset.mruSpeed) || 30);
      syncGraphLabContext(straightPhysics.state);
      kinematicsGraph.reset(straightPhysics.state, false);
      updateMruLabUI();
    });
  }
  if (elMruSpeedSlider) {
    elMruSpeedSlider.addEventListener('input', () => {
      hideMruResultOverlay();
      straightPhysics.setFreeSpeed(Number(elMruSpeedSlider.value) || 30);
      syncGraphLabContext(straightPhysics.state);
      kinematicsGraph.reset(straightPhysics.state, false);
      updateMruLabUI();
    });
  }

  function focusGameWindow() {
    try {
      if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) {
        document.activeElement.blur();
      }
      window.focus();
    } catch (_e) {
      // ignore focus restrictions
    }
  }

  function isMruRunEndedOrArresting() {
    const s = straightPhysics.state;
    return Boolean(s.policeArrestActive || s.policeCaught || s.finished || s.crashed);
  }

  function launchOrToggleMruRun() {
    // NEVER restart or override once the police caught the player or the race ended!
    if (isMruRunEndedOrArresting()) return;
    hideWelcomeDialog();
    hideMruResultOverlay();
    focusGameWindow();
    if (audioSynth.setEnabled && !audioSynth.isEnabled?.()) {
      const on = audioSynth.setEnabled(true);
      updateAudioButtonUI(on);
    }
    if (straightPhysics.state.telemetryTime === 0) {
      setLearningFocus(activeLearningFocus, true);
      kinematicsGraph.reset(straightPhysics.state, false);
    }
    straightPhysics.toggleStartPause();
    updateMruLabUI();
  }

  function resetMruRunUI() {
    clearArcadePopups();
    hideMruResultOverlay();
    focusGameWindow();
    straightPhysics.resetRun(false);
    kinematicsGraph.reset(straightPhysics.state, false);
    snapStraightCamera(straightPhysics.state);
    updateMruLabUI();
  }

  if (btnMruRun) {
    btnMruRun.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isMruRunEndedOrArresting()) return;
      if (straightPhysics.state.running) {
        straightPhysics.pauseRun();
        showPauseOverlay();
        updateMruLabUI();
      } else {
        hidePauseOverlay();
        launchOrToggleMruRun();
      }
    });
  }
  if (btnMruAnalyze) {
    btnMruAnalyze.addEventListener('click', (e) => {
      e.stopPropagation();
      if (straightPhysics.state.policeArrestActive) return;
      hidePauseOverlay();
      if (!straightPhysics.finishAndAnalyzeNow()) {
        if (!isMruRunEndedOrArresting()) {
          launchOrToggleMruRun();
        }
      }
      updateMruLabUI();
    });
  }
  if (btnMruRunInline) {
    btnMruRunInline.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isMruRunEndedOrArresting()) return;
      if (straightPhysics.state.running) {
        straightPhysics.pauseRun();
        showPauseOverlay();
        updateMruLabUI();
      } else {
        hidePauseOverlay();
        launchOrToggleMruRun();
      }
    });
  }
  if (btnMruReset) {
    btnMruReset.addEventListener('click', (e) => {
      e.stopPropagation();
      resetMruRunUI();
    });
  }
  if (btnMruResetInline) {
    btnMruResetInline.addEventListener('click', (e) => {
      e.stopPropagation();
      resetMruRunUI();
    });
  }
  if (btnMruNext) {
    btnMruNext.addEventListener('click', (e) => {
      e.stopPropagation();
      hideMruResultOverlay();
      focusGameWindow();
      straightPhysics.resetRun(true);
      syncGraphLabContext(straightPhysics.state);
      kinematicsGraph.reset(straightPhysics.state, false);
      snapStraightCamera(straightPhysics.state);
      updateMruLabUI();
    });
  }
  if (btnMruRetry) {
    btnMruRetry.addEventListener('click', (e) => {
      e.stopPropagation();
      openMenuFromHud(1);
    });
  }

  // Apply initial MRU layout, learning focus & welcome tab cleanly
  initStraightModeLayout();
  setLearningFocus(activeLearningFocus, false);
  setWelcomeTab(1);

  function dismissWelcomeAndStartRace() {
    if (audioSynth.setEnabled && !audioSynth.isEnabled?.()) {
      const on = audioSynth.setEnabled(true);
      updateAudioButtonUI(on);
    }
    if (!isCircuitReady) {
      warmUpSceneOnGpu();
      isCircuitReady = true;
      updateWelcomeWarmupUI();
    }
    pendingRaceStartAfterWarmup = false;
    hidePauseOverlay();
    hideWelcomeDialog();
    hideMruResultOverlay();
    focusGameWindow();
    // Always sync the student's typed prediction / speed inputs right before starting!
    syncStudentPredictionFromInputs();
    if (
      straightPhysics.state.raceModality === 'solo' &&
      activeLearningFocus === 'v' &&
      soloVelSpeedInput &&
      straightPhysics.setSoloVelStudentSpeed
    ) {
      const sv = Number(soloVelSpeedInput.value);
      if (Number.isFinite(sv) && sv >= 5) {
        straightPhysics.setSoloVelStudentSpeed(sv);
      }
    }
    if (
      straightPhysics.state.raceModality === 'pursuit_guided' &&
      activeLearningFocus === 'v' &&
      predPvelInput &&
      straightPhysics.setPoliceSpeed
    ) {
      const pv = Number(predPvelInput.value);
      if (Number.isFinite(pv) && pv >= 5) {
        straightPhysics.setPoliceSpeed(pv);
      }
    }
    // Launch directly into the MRU run with the student's chosen live graph expanded!
    setLearningFocus(activeLearningFocus, true);
    straightPhysics.resetRun(true);
    syncGraphLabContext(straightPhysics.state);
    kinematicsGraph.reset(straightPhysics.state, false);
    snapStraightCamera(straightPhysics.state);
    updateMruLabUI();
  }

  if (btnWelcomeStart) {
    btnWelcomeStart.addEventListener('click', (e) => {
      e.stopPropagation();
      dismissWelcomeAndStartRace();
      btnWelcomeStart.blur();
    });
    btnWelcomeStart.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.key === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        dismissWelcomeAndStartRace();
        btnWelcomeStart.blur();
      }
    });
  }

  camButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      hideWelcomeDialog();
    });
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName) && !e.target.readOnly) return;
    if (e.repeat) return;
    const isWelcomeOpen = elWelcomeOverlay && !elWelcomeOverlay.classList.contains('hidden');
    const isAnalysisOpen = mruResultOverlay && !mruResultOverlay.classList.contains('hidden');
    const isPauseOpen = mruPauseOverlayEl && !mruPauseOverlayEl.classList.contains('hidden');
    const isVerdictOpen = isVerdictOverlayOpen();

    const isManualOpen = mruManualOverlayEl && !mruManualOverlayEl.classList.contains('hidden');
    const pwaModalEl = document.getElementById('pwa-ios-modal');
    const isPwaModalOpen = pwaModalEl && !pwaModalEl.classList.contains('hidden');

    if (isPwaModalOpen) {
      if (e.code === 'Escape') {
        e.preventDefault();
        pwaModalEl.classList.add('hidden');
      }
      return;
    }

    if (isManualOpen) {
      if (e.code === 'Escape') {
        e.preventDefault();
        closeManualModal();
      }
      return;
    }

    // NEVER let held driving keys or Escape/Space/Enter dismiss the Verdict or Analysis overlay!
    if (isVerdictOpen || isAnalysisOpen) {
      return;
    }
    // Once Police catches the player or the race finishes, lock driving/launch keys completely
    // so the arrest cutscene finishes and the Results + Forecast Feedback screen appears!
    if (!isWelcomeOpen && isMruRunEndedOrArresting()) {
      return;
    }
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.key === 'Enter') {
      e.preventDefault();
      if (isWelcomeOpen) {
        dismissWelcomeAndStartRace();
      } else if (!isPauseOpen) {
        launchOrToggleMruRun();
      }
    } else if (e.code === 'Space') {
      if (isWelcomeOpen) {
        e.preventDefault();
        dismissWelcomeAndStartRace();
      } else if (!straightPhysics.state.running && !isPauseOpen) {
        e.preventDefault();
        launchOrToggleMruRun();
      }
      // When running, Space is handled by StraightMruPhysics to JUMP over low red laser barriers!
    } else if (e.code === 'KeyW' || e.code === 'ArrowUp') {
      if (isWelcomeOpen) {
        dismissWelcomeAndStartRace();
      } else if (!straightPhysics.state.running && !isPauseOpen) {
        launchOrToggleMruRun();
      }
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      const zoomEl = document.getElementById('mru-graph-zoom-overlay');
      const isZoomVisible = zoomEl && !zoomEl.classList.contains('hidden');
      const resultEl = document.getElementById('mru-result-overlay');
      const isResultVisible = resultEl && !resultEl.classList.contains('hidden');
      if (isWelcomeOpen || isZoomVisible || isResultVisible) return;
      e.preventDefault();
      if (isPauseOpen) {
        hidePauseOverlay();
        if (!straightPhysics.state.running && !isMruRunEndedOrArresting()) {
          straightPhysics.startRun();
        }
        updateMruLabUI();
      } else if (straightPhysics.state.running) {
        straightPhysics.pauseRun();
        showPauseOverlay();
        updateMruLabUI();
      } else if (e.code === 'KeyP') {
        launchOrToggleMruRun();
      }
    } else if (e.code === 'KeyR' && !isWelcomeOpen && !isPauseOpen) {
      resetMruRunUI();
    }
  });

  // -------------------------------------------------------------------------
  // URL QUERY PARAMETERS (?cam=1..4/6, ?dof=..., and ?screenshot=1)
  // -------------------------------------------------------------------------
  if (urlParams.has('cam')) {
    const requestedCam = parseInt(urlParams.get('cam'), 10);
    if (requestedCam >= 1 && requestedCam <= 9) {
      setCameraMode(requestedCam === 6 ? 4 : requestedCam);
    }
  } else {
    setCameraMode(activeCameraMode);
  }
  if (urlParams.has('dof')) {
    const requestedDof = parseFloat(urlParams.get('dof'));
    if (!Number.isNaN(requestedDof)) {
      settings.dofStrength = requestedDof;
      if (sliderDof) sliderDof.value = String(requestedDof);
      if (valDof) valDof.textContent = `${requestedDof.toFixed(2)}x`;
    }
  }
  if (urlParams.has('campose')) {
    const parts = urlParams.get('campose').split(',').map((v) => parseFloat(v));
    if (parts.length >= 6 && parts.every((n) => !Number.isNaN(n))) {
      camera.position.set(parts[0], parts[1], parts[2]);
      orbitControls.target.set(parts[3], parts[4], parts[5]);
      orbitControls.update();
      camCurrentPos.copy(camera.position);
      camCurrentLookAt.copy(orbitControls.target);
    }
  }
  const requestedTimeOffset = urlParams.has('t') ? parseFloat(urlParams.get('t')) || 0.0 : 0.0;
  const appInitTimestamp = performance.now();
  let screenshotFrameCounter = 0;

  // -------------------------------------------------------------------------
  // 7. WINDOW RESIZE, BATTERY-SAVER FRAME PACING & ZERO-IDLE 3D ANIMATION LOOP
  // -------------------------------------------------------------------------
  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(w, h);
    if (typeof composer.setPixelRatio === 'function') {
      composer.setPixelRatio(pixelRatio);
    }
    composer.setSize(w, h);
    const newDrawSize = renderer.getDrawingBufferSize(new THREE.Vector2());
    fxaaPass.material.uniforms['resolution'].value.set(
      1.0 / Math.max(1, newDrawSize.x),
      1.0 / Math.max(1, newDrawSize.y)
    );
    wakeRenderLoop(2);
  });

  const blockingOverlayEls = [
    document.getElementById('welcome-dialog-overlay'),
    document.getElementById('mru-pause-overlay'),
    document.getElementById('mru-verdict-overlay'),
    document.getElementById('mru-result-overlay'),
    document.getElementById('mru-graph-zoom-overlay'),
    document.getElementById('mru-manual-overlay'),
    document.getElementById('pwa-ios-modal'),
  ].filter(Boolean);

  function isBlockingOverlayVisible() {
    for (let i = 0; i < blockingOverlayEls.length; i++) {
      if (!blockingOverlayEls[i].classList.contains('hidden')) {
        return true;
      }
    }
    return false;
  }

  function shouldKeep3DLoopRunning() {
    if (isScreenshotMode) return true;
    if (document.hidden) return false;
    if (!isCircuitReady) return true;
    if (isBlockingOverlayVisible()) return false;
    const st = straightPhysics.state;
    return Boolean(
      st.running ||
      st.policeArrestActive ||
      camShakeTimer > 0 ||
      orbitControls.enabled
    );
  }

  function wakeRenderLoop(frames = 3) {
    pendingIdleFrames = Math.max(pendingIdleFrames, frames);
    if (document.hidden && !isScreenshotMode) return;
    if (!rafId) {
      clock.getDelta(); // Discard elapsed sleep duration so kart/camera never jump on resume
      lastRenderTimestamp = 0;
      rafId = requestAnimationFrame(animate);
    }
  }

  if (typeof MutationObserver !== 'undefined' && blockingOverlayEls.length > 0) {
    const overlayObserver = new MutationObserver(() => {
      wakeRenderLoop(3);
    });
    for (const el of blockingOverlayEls) {
      overlayObserver.observe(el, { attributes: true, attributeFilter: ['class'] });
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      clock.getDelta();
      wakeRenderLoop(3);
    }
  });

  let currentFocusDistance = activeCameraMode === 7 ? 1.85 : activeCameraMode === 8 ? 0.42 : 0.12;

  // Pre-allocated vectors for zero-GC camera depth calculation
  const _dofCamDir = new THREE.Vector3();
  const _dofVec = new THREE.Vector3();
  const _dofKartPos = new THREE.Vector3();

  function computeExactViewDepth(worldPt) {
    return _dofVec.subVectors(worldPt, camera.position).dot(_dofCamDir);
  }

  function animate(now = performance.now()) {
    rafId = 0;
    if (document.hidden && !isScreenshotMode) {
      return;
    }

    const isWelcomeOpen =
      elWelcomeOverlay && !elWelcomeOverlay.classList.contains('hidden');
    const targetFpsInterval = !isCircuitReady && isWelcomeOpen
      ? 66.67 // ~15 FPS behind loading overlay while GLBs download
      : ecoModeEnabled
        ? 33.33 // 30 FPS target in Eco Mode
        : 16.67; // 60 FPS cap in Quality Mode

    if (
      !isScreenshotMode &&
      pendingIdleFrames <= 0 &&
      lastRenderTimestamp > 0 &&
      now - lastRenderTimestamp < targetFpsInterval - 1.8
    ) {
      rafId = requestAnimationFrame(animate);
      return;
    }

    lastRenderTimestamp = now;
    const dt = isScreenshotMode
      ? 1 / 60
      : Math.min(0.05, Math.max(0.0001, clock.getDelta()));
    const elapsedTime =
      (isScreenshotMode ? screenshotFrameCounter / 60 : clock.getElapsedTime()) +
      requestedTimeOffset;

    // 1. Step Straight MRU Physics Engine
    const st = straightPhysics.step(dt, elapsedTime);

    // 2. Sync 1:87 Micro-Kart Transform, Wheels & Visuals
    microKart.kartRoot.position.copy(st.position);
    microKart.kartRoot.quaternion.copy(st.quaternion);
    microKart.updateWheels(dt, st.speed, st.steerAngle);
    microKart.updateKartVisuals(dt, st);

    // 3. Update Warm Night-Time Lamp Key Lighting & Scrolling Highway
    if (
      !ecoModeEnabled ||
      isScreenshotMode ||
      pendingIdleFrames > 0 ||
      now - lastEcoAtmosTimestamp >= 65
    ) {
      lastEcoAtmosTimestamp = now;
      atmosphere.updateAtmosphere(elapsedTime, settings, renderer, bloomPass, scene, diorama);
    }
    straightTrack.syncFrame(st, elapsedTime, microKart.kartRoot.scale.x);

    // 4. Update Camera
    updateCamera(dt, elapsedTime, st);

    // 4b. Depth of Field focus tracking (disabled in Eco Mode & straight track cams)
    if (!ecoModeEnabled || isScreenshotMode) {
      camera.getWorldDirection(_dofCamDir);
      _dofKartPos.copy(st.position).addScaledVector(st.normal, 0.0030);
      const kartViewDepth = computeExactViewDepth(_dofKartPos);
      currentFocusDistance = THREE.MathUtils.clamp(
        kartViewDepth > camera.near + 0.002
          ? kartViewDepth
          : camera.position.distanceTo(_dofKartPos),
        0.003,
        2.2
      );
      bokehPass.enabled = false;
    } else {
      bokehPass.enabled = false;
    }

    // 5. Update WebAudio Synth, MRU Live Formulas & Kinematics Graph
    audioSynth.update(st);
    updateMruLabUI(st);
    if (
      !ecoModeEnabled ||
      isScreenshotMode ||
      pendingIdleFrames > 0 ||
      !st.running ||
      st.finished ||
      st.policeArrestActive ||
      now - lastEcoGraphTimestamp >= 80
    ) {
      lastEcoGraphTimestamp = now;
      kinematicsGraph.update(st);
    }

    if (isScreenshotMode) {
      if (window.__deskRacerFontsReady === undefined) {
        window.__deskRacerFontsReady = false;
        if (document.fonts && document.fonts.ready) {
          Promise
              .all([
                document.fonts.load('italic 900 48px "Orbitron"'),
                document.fonts.load('italic 900 84px "Orbitron"'),
                document.fonts.load('44px "Press Start 2P"'),
                document.fonts.load('38px "Press Start 2P"'),
                document.fonts.ready,
              ])
              .then(() => {
                window.__deskRacerFontsReady = true;
              })
              .catch(() => {
                window.__deskRacerFontsReady = true;
              });
        } else {
          window.__deskRacerFontsReady = true;
        }
      }
      const allThreeGlbsLoaded =
        loadedGlbStatus.desk &&
        loadedGlbStatus.kart &&
        loadedGlbStatus.room;
      const elapsedMs = performance.now() - appInitTimestamp;

      // In headless screenshot mode, let all 3 GLBs and web fonts finish
      // loading before running heavy WebGL renders
      if ((!allThreeGlbsLoaded && elapsedMs < 15000) ||
          (!window.__deskRacerFontsReady && elapsedMs < 3500)) {
        rafId = requestAnimationFrame(animate);
        return;
      }

      renderer.info.autoReset = false;
      renderer.info.reset();
      composer.render();
      window.__deskRacerStats = {
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
      };
      screenshotFrameCounter++;
      if (screenshotFrameCounter >= 2 || elapsedMs >= 20000) {
        document.body.id = 'screenshot-ready';
        return;
      }
      rafId = requestAnimationFrame(animate);
      return;
    }

    // 6. Render: Direct single-pass in Eco Mode, full post-processing in Quality Mode
    renderer.info.autoReset = false;
    renderer.info.reset();
    if (ecoModeEnabled) {
      renderer.render(scene, camera);
    } else {
      composer.render();
    }
    window.__deskRacerStats = {
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
    };

    if (pendingIdleFrames > 0) {
      pendingIdleFrames--;
    }
    if (pendingIdleFrames > 0 || shouldKeep3DLoopRunning()) {
      rafId = requestAnimationFrame(animate);
    }
  }

  applyEcoGraphicsSettings(ecoModeEnabled, false);
  wakeRenderLoop(4);
}

initApp().catch((err) => {
  console.error('Failed to initialize Desk Kart Racer:', err);
});
