"""Everything else on the road: source GLBs -> public/biscayne/cars/f_<type>.binz, three levels in one mesh each (wheels numbered 1..4 in `part`, so one draw call per level).
   python fleet.py sedan taxi ... [--look]"""
import sys, os, re, json, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit as K, glb, tyre as TY, hero as H, far_shade
G = H.G; B = H.B; GLOSS, PLA = 'gloss', 'plastic'; TAN, RED, CREAM = G(.42, .33, .24, .6), G(.36, .06, .05, .55), G(.62, .58, .5, .6)
hue = lambda c: (c.max(1) - c.min(1)) / np.maximum(c.max(1), .02)
yellow = lambda c: (c[:, 0] > .45) & (c[:, 1] > .35) & (c[:, 2] < .25); red = lambda c: (c[:, 0] > .3) & (c[:, 1] < .22) & (c[:, 2] < .25); orange = lambda c: (c[:, 0] > .6) & (c[:, 1] > .25) & (c[:, 1] < .72) & (c[:, 2] < .35); blue = lambda c: (c[:, 2] > c[:, 0] * 1.5) & (c[:, 2] > .2); dark = lambda c: c.max(1) < .16; pale = lambda c: c.min(1) > .55
class Pick: # by the colour the picture has there: first rule that fits; else colour itself
    def __init__(s, *rules, rough=.5, metal=0, rest=None): s.r, s.rough, s.metal, s.rest = rules, rough, metal, rest # rest = a material for what no rule takes
