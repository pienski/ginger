// Pictures for recipes without a photo: pixel art in the style and colours of the logo.
// Drawn from the recipe itself each time and never stored, so there is nothing to upload,
// back-fill or clean up. The same recipe always gets the same picture.

import type { Protein } from "./protein";
import { fold } from "./search/text";

export interface PlaceholderRecipe {
  id: string;
  title: string | null;
  tags: string[];
  main_protein: Protein | null;
}

// ---- Which dish to draw ----

export type Dish =
  | "fish" | "steak" | "drumstick" | "eggs" | "tofu" | "beans" | "cheese" // by main protein
  | "soup" | "salad" | "pasta" | "cake" | "pie" | "jar" // by words
  | "cloche"; // a covered dish: we don't know what is inside

const DISH_BY_PROTEIN: Record<Protein, Dish> = {
  meat: "steak",
  poultry: "drumstick",
  fish: "fish",
  tofu: "tofu",
  legumes: "beans",
  eggs: "eggs",
  dairy: "cheese",
};

/** Beginnings of words, without diacritics; "$" where a longer word means something else. */
const DISH_BY_WORD: [Dish, RegExp][] = [
  ["jar", /^(dzem|konfitur|powidl|marmolad|przetwor|kiszon|ogorki|pikl|syrop|dressing|win?egret|pesto|sos(y|ie)?$|jams?$|pickle|chutney|sauce|syrup)/],
  ["soup", /^(zup|krem$|rosol|barszcz|zurek|chlodnik|gazpacho|bulion|ramen|gulasz|curry|owsiank|soup|stew|broth|porridge|oatmeal)/],
  ["pie", /^(szarlotk|tart(a|y|e|s)?$|pizz|zapiekank|quiche|galette|pies?$)/],
  ["cake", /^(ciast|torty?$|sernik|babk|piernik|makowiec|brownie|muffin|babeczk|deser|cake|cupcake|dessert)/],
  ["pasta", /^(makaron|spaghetti|pasta$|penne|tagliatelle|lasagn|gnocchi|noodle|klusk)/],
  ["salad", /^(salat|surowk|salad|coleslaw)/],
];

/** The earliest word that names a dish: "Makaron w sosie" is pasta, "Sos do makaronu" a sauce. */
function dishByWords(text: string): Dish | undefined {
  for (const word of fold(text.normalize("NFC").toLowerCase()).split(/[^a-z]+/)) {
    const match = DISH_BY_WORD.find(([, pattern]) => pattern.test(word));
    if (match) return match[0];
  }
}

/** The main protein decides; without one, words in the title and then in the tags. */
export function pickDish({ title, tags, main_protein }: Omit<PlaceholderRecipe, "id">): Dish {
  if (main_protein) return DISH_BY_PROTEIN[main_protein];
  return dishByWords(title ?? "") ?? dishByWords(tags.join(" ")) ?? "cloche";
}

// ---- Drawing ----

const WIDTH = 48;
const HEIGHT = 36;
const TABLE_Y = 24; // where the wall ends
const CX = 24;

// From the logo, plus a herb green.
const GINGER = "#ffb35c";
const AMBER = "#e8923a";
const ORANGE = "#e8692a";
const RUST = "#c04f1c";
const RED = "#d23a2c";
const WINE = "#a82a22";
const PLUM = "#8c2a4a";
const CREAM = "#fff0dd";
const WHITE = "#fffaf3";
const LILAC = "#d5d5e2";
const PINK = "#ff9a86";
const BUTTER = "#ffd98a";
const BROWN = "#6b2f1c";
const DARK = "#2b1315";
const HERB = "#7f9a4e";
const HERB_DARK = "#56713a";

const SCENES = [
  { wall: CREAM, pattern: "#ffe3c0", cloth: [ORANGE, GINGER] },
  { wall: "#ffd9a3", pattern: "#ffcc88", cloth: [RED, CREAM] },
  { wall: LILAC, pattern: "#c6c6d8", cloth: [GINGER, CREAM] },
  { wall: GINGER, pattern: "#ffa444", cloth: [CREAM, RED] },
  { wall: "#ffc9b8", pattern: "#ffb8a3", cloth: [CREAM, ORANGE] },
  { wall: "#7a3a24", pattern: BROWN, cloth: [GINGER, ORANGE] },
  { wall: "#cfd8ae", pattern: "#c0cb9a", cloth: [CREAM, RED] },
];

/** Crockery: main colour, its shaded side, trim. */
const CROCKERY = [
  [RED, WINE, CREAM],
  [ORANGE, RUST, BUTTER],
  [WHITE, LILAC, RED],
  [LILAC, "#b4b4c8", ORANGE],
  [GINGER, AMBER, WHITE],
  [HERB, HERB_DARK, CREAM],
];

