import type { Language } from "./i18n";

const FI = ["", "yksi", "kaksi", "kolme", "neljä", "viisi", "kuusi", "seitsemän", "kahdeksan", "yhdeksän", "kymmenen"];
const EN = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen",
  "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

/** Luku 1–99 sanana puhuttuun repliikkiin. */
export function numberWord(n: number, language: Language): string {
  const tens = Math.floor(n / 10), ones = n % 10;
  if (language === "en") return n < 20 ? EN[n] : EN_TENS[tens] + (ones ? `-${EN[ones]}` : "");
  if (n <= 10) return FI[n];
  return n < 20 ? `${FI[ones]}toista` : `${FI[tens]}kymmentä${FI[ones]}`;
}
