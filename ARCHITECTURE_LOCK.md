# ARCHITECTURE_LOCK.md — Immutable Engineering Contract

## 1. Coordinate System & Scale
- **Broad Gauge**: `1.676 m` inner rail face spacing (`±0.838 m` from track center).
- **Rail Datum**: Top-of-rail surface = `y = 0.000 m`.
- **Track Center Spacing**: `4.725 m` (adjacent main/loop lines).
- **Vehicle Local Forward (Three.js / glTF)**: `-Z` forward, `+Y` up, `+X` right (Blender `Z-up, +Y forward` exported with `export_yup=True`).
- **Running Hand**: Left-hand running; 4-aspect MACLS signals mounted on the **left** side of the track (or overhead gantry on 3/4-line trunks).
- **OHE Wire Height**: Contact wire `5.50 m` nominal (`±0.20 m` stagger zigzag per mast span `54 m`); catenary messenger `6.70 m` at mast, sagging to `6.05 m` mid-span.
- **High-Level Platform**: `0.84 m` above rail top.
- **Canonical World Coordinate**: `s` (`Float64` meters along directed route edge ID).
- **Floating-Origin Recenter Threshold**: `256 m` from GPU `(0,0,0)`.

## 2. Rolling Stock Dimensions
| Class | Body Length | Coupler Length | Width | Floor Height | Bogie Centers | Wheel Ø | Tare / Service Mass | Max Speed |
|---|---|---|---|---|---|---|---|---|
| WAP-7 | `20.562 m` | `21.20 m` | `3.20 m` | `1.35 m` | `12.60 m` | `1.092 m` | `123 t` | `140 km/h` (`130` svc) |
| WDG-4 | `21.24 m` | `22.00 m` | `3.06 m` | `1.38 m` | `13.20 m` | `1.092 m` | `126 t` | `100 km/h` |
| EMU Motor | `20.72 m` | `21.30 m` | `3.66 m` | `1.12 m` | `14.78 m` | `0.952 m` | `46 t` (`390 t` 9-car) | `105 km/h` |
| LHB Coach | `23.54 m` | `24.00 m` | `3.24 m` | `1.32 m` | `14.90 m` | `0.915 m` | `39.5 t` (`44.5 t` loaded) | `160 km/h` (`130` Non-AC) |
| BOXN Wagon | `10.713 m` | `11.50 m` | `3.20 m` | `1.20 m` | `6.79 m` | `1.000 m` | `22.4 t` (`81 t` loaded) | `75–100 km/h` |

