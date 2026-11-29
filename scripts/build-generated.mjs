// Génère deux fichiers à partir des sources (lancé automatiquement après « npm install ») :
// - src/map/mapHtml.generated.ts : la page de la carte (Leaflet + moteur + style + police), en un seul texte ;
// - src/map/icons.generated.ts   : les dessins game-icons retenus (scripts/icon-catalog.json pour les lieux,
//   scripts/person-icon-catalog.json pour les personnes), avec leurs tracés.
// Ces fichiers ne sont pas dans git (voir .gitignore).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'package.json'));
const read = (p) => readFileSync(p, 'utf8');

// ---------------------------------------------------------------- Dessins
const iconSet = JSON.parse(read(require.resolve('@iconify-json/game-icons/icons.json')));
const catalogPath = path.join(root, 'scripts/icon-catalog.json');
const catalog = existsSync(catalogPath) ? JSON.parse(read(catalogPath)) : [];

// Dessins utilisés par défaut dans le code (src/map/geometry.ts, formulaires) : toujours présents.
const REQUIRED = [
  ['village', 'Village', 'habitat', 'place'],
  ['modern-city', 'Ville', 'habitat', 'place'],
  ['huts-village', 'Hameau', 'habitat', 'place'],
  ['house', 'Maison', 'habitat', 'place'],
  ['wood-cabin', 'Cabane en bois', 'habitat', 'place'],
  ['castle', 'Château', 'habitat', 'place'],
  ['church', 'Église', 'habitat', 'place'],
  ['lighthouse', 'Phare', 'habitat', 'place'],
  ['hospital', 'Hôpital', 'habitat', 'place'],
  ['school-bag', 'École', 'objets', 'place'],
  ['palm-tree', 'Palmier', 'nature', 'place'],
  ['island', 'Île', 'nature', 'place'],
  ['mountaintop', 'Sommet', 'nature', 'place'],
  ['mountains', 'Montagnes', 'nature', 'place'],
  ['forest', 'Forêt', 'nature', 'place'],
  ['pine-tree', 'Sapin', 'nature', 'place'],
  ['waves', 'Vagues', 'nature', 'place'],
  ['river', 'Rivière', 'nature', 'place'],
  ['road', 'Route', 'lieux', 'place'],
  ['flag-objective', 'Drapeau', 'lieux', 'place'],
  ['subway-train', 'Métro', 'vehicules', 'vehicle'],
  ['sailboat', 'Voilier', 'vehicules', 'vehicle'],
  ['car-key', 'Voiture', 'vehicules', 'vehicle'],
];
// Mots-clés en plus pour des recherches courantes sans dessin dédié.
const EXTRA_KEYWORDS = {
  'lily-pads': ['lac', 'mare', 'étang', 'eau'],
  waves: ['lac', 'mer', 'océan', 'eau'],
  'big-wave': ['mer', 'océan', 'tsunami'],
  'wave-crest': ['mer', 'océan', 'plage'],
  island: ['plage', 'mer'],
  'palm-tree': ['plage', 'tropiques'],
  'sand-castle': ['plage', 'sable'],
  'beach-bucket': ['plage', 'sable'],
  river: ['eau', 'fleuve', 'ruisseau'],
  'modern-city': ['ville', 'gratte-ciel', 'immeuble', 'métropole'],
  'subway-train': ['train', 'métro', 'gare', 'tgv'],
  'boat-fishing': ['lac', 'pêche'],
  // Pas de dessin « place de ville / village » chez game-icons : on propose ce qu'on trouve sur une place.
  fountain: ['place', 'place du village', 'square', 'esplanade'],
  obelisk: ['place', 'monument', 'esplanade'],
  'clock-tower': ['place', 'mairie', 'beffroi', 'centre-ville'],
  'park-bench': ['place', 'square', 'jardin public'],
  'street-light': ['place', 'rue', 'réverbère'],
};
const byName = new Map(catalog.map((c) => [c.name, c]));
for (const [name, label, category, kind] of REQUIRED) {
  if (!byName.has(name) && iconSet.icons[name]) byName.set(name, { name, label, category, keywords: [label.toLowerCase()], kind });
}
for (const [name, extra] of Object.entries(EXTRA_KEYWORDS)) {
  const c = byName.get(name);
  if (c) c.keywords = [...new Set([...c.keywords, ...extra])];
}
const icons = [...byName.values()]
  .filter((c) => iconSet.icons[c.name])
  .map((c) => ({ ...c, body: iconSet.icons[c.name].body.replace(/fill="currentColor"/g, '') }));
// Dessins des personnes (scripts/person-icon-catalog.json) : un catalogue à part, pour ne pas mélanger avec les lieux.
const personCatalogPath = path.join(root, 'scripts/person-icon-catalog.json');
const personCatalog = existsSync(personCatalogPath) ? JSON.parse(read(personCatalogPath)) : [];
const personIcons = personCatalog
  .filter((c) => iconSet.icons[c.name])
  .map((c) => ({ ...c, kind: 'person', body: iconSet.icons[c.name].body.replace(/fill="currentColor"/g, '') }));
