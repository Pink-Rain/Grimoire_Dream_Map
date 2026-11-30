// Journal de démonstration pour les captures de la page de présentation (site/img) : 3 mois de rêves et de nuits,
// lieux réels autour de Montpellier + terres imaginaires. Utilisation : TZ=Europe/Paris node scripts/site-demo.mjs <fichier.json>
// puis Réglages › Importer des données dans la version web (horloge du navigateur fixée au 29/11/2026 10:19:15,
// moment où le bateau est en mer sur la carte).
import { writeFileSync } from 'node:fs';

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const some = (a, n) => [...a].sort(() => rnd() - 0.5).slice(0, n);
let n = 0;
const uuid = () => {
  n++;
  const h = (x) => x.toString(16).padStart(8, '0');
  return `${h(n * 2654435761 >>> 0)}-${h(n * 40503).slice(0, 4)}-4${h(n).slice(-3)}-a${h(n * 7).slice(-3)}-${h(n * 97).slice(-4)}${h(n * 13)}`;
};
const iso = (d) => d.toISOString();
const ymd = (d) => d.toISOString().slice(0, 10);
const base = (date) => ({ id: uuid(), createdAt: iso(date), updatedAt: iso(date), deleted: false });

const T0 = new Date('2026-08-20T09:00:00Z');
const occ = (city, county = 'Hérault') => ({ city, county, state: 'Occitanie', country: 'France' });

// ---------------------------------------------------------------- Lieux
const P = {};
const place = (key, o) => (P[key] = { ...base(T0), layer: 0, ...o });
place('mtp', { name: 'Montpellier', kind: 'place', real: true, icon: 'modern-city', size: 5, lat: 43.6108, lon: 3.8767, address: 'Montpellier, Hérault, Occitanie, France', admin: occ('Montpellier'), role: 'home' });
place('sete', { name: 'Sète', kind: 'place', real: true, icon: 'lighthouse', size: 4.5, lat: 43.4028, lon: 3.6967, address: 'Sète, Hérault, Occitanie, France', admin: occ('Sète') });
place('pic', { name: 'Pic Saint-Loup', kind: 'place', real: true, icon: 'mountains', size: 4.5, lat: 43.7797, lon: 3.8133, address: 'Pic Saint-Loup, Cazevieille, Hérault, Occitanie, France', admin: occ('Cazevieille') });
place('nimes', { name: 'La maison de Grand-mère', kind: 'place', real: true, icon: 'house', size: 3.5, lat: 43.693, lon: 3.806, address: 'Saint-Gély-du-Fesc, Hérault, Occitanie, France', admin: occ('Saint-Gély-du-Fesc'), role: 'old' });
place('cite', { name: 'La Cité de verre', kind: 'place', real: false, icon: 'elven-castle', size: 5.5, lat: 43.74, lon: 3.40, parentId: null });
place('tour', { name: 'Tour des brumes', kind: 'place', real: false, icon: 'observatory', size: 3.5, lat: 43.86, lon: 3.37, parentId: null, relation: { dir: 'north', placeId: '' } });
place('foret', { name: 'Forêt des lanternes', kind: 'place', real: false, icon: 'birch-trees', size: 5, lat: 43.66, lon: 3.24, parentId: null });
place('lac', { name: 'Lac d’argent', kind: 'place', real: false, icon: 'bridge', size: 4.5, lat: 43.75, lon: 3.53, parentId: null, terrain: 'water' });
place('biblio', { name: 'La bibliothèque engloutie', kind: 'place', real: false, icon: 'bookshelf', size: 4.5, lat: 43.30, lon: 3.60, parentId: null, terrain: 'island' });
place('grotte', { name: 'La grotte aux cristaux', kind: 'place', real: false, icon: 'underground-cave', size: 4, lat: 43.24, lon: 3.80, parentId: null, terrain: 'island' });
place('train', { name: 'Le train de nuit', kind: 'vehicle', real: false, icon: 'steam-locomotive', size: 3, lat: 43.5, lon: 3.78, route: { fromId: '', toId: '' } });
place('bateau', { name: 'Le bateau-lune', kind: 'vehicle', real: false, icon: 'paddle-steamer', size: 3, lat: 43.3, lon: 3.5, route: { fromId: '', toId: '' } });
P.tour.relation.placeId = P.cite.id;
P.tour.parentId = P.cite.id;
P.lac.parentId = null;
P.train.route = { fromId: P.mtp.id, toId: P.pic.id, points: [[43.6108, 3.8767], [43.64, 3.97], [43.72, 3.95], [43.7797, 3.8133]] };
P.bateau.route = { fromId: P.sete.id, toId: P.sete.id, points: [[43.4028, 3.6967], [43.36, 3.98], [43.27, 4.16], [43.15, 4.05], [43.12, 3.62], [43.4028, 3.6967]] };

