"""Generate SnapCal PWA icons (pure Python, no PIL).

Draws a dark rounded-square-free flat icon: white camera outline with a
75% green calorie ring inside the lens. Renders with 4x supersampling
for clean anti-aliased edges, then writes RGBA PNGs via zlib.
"""

import math
import struct
import zlib
import os

BG = (10, 10, 13, 255)        # #0A0A0D
WHITE = (255, 255, 255, 255)
GREEN = (50, 214, 90, 255)    # #32D65A
DARK = (18, 18, 22, 255)      # lens interior

SS = 4  # supersample factor


def rounded_rect_sd(x, y, cx, cy, hw, hh, r):
    qx = abs(x - cx) - hw + r
    qy = abs(y - cy) - hh + r
    outside = math.hypot(max(qx, 0.0), max(qy, 0.0))
    inside = min(max(qx, qy), 0.0)
    return outside + inside - r


def render(size, art_scale=1.0):
    """Render the icon at `size` px. art_scale shrinks the art (maskable safe zone)."""
    N = size * SS
    s = art_scale

    # Normalized layout (0..1 of icon box), scaled by art_scale around center.
    def nz(v):  # normalized -> scaled offset from center
        return 0.5 + (v - 0.5) * s

    cam_cx, cam_cy = nz(0.50), nz(0.53)
    cam_hw, cam_hh = 0.315 * s, 0.225 * s
    cam_r = 0.085 * s
    stroke = 0.036 * s

    bump_x0, bump_x1 = nz(0.335), nz(0.475)
    bump_y0, bump_y1 = nz(0.275), nz(0.320)

    lens_cx, lens_cy = cam_cx, cam_cy + 0.01 * s
    ring_r = 0.135 * s
    ring_w = 0.042 * s
    dot_r = 0.048 * s

    # Arc: start at top (-90deg), sweep 270deg clockwise (screen coords).
    arc_start = -math.pi / 2
    arc_end = arc_start + 1.5 * math.pi

    px = bytearray(N * N * 4)
    half = stroke / 2
    ring_half = ring_w / 2

    for fy in range(N):
        y = (fy + 0.5) / N
        row_off = fy * N * 4
        dy_ring = y - lens_cy
        for fx in range(N):
            x = (fx + 0.5) / N
            r, g, b, a = BG

            # Camera body stroke
            sd = rounded_rect_sd(x, y, cam_cx, cam_cy, cam_hw, cam_hh, cam_r)
            if abs(sd) <= half:
                r, g, b, a = WHITE

            # Viewfinder bump (filled rounded-ish rect)
            if bump_x0 <= x <= bump_x1 and bump_y0 <= y <= bump_y1:
                r, g, b, a = WHITE

            # Lens ring arc
            dx_ring = x - lens_cx
            dist = math.hypot(dx_ring, dy_ring)
            if abs(dist - ring_r) <= ring_half:
                theta = math.atan2(dy_ring, dx_ring)
                # normalize theta into [arc_start, arc_start + 2pi)
                t = (theta - arc_start) % (2 * math.pi)
                if t <= 1.5 * math.pi:
                    r, g, b, a = GREEN

            # Lens center dot
            if dist <= dot_r:
                r, g, b, a = WHITE

            i = row_off + fx * 4
            px[i] = r
            px[i + 1] = g
            px[i + 2] = b
            px[i + 3] = a

    # Downsample SS x SS box
    out = bytearray(size * size * 4)
    inv = 1.0 / (SS * SS)
    for y in range(size):
        for x in range(size):
            sr = sg = sb = sa = 0
            for sy in range(SS):
                base = ((y * SS + sy) * N + x * SS) * 4
                for sx in range(SS):
                    i = base + sx * 4
                    sr += px[i]
                    sg += px[i + 1]
                    sb += px[i + 2]
                    sa += px[i + 3]
            o = (y * size + x) * 4
            out[o] = int(sr * inv)
            out[o + 1] = int(sg * inv)
            out[o + 2] = int(sb * inv)
            out[o + 3] = int(sa * inv)
    return bytes(out)


def write_png(path, size, rgba):
    def chunk(tag, data):
        c = struct.pack('>I', len(data)) + tag + data
        return c + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = b''.join(b'\x00' + rgba[y * size * 4:(y + 1) * size * 4] for y in range(size))
    ihdr = struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)
    png = (b'\x89PNG\r\n\x1a\n'
           + chunk(b'IHDR', ihdr)
           + chunk(b'IDAT', zlib.compress(raw, 9))
           + chunk(b'IEND', b''))
    with open(path, 'wb') as f:
        f.write(png)


def main():
    out_dir = os.path.join(os.path.dirname(__file__), '..', 'icons')
    os.makedirs(out_dir, exist_ok=True)

    targets = [
        ('icon-192.png', 192, 1.0),
        ('icon-512.png', 512, 1.0),
        ('icon-maskable-512.png', 512, 0.72),
        ('apple-touch-icon.png', 180, 0.92),
    ]
    for name, size, scale in targets:
        rgba = render(size, scale)
        path = os.path.join(out_dir, name)
        write_png(path, size, rgba)
        print(f'wrote {path} ({size}px, scale {scale})')


if __name__ == '__main__':
    main()