writeFileSync(
  path.join(root, 'src/map/icons.generated.ts'),
  `// Généré par scripts/build-generated.mjs — ne pas modifier.\n` +
    `// Dessins : game-icons.net (CC BY 3.0), voir l'écran « À propos ».\n` +
    `import type { IconDef, PersonIconDef } from './icons';\n` +
    `export const ICONS: IconDef[] = ${JSON.stringify(icons)};\n` +
    `export const PERSON_ICONS: PersonIconDef[] = ${JSON.stringify(personIcons)};\n`,
);

// ---------------------------------------------------------------- Page de la carte
const leafletJs = read(require.resolve('leaflet/dist/leaflet.js'));
const leafletCss = read(require.resolve('leaflet/dist/leaflet.css'));
const { buildCoast } = await import('./map/build-coast.mjs');
const coastData = buildCoast(JSON.parse(read(require.resolve('world-atlas/land-10m.json'))));
const runtime = `window.COAST_B64=${JSON.stringify(coastData.b64)};\n` + read(path.join(root, 'scripts/map/continents.js')) + '\n' + read(path.join(root, 'scripts/map/runtime.js'));
const style = read(path.join(root, 'scripts/map/style.css'));
const font = readFileSync(require.resolve('@expo-google-fonts/im-fell-english/400Regular/IMFellEnglish_400Regular.ttf')).toString('base64');

const img64 = (n) => readFileSync(path.join(root, 'assets/ui', n)).toString('base64');
const compass = `<img id="compass" alt="" aria-hidden="true" src="data:image/png;base64,${img64('boussole-sans-fond-256.png')}">`;

const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<style>@font-face{font-family:'IM Fell English';src:url(data:font/ttf;base64,${font}) format('truetype');font-display:block}
${leafletCss}
${style}</style></head><body>
<div id="map"></div><div id="vignette"></div>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<filter id="wc" x="-40%" y="-40%" width="180%" height="180%" color-interpolation-filters="sRGB">
<feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="7" result="n"/>
<feDisplacementMap in="SourceGraphic" in2="n" scale="22" xChannelSelector="R" yChannelSelector="G" result="d"/>
<feGaussianBlur in="d" stdDeviation="2.6"/></filter></defs></svg>
${compass}
<div id="controls"><button id="zpaint" type="button" aria-label="Modeler la carte (pinceau)" aria-pressed="false"><img alt="" src="data:image/png;base64,${img64('pinceau-64.png')}"></button><button id="zin" type="button" aria-label="Zoomer"><img alt="" src="data:image/png;base64,${img64('zoom-plus-fin-64.png')}"></button><button id="zout" type="button" aria-label="Dézoomer"><img alt="" src="data:image/png;base64,${img64('zoom-moins-fin-64.png')}"></button><button id="zfit" type="button" aria-label="Voir tous les lieux"><img alt="" src="data:image/png;base64,${img64('recentrer-fin-64.png')}"></button><div id="zslide" role="slider" tabindex="0" aria-label="Zoom" aria-valuemin="2" aria-valuemax="20"><div id="ztrack"></div><div id="zthumb"></div></div></div>
<div id="mini" aria-label="Vue d’ensemble de la carte"></div>
<div id="paintbar" role="toolbar" aria-label="Pinceau">
<button type="button" data-mode="land" class="on" aria-pressed="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17c2-5 5-8 8-8s5 2 8 0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M4 17c3 2 12 2 16-1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>Terre</button>
<button type="button" data-mode="water" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>Eau</button>
<button type="button" data-mode="erase" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 15l7-8 6 5-6 7H8z M9 11l6 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>Gomme</button>
<label class="psize" title="Taille du pinceau"><span aria-hidden="true">●</span><input id="psize" type="range" min="6" max="70" value="22" aria-label="Taille du pinceau"></label>
<button type="button" id="pundo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7L4 12l5 5M4 12h10a6 6 0 010 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" transform="translate(0,-3)"/></svg>Annuler</button>
<button type="button" id="pdone" class="done"><img alt="" src="data:image/png;base64,${img64('coche.png')}">Terminé</button>
</div>
<div id="empty"><div>Ta carte est encore vierge.<em>Elle se dessinera au fil de tes rêves.</em></div></div>
<script>${leafletJs.replace(/<\/script/gi, '<\\/script')}</script>
<script>${runtime.replace(/<\/script/gi, '<\\/script')}</script>
</body></html>`;

writeFileSync(
  path.join(root, 'src/map/mapHtml.generated.ts'),
  `// Généré par scripts/build-generated.mjs — ne pas modifier.\nexport const MAP_HTML: string = ${JSON.stringify(html)};\n`,
);

console.log(`Carte générée (${Math.round(html.length / 1024)} ko), ${icons.length} dessins, côtes : ${coastData.rings} contours.`);