// ---------------------------------------------------------------- Personnes
const H = {};
const person = (key, name, real, link, icon) => (H[key] = { ...base(T0), name, real, link, ...(icon ? { icon } : {}) });
person('gm', 'Grand-mère', true, 'famille');
person('lea', 'Léa', true, 'ami');
person('mathis', 'Mathis', true, 'travail');
person('chat', 'Pistache', true, 'animal');
person('carto', 'Le Cartographe', false, 'personnage');
person('dame', 'La dame aux clés', false, 'personnage');

// ---------------------------------------------------------------- Rêves
const STORIES = [
  ['La bibliothèque sous la mer', 'Je marchais dans un long couloir de bibliothèque, mais les fenêtres donnaient sur le fond de la mer. Des poissons lents passaient entre les étagères sans mouiller les livres.\n\nMa grand-mère était assise à une table de lecture et me disait que tous ces livres étaient les rêves que j’avais oubliés. J’en ai ouvert un : les pages étaient vides, mais elles sentaient le sel et la pluie.', ['biblio', 'sete'], ['gm'], ['#5b6bd6', '#e0905a', '#3fa3a0']],
  ['Le train qui ne s’arrêtait pas', 'Le train de nuit filait le long de la côte. Chaque gare portait le nom d’un jour de la semaine, mais on ne s’arrêtait jamais. Léa jouait aux cartes avec le contrôleur.', ['train', 'sete', 'mtp'], ['lea'], ['#2d2756', '#d2a64b']],
  ['La Cité de verre', 'Toute une ville en verre, posée sur une colline. On voyait les gens vivre à travers les murs. Le Cartographe m’a montré une carte qui se dessinait toute seule, à mesure que je marchais.', ['cite'], ['carto'], ['#9fd6e8', '#ab9ae8']],
  ['Au sommet du Pic', 'Je montais au Pic Saint-Loup avec Mathis, il faisait nuit mais le ciel était plein d’arcs-en-ciel. En haut, il y avait une porte en bois au milieu de rien.', ['pic'], ['mathis'], ['#e8a96c', '#7fc7a8']],
  ['La dame aux clés', 'Une dame avec des centaines de clés à la ceinture m’attendait au bord du lac d’argent. Elle cherchait la serrure de la lune.', ['lac', 'cite'], ['dame'], ['#c9d1e0', '#5b6bd6']],
  ['Pistache parle', 'Mon chat s’est mis à parler, très poliment, pour me dire que la maison avait déménagé pendant la nuit.', ['mtp'], ['chat'], ['#e0905a']],
  ['La forêt des lanternes', 'Des lanternes pendaient à chaque branche, elles s’allumaient quand je retenais mon souffle. Je savais que je rêvais, alors j’ai essayé de voler entre les arbres.', ['foret'], [], ['#d2a64b', '#2f6b4f']],
  ['Chez Grand-mère', 'La maison de Grand-mère, mais avec des pièces en plus que je ne connaissais pas. Dans l’une d’elles, la mer entrait par la fenêtre.', ['nimes'], ['gm'], ['#ee8296', '#3fa3a0']],
  ['La grotte aux cristaux', 'Le bateau-lune nous a déposés devant une grotte pleine de cristaux qui chantaient. Léa disait qu’il fallait chuchoter pour ne pas les réveiller.', ['grotte', 'bateau'], ['lea'], ['#ab9ae8', '#9fd6e8']],
  ['L’examen oublié', 'Je devais passer un examen à Montpellier mais je n’avais rien révisé, et la salle changeait de place à chaque fois que je tournais la tête.', ['mtp'], ['mathis'], ['#6b4650']],
  ['La tour des brumes', 'En haut d’une tour perdue dans la brume, un télescope montrait d’autres rêves, comme des fenêtres allumées dans la nuit.', ['tour', 'cite'], ['carto'], ['#bcb1cc', '#2d2756']],
  ['La plage à l’envers', 'À Sète, la mer était au-dessus de nous, comme un ciel. On pouvait y lancer des cailloux qui ne retombaient jamais.', ['sete'], ['lea'], ['#3fa3a0', '#f3dcca']],
];
const QUICK = ['Chute dans l’escalier', 'Une voix au téléphone', 'Des escaliers sans fin', 'Un jardin sous la neige', 'Perdue dans la gare', 'Le cheval blanc', 'La porte bleue'];
const EMO = ['joie', 'serenite', 'amour', 'emerveillement', 'excitation', 'liberte', 'surprise', 'curiosite', 'nostalgie', 'tristesse', 'solitude', 'peur', 'angoisse'];
const WEATHER = ['soleil', 'eclaircies', 'nuageux', 'averses', 'pluie', 'neige', 'orage', 'arc-en-ciel', 'brouillard'];
const TIMES = ['aube', 'midi', 'crepuscule', 'nuit'];
const GENRES = ['Aventure', 'Fantastique', 'Mystère', 'Comédie', 'Drame', 'Romance'];
const AMB = ['Paisible', 'Magique', 'Étrange', 'Mystérieux', 'Nostalgique', 'Mélancolique', 'Épique'];
const TAGS = ['mer', 'livres', 'voyage', 'famille', 'eau', 'vol', 'lumière', 'clés', 'nuit étoilée', 'école'];
const MOOD_EMOJI = [['😡', '🤮', '😭'], ['😱', '😤', '😔'], ['🫩', '🙄', '🫠'], ['🙃', '🤭', '🙂'], ['🤗', '🥰', '😎'], ['😍', '😁', '🤣']];