OWN = lambda ro=.5, me=0: Pick(rough=ro, metal=me)
front, rear = (lambda c: c[:, 2] > 0), (lambda c: c[:, 2] < 0)
F = dict(
    sedan=dict(src='55aa8011', yaw=0, L=4.93, tyre='malibutyre', mats={'malibupaint': 'paint', 'malibu_blackmetal': GLOSS, 'malibuchrome': 'chrome', 'malibuglass': 'glass', 'malibuleather': 'leather', 'malibuorange': 'amber', 'malibured': 'redglass', 'malibu_rim': 'satin', 'material': 'low', 'tled': 'tail', 'white': 'satin'}, rules=[('malibuchrome', B(y=(.72, .95), z=(-2.6, -1.9), ax=(0, .75)), 'drop'), ('malibuchrome', B(y=(.5, .8), ax=(.8, 1.1), z=(-1.4, 1.4)), 'paint'), ('malibuchrome|white', B(y=(.95, 1.5), z=(-1.6, 1.2)), GLOSS)], rim='satin', plate=(.80, -2.44, 14), badges=[((.75, 1.2), .55, .95, .35, 1.45, 1)]),
    saloon=dict(emblem=(.625, .098, 2.118), src='119c5e10', yaw=180, L=4.9, tyre='mat_tires', mats={'mat_body': 'paint', 'mat_salon': 'plastic', 'mat_wheels': 'rim', 'mat_plastic': PLA, 'mat_chrome': 'chrome', 'mat_leather': 'leather', 'mat_rubber': 'rubber', 'mat_bottom': 'under', 'mat_inside_panel': 'plastic', 'mat_inside_gauges': 'plastic', 'mat_lights': 'reflector', 'mat_lights_glass': 'clear', 'mat_lights_glass2': 'redglass', 'mat_brakes': 'disc', 'mat_glass': 'glass'}, rules=[('mat_lights/|mat_lights$', rear, 'tail'), ('mat_lights/|mat_lights$', B(z=(1.6, 2.6), y=(.55, .9)), 'low'), ('mat_chrome', B(ax=(0, .16), z=(-2.6, -2.2), y=(.7, 1.1)), 'drop'), ('mat_chrome', B(ax=(0, .147), y=(.5, .76), z=(2.0, 2.6)), 'drop'), ('mat_lights_glass$', rear, 'redglass')], plate=(.80, -2.385, 8), badges=[(.2, .50, .755, 2.04, 2.6, 0)], extra=[(-.19, .19, .583, .603, 2.205, 2.24, 'chrome'), (-.19, .19, .66, .68, 2.175, 2.21, 'chrome'), (-.2, .2, .5, .75, 2.08, 2.1, 'dark')]),
    compact=dict(seatback=(.10, -.55, .60), emblem=(.59, .090, 2.215), src='4e261bd2', yaw=90, L=4.62, tyre='wire_028089177_1$', mats={'wire_008008136_3': 'paint', 'wire_008008136_2': 'chrome', 'wire_028089177_1': 'rubber', 'wire_028089177_14': 'redglass', 'wire_006134006_10': 'glass', 'wire_143224087_2': PLA, 'wire_087224198_18': GLOSS, 'sentra_wheel_test_default_17': 'rim'}, rules=[('mmGroup(156|71|72)_', None, 'drop'), ('mmGroup(162|164)_', None, 'dark'), ('mmGroup(162|164)_', B(ax=(.5, .68), y=(.62, .80), z=(1.7, 2.1)), 'low'), ('mmGroup(110|173)_', None, 'clear'), ('mmGroup(82|83|84)_|taillight_(8|010)_', None, 'tail'), ('mmGroup89_', None, 'under'), ('mmGroup(108|103|109)_', None, 'cloth'), ('mmGroup107_', None, G(.42, .41, .39, .9)), ('mmGroup(150|151|152|153)_', None, GLOSS), ('mmGroup(105|73)_|06[78]_wire_028|/6_wire|^6_wire', None, 'under'), ('mmGroup75_', None, 'satin')], plate=(.71, -2.22, 8)),
    coupe=dict(src='2b509d1b', sport=1, yaw=0, L=4.49, tyre='TireMaterial', mats={'Car_Paint': 'paint', 'Car_Paint_2': GLOSS, 'Glossy_Plastic': GLOSS, 'Plastic': PLA, 'material': 'rim', 'Brake_Caliper': 'caliper', 'Brake_Disc': 'disc', 'Reflectors': 'reflector', 'Mesh': 'grille', 'Exhaust': 'chrome', 'Exhaust_Housing': GLOSS, 'Chrome': 'satin', 'Interior': 'leather', 'Tail_Lights_Red_Cover': 'tail', 'Tail_Lights_Red_Cover_2': 'tail', 'Tail_Lights_White_Cover': 'reverse', 'Blinker_Glass_Cover': 'clear', 'Wipers': PLA, 'Rubber': 'rubber', 'Windows': 'glass', 'Side_Reflectors_Cover': 'amber', 'WindowBorder': GLOSS, 'Main_Headlight_Lens': 'low', 'Lug_Nuts': 'dark', 'Headlight_Cover': 'clear', 'Undercarriage': 'under', 'Daylight_Cover': 'drl', 'CorvetteWingEmblem': 'drop', 'Spoiler_Light_Cover': 'brake', 'Side_Mirrors': 'mirror', 'Shadow': 'drop', 'License_Plate': 'drop', 'LicensePlate_Frame': GLOSS}, rules=[('/.*Chrome|Chrome$', B(z=(-2.4, -1.9), y=(.6, 1.0)), 'drop')], plate=(.60, -2.245, 0)),
    convertible=dict(capmat='chrome', src='2c60afeb', yaw=0, L=5.3, tyre='material_10$', mats={'material_0': 'paint', 'material_1': 'chrome', 'material_10': 'under', 'material_2': 'glass', 'material_3': RED, 'material_7': 'chrome', 'material_6': 'plastic', 'material_9': CREAM, 'material_5': GLOSS, 'material_8': 'chrome', 'material_11': 'satin', 'material_4': 'low'}, rules=[('material_2$', B(z=(1.9, 2.7)), 'low'), ('material_7$', B(z=(-2.7, -2.0)), 'tail')], rim='chrome', white=1, fill=[(-.3, .3, .7, 1.2, 1.4, 2.8)], badges=[(.3, .72, 1.1, -2.7, -1.7, 1), (.3, .84, 1.15, 1.5, 2.7, 1)], plate=(.52, -2.62, 0), open=1),
    suv=dict(round=1, even=3, calm=1, src='e7734372', sport=1, guest=(1.0, 1.04, 1.0, 0, .08, -.10), wipe=1, badges=[((.25, .85), .78, 1.08, -2.8, -2.1, 1)], smooth=34, yaw=0, L=4.93, tyre='^tire$|/tire$', mats={'tanzanite_blue_ii_metallic': 'paint', 'black_metallic': GLOSS, 'black_rim': 'rim', 'silver_rim': 'satin', 'black_mat': PLA, 'black_shadow': 'under', 'blue_emblem': 'drop', 'white_emblem': 'drop', 'Alizarim_Crimson': 'drop', 'Light_Sky_Blue': 'drop', 'Yale_Blue': 'drop', 'brake_caliper': 'caliper', 'brake_disk': 'disc', 'brake_light': 'brake', 'brake_light_tail': 'brake', 'brake_pad': 'dark', 'exhaust': 'satin', 'headlight_blue': 'low', 'headlight_glass': 'clear', 'headlight_inside': 'reflector', 'led_brake_lamp': 'tail', 'led_diode': 'low', 'led_indicator': 'amber', 'led_stripe_left': 'drl', 'led_tail_light': 'tail', 'lens': 'low', 'mirror': 'mirror', 'silver': 'satin', 'tail_lights': 'tail', 'tail_lights_red': 'redglass', 'window': 'glass'}, rules=[], plate=(.93, -2.42, 10)),
    crossover=dict(seatback=(.15, -.45, .60), src='65917c52', yaw=0, L=5.05, tyre='wheel_rubber', mats={'varnish': 'paint', 'black_plastic': PLA, 'metal': 'satin', 'chrome': 'chrome', 'sits_leather': 'leather', 'glass': 'glass', 'metal_dark': 'dark', 'interior': 'plastic', 'brakelights_red': 'tail', 'panel': 'plastic', 'front_lamps': 'low', 'brakes': 'caliper', 'blinker_lamps': 'amber', 'mirror_left': 'mirror', 'mirror_right': 'mirror', 'back_blinkers': 'amber', 'rearlights_white': 'reverse'}, rules=[('chrome', B(ax=(0, .33), z=(-2.7, -2.2), y=(.8, 1.2)), 'drop'), ('chrome', B(ax=(0, .33), z=(2.2, 2.7), y=(.55, .95)), 'drop'), ('/.*_metal_|metal$', B(ax=(0, .5), z=(1.5, 2.7), y=(.3, 1.)), GLOSS), ('glass', B(z=(1.6, 2.7)), 'clear'), ('glass', B(z=(-2.7, -1.9), y=(.7, 1.05)), 'redglass')], plate=(.86, -2.49, 10), badges=[(.19, .77, .93, 2.3, 2.6, 1)]),
    bigsuv=dict(even=4, smooth=32, calm=1, fit=2, src='d0820434', yaw=270, L=4.86, tyre='Tires', guest=(1.0, 1.05, 1.0, 0, .10, -.12), wipe=1, mats={'01_-_Default': 'under', '02_-_Default': PLA, 'Bamper': GLOSS, 'Break_Disk': 'disc', 'Breaks': 'caliper', 'Disks': 'rim', 'Doors': 'paint', 'Grid': GLOSS, 'Land_Rover': 'drop', 'Light_Base': 'reflector', 'Light_Glass': 'glass', 'Main': 'paint', 'Number': 'drop', 'Plastic': GLOSS, 'Radiator_Dark': GLOSS, 'Radiator_Light': 'dark', 'Range_Rover': 'drop', 'Tent': 'paint', 'Tires': 'rubber', 'Trash': 'under', 'Tube': 'satin', 'Vent': GLOSS, 'Windows': 'glass', 'material': GLOSS}, rules=[('Light_Base', rear, 'tail'), ('Light_Glass', rear, 'redglass'), ('Light_Base', B(z=(1.2, 2.6), ax=(.5, .8)), 'low')], plate=(1.062, -2.455, 6), extra=[(-.78, .78, .34, .40, -1.9, 1.15, 'under'), (-.75, .75, .4, 1.22, -1.98, -1.92, 'under')]),
    offroad=dict(src='531f1205', spare=(.385, .26), rin=.60, tw=.36, guest=(.80, 1.0, .75, 0, .22, -.36), wipe=1, yaw=0, L=4.2, inc='.', only=B(ax=(0, 1.6)), tyre='aiStandardSurface4$', mats={'aiCarPaint1': 'paint', 'jeep_wrangler_aiStandardSurface4': 'rubber', 'blinn12': 'dark', 'aiStandardSurface5': 'satin', 'blinn5': PLA, 'aiStandardSurface11': GLOSS, 'blinn3': PLA, 'blinn18': 'drop', 'jeep_wrangler_aiStandardSurface3': 'satin', 'aiStandardSurface13': 'tail', 'blinn17': 'satin', 'blinn15': PLA, 'aiStandardSurface6': 'low', 'aiStandardSurface10': 'amber', 'aiStandardSurface12': GLOSS, 'blinn16': 'satin', 'aiStandardSurface9': 'tail', 'numberplate': 'drop', 'jeep_wrangler_aiStandardSurface2': 'mirror', 'phong1': 'glass'}, rules=[('blinn5$', B(y=(1.15, 2.0)), 'paint2')], plate=(.72, -2.02, 0), pside=.55),
    pickup=dict(panel=(.9, .5, 1.2, 1.9), src='fffd6f07', rin=.57, tw=.30, smooth=44, guest=(.98, 1.05, 1.0, 0, .16, .28), wipe=1, yaw=270, L=5.45, tyre='Material.006$', mats={'Material.003': 'paint', 'Material.001': GLOSS, 'Material.002': 'satin', 'Material.004': PLA, 'Material.005': GLOSS, 'Material.006': 'rubber', 'Material.007': 'rim', 'Material.008': 'under', 'Material.009': PLA, 'Material.010': 'dark', 'Material.011': GLOSS, 'Material.012': 'reflector', 'Material.013': 'low', 'Material.014': 'grille', 'Material.015': 'drl', 'Fake_Glass': 'clear', 'Glow_Glass': 'clear', 'ayna': 'glass', 'cyra': GLOSS}, rules=[('Material.012', B(z=(-3, -1.0)), 'tail'), ('Glow_Glass', B(z=(-3, -2.0)), 'tail')], plate=(.62, -2.70, 0)),
    minivan=dict(src='20f9af9b', yaw='auto', L=5.1, inc='minivan body|Wheel_D', mats={'Body_2': Pick((lambda c: c[:, 0] > c[:, 1] * 1.8, 'paint'), (pale, 'satin'), (lambda c: c.max(1) < 9, PLA), rough=.4), 'Wheel_1': Pick((dark, 'drop'), rough=.3, metal=1), 'Glass_2': 'glass', 'Optics_2': Pick((red, 'tail'), (orange, 'amber'), (pale, 'low'), rough=.2)}, tyre='Wheel_1$', wheel='Wheel_D', rules=[('Optics_2', rear, 'tail'), ('Optics_2', front, 'low'), ('Body_2', B(ax=(.78, 1.2), y=(.28, 1.08), z=(-2.0, 1.45)), 'paint')], plate=(.95, -2.5, 5), swap=[(.80, 1.1, .52, .74, -1.6, 1.2, PLA)]),
    taxi=dict(src='2429a825', fill=[(-.95, .95, .7, 1.1, 1.0, 2.5)], yaw=0, L=5.39, tyre='wheels_and_parts', mats={'main_frame': Pick((yellow, 'paint'), (dark, PLA), rough=.4), 'glass': Pick((red, 'tail'), (orange, 'amber'), (pale, 'reflector'), rough=.15), 'glass_window': 'glass', 'interior2': PLA, 'interior_bottom': 'cloth', 'plate': 'drop', 'wheels_and_parts': 'dark', 'taxi_sign': 'decal'}, rules=[('main_frame', B(ax=(.72, 1.2), y=(.38, .95), z=(-2.0, 1.0)), 'paint'), ('main_frame', B(ax=(.70, 1.2), y=(.70, 1.12), z=(-2.62, -1.95)), 'paint'), ('main_frame', B(ax=(0, .56), y=(.70, .98), z=(-3, -2.42)), GLOSS), ('/glass|glass$', B(z=(2.0, 2.8), y=(.55, .8), ax=(.45, .82)), 'low')], rim='satin', plate=(.78, -2.62, 8), badges=[(.07, .69, .78, 2.3, 2.45, 1), (.09, .8, 1.1, -3, -2.2, 1)]),
    van=dict(cap=0, src='8a651ad1', yaw=0, L=5.41, tyre='wheel_rubber', mats={'varnish': 'paint', 'black_plastic': PLA, 'metal': 'satin', 'chrome': 'chrome', 'sits_leather': 'cloth', 'glass': 'glass', 'metal_dark': 'dark', 'interior': 'cloth', 'brakelights_red': 'tail', 'panel': PLA, 'front_lamps': 'low', 'brakes': 'caliper', 'blinker_lamps': 'amber', 'mirror_left': 'mirror', 'mirror_right': 'mirror', 'back_blinkers': 'amber', 'rearlights_white': 'reverse'}, rules=[('interior_varnish', None, PLA), ('frontlights_glass', None, 'clear'), ('backlights_glass', None, 'redglass'), ('frontlights_chrome', None, 'reflector'), ('exterior_chrome', B(ax=(0, .25), z=(2.0, 3.0)), 'drop'), ('exterior_chrome', B(z=(-3.2, -2.2)), 'drop'), ('exterior_metal', B(z=(2.0, 3)), PLA)], rim='satin', plate=(.80, -2.66, 0), roof=2.2, lift=(-2.2, .012)),
    stepvan=dict(cap=0, src='badbf04a', yaw='auto', L=6.9, inc='', first=1, tyre='Tyre', mats={'Paint2': Pick((lambda c: (c[:, 0] > .55) & (c[:, 1] > .3) & (c[:, 2] < .2), 'amber'), (lambda c: (c[:, 0] > c[:, 1] * 1.6) & (c[:, 0] > .33), 'paint'), (red, 'tail'), (dark, PLA), (lambda c: (c.max(1) < .72) & (c.min(1) > .3), GLOSS), rough=.35), 'Tyre': 'dark'}, rules=[("Paint2", B(z=(2.6, 3.6), y=(.62, .98), ax=(.55, 1.2)), 'gloss')], headlamps=(.80, .80, .088), taillamps=((.94, .72, .055, 'tail'), (.94, .85, .055, 'amber'), (.94, .59, .055, 'reverse')), plate=(.75, -3.4, 0)),
    bus=dict(cap=0, src='14fe03d7', yaw=270, L=12.1, tyre='material$|material_4$|rezina', mats={'standard': 'paint', 'standard21': 'paint2', 'standard2': 'paint2', 'black': GLOSS, 'chrome': 'chrome', 'glass': 'glass', 'light': 'low', 'material': 'rubber', 'material_4': 'satin', 'material_7': 'mirror', 'metall': PLA, 'rezina': 'rubber', 'seat': G(.05, .12, .30, .8), 'standard1': GLOSS, 'standard11': 'reverse', 'standard111': 'tail', 'standard1111': 'tail', 'standard11111': 'low', 'wood': PLA, '1616862037160': 'drop'}, rules=[], rim='dark', plate=(.62, -6.0, 0)),
    classic50=dict(capmat='chrome', src='0d997050', yaw=180, L=5.48, tyre='/material|^material$', mats={'body': 'paint', 'bodyx': 'paint2', 'chrome': 'chrome', 'material': 'under', 'inter': CREAM, 'refract': 'low', 'glass_r': 'tail', 'white': CREAM, 'black': GLOSS, 'glass': 'glass', 'material_10': 'chrome', 'silver': 'satin', 'blue': 'drop', 'dash': GLOSS}, rules=[('chrome', B(ax=(0, .62), z=(-2.8, -2.0), y=(.75, .95)), 'drop'), ('chrome', B(ax=(0, .5), z=(2.1, 2.8), y=(.82, .95)), 'drop')], rim='chrome', white=1, fill=[(-.8, .8, .82, 1.15, .7, 2.7)], plate=(.55, -2.70, 0)),
    classic59=dict(capmat='chrome', src='8e212317', fill=[(-.35, .35, .8, 1.1, 1.3, 2.6)], yaw=0, L=5.72, tyre=r'tire\.', wheel=r'(tire|hub|disk|spoke|hoop|calpacle)\.', mats={'Color_A04': 'paint', 'White': 'chrome', 'Color_002': 'grille', 'Color_C10': CREAM, 'Material': 'glass', 'FrontColor': 'satin', 'Translucent_Glass_Gray': 'low', 'Color_A11_1': 'tail', 'Color_001': GLOSS, 'Color_007': GLOSS, 'Color_007_1': GLOSS, 'Color_009': PLA, 'M_2009_Lamborghini_Murcielago_LP_640_Ad_Pers': GLOSS, 'M_0010_Snow': CREAM, 'Color_006_1': GLOSS, 'N02_321_612_copy': 'drop', 'atm_2306': 'drop', 'image908066': 'drop', 'Sketchy_Lines_Wavy_Vertical_2': 'drop', 'Color_A11': 'tail', 'tire.001': 'drop', 'tire.002': 'drop', 'tire.003': 'drop', 'hub.001': 'chrome', 'hub.002': 'chrome', 'hub.003': 'chrome', 'disk.001': 'drop', 'disk.002': 'drop', 'disk.003': 'drop', 'hoop.001': 'chrome', 'hoop.002': 'chrome', 'hoop.003': 'chrome', 'spoke.001': 'chrome', 'spoke.002': 'chrome', 'spoke.003': 'chrome', 'calpacle.001': 'drop', 'calpacle.002': 'drop', 'calpacle.003': 'drop'}, rules=[('Color_002', B(z=(-9, 1.4), y=(.5, 1.6)), CREAM), ('Color_C10', B(z=(-9, -2.2)), 'chrome'), ('Translucent_Glass_Gray', B(z=(-1, 1.7)), 'glass'), ('FrontColor', B(ax=(0, .25), z=(2.3, 3.2)), 'drop'), ('Color_002', B(z=(-9, -2.2), y=(0, .6)), 'dark')], white=1, open=1, plate=(.42, -2.86, 0)),
    classic70=dict(capmat='chrome', fit=1, src='78f76d38', yaw=180, L=5.28, tyre='M_Wheel', mats={'M_Paint': Pick((blue, 'paint'), rough=.6), 'M_Chrome': 'chrome', 'M_Wheel': Pick((dark, 'drop'), (blue, 'dark'), rough=.12, metal=1), 'M_Badge': 'drop', 'M_Black': PLA, 'M_Lights': Pick((red, 'tail'), (orange, 'amber'), rough=.15), 'M_Glass': 'glass', 'M_License': 'drop', 'M_Dome': 'drop'}, rules=[('M_Lights', B(z=(1.9, 2.8)), 'low'), ('M_Lights', B(z=(-2.9, -1.9)), 'tail')], plate=(.55, -2.6, 0)),
    classic80=dict(capmat='chrome', src='e0bbaf92', yaw=0, L=5.61, crumb=.004, tyre='Tire$|TireSegment', mats={'Paint': 'paint', 'Chrome': 'chrome', 'Chrome.001': 'chrome', 'Interior': RED, 'Tire': 'chrome', 'Front': 'grille', 'Wood': 'plastic', 'Material.001': GLOSS, 'Window': 'glass', 'OrangeCover': 'amber', 'TireBand': CREAM, 'Brake': 'redglass', 'Headlight': 'low', 'Light': 'clear', 'Headlight_light': 'low', 'Black': GLOSS, 'Blink': 'amber', 'Backlight_light': 'tail', 'EmblemYellow': 'drop', 'EmblemWhite': 'drop', 'EmblemRed': 'drop', 'EmblemBlue': 'drop', 'EmblemBlack': 'drop', 'Plate': 'drop', 'Plate.001': 'drop', 'Pedal': 'drop', 'SpeedometerTicks': 'drop', 'SpeedometerKMH': 'drop', 'SpeedometerHand': 'drop'}, rules=[(r'\|Light$', B(z=(-4, -2)), 'tail')], rim='chrome', white=1, plate=(.62, -2.72, 0)),
    muscle=dict(cap=0, src='915d29c2', yaw=0, L=4.86, tyre='^tire$|/tire$', mats={'Body': 'paint', 'Chrome': 'chrome', 'material_7': 'dark', 'tire': 'drop', 'BlackMetal': GLOSS, 'material': 'satin', 'GrillMetal': 'grille', 'RearLights': 'tail', 'BlackPlastic': PLA, 'Leather': 'paint2', 'Rubber': 'rubber', 'WhitePlastic': 'reverse', 'Lens': 'clear', 'OrangeGlass': 'amber', 'Glass': 'glass', 'FrontLight': 'low', 'black': PLA, 'RedPlastic': 'drop', 'Mirror': 'mirror', 'License': 'drop'}, rules=[('Logo|RTB|RT_|Badge', None, 'drop')], plate=(.42, -2.33, 0)),
    scooter=dict(src='91b031e0', yaw=180, L=1.77, two=1, tyre='RUBBER_A', mats={'BODY_MAIN': 'paint', 'BODY_SEC': 'chrome', 'RUBBER_A': 'rubber', 'LEATHER_A': G(.35, .16, .09, .6), 'EMISSIVE_B': 'low', 'RUBBER_B': CREAM, 'EMISSIVE_A': 'low', 'TEXTURED_PROPS': 'drop', 'Cylinder__0': 'drop', 'EMISSIVE_C': 'tail'}, rules=[('EMISSIVE_B|EMISSIVE_A', rear, 'tail')], plate=(.42, -.86, 0), pw=.18, rider=('p6', (0, .80, -.12))),
    motorbike=dict(src='158b48d5', yaw=0, L=2.07, two=1, tyre='bike_lowblinn(9|10)SG', mats={f'bike_lowblinn{i}SG': Pick((orange, 'paint'), (red, 'redglass'), (lambda c: (c[:, 2] > .5) & (c[:, 1] > .5) & (c[:, 0] < .8 * c[:, 2]), 'glass'), rough=.4) for i in (6, 7, 8, 9, 10, 11, 12)}, rules=[], plate=(.70, -.90, 12), pw=.18, rider=('p7', (0, .86, -.30))),
)
RAZ = dict(F['van']['mats'], sits_leather='leather', interior=G(.62, .6, .56, .8), varnish='paint', wheel_rubber='rubber', glass='glass')
CROWN = Pick((red, 'tail'), (orange, 'amber'), rest='paint')
F.update(
    electric=dict(seatback=(.07, -.52, .60), fit=1, src='3a602469', yaw=0, L=4.69, tyre='TireRubber', mats={'carpaint': 'paint', 'BlackWash': GLOSS, 'GlossyInterior': 'leather', 'BlackSuade': 'suede', 'LightGrayInterior': G(.68, .67, .64, .8), 'interiorGray': PLA, 'glass': 'glass', 'glassDark': 'glass', 'innerLights': 'low', 'innerLightMetals': 'reflector', 'RedLight': 'tail', 'OrangeLights': 'amber', 'Silver': 'satin', 'Tire_Rims': 'rim', 'TireRubber': 'rubber', 'Breaks': 'caliper', 'Mirror': 'mirror', 'carBrand': 'drop', 'Wood': G(.45, .32, .2, .5), 'White': 'drop', 'LicensePlateText': 'drop', 'LicensePlateRed': 'drop', 'LicensePlateYellow': 'drop'}, rules=[('glass$', B(z=(1.35, 2.6), y=(.3, .86)), 'clear'), ('glass$', B(z=(-2.6, -1.9), y=(.3, .6)), 'redglass'), ('glassDark', B(z=(-2.6, -1.75), y=(.7, 1.1), ax=(.4, 1.1)), 'redglass'), ('innerLights', rear, 'tail'), ('GlossyInterior', B(ax=(0, .2), y=(.85, 1.2), z=(.3, .75)), 'gloss'), ('Silver', B(ax=(.8, 1.1), y=(.6, .8), z=(.9, 1.3)), 'drop')], badges=[(.26, .25, .62, 2.1, 2.7, 1)], plate=(.755, -2.335, 12)),
    cuv=dict(seatback=(.12, -.50, .60), fit=1, src='403d199e', yaw=180, L=4.65, tyre='Wheels_MAT', skin=1, mats={'Paint_MAT': 'paint', 'Trim_MAT': Pick((lambda c: c.max(1) < .3, GLOSS), rest='chrome'), 'Plastics2_MAT': PLA, 'Plastics_MAT': PLA, 'Interior_MAT': G(.12, .115, .11, .75), 'Buttons_MAT': GLOSS, 'Seats_MAT': 'leather', 'Carpet_MAT': 'cloth', 'Glass_MAT': 'glass', 'Wheels_MAT': Pick((red, 'caliper'), (lambda c: c.max(1) < .24, 'dark'), rest='rim')}, rules=[('Glass_MAT', B(z=(1.0, 2.6), y=(.3, 1.12)), 'clear'), ('Glass_MAT', B(z=(-2.6, -1.5), y=(.3, 1.14), ax=(.3, 1.2)), 'redglass'), ('Trim_MAT', B(z=(-2.6, -1.5), y=(.80, 1.14), ax=(.36, 1.2)), Pick((lambda c: c.max(1) < .3, 'gloss'), rest='tail')), ('Trim_MAT', B(z=(1.55, 2.25), y=(.84, 1.08), ax=(.5, .92)), Pick((lambda c: c.max(1) < .3, GLOSS), rest='reflector')), ('Trim_MAT', B(z=(1.6, 2.2), y=(.90, 1.04), ax=(.70, .84)), Pick((lambda c: c.max(1) < .3, GLOSS), rest='low'))], badges=[(.68, 1.24, 1.68, -2.4, -1.5, 1)], plate=(.90, -2.285, 4)), # (badge: the wires of the rear window, which break into crumbs)
    cuv2=dict(seatback=(.12, -.42, .62), fit=1, src='7674a3bd', yaw=0, L=4.53, tyre='wheel_rubber', mats=RAZ, rules=[('chrome', B(ax=(0, .33), z=(-2.7, -1.9), y=(.8, 1.2)), 'drop'), ('chrome', B(ax=(0, .16), z=(2.0, 2.7), y=(.6, .95)), 'drop'), ('exterior_metal', B(z=(1.5, 2.7), y=(.2, 1.)), GLOSS), ('frontlights_glass', None, 'clear'), ('frontlights_chrome', None, 'reflector'), ('backlights_glass', None, 'redglass'), ('FR_wheel_metal|FL_wheel_metal|BR_wheel_metal|BL_wheel_metal', None, 'rim')], badges=[(.12, 1.04, 1.18, -2.3, -2.1, 1), (.12, .74, .87, 2.2, 2.32, 1)], plate=(.735, -2.24, 10)),
    cuv3=dict(fit=1, panel=(.72, .2, .60, 1.6), src='0a11d748', yaw=0, tw=.245, rimof={'gloss': 'rim', 'satin': 'rim', 'plastic': 'dark'}, L=4.5, tyre='^Tires$|/Tires|Tires', skin=1, mats={'Car_Paint': 'paint', 'Metal_Black': GLOSS, 'Plastic': PLA, 'Glass': 'glass', 'Wight_Light': 'reflector', 'Silver': 'satin', 'Rubber': 'leather', 'Red_Light': 'tail', 'Tires': 'rubber', 'material_0': 'drop'}, rules=[('^Object_8/', None, 'grille'), ('Glass', B(z=(1.35, 2.6), y=(.3, 1.0)), 'clear'), ('Glass', B(z=(-2.6, -1.6), y=(.3, 1.10), ax=(.3, 1.2)), 'redglass')], plate=(.80, -2.19, 8)),
)
# (taxi, police: the bodies of today's sedan and crossover; what makes them a cab or a patrol car stands in `sign`, `bar`, `push`, `swap` and in livery.ts)
F['stepvan']['twist'] = 2.0
F['taxi'] = dict(F['sedan'], sign=1, rimof={'satin': 'dark'})
F['police'] = dict(F['cuv'], L=4.8, bar=1, push=1, capmat='chrome', capr=.060, rimof={'rim': 'gloss'}, swap=[(.74, 1.0, .40, 1.34, -1.47, .96, 'paint2')])
LAMPS = r'/Object_(44|84|183|93|168)\|'
F['bigsuv'] = dict(src='1038fbd5', yaw=0, L=4.9, fit=1, tyre='^tire$', skin=1, emblem=(.845, .098), even=4, panel=(.92, .28, 1.02, 1.95), mats={'carpaint': 'paint', 'black': PLA, 'chrome': 'chrome', 'orangeglass': 'amber', 'redglass': 'redglass', 'clearglass': 'clear', 'windowglass': 'glass', 'interior': 'leather', 'rim_second': 'dark', 'material': 'rim', 'tire': 'rubber', 'mirror': 'mirror', 'Material': 'paint', 'Material.001': 'paint', 'brakedisk': 'disc'},
    rules=[('black', B(z=(2.0, 2.7), ax=(0, .75), y=(.2, .95)), GLOSS), ('black', B(y=(1.08, 1.7), z=(-1.8, 1.0), ax=(.6, 1.0)), GLOSS), ('chrome', B(z=(1.5, 2.45), ax=(.5, 1.0), y=(.74, 1.03)), 'reflector'), (r'/Object_(36|101|134|91)\|', None, 'grille'), (LAMPS, None, 'low'), ('orangeglass', B(z=(-3, -1.5)), 'tail'), ('chrome', B(z=(-3, -1.75), ax=(.3, 1.0), y=(.96, 1.14)), 'reflector'), ('clearglass', B(z=(-3, -1.5)), 'redglass'), ('redglass', B(z=(-3, -1.5)), 'tail')], plate=(.60, -2.45, 0), badges=[(.30, .40, .60, 2.2, 2.8, 1)])
