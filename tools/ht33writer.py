"""
Writes HT33 GUI dial files (.bin). Reference implementation for the editor's JavaScript exporter.

build_dial(...) produces a complete file: TOPSTEP header, TBUI GUI header, WatchFaceOffset table,
controls, bitmap index, bitmap-font index, 4-byte-aligned image data, 'TBUI' trailer and CRC.
`rebuild(path)` re-creates an official face from its parsed parts; the test at the bottom checks
that every face in ../library comes back byte-identical.
"""
import struct, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ht33bin import Dial, BASE, crc16

CONTROL_KEYS = ['index', 'control', 'enable', 'type', 'x', 'y', 'w', 'h', 'image_id', 'align',
                'style_number_language', 'number', 'module', 'style', 'reserved']


def build_dial(name, dial_id, controls, images, fonts, lang_mask=8, layout=None, file_header=None,
               gui_extra=b'\x02\x00\x03\x00', font_ascii=96, version_byte=1, template_body=None, modules=None):
    """
    controls: list of dicts with CONTROL_KEYS (+ 'style_id' list of 6)
    images:   list of (cf, bpp, w, h, blob)
    fonts:    list of lists of (ascii_char, image_id)
    """
    n_img = len(images)
    if layout is None:
        layout = (160, 3360, 6432, 18720) if n_img <= 255 else (160, 3360, 27936, 40224)
    ctl_off, bmi_off, fnt_off, data_off = layout
    body = bytearray(data_off)                       # everything from BASE up to the image data
    if template_body:                                # rebuild test only: keep the vendor tool's leftover bytes
        body[:] = template_body[:data_off]
    # GUI header
    body[0:4] = b'TBUI'
    struct.pack_into('<I', body, 4, 1)
    struct.pack_into('<I', body, 8, (dial_id & 0xFFFFFF) | (version_byte << 24))
    struct.pack_into('<I', body, 16, 64)
    body[20] = lang_mask
    body[30] = 3                                     # lcd type (watch_info: "lcd: 3")
    struct.pack_into('<HH', body, 32, 360, 360)
    body[36:40] = gui_extra
    # WatchFaceOffset_t
    struct.pack_into('<IHHIHHIHHHHIHBB', body, 64,
                     ctl_off, len(controls), 32,
                     bmi_off, n_img, 12,
                     fnt_off, len(fonts), font_ascii, 4, 0,
                     data_off, next((c['image_id'] for c in controls if c['control'] == 6 and c['type'] == 1), 0), 0, 0)
    if modules:
        body[64 + 34:64 + 76] = modules
    # controls
    for i, c in enumerate(controls):
        vals = [c.get(k, i if k == 'index' else 0) for k in CONTROL_KEYS]
        struct.pack_into('<BBBBhhhhHBBBBBB6H', body, ctl_off + i * 32, *vals, *(c.get('style_id') or [0] * 6))
    # fonts
    for fi, f in enumerate(fonts):
        p = fnt_off + fi * font_ascii * 4
        struct.pack_into('<HH', body, p, len(f), 0)
        for j, (ch, iid) in enumerate(f):
            struct.pack_into('<HH', body, p + (j + 1) * 4, ord(ch), iid)
    # images
    data = bytearray()
    for i, (cf, bpp, w, h, blob) in enumerate(images):
        addr = data_off + len(data)
        struct.pack_into('<BBHHIH', body, bmi_off + 2 + i * 12, cf, bpp, w, h, addr, (i + 1) % n_img if n_img else 0)
        data += blob
        data += bytes((-len(data)) % 4)
    payload = bytes(body) + bytes(data) + b'TBUI'
    struct.pack_into('<I', payload := bytearray(payload), 12, len(payload) - 4)
    # file header
    hdr = bytearray(file_header[:1024]) if file_header else bytearray(1024)
    if not file_header:
        hdr[0:8] = b'TOPSTEP\x01'
        hdr[0x13] = 1
        hdr[0x20:0x28] = bytes.fromhex('4c05020000040000')
        hdr[0x30] = 1
        hdr[0x32] = 0x34
    if name is not None:
        nm = name.encode('ascii', 'replace')[:63]
        hdr[0x38:0x38 + 64] = nm + bytes(64 - len(nm))
    total = 1024 + len(payload)
    struct.pack_into('<I', hdr, 0x0C, total)
    struct.pack_into('<I', hdr, 0x28, len(payload))
    out = bytes(hdr) + bytes(payload)
    out = bytearray(out)
    struct.pack_into('<H', out, 0x10, crc16(out[1024:]))
    return bytes(out)


def rebuild(path):
    raw = open(path, 'rb').read()
    d = Dial(raw)
    imgs = []
    for bm in d.bitmaps:
        a = BASE + bm['addr']
        imgs.append((bm['cf'], bm['bpp'], bm['w'], bm['h'], raw[a:a + bm['size']]))
    # trim each blob to its true length (drop alignment padding / trailer)
    for i, (cf, bpp, w, h, blob) in enumerate(imgs):
        if blob[:2] == b'PA':
            esz = blob[9] & 15
            nb = ((w + 28) // 30) * ((h + 28) // 30) if blob[8] else h
            step = struct.unpack_from('<H', blob, 10)[0]
            last = int.from_bytes(blob[16 + nb * esz:16 + (nb + 1) * esz], 'little', signed=True) + nb * step
            blob = blob[:16 + (nb + 1) * esz + last]
        elif blob[:2] == b'BM':
            blob = blob[:struct.unpack_from('<I', blob, 2)[0]]
        imgs[i] = (cf, bpp, w, h, blob)
    fonts = []
    for fi in range(d.font_index_number):
        fo = BASE + d.font_index_offset + fi * d.font_ascii_number * 4
        cnt = struct.unpack_from('<H', raw, fo)[0]
        fonts.append([(chr(struct.unpack_from('<H', raw, fo + j * 4)[0]), struct.unpack_from('<H', raw, fo + j * 4 + 2)[0])
                      for j in range(1, cnt + 1)])
    gid = struct.unpack_from('<I', raw, BASE + 8)[0]
    out = build_dial(None, gid & 0xFFFFFF, d.controls, imgs, fonts, lang_mask=raw[BASE + 20],
                     layout=(d.control_offset, d.bitmap_index_offset, d.font_index_offset, d.bitmap_data_offset),
                     file_header=raw[:1024], gui_extra=raw[BASE + 36:BASE + 40], font_ascii=d.font_ascii_number,
                     version_byte=gid >> 24, template_body=raw[BASE:BASE + d.bitmap_data_offset],
                     modules=raw[BASE + 64 + 34:BASE + 64 + 76])
    return raw, out


if __name__ == '__main__':
    import glob
    ok = bad = 0
    for p in sorted(glob.glob(os.path.join(sys.argv[1], '*.bin'))) + sys.argv[2:]:
        raw, out = rebuild(p)
        if raw == out:
            ok += 1
        else:
            bad += 1
            i = next((i for i in range(min(len(raw), len(out))) if raw[i] != out[i]), min(len(raw), len(out)))
            if bad <= 8:
                print('DIFF', os.path.basename(p), 'len', len(raw), len(out), 'at', hex(i), raw[i:i + 12].hex(), out[i:i + 12].hex())
    print('identical', ok, 'different', bad)
