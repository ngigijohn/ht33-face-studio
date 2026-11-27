"""Render an HT33 GUI dial (.bin) the way the watch would, to check our understanding of the controls.
usage: python render_face.py out.png face1.bin [face2.bin ...]   (writes a side-by-side sheet with the library previews)"""
import sys, os, struct, math
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ht33bin import Dial, BASE
from dump_face import bitmap_image

# sample data, matching the official preview images
H, M, S = 10, 9, 30
MONTH, DAY, WEEKDAY = 4, 6, 3          # Wednesday (0 = Sunday)
DATA = {'steps': 10349, 'kcal': 103.4, 'heart': 104, 'dist': 6.8, 'battery': 50, 'temp': 24}

TIME_TEXT = {
    0: lambda: f'{H:02d}:{M:02d}', 1: lambda: f'{DAY:02d}', 2: lambda: f'{H:02d}', 3: lambda: f'{M:02d}',
    4: lambda: f'{S:02d}', 5: lambda: f'{H:02d}:{M:02d}:{S:02d}',
    6: lambda: f'{H // 10}', 7: lambda: f'{H % 10}', 8: lambda: f'{M // 10}', 9: lambda: f'{M % 10}',
    13: lambda: f'{MONTH:02d}/{DAY:02d}', 16: lambda: f'2022/{MONTH:02d}/{DAY:02d}',
    19: lambda: f'{DAY:02d}', 20: lambda: f'{MONTH:02d}',
}
DATA_TEXT = {0: lambda: str(DATA['steps']), 6: lambda: f"{DATA['dist']:.1f}", 7: lambda: f"{DATA['kcal']:.1f}",
             8: lambda: str(DATA['heart']), 11: lambda: f"{DATA['temp']}C", 15: lambda: f"{DATA['battery']}%",
             16: lambda: '98%'}


def fonts_of(d):
    out = []
    for fi in range(d.font_index_number):
        fo = BASE + d.font_index_offset + fi * d.font_ascii_number * 4
        ents = [struct.unpack_from('<HH', d.data, fo + i * 4) for i in range(d.font_ascii_number)]
        out.append({chr(a): b for a, b in ents[1:ents[0][0] + 1]})
    return out


def draw_text(canvas, imgs, font, text, x, y, align):
    glyphs = [imgs[font[ch]] for ch in text if ch in font and imgs[font[ch]] is not None]
    w = sum(g.width for g in glyphs)
    a = align & 0x0F
    if a == 1:
        x -= w // 2
    elif a == 2:
        x -= w
    for g in glyphs:
        canvas.alpha_composite(g, (x, y))
        x += g.width


def render(path):
    d = Dial(open(path, 'rb').read())
    imgs = [bitmap_image(d, bm) for bm in d.bitmaps]
    fonts = fonts_of(d)
    cv = Image.new('RGBA', (360, 360), (0, 0, 0, 255))
    unknown = []
    for c in d.controls:
        k, t = c['control'], c['type']
        if not c['enable']:
            continue
        try:
            if k == 0:
                cv.alpha_composite(imgs[c['image_id']], (c['x'], c['y']))
            elif k == 2 and t in TIME_TEXT:
                draw_text(cv, imgs, fonts[c['image_id']], TIME_TEXT[t](), c['x'], c['y'], c['align'])
            elif k == 3 and t in DATA_TEXT:
                draw_text(cv, imgs, fonts[c['image_id']], DATA_TEXT[t](), c['x'], c['y'], c['align'])
            elif k == 4 and t == 0:
                cv.alpha_composite(imgs[c['image_id'] + WEEKDAY], (c['x'], c['y']))
            elif k == 4 and t == 1:
                cv.alpha_composite(imgs[c['image_id'] + (0 if H < 12 else 1)], (c['x'], c['y']))
            elif k == 4 and t == 7:
                cv.alpha_composite(imgs[c['image_id'] + MONTH - 1], (c['x'], c['y']))
            elif k == 5:
                cv.alpha_composite(imgs[c['image_id'] + 5], (c['x'], c['y']))
            elif k == 7:
                cv.alpha_composite(imgs[c['image_id']], (c['x'], c['y']))
            elif k == 1:
                ang = {6: (H % 12 + M / 60) * 30, 7: (M + S / 60) * 6, 8: S * 6}.get(t)
                if ang is None:
                    unknown.append((k, t)); continue
                im = imgs[c['image_id']]
                px, py = c['w'] - c['x'], c['h'] - c['y']           # pivot inside the image
                big = Image.new('RGBA', (720, 720), (0, 0, 0, 0))
                big.alpha_composite(im, (360 - px, 360 - py))
                big = big.rotate(-ang, resample=Image.BICUBIC, center=(360, 360))
                cv.alpha_composite(big, (c['w'] - 360, c['h'] - 360)) if False else cv.alpha_composite(big.crop((360 - c['w'], 360 - c['h'], 720 - c['w'], 720 - c['h'])))
            elif k in (6, 8, 9, 255):
                pass
            else:
                unknown.append((k, t))
        except Exception as e:
            unknown.append((k, t, str(e)[:40]))
    return cv, unknown


if __name__ == '__main__':
    out = sys.argv[1]
    paths = sys.argv[2:]
    sheet = Image.new('RGB', (2 * 250, len(paths) * 250), (40, 40, 40))
    dr = ImageDraw.Draw(sheet)
    for i, p in enumerate(paths):
        cv, unk = render(p)
        sheet.paste(cv.convert('RGB').resize((240, 240)), (0, i * 250))
        prev = p.replace('.bin', '.png')
        if os.path.exists(prev):
            pv = Image.open(prev).convert('RGBA').resize((240, 240))
            bg = Image.new('RGBA', (240, 240), (40, 40, 40, 255)); bg.alpha_composite(pv)
            sheet.paste(bg.convert('RGB'), (250, i * 250))
        dr.text((4, i * 250 + 4), os.path.basename(p)[5:12] + ' ' + str(unk)[:60], fill=(255, 255, 0))
    sheet.save(out, quality=85)