F['bus'] = dict(cap=0, slice=('Exterior_Main', .80), src='80ccd0ba', flipx=1, yaw=0, L=12.1, tw=.60, tyre='^Rubber$', skin=1, rim='satin', plate=(.62, -5.9, 0), mats={**{k: 'drop' for k in 'material_0 Viewport_Indicator_L Viewport_Indicator_R Registration_Plates Bulb_Passenger_Cabin_Lights Brush Hud_Dials Drivers_Dial_Needle Driver_Needle_Center Passenger_Signs Bus_Stopping_Sign Hinge Dial_Casing Stop_Button Stop_Button_Casing Driver_Dials_Glass Bulb_Door_Lights Passenger_Lights_Blue Light_Films Rails Metal_Grips'.split()}, 'Exterior_Main': 'paint2', 'Window_Frames': GLOSS, 'Windows': 'glass', 'Rubber': 'rubber', 'Wheel_Rims': 'satin', 'Wall_Panel': G(.34, .35, .36, .8), 'Roof_Panel': G(.6, .6, .58, .8), 'Roof_Dividers': G(.6, .6, .58, .8), 'Chair': G(.03, .09, .26, .7), 'Seat_Base': PLA, 'Chair_Mounts': 'satin', 'Passenger_Poles': G(.75, .52, .03, .35), 'Interior_Floor': G(.06, .06, .065, .8), 'Exterior_Light_Casing': 'gloss', 'Vent': GLOSS, 'MIrrors': 'mirror', 'Orange_Light_Glass': 'amber', 'Orange_Light_Glass.001': 'amber', 'White_Light_Glass': 'clear', 'White_Light_Glass.001': 'reverse', 'Red_Light_Glass': 'tail', 'Red_Light_Glass.001': 'tail', 'Bulb_Break_Light': 'brake', 'Bulb_High_Beam_Lights': 'low', 'Bulb_Reverse_Light': 'reverse'},
    rules=[('Exterior_Main', B(y=(2.5, 4)), 'paint'), ('Exterior_Main', B(y=(-1, .80)), 'paint'), ('Exterior_Light_Casing', B(z=(5, 8)), 'reflector')])
F['pickup'] = dict(src='5529b7d7', bright=42, yaw=0, L=6.3, short=(-1.36, -.74, .46), twins='material', smooth=30, rin=.60, tw=.30, tyre='preto_fosco', skin=1, wheel='', mats={'Color_A05': 'paint', 'Color_A02': GLOSS, 'Color_A03': PLA, 'Color_A04': 'redglass', 'Color_A06': 'tail', 'Color_A08': 'clear', 'Color_A08_1': 'redglass', 'Color_A08_2': GLOSS, 'Color_C05': 'amber', 'Color_C07': GLOSS, 'Color_D02': 'chrome', 'Color_D02_1': 'drop', 'Color_D06': 'glass', 'Color_D07': 'amber', 'Color_E01': 'drop', 'Color_E03': PLA, 'Color_E05': 'satin', 'Color_E06': 'leather', 'Color_F01': 'low', 'Color_F02': PLA, 'Color_F04': 'drop', 'Color_F05': 'reflector', 'Color_G03': 'brake', 'Color_G03_1': GLOSS, 'Color_H04': GLOSS, 'Color_H06': 'low', 'Color_H06_1': PLA, 'Color_H07': 'low', 'Color_H07_1': 'satin', 'Color_I06': PLA, 'Color_I08': 'glass', 'Color_J02': 'mirror', 'Color_J07': 'reflector', 'Color_K05': 'reverse', 'Color_L03': 'brake', 'Color_L03_1': 'drop', 'Color_L03_2': 'mirror', 'Color_M07': 'reflector', 'Color_M09': GLOSS, 'None': 'reflector', 'cinza__spec': 'dark', 'cinzaescuro': 'rim', 'material': PLA, 'material_0': PLA, 'preto_fosco': 'rubber'}, rules=[('Color_E06', B(y=(1.87, 3)), G(.40, .39, .37, .9)), ('Color_E06', B(z=(.62, 3)), PLA), ('/None|None$', rear, 'tail'), ('Color_L03_2|Color_J02', None, 'amber')], capr=.058, badges=[(.30, 1.0, 1.35, 2.5, 3.2, 1), ((.93, 1.12), .72, 1.13, .2, 1.75, 1)], swap=[(0, 1.2, .28, .97, 2.0, 3.0, 'chrome'), (0, 1.2, .3, .9, -3.3, -2.35, 'chrome')], fit=2, glassback=(1.04, 1.245, 1.452, 1.592), repaint=[(.955, 1.0, .75, 1.24, .85, 1.25)], plate=(.72, -3.1, 0))
F['classic80'].update(away=[(-1, .47, .468, .812, 2.40, 2.56, ('chrome', 'gloss', 'grille'))], eggs=(.445, .484, .796, 2.436, 25, 8))
F['coupe']['panes'] = 1
F['saloon'].update(emblem=(.672, .052, 2.218), plates=[(-.17, .17, .53, .775, 2.198, 2.135, 'grille')], recolor=[(-1, .43, .52, .79, 1.98, 2.23, ('plastic', 'dark', 'under'), 'grille')])
F['crossover'].update(recolor=[(.36, .92, .60, 1.08, 1.7, 2.6, ('chrome', 'satin'), 'gloss'), (.665, 1.2, .96, 1.6, -1.6, .6, ('leather', 'satin'), 'gloss')])
F['motorbike'].update(plate=(.775, -.80, 22), away=[(-1, .4, -1, .150, -.36, .36)], rods=[((s * .03, .905, -.66), (s * .03, .79, -.79), .009, 'dark') for s in (1, -1)] + [((s * .10, .805, .478), (s * .20, .795, .446), .012, 'dark') for s in (1, -1)] + [((s * .20, .795, .446), (s * .335, .779, .402), .017, 'rubber') for s in (1, -1)])
F['bus']['plates'] = [(-.66, .66, 2.595, 2.845, 5.514, 5.452, 'decal')]
F['boxtruck'] = dict(F['van'], roof=0, lift=0, cab=.72, box=(-3.05, .92, 1.12, .95, 3.05), plate=(.62, -3.12, 0))
LOOK = np.full((len(K.MATS), 3), .5)   # colours for --look
for _m, _c in dict(paint=(.2, .55, .85), paint2=(.9, .85, .7), glass=(.2, .3, .3), chrome=(.85, .85, .9), satin=(.6, .62, .66), dark=(.25, .25, .28), gloss=(.08, .08, .1), plastic=(.17, .17, .17), rubber=(.1, .1, .1), tyre=(.12, .12, .12), rim=(.5, .5, .55), disc=(.7, .5, .4), caliper=(.9, .1, .1), leather=(.5, .35, .2), cloth=(.35, .3, .4), low=(1, 1, .5), drl=(.7, 1, 1), tail=(1, .1, .1), brake=(1, 0, .4), redglass=(.7, 0, 0), amber=(1, .6, 0), reverse=(1, 1, 1), reflector=(.9, .9, .6), grille=(.05, .3, .1), under=(.15, .1, .05), mirror=(.6, .9, 1), plate=(1, 1, 1), gen=(.8, .3, .8), genm=(.6, .4, .7), decal=(1, 1, 0), sirenR=(1, 0, 0), sirenB=(0, 0, 1)).items(): LOOK[K.M[_m]] = _c
def lookup(g, p):
    t = p.mat.get('pbrMetallicRoughness', {}).get('baseColorTexture')
    if not t: return np.full((len(p.P), 3), .5)
    a = g.image(t['index']); h, w = a.shape[:2]; o = []
    for q in (p.UV.mean(1), p.UV.mean(1) * .4 + p.UV[:, 0] * .6, p.UV.mean(1) * .4 + p.UV[:, 1] * .6, p.UV.mean(1) * .4 + p.UV[:, 2] * .6): o.append(a[(np.mod(q[:, 1], 1) * h).astype(int) % h, (np.mod(q[:, 0], 1) * w).astype(int) % w, :3] / 255.)
    return np.median(np.stack(o), 0)
def paintby(g, p, C, c, inwheel):
    n = len(p.P); mat = np.full(n, -1); col = np.full((n, 3, 4), .5, np.float32); L = [(np.ones(n, bool), C['mats'].get(p.mn, 'plastic'))]
    for rx, box, d in C['rules']:
        if re.search(rx, p.name + '|' + p.mn): L.append((box(c) if box else np.ones(n, bool), d))
    for k, d in L:
        if isinstance(d, Pick):
            v = lookup(g, p); mat[k] = K.M['genm' if d.metal else 'gen']; col[k, :, :3] = v[k][:, None]; col[k, :, 3] = d.rough; left = k.copy()
            for f, m in d.r: q = f(v) & left; left &= ~q; mat[q] = -1 if m == 'drop' else K.M[m]
            if d.rest: mat[left] = K.M[d.rest]
        elif d == 'drop': mat[k] = -1
        elif isinstance(d, str): mat[k] = K.M[d]
        else: mat[k] = K.M[d[0]]; col[k] = d[1]
    return mat, col
def thin(s, n=140000):
    """very heavy sources first lose what nobody could see (fractions of a millimetre)"""
    pt = s['mat'] == K.M['paint']
    if len(s['P']) > n and pt.any() and not pt.all(): a = thin(K.take(s, ~pt), max(60000, n - int(min(pt.sum(), 60000)))); b = K.take(s, pt); return K.join([a, K.simplify(b, .00025) if len(b['P']) > 50000 else b]) # (painted sheet is never made coarse here: a hood simplified twice looks crumpled)
    e = .0002
    while len(s['P']) > n and e < .003: s = K.simplify(s, e) if e < .0007 else K.coarse(s, e); e *= 1.8
    return s
def orient(s):
    """faces that can only be seen from behind are turned round"""
    sh = K.Shade(s['P'], False, rays=20); a = sh.seen(s); t = dict(s, N=-s['N']); b = sh.seen(t); k = ~a & b; s = {q: v.copy() for q, v in s.items()}; s['P'][k] = s['P'][k][:, ::-1]; s['N'][k] = -s['N'][k][:, ::-1]; s['uv'][k] = s['uv'][k][:, ::-1]; s['col'][k] = s['col'][k][:, ::-1]
    f = np.cross(s['P'][:, 1] - s['P'][:, 0], s['P'][:, 2] - s['P'][:, 0]); bad = (f * s['N'].mean(1)).sum(1) < 0; s['P'][bad] = s['P'][bad][:, ::-1]; s['N'][bad] = s['N'][bad][:, ::-1]; print('  turned', int(k.sum()), 'wound', int(bad.sum())); return s
