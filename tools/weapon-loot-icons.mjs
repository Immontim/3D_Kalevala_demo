// Väijytyksen asesaaliin inventaarioikonit (v08.10): kirves, murtunut miekka, murtunut kirves ja katkennut
// keihäs. Ikonit johdetaan inventory-atlas.png:n miekasta ja keihään varresta, jotta ääriviiva, varjoreunus ja
// värit pysyvät samoina; kirveen terä piirretään samalla paletilla.
// Ajo: bun tools/weapon-loot-icons.mjs  →  assets/map/weapon-loot-atlas.png (96 × 96, 2 × 2 ruutua à 48 px)
import { fileURLToPath } from "node:url";
import { createImage, readPng, writePng } from "./png.mjs";

const T = 48;
const SQ = Math.SQRT1_2;
const atlas = readPng(fileURLToPath(new URL("../assets/map/inventory-atlas.png", import.meta.url)));

// Paletti on poimittu atlaksen miekasta, keihäästä ja kypärästä.
const OUTLINE = [14, 12, 12];
const STEEL = { light: [234, 226, 226], bright: [204, 192, 186], mid: [162, 150, 143], dim: [122, 114, 110], dark: [84, 78, 74] };
const WOOD_BREAK = [214, 168, 112];

function tile(tx, ty) {
  const img = createImage(T, T);
  for (let y = 0; y < T; y++) {
    for (let x = 0; x < T; x++) {
      const s = ((ty + y) * atlas.width + tx + x) * 4, d = (y * T + x) * 4;
      img.data.set(atlas.data.subarray(s, s + 4), d);
    }
  }
  return img;
}

const get = (img, x, y) => {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return [0, 0, 0, 0];
  const i = (y * img.width + x) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]];
};
const set = (img, x, y, c) => {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
  img.data.set(c.length === 4 ? c : [...c, 255], (y * img.width + x) * 4);
};
const solidAt = (img, x, y) => get(img, x, y)[3] >= 200;
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

// Akselikoordinaatit: u kulkee kahvasta kärkeen (oikealle ylös), v sen poikki (oikealle alas).
const toU = (x, y) => (x - y) * SQ;
const toV = (x, y) => (x + y) * SQ;
const toX = (u, v) => (u + v) * SQ;
const toY = (u, v) => (v - u) * SQ;

/** Poistaa vanhan himmeän varjoreunuksen ja piirtää sen uudelleen läpinäkymättömien pikselien ympärille. */
function rehalo(img) {
  const out = createImage(img.width, img.height);
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if (solidAt(img, x, y)) { set(out, x, y, get(img, x, y)); continue; }
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => solidAt(img, x + dx, y + dy)).length;
      const diag = [[1, 1], [-1, 1], [1, -1], [-1, -1]].some(([dx, dy]) => solidAt(img, x + dx, y + dy));
      if (near) set(out, x, y, [4, 4, 6, near > 1 ? 140 : 110]);
      else if (diag) set(out, x, y, [4, 4, 6, 60]);
    }
  }
  return out;
}

/** Ääriviiva: läpinäkymätön pikseli, jonka vieressä on tyhjää, tummuu (vain `inside`-alueella). */
function outlineEdges(img, inside, color = OUTLINE) {
  const copy = createImage(img.width, img.height);
  copy.data.set(img.data);
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if (!inside(x, y) || !solidAt(img, x, y)) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !solidAt(img, x + dx, y + dy))) set(copy, x, y, color);
    }
  }
  return copy;
}

/**
 * Katkaisee esineen akselin kohdasta `cut` sahalaitaisesti ja siirtää kärkipalaa kokonaisilla pikseleillä
 * (kääntäminen sotkisi pikseligrafiikan). `splinter` lisää varren katkoon vaaleat säleet.
 */
function breakItem(src, { cut, shift: [sx, sy], jag = 1, splinter = false }) {
  const isTip = (x, y) => {
    const u = toU(x + 0.5, y + 0.5), v = toV(x + 0.5, y + 0.5);
    return u > cut + (Math.floor(v) % 2 ? jag : -jag);
  };
  const out = createImage(T, T);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    if (solidAt(src, x, y) && !isTip(x, y)) set(out, x, y, get(src, x, y));
  }
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    if (solidAt(src, x, y) && isTip(x, y)) set(out, x + sx, y + sy, get(src, x, y));
  }
  const nearCut = (x, y) => Math.abs(toU(x + 0.5, y + 0.5) - cut) < 2.2
    || Math.abs(toU(x - sx + 0.5, y - sy + 0.5) - cut) < 2.2;
  const result = outlineEdges(out, nearCut);
  if (splinter) {
    // Säleet: katkon reunimmaiset puupikselit vaaleiksi.
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      if (!solidAt(result, x, y) || !nearCut(x, y)) continue;
      const c = get(result, x, y);
      if (c[0] > 100 && c[0] > c[2] + 40) set(result, x, y, mix(c, WOOD_BREAK, 0.7));
    }
  }
  return rehalo(result);
}

