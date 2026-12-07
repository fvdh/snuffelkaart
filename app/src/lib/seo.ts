// Statische pagina's voor zoekmachines (§3.1, ontwerp §08): per plaats, per winkel en per markt, elke nacht opnieuw gebouwd
// uit dezelfde kaartdata als de app. Hier alleen de logica (adressen, wie een pagina krijgt, tijden per week); de opmaak staat in src/pages.
import type { Place, Market } from './model';
import { DAY_CATS } from './plan';
import { km, addDays, dayStart, weekendOf, DAYS_LONG, MON_LONG, hm, cap, catOf } from './model';

export const slugify = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** Bestaande adressen in de root; een plaats met zo'n naam krijgt "-plaats" erachter. */
const RESERVED = new Set(['kaart', 'aanmelden', 'api', 'beheer', 'privacy', 'hoe-we-controleren', 'plaatsen', 'markten', 'organisator', 'provincie', 'rommelmarkt-dit-weekend', 'kringloop-open-op-zondag', 'kaartmaker','vlooienmarkten', 'rommelmarkten', 'kofferbakmarkten', 'colofon', 'voorwaarden', 'offline', '404', 'winkel', 'markt', 'data', 'fonts', 'icons', '_astro', 'sitemap', 'robots']);

/** Uniek adres per item: eerst de mooie naam, bij een botsing het korte id erachter. Zelfde invoer → zelfde adressen. */
function unique<T>(items: T[], base: (x: T) => string, id: (x: T) => string): Map<string, T> {
  const count = new Map<string, number>();
  for (const x of items) count.set(base(x), (count.get(base(x)) ?? 0) + 1);
  const out = new Map<string, T>();
  for (const x of [...items].sort((a, b) => id(a).localeCompare(id(b)))) {
    const b = base(x), s = count.get(b)! > 1 || !b ? `${b ? `${b}-` : ''}${slugify(id(x)).slice(-8)}` : b;
    out.set(out.has(s) ? `${s}-${slugify(id(x))}` : s, x);
  }
  return out;
}

export interface City { slug: string; name: string; lat: number; lon: number; shops: Place[]; markets: Market[] }

/** Wie een pagina krijgt. Plaatsen: minstens 2 winkels of markten (één winkel heeft al zijn eigen pagina). */
/** Zaalnamen uit agenda's staan soms in hoofdletters ("HANGAR 11 VLIEGVELD TWENTE"): netjes maken voor op de pagina. */
export const niceVenue = (v?: string | null) => (v && v === v.toUpperCase() && /[A-Z]{4}/.test(v) ? v.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : v ?? '');
/** Markten die bij elkaar horen (zelfde naam, plaats en zaal): één pagina per reeks, met alle data (SEO-kritiek 9 nov: losse
 *  datumpagina's met dezelfde titel lijken op dubbele pagina's). Naam + plaats als adres; zaal erbij als dat nodig is om te onderscheiden. */
/** Naam zonder datum ("Verzamel Jaarbeurs 14 + 15 november 2026" → "Verzamel Jaarbeurs"): de datum staat al in de tabel, en zo
 *  vallen de edities van dezelfde markt in één reeks. Blijft er niets over, dan de naam zoals hij was. */
export const seriesName = (name: string) =>
  name.replace(/\s*\b\d{1,2}(?:\s*(?:[-–+&]|en|t\/m)\s*\d{1,2})?\s*(?:jan|feb|mrt|maa|apr|mei|jun|jul|aug|sep|okt|nov|dec)[a-z]*\.?(?:\s*(?:19|20)\d{2})?/gi, '')
    .replace(/\s*\b(?:19|20)\d{2}\b/g, '').replace(/[\s,–-]+$/, '').trim() || name;