def build(id):
    C = F[id]; g = glb.Glb(f'{K.SRC}/glb/{C["src"]}.glb'); ps = g.parts()
    if C.get('inc'): ps = [p for p in ps if re.search(C['inc'], p.name)]
    if C.get('first'): # one of a row of the same: the first paint and the tyres round it
        a = next(p for p in ps if p.mn == 'Paint2'); q = a.P.reshape(-1, 3)[:, [0, 2]]; w = [np.ptp(q @ [np.cos(np.radians(d)), np.sin(np.radians(d))]) for d in range(180)]; t = H.rot(int(np.argmin(w))); m = a.P.reshape(-1, 3) @ t.T; lo, hi = m.min(0), m.max(0); inside = lambda P: (((P.mean(1) @ t.T) > lo) & ((P.mean(1) @ t.T) < hi))[:, [0, 2]].all(1); ps = [a] + [p.cut(inside(p.P)) for p in ps if p.mn == 'Tyre']; ps = [p for p in ps if len(p.P)]
    ps = [p for p in ps if C['mats'].get(p.mn) != 'drop' or re.search(C['tyre'], p.mn) or re.search(C['tyre'], p.name)]
    yaw = C['yaw']
    if yaw == 'auto': # stands at an odd angle: turn it straight (longest way = z), nose by hand
        q = np.concatenate([p.P.reshape(-1, 3) for p in ps])[:, [0, 2]]; q = q - q.mean(0); best = min(range(0, 180), key=lambda d: np.ptp(q @ [np.cos(np.radians(d)), np.sin(np.radians(d))])); yaw = best + {'minivan': 180, 'stepvan': 0}[id] + C.get('twist', 0)
    R = H.rot(yaw); A = np.concatenate([p.P.reshape(-1, 3) for p in ps]) @ R.T
    if C.get('only'): # leave out what stands beside it (as far as the tyres tell)
        t = np.concatenate([p.P.reshape(-1, 3) for p in ps if re.search(C['tyre'], p.name + '|' + p.mn)]) @ R.T; lo, hi = t.min(0), t.max(0); w = np.ptp(t[:, 2]); ps = [p for p in ps if (np.abs((p.P @ R.T).mean((0, 1))[[0, 2]] - ((lo + hi) / 2)[[0, 2]]) < w).all()]; A = np.concatenate([p.P.reshape(-1, 3) for p in ps]) @ R.T
    if C.get('twins'): ps = single(ps, C['twins'])
    if C.get('flipx'): # built for traffic on the left: the other way round
        for p in ps: p.P, p.N, p.UV = (p.P * (-1, 1, 1))[:, ::-1].astype(np.float32), (p.N * (-1, 1, 1))[:, ::-1].astype(np.float32), p.UV[:, ::-1]
        A = A * (-1, 1, 1)
    lo, hi = A.min(0), A.max(0); k = C['L'] / (hi[2] - lo[2]); o = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]); T, L = [], []
    for p in ps:
        p.P = ((p.P @ R.T - o) * k).astype(np.float32); p.N = (p.N @ R.T).astype(np.float32)
        if C.get('short'): z0, z1, d = C['short']; z = p.P[..., 2]; p.P[..., 2] = z + d * np.clip((z1 - z) / (z1 - z0), 0, 1) # a straight piece of the bed is taken out: the wheels keep their size
        if re.search(C['tyre'], p.mn) or re.search(C['tyre'], p.name.split('/')[0]): T.append(p)
    # wheel places from the tyres: biggest round things near the ground in each corner
    def corner(sx, sz):
        q = np.concatenate([p.P for p in T]); c = q.mean(1); s = K.soup(q, q, 0); l = K.comps(s, 2500); n = l.max() + 1; a, b = np.full((n, 3), 9.), np.full((n, 3), -9.)
        for i in range(3): np.minimum.at(a[:, i], l, q[..., i].min(1)); np.maximum.at(b[:, i], l, q[..., i].max(1))
        m, e = (a + b) / 2, b - a; ok = (np.abs(e[:, 1] - e[:, 2]) < .12 * e[:, 1]) & (a[:, 1] < .12) & (e[:, 1] > .28 * (1 if not C.get('two') else .8)) & (e[:, 1] < 1.2) & ((m[:, 0] * sx > 0) if sx else True) & (m[:, 2] * sz > 0); i = np.flatnonzero(ok); i = i[np.argmax(e[i, 1])]; j = i[None] if False else np.flatnonzero(ok & (np.abs(m[:, 1:] - m[i, 1:]).max(1) < .05)); a, b = a[j].min(0), b[j].max(0); return (a + b) / 2, (b[1] - a[1]) / 2, b[0] - a[0], a, b
    print(id, 'read', sum(len(p.P) for p in ps), flush=True); two = C.get('two'); cs = [corner(0 if two else 1, 1), corner(0 if two else 1, -1)]; zc = (cs[0][0][2] + cs[1][0][2]) / 2; ground = min(c[3][1] for c in cs); x0 = 0. if not two else (cs[0][0][0] + cs[1][0][0]) / 2; off = np.array([x0, ground, zc], np.float32); body, wh = [], [[], []]
    for p in ps:
        p.P = p.P - off
        if C.get('slice') and re.search(C['slice'][0], p.mn): p = sliced(p, C['slice'][1])
        P = p.P; cc = P.mean(1); wm = np.zeros(len(P), int); l = K.comps(dict(P=P), 2500); n = l.max() + 1; a, b = np.full((n, 3), 9.), np.full((n, 3), -9.)
        for i in range(3): np.minimum.at(a[:, i], l, P[..., i].min(1)); np.maximum.at(b[:, i], l, P[..., i].max(1))
        wheelpart = C.get('wheel') and re.search(C['wheel'], p.name + '|' + p.mn)
        for ax, (m, r, w, ta, tb) in enumerate(cs):
            for sg in ((1, -1) if not two else (1,)):
                mm = np.array([m[0] * sg - x0 * (1 if two else sg), m[1] - ground, m[2] - zc]); far = np.maximum(np.abs(a - mm), np.abs(b - mm)); inside = (np.hypot(np.maximum(np.abs(a[:, 1] - mm[1]), 0), 0) <= r * 1.02) & (np.abs(b[:, 1] - mm[1]) <= r * 1.02) & (np.abs(a[:, 2] - mm[2]) <= r * 1.02) & (np.abs(b[:, 2] - mm[2]) <= r * 1.02) & (far[:, 0] <= w / 2 + (.06 if not two else .03)); wm[inside[l]] = (1 + 2 * ax + (0 if sg > 0 else 1))
        mat, col = paintby(g, p, C, cc, wm > 0); keep = mat >= 0; tyrish = np.zeros(len(P), bool)
        if any(p is t for t in T) and (C.get('skin') or not isinstance(C['mats'].get(p.mn, ''), (Pick, tuple)) and C['mats'].get(p.mn) in (None, 'under', 'rubber', 'drop', 'chrome', 'dark', 'satin')) or two and wm.any() and any(p is t for t in T): # the old tyre goes: we turn our own
            for w in range(1, 5): 
                m, r = cs[(w - 1) // 2][0], cs[(w - 1) // 2][1]; rr = np.hypot(P[..., 1] - (m[1] - ground), P[..., 2] - (m[2] - zc)).max(1); tyrish |= (wm == w) & (rr > r * (C.get('rin', .70) + .04 if not two else .80))
        keep &= ~tyrish; s = K.soup(P, p.N, np.maximum(mat, 0), col)
        # makers' marks: small loose metal bits on nose, tail and flanks, and anything badge-sized on the middle line of nose or tail
        e, m_ = b - a, (a + b) / 2; big = e.max(1); half = C['L'] / 2; mid = (np.abs(m_[:, 0]) < .04) & (e[:, 0] > .03) & (e[:, 0] < .34) & (big < .34) & (np.abs(m_[:, 2] + zc) > half * .62); small = (big < C.get('letters', .12)) & (m_[:, 1] > .42) & (m_[:, 1] < 1.35)
        shiny = np.isin(mat, [K.M[q] for q in ('chrome', 'satin', 'mirror')]); keep &= ~((mid | small)[l] & shiny & (wm == 0)); keep &= ~(mid[l] & np.isin(mat, [K.M['gloss'], K.M['plastic'], K.M['paint2'], K.M['gen']]) & (wm == 0) & (m_[l][:, 1] > .5) & (big[l] < .26))
        if (keep & (wm == 0)).any(): body.append(K.take(s, keep & (wm == 0)))
        still = keep & (wm > 0) & (mat == K.M['caliper']) # brake calipers do not turn with the wheel
        if still.any() and not two: q = K.take(s, still); body.append(q if C.get('sport') else dict(q, mat=np.full_like(q['mat'], K.M['satin']))); keep &= ~still
        for ax in (0, 1):
            q = keep & (wm == 1 + 2 * ax)
            if q.any(): wh[ax].append(K.take(s, q))
    bd = thin(K.join(body))
    if C.get('cab'): # a box on the frame behind the cab
        z0, z1x, _, y0, y1 = C['box']; bd = K.take(bd, bd['P'][..., 2].min(1) > C['cab'] - .28); bd = K.join([bd, boxbody(z0, C['cab'] - .25, 1.13, .95, 3.2), tbox(-1.105, 1.105, .5, 2.26, C['cab'] - .25, C['cab'] - .17, PLA)])
    y, z, t = C['plate']; z, t = plateplace(K.join(body), y, z - zc, C['fit'] == 2) if C.get('fit') else (z - zc, t); pl = H.plate_mesh(y, z, t, *((C['pw'], C['pw'] * .6) if 'pw' in C else ())); pl['P'][..., 0] += C.get('pside', 0); bd = K.join([K.clean(bd), pl])
    if C.get('bar'): bd = K.join([bd, lightbar(rooftop(bd, -.10) + .075, -.10)])
    for ax, y0, y1, z0, z1, whole in C.get('badges', ()): # what is still a maker's mark: whole loose pieces inside the box, or every face in it
        a, b = bd['P'].min(1), bd['P'].max(1)
        if whole: l = K.comps(bd, 8000); n = l.max() + 1; A = np.full((n, 3), 9.); B_ = np.full((n, 3), -9.); [(np.minimum.at(A[:, i], l, a[:, i]), np.maximum.at(B_[:, i], l, b[:, i])) for i in range(3)]; a, b = A[l], B_[l]
        else: a = b = bd['P'].mean(1)
        lo, ax = ax if isinstance(ax, tuple) else (0, ax); bd = K.take(bd, (bd['mat'] == K.M['glass']) | ~((np.minimum(np.abs(a[:, 0]), np.abs(b[:, 0])) >= lo) & (np.maximum(np.abs(a[:, 0]), np.abs(b[:, 0])) < ax) & (a[:, 1] > y0) & (b[:, 1] < y1) & (a[:, 2] > z0) & (b[:, 2] < z1)))
    for bx, m_ in ((q[:6], q[6]) for q in C.get('swap', ())): # whole loose pieces inside a box become another material: the rubbing strip along a door
        l = K.comps(bd, 8000); n = l.max() + 1; A = np.full((n, 3), 9.); B_ = np.full((n, 3), -9.); q = np.abs(bd['P']) * (1, 1, 0) + bd['P'] * (0, 0, 1); [(np.minimum.at(A[:, i], l, q[..., i].min(1)), np.maximum.at(B_[:, i], l, q[..., i].max(1))) for i in range(3)]; k = ((A > bx[::2]) & (B_ < bx[1::2])).all(1)[l] & (bd['mat'] == K.M['paint']); bd = dict(bd, mat=np.where(k, K.M[m_], bd['mat']).astype(np.uint8)); print('  swapped', int(k.sum()))
    for bx in C.get('repaint', ()): c = np.abs(bd['P']) * (1, 1, 0) + bd['P'] * (0, 0, 1); k = ((c > bx[::2]) & (c < bx[1::2])).all((1, 2)) & (bd['mat'] != K.M['paint']); bd = dict(bd, mat=np.where(k, K.M['paint'], bd['mat']).astype(np.uint8)); print('  repainted', int(k.sum())) # what a badge left on a door
    if C.get('push'): bd = pushbar(bd)
    for bx in C.get('away', ()): c = np.abs(bd['P'].mean(1)) * (1, 1, 0) + bd['P'].mean(1) * (0, 0, 1); k = ((c > bx[:6:2]) & (c < bx[1:6:2])).all(1) & (np.isin(bd['mat'], [K.M[m] for m in bx[6]]) if len(bx) > 6 else True); bd = K.take(bd, ~k); print('  away', int(k.sum())) # faces inside a box (|x|, y, z), of these materials only
    for bx in C.get('recolor', ()): c = np.abs(bd['P'].mean(1)) * (1, 1, 0) + bd['P'].mean(1) * (0, 0, 1); k = ((c > bx[:6:2]) & (c < bx[1:6:2])).all(1) & np.isin(bd['mat'], [K.M[m] for m in bx[6]]); bd = dict(bd, mat=np.where(k, K.M[bx[7]], bd['mat']).astype(np.uint8)); print('  recoloured', int(k.sum()))
    for e in C.get('rods', ()): bd = K.join([bd, rod(*e)])
    if C.get('extra'): bd = K.join([bd] + [tbox(*e) for e in C['extra']])
    for e in C.get('plates', ()): q = np.array([(e[0], e[2], e[4]), (e[1], e[2], e[4]), (e[1], e[3], e[5]), (e[0], e[3], e[5])], np.float32); n_ = np.cross(q[1] - q[0], q[3] - q[0]); n_ /= np.linalg.norm(n_); bd = K.join([bd, K.soup(q[[[0, 1, 2], [0, 2, 3]]], np.broadcast_to(n_, (2, 3, 3)).astype(np.float32).copy(), K.M[e[6]])]) # flat sheets that face forward: the sign over the windscreen of a bus, the back of a grille
    if C.get('panel'): bd = panel(bd, C['panel'])
    if C.get('headlamps'): bd = roundlamps(bd, [(*C['headlamps'], 'low')], 1)
    if C.get('taillamps'): bd = roundlamps(bd, C['taillamps'], -1)
    for q in C.get('slats', ()): bd = slats(bd, *q)
    if C.get('guest'): # what would stand out of the body is left away
        g = cabin(*C['guest']); c = Cast(bd, but=('under',)); inn = lambda m: (c(m, (0, 1, 0)) < 3) & (c(m, (1, 0, 0)) < 3) & (c(m, (-1, 0, 0)) < 3) & (c(m, (0, .6, .8)) < 4); k = inn(g['P'].mean(1)) & inn(g['P'][:, 0]) & inn(g['P'][:, 1]) & inn(g['P'][:, 2]); top = np.where(k, 0, 1).sum(); print('  cabin', len(k), 'outside', int(top)); bd = K.join([bd, K.take(g, k)])
    if C.get('spare'): # its own tyre went with the others
        c = bd['P'].mean(1); k = (c[:, 2] < bd['P'][..., 2].min() + .5) & (c[:, 1] > .75) & (np.abs(c[:, 0]) < .5) & np.isin(bd['mat'], [K.M['dark'], K.M['satin']]); q = bd['P'][k].reshape(-1, 3); m = (q.min(0) + q.max(0)) / 2; R_, w_ = C['spare']; print('  spare', m.round(2), np.ptp(q, 0).round(2)); bd = K.join([bd, K.moved(TY.tyre(R_, R_ * .60, w_, 40, False), H.rot(90), m)])
    if C.get('emblem'): bd = emblem(bd, *C['emblem'])
    if C.get('sign'): bd = taxisign(bd)
    if C.get('glassback'): bd = mirrorglass(bd, C['glassback'])
    if C.get('lamp'): bd = facelamp(bd, *C['lamp'])
    for q in C.get('seams', ()): bd = seam(bd, *q)
    if C.get('seatback'): # the front seats go back from under the driver's neck
        d, zb, zf = C['seatback']; m = bd['P'].mean(1); k = np.isin(bd['mat'], [K.M['leather'], K.M['cloth']]) & (np.abs(m[:, 0]) < .68) & (np.abs(m[:, 0]) > .08) & (m[:, 1] > .4) & (m[:, 2] > zb) & (m[:, 2] < zf); P = bd['P'].copy(); P[k, :, 2] -= d; bd = dict(bd, P=P); print('  seats back', int(k.sum()))
    if C.get('wipe'): bd = wipers(bd)
    for bx in C.get('fill', ()): bd = K.fill(bd, bx)
    bd = orient(bd); bd = panes(bd) if C.get('panes') else bd; bd = K.smooth(bd, C['smooth']) if C.get('smooth') else bd; bd = K.smooth(bd, C['bright'], ('chrome',)) if C.get('bright') else bd; bd = rounder(bd, C['round']) if C.get('round') else bd; bd = calm(bd) if C.get('calm') else bd; bd = even(bd, C['even']) if C.get('even') else bd; wheels = []; dims = []
    for ax, (m, r, w, ta, tb) in enumerate(cs):
        ce = np.array([m[0] - x0, m[1] - ground, m[2] - zc], np.float32); w = min(w, C.get('tw', .34) if not two else (.115 if id == 'scooter' or ax == 0 else .19)); rin = r * (C.get('rin', .70) if not two else .78); spin = thin(K.join(wh[ax]), 60000) if wh[ax] else TY.tube(0, rin, .3 * w, .3 * w, 24, C.get('rim', 'satin')); spin = orient(K.clean(K.moved(spin, np.eye(3), -ce))); spin = dict(spin, mat=np.where(np.isin(spin['mat'], [K.M['paint'], K.M['under'], K.M['rubber'], K.M['cloth']]), K.M['dark'], spin['mat'])); spin = capped(spin, C) if not two else spin; [spin.update(mat=np.where(spin['mat'] == K.M[a], K.M[b], spin['mat']).astype(np.uint8)) for a, b in C.get('rimof', {}).items()]; wheels.append((spin, r, rin, w)); dims.append((ce.tolist(), float(r), float(w))); print(id, 'axle', ax, ce.round(3), 'R %.3f w %.3f' % (r, w), 'rim faces', len(spin['P']))
    if not two and id not in ('bus', 'stepvan', 'boxtruck'): bd = liners(bd, dims, two)
    return C, bd, wheels, dims
def sliced(p, y):
    """faces that cross the height y are cut there: for a painted band with a straight edge"""
    a = p.P[..., 1] > y; n = a.sum(1); keep = p.cut((n == 0) | (n == 3)); q = p.cut((n == 1) | (n == 2)); a = a[(n == 1) | (n == 2)]
    if not len(q.P): return p
    one = a.sum(1) == 1; i = np.where(one, a.argmax(1), (~a).argmax(1)); R_ = np.arange(len(i)); I = np.stack([i, (i + 1) % 3, (i + 2) % 3], 1); V = {k: getattr(q, k)[R_[:, None], I] for k in ('P', 'N', 'UV')}; t = lambda b: ((y - V['P'][:, 0, 1]) / (V['P'][:, b, 1] - V['P'][:, 0, 1]))[:, None]; out = {}
    for k, v in V.items(): m1, m2 = v[:, 0] + (v[:, 1] - v[:, 0]) * t(1), v[:, 0] + (v[:, 2] - v[:, 0]) * t(2); out[k] = np.concatenate([getattr(keep, k), np.stack([v[:, 0], m1, m2], 1), np.stack([m1, v[:, 1], v[:, 2]], 1), np.stack([m1, v[:, 2], m2], 1)]).astype(np.float32)
    return glb.Part(name=p.name, mat=p.mat, mn=p.mn, **out)
def single(ps, back):
    """some programs write every face twice, once for each side, the back in a colour of its own: only one of the two stays, never the one in the colour `back` when the other has a real one"""
    P = np.concatenate([p.P for p in ps]); u = np.ptp(P.reshape(-1, 3), 0).max() / 40000; c = np.round(np.sort(P, 1).mean(1) / u).astype(np.int64); a = np.round(np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) / (u * u * 40)).astype(np.int64); bk = np.concatenate([np.full(len(p.P), p.mn == back) for p in ps]); o = np.lexsort((bk, a, c[:, 2], c[:, 1], c[:, 0])); K_ = np.column_stack([c, a])[o]; first = np.ones(len(P), bool); first[1:] = (K_[1:] != K_[:-1]).any(1); keep = np.zeros(len(P), bool); keep[o[first]] = True; print('  twins: kept', int(keep.sum()), 'of', len(keep)); n = 0; out = []
    for p in ps: k = keep[n:n + len(p.P)]; n += len(p.P); out += [p.cut(k)] if k.any() else []
    return out
