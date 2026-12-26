"""Everything else on the road: source GLBs -> public/biscayne/cars/f_<type>.binz, three levels in one mesh each (wheels numbered 1..4 in `part`, so one draw call per level).
   python fleet.py sedan taxi ... [--look]"""
import sys, os, re, json, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit as K, glb, tyre as TY, hero as H
G = H.G; B = H.B; GLOSS, PLA = 'gloss', 'plastic'; TAN, RED, CREAM = G(.42, .33, .24, .6), G(.36, .06, .05, .55), G(.62, .58, .5, .6)
hue = lambda c: (c.max(1) - c.min(1)) / np.maximum(c.max(1), .02)
yellow = lambda c: (c[:, 0] > .45) & (c[:, 1] > .35) & (c[:, 2] < .25); red = lambda c: (c[:, 0] > .3) & (c[:, 1] < .22) & (c[:, 2] < .25); orange = lambda c: (c[:, 0] > .6) & (c[:, 1] > .25) & (c[:, 1] < .72) & (c[:, 2] < .35); blue = lambda c: (c[:, 2] > c[:, 0] * 1.5) & (c[:, 2] > .2); dark = lambda c: c.max(1) < .16; pale = lambda c: c.min(1) > .55
class Pick: # by the colour the picture has there: first rule that fits; else colour itself
    def __init__(s, *rules, rough=.5, metal=0): s.r, s.rough, s.metal = rules, rough, metal
