"""Writes the screen-sized WebP copies that src/features/media/storyArt.ts asks for, next to each picture in public/stories.
Run after adding or replacing a picture: python3 scripts/media/story-art-sizes.py (needs Pillow)."""
import re
from pathlib import Path
from PIL import Image

COPY = re.compile(r'-(480|832|960|1472)\.webp$')
for path in sorted((Path(__file__).parents[2] / 'public/stories').glob('*/*')):
    if path.suffix not in ('.jpg', '.png', '.webp') or COPY.search(path.name):
        continue
    image = Image.open(path)
    see_through = image.mode == 'RGBA' and image.getchannel('A').getextrema()[0] < 255
    image = image.convert('RGBA' if see_through else 'RGB')
    for width in ((960, 1472) if image.width > image.height else (480, 832)):
        real = min(width, image.width)  # a small original is never enlarged
        copy = image.resize((real, round(image.height * real / image.width)), Image.LANCZOS)
        copy.save(path.with_name(f'{path.stem}-{width}.webp'), 'WEBP', quality=80, method=6)
