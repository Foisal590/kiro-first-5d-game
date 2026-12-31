export type Lang = 'bn' | 'en';
export interface L10n {
  bn: string;
  en: string;
}

let lang: Lang = 'bn';
const listeners: Array<(l: Lang) => void> = [];

export function getLang(): Lang {
  return lang;
}
export function setLang(l: Lang): void {
  lang = l;
  if (typeof document !== 'undefined') document.documentElement.setAttribute('lang', l);
  listeners.forEach((f) => f(l));
}
export function onLang(f: (l: Lang) => void): void {
  listeners.push(f);
}
export function tr(s: L10n | string | undefined): string {
  if (!s) return '';
  if (typeof s === 'string') return s;
  return s[lang] ?? s.en;
}

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
export function num(n: number): string {
  const s = Math.round(n).toLocaleString('en-IN');
  if (lang === 'en') return s;
  return s.replace(/[0-9]/g, (d) => BN_DIGITS[+d]);
}

/** Money label. Written as a word because the ৳ glyph in Hind Siliguri reads like the digit ৬. */
export function taka(n: number): string {
  const unit = lang === 'bn' ? ' টাকা' : '';
  const pre = lang === 'bn' ? '' : 'Tk ';
  if (n >= 10_000_000) return `${pre}${fmt1(n / 10_000_000)}${lang === 'bn' ? ' কোটি' : ' crore'}${unit}`;
  if (n >= 100_000) return `${pre}${fmt1(n / 100_000)}${lang === 'bn' ? ' লাখ' : ' lakh'}${unit}`;
  return `${pre}${num(n)}${unit}`;
}
function fmt1(v: number): string {
  const s = v.toFixed(1).replace(/\.0$/, '');
  return lang === 'en' ? s : s.replace(/[0-9]/g, (d) => BN_DIGITS[+d]);
}