export function marketSeries(markets: Market[]) {
  const groups = new Map<string, Market[]>();
  for (const m of [...markets].sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start)) {
    const k = `${slugify(seriesName(m.name))}|${slugify(m.place)}|${slugify(m.venue ?? '')}`;
    if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(m);
  }
  const named = (ms: Market[]) => { const n = seriesName(ms[0].name); return slugify(slugify(n).includes(slugify(ms[0].place)) ? n : `${n} ${ms[0].place}`); };
  const clash = new Map<string, number>(); for (const ms of groups.values()) clash.set(named(ms), (clash.get(named(ms)) ?? 0) + 1);
  const withVenue = (ms: Market[]) => (clash.get(named(ms))! > 1 && ms[0].venue ? `${named(ms)}-${slugify(niceVenue(ms[0].venue)).split('-').slice(0, 3).join('-')}` : named(ms));
  return unique([...groups.values()], withVenue, ms => ms[0].id);
}

export function siteIndex(places: Place[], markets: Market[]) {
  const shops = unique(places, p => slugify(`${p.name} ${p.place ?? ''}`), p => p.id);
  const series = marketSeries(markets);
  // Oude adressen per datum (tot 9 nov 2026): blijven bestaan als doorverwijzing naar de reeks (zie markt-redirects.txt.ts).
  const dated = unique(markets, m => slugify(`${m.name} ${m.date}`), m => m.id);
  const slugOf = new Map<string, string>([...[...shops].map(([s, p]) => [p.id, `/winkel/${s}/`] as const), ...[...series].flatMap(([s, ms]) => ms.map(m => [m.id, `/markt/${s}/`] as const))]);
  const oldMarkets = [...dated].map(([s, m]) => [`/markt/${s}/`, slugOf.get(m.id)!] as const).filter(([a, b]) => a !== b);
  const byName = new Map<string, { shops: Place[]; markets: Market[] }>();
  const add = (name: string | null | undefined) => { if (!name) return null; if (!byName.has(name)) byName.set(name, { shops: [], markets: [] }); return byName.get(name)!; };
  for (const p of places) add(p.place)?.shops.push(p);
  for (const m of markets) add(m.place)?.markets.push(m);
  const cities: City[] = [];
  for (const [name, { shops: s, markets: m }] of byName) {
    if (s.length + m.length < 2) continue;
    const all = [...s, ...m], base = slugify(name);
    cities.push({ slug: RESERVED.has(base) ? `${base}-plaats` : base, name, lat: all.reduce((a, x) => a + x.lat, 0) / all.length, lon: all.reduce((a, x) => a + x.lon, 0) / all.length,
      shops: s.sort((a, b) => a.name.localeCompare(b.name, 'nl')), markets: m.sort((a, b) => a.date.localeCompare(b.date)) });
  }
  // ponytail: twee plaatsen met dezelfde naam (Hengelo Ov/Gld) vallen samen; uit elkaar halen als er een gemeenteveld komt.
  cities.sort((a, b) => a.name.localeCompare(b.name, 'nl'));
  const citySlug = new Map(cities.map(c => [c.name, c.slug]));
  // Organisatoren met een eigen agenda (niet het Gemeenteblad: dat is een vergunning, geen organisator) krijgen een eigen pagina.
  // Niet uit de kaartmaker (km-…): die naam typt iemand zelf, en zo kan niemand een markt op de pagina van een bestaande organisator zetten.
  const orgs = new Map<string, { name: string; markets: Market[] }>();
  for (const m of markets) if (m.org && !/^Gemeenteblad/.test(m.org) && !m.id.startsWith('km-')) { const k = slugify(m.org); if (!orgs.has(k)) orgs.set(k, { name: m.org, markets: [] }); orgs.get(k)!.markets.push(m); }
  const orgSlug = new Map([...orgs].map(([k, o]) => [o.name, k]));
  return { shops, series, oldMarkets, cities, orgs, url: (id: string) => slugOf.get(id)!, cityUrl: (name: string | null | undefined) => (name && citySlug.has(name) ? `/${citySlug.get(name)}/` : null),
    orgUrl: (name: string | null | undefined) => (name && orgSlug.has(name) ? `/organisator/${orgSlug.get(name)}/` : null) };
}