def rounder(s, times, mats=('paint', 'chrome'), longest=.035):
    """a model of few faces: every edge that is meant to be round is split in its middle, and the new corner lies on the curve the two normals describe (PN triangles). Creases stay straight, so nothing tears"""
    ids = [K.M[m] for m in mats]
    for _ in range(times):
        k = np.isin(s['mat'], ids); q = K.take(s, k); P, N = q['P'], q['N']; e = np.linalg.norm(P - P[:, [1, 2, 0]], axis=2).max(1); big = e > longest; rest = K.take(s, ~k); a = P; b = P[:, [1, 2, 0]]; na = N; nb = N[:, [1, 2, 0]]
        # an edge is round when the two faces at it have the same normals at both of its ends
        A = np.round(a.reshape(-1, 3) / .0004).astype(np.int64); B_ = np.round(b.reshape(-1, 3) / .0004).astype(np.int64); ka, kb = (v[:, 0] * 73856093 ^ v[:, 1] * 19349663 ^ v[:, 2] * 83492791 for v in (A, B_)); lo, hi = np.minimum(ka, kb), np.maximum(ka, kb); sw = ka > kb; n0 = np.where(sw[:, None], nb.reshape(-1, 3), na.reshape(-1, 3)); n1 = np.where(sw[:, None], na.reshape(-1, 3), nb.reshape(-1, 3)); _, iv = np.unique(np.stack([lo, hi], 1), axis=0, return_inverse=True); iv = iv.ravel(); cnt = np.bincount(iv); key = np.concatenate([n0, n1], 1); mx = np.full((len(cnt), 6), -9.); mn = np.full((len(cnt), 6), 9.); np.maximum.at(mx, iv, key); np.minimum.at(mn, iv, key); rd = ((mx - mn).max(1) < .06) & (cnt == 2)
        d = b - a; w0 = (d * na).sum(2, keepdims=True); w1 = -(d * nb).sum(2, keepdims=True); off = -(w0 * na + w1 * nb) / 8; off *= rd[iv].reshape(-1, 3, 1); ln = np.linalg.norm(off, axis=2, keepdims=True); L = np.linalg.norm(d, axis=2, keepdims=True); off *= np.minimum(1, .12 * L / np.maximum(ln, 1e-9)); M_ = (a + b) / 2 + off; v = 2 * (d * (na + nb)).sum(2, keepdims=True) / np.maximum(L * L, 1e-12); nm = na + nb - v * d * rd[iv].reshape(-1, 3, 1); nm = np.where(np.linalg.norm(nm, axis=2, keepdims=True) < .2, na + nb, nm); nm /= np.maximum(np.linalg.norm(nm, axis=2, keepdims=True), 1e-9)
        # split edges, not faces: an edge longer than `longest` is split on both sides of it, so no crack opens
        cut_ = L[..., 0] > longest; out = {kk: [] for kk in q}; mid = lambda v, i: (v[:, i] + v[:, (i + 1) % 3]) / 2
        def put(sel, tri):
            if not sel.any(): return
            z = K.take(q, sel); V = {'P': [z['P'][:, 0], z['P'][:, 1], z['P'][:, 2], M_[sel][:, 0], M_[sel][:, 1], M_[sel][:, 2]], 'N': [z['N'][:, 0], z['N'][:, 1], z['N'][:, 2], nm[sel][:, 0], nm[sel][:, 1], nm[sel][:, 2]]}; 
            for kk in q:
                if kk in ('mat', 'part'): U = None
                elif kk in V: U = V[kk]
                else: U = [z[kk][:, 0], z[kk][:, 1], z[kk][:, 2], mid(z[kk], 0), mid(z[kk], 1), mid(z[kk], 2)]
                for t in tri: out[kk].append(z[kk] if U is None else np.stack([U[t[0]], U[t[1]], U[t[2]]], 1).astype(z[kk].dtype))
        c0, c1, c2 = cut_[:, 0], cut_[:, 1], cut_[:, 2]; n = c0 * 1 + c1 * 2 + c2 * 4
        put(n == 0, [(0, 1, 2)]); put(n == 7, [(0, 3, 5), (3, 1, 4), (5, 4, 2), (3, 4, 5)]); put(n == 1, [(0, 3, 2), (3, 1, 2)]); put(n == 2, [(0, 1, 4), (0, 4, 2)]); put(n == 4, [(0, 1, 5), (5, 1, 2)]); put(n == 3, [(0, 3, 2), (3, 4, 2), (3, 1, 4)]); put(n == 6, [(0, 1, 5), (1, 4, 5), (5, 4, 2)]); put(n == 5, [(0, 3, 5), (3, 1, 5), (5, 1, 2)])
        s = K.join([rest, {kk: np.concatenate(v) for kk, v in out.items()}]); print('  rounder', int(k.sum()), '->', len(out['mat'] and np.concatenate(out['mat'])))
    return s
def even(s, times):
    """the normals of painted sheet shared out among neighbours that meet softly: the mirror in the lacquer runs evenly instead of swimming from face to face"""
    k = np.flatnonzero(np.isin(s['mat'], [K.M['paint'], K.M['paint2']])); P, N = s['P'][k], s['N'][k].copy(); q = np.concatenate([np.round(P.reshape(-1, 3) / .0006), np.round(N.reshape(-1, 3) * 40)], 1).astype(np.int64); _, iv = np.unique(q, axis=0, return_inverse=True); iv = iv.ravel(); n = iv.max() + 1; T = iv.reshape(-1, 3); V = np.zeros((n, 3)); np.add.at(V, iv, N.reshape(-1, 3)); V /= np.maximum(np.linalg.norm(V, axis=1, keepdims=True), 1e-9); a = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); a = np.concatenate([a, a[:, ::-1]]); X = np.zeros((n, 3)); X[iv] = P.reshape(-1, 3); w = 1 / np.maximum(np.linalg.norm(X[a[:, 0]] - X[a[:, 1]], axis=1), .01)
    for _ in range(times): ok = (V[a[:, 0]] * V[a[:, 1]]).sum(1) > .93; S = V * 60; np.add.at(S, a[ok, 0], V[a[ok, 1]] * w[ok, None]); V = S / np.maximum(np.linalg.norm(S, axis=1, keepdims=True), 1e-9)
    M_ = s['N'].copy(); M_[k] = V[iv].reshape(-1, 3, 3); print('  even', n); return dict(s, N=M_.astype(np.float32))
def calm(s):
    """side panes: one even bow of glass; the normals of the source folded the mirror picture"""
    k = np.flatnonzero(s['mat'] == K.M['glass']); q = K.take(s, k); f = np.cross(q['P'][:, 1] - q['P'][:, 0], q['P'][:, 2] - q['P'][:, 0]); A = np.linalg.norm(f, axis=1); l = K.comps(q, 3000); N = s['N'].copy(); n = 0
    for c in range(l.max() + 1):
        i = l == c; v = f[i] * np.sign(f[i][:, :1] * q['P'][i].mean(1)[:, :1]); m = v.sum(0); m /= max(np.linalg.norm(m), 1e-9)
        if abs(m[0]) < .75: continue
        P = q['P'][i]; mid = P.reshape(-1, 3).mean(0); d = P - mid; w = m + np.array([0, 1, 0]) * d[..., 1:2] * .30 + np.array([0, 0, 1]) * d[..., 2:3] * .10; w /= np.linalg.norm(w, axis=2, keepdims=True); same = np.sign((q['N'][i] * m).sum(2, keepdims=True)); N[k[i]] = w * np.where(same == 0, 1, same); n += 1
    print('  panes', n); return dict(s, N=N)
def panes(s):
    """glass that came with one normal a face, some of them turned inward: every pane looks outward and is round (it mirrored like a chequered flag)"""
    k = s['mat'] == K.M['glass']; P = s['P'].copy(); c = P.mean(1); f = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); out = c - np.stack([np.zeros(len(c)), np.full(len(c), .55), np.clip(c[:, 2], -.55, .05)], 1); bad = k & ((f * out).sum(1) < 0); P[bad] = P[bad][:, ::-1]; print('  panes turned', int(bad.sum()), 'of', int(k.sum())); return K.smooth(dict(s, P=P, uv=np.where(bad[:, None, None], s['uv'][:, ::-1], s['uv']), col=np.where(bad[:, None, None], s['col'][:, ::-1], s['col'])), 62, ('glass',))