const sleeps = [];
const dreams = [];
const hm = (min) => `${String(Math.floor(((min % 1440) + 1440) % 1440 / 60)).padStart(2, '0')}:${String(((min % 60) + 60) % 60).padStart(2, '0')}`;
const END = new Date('2026-11-28T00:00:00Z');
let story = 0;
for (let d = new Date('2026-08-24T00:00:00Z'); d <= END; d = new Date(d.getTime() + 86400000)) {
  const night = ymd(d);
  const wake = new Date(d.getTime() + 86400000);
  const weekend = [5, 6].includes(d.getUTCDay());
  const bed = 22 * 60 + 45 + Math.round(rnd() * 90) + (weekend ? 50 : 0);
  const asleep = bed + 8 + Math.round(rnd() * 30);
  const wk = 24 * 60 + 6 * 60 + 50 + Math.round(rnd() * 70) + (weekend ? 70 : 0);
  const up = wk + 5 + Math.round(rnd() * 25);
  const factors = some(['Café', 'Thé', 'Écrans tard', 'Sport', 'Stress', 'Lecture', 'Méditation', 'Repas tardif'], Math.floor(rnd() * 3));
  const quality = Math.max(1, Math.min(5, Math.round(3.4 + rnd() * 1.8 - (factors.includes('Stress') ? 1 : 0) - (factors.includes('Écrans tard') ? 0.6 : 0) + (factors.includes('Méditation') ? 0.7 : 0))));
  const created = new Date(`${ymd(wake)}T${hm(up)}:00`);
  const s = {
    ...base(created), date: bed >= 1440 ? ymd(wake) : night, bedTime: hm(bed), asleepTime: hm(asleep), wakeTime: hm(wk), upTime: hm(up),
    interruptions: rnd() < 0.3 ? [{ id: uuid(), from: '03:1' + Math.floor(rnd() * 9), to: '03:3' + Math.floor(rnd() * 9) }] : [],
    quality, energy: Math.max(1, Math.min(5, quality + Math.round(rnd() * 2 - 1))), factors,
    sleepPlaces: rnd() < 0.06 ? ['Hôtel'] : ['Chez moi'], wakeMood: Math.max(0, Math.min(5, quality + Math.round(rnd() * 2 - 1.3))),
    wakeEmotions: some(['Sérénité', 'Fatigue', 'Joie', 'Curiosité', 'Nostalgie'], Math.floor(rnd() * 2)),
  };
  s.wakeMoodEmoji = pick(MOOD_EMOJI[s.wakeMood]);
  sleeps.push(s);
  if (rnd() < 0.05) {
    sleeps.push({ ...base(new Date(`${ymd(wake)}T15:40:00`)), date: ymd(wake), bedTime: '14:10', asleepTime: '14:20', wakeTime: '15:05', upTime: '15:10', interruptions: [], quality: 4, energy: 4, factors: [], sleepPlaces: ['Canapé'] });
  }
  // Rêves de cette nuit
  const count = rnd() < 0.62 ? (rnd() < 0.2 ? 2 : 1) : 0;
  for (let i = 0; i < count; i++) {
    const quick = rnd() < 0.25;
    const st = STORIES[story++ % STORIES.length];
    const mood = Math.max(0, Math.min(5, Math.round(2.6 + rnd() * 2.6 + (quality - 3) * 0.5)));
    const t = new Date(created.getTime() + (3 + Math.round(rnd() * 25)) * 60000 + i * 600000);
    const dr = {
      ...base(t), dreamDate: ymd(wake), kind: quick ? 'quick' : 'full', sleepId: s.id,
      title: quick ? pick(QUICK) : st[0], text: quick ? '' : st[1],
      placeIds: (quick ? st[2].slice(0, 1) : st[2]).map((k) => P[k].id), peopleIds: (quick ? [] : st[3]).map((k) => H[k].id),
      colors: quick ? [] : st[4], mood, moodEmoji: pick(MOOD_EMOJI[mood]), lucidity: rnd() < 0.16 ? 2 + Math.floor(rnd() * 4) : rnd() < 0.2 ? 1 : 0,
      clarity: 1 + Math.floor(rnd() * 5), atmosphere: 1 + Math.floor(rnd() * 5),
      emotions: some(mood >= 3 ? EMO.slice(0, 10) : EMO.slice(7), 1 + Math.floor(rnd() * 2)), weather: [pick(WEATHER)], timeOfDay: [pick(TIMES)],
      dreamTypes: mood <= 1 ? [rnd() < 0.5 ? 'cauchemar' : 'mauvais'] : rnd() < 0.12 ? [pick(['recurrent', 'faux-reveil', 'reve-dans-reve'])] : [],
      genres: [pick(GENRES)], ambiances: [pick(AMB)], tags: some(TAGS, Math.floor(rnd() * 3)), media: [],
      completedAt: null,
    };
    if (quick && rnd() < 0.5) {
      dr.kind = 'full'; dr.title = st[0]; dr.text = st[1]; dr.colors = st[4];
      dr.completedAt = iso(new Date(t.getTime() + (2 + rnd() * 30) * 3600000));
    }
    dreams.push(dr);
  }
}
// Le dernier rêve = la bibliothèque (capture du journal), une note rapide juste avant.
const last = dreams[dreams.length - 1];
Object.assign(last, { title: STORIES[0][0], text: STORIES[0][1], kind: 'full', placeIds: STORIES[0][2].map((k) => P[k].id), peopleIds: [H.gm.id], colors: STORIES[0][4], mood: 4, moodEmoji: '🥰', lucidity: 2, clarity: 4, emotions: ['emerveillement', 'nostalgie'], weather: ['pluie'], timeOfDay: ['nuit'], tags: ['mer', 'livres'], genres: ['Fantastique'], ambiances: ['Paisible'], dreamTypes: [] });

const all = { dreams, people: Object.values(H), places: Object.values(P), sleeps };
const shards = [];
for (const [collection, recs] of Object.entries(all)) {
  const by = {};
  for (const r of recs) (by[r.createdAt.slice(0, 7)] ??= []).push(r);
  for (const [m, records] of Object.entries(by)) shards.push({ app: 'grimoire-dream-map', schemaVersion: 14, collection, shard: m, records });
}
writeFileSync(process.argv[2] || 'demo.json', JSON.stringify({ app: 'grimoire-dream-map', kind: 'export', schemaVersion: 14, exportedAt: new Date().toISOString(), shards }));
console.log(dreams.length, 'rêves', sleeps.length, 'sommeils');
