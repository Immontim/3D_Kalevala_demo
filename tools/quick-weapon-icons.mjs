// Jousen ja nuoliviinen pikselikuvakkeet pikavalintariviä varten.
// Ajo: bun tools/quick-weapon-icons.mjs -> assets/map/quick-weapon-atlas.png (96 x 48)
import { fileURLToPath } from "node:url";
import { createImage, writePng } from "./png.mjs";

const T = 48;
const out = createImage(T * 2, T);
const set = (x, y, color) => {
  if (x < 0 || y < 0 || x >= out.width || y >= out.height) return;
  out.data.set([...color, 255], (y * out.width + x) * 4);
};
const line = (x0, y0, x1, y1, color, width = 1) => {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x0 + (x1 - x0) * i / steps), y = Math.round(y0 + (y1 - y0) * i / steps);
    for (let oy = -width; oy <= width; oy++) for (let ox = -width; ox <= width; ox++) {
      if (ox * ox + oy * oy <= width * width) set(x + ox, y + oy, color);
    }
  }
};

const DARK = [45, 29, 23], WOOD = [132, 76, 37], LIGHT = [207, 151, 77], STRING = [224, 211, 178];
// Jousi: kaareva puu ja jänne, sama diagonaalinen suunta kuin muissa aseikoneissa.
const bow = [[12, 39], [9, 32], [9, 24], [12, 16], [18, 9], [26, 6], [33, 8], [38, 13]];
for (let i = 0; i < bow.length - 1; i++) line(...bow[i], ...bow[i + 1], DARK, 2);
for (let i = 0; i < bow.length - 1; i++) line(...bow[i], ...bow[i + 1], i < 3 ? WOOD : LIGHT, 1);
line(12, 39, 38, 13, DARK, 1); line(13, 38, 37, 14, STRING, 0);

// Nuoliviini ja kolme nuolta toiseen ruutuun.
const ox = T;
line(ox + 17, 39, ox + 14, 18, DARK, 4); line(ox + 17, 39, ox + 14, 18, WOOD, 3);
line(ox + 13, 18, ox + 29, 18, DARK, 2); line(ox + 14, 19, ox + 28, 19, LIGHT, 1);
for (let i = 0; i < 3; i++) {
  const x = ox + 17 + i * 5;
  line(x, 26, x + 8, 7, DARK, 1); line(x + 1, 25, x + 8, 8, STRING, 0);
  line(x + 8, 7, x + 6, 12, LIGHT, 1); line(x + 8, 7, x + 11, 11, LIGHT, 1);
  line(x, 26, x - 2, 22, LIGHT, 1); line(x, 26, x + 3, 24, LIGHT, 1);
}

const target = fileURLToPath(new URL("../assets/map/quick-weapon-atlas.png", import.meta.url));
writePng(target, out);
console.log(`kirjoitettu ${target}`);