def eggcrate(hw, y0, y1, z, nx, ny):
    """a chrome grille of thin upright and level bars before a black hollow. Only for the first level: simplified, such bars become shards. From afar a dull panel stands for it"""
    L = [tbox(-hw, hw, y0, y1, z - .006, z, 'gloss')] + [tbox(x - .0035, x + .0035, y0, y1, z, z + .030, 'chrome') for x in np.linspace(-hw, hw, nx)] + [tbox(-hw, hw, y - .003, y + .003, z, z + .024, 'chrome') for y in np.linspace(y0, y1, ny)]
    L += [tbox(-hw - .014, hw + .014, y - .012, y + .012, z - .01, z + .040, 'chrome') for y in (y0, y1)] + [tbox(x - .012, x + .012, y0, y1, z - .01, z + .040, 'chrome') for x in (-hw, hw)]; return K.join(L), K.join([tbox(-hw, hw, y0, y1, z, z + .026, 'dark')] + L[-4:])
def mirrorglass(bd, box):
    """the glass of the door mirrors, laid on the back of their housings"""
    c = Cast(bd); x0, x1, y0, y1 = box; L = []
    for sg in (1, -1):
        X = np.linspace(x0, x1, 4); Y = np.linspace(y0, y1, 5); z = np.array([[-5 + float(c([(sg * x, y, -5.)], (0, 0, 1))[0]) for x in X] for y in Y]); z = np.where((z > -1) & (z < 2.2), z, np.nan); m = np.nanmedian(z); G = np.stack([np.tile(sg * X, (5, 1)), np.tile(Y[:, None], (1, 4)), np.where(np.isfinite(z) & (np.abs(z - m) < .06), z, m)], 2); G[..., 2] = np.minimum(G[..., 2], np.nanpercentile(G[..., 2], 25) + .02) - .004; T = []
        for i in range(4):
            for j in range(3): T += [[G[i, j], G[i, j + 1], G[i + 1, j + 1]], [G[i, j], G[i + 1, j + 1], G[i + 1, j]]]
        T = np.array(T, np.float32); f = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); bad = f[:, 2] > 0; T[bad] = T[bad][:, ::-1]; N = np.zeros_like(T); N[..., 2] = -1; L.append(K.soup(T, N, K.M['mirror'])); print('  mirror z %.2f' % m)
    return K.join([bd] + L)
def seam(bd, end, y, h, mat, out=.002, side=.55, dip=0.):
    """a line round the nose (end = 1) or the tail (-1) at height y, h high: the gap over a bumper, a rubbing strip. It is laid on the skin by rays from outside; side = how far back it runs along the flank (m), dip = how much lower it is at the sides"""
    c = Cast(bd, ('paint', 'gloss', 'plastic')); P = bd['P'][np.isin(bd['mat'], [K.M['paint']])].reshape(-1, 3); tip = (P[:, 2] * end).max(); hw = np.abs(P[:, 0]).max(); zc = tip - 1.1; A = np.radians(np.linspace(-118, 118, 71)); R = []
    for a in A:
        d = np.array([np.sin(a), 0, np.cos(a) * end]); yy = y - dip * min(1, abs(np.sin(a))) ** 3; o = np.array([0, yy, (zc + .25) * end]) + d * 4; pts = []
        for v in (yy - h / 2, yy + h / 2): o[1] = v; t = float(c([o], -d)[0]); p = o - d * t; pts.append(p if t < 3.9 else None)
        ok = pts[0] is not None and pts[1] is not None and pts[0][2] * end > tip - .32 - side and abs(pts[0][2] - pts[1][2]) + abs(pts[0][0] - pts[1][0]) < .05; R.append((np.array(pts) + d * out, d) if ok else None)
    T, N = [], []
    for p, q in zip(R, R[1:]):
        if p is None or q is None or np.linalg.norm(p[0][0] - q[0][0]) > .22: continue
        a, b, e, g = p[0][0], q[0][0], q[0][1], p[0][1]; T += [[a, b, e], [a, e, g]]; N += [[p[1], q[1], q[1]], [p[1], q[1], p[1]]]
    T, N = np.array(T, np.float32), np.array(N, np.float32); f = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); bad = (f * N[:, 0]).sum(1) < 0; T[bad] = T[bad][:, ::-1]; N[bad] = N[bad][:, ::-1]; print('  seam', mat, len(T)); return K.join([bd, K.soup(T, N, K.M[mat])])
def facelamp(bd, x0, x1, xa, y0, y1, cx, r):
    """a headlamp built over the flat picture of one: the outline of the old faces is found by rays, then a bowl with flutes, a round reflector with its bulb shield, the amber corner from |x| = xa outward, a dark rim, and a clear lens over it all"""
    m = bd['P'].mean(1); old = np.isin(bd['mat'], [K.M['low'], K.M['reflector'], K.M['amber']]) & (np.abs(m[:, 0]) > x0 - .03) & (m[:, 2] > 1.2) & (m[:, 1] > y0 - .05) & (m[:, 1] < y1 + .05); lampc = Cast(K.take(bd, old)); L = []
    for sg in (1, -1):
        n, k = 30, 7; D = np.array([-.55 * sg, 0, -1.]); D /= np.linalg.norm(D); U = np.linspace(x0, x1, n + 1); Y = np.linspace(y0, y1, 90)
        cols = []
        for x in U:
            o = np.stack([np.full(90, sg * x) - D[0] * 3, Y, np.full(90, 2.3) - D[2] * 3], 1); t = lampc(o, D); ok = np.flatnonzero(t < 6)
            if len(ok) < 6: cols.append(None); continue
            a, b = ok[0], ok[-1]; w = np.linspace(a + .4, b - .4, k + 1); yy = np.interp(w, np.arange(90), Y); good = t < 6; tt = np.interp(yy, Y[good], t[good]); cols.append(np.stack([np.full(k + 1, sg * x) + D[0] * (tt - 3), yy, 2.3 + D[2] * (tt - 3)], 1))
        # even edges: top and bottom are smoothed along the lamp
        have = [i for i, q in enumerate(cols) if q is not None]
        if len(have) < 12: print('  NO LAMP FOUND'); return bd
        G = np.array([cols[i] for i in have]); X = U[have]; G[1:-1] = (G[:-2] + G[1:-1] * 2 + G[2:]) / 4; G[1:-1] = (G[:-2] + G[1:-1] * 2 + G[2:]) / 4; du = np.gradient(G, axis=0); dv = np.gradient(G, axis=1); N = np.cross(du, dv); N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-9); N *= np.sign((N * -D).sum(2, keepdims=True)); 
        def sheet(i0, i1, j0, j1, off, mat, deep=None):
            T, NN = [], []
            for i in range(i0, i1):
                for j in range(j0, j1):
                    q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]; p = [G[a] + N[a] * (off if deep is None else deep(*a)) for a in q]; nn = [N[a] for a in q]; T += [[p[0], p[1], p[2]], [p[0], p[2], p[3]]]; NN += [[nn[0], nn[1], nn[2]], [nn[0], nn[2], nn[3]]]
            T, NN = np.array(T, np.float32), np.array(NN, np.float32); f = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); bad = (f * NN[:, 0]).sum(1) < 0; T[bad] = T[bad][:, ::-1]; NN[bad] = NN[bad][:, ::-1]; return K.soup(T, NN, K.M[mat])
        e = len(have) - 1; ia = int(np.argmin(np.abs(X - xa))); bowl = lambda a, b, d: (lambda i, j: 0. if i in (a, b) or j in (0, k) else -d); L += [sheet(0, e, 0, k, .001, 'clear'), sheet(0, ia, 0, k, 0, 'reflector', bowl(0, ia, .019)), sheet(ia, e, 0, k, 0, 'amber', bowl(ia, e, .008))] # (trays that slope down from the edge of the lens)
        # the round reflector: a chrome ring, a bright bowl, the shield before the bulb
        i = int(np.argmin(np.abs(X - cx))); p, nn = G[i, k // 2], N[i, k // 2]; fz = nn * .6 + np.array([0, 0, 1.]) * .4; fz /= np.linalg.norm(fz); u = np.cross([0, 1, 0], fz); u /= np.linalg.norm(u); v = np.cross(fz, u); R_ = np.stack([fz, v, -u], 1) if np.linalg.det(np.stack([fz, v, -u], 1)) > 0 else np.stack([fz, v, u], 1)
        for q in (TY.flip(TY.tube(r * .92, r * 1.06, .010, .009, 28, 'chrome')), TY.flip(TY.tube(r * .30, r * .92, .005, .009, 28, 'low')), TY.flip(TY.tube(0, r * .30, .013, .010, 18, 'satin'))): L.append(K.moved(q, R_, p - nn * .012))
    print('  lamps built for', int(old.sum()), 'faces'); return K.join([K.take(bd, ~old)] + L)
def capped(s, C):
    """a plain cap over the hub: makers put their mark there"""
    if C.get('cap') == 0: return s
    q = C.get('capr', .034) / .034; c = s['P'].mean(1); k = np.hypot(c[:, 1], c[:, 2]) < .034 * q
    if not k.any(): return s
    x = float(s['P'][k][..., 0].max()); a = np.hypot(c[:, 1], c[:, 2]) < .05 * q
    if x < float(s['P'][..., 0].max()) - .12: return s
    keep = ~((np.hypot(s['P'][..., 1], s['P'][..., 2]).max(1) < .036 * q) & (c[:, 0] > x - .03 * q)); return K.join([K.take(s, keep), TY.flip(TY.tube(0, .030 * q, x + .003, x + .001, 24, C.get('capmat', 'satin'))), TY.tube(.030 * q, .036 * q, x + .001, x - .008 * q, 24, 'satin')])
def plateplace(bd, y, z, flat=False):
    """lays the plate flat on the tail at height y -> z, tilt"""
    c = Cast(bd); X = np.linspace(-.13, .13, 5); d = [np.median([-4 + float(c([(x, v, -4.)], (0, 0, 1))[0]) for x in X]) for v in np.linspace(y - .065, y + .065, 7)]; k, m = np.polyfit(np.linspace(-.065, .065, 7), d, 1); k = 0. if flat else float(np.clip(k, -.6, .6)); t = np.degrees(np.arctan(k)); print('  plate z %.3f tilt %.1f (%s)' % (m, t, np.round(d, 3))); return float(min(m, (np.array(d) - k * np.linspace(-.065, .065, 7)).min())) - .013, t
def slats(bd, L, mat, h=.007, deep=.012):
    """bars across a grille, following it: L = [(height, half width)]"""
    c = Cast(bd); out = []
    for y, w in L:
        X = np.linspace(-w, w, 9); Z = [4 - float(c([(x, y, 4.)], (0, 0, -1))[0]) for x in X]
        for a in range(8): out.append(K.boxes([(X[a], X[a + 1], y - h, y + h, min(Z[a], Z[a + 1]) - .01, (Z[a] + Z[a + 1]) / 2 + deep)], mat))
    return K.join([bd] + out)
def panel(bd, box, mat='grille', step=.014):
    """a wire mesh of a hundred thousand faces becomes one smooth sheet; the shader draws the wires"""
    k = bd['mat'] == K.M[mat]; m = bd['P'].mean(1); k &= (np.abs(m[:, 0]) < box[0]) & (m[:, 1] > box[1]) & (m[:, 1] < box[2]) & (m[:, 2] > box[3]); from scipy import ndimage as nd
    s = K.take(bd, k); c = Cast(s); X = np.arange(-box[0], box[0] + step, step); Y = np.arange(box[1], box[2] + step, step); x, y = np.meshgrid(X, Y); z = 4 - c(np.stack([x.ravel(), y.ravel(), np.full(x.size, 4.)], 1), (0, 0, -1)).reshape(x.shape); hit = z > -3; z = np.where(hit, z, -9); hit = nd.binary_closing(hit, iterations=2); z = nd.maximum_filter(z, 5); z = nd.uniform_filter(np.where(z > -3, z, z[z > -3].min()), 5); G = np.stack([x, y, z], 2); T = []
    for i in range(len(Y) - 1):
        for j in range(len(X) - 1):
            if hit[i:i + 2, j:j + 2].all(): T += [[G[i, j], G[i, j + 1], G[i + 1, j + 1]], [G[i, j], G[i + 1, j + 1], G[i + 1, j]]]
    T = np.array(T, np.float32); f = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); f /= np.linalg.norm(f, axis=1, keepdims=True); print('  panel', int(k.sum()), '->', len(T)); return K.join([K.take(bd, ~k), K.soup(T, np.repeat(f[:, None], 3, 1), K.M[mat])])
class Cast:
    """rays against some materials of a body"""
    def __init__(s, bd, mats=None, but=()):
        from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
        k = np.isin(bd['mat'], [K.M[m] for m in mats]) if mats else ~np.isin(bd['mat'], [K.M[m] for m in but]) if but else np.ones(len(bd['P']), bool); s.s = rs.EmbreeScene(); s.any = bool(k.any()); s.any and TriangleMesh(s.s, bd['P'][k].astype(np.float32))
    def __call__(s, O, D): O = np.atleast_2d(np.asarray(O, np.float32)); D = np.broadcast_to(np.asarray(D, np.float32), O.shape).copy(); return s.s.run(O, D, query='DISTANCE') if s.any else np.full(len(O), 1e9)
def cabin(sx, sy, sz, dx, dy, dz, seat='leather', tris=9000):
    """seats, dashboard, steering wheel and console of the crossover `cuv`, for a model that is hollow"""
    f = f'{K.SRC}/cabin.npz'
    if not os.path.exists(f):
        D = F['cuv']; ps = glb.Glb(f'{K.SRC}/glb/{D["src"]}.glb').parts(); R = H.rot(D['yaw']); A = np.concatenate([p.P.reshape(-1, 3) for p in ps]) @ R.T; lo, hi = A.min(0), A.max(0); k = D['L'] / (hi[2] - lo[2]); o = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]); L = []
        for p in ps:
            m = {'Seats_MAT': 'leather', 'Interior_MAT': 'plastic', 'Plastics_MAT': 'plastic', 'Buttons_MAT': 'gloss'}.get(p.mn)
            if not m or len(p.P) < 15000: continue
            P = ((p.P @ R.T - o) * k).astype(np.float32); c = P.mean(1); front_ = (c[:, 2] > .30) & (c[:, 2] < 1.02) & (np.abs(c[:, 0]) < .72) & (c[:, 1] > .55) & (c[:, 1] < 1.16); mid = (np.abs(c[:, 0]) < .2) & (c[:, 1] < .95) & (c[:, 1] > .5) & (c[:, 2] > -.75) & (c[:, 2] < .4); g = np.ones(len(c), bool) if m == 'leather' else front_ | mid; L.append(K.soup(P[g], (p.N @ R.T).astype(np.float32)[g], K.M[m]))
        s = K.clean(K.join(L)); s = K.budget(s, 11000, 0, .0008, hi=.012, f=K.simplify)[0]; np.savez(f, **s); print('  cabin', len(s['P']))
    s = {k: v for k, v in np.load(f).items()}; s['P'] = (s['P'] * (sx, sy, sz) + (dx, dy, dz)).astype(np.float32); k = (s['mat'] == K.M['leather']) & (s['P'].mean(1)[:, 2] > -.50 * sz + dz); s['P'][k, :, 2] -= .12 + .5 * (1 - sz); s['mat'] = np.where(s['mat'] == K.M['leather'], K.M[seat], s['mat']).astype(np.uint8); return s # (the front seats a hand's breadth back: drivers' heads stood in the headrests)
