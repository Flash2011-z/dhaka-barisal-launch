import { TEXT } from '../data/text.js';

let lang = 'en';
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

export function setLang(l) {
  lang = l === 'bn' ? 'bn' : 'en';
  document.documentElement.lang = lang;
  document.title = t('title');
}
export const getLang = () => lang;

export function t(key, vars) {
  let s = TEXT[lang][key] ?? TEXT.en[key] ?? key;
  if (vars) for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
  return s;
}

export function num(n) {
  const s = String(n);
  return lang === 'bn' ? s.replace(/\d/g, (d) => BN_DIGITS[d]) : s;
}

// Taka with South Asian grouping: ৳3,00,000
export function money(n) {
  n = Math.round(n);
  const neg = n < 0;
  const s = String(Math.abs(n));
  let tail = s.slice(-3);
  let head = s.slice(0, -3);
  if (head) tail = ',' + tail;
  head = head.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return (neg ? '−' : '') + '৳' + num(head + tail);
}

export function clock(mins) {
  const m = ((Math.round(mins) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return num(String(h).padStart(2, '0') + ':' + String(mm).padStart(2, '0'));
}

export function launchName(spec) {
  return lang === 'bn' ? spec.bn : spec.name;
}
