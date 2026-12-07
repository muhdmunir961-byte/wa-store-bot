#!/usr/bin/env python3
# handwrite.py — render text as "human writing" on lined paper (for .tulis).
# Usage: python3 handwrite.py <text_file> <output_png> [background_image]
# Font: Kalam-Regular.ttf (OFL, free, handwriting style) in data/fonts/.
# Background: lined paper generated with PIL, or a user-sent image.
import sys, os, textwrap
from PIL import Image, ImageDraw, ImageFont

BASE = os.path.dirname(os.path.abspath(__file__))
FONT = os.path.join(BASE, 'data', 'fonts', 'Kalam-Regular.ttf')

def main():
    text_file, out_png = sys.argv[1], sys.argv[2]
    bg_path = sys.argv[3] if len(sys.argv) > 3 else None
    with open(text_file, encoding='utf-8') as f:
        text = f.read().strip()
    if not text:
        print('EMPTY'); sys.exit(1)
    text = text[:1200]  # cap
    W = 1080
    font = ImageFont.truetype(FONT, 46)
    # wrap text to fit width
    lines = []
    for para in text.split('\n'):
        if not para.strip():
            lines.append('')
            continue
        lines.extend(textwrap.wrap(para, width=32))
    line_h = 78
    H = max(400, 140 + len(lines) * line_h)
    if bg_path and os.path.exists(bg_path):
        img = Image.open(bg_path).convert('RGB')
        img = img.resize((W, max(H, int(W * img.height / img.width))))
        # lighten background so handwriting stays readable
        white = Image.new('RGB', img.size, (255, 255, 255))
        img = Image.blend(img, white, 0.55)
        H = img.height
    else:
        img = Image.new('RGB', (W, H), (255, 253, 240))
        d = ImageDraw.Draw(img)
        # lined paper: blue lines + red margin
        for y in range(100, H, line_h):
            d.line([(60, y), (W - 40, y)], fill=(150, 180, 220), width=2)
        d.line([(90, 0), (90, H)], fill=(220, 130, 130), width=2)
    d = ImageDraw.Draw(img)
    y = 60
    for ln in lines:
        d.text((110, y), ln, font=font, fill=(30, 60, 140))
        y += line_h
        if y > H - 60:
            break
    img.save(out_png, 'PNG')
    print('OK', out_png)

if __name__ == '__main__':
    main()
