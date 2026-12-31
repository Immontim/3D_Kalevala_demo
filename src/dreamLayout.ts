import type { SceneLayout, Vec2 } from "./sceneLayout";

// Yksi reunaviiva sekä maalle että törmäyksille. Kierre kiertää kuusen myötäpäivään.
// Kolme umpiperää jää kallioiden taakse. Keskellä tasanne kiveä ja kuusta varten.
const outline = [
  [-2,33],[-2,21],[-16,21],[-18,19],[-18,5],[-27,5],[-28,2],[-26,0],[-18,0],
  [-18,-14],[-16,-16],[-10,-16],[-10,-24],[-6,-25],[-6,-16],[25,-16],
  [27,-14],[26,-12],[18,-12],[18,8],[16,10],[2,10],[-2,9],[-2,5],
  [-5,3],[-6,-2],[-4,-6],[2,-7],[6,-4],[6,2],[2,5],[2,6],[14,6],[14,-12],
  [-14,-12],[-14,17],[16,17],[18,19],[18,27],[14,27],[14,21],[2,21],[2,32],
];
export const dreamLayout: SceneLayout = {
  bounds: outline.map(([x,z]) => ({x,z})), exits: [], arena: {x:0,z:30,radius:1},
};
export const dreamStart = {x:0,z:30,yaw:Math.PI};
export const teacher = {x:0,z:-1.6};

// Jokaiselle yksilölle oma polunosuus. Sijoitus vaihtuu myös saman kampanjan uusinnassa.
const dens = [
  [0,22,0,24],[-12,19,-8,19],[-16,3,-16,7],[-16,-10,-16,-7],
  [-5,-14,0,-14],[11,-14,14,-14],[16,-2,16,2],[10,8,7,8],
];
export function dreamDens(random = Math.random): Vec2[] {
  const count = 5 + Math.floor(random()*4);
  const pool = dens.slice();
  return Array.from({length:count}, () => {
    const [x,z,u,v] = pool.splice(Math.floor(random()*pool.length),1)[0];
    const t = random(), side = (random()-0.5)*1.6;
    return {x:x+(u-x)*t+(u===x?side:0),z:z+(v-z)*t+(v===z?side:0)};
  });
}