/** Markten in de buurt (km), vanaf vandaag, op datum. */
export const near = (c: { lat: number; lon: number }, markets: Market[], today: string, maxKm = 15, n = 8) =>
  markets.filter(m => m.date >= today && km(c, m) <= maxKm).sort((a, b) => a.date.localeCompare(b.date) || km(c, a) - km(c, b)).slice(0, n);

/** Openingstijden per weekdag (ma t/m zo), uit de vooruitgerekende dagen vanaf `from`. Feestdagen slaan we over: die zeggen niets over een gewone week. */
export function weekHours(h: [number, number][][] | null, from: string, holidays: string[] = []): { day: string; txt: string }[] | null {
  const w = weekIntervals(h, from, holidays);
  return w && w.map(({ wd, iv }) => ({ day: cap(DAYS_LONG[wd]), txt: iv.length ? iv.map(([a, b]) => `${hm(a)}–${hm(b % 1440)}`).join(', ') : 'dicht' }));
}
/** Intervallen per weekdag (wd: 0 = zondag), ma t/m zo; feestdagen overgeslagen. */
export function weekIntervals(h: [number, number][][] | null, from: string, holidays: string[] = []): { wd: number; iv: [number, number][] }[] | null {
  if (!h) return null;
  const out = new Map<number, [number, number][]>();
  for (let i = 0; i < h.length && out.size < 7; i++) {
    const iso = addDays(from, i), wd = dayStart(iso).getDay();
    if (!out.has(wd) && !holidays.includes(iso)) out.set(wd, h[i]);
  }
  return [1, 2, 3, 4, 5, 6, 0].filter(d => out.has(d)).map(wd => ({ wd, iv: out.get(wd)! }));
}

const SCHEMA_DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const hhmm = (m: number) => (m >= 1440 ? '23:59' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
/** schema.org openingHoursSpecification: wat Google bij "nu open" en "open op zondag" leest. */
export const hoursSpec = (w: { wd: number; iv: [number, number][] }[]) =>
  w.flatMap(({ wd, iv }) => iv.map(([a, b]) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: SCHEMA_DAY[wd], opens: hhmm(a), closes: hhmm(b) })));

const SHORT = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
/** Korte week voor de zoekresultaat-tekst: "ma–vr 10:00–17:00, za 10:00–16:00, zo dicht". */
export function hoursSummary(w: { wd: number; iv: [number, number][] }[]): string {
  const txt = (iv: [number, number][]) => (iv.length ? iv.map(([a, b]) => `${hm(a)}–${hm(b % 1440)}`).join(' en ') : 'dicht');
  const runs: { a: number; b: number; t: string }[] = [];
  for (const { wd, iv } of w) { const t = txt(iv), last = runs[runs.length - 1]; if (last && last.t === t) last.b = wd; else runs.push({ a: wd, b: wd, t }); }
  return runs.map(r => `${SHORT[r.a]}${r.a !== r.b ? `–${SHORT[r.b]}` : ''} ${r.t}`).join(', ');
}

/** Telefoonnummer in Nederlandse notatie: "+31 38 337 5670" → "038 337 5670", "0644443820" → "06 44 44 38 20". Anders zoals het was. */
export function fmtTel(t: string): string {
  let d = t.replace(/\D/g, ''); if (d.startsWith('31')) d = `0${d.slice(2)}`;
  if (d.length !== 10 || !d.startsWith('0')) return t.trim();
  if (d.startsWith('06')) return `06 ${d.slice(2, 4)} ${d.slice(4, 6)} ${d.slice(6, 8)} ${d.slice(8)}`;
  // netnummer van 3 cijfers (010, 020, 030 …, 038) of 4 (0570, 0413 …): de grote steden beginnen met 01–07 + 0 of hebben 3 cijfers
  return /^0(10|13|15|20|23|24|26|30|33|35|36|38|40|43|45|46|50|53|55|58|70|71|72|73|74|75|76|77|78|79)/.test(d) ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : `${d.slice(0, 4)} ${d.slice(4, 6)} ${d.slice(6, 8)} ${d.slice(8)}`;
}
/** Adres "Rieteweg 13, 8041AJ Zwolle" in delen voor de pagina en schema.org. */
export function splitAddr(addr?: string | null, place?: string | null) {
  const [street, rest = ''] = (addr ?? '').split(/,\s*/, 2), pc = /\b([1-9]\d{3})\s?([A-Z]{2})\b/i.exec(rest);
  return { street: street || null, pc: pc ? `${pc[1]} ${pc[2].toUpperCase()}` : null, town: (pc ? rest.slice(pc.index + pc[0].length).trim() : rest.trim()) || place || null };
}

