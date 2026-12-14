import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from uniform import build

assets, clip, output, preview = [Path(a).resolve() for a in sys.argv[sys.argv.index("--")+1:]]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.preferences.addon_enable(module="bl_ext.user_default.mpfb")
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService

scene = bpy.context.scene
scene.render.fps = 30
scene.frame_start, scene.frame_end = 0, 39
bpy.ops.import_scene.gltf(filepath=str(clip))
source = {o.name:o for o in scene.objects}
samples = []
for frame in range(40):
    scene.frame_set(frame)
    samples.append({name:obj.matrix_world.translation.copy() for name,obj in source.items()})
samples[-1] = samples[0]
for obj in source.values():
    bpy.data.objects.remove(obj, do_unlink=True)
scene.frame_set(0)
parts = []


def textured(obj, name, path, alpha=False, crop=False):
    image = bpy.data.images.load(str(path))
    if crop:
        uv = obj.data.uv_layers.active.data
        w,h = image.size
        coords = np.array([tuple(item.uv) for item in uv])
        left,bottom = np.maximum(0, (coords.min(axis=0)*[w,h]).astype(int)-4)
        right,top = np.minimum([w,h], (coords.max(axis=0)*[w,h]).astype(int)+5)
        raw = np.empty(w*h*4, dtype=np.float32)
        image.pixels.foreach_get(raw)
        region = raw.reshape(h,w,4)[bottom:top,left:right].copy()
        image = bpy.data.images.new(name, width=int(right-left), height=int(top-bottom))
        image.pixels.foreach_set(region.ravel())
        for item,(u,v) in zip(uv,coords):
            item.uv = ((u*w-left)/(right-left),(v*h-bottom)/(top-bottom))
    scale = min(1, (768 if crop else 512)/max(image.size))
    image.scale(*(round(s*scale) for s in image.size))
    image.pack()
    mat = bpy.data.materials.new(name)
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    tree = mat.node_tree
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.image = image
    bsdf = tree.nodes["Principled BSDF"]
    tree.links.new(tex.outputs["Color"],bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = .57 if alpha else .68
    if name.endswith("bob02"):
        tint=tree.nodes.new("ShaderNodeMixRGB")
        tint.blend_type='MULTIPLY'
        tint.inputs[0].default_value=1
        tint.inputs[2].default_value=(.079,.06,.055,1)
        tree.links.new(tex.outputs["Color"],tint.inputs[1])
        tree.links.new(tint.outputs[0],bsdf.inputs["Base Color"])
    if alpha:
        cut = tree.nodes.new("ShaderNodeMath")
        cut.operation = "GREATER_THAN"
        cut.inputs[1].default_value = .33
        tree.links.new(tex.outputs["Alpha"],cut.inputs[0])
        tree.links.new(cut.outputs[0],bsdf.inputs["Alpha"])


def face(style, gender, styles):
    config = TargetService.get_default_macro_info_dict()
    config.update(gender=gender,age=.4,race={"asian":1.,"african":0.,"caucasian":0.})
    human = HumanService.create_human(macro_detail_dict=config)
    human.modifiers.clear()
    bpy.context.view_layer.update()
    def copy_mesh(obj, label):
        mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        duplicate = bpy.data.objects.new(style+label,mesh)
        scene.collection.objects.link(duplicate)
        parts.append(duplicate)
        return duplicate

    head = copy_mesh(human,"Face")
    bm = bmesh.new()
    bm.from_mesh(head.data)
    body = human.vertex_groups["body"].index
    deform = bm.verts.layers.deform.active
    top = max(v.co.z for v in bm.verts if body in v[deform])
    remove = [v for v in bm.verts if body not in v[deform] or v.co.z < top-.259]
    bmesh.ops.delete(bm,geom=remove,context='VERTS')
    bm.to_mesh(head.data)
    bm.free()
    sex = "male" if gender>.5 else "female"
    textured(head,style+"Skin",assets/f"skins/young_asian_{sex}/young_lightskinned_{sex}_diffuse3.png",crop=True)
    for kind,folder,stem,texture in [
        ("Eyes","eyes","low-poly","eyes/materials/brown_eye.png"),
        ("Eyebrows","eyebrows","eyebrow001","eyebrows/eyebrow001/eyebrow001.png"),
        *[("Hair","hair",hair,f"hair/{hair}/{hair}_diffuse.png") for hair in styles]
    ]:
        path = assets/folder/stem/(stem+".mhclo")
        prop = HumanService.add_mhclo_asset(str(path),human,kind,subdiv_levels=0)
        label = stem if kind=="Hair" else kind
        part = copy_mesh(prop,label)
        textured(part,style+label,assets/texture,alpha=kind!="Eyes")
        bpy.data.objects.remove(prop,do_unlink=True)
    bpy.data.objects.remove(human,do_unlink=True)
    for obj in parts[-(3+len(styles)):]:
        for v in obj.data.vertices:
            x,y,z = v.co
            v.co = (x*1.11,(y+.021)*1.07,1.598+(z-top)*1.1)
            if v.co.z<1.36 and obj==head:
                t=min(1.,(1.36-v.co.z)/.04)
                v.co.y -= .009*t
                v.co.z -= .036*t
                v.co.x=max(-.049,min(.049,v.co.x))
                v.co.y=max(-.055,min(.047,v.co.y))
        for p in obj.data.polygons:
            p.use_smooth=True


face("A",.92,["short01","short02","short03"])
face("B",.12,["bob02","short02","short04"])
vertices,faces,colors,limbs = [],[],[],{}
build(vertices,faces,colors,limbs=limbs)
vertices=[(x*.929,y,z) for x,y,z in vertices]
mesh = bpy.data.meshes.new("School uniform")
mesh.from_pydata(vertices,[],faces)
mesh.update()
shirt = bpy.data.objects.new("Uniform",mesh)
scene.collection.objects.link(shirt)
attr = mesh.color_attributes.new(name="Fabric",type="FLOAT_COLOR",domain="POINT")
for item,color in zip(attr.data,colors):
    item.color=color
for p in mesh.polygons:
    p.use_smooth = abs(p.normal.z)<.995
fabric = bpy.data.materials.new("Fabric")
tree=fabric.node_tree
node=tree.nodes.new("ShaderNodeVertexColor")
node.layer_name=attr.name
tree.links.new(node.outputs["Color"],tree.nodes["Principled BSDF"].inputs["Base Color"])
tree.nodes["Principled BSDF"].inputs["Roughness"].default_value=.78
mesh.materials.append(fabric)

bones = {
    "Body":(None,(0,0,.79),(0,0,1.305),"pelvis","neck_01"),
    "Face":("Body",(0,0,1.305),(0,0,1.58),"Head","head_leaf")
}
weights = {}
for s,side in [(-1,"_r"),(1,"_l")]:
    hip,knee,ankle = (.077*s,0,.79),(.077*s,0,.43),(.077*s,0,.096)
    shoulder,elbow,wrist = (.175*s,0,1.24),(.199*s,.01,1.032),(.191*s,-.036,.77)
    bones.update({
        "Thigh"+side:("Body",hip,knee,"thigh"+side,"calf"+side),
        "Calf"+side:("Thigh"+side,knee,ankle,"calf"+side,"foot"+side),
        "Foot"+side:("Calf"+side,ankle,(.077*s,-.124,.046),"foot"+side,"ball"+side),
        "Arm"+side:("Body",shoulder,elbow,"upperarm"+side,"lowerarm"+side),
        "Forearm"+side:("Arm"+side,elbow,wrist,"lowerarm"+side,"hand"+side)
    })
    for kind in ["leg","arm"]:
        for i in limbs[kind,s]:
            z = vertices[i][2]
            if kind=="arm":
                a,b,t = ("Arm"+side,"Body",(z-1.19)/.09) if z>1.16 else ("Forearm"+side,"Arm"+side,(z-.98)/.1)
            elif z<.22:
                a,b,t = "Foot"+side,"Calf"+side,(z-.072)/.063
            elif z<.65:
                a,b,t = "Calf"+side,"Thigh"+side,(z-.365)/.13
            else:
                a,b,t = "Thigh"+side,"Body",(z-.621)/.098
            t=max(0,min(1,t))
            weights[i]={a:1-t,b:t}

rig=bpy.data.armatures.new("Walk")
actor=bpy.data.objects.new("Walker",rig)
scene.collection.objects.link(actor)
bpy.context.view_layer.objects.active=actor
bpy.ops.object.mode_set(mode='EDIT')
for name,(parent,start,end,_,_) in bones.items():
    b=rig.edit_bones.new(name)
    b.head,b.tail=start,end
    if parent:
        b.parent=rig.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
for obj in parts+[shirt]:
    obj.parent=actor
    obj.modifiers.new("Skin","ARMATURE").object=actor
    if obj==shirt:
        for name in bones:
            obj.vertex_groups.new(name=name)
        for i in range(len(vertices)):
            for name,value in weights.get(i,{"Body":1}).items():
                if value:
                    obj.vertex_groups[name].add([i],value,'REPLACE')
    else:
        obj.vertex_groups.new(name="Face").add(list(range(len(obj.data.vertices))),1,'REPLACE')

for frame,sample in enumerate(samples):
    scene.frame_set(frame)
    rotations={}
    for name,(parent,start,end,a,b) in bones.items():
        rest = Vector(end)-Vector(start)
        direction=sample[b]-sample[a]
        if name=="Body":
            direction.y *= .5
        if name=="Face":
            direction=Vector((direction.x*.24,-.09,1))
        delta=rest.rotation_difference(direction)
        rotations[name]=delta
        basis=rig.bones[name].matrix_local.to_quaternion()
        pose=actor.pose.bones[name]
        rotation=basis.inverted() @ (rotations[parent].inverted() @ delta if parent else delta) @ basis
        if frame and rotation.dot(pose.rotation_quaternion)<0:
            rotation.negate()
        pose.rotation_quaternion=rotation
        pose.keyframe_insert("rotation_quaternion",frame=frame)
    pose=actor.pose.bones["Body"]
    pose.location=(sample["pelvis"].x*.6,0,0)
    bpy.context.view_layer.update()
    sole = []
    for side in ("_l","_r"):
        foot=actor.pose.bones["Foot"+side]
        transform=foot.matrix @ foot.bone.matrix_local.inverted()
        sole.extend((transform @ Vector((foot.bone.head_local.x,y,0))).z for y in (-.17,.088))
    pose.location.y=-min(sole)
    pose.keyframe_insert("location",frame=frame)

actor.animation_data.action.name="Walk"
scene.frame_set(0)
bpy.ops.object.select_all(action="DESELECT")
for obj in parts+[shirt,actor]:
    obj.select_set(True)
assert len(actor.pose.bones)==12 and len(samples)==40
assert all(len(v.groups) for v in shirt.data.vertices)
assert max(s["foot_l"].z for s in samples)-min(s["foot_l"].z for s in samples)>.04
bpy.ops.export_scene.gltf(filepath=str(output),export_format="GLB",use_selection=True,
                          export_yup=True,export_animation_mode="ACTIVE_ACTIONS",export_frame_range=True)
print("Exported",output,output.stat().st_size)
scene.render.engine="CYCLES"
scene.cycles.samples=6
scene.render.resolution_percentage=100
scene.render.resolution_x,scene.render.resolution_y=680,720
scene.world=bpy.data.worlds.new("Studio")
scene.world.node_tree.nodes["Background"].inputs["Color"].default_value=(.38,.44,.52,1)
bpy.ops.object.camera_add(location=(1.3,-5,1.6))
camera=scene.camera=bpy.context.object
camera.data.type="ORTHO"
camera.data.ortho_scale=1.92
camera.rotation_euler=(Vector((0,0,.81))-camera.location).to_track_quat("-Z","Y").to_euler()
for pos in [(-2,-3,4),(2,1,3)]:
    bpy.ops.object.light_add(type="AREA",location=pos)
    bpy.context.object.data.energy=180
    bpy.context.object.data.size=2
for i,hair in enumerate(["Ashort01","Ashort02","Ashort03","Bbob02","Bshort02","Bshort04"]):
    scene.frame_set(i*5)
    for o in parts:
        o.hide_render=o.name not in [hair,hair[0]+"Face",hair[0]+"Eyes",hair[0]+"Eyebrows"]
    scene.render.filepath=str(preview/(hair+"-walker.png"))
    bpy.ops.render.render(write_still=True)
