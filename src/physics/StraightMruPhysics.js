import * as THREE from 'three';
import { STRAIGHT_TRACK_CONFIG } from '../scene/StraightMruTrackBuilder.js';

const BEST_SCORE_STORAGE_KEY = 'desk_racer_mru_best_v4';

/**
 * Formula-Aligned MRU Track Rules (Designed for 2nd & 3rd Grade Middle School / Secundaria):
 *
 * Every mode locks ONE variable as CONSTANT (🔒) and changes ONE variable in clean whole integers
 * so students immediately verify the mental math without confusing moving decimals:
 *
 * 1. learningFocus === 'd' (DISTANCIA: d = v · t · Proporción Directa)
 *    -> 🔒 CONSTANT: Velocity v stays 100% FIXED for the entire run (e.g. 20 m/s).
 *    -> CHANGES: Time t grows in whole seconds (1 s, 2 s, 3 s...) -> d = 20, 40, 60 m...
 *
 * 2. learningFocus === 'v' (VELOCIDAD: v = d / t · Proporción Inversa)
 *    -> 🔒 CONSTANT: Every stage has the EXACT SAME FIXED DISTANCE d = 200 m!
 *    -> CHANGES: Time limit drops cleanly (20 s -> 10 s -> 5 s -> 4 s -> 2 s), so
 *       velocity rises inversely in exact whole numbers: 10 -> 20 -> 40 -> 50 -> 100 m/s!
 *
 * 3. learningFocus === 't' (TIEMPO: t = d / v · Proporción Inversa)
 *    -> 🔒 CONSTANT: Every stage has the EXACT SAME FIXED DISTANCE d = 200 m!
 *    -> CHANGES: Velocity rises cleanly (10 -> 20 -> 40 -> 50 -> 100 m/s), so
 *       time drops inversely in exact whole numbers: 20 s -> 10 s -> 5 s -> 4 s -> 2 s!
 */
const SOLO_DIVISOR_TABLES = {
  200: { speeds: [10, 20, 40, 50, 100], times: [20, 10, 5, 4, 2] },
  400: { speeds: [10, 20, 25, 40, 50, 80, 100], times: [40, 20, 16, 10, 8, 5, 4] },
  600: { speeds: [15, 20, 30, 40, 50, 60, 100], times: [40, 30, 20, 15, 12, 10, 6] },
  800: { speeds: [16, 20, 25, 40, 50, 80, 100], times: [50, 40, 32, 20, 16, 10, 8] },
  1000: { speeds: [20, 25, 40, 50, 100, 125], times: [50, 40, 25, 20, 10, 8] },
  1200: { speeds: [20, 25, 30, 40, 50, 60, 100, 120], times: [60, 48, 40, 30, 24, 20, 12, 10] },
  1500: { speeds: [25, 30, 50, 60, 75, 100, 125], times: [60, 50, 30, 25, 20, 15, 12] },
  2000: { speeds: [25, 40, 50, 80, 100, 125], times: [80, 50, 40, 25, 20, 16] },
};

const DIRECT_START_SPEEDS = [10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120];

export function getSoloDivisorTable(distM = 400) {
  const num = Number(distM);
  const key = SOLO_DIVISOR_TABLES[num] ? num : 400;
  return {
    distM: key,
    speeds: SOLO_DIVISOR_TABLES[key].speeds.slice(),
    times: SOLO_DIVISOR_TABLES[key].times.slice(),
  };
}

export function getSpeedLadderForFocus(focus, raceModality = 'solo', soloBlockDistM = 400) {
  if (raceModality === 'pursuit_free') {
    return [10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120];
  }
  if (raceModality === 'solo' && (focus === 'v' || focus === 't')) {
    return getSoloDivisorTable(soloBlockDistM).speeds;
  }
  return DIRECT_START_SPEEDS.slice();
}

function getSectorSpecForFocus(
  focus,
  stageIndex,
  startSectorChoice = 1,
  overrideSpeedMs = null,
  raceModality = 'solo',
  playerStartSpeedMs = 20,
  soloBlockDistM = 400,
  soloVelTargetTimeS = 10,
  soloVelStudentSpeedMs = null
) {
  const idx = Math.max(1, Math.round(stageIndex));

  // Pursuit modes (Guided or Free) OR Solo 'd':
  // Keep velocity strictly constant (or player-controlled in pursuit_free).
  if (focus === 'd' || raceModality === 'pursuit_guided' || raceModality === 'pursuit_free') {
    const baseChoiceSpeed =
      overrideSpeedMs && overrideSpeedMs > 0
        ? Math.round(overrideSpeedMs)
        : Math.max(10, Math.min(120, Math.round(playerStartSpeedMs || 20)));
    const fixedTag =
      raceModality === 'pursuit_free'
        ? `Libre · v = ${baseChoiceSpeed} m/s`
        : `Tramo ${idx} · v = ${baseChoiceSpeed} m/s fija`;
    return {
      index: idx,
      name: fixedTag,
      speedMs: baseChoiceSpeed,
      lengthM: 200,
      stageTimeS: 200 / baseChoiceSpeed,
      fixedLabel:
        raceModality === 'pursuit_free'
          ? `Velocidad libre (${baseChoiceSpeed} m/s)`
          : `v = ${baseChoiceSpeed} m/s fija`,
      allowHighWalls: idx >= 2,
      allowDrones: idx >= 3,
      allowDoubleChicane: idx >= 2,
    };
  }

  const table = getSoloDivisorTable(soloBlockDistM);
  const blockDist = table.distM;

  // Solo 'v' (VELOCIDAD: v = d / t) — ACTIVE STUDENT CHALLENGE:
  // Student chose fixed distance `d` and target time `t`, then calculated & entered speed `v`!
  if (focus === 'v') {
    const targetT = Math.max(2, Math.round(soloVelTargetTimeS || table.times[1] || 10));
    const chosenV = Math.max(
      5,
      Math.min(250, Math.round(soloVelStudentSpeedMs || Math.round(blockDist / targetT) || 20))
    );
    return {
      index: 1,
      name: `Reto: ${blockDist} m en ${targetT} s (tu v = ${chosenV} m/s)`,
      speedMs: chosenV,
      lengthM: blockDist,
      stageTimeS: Number((blockDist / chosenV).toFixed(2)),
      fixedLabel: `d = ${blockDist} m · Meta: ${targetT} s`,
      allowHighWalls: chosenV >= 30,
      allowDrones: false,
      allowDoubleChicane: chosenV >= 25,
    };
  }

  // Solo 't' (TIEMPO: t = d / v):
  // Fixed distance `d` chosen by student; velocity rises cleanly through exact divisors of `d`!
  const offset = Math.max(0, startSectorChoice - 1);
  const speedMs =
    table.speeds[Math.min(table.speeds.length - 1, offset + (idx - 1))] ||
    table.speeds[table.speeds.length - 1];
  const stageTimeS = Math.round(blockDist / speedMs);

  return {
    index: idx,
    name: `Bloque ${idx} · ${blockDist} m a ${speedMs} m/s`,
    speedMs,
    lengthM: blockDist,
    stageTimeS,
    fixedLabel: `d = ${blockDist} m fijos por bloque`,
    allowHighWalls: idx >= 2 || speedMs >= 25,
    allowDrones: idx >= 3 || speedMs >= 45,
    allowDoubleChicane: idx >= 2 || speedMs >= 25,
  };
}

function loadBestStats() {
  try {
    const raw = localStorage.getItem(BEST_SCORE_STORAGE_KEY);
    if (!raw) return { bestScore: 0, bestDistanceM: 0, bestSector: 1 };
    const parsed = JSON.parse(raw);
    return {
      bestScore: Number(parsed.bestScore) || 0,
      bestDistanceM: Number(parsed.bestDistanceM) || 0,
      bestSector: Number(parsed.bestSector) || 1,
    };
  } catch {
    return { bestScore: 0, bestDistanceM: 0, bestSector: 1 };
  }
}

