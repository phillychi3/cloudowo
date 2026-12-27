import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion, Vector

args = sys.argv[sys.argv.index('--') + 1:]
OUT = Path(args[1])
ONLY = {int(v) for v in args[2].split(',')} if len(args) > 2 else None
OUT.mkdir(parents=True, exist_ok=True)

W, H, PPU = 224, 292, 180  # 一格的像素，以及每個模型單位幾像素
FLOOR = 0.06  # 腳底以下留的空間
PITCH = math.radians(5)  # 鏡頭略高，看得到一點鞋面
WALK, RUN, IDLE = 16, 12, 12
SIDE, STAND = 58, 36  # 走動和站立時轉向側面的角度
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)

bpy.ops.wm.open_mainfile(filepath=args[0], load_ui=False, use_scripts=False)
rig = bpy.data.objects['Shinano']
bones = rig.pose.bones
face = bpy.data.objects['Body'].data.shape_keys.key_blocks
jacket = bpy.data.objects['Jacket'].data.shape_keys.key_blocks
back = bpy.data.objects['back'].data.shape_keys.key_blocks


def R(axis, deg):
    return Quaternion(Vector(axis), math.radians(deg))


def turn(name, q):
    """以骨架座標軸旋轉，子骨頭會跟著"""
    p = bones[name]
    q0 = p.bone.matrix_local.to_quaternion()
    p.rotation_mode = 'QUATERNION'
    p.rotation_quaternion = q0.inverted() @ q @ q0


def arm(side, upper, fore, curl, bunch=0.0):
    s = 1 if side == 'L' else -1
    axis = Vector((s, 0, 0))
    u = axis.rotation_difference(Vector(upper).normalized()) @ R(X, 4 * s)
    v = Vector(fore).normalized()
    f = axis.rotation_difference(v) @ R(X, 4 * s)
    turn('Upper_arm_' + side, u)
    turn('Lower_arm_' + side, u.inverted() @ f)
    turn('Hand_' + side, R(X, -7 * s))
    jacket['Cuff.' + side].value = bunch
    belt = bones['SleevesBelt_01_' + side]
    belt.location = belt.bone.matrix_local.to_quaternion().inverted() @ Vector((-s * 0.108 * bunch, 0, 0))
    # 袖口的帶子自己往下垂
    prev = f
    for j in range(3):
        fall = (v * (0.5 - j * 0.2) + Vector((s * 0.12, 0, -1)) * (0.5 + j * 0.2)).normalized()
        goal = v.rotation_difference(fall) @ f
        turn(f'SleevesBelt_0{j + 1}_{side}', prev.inverted() @ goal)
        prev = goal
    for finger in ('Index', 'Middle', 'Ring', 'Little'):
        for part, k in (('Proximal', 1), ('Intermediate', 0.8), ('Distal', 0.4)):
            turn(f'{finger}_{part}_{side}', R(Y, s * curl * k))


def leg(side, thigh, knee, sole):
    """sole：鞋底相對地面的角度，正值是腳跟離地"""
    turn('Upper_leg_' + side, R(X, -thigh))
    turn('Lower_leg_' + side, R(X, knee))
    turn('Foot_' + side, R(X, thigh - knee + sole))


def flow(drag, wave, phase):
    """頭髮、尾巴和外套慢半拍跟上"""
    turn('back_root', R(X, drag * 0.42 + 3 * wave * math.sin(phase * 2 - 0.9)))
    for side, s in (('L', 1), ('R', -1)):
        turn('back_root_mirror_' + side, R(X, drag * 0.3 + 4 * wave * math.sin(phase * 2 - 1.5)))
        turn('sideLow_root_' + side, R(X, drag * 0.2 + 3 * wave * math.sin(phase * 2 - 1.2)))
        turn('Hair_ear_1_' + side, R(X, drag * 0.25))
        turn('CatEar_' + side, R(X, drag * 0.25))
        for chain in ('02', '03', '04'):
            for k in (2, 4):
                turn(f'Jacket_{chain}_0{k}_{side}', R(X, drag * 0.2 + 2 * wave * math.sin(phase * 2 - k * 0.4)))
    for i in range(1, 9):
        turn(f'Tail{i}', R(X, drag * (0.55 if i < 4 else 0.12)) @ R(Y, (2.5 + 2.5 * wave) * math.sin(phase - i * 0.5)))
    turn('LegPocket_Acc_01', R(X, drag * 0.4 + 10 * wave * math.sin(phase * 2 - 1)))
    turn('IDCard_Const', R(X, 7 * wave * math.sin(phase * 2 - 1.3)))
    back['Breeze'].value = 0.15 + 0.3 * (0.5 + 0.5 * math.sin(phase))