OWN = lambda ro=.5, me=0: Pick(rough=ro, metal=me)
front, rear = (lambda c: c[:, 2] > 0), (lambda c: c[:, 2] < 0)
F = dict(
    sedan=dict(src='55aa8011', yaw=0, L=4.93, tyre='malibutyre', mats={'malibupaint': 'paint', 'malibu_blackmetal': GLOSS, 'malibuchrome': 'chrome', 'malibuglass': 'glass', 'malibuleather': 'leather', 'malibuorange': 'amber', 'malibured': 'redglass', 'malibu_rim': 'satin', 'material': 'low', 'tled': 'tail', 'white': 'satin'}, rules=[('malibuchrome', B(y=(.72, .95), z=(-2.6, -1.9), ax=(0, .75)), 'drop'), ('malibuchrome', B(y=(.5, .8), ax=(.8, 1.1), z=(-1.4, 1.4)), 'paint'), ('malibuchrome|white', B(y=(.95, 1.5), z=(-1.6, 1.2)), GLOSS)], rim='satin', plate=(.80, -2.44, 14), badges=[((.75, 1.2), .55, .95, .35, 1.45, 1)]),
    saloon=dict(src='119c5e10', yaw=180, L=4.9, tyre='mat_tires', mats={'mat_body': 'paint', 'mat_salon': 'plastic', 'mat_wheels': 'rim', 'mat_plastic': PLA, 'mat_chrome': 'chrome', 'mat_leather': 'leather', 'mat_rubber': 'rubber', 'mat_bottom': 'under', 'mat_inside_panel': 'plastic', 'mat_inside_gauges': 'plastic', 'mat_lights': 'reflector', 'mat_lights_glass': 'clear', 'mat_lights_glass2': 'redglass', 'mat_brakes': 'disc', 'mat_glass': 'glass'}, rules=[('mat_lights/|mat_lights$', rear, 'tail'), ('mat_lights/|mat_lights$', B(z=(1.6, 2.6), y=(.55, .9)), 'low'), ('mat_chrome', B(ax=(0, .16), z=(-2.6, -2.2), y=(.7, 1.1)), 'drop'), ('mat_chrome', B(ax=(0, .147), y=(.5, .76), z=(2.0, 2.6)), 'drop'), ('mat_lights_glass$', rear, 'redglass')], plate=(.80, -2.385, 8), badges=[(.2, .50, .755, 2.04, 2.6, 0)], extra=[(-.19, .19, .583, .603, 2.205, 2.24, 'chrome'), (-.19, .19, .66, .68, 2.175, 2.21, 'chrome'), (-.2, .2, .5, .75, 2.08, 2.1, 'dark')]),
    compact=dict(src='4e261bd2', yaw=90, L=4.62, tyre='wire_028089177_1$', mats={'wire_008008136_3': 'paint', 'wire_008008136_2': 'chrome', 'wire_028089177_1': 'rubber', 'wire_028089177_14': 'redglass', 'wire_006134006_10': 'glass', 'wire_143224087_2': PLA, 'wire_087224198_18': GLOSS, 'sentra_wheel_test_default_17': 'rim'}, rules=[('mmGroup(156|71|72)_', None, 'drop'), ('mmGroup(162|164)_', None, 'reflector'), ('mmGroup(162|164)_', B(ax=(.5, .68), y=(.62, .80), z=(1.7, 2.1)), 'low'), ('mmGroup(110|173)_', None, 'clear'), ('mmGroup(82|83|84)_|taillight_(8|010)_', None, 'tail'), ('mmGroup89_', None, 'under'), ('mmGroup(108|103|109)_', None, 'cloth'), ('mmGroup107_', None, G(.42, .41, .39, .9)), ('mmGroup(150|151|152|153)_', None, GLOSS), ('mmGroup(105|73)_|06[78]_wire_028|/6_wire|^6_wire', None, 'under'), ('mmGroup75_', None, 'satin'), ('wire_008008136_3', B(y=(0, .235), z=(-1.05, 1.05)), GLOSS)], plate=(.71, -2.22, 8)),
    coupe=dict(src='2b509d1b', yaw=0, L=4.49, tyre='TireMaterial', mats={'Car_Paint': 'paint', 'Car_Paint_2': GLOSS, 'Glossy_Plastic': GLOSS, 'Plastic': PLA, 'material': 'rim', 'Brake_Caliper': 'caliper', 'Brake_Disc': 'disc', 'Reflectors': 'reflector', 'Mesh': 'grille', 'Exhaust': 'chrome', 'Exhaust_Housing': GLOSS, 'Chrome': 'satin', 'Interior': 'leather', 'Tail_Lights_Red_Cover': 'tail', 'Tail_Lights_Red_Cover_2': 'tail', 'Tail_Lights_White_Cover': 'reverse', 'Blinker_Glass_Cover': 'clear', 'Wipers': PLA, 'Rubber': 'rubber', 'Windows': 'glass', 'Side_Reflectors_Cover': 'amber', 'WindowBorder': GLOSS, 'Main_Headlight_Lens': 'low', 'Lug_Nuts': 'dark', 'Headlight_Cover': 'clear', 'Undercarriage': 'under', 'Daylight_Cover': 'drl', 'CorvetteWingEmblem': 'drop', 'Spoiler_Light_Cover': 'brake', 'Side_Mirrors': 'mirror', 'Shadow': 'drop', 'License_Plate': 'drop', 'LicensePlate_Frame': GLOSS}, rules=[('/.*Chrome|Chrome$', B(z=(-2.4, -1.9), y=(.6, 1.0)), 'drop')], plate=(.60, -2.245, 0)),
    convertible=dict(src='2c60afeb', yaw=0, L=5.3, tyre='material_10$', mats={'material_0': 'paint', 'material_1': 'chrome', 'material_10': 'under', 'material_2': 'glass', 'material_3': RED, 'material_7': 'chrome', 'material_6': 'plastic', 'material_9': CREAM, 'material_5': GLOSS, 'material_8': 'chrome', 'material_11': 'satin', 'material_4': 'low'}, rules=[('material_2$', B(z=(1.9, 2.7)), 'low'), ('material_7$', B(z=(-2.7, -2.0)), 'tail')], rim='chrome', white=1, fill=[(-.3, .3, .7, 1.2, 1.4, 2.8)], badges=[(.3, .72, 1.1, -2.7, -1.7, 1), (.3, .84, 1.15, 1.5, 2.7, 1)], plate=(.52, -2.62, 0), open=1),
    suv=dict(src='e7734372', badges=[((.25, .85), .78, 1.08, -2.8, -2.1, 1)], smooth=34, yaw=0, L=4.93, tyre='^tire$|/tire$', mats={'tanzanite_blue_ii_metallic': 'paint', 'black_metallic': GLOSS, 'black_rim': 'rim', 'silver_rim': 'satin', 'black_mat': PLA, 'black_shadow': 'under', 'blue_emblem': 'drop', 'white_emblem': 'drop', 'Alizarim_Crimson': 'drop', 'Light_Sky_Blue': 'drop', 'Yale_Blue': 'drop', 'brake_caliper': 'caliper', 'brake_disk': 'disc', 'brake_light': 'brake', 'brake_light_tail': 'brake', 'brake_pad': 'dark', 'exhaust': 'satin', 'headlight_blue': 'low', 'headlight_glass': 'clear', 'headlight_inside': 'reflector', 'led_brake_lamp': 'tail', 'led_diode': 'low', 'led_indicator': 'amber', 'led_stripe_left': 'drl', 'led_tail_light': 'tail', 'lens': 'low', 'mirror': 'mirror', 'silver': 'satin', 'tail_lights': 'tail', 'tail_lights_red': 'redglass', 'window': 'glass'}, rules=[], plate=(.93, -2.42, 10)),
    crossover=dict(src='65917c52', yaw=0, L=5.05, tyre='wheel_rubber', mats={'varnish': 'paint', 'black_plastic': PLA, 'metal': 'satin', 'chrome': 'chrome', 'sits_leather': 'leather', 'glass': 'glass', 'metal_dark': 'dark', 'interior': 'plastic', 'brakelights_red': 'tail', 'panel': 'plastic', 'front_lamps': 'low', 'brakes': 'caliper', 'blinker_lamps': 'amber', 'mirror_left': 'mirror', 'mirror_right': 'mirror', 'back_blinkers': 'amber', 'rearlights_white': 'reverse'}, rules=[('chrome', B(ax=(0, .33), z=(-2.7, -2.2), y=(.8, 1.2)), 'drop'), ('chrome', B(ax=(0, .33), z=(2.2, 2.7), y=(.55, .95)), 'drop'), ('/.*_metal_|metal$', B(ax=(0, .5), z=(1.5, 2.7), y=(.3, 1.)), GLOSS), ('glass', B(z=(1.6, 2.7)), 'clear'), ('glass', B(z=(-2.7, -1.9), y=(.7, 1.05)), 'redglass')], plate=(.86, -2.49, 10), badges=[(.19, .77, .93, 2.3, 2.6, 1)]),
    bigsuv=dict(src='d0820434', yaw=270, L=4.86, tyre='Tires', guest=('4e261bd2', r'mmGroup(108|103|102|101|100|98)_', (.97, 1.0, 1.02), (0, .34, -.1)), mats={'01_-_Default': 'under', '02_-_Default': PLA, 'Bamper': GLOSS, 'Break_Disk': 'disc', 'Breaks': 'caliper', 'Disks': 'rim', 'Doors': 'paint', 'Grid': GLOSS, 'Land_Rover': 'drop', 'Light_Base': 'reflector', 'Light_Glass': 'glass', 'Main': 'paint', 'Number': 'drop', 'Plastic': GLOSS, 'Radiator_Dark': GLOSS, 'Radiator_Light': 'dark', 'Range_Rover': 'drop', 'Tent': 'paint', 'Tires': 'rubber', 'Trash': 'under', 'Tube': 'satin', 'Vent': GLOSS, 'Windows': 'glass', 'material': GLOSS}, rules=[('Light_Base', rear, 'tail'), ('Light_Glass', rear, 'redglass'), ('Light_Base', B(z=(1.2, 2.6), ax=(.5, .8)), 'low')], plate=(.97, -2.455, 6), extra=[(-.78, .78, .34, .40, -1.9, 1.15, 'under'), (-.75, .75, .4, 1.22, -1.98, -1.92, 'under')]),
    offroad=dict(src='531f1205', yaw=0, L=4.2, inc='.', only=B(ax=(0, 1.6)), tyre='aiStandardSurface4$', mats={'aiCarPaint1': 'paint', 'jeep_wrangler_aiStandardSurface4': 'rubber', 'blinn12': 'dark', 'aiStandardSurface5': 'satin', 'blinn5': PLA, 'aiStandardSurface11': GLOSS, 'blinn3': PLA, 'blinn18': 'drop', 'jeep_wrangler_aiStandardSurface3': 'satin', 'aiStandardSurface13': 'tail', 'blinn17': 'satin', 'blinn15': PLA, 'aiStandardSurface6': 'low', 'aiStandardSurface10': 'amber', 'aiStandardSurface12': GLOSS, 'blinn16': 'satin', 'aiStandardSurface9': 'tail', 'numberplate': 'drop', 'jeep_wrangler_aiStandardSurface2': 'mirror', 'phong1': 'glass'}, rules=[('blinn5$', B(y=(1.15, 2.0)), 'paint2')], plate=(.72, -2.02, 0), pside=.55),
    pickup=dict(src='fffd6f07', smooth=30, yaw=270, L=5.45, tyre='Material.006$', mats={'Material.003': 'paint', 'Material.001': GLOSS, 'Material.002': 'satin', 'Material.004': PLA, 'Material.005': GLOSS, 'Material.006': 'rubber', 'Material.007': 'rim', 'Material.008': 'under', 'Material.009': PLA, 'Material.010': 'dark', 'Material.011': GLOSS, 'Material.012': 'low', 'Material.013': 'glass', 'Material.014': 'grille', 'Material.015': 'drl', 'Fake_Glass': 'glass', 'Glow_Glass': 'clear', 'ayna': 'glass', 'cyra': 'satin'}, rules=[('Glow_Glass|Material.013', B(z=(-3, -2.0)), 'tail'), ('Glow_Glass|Material.013', B(z=(1.7, 3)), 'low')], plate=(.62, -2.70, 0)),
    minivan=dict(src='20f9af9b', yaw='auto', L=5.1, inc='minivan body|Wheel_D', mats={'Body_2': Pick((lambda c: c[:, 0] > c[:, 1] * 1.8, 'paint'), (pale, 'satin'), (lambda c: c.max(1) < 9, PLA), rough=.4), 'Wheel_1': Pick((dark, 'drop'), rough=.3, metal=1), 'Glass_2': 'glass', 'Optics_2': Pick((red, 'tail'), (orange, 'amber'), (pale, 'low'), rough=.2)}, tyre='Wheel_1$', wheel='Wheel_D', rules=[('Optics_2', rear, 'tail'), ('Optics_2', front, 'low'), ('Body_2', B(ax=(.78, 1.2), y=(.28, 1.08), z=(-2.0, 1.45)), 'paint')], plate=(.95, -2.5, 5), swap=[(.80, 1.1, .52, .74, -1.6, 1.2, PLA)]),
    taxi=dict(src='2429a825', fill=[(-.95, .95, .7, 1.1, 1.0, 2.5)], yaw=0, L=5.39, tyre='wheels_and_parts', mats={'main_frame': Pick((yellow, 'paint'), (dark, PLA), rough=.4), 'glass': Pick((red, 'tail'), (orange, 'amber'), (pale, 'reflector'), rough=.15), 'glass_window': 'glass', 'interior2': PLA, 'interior_bottom': 'cloth', 'plate': 'drop', 'wheels_and_parts': 'dark', 'taxi_sign': 'decal'}, rules=[('main_frame', B(ax=(.72, 1.2), y=(.38, .95), z=(-2.0, 1.0)), 'paint'), ('main_frame', B(ax=(.70, 1.2), y=(.70, 1.12), z=(-2.62, -1.95)), 'paint'), ('main_frame', B(ax=(0, .56), y=(.70, .98), z=(-3, -2.42)), GLOSS), ('/glass|glass$', B(z=(2.0, 2.8), y=(.55, .8), ax=(.45, .82)), 'low')], rim='satin', plate=(.78, -2.62, 8), badges=[(.07, .69, .78, 2.3, 2.45, 1), (.09, .8, 1.1, -3, -2.2, 1)]),
    van=dict(src='8a651ad1', yaw=0, L=5.41, tyre='wheel_rubber', mats={'varnish': 'paint', 'black_plastic': PLA, 'metal': 'satin', 'chrome': 'chrome', 'sits_leather': 'cloth', 'glass': 'glass', 'metal_dark': 'dark', 'interior': 'cloth', 'brakelights_red': 'tail', 'panel': PLA, 'front_lamps': 'low', 'brakes': 'caliper', 'blinker_lamps': 'amber', 'mirror_left': 'mirror', 'mirror_right': 'mirror', 'back_blinkers': 'amber', 'rearlights_white': 'reverse'}, rules=[('interior_varnish', None, PLA), ('frontlights_glass', None, 'clear'), ('backlights_glass', None, 'redglass'), ('frontlights_chrome', None, 'reflector'), ('exterior_chrome', B(ax=(0, .25), z=(2.0, 3.0)), 'drop'), ('exterior_chrome', B(z=(-3.2, -2.2)), 'drop'), ('exterior_metal', B(z=(2.0, 3)), PLA)], rim='satin', plate=(.80, -2.66, 0), roof=2.2, lift=(-2.2, .012)),
    stepvan=dict(src='badbf04a', yaw='auto', L=6.9, inc='', first=1, tyre='Tyre', mats={'Paint2': Pick((lambda c: (c[:, 0] > .55) & (c[:, 1] > .3) & (c[:, 2] < .2), 'amber'), (lambda c: (c[:, 0] > c[:, 1] * 1.6) & (c[:, 0] > .33), 'paint'), (red, 'tail'), (dark, PLA), (lambda c: (c.max(1) < .72) & (c.min(1) > .3), GLOSS), rough=.35), 'Tyre': 'dark'}, rules=[("Paint2", B(z=(2.6, 3.6), y=(.62, .98), ax=(.55, 1.2)), 'low')], plate=(.75, -3.4, 0)),
    bus=dict(src='14fe03d7', yaw=270, L=12.1, tyre='material$|material_4$|rezina', mats={'standard': 'paint', 'standard21': 'paint2', 'standard2': 'paint2', 'black': GLOSS, 'chrome': 'chrome', 'glass': 'glass', 'light': 'low', 'material': 'rubber', 'material_4': 'satin', 'material_7': 'mirror', 'metall': PLA, 'rezina': 'rubber', 'seat': G(.05, .12, .30, .8), 'standard1': GLOSS, 'standard11': 'reverse', 'standard111': 'tail', 'standard1111': 'tail', 'standard11111': 'low', 'wood': PLA, '1616862037160': 'drop'}, rules=[], rim='dark', plate=(.62, -6.0, 0)),
    classic50=dict(src='0d997050', yaw=180, L=5.48, tyre='/material|^material$', mats={'body': 'paint', 'bodyx': 'paint2', 'chrome': 'chrome', 'material': 'under', 'inter': CREAM, 'refract': 'low', 'glass_r': 'tail', 'white': CREAM, 'black': GLOSS, 'glass': 'glass', 'material_10': 'chrome', 'silver': 'satin', 'blue': 'drop', 'dash': GLOSS}, rules=[('chrome', B(ax=(0, .62), z=(-2.8, -2.0), y=(.75, .95)), 'drop'), ('chrome', B(ax=(0, .5), z=(2.1, 2.8), y=(.82, .95)), 'drop')], rim='chrome', white=1, fill=[(-.8, .8, .82, 1.15, .7, 2.7)], plate=(.55, -2.70, 0)),
    classic59=dict(src='8e212317', fill=[(-.35, .35, .8, 1.1, 1.3, 2.6)], yaw=0, L=5.72, tyre=r'tire\.', wheel=r'(tire|hub|disk|spoke|hoop|calpacle)\.', mats={'Color_A04': 'paint', 'White': 'chrome', 'Color_002': 'grille', 'Color_C10': CREAM, 'Material': 'glass', 'FrontColor': 'satin', 'Translucent_Glass_Gray': 'low', 'Color_A11_1': 'tail', 'Color_001': GLOSS, 'Color_007': GLOSS, 'Color_007_1': GLOSS, 'Color_009': PLA, 'M_2009_Lamborghini_Murcielago_LP_640_Ad_Pers': GLOSS, 'M_0010_Snow': CREAM, 'Color_006_1': GLOSS, 'N02_321_612_copy': 'drop', 'atm_2306': 'drop', 'image908066': 'drop', 'Sketchy_Lines_Wavy_Vertical_2': 'drop', 'Color_A11': 'tail', 'tire.001': 'drop', 'tire.002': 'drop', 'tire.003': 'drop', 'hub.001': 'chrome', 'hub.002': 'chrome', 'hub.003': 'chrome', 'disk.001': 'drop', 'disk.002': 'drop', 'disk.003': 'drop', 'hoop.001': 'chrome', 'hoop.002': 'chrome', 'hoop.003': 'chrome', 'spoke.001': 'chrome', 'spoke.002': 'chrome', 'spoke.003': 'chrome', 'calpacle.001': 'drop', 'calpacle.002': 'drop', 'calpacle.003': 'drop'}, rules=[('Color_002', B(z=(-9, 1.4), y=(.5, 1.6)), CREAM), ('Color_C10', B(z=(-9, -2.2)), 'chrome'), ('Translucent_Glass_Gray', B(z=(-1, 1.7)), 'glass'), ('FrontColor', B(ax=(0, .25), z=(2.3, 3.2)), 'drop'), ('Color_002', B(z=(-9, -2.2), y=(0, .6)), 'dark')], white=1, open=1, plate=(.42, -2.86, 0)),
    classic70=dict(src='78f76d38', yaw=180, L=5.28, tyre='M_Wheel', mats={'M_Paint': Pick((blue, 'paint'), rough=.6), 'M_Chrome': 'chrome', 'M_Wheel': Pick((dark, 'drop'), (blue, 'dark'), rough=.12, metal=1), 'M_Badge': 'drop', 'M_Black': PLA, 'M_Lights': Pick((red, 'tail'), (orange, 'amber'), rough=.15), 'M_Glass': 'glass', 'M_License': 'drop', 'M_Dome': 'drop'}, rules=[('M_Lights', B(z=(1.9, 2.8)), 'low'), ('M_Lights', B(z=(-2.9, -1.9)), 'tail')], plate=(.42, -2.6, 0)),
    classic80=dict(src='e0bbaf92', yaw=0, L=5.61, crumb=.004, tyre='Tire$|TireSegment', mats={'Paint': 'paint', 'Chrome': 'chrome', 'Chrome.001': 'chrome', 'Interior': RED, 'Tire': 'chrome', 'Front': 'grille', 'Wood': 'plastic', 'Material.001': GLOSS, 'Window': 'glass', 'OrangeCover': 'amber', 'TireBand': CREAM, 'Brake': 'redglass', 'Headlight': 'low', 'Light': 'clear', 'Headlight_light': 'low', 'Black': GLOSS, 'Blink': 'amber', 'Backlight_light': 'tail', 'EmblemYellow': 'drop', 'EmblemWhite': 'drop', 'EmblemRed': 'drop', 'EmblemBlue': 'drop', 'EmblemBlack': 'drop', 'Plate': 'drop', 'Plate.001': 'drop', 'Pedal': 'drop', 'SpeedometerTicks': 'drop', 'SpeedometerKMH': 'drop', 'SpeedometerHand': 'drop'}, rules=[(r'\|Light$', B(z=(-4, -2)), 'tail')], rim='chrome', white=1, plate=(.62, -2.72, 0)),
    muscle=dict(src='915d29c2', yaw=0, L=4.86, tyre='^tire$|/tire$', mats={'Body': 'paint', 'Chrome': 'chrome', 'material_7': 'dark', 'tire': 'drop', 'BlackMetal': GLOSS, 'material': 'satin', 'GrillMetal': 'grille', 'RearLights': 'tail', 'BlackPlastic': PLA, 'Leather': 'paint2', 'Rubber': 'rubber', 'WhitePlastic': 'reverse', 'Lens': 'clear', 'OrangeGlass': 'amber', 'Glass': 'glass', 'FrontLight': 'low', 'black': PLA, 'RedPlastic': 'drop', 'Mirror': 'mirror', 'License': 'drop'}, rules=[('Logo|RTB|RT_|Badge', None, 'drop')], plate=(.42, -2.33, 0)),
    scooter=dict(src='91b031e0', yaw=180, L=1.77, two=1, tyre='RUBBER_A', mats={'BODY_MAIN': 'paint', 'BODY_SEC': 'chrome', 'RUBBER_A': 'rubber', 'LEATHER_A': G(.35, .16, .09, .6), 'EMISSIVE_B': 'low', 'RUBBER_B': CREAM, 'EMISSIVE_A': 'low', 'TEXTURED_PROPS': 'drop', 'Cylinder__0': 'drop', 'EMISSIVE_C': 'tail'}, rules=[('EMISSIVE_B|EMISSIVE_A', rear, 'tail')], plate=(.42, -.86, 0), pw=.18, rider=('p6', (0, .80, -.12))),
    motorbike=dict(src='158b48d5', yaw=0, L=2.07, two=1, tyre='bike_lowblinn(9|10)SG', mats={f'bike_lowblinn{i}SG': Pick((orange, 'paint'), (red, 'redglass'), (lambda c: (c[:, 2] > .5) & (c[:, 1] > .5) & (c[:, 0] < .8 * c[:, 2]), 'glass'), rough=.4) for i in (6, 7, 8, 9, 10, 11, 12)}, rules=[], plate=(.70, -.90, 12), pw=.18, rider=('p7', (0, .86, -.30))),
)
F['police'] = dict(F['taxi'], plate=(.78, -2.62, 8)); F['police'] = dict(F['police'], mats=dict(F['taxi']['mats'], taxi_sign='drop'), bar=1)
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
        elif d == 'drop': mat[k] = -1
        elif isinstance(d, str): mat[k] = K.M[d]
        else: mat[k] = K.M[d[0]]; col[k] = d[1]
    return mat, col
