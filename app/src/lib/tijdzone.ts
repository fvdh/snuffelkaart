// Tijden voor schema.org (Event-JSON-LD): Nederlandse kloktijd met de offset van díe dag. Niet getTimezoneOffset(): dat is de
// tijdzone van de buildmachine, en CI draait in UTC ("09:00+00:00" las Google als 11:00 Nederlandse tijd).
const fmt = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Amsterdam', timeZoneName: 'longOffset' });

/** Offset van Amsterdam op die datum, rond het middaguur (de wissel valt 's nachts): "+01:00" in de winter, "+02:00" in de zomer.
 *  ponytail: één offset per dag; een tijd vóór 3 uur 's nachts op de wisseldag zit er een uur naast. Markten zijn overdag. */
export const nlOffset = (iso: string) => {
  const z = fmt.formatToParts(new Date(`${iso}T12:00:00Z`)).find(p => p.type === 'timeZoneName')?.value ?? 'GMT';
  return z === 'GMT' ? '+00:00' : z.slice(3);
};

/** "2027-04-18", 540 → "2027-04-18T09:00:00+02:00". Minuten vanaf 1440 (tot na middernacht) vallen op de volgende dag. */
export const nlDateTime = (iso: string, min: number) => {
  const d = min >= 1440 ? new Date(Date.parse(`${iso}T00:00:00Z`) + 864e5).toISOString().slice(0, 10) : iso, m = min % 1440;
  return `${d}T${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:00${nlOffset(d)}`;
};