type Random = ReturnType<typeof createRandom>;

/** Repeatable random numbers from a text (FNV-1a hash feeding mulberry32). */
function createRandom(seed: string) {
  let state = 2166136261;
  for (let i = 0; i < seed.length; i++) state = Math.imul(state ^ seed.charCodeAt(i), 16777619);
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    chance: (probability: number) => next() < probability,
    int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
    pick: <T,>(list: readonly T[]): T => list[Math.floor(next() * list.length)],
  };
}

type Grid = (string | null)[][];
const emptyGrid = (): Grid => Array.from({ length: HEIGHT }, () => Array(WIDTH).fill(null));

/** Shapes are drawn on a sprite layer, then moved onto the picture with a dark outline. */
class Canvas {
  readonly picture = emptyGrid();
  sprite = emptyGrid();

  dot(x: number, y: number, color: string, grid = this.sprite) {
    const column = Math.round(x);
    const row = Math.round(y);
    if (column >= 0 && row >= 0 && column < WIDTH && row < HEIGHT) grid[row][column] = color;
  }

  rect(x: number, y: number, width: number, height: number, color: string, grid = this.sprite) {
    for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) this.dot(x + i, y + j, color, grid);
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, color: string, where?: (x: number, y: number) => boolean) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const inside = ((x - cx) / (rx + 0.3)) ** 2 + ((y - cy) / (ry + 0.3)) ** 2 <= 1;
        if (inside && (!where || where(x, y))) this.dot(x, y, color);
      }
    }
  }

  /** Recolours pixels already on the sprite. */
  repaint(color: string, where: (x: number, y: number) => boolean) {
    this.sprite.forEach((row, y) => row.forEach((old, x) => { if (old && where(x, y)) row[x] = color; }));
  }

  herbs(xs: number[], y: number) {
    for (const x of xs) {
      this.rect(x, y - 1, 1, 2, HERB);
      this.dot(x + 1, y, HERB_DARK);
    }
  }

  /** Moves the sprite onto the picture. */
  stamp({ outline = true } = {}) {
    const filled = (x: number, y: number) => Boolean(this.sprite[y]?.[x]);
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++) {
        const color = this.sprite[y][x];
        if (color) this.picture[y][x] = color;
        else if (outline && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))) {
          this.picture[y][x] = DARK;
        }
      }
    }
    this.sprite = emptyGrid();
  }
}

function drawRoom(c: Canvas, random: Random, { wall, pattern, cloth }: (typeof SCENES)[number]) {
  const wallpaper = random.pick(["stripes", "dots", "bricks"]);
  const isPattern = (x: number, y: number) => {
    if (wallpaper === "stripes") return x % 8 < 4;
    if (wallpaper === "dots") return x % 6 === y % 6 && x % 3 === 2;
    return y % 6 === 5 || (x + (Math.floor(y / 6) % 2) * 5) % 10 === 0;
  };
  const check = random.pick([3, 4]);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      c.picture[y][x] =
        y < TABLE_Y
          ? isPattern(x, y) ? pattern : wall
          : cloth[(Math.floor(x / check) + Math.floor((y - TABLE_Y) / check)) % 2];
    }
  }
  c.rect(0, TABLE_Y, WIDTH, 1, DARK, c.picture);
}

/** The cat from the logo, looking over the edge of the table. */
function drawCat(c: Canvas, x: number) {
  const y = TABLE_Y - 13;
  c.rect(x, y + 3, 11, 10, GINGER);
  for (let row = 0; row < 3; row++) {
    c.rect(x, y + row, row + 2, 1, GINGER);
    c.rect(x + 9 - row, y + row, row + 2, 1, GINGER);
  }
  for (const ear of [1, 9]) c.dot(x + ear, y + 2, PINK);
  c.rect(x + 5, y + 3, 1, 2, ORANGE);
  for (const stripe of [3, 7]) c.dot(x + stripe, y + 3, ORANGE);
  for (const eye of [2, 7]) {
    c.rect(x + eye, y + 5, 2, 2, DARK);
    c.dot(x + eye, y + 5, "#fff");
  }
  c.rect(x + 4, y + 7, 3, 2, CREAM);
  c.dot(x + 5, y + 7, PINK);
  c.stamp();
  c.rect(0, TABLE_Y, WIDTH, 1, DARK, c.picture);
}

