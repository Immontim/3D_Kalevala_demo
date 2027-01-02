/** Yksi arpa rajaa kohti. Iso osuma ei anna kahta arpaa samalla kertaa. */
export interface Warband {
  size: number;
  hp: number;
  next: number;
}

export function considerMercy(group: Warband, hp: number, initial: number, bonus: number, roll = Math.random) {
  if (group.size < 2 || hp <= 0 || hp > initial * group.next) return false;
  // Puolessa hengessä perusmahdollisuus. Uusinnassa lisänä koko joukon
  // menettämät prosenttiyksiköt ensimmäisen kynnyksen jälkeen.
  const extra = group.next === 0.25 ? 100 * (initial / 2 - hp) / group.hp : 0;
  group.next = hp > initial / 4 ? 0.25 : 0;
  return roll() * 100 < Math.min(100, 5 + 10 * (group.size - 1) + bonus + extra);
}
