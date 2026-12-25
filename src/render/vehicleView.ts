import * as THREE from 'three';
import type { AssetLoader } from '@assets/assetLoader';
import type { FloatingOrigin } from '@world/floatingOrigin';
import { evaluateVehiclePose } from '@world/trackMath';
import { COACH_SPECS, LOCO_SPECS } from '@sim/locoSpecs';
import type { AiTrainSnapshot, CoachType, LocoType, SimSnapshot } from '@sim/types';

export class VehicleView {
  public readonly locoGroup = new THREE.Group();
  public readonly cabGroup = new THREE.Group();
  public coachGroups: THREE.Group[] = [];
  private readonly parent: THREE.Group;
  private readonly assets: AssetLoader;
  private readonly origin: FloatingOrigin;

  private locoMesh: THREE.Group | null = null;
  private cabMesh: THREE.Group | null = null;
  private aiMeshes = new Map<string, THREE.Group>();
  private wheelAngle = 0;
  private lastDduTime = -1;
  private readonly dduCanvas: HTMLCanvasElement;
  private readonly dduCtx: CanvasRenderingContext2D;
  private readonly dduTex: THREE.CanvasTexture;
  private readonly headlightBeam: THREE.SpotLight;
  private readonly interiorLight: THREE.PointLight;
  private readonly cabLight: THREE.PointLight;

  constructor(parent: THREE.Group, assets: AssetLoader, origin: FloatingOrigin) {
    this.parent = parent;
    this.assets = assets;
    this.origin = origin;

    this.dduCanvas = document.createElement('canvas');
    this.dduCanvas.width = 256;
    this.dduCanvas.height = 170;
    this.dduCtx = this.dduCanvas.getContext('2d')!;
    this.dduTex = new THREE.CanvasTexture(this.dduCanvas);
    this.dduTex.colorSpace = THREE.SRGBColorSpace;

    this.headlightBeam = new THREE.SpotLight(0xfff1c9, 0, 120, Math.PI / 5.5, 0.45, 1.1);
    this.headlightBeam.position.set(0, 3.4, -10.5);
    this.headlightBeam.target.position.set(0, 0.2, -55);

    this.interiorLight = new THREE.PointLight(0xfff1d6, 16, 26, 0.9);
    this.interiorLight.visible = false;
    this.parent.add(this.interiorLight);

    this.cabLight = new THREE.PointLight(0xffe9c2, 10, 8, 1.0);
    this.cabLight.position.set(0, 1.9, 0.1);
    this.cabGroup.add(this.cabLight);

    this.locoGroup.add(this.headlightBeam, this.headlightBeam.target);
    this.parent.add(this.locoGroup);
  }

