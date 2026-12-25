// Louhen manan laulun säkeet: ne laskeutuvat ruudun yläreunasta ja haihtuvat, ja ruudun reunat tummuvat laulun
// edetessä. Kello tulee pelistä, joten tauko, laulun valinta ja hidastus pysäyttävät myös säkeet.
import { renderVerbatim, type VerbatimText } from "../i18n";
import { MANA_VERSES } from "../manaSong";
import { RUNES } from "./song";

const LIFE = 4.6;
interface Line { el: HTMLElement; age: number; side: number }
let root: HTMLElement | null = null;
let lines: Line[] = [];

function host(): HTMLElement {
  if (root) return root;
  root = document.createElement("div");
  root.id = "manaSong";
  document.body.appendChild(root);
  return root;
}

export function dropManaVerse(index: number) {
  const verse = MANA_VERSES[index];
  if (verse) dropVerse(verse, index);
}

/** Mikä tahansa vihollisen laulama säe (Kourasen pitkä laulu käyttää samaa kuvaa). */
export function dropVerse(verse: VerbatimText, index: number) {
  const el = document.createElement("div");
  el.className = "manaVerse";
  const text = document.createElement("span");
  renderVerbatim(text, verse);
  const rune = (k: number) => {
    const r = document.createElement("i");
    r.setAttribute("aria-hidden", "true");
    r.textContent = RUNES[(index * 3 + k) % RUNES.length];
    return r;
  };
  el.append(rune(1), text, rune(6));
  host().appendChild(el);
  lines.push({ el, age: 0, side: index % 2 ? 1 : -1 });
  place(lines[lines.length - 1]);
}

function place(line: Line) {
  const k = line.age / LIFE;
  const fade = Math.min(1, line.age / 0.5) * Math.min(1, (LIFE - line.age) / 1.1);
  line.el.style.opacity = String(Math.max(0, fade));
  line.el.style.transform = `translate(calc(-50% + ${line.side * (3 + 4 * k)}vw), ${15 + k * 45}vh)`;
}

export function updateManaVerses(dt: number, progress: number) {
  if (!root) return;
  root.style.setProperty("--dark", progress.toFixed(3));
  for (const line of lines) { line.age += dt; place(line); }
  for (const line of lines) if (line.age >= LIFE) line.el.remove();
  lines = lines.filter((line) => line.age < LIFE);
}

export function clearManaVerses() {
  root?.remove();
  root = null;
  lines = [];
}
