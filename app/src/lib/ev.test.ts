import { expect, test, vi } from 'vitest';
import { source } from './ev';

vi.stubGlobal('location', { hostname: 'snuffelkaart.nl' });

test('bron: verwijzer, utm_source van AI-chats, in-app-browsers', () => {
  expect(source('https://www.google.com/', '')).toBe('google');
  expect(source('https://snuffelkaart.nl/kaart/', '')).toBe('intern');
  expect(source('', '?utm_source=chatgpt.com')).toBe('chatgpt');
  expect(source('', '?utm_source=perplexity.ai')).toBe('perplexity');
  expect(source('', '', 'Mozilla/5.0 (iPhone) [FBAN/FBIOS;FBAV/450.0]')).toBe('facebook');
  expect(source('', '', 'Mozilla/5.0 Instagram 300.0')).toBe('instagram');
  expect(source('', '?via=badge')).toBe('badge');
  expect(source('', '')).toBe('direct');
});
