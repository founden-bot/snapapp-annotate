/** The best of the languages an editor speaks for a wanted one: "de-AT" reads "de", "zh-TW" reads "zh-Hant", anything unknown English. */
export function pickLanguage(wanted: string | undefined, speaks: (language: string) => boolean): string {
  const tag = (wanted || "").replace("_", "-").toLowerCase();
  if (/^zh/.test(tag)) return /hant|tw|hk|mo/.test(tag) ? "zh-Hant" : "zh-Hans";
  if (tag === "pt-br") return "pt-BR";
  const base = tag.split("-")[0];
  if (base === "no" || base === "nn") return "nb";
  if (base === "iw") return "he";
  return speaks(base) ? base : "en";
}
