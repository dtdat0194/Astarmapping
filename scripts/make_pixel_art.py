#!/usr/bin/env python3
"""Draw the original pixel-art king and category icons.

Requires Pillow. The site itself does not: it uses the PNG files this script writes.
Art is drawn from scratch here. It is not traced from any film still or logo.
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ICON_DIR = ROOT / "assets" / "icons"
SCALE = 3

PALETTE = {
    "K": (43, 33, 24, 255),
    "Y": (255, 208, 54, 255),
    "H": (255, 238, 168, 255),
    "C": (240, 164, 20, 255),
    "J": (220, 52, 48, 255),
    "B": (47, 104, 214, 255),
    "D": (28, 66, 158, 255),
    "L": (176, 228, 242, 255),
    "W": (255, 248, 236, 255),
    "P": (36, 28, 22, 255),
    "M": (122, 62, 36, 255),
    "R": (244, 150, 166, 255),
    "N": (244, 244, 244, 255),
    "G": (58, 168, 72, 255),
    "E": (24, 112, 52, 255),
    "T": (236, 196, 140, 255),
    "S": (112, 68, 36, 255),
    "O": (240, 132, 36, 255),
    "F": (92, 88, 82, 255),
    "U": (255, 220, 70, 255),
    "Q": (96, 62, 28, 255),
    "Z": (43, 33, 24, 80),
    "A": (168, 214, 255, 255),
}


def blank(width, height):
    return [["." for _ in range(width)] for _ in range(height)]


def setp(grid, x, y, color):
    if 0 <= x < len(grid[0]) and 0 <= y < len(grid):
        grid[y][x] = color


def rect(grid, x, y, width, height, color):
    for yy in range(y, y + height):
        for xx in range(x, x + width):
            setp(grid, xx, yy, color)


def stroke(grid, x, y, width, height, fill, outline="K"):
    rect(grid, x, y, width, height, outline)
    if width > 2 and height > 2:
        rect(grid, x + 1, y + 1, width - 2, height - 2, fill)


def shadow(grid):
    width = len(grid[0])
    y = len(grid) - 1
    rect(grid, 4, y, width - 8, 1, "Z")


def render(grid, scale):
    height = len(grid)
    width = len(grid[0])
    image = Image.new("RGBA", (width * scale, height * scale), (0, 0, 0, 0))
    pixels = image.load()
    for y, row in enumerate(grid):
        for x, color in enumerate(row):
            rgba = PALETTE.get(color)
            if not rgba:
                continue
            for dy in range(scale):
                for dx in range(scale):
                    pixels[x * scale + dx, y * scale + dy] = rgba
    return image


def king_bob():
    """Yellow crowned figure with goggles, overalls, and a banana.

    Proportions, crown, and pose are original. This is not a copy of a film frame.
    """
    g = blank(40, 46)
    # Legs and shoes sit behind the coat.
    stroke(g, 13, 34, 6, 6, "Y")
    stroke(g, 21, 34, 6, 6, "Y")
    rect(g, 12, 39, 8, 3, "K")
    rect(g, 20, 39, 8, 3, "K")
    rect(g, 13, 40, 6, 1, "F")
    rect(g, 21, 40, 6, 1, "F")
    # Coat.
    stroke(g, 11, 24, 18, 12, "B")
    rect(g, 13, 25, 3, 8, "D")
    rect(g, 24, 25, 3, 8, "D")
    rect(g, 17, 28, 2, 2, "N")
    rect(g, 21, 28, 2, 2, "N")
    rect(g, 18, 31, 4, 3, "D")
    # Arms.
    stroke(g, 5, 25, 6, 8, "Y")
    stroke(g, 29, 25, 5, 7, "Y")
    # Banana in the figure's left hand (image right): a short curve with a brown tip.
    for x, y, color in (
        (36, 27, "Q"), (37, 27, "Q"),
        (34, 28, "U"), (35, 28, "Y"), (36, 28, "Y"),
        (33, 29, "U"), (34, 29, "Y"), (35, 29, "Y"),
        (33, 30, "K"),
    ):
        setp(g, x, y, color)
    # Head, slightly wider than the coat.
    stroke(g, 9, 8, 22, 17, "Y")
    rect(g, 11, 10, 5, 3, "H")
    # Goggles.
    rect(g, 11, 14, 18, 6, "P")
    stroke(g, 12, 15, 7, 4, "L")
    stroke(g, 21, 15, 7, 4, "L")
    rect(g, 15, 16, 2, 2, "P")
    rect(g, 23, 16, 2, 2, "P")
    # Smile and cheeks.
    rect(g, 16, 21, 8, 1, "M")
    rect(g, 15, 20, 1, 1, "M")
    rect(g, 24, 20, 1, 1, "M")
    rect(g, 12, 20, 2, 1, "R")
    rect(g, 26, 20, 2, 1, "R")
    # Crown sits on the head, with three points and three gems.
    rect(g, 12, 2, 4, 7, "C")
    rect(g, 18, 1, 4, 8, "C")
    rect(g, 24, 2, 4, 7, "C")
    rect(g, 11, 7, 18, 3, "C")
    rect(g, 11, 7, 18, 1, "K")
    rect(g, 12, 2, 1, 6, "K")
    rect(g, 15, 2, 1, 5, "K")
    rect(g, 18, 1, 1, 6, "K")
    rect(g, 21, 1, 1, 6, "K")
    rect(g, 24, 2, 1, 5, "K")
    rect(g, 27, 2, 1, 6, "K")
    rect(g, 13, 8, 2, 2, "J")
    rect(g, 19, 8, 2, 2, "A")
    rect(g, 25, 8, 2, 2, "G")
    rect(g, 14, 43, 12, 1, "Z")
    return g


def crown_icon():
    g = blank(16, 16)
    rect(g, 2, 4, 3, 7, "C")
    rect(g, 6, 2, 4, 9, "C")
    rect(g, 11, 4, 3, 7, "C")
    rect(g, 2, 10, 12, 3, "C")
    rect(g, 2, 10, 12, 1, "K")
    rect(g, 2, 4, 1, 9, "K")
    rect(g, 13, 4, 1, 9, "K")
    rect(g, 6, 2, 1, 8, "K")
    rect(g, 9, 2, 1, 8, "K")
    rect(g, 4, 11, 2, 2, "J")
    rect(g, 7, 11, 2, 2, "A")
    rect(g, 10, 11, 2, 2, "G")
    return g


def museum():
    g = blank(16, 16)
    rect(g, 7, 1, 2, 1, "J")
    rect(g, 5, 2, 6, 1, "J")
    rect(g, 3, 3, 10, 2, "T")
    stroke(g, 2, 5, 12, 8, "T")
    for x in (3, 6, 9, 12):
        rect(g, x, 6, 1, 6, "W")
    rect(g, 7, 8, 2, 5, "S")
    shadow(g)
    return g


def restaurant():
    g = blank(16, 16)
    stroke(g, 3, 4, 10, 8, "W")
    rect(g, 6, 6, 4, 4, "O")
    rect(g, 7, 7, 2, 2, "Y")
    rect(g, 1, 5, 1, 6, "F")
    rect(g, 14, 5, 1, 6, "N")
    rect(g, 1, 4, 1, 1, "F")
    rect(g, 14, 4, 1, 1, "K")
    shadow(g)
    return g


def cafe():
    g = blank(16, 16)
    rect(g, 4, 0, 2, 2, "A")
    rect(g, 8, 1, 2, 2, "A")
    stroke(g, 2, 5, 8, 6, "W")
    rect(g, 3, 6, 6, 2, "S")
    rect(g, 10, 6, 2, 1, "K")
    rect(g, 11, 7, 2, 2, "K")
    rect(g, 10, 9, 2, 1, "K")
    rect(g, 1, 11, 11, 1, "K")
    rect(g, 2, 12, 9, 1, "T")
    shadow(g)
    return g


def christmas_market():
    g = blank(16, 16)
    rect(g, 7, 1, 2, 2, "Y")
    rect(g, 6, 2, 4, 1, "G")
    rect(g, 5, 3, 6, 2, "G")
    rect(g, 7, 5, 2, 2, "S")
    rect(g, 2, 7, 12, 2, "J")
    rect(g, 2, 8, 2, 1, "W")
    rect(g, 6, 8, 2, 1, "W")
    rect(g, 10, 8, 2, 1, "W")
    stroke(g, 3, 9, 10, 4, "S")
    shadow(g)
    return g


def shop():
    g = blank(16, 16)
    rect(g, 5, 2, 2, 3, "J")
    rect(g, 9, 2, 2, 3, "J")
    stroke(g, 3, 4, 10, 8, "W")
    rect(g, 6, 7, 4, 3, "Y")
    shadow(g)
    return g


def park():
    g = blank(16, 16)
    rect(g, 7, 8, 2, 5, "S")
    rect(g, 4, 4, 8, 5, "G")
    rect(g, 5, 2, 6, 3, "G")
    rect(g, 3, 6, 2, 2, "E")
    rect(g, 11, 5, 2, 3, "E")
    rect(g, 2, 12, 4, 2, "G")
    rect(g, 10, 12, 4, 2, "E")
    shadow(g)
    return g


def viewpoint():
    g = blank(16, 16)
    rect(g, 12, 1, 3, 3, "Y")
    rect(g, 1, 9, 6, 4, "B")
    rect(g, 2, 7, 4, 2, "A")
    rect(g, 3, 5, 2, 2, "A")
    rect(g, 6, 10, 8, 3, "E")
    rect(g, 7, 8, 6, 2, "G")
    rect(g, 8, 6, 4, 2, "G")
    rect(g, 9, 4, 2, 2, "G")
    rect(g, 10, 2, 1, 3, "K")
    rect(g, 11, 2, 2, 2, "J")
    shadow(g)
    return g


def neighborhood():
    g = blank(16, 16)
    stroke(g, 1, 7, 5, 6, "T")
    rect(g, 2, 5, 3, 2, "J")
    rect(g, 2, 9, 1, 2, "A")
    stroke(g, 6, 5, 5, 8, "W")
    rect(g, 7, 3, 3, 2, "O")
    rect(g, 8, 8, 1, 2, "A")
    stroke(g, 11, 8, 4, 5, "T")
    rect(g, 12, 6, 2, 2, "J")
    shadow(g)
    return g


def food_stall():
    g = blank(16, 16)
    stroke(g, 2, 6, 12, 5, "T")
    rect(g, 4, 8, 8, 2, "O")
    rect(g, 6, 7, 4, 1, "Y")
    rect(g, 3, 11, 10, 2, "S")
    shadow(g)
    return g


def market():
    g = blank(16, 16)
    rect(g, 2, 3, 12, 3, "J")
    rect(g, 2, 4, 3, 1, "W")
    rect(g, 7, 4, 3, 1, "W")
    rect(g, 4, 6, 2, 2, "J")
    rect(g, 7, 6, 2, 2, "Y")
    rect(g, 10, 6, 2, 2, "G")
    stroke(g, 2, 8, 12, 4, "S")
    shadow(g)
    return g


def airport():
    g = blank(16, 16)
    rect(g, 2, 8, 10, 2, "W")
    rect(g, 11, 7, 3, 2, "A")
    rect(g, 5, 6, 4, 2, "J")
    rect(g, 5, 10, 4, 2, "J")
    rect(g, 1, 8, 2, 2, "F")
    rect(g, 12, 6, 2, 1, "W")
    shadow(g)
    return g


def square():
    g = blank(16, 16)
    for y in range(3, 13):
        for x in range(3, 13):
            g[y][x] = "T" if (x + y) % 2 == 0 else "W"
    stroke(g, 6, 6, 4, 4, "A")
    rect(g, 7, 7, 2, 2, "B")
    shadow(g)
    return g


def bridge():
    g = blank(16, 16)
    rect(g, 1, 9, 14, 4, "A")
    rect(g, 2, 10, 12, 2, "B")
    rect(g, 1, 7, 14, 2, "T")
    rect(g, 3, 5, 2, 3, "T")
    rect(g, 7, 4, 2, 4, "T")
    rect(g, 11, 5, 2, 3, "T")
    rect(g, 4, 8, 2, 2, "A")
    rect(g, 10, 8, 2, 2, "A")
    shadow(g)
    return g


def palace():
    g = blank(16, 16)
    stroke(g, 1, 6, 4, 7, "T")
    stroke(g, 11, 6, 4, 7, "T")
    stroke(g, 4, 8, 8, 5, "W")
    rect(g, 2, 4, 2, 2, "J")
    rect(g, 12, 4, 2, 2, "J")
    rect(g, 2, 3, 1, 2, "K")
    rect(g, 13, 3, 1, 2, "K")
    rect(g, 7, 10, 2, 3, "S")
    rect(g, 5, 9, 1, 2, "A")
    rect(g, 10, 9, 1, 2, "A")
    shadow(g)
    return g


def library():
    g = blank(16, 16)
    stroke(g, 1, 4, 6, 8, "B")
    stroke(g, 9, 4, 6, 8, "J")
    rect(g, 6, 5, 4, 7, "W")
    rect(g, 7, 6, 2, 1, "F")
    rect(g, 7, 8, 2, 1, "F")
    rect(g, 7, 10, 2, 1, "F")
    shadow(g)
    return g


def cathedral():
    g = blank(16, 16)
    rect(g, 7, 1, 2, 3, "F")
    rect(g, 6, 3, 4, 2, "T")
    rect(g, 5, 5, 6, 2, "T")
    stroke(g, 4, 7, 8, 6, "T")
    rect(g, 7, 8, 2, 2, "A")
    rect(g, 7, 10, 2, 3, "S")
    rect(g, 6, 1, 1, 1, "K")
    shadow(g)
    return g


def landmark():
    g = blank(16, 16)
    stroke(g, 3, 4, 10, 9, "W")
    rect(g, 3, 4, 3, 2, "O")
    rect(g, 6, 3, 4, 2, "J")
    rect(g, 10, 5, 3, 2, "Y")
    rect(g, 5, 8, 2, 2, "A")
    rect(g, 9, 9, 2, 2, "G")
    rect(g, 7, 11, 2, 2, "S")
    shadow(g)
    return g


def event():
    g = blank(16, 16)
    rect(g, 3, 9, 3, 2, "P")
    rect(g, 8, 8, 3, 2, "P")
    rect(g, 5, 3, 1, 7, "P")
    rect(g, 10, 2, 1, 7, "P")
    rect(g, 6, 3, 3, 2, "P")
    rect(g, 11, 2, 3, 2, "P")
    shadow(g)
    return g


def activity():
    g = blank(16, 16)
    rect(g, 1, 6, 6, 3, "S")
    rect(g, 6, 4, 3, 3, "S")
    rect(g, 8, 3, 2, 2, "S")
    rect(g, 7, 5, 1, 1, "P")
    rect(g, 2, 9, 1, 3, "P")
    rect(g, 5, 9, 1, 3, "P")
    stroke(g, 9, 7, 5, 4, "C")
    rect(g, 10, 11, 1, 2, "K")
    rect(g, 12, 11, 1, 2, "K")
    shadow(g)
    return g


def attraction():
    g = blank(16, 16)
    stroke(g, 3, 3, 10, 10, "J")
    rect(g, 5, 3, 1, 10, "W")
    rect(g, 7, 5, 2, 2, "Y")
    rect(g, 6, 6, 4, 1, "Y")
    rect(g, 7, 4, 1, 4, "Y")
    rect(g, 8, 8, 3, 1, "W")
    rect(g, 8, 10, 3, 1, "W")
    shadow(g)
    return g


def train_station():
    g = blank(16, 16)
    rect(g, 1, 4, 14, 2, "J")
    rect(g, 3, 3, 2, 1, "J")
    rect(g, 11, 3, 2, 1, "J")
    stroke(g, 2, 6, 12, 6, "T")
    rect(g, 4, 7, 2, 2, "A")
    rect(g, 10, 7, 2, 2, "A")
    rect(g, 7, 8, 2, 4, "S")
    rect(g, 1, 13, 14, 1, "F")
    rect(g, 2, 12, 2, 1, "Y")
    rect(g, 7, 12, 2, 1, "Y")
    rect(g, 12, 12, 2, 1, "Y")
    shadow(g)
    return g


def cable_car():
    g = blank(16, 16)
    rect(g, 1, 2, 14, 1, "F")
    rect(g, 7, 3, 2, 3, "F")
    stroke(g, 4, 6, 8, 6, "J")
    rect(g, 5, 7, 2, 2, "A")
    rect(g, 9, 7, 2, 2, "A")
    rect(g, 6, 10, 4, 1, "K")
    shadow(g)
    return g


def hotel():
    g = blank(16, 16)
    rect(g, 6, 1, 4, 2, "J")
    rect(g, 7, 0, 2, 1, "Y")
    rect(g, 2, 3, 12, 2, "J")
    stroke(g, 3, 5, 10, 8, "T")
    rect(g, 5, 6, 2, 2, "A")
    rect(g, 9, 6, 2, 2, "A")
    rect(g, 7, 9, 2, 4, "S")
    rect(g, 0, 6, 1, 3, "K")
    rect(g, 0, 8, 3, 2, "Y")
    shadow(g)
    return g


def other():
    g = blank(16, 16)
    stroke(g, 3, 1, 10, 12, "B")
    rect(g, 6, 3, 4, 1, "W")
    rect(g, 9, 4, 1, 2, "W")
    rect(g, 7, 6, 2, 1, "W")
    rect(g, 7, 7, 1, 2, "W")
    rect(g, 7, 10, 2, 1, "W")
    shadow(g)
    return g


ICONS = {
    "museum": museum,
    "restaurant": restaurant,
    "cafe": cafe,
    "christmas-market": christmas_market,
    "shop": shop,
    "park": park,
    "viewpoint": viewpoint,
    "neighborhood": neighborhood,
    "food-stall": food_stall,
    "market": market,
    "airport": airport,
    "square": square,
    "bridge": bridge,
    "palace": palace,
    "library": library,
    "cathedral": cathedral,
    "landmark": landmark,
    "event": event,
    "activity": activity,
    "attraction": attraction,
    "train-station": train_station,
    "cable-car": cable_car,
    "hotel": hotel,
    "other": other,
}


def clouds():
    image = Image.new("RGBA", (420, 72), (0, 0, 0, 0))
    puff = blank(18, 10)
    rect(puff, 3, 3, 12, 5, "W")
    rect(puff, 5, 1, 7, 3, "W")
    rect(puff, 2, 4, 3, 3, "W")
    rect(puff, 13, 4, 3, 3, "W")
    rect(puff, 4, 2, 8, 1, "A")
    cloud = render(puff, 3)
    for x in (8, 160, 300):
        image.alpha_composite(cloud, (x, 10 if x != 160 else 22))
    return image


def contact_sheet(icon_images, king):
    font = ImageFont.load_default()
    cell = 96
    cols = 7
    rows = (len(icon_images) + cols - 1) // cols
    sheet = Image.new("RGBA", (cols * cell, rows * cell + 220), (126, 207, 245, 255))
    draw = ImageDraw.Draw(sheet)
    for index, (name, image) in enumerate(icon_images):
        x = (index % cols) * cell + 16
        y = (index // cols) * cell + 8
        sheet.alpha_composite(image, (x, y))
        draw.text((x, y + 52), name, fill=(43, 33, 24, 255), font=font)
    sheet.alpha_composite(king, (16, rows * cell + 20))
    return sheet


def main():
    ICON_DIR.mkdir(parents=True, exist_ok=True)
    icon_images = []
    for name, builder in ICONS.items():
        image = render(builder(), SCALE)
        image.save(ICON_DIR / f"{name}.png")
        icon_images.append((name, image))
    king = render(king_bob(), SCALE)
    king.save(ROOT / "assets" / "king-bob.png")
    render(crown_icon(), 2).save(ROOT / "assets" / "favicon.png")
    clouds().save(ROOT / "assets" / "clouds.png")
    contact_sheet(icon_images, king).save(Path("/tmp/pixel-contact.png"))
    print(f"Wrote {len(icon_images)} icons, King Bob, favicon, and clouds.")


if __name__ == "__main__":
    main()
