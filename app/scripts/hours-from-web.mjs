// Openingstijden uit de tekst van een winkelwebsite → OSM-syntax (opening_hours). Voorzichtig: bij twijfel null.
// Herkent "Maandag: 09:30 - 17:00", "Ma: gesloten", "di t/m za 10.00–17.00 uur", "ma, wo en vr 13-16 uur".

/** HTML → platte tekst met regeleinden op blokgrenzen. */
export function toText(html) {
  return html.replace(/\r\n?/g, '\n').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript|svg)[^>]*>[\s\S]*?<\/\1>/gi, ' ') // \r: Windows-regeleinden (De Tijdspiegel); commentaar: oude verborgen tekst (Aktief)
    .replace(/<br\s*\/?>|<\/(p|div|li|tr|td|th|h\d|section|article|dd|dt)>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&#8211;|&ndash;|&#8212;|&mdash;/g, '–').replace(/&#\d+;|&\w+;/g, ' ')
    .replace(/[ \t ]+/g, ' ').replace(/ *\n[\s]*/g, '\n').replace(/^ +| +$/gm, '');
}

const DAY = [['maandag', 'ma'], ['dinsdag', 'di'], ['woensdag', 'wo'], ['donderdag', 'do'], ['vrijdag', 'vr', 'vrij'], ['zaterdag', 'za', 'zat'], ['zondag', 'zo', 'zon']];
const OSM = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const D = '(maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag|ma|di|wo|do|vrij|vr|zat|za|zon|zo)(?:en|s)?\\.?'; // "de zaterdagen" en "dinsdags" tellen ook
const dayIdx = w => DAY.findIndex(n => n.includes(w.toLowerCase().replace('.', '').replace(/(dag)(en|s)$/, '$1')));
const T = '(\\d{1,2})(?:[:.](\\d{2}))?\\s*(?:uur|u)?';
const RANGE = `${T}\\s*(?:-|–|tot|t/m|to)\\s*${T}`; // "to": tikfout of Engels (GOED voor GOED: "10:00 to 17:00")
// Eén regel-element: dagen (met t/m of opsomming), dan tijden of "gesloten".
const ENTRY = new RegExp(`\\b${D}(?:\\s*(?:t/m|tot en met|-|–|tot)\\s*${D}|(?:\\s*(?:,|en|én|&)\\s*${D})*)(\\s*koopavond)?\\s*:?\\s*(?:(?:zijn\\s+(?:wij|we)\\s+)?(?:geopend|open)\\s+)?(?:van\\s+|tussen\\s+)?(${RANGE}(?:\\s*(?:en|&|,|/|\\|)\\s*(?:van\\s+)?${RANGE})*|(?:zijn\\s+(?:wij|we)\\s+)?(?:gesloten|dicht|closed))`, 'gi');
// Blokken die niet over de winkeltijden gaan.
const NOT_SHOP = /spreekuur|inname|inbreng|inlever|brengen|afgifte|aanlever|ophaal|afhaal|doneren|donatie|kantoor|secretariaat|telefon|bereikbaar|feestdag|kerst|oud ?jaar|nieuwjaar|pasen|pinkster|zomer|vakantie|januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}/i;

