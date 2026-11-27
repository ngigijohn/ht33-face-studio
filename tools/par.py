"""
Bluetrum "PAR" image codec, as used inside HT33 GUI dials (bitmap cf=14, bpp 1 / 2 / 4).

Reconstructed from libabpartool.so (raw_to_par) and checked by re-encoding every PAR image in
the official face library byte-for-byte.

Container (all little-endian):
  0  'PA'
  2  u8  0
  3  u8  alpha flag (1 = every run carries an alpha byte)
  4  u16 width, 6 u16 height
  8  u8  tile size (0 = one block per row, 30 = 31x31 tiles stepping 30 px, used for hands)
  9  u8  bytes per table entry (1..4)
  10 u16 step
  12 4 x 0
  16 table of (blocks + 1) signed entries; offset_i = entry_i + i * step
  .. block data, block i = data[offset_i : offset_(i+1)]

Block tokens, decoded left to right; each block starts from prev = (alpha 0, colour 0):
  10nnnnnn [a] lo hi   run of n pixels of colour hi:lo (RGB565), alpha a when the alpha flag is set
  11nnnnnn (lo hi)*n   n literal pixels, alpha unchanged
  0RRGGGBB             one pixel = prev + (R-2, G-4, B-2) on the 5/6/5 channels, alpha unchanged
In opaque images colours are premultiplied by the source alpha.
"""
import struct


# ---------------------------------------------------------------- encoder
def _encode_block(px, alpha):
    """px: list of (a, r, g, b) 8-bit tuples. Returns bytes. Mirrors raw_to_par's row encoder."""
    out = bytearray()
    min_run = 4 if alpha else 3
    MAXN = 63

    def conv(p):
        a, r, g, b = p
        if not alpha:
            r = (r * a * 0x8081) >> 23
            g = (g * a * 0x8081) >> 23
            b = (b * a * 0x8081) >> 23
            a = 0
        r5, g6, b5 = r >> 3, g >> 2, b >> 3
        return a, r5, g6, b5, (r5 << 11) | (g6 << 5) | b5

    n = len(px)
    if n < 1:
        return bytes(out)
    prev = (0, 0, 0, 0, 0)             # alpha, r5, g6, b5, c565
    run = 0                            # pending run length (pixels equal to prev)
    run_delta_ok = False               # first pixel of the pending run is delta-encodable
    pending_code = 0x52
    lit = 0                            # literal pixels in the open literal group
    lit_pos = 0                        # where the open group's header byte goes
    nxt = conv(px[0])
    for x in range(1, n + 1):
        cur = nxt
        if x < n:
            nxt = conv(px[x])
        if run:
            if run < MAXN and cur[0] == prev[0] and cur[4] == prev[4]:
                run += 1
                continue
            # flush the pending run
            if run < min_run and run_delta_ok:
                out.append(pending_code)
                out.extend(b'\x52' * (run - 1))
                pending_code = 0x52
            else:
                out.append(0x80 | run)
                if alpha:
                    out.append(prev[0])
                out += struct.pack('<H', prev[4])
        run_delta_ok = False
        run = 1
        if cur[0] != prev[0]:
            if lit:
                out[lit_pos] = 0xC0 | lit
                lit = 0
            prev = cur
            continue
        starts_run = x < n and cur[4] == nxt[4]
        dr, dg, db = cur[1] - prev[1], cur[2] - prev[2], cur[3] - prev[3]
        if -2 <= dr <= 1 and -4 <= dg <= 3 and -2 <= db <= 1:
            code = (((dr * 32 + 0x40) & 0x60) | ((dg * 4 + 0x10) & 0x1C) | (db + 2)) & 0xFF
            pending_code = code
            if starts_run:
                run_delta_ok = True
                run = 1
            else:
                out.append(code)
                run = 0
                run_delta_ok = True
            if lit:
                out[lit_pos] = 0xC0 | lit
                lit = 0
            prev = cur
            continue
        if starts_run:
            run_delta_ok = False
            run = 1
            if lit:
                out[lit_pos] = 0xC0 | lit
                lit = 0
            prev = cur
            continue
        # literal pixel
        if lit == 0:
            lit_pos = len(out)
            out.append(0)
        out += struct.pack('<H', cur[4])
        lit += 1
        run = 0
        if lit >= MAXN:
            out[lit_pos] = 0xC0 | lit
            lit = 0
        prev = cur
    if run:
        if run < min_run and run_delta_ok:
            out.append(pending_code)
            out.extend(b'\x52' * (run - 1))
        else:
            out.append(0x80 | run)
            if alpha:
                out.append(prev[0])
            out += struct.pack('<H', prev[4])
    if lit:
        out[lit_pos] = 0xC0 | lit
    return bytes(out)