def clear():
    for b in bones:
        b.matrix_basis = Matrix.Identity(4)
    face['eye_close'].value = 0


bump = lambda a, center, power: max(0.0, math.cos(a - math.radians(center))) ** power


def walk(t):
    a = t * math.tau
    for side, p in (('L', a), ('R', a + math.pi)):
        leg(side, 5 + 23 * math.sin(p), 7 + 50 * bump(p, -12, 1.6), 34 * bump(p, 285, 2.2) - 13 * bump(p, 75, 3))
    turn('Hips', R(Z, 5 * math.sin(a)) @ R(Y, 1.6 * math.cos(a)))
    turn('Spine', R(X, 3) @ R(Z, -6 * math.sin(a)))
    turn('Chest', R(Z, -5 * math.sin(a)))
    turn('Head', R(Z, 4 * math.sin(a)) @ R(X, -2 + 1.4 * math.sin(2 * a)))
    k = math.sin(a)
    arm('R', (-0.24, 0.04 - 0.42 * k, -1), (-0.2, -0.2 - 0.5 * k, -0.95), 18)
    arm('L', (0.26, -0.1 + 0.1 * k, -1), (0.16, -0.95 + 0.1 * k, -0.62), 62, 0.55)
    flow(14, 1, a)
    return 0


def run(t):
    a = t * math.tau
    for side, p in (('L', a), ('R', a + math.pi)):
        leg(side, 13 + 38 * math.sin(p), 16 + 82 * bump(p, -14, 1.5), 42 * bump(p, 290, 1.8) - 8 * bump(p, 80, 3))
    turn('Hips', R(X, 5) @ R(Z, 8 * math.sin(a)))
    turn('Spine', R(X, 7) @ R(Z, -9 * math.sin(a)))
    turn('Chest', R(Z, -8 * math.sin(a)))
    turn('Head', R(Z, 8 * math.sin(a)) @ R(X, -9 + 2 * math.sin(2 * a)))
    k = math.sin(a)
    arm('R', (-0.3, 0.12 - 0.72 * k, -0.95), (-0.12, -0.75 - 0.45 * k, -0.5 + 0.25 * k), 40, 0.4)
    arm('L', (0.32, -0.1 + 0.28 * k, -0.95), (0.16, -1, -0.3 + 0.1 * k), 62, 0.6)
    flow(40, 1.5, a)
    return 0.065 * abs(math.sin(a)) ** 2.5


def idle(t):
    a = t * math.tau
    breath = math.sin(a)
    leg('L', 3, 3, 0)
    leg('R', -3, 5, 0)
    turn('Spine', R(X, 0.8 + 0.8 * breath) @ R(Y, -1.2))
    turn('Chest', R(X, -0.6 - 1.1 * breath))
    turn('Head', R(X, 1 + 1.0 * math.sin(a - 0.8)) @ R(Y, 2.5))
    arm('R', (-0.24 - 0.01 * breath, 0.05, -1), (-0.18, -0.16, -0.97), 14)
    arm('L', (0.26, -0.08, -1), (0.16, -0.98, -0.6 + 0.03 * breath), 62, 0.55)
    flow(2, 0.6, a)
    return 0


frames = []
for sign in (1, -1):
    frames += [(walk, i / WALK, sign * SIDE, 0) for i in range(WALK)]
    frames += [(run, i / RUN, sign * SIDE, 0) for i in range(RUN)]
    frames += [(idle, i / IDLE, sign * STAND, 0) for i in range(IDLE)]
    frames += [(idle, 0.5, sign * STAND, 1)]
TURNS = [50, 18, 0, -18, -50]
frames += [(idle, 0, yaw, 0) for yaw in TURNS]


# 白髮和白皮膚縮小後會糊在一起，烘焙時就把冷暖和深淺拉開：(乘上的顏色, 加深程度)
GRADE = {
    'white2_PoiToon': ((0.84, 0.84, 0.90), 1.4),
    'Shinano_hair': ((0.92, 0.86, 0.90), 1.3),
    'Shinano_body': ((1.0, 0.84, 0.76), 1.0),
    'Shinano_face': ((1.0, 0.84, 0.76), 2.0),
    'Shinano_face_alpha': ((1.0, 0.84, 0.76), 2.0),
}

