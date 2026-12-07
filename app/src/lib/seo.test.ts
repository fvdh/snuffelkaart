import { expect, test } from 'vitest';
import { slugify, siteIndex, weekHours, near, marketSeries, fmtTel, splitAddr, niceVenue, seriesName, thin, genericName, sundayOpen, sundayPages, weekendPages } from './seo';
import type { Place, Market } from './model';

const P = (id: string, name: string, place: string | null, lat = 52, lon = 5) => ({ id, t: 'k', kind: 'kringloop', name, place, lat, lon, h: null } as unknown as Place);
const M = (id: string, name: string, place: string, date: string, lat = 52, lon = 5, venue?: string) => ({ id, t: 'm', name, place, date, lat, lon, start: 540, venue } as unknown as Market);

test('adressen: leesbaar, uniek, geen botsing met vaste pagina\'s', () => {
  expect(slugify("Kringloop 't Hoekje, Nijkerk")).toBe('kringloop-t-hoekje-nijkerk');
  expect(slugify('Café Brocante Zoë')).toBe('cafe-brocante-zoe');
  const ix = siteIndex([P('osm-n1', 'Het Goed', 'Ede'), P('osm-n2', 'Het Goed', 'Ede'), P('osm-n3', 'Uniek', 'Ede'), P('osm-n4', 'Een', 'Privacy'), P('osm-n5', 'Twee', 'Privacy'), P('osm-n6', 'Alleen', 'Elst')],
    [M('m1', 'Rommelmarkt', 'Elst', '2026-11-01')]);
  const shopUrls = ['osm-n1', 'osm-n2', 'osm-n3'].map(ix.url);
  expect(new Set(shopUrls).size).toBe(3);
  expect(ix.url('osm-n3')).toBe('/winkel/uniek-ede/');
  expect(ix.url('osm-n1')).toMatch(/^\/winkel\/het-goed-ede-/);
  expect(ix.cities.map(c => [c.name, c.slug, c.shops.length + c.markets.length])).toEqual([['Ede', 'ede', 3], ['Elst', 'elst', 2], ['Privacy', 'privacy-plaats', 2]]);
  expect(ix.cityUrl('Ede')).toBe('/ede/');
  expect(ix.cityUrl('Nergens')).toBeNull();
  expect(ix.url('m1')).toBe('/markt/rommelmarkt-elst/');
  expect(ix.oldMarkets).toEqual([['/markt/rommelmarkt-2026-11-01/', '/markt/rommelmarkt-elst/']]);
});

test('weektijden: ma t/m zo, feestdag overgeslagen, eerstvolgende gewone dag telt', () => {
  // vanaf ma 2026-12-21: 25 en 26 dec (vr, za) zijn feestdagen; de week erna geldt voor vr en za
  const h = Array.from({ length: 14 }, (_, i) => (i === 4 || i === 5 ? [] : i % 7 === 6 ? [] : [[600, 1020]])) as [number, number][][];
  expect(weekHours(h, '2026-12-21', ['2026-12-25', '2026-12-26'])).toEqual([
    { day: 'Maandag', txt: '10:00–17:00' }, { day: 'Dinsdag', txt: '10:00–17:00' }, { day: 'Woensdag', txt: '10:00–17:00' }, { day: 'Donderdag', txt: '10:00–17:00' },
    { day: 'Vrijdag', txt: '10:00–17:00' }, { day: 'Zaterdag', txt: '10:00–17:00' }, { day: 'Zondag', txt: 'dicht' }]);
  expect(weekHours(null, '2026-12-21')).toBeNull();
});

test('markten in de buurt: vanaf vandaag, binnen de straal, op datum', () => {
  const ms = [M('a', 'A', 'X', '2026-11-08'), M('b', 'B', 'X', '2026-11-01'), M('oud', 'C', 'X', '2026-10-01'), M('ver', 'D', 'Y', '2026-11-02', 53, 6)];
  expect(near({ lat: 52, lon: 5 }, ms, '2026-10-28').map(m => m.id)).toEqual(['b', 'a']);
});

test('markt-reeksen: zelfde naam, plaats en zaal = één pagina; zaal erbij als twee reeksen dezelfde naam hebben', () => {
  const s = marketSeries([M('a', 'Vlooienmarkt Zwolle', 'Zwolle', '2027-03-28', 52, 6, 'WRZV HALLEN'), M('b', 'Vlooienmarkt Zwolle', 'Zwolle', '2027-02-07', 52, 6, 'WRZV HALLEN'),
    M('c', 'Vlooienmarkt Zwolle', 'Zwolle', '2027-01-10', 52, 6, 'IJsselhallen'), M('d', 'Rommelmarkt', 'Elst', '2026-11-01')]);
  expect([...s].map(([k, ms]) => [k, ms.map(m => m.id)]).sort()).toEqual([['rommelmarkt-elst', ['d']], ['vlooienmarkt-zwolle-ijsselhallen', ['c']], ['vlooienmarkt-zwolle-wrzv-hallen', ['b', 'a']]]);
  expect(niceVenue('HANGAR 11 VLIEGVELD TWENTE')).toBe('Hangar 11 Vliegveld Twente');
  expect(niceVenue('De Emergohal')).toBe('De Emergohal');
});

