import { Vector4 } from "three";

// Suonsilmän muoto yhdessä paikassa: vesi, sammalreuna sekä maahan ja varpuihin
// leikattava aukko käyttävät samaa rantaviivaa.

/** Avoin suonsilmä: x, pinnan korkeus, z ja avautumisen vaihe 0..1 (0 = ei aukkoa). */
export const bogHole = { value: new Vector4() };

/** Rantaviivan etäisyys keskeltä (m) suunnassa a = atan2(z, x). */
export function bogShore(a: number): number {
  return 1.3 + 0.11 * Math.sin(2 * a + 0.6) + 0.07 * Math.sin(3 * a + 2.1) + 0.045 * Math.sin(5 * a + 4);
}

/** Sama muoto varjostimille. Maa repeää eri suunnista eri tahtiin (bogOpen). */
export const BOG_GLSL = /* glsl */ `
uniform vec4 uBog;
float bogShore(float a) {
  return 1.3 + 0.11 * sin(2.0 * a + 0.6) + 0.07 * sin(3.0 * a + 2.1) + 0.045 * sin(5.0 * a + 4.0);
}
float bogOpen(float a) {
  return clamp(uBog.w * 1.5 - 0.25 - 0.25 * sin(3.0 * a + 1.0) * cos(2.0 * a), 0.0, 1.0);
}
bool inBogHole(vec2 xz) {
  vec2 d = xz - uBog.xz;
  if (uBog.w <= 0.0 || dot(d, d) > 4.0) return false;
  float a = atan(d.y, d.x), open = bogOpen(a);
  // Kesken repeämisen maa aukeaa vähän veden perässä, muuten kapeista raoista näkyisi taivas.
  return length(d) < (bogShore(a) + 0.12) * open - 0.14 * (1.0 - open);
}
`;
