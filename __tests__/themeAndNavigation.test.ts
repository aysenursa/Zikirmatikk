/// <reference types="jest" />
/// <reference types="node" />
import * as fs from 'fs';
import * as path from 'path';
import { pinkTheme } from '../src/theme/pinkTheme';

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

function parseHexRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

describe('pinkTheme palette', () => {
  it('defines valid hex colors with cohesive rose/pink tones', () => {
    const colorEntries = Object.entries(pinkTheme.colors);
    expect(colorEntries.length).toBeGreaterThanOrEqual(15);

    for (const [, hex] of colorEntries) {
      expect(hex).toMatch(HEX_COLOR_REGEX);
    }

    // Core pink/rose keys exist and exhibit rose/pink RGB characteristics (r >= b > g or blush tint)
    const primaryRgb = parseHexRgb(pinkTheme.colors.primary);
    expect(primaryRgb.r).toBeGreaterThan(200);
    expect(primaryRgb.b).toBeGreaterThan(primaryRgb.g);

    const bgRgb = parseHexRgb(pinkTheme.colors.background);
    expect(bgRgb.r).toBe(255);
    expect(bgRgb.b).toBeGreaterThan(bgRgb.g);

    expect(pinkTheme.colors.surface).toBe('#FFFFFF');
    expect(pinkTheme.colors.tabActive).toBe(pinkTheme.colors.primary);

    // Gradients, spacing, radius, and shadows are defined
    for (const gradient of Object.values(pinkTheme.gradients)) {
      expect(gradient.length).toBeGreaterThanOrEqual(2);
      for (const stop of gradient) {
        expect(stop).toMatch(HEX_COLOR_REGEX);
      }
    }
    expect(pinkTheme.spacing.md).toBeGreaterThan(0);
    expect(pinkTheme.radius.full).toBe(9999);
    expect(pinkTheme.shadows.card).toBeDefined();
    expect(pinkTheme.shadows.button).toBeDefined();
  });
});

describe('AppNavigator static tab order verification', () => {
  it('defines the 4 bottom tabs in exact left-to-right order: Sayaç -> Namaz Vakitleri -> Günlük -> Profil', () => {
    const navigatorPath = path.resolve(__dirname, '../src/navigation/AppNavigator.tsx');
    const source = fs.readFileSync(navigatorPath, 'utf8');

    expect(source).toContain('initialRouteName="Sayac"');

    const tabScreenRegex = /<Tab\.Screen([\s\S]*?)\/>/g;
    const matches = Array.from(source.matchAll(tabScreenRegex));

    expect(matches).toHaveLength(4);

    const extractedTabs = matches.map((match) => {
      const block = match[1];
      const nameMatch = block.match(/name="([^"]+)"/);
      const labelMatch = block.match(/tabBarLabel:\s*'([^']+)'/);
      return {
        name: nameMatch?.[1] ?? null,
        label: labelMatch?.[1] ?? null,
      };
    });

    expect(extractedTabs).toEqual([
      { name: 'Sayac', label: 'Sayaç' },
      { name: 'NamazVakitleri', label: 'Namaz Vakitleri' },
      { name: 'Gunluk', label: 'Günlük' },
      { name: 'Profil', label: 'Profil' },
    ]);
  });
});