function drawDish(c: Canvas, random: Random, dish: Dish, [main, shade, trim]: string[]) {
  const steam = (bottom: number) => {
    random.pick([[0], [-5, 5], [-6, 0, 6]]).forEach((offset, i) => {
      for (let s = 0; s < 6; s++) {
        c.dot(CX + offset + [0, 1, 1, 0, -1, -1][(s + i) % 6], bottom - s, WHITE, c.picture);
      }
    });
  };
  const plate = () => {
    c.ellipse(CX, 27, 19, 5, shade);
    c.ellipse(CX, 26, 19, 5, WHITE);
    c.ellipse(CX, 26, 14, 3, LILAC);
    c.ellipse(CX, 26, 13, 2, WHITE);
    c.stamp();
  };
  const bowl = (filling: string) => {
    const top = 18;
    c.rect(18, 31, 13, 2, shade);
    c.ellipse(CX, top, 15, 13, main, (_, y) => y >= top);
    c.ellipse(CX, top, 15, 13, shade, (x, y) => y >= top && x > CX + 7 + (top - y) * 0.3);
    const decor = random.pick(["bands", "dots", "slashes"]);
    c.repaint(trim, (x, y) => {
      if (y < top + 5 || y > top + 8) return false;
      if (decor === "bands") return y === top + 6 || y === top + 8;
      if (decor === "dots") return x % 4 === 0 && y % 3 === 0;
      return (x + y) % 6 < 2;
    });
    c.ellipse(CX, top, 15, 4, trim);
    c.ellipse(CX, top, 13, 3, filling);
    c.stamp();
  };

  switch (dish) {
    case "fish": {
      const [skin, belly] = random.pick([[ORANGE, RUST], [LILAC, "#a9a9c0"], [PINK, "#e8705c"]]);
      plate();
      c.ellipse(22, 21, 11, 5, skin);
      c.ellipse(22, 24, 9, 2, belly);
      for (let i = 0; i < 7; i++) c.rect(32 + i, 21 - i * 0.8, 1, 1 + i * 1.6, skin);
      c.rect(17, 18, 1, 6, belly);
      [21, 25, 29].forEach((x, i) => c.rect(x, 18 + (i % 2), 1, 2, WHITE));
      c.dot(14, 20, DARK);
      c.dot(14, 19, "#fff");
      c.stamp();
      c.ellipse(36, 27, 3, 2, BUTTER);
      c.ellipse(36, 27, 1, 1, WHITE);
      c.herbs([11, 13], 27);
      c.stamp();
      break;
    }
    case "steak":
      plate();
      c.ellipse(21, 21, 10, 5, CREAM);
      c.ellipse(29, 23, 7, 4, CREAM);
      c.ellipse(21, 21, 8, 4, RED);
      c.ellipse(28, 23, 6, 3, RED);
      c.ellipse(21, 22, 7, 2, WINE);
      c.rect(24, 18, 2, 6, CREAM);
      c.rect(18, 19, 3, 1, PINK);
      c.stamp();
      c.herbs([36, 38], 26);
      c.ellipse(11, 26, 2, 2, random.pick([ORANGE, RED, BUTTER]));
      c.stamp();
      break;
    case "drumstick":
      plate();
      c.rect(31, 18, 7, 3, WHITE);
      c.ellipse(38, 17, 2, 1, WHITE);
      c.ellipse(38, 21, 2, 1, WHITE);
      c.stamp();
      c.ellipse(21, 20, 10, 6, ORANGE);
      c.ellipse(29, 20, 4, 3, ORANGE);
      c.ellipse(20, 23, 8, 3, RUST);
      c.ellipse(18, 17, 4, 1, GINGER);
      c.rect(14, 18, 2, 2, BUTTER);
      c.stamp();
      c.herbs([10, 12, 36], 27);
      c.stamp();
      break;
    case "cheese":
      plate();
      for (let x = 12; x <= 36; x++) {
        const top = 21 - (x - 12) * 0.42;
        c.rect(x, top, 1, 21.5 - top, "#ffe6a8");
        c.rect(x, 21, 1, 6, GINGER);
      }
      c.rect(36, 11, 1, 16, BUTTER);
      c.ellipse(17, 24, 1.5, 1.5, ORANGE);
      c.ellipse(25, 23, 1, 1, ORANGE);
      c.ellipse(31, 25, 1.6, 1.6, ORANGE);
      c.stamp();
      c.ellipse(39, 27, 2, 2, RED);
      c.herbs([39], 24);
      c.stamp();
      break;
    case "eggs": {
      c.rect(37, 22, 11, 3, BROWN);
      c.stamp();
      c.ellipse(CX, 25, 17, 8, DARK);
      c.ellipse(CX, 23, 17, 7, "#5a4248");
      c.ellipse(CX, 23, 15, 5, "#3d282c");
      c.stamp();
      const two = random.chance(0.6);
      for (const [x, y] of two ? [[17, 22], [30, 24]] : [[24, 23]]) {
        c.ellipse(x, y, two ? 6 : 10, two ? 3 : 4, WHITE);
        c.ellipse(x + 2, y + 1, two ? 6 : 9, 3, WHITE);
        c.ellipse(x, y, 3, 2, GINGER);
        c.ellipse(x, y + 1, 2, 1, ORANGE);
        c.dot(x - 1, y - 1, "#fff");
      }
      c.herbs([12, 24, 35], 21);
      c.stamp({ outline: false });
      steam(12);
      break;
    }
    case "tofu":
      bowl(random.pick([ORANGE, RED, GINGER]));
      for (const [x, y] of [[14, 14], [21, 12], [28, 14], [18, 17], [25, 17]]) {
        c.rect(x, y, 6, 4, BUTTER);
        c.rect(x, y, 6, 2, WHITE);
        c.stamp();
      }
      c.herbs([17, 25, 33], 13);
      c.stamp({ outline: false });
      break;
    case "beans": {
      const top = 16;
      c.rect(4, 19, 40, 3, shade);
      c.stamp();
      c.rect(CX - 15, top, 31, 13, main);
      c.ellipse(CX, top + 13, 15, 2, main);
      c.repaint(shade, (x) => x > 32);
      c.rect(11, 21, 2, 6, trim);
      c.ellipse(CX, top, 15, 4, trim);
      c.ellipse(CX, top, 13, 3, random.pick([ORANGE, GINGER, BUTTER]));
      c.stamp();
      for (let i = 0; i < 9; i++) {
        c.ellipse(13 + i * 2.6, top + [-1, 1, -2][i % 3], 1.4, 0.8, i % 2 ? BROWN : RED);
      }
      c.herbs([18, 28], top - 1);
      c.stamp({ outline: false });
      steam(9);
      break;
    }
    case "soup": {
      const pieces = [RED, WHITE, HERB, ORANGE, BUTTER];
      bowl(random.pick([ORANGE, GINGER, RED, BUTTER, "#a8b86a"]));
      [[14, 18], [19, 17], [24, 19], [29, 17], [33, 18]].forEach(([x, y]) =>
        c.ellipse(x, y, 1.6, 1.2, random.pick(pieces)),
      );
      c.herbs([22, 31], 17);
      c.stamp({ outline: false });
      steam(11);
      break;
    }
    case "salad":
      bowl(HERB_DARK);
      for (const [x, y, color] of [
        [14, 16, HERB], [33, 16, HERB], [20, 14, "#a3b96a"], [28, 14, HERB], [24, 16, "#a3b96a"],
      ] as const) {
        c.ellipse(x, y, 4, 3, color);
        c.rect(x - 1, y, 3, 1, HERB_DARK);
        c.stamp();
      }
      for (const [x, y] of [[17, 17], [24, 13], [31, 17]]) c.ellipse(x, y, 1.6, 1.6, random.pick([RED, ORANGE, BUTTER]));
      c.stamp();
      break;
    case "pasta":
      bowl(GINGER);
      c.ellipse(CX, 16, 12, 4, BUTTER);
      c.repaint(AMBER, (x, y) => (x + [0, 2, 3, 2][y % 4]) % 5 === 0);
      c.stamp();
      c.ellipse(CX, 13, 6, 2, RED);
      c.ellipse(CX + 1, 14, 5, 1, WINE);
      c.herbs([22, 25], 12);
      c.stamp();
      steam(8);
      break;
    case "cake": {
      const [sponge, side] = random.pick([[BUTTER, GINGER], ["#8a4a2c", BROWN], [PINK, "#ea7763"]]);
      c.ellipse(CX, 31, 17, 2, LILAC);
      c.stamp();
      c.rect(12, 16, 24, 14, sponge);
      c.rect(30, 16, 6, 14, side);
      c.rect(12, 25, 18, 1, WHITE);
      c.rect(30, 25, 6, 1, LILAC);
      c.ellipse(CX, 16, 12, 3, WHITE);
      for (let x = 12; x < 36; x += 2) c.rect(x, 17, 2, random.int(1, 4), WHITE);
      c.stamp();
      const berries = random.pick([[RED, ORANGE], [RED, PINK], [PLUM, RED]]);
      [15, 21, 27, 33].forEach((x, i) => c.rect(x - 1, i % 3 ? 13 : 12, 3, 3, berries[i % 2]));
      c.stamp();
      break;
    }
    case "pie": {
      const inside = (x: number, y: number) => ((x - CX) / 15.3) ** 2 + ((y - 21) / 5.3) ** 2 <= 1;
      c.ellipse(CX, 24, 18, 7, shade);
      c.rect(8, 23, 33, 2, main);
      c.stamp();
      c.ellipse(CX, 21, 18, 7, GINGER);
      c.ellipse(CX, 21, 15, 5, random.pick([RED, ORANGE, PLUM]));
      c.repaint(BUTTER, (x, y) => inside(x, y) && ((x + y * 2) % 10 < 2 || (x - y * 2 + 100) % 10 < 2));
      c.repaint(ORANGE, (x, y) => !inside(x, y) && (x + y) % 4 === 0);
      c.stamp();
      steam(11);
      break;
    }
    case "jar": {
      const [jam, jamShade] = random.pick([[RED, WINE], [ORANGE, RUST], [GINGER, AMBER], [PLUM, "#6c1c38"], [HERB, HERB_DARK]]);
      c.rect(15, 13, 18, 18, jam);
      c.rect(14, 15, 20, 15, jam);
      c.repaint(jamShade, (x) => x > 28);
      c.rect(16, 15, 2, 6, "#fff");
      c.stamp();
      c.rect(14, 7, 20, 5, trim === RED ? CREAM : trim);
      c.repaint(RED, (x) => x % 4 >= 2);
      c.stamp();
      c.rect(17, 20, 14, 7, WHITE);
      c.ellipse(CX, 23, 2, 2, jam);
      c.dot(CX, 20, HERB_DARK);
      c.stamp();
      break;
    }
    case "cloche":
      plate();
      c.ellipse(CX, 25, 15, 14, main, (_, y) => y <= 25);
      c.repaint(shade, (x, y) => x > CX + 6 + (25 - y) * -0.2);
      c.rect(9, 24, 31, 2, trim);
      c.rect(14, 16, 2, 5, WHITE);
      c.rect(16, 14, 2, 2, WHITE);
      c.stamp();
      c.ellipse(CX, 9, 2, 1, trim);
      c.stamp();
      break;
  }
}

