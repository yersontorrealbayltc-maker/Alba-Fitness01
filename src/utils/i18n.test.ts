import { describe, expect, it } from 'vitest';
import {
  APP_LANGUAGES,
  containsHiddenWord,
  convertCmToDisplay,
  convertDisplayToCm,
  convertDisplayToKg,
  convertKgToDisplay,
  filterByHiddenWords,
  formatLengthUnit,
  formatWeightUnit,
  tAlba,
} from './i18n';

describe('i18n and unit conversions', () => {
  it('supports all 6 languages and translates settings, nav, mode, home, and tracker keys', () => {
    expect(APP_LANGUAGES.map((l) => l.code)).toEqual(['es', 'en', 'pt', 'fr', 'de', 'it']);
    expect(tAlba('es', 'settings.title')).toBe('Configuración y actividad');
    expect(tAlba('en', 'settings.title')).toBe('Settings & Activity');
    expect(tAlba('fr', 'social.savePost')).toBe('Enregistrer');
    expect(tAlba('de', 'unknown.key')).toBe('unknown.key');

    const requiredKeys = [
      'mode.fitness',
      'mode.social',
      'nav.home',
      'nav.training',
      'nav.feed',
      'nav.videos',
      'nav.explore',
      'home.dailyHydration',
      'home.offlineBanner',
      'tracker.weightTitle',
      'tracker.bmiTitle',
    ];
    for (const lang of APP_LANGUAGES) {
      for (const key of requiredKeys) {
        expect(tAlba(lang.code, key)).not.toBe(key);
      }
    }
    expect(tAlba('en', 'home.hello', { name: 'Ana' })).toBe('Hi, Ana');
  });

  it('converts between kg/lb and cm/in accurately', () => {
    expect(convertKgToDisplay(100, 'kg')).toBe(100);
    expect(convertKgToDisplay(100, 'lb')).toBeCloseTo(220.5, 1);
    expect(convertDisplayToKg(220.46, 'lb')).toBeCloseTo(100, 1);
    expect(formatWeightUnit(75, 'kg')).toBe('75 kg');
    expect(formatWeightUnit(100, 'lb')).toBe('220.5 lb');

    expect(convertCmToDisplay(100, 'cm')).toBe(100);
    expect(convertCmToDisplay(100, 'in')).toBeCloseTo(39.4, 1);
    expect(convertDisplayToCm(39.37, 'in')).toBeCloseTo(100, 1);
    expect(formatLengthUnit(80, 'cm')).toBe('80 cm');
  });

  it('filters content by hidden words and muted hashtags accent-insensitively', () => {
    expect(containsHiddenWord('Rutina de DÉFICIT extremo', ['deficit'])).toBe(true);
    expect(containsHiddenWord('Entrenamiento limpio', ['esteroides'])).toBe(false);

    const posts = [
      { id: '1', text: 'Hoy tocó día de pierna #hipertrofia' },
      { id: '2', text: 'Suplementos milagrosos #spamfit' },
      { id: '3', text: 'Sesión de movilidad #recuperacion' },
    ];
    const filtered = filterByHiddenWords(
      posts,
      (p) => p.text,
      ['milagrosos'],
      ['#recuperacion']
    );
    expect(filtered.map((p) => p.id)).toEqual(['1']);
  });
});
