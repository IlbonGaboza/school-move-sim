import sys
from math import cos, sin, pi, exp
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
out = Path(args[0]).resolve()
out.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
rng = Random(27)
batches = {}


def surface(name, rgb, rough=.48, metal=0, alpha=1, bevel=0):
    mat = bpy.data.materials.new(name)
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*rgb, 1)
    shader.inputs["Roughness"].default_value = rough
    shader.inputs["Metallic"].default_value = metal
    if alpha < 1:
        shader.inputs["Alpha"].default_value = alpha
        mat.surface_render_method = 'BLENDED'
    batches[mat] = ([], [], [], bevel)
    return mat


wood = surface("Maple", (.56, .32, .15), bevel=.004)
steel = surface("Satin steel", (.41, .43, .45), .3, .65, bevel=.003)
rubber = surface("Graphite", (.022, .028, .035), bevel=.005)
paper = surface("Ivory", (.93, .88, .71), bevel=.001)
tray = surface("Butter yellow", (.96, .61, .19), .31, bevel=.004)
blue = surface("Change tray", (.016, .15, .38), .32, bevel=.006)
crust = surface("Baked crust", (1, 1, 1))
film = surface("Cellophane", (.93, .97, 1), .13, alpha=.085)
noodles = surface("Filling", (.33, .083, .012), .28)
herbs = surface("Parsley", (.067,.18,.018))
seed = surface("Sesame", (.078, .033, .016))


bands = [surface("Seal"+str(i), color) for i,color in enumerate([
    (.48,.047,.019), (.12,.31,.054), (.92,.42,.024), (.19,.046,.025)])]
ink = surface("Label ink", (.048,.035,.02))


def box(mat, x, y, z, w, d, h):
    vertices, faces, _, _ = batches[mat]
    n = len(vertices)
    for dz in (-1, 1):
        for dx, dy in [(-1,-1), (1,-1), (1,1), (-1,1)]:
            vertices.append((x+dx*w/2, y+dy*d/2, z+dz*h/2))
    faces.extend([(n+3,n+2,n+1,n), (n+4,n+5,n+6,n+7)])
    for i in range(4):
        a, b = n+i, n+(i+1)%4
        faces.append((a,b,b+4,a+4))


def bun(x, y, base, kind):
    vertices, faces, colors, _ = batches[crust]
    start = len(vertices)
    rx, ry = (.102, .054) if kind == 3 else (.087, .078)
    tint = [( .53,.16,.037), (.91,.58,.18), (.75,.29,.047), (.62,.21,.035)][kind]
    size = rng.uniform(.91,1.04)
    twist = rng.uniform(-.16,.16)
    for j in range(11):
        a = pi*(j+.015)/10.03
        for k in range(24):
            b = k*pi/12 + twist
            u, v = sin(a)*cos(b), sin(a)*sin(b)
            ridge = 0
            if kind == 1:
                ridge = max(abs(cos(5*(u+v))), abs(cos(5*(u-v))))**6
            elif kind == 2:
                ridge = exp(-120*(u-.28*v)**2)
            elif kind == 3:
                ridge = exp(-38*v*v)
            z = .045 + .055*cos(a) - .009*ridge
            shade = size*(.78+.29*cos(a)+.25*ridge+rng.uniform(-.055,.055))
            if kind == 1:
                shade *= 1-.55*ridge
            if kind == 3 and ridge > .5:
                shade *= .28
            vertices.append((x + rx*u*size, y + ry*v, base + max(.001,z)))
            colors.append(tuple(c*shade for c in tint)+(1,))
            if j:
                p = start+j*24+k
                q = start+j*24+(k+1)%24
                faces.append((p-24,p,q,q-24))
    if kind == 0:
        for _ in range(13):
            box(seed,x+rng.uniform(-.015,.015),y+rng.uniform(-.014,.014),base+.1,.003,.005,.002)
    if kind == 3:
        verts, quads, _, _ = batches[noodles]
        for strand in range(7):
            first = len(verts)
            for k in range(23):
                t = k/11-1
                mid = .005*(strand-3)+.008*cos(t*13+strand)
                height = .098-.026*t*t+.004*sin(strand+11*t)
                for corner in range(5):
                    a = corner*2*pi/5
                    verts.append((x+.083*t, y+mid+.003*cos(a), base+height+.003*sin(a)))
                    if k:
                        m = first+k*5+corner
                        n = first+k*5+(corner+1)%5
                        quads.append((m-5,n-5,n,m))
        for _ in range(12):
            box(herbs,x+rng.uniform(-.04,.04),y+rng.uniform(-.012,.012),base+.102,.004,.004,.002)
    vertices, faces, _, _ = batches[film]
    start = len(vertices)
    for row in range(13):
        v = row/6-1
        for col in range(15):
            u = col/7-1
            height = .019+.1*max(0,1-.94*u*u-v*v)**.48
            ripple = rng.uniform(-.004,.004) + .007*cos(22*u+3*v)
            vertices.append((x+.114*u,y+.097*v,base+height+ripple))
            if row and col:
                i = start+row*15+col
                faces.append((i-16,i-15,i,i-1))
    for end in (-1,1):
        box(film,x,y+end*.097,base+.018,.224,.011,.003)
    label = start + 2*15 + 7
    corners = [vertices[label+j] for j in (0,3,30,33)]
    for mat, u0, u1, v0, v1 in [(paper,0,1,0,1),(bands[kind],0,1,.66,1),
                                  (ink,.12,.81,.39,.48),(ink,.12,.57,.21,.29)]:
        points, polygons, _, _ = batches[mat]
        n = len(points)
        for u,v in [(u0,v0),(u1,v0),(u1,v1),(u0,v1)]:
            px,py,pz = [(1-v)*(i+(j-i)*u)+v*(k+(l-k)*u) for i,j,k,l in zip(*corners)]
            points.append((px,py,pz+(.009 if mat==paper else .011)))
        polygons.append((n,n+1,n+2,n+3))