/** One path per colour, made of the largest rectangles that fit. */
function toSvg(picture: Grid): string {
  const paths = new Map<string, string>();
  const done = picture.map((row) => row.map(() => false));
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      if (done[y][x]) continue;
      const color = picture[y][x]!;
      const free = (column: number, row: number) => picture[row]?.[column] === color && !done[row][column];
      let right = x + 1;
      while (free(right, y)) right++;
      let bottom = y + 1;
      while (Array.from({ length: right - x }, (_, i) => x + i).every((column) => free(column, bottom))) bottom++;
      for (let row = y; row < bottom; row++) done[row].fill(true, x, right);
      const path = `M${x} ${y}h${right - x}v${bottom - y}H${x}z`;
      paths.set(color, (paths.get(color) ?? "") + path);
    }
  }
  const body = Array.from(paths, ([color, d]) => `<path fill='${color}' d='${d}'/>`).join("");
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${WIDTH} ${HEIGHT}' width='960' height='720' shape-rendering='crispEdges'>${body}</svg>`;
}

/** The picture as SVG. Seeded with the id, so renaming a recipe does not change the room. */
export function placeholderSvg(id: string, dish: Dish): string {
  const random = createRandom(id);
  const c = new Canvas();
  const scene = random.pick(SCENES);
  drawRoom(c, random, scene);
  if (random.chance(0.34)) {
    // Some dishes are tall on the right and would hide it there.
    const leftOnly = ["cheese", "drumstick", "fish", "eggs"].includes(dish);
    drawCat(c, leftOnly || random.chance(0.5) ? -1 : 38);
  }
  const crockery = CROCKERY.filter(([main]) => main !== scene.wall && !scene.cloth.includes(main));
  drawDish(c, random, dish, random.pick(crockery));
  return toSvg(c.picture);
}

const CACHE_LIMIT = 300;
const cache = new Map<string, string>();

/** The picture as a data URI for <img src>. */
export function placeholderPhoto(recipe: PlaceholderRecipe): string {
  const dish = pickDish(recipe);
  const key = `${recipe.id}|${dish}`;
  let uri = cache.get(key);
  if (!uri) {
    const svg = placeholderSvg(recipe.id, dish);
    uri = `data:image/svg+xml,${svg.replace(/[#<>]/g, encodeURIComponent)}`;
    if (cache.size >= CACHE_LIMIT) cache.clear();
    cache.set(key, uri);
  }
  return uri;
}