  buildPlayerConsist(locoType: LocoType, coaches: CoachType[]): void {
    // Clean old loco & coaches
    if (this.locoMesh) this.locoGroup.remove(this.locoMesh);
    if (this.cabMesh) this.cabGroup.remove(this.cabMesh);
    for (const c of this.coachGroups) this.parent.remove(c);
    this.coachGroups = [];

    const locoFile =
      locoType === 'WDG4' ? 'wdg4_lod0.glb' : locoType === 'EMU' ? 'emu_lod0.glb' : 'wap7_lod0.glb';
    this.locoMesh = this.assets.instantiate(locoFile, true);
    this.locoGroup.add(this.locoMesh);

    // Interactive 3D Cab attached cleanly inside loco nose
    this.cabMesh = this.assets.instantiate('wap7_cab.glb', true);
    this.cabGroup.position.set(0, 1.50, -8.55);
    this.cabGroup.add(this.cabMesh);
    this.locoGroup.add(this.cabGroup);

    // Bind live CanvasTexture onto Screen_DDU
    const screen = this.cabMesh.getObjectByName('Screen_DDU');
    if (screen instanceof THREE.Mesh) {
      screen.material = new THREE.MeshBasicMaterial({ map: this.dduTex });
    }

    // Build LHB / BOXN coach rake
    const boxnMat = new THREE.MeshStandardMaterial({ color: 0x5c3624, metalness: 0.4, roughness: 0.72 });
    const boxnWheelMat = new THREE.MeshStandardMaterial({ color: 0x2b2f35, metalness: 0.7, roughness: 0.4 });
    for (let i = 0; i < coaches.length; i++) {
      const cType = coaches[i];
      let grp: THREE.Group;
      if (cType === 'BOXN') {
        grp = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(3.15, 2.35, 10.6), boxnMat);
        body.position.y = 2.15;
        const frame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.35, 10.9), boxnWheelMat);
        frame.position.y = 0.85;
        grp.add(body, frame);
      } else {
        const fname =
          cType === '3A' ? 'lhb_3a.glb' :
          cType === 'GS' ? 'lhb_gs.glb' :
          cType === 'SLR' ? 'lhb_slr.glb' :
          'lhb_sl.glb';
        grp = this.assets.instantiate(fname, cType === 'SLR');
      }
      this.parent.add(grp);
      this.coachGroups.push(grp);
    }

    // Clear AI cache on scenario reload
    for (const m of this.aiMeshes.values()) this.parent.remove(m);
    this.aiMeshes.clear();
  }

  update(snap: SimSnapshot, inCabView: boolean, inWalkView: boolean, dt: number, occupiedCoachIdx = 0): void {
    const locoSpec = LOCO_SPECS[snap.scenario.locoType];
    const halfLoco = locoSpec.couplerLengthM * 0.5;
    this.wheelAngle -= (snap.physics.speedMs * dt) / locoSpec.wheelRadiusM;

    if (inWalkView && this.coachGroups[occupiedCoachIdx]) {
      const host = this.coachGroups[occupiedCoachIdx];
      if (this.interiorLight.parent !== host) host.add(this.interiorLight);
      this.interiorLight.position.set(0, 3.25, 0);
      this.interiorLight.visible = true;
    } else {
      this.interiorLight.visible = false;
    }

    // 1. Place Locomotive using bogie-pair curve pose & Floating Origin
    const locoPose = evaluateVehiclePose(snap.physics.s - halfLoco, 12.6, snap.physics.trackId);
    const lGpu = this.origin.toGpu(locoPose.x, locoPose.y, locoPose.z);
    this.locoGroup.position.set(lGpu.x, lGpu.y, lGpu.z);
    this.locoGroup.rotation.order = 'YXZ';
    this.locoGroup.rotation.set(locoPose.pitch, locoPose.yaw, locoPose.cantRoll);

    // Hide exterior loco shell faces in seated cab view for clean windshield view
    this.cabGroup.visible = inCabView;
    if (this.locoMesh) {
      const shell = this.locoMesh.getObjectByName('Shell_Upper');
      const glass = this.locoMesh.getObjectByName('Cab_Glass');
      if (shell) shell.visible = !inCabView;
      if (glass) glass.visible = !inCabView;
    }

    // Rotate wheelsets + animate pantograph + wipers + headlight beam
    if (this.locoMesh) {
      for (let i = 1; i <= 6; i++) {
        const w = this.locoMesh.getObjectByName(`Wheel_0${i}`);
        if (w) w.rotation.x = this.wheelAngle;
      }
      const pantoR = this.locoMesh.getObjectByName('Panto_R') ?? this.locoMesh.getObjectByName('Panto_M');
      if (pantoR) {
        const ratio = snap.ohe.pantographHeightRatio;
        const lower = pantoR.getObjectByName('LowerArm');
        const upper = pantoR.getObjectByName('UpperArm');
        if (lower) lower.rotation.x = (1 - ratio) * -0.58;
        if (upper) upper.rotation.x = (1 - ratio) * 1.16;
        // Track wire zigzag stagger laterally!
        pantoR.position.x = snap.ohe.wireStaggerX * ratio * 0.45;
      }
      const wiperAngle = snap.controls.wipersOn ? Math.sin(snap.timeSec * 4.5) * 0.65 : 0;
      const wl = this.locoMesh.getObjectByName('Wiper_L');
      const wr = this.locoMesh.getObjectByName('Wiper_R');
      if (wl) wl.rotation.z = wiperAngle;
      if (wr) wr.rotation.z = wiperAngle;
    }

    const headOn = snap.controls.headlightOn || snap.physics.inTunnel || snap.weather === 'FOG';
    this.headlightBeam.intensity = headOn ? 24 : 0;

    // 2. Animate interactive 3D cab levers, needles, lamps & DDU (10 Hz throttle!)
    if (inCabView && this.cabMesh) {
      const levTe = this.cabMesh.getObjectByName('Lever_TEBE');
      const levRev = this.cabMesh.getObjectByName('Lever_Reverser');
      const vA9 = this.cabMesh.getObjectByName('Valve_A9');
      const vSa9 = this.cabMesh.getObjectByName('Valve_SA9');
      if (levTe) levTe.rotation.x = -snap.controls.throttle * 0.52;
      if (levRev) levRev.rotation.x = -snap.controls.reverser * 0.45;
      if (vA9) vA9.rotation.y = -snap.controls.a9Position * 0.62;
      if (vSa9) vSa9.rotation.y = -snap.controls.sa9Position * 0.62;

      const speedKmh = Math.abs(snap.physics.speedMs) * 3.6;
      this.setNeedle('Needle_Speed', speedKmh / 160);
      this.setNeedle('Needle_BP', snap.brakes.bpLoco / 10);
      this.setNeedle('Needle_FP', snap.brakes.fpLoco / 10);
      this.setNeedle('Needle_MR', snap.brakes.mrPressure / 12);
      this.setNeedle('Needle_BC', snap.brakes.bcLoco / 10);
      this.setNeedle('Needle_KV', snap.ohe.locoVoltageKv / 30);

      const fan = this.cabMesh.getObjectByName('Cab_Fan');
      if (fan) fan.rotation.y += dt * 10;

      // Subtle cab micro-shake from speed + adjacent Express slipstream
      const shake =
        snap.passbyShake * 0.035 +
        (speedKmh > 40 ? Math.min(0.012, (speedKmh - 40) * 0.00012) : 0);
      this.cabGroup.position.x = Math.sin(snap.timeSec * 31) * shake;
      this.cabGroup.position.y = 1.5 + Math.cos(snap.timeSec * 23) * shake * 0.6;

      this.setLamp('Lamp_VCD', snap.brakes.vcdWarn ? 0xffaa00 : 0x111111, snap.brakes.vcdWarn ? 4 : 0);
      this.setLamp('Lamp_DJ', snap.controls.vcbClosed ? 0x10b981 : 0xef4444, 3);
      this.setLamp('Lamp_LSSlip', snap.physics.wheelSlipActive ? 0xffaa00 : 0x111111, snap.physics.wheelSlipActive ? 4 : 0);
      this.setLamp('Lamp_Panto', snap.controls.pantographUp ? 0x10b981 : 0x111111, 2.5);

      if (snap.timeSec - this.lastDduTime >= 0.1) {
        this.lastDduTime = snap.timeSec;
        this.drawDduScreen(snap);
      }
    }

    // 3. Position every trailing LHB / BOXN coach along the spline
    let cursorS = snap.physics.s - locoSpec.couplerLengthM;
    const doorOffset = snap.controls.doorsOpen ? 0.55 : 0;

    for (let i = 0; i < this.coachGroups.length; i++) {
      const cType = snap.scenario.coachTypes[i];
      const len = COACH_SPECS[cType].lengthM;
      const centerS = cursorS - len * 0.5;
      cursorS -= len;

      const pose = evaluateVehiclePose(centerS, cType === 'BOXN' ? 6.8 : 14.9, snap.physics.trackId);
      const gp = this.origin.toGpu(pose.x, pose.y, pose.z);
      const grp = this.coachGroups[i];
      grp.position.set(gp.x, gp.y, gp.z);
      grp.rotation.order = 'YXZ';
      grp.rotation.set(pose.pitch, pose.yaw, pose.cantRoll);

      for (let w = 1; w <= 4; w++) {
        const wm = grp.getObjectByName(`Wheel_0${w}`);
        if (wm) wm.rotation.x = this.wheelAngle * (0.546 / 0.4575);
      }
      // Open/close vestibule side doors
      for (const dn of ['Door_FL', 'Door_FR', 'Door_RL', 'Door_RR']) {
        const d = grp.getObjectByName(dn);
        if (d) d.rotation.y = dn.endsWith('L') ? -doorOffset : doorOffset;
      }
      // Spin ceiling fans in occupied coach during Walk mode
      if (inWalkView) {
        for (let f = 1; f <= 8; f++) {
          const fm = grp.getObjectByName(`Fan_0${f}`);
          if (fm) fm.rotation.y += dt * 7;
        }
      }
      // ACP flasher lamp blinking
      const acpLamp = grp.getObjectByName('ACP_Flasher_Lamp');
      if (acpLamp && acpLamp instanceof THREE.Mesh && acpLamp.material instanceof THREE.MeshStandardMaterial) {
        const lit = snap.brakes.acpActiveCoach === i && Math.floor(snap.timeSec * 5) % 2 === 0;
        acpLamp.material.emissive.setHex(lit ? 0xff9900 : 0x151002);
        acpLamp.material.emissiveIntensity = lit ? 4 : 0;
      }
      // Guard SLR blinking red tail lamp
      if (cType === 'SLR') {
        const tail = grp.getObjectByName('Tail_Lamp_Mesh');
        if (tail && tail instanceof THREE.Mesh && tail.material instanceof THREE.MeshStandardMaterial) {
          const blink = Math.floor(snap.timeSec * 2) % 2 === 0;
          tail.material.emissive.setHex(blink ? 0xff1111 : 0x330505);
          tail.material.emissiveIntensity = blink ? 4.5 : 0.4;
        }
      }
    }

    // 4. Render nearby AI trains (distance LOD culling!)
    this.updateAiFleet(snap.aiTrains, snap.physics.s);
  }

  private updateAiFleet(aiTrains: AiTrainSnapshot[], playerS: number): void {
    for (const ai of aiTrains) {
      const dist = Math.abs(ai.s - playerS);
      let grp = this.aiMeshes.get(ai.id);
      if (dist > 1350) {
        if (grp) grp.visible = false;
        continue;
      }
      if (!grp) {
        grp = this.buildAiConsist(ai);
        this.parent.add(grp);
        this.aiMeshes.set(ai.id, grp);
      }
      grp.visible = true;
      const pose = evaluateVehiclePose(ai.s, 12.6, ai.trackId);
      const gp = this.origin.toGpu(pose.x, pose.y, pose.z);
      grp.position.set(gp.x, gp.y, gp.z);
      grp.rotation.order = 'YXZ';
      grp.rotation.set(pose.pitch, pose.yaw + (ai.direction === -1 ? Math.PI : 0), 0);
    }
  }

  private buildAiConsist(ai: AiTrainSnapshot): THREE.Group {
    const grp = new THREE.Group();
    const locoFile =
      ai.locoType === 'WDG4' ? 'wdg4_lod0.glb' :
      ai.locoType === 'EMU' ? 'emu_lod0.glb' :
      'wap7_lod1.glb';
    const loco = this.assets.instantiate(locoFile);
    grp.add(loco);
    // Low-cost shell-only trailing cars for dense AI traffic within Mali-G57 budget
    const coachColor =
      ai.name.includes('Vande Bharat') ? 0xf1f5f9 :
      ai.locoType === 'WDG4' ? 0x5c3624 :
      ai.locoType === 'EMU' ? 0x6b2f6a :
      0xb91c1c;
    const carMat = new THREE.MeshStandardMaterial({ color: coachColor, roughness: 0.45, metalness: 0.25 });
    const count = Math.min(6, ai.coaches);
    const carGeo = new THREE.BoxGeometry(3.2, 2.7, 21.5);
    const inst = new THREE.InstancedMesh(carGeo, carMat, count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      dummy.position.set(0, 2.55, 22.5 + i * 22.8);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    grp.add(inst);
    return grp;
  }

  private setNeedle(name: string, normalized: number): void {
    const n = this.cabMesh?.getObjectByName(name);
    if (!n) return;
    const clamped = Math.max(0, Math.min(1, normalized));
    n.rotation.z = Math.PI * 0.72 - clamped * Math.PI * 1.44;
  }

  private setLamp(name: string, colorHex: number, intensity: number): void {
    const obj = this.cabMesh?.getObjectByName(name);
    if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
      obj.material.emissive.setHex(colorHex);
      obj.material.emissiveIntensity = intensity;
    }
  }

  private drawDduScreen(snap: SimSnapshot): void {
    const ctx = this.dduCtx;
    ctx.fillStyle = '#071422';
    ctx.fillRect(0, 0, 256, 170);
    ctx.strokeStyle = '#1e3a5f';
    ctx.lineWidth = 3;
    ctx.strokeRect(3, 3, 250, 164);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`DDU · ${snap.scenario.trainNumber} · ${snap.scenario.locoType}`, 12, 24);

    const kmh = (Math.abs(snap.physics.speedMs) * 3.6).toFixed(0);
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 34px monospace';
    ctx.fillText(`${kmh} km/h`, 12, 66);

    ctx.fillStyle = snap.ohe.locoVoltageKv > 17 ? '#34d399' : '#ef4444';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(`OHE ${snap.ohe.locoVoltageKv.toFixed(1)} kV`, 12, 94);
    ctx.fillStyle = snap.controls.vcbClosed ? '#34d399' : '#ef4444';
    ctx.fillText(`DJ ${snap.controls.vcbClosed ? 'CLOSED' : 'OPEN'}`, 148, 94);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '13px monospace';
    ctx.fillText(`TE: ${snap.physics.tractiveEffortKn.toFixed(0)} kN`, 12, 122);
    ctx.fillText(`BP: ${snap.brakes.bpLoco.toFixed(1)}  BC: ${snap.brakes.bcLoco.toFixed(1)}`, 12, 144);
    ctx.fillStyle = snap.physics.wheelSlipActive ? '#fbbf24' : '#64748b';
    ctx.fillText(snap.physics.wheelSlipActive ? 'SLIP!' : `GRD ${snap.physics.currentGradientPermille.toFixed(1)}‰`, 156, 122);
    this.dduTex.needsUpdate = true;
  }
}
