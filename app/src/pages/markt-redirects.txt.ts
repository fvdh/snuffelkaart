// Oude marktadressen per datum (/markt/vlooienmarkt-zwolle-2027-03-28/) → de pagina van de reeks (/markt/vlooienmarkt-zwolle-wrzv-hallen/).
// Na de build voegt astro.config.mjs deze regels toe aan dist/_redirects en haalt dit bestand weg (Cloudflare: 301, max ±2000 regels).
// Voorbije reeksen (alle data geweest): de pagina valt uit de build, maar Google en bezoekers kennen het adres nog. Daarom onthouden we
// elke reeks die een pagina had in public/data/markt-reeksen.json (CI bewaart public/data in de repo) en sturen we een verdwenen reeks
// een jaar lang door naar de plaatspagina, of naar /markten/ als die plaats geen pagina (meer) heeft.
import fs from 'node:fs';
import path from 'node:path';
import { ix, from } from '../lib/sitedata';
import { addDays } from '../lib/model';

const FILE = path.join(process.cwd(), 'public/data/markt-reeksen.json');

export function GET() {
  // adres → [plaats, datum waarop de reeks verdween]
  const known: Record<string, [string, string?]> = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {};
  const live = new Set([...ix.series].map(([s, ms]) => { known[`/markt/${s}/`] = [ms[0].place]; return `/markt/${s}/`; }));
  const old = new Set(ix.oldMarkets.map(([a]) => a)), cutoff = addDays(from, -365);
  for (const [a, v] of Object.entries(known)) {
    if (live.has(a)) continue; // een pagina in deze build krijgt nooit een doorverwijzing (die gaat bij Cloudflare vóór het bestand)
    v[1] ??= from;
    if (v[1] < cutoff || old.has(a)) delete known[a]; // na een jaar vergeten; een datumadres van nu gaat al naar zijn reeks
  }
  const keys = Object.keys(known).sort(), txt = `{\n${keys.map(k => `${JSON.stringify(k)}: ${JSON.stringify(known[k])}`).join(',\n')}\n}\n`;
  if (!fs.existsSync(FILE) || fs.readFileSync(FILE, 'utf8') !== txt) fs.writeFileSync(FILE, txt); // één regel per reeks: leesbare diff in git
  const gone = keys.filter(k => known[k][1]).map(k => `${k} ${ix.cityUrl(known[k][0]) ?? '/markten/'} 301`);
  return new Response([...ix.oldMarkets.map(([a, b]) => `${a} ${b} 301`), ...gone].join('\n') + '\n', { headers: { 'Content-Type': 'text/plain' } });
}
