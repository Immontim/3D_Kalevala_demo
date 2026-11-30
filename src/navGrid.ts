// Kyläläisten reitinhaku rauhallisissa kohtauksissa (omistajan toive 2026-11-30: emäntä, urho ja pajan
// väki liikkuvat pihalla). Puhdas moduuli: ei Three.js:ää eikä DOM:ia. Kohtaus antaa `free`-tarkistuksen
// (törmäysmaailma ja kuljettava alue), ja tästä saadaan esteiden ohi kulkeva murtoviiva.
//
// Ruudukko on karkea (oletus 0,8 m): solmut ovat vapaita ruudukkopisteitä, kaaret kulkevat
// naapureihin, ja A*:n tulos oiotaan näkyvyyden mukaan, jotta hahmo kävelee suoraan eikä porrasta.

export interface Point { x: number; z: number }

export interface NavSpec {
  minX: number; maxX: number; minZ: number; maxZ: number;
  /** Ruudukon väli (m). */
  cell?: number;
  /** Mahtuuko hahmo seisomaan pisteessä. */
  free: (x: number, z: number) => boolean;
  /** Janan tarkistusväli (m). */
  sample?: number;
}

export class NavGrid {
  readonly nodes: Point[] = [];
  private readonly edges: number[][] = [];
  private readonly cell: number;
  private readonly sample: number;
  private readonly cols: number;
  private readonly index = new Map<number, number>();

  constructor(private readonly spec: NavSpec) {
    this.cell = spec.cell ?? 0.8;
    this.sample = spec.sample ?? 0.2;
    this.cols = Math.floor((spec.maxX - spec.minX) / this.cell) + 1;
    const rows = Math.floor((spec.maxZ - spec.minZ) / this.cell) + 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const x = spec.minX + c * this.cell, z = spec.minZ + r * this.cell;
        if (!spec.free(x, z)) continue;
        this.index.set(r * this.cols + c, this.nodes.length);
        this.nodes.push({ x, z });
        this.edges.push([]);
      }
    }
    for (const [key, i] of this.index) {
      const r = Math.floor(key / this.cols), c = key % this.cols;
      // Puolet naapureista riittää: kaari lisätään molempiin suuntiin.
      for (const [dr, dc] of [[0, 1], [1, -1], [1, 0], [1, 1]] as const) {
        if (c + dc < 0 || c + dc >= this.cols) continue;
        const j = this.index.get((r + dr) * this.cols + c + dc);
        if (j === undefined || !this.segmentFree(this.nodes[i], this.nodes[j])) continue;
        this.edges[i].push(j);
        this.edges[j].push(i);
      }
    }
  }

  /** Onko jana vapaa. Päätepisteitä ei tarkisteta: lähtö- ja kohdepiste voivat olla esteen reunalla. */
  segmentFree(a: Point, b: Point): boolean {
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.max(1, Math.ceil(len / this.sample));
    for (let i = 1; i < n; i++) {
      const k = i / n;
      if (!this.spec.free(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k)) return false;
    }
    return true;
  }

  /**
   * Lähin solmu, johon pisteestä näkee suoraan, tai −1. Esteen reunalla oleva piste (esim. hakkuupaikka
   * pölkyn vieressä, jossa hahmon turvaväli osuu pölkkyyn) saa lähimmän solmun, jos se on enintään
   * `edge`-matkan päässä: viimeinen lyhyt pätkä saa hipaista esteen turvaväliä.
   */
  private attach(p: Point, edge = this.cell * 1.2): number {
    const reach = this.cell * 4;
    const near: [number, number][] = [];
    this.nodes.forEach((n, i) => {
      const d = Math.hypot(n.x - p.x, n.z - p.z);
      if (d <= reach) near.push([d, i]);
    });
    near.sort((a, b) => a[0] - b[0]);
    for (const [, i] of near) if (this.segmentFree(p, this.nodes[i])) return i;
    return near.length && near[0][0] <= edge ? near[0][1] : -1;
  }

  /**
   * Reitti pisteestä toiseen ilman lähtöpistettä: viimeinen piste on `to`. Palauttaa null, jos reittiä
   * ei ole. Suora näköyhteys antaa suoraan `[to]`.
   */
  path(from: Point, to: Point): Point[] | null {
    if (this.segmentFree(from, to)) return [{ x: to.x, z: to.z }];
    const s = this.attach(from), t = this.attach(to);
    if (s < 0 || t < 0) return null;
    const chain = this.astar(s, t);
    if (!chain) return null;
    const points: Point[] = [from, ...chain.map((i) => this.nodes[i]), to];
    // Oiotaan: jokaisesta pisteestä hypätään kauimmaiseen, johon näkee suoraan.
    const out: Point[] = [];
    let at = 0;
    while (at < points.length - 1) {
      let next = points.length - 1;
      // Esteen reunalla olevaan päätepisteeseen ei ole vapaata suoraa janaa, joten viimeinen solmu jää reitille.
      while (next > at + 1 && !this.segmentFree(points[at], points[next])) next--;
      out.push({ x: points[next].x, z: points[next].z });
      at = next;
    }
    return out;
  }

  private astar(start: number, goal: number): number[] | null {
    const g = new Map<number, number>([[start, 0]]);
    const came = new Map<number, number>();
    const open = new Set<number>([start]);
    const h = (i: number) => Math.hypot(this.nodes[i].x - this.nodes[goal].x, this.nodes[i].z - this.nodes[goal].z);
    const f = new Map<number, number>([[start, h(start)]]);
    while (open.size) {
      let cur = -1, best = Infinity;
      for (const i of open) { const v = f.get(i)!; if (v < best) { best = v; cur = i; } }
      if (cur === goal) {
        const chain = [cur];
        while (came.has(chain[0])) chain.unshift(came.get(chain[0])!);
        return chain;
      }
      open.delete(cur);
      for (const j of this.edges[cur]) {
        const step = Math.hypot(this.nodes[cur].x - this.nodes[j].x, this.nodes[cur].z - this.nodes[j].z);
        const cand = g.get(cur)! + step;
        if (cand >= (g.get(j) ?? Infinity)) continue;
        came.set(j, cur);
        g.set(j, cand);
        f.set(j, cand + h(j));
        open.add(j);
      }
    }
    return null;
  }
}

/** Murtoviivan pituus pisteestä alkaen. */
export function pathLength(from: Point, path: readonly Point[]): number {
  let len = 0, at = from;
  for (const p of path) { len += Math.hypot(p.x - at.x, p.z - at.z); at = p; }
  return len;
}