## 3. Locked glTF Node Names (Blender 4.x `bpy` === Procedural `.glb`)
- `wap7_lod0.glb` (`lod1`, `lod2`): `Root`, `Body`, `Bogie_F`, `Bogie_R`, `Wheel_01`..`Wheel_06`, `Panto_F`, `Panto_R` (`LowerArm`, `UpperArm`, `CollectorHead`, `Insulators`), `Headlight_Twin_F`, `Headlight_Twin_R`, `Marker_L`, `Marker_R`, `Wiper_L`, `Wiper_R`, `Cab_Glass`, `Cab_Door_L`, `Cab_Door_R`
- `wap7_cab.glb`: `Cab_Root`, `Desk_Main`, `Lever_TEBE`, `Lever_Reverser`, `Valve_A9`, `Valve_SA9`, `Switch_BLDJ`, `Switch_ZPT`, `Switch_Sander`, `Switch_Wiper`, `Switch_Headlight`, `Switch_CabLight`, `Button_Horn_H`, `Button_Horn_L`, `Pedal_VCD`, `Lamp_VCD`, `Lamp_DJ`, `Lamp_LSFI`, `Lamp_LSSlip`, `Lamp_Panto`, `Needle_Speed`, `Needle_BP`, `Needle_FP`, `Needle_MR`, `Needle_BC`, `Needle_KV`, `Screen_DDU`, `Radio_VHF_Handset`, `Crew_LP`, `Crew_ALP`, `Seat_LP`, `Seat_ALP`, `Cab_Fan`, `Cab_Door_Exit`
- `wdg4_lod0.glb`: `Root`, `Body`, `Bogie_F`, `Bogie_R`, `Wheel_01`..`Wheel_06`, `Headlight_Twin_F`, `Headlight_Twin_R`, `Wiper_L`, `Wiper_R`, `Exhaust_Stack`, `Cab_Anchor`
- `emu_lod0.glb`: `Root`, `Body`, `Bogie_F`, `Bogie_R`, `Wheel_01`..`Wheel_04`, `Panto_M` (`LowerArm`, `UpperArm`, `CollectorHead`), `Headlight_Twin_F`, `Wiper_L`, `Wiper_R`, `Door_Sliding_L`, `Door_Sliding_R`, `Cab_Anchor`
- `lhb_sl.glb`, `lhb_3a.glb`, `lhb_gs.glb`, `lhb_slr.glb`: `Root`, `Shell_Ext`, `Interior_Group`, `Bogie_F`, `Bogie_R`, `Wheel_01`..`Wheel_04`, `Gangway_F`, `Gangway_R`, `Door_FL`, `Door_FR`, `Door_RL`, `Door_RR`, `Fan_01`..`Fan_08`, `ACP_Valve_Handle`, `ACP_Flasher_Lamp`, `HotAxle_Emitter_F`, `HotAxle_Emitter_R` (`lhb_slr` adds `Tail_Lamp_Mesh`, `LV_Board`, `Guard_Desk`, `Guard_Flag_Slot`, `Handbrake_Wheel`)
- Infrastructure: `ohe_mast_single.glb`, `ohe_portal_4line.glb`, `ohe_neutral_section.glb`, `board_ns_500m.glb`, `board_ns_250m.glb`, `board_ns_open_dj.glb`, `board_ns_close_dj.glb`, `turnout_1in85.glb` (`Blade_L`, `Blade_R`, `Stretcher_Bar`, `Point_Machine`, `Frog`), `turnout_1in12.glb`, `signal_macls_4a.glb` (`Lens_R`, `Lens_Y1`, `Lens_G`, `Lens_Y2`, `Feather_L1`, `Feather_L2`, `Feather_R1`, `Feather_R2`, `Lens_C`, `Marker_G`, `Marker_A`), `signal_shunt.glb`, `station_mega_kit.glb`, `lc_gate.glb` (`LC_Gate_L`, `LC_Gate_R`, `Warning_Bell`, `Strobe_Lamp`), `obstacle_pack.glb` (`Cattle`, `FallenTree`, `Boulder`, `StalledTruck`, `StalledAuto`), `staff_sm.glb` (`Arm_Flag`, `Flag_Green`, `Flag_Red`, `Torch_Mesh`)

## 4. RDSO Physics & Signalling Constants
- **Gravity**: `9.80665 m/s²`
- **WAP-7**: `4,740 kW`, `322.6 kN` start TE, `180 kN` max regen, Davis `(0.65, 0.0085, 0.00024)` kgf/t (V in km/h)
- **WDG-4**: `3,355 kW`, `520 kN` start TE, 8 notch diesel lag, Davis `(0.85, 0.011, 0.00032)` kgf/t
- **LHB Coach**: Davis `(0.68, 0.009, 0.00018)` kgf/t
- **BOXN Freight**: Davis `(1.10, 0.015, 0.00038)` kgf/t
- **Curve Resistance**: `700 / R_m` kgf/t
- **Air-Brake Wave Speed**: `270 m/s` (`BP 5.0`, `FP 6.0`, `MR 8.0–10.0`, `BC max 3.8 kg/cm²`)
- **VCD Timers**: Warn `48 s`, Buzzer `56 s`, Penalty Emergency `60 s`
- **Neutral Section Boards**: `500 m`, `250 m`, `OPEN DJ (-20 m)`, `41 m dead zone`, `CLOSE DJ (+60 m)`
- **Fog Rule**: `<180 m` VTO, 2 Fog Detonators at `270 m` before FSS, `<= 60 km/h` speed cap
- **Turnout Speeds**: `1-in-8.5 = 15 km/h`, `1-in-12 = 30 km/h`, Calling-On / `T/369(3b)` = `15 km/h`
- **Dispatcher Priority Tiers**: `1 Express > 2 Mail > 3 Local > 4 Freight`

## 5. Mobile Performance Budgets (Dimensity 6020 / Mali-G57 MC2)
- Active Triangles: `<= 120,000` (High), `<= 85,000` (Med), `<= 50,000` (Low)
- Draw Calls: `<= 150` (High), `<= 110` (Med), `<= 75` (Low)
- Texture VRAM: `<= 128 MB` (`1024px` max cab/loco, `512px` LOD1/props)
- Active Coach Interiors: **1 occupied coach + adjacent doorway (~4 m)**
- Chunk Streaming Window: `500 m` chunks, `[-600 m, +1400 m]` (`+800 m` in Fog)
- Compression: `EXT_meshopt_compression` with `--flatten false --join false`
