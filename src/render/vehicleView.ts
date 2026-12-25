import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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
  private coachLodMeshes: Array<THREE.Mesh | null> = [];
  private aiMeshes = new Map<string, THREE.Group>();
  private wheelAngle = 0;
  private lastDduTime = -1;
  private readonly coachLodMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.22 });
  private readonly coachLodGeos = new Map<CoachType, THREE.BufferGeometry>();

  private readonly dduCanvas: HTMLCanvasElement;
  private readonly dduCtx: CanvasRenderingContext2D;
  private readonly dduTex: THREE.CanvasTexture;
  private readonly dialTex: THREE.CanvasTexture;
  private readonly dialMat: THREE.MeshStandardMaterial;
  private readonly lvTex: THREE.CanvasTexture;
  private readonly lvMat: THREE.MeshBasicMaterial;
  private readonly coachBoardCache = new Map<string, THREE.MeshBasicMaterial>();

  private readonly coachLedMat: THREE.MeshStandardMaterial;
  private readonly cabLedMat: THREE.MeshStandardMaterial;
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

    this.dialTex = this.createDialAtlasTexture();
    this.dialMat = new THREE.MeshStandardMaterial({
      name: 'MAT_Dial_Atlas_Live',
      map: this.dialTex,
      emissive: new THREE.Color(0xbce8ff),
      emissiveMap: this.dialTex,
      emissiveIntensity: 1.05,
      roughness: 0.25,
      metalness: 0.0,
      toneMapped: false,
    });

    this.lvTex = this.createLvBoardTexture();
    this.lvMat = new THREE.MeshBasicMaterial({ map: this.lvTex, toneMapped: false });

    this.coachLedMat = new THREE.MeshStandardMaterial({
      name: 'MAT_LED_Tube_Coach',
      color: 0xf4f7ff,
      emissive: new THREE.Color(0xfff5e0),
      emissiveIntensity: 0.35,
      roughness: 0.2,
    });
    this.cabLedMat = new THREE.MeshStandardMaterial({
      name: 'MAT_LED_Tube_Cab',
      color: 0xf4f7ff,
      emissive: new THREE.Color(0xfff0d0),
      emissiveIntensity: 0.25,
      roughness: 0.2,
    });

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
    if (this.locoMesh) this.locoGroup.remove(this.locoMesh);
    if (this.cabMesh) this.cabGroup.remove(this.cabMesh);
    for (const c of this.coachGroups) this.parent.remove(c);
    this.coachGroups = [];
    this.coachLodMeshes = [];

    const locoFile =
      locoType === 'WDG4' ? 'wdg4_lod0.glb' : locoType === 'EMU' ? 'emu_lod0.glb' : 'wap7_lod0.glb';
    this.locoMesh = this.assets.instantiate(locoFile, true);
    this.locoGroup.add(this.locoMesh);

    this.cabMesh = this.assets.instantiate('wap7_cab.glb', true);
    this.cabGroup.position.set(0, 1.50, -8.55);
    this.cabGroup.add(this.cabMesh);
    this.locoGroup.add(this.cabGroup);

    const screen = this.cabMesh.getObjectByName('Screen_DDU');
    if (screen instanceof THREE.Mesh) {
      screen.material = new THREE.MeshBasicMaterial({ map: this.dduTex, toneMapped: false });
    }
    this.cabMesh.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || Array.isArray(obj.material)) return;
      if (obj.material.name === 'MAT_Dial_Atlas') {
        const hasEmbeddedTex =
          obj.material instanceof THREE.MeshStandardMaterial && Boolean(obj.material.map);
        if (!hasEmbeddedTex) obj.material = this.dialMat;
      } else if (obj.material.name === 'MAT_LED_Tube') {
        obj.material = this.cabLedMat;
      }
    });

    const boxnMat = new THREE.MeshStandardMaterial({ color: 0x5c3624, metalness: 0.25, roughness: 0.72 });
    const boxnWheelMat = new THREE.MeshStandardMaterial({ color: 0x383d44, metalness: 0.28, roughness: 0.56 });
    let slCount = 0;
    let acCount = 0;
    const trainLabel = locoType === 'EMU' ? 'LOCAL EMU' : locoType === 'WDG4' ? 'FREIGHT' : '12951 EXP';

    for (let i = 0; i < coaches.length; i++) {
      const cType = coaches[i];
      let grp: THREE.Group;
      let lodMesh: THREE.Mesh | null = null;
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

        const code =
          cType === 'SL' ? `S${++slCount}` :
          cType === '3A' ? `B${++acCount}` :
          cType === 'GS' ? 'GS' :
          'SLR';
        const boardMat = this.getCoachBoardMaterial(code, trainLabel);

        grp.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh) || Array.isArray(obj.material)) return;
          if (obj.material.name === 'MAT_LED_Tube') {
            obj.material = this.coachLedMat;
          } else if (obj.material.name === 'MAT_Coach_Board' || /^Coach_(Board|Num)_/.test(obj.name)) {
            const hasTex = obj.material instanceof THREE.MeshStandardMaterial && Boolean(obj.material.map);
            if (!hasTex) obj.material = boardMat;
          } else if (obj.name === 'LV_Board') {
            const hasTex = obj.material instanceof THREE.MeshStandardMaterial && Boolean(obj.material.map);
            if (!hasTex) obj.material = this.lvMat;
          }
        });

        lodMesh = new THREE.Mesh(this.getCoachLodGeometry(cType), this.coachLodMat);
        lodMesh.name = 'Coach_LOD_Proxy';
        lodMesh.visible = false;
        grp.add(lodMesh);
      }
      this.parent.add(grp);
      this.coachGroups.push(grp);
      this.coachLodMeshes.push(lodMesh);
    }

    for (const m of this.aiMeshes.values()) this.parent.remove(m);
    this.aiMeshes.clear();
  }

  update(snap: SimSnapshot, inCabView: boolean, inWalkView: boolean, dt: number, occupiedCoachIdx = 0): void {
    const locoSpec = LOCO_SPECS[snap.scenario.locoType];
    const halfLoco = locoSpec.couplerLengthM * 0.5;
    this.wheelAngle -= (snap.physics.speedMs * dt) / locoSpec.wheelRadiusM;

    const lowLight =
      snap.scenario.timeOfDay === 'NIGHT' ||
      snap.scenario.timeOfDay === 'DUSK' ||
      snap.fogActive ||
      snap.physics.inTunnel;
    const coachLedOn = lowLight || snap.controls.cabLightOn;
    this.coachLedMat.emissiveIntensity = coachLedOn ? 2.6 : 0.25;
    this.cabLedMat.emissiveIntensity = coachLedOn ? 2.2 : 0.18;
    this.dialMat.emissiveIntensity = lowLight ? 1.85 : 1.05;
    this.cabLight.intensity = lowLight ? 13 : snap.controls.cabLightOn ? 10 : 5.2;

    if (inWalkView && this.coachGroups[occupiedCoachIdx]) {
      const host = this.coachGroups[occupiedCoachIdx];
      if (this.interiorLight.parent !== host) host.add(this.interiorLight);
      this.interiorLight.position.set(0, 3.25, 0);
      this.interiorLight.intensity = coachLedOn ? 24 : 11;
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

    // In seated CAB view, hide exterior loco shell/headlight/stripe/bogie/panto meshes that would
    // clip inside the cab or waste draw calls behind the driver — leaving only Wiper_L & Wiper_R!
    this.cabGroup.visible = inCabView;
    if (this.cabMesh) {
      const lpCrew = this.cabMesh.getObjectByName('Crew_LP');
      if (lpCrew) lpCrew.visible = !inCabView;
    }
    if (this.locoMesh) {
      const body = this.locoMesh.getObjectByName('Body');
      if (body) {
        for (const ch of body.children) {
          ch.visible = !inCabView || ch.name === 'Wiper_L' || ch.name === 'Wiper_R';
        }
      }
      const bf = this.locoMesh.getObjectByName('Bogie_F');
      const br = this.locoMesh.getObjectByName('Bogie_R');
      if (bf) bf.visible = !inCabView;
      if (br) br.visible = !inCabView;
    }

    const headOn = snap.controls.headlightOn || snap.physics.inTunnel || snap.weather === 'FOG';
    const flashAlert =
      snap.brakes.emergencyActive ||
      snap.brakes.acpActiveCoach !== null ||
      snap.activeIncidents.some((inc) => inc.active) ||
      snap.fogActive ||
      snap.controls.hornHigh;

    if (this.locoMesh) {
      if (!inCabView) {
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
          pantoR.position.x = snap.ohe.wireStaggerX * ratio * 0.45;
        }
        const hlIntensity = headOn ? 4.2 : 0.35;
        for (const hName of ['Headlight_Twin_F', 'Headlight_Twin_R']) {
          const hl = this.locoMesh.getObjectByName(hName);
          if (hl instanceof THREE.Mesh && hl.material instanceof THREE.MeshStandardMaterial) {
            hl.material.emissiveIntensity = hlIntensity;
          }
        }
        const flashBlink = flashAlert && Math.floor(snap.timeSec * 4.5) % 2 === 0;
        for (const fName of ['Flasher_Lamp_F', 'Flasher_Lamp_R']) {
          const fl = this.locoMesh.getObjectByName(fName);
          if (fl instanceof THREE.Mesh && fl.material instanceof THREE.MeshStandardMaterial) {
            fl.material.emissive.setHex(flashBlink ? 0xffae00 : 0x2b1802);
            fl.material.emissiveIntensity = flashBlink ? 5.0 : 0.15;
          }
        }
      }
      const wiperAngle = snap.controls.wipersOn ? Math.sin(snap.timeSec * 4.5) * 0.65 : 0;
      const wl = this.locoMesh.getObjectByName('Wiper_L');
      const wr = this.locoMesh.getObjectByName('Wiper_R');
      if (wl) wl.rotation.z = wiperAngle;
      if (wr) wr.rotation.z = wiperAngle;
    }

    this.headlightBeam.intensity = headOn ? 26 : 0;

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

    // 3. Position every trailing LHB / BOXN coach along the spline + smart distance LOD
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

      // In seated CAB view trailing coaches are behind the windshield -> hide cleanly (saves ~100 DC if frustum misses)
      if (inCabView) {
        grp.visible = false;
        continue;
      }
      grp.visible = true;

      // Smart mobile draw-call LOD for trailing coaches in Exterior / Trackside / Overhead
      const nearHero = inWalkView ? Math.abs(i - occupiedCoachIdx) <= 1 : i < 2;
      const useLodProxy =
        !inWalkView &&
        !nearHero &&
        !snap.controls.doorsOpen &&
        cType !== 'SLR' &&
        snap.brakes.acpActiveCoach !== i;
      const lodMesh = this.coachLodMeshes[i];
      const shell = grp.getObjectByName('Shell_Ext');
      const bf = grp.getObjectByName('Bogie_F');
      const br = grp.getObjectByName('Bogie_R');

      if (lodMesh) lodMesh.visible = useLodProxy;
      if (useLodProxy) {
        if (shell) shell.visible = false;
        if (bf) bf.visible = false;
        if (br) br.visible = false;
        continue;
      }

      if (inWalkView) {
        if (shell) shell.visible = nearHero;
        if (bf) bf.visible = nearHero;
        if (br) br.visible = nearHero;
      } else {
        if (shell) shell.visible = true;
        if (bf) bf.visible = true;
        if (br) br.visible = true;
      }

      const showDetailWheels = nearHero;
      const showDoors = nearHero || snap.controls.doorsOpen;
      const showGangways = nearHero || inWalkView;

      for (let w = 1; w <= 4; w++) {
        const wm = grp.getObjectByName(`Wheel_0${w}`);
        if (wm) {
          wm.visible = showDetailWheels;
          if (showDetailWheels) wm.rotation.x = this.wheelAngle * (0.546 / 0.4575);
        }
      }
      for (const dn of ['Door_FL', 'Door_FR', 'Door_RL', 'Door_RR']) {
        const d = grp.getObjectByName(dn);
        if (d) {
          d.visible = showDoors;
          if (showDoors) d.rotation.y = dn.endsWith('L') ? -doorOffset : doorOffset;
        }
      }
      for (const gwn of ['Gangway_F', 'Gangway_R']) {
        const gw = grp.getObjectByName(gwn);
        if (gw) gw.visible = showGangways;
      }

      if (inWalkView && i === occupiedCoachIdx) {
        for (let f = 1; f <= 8; f++) {
          const fm = grp.getObjectByName(`Fan_0${f}`);
          if (fm) fm.rotation.y += dt * 7;
        }
      }
      const acpLamp = grp.getObjectByName('ACP_Flasher_Lamp');
      if (acpLamp && acpLamp instanceof THREE.Mesh && acpLamp.material instanceof THREE.MeshStandardMaterial) {
        const lit = snap.brakes.acpActiveCoach === i && Math.floor(snap.timeSec * 5) % 2 === 0;
        acpLamp.visible = nearHero || snap.brakes.acpActiveCoach === i;
        acpLamp.material.emissive.setHex(lit ? 0xff9900 : 0x151002);
        acpLamp.material.emissiveIntensity = lit ? 4 : 0;
      }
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
      'wap7_lod2.glb';
    const loco = this.assets.instantiate(locoFile);
    grp.add(loco);
    const coachColor =
      ai.name.includes('Vande Bharat') ? 0xf1f5f9 :
      ai.locoType === 'WDG4' ? 0x5c3624 :
      ai.locoType === 'EMU' ? 0x6b2f6a :
      0xb91c1c;
    const carMat = new THREE.MeshStandardMaterial({ color: coachColor, roughness: 0.45, metalness: 0.2 });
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

  private createDialAtlasTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#09131f';
    ctx.fillRect(0, 0, 512, 256);

    const specs: Array<[number, number, string, string, string, number, number]> = [
      [0, 0, 'SPEED', 'KM/H', '#38bdf8', 160, 40],
      [1, 0, 'BP', 'kg/cm²', '#facc15', 10, 2],
      [2, 0, 'FP', 'kg/cm²', '#34d399', 10, 2],
      [0, 1, 'MR', 'kg/cm²', '#e2e8f0', 12, 3],
      [1, 1, 'BC', 'kg/cm²', '#f87171', 10, 2],
      [2, 1, 'OHE', 'kV', '#4ade80', 30, 10],
    ];
    const cw = 512 / 3;
    const ch = 128;

    for (const [col, canvasRow, label, unit, accent, maxVal, step] of specs) {
      const cx = (col + 0.5) * cw;
      const cy = (canvasRow + 0.5) * ch;
      const r = 54;

      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      grad.addColorStop(0, '#16314c');
      grad.addColorStop(1, '#050c14');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 4;
      ctx.stroke();

      const totalTicks = 20;
      for (let i = 0; i <= totalTicks; i++) {
        const frac = i / totalTicks;
        const ang = -Math.PI * 0.5 - (Math.PI * 0.72 - frac * Math.PI * 1.44);
        const major = i % 2 === 0;
        const r0 = major ? r - 12 : r - 7;
        ctx.strokeStyle = frac >= 0.8 ? '#ef4444' : accent;
        ctx.lineWidth = major ? 2.5 : 1.2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
        ctx.lineTo(cx + Math.cos(ang) * (r - 3), cy + Math.sin(ang) * (r - 3));
        ctx.stroke();
      }

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let v = 0; v <= maxVal; v += step) {
        const frac = v / maxVal;
        const ang = -Math.PI * 0.5 - (Math.PI * 0.72 - frac * Math.PI * 1.44);
        ctx.fillText(String(v), cx + Math.cos(ang) * (r - 22), cy + Math.sin(ang) * (r - 22));
      }

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px monospace';
      ctx.fillText(label, cx, cy - 8);
      ctx.fillStyle = accent;
      ctx.font = 'bold 11px monospace';
      ctx.fillText(unit, cx, cy + 23);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = true;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    return tex;
  }

  private getCoachBoardMaterial(coachCode: string, trainLabel: string): THREE.MeshBasicMaterial {
    const key = `${trainLabel}|${coachCode}`;
    const existing = this.coachBoardCache.get(key);
    if (existing) return existing;

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#0c3b6e';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 60);

    ctx.fillStyle = '#facc15';
    ctx.fillRect(6, 6, 68, 52);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(coachCode, 40, 34);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(trainLabel, 162, 23);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('KYN ↔ BNJ · LHB', 162, 46);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    this.coachBoardCache.set(key, mat);
    return mat;
  }

  private createLvBoardTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 118, 118);
    ctx.beginPath();
    ctx.moveTo(10, 10);
    ctx.lineTo(118, 118);
    ctx.moveTo(118, 10);
    ctx.lineTo(10, 118);
    ctx.stroke();

    ctx.fillStyle = '#facc15';
    ctx.fillRect(28, 36, 72, 56);
    ctx.lineWidth = 5;
    ctx.strokeRect(28, 36, 72, 56);
    ctx.fillStyle = '#09090b';
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LV', 64, 67);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    return tex;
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

  private getCoachLodGeometry(cType: CoachType): THREE.BufferGeometry {
    const existing = this.coachLodGeos.get(cType);
    if (existing) return existing;

    const addPart = (w: number, h: number, d: number, y: number, z: number, hex: number) => {
      const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
      g.translate(0, y, z);
      const col = new THREE.Color(hex);
      const arr = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < g.attributes.position.count; i++) {
        arr[i * 3] = col.r;
        arr[i * 3 + 1] = col.g;
        arr[i * 3 + 2] = col.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      return g;
    };

    const stripeHex = cType === '3A' ? 0x1f7580 : cType === 'SL' ? 0xc7ccd4 : 0xf2c714;
    const parts = [
      addPart(3.16, 0.44, 23.54, 0.96, 0, 0x383d44), // underframe + bogie skirt
      addPart(3.24, 2.54, 23.54, 2.59, 0, 0xc21c1a), // LHB red shell
      addPart(3.28, 0.24, 23.40, 2.04, 0, stripeHex), // class stripe
      addPart(3.28, 0.78, 19.60, 2.70, 0, 0x364f60), // tinted window band
      addPart(3.20, 0.24, 23.54, 3.98, 0, 0xc7ccd4), // silver roof
      addPart(1.10, 2.04, 0.56, 2.34, -11.98, 0x1a1c20), // front gangway
    ];
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    if (!merged) throw new Error(`Failed to merge LOD proxy for ${cType}`);
    this.coachLodGeos.set(cType, merged);
    return merged;
  }
}