test('telefoon en adres netjes', () => {
  expect(fmtTel('+31 38 337 5670')).toBe('038 337 5670');
  expect(fmtTel('0644443820')).toBe('06 44 44 38 20');
  expect(fmtTel('0413-293900')).toBe('0413 29 39 00');
  expect(fmtTel('+32 3 123 45 67')).toBe('+32 3 123 45 67');
  expect(splitAddr('Rieteweg 13, 8041AJ Zwolle')).toEqual({ street: 'Rieteweg 13', pc: '8041 AJ', town: 'Zwolle' });
  expect(splitAddr(null, 'Ede')).toEqual({ street: null, pc: null, town: 'Ede' });
});

test("seriesName haalt de datum uit de marktnaam", () => {
  expect(seriesName("Verzamel Jaarbeurs 14 + 15 november 2026")).toBe("Verzamel Jaarbeurs");
  expect(seriesName("2 Daagse Snuffelmarkt Gelredome Arnhem 13-14 Feb.")).toBe("2 Daagse Snuffelmarkt Gelredome Arnhem");
  expect(seriesName("Rommelmarkt 2027")).toBe("Rommelmarkt");
  expect(seriesName("Vlooienmarkt Zwolle")).toBe("Vlooienmarkt Zwolle");
  expect(seriesName("Markt 40-45")).toBe("Markt 40-45");
});

test('dun: geen tijden, website, telefoon én Facebook (elke bron), of sloop/pandjeshuis', () => {
  const W = (x: object) => ({ ...P('osm-n1', 'Het Goed', 'Ede'), ...x } as Place);
  expect(thin(W({ src: 'overture' }))).toBe(true);
  expect(thin(W({ src: 'osm' }))).toBe(true);
  expect(thin(W({ src: 'overture', website: 'hetgoed.nl' }))).toBe(false);
  expect(thin(W({ src: 'osm', phone: '0318 123456' }))).toBe(false);
  expect(thin(W({ src: 'overture', fb: 'hetgoed' }))).toBe(false);
  expect(thin(W({ src: 'osm', h: [[[600, 1020]]] }))).toBe(false);
  expect(thin(W({ kind: 'tweedehands', sub: 'pandjeshuis', website: 'x.nl' }))).toBe(true);
});

test('generieke naam: plaats erbij in de kop', () => {
  expect(genericName('Kringloop', 'Zwartewaal')).toBe(true);
  expect(genericName("'t Winkeltje", 'Ede')).toBe(true);
  expect(genericName('Kringloop Zwartewaal', 'Zwartewaal')).toBe(false);
  expect(genericName('Kringloop Zuid', 'Ede')).toBe(false);
  expect(genericName('Het Goed', 'Ede')).toBe(false);
  expect(genericName('Kringloop', null)).toBe(false);
});

test('zondag open per provincie: alleen zondag-open winkels, kringlopen eerst, minder dan 3 = dun', () => {
  // vanaf ma 2026-12-07: dag 6 is zondag 13 dec
  const zo = Array.from({ length: 7 }, (_, i) => (i === 6 ? [[720, 1020]] : [])) as [number, number][][];
  const shop = (id: string, place: string, h: [number, number][][] | null, sub?: string) => ({ ...P(id, id, place), h, ...(sub ? { kind: 'tweedehands', sub } : {}) } as Place);
  const ps = [shop('b', 'Ede', zo, 'kleding'), shop('a', 'Ede', zo), shop('c', 'Arnhem', zo), shop('dicht', 'Ede', Array.from({ length: 7 }, () => [])), shop('u', 'Utrecht', zo), shop('x', 'Ede', null)];
  const open = sundayOpen(ps, '2026-12-07');
  expect(open.map(p => p.id).sort()).toEqual(['a', 'b', 'c', 'u']);
  const pages = sundayPages(open, { Ede: 'Gelderland', Arnhem: 'Gelderland', Utrecht: 'Utrecht' });
  expect(pages).toHaveLength(12);
  const gld = pages.find(g => g.pr.slug === 'gelderland')!, utr = pages.find(g => g.pr.slug === 'utrecht')!;
  expect([gld.xs.map(p => p.id), gld.thin]).toEqual([['c', 'a', 'b'], false]);
  expect([utr.xs.length, utr.thin]).toEqual([1, true]);
});

test('markten per provincie: vandaag, dit weekend, anders de eerstvolgende; dun alleen zonder komende markten', () => {
  const prov = { Ede: 'Gelderland', Venlo: 'Limburg' };
  const ms = [M('w1', 'Weekend', 'Ede', '2026-12-13'), M('v1', 'Vandaag', 'Ede', '2026-12-07'), M('l2', 'Later 2', 'Venlo', '2027-01-10'), M('l1', 'Later 1', 'Venlo', '2026-12-20')];
  const pages = weekendPages(ms, prov, '2026-12-07');
  const gld = pages.find(g => g.pr.slug === 'gelderland')!, lim = pages.find(g => g.pr.slug === 'limburg')!, zee = pages.find(g => g.pr.slug === 'zeeland')!;
  expect([gld.sat, gld.sun]).toEqual(['2026-12-12', '2026-12-13']);
  expect([gld.today.map(m => m.id), gld.weekend.map(m => m.id), gld.next, gld.thin]).toEqual([['v1'], ['w1'], [], false]);
  expect([lim.weekend, lim.next.map(m => m.id), lim.thin]).toEqual([[], ['l1', 'l2'], false]);
  expect(zee.thin).toBe(true);
  // op zondag gebouwd: zaterdag is voorbij, vandaag is zondag
  const zo = weekendPages(ms, prov, '2026-12-13').find(g => g.pr.slug === 'gelderland')!;
  expect([zo.sat, zo.today.map(m => m.id), zo.weekend.map(m => m.id)]).toEqual(['2026-12-12', ['w1'], ['w1']]);
});
