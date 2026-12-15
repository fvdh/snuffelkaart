import { expect, test } from 'vitest';
import { closedDays, dagLijst } from './hours';
import { ohText } from './bijdragen';

test('losse dichte dagen: dicht terwijl dezelfde weekdag anders open is', () => {
  const open: [number, number][] = [[600, 1080]];
  // 15 dec 2026 (di) + 21 dagen; dicht op 25, 26, 31 dec en 1 jan; maandag altijd dicht = gewoon, niet melden
  const h = Array.from({ length: 21 }, (_, i) => [10, 11, 16, 17].includes(i) || i % 7 === 6 ? [] : open);
  expect(closedDays(h, '2026-12-15', '2026-12-15')).toEqual(['2026-12-25', '2026-12-26', '2026-12-31', '2027-01-01']);
  expect(closedDays(h, '2026-12-15', '2026-12-30')).toEqual(['2026-12-31', '2027-01-01']);
  expect(dagLijst(['2026-12-25', '2026-12-26'])).toBe('vr 25 dec en za 26 dec');
  expect(ohText('Mo-Su 10:00-18:00; 2026 Dec 25,2026 Dec 26 off')).toBe('ma t/m zo 10:00–18:00 · 25 dec,26 dec dicht');
});
