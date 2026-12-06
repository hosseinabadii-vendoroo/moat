"""Render build/icons/<size>.png from the same shape as build/icon.svg (PIL only)."""
import os

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
S = 2048  # draw big, then shrink for smooth edges


def bezier(p0: tuple, p1: tuple, p2: tuple, p3: tuple, n: int = 40) -> list[tuple]:
    out = []
    for i in range(1, n + 1):
        t = i / n
        a, b, c, d = (1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3
        out.append((a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]))
    return out


def main() -> None:
    k = S / 512
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([16 * k, 16 * k, 496 * k, 496 * k], radius=108 * k, fill='#2f6fd6')
    # Shield path in a 24-unit box: M12 3 l8 3 v6 c0 5 -3.5 8 -8 9 c-4.5 -1 -8 -4 -8 -9 V6 z
    pts = [(12, 3), (20, 6), (20, 12)]
    pts += bezier((20, 12), (20, 17), (16.5, 20), (12, 21))
    pts += bezier((12, 21), (7.5, 20), (4, 17), (4, 12))
    pts += [(4, 6), (12, 3)]
    u = 16 * k
    poly = [((64 * k) + x * u, (64 * k) + y * u) for x, y in pts]
    w = round(1.9 * u)
    d.line(poly + [poly[1]], fill='white', width=w, joint='curve')
    for x, y in (poly[0], poly[2], poly[-2]):
        d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill='white')
    os.makedirs(os.path.join(HERE, 'icons'), exist_ok=True)
    for size in (16, 32, 48, 64, 128, 256, 512):
        img.resize((size, size), Image.LANCZOS).save(os.path.join(HERE, 'icons', f'{size}x{size}.png'))


if __name__ == '__main__':
    main()