/** Dunne plaatspagina: minder dan twee winkels of markten die meer zeggen dan "bestaat misschien niet meer". Niet in Google, niet in de sitemap. */
export const cityThin = (c: City, markets: Market[], today: string) => c.shops.filter(p => !thin(p)).length + near(c, markets, today, 15, 10).length < 2;
/** Dunne winkelpagina's houden we uit Google (wel op de kaart): uit welke bron ook, zonder tijden, website, telefoon én Facebook,
 *  en sloop of pandjeshuis. Zulke pagina's zeggen weinig meer dan "misschien bestaat hij niet meer". Niet strenger: ruim een derde
 *  van de zoekbezoekers (dec 2026) landt op winkels zónder tijden maar mét website of telefoon. */
export const thin = (p: Place) => (!p.h && !p.website && !p.phone && !p.fb) || ['schroot', 'pandjeshuis'].includes(catOf(p));
/** Naam die niets zegt zonder plaats ("Kringloop", "De Kringloopwinkel"): dan zetten we de plaats erachter in de kop. */
const GENERIC = new Set(['de', 'het', "'t", 'kringloop', 'kringloopwinkel', 'kringloopcentrum', 'kringloopwarenhuis', 'kringloopshop', 'kringwinkel', 'winkel', 'winkeltje', 'stichting', 'tweedehands', 'tweedehandswinkel', 'rommelmarkt', 'weggeefwinkel', 'second', 'hand', 'vintage', 'store']);
export const genericName = (name: string, place?: string | null) => {
  const w = name.toLowerCase().replace(/[’]/g, "'").split(/\s+/);
  return !!place && !name.toLowerCase().includes(place.toLowerCase()) && w.length <= 2 && w.every(x => GENERIC.has(x));
};
/** Markten per maand (/markten/december/): vaste adressen voor "rommelmarkt december", steeds de eerstvolgende december.
 *  Minder dan drie markten = dun: wel de pagina, niet in Google. `markets` begint al bij vandaag. */
export const monthPages = (markets: Market[], from: string) => MON_LONG.map((name, i) => {
  const mm = String(i + 1).padStart(2, '0'), y = +from.slice(0, 4) + (mm < from.slice(5, 7) ? 1 : 0);
  const ym = `${y}-${mm}`, ms = markets.filter(m => m.date.startsWith(ym));
  return { slug: name, name, ym, year: y, ms, thin: ms.length < 3 };
});

/** Provincies (naam zoals PDOK hem geeft → naam waarop mensen zoeken, en het adres). */
export const PROVINCES = [['Groningen', 'Groningen'], ['Fryslân', 'Friesland'], ['Drenthe', 'Drenthe'], ['Overijssel', 'Overijssel'], ['Flevoland', 'Flevoland'], ['Gelderland', 'Gelderland'],
  ['Utrecht', 'Utrecht'], ['Noord-Holland', 'Noord-Holland'], ['Zuid-Holland', 'Zuid-Holland'], ['Zeeland', 'Zeeland'], ['Noord-Brabant', 'Noord-Brabant'], ['Limburg', 'Limburg']]
  .map(([pdok, name]) => ({ pdok, name, slug: slugify(name) }));