for x in (-1,1):
    box(wood,x,1.27,.821,1.994,.9,.058)
    box(steel,x,1.27,.776,1.98,.885,.036)
    box(rubber,x,1.27,.728,1.91,.79,.07)
    for dx in (-.86,.86):
        for y in (.95,1.59):
            box(steel,x+dx,y,.405,.041,.041,.74)
            box(rubber,x+dx,y,.054,.053,.053,.061)
        box(steel,x+dx,1.27,.19,.032,.65,.033)
    box(rubber,x,1.03,.466,1.87,.04,.483)
    for j in range(24):
        box(wood,x-.897+j*.078,.996,.464,.071,.04,.471)
    box(steel,x,.974,.226,1.887,.029,.023)

for i in range(4):
    x = -1.55 + i*.79
    for row in range(3):
        y = 1.035 + row*.246
        z = .858 + .084*row
        box(wood,x,y,(.85+z)/2,.724,.222,z-.85)
        box(tray,x,y,z+.011,.755,.236,.022)
        for side in (-1,1):
            box(tray,x+side*.37,y,z+.034,.015,.236,.056)
            box(tray,x,y+side*.111,z+.029,.745,.014,.041)
        for col in range(3):
            bun(x+(col-1)*.235+rng.uniform(-.004,.004),y,z+.023,i)
    box(steel,x,.899,.917,.08,.024,.125)
    box(paper,x,.882,.978,.315,.012,.118)

box(rubber,1.39,1.12,.878,.124,.184,.056)
box(steel,1.39,1.15,.908,.105,.091,.005)
box(rubber,1.39,1.15,.912,.096,.083,.004)
for row in range(3):
    for col in range(4):
        box(paper if col<3 else bands[row],1.354+col*.024,1.05+row*.019,.909,.019,.013,.006)

box(blue,1.62,1.06,.862,.36,.218,.021)
for s in (-1,1):
    box(blue,1.62+s*.173,1.06,.88,.014,.218,.033)
    box(blue,1.62,1.06+s*.102,.88,.36,.014,.033)
box(rubber,1.65,1.425,.869,.305,.24,.036)
box(steel,1.65,1.43,1,.07,.07,.262)
box(rubber,1.65,1.406,1.17,.36,.068,.26)

for mat, (vertices, faces, colors, bevel) in batches.items():
    mesh = bpy.data.meshes.new(mat.name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(mat.name,mesh)
    scene.collection.objects.link(obj)
    mesh.materials.append(mat)
    if colors:
        attr = mesh.color_attributes.new(name="Crust", type="FLOAT_COLOR", domain="POINT")
        for item, color in zip(attr.data,colors):
            item.color = color
        tree = mat.node_tree
        node = tree.nodes.new("ShaderNodeVertexColor")
        node.layer_name = attr.name
        tree.links.new(node.outputs["Color"],tree.nodes["Principled BSDF"].inputs["Base Color"])
        for face in mesh.polygons:
            face.use_smooth = True
    if bevel:
        mod = obj.modifiers.new("Edge", 'BEVEL')
        mod.width = bevel
        mod.segments = 2
        mod.harden_normals = True

bpy.context.view_layer.update()
deps = bpy.context.evaluated_depsgraph_get()
count = sum(len(o.evaluated_get(deps).data.loop_triangles) for o in scene.objects)
assert 30000 < count < 100000
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_apply=True,
                          export_yup=True, export_animations=False)
print(out, out.stat().st_size, "bytes,", count, "triangles")
if len(args) > 1:
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 8
    scene.render.resolution_x, scene.render.resolution_y = 960, 540
    scene.render.resolution_percentage = 100
    scene.world = bpy.data.worlds.new("Studio")
    scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (.26,.29,.33,1)
    bpy.ops.mesh.primitive_plane_add(size=30,location=(0,0,.023))
    bpy.ops.object.camera_add(location=(2.6,-3.7,2.65))
    camera = scene.camera = bpy.context.object
    camera.data.lens = 45
    camera.rotation_euler = (Vector((0,1.2,.64))-camera.location).to_track_quat('-Z','Y').to_euler()
    for pos, watts in [((-2,-1,4),360), ((2,2,3),220)]:
        bpy.ops.object.light_add(type='AREA', location=pos)
        light = bpy.context.object.data
        light.energy, light.size = watts, 3
    scene.render.filepath = str(Path(args[1]).resolve())
    bpy.ops.render.render(write_still=True)