/** Monikulmion peitto 4 × 4 -ylinäytteistyksellä (pisteet kuvakoordinaateissa). */
function polygonCoverage(points, x, y) {
  let hits = 0;
  for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) {
    const px = x + (sx + 0.5) / 4, py = y + (sy + 0.5) / 4;
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i], [xj, yj] = points[j];
      if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) hits++;
  }
  return hits / 16;
}

/** Ehjä kirves: keihään varsi lyhennettynä ja parrakas terä varren yläpäähän. */
function axe() {
  const spear = tile(48, 48);
  const top = 9;              // varren yläpää akselilla (siirron jälkeen)
  const axisV = 34.6;         // varren keskilinja
  const img = createImage(T, T);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    // Varsi siirretään pikselin oikealle ylös, jotta terälle jää tilaa vasempaan yläkulmaan.
    if (solidAt(spear, x, y) && toU(x + 1.5, y - 0.5) < top + 1) set(img, x + 1, y - 1, get(spear, x, y));
  }
  // Terä akselikoordinaateissa: kohti pienenevää v:tä eli vasemmalle ylös.
  const shape = [
    [top + 2.0, axisV + 2.6], [top - 3.6, axisV + 2.6],                 // hamara varren takana
    [top - 3.6, axisV - 2.4], [top - 5.4, axisV - 5.6],                 // kaula ja parran sisäkaari
    [top - 8.6, axisV - 8.0], [top - 10.4, axisV - 10.4],               // parran kärki
    [top - 7.6, axisV - 11.6], [top - 3.4, axisV - 12.2],               // kaareva terä
    [top + 0.8, axisV - 11.8], [top + 3.0, axisV - 10.6],
    [top + 1.4, axisV - 7.2], [top + 1.6, axisV - 4.0], [top + 2.0, axisV - 2.4],
  ].map(([u, v]) => [toX(u, v), toY(u, v)]);
  const head = createImage(T, T);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    if (polygonCoverage(shape, x, y) < 0.5) continue;
    const u = toU(x + 0.5, y + 0.5), v = toV(x + 0.5, y + 0.5);
    const out = (axisV - 2.4 - v) / 9.6;                              // 0 kaulalla, 1 terällä
    let c = out < 0.2 ? STEEL.dim : out < 0.5 ? STEEL.mid : STEEL.bright;
    if (u - (top - 3.4) > 2.6 && out < 0.75) c = mix(c, STEEL.dark, 0.3);   // yläreunan varjo
    if (v > axisV - 2.5) c = STEEL.dark;                             // silmä ja hamara
    set(head, x, y, c);
  }
  // Hiottu terä: vaalea kaista ääriviivan sisäpuolelle.
  const edged = outlineEdges(head, () => true);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    if (!solidAt(edged, x, y)) continue;
    const c = get(edged, x, y);
    const v = toV(x + 0.5, y + 0.5);
    const edgeNext = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => get(edged, x + dx, y + dy)[0] === OUTLINE[0]);
    if (c[0] !== OUTLINE[0] && edgeNext && v < axisV - 9.4) set(edged, x, y, STEEL.light);
    if (solidAt(edged, x, y)) set(img, x, y, get(edged, x, y));
  }
  // Niitti silmässä.
  set(img, Math.round(toX(top - 0.8, axisV) - 0.5), Math.round(toY(top - 0.8, axisV) - 0.5), STEEL.light);
  return rehalo(img);
}

const sword = tile(144, 0);
const spear = tile(48, 48);
const axeIcon = axe();

const icons = [
  axeIcon,
  breakItem(sword, { cut: 3.5, shift: [4, 0], jag: 0.6 }),
  breakItem(axeIcon, { cut: -8, shift: [4, 0], splinter: true }),
  breakItem(spear, { cut: -4, shift: [4, 0], splinter: true }),
];

const out = createImage(T * 2, T * 2);
icons.forEach((icon, i) => {
  const ox = (i % 2) * T, oy = Math.floor(i / 2) * T;
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) set(out, ox + x, oy + y, get(icon, x, y));
});
const target = fileURLToPath(new URL("../assets/map/weapon-loot-atlas.png", import.meta.url));
writePng(target, out);
console.log(`kirjoitettu ${target}`);
