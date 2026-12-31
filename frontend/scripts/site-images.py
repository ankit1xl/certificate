"""Makes the website's pictures from the originals. Needs Python with Pillow.

    python scripts/site-images.py ../../certificate-images

The folder holds six pictures (png, jpg or webp), each also as <name>-dark for the dark theme: hero-learn, hero-group, hero-verify and closing (16:9, subject on the right),
banner (a 16:9 picture works too, a wide strip is cut from it) and sign-in (portrait 4:5). They replace the files in src/assets/site; colours stay as they are.
A picture with another shape is cut to size: wide ones lose their left side, tall ones their top and bottom.
"""
import sys
from pathlib import Path
from PIL import Image, ImageOps

OUT = Path(__file__).resolve().parent.parent / 'src/assets/site'
WIDE = [('', 1600, 900, 80), ('-s', 800, 450, 34)]  # file ending, width, height, limit in KB
LIGHT = {
    'hero-learn': WIDE, 'hero-group': WIDE, 'hero-verify': WIDE, 'closing': WIDE,
    'banner': [('', 1680, 720, 70), ('-s', 840, 360, 28)],
    'sign-in': [('', 960, 1200, 80)],  # phones show only the form
}

SLOTS = {**LIGHT, **{f'{name}-dark': sizes for name, sizes in LIGHT.items()}}


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    folder, found = Path(sys.argv[1]), {}
    for name in SLOTS:
        files = [f for end in ('png', 'jpg', 'jpeg', 'webp') if (f := folder / f'{name}.{end}').is_file()]
        if not files:
            sys.exit(f'No picture called {name} in {folder}. Nothing was changed.')
        found[name] = files[0]
    OUT.mkdir(parents=True, exist_ok=True)
    for name, sizes in SLOTS.items():
        with Image.open(found[name]) as file:
            source = ImageOps.exif_transpose(file).convert('RGB')
        for ending, width, height, limit in sizes:
            # Which part to keep, from 0 (left, top) to 1 (right, bottom). In the banner the cap and the scroll sit low.
            keep = {'sign-in': (0.5, 0.5), 'banner': (1, 0.76)}.get(name.removesuffix('-dark'), (1, 0.5))
            picture = ImageOps.fit(source, (width, height), Image.LANCZOS, centering=keep)
            target = OUT / f'{name}{ending}.webp'
            for quality in range(84, 35, -4):
                picture.save(target, quality=quality, method=6)
                if target.stat().st_size <= limit * 1024:
                    break
            print(f'{target.name}: {width} x {height}, quality {quality}, {target.stat().st_size / 1024:.0f} KB (from {source.width} x {source.height})')


if __name__ == '__main__':
    main()
