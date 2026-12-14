import sys
from math import cos, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
output = Path(args[0]).resolve()
output.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
vertices, faces, shades = [], [], []


def part(x, y, rings, shade=1.0, sides=6):
    base = len(vertices)
    for z, width, depth in rings:
        for i in range(sides):
            angle = tau * (i + .5) / sides
            vertices.append((x + width * cos(angle), y + depth * sin(angle), z))
            shades.append((*shade, 1) if isinstance(shade, tuple) else (shade, shade, shade, 1))
    faces.append(tuple(reversed(range(base, base + sides))))
    for row in range(len(rings) - 1):
        start = base + row * sides
        for i in range(sides):
            a, b = start + i, start + (i + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    top = base + (len(rings) - 1) * sides
    faces.append(tuple(range(top, top + sides)))


detail = "--detail" in args
if detail:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from uniform import build

    build(vertices, faces, shades)
else:
    skin = (.92, .56, .36)
    navy = (.029, .046, .085)
    hair = (.038, .024, .021)
    for side in (-1, 1):
        x = side * .078
        part(x, side * .018, [(.08, .063, .073), (.43, .075, .08), (.79, .078, .093)], navy)
        part(x, side * .018 - .042, [(.024, .07, .139), (.045, .076, .14), (.105, .06, .09)], (.065, .079, .1))
        part(x, side * .018 - .042, [(0, .072, .142), (.03, .073, .142)], .76)
        part(side * .194, 0, [(1.044, .065, .074), (1.063, .064, .074), (1.21, .058, .077), (1.255, .033, .045)], .83)
        part(side * .194, -.01, [(.686, .032, .035), (.744, .045, .052), (.8, .032, .037), (1.077, .047, .051)], skin)

    part(0, 0, [(.735, .158, .106), (.828, .16, .11)], navy, 8)
    part(0, 0, [(.818, .169, .118), (1, .16, .12), (1.21, .192, .124), (1.29, .084, .08)], .82, 8)
    part(.084, -.106, [(1.142, .023, .009), (1.177, .023, .009)], .94)
    part(0, 0, [(1.252, .104, .1), (1.305, .081, .08)], .86)
    part(0, -.115, [(.856, .018, .012), (.89, .038, .023), (1.27, .022, .018)], navy)
    part(0, 0, [(1.22, .071, .072), (1.39, .067, .07)], skin)
    head = len(vertices)
    part(0, -.01, [(.975, .125, .13), (1.045, .255, .225), (1.17, .31, .28),
                   (1.37, .3, .275), (1.5, .21, .205)], skin, 9)
    part(0, .01, [(1.322, .337, .33), (1.46, .327, .32),
                  (1.565, .24, .23), (1.61, .117, .115)], hair, 9)
    part(0, .151, [(1.09, .22, .108), (1.33, .315, .18)], hair, 9)
    for side in (-1, 1):
        part(side * .11, -.259, [(1.15, .023, .012), (1.168, .036, .018),
                                 (1.222, .036, .018), (1.24, .023, .012)], .018, 4)
        part(side * .293, 0, [(1.11, .028, .036), (1.18, .061, .069), (1.25, .03, .04)], skin, 4)
        part(side * .29, -.085, [(1.215, .02, .04), (1.36, .057, .106)], hair, 4)
    part(-.092, -.273, [(1.27, .018, .02), (1.37, .12, .057)], hair)
    part(0, -.255, [(1.09, .019, .012), (1.103, .039, .014), (1.119, .048, .014)], .055, 4)

    vertices[head:] = [(x * .387, y * .425, 1.61 + (z - 1.61) * .46) for x, y, z in vertices[head:]]

mesh = bpy.data.meshes.new("Student")
mesh.from_pydata(vertices, [], faces)
mesh.update()
for polygon in mesh.polygons:
    polygon.use_smooth = abs(polygon.normal.z) < .995
colors = mesh.color_attributes.new(name="Shade", type="FLOAT_COLOR", domain="POINT")
for item, value in zip(colors.data, shades):
    item.color = value
student = bpy.data.objects.new("Student", mesh)
scene.collection.objects.link(student)
bpy.context.view_layer.objects.active = student
student.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
material = bpy.data.materials.new("Uniform")
tree = material.node_tree
color = tree.nodes.new("ShaderNodeVertexColor")
color.layer_name = colors.name
tree.links.new(color.outputs["Color"], tree.nodes.get("Principled BSDF").inputs["Base Color"])
mesh.materials.append(material)
mesh.calc_loop_triangles()
assert len(mesh.loop_triangles) <= (16000 if detail else 1000)
assert min(v.co.z for v in mesh.vertices) == 0
bpy.ops.export_scene.gltf(filepath=str(output), export_format="GLB", export_yup=True,
                          use_selection=True, export_animations=False)
print(output, output.stat().st_size, "bytes,", len(mesh.loop_triangles), "triangles")

if len(args) > 1 and args[1] != "--detail":
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 8
    scene.render.resolution_x = scene.render.resolution_y = 512
    scene.render.resolution_percentage = 100
    scene.world = bpy.data.worlds.new("Studio")
    scene.world.node_tree.nodes.get("Background").inputs["Color"].default_value = (.32, .42, .58, 1)
    bpy.ops.object.camera_add(location=(2.3, -5, 2.3))
    camera = scene.camera = bpy.context.object
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 2.05
    camera.rotation_euler = (Vector((0, 0, .8)) - camera.location).to_track_quat("-Z", "Y").to_euler()
    for location, power in [((-2, -3, 4), 350), ((3, 1, 3), 220)]:
        bpy.ops.object.light_add(type="POINT", location=location)
        light = bpy.context.object.data
        light.energy = power
        light.shadow_soft_size = 1.5
    if detail:
        bpy.ops.object.select_all(action='DESELECT')
        student.select_set(True)
        bpy.context.view_layer.objects.active = student
        bpy.ops.object.duplicate()
        bpy.context.object.location = (.38,.18,0)
        bpy.context.object.rotation_euler.z = 3.35
        student.location = (-.38,-.18,0)
    scene.render.filepath = str(Path(args[1]).resolve())
    bpy.ops.render.render(write_still=True)