function saveBestStats(score, distM, sector) {
  const prev = loadBestStats();
  const next = {
    bestScore: Math.max(prev.bestScore, Math.round(score)),
    bestDistanceM: Math.max(prev.bestDistanceM, Math.round(distM)),
    bestSector: Math.max(prev.bestSector, Math.round(sector)),
  };
  try {
    localStorage.setItem(BEST_SCORE_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function createStraightMruPhysics() {
  const { kartAnchorX, roadTopY, laneCenters, maxLateralOffset, centerZ } = STRAIGHT_TRACK_CONFIG;
  const bestInit = loadBestStats();

  const keys = { left: false, right: false, jumpQueued: false };
  const touchSteer = { left: false, right: false };

  const state = {
    mode: 'straight',
    // Active learning formula focus: 'd' (Distancia) | 'v' (Velocidad) | 't' (Tiempo)
    learningFocus: 'd',

    // Race modality:
    //   'solo'           -> 1 car (guided formula lab: fixed v for d=v·t, 200 m fixed blocks for v=d/t & t=d/v)
    //   'pursuit_guided' -> 2 cars with fixed speeds + student catch-up prediction
    //   'pursuit_free'   -> 2 cars arcade pursuit with full live speed control (↑/↓ & buttons)
    raceModality: 'solo',
    chaseMode: 'solo', // Kept in sync ('solo' | 'pursuit') for 3D track, audio & graphs
    playerStartSpeedMs: 20,
    soloBlockDistM: 400, // Student-chosen fixed block distance for Solo v=d/t & t=d/v (200 | 400 | 600)
    soloVelTargetTimeS: 10, // Target time in Solo v=d/t active challenge
    soloVelStudentSpeedMs: 25, // Student's calculated speed in Solo v=d/t challenge
    soloVelTrials: [], // Accumulated completed trials for current soloBlockDistM
    pursuitHeadStartM: 200, // Player starts d0 ahead of Police (clean middle-school integers!)
    policeSpeedMs: 40,      // Constant Police MRU velocity
    pursuitTargetTimeS: 10, // Target capture time in Pursuit v=d/t challenge
    pursuitCaptureTargetM: 400, // d0 + v_J * t_meta
    studentPrediction: {
      distM: null,
      timeS: null,
      neverCatch: false,
    },
    policeDistM: 0,
    policeGapM: 200,        // (pursuitHeadStartM + totalDistanceM) - policeDistM
    policeLateralOffset: 0,
    policeCaught: false,
    policeCatchPoint: null, // { t, d } exact intersection when caught
    policeTraceSamples: [],
    policeArrestActive: false,
    policeArrestTimer: 0,
    policeArrestProgress: 0,
    policeArrestDuration: 1.5,
    policeArrestSide: 1,
    policeArrestBrakeSpeedMs: 0,
    // Dynamic Arcade Pursuit state (ACTIVE ONLY in 'pursuit_free' — never affects Solo or Guided!)
    policeHeatLevel: 1,
    policeBaseSpeedMs: 40,
    policeTurboActive: false,
    policeTurboTimer: 0,
    policeTurboCooldown: 8.5,
    crashSlowdownTimer: 0,
    overheatTimer: 0,
    overheatMaxS: 7.5,

    // Game mode: 'expedition' (formula-aligned progressive stages) | 'free' (custom constant v & d)
    playMode: 'expedition',
    startSectorChoice: 1,

    // Stage / Sector progression
    sectorIndex: 1,
    sectorName: 'Tramo 1 · v = 20 m/s fija',
    sectorStartM: 0,
    sectorLengthM: 200,
    nextSectorEndM: 200,
    sectorTimeS: 0,
    sectorDistanceM: 0,
    nextStageSpeedMs: 20,
    stageExpectedTimeS: 10,
    stageTimeRemainingS: 10,
    prevStageDistM: 0,
    prevStageSpeedMs: 0,
    prevStageTimeS: 0,

    // Free lab settings
    freeSpeedMs: 30,
    freeDistanceM: 800,

    // Live MRU kinematics (strictly constant velocity v inside every stage!)
    targetSpeedMs: 20,
    speedMs: 0,
    speedKmh: 0,
    speed: 0,
    totalDistanceM: 0,
    telemetryTime: 0,
    trackDistanceM: 300,
    progressFrac: 0,

    // Run lifecycle
    running: false,
    paused: false,
    finished: false,
    crashed: false,

    // Arcade survival (5 lives — collisions ONLY deduct 1 life, never velocity!)
    shields: 5,
    maxShields: 5,
    lives: 5,
    maxLives: 5,
    invulnerableTimer: 0,
    score: 0,
    combo: 1,
    maxCombo: 1,
    streakRings: 0,
    ringsCollected: 0,
    barriersJumped: 0,
    bestScore: bestInit.bestScore,
    bestDistanceM: bestInit.bestDistanceM,
    bestSector: bestInit.bestSector,

    // Compact event toast banner
    toastText: '',
    toastTone: 'info',
    toastTimer: 0,

    // 3D Kart transform & jump state (vertical jump keeps horizontal MRU v_x = const!)
    lateralOffset: 0,
    lateralVelocity: 0,
    steerInput: 0,
    hopHeight: 0,
    hopVelocity: 0,
    isAirborne: false,
    position: new THREE.Vector3(kartAnchorX, roadTopY, centerZ),
    quaternion: new THREE.Quaternion(),
    tangent: new THREE.Vector3(1, 0, 0),
    normal: new THREE.Vector3(0, 1, 0),
    right: new THREE.Vector3(0, 0, 1),
    headingYaw: 0,
    wheelSpinAngle: 0,
    steerAngle: 0,
    isDrifting: false,
    isBoosting: false,
    boostTimer: 0,
    driftSparksActive: false,
    driftSparkColor: 0x00e5ff,
    driftSparkIntensity: 0,

    // Dynamic spawned highway entities (pure racing!)
    obstacles: [],
    rings: [],
    shieldPickups: [],

    // Complete mathematical telemetry recorded for Post-Run Single-Formula Analysis
    sectorStartTimeS: 0,
    sectorHistory: [],
    traceSamples: [],

    // Compatibility properties
    lapsCompleted: 0,
    raceFinished: false,
    autopilot: false,
    gameMode: 'expedition',
  };

  let nextEntityId = 1;
  let lastSpawnedSectorEndM = 0;
  let lastTraceTimeS = -1;

  // Callbacks
  let onSectorCompleteCb = null;
  let onRunEndCb = null;
  let onObstacleHitCb = null;
  let onRingCollectCb = null;
  let onShieldPickupCb = null;
  let onBarrierJumpCb = null;
  let onJumpCb = null;
  let onSpeedChangeCb = null;
  let onStateChangeCb = null;
  let onPoliceArrestStartCb = null;

  function emitToast(text, tone = 'info', duration = 2.2) {
    state.toastText = text;
    state.toastTone = tone;
    state.toastTimer = duration;
  }

  function updateKartTransform() {
    const zPos = centerZ + state.lateralOffset;
    state.position.set(kartAnchorX, roadTopY + state.hopHeight, zPos);

    const bankRoll = THREE.MathUtils.clamp(-state.lateralVelocity * 3.0, -0.24, 0.24);
    const yawVisual = THREE.MathUtils.clamp(-state.lateralVelocity * 2.6, -0.26, 0.26);
    const pitchVisual = state.isAirborne
      ? THREE.MathUtils.clamp(state.hopVelocity * 3.2, -0.22, 0.26)
      : 0;
    state.headingYaw = yawVisual;

    const baseHeading = Math.PI * 0.5 + yawVisual;
    const euler = new THREE.Euler(pitchVisual, baseHeading, bankRoll, 'YXZ');
    state.quaternion.setFromEuler(euler);
  }

  function spawnSectorEntities(sectorSpec, startDistM, endDistM) {
    const lengthM = endDistM - startDistM;
    const speed = sectorSpec.speedMs;

    const isNearBoundary = (d) => Math.abs(d - startDistM) < 38 || Math.abs(d - endDistM) < 42;

    const waveSpacingM = Math.max(
      34,
      Math.round(speed * (1.28 - Math.min(0.32, (sectorSpec.index - 1) * 0.05)))
    );
    let cursorM = startDistM + Math.max(36, Math.round(speed * 0.85));
    let lastOpenLane = 1;

    while (cursorM < endDistM - 42) {
      if (isNearBoundary(cursorM)) {
        cursorM += 22;
        continue;
      }

      const roll = Math.random();
      const openLane = Math.floor(Math.random() * 3);

      if (sectorSpec.allowDrones && roll < 0.28) {
        const phase = Math.random() * Math.PI * 2;
        const oscSpeed = 1.9 + Math.min(1.8, (sectorSpec.index - 2) * 0.28);
        state.obstacles.push({
          id: nextEntityId++,
          type: 'drone',
          distM: cursorM,
          lane: 1,
          currentZ: 0,
          phase,
          oscSpeed,
          hit: false,
        });
        state.rings.push({
          id: nextEntityId++,
          distM: cursorM + 14,
          lane: Math.random() < 0.5 ? 0 : 2,
          collected: false,
        });
      } else if (sectorSpec.allowDoubleChicane && roll < 0.66) {
        const blockedLanes = [0, 1, 2].filter((l) => l !== openLane);
        for (const bLane of blockedLanes) {
          const obType =
            sectorSpec.allowHighWalls && Math.random() < 0.56 ? 'high_wall' : 'low_barrier';
          state.obstacles.push({
            id: nextEntityId++,
            type: obType,
            distM: cursorM,
            lane: bLane,
            currentZ: laneCenters[bLane],
            phase: 0,
            oscSpeed: 0,
            hit: false,
          });
        }
        state.rings.push({
          id: nextEntityId++,
          distM: cursorM,
          lane: openLane,
          collected: false,
        });
        if (cursorM + 16 < endDistM - 46) {
          state.rings.push({
            id: nextEntityId++,
            distM: cursorM + 16,
            lane: openLane,
            collected: false,
          });
        }
        lastOpenLane = openLane;
      } else if (roll < 0.82) {
        const jumpLanes =
          sectorSpec.index >= 2 ? [0, 1, 2] : [Math.floor(Math.random() * 3), lastOpenLane];
        const uniqueLanes = Array.from(new Set(jumpLanes));
        for (const jLane of uniqueLanes) {
          state.obstacles.push({
            id: nextEntityId++,
            type: 'low_barrier',
            distM: cursorM,
            lane: jLane,
            currentZ: laneCenters[jLane],
            phase: 0,
            oscSpeed: 0,
            hit: false,
          });
        }
        state.rings.push({
          id: nextEntityId++,
          distM: cursorM + 14,
          lane: openLane,
          collected: false,
        });
        lastOpenLane = openLane;
      } else {
        const bLane = Math.random() < 0.55 ? lastOpenLane : Math.floor(Math.random() * 3);
        const obType =
          sectorSpec.allowHighWalls && Math.random() < 0.45 ? 'high_wall' : 'low_barrier';
        state.obstacles.push({
          id: nextEntityId++,
          type: obType,
          distM: cursorM,
          lane: bLane,
          currentZ: laneCenters[bLane],
          phase: 0,
          oscSpeed: 0,
          hit: false,
        });
        const rewardLane = (bLane + (Math.random() < 0.5 ? 1 : 2)) % 3;
        state.rings.push({
          id: nextEntityId++,
          distM: cursorM + 10,
          lane: rewardLane,
          collected: false,
        });
        lastOpenLane = rewardLane;
      }

      cursorM += waveSpacingM;
    }

    // Rare extra-life pickup: only spawn once every 5 sectors (~1,000 m) so lives feel earned!
    if (sectorSpec.index > 1 && sectorSpec.index % 5 === 0) {
      const shieldDist = Math.round((startDistM + lengthM * 0.68) / 10) * 10;
      if (!isNearBoundary(shieldDist)) {
        state.shieldPickups.push({
          id: nextEntityId++,
          distM: shieldDist,
          lane: Math.floor(Math.random() * 3),
          collected: false,
        });
      }
    }
  }

  function prunePassedEntities() {
    const cutoffM = state.totalDistanceM - 95;
    if (state.obstacles.length > 48) {
      state.obstacles = state.obstacles.filter((o) => o.distM > cutoffM);
    }
    if (state.rings.length > 56) {
      state.rings = state.rings.filter((r) => r.distM > cutoffM && !r.collected);
    }
    if (state.shieldPickups.length > 10) {
      state.shieldPickups = state.shieldPickups.filter((s) => s.distM > cutoffM && !s.collected);
    }
  }

  function canChangeSpeedLive() {
    return state.raceModality === 'pursuit_free';
  }

  function configureSector(stageIndex, startDistM, preserveSpeedMs = null) {
    const keepSpeed =
      state.learningFocus === 'd' || state.raceModality === 'pursuit_guided' || state.raceModality === 'pursuit_free';
    const spec =
      state.playMode === 'free'
        ? {
            index: 1,
            name: `Modo Libre · ${state.freeSpeedMs} m/s`,
            speedMs: state.freeSpeedMs,
            lengthM: state.freeDistanceM,
            allowHighWalls: state.freeSpeedMs >= 25,
            allowDrones: state.freeSpeedMs >= 35,
            allowDoubleChicane: state.freeSpeedMs >= 25,
          }
        : getSectorSpecForFocus(
            state.learningFocus,
            stageIndex,
            state.startSectorChoice,
            keepSpeed ? preserveSpeedMs : null,
            state.raceModality,
            state.playerStartSpeedMs,
            state.soloBlockDistM,
            state.soloVelTargetTimeS,
            state.soloVelStudentSpeedMs
          );

    state.sectorIndex = spec.index;
    state.sectorName = spec.name;
    state.sectorStartM = startDistM;
    state.sectorStartTimeS = state.telemetryTime;
    state.sectorLengthM = spec.lengthM;
    state.nextSectorEndM = startDistM + spec.lengthM;
    state.sectorTimeS = 0;
    state.sectorDistanceM = 0;
    state.targetSpeedMs = spec.speedMs;
    state.stageExpectedTimeS =
      state.raceModality === 'solo' && state.learningFocus === 'v'
        ? state.soloVelTargetTimeS
        : Number((spec.lengthM / Math.max(1, spec.speedMs)).toFixed(2));
    state.stageTimeRemainingS = state.stageExpectedTimeS;
    state.trackDistanceM = spec.lengthM;
    state.pursuitCaptureTargetM = Math.round(
      (state.pursuitHeadStartM || 200) +
        (state.playerStartSpeedMs || 20) * (state.pursuitTargetTimeS || 10)
    );

    if (lastSpawnedSectorEndM < state.nextSectorEndM) {
      spawnSectorEntities(spec, startDistM, state.nextSectorEndM);
      lastSpawnedSectorEndM = state.nextSectorEndM;
    }

    if (state.playMode === 'expedition') {
      const nextSpec = getSectorSpecForFocus(
        state.learningFocus,
        stageIndex + 1,
        state.startSectorChoice,
        keepSpeed ? spec.speedMs : null,
        state.raceModality,
        state.playerStartSpeedMs,
        state.soloBlockDistM,
        state.soloVelTargetTimeS,
        state.soloVelStudentSpeedMs
      );
      state.nextStageSpeedMs = nextSpec.speedMs;
      const nextStart = state.nextSectorEndM;
      const nextEnd = nextStart + nextSpec.lengthM;
      if (lastSpawnedSectorEndM < nextEnd) {
        spawnSectorEntities(nextSpec, nextStart, nextEnd);
        lastSpawnedSectorEndM = nextEnd;
      }
    } else {
      state.nextStageSpeedMs = spec.speedMs;
    }
  }

  function recordCurrentSectorSegment(completedFlag) {
    const segDist = Math.max(0, state.totalDistanceM - state.sectorStartM);
    const segDur = Math.max(0, state.telemetryTime - state.sectorStartTimeS);
    if (segDist <= 0.1 && segDur <= 0.05) return;
    state.sectorHistory.push({
      sectorIndex: state.sectorIndex,
      sectorName: state.sectorName,
      speedMs: state.targetSpeedMs,
      startTimeS: state.sectorStartTimeS,
      endTimeS: state.telemetryTime,
      durationS: segDur,
      startDistM: state.sectorStartM,
      endDistM: state.totalDistanceM,
      segmentDistM: segDist,
      completed: Boolean(completedFlag),
    });
  }

  function buildRunSummary(crashedFlag, successFlag) {
    const lastRecorded = state.sectorHistory[state.sectorHistory.length - 1];
    if (!lastRecorded || Math.abs(lastRecorded.endDistM - state.totalDistanceM) > 0.5) {
      recordCurrentSectorSegment(!crashedFlag && successFlag);
    }
    const isPursuit = state.chaseMode === 'pursuit';
    const headStartM = isPursuit ? state.pursuitHeadStartM : 0;
    state.traceSamples.push({
      t: state.telemetryTime,
      d: state.totalDistanceM,
      v: state.targetSpeedMs,
      sectorIndex: state.sectorIndex,
    });
    if (isPursuit) {
      state.policeTraceSamples.push({
        t: state.telemetryTime,
        d: state.policeDistM,
        v: state.policeSpeedMs,
      });
    }
    const peakSpeedMs = state.sectorHistory.reduce(
      (acc, s) => Math.max(acc, s.speedMs),
      state.targetSpeedMs
    );
    const theoreticalCatch =
      isPursuit && state.policeSpeedMs > state.playerStartSpeedMs
        ? {
            t: Number((headStartM / (state.policeSpeedMs - state.playerStartSpeedMs)).toFixed(2)),
            d: Math.round(state.policeSpeedMs * (headStartM / (state.policeSpeedMs - state.playerStartSpeedMs))),
          }
        : null;

    const targetCaptureDistM = Math.round(
      headStartM + state.playerStartSpeedMs * Math.max(1, state.pursuitTargetTimeS || 10)
    );
    const reqPoliceSpeedMs = Math.round(
      targetCaptureDistM / Math.max(1, state.pursuitTargetTimeS || 10)
    );
    const soloDist = state.soloBlockDistM || 400;
    const soloReqV = Math.round(soloDist / Math.max(1, state.soloVelTargetTimeS || 10));

    return {
      learningFocus: state.learningFocus,
      raceModality: state.raceModality,
      chaseMode: state.chaseMode,
      soloBlockDistM: soloDist,
      soloVelChallenge:
        state.raceModality === 'solo' && state.learningFocus === 'v'
          ? {
              distM: soloDist,
              targetTimeS: state.soloVelTargetTimeS,
              requiredSpeedMs: soloReqV,
              studentSpeedMs: Math.round(state.targetSpeedMs),
              actualTimeS: Number(state.telemetryTime.toFixed(2)),
              reachedGoal: !crashedFlag && state.totalDistanceM >= soloDist - 1,
              trials: state.soloVelTrials.map((tr) => ({ ...tr })),
            }
          : null,
      crashed: Boolean(crashedFlag),
      success: Boolean(successFlag),
      score: Math.round(state.score),
      totalDistanceM: Math.round(state.totalDistanceM),
      totalTimeS: Number(state.telemetryTime.toFixed(2)),
      avgSpeedMs:
        state.telemetryTime > 0.05
          ? Number((state.totalDistanceM / state.telemetryTime).toFixed(1))
          : state.targetSpeedMs,
      peakSpeedMs,
      sectorReached: state.sectorIndex,
      maxCombo: state.maxCombo,
      ringsCollected: state.ringsCollected,
      barriersJumped: state.barriersJumped,
      bestScore: state.bestScore,
      bestDistanceM: state.bestDistanceM,
      playMode: state.playMode,
      sectors: state.sectorHistory.map((s) => ({ ...s })),
      traceSamples: state.traceSamples.map((p) => ({ ...p })),
      pursuit: {
        enabled: isPursuit,
        variant: state.raceModality === 'pursuit_free' ? 'free' : 'guided',
        headStartM,
        playerInitialSpeedMs: state.playerStartSpeedMs,
        policeSpeedMs: state.policeSpeedMs,
        caught: Boolean(state.policeCaught),
        catchPoint: state.policeCatchPoint ? { ...state.policeCatchPoint } : null,
        theoreticalCatch,
        velChallenge:
          state.raceModality === 'pursuit_guided' && state.learningFocus === 'v'
            ? {
                targetTimeS: state.pursuitTargetTimeS,
                targetDistM: targetCaptureDistM,
                requiredPoliceSpeedMs: reqPoliceSpeedMs,
                studentPoliceSpeedMs: state.policeSpeedMs,
              }
            : null,
        prediction: {
          distM: state.studentPrediction.distM,
          timeS: state.studentPrediction.timeS,
          neverCatch: Boolean(state.studentPrediction.neverCatch),
        },
        playerStartDistM: headStartM,
        playerEndDistM: Math.round(headStartM + state.totalDistanceM),
        policeEndDistM: Math.round(state.policeDistM),
        policeTraceSamples: state.policeTraceSamples.map((p) => ({ ...p })),
      },
    };
  }

  function finishAndAnalyzeNow() {
    if (state.totalDistanceM < 5 && state.telemetryTime < 0.3) return false;
    state.running = false;
    state.paused = false;
    state.finished = true;
    state.speedMs = 0;
    state.speedKmh = 0;
    state.speed = 0;
    const best = saveBestStats(state.score, state.totalDistanceM, state.sectorIndex);
    state.bestScore = best.bestScore;
    state.bestDistanceM = best.bestDistanceM;
    state.bestSector = best.bestSector;
    if (onRunEndCb) {
      onRunEndCb(buildRunSummary(false, true));
    }
    return true;
  }

  function resetRun(autoStart = false) {
    state.obstacles = [];
    state.rings = [];
    state.shieldPickups = [];
    state.sectorHistory = [];
    state.traceSamples = [];
    lastSpawnedSectorEndM = 0;
    lastTraceTimeS = -1;

    state.totalDistanceM = 0;
    state.telemetryTime = 0;
    state.sectorStartTimeS = 0;
    state.prevStageDistM = 0;
    state.prevStageSpeedMs = 0;
    state.prevStageTimeS = 0;
    state.progressFrac = 0;
    state.speedMs = 0;
    state.speedKmh = 0;
    state.speed = 0;
    state.shields = state.maxShields;
    state.lives = state.maxLives;
    state.invulnerableTimer = 0;
    state.score = 0;
    state.combo = 1;
    state.maxCombo = 1;
    state.streakRings = 0;
    state.ringsCollected = 0;
    state.barriersJumped = 0;
    state.toastText = '';
    state.toastTimer = 0;
    state.lateralOffset = 0;
    state.lateralVelocity = 0;
    state.hopHeight = 0;
    state.hopVelocity = 0;
    state.isAirborne = false;
    state.boostTimer = 0;
    state.isBoosting = false;
    state.driftSparksActive = false;
    state.finished = false;
    state.crashed = false;
    state.paused = false;
    state.running = Boolean(autoStart);

    // Reset Police Interceptor pursuit telemetry
    state.policeDistM = 0;
    state.policeGapM = state.chaseMode === 'pursuit' ? state.pursuitHeadStartM : 0;
    state.policeLateralOffset = 0;
    state.policeCaught = false;
    state.policeCatchPoint = null;
    state.policeTraceSamples = [];
    state.policeArrestActive = false;
    state.policeArrestTimer = 0;
    state.policeArrestProgress = 0;
    state.policeArrestSide = 1;
    state.policeArrestBrakeSpeedMs = 0;

    // Reset Persecución Libre arcade pressure mechanics cleanly
    state.policeHeatLevel = 1;
    state.policeBaseSpeedMs = state.raceModality === 'pursuit_free' ? 40 : state.policeSpeedMs;
    if (state.raceModality === 'pursuit_free') {
      state.policeSpeedMs = 40;
    }
    state.policeTurboActive = false;
    state.policeTurboTimer = 0;
    state.policeTurboCooldown = 8.5;
    state.crashSlowdownTimer = 0;
    state.overheatTimer = 0;

    // Always start at Stage 1 of the chosen learning focus!
    configureSector(1, 0);
    state.traceSamples.push({
      t: 0,
      d: 0,
      v: state.targetSpeedMs,
      sectorIndex: state.sectorIndex,
    });
    if (state.chaseMode === 'pursuit') {
      state.policeTraceSamples.push({
        t: 0,
        d: 0,
        v: state.policeSpeedMs,
      });
    }
    lastTraceTimeS = 0;

    if (state.running) {
      state.speedMs = state.targetSpeedMs;
      state.speedKmh = state.targetSpeedMs * 3.6;
      state.speed = state.targetSpeedMs / 102.35;
      const intro =
        state.raceModality === 'pursuit_free'
          ? `🚓 ¡PERSECUCIÓN LIBRE! Usa ↑/↓ para acelerar o frenar y escapar`
          : state.raceModality === 'pursuit_guided' && state.learningFocus === 'v'
            ? `🚓 RETO v = d/t · Meta: atrapar en ${state.pursuitTargetTimeS} s · Tu patrulla va a ${state.policeSpeedMs} m/s`
            : state.chaseMode === 'pursuit'
              ? `🚓 PERSECUCIÓN · Ventaja ${state.pursuitHeadStartM} m · Tú ${state.targetSpeedMs} m/s vs. Policía ${state.policeSpeedMs} m/s`
              : state.learningFocus === 'd'
                ? `Distancia d = v·t · Velocidad fija en ${state.targetSpeedMs} m/s`
                : state.learningFocus === 'v'
                  ? `Reto v = d/t · Meta: ${state.soloBlockDistM} m en ${state.soloVelTargetTimeS} s · Tu velocidad: ${state.targetSpeedMs} m/s`
                  : `Tiempo t = d/v · Bloque 1: ${state.soloBlockDistM} m a ${state.targetSpeedMs} m/s`;
      emitToast(intro, 'sector', 2.8);
    }

    updateKartTransform();
    if (onStateChangeCb) onStateChangeCb(state);
  }

  function triggerJump() {
    if (!state.running || state.isAirborne) return;
    state.isAirborne = true;
    state.hopVelocity = 0.072;
    if (onJumpCb) onJumpCb();
  }

  function startRun() {
    if (state.policeArrestActive) return;
    if (state.finished || state.crashed) {
      resetRun(true);
      return;
    }
    state.running = true;
    state.paused = false;
    state.speedMs = state.targetSpeedMs;
    state.speedKmh = state.targetSpeedMs * 3.6;
    state.speed = state.targetSpeedMs / 102.35;
    if (state.totalDistanceM < 1) {
      emitToast(`${state.sectorName}`, 'sector', 2.2);
    }
    if (onStateChangeCb) onStateChangeCb(state);
  }

  function pauseRun() {
    if (!state.running) return;
    state.running = false;
    state.paused = true;
    state.speedMs = 0;
    state.speedKmh = 0;
    state.speed = 0;
    if (onStateChangeCb) onStateChangeCb(state);
  }

  function toggleStartPause() {
    if (state.policeArrestActive) return;
    if (state.running) pauseRun();
    else startRun();
  }

  function setLearningFocus(focus) {
    const next = focus === 'v' || focus === 't' ? focus : 'd';
    if (state.learningFocus !== next) {
      state.learningFocus = next;
      resetRun(false);
    }
  }

  function setRaceModality(modality) {
    const next =
      modality === 'pursuit_guided' || modality === 'pursuit_free'
        ? modality
        : modality === 'pursuit'
          ? 'pursuit_guided'
          : 'solo';
    const nextChase = next === 'solo' ? 'solo' : 'pursuit';
    if (state.raceModality !== next || state.chaseMode !== nextChase) {
      state.raceModality = next;
      state.chaseMode = nextChase;
      // In Persecución Libre, immediately configure clean playable defaults (zero setup friction!)
      if (next === 'pursuit_free') {
        state.learningFocus = 'd';
        state.playerStartSpeedMs = 25;
        state.pursuitHeadStartM = 200;
        state.policeSpeedMs = 40;
      }
      resetRun(false);
    }
  }

  function setChaseMode(mode) {
    if (mode === 'pursuit_guided' || mode === 'pursuit_free' || mode === 'solo') {
      setRaceModality(mode);
    } else {
      setRaceModality(mode === 'pursuit' ? 'pursuit_guided' : 'solo');
    }
  }

  function setPlayerStartSpeed(vMs) {
    const clamped = Math.max(10, Math.min(120, Math.round(Number(vMs) || 20)));
    if (state.playerStartSpeedMs !== clamped) {
      state.playerStartSpeedMs = clamped;
      resetRun(false);
    }
  }

  function setSoloBlockDist(distM) {
    const num = Number(distM);
    const clean = SOLO_DIVISOR_TABLES[num] ? num : 400;
    if (state.soloBlockDistM !== clean) {
      state.soloBlockDistM = clean;
      state.soloVelTrials = [];
      const table = getSoloDivisorTable(clean);
      if (!table.times.includes(state.soloVelTargetTimeS)) {
        const midIdx = Math.min(table.times.length - 1, Math.floor(table.times.length / 2));
        state.soloVelTargetTimeS = table.times[midIdx] || table.times[0] || 20;
      }
      resetRun(false);
    }
  }

  function setSoloVelTargetTime(timeS) {
    const clean = Math.max(2, Math.min(120, Math.round(Number(timeS) || 10)));
    if (state.soloVelTargetTimeS !== clean) {
      state.soloVelTargetTimeS = clean;
      resetRun(false);
    }
  }

  function setSoloVelStudentSpeed(vMs) {
    const num = Number(vMs);
    const clean = Number.isFinite(num) && num >= 5 ? Math.max(5, Math.min(250, Math.round(num))) : 20;
    if (state.soloVelStudentSpeedMs !== clean) {
      state.soloVelStudentSpeedMs = clean;
      resetRun(false);
    }
  }

  function setPursuitTargetTime(timeS) {
    const num = Math.round(Number(timeS) || 10);
    const clean = [5, 10, 20, 25, 50].includes(num) ? num : Math.max(2, Math.min(100, num));
    if (state.pursuitTargetTimeS !== clean) {
      state.pursuitTargetTimeS = clean;
      resetRun(false);
    }
  }

  function setStudentPrediction(pred = {}) {
    const distRaw = pred.distM;
    const timeRaw = pred.timeS;
    const distNum = distRaw === '' || distRaw === null || distRaw === undefined ? null : Number(distRaw);
    const timeNum = timeRaw === '' || timeRaw === null || timeRaw === undefined ? null : Number(timeRaw);
    state.studentPrediction = {
      distM: Number.isFinite(distNum) && distNum > 0 ? Math.round(distNum) : null,
      timeS: Number.isFinite(timeNum) && timeNum > 0 ? Number(timeNum.toFixed(1)) : null,
      neverCatch: Boolean(pred.neverCatch),
    };
    if (onStateChangeCb) onStateChangeCb(state);
  }

  function setPursuitHeadStart(meters) {
    const clamped = Math.max(50, Math.min(1500, Math.round(Number(meters) || 200)));
    if (state.pursuitHeadStartM !== clamped) {
      state.pursuitHeadStartM = clamped;
      resetRun(false);
    }
  }

  function setPoliceSpeed(vMs) {
    const clamped = Math.max(5, Math.min(260, Math.round(Number(vMs) || 40)));
    if (state.policeSpeedMs !== clamped) {
      state.policeSpeedMs = clamped;
      resetRun(false);
    }
  }

  function setPlayMode(mode) {
    state.playMode = mode === 'free' ? 'free' : 'expedition';
    state.gameMode = state.playMode;
    resetRun(false);
  }

  function setStartSector(sectorNum) {
    state.startSectorChoice = Math.max(1, Math.min(6, Math.round(sectorNum)));
    state.playMode = 'expedition';
    state.gameMode = 'expedition';
    resetRun(false);
  }

  function setFreeSpeed(vMs) {
    state.freeSpeedMs = Math.max(10, Math.min(100, Math.round(vMs)));
    if (state.playMode === 'free') {
      resetRun(false);
    }
  }

  function setFreeDistance(dM) {
    state.freeDistanceM = Math.max(400, Math.min(2000, Math.round(dM)));
    if (state.playMode === 'free') {
      resetRun(false);
    }
  }

  /**
   * Lets the student/teacher accelerate or decelerate LIVE at any moment during the race
   * (by clicking a speed button or pressing ↑/↓ or W/S) while preserving pure piecewise MRU!
   * Each speed change cleanly closes the previous constant-velocity segment and starts a new
   * colored segment so the slope change (in d=v·t) or new inverse point (in v=200/t, t=200/v)
   * appears immediately on both the live graph and the final Projector graph!
   */
  function setLiveSpeed(newSpeedMs, opts = {}) {
    const bypassSlowdownLock = Boolean(opts && opts.bypassSlowdownLock);
    const silentToast = Boolean(opts && opts.silentToast);
    const ladder = getSpeedLadderForFocus(state.learningFocus, state.raceModality, state.soloBlockDistM);
    const maxV = state.raceModality === 'pursuit_free' ? 120 : 100;
    const clamped = Math.max(10, Math.min(maxV, Math.round(Number(newSpeedMs) || 20)));
    const prevSpeed = Math.round(state.targetSpeedMs || 20);
    if (clamped === prevSpeed) return false;

    const blockDist = state.soloBlockDistM || 400;
    const ladderIdx = ladder.indexOf(clamped);

    // If not yet running (start of run), update initial speed cleanly
    if (!state.running && state.telemetryTime < 0.05) {
      state.playerStartSpeedMs = clamped;
      if (state.playMode === 'free') {
        state.freeSpeedMs = clamped;
      } else if (ladderIdx >= 0) {
        state.startSectorChoice = ladderIdx + 1;
      }
      state.targetSpeedMs = clamped;
      state.stageExpectedTimeS = Number((state.sectorLengthM / Math.max(1, clamped)).toFixed(2));
      state.stageTimeRemainingS = state.stageExpectedTimeS;
      state.sectorName =
        state.learningFocus === 'd' || state.chaseMode === 'pursuit'
          ? `Tramo 1 · v = ${clamped} m/s`
          : state.learningFocus === 'v'
            ? `Reto: ${blockDist} m en ${state.soloVelTargetTimeS} s`
            : `Bloque 1 · ${blockDist} m a ${clamped} m/s`;
      if (state.traceSamples.length > 0) {
        state.traceSamples[0].v = clamped;
      }
      if (onSpeedChangeCb) onSpeedChangeCb(clamped, prevSpeed, state);
      if (onStateChangeCb) onStateChangeCb(state);
      return true;
    }

    // Strict didactic rule: live mid-run speed changes are ONLY enabled in Persecución Libre!
    if (!canChangeSpeedLive()) {
      return false;
    }

    // Right after a collision or engine overheat in Persecución Libre, briefly block accelerating
    // so the speed drop genuinely gives the Police cruiser an opening to close in!
    if (
      !bypassSlowdownLock &&
      state.raceModality === 'pursuit_free' &&
      state.crashSlowdownTimer > 0 &&
      clamped > prevSpeed
    ) {
      emitToast(`⚠️ ¡Motor dañado! Recuperándose (${state.crashSlowdownTimer.toFixed(1)} s)`, 'bad', 1.1);
      return false;
    }

    // LIVE MID-RUN SPEED SHIFT: Close previous constant-velocity MRU segment cleanly!
    const segDur = state.telemetryTime - state.sectorStartTimeS;
    if (segDur >= 0.15) {
      recordCurrentSectorSegment(true);
    }

    // Push exact vertex before and after speed change for crisp piecewise slope on d(t)
    state.traceSamples.push({
      t: state.telemetryTime,
      d: state.totalDistanceM,
      v: prevSpeed,
      sectorIndex: state.sectorIndex,
    });

    const prevTimeInt = Math.round(state.sectorLengthM / Math.max(1, prevSpeed));
    state.prevStageDistM = state.sectorLengthM;
    state.prevStageSpeedMs = prevSpeed;
    state.prevStageTimeS = prevTimeInt;

    state.sectorIndex += 1;
    state.sectorStartM = state.totalDistanceM;
    state.sectorStartTimeS = state.telemetryTime;
    state.sectorTimeS = 0;
    state.sectorDistanceM = 0;
    state.sectorLengthM = 200;
    state.nextSectorEndM = state.totalDistanceM + 200;
    state.targetSpeedMs = clamped;
    state.stageExpectedTimeS = Math.round(200 / Math.max(1, clamped));
    state.trackDistanceM = 200;
    if (state.playMode === 'free') {
      state.freeSpeedMs = clamped;
    }
    const nextIdxInLadder = ladderIdx >= 0 ? Math.min(ladder.length - 1, ladderIdx + 1) : ladder.length - 1;
    state.nextStageSpeedMs = state.learningFocus === 'd' ? clamped : ladder[nextIdxInLadder];

    state.sectorName = `Libre · v = ${clamped} m/s`;

    if (state.running) {
      state.speedMs = clamped;
      state.speedKmh = clamped * 3.6;
      state.speed = clamped / 102.35;
    }

    state.traceSamples.push({
      t: state.telemetryTime,
      d: state.totalDistanceM,
      v: clamped,
      sectorIndex: state.sectorIndex,
    });

    // Clear immediate obstacles right in front of the kart so speeding up never feels unfair,
    // and spawn fresh obstacles ahead tuned to the new speed!
    const safeClearUntilM = state.totalDistanceM + Math.max(30, clamped * 0.55);
    state.obstacles = state.obstacles.filter((o) => o.distM < state.totalDistanceM - 5 || o.distM > safeClearUntilM);
    if (lastSpawnedSectorEndM < state.nextSectorEndM + 200) {
      const dynSpec = {
        index: state.sectorIndex,
        speedMs: clamped,
        allowHighWalls: clamped >= 25,
        allowDrones: clamped >= 40,
        allowDoubleChicane: clamped >= 25,
      };
      const spawnFrom = Math.max(safeClearUntilM, lastSpawnedSectorEndM);
      const spawnTo = state.nextSectorEndM + 200;
      if (spawnTo - spawnFrom > 45) {
        spawnSectorEntities(dynSpec, spawnFrom, spawnTo);
        lastSpawnedSectorEndM = spawnTo;
      }
    }

    const faster = clamped > prevSpeed;
    state.boostTimer = faster ? 0.7 : 0.35;
    state.isBoosting = faster;
    state.driftSparksActive = true;
    state.driftSparkColor = faster ? 0xfbbf24 : 0x38bdf8;
    state.driftSparkIntensity = faster ? 1.0 : 0.6;

    if (!silentToast) {
      const toastMsg = faster
        ? `⚡ Aceleraste a ${clamped} m/s`
        : `↓ Bajaste a ${clamped} m/s`;
      emitToast(toastMsg, faster ? 'sector' : 'good', 1.8);
    }

    if (onSpeedChangeCb) onSpeedChangeCb(clamped, prevSpeed, state);
    if (onStateChangeCb) onStateChangeCb(state);
    return true;
  }

  function stepLiveSpeed(deltaDir) {
    if (!canChangeSpeedLive() && (state.running || state.telemetryTime >= 0.05)) {
      return false;
    }
    const ladder = getSpeedLadderForFocus(state.learningFocus, state.raceModality, state.soloBlockDistM);
    const cur = Math.round(state.targetSpeedMs || ladder[0]);
    let idx = ladder.findIndex((v) => v >= cur);
    if (idx < 0) idx = ladder.length - 1;
    const nextIdx = Math.max(0, Math.min(ladder.length - 1, idx + (deltaDir > 0 ? 1 : -1)));
    return setLiveSpeed(ladder[nextIdx]);
  }

  function applyDamage(reasonText) {
    if (state.invulnerableTimer > 0) return;
    state.shields = Math.max(0, state.shields - 1);
    state.lives = state.shields;
    state.combo = 1;
    state.streakRings = 0;
    state.invulnerableTimer = 0.9;
    state.driftSparksActive = true;
    state.driftSparkColor = 0xff3b3b;
    state.driftSparkIntensity = 1.0;

    let speedDropInfo = null;

    if (state.shields > 0) {
      // PERSECUCIÓN LIBRE: Collisions genuinely decelerate your car (-2 gears + 1.3s stun)
      // so the Police cruiser can close the gap and intercept you!
      if (state.raceModality === 'pursuit_free') {
        const ladder = getSpeedLadderForFocus('d', 'pursuit_free', state.soloBlockDistM);
        const curV = Math.round(state.targetSpeedMs || 25);
        let idx = ladder.findIndex((lv) => lv >= curV);
        if (idx < 0) idx = ladder.length - 1;
        const dropIdx = Math.max(1, idx - 2); // Min 15 m/s so player never stalls completely
        const droppedV = ladder[dropIdx];
        state.crashSlowdownTimer = 1.3;
        state.overheatTimer = 0;
        if (droppedV < curV) {
          setLiveSpeed(droppedV, { bypassSlowdownLock: true, silentToast: true });
          speedDropInfo = { speedDropFrom: curV, speedDropTo: droppedV };
        }
        const dropSuffix = speedDropInfo
          ? ` · Desaceleraste ${speedDropInfo.speedDropFrom} → ${speedDropInfo.speedDropTo} m/s ¡La policía se acerca!`
          : ` · ¡Motor dañado! La policía se acerca (${state.shields}/${state.maxShields} vidas)`;
        const msg = reasonText
          ? `${reasonText}${dropSuffix}`
          : `💥 ¡Choque!${dropSuffix}`;
        emitToast(msg, 'bad', 2.4);
      } else {
        // Solo & Persecución Reto: Strictly preserve constant MRU velocity on collision!
        state.speedMs = state.targetSpeedMs;
        state.speedKmh = state.targetSpeedMs * 3.6;
        state.speed = state.targetSpeedMs / 102.35;
        const msg = reasonText
          ? `${reasonText} · Te quedan ${state.shields}/${state.maxShields} vidas (v = ${state.targetSpeedMs} m/s constante)`
          : `¡Choque! −1 Vida (${state.shields}/${state.maxShields}) · Velocidad constante: ${state.targetSpeedMs} m/s`;
        emitToast(msg, 'bad', 2.0);
      }
    } else {
      emitToast(`¡Sin vidas (0/${state.maxShields})! Calculando resultado...`, 'bad', 2.2);
    }
    if (onObstacleHitCb) onObstacleHitCb(state, speedDropInfo);

    if (state.shields <= 0) {
      state.running = false;
      state.crashed = true;
      state.finished = true;
      state.speedMs = 0;
      state.speedKmh = 0;
      state.speed = 0;
      const best = saveBestStats(state.score, state.totalDistanceM, state.sectorIndex);
      state.bestScore = best.bestScore;
      state.bestDistanceM = best.bestDistanceM;
      state.bestSector = best.bestSector;
      if (onRunEndCb) {
        onRunEndCb(buildRunSummary(true, false));
      }
    }
  }

  function step(dt, elapsedTime) {
    const safeDt = Math.min(0.05, Math.max(0, dt));

    if (state.toastTimer > 0) {
      state.toastTimer = Math.max(0, state.toastTimer - safeDt);
      if (state.toastTimer === 0) state.toastText = '';
    }

    if (state.invulnerableTimer > 0) {
      state.invulnerableTimer = Math.max(0, state.invulnerableTimer - safeDt);
    }

    if (state.crashSlowdownTimer > 0) {
      state.crashSlowdownTimer = Math.max(0, state.crashSlowdownTimer - safeDt);
    }

    if (state.boostTimer > 0) {
      state.boostTimer = Math.max(0, state.boostTimer - safeDt);
      state.isBoosting = state.boostTimer > 0;
    }

    if (keys.jumpQueued) {
      keys.jumpQueued = false;
      triggerJump();
    }

    // 0. Dramatic 3.0-second Police Intercept & Arrest Sequence (telemetry stays 100% locked at catchPoint!)
    if (state.policeArrestActive) {
      state.policeArrestTimer += safeDt;
      const p = Math.min(1, state.policeArrestTimer / Math.max(0.5, state.policeArrestDuration));
      state.policeArrestProgress = p;

      if (p < 0.34) {
        const brakeFrac = 1 - p / 0.34;
        const visSpeedMs = state.policeArrestBrakeSpeedMs * brakeFrac * brakeFrac;
        state.speedMs = visSpeedMs;
        state.speedKmh = visSpeedMs * 3.6;
        state.speed = visSpeedMs / 102.35;
        state.wheelSpinAngle += visSpeedMs * safeDt * 1.4;
        state.steerAngle = state.policeArrestSide * 0.32 * brakeFrac;
        state.driftSparksActive = true;
        state.driftSparkColor = 0xff5a26;
        state.driftSparkIntensity = 0.85 * brakeFrac;
      } else {
        state.speedMs = 0;
        state.speedKmh = 0;
        state.speed = 0;
        state.steerAngle = THREE.MathUtils.lerp(state.steerAngle, 0, 1 - Math.exp(-safeDt * 10));
        state.driftSparksActive = false;
        state.driftSparkIntensity = 0;
      }

      if (state.isAirborne) {
        state.hopHeight = Math.max(0, state.hopHeight - 0.08 * safeDt);
        if (state.hopHeight <= 0) {
          state.hopVelocity = 0;
          state.isAirborne = false;
        }
      }

      updateKartTransform();

      if (state.policeArrestTimer >= state.policeArrestDuration) {
        state.policeArrestActive = false;
        state.finished = true;
        state.speedMs = 0;
        state.speedKmh = 0;
        state.speed = 0;
        state.driftSparksActive = false;
        state.driftSparkIntensity = 0;
        const best = saveBestStats(state.score, state.totalDistanceM, state.sectorIndex);
        state.bestScore = best.bestScore;
        state.bestDistanceM = best.bestDistanceM;
        state.bestSector = best.bestSector;
        if (onRunEndCb) {
          onRunEndCb(buildRunSummary(true, false));
        }
      }
      return state;
    }

    // 1. Responsive 3-lane lateral steering
    const steerLeft = keys.left || touchSteer.left;
    const steerRight = keys.right || touchSteer.right;
    const steerDir = (steerRight ? 1 : 0) - (steerLeft ? 1 : 0);
    state.steerInput = steerDir;
    state.steerAngle = THREE.MathUtils.lerp(state.steerAngle, -steerDir * 0.42, 1 - Math.exp(-safeDt * 18));

    const curSpeed = state.running ? Math.max(10, state.targetSpeedMs || 20) : 20;
    const maxLatVel = 0.105 + Math.min(0.068, Math.max(0, curSpeed - 20) * 0.00085);
    const targetLatVel = steerDir * maxLatVel;
    state.lateralVelocity = THREE.MathUtils.lerp(
      state.lateralVelocity,
      targetLatVel,
      1 - Math.exp(-safeDt * 30)
    );
    state.lateralOffset = THREE.MathUtils.clamp(
      state.lateralOffset + state.lateralVelocity * safeDt,
      -maxLateralOffset,
      maxLateralOffset
    );
    if (Math.abs(state.lateralOffset) >= maxLateralOffset - 0.0001 && steerDir * state.lateralOffset > 0) {
      state.lateralVelocity = 0;
    }

    // 2. Vertical Jump Physics (horizontal v_x stays 100% constant MRU!)
    if (state.isAirborne) {
      state.hopHeight += state.hopVelocity * safeDt;
      state.hopVelocity -= 0.34 * safeDt;
      if (state.hopHeight <= 0) {
        state.hopHeight = 0;
        state.hopVelocity = 0;
        state.isAirborne = false;
      }
    }

    // 3. Animate Patrolling Drones
    for (let i = 0; i < state.obstacles.length; i++) {
      const ob = state.obstacles[i];
      if (ob.type === 'drone' && !ob.hit) {
        ob.currentZ = Math.sin(elapsedTime * ob.oscSpeed + ob.phase) * 0.0115;
      }
    }

    if (!state.running) {
      state.driftSparksActive = false;
      state.driftSparkIntensity = 0;
      updateKartTransform();
      return state;
    }

    // 4. EXACT MRU CONSTANT-VELOCITY INTEGRATION: Δd = v · Δt
    const prevTimeS = state.telemetryTime;
    const prevPlayerRelD = state.totalDistanceM;
    const prevPoliceD = state.policeDistM;
    const v = state.targetSpeedMs;
    const dStep = v * safeDt;
    state.speedMs = v;
    state.speedKmh = v * 3.6;
    state.speed = v / 102.35;
    state.telemetryTime += safeDt;
    state.sectorTimeS += safeDt;
    state.stageTimeRemainingS = Math.max(0, state.stageExpectedTimeS - state.sectorTimeS);
    state.totalDistanceM += dStep;
    state.sectorDistanceM = state.totalDistanceM - state.sectorStartM;
    state.progressFrac = THREE.MathUtils.clamp(state.sectorDistanceM / Math.max(1, state.sectorLengthM), 0, 1);
    state.wheelSpinAngle += dStep * 2.2;
    state.score += dStep * 0.45 * state.combo;

    // 4b. POLICE INTERCEPTOR PURSUIT KINEMATICS: d_P(t) = v_P · t vs. d_J(t) = d_0 + d_player(t)
    if (state.chaseMode === 'pursuit') {
      // PERSECUCIÓN LIBRE: Dynamic Heat Levels (1 -> 5), Interceptor Turbo surges, and Extreme-Speed Engine Overheat!
      if (state.raceModality === 'pursuit_free') {
        const prevPoliceV = state.policeSpeedMs;

        // A) Extreme-speed engine overheat (>= 100 m/s without cooling via Blue Circles)
        if (v >= 100) {
          state.overheatTimer += safeDt;
          if (state.overheatTimer >= state.overheatMaxS) {
            state.overheatTimer = 0;
            state.crashSlowdownTimer = 0.95;
            setLiveSpeed(80, { bypassSlowdownLock: true, silentToast: true });
            emitToast('🔥 ¡Motor recalentado! Bajaste a 80 m/s · Recoge círculos azules 🔵 para enfriar', 'bad', 2.6);
          }
        } else if (state.overheatTimer > 0) {
          state.overheatTimer = Math.max(0, state.overheatTimer - safeDt * 1.45);
        }

        // B) Escalating Police Heat Level (1 -> 5) based on time OR distance covered
        const tNow = state.telemetryTime;
        const dNow = state.totalDistanceM;
        let nextHeat = 1;
        let nextBaseP = 40;
        if (tNow >= 46 || dNow >= 3200) {
          nextHeat = 5;
          nextBaseP = 105;
        } else if (tNow >= 32 || dNow >= 2000) {
          nextHeat = 4;
          nextBaseP = 90;
        } else if (tNow >= 20 || dNow >= 1100) {
          nextHeat = 3;
          nextBaseP = 70;
        } else if (tNow >= 10 || dNow >= 450) {
          nextHeat = 2;
          nextBaseP = 55;
        }

        if (nextHeat > state.policeHeatLevel) {
          state.policeHeatLevel = nextHeat;
          state.policeBaseSpeedMs = nextBaseP;
          if (!state.policeTurboActive) {
            state.policeSpeedMs = nextBaseP;
          }
          emitToast(
            `🚨 ¡ALERTA POLICIAL NIVEL ${nextHeat}! Patrulla sube a ${nextBaseP} m/s`,
            'bad',
            2.6
          );
        }

        // C) Periodic Police Interceptor Turbo Surge (outpaces even top speed for 5.5 s!)
        const curGapEstimate = state.pursuitHeadStartM + state.totalDistanceM - state.policeDistM;
        if (state.policeTurboActive) {
          state.policeTurboTimer = Math.max(0, state.policeTurboTimer - safeDt);
          if (state.policeTurboTimer <= 0) {
            state.policeTurboActive = false;
            state.policeTurboCooldown = 7.5;
            state.policeSpeedMs = state.policeBaseSpeedMs;
            emitToast(`🚓 Turbo policial terminado (Patrulla vuelve a ${state.policeBaseSpeedMs} m/s)`, 'good', 2.0);
          }
        } else {
          state.policeTurboCooldown = Math.max(0, state.policeTurboCooldown - safeDt);
          if (
            state.policeTurboCooldown <= 0 &&
            (curGapEstimate > 170 || state.targetSpeedMs >= state.policeBaseSpeedMs)
          ) {
            state.policeTurboActive = true;
            state.policeTurboTimer = 5.5;
            // Guaranteed faster than the player's current speed (up to 135 m/s!) so every surge creates real tension
            const turboSpeed = Math.min(
              135,
              Math.max(state.policeBaseSpeedMs + 25, Math.round(state.targetSpeedMs) + 15)
            );
            state.policeSpeedMs = turboSpeed;
            emitToast(
              `🚨 ¡TURBO POLICIAL ACTIVADO! v_P = ${turboSpeed} m/s · ¡Esquiva todo!`,
              'bad',
              2.8
            );
          }
        }

        // Record exact vertex whenever Police velocity shifts so the live & post-run graphs draw the true slope!
        if (state.policeSpeedMs !== prevPoliceV) {
          state.policeTraceSamples.push({
            t: state.telemetryTime,
            d: state.policeDistM,
            v: prevPoliceV,
          });
          state.policeTraceSamples.push({
            t: state.telemetryTime,
            d: state.policeDistM,
            v: state.policeSpeedMs,
          });
        }
      }

      const prevGapM = state.pursuitHeadStartM + prevPlayerRelD - prevPoliceD;
      state.policeDistM += state.policeSpeedMs * safeDt;
      const newGapM = state.pursuitHeadStartM + state.totalDistanceM - state.policeDistM;
      state.policeGapM = newGapM;

      // Smoothly steer Police cruiser behind the player (or pull cleanly into adjacent lane right before catch!)
      const desiredPoliceLat =
        newGapM > 14
          ? state.lateralOffset * 0.72
          : THREE.MathUtils.clamp(
              state.lateralOffset + (state.lateralOffset >= 0 ? -0.0062 : 0.0062),
              -maxLateralOffset * 0.85,
              maxLateralOffset * 0.85
            );
      state.policeLateralOffset = THREE.MathUtils.lerp(
        state.policeLateralOffset,
        desiredPoliceLat,
        1 - Math.exp(-safeDt * 6.5)
      );

      // Exact mathematical catch-up / intersection point when gap crosses 0!
      if (newGapM <= 0 && prevGapM > 0) {
        const closingRate = Math.max(0.01, state.policeSpeedMs - v);
        const exactDt = Math.max(0, Math.min(safeDt, prevGapM / closingRate));
        const tCatch = prevTimeS + exactDt;
        const dCatchAbs = prevPoliceD + state.policeSpeedMs * exactDt;
        const dCatchRel = Math.max(0, dCatchAbs - state.pursuitHeadStartM);

        state.telemetryTime = tCatch;
        state.totalDistanceM = dCatchRel;
        state.policeDistM = dCatchAbs;
        state.policeGapM = 0;
        state.policeCaught = true;
        state.policeTurboActive = false;
        state.policeCatchPoint = {
          t: Number(tCatch.toFixed(2)),
          d: Math.round(dCatchAbs),
        };

        // Close final segment & push exact intersection vertex for both graphs!
        recordCurrentSectorSegment(false);
        state.traceSamples.push({
          t: tCatch,
          d: dCatchRel,
          v,
          sectorIndex: state.sectorIndex,
        });
        state.policeTraceSamples.push({
          t: tCatch,
          d: dCatchAbs,
          v: state.policeSpeedMs,
        });

        state.running = false;
        state.crashed = true;
        state.finished = false;
        state.policeArrestActive = true;
        state.policeArrestTimer = 0;
        state.policeArrestProgress = 0;
        state.policeArrestSide = state.lateralOffset >= 0 ? -1 : 1;
        state.policeArrestBrakeSpeedMs = v;
        emitToast(
          `🚨 ¡ALTO! DETENIDO POR LA POLICÍA (t = ${tCatch.toFixed(1)} s, d = ${Math.round(dCatchAbs)} m)`,
          'bad',
          3.2
        );
        updateKartTransform();
        if (onPoliceArrestStartCb) {
          onPoliceArrestStartCb(state);
        }
        return state;
      }

      // Never end a Pursuit run prematurely on an arbitrary timer!
      // If Police is slower/equal (v_P <= v_J), simply notify the player once at 5 s that the
      // police can never catch up so they can click "Ver Gráfica" whenever they want.
      if (
        state.raceModality === 'pursuit_guided' &&
        !state.policeCaught &&
        state.policeSpeedMs <= v &&
        prevTimeS < 5.0 &&
        state.telemetryTime >= 5.0
      ) {
        emitToast(
          `🚀 La patrulla (${state.policeSpeedMs} m/s) nunca te alcanzará (vas a ${v} m/s) · Pulsa "Ver Gráfica" cuando quieras`,
          'good',
          4.2
        );
      }

      // In Pursuit v = d/t: if target time passed while Police IS still faster (v_P > v_J),
      // let the chase keep going until the police actually catches the player!
      if (
        state.raceModality === 'pursuit_guided' &&
        state.learningFocus === 'v' &&
        !state.policeCaught &&
        state.policeSpeedMs > v &&
        prevTimeS < (state.pursuitTargetTimeS || 10) &&
        state.telemetryTime >= (state.pursuitTargetTimeS || 10)
      ) {
        emitToast(
          `⏱ Pasó la meta (${state.pursuitTargetTimeS} s) · La patrulla sigue persiguiéndote...`,
          'bad',
          3.0
        );
      }
    }

    if (state.telemetryTime - lastTraceTimeS >= 0.35) {
      state.traceSamples.push({
        t: state.telemetryTime,
        d: state.totalDistanceM,
        v,
        sectorIndex: state.sectorIndex,
      });
      if (state.chaseMode === 'pursuit') {
        state.policeTraceSamples.push({
          t: state.telemetryTime,
          d: state.policeDistM,
          v: state.policeSpeedMs,
        });
      }
      lastTraceTimeS = state.telemetryTime;
    }

    // 5. Obstacles Collision
    const kartZ = state.lateralOffset;
    const hitWindowM = Math.max(2.6, v * 0.055);
    for (let i = 0; i < state.obstacles.length; i++) {
      const ob = state.obstacles[i];
      if (ob.hit) continue;
      if (Math.abs(ob.distM - state.totalDistanceM) <= hitWindowM) {
        const zGap = Math.abs(kartZ - ob.currentZ);
        if (zGap < 0.0049) {
          if (ob.type === 'low_barrier' && state.hopHeight >= 0.0038) {
            ob.hit = true;
            state.barriersJumped += 1;
            const jumpPts = 150 * state.combo;
            state.score += jumpPts;
            state.driftSparksActive = true;
            state.driftSparkColor = 0xfbbf24;
            state.driftSparkIntensity = 0.85;
            if (onBarrierJumpCb) {
              onBarrierJumpCb(state, { points: jumpPts, combo: state.combo });
            }
            continue;
          }
          ob.hit = true;
          const label =
            ob.type === 'drone'
              ? '¡Choque con Dron! −1 Vida'
              : ob.type === 'high_wall'
                ? '¡Choque con Muro! −1 Vida'
                : '¡Choque con Barrera! −1 Vida';
          applyDamage(label);
        }
      }
    }

    // 6. Bonus Blue Circles (Rings) — Clear arcade points + combo multiplier!
    for (let i = 0; i < state.rings.length; i++) {
      const r = state.rings[i];
      if (r.collected) continue;
      if (Math.abs(r.distM - state.totalDistanceM) <= hitWindowM + 1.8) {
        const zGap = Math.abs(kartZ - laneCenters[r.lane]);
        if (zGap < 0.0062) {
          r.collected = true;
          state.ringsCollected += 1;
          state.streakRings += 1;
          let leveledCombo = false;
          if (state.streakRings % 4 === 0 && state.combo < 5) {
            state.combo += 1;
            state.maxCombo = Math.max(state.maxCombo, state.combo);
            leveledCombo = true;
          }
          const earnedPts = 150 * state.combo;
          state.score += earnedPts;
          // In Persecución Libre, collecting Blue Circles cools down the engine so skilled lane weaving pays off!
          if (state.raceModality === 'pursuit_free' && state.overheatTimer > 0) {
            state.overheatTimer = Math.max(0, state.overheatTimer - 3.5);
          }
          state.driftSparksActive = true;
          state.driftSparkColor = 0x38bdf8;
          state.driftSparkIntensity = 0.85;
          if (onRingCollectCb) {
            onRingCollectCb(state, {
              points: earnedPts,
              combo: state.combo,
              comboUp: leveledCombo,
              ringsCollected: state.ringsCollected,
            });
          }
        }
      }
    }

    // 7. Emerald Life / Shield Cores (+1 Life or Full-Life Bonus Points)
    for (let i = 0; i < state.shieldPickups.length; i++) {
      const sp = state.shieldPickups[i];
      if (sp.collected) continue;
      if (Math.abs(sp.distM - state.totalDistanceM) <= hitWindowM + 1.6) {
        const zGap = Math.abs(kartZ - laneCenters[sp.lane]);
        if (zGap < 0.0062) {
          sp.collected = true;
          let didHeal = false;
          let bonusPts = 0;
          if (state.shields < state.maxShields) {
            state.shields += 1;
            state.lives = state.shields;
            didHeal = true;
          } else {
            bonusPts = 300 * state.combo;
            state.score += bonusPts;
          }
          state.driftSparksActive = true;
          state.driftSparkColor = 0x34d399;
          state.driftSparkIntensity = 0.95;
          if (onShieldPickupCb) {
            onShieldPickupCb(state, {
              healed: didHeal,
              points: bonusPts,
              shields: state.shields,
              maxShields: state.maxShields,
            });
          }
        }
      }
    }

    // 8. Stage Completion & Formula-Aligned Escalation!
    if (state.running && state.totalDistanceM >= state.nextSectorEndM) {
      // SOLO v = d/t ACTIVE CHALLENGE: Finish cleanly right on the chosen goal line `d`!
      if (state.raceModality === 'solo' && state.learningFocus === 'v') {
        const goalDist = state.soloBlockDistM || 400;
        const exactTimeS = Number((goalDist / Math.max(1, state.targetSpeedMs)).toFixed(2));
        state.totalDistanceM = goalDist;
        state.sectorDistanceM = goalDist;
        state.telemetryTime = exactTimeS;
        state.sectorTimeS = exactTimeS;
        state.progressFrac = 1;

        const completedTrial = {
          speedMs: Math.round(state.targetSpeedMs),
          distanceM: goalDist,
          timeS: exactTimeS,
          targetTimeS: state.soloVelTargetTimeS,
          sectorIndex: state.soloVelTrials.length + 1,
          success: Math.abs(exactTimeS - state.soloVelTargetTimeS) <= 0.5,
          crashed: false,
        };
        state.soloVelTrials.push(completedTrial);

        recordCurrentSectorSegment(true);
        state.traceSamples.push({
          t: exactTimeS,
          d: goalDist,
          v: state.targetSpeedMs,
          sectorIndex: 1,
        });

        state.running = false;
        state.finished = true;
        state.speedMs = 0;
        state.speedKmh = 0;
        state.speed = 0;
        const best = saveBestStats(state.score, state.totalDistanceM, 1);
        state.bestScore = best.bestScore;
        state.bestDistanceM = best.bestDistanceM;
        state.bestSector = best.bestSector;
        if (onSectorCompleteCb) onSectorCompleteCb(completedTrial, state);
        if (onRunEndCb) {
          onRunEndCb(buildRunSummary(false, completedTrial.success));
        }
        return state;
      }

      const completedTrial = {
        speedMs: state.targetSpeedMs,
        distanceM: state.sectorLengthM,
        timeS: state.sectorLengthM / Math.max(1, state.targetSpeedMs),
        sectorIndex: state.sectorIndex,
        success: true,
        crashed: false,
      };

      recordCurrentSectorSegment(true);
      state.traceSamples.push({
        t: state.telemetryTime,
        d: state.totalDistanceM,
        v: state.targetSpeedMs,
        sectorIndex: state.sectorIndex,
      });

      if (state.playMode === 'free' && state.chaseMode !== 'pursuit') {
        state.running = false;
        state.finished = true;
        state.speedMs = 0;
        state.speedKmh = 0;
        state.speed = 0;
        const best = saveBestStats(state.score, state.totalDistanceM, state.sectorIndex);
        state.bestScore = best.bestScore;
        state.bestDistanceM = best.bestDistanceM;
        state.bestSector = best.bestSector;
        if (onSectorCompleteCb) onSectorCompleteCb(completedTrial, state);
        if (onRunEndCb) {
          onRunEndCb(buildRunSummary(false, true));
        }
      } else {
        if (onSectorCompleteCb) onSectorCompleteCb(completedTrial, state);

        const prevDist = state.sectorLengthM;
        const prevSpeed = state.targetSpeedMs;
        const prevTime = Math.round(prevDist / Math.max(1, prevSpeed));
        state.prevStageDistM = prevDist;
        state.prevStageSpeedMs = prevSpeed;
        state.prevStageTimeS = prevTime;

        const nextIdx = state.sectorIndex + 1;
        state.score += 600 * state.combo;
        state.boostTimer = 0.9;
        state.isBoosting = true;
        const preserveAfterSector =
          state.learningFocus === 'd' ||
          state.raceModality === 'pursuit_guided' ||
          state.raceModality === 'pursuit_free';
        configureSector(
          nextIdx,
          state.nextSectorEndM,
          preserveAfterSector ? prevSpeed : null
        );
        state.speedMs = state.targetSpeedMs;
        state.speedKmh = state.targetSpeedMs * 3.6;
        state.speed = state.targetSpeedMs / 102.35;
        state.traceSamples.push({
          t: state.telemetryTime,
          d: state.totalDistanceM,
          v: state.targetSpeedMs,
          sectorIndex: state.sectorIndex,
        });

        const nextTimeInt = Math.round(state.sectorLengthM / Math.max(1, state.targetSpeedMs));
        const toastMsg =
          state.raceModality === 'pursuit_guided'
            ? `¡${Math.round(state.pursuitHeadStartM + state.totalDistanceM)} m! Tú ${state.targetSpeedMs} m/s vs. Policía ${state.policeSpeedMs} m/s`
            : state.raceModality === 'pursuit_free'
              ? `¡${Math.round(state.pursuitHeadStartM + state.totalDistanceM)} m! Usa ↑/↓ para acelerar o frenar`
              : state.learningFocus === 'd'
                ? `¡${Math.round(state.totalDistanceM)} m recorridos! Velocidad constante: ${state.targetSpeedMs} m/s`
                : `¡Bloque ${state.sectorIndex} (${state.sectorLengthM} m)! Velocidad sube a ${state.targetSpeedMs} m/s → tiempo baja a ${nextTimeInt} s`;
        emitToast(toastMsg, 'sector', 2.8);
        prunePassedEntities();
      }
    }

    if (state.boostTimer <= 0 && state.invulnerableTimer <= 0) {
      state.driftSparksActive = Math.abs(state.lateralVelocity) > 0.055;
      state.driftSparkColor = 0x00e5ff;
      state.driftSparkIntensity = state.driftSparksActive ? 0.45 : 0;
    }

    updateKartTransform();
    return state;
  }

  // Keyboard listeners for Left/Right steering + Space Jump (capture phase + e.key fallback!)
  function isTextEntryElement(el) {
    if (!el) return false;
    if (el.tagName === 'TEXTAREA') return !el.readOnly;
    if (el.tagName === 'INPUT') {
      const t = (el.type || '').toLowerCase();
      return ['text', 'search', 'email', 'password', 'url', 'tel', 'number'].includes(t) && !el.readOnly;
    }
    return false;
  }

  function isLeftKey(e) {
    return e.code === 'KeyA' || e.code === 'ArrowLeft' || e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A';
  }

  function isRightKey(e) {
    return e.code === 'KeyD' || e.code === 'ArrowRight' || e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D';
  }

  window.addEventListener(
    'keydown',
    (e) => {
      if (isTextEntryElement(e.target)) return;
      const isLeft = isLeftKey(e);
      const isRight = isRightKey(e);
      if (isLeft || isRight) {
        // Prevent focused sliders, checkboxes, or scrollable containers from hijacking ArrowLeft/ArrowRight
        if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          const activeTag = document.activeElement?.tagName;
          if (state.running || activeTag !== 'INPUT') {
            e.preventDefault();
            if (state.running && activeTag && activeTag !== 'BODY') {
              document.activeElement.blur();
            }
          }
        }
        if (isLeft) keys.left = true;
        if (isRight) keys.right = true;
      }
      if ((e.code === 'Space' || e.key === ' ') && !e.repeat && state.running) {
        e.preventDefault();
        keys.jumpQueued = true;
      }
      if ((e.code === 'ArrowUp' || e.key === 'ArrowUp' || e.code === 'KeyW' || e.key === 'w' || e.key === 'W') && !e.repeat && state.running) {
        if (canChangeSpeedLive()) {
          e.preventDefault();
          stepLiveSpeed(1);
        }
      }
      if ((e.code === 'ArrowDown' || e.key === 'ArrowDown' || e.code === 'KeyS' || e.key === 's' || e.key === 'S') && !e.repeat && state.running) {
        if (canChangeSpeedLive()) {
          e.preventDefault();
          stepLiveSpeed(-1);
        }
      }
    },
    true
  );

  window.addEventListener(
    'keyup',
    (e) => {
      if (isLeftKey(e)) keys.left = false;
      if (isRightKey(e)) keys.right = false;
    },
    true
  );

  window.addEventListener('blur', () => {
    keys.left = false;
    keys.right = false;
    touchSteer.left = false;
    touchSteer.right = false;
  });

  function setTouchSteer(dir, pressed) {
    if (dir === 'left') touchSteer.left = Boolean(pressed);
    if (dir === 'right') touchSteer.right = Boolean(pressed);
  }
  function clearTouchSteer() {
    touchSteer.left = false;
    touchSteer.right = false;
  }

  resetRun(false);

  return {
    state,
    step,
    resetRun,
    startRun,
    pauseRun,
    toggleStartPause,
    finishAndAnalyzeNow,
    triggerJump,
    setLearningFocus,
    setRaceModality,
    setChaseMode,
    setPlayerStartSpeed,
    setSoloBlockDist,
    setSoloVelTargetTime,
    setSoloVelStudentSpeed,
    setPursuitTargetTime,
    setStudentPrediction,
    setPursuitHeadStart,
    setPoliceSpeed,
    canChangeSpeedLive,
    setPlayMode,
    setStartSector,
    setFreeSpeed,
    setFreeDistance,
    setLiveSpeed,
    stepLiveSpeed,
    getSpeedLadder: () => getSpeedLadderForFocus(state.learningFocus, state.raceModality, state.soloBlockDistM),
    setTouchSteer,
    clearTouchSteer,
    onSectorComplete(cb) { onSectorCompleteCb = cb; },
    onRunEnd(cb) { onRunEndCb = cb; },
    onObstacleHit(cb) { onObstacleHitCb = cb; },
    onRingCollect(cb) { onRingCollectCb = cb; },
    onShieldPickup(cb) { onShieldPickupCb = cb; },
    onBarrierJump(cb) { onBarrierJumpCb = cb; },
    onJump(cb) { onJumpCb = cb; },
    onSpeedChange(cb) { onSpeedChangeCb = cb; },
    onStateChange(cb) { onStateChangeCb = cb; },
    onPoliceArrestStart(cb) { onPoliceArrestStartCb = cb; },
  };
}
