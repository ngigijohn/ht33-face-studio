"""
Builds a diagnostic watch face that shows which data each unconfirmed control slot is wired to.

  python tools/make_probe.py extras/ht33_probe.bin

On the watch:
  * Four bars labelled 5/0 … 5/3 are progress controls. Each shows which of its 11 frames
    (0–100 %) the watch picked. Compare with the live numbers underneath (BAT, STEP, HR, KCAL).
  * 4/1 4/2 4/3 4/4 and 6/2 are image-list controls of unknown meaning. Each shows the index the
    watch picked (A/B or a number), so you can see what makes them change.
"""
import sys, os
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import par
from ht33writer import build_dial

FONT = 'C:/Windows/Fonts/consolab.ttf'
WHITE, DIM, ACC = (240, 244, 250, 255), (140, 150, 168, 255), (110, 163, 255, 255)
COLS = [(255, 159, 10, 255), (48, 209, 88, 255), (255, 55, 95, 255), (255, 214, 10, 255)]


def font(sz):
    return ImageFont.truetype(FONT, sz)


def argb(im):
    return [(a, r, g, b) for (r, g, b, a) in im.convert('RGBA').getdata()]


images, controls, fonts = [], [], []


def add_image(im, bpp):
    alpha = bpp != 1
    data = par.encode(im.width, im.height, argb(im), alpha, bpp == 4)
    images.append((14, bpp, im.width, im.height, data))
    return len(images) - 1


def text_img(s, sz, col, w=None, h=None, pad=0):
    f = font(sz)
    l, t, r, b = f.getbbox(s)
    im = Image.new('RGBA', (w or (r + pad * 2), h or (sz + 6)), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((pad, (im.height - sz) // 2 - 1), s, font=f, fill=col)
    return im


def add_font(chars, sz, col):
    f = font(sz)
    h = sz + 4
    ids = []
    for ch in chars:
        adv = int(round(f.getlength(ch)))
        im = Image.new('RGBA', (max(1, adv), h), (0, 0, 0, 0))
        ImageDraw.Draw(im).text((0, 0), ch, font=f, fill=col)
        ids.append(add_image(im, 2))
    fonts.append([(ch, i) for ch, i in zip(chars, ids)])
    return len(fonts) - 1


def main(out):
    # ---- background with static labels ----
    bg = Image.new('RGBA', (360, 360), (8, 10, 16, 255))
    d = ImageDraw.Draw(bg)
    d.ellipse((4, 4, 356, 356), outline=(40, 46, 58, 255), width=2)
    d.text((180, 46), 'SLOT PROBE', font=font(15), fill=ACC, anchor='mm')
    for x, lab in zip((84, 148, 212, 276), ('BAT', 'STEP', 'HR', 'KCAL')):
        d.text((x, 200), lab, font=font(11), fill=DIM, anchor='mm')
    for x, y, lab in ((62, 252, '4/1'), (152, 252, '4/2'), (242, 252, '4/3'), (100, 280, '4/4'), (196, 280, '6/2')):
        d.text((x, y), lab, font=font(11), fill=DIM, anchor='rm')
    controls.append({'control': 0, 'type': 0, 'x': 0, 'y': 0, 'image_id': None})

    # ---- progress slots 5/0..5/3: 11 frames each ----
    for t in range(4):
        first = None
        for i in range(11):
            im = Image.new('RGBA', (224, 22), (0, 0, 0, 0))
            dr = ImageDraw.Draw(im)
            dr.text((0, 2), f'5/{t}', font=font(15), fill=WHITE)
            for s in range(10):
                x0 = 42 + s * 12
                dr.rounded_rectangle((x0, 5, x0 + 9, 16), radius=2, fill=COLS[t] if s < i else (50, 56, 70, 255))
            dr.text((166, 2), f'{i * 10:>3}%', font=font(15), fill=WHITE)
            iid = add_image(im, 2)
            first = iid if first is None else first
        controls.append({'control': 5, 'type': t, 'x': 68, 'y': 72 + t * 28, 'image_id': first})

    # ---- live reference numbers (confirmed slots) ----
    f_pct = add_font('0123456789%', 16, WHITE)
    f_num = add_font('0123456789.', 16, WHITE)
    for x, ty, fid in ((84, 15, f_pct), (148, 0, f_num), (212, 8, f_num), (276, 7, f_num)):
        controls.append({'control': 3, 'type': ty, 'x': x, 'y': 210, 'image_id': fid, 'align': 1})

    # ---- unknown image lists ----
    def img_list(c, t, x, y, labels, col):
        first = None
        for s in labels:
            iid = add_image(text_img(s, 14, col, w=44, h=20, pad=2), 2)
            first = iid if first is None else first
        controls.append({'control': c, 'type': t, 'x': x, 'y': y, 'image_id': first})
    img_list(4, 1, 66, 242, ['A', 'B'], COLS[0])
    img_list(4, 2, 156, 242, ['0', '1', '2', '3'], COLS[1])
    img_list(4, 3, 246, 242, ['A', 'B'], COLS[2])
    img_list(4, 4, 104, 270, ['A', 'B'], COLS[3])
    img_list(6, 2, 200, 270, [str(i) for i in range(13)], ACC)

    # ---- live time so you can see the face is running ----
    f_time = add_font('0123456789:', 22, WHITE)
    controls.append({'control': 2, 'type': 0, 'x': 151, 'y': 300, 'image_id': f_time})

    # ---- background + preview ----
    controls[0]['image_id'] = add_image(bg, 1)
    pv = bg.resize((240, 240), Image.LANCZOS)
    ImageDraw.Draw(pv).text((120, 120), 'PROBE', font=font(28), fill=ACC, anchor='mm')
    controls.append({'control': 6, 'type': 1, 'x': 0, 'y': 0, 'image_id': add_image(pv, 1)})

    for c in controls:
        c.setdefault('enable', 1)
    blob = build_dial('ht33_slot_probe', 1004000, controls, images, fonts, lang_mask=8)
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    open(out, 'wb').write(blob)
    print(f'wrote {out}: {len(blob)} bytes, {len(images)} images, {len(controls)} controls')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'extras/ht33_probe.bin')
