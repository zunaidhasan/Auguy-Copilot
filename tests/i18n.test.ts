import { describe, expect, it } from 'vitest';
import { dictionaries, LOCALES } from '@/i18n/dictionaries';

describe('i18n dictionaries (FR/EN/NL parity)', () => {
  it('all three locales exist', () => {
    expect(LOCALES).toEqual(['fr', 'en', 'nl']);
    for (const l of LOCALES) expect(dictionaries[l]).toBeTruthy();
  });

  it('every FR key exists in EN and NL with non-empty values', () => {
    const fr = dictionaries.fr as Record<string, string>;
    for (const [key, value] of Object.entries(fr)) {
      expect(value.length, `fr key ${key} empty`).toBeGreaterThan(0);
      expect((dictionaries.en as Record<string, string>)[key], `en missing ${key}`).toBeTruthy();
      expect((dictionaries.nl as Record<string, string>)[key], `nl missing ${key}`).toBeTruthy();
    }
  });

  it('no extra keys in EN or NL', () => {
    const frKeys = new Set(Object.keys(dictionaries.fr));
    for (const key of Object.keys(dictionaries.en)) expect(frKeys.has(key), `en extra key ${key}`).toBe(true);
    for (const key of Object.keys(dictionaries.nl)) expect(frKeys.has(key), `nl extra key ${key}`).toBe(true);
  });

  it('t() falls back to FR then key', async () => {
    const { t } = await import('@/i18n/dictionaries');
    expect(t('nav.dashboard', 'en')).toBe('Dashboard');
    expect(t('nav.dashboard', 'nl')).toBe('Dashboard');
    expect(t('nav.dashboard', 'fr')).toBe('Tableau de bord');
  });
});
