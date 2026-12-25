"""Blender 4.2 LTS safe mesh, bmesh normal, shading, material, and glTF utilities.

Avoids all removed legacy Blender 3.x shading, glTF export, and Principled BSDF socket APIs.
"""

import math
import os
from typing import Iterable, Optional, Sequence, Tuple

import bmesh
import bpy
from mathutils import Matrix, Vector


def clear_scene() -> None:
    """Remove all objects, meshes, materials, and orphaned data blocks."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_or_create_collection(name: str, parent: Optional[bpy.types.Collection] = None) -> bpy.types.Collection:
    coll = bpy.data.collections.get(name)
    if coll is None:
        coll = bpy.data.collections.new(name)
        target_parent = parent if parent is not None else bpy.context.scene.collection
        target_parent.children.link(coll)
    return coll


def link_obj(obj: bpy.types.Object, coll: bpy.types.Collection) -> bpy.types.Object:
    for existing in list(obj.users_collection):
        existing.objects.unlink(obj)
    coll.objects.link(obj)
    return obj


def make_empty(
    name: str,
    location: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    parent: Optional[bpy.types.Object] = None,
    coll: Optional[bpy.types.Collection] = None,
) -> bpy.types.Object:
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = 'PLAIN_AXES'
    obj.empty_display_size = 0.25
    obj.location = Vector(location)
    if coll is not None:
        coll.objects.link(obj)
    else:
        bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def finalize_bmesh_object(
    name: str,
    bm: bmesh.types.BMesh,
    material: Optional[bpy.types.Material] = None,
    location: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    parent: Optional[bpy.types.Object] = None,
    coll: Optional[bpy.types.Collection] = None,
    smooth_angle_deg: Optional[float] = None,
    preserve_uvs: bool = False,
) -> bpy.types.Object:
    """Recalculate outward normals, generate box UVs, create Mesh/Object safely."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv_layer = bm.loops.layers.uv.verify()
    if not preserve_uvs:
        for face in bm.faces:
            n = face.normal
            ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            for loop in face.loops:
                co = loop.vert.co
                if az >= ax and az >= ay:
                    loop[uv_layer].uv = (co.x * 0.5, co.y * 0.5)
                elif ax >= ay:
                    loop[uv_layer].uv = (co.y * 0.5, co.z * 0.5)
                else:
                    loop[uv_layer].uv = (co.x * 0.5, co.z * 0.5)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    if smooth_angle_deg is not None and len(mesh.polygons) > 0:
        mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
        cos_thresh = math.cos(math.radians(smooth_angle_deg))
        key_normals = {}
        for poly in mesh.polygons:
            for ek in poly.edge_keys:
                key_normals.setdefault(ek, []).append(poly.normal.copy())
        edge_is_sharp = [False] * len(mesh.edges)
        for idx, edge in enumerate(mesh.edges):
            ek = (edge.vertices[0], edge.vertices[1])
            norms = key_normals.get(ek, [])
            if len(norms) == 2 and norms[0].dot(norms[1]) < cos_thresh:
                edge_is_sharp[idx] = True
        if 'sharp_edge' not in mesh.attributes:
            mesh.attributes.new('sharp_edge', 'BOOLEAN', 'EDGE')
        mesh.attributes['sharp_edge'].data.foreach_set('value', edge_is_sharp)
    elif len(mesh.polygons) > 0:
        mesh.polygons.foreach_set('use_smooth', [False] * len(mesh.polygons))

    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(location)
    if material is not None:
        mesh.materials.append(material)
    if coll is not None:
        coll.objects.link(obj)
    else:
        bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def add_box(
    name: str,
    size: Tuple[float, float, float],
    center: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    material: Optional[bpy.types.Material] = None,
    bevel: float = 0.0,
    parent: Optional[bpy.types.Object] = None,
    coll: Optional[bpy.types.Collection] = None,
    location: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    rotation: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    smooth_angle_deg: Optional[float] = None,
) -> bpy.types.Object:
    bm = bmesh.new()
    rot = (
        Matrix.Rotation(rotation[2], 4, 'Z')
        @ Matrix.Rotation(rotation[1], 4, 'Y')
        @ Matrix.Rotation(rotation[0], 4, 'X')
    )
    mat = Matrix.Translation(Vector(center)) @ rot @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    if bevel > 0.0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=bevel,
            segments=2,
            affect='EDGES',
            clamp_overlap=True,
        )
    return finalize_bmesh_object(name, bm, material, location, parent, coll, smooth_angle_deg)


