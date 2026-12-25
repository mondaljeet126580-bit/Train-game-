import * as THREE from 'three';
import type { AssetLoader } from '@assets/assetLoader';
import type { FloatingOrigin } from '@world/floatingOrigin';
import { evaluateTrackPose } from '@world/trackMath';
import { STATIONS } from '@world/routeData';
import type { SimSnapshot } from '@sim/types';

/**
 * Renders animated Station Master flag/torch exchange, incident obstacles
 * (cattle, fallen tree, boulder, stalled truck/auto), pantograph arc flashes,
 * and hot-axle smoke plumes.
 */
export class CrewAndEffects {
  private readonly parent: THREE.Group;
  private readonly assets: AssetLoader;
  private readonly origin: FloatingOrigin;
  private readonly smStaff: THREE.Group;
  private readonly arcLight: THREE.PointLight;
  private readonly obstacleMeshes = new Map<string, THREE.Group>();
  private readonly smokePuffs: THREE.Mesh[] = [];
  private readonly sparkMesh: THREE.Mesh;

  constructor(parent: THREE.Group, assets: AssetLoader, origin: FloatingOrigin) {
    this.parent = parent;
    this.assets = assets;
    this.origin = origin;

    this.smStaff = assets.instantiate('staff_sm.glb', true);
    parent.add(this.smStaff);

    this.arcLight = new THREE.PointLight(0x88e5ff, 0, 26);
    parent.add(this.arcLight);

    const sparkGeo = new THREE.SphereGeometry(0.28, 6, 6);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xaef6ff });
    this.sparkMesh = new THREE.Mesh(sparkGeo, sparkMat);
    this.sparkMesh.visible = false;
    parent.add(this.sparkMesh);

    const puffGeo = new THREE.SphereGeometry(0.32, 6, 6);
    const puffMat = new THREE.MeshBasicMaterial({ color: 0x50545a, transparent: true, opacity: 0.52 });
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(puffGeo, puffMat);
      m.visible = false;
      parent.add(m);
      this.smokePuffs.push(m);
    }
  }

  update(snap: SimSnapshot, locoGroup: THREE.Group, coachGroups: THREE.Group[], tSec: number): void {
    // 1. Platform Station Master flag / night torch
    const nextStn = STATIONS.find((s) => s.sEnd >= snap.physics.s - 30);
    if (nextStn && Math.abs(nextStn.sStart - snap.physics.s) < 900) {
      const p = evaluateTrackPose(nextStn.sStart + 45, 'DN_MAIN', -3.0);
      const gp = this.origin.toGpu(p.x, p.y + 0.84, p.z);
      this.smStaff.visible = true;
      this.smStaff.position.set(gp.x, gp.y, gp.z);
      this.smStaff.rotation.y = p.yaw + Math.PI * 0.5;
      const gFlag = this.smStaff.getObjectByName('Flag_Green');
      const rFlag = this.smStaff.getObjectByName('Flag_Red');
      const torch = this.smStaff.getObjectByName('Torch_Mesh');
      const arm = this.smStaff.getObjectByName('Arm_Flag');
      const isNight = snap.scenario.timeOfDay === 'NIGHT' || snap.scenario.timeOfDay === 'DUSK';
      const showRed = snap.smFlagState === 'RED';
      if (gFlag) gFlag.visible = !showRed && !isNight;
      if (rFlag) rFlag.visible = showRed && !isNight;
      if (torch) torch.visible = isNight;
      if (arm) arm.rotation.z = showRed ? Math.sin(tSec * 9) * 0.7 : 0.2 + Math.sin(tSec * 2) * 0.12;
    } else {
      this.smStaff.visible = false;
    }

    // 2. Pantograph electric arc flashover & rain sparks
    locoGroup.updateWorldMatrix(true, false);
    const pantoWorld = new THREE.Vector3(0, 5.5, -5.85);
    locoGroup.localToWorld(pantoWorld);
    const arc = Math.max(snap.ohe.arcFlashIntensity, snap.ohe.sparkIntensity * 0.55);
    this.arcLight.position.copy(pantoWorld);
    this.arcLight.intensity = arc * 22;
    this.sparkMesh.visible = arc > 0.25;
    this.sparkMesh.position.copy(pantoWorld);
    this.sparkMesh.scale.setScalar(0.5 + arc * 1.9);

    // 3. Obstacles & Hot Axle smoke
    const liveIds = new Set<string>();
    let smokeActive = false;
    let smokePos = new THREE.Vector3();

    for (const inc of snap.activeIncidents) {
      if (inc.type === 'TRACK_OBSTRUCTION' || inc.type === 'LC_GATE_HAZARD') {
        liveIds.add(inc.id);
        let mesh = this.obstacleMeshes.get(inc.id);
        if (!mesh) {
          const pack = this.assets.instantiate('obstacle_pack.glb');
          const key =
            inc.subKind === 'FALLEN_TREE' ? 'FallenTree' :
            inc.subKind === 'BOULDER' ? 'Boulder' :
            inc.subKind === 'TRUCK' ? 'StalledTruck' :
            inc.subKind === 'AUTO' ? 'StalledAuto' :
            'Cattle';
          mesh = new THREE.Group();
          const chosen = pack.getObjectByName(key);
          if (chosen) mesh.add(chosen);
          this.parent.add(mesh);
          this.obstacleMeshes.set(inc.id, mesh);
        }
        const p = evaluateTrackPose(inc.s, inc.trackId ?? snap.physics.trackId);
        const gp = this.origin.toGpu(p.x, p.y, p.z);
        mesh.position.set(gp.x, gp.y, gp.z);
        mesh.rotation.y = p.yaw;
      } else if (inc.type === 'HOT_AXLE_SMOKE') {
        const cGrp = coachGroups[inc.coachIndex];
        if (cGrp) {
          cGrp.updateWorldMatrix(true, true);
          const em = cGrp.getObjectByName('HotAxle_Emitter_F') ?? cGrp;
          em.getWorldPosition(smokePos);
          smokeActive = true;
        }
      }
    }

    // Cleanup resolved obstacle meshes
    for (const [id, mesh] of this.obstacleMeshes.entries()) {
      if (!liveIds.has(id)) {
        this.parent.remove(mesh);
        this.obstacleMeshes.delete(id);
      }
    }

    // Animate smoke puffs rising from hot axle
    for (let i = 0; i < this.smokePuffs.length; i++) {
      const m = this.smokePuffs[i];
      m.visible = smokeActive;
      if (smokeActive) {
        const phase = (tSec * 1.4 + i / this.smokePuffs.length) % 1;
        m.position.set(
          smokePos.x + Math.sin(tSec * 3 + i) * 0.35,
          smokePos.y + phase * 3.8,
          smokePos.z + phase * 2.2,
        );
        m.scale.setScalar(0.5 + phase * 1.9);
      }
    }
  }
}