def liners(bd, dims, two):
    """a dark shell round each wheel where the model has none (one looked through the arch at the sky), and a floor under the car"""
    c = Cast(bd, but=('glass', 'clear')); L = []; tris = []
    for ce, r, w in dims:
        for sg in (1, -1):
            x0, x1 = sg * (ce[0] + w * .5 - .045), sg * (ce[0] - w * .5 - .10); n = 20; A = np.radians(np.linspace(2, 178, n)); D = np.stack([np.zeros(n), np.sin(A), np.cos(A)], 1); hit = np.stack([c(np.tile((x, ce[1], ce[2]), (n, 1)) + D * r * .9, D) + r * .9 for x in np.linspace(x0, x1, 4)]); near = hit.min(0); inner = hit[1:].min(0); has = float((inner[3:-3] < r + .16).mean())
            R = np.clip(np.minimum(r + .12, near - .012), r + .012, None); R = np.minimum(R, np.minimum(np.roll(R, 1), np.roll(R, -1)) + .03); Y, Z = ce[1] + np.sin(A) * R, ce[2] + np.cos(A) * R
            if sg == 1: print('  arch', np.round(ce, 2), 'has %.2f' % has)
            for i in range(n - 1):
                a, b, c_, d = (x0, Y[i], Z[i]), (x0, Y[i + 1], Z[i + 1]), (x1, Y[i + 1], Z[i + 1]), (x1, Y[i], Z[i])
                tris += [[a, b, c_], [a, c_, d]]
                tris.append([(x1, ce[1] * .6, ce[2]), c_, d])
    P = np.array(tris, np.float32); f = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); m = P.mean(1); to = np.stack([np.sign(m[:, 0]) * (np.abs(f[:, 0]) > np.abs(f[:, 1:]).max(1)), -(m[:, 1] - .3) * (np.abs(f[:, 0]) <= np.abs(f[:, 1:]).max(1)), np.zeros(len(P))], 1); hub = np.array([min((abs(ce[2] - z), ce[2]) for ce, _, _ in dims)[1] for z in m[:, 2]]); to[:, 2] = -(m[:, 2] - hub) * (to[:, 0] == 0); bad = (f * to).sum(1) < 0; P[bad] = P[bad][:, ::-1]; f[bad] *= -1; f /= np.maximum(np.linalg.norm(f, axis=1, keepdims=True), 1e-9); L.append(K.soup(P, np.repeat(f[:, None], 3, 1), K.M['under']))
    pt = bd['P'][np.isin(bd['mat'], [K.M['paint'], K.M['plastic'], K.M['gloss']])].reshape(-1, 3); (a, r0, w0), (b, r1, w1) = dims; q = pt[(pt[:, 2] < a[2] - r0 - .15) & (pt[:, 2] > b[2] + r1 + .15) & (np.abs(pt[:, 0]) > .5)]; y = float(np.percentile(q[:, 1], 1)) + .03 if len(q) else .25; hw = min(a[0], b[0]) - max(w0, w1) / 2 - .06; zf, zb = pt[:, 2].max() - .22, pt[:, 2].min() + .22; ow = float(np.percentile(np.abs(q[:, 0]), 90)) - .1 if len(q) else hw
    def sheet_(w, a, b): Q = np.array([[-w, y, a], [w, y, a], [w, y, b], [-w, y, b]], np.float32); T = np.array([[Q[0], Q[1], Q[2]], [Q[0], Q[2], Q[3]]]); D = np.zeros_like(T); D[..., 1] = -1; f = np.cross(T[0, 1] - T[0, 0], T[0, 2] - T[0, 0])[1]; T = T if f < 0 else T[:, ::-1]; return K.join([K.soup(T, D, K.M['under']), K.soup(T[:, ::-1] + (0, .004, 0), -D, K.M['under'])])
    L += [sheet_(hw, zb + .35, zf - .3)] + ([sheet_(ow, b[2] + r1 + .16, a[2] - r0 - .16)] if a[2] - b[2] > 2 else []); print('  floor y %.2f' % y); return K.join([bd] + L)
def wipers(bd):
    """two arms with blades, parked at the foot of the windscreen, bent to its real curve"""
    c = Cast(bd, ('glass',)); X = np.linspace(-.5, .5, 11); Y = np.linspace(.75, 1.7, 96); g = np.array([c(np.stack([np.full(96, x), Y, np.full(96, 4.)], 1), (0, 0, -1)) for x in X]); z = 4 - g; ok = (z > -.1) & (z < 2.6); foot = np.array([Y[np.flatnonzero(o)[0]] if o.any() else np.nan for o in ok]); 
    if not np.isfinite(foot).all(): print('  no windscreen for wipers'); return bd
    at = lambda x, y: 4 - float(c([(x, y, 4.)], (0, 0, -1))[0]); f = lambda x: float(np.interp(x, X, foot)); L = []
    def bar(p, q, h, t, m): # a thin rod from p to q, standing h off the glass
        p, q = np.array(p), np.array(q); d = q - p; l = np.linalg.norm(d); d /= l; n = np.array([0, .62, .78]); n -= d * (n @ d); n /= np.linalg.norm(n); u = np.cross(n, d); s = K.boxes([(0, l, -t, t, h, h + .014)], m); return K.moved(s, np.stack([d, u, n], 1), p)
    for x0, x1 in ((.45, -.06), (-.04, -.55)):
        n = 7; xs = np.linspace(x0, x1, n); pts = [(x, f(x) + .02 + .05 * i / (n - 1), at(x, f(x) + .02 + .05 * i / (n - 1))) for i, x in enumerate(xs)]
        if max(abs(a[2] - b[2]) for a, b in zip(pts, pts[1:])) > .15: continue
        for a, b in zip(pts, pts[1:]): L.append(bar(a, b, .002, .005, 'rubber'))
        for a, b in zip(pts[:4], pts[1:4]): L.append(bar(np.array(a) - (0, .012, 0), np.array(b) - (0, .004, 0), .016, .007, 'gloss'))
    print('  wipers', len(L)); return K.join([bd] + L) if L else bd
def emblem(bd, y, r, z=None):
    """a blank round plate with a bright ring where the maker's mark was cut out of the grille"""
    c = Cast(bd); z = z or max(4 - float(c([(x, v, 4.)], (0, 0, -1))[0]) for x in np.linspace(-r, r, 7) for v in np.linspace(y - r, y + r, 25)) + .006; q = K.join([TY.flip(TY.tube(0, r * .84, .012, .008, 28, 'gloss')), TY.flip(TY.tube(r * .84, r, .015, .010, 28, 'chrome')), TY.tube(r, r * 1.02, .010, -.03, 28, 'chrome')]); print('  emblem z %.3f' % z); return K.join([bd, K.moved(q, np.array([[0, 0, -1], [0, 1, 0], [1, 0, 0]], float), (0, y, z + .012))])
def rod(p, q, r, mat, n=10):
    """a round bar from p to q"""
    p, q = np.array(p, float), np.array(q, float); d = q - p; l = np.linalg.norm(d); d /= l; u = np.cross(d, (0, 1, 0) if abs(d[1]) < .9 else (0, 0, 1)); u /= np.linalg.norm(u); v = np.cross(d, u); a = np.arange(n + 1) * 2 * np.pi / n; N = np.cos(a)[:, None] * u + np.sin(a)[:, None] * v; A, B_ = p + N * r, q + N * r; T, M_ = [], []
    for i in range(n): T += [[A[i], B_[i], B_[i + 1]], [A[i], B_[i + 1], A[i + 1]], [A[i], A[i + 1], p], [B_[i + 1], B_[i], q]]; M_ += [[N[i], N[i], N[i + 1]], [N[i], N[i + 1], N[i + 1]], [-d] * 3, [d] * 3]
    T, M_ = np.array(T, np.float32), np.array(M_, np.float32); f = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); bad = (f * M_.mean(1)).sum(1) < 0; T[bad] = T[bad][:, ::-1]; M_[bad] = M_[bad][:, ::-1]; return K.soup(T, M_, K.M[mat])
def pushbar(bd):
    """the bumper guard of a patrol car: two flat uprights with rubber pads, three cross bars, a hoop round each lamp"""
    z = float(bd['P'][np.abs(bd['P'][..., 0]).max(1) < .5][..., 2].max()) + .075; L = []
    for s in (1, -1): L += [tbox(s * .30 - .006, s * .30 + .006, .40, 1.00, z - .055, z + .035, 'plastic'), tbox(s * .30 - .020, s * .30 + .020, .47, .95, z + .035, z + .055, 'rubber'), tbox(s * .30 - .03, s * .30 + .03, .40, .46, z - .20, z - .04, 'dark')]
    for y in (.52, .74, .95): L.append(rod((-.30, y, z - .01), (.30, y, z - .01), .019, 'plastic'))
    for s in (1, -1):
        pt = [(.30, .93, z - .01), (.52, .93, z - .045), (.70, .90, z - .15), (.76, .84, z - .20), (.76, .66, z - .20), (.70, .59, z - .15), (.52, .56, z - .045), (.30, .56, z - .01)]
        for a, b in zip(pt, pt[1:]): L.append(rod((a[0] * s, *a[1:]), (b[0] * s, *b[1:]), .016, 'plastic'))
    L += [tbox(s * .155 - .06, s * .155 + .06, .765, .800, z - .005, z + .018, 'sirenR' if s > 0 else 'sirenB') for s in (1, -1)]; print('  push bar z %.3f' % z); return K.join([bd] + L)
def rooftop(bd, z): """height of the roof on the middle line (many roofs are a pane of glass)"""; y = 3 - float(Cast(bd, ('paint', 'glass', 'gloss'))([(0, 3, z)], (0, -1, 0))[0]); print('  roof y %.3f' % y); return y
def roundlamps(bd, L, end):
    """round lamps on a flat nose or tail (end = 1 or -1): L = [(x, y, radius, material)]. In front a chrome ring, a deep bowl and its bulb; behind a black ring and a domed lens"""
    c = Cast(bd); P_ = bd['P'][bd['mat'] == K.M['paint']].reshape(-1, 3); P_ = P_[np.abs(P_[:, 2] - (P_[:, 2] * end).max() * end) < .5]; mx = float(P_[:, 0].max() + P_[:, 0].min()) / 2; print('  middle %.3f' % mx); out = [bd]; Rz = np.array([[0, 0, -1], [0, 1, 0], [1, 0, 0]], float) if end > 0 else np.array([[0, 0, 1], [0, 1, 0], [-1, 0, 0]], float)
    for x, y, r, m in L:
        for s in (1, -1):
            z = max(9 - float(c([(mx + s * x + dx * r * .7, y + dy * r * .7, 9. * end)], (0, 0, -end))[0]) for dx, dy in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1))); q = [TY.flip(TY.tube(r, r * 1.16, .030, .012, 28, 'chrome' if end > 0 else 'rubber')), TY.tube(r * 1.16, r * 1.18, .012, -.02, 28, 'chrome' if end > 0 else 'rubber')]
            q += [TY.flip(TY.tube(r * .28, r, .004, .028, 28, m)), TY.flip(TY.tube(0, r * .28, .016, .012, 16, 'satin')), TY.flip(TY.tube(0, r, .036, .030, 28, 'clear'))] if end > 0 else [TY.flip(TY.tube(0, r * .6, .030, .025, 24, m)), TY.flip(TY.tube(r * .6, r, .025, .012, 24, m))]
            out.append(K.moved(K.join(q), Rz, (mx + s * x, y, z * end))); print('  lamp', m, 'z %.3f' % (z * end))
    return K.join(out)
def taxisign(bd):
    """a lit box, narrower at the top, on a black foot. The shader finds its lettering by `sign` in meta"""
    z = -.05; y = rooftop(bd, z); s = tbox(-.21, .21, 0, .15, -.075, .075, 'decal'); P = s['P'].copy(); t = P[..., 1:2] / .15; P[..., 2:3] *= 1 - .55 * t; P[..., 0:1] *= 1 - .10 * t; n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); n *= np.sign((n * s['N'].mean(1)).sum(1, keepdims=True)); s = dict(s, P=P + np.array([0, y + .035, z], np.float32), N=np.repeat(n[:, None], 3, 1).astype(np.float32)); F['taxi']['roofy'] = y + .035
    return K.join([bd, tbox(-.235, .235, y - .025, y + .037, z - .09, z + .09, 'gloss'), s])
def tbox(x0, x1, y0, y1, z0, z1, mat): s = K.boxes([(x0, x1, y0, y1, z0, z1)], mat); return s
def boxbody(z0, z1, hw, y0, y1):
    L = [tbox(-hw, hw, y0, y1, z0, z1, 'paint2'), tbox(-hw - .012, hw + .012, y1 - .09, y1 + .012, z0 - .012, z1 + .012, 'satin'), tbox(-hw - .012, hw + .012, y0 - .02, y0 + .07, z0 - .012, z1 + .012, 'satin'), tbox(-.5, -.38, .5, y0, z0, z1 + 1, 'dark'), tbox(.38, .5, .5, y0, z0, z1 + 1, 'dark'), tbox(-hw, hw, .48, .6, z0 - .12, z0 - .02, 'dark')]
    for s in (-1, 1):
        L += [tbox(s * hw - .02, s * hw + .02, y0, y1, z0 - .02, z0 + .05, 'satin'), tbox(s * hw - .02, s * hw + .02, y0, y1, z1 - .05, z1 + .02, 'satin'), tbox(s * .92 - .07, s * .92 + .07, y0 - .16, y0 - .05, z0 - .14, z0 - .1, 'tail')]
        for q in np.arange(z0 + .6, z1 - .2, .61): L.append(tbox(s * hw - .006, s * hw + .006, y0 + .07, y1 - .09, q - .012, q + .012, 'paint2'))
        for q in (z0 + .1, (z0 + z1) / 2, z1 - .1): L.append(tbox(s * hw - .02, s * hw + .02, y0 + .09, y0 + .13, q - .05, q + .05, 'amber' if q > z0 + .2 else 'redglass'))
    for q in np.arange(y0 + .35, y1 - .2, .34): L.append(tbox(-hw + .08, hw - .08, q, q + .012, z0 - .016, z0, 'satin'))
    for x in (-.45, 0, .45): L.append(tbox(x - .05, x + .05, y1 - .06, y1 - .02, z0 - .03, z0, 'redglass'))
    return K.join(L)
