export function defaultLangForCountry(country: string): string {
  const cc = country.toLowerCase();
  const overrides: Record<string, string> = {
    in: "en-IN",
    ph: "en-PH",
    my: "en-MY",
    ae: "en-AE",
    eg: "en-EG",
    pk: "en-PK",
    qa: "en-QA",
    kz: "ru-KZ",
  };
  const region = cc.toUpperCase();
  return (
    overrides[cc] ??
    `${new Intl.Locale(`und-${region}`).maximize().language}-${region}`
  );
}

export function marketLanguage(lang: string, country: string): string {
  const tag = lang.trim().replaceAll("_", "-");
  if (!/^[a-z]{2}(-[a-z]{2})?$/i.test(tag)) return tag;
  const [base, region] = tag.toLowerCase().split("-");
  const aliases: Record<string, string> = { no: "nb", iw: "he", in: "id" };
  return (aliases[base] ?? base) + "-" + (region ?? country).toUpperCase();
}

export function sameLanguage(
  lang: string,
  row: { country: string; lang: string },
) {
  return (
    marketLanguage(lang, row.country).toLowerCase() ===
    marketLanguage(row.lang, row.country).toLowerCase()
  );
}
