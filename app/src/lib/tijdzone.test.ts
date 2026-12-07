import { expect, test } from 'vitest';
import { nlOffset, nlDateTime } from './tijdzone';

test('tijden in Nederlandse tijd, los van de tijdzone van de machine', () => {
  const tz = process.env.TZ;
  try {
    for (const t of ['UTC', 'America/New_York', 'Europe/Amsterdam']) {
      process.env.TZ = t; // CI bouwt in UTC; de uitkomst mag daar niet van afhangen
      expect(nlOffset('2027-01-17')).toBe('+01:00'); // wintertijd
      expect(nlOffset('2027-04-18')).toBe('+02:00'); // zomertijd
      expect(nlDateTime('2027-04-18', 540)).toBe('2027-04-18T09:00:00+02:00');
      expect(nlDateTime('2026-12-13', 600)).toBe('2026-12-13T10:00:00+01:00');
      expect(nlDateTime('2027-03-28', 600)).toBe('2027-03-28T10:00:00+02:00'); // wisseldag: om 10 uur al zomertijd
      expect(nlDateTime('2027-11-06', 1440 + 60)).toBe('2027-11-07T01:00:00+01:00'); // na middernacht: volgende dag
    }
  } finally { process.env.TZ = tz; }
});
