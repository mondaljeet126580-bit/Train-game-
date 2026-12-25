# TASK_LEDGER.md — Bharat Rail Sim 3D

Status values: `TODO` | `IN_PROGRESS` | `DONE` | `VERIFIED`

| Task ID | Phase | Description | Key Files | Status | Commit |
|---|---|---|---|---|---|
| P0-01 | Phase 0 | Create checkpoint, ledger, agents, and architecture lock | `AGENTS.md`, `PROJECT_STATE.json`, `TASK_LEDGER.md`, `ARCHITECTURE_LOCK.md` | VERIFIED | fe45b70 |
| P1-01 | Phase 1 | Scaffold Vite + TS + Three.js + PWA + Capacitor + CSS tokens | `package.json`, `tsconfig.json`, `vite.config.ts`, `capacitor.config.ts`, `index.html`, `src/styles/*`, `public/icons/*` | VERIFIED | 7f96eb2 |
| P2-01 | Phase 2 | Write modular Blender 4.x `bpy` scripts & GitHub Actions CI | `scripts/blender/**`, `.github/workflows/build_blender_assets.yml` | VERIFIED | 7f96eb2 |
| P2-02 | Phase 2 | Build procedural `.glb` generator, safe optimizer & contract verifier | `scripts/generate_procedural_glbs.ts`, `scripts/optimize_glbs.mjs`, `scripts/verify_glb_contract.mjs`, `src/assets/*` | VERIFIED | 7f96eb2 |
| P3-01 | Phase 3 | Headless physics, Davis drag, wheel-slip, air-brake wave, OHE, signals | `src/sim/types.ts`, `src/sim/locoSpecs.ts`, `src/sim/physics.ts`, `src/sim/airBrakes.ts`, `src/sim/ohe.ts`, `src/sim/signalling.ts` | VERIFIED | HEAD |
| P4-01 | Phase 4 | 64-bit floating-origin route graph, chunk streamer, 6 biomes & sky | `src/world/trackMath.ts`, `src/world/routeData.ts`, `src/world/floatingOrigin.ts`, `src/world/chunkStreamer.ts`, `src/world/weatherSky.ts` | VERIFIED | HEAD |
| P5-01 | Phase 5 | Deadlock-free AI Section Controller FSM & dense AI fleet | `src/sim/dispatcher.ts`, `src/sim/aiTraffic.ts` | VERIFIED | HEAD |
| P6-01 | Phase 6 | Coach-local zero-jitter FPS walk controller, interior streamer, ALP hold | `src/player/walkController.ts`, `src/player/interiorStreamer.ts`, `src/sim/alpAutoDrive.ts` | VERIFIED | HEAD |
| P7-01 | Phase 7 | VHF radio dictation, crew flags/torches & 6-incident emergency director | `src/audio/radioVhf.ts`, `src/sim/incidentDirector.ts`, `src/render/crewAndEffects.ts` | VERIFIED | HEAD |
| P8-01 | Phase 8 | Procedural Web Audio synth, Three.js renderer, 5 cameras & mobile HUD | `src/audio/soundEngine.ts`, `src/render/sceneManager.ts`, `src/render/vehicleView.ts`, `src/render/cameraManager.ts`, `src/ui/*`, `src/main.ts` | VERIFIED | HEAD |
| P9-01 | Phase 9 | Unit tests, asset contract gate, production build, Android sync & preview check | `tests/*.test.ts`, `android/`, `dist/`, `walkthrough.md` | VERIFIED | d3a33e1 |
| S2-01 | Step 2 | Hyper-realistic Blender 4.2 LTS detailing, offline PNG bitmap textures & CI audit hardening | `scripts/blender/**`, `.github/workflows/build_blender_assets.yml` | VERIFIED | HEAD |
| S2-02 | Step 2 | Procedural GLBs (25/25), VRAM contract verifier, instanced station/FOB/trilingual boards & LOD draw-call batching | `scripts/generate_procedural_glbs.ts`, `scripts/verify_glb_contract.mjs`, `public/assets/models/**`, `src/assets/assetLoader.ts`, `src/render/vehicleView.ts`, `src/world/chunkStreamer.ts` | VERIFIED | HEAD |
| S2-03 | Step 2 | Scenario / Emergency Test Menu (12 on-demand tests), incident/interlocking fixes, Walk-Inside-Train polish & Vitest tests | `src/sim/**`, `src/player/walkController.ts`, `src/audio/radioVhf.ts`, `src/render/crewAndEffects.ts`, `src/ui/HudApp.ts`, `src/styles/hud.css`, `src/main.ts`, `tests/step2Gameplay.test.ts` | VERIFIED | HEAD |
| S2-04 | Step 2 | Zero-Laptop Android APK GitHub Actions workflow, manifest landscape/WebGL2 hardening & Gate 3 QA sign-off | `.github/workflows/build_android_apk.yml`, `android/app/src/main/AndroidManifest.xml`, `PROJECT_STATE.json`, `TASK_LEDGER.md` | VERIFIED | HEAD |
