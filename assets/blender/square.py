import sys
from pathlib import Path

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--")+1:]
output = Path(args[0]).resolve()
output.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 96
scene.cycles.max_bounces = 5
scene.world = bpy.data.worlds.new("Daylight")
scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (.34,.46,.69,1)
materials = []
groups = {}


def material(name, color, glow=0):
    m = bpy.data.materials.new(name)
    shader = m.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*color, 1)
    if glow:
        shader.inputs["Emission Color"].default_value = (*color,1)
        shader.inputs["Emission Strength"].default_value = glow
    materials.append(m)
    return m


ash = material("Ash", (.54,.265,.115))
wall = material("Acoustic", (.56,.47,.39))
screen = material("Screen", (.84,.84,.8))
deck = material("Stage", (.067,.068,.065))
floor = material("Linoleum", (.385,.38,.355))
graphite = material("Grid", (.035,.042,.048))
metal = material("Brushed", (.49,.51,.54))
lamp = material("Diffuser", (.88,.95,1), 3)
day = material("Frost", (.74,.855,1), 3.1)


passage = material("Passage", (.65,.65,.65))
plaster = material("Plaster", (.69,.655,.57))
enamel = material("Enamel", (.13,.205,.193))


def block(m,x,y,z,w,d,h,slope=0):
    key = "Interior" if m in (ash,wall,screen,deck,floor,plaster,enamel) else m.name
    verts, faces, ids = groups.setdefault(key, ([],[],[]))
    start = len(verts)
    for k in (-1,1):
        for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]:
            verts.append((x+a*w/2,y+b*d/2,z+k*h/2+b*slope/2))
    for face in [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
        faces.append(tuple(start+i for i in face))
        ids.append(materials.index(m))


block(floor,-2.9,7.98,-.06,13.8,9.94,.12)
block(graphite,-2.9,12.98,1.86,13.8,.14,3.72)
block(graphite,-9.84,8,1.86,.14,10,3.72)
for i in range(12):
    block(wall,-9.2+i*1.14,12.87,1.86,1.128,.09,3.55)
for i in range(9):
    block(wall,-9.74,3.56+i*1.1,1.86,.09,1.088,3.55)
block(graphite,-.65,12.77,1.87,3.98,.08,2.88)
block(screen,-.65,12.715,1.87,3.91,.04,2.81)
block(metal,-.65,12.65,3.36,4.09,.18,.13)
block(graphite,-.65,12.68,.456,4,.07,.04)
for i in range(5):
    y = 8.9+i*.78
    z = .29+i*.37
    block(deck,-6.44,y,z/2,6.24,.77,z)
    block(ash,-6.44,y-.395,z-.055,6.24,.04,.094)
    block(ash,-6.44,y+.12,z+.33,6.18,.34,.055)
    block(ash,-6.44,y+.31,z+.59,6.18,.044,.145)
    block(ash,-6.44,y+.31,z+.77,6.18,.044,.115)
    for j in range(8):
        x = -9.44+j*.86
        block(graphite,x,y+.32,z+.41,.036,.048,.82)
        block(graphite,x,y+.02,z+.16,.04,.05,.32)
        block(graphite,x,y+.14,z+.293,.044,.36,.04)
block(floor,-8.1,6.05,.105,3.1,4.9,.08,.29)
for x in [-9.58,-6.62]:
    block(metal,x,6.05,.994,.044,4.9,.044,.29)
    block(metal,x,6.05,.184,.034,4.9,.034,.29)
    for j in range(6):
        block(metal,x,3.6+j*.98,.41+.058*j,.036,.036,.88)
block(day,4.015,8,1.85,.03,10,3.7)
for j in range(7):
    block(enamel,3.985,3.74+j*1.4,.49,.04,1.35,.78)
    block(metal,3.91,3.74+j*1.4,.9,.17,1.38,.055)
for i in range(5):
    block(metal,-.65+i*.93-1.86,12.51,3.37,.085,.23,.14)
    block(lamp,-.65+i*.93-1.86,12.47,3.294,.076,.14,.012)
for i in range(8):
    block(metal,3.96,3.1+i*1.4,1.85,.11,.065,3.7)
for z in [.08,1.05,2.64,3.59]:
    block(metal,3.96,8,z,.11,10,.07)
block(graphite,-2.9,8,3.73,13.8,10,.09)
for i in range(24):
    block(graphite,-9.78+i*.6,8,3.61,.021,10,.17)
for j in range(17):
    block(graphite,-2.9,3.17+j*.6,3.61,13.8,.021,.17)
for i in range(11):
    for j in range(8):
        x,y = -9.18+1.2*i,3.77+1.2*j
        if (i+2*j)%4 == 0:
            block(metal,x,y,3.56,1.173,1.174,.055)
        elif i%2 and j%2:
            for k in range(4):
                block(lamp,x-.206+k*.137,y,3.555,.104,.49,.026)

block(passage,-2.9,-1,-.06,13.8,8,.12)
oak = material("Joinery", (.45,.245,.105))
warm = material("Warm", (1,.76,.46), 5)
block(graphite,0,1.35,2.38,4.32,1.24,.12)
block(oak,0,.755,2.27,4.34,.11,.32)
for side in (-1,1):
    block(graphite,2.094*side,1.59,1.17,.073,.073,2.34)
    block(oak,2.115*side,1.35,2.27,.09,1.22,.32)
    block(graphite,1.87*side,.83,3.01,.023,.023,1.21)
for j in range(12):
    block(oak,0,.84+j*.094,2.30,4.16,.073,.045)
for y in (.95,1.70):
    block(warm,0,y,2.263,3.95,.026,.016)
for x in (-1.4,0,1.4):
    bpy.ops.object.light_add(type='AREA',location=(x,1.19,2.19))
    key = bpy.context.object.data
    key.color, key.energy, key.size = (1,.73,.43), 34, 1.1
for i in range(46):
    x = -9.71+i*.3
    block(oak,x,2.849,3.175,.258,.045,.755)
    for j in range(3):
        block(graphite,x-.1+.1*j,2.82,3.175,.012,.014,.752)
block(graphite,-2.9,2.78,2.75,13.8,.33,.086)
block(warm,-2.9,2.64,2.707,13.74,.032,.012)
for x in (-5,3.3):
    for n in range(9):
        block(oak,x-.312+n*.078,2.326,1.83,.063,.06,3.25)
    block(graphite,x,2.32,.125,.73,.12,.25)
for x in (-8.4,-5.6,-2.8,0,2.8):
    block(graphite,x,-1,3.48,.13,7.98,.255)
    for dx in (-.083,.083):
        block(metal,x+dx,-1,3.355,.034,7.98,.018)
for x in (-9.12,-7.72,-6.32,-4.92,-3.52,-2.12,-.72,.68,2.08,3.48):
    if -4.2 < x < -2.8:
        continue
    block(graphite,x,3,.195,1.35,.14,.28)
    block(metal,x,2.914,.337,1.35,.04,.02)
block(plaster,-2.9,-1,3.69,13.8,8,.12)
for x in (-5,3.3):
    block(plaster,x,2.7,1.82,.7,.65,3.64)
    block(enamel,x,2.7,.102,.725,.674,.204)
    for z in (1.08,2.19,3.3):
        block(metal,x,2.37,z,.697,.018,.009)
    for dx in (-.342,.342):
        block(metal,x+dx,2.373,1.82,.019,.019,3.63)
for i in range(11):
    x = -9.8+i*1.4
    block(graphite,x,3,1.82,.049,.115,3.64)
    block(metal,x,2.938,1.82,.026,.009,3.64)
for z in (.066,2.67,3.54):
    block(graphite,-2.9,3,z,13.8,.11,.09)
    block(metal,-2.9,2.94,z,13.8,.01,.026)
block(plaster,-2.9,2.98,3.17,13.8,.175,.885)
block(graphite,-2.9,2.871,2.752,13.8,.044,.04)
for j in range(14):
    block(metal,-2.9,3-j*.6,3.616,13.8,.013,.02)
for i in range(12):
    x = -9.8+i*1.2
    block(metal,x,-1,3.617,.012,8,.02)
    if i%2:
        for y in (-3.3,-.9,1.5):
            block(graphite,x,y,3.59,1.21,.305,.064)
            block(lamp,x,y,3.55,1.17,.274,.025)
            for k in range(10):
                block(metal,x-.54+.12*k,y,3.531,.009,.28,.027)
for i in range(10):
    x = -9.8+i*1.53
    block(graphite,x,-4.91,1.8,.095,.13,3.62)
for z in (.48,2.76,3.56):
    block(graphite,-2.9,-4.91,z,13.8,.14,.105)
block(plaster,-2.9,-4.91,.22,13.8,.16,.44)
for x in (4,-9.8):
    block(plaster,x,1.24,1.8,.12,3.52,3.6)
    block(enamel,x,1.24,.12,.15,3.52,.24)
    block(plaster,x,-4.48,1.8,.12,1.04,3.6)
    block(plaster,x,-2.24,3.18,.12,3.44,.84)
    block(metal,x,-2.24,2.73,.16,3.44,.06)
    for y in (-3.96,-.52):
        block(metal,x,y,1.36,.16,.065,2.72)

objects = []
for name,(verts,faces,ids) in groups.items():
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    obj = bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    objects.append(obj)
    for m in materials:
        mesh.materials.append(m)
    for p,idx in zip(mesh.polygons,ids):
        p.material_index = idx

for x,y,z,power,size in [(0,1,3.35,135,3),(-4,-1,3.4,90,3),(-5,6,3.4,175,4),(-5,11,3.4,150,4),(-.6,11,3.4,165,3),(2,7,3.4,240,4)]:
    bpy.ops.object.light_add(type='AREA',location=(x,y,z))
    light = bpy.context.object.data
    light.energy, light.size = power,size

bpy.ops.object.light_add(type='SUN',location=(4,-10,5))
sun = bpy.context.object
sun.data.energy = 6.8
sun.data.angle = .035
sun.data.color = (1,.865,.69)
sun.rotation_euler = Vector((-.41,1,-.44)).to_track_quat('-Z','Y').to_euler()
bpy.ops.import_scene.gltf(filepath=str(Path(__file__).resolve().parents[2]/"frontend/public/models/props/bakery.glb"))
for prop in bpy.context.selected_objects:
    if not prop.parent:
        prop.location.z += .004
bpy.ops.object.select_all(action='DESELECT')
room = bpy.data.objects["Interior"]
corridor = bpy.data.objects["Passage"]
corridor.select_set(True)
room.select_set(True)
bpy.context.view_layer.objects.active = room
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(island_margin=.0025,margin_method='ADD')
bpy.ops.object.mode_set(mode='OBJECT')
atlas = bpy.data.images.new("Square daylight",width=3072,height=3072)
for m in materials:
    nodes = m.node_tree.nodes
    target = nodes.new("ShaderNodeTexImage")
    target.image = atlas
    nodes.active = target
bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT','COLOR'},margin=3)
atlas.pack()
baked = material("Square daylight", (1,1,1))
tree = baked.node_tree
texture = tree.nodes.new("ShaderNodeTexImage")
texture.image = atlas
tree.links.new(texture.outputs["Color"],tree.nodes["Principled BSDF"].inputs["Base Color"])
for o in (room,corridor):
    o.data.materials.clear()
    o.data.materials.append(baked)
for obj in objects:
    obj.select_set(True)
    if obj not in (room,corridor):
        m = obj.data.materials[obj.data.polygons[0].material_index]
        obj.data.materials.clear()
        obj.data.materials.append(m)
assert len(room.data.uv_layers) == 1
bpy.ops.export_scene.gltf(filepath=str(output),export_format='GLB',export_yup=True,use_selection=True,
                          export_animations=False,export_image_format='JPEG',export_jpeg_quality=93)
print(output,output.stat().st_size,"bytes,",sum(len(o.data.loop_triangles) for o in objects),"triangles")
if len(args)>1:
    scene.cycles.samples = 8
    shader = tree.nodes.new("ShaderNodeEmission")
    tree.links.new(texture.outputs["Color"],shader.inputs["Color"])
    tree.links.new(shader.outputs[0],tree.nodes["Material Output"].inputs["Surface"])
    scene.render.resolution_x,scene.render.resolution_y = 960,540
    scene.render.resolution_percentage = 100
    bpy.ops.object.camera_add(location=(2.45,-4.28,1.56))
    camera = scene.camera = bpy.context.object
    camera.data.lens = 31
    camera.rotation_euler = (Vector((-.25,1.35,1.46))-camera.location).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath = str(Path(args[1]).resolve())
    bpy.ops.render.render(write_still=True)
