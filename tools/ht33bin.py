"""
HT33 / FitCloudPro "GUI dial" (.bin) reader.

Layout, worked out from the vendor SDK's GUIWriter (sdk-fitcloud 3.0.2.9) and checked
against the official faces in ../library:

  0x000  'TOPSTEP' 0x01 ...         file header (1024 bytes on the 568x chip)
  0x00C  u32  total file size
  0x010  u16  CRC-16/0x8005 (init 0, MSB first) of everything from 0x400 to the end
  0x400  base: 'TBUI' GUI header
         base+16 u32 offset of the WatchFaceOffset table (relative to base)
         base+32 u16 lcd width, u16 lcd height, base+38 u8 rotate, base+39 u8 platform
  WatchFaceOffset_t (76 bytes)
         u32 control_offset, u16 control_number, u16 control_size
         u32 bitmap_index_offset, u16 bitmap_index_number, u16 bitmap_index_size
         u32 bm_font_index_offset, u16 bm_font_index_number, u16 bm_font_ascii_number,
         u16 bm_font_index_size, u16 reserved, u32 bitmap_data_offset, u16 preview_id,
         u8 is_have_module, u8 module_number, 4 x Module_t (10 bytes)
  WatchFaceControl_t (32 bytes each)
         u8 index, u8 control, u8 enable, u8 type, s16 x, s16 y, s16 w_or_x0, s16 h_or_y0,
         u16 image_id, u8 align, u8 style_number_language, u8 number, u8 module, u8 style,
         u8 reserved, 6 x u16 style_id
  Bitmap index entry (12 bytes, after a 2-byte prefix)
         u8 cf, u8 bpp, u16 width, u16 height, u32 address (relative to base), u16 extra
All integers are little-endian. Pixel words are RGB565.
"""
import struct, sys, os

BASE = 1024


def crc16(data: bytes) -> int:
    c = 0
    for x in data:
        c ^= x << 8
        for _ in range(8):
            c = ((c << 1) ^ 0x8005) & 0xFFFF if c & 0x8000 else (c << 1) & 0xFFFF
    return c


class Dial:
    def __init__(self, data: bytes):
        self.data = data
        d = data
        assert d[:7] == b'TOPSTEP', 'not a TOPSTEP file'
        self.file_size = struct.unpack_from('<I', d, 12)[0]
        self.crc = struct.unpack_from('<H', d, 16)[0]
        self.name = d[0x38:0x38 + 64].split(b'\0')[0].decode('ascii', 'replace')
        b = BASE
        self.gui_magic = d[b:b + 4]
        self.addr_offset = struct.unpack_from('<I', d, b + 16)[0]
        self.lcd_w, self.lcd_h = struct.unpack_from('<HH', d, b + 32)
        self.rotate, self.platform = d[b + 38], d[b + 39]
        o = b + self.addr_offset
        (self.control_offset, self.control_number, self.control_size,
         self.bitmap_index_offset, self.bitmap_index_number, self.bitmap_index_size,
         self.font_index_offset, self.font_index_number, self.font_ascii_number, self.font_index_size,
         self.reserved, self.bitmap_data_offset, self.preview_id, self.is_have_module, self.module_number
         ) = struct.unpack_from('<IHHIHHIHHHHIHBB', d, o)
        self.modules = [struct.unpack_from('<BBHHHH', d, o + 36 + i * 10) for i in range(4)]
        self.controls = []
        for i in range(self.control_number):
            p = b + self.control_offset + i * self.control_size
            f = struct.unpack_from('<BBBBhhhhHBBBBBB6H', d, p)
            keys = ['index', 'control', 'enable', 'type', 'x', 'y', 'w', 'h', 'image_id', 'align',
                    'style_number_language', 'number', 'module', 'style', 'reserved']
            c = dict(zip(keys, f[:15]))
            c['style_id'] = list(f[15:])
            c['raw'] = d[p:p + self.control_size].hex()
            self.controls.append(c)
        self.bitmaps = []
        ip = b + self.bitmap_index_offset
        self.bitmap_prefix = d[ip:ip + 2].hex()
        for i in range(self.bitmap_index_number):
            p = ip + 2 + i * self.bitmap_index_size
            cf, bpp, w, h, addr, extra = struct.unpack_from('<BBHHIH', d, p)
            self.bitmaps.append(dict(id=i, cf=cf, bpp=bpp, w=w, h=h, addr=addr, extra=extra))
        # sizes: distance to the next image (by address)
        addrs = sorted(set(bm['addr'] for bm in self.bitmaps)) + [len(d) - b]
        for bm in self.bitmaps:
            nxt = next(a for a in addrs if a > bm['addr'])
            bm['size'] = nxt - bm['addr']

    def crc_ok(self):
        return crc16(self.data[BASE:]) == self.crc

    # ---------- pixel decoding ----------
    def decode(self, bm):
        """Returns (w, h, RGBA bytes) or None when the format isn't understood."""
        d, b, w, h = self.data, BASE, bm['w'], bm['h']
        a = b + bm['addr']
        out = bytearray(w * h * 4)

        def put565(i, hi, lo, alpha=255, little=False):
            v = (lo << 8 | hi) if little else (hi << 8 | lo)
            r, g, bl = (v >> 11) & 31, (v >> 5) & 63, v & 31
            out[i * 4:i * 4 + 4] = bytes(((r * 255) // 31, (g * 255) // 63, (bl * 255) // 31, alpha))

        cf = bm['cf']
        if cf == 12:          # raw RGB565, big-endian words
            for i in range(w * h):
                put565(i, d[a + i * 2], d[a + i * 2 + 1])
            return w, h, bytes(out)
        if cf == 13:          # RGB565 + alpha byte
            for i in range(w * h):
                put565(i, d[a + i * 3], d[a + i * 3 + 1], d[a + i * 3 + 2])
            return w, h, bytes(out)
        if cf == 1:           # row table + RGB565 rows
            for y in range(h):
                ra = b + struct.unpack_from('<I', d, a + y * 4)[0]
                for x in range(w):
                    put565(y * w + x, d[ra + x * 2], d[ra + x * 2 + 1])
            return w, h, bytes(out)
        if cf == 14 and d[a:a + 2] == b'BM':   # embedded BMP, 16-bit bitfields, bottom-up
            off = struct.unpack_from('<I', d, a + 10)[0]
            stride = ((w * 2 + 3) // 4) * 4
            for y in range(h):
                row = a + off + (h - 1 - y) * stride
                for x in range(w):
                    put565(y * w + x, d[row + x * 2], d[row + x * 2 + 1], little=True)
            return w, h, bytes(out)
        return None


def summary(path):
    dl = Dial(open(path, 'rb').read())
    print(f'{os.path.basename(path)}  {dl.name}')
    print(f'  size={dl.file_size} crc_ok={dl.crc_ok()} lcd={dl.lcd_w}x{dl.lcd_h} rotate={dl.rotate} platform={dl.platform}')
    print(f'  controls={dl.control_number} bitmaps={dl.bitmap_index_number} fonts={dl.font_index_number}x{dl.font_ascii_number} '
          f'preview_id={dl.preview_id} modules={dl.is_have_module}/{dl.module_number} prefix={dl.bitmap_prefix}')
    for c in dl.controls:
        print('  C', {k: v for k, v in c.items() if k != 'raw'})
    for bm in dl.bitmaps:
        print('  B', bm)
    return dl


if __name__ == '__main__':
    for p in sys.argv[1:]:
        summary(p)