# ── 材質改成純顏色；同一套材質再切換成輸出表面方向 ──
switches = []
for m in bpy.data.materials:
    if not m.node_tree:
        continue
    nt = m.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None)
    if not bsdf or not out:
        continue
    new = nt.nodes.new
    link = nt.links.new
    base, alpha = bsdf.inputs['Base Color'], bsdf.inputs['Alpha']
    halo = bsdf.inputs['Emission Strength'].default_value > 0.5
    # 顏色乘上接觸陰影，縮小後仍看得出衣服的層次
    ao = new('ShaderNodeAmbientOcclusion')
    ao.inputs['Distance'].default_value = 0.09
    lift = new('ShaderNodeMapRange')
    lift.inputs['To Min'].default_value = 1.0 if halo else 0.42
    link(ao.outputs['AO'], lift.inputs['Value'])
    tone = new('ShaderNodeVectorMath')
    tone.operation = 'SCALE'
    if base.links:
        link(base.links[0].from_socket, tone.inputs[0])
    else:
        tone.inputs[0].default_value = base.default_value[:3]
    link(lift.outputs['Result'], tone.inputs['Scale'])
    tint, depth = GRADE.get(m.name, ((1, 1, 1), 1.0))
    deep = new('ShaderNodeGamma')
    deep.inputs['Gamma'].default_value = depth
    link(tone.outputs[0], deep.inputs['Color'])
    graded = new('ShaderNodeVectorMath')
    graded.operation = 'MULTIPLY'
    graded.inputs[1].default_value = tint
    link(deep.outputs[0], graded.inputs[0])
    geo = new('ShaderNodeNewGeometry')
    enc = new('ShaderNodeVectorMath')
    enc.operation = 'MULTIPLY_ADD'
    link(geo.outputs['Normal'], enc.inputs[0])
    # 長度為零的方向代表自己會發光（頭上的光環）
    enc.inputs[1].default_value = (0, 0, 0) if halo else (0.5, 0.5, 0.5)
    enc.inputs[2].default_value = (0.5, 0.5, 0.5)
    pick = new('ShaderNodeMix')
    pick.data_type = 'VECTOR'
    vec = [s for s in pick.inputs if s.type == 'VECTOR' and s.name in 'AB']
    link(graded.outputs[0], vec[0])
    link(enc.outputs[0], vec[1])
    emit = new('ShaderNodeEmission')
    link(next(s for s in pick.outputs if s.type == 'VECTOR'), emit.inputs['Color'])
    clearer = new('ShaderNodeBsdfTransparent')
    mix = new('ShaderNodeMixShader')
    if alpha.links:
        link(alpha.links[0].from_socket, mix.inputs[0])
    else:
        mix.inputs[0].default_value = alpha.default_value
    link(clearer.outputs[0], mix.inputs[1])
    link(emit.outputs[0], mix.inputs[2])
    link(mix.outputs[0], out.inputs['Surface'])
    switches.append(pick.inputs[0])

sc = bpy.context.scene
sc.render.engine = 'BLENDER_EEVEE'
sc.eevee.taa_render_samples = 24
sc.render.film_transparent = True
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'
sc.render.image_settings.compression = 15
sc.view_settings.look = 'None'
sc.view_settings.exposure = 0
sc.view_settings.gamma = 1
cam = sc.camera
cam.data.type = 'ORTHO'
cam.data.ortho_scale = max(W, H) / PPU
cam.data.clip_start = 0.01

shoes = bpy.data.objects['Shoes']
meta = []
for i, (act, t, yaw, blink) in enumerate(frames):
    clear()
    lift_off = act(t)
    face['eye_close'].value = blink
    bpy.context.view_layer.update()
    ev = shoes.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = ev.to_mesh()
    ground = min((ev.matrix_world @ v.co).z for v in me.vertices) - lift_off
    ev.to_mesh_clear()

    # 轉鏡頭而不是轉角色；手的位置換算到轉身後的座標
    rad = math.radians(yaw)
    spin = Matrix.Rotation(rad, 3, 'Z')
    hand = spin @ (rig.matrix_world @ bones['Middle_Proximal_L'].head)
    meta.append([round(hand.x, 3), round(hand.z - ground, 3), round(-hand.y, 3)])
    if ONLY is not None and i not in ONLY:
        continue
    view = spin.inverted() @ Vector((0, -math.cos(PITCH), math.sin(PITCH)))
    # 畫面底邊落在腳底下方 FLOOR
    center = Vector((0, 0, ground - FLOOR + H / PPU / 2))
    cam.location = center + view * 6
    cam.rotation_euler = (-view).to_track_quat('-Z', 'Y').to_euler()
    for kind, transform, k in (('c', 'Standard', 0), ('n', 'Raw', 1)):
        for s in switches:
            s.default_value = k
        sc.view_settings.view_transform = transform
        sc.render.filepath = str(OUT / f'{i:03d}{kind}.png')
        bpy.ops.render.render(write_still=True)

(OUT / 'meta.json').write_text(json.dumps({
    'w': W, 'h': H, 'ppu': PPU, 'floor': FLOOR, 'walk': WALK, 'run': RUN, 'idle': IDLE,
    'side': SIDE, 'stand': STAND, 'turns': TURNS, 'hand': meta,
}))
print('BAKED', len(frames))