def _finish(header, blocks):
    """Builds the compressed offset table the way raw_to_par's finaliser does."""
    count = len(blocks) + 1
    offs = [0]
    for b in blocks:
        offs.append(offs[-1] + len(b))
    total = offs[-1]
    step = min(total // count, 0xFFFF)
    ent = [o - i * step for i, o in enumerate(offs)]
    lo, hi = min(ent), max(ent)
    if hi <= 127 and lo > -129:
        size, fmt = 1, 'b'
    elif hi < 0x8000 and lo >= -0x8000:
        size, fmt = 2, 'h'
    elif hi < 0x800000 and lo >= -0x800000:
        size, fmt = 3, None
    else:
        size, fmt = 4, 'i'
    hdr = bytearray(header)
    hdr[9] = size
    struct.pack_into('<H', hdr, 10, step)
    if fmt:
        table = struct.pack('<%d%s' % (count, fmt), *ent)
    else:
        table = b''.join((e & 0xFFFFFF).to_bytes(3, 'little') for e in ent)
    return bytes(hdr) + table + b''.join(blocks)


def encode(w, h, argb, alpha=True, tiled=False):
    """argb: list of (a, r, g, b) tuples, row-major, length w*h."""
    header = bytearray(16)
    header[0:2] = b'PA'
    header[3] = 1 if alpha else 0
    struct.pack_into('<HH', header, 4, w, h)
    blocks = []
    if not tiled:
        for y in range(h):
            blocks.append(_encode_block(argb[y * w:(y + 1) * w], alpha))
    else:
        header[8] = 30
        ty = 0
        while ty < h - 1 or (h < 2 and False):
            th = max(1, min(h - ty, 31))
            tx = 0
            while tx < w - 1:
                tw = min(w - tx, 31)
                tile = [(0, 0, 0, 0)] * 961
                for r in range(th):
                    if ty + r < h:
                        row = argb[(ty + r) * w + tx:(ty + r) * w + tx + tw]
                        tile[r * 31:r * 31 + tw] = row
                blocks.append(_encode_block(tile, alpha))
                tx += 30
            ty += 30
    return _finish(header, blocks)


# ---------------------------------------------------------------- decoder
def _decode_block(data, pos, end, npix, alpha):
    out = []
    pa, pc = 0, 0
    while len(out) < npix and pos < end:
        t = data[pos]; pos += 1
        if t & 0x80 and not t & 0x40:          # run
            n = t & 0x3F
            if alpha:
                pa = data[pos]; pos += 1
            pc = data[pos] | data[pos + 1] << 8; pos += 2
            out.extend([(pa, pc)] * n)
        elif t & 0xC0 == 0xC0:                  # literals
            n = t & 0x3F
            for _ in range(n):
                pc = data[pos] | data[pos + 1] << 8; pos += 2
                out.append((pa, pc))
        else:                                   # delta
            r = ((pc >> 11) & 31) + ((t >> 5) & 3) - 2
            g = ((pc >> 5) & 63) + ((t >> 2) & 7) - 4
            b = (pc & 31) + (t & 3) - 2
            pc = ((r & 31) << 11) | ((g & 63) << 5) | (b & 31)
            out.append((pa, pc))
    return out[:npix]


def decode(data):
    """Returns (w, h, alpha_flag, tiled, list of (a, c565)) row-major."""
    assert data[:2] == b'PA'
    alpha = data[3] == 1
    w, h = struct.unpack_from('<HH', data, 4)
    tile, esize, step = data[8], data[9] & 0x0F, struct.unpack_from('<H', data, 10)[0]
    if tile:
        tx_n, ty_n = (w + 28) // 30, (h + 28) // 30
        nblocks = tx_n * ty_n
    else:
        nblocks = h
    count = nblocks + 1
    ents = []
    p = 16
    for i in range(count):
        e = int.from_bytes(data[p:p + esize], 'little', signed=True)
        ents.append(e + i * step); p += esize
    base = p
    pix = [(0, 0)] * (w * h)
    if not tile:
        for y in range(h):
            row = _decode_block(data, base + ents[y], base + ents[y + 1], w, alpha)
            pix[y * w:y * w + len(row)] = row
    else:
        k = 0
        for ty in range(ty_n):
            for tx in range(tx_n):
                blk = _decode_block(data, base + ents[k], base + ents[k + 1], 961, alpha); k += 1
                for r in range(31):
                    yy = ty * 30 + r
                    if yy >= h:
                        break
                    for c in range(31):
                        xx = tx * 30 + c
                        if xx < w and r * 31 + c < len(blk):
                            pix[yy * w + xx] = blk[r * 31 + c]
    return w, h, alpha, bool(tile), pix


def to_rgba(pix, alpha):
    out = bytearray(len(pix) * 4)
    for i, (a, c) in enumerate(pix):
        r, g, b = (c >> 11) & 31, (c >> 5) & 63, c & 31
        out[i * 4:i * 4 + 4] = bytes(((r * 527 + 23) >> 6, (g * 259 + 33) >> 6, (b * 527 + 23) >> 6, a if alpha else 255))
    return bytes(out)