def add_cylinder(
    name: str,
    radius: float,
    depth: float,
    segments: int = 20,
    axis: str = 'Z',
    center: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    material: Optional[bpy.types.Material] = None,
    parent: Optional[bpy.types.Object] = None,
    coll: Optional[bpy.types.Collection] = None,
    location: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    rotation: Tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> bpy.types.Object:
    return add_cone(
        name=name,
        radius1=radius,
        radius2=radius,
        depth=depth,
        segments=segments,
        axis=axis,
        center=center,
        material=material,
        parent=parent,
        coll=coll,
        location=location,
        rotation=rotation,
    )


def add_cone(
    name: str,
    radius1: float,
    radius2: float,
    depth: float,
    segments: int = 16,
    axis: str = 'Z',
    center: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    material: Optional[bpy.types.Material] = None,
    parent: Optional[bpy.types.Object] = None,
    coll: Optional[bpy.types.Collection] = None,
    location: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    rotation: Tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> bpy.types.Object:
    bm = bmesh.new()
    axis_rot = Matrix.Identity(4)
    if axis == 'X':
        axis_rot = Matrix.Rotation(math.pi / 2.0, 4, 'Y')
    elif axis == 'Y':
        axis_rot = Matrix.Rotation(math.pi / 2.0, 4, 'X')
    user_rot = (
        Matrix.Rotation(rotation[2], 4, 'Z')
        @ Matrix.Rotation(rotation[1], 4, 'Y')
        @ Matrix.Rotation(rotation[0], 4, 'X')
    )
    xform = Matrix.Translation(Vector(center)) @ user_rot @ axis_rot
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=radius1,
        radius2=radius2,
        depth=depth,
        matrix=xform,
    )
    return finalize_bmesh_object(name, bm, material, location, parent, coll, smooth_angle_deg=42.0)


def add_ribbed_insulator(
    name: str,
    radius: float,
    depth: float,
    sheds: int = 3,
    axis: str = 'Z',
    center: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    material: Optional[bpy.types.Material] = None,
    parent: Optional[bpy.types.Object] = None,
    coll: Optional[bpy.types.Collection] = None,
) -> bpy.types.Object:
    """Create a multi-shed 25kV ceramic insulator as a single low-poly mesh."""
    bm = bmesh.new()
    rot = Matrix.Identity(4)
    if axis == 'X':
        rot = Matrix.Rotation(math.pi / 2.0, 4, 'Y')
    elif axis == 'Y':
        rot = Matrix.Rotation(math.pi / 2.0, 4, 'X')
    base = Matrix.Translation(Vector(center)) @ rot
    # Core shaft
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=8,
        radius1=radius * 0.56, radius2=radius * 0.56, depth=depth, matrix=base,
    )
    # Ceramic sheds along local Z
    for i in range(sheds):
        frac = (i + 0.5) / max(1, sheds) - 0.5
        s_mat = base @ Matrix.Translation((0.0, 0.0, frac * depth * 0.78))
        bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=10,
            radius1=radius, radius2=radius * 0.86, depth=depth / (sheds * 2.4), matrix=s_mat,
        )
    return finalize_bmesh_object(name, bm, material, (0.0, 0.0, 0.0), parent, coll, smooth_angle_deg=42.0)


def add_uv_quad(
    name: str,
    width: float,
    height: float,
    center: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    normal_axis: str = '-Y',
    uv_rect: Tuple[float, float, float, float] = (0.0, 0.0, 1.0, 1.0),
    material: Optional[bpy.types.Material] = None,
    parent: Optional[bpy.types.Object] = None,
    coll: Optional[bpy.types.Collection] = None,
) -> bpy.types.Object:
    """Create a planar quad with exact UV rect (u0, v0, u1, v1) for signage & dial faces."""
    hw, hh = width * 0.5, height * 0.5
    cx, cy, cz = center
    if normal_axis == '-Y':  # Faces rear in Blender (-Y) == +Z in Three.js (toward cab driver)
        verts = [(cx - hw, cy, cz - hh), (cx + hw, cy, cz - hh), (cx + hw, cy, cz + hh), (cx - hw, cy, cz + hh)]
    elif normal_axis == '+Y':  # Faces forward (+Y in Blender == -Z in Three.js)
        verts = [(cx + hw, cy, cz - hh), (cx - hw, cy, cz - hh), (cx - hw, cy, cz + hh), (cx + hw, cy, cz + hh)]
    elif normal_axis == '+X':
        verts = [(cx, cy - hw, cz - hh), (cx, cy + hw, cz - hh), (cx, cy + hw, cz + hh), (cx, cy - hw, cz + hh)]
    else:  # '-X'
        verts = [(cx, cy + hw, cz - hh), (cx, cy - hw, cz - hh), (cx, cy - hw, cz + hh), (cx, cy + hw, cz + hh)]

    bm = bmesh.new()
    bverts = [bm.verts.new(v) for v in verts]
    face = bm.faces.new(bverts)
    uv_layer = bm.loops.layers.uv.verify()
    u0, v0, u1, v1 = uv_rect
    uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
    for loop, uv in zip(face.loops, uvs):
        loop[uv_layer].uv = uv
    return finalize_bmesh_object(name, bm, material, (0.0, 0.0, 0.0), parent, coll, preserve_uvs=True)


