"""Authentic Indian Railways PBR material library for Blender 4.x."""

from typing import Optional
from .blender4_utils import make_pbr_material


def get_materials(tex_paths: Optional[dict] = None) -> dict:
    tp = tex_paths or {}
    return {
        "wap7_white": make_pbr_material("MAT_WAP7_White", (0.91, 0.92, 0.90, 1.0), metallic=0.18, roughness=0.34),
        "wap7_red": make_pbr_material("MAT_WAP7_Red", (0.76, 0.11, 0.08, 1.0), metallic=0.15, roughness=0.36),
        "wap7_grey_roof": make_pbr_material("MAT_Roof_Grey", (0.28, 0.30, 0.32, 1.0), metallic=0.35, roughness=0.62),
        "steel_dark": make_pbr_material("MAT_Steel_Dark", (0.22, 0.24, 0.27, 1.0), metallic=0.28, roughness=0.56),
        "steel_wheel": make_pbr_material("MAT_Wheel_Steel", (0.48, 0.50, 0.53, 1.0), metallic=0.45, roughness=0.38),
        "copper_strip": make_pbr_material("MAT_Copper", (0.76, 0.42, 0.20, 1.0), metallic=0.55, roughness=0.38),
        "carbon_strip": make_pbr_material("MAT_Carbon_Strip", (0.14, 0.15, 0.17, 1.0), metallic=0.25, roughness=0.48),
        "panto_red": make_pbr_material("MAT_Panto_Red", (0.80, 0.12, 0.10, 1.0), metallic=0.32, roughness=0.42),
        "insulator_brown": make_pbr_material("MAT_Insulator", (0.40, 0.16, 0.09, 1.0), metallic=0.05, roughness=0.24),
        "ceramic_white": make_pbr_material("MAT_Ceramic_White", (0.88, 0.87, 0.83, 1.0), metallic=0.04, roughness=0.20),
        "glass_cab": make_pbr_material("MAT_Glass_Cab", (0.22, 0.34, 0.42, 0.38), metallic=0.10, roughness=0.08, transmission=0.65, alpha=0.38),
        "headlight_warm": make_pbr_material("MAT_Headlight", (1.0, 0.96, 0.82, 1.0), emission_color=(1.0, 0.95, 0.78, 1.0), emission_strength=4.5),
        "marker_red": make_pbr_material("MAT_Marker_Red", (0.85, 0.08, 0.08, 1.0), emission_color=(1.0, 0.10, 0.10, 1.0), emission_strength=2.5),
        "marker_white": make_pbr_material("MAT_Marker_White", (0.95, 0.97, 1.0, 1.0), emission_color=(0.95, 0.97, 1.0, 1.0), emission_strength=2.5),
        "flasher_amber": make_pbr_material("MAT_Flasher_Amber", (1.0, 0.68, 0.06, 1.0), emission_color=(1.0, 0.65, 0.05, 1.0), emission_strength=3.2),
        "led_tube": make_pbr_material("MAT_LED_Tube", (0.96, 0.98, 1.0, 1.0), metallic=0.0, roughness=0.20, emission_color=(0.95, 0.97, 1.0, 1.0), emission_strength=1.5),
        "wdg4_blue": make_pbr_material("MAT_WDG4_Blue", (0.09, 0.25, 0.52, 1.0), metallic=0.18, roughness=0.40),
        "wdg4_silver": make_pbr_material("MAT_WDG4_Silver", (0.80, 0.82, 0.84, 1.0), metallic=0.28, roughness=0.42),
        "wdg4_yellow": make_pbr_material("MAT_WDG4_Yellow", (0.94, 0.73, 0.08, 1.0), metallic=0.12, roughness=0.35),
        "emu_purple": make_pbr_material("MAT_EMU_Purple", (0.38, 0.16, 0.38, 1.0), metallic=0.14, roughness=0.42),
        "emu_cream": make_pbr_material("MAT_EMU_Cream", (0.90, 0.87, 0.79, 1.0), metallic=0.08, roughness=0.42),
        "lhb_red": make_pbr_material("MAT_LHB_Red", (0.76, 0.11, 0.10, 1.0), metallic=0.18, roughness=0.38),
        "lhb_red_rib": make_pbr_material("MAT_LHB_Red_Rib", (0.64, 0.09, 0.09, 1.0), metallic=0.20, roughness=0.40),
        "lhb_silver": make_pbr_material("MAT_LHB_Silver", (0.78, 0.80, 0.83, 1.0), metallic=0.26, roughness=0.44),
        "interior_cream": make_pbr_material("MAT_Int_Cream", (0.86, 0.83, 0.76, 1.0), metallic=0.0, roughness=0.72),
        "berth_blue": make_pbr_material("MAT_Berth_Blue", (0.14, 0.38, 0.66, 1.0), metallic=0.0, roughness=0.68),
        "berth_teal": make_pbr_material("MAT_Berth_Teal", (0.12, 0.46, 0.50, 1.0), metallic=0.0, roughness=0.68),
        "curtain_blue": make_pbr_material("MAT_Curtain", (0.18, 0.29, 0.48, 1.0), metallic=0.0, roughness=0.88),
        "floor_grey": make_pbr_material("MAT_Floor_Grey", (0.32, 0.34, 0.37, 1.0), metallic=0.05, roughness=0.76),
        "rubber_black": make_pbr_material("MAT_Rubber", (0.10, 0.10, 0.12, 1.0), metallic=0.0, roughness=0.86),
        "asphalt": make_pbr_material("MAT_Asphalt", (0.20, 0.21, 0.22, 1.0), metallic=0.0, roughness=0.92),
        "desk_slate": make_pbr_material("MAT_Desk_Slate", (0.22, 0.26, 0.30, 1.0), metallic=0.14, roughness=0.58),
        "chrome": make_pbr_material("MAT_Chrome", (0.86, 0.88, 0.90, 1.0), metallic=0.55, roughness=0.24),
        "brass": make_pbr_material("MAT_Brass", (0.86, 0.67, 0.24, 1.0), metallic=0.55, roughness=0.30),
        "lamp_amber": make_pbr_material("MAT_Lamp_Amber", (0.98, 0.68, 0.08, 1.0), emission_color=(1.0, 0.68, 0.05, 1.0), emission_strength=3.0),
        "lamp_green": make_pbr_material("MAT_Lamp_Green", (0.06, 0.78, 0.44, 1.0), emission_color=(0.06, 0.90, 0.46, 1.0), emission_strength=3.0),
        "concrete": make_pbr_material("MAT_Concrete", (0.64, 0.64, 0.60, 1.0), metallic=0.0, roughness=0.88),
        "galv_steel": make_pbr_material("MAT_Galv_Steel", (0.72, 0.75, 0.78, 1.0), metallic=0.20, roughness=0.58),
        "fob_blue": make_pbr_material("MAT_FOB_Blue", (0.24, 0.48, 0.74, 1.0), metallic=0.18, roughness=0.54),
        "tile_blue": make_pbr_material("MAT_Tile_Blue", (0.20, 0.50, 0.68, 1.0), metallic=0.05, roughness=0.28),
        "tea_orange": make_pbr_material("MAT_Tea_Orange", (0.86, 0.34, 0.12, 1.0), metallic=0.05, roughness=0.62),
        "tea_green": make_pbr_material("MAT_Tea_Green", (0.12, 0.44, 0.22, 1.0), metallic=0.08, roughness=0.60),
        "safety_yellow": make_pbr_material("MAT_Safety_Yellow", (0.95, 0.78, 0.06, 1.0), metallic=0.05, roughness=0.42),
        "uniform_blue": make_pbr_material("MAT_Uniform_Blue", (0.18, 0.34, 0.56, 1.0), metallic=0.0, roughness=0.82),
        "uniform_white": make_pbr_material("MAT_Uniform_White", (0.92, 0.92, 0.90, 1.0), metallic=0.0, roughness=0.80),
        "skin_warm": make_pbr_material("MAT_Skin", (0.56, 0.36, 0.24, 1.0), metallic=0.0, roughness=0.70),
        "wood_brown": make_pbr_material("MAT_Wood", (0.34, 0.22, 0.12, 1.0), metallic=0.0, roughness=0.82),
        "rock_grey": make_pbr_material("MAT_Rock", (0.34, 0.33, 0.31, 1.0), metallic=0.0, roughness=0.92),
        "leaf_green": make_pbr_material("MAT_Leaf", (0.18, 0.36, 0.14, 1.0), metallic=0.0, roughness=0.86),
        "cattle_brown": make_pbr_material("MAT_Cattle", (0.48, 0.35, 0.24, 1.0), metallic=0.0, roughness=0.85),
        "auto_green": make_pbr_material("MAT_Auto_Green", (0.08, 0.46, 0.20, 1.0), metallic=0.18, roughness=0.42),
        "truck_blue": make_pbr_material("MAT_Truck_Blue", (0.14, 0.26, 0.58, 1.0), metallic=0.22, roughness=0.45),
        "hose_red": make_pbr_material("MAT_Hose_Red", (0.68, 0.14, 0.12, 1.0), metallic=0.05, roughness=0.72),
        "hose_white": make_pbr_material("MAT_Hose_White", (0.82, 0.84, 0.82, 1.0), metallic=0.05, roughness=0.72),
        # Textured Indian Railways materials
        "dial_atlas": make_pbr_material(
            "MAT_Dial_Atlas", (0.08, 0.12, 0.16, 1.0), roughness=0.28,
            image_path=tp.get("dial_atlas"), emissive_image=True, emission_strength=1.2,
        ),
        "station_board_tex": make_pbr_material(
            "MAT_Station_Board", (0.95, 0.78, 0.08, 1.0), roughness=0.42,
            image_path=tp.get("station_board"),
        ),
        "coach_board_tex": make_pbr_material(
            "MAT_Coach_Board", (0.08, 0.24, 0.48, 1.0), roughness=0.38,
            image_path=tp.get("coach_board"),
        ),
        "lv_board_tex": make_pbr_material(
            "MAT_LV_Board", (0.96, 0.80, 0.08, 1.0), roughness=0.35,
            image_path=tp.get("lv_board"),
        ),
        "wap7_plate_tex": make_pbr_material(
            "MAT_WAP7_Plate", (0.76, 0.11, 0.08, 1.0), roughness=0.36,
            image_path=tp.get("wap7_plate"),
        ),
        "ns_500m_tex": make_pbr_material(
            "MAT_NS_500M", (0.95, 0.95, 0.93, 1.0), roughness=0.38,
            image_path=tp.get("ns_500m"),
        ),
        "ns_250m_tex": make_pbr_material(
            "MAT_NS_250M", (0.95, 0.95, 0.93, 1.0), roughness=0.38,
            image_path=tp.get("ns_250m"),
        ),
        "ns_open_tex": make_pbr_material(
            "MAT_NS_OPEN_DJ", (0.86, 0.14, 0.10, 1.0), roughness=0.38,
            image_path=tp.get("ns_open"),
        ),
        "ns_close_tex": make_pbr_material(
            "MAT_NS_CLOSE_DJ", (0.08, 0.56, 0.28, 1.0), roughness=0.38,
            image_path=tp.get("ns_close"),
        ),
    }
