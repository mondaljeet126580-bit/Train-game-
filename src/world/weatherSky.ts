import * as THREE from 'three';
import type { TimeOfDayPreset, WeatherMode } from '@sim/types';

/** Day-Night cycle lighting, sky backdrop, monsoon rain streaks, lightning & dense fog (<180m VTO). */
export class WeatherSkySystem {
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  private readonly scene: THREE.Scene;
  private readonly rainLines: THREE.LineSegments;
  private readonly rainPositions: Float32Array;
  private lightningTimer = 6;
  private lightningFlash = 0;
  private fogObj: THREE.FogExp2;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.hemiLight = new THREE.HemisphereLight(0xdceeff, 0x3b3830, 0.9);
    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 2.0);
    this.sunLight.position.set(45, 70, 35);
    this.fogObj = new THREE.FogExp2(0xbfd4e6, 0.0008);
    scene.fog = this.fogObj;
    scene.add(this.hemiLight, this.sunLight);

    // Tilted rain streak LineSegments (low draw call cost: 1 draw call!)
    const dropCount = 320;
    this.rainPositions = new Float32Array(dropCount * 6);
    for (let i = 0; i < dropCount; i++) {
      const rx = (Math.random() - 0.5) * 34;
      const ry = Math.random() * 18;
      const rz = -Math.random() * 38;
      this.rainPositions[i * 6] = rx;
      this.rainPositions[i * 6 + 1] = ry;
      this.rainPositions[i * 6 + 2] = rz;
      this.rainPositions[i * 6 + 3] = rx - 0.14;
      this.rainPositions[i * 6 + 4] = ry - 1.15;
      this.rainPositions[i * 6 + 5] = rz + 0.45;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xbfd8ef, transparent: true, opacity: 0.45 });
    this.rainLines = new THREE.LineSegments(geo, mat);
    this.rainLines.visible = false;
    scene.add(this.rainLines);
  }

  update(
    weather: WeatherMode,
    timePreset: TimeOfDayPreset,
    inTunnel: boolean,
    camPos: THREE.Vector3,
    dt: number,
  ): void {
    let skyHex = 0x7cb0db;
    let fogHex = 0xaecbe0;
    let sunIntensity = 2.1;
    let hemiIntensity = 0.85;
    let sunCol = 0xfff3d4;

    if (timePreset === 'DAWN') {
      skyHex = 0xd98a5f; fogHex = 0xc99c7c; sunIntensity = 1.4; hemiIntensity = 0.55; sunCol = 0xffba7a;
    } else if (timePreset === 'DUSK') {
      skyHex = 0x5c4760; fogHex = 0x6f596b; sunIntensity = 1.1; hemiIntensity = 0.42; sunCol = 0xff9b6a;
    } else if (timePreset === 'NIGHT') {
      skyHex = 0x09101a; fogHex = 0x0f1826; sunIntensity = 0.18; hemiIntensity = 0.22; sunCol = 0x99b8e6;
    }

    if (weather === 'MONSOON') {
      skyHex = timePreset === 'NIGHT' ? 0x070a10 : 0x4b5664;
      fogHex = timePreset === 'NIGHT' ? 0x0d121a : 0x5b6673;
      sunIntensity *= 0.45;
      this.fogObj.density = 0.0022;
      this.rainLines.visible = !inTunnel;
      this.rainLines.position.copy(camPos);
      // Animate falling streaks
      const pos = this.rainPositions;
      for (let i = 0; i < pos.length; i += 6) {
        pos[i + 1] -= 24 * dt;
        pos[i + 4] -= 24 * dt;
        if (pos[i + 1] < -2) {
          pos[i + 1] += 20;
          pos[i + 4] += 20;
        }
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;

      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 1.0;
        this.lightningTimer = 7 + Math.random() * 11;
      }
      this.lightningFlash = Math.max(0, this.lightningFlash - 3.6 * dt);
      sunIntensity += this.lightningFlash * 3.5;
    } else if (weather === 'FOG') {
      skyHex = timePreset === 'NIGHT' ? 0x161b22 : 0xb9bec2;
      fogHex = timePreset === 'NIGHT' ? 0x1c2128 : 0xc0c5c9;
      sunIntensity *= 0.5;
      // Dense Winter Fog: visibility < 180m!
      this.fogObj.density = 0.0135;
      this.rainLines.visible = false;
    } else {
      this.fogObj.density = 0.00055;
      this.rainLines.visible = false;
    }

    if (inTunnel) {
      skyHex = 0x070709;
      fogHex = 0x0b0b0e;
      this.fogObj.density = 0.022;
      sunIntensity = 0.06;
      hemiIntensity = 0.14;
    }

    this.scene.background = new THREE.Color(skyHex);
    this.fogObj.color.setHex(fogHex);
    this.sunLight.color.setHex(sunCol);
    this.sunLight.intensity = sunIntensity;
    this.hemiLight.intensity = hemiIntensity;
  }
}