def add_open_cylinder_hood(
    name: str,
    radius: float,
    depth: float,
    segments: int = 10,
    center: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    material: Optional[bpy.types.Material] = None,
    parent: Optional[bpy.types.Object] = None,
    coll: Optional[bpy.types.Collection] = None,
) -> bpy.types.Object:
    """Upper semicircular signal visor hood opening forward (-Y in Blender)."""
    bm = bmesh.new()
    cx, cy, cz = center
    y0, y1 = cy - depth, cy
    outer_r = radius
    inner_r = radius * 0.88
    verts_o0, verts_o1, verts_i0, verts_i1 = [], [], [], []
    for i in range(segments + 1):
        # Arc from -10 deg to +190 deg over the top (+Z)
        ang = math.radians(-10.0 + (200.0 * i) / segments)
        px, pz = math.cos(ang), math.sin(ang)
        verts_o0.append(bm.verts.new((cx + px * outer_r, y0, cz + pz * outer_r)))
        verts_o1.append(bm.verts.new((cx + px * outer_r, y1, cz + pz * outer_r)))
        verts_i0.append(bm.verts.new((cx + px * inner_r, y0, cz + pz * inner_r)))
        verts_i1.append(bm.verts.new((cx + px * inner_r, y1, cz + pz * inner_r)))
    for i in range(segments):
        bm.faces.new((verts_o0[i], verts_o0[i + 1], verts_o1[i + 1], verts_o1[i]))
        bm.faces.new((verts_i1[i], verts_i1[i + 1], verts_i0[i + 1], verts_i0[i]))
        bm.faces.new((verts_i0[i], verts_i0[i + 1], verts_o0[i + 1], verts_o0[i]))
        bm.faces.new((verts_o1[i], verts_o1[i + 1], verts_i1[i + 1], verts_i1[i]))
    bm.faces.new((verts_o0[0], verts_o1[0], verts_i1[0], verts_i0[0]))
    bm.faces.new((verts_o1[-1], verts_o0[-1], verts_i0[-1], verts_i1[-1]))
    return finalize_bmesh_object(name, bm, material, (0.0, 0.0, 0.0), parent, coll, smooth_angle_deg=48.0)


def make_pbr_material(
    name: str,
    base_color: Tuple[float, float, float, float],
    metallic: float = 0.0,
    roughness: float = 0.55,
    emission_color: Optional[Tuple[float, float, float, float]] = None,
    emission_strength: float = 0.0,
    transmission: float = 0.0,
    alpha: float = 1.0,
    image_path: Optional[str] = None,
    emissive_image: bool = False,
) -> bpy.types.Material:
    """Blender 4.x Principled BSDF material helper."""
    existing = bpy.data.materials.get(name)
    if existing is not None:
        return existing
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf is None:
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")

    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Specular IOR Level"].default_value = 0.5
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if emission_color is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = emission_color
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    if image_path and os.path.exists(image_path):
        tex = nt.nodes.new("ShaderNodeTexImage")
        img = bpy.data.images.load(image_path, check_existing=True)
        try:
            img.pack()
        except RuntimeError:
            pass
        tex.image = img
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        if emissive_image and "Emission Color" in bsdf.inputs:
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
            bsdf.inputs["Emission Strength"].default_value = max(0.8, emission_strength)

    return mat


def collect_hierarchy(roots: Sequence[bpy.types.Object]) -> list:
    out = []
    seen = set()

    def walk(obj: bpy.types.Object) -> None:
        if obj.name in seen:
            return
        seen.add(obj.name)
        out.append(obj)
        for child in obj.children:
            walk(child)

    for r in roots:
        walk(r)
    return out


def count_tris(objects: Iterable[bpy.types.Object]) -> int:
    total = 0
    for obj in objects:
        if obj.type == 'MESH' and obj.data is not None:
            for poly in obj.data.polygons:
                total += max(0, len(poly.vertices) - 2)
    return total


def export_glb(filepath: str, roots: Sequence[bpy.types.Object]) -> dict:
    """Export selected hierarchy to GLB using verified Blender 4.2 glTF options."""
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    objs = collect_hierarchy(roots)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objs:
        obj.select_set(True)
    if objs:
        bpy.context.view_layer.objects.active = objs[0]

    bpy.ops.export_scene.gltf(
        filepath=filepath,
        use_selection=True,
        export_format='GLB',
        export_yup=True,
        export_apply=False,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_attributes=True,
    )
    return {
        "file": os.path.basename(filepath),
        "nodes": [o.name for o in objs],
        "triangles": count_tris(objs),
        "bytes": os.path.getsize(filepath),
    }