const DAYS_FULL = 'maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag', CELL = `(?:\\d{1,2}[:.]\\d{2}\\s*(?:-|–)\\s*\\d{1,2}[:.]\\d{2}|gesloten|dicht)`;
const COLS = new RegExp(`(?:^(?:${DAYS_FULL})\\n${CELL}\\n${CELL}\\n){3,}`, 'gim');
const mins = (h, m) => +h * 60 + (m ? +m : 0);
const hhmm = x => `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;

/** Eén ENTRY-match → { days: [0..6], spans: [[van, tot]] | 'off' } of null bij onzin. */
function entry(m) {
  const s = m[0], low = s.toLowerCase();
  const daysPart = low.slice(0, low.search(/\d|gesloten|dicht|closed|van |tussen /));
  const names = [...daysPart.matchAll(new RegExp(D, 'gi'))].map(x => dayIdx(x[1])).filter(i => i >= 0);
  if (!names.length) return null;
  let days = names;
  if (/t\/m|tot en met|-|–|tot/.test(daysPart) && names.length === 2) { days = []; for (let i = names[0]; ; i = (i + 1) % 7) { days.push(i); if (i === names[1] || days.length > 7) break; } }
  if (/gesloten|dicht|closed/.test(low)) return { days, spans: 'off' };
  const spans = [];
  for (const r of low.slice(daysPart.length).matchAll(new RegExp(RANGE, 'gi'))) {
    const loose = !r[2] && !r[4] && !/uur|u\b/.test(r[0]); // "10 - 17" zonder minuten of "uur": alleen onder een kop "Openingstijden" (anders misschien een datum)
    const a = mins(r[1], r[2]), b = mins(r[3], r[4]);
    if (!(a >= 360 && b <= 1380 && b > a)) return null; // tussen 6:00 en 23:00, en eerst open dan dicht
    spans.push([a, b]); if (loose) spans.loose = true;
  }
  return spans.length ? { days, spans, loose: !!spans.loose, extra: /koopavond/.test(daysPart) } : null;
}

/** Tekst → { oh, days } of null. Kiest het enige winkelblok; twee verschillende blokken = twijfel = null. */
/** place: plaats van de winkel. Een ketenpagina met blokken per plaats ("Sommelsdijk, Oude-Tonge en Stellendam:" / "Halsteren:") kiest dan het blok met die plaats in de kop. */
export function parseHoursNL(text, place = '') {
  // Gewone woorden voor dagen: "werkdagen" = ma t/m vr, "tm" = t/m, "zon- en feestdagen gesloten" = zondag dicht (+ PH off, zie onder).
  text = text.replace(/^werkdagen\b/gim, 'maandag t/m vrijdag').replace(/\btm\b/gi, 't/m')
    // "Dagelijks 10.00–18.00 uur" (Kringloop Leidschendam), "elke dag", "7 dagen per week".
    .replace(/\b(?:dagelijks|elke dag|iedere dag|alle dagen|7 dagen per week|zeven dagen per week)\b(?=[^\n]{0,30}\d)/gi, 'maandag t/m zondag')
    .replace(/\bzon-?\s*en feestdagen\s*:?\s*(gesloten|dicht)/gi, 'zondag gesloten\nOp feestdagen gesloten')
    // "10 : 00 – 17 : 00" (It Fean) en open/dicht zonder streepje: "Dinsdag\n10:00\n17:30" (Van Roon), "wo t/m zo 11:00 17:00" (1001 Lampen).
    // Niet tussen twee al complete tijden ("10:00-12:00\n13:00-17:00" = ochtend en middag).
    .replace(/\b(\d{1,2}) : (\d{2})\b/g, '$1:$2')
    // "vrijdag en zaterdag geopend tussen 11.00 en 15.00 uur": "en" is hier de scheiding, geen tweede tijd.
    .replace(/\btussen\s+(\d{1,2}(?:[:.]\d{2})?\s*(?:uur|u)?)\s+en\s+(?=\d{1,2}(?:[:.]\d{2}|\s*(?:uur|u)\b))/gi, 'van $1 tot ')
    .replace(/(?<![-–]\s*)\b(\d{1,2}[:.]\d{2})(?:\s*uur)?[ \t]*\n?[ \t]*(\d{1,2}[:.]\d{2})\b(?!\s*(?:uur\s*)?[-–])/g, '$1-$2');
  // Engelse site (Outfit Library LESS): dagen en "to"/"closed" naar Nederlands, de rest van de parser blijft gelijk. ponytail: alleen volle dagnamen en Mon-Sun.
  const EN = { mon: 'maandag', tue: 'dinsdag', wed: 'woensdag', thu: 'donderdag', fri: 'vrijdag', sat: 'zaterdag', sun: 'zondag' };
  text = text.replace(/\b(mon|tue|wed|thu|fri|sat|sun)(?:day|sday|nesday|rsday|urday)?\b(?=\s*(?::|-|–|to\b|through\b|\d))/gi, (_, d) => EN[d.toLowerCase()])
    .replace(/\b(maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag)\s+(?:to|through)\s+(?=maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag|mon|tue|wed|thu|fri|sat|sun)/gi, '$1 t/m ')
    .replace(/\bopening hours\b/gi, 'Openingstijden').replace(/:\s*closed\b/gi, ': gesloten').replace(/(\n\s*)closed\b/gi, '$1gesloten')
    // "10:00 AM - 5:00 PM" (Engelse Facebook, Engelse sites) → 24 uur
    .replace(/\b(\d{1,2})(?:[:.](\d{2}))?\s*([ap])\.?m\.?\b/gi, (_, h, m, ap) => `${(+h % 12) + (/p/i.test(ap) ? 12 : 0)}:${m ?? '00'}`);
  // Tabel met twee kolommen (dag, winkel, inleveren onder elkaar, zoals bij Het Goed): alleen de eerste kolom als de kop zegt dat dat de winkel is.
  text = text.replace(COLS, (tbl, at) => {
    const head = text.slice(Math.max(0, at - 80), at), rows = [...tbl.matchAll(/^(\S+)\n(.+)\n(.+)$/gm)];
    if (/winkel[\s\S]*(inlever|inname|inbreng|brengen)/i.test(head)) return '\nOpeningstijden winkel\n' + rows.map(r => `${r[1]}: ${r[2]}\n`).join(''); // eigen kop: de kolomkoppen noemen "inleveren"
    // Anders ochtend en middag (Rooie Ben, "Dag | Ochtend | Middag"). Overlappen de kolommen, dan zijn het twee lijsten (zomer en winter, winkel en inname): twijfel.
    const out = [];
    for (const [, d, a, b] of rows) {
      const t = [a, b].filter(c => !/gesloten|dicht/i.test(c)), at2 = c => c.match(/\d{1,2}[:.]\d{2}/g).map(x => mins(...x.split(/[:.]/)));
      if (t.length === 2 && at2(t[1])[0] < at2(t[0])[1]) return '\n';
      out.push(`${d}: ${t.length ? t.join(' en ') : 'gesloten'}\n`);
    }
    return '\n' + out.join('');
  });
  // Twee kolommen: eerst alle dagen, dan evenveel tijden onder elkaar (sjoptexel.nl). Even veel = op volgorde koppelen; anders niets.
  text = text.replace(new RegExp(`((?:^(?:${DAYS_FULL}):?[ \\t]*\\n){2,7})((?:^${CELL}(?:[ \\t]*uur)?[ \\t]*\\n?){2,7})`, 'gim'), (all, ds, ts) => {
    const d = ds.trim().split('\n'), t = ts.trim().split('\n');
    return d.length === t.length ? d.map((x, i) => `${x.replace(/:?\s*$/, '')}: ${t[i].trim()}`).join('\n') + '\n' : all;
  });
  const blocks = []; let cur = null;
  for (const m of text.matchAll(ENTRY)) {
    const e = entry(m); if (!e) continue;
    // Dicht op elkaar = zelfde blok; een tussenkop ("Inname van goederen") begint een nieuw blok.
    const gap = cur ? text.slice(cur.end, m.index) : '';
    if (cur && gap.length < 40 && !/\p{L}{4,}/u.test(gap)) { cur.entries.push(e); cur.end = m.index + m[0].length; continue; }
    cur = { start: m.index, end: m.index + m[0].length, entries: [e] }; blocks.push(cur);
  }
  const weeks = [];
  for (const b of blocks) {
    const lines = text.slice(Math.max(0, b.start - 400), b.start).split('\n').filter(l => l.trim()), inside = text.slice(b.start, b.end);
    const near = text.slice(Math.max(0, b.start - 200), b.start).split('\n').filter(l => l.trim()).slice(-3); // zonder kop: alleen vlak erboven kijken
    // Kop "Openingstijden" vlak boven de lijst: alleen die kop en korte tussenkoppen tellen ("Spullen inleveren:"), geen lange zin
    // erboven of ertussen ("U kunt woensdag tot vrijdag uw goederen inleveren.") die over iets anders gaat.
    const hi = lines.slice(-3).findLastIndex(l => /^\s*openings/i.test(l)), tail = lines.slice(-3);
    const before = hi >= 0 ? [tail[hi], ...tail.slice(hi + 1).filter(l => l.length <= 60)].join(' ') : near.join(' ');
    // "Openingstijden en inname" (De Liemers): winkel én inname, dus wel de winkeltijden.
    const both = x => x.replace(/(openingstijden|winkel|verkoop)\s*(en|&)\s*(inname|inbreng|inleveren)/gi, '$1');
    if (NOT_SHOP.test(both(before)) || NOT_SHOP.test(inside)) continue;
    // Zin loopt door over inleveren: "di t/m vr tussen 10.00 en 11.30 uur uw goederen inleveren" (Woord & Daad).
    // (De match slokt soms het regeleinde op; dan is de volgende regel iets anders.)
    if (!inside.slice(inside.trimEnd().length).includes('\n') && /inname|inbreng|inlever|brengen|afgifte|aanlever|ophaal|afhaal|doneren|spreekuur/i.test(text.slice(b.end, b.end + 80).split('\n')[0])) continue;
    // Gaat de lijst verder met een dag die we niet konden lezen? Dan is hij half: liever niets dan "za dicht" terwijl ze open zijn.
    if (new RegExp(`^\\s*${D}\\b`, 'i').test(text.slice(b.end, b.end + 60))) continue;
    const header = /openingstijd|openingsuren|winkel|geopend/i.test(before);
    if (!header && b.entries.some(e => e.loose)) continue;
    // "Let op: op woensdag zijn wij gesloten" net onder de lijst gaat voor.
    const note = text.slice(b.end, b.end + 250), shut = [];
    // "Ook op de eerste en derde zaterdag van de maand open" (Kook Alkmaar): die dag zou dan "dicht" lijken. Liever niets.
    if (/\b(eerste|tweede|derde|vierde|laatste|1e|2e|3e|4e)\b[^.!\n]{0,40}(maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag)[^.!\n]{0,20}van de maand/i.test(note)) continue;
    // Woordgrens ("Sommelsdijk" is geen "di"), en een regel over inname of brengen zegt niets over de winkel (GOED voor GOED).
    for (const line of note.split('\n').filter(l => !NOT_SHOP.test(l))) for (const m of line.matchAll(new RegExp(`\\b${D}[^.!\\n]{0,30}?gesloten|gesloten op ${D}`, 'gi'))) shut.push(dayIdx(m[1] ?? m[2]));
    const week = Array(7).fill(null); let clash = false;
    const wide = new Set(); // dagen uit een reeks ("ma t/m za"): een losse "di gesloten" erna is een uitzondering, geen botsing
    for (const e of b.entries) for (const d of e.days) {
      if (e.spans === 'off' && wide.has(d)) { week[d] = 'off'; continue; }
      if (e.days.length > 1) wide.add(d);
      let v = e.spans === 'off' ? 'off' : e.spans.map(([a, c]) => `${hhmm(a)}-${hhmm(c)}`).join(',');
      if (e.extra && week[d] && week[d] !== 'off') v = `${week[d]},${v}`; // "Donderdag koopavond: 19-21" komt bij de dagtijden
      else if (week[d] && week[d] !== v) clash = true;
      week[d] = v;
    }
    for (const d of shut) if (d >= 0) week[d] = 'off';
    const named = week.filter(Boolean).length;
    // Eén dag mag alleen als hij elke week is: "Openingstijden: elke zaterdag 10-14" (niet "elke eerste zaterdag").
    const weekly = named === 1 && header && /\b(elke|iedere)\s+$/i.test(text.slice(Math.max(0, b.start - 10), b.start));
    if (clash || (named < (header ? 2 : 3) && !weekly) || !week.some(v => v && v !== 'off')) continue; // te weinig om op te bouwen
    weeks.push(Object.assign(week, { shop: /winkel|kringloop/i.test(before), head: before }));
  }
  // Twee blokken mogen alleen samen als ze op elke dag die ze allebei noemen hetzelfde zeggen (tabel + "geopend van ma t/m za" in de tekst).
  // Botsen ze, maar heeft precies één de kop "winkel" ("Openingstijden Kringloopwinkel" onder "… Verenigingsruimtes"), dan die.
  const merged = ws => {
    const week = Array(7).fill(null);
    for (const [n, w] of ws.entries()) {
      if (n && !w.some((v, d) => v && week[d])) return null; // geen enkele dag gemeen: twee verschillende lijsten (winkel en iets anders)
      for (let d = 0; d < 7; d++) if (w[d]) { if (week[d] && week[d] !== w[d]) return null; week[d] = w[d]; }
    }
    return week;
  };
  const shops = weeks.filter(w => w.shop), esc = place.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), mine = place.length > 2 ? weeks.filter(w => new RegExp(`(^|[^\\p{L}])${esc}([^\\p{L}]|$)`, 'iu').test(w.head)) : [];
  const week = weeks.length ? merged(weeks) ?? (mine.length === 1 ? mine[0] : shops.length === 1 ? shops[0] : null) : null;
  if (!week) return null;
  const parts = []; // opeenvolgende dagen met dezelfde tijden samen: Mo-Fr 09:30-16:00
  for (let i = 0; i < 7;) { const v = week[i] ?? 'off'; let j = i; while (j + 1 < 7 && (week[j + 1] ?? 'off') === v) j++; if (v !== 'off') parts.push(`${OSM[i]}${j > i ? '-' + OSM[j] : ''} ${v}`); i = j + 1; }
  let oh = parts.join('; ');
  if (/feestdagen[^.!\n]{0,60}gesloten|gesloten\s+op\s+(zon- en )?feestdagen/i.test(text)) oh += '; PH off';
  return { oh: oh + closedDates(text) };
}

const MAAND = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Gesloten op 25, 26 en 31 december 2026 en op 1 januari 2027" → "; 2026 Dec 25,26,31 off; 2027 Jan 01 off".
 *  Alleen losse dagen en reeksen binnen één maand ("24 t/m 31 december"); zonder jaartal geldt het elk jaar. */
export function closedDates(text) {
  const out = [];
  for (const zin of text.matchAll(/gesloten\b([^.!\n]{0,140})/gi)) {
    for (const m of zin[1].matchAll(new RegExp(`((?:\\d{1,2}\\s*(?:,|en|&|t/m|tot en met|-|–)?\\s*)+)\\s*(${MAAND.join('|')})(?:\\s+(20\\d\\d))?`, 'gi'))) {
      const mo = MON[MAAND.indexOf(m[2].toLowerCase())], range = /t\/m|tot en met|-|–/.test(m[1]);
      const ds = [...m[1].matchAll(/\d{1,2}/g)].map(x => +x[0]).filter(d => d >= 1 && d <= 31);
      if (!ds.length || (range && ds.length !== 2)) continue;
      // Elke dag voluit ("2026 Dec 25,2026 Dec 26"): opening_hours slikt "2026 Dec 25,26,31" niet.
      const p = d => `${m[3] ? m[3] + ' ' : ''}${mo} ${String(d).padStart(2, '0')}`;
      out.push(`${range ? `${p(ds[0])}-${String(ds[1]).padStart(2, '0')}` : ds.map(p).join(',')} off`);
    }
  }
  return out.map(x => '; ' + x).join('');
}

const LD_DAY = { monday: 0, tuesday: 1, wednesday: 2, thursday: 3, friday: 4, saturday: 5, sunday: 6 };
/** schema.org in de pagina (JSON-LD): openingHoursSpecification of openingHours. Eén winkel met geldige tijden, anders null. */
export function hoursLD(html) {
  const found = new Set();
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data; try { data = JSON.parse(m[1]); } catch { continue; }
    const walk = x => {
      if (Array.isArray(x)) return x.forEach(walk);
      if (!x || typeof x !== 'object') return;
      const week = Array(7).fill(null);
      for (const s of [x.openingHoursSpecification ?? []].flat()) {
        if (s.validFrom || s.validThrough || !s.opens || !s.closes) continue; // uitzonderingen (feestdagen) slaan we over
        const [a, b] = [s.opens, s.closes].map(t => /^(\d{1,2}):(\d{2})/.exec(t)).map(t => t && mins(t[1], t[2]));
        if (!(a >= 360 && b <= 1380 && b > a)) return; // 00:00-23:59 is een standaardwaarde van een thema, geen tijd
        for (const d of [s.dayOfWeek].flat()) { const i = LD_DAY[String(d).split('/').pop().toLowerCase()]; if (i >= 0) week[i] = [week[i], `${hhmm(a)}-${hhmm(b)}`].filter(Boolean).join(','); }
      }
      if (!week.some(Boolean) && (typeof x.openingHours === 'string' || Array.isArray(x.openingHours))) {
        // Al OSM-achtig ("Mo-Fr 09:00-17:00"); alleen als elk deel dat ook echt is. Via de week, zodat "Mo-Fr 9-12; Mo-Fr 13-17" één dag wordt.
        for (const part of [x.openingHours].flat().join(';').split(/\s*;\s*/).filter(Boolean)) {
          const m = /^((?:Mo|Tu|We|Th|Fr|Sa|Su)(?:[-,](?:Mo|Tu|We|Th|Fr|Sa|Su))*) ((?:[0-2]\d:[0-5]\d-[0-2]\d:[0-5]\d,?)+)$/.exec(part.trim()); if (!m) return;
          const days = new Set(); for (const g of m[1].split(',')) { const [a, b = a] = g.split('-').map(d => OSM.indexOf(d)); for (let i = a; ; i = (i + 1) % 7) { days.add(i); if (i === b) break; } }
          for (const t of m[2].split(',').filter(Boolean)) { const [a, b] = t.split('-').map(v => mins(...v.split(':'))); if (!(a >= 360 && b <= 1380 && b > a)) return; for (const d of days) week[d] = [week[d], t].filter(Boolean).join(','); }
        }
      }
      if (week.some(Boolean)) {
        const parts = [];
        for (let i = 0; i < 7;) { const v = week[i]; let j = i; while (j + 1 < 7 && week[j + 1] === v) j++; if (v) parts.push(`${OSM[i]}${j > i ? '-' + OSM[j] : ''} ${v}`); i = j + 1; }
        found.add(parts.join('; '));
      }
      Object.values(x).forEach(v => typeof v === 'object' && walk(v));
    };
    walk(data);
  }
  // Elke dag van de week precies dezelfde tijden is bijna altijd de standaardwaarde van een plugin, geen echte winkel.
  for (const oh of found) if (/^Mo-Su /.test(oh) && !oh.includes(';')) found.delete(oh);
  return found.size === 1 ? { oh: [...found][0] } : null; // twee winkels met andere tijden (keten): twijfel
}

/** Tijden van een pagina: eerst wat de winkel zichtbaar op de pagina zet, dan schema.org (onzichtbaar, vaker verouderd). */
/** "Openingstijden: -- tijdelijk gesloten --" (J. Brunekreef): niet verbergen, wel zo tonen. Alleen vlak na "openingstijden" of als "wij zijn tijdelijk gesloten". */
export const tempClosed = text => /\b(?:openingstijd\w*|openingsuren)\b[^a-z0-9]{0,20}(?:(?:wij|we) zijn )?(?:tijdelijk|voorlopig) (?:gesloten|dicht)|\b(?:wij zijn|we zijn|de winkel is) (?:tijdelijk|voorlopig) (?:gesloten|dicht)|\b(?:we are|we're|the shop is|the store is) temporarily closed\b/i.test(text);
/** "Geen vaste openingstijden, maak een afspraak" (De Vries Antiek): er staat geen lijst, maar wel iets wat de bezoeker moet weten.
 *  Alleen gebruikt als er nergens tijden staan; "zaterdag 10-16, verder op afspraak" heeft gewoon tijden. */
// "vrijblijvend bezichtigen op afspraak" (Antiek & Chique), "Openingstijden: Mail of bel even voor een afspraak." (Antiekeprenten): zonder cijfers ertussen.
export const byAppointment = text => /\bgeen vaste openingstijden\b|\b(?:alleen|uitsluitend|enkel|bezoek\w*|bezichtig\w*|showroom|winkel)\s+(?:is\s+)?(?:graag\s+)?(?:alleen\s+|uitsluitend\s+)?(?:op|na|volgens)\s+(?:telefonische\s+)?afspraak|\bopeningstijden\W{0,5}(?:op|na|volgens)\s+afspraak|\bopeningstijden\s*:[^.\n\d]{0,40}\bafspraak\b|\b(?:open\s+|visits?\s+)?by appointment only\b|\bopen(?:ing)?\s+(?:only\s+)?by appointment\b/i.test(text);
/** addr: adres van de winkel. Meerdere vestigingen met eigen tijden op één pagina (Het Boelhuys /winkels): dan het stuk vanaf de eigen straat. */
export function hoursFromHtml(html, addr = '') {
  // Ankers: de straat ("Spoorstraat 60") of anders de postcode ("6902 PA": De Liemers schrijft "Hengelder 26A", OSM "Hengelderweg 26-A").
  // Het blok loopt tot de volgende postcode (volgende vestiging), anders 1500 tekens; loopt het toch in een andere vestiging, dan botst het en geeft het null.
  const text = toText(html), low = text.toLowerCase(), street = addr.split(',')[0].trim().toLowerCase(), pc = /\b[1-9]\d{3}\s?[a-z]{2}\b/i.exec(addr)?.[0];
  const find = s => [...low.matchAll(new RegExp(s, 'g'))].map(m => m.index); // elke plek: de eerste is soms de kop of voet van de pagina
  const ats = street.length > 5 && low.includes(street) ? find(street.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) : pc ? find(`\\b${pc.slice(0, 4)}\\s?${pc.slice(-2).toLowerCase()}\\b`) : [];
  // Volgende postcode = volgende vestiging; de eigen postcode (vlak na de straat: Terre des Hommes Oosterhout) telt niet.
  const block = at => { const nx = [...text.slice(at + 12).matchAll(/\b([1-9]\d{3})\s?[A-Z]{2}\b/g)].find(m => m[1] !== pc?.slice(0, 4))?.index; return parseHoursNL(text.slice(at, at + 12 + (nx ?? 1500))); };
  // Microdata (itemprop="openingHours" content/datetime="Mo 10:00-17:00", It Fean): zelfde controle als JSON-LD.
  const micro = [...html.matchAll(/itemprop=["']openingHours["'][^>]*?(?:content|datetime)=["']([^"']+)["']|(?:content|datetime)=["']([^"']+)["'][^>]*?itemprop=["']openingHours["']/gi)].map(m => m[1] ?? m[2]);
  const microLD = micro.length ? hoursLD(`<script type="application/ld+json">${JSON.stringify({ openingHours: micro })}</script>`) : null;
  const town = (/\b\d{4}\s?[A-Z]{2}\s+(.+)$/i.exec(addr)?.[1] ?? (addr.includes(',') ? addr.split(',').pop() : '')).trim();
  return parseHoursNL(text, town) ?? ats.reduce((r, at) => r ?? block(at), null) ?? hoursLD(html) ?? microLD;
}

/** "Molenstraat 39, …" en op de site staat "Molenstraat 51" maar nergens "Molenstraat 39": dat adres (de buurwinkel), anders null.
 *  Alleen het eerste getal telt (214-216 = 214, 39a = 39). */
export function neighbour(addr, text) {
  const m = /^(\D{5,}?)\s+(\d+)/.exec((addr ?? '').split(',')[0].trim()); if (!m) return null;
  const nums = [...text.matchAll(new RegExp(`(?<!\\p{L})${m[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+(\\d+)`, 'giu'))].map(x => x[1]);
  return nums.length && !nums.includes(m[2]) ? `${m[1]} ${nums[0]}` : null;
}

/** Sleutel voor de cache:host + pad, zonder www en slash. Winkels van één keten op één pagina delen hem. */
export const siteKey = u => { try { const x = new URL(/^https?:/i.test(u) ? u : 'https://' + u); return x.host.replace(/^www\./, '').toLowerCase() + x.pathname.replace(/\/$/, ''); } catch { return null; } };

/** Niet gelezen (fout, blokkade, even geen tijden op de pagina)? Dan de laatst gelezen tijden houden, tot 60 dagen oud.
 *  GitHub-servers worden door sommige sites geweigerd (2 nov: 84 winkels kwijt); `ok` is de datum van de laatste echte lezing
 *  en wordt de controledatum op de kaart, dus oude tijden ogen nooit vers. */
export function keep(res, prev, now = Date.now()) {
  const ok = prev?.oh && (prev.ok ?? prev.read);
  if (res.oh || res.dicht || res.afspraak || !ok || now - Date.parse(ok) > 60 * 864e5) return res;
  return { ...res, oh: prev.oh, page: prev.page, pc: prev.pc, ok, note: `${res.note} (tijden van ${ok.slice(0, 10)} bewaard)` };
}