def lightbar(y, z):
    """a flat bar of light modules between a black foot and a black lid, ends cut back, on two feet"""
    L = [tbox(-.50, -.44, y - .1, y - .012, z - .06, z + .06, 'dark'), tbox(.44, .50, y - .1, y - .012, z - .06, z + .06, 'dark')]
    def slab(x0, x1, y0, y1, d0, d1, mat): # d = half depth at each end
        s = K.boxes([(0, 1, y0, y1, -1, 1)], mat); P = s['P'].copy(); t = P[..., 0].copy(); P[..., 0] = x0 + (x1 - x0) * t; P[..., 2] = z + P[..., 2] * (d0 + (d1 - d0) * t); n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); n *= np.sign((n * s['N'].mean(1)).sum(1, keepdims=True)); return dict(s, P=P.astype(np.float32), N=np.repeat(n[:, None], 3, 1).astype(np.float32))
    for y0, y1, g in ((y - .014, y + .008, 1.0), (y + .052, y + .060, .97)):
        L += [slab(-.47, .47, y0, y1, .135 * g, .135 * g, 'gloss'), slab(.47, .60, y0, y1, .135 * g, .07 * g, 'gloss'), slab(-.60, -.47, y0, y1, .07 * g, .135 * g, 'gloss')]
    for i in range(8): x = -.468 + i * .1175; L.append(slab(x, x + .1115, y + .008, y + .052, .128, .128, 'sirenB' if i > 3 else 'sirenR')) if i not in (3, 4) else L.append(slab(x, x + .1115, y + .008, y + .052, .128, .128, 'reflector'))
    L += [slab(.475, .592, y + .008, y + .052, .126, .066, 'sirenB'), slab(-.592, -.475, y + .008, y + .052, .066, .126, 'sirenR')]
    return K.join(L)
SKIN = [K.M['paint'], K.M['paint2']]
NOW = ['']; SHEET = dict(police=21000, bigsuv=26000, suv=22000, pickup=32000, cuv3=26000, compact=26000, cuv=21000)
def assemble(bd, wheels, dims, two, tris, seg, F_, hi, e0=(.002, .0008), drop=()):
    """painted sheet by itself: there every degree of a normal shows in the mirror of the lacquer, so it keeps far more of its triangles than the rest"""
    pt = np.isin(bd['mat'], SKIN + [K.M['chrome']] * (NOW[0] == 'pickup')) # (its bumpers are large and mirror)
    if tris[0] > 10 ** 8 or tris[0] < 1000 or not pt.any(): return assemble_(bd, wheels, dims, two, tris, seg, F_, hi, e0, drop)
    near = tris[0] > 10000; n = SHEET.get(NOW[0], 17000) if near else 2700; k, e = K.budget(K.unite(K.take(bd, pt)), n, 0, .0004, hi=.02 if near else .012, f=lambda s, m: K.simplify(s, m, 1.6 if near else 2.2)); print('   paint', len(k['P']), 'of', int(pt.sum()), 'error %.2f mm' % (e * 1000))
    lamp = np.isin(bd['mat'], [K.M['tail'], K.M['redglass']]) if near else np.zeros(len(pt), bool); lamp &= int(lamp.sum()) < 1500 # (a lamp of few faces stays as it is: simplifying takes bites out of its edge)
    a, er = assemble_(K.take(bd, ~pt & ~lamp), wheels, dims, two, (15000 - int(lamp.sum()), tris[1]) if near else (1800, tris[1]), seg, F_, hi, e0, drop); return K.join([k, a, K.take(bd, lamp)]), er
def assemble_(bd, wheels, dims, two, tris, seg, F_, hi, e0=(.002, .0008), drop=()):
    b, e = K.budget(bd, tris[0], 0, e0[0], hi=hi[0], f=F_, drop=drop)
    if F_ is K.simplify and len(b['P']) > tris[0] * 1.5 and hi[0] > 0: b, e = K.budget(bd, int(tris[0] * 1.15), 0, .0008, hi=.006, f=K.coarse, drop=drop) # normals and colour seams hold it back
    for z in (.11, .16, .24, .34):
        if tris[0] == 1800 and len(b['P']) > 2600: b, e = K.budget(K.crumbs(bd, z), tris[0], 0, e0[0], hi=hi[0], f=F_, drop=drop)
    if tris[0] == 1800 and len(b['P']) > 3600: b = K.budget(b, 3000, 0, .03, hi=.05, f=K.coarse, shell=True)[0]
    out = [b]; errs = [e]
    for ax, (spin, r, rin, w) in enumerate(wheels):
        if tris[1] < 100: # from afar: a plain disc in the colour of the rim
            A = np.linalg.norm(np.cross(spin['P'][:, 1] - spin['P'][:, 0], spin['P'][:, 2] - spin['P'][:, 0]), axis=1); L = ('rim', 'rim2', 'chrome', 'satin', 'dark', 'gloss'); m = max(L, key=lambda q: A[spin['mat'] == K.M[q]].sum()); s, e = TY.tube(0, rin, .3 * w, .3 * w, 8, m), .03
        else: s, e = K.budget(spin, tris[1], 0, e0[1], hi=hi[1], f=F_)
        if tris[1] > 100 and hi[1] > 0 and len(s['P']) > tris[1] * 1.6: # many small loose bits (nuts, plates): out with them, then coarser
            q = K.crumbs(spin, .02 if tris[1] > 1000 else .05); s, e = K.budget(q, int(tris[1] * 1.5), 0, .002, hi=.009 if tris[1] > 1000 else .03, f=K.coarse, shell=tris[1] < 1000)
        errs.append(e); print('   wheel', len(s['P']), end=' '); s = K.join([s, TY.tyre(r, rin, w, seg, False), TY.tube(rin + .003, rin + .003, -w * .42, w * .40, seg, 'dark')]); s = dict(s)
        for sg in ((1, -1) if not two else (1,)): q = K.moved(s, np.diag([sg, 1, sg]), (dims[ax][0][0] * sg, *dims[ax][0][1:])); out.append(dict(q, part=np.full(len(q['P']), 1 + 2 * ax + (0 if sg > 0 else 1), np.uint8)))
    return K.join(out), errs
def underroof(bd, y0):
    """a van's roof is pressed in ribs with slits between the sheets: from above one looked through them into the black inside. A painted sheet 1.5 cm below closes them"""
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    s = rs.EmbreeScene(); TriangleMesh(s, bd['P'][bd['mat'] == K.M['paint']].astype(np.float32)); v = bd['P'].reshape(-1, 3); v = v[v[:, 1] > y0]; X = np.linspace(-.78, .78, 9); Z = np.linspace(v[:, 2].min() + .1, v[:, 2].max() - .1, 13); x, z = np.meshgrid(X, Z); O = np.stack([x.ravel(), np.full(x.size, 5.), z.ravel()], 1).astype(np.float32); h = 5 - s.run(O, np.tile(np.array([[0, -1, 0]], np.float32), (len(O), 1)), query='DISTANCE').reshape(x.shape)
    from scipy import ndimage as nd; h = nd.minimum_filter(h, 3) - .015; G = np.stack([x, h, z], 2); q = lambda i, j: G[i, j]; T = []
    for i in range(12):
        for j in range(8):
            if h[i:i + 2, j:j + 2].min() > y0: T += [[q(i, j), q(i + 1, j), q(i + 1, j + 1)], [q(i, j), q(i + 1, j + 1), q(i, j + 1)]]
    T = np.array(T); print('  sheet under the roof', len(T)); return K.soup(T, np.broadcast_to(np.array([0, 1, 0], np.float32), T.shape).copy(), K.M['paint'])
class Open:
    """the shade of a car, but nothing ever stands over its roof: in the grooves between the ribs the coarse levels drew it as black streaks"""
    def __init__(s, sh, y0): s.sh, s.y0 = sh, y0
    def at(s, P, N, *a, **k): o = s.sh.at(P, N, *a, **k); return np.where((N[:, 1] > .3) & (P[:, 1] > s.y0), np.maximum(o, .97), o)
    def __getattr__(s, n): return getattr(s.sh, n)
def lifted(bd, z0, by):
    """far levels: black trim that lies flat on painted sheet stands a little off it, or simplifying lets the paint bite through"""
    k = np.isin(bd['mat'], [K.M[m] for m in ('plastic', 'gloss', 'rubber')]) & (bd['N'].mean(1)[:, 2] < -.8) & (bd['P'][..., 2].max(1) < z0); P = bd['P'].copy(); P[k, :, 2] -= by; q = bd['mat'] == K.M['plate']; P[q, :, 2] -= by * 1.5; return dict(bd, P=P)
def run(id):
    NOW[0] = id
    C, bd, wheels, dims = build(id); two = C.get('two'); full, _ = assemble(bd, wheels, dims, two, (10 ** 9, 10 ** 9), 24, K.simplify, (0, 0)); sh0 = K.Shade(full['P'], True, full['mat'], 32); keep = sh0.seen(bd, ('plate', 'glass')); print('  hidden', int((~keep).sum()), 'of', len(keep)); bd = K.crumbs(K.take(bd, keep), C.get('crumb', 0)); sh = K.Shade(full['P'], True, full['mat']); sh = Open(sh, C['roof']) if C.get('roof') else sh; under = [underroof(bd, C['roof'])] if C.get('roof') else []; far_ = lifted(bd, *C['lift']) if C.get('lift') else bd; v = full['P'].reshape(-1, 3); sc = float(np.ceil(np.abs(v).max() * 10) / 10 + .1); G2 = [set(range(len(K.MATS))) - K.GLASS, K.GLASS]; out = {}
    big = id in ('bus',); lv = [((24000 if not big else 17000, 2600), 56, K.simplify if len(bd['P']) < 60000 or C.get('smooth') else K.simplify, (.005, .003)), ((3400, 160), 14, K.coarse, (.03, .02))]
    out1 = K.Shade(full['P'], True, None, 24).seen(bd, ('leather', 'cloth', 'plate', 'glass')) # what is only seen through the windows goes from the second level on, but for the seats
    for i, (tr, seg, f, hi) in enumerate(lv):
        a, e = assemble(bd if i == 0 else K.crumbs(K.alike(K.take(far_, out1)), .07), wheels, dims, two, tr, seg, f, hi); a = K.join([a] + under + ([eggcrate(*C['eggs'])[0 if i == 0 else 1]] if C.get('eggs') else [])); out[f'l{i}'] = K.pack(join_ao(K.soft(K.straight(a), sh), sh), sc, None, .9, G2); print('  level', i, len(a['P']), 'mm', [round(x * 1000, 1) for x in e])
    a, e = assemble(K.crumbs(K.alike(K.take(far_, out1)), .16), [(K.crumbs(K.alike(w[0]), .05), *w[1:]) for w in wheels], dims, two, (900, 24), 8, K.coarse, (.07, .05)); a['mat'] = np.where(np.isin(a['mat'], [K.M['glass']]), K.M['glass'], a['mat']); 
    if C.get('eggs'): a = K.join([a, tbox(*[q * s for q, s in ((C['eggs'][0], -1), (C['eggs'][0], 1))], *C['eggs'][1:4], C['eggs'][3] + .03, 'dark')])
    if len(a['P']) > 1700: a = K.budget(a, 1300, 0, .03, hi=.12, f=K.coarse, shell=True)[0]
    out['l2'] = K.pack(K.soft(K.straight(a), sh), sc, None, .9, [set(range(len(K.MATS)))]); t = K.budget(K.crumbs(a, .3), 330, 0, .05, hi=.2, f=K.coarse, shell=True)[0]; out['l3'] = K.pack(K.soft(K.straight(t), sh), sc, None, .9, [set(range(len(K.MATS)))]); print('  level 2', len(a['P']), 'level 3', len(t['P'])); b = v; pt = bd['mat'] == K.M['paint']; wd = float(np.ptp(bd['P'][pt].reshape(-1, 3)[:, 0])) if pt.any() else float(np.ptp(b[:, 0]))
    spots = lambda m: H.lampspots(bd, m) if (bd['mat'] == K.M[m]).any() else []
    meta = dict(id=id, scale=sc, L=float(np.ptp(b[:, 2])), W=wd, H=float(b[:, 1].max()), ahead=float((b[:, 2].max() + b[:, 2].min()) / 2), wheels=[d[0] for d in dims], R=[d[1] for d in dims], tw=[d[2] for d in dims], two=bool(two), open=bool(C.get('open')), white=bool(C.get('white')), lamps=dict(head=spots('low'), tail=spots('tail')), rider=C.get('rider')); K.save(f'{K.OUT}/f_{id}.binz', out, meta); far_shade.run(f'{K.OUT}/f_{id}.binz'); json.dump(meta, open(f'{K.SRC}/f_{id}.json', 'w')); return meta
def join_ao(a, sh): # own tyres and tubes have no shade yet
    w = a['part'] > 0; q = K.take(a, w); q = K.shaded(q, sh, .3); return K.join([K.take(a, ~w), q])
if __name__ == '__main__':
    import shot; look = '--look' in sys.argv; ims = []
    for id in [a for a in sys.argv[1:] if a[0] != '-']:
        try:
            if look:
                C, bd, wheels, dims = build(id); s, _ = assemble(bd, wheels, dims, C.get('two'), (10 ** 9, 10 ** 9), 32, K.simplify, (0, 0)); s = K.take(s, ~np.isin(s['mat'], [K.M['glass'], K.M['clear']])); k = max(1, np.ptp(s['P'][..., 2]) / 4.9) if not C.get('two') else .45; V = [((2.9 * k, 1.4 * k, 4.6 * k), (0, .6 * k, .2), 36), ((2.9 * k, 1.4 * k, -4.6 * k), (0, .6 * k, -.2), 36), ((6.5 * k, .9 * k, 0), (0, .6 * k, 0), 44)]; ims.append(np.concatenate([shot.cast(s['P'], s['N'], LOOK[s['mat']], v, 660, 420) for v in V], 1)); print({K.MATS[m]: int(n) for m, n in zip(*np.unique(s['mat'], return_counts=True))})
            else: run(id)
        except Exception: import traceback; print('FAILED', id); traceback.print_exc()
    if look and ims: from PIL import Image; Image.fromarray(np.concatenate(ims, 0)).save(os.environ.get('LOOK', '/tmp/fleet.jpg'), quality=88)
