import { describe, expect, it } from 'vitest';

/**
 * Piège de Metro : pour `import './x'`, il essaie `x.android.ts`, `x.ts`, puis seulement `x.android.tsx`.
 * Si la version Android et la version commune n'ont pas la même extension (.ts / .tsx), Android charge la version
 * commune (c'est ce qui a empêché les widgets de marcher jusqu'en v0.15.4). Elles doivent donc avoir la même.
 */
describe('fichiers par plateforme', () => {
  it('chaque version .android / .web a la même extension que la version commune', () => {
    const files = Object.keys((import.meta as unknown as { glob: (p: string) => Record<string, unknown> }).glob('./**/*.{ts,tsx}'));
    expect(files.length).toBeGreaterThan(50);
    const set = new Set(files);
    const problems: string[] = [];
    for (const f of files) {
      const m = /^(.*)\.(android|web|native)\.(tsx?)$/.exec(f);
      if (!m) continue;
      const other = m[3] === 'ts' ? `${m[1]}.tsx` : `${m[1]}.ts`;
      if (set.has(other)) problems.push(`${f} ↔ ${other}`);
    }
    expect(problems).toEqual([]);
  });
});