def thin(s, n=140000):
    """very heavy sources first lose what nobody could see (fractions of a millimetre)"""
    pt = s['mat'] == K.M['paint']
    if pt.sum() > 50000 and not pt.all(): a = thin(K.take(s, ~pt), max(40000, n - 60000)); b = K.take(s, pt); return K.join([a, K.simplify(b, .00025)])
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
        q = np.concatenate([p.P.reshape(-1, 3) for p in ps])[:, [0, 2]]; q = q - q.mean(0); best = min(range(0, 180), key=lambda d: np.ptp(q @ [np.cos(np.radians(d)), np.sin(np.radians(d))])); yaw = best + {'minivan': 180, 'stepvan': 0}[id]
    R = H.rot(yaw); A = np.concatenate([p.P.reshape(-1, 3) for p in ps]) @ R.T
    if C.get('only'): # leave out what stands beside it (as far as the tyres tell)
        t = np.concatenate([p.P.reshape(-1, 3) for p in ps if re.search(C['tyre'], p.name + '|' + p.mn)]) @ R.T; lo, hi = t.min(0), t.max(0); w = np.ptp(t[:, 2]); ps = [p for p in ps if (np.abs((p.P @ R.T).mean((0, 1))[[0, 2]] - ((lo + hi) / 2)[[0, 2]]) < w).all()]; A = np.concatenate([p.P.reshape(-1, 3) for p in ps]) @ R.T
    lo, hi = A.min(0), A.max(0); k = C['L'] / (hi[2] - lo[2]); o = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]); T, L = [], []
    for p in ps:
        p.P = ((p.P @ R.T - o) * k).astype(np.float32); p.N = (p.N @ R.T).astype(np.float32)
        if re.search(C['tyre'], p.mn) or re.search(C['tyre'], p.name.split('/')[0]): T.append(p)
    # wheel places from the tyres: biggest round things near the ground in each corner
    def corner(sx, sz):
        q = np.concatenate([p.P for p in T]); c = q.mean(1); s = K.soup(q, q, 0); l = K.comps(s, 2500); n = l.max() + 1; a, b = np.full((n, 3), 9.), np.full((n, 3), -9.)
        for i in range(3): np.minimum.at(a[:, i], l, q[..., i].min(1)); np.maximum.at(b[:, i], l, q[..., i].max(1))
        m, e = (a + b) / 2, b - a; ok = (np.abs(e[:, 1] - e[:, 2]) < .12 * e[:, 1]) & (a[:, 1] < .12) & (e[:, 1] > .28 * (1 if not C.get('two') else .8)) & (e[:, 1] < 1.2) & ((m[:, 0] * sx > 0) if sx else True) & (m[:, 2] * sz > 0); i = np.flatnonzero(ok); i = i[np.argmax(e[i, 1])]; j = i[None] if False else np.flatnonzero(ok & (np.abs(m[:, 1:] - m[i, 1:]).max(1) < .05)); a, b = a[j].min(0), b[j].max(0); return (a + b) / 2, (b[1] - a[1]) / 2, b[0] - a[0], a, b
    print(id, 'read', sum(len(p.P) for p in ps), flush=True); two = C.get('two'); cs = [corner(0 if two else 1, 1), corner(0 if two else 1, -1)]; zc = (cs[0][0][2] + cs[1][0][2]) / 2; ground = min(c[3][1] for c in cs); x0 = 0. if not two else (cs[0][0][0] + cs[1][0][0]) / 2; off = np.array([x0, ground, zc], np.float32); body, wh = [], [[], []]
    for p in ps:
        p.P = p.P - off; P = p.P; cc = P.mean(1); wm = np.zeros(len(P), int); l = K.comps(dict(P=P), 2500); n = l.max() + 1; a, b = np.full((n, 3), 9.), np.full((n, 3), -9.)
        for i in range(3): np.minimum.at(a[:, i], l, P[..., i].min(1)); np.maximum.at(b[:, i], l, P[..., i].max(1))
        wheelpart = C.get('wheel') and re.search(C['wheel'], p.name + '|' + p.mn)
        for ax, (m, r, w, ta, tb) in enumerate(cs):
            for sg in ((1, -1) if not two else (1,)):
                mm = np.array([m[0] * sg - x0 * (1 if two else sg), m[1] - ground, m[2] - zc]); far = np.maximum(np.abs(a - mm), np.abs(b - mm)); inside = (np.hypot(np.maximum(np.abs(a[:, 1] - mm[1]), 0), 0) <= r * 1.02) & (np.abs(b[:, 1] - mm[1]) <= r * 1.02) & (np.abs(a[:, 2] - mm[2]) <= r * 1.02) & (np.abs(b[:, 2] - mm[2]) <= r * 1.02) & (far[:, 0] <= w / 2 + (.06 if not two else .03)); wm[inside[l]] = (1 + 2 * ax + (0 if sg > 0 else 1))
        mat, col = paintby(g, p, C, cc, wm > 0); keep = mat >= 0; tyrish = np.zeros(len(P), bool)
        if any(p is t for t in T) and C['mats'].get(p.mn) in ('under', 'rubber', 'drop', 'chrome', 'dark', 'satin') or two and wm.any() and any(p is t for t in T): # the old tyre goes: we turn our own
            for w in range(1, 5): 
                m, r = cs[(w - 1) // 2][0], cs[(w - 1) // 2][1]; rr = np.hypot(P[..., 1] - (m[1] - ground), P[..., 2] - (m[2] - zc)).max(1); tyrish |= (wm == w) & (rr > r * (.74 if not two else .80))
        keep &= ~tyrish; s = K.soup(P, p.N, np.maximum(mat, 0), col)
        # makers' marks: small loose metal bits on nose, tail and flanks, and anything badge-sized on the middle line of nose or tail
        e, m_ = b - a, (a + b) / 2; big = e.max(1); half = C['L'] / 2; mid = (np.abs(m_[:, 0]) < .04) & (e[:, 0] > .03) & (e[:, 0] < .34) & (big < .34) & (np.abs(m_[:, 2] + zc) > half * .62); small = (big < C.get('letters', .12)) & (m_[:, 1] > .42) & (m_[:, 1] < 1.35)
        shiny = np.isin(mat, [K.M[q] for q in ('chrome', 'satin', 'mirror')]); keep &= ~((mid | small)[l] & shiny & (wm == 0)); keep &= ~(mid[l] & np.isin(mat, [K.M['gloss'], K.M['plastic'], K.M['paint2'], K.M['gen']]) & (wm == 0) & (m_[l][:, 1] > .5) & (big[l] < .26))
        if (keep & (wm == 0)).any(): body.append(K.take(s, keep & (wm == 0)))
        for ax in (0, 1):
            q = keep & (wm == 1 + 2 * ax)
            if q.any(): wh[ax].append(K.take(s, q))
    bd = thin(K.join(body))
    if C.get('cab'): # a box on the frame behind the cab
        z0, z1x, _, y0, y1 = C['box']; bd = K.take(bd, bd['P'][..., 2].min(1) > C['cab'] - .28); bd = K.join([bd, boxbody(z0, C['cab'] - .25, 1.13, .95, 3.2), tbox(-1.105, 1.105, .5, 2.26, C['cab'] - .25, C['cab'] - .17, PLA)])
    y, z, t = C['plate']; pl = H.plate_mesh(y, z - zc, t, *((C['pw'], C['pw'] * .6) if 'pw' in C else ())); pl['P'][..., 0] += C.get('pside', 0); bd = K.join([K.clean(bd), pl])
    if C.get('bar'): bd = K.join([bd, lightbar(1.50 if id == 'police' else 1.6, -.05 - 0)])
    for ax, y0, y1, z0, z1, whole in C.get('badges', ()): # what is still a maker's mark: whole loose pieces inside the box, or every face in it
        a, b = bd['P'].min(1), bd['P'].max(1)
        if whole: l = K.comps(bd, 8000); n = l.max() + 1; A = np.full((n, 3), 9.); B_ = np.full((n, 3), -9.); [(np.minimum.at(A[:, i], l, a[:, i]), np.maximum.at(B_[:, i], l, b[:, i])) for i in range(3)]; a, b = A[l], B_[l]
        else: a = b = bd['P'].mean(1)
        lo, ax = ax if isinstance(ax, tuple) else (0, ax); bd = K.take(bd, ~((np.minimum(np.abs(a[:, 0]), np.abs(b[:, 0])) >= lo) & (np.maximum(np.abs(a[:, 0]), np.abs(b[:, 0])) < ax) & (a[:, 1] > y0) & (b[:, 1] < y1) & (a[:, 2] > z0) & (b[:, 2] < z1)))
    for bx, m_ in ((q[:6], q[6]) for q in C.get('swap', ())): # whole loose pieces inside a box become another material: the rubbing strip along a door
        l = K.comps(bd, 8000); n = l.max() + 1; A = np.full((n, 3), 9.); B_ = np.full((n, 3), -9.); q = np.abs(bd['P']) * (1, 1, 0) + bd['P'] * (0, 0, 1); [(np.minimum.at(A[:, i], l, q[..., i].min(1)), np.maximum.at(B_[:, i], l, q[..., i].max(1))) for i in range(3)]; k = ((A > bx[::2]) & (B_ < bx[1::2])).all(1)[l] & (bd['mat'] == K.M['paint']); bd = dict(bd, mat=np.where(k, K.M[m_], bd['mat']).astype(np.uint8)); print('  swapped', int(k.sum()))
    if C.get('extra'): bd = K.join([bd] + [tbox(*e) for e in C['extra']])
    if C.get('guest'): bd = K.join([bd, guest(*C['guest'])])
    for bx in C.get('fill', ()): bd = K.fill(bd, bx)
    bd = orient(bd); bd = K.smooth(bd, C['smooth']) if C.get('smooth') else bd; wheels = []; dims = []
    for ax, (m, r, w, ta, tb) in enumerate(cs):
        ce = np.array([m[0] - x0, m[1] - ground, m[2] - zc], np.float32); w = min(w, .34 if not two else (.115 if id == 'scooter' or ax == 0 else .19)); rin = r * (.70 if not two else .78); spin = thin(K.join(wh[ax]), 60000) if wh[ax] else TY.tube(0, rin, .3 * w, .3 * w, 24, C.get('rim', 'satin')); spin = orient(K.clean(K.moved(spin, np.eye(3), -ce))); spin = dict(spin, mat=np.where(np.isin(spin['mat'], [K.M['paint'], K.M['under'], K.M['rubber'], K.M['cloth']]), K.M['dark'], spin['mat'])); wheels.append((spin, r, rin, w)); dims.append((ce.tolist(), float(r), float(w))); print(id, 'axle', ax, ce.round(3), 'R %.3f w %.3f' % (r, w), 'rim faces', len(spin['P']))
    return C, bd, wheels, dims
def guest(src, rx, size, at):
    """seats and dashboard of another car, for a model that is hollow"""
    D = next(d for d in F.values() if d['src'] == src); ps = glb.Glb(f'{K.SRC}/glb/{src}.glb').parts(); R = H.rot(D['yaw']); A = np.concatenate([p.P.reshape(-1, 3) for p in ps]) @ R.T; lo, hi = A.min(0), A.max(0); k = D['L'] / (hi[2] - lo[2]); o = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]); L = []
    for p in ps:
        if re.search(rx, p.name): L.append(K.soup(((p.P @ R.T - o) * k * size + at).astype(np.float32), (p.N @ R.T).astype(np.float32), K.M['leather' if re.search('108|103', p.name) else 'plastic']))
    return K.join(L)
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
    L = [tbox(-.56, .56, y - .03, y + .012, z - .13, z + .13, 'gloss'), tbox(-.5, -.44, y - .1, y - .02, z - .05, z + .05, 'dark'), tbox(.44, .5, y - .1, y - .02, z - .05, z + .05, 'dark')]
    for i in range(6): x = -.55 + i * .185; L.append(tbox(x, x + .178, y + .012, y + .075, z - .12, z + .12, 'sirenB' if i > 2 else 'sirenR'))
    return K.join(L)
