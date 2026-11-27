"""Decode every image of a face (.bin) into a labelled contact sheet, plus a controls listing.
usage: python dump_face.py face.bin out_dir"""
import sys, os, struct
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ht33bin import Dial, BASE
import par


def bitmap_image(d, bm):
    a = BASE + bm['addr']
    blob = d.data[a:a + bm['size']]
    if blob[:2] == b'PA':
        w, h, alpha, tiled, pix = par.decode(blob)
        return Image.frombytes('RGBA', (w, h), par.to_rgba(pix, alpha))
    r = d.decode(bm)
    if r:
        return Image.frombytes('RGBA', (r[0], r[1]), r[2])
    return None


def main(path, out):
    os.makedirs(out, exist_ok=True)
    d = Dial(open(path, 'rb').read())
    imgs = [bitmap_image(d, bm) for bm in d.bitmaps]
    owner = {}
    ids = sorted(set(c['image_id'] for c in d.controls))
    for c in d.controls:
        owner.setdefault(c['image_id'], []).append(f"{c['control']}/{c['type']}")
    cell = 130
    cols = 10
    rows = (len(imgs) + cols - 1) // cols
    sheet = Image.new('RGBA', (cols * cell, rows * (cell + 14)), (60, 60, 60, 255))
    dr = ImageDraw.Draw(sheet)
    for i, im in enumerate(imgs):
        x, y = (i % cols) * cell, (i // cols) * (cell + 14)
        if im:
            t = im.copy(); t.thumbnail((cell - 4, cell - 4))
            bg = Image.new('RGBA', t.size, (30, 30, 30, 255)); bg.alpha_composite(t)
            sheet.paste(bg, (x + 2, y + 2))
        dr.text((x + 2, y + cell), f"{i} {d.bitmaps[i]['w']}x{d.bitmaps[i]['h']} {','.join(owner.get(i, []))}", fill=(255, 255, 0, 255))
    sheet.convert('RGB').save(os.path.join(out, os.path.basename(path) + '_sheet.jpg'), quality=85)
    with open(os.path.join(out, os.path.basename(path) + '_controls.txt'), 'w') as fh:
        for c in d.controls:
            fh.write(str({k: v for k, v in c.items() if k != 'raw'}) + '\n')
        for f in range(d.font_index_number):
            fo = BASE + d.font_index_offset + f * d.font_ascii_number * d.font_index_size
            ents = [struct.unpack_from('<HH', d.data, fo + i * 4) for i in range(d.font_ascii_number)]
            n = ents[0][0]
            fh.write(f'font {f}: count={n} ' + ' '.join(f"{chr(a)}:{b}" for a, b in ents[1:n + 1]) + '\n')
    return d, imgs


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
