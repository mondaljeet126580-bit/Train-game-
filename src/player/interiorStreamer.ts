import type * as THREE from 'three';

/**
 * Enforces mobile VRAM safety budget:
 * Renders full Interior_Group ONLY for the currently occupied coach + adjacent doorway vestibule.
 * All other coaches show lightweight exterior Shell_Ext only.
 */
export class InteriorStreamer {
  private lastOccupied = -999;

  update(coachGroups: THREE.Group[], occupiedCoachIdx: number, inWalkMode: boolean): void {
    const effectiveIdx = inWalkMode ? occupiedCoachIdx : -99;
    if (effectiveIdx === this.lastOccupied) return;
    this.lastOccupied = effectiveIdx;

    for (let i = 0; i < coachGroups.length; i++) {
      const grp = coachGroups[i];
      const interior = grp.getObjectByName('Interior_Group');
      if (interior) {
        interior.visible = inWalkMode && Math.abs(i - occupiedCoachIdx) <= 0;
      }
      // Hide invisible underframe bogies/wheels on distant coaches during Walk mode (saves ~150 DC!)
      const showBogies = !inWalkMode || Math.abs(i - occupiedCoachIdx) <= 1;
      const bf = grp.getObjectByName('Bogie_F');
      const br = grp.getObjectByName('Bogie_R');
      if (bf) bf.visible = showBogies;
      if (br) br.visible = showBogies;
      // Hide exterior shells of coaches far behind player aisle when inside coach
      const shell = grp.getObjectByName('Shell_Ext');
      if (shell) shell.visible = !inWalkMode || Math.abs(i - occupiedCoachIdx) <= 1;
      const gwF = grp.getObjectByName('Gangway_F');
      const gwR = grp.getObjectByName('Gangway_R');
      if (gwF) gwF.visible = true;
      if (gwR) gwR.visible = true;
    }
  }

  reset(): void {
    this.lastOccupied = -999;
  }
}