SKIN = [K.M['paint'], K.M['paint2']]
def assemble(bd, wheels, dims, two, tris, seg, F_, hi, e0=(.002, .0008), drop=()):
    """painted sheet by itself: there every degree of a normal shows in the mirror of the lacquer, so it keeps far more of its triangles than the rest"""
    pt = np.isin(bd['mat'], SKIN)
    if tris[0] > 10 ** 8 or tris[0] < 1000 or not pt.any(): return assemble_(bd, wheels, dims, two, tris, seg, F_, hi, e0, drop)
    near = tris[0] > 10000; n = 17000 if near else 2700; k, e = K.budget(K.unite(K.take(bd, pt)), n, 0, .0004, hi=.02 if near else .012, f=lambda s, m: K.simplify(s, m, 1.6 if near else 2.2)); print('   paint', len(k['P']), 'of', int(pt.sum()), 'error %.2f mm' % (e * 1000))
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
    C, bd, wheels, dims = build(id); two = C.get('two'); full, _ = assemble(bd, wheels, dims, two, (10 ** 9, 10 ** 9), 24, K.simplify, (0, 0)); sh0 = K.Shade(full['P'], True, full['mat'], 32); keep = sh0.seen(bd, ('plate', 'glass')); print('  hidden', int((~keep).sum()), 'of', len(keep)); bd = K.crumbs(K.take(bd, keep), C.get('crumb', 0)); sh = K.Shade(full['P'], True, full['mat']); sh = Open(sh, C['roof']) if C.get('roof') else sh; under = [underroof(bd, C['roof'])] if C.get('roof') else []; far_ = lifted(bd, *C['lift']) if C.get('lift') else bd; v = full['P'].reshape(-1, 3); sc = float(np.ceil(np.abs(v).max() * 10) / 10 + .1); G2 = [set(range(len(K.MATS))) - K.GLASS, K.GLASS]; out = {}
    big = id in ('bus',); lv = [((24000 if not big else 17000, 1700), 40, K.simplify if len(bd['P']) < 60000 or C.get('smooth') else K.simplify, (.005, .003)), ((3400, 160), 14, K.coarse, (.03, .02))]
    out1 = K.Shade(full['P'], True, None, 24).seen(bd, ('leather', 'cloth', 'plate', 'glass')) # what is only seen through the windows goes from the second level on, but for the seats
    for i, (tr, seg, f, hi) in enumerate(lv):
        a, e = assemble(bd if i == 0 else K.crumbs(K.alike(K.take(far_, out1)), .07), wheels, dims, two, tr, seg, f, hi); a = K.join([a] + under); out[f'l{i}'] = K.pack(join_ao(K.soft(K.straight(a), sh), sh), sc, None, .9, G2); print('  level', i, len(a['P']), 'mm', [round(x * 1000, 1) for x in e])
    a, e = assemble(K.crumbs(K.alike(K.take(far_, out1)), .16), [(K.crumbs(K.alike(w[0]), .05), *w[1:]) for w in wheels], dims, two, (900, 24), 8, K.coarse, (.07, .05)); a['mat'] = np.where(np.isin(a['mat'], [K.M['glass']]), K.M['glass'], a['mat']); 
    if len(a['P']) > 1700: a = K.budget(a, 1300, 0, .03, hi=.12, f=K.coarse, shell=True)[0]
    out['l2'] = K.pack(K.soft(K.straight(a), sh), sc, None, .9, [set(range(len(K.MATS)))]); t = K.budget(K.crumbs(a, .3), 330, 0, .05, hi=.2, f=K.coarse, shell=True)[0]; out['l3'] = K.pack(K.soft(K.straight(t), sh), sc, None, .9, [set(range(len(K.MATS)))]); print('  level 2', len(a['P']), 'level 3', len(t['P'])); b = v; pt = bd['mat'] == K.M['paint']; wd = float(np.ptp(bd['P'][pt].reshape(-1, 3)[:, 0])) if pt.any() else float(np.ptp(b[:, 0]))
    spots = lambda m: H.lampspots(bd, m) if (bd['mat'] == K.M[m]).any() else []
    meta = dict(id=id, scale=sc, L=float(np.ptp(b[:, 2])), W=wd, H=float(b[:, 1].max()), ahead=float((b[:, 2].max() + b[:, 2].min()) / 2), wheels=[d[0] for d in dims], R=[d[1] for d in dims], tw=[d[2] for d in dims], two=bool(two), open=bool(C.get('open')), white=bool(C.get('white')), lamps=dict(head=spots('low'), tail=spots('tail')), rider=C.get('rider')); K.save(f'{K.OUT}/f_{id}.binz', out, meta); json.dump(meta, open(f'{K.SRC}/f_{id}.json', 'w')); return meta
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
    if look and ims: from PIL import Image; Image.fromarray(np.concatenate(ims, 0)).save('/tmp/fleet.jpg', quality=88)
