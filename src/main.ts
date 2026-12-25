import './styles/tokens.css';
import './styles/hud.css';
import { App } from '@capacitor/app';
import { ScreenOrientation } from '@capacitor/screen-orientation';
import { StatusBar } from '@capacitor/status-bar';
import { AssetLoader } from '@assets/assetLoader';
import { VhfRadioEngine } from '@audio/radioVhf';
import { ProceduralSoundEngine } from '@audio/soundEngine';
import { InteriorStreamer } from '@player/interiorStreamer';
import { WalkController } from '@player/walkController';
import { CameraManager } from '@render/cameraManager';
import { CrewAndEffects } from '@render/crewAndEffects';
import { SceneManager } from '@render/sceneManager';
import { VehicleView } from '@render/vehicleView';
import { buildScenario } from '@sim/locoSpecs';
import { RailSimulator } from '@sim/simulator';
import type { CameraMode } from '@sim/types';
import { HudApp } from '@ui/HudApp';
import { ChunkStreamer } from '@world/chunkStreamer';
import { FloatingOrigin } from '@world/floatingOrigin';
import { evaluateTrackPose } from '@world/trackMath';
import { WeatherSkySystem } from '@world/weatherSky';

async function bootstrap() {
  // Optional mobile orientation lock & status bar immersion (safe no-op on web)
  try {
    await ScreenOrientation.lock({ orientation: 'landscape' });
    await StatusBar.hide();
  } catch {
    // web preview ignores native Capacitor plugin errors
  }

  document.getElementById('rotate-dismiss')?.addEventListener('click', () => {
    document.getElementById('rotate-overlay')?.classList.add('dismissed');
  });

  const canvas = document.getElementById('sim-canvas') as HTMLCanvasElement;
  const hudRoot = document.getElementById('hud-root') as HTMLElement;

  const assets = new AssetLoader();
  await assets.preloadCore();

  const sceneMgr = new SceneManager(canvas);
  const origin = new FloatingOrigin(256);
  const sky = new WeatherSkySystem(sceneMgr.scene);
  const chunks = new ChunkStreamer(sceneMgr.worldRoot, assets, origin);
  const vehicleView = new VehicleView(sceneMgr.worldRoot, assets, origin);
  const crewVfx = new CrewAndEffects(sceneMgr.worldRoot, assets, origin);
  const camMgr = new CameraManager(sceneMgr.scene, window.innerWidth / Math.max(1, window.innerHeight));
  const walkCtrl = new WalkController();
  const interiorStreamer = new InteriorStreamer();
  const sound = new ProceduralSoundEngine();

  let hud!: HudApp;
  const radio = new VhfRadioEngine((msg) => hud?.setRadioMessage(msg));

  const sim = new RailSimulator(buildScenario('rajdhani_wap7', 12), {
    onRadio: (msg) => radio.enqueue(msg),
    onFogDetonator: () => sound.playFogDetonatorDoubleBang(),
    onArcFlash: () => sound.playArcFlash(),
  });

  vehicleView.buildPlayerConsist(sim.scenario.locoType, sim.scenario.coachTypes);
  let gameStarted = false;

  hud = new HudApp(
    hudRoot,
    {
      onStartDuty: (opts) => {
        const ctx = sound.unlock();
        if (ctx) radio.setAudioContext(ctx);
        const scen = buildScenario(opts.scenarioId, opts.coachCount, {
          weather: opts.weather,
          timeOfDay: opts.timeOfDay,
          incidentFrequency: opts.frequency,
          quality: opts.quality,
        });
        sceneMgr.setQuality(opts.quality);
        sim.loadScenario(scen);
        vehicleView.buildPlayerConsist(scen.locoType, scen.coachTypes);
        interiorStreamer.reset();
        walkCtrl.setCoachTypes(scen.coachTypes);
        walkCtrl.returnToCab();
        camMgr.setMode('CAB', walkCtrl);
        origin.reset();
        gameStarted = true;
      },
      onControlsChange: (patch) => {
        sound.unlock();
        Object.assign(sim.controls, patch);
        if (patch.throttle !== undefined || patch.a9Position !== undefined || patch.sanderActive) {
          sim.acknowledgeVcd();
        }
      },
      onEmergencyBrake: () => {
        sim.brakes.emergencyActive = true;
        sim.controls.a9Position = 1.5;
        sim.controls.throttle = 0;
      },
      onResetEmergency: () => sim.acknowledgeEmergencyReset(),
      onAckVcd: () => sim.acknowledgeVcd(),
      onCycleCamera: (mode?: CameraMode) => {
        const target = mode ?? 'CAB';
        walkCtrl.setCoachTypes(sim.scenario.coachTypes);
        camMgr.setMode(target, walkCtrl);
        // Auto-engage ALP Hold when stepping out of cab to walk coaches
        if (target === 'WALK' && !sim.alpAutoDrive) {
          sim.alpAutoDrive = true;
        }
      },
      onToggleAlpHold: () => {
        sim.alpAutoDrive = !sim.alpAutoDrive;
      },
      onReturnToCab: () => {
        camMgr.setMode('CAB', walkCtrl);
      },
      onTriggerIncident: (type) => sim.triggerIncident(type),
      onScenarioTest: (testId) => {
        sound.unlock();
        sim.triggerScenarioTest(testId);
      },
      onDispatchAlp: () => sim.dispatchAlpToActiveIncident(),
      onInspectHotAxle: () => {
        sim.inspectHotAxle();
      },
      onResetAcpManual: () => {
        sim.resetAcpManual(walkCtrl.occupiedVehicleIdx);
      },
      onToggleSit: () => walkCtrl.toggleSitOnBerth(),
      onAckAuthority: () => sim.acknowledgeAuthority(),
      onToggleMute: () => {
        const next = !((hudRoot.querySelector('#btn-mute')?.textContent ?? '').includes('OFF'));
        sound.setMuted(next);
        radio.setMuted(next);
        return next;
      },
      onWeatherQuick: (w) => {
        sim.weather = w;
        sim.controls.wipersOn = w === 'MONSOON';
      },
    },
    assets.getSourceLabel(),
  );

  hud.setOrbitHandler((dx, dy) => {
    camMgr.orbitYaw -= dx;
    camMgr.orbitPitch = Math.max(-0.08, Math.min(1.1, camMgr.orbitPitch + dy));
  });

  window.addEventListener('resize', () => {
    sceneMgr.resize();
    camMgr.resize(window.innerWidth, window.innerHeight);
  });

  try {
    await App.addListener('backButton', () => {
      if (gameStarted) hud.showLauncher();
    });
  } catch {
    // web ignores native back button
  }

  // Fixed-timestep 60 Hz simulation loop
  const FIXED_DT = 1 / 60;
  let accum = 0;
  let prevMs = performance.now();

  const frame = (nowMs: number) => {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (nowMs - prevMs) / 1000);
    prevMs = nowMs;

    if (gameStarted) {
      accum += dt;
      while (accum >= FIXED_DT) {
        sim.step(FIXED_DT);
        accum -= FIXED_DT;
      }
    }

    const snap = sim.getSnapshot();
    const headPose = evaluateTrackPose(snap.physics.s, snap.physics.trackId);
    origin.update(headPose.x, headPose.y, headPose.z);

    if (camMgr.mode === 'WALK') {
      walkCtrl.step(
        hud.walkInput,
        snap.scenario.coachTypes.length,
        dt,
        (newIdx) => {
          interiorStreamer.reset();
          if (newIdx < 0) {
            camMgr.setMode('CAB', walkCtrl);
          }
        },
        snap.scenario.coachTypes,
      );
    }

    chunks.update(snap.physics.s, snap.fogActive, snap);
    vehicleView.update(snap, camMgr.mode === 'CAB', camMgr.mode === 'WALK', dt, Math.max(0, walkCtrl.occupiedVehicleIdx));
    interiorStreamer.update(vehicleView.coachGroups, walkCtrl.occupiedVehicleIdx, camMgr.mode === 'WALK');
    crewVfx.update(snap, vehicleView.locoGroup, vehicleView.coachGroups, nowMs / 1000);
    camMgr.update(vehicleView.locoGroup, vehicleView.coachGroups, walkCtrl, snap.passbyShake);

    const camGpuPos = camMgr.camera.getWorldPosition(vehicleView.locoGroup.position.clone());
    sky.update(snap.weather, snap.scenario.timeOfDay, snap.physics.inTunnel, camGpuPos, dt);

    const perf = sceneMgr.render(camMgr.camera, dt);
    if (gameStarted) {
      sound.update(snap, camMgr.mode === 'WALK', dt);
      radio.update(nowMs);
      hud.update(snap, camMgr.mode, walkCtrl, perf);
    }
  };

  // Expose lightweight read-only diagnostic handle for browser verification
  (window as unknown as { __BRS_DEBUG__?: unknown }).__BRS_DEBUG__ = {
    getSnapshot: () => sim.getSnapshot(),
    getAssetSource: () => assets.getSourceLabel(),
  };

  requestAnimationFrame(frame);
}

bootstrap().catch((err) => {
  console.error('Bharat Rail Sim 3D failed to initialize:', err);
});
