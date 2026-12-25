# AGENTS.md — Bharat Rail Sim 3D Operating Protocol

## Mandatory Session Startup (Auto-Resume)
Before making ANY edit in a new or resumed session:
1. Read `AGENTS.md`, `PROJECT_STATE.json`, `TASK_LEDGER.md`, and `ARCHITECTURE_LOCK.md`.
2. Run `git log -n 10 --oneline` and `git status`.
3. Resume from `PROJECT_STATE.json.currentTaskId`. **Never redo tasks marked `DONE` or `VERIFIED`.**
4. If the previous session exited mid-task, inspect uncommitted changes first and complete or cleanly reconcile that task before advancing.

## Mandatory Task Completion Checkpoint
After finishing every sub-task (or phase milestone):
1. Run verification gate: `npm run typecheck && npm test && npm run build` (plus `npm run assets:verify` when touching assets/Blender scripts and `python3 -m py_compile` for `.py` changes).
2. Update `TASK_LEDGER.md` status (`DONE` / `VERIFIED`) and commit SHA.
3. Update `PROJECT_STATE.json` (`currentPhase`, `currentTaskId`, `completedTasks`, `lastChecks`, `lastCommitSha`).
4. Commit cleanly using `git commit -m "<type>(<phase>): <summary> [<TASK-ID>]"` and push to `origin main`.

## Non-Negotiable Engineering Rules
- **No TailwindCSS**: Use Vanilla CSS design tokens under `src/styles/`.
- **Plain-HTTP Mobile Preview**: Keep `vite.config.ts` defaulting to `hmr: false`, `ws: false`, and `base: './'` (enable HMR only when `VITE_HMR=true`).
- **Headless Simulation Isolation**: Code inside `src/sim/` MUST NOT import `three`, `window`, or DOM APIs so `vitest` runs deterministically in Node.
- **Coordinate System Lock**: Three.js vehicle forward is `-Z`, `+Y` up, `+X` right; rail top surface is `y = 0.000 m`; Indian Broad Gauge inner spacing is `1.676 m`.
- **Single Asset Codepath**: Procedural `.glb` files and Blender 4.2 LTS `.glb` exports MUST export identical node names & pivot origins (enforced by `scripts/verify_glb_contract.mjs`).
- **Blender 4.x Strictness**: No removed 3.x APIs (`use_auto_smooth`, `auto_smooth_angle`, `export_colors`, legacy Principled BSDF sockets). Always run `bmesh.ops.recalc_face_normals`.
- **glTF Optimizer Pivot Safety**: Always invoke `@gltf-transform/cli` with `--flatten false --join false` and `meshopt` compression so articulated pivots survive.
- **Mobile VRAM & FPS Budget (Dimensity 6020 / Mali-G57)**: `<= 120k` active tris, `<= 150` draw calls, `<= 128 MB` texture VRAM, and ONLY 1 occupied coach interior + adjacent doorway visible at once.