/** Zondagtijden in een gewone week (feestdagen tellen niet mee); tijdelijk dicht = geen. */
export const sundayIv = (p: Place, from: string, holidays: string[] = []) => (p.dicht ? [] : weekIntervals(p.h, from, holidays)?.find(d => d.wd === 0)?.iv ?? []);
/** Winkels (met een plaats) die in een gewone week op zondag open zijn: /kringloop-open-op-zondag/. */
export const sundayOpen = (places: Place[], from: string, holidays: string[] = []) => places.filter(p => DAY_CATS.includes(catOf(p)) && p.place && sundayIv(p, from, holidays).length);
/** Zondag open per provincie (/kringloop-open-op-zondag/gelderland/), kringlopen eerst, dan plaats en naam. `open` = sundayOpen(…).
 *  Minder dan drie winkels = dun: wel de pagina, niet in Google en niet in de sitemap (zoals monthPages). */
export const sundayPages = (open: Place[], prov: Record<string, string>) => PROVINCES.map(pr => {
  const xs = open.filter(p => p.place && prov[p.place] === pr.pdok).sort((a, b) => (catOf(a) === 'kringloop' ? 0 : 1) - (catOf(b) === 'kringloop' ? 0 : 1) || a.place!.localeCompare(b.place!, 'nl') || a.name.localeCompare(b.name, 'nl'));
  return { pr, xs, thin: xs.length < 3 };
});
/** Markten per provincie voor /rommelmarkt-dit-weekend/gelderland/: vandaag, komend weekend en, is dat weekend leeg, de eerstvolgende `n`
 *  (zodat de pagina nooit leeg is). Dun alleen als er in de provincie helemaal geen markt meer in de agenda staat. `markets` begint al bij vandaag. */
export const weekendPages = (markets: Market[], prov: Record<string, string>, from: string, n = 10) => {
  const [sat, sun] = weekendOf(dayStart(from));
  return PROVINCES.map(pr => {
    const ms = markets.filter(m => m.date >= from && prov[m.place] === pr.pdok).sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start || a.name.localeCompare(b.name));
    const weekend = ms.filter(m => m.date === sat || m.date === sun);
    return { pr, sat, sun, today: ms.filter(m => m.date === from), weekend, next: weekend.length ? [] : ms.filter(m => m.date > sun).slice(0, n), thin: !ms.length };
  });
};
/** Soorten markt met een eigen pagina; welke soorten uit de agenda's erbij horen. */
export const MARKET_KINDS = [
  { slug: 'vlooienmarkten', title: 'Vlooienmarkten', one: 'vlooienmarkt', kinds: ['Vlooienmarkt', 'Curiosa', 'Verzamelbeurs', 'Platenbeurs'] },
  { slug: 'rommelmarkten', title: 'Rommelmarkten en snuffelmarkten', one: 'rommelmarkt', kinds: ['Rommelmarkt', 'Snuffelmarkt', 'Garagesale', 'Vrijmarkt', 'Jaarmarkt'] },
  { slug: 'kofferbakmarkten', title: 'Kofferbakmarkten', one: 'kofferbakmarkt', kinds: ['Kofferbakmarkt'] },
  // Winter (nov 2026): alle soorten hierboven, maar alleen binnen (indoor === true; onbekend telt niet mee, we raden niet).
  { slug: 'overdekte-vlooienmarkten', title: 'Overdekte vlooienmarkten', one: 'overdekte markt', binnen: true, h1: 'Overdekte vlooienmarkten en rommelmarkten',
    intro: 'Droog snuffelen in sporthallen, beurshallen en evenementenhallen, ook als het regent of vriest.',
    kinds: ['Vlooienmarkt', 'Curiosa', 'Verzamelbeurs', 'Platenbeurs', 'Rommelmarkt', 'Snuffelmarkt', 'Garagesale', 'Vrijmarkt', 'Jaarmarkt', 'Kofferbakmarkt'] },
];
