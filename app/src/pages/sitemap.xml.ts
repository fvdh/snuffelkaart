// Sitemap voor zoekmachines: kaart, vaste pagina's, plaatsen, winkels en markten. Elke nacht opnieuw.
// lastmod alleen waar hij klopt (7 dec; overal "vandaag" negeert Google): overzichten die elke nacht veranderen krijgen de datum van de data,
// winkels hun controledatum (als die er is), vaste pagina's en markten niets (markten hebben geen datum van laatste wijziging, alleen van controle).
import { ix, generated, markets, places, from, holidays, prov, SITE } from '../lib/sitedata';
import { thin, cityThin, PROVINCES, MARKET_KINDS, monthPages, sundayOpen, sundayPages, weekendPages } from '../lib/seo';

export function GET() {
  const day = generated.slice(0, 10), iso = (d?: string | null) => (d && /^\d{4}-\d\d-\d\d$/.test(d) ? d : null); // ponytail: "2024-11" (alleen maand) laten we weg
  const sunday = sundayPages(sundayOpen(places, from, holidays), prov);
  const daily = ['/', '/markten/', '/rommelmarkt-dit-weekend/', '/kringloop-open-op-zondag/', ...MARKET_KINDS.map(k => `/${k.slug}/`), ...PROVINCES.map(p => `/provincie/${p.slug}/`),
    ...sunday.filter(g => !g.thin).map(g => `/kringloop-open-op-zondag/${g.pr.slug}/`), ...weekendPages(markets, prov, from).filter(g => !g.thin).map(g => `/rommelmarkt-dit-weekend/${g.pr.slug}/`),
    '/plaatsen/', ...ix.cities.filter(c => !cityThin(c, markets, from)).map(c => `/${c.slug}/`), ...[...ix.orgs.keys()].map(k => `/organisator/${k}/`), ...monthPages(markets, from).filter(m => !m.thin).map(m => `/markten/${m.slug}/`)];
  const urls: [string, string | null][] = [...daily.map(u => [u, day] as [string, string]), ...['/hoe-we-controleren/', '/privacy/', '/voorwaarden/', '/colofon/'].map(u => [u, null] as [string, null]),
    ...[...ix.shops.values()].filter(p => !thin(p)).map(p => [ix.url(p.id), iso(p.checked)] as [string, string | null]), ...[...ix.series.keys()].map(s => [`/markt/${s}/`, null] as [string, null])];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, d]) => `<url><loc>${SITE}${u}</loc>${d ? `<lastmod>${d}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml' } });
}
