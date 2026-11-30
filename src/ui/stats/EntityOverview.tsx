/**
 * Statistiques › Lieux « Tout » et Personnes « Tout », façon carte (maquette validée par la personne : « Page d'ensemble »,
 * ToutPanel.dc.html, planches P20 et P21). Un seul composant (`who`), de la même famille que la page d'un lieu
 * (src/ui/place/PlacePanel.tsx) : image du haut, grand titre, deux lignes de résumé, onglets collés en haut, une idée
 * par section, phrase dorée ✦, aucun bouton « croiser ».
 * Onglets : Aperçu · Classement · Ressenti · Explorer (lieux) / Ensemble (personnes).
 * Données : celles des anciennes pages « Tout » (src/stats/placeStats.ts, personStats.ts), traduites en formes calmes
 * par src/stats/entityOverview.ts. Toucher un lieu / une personne ouvre sa page.
 */
import { useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { personLink, PERSON_LINKS, type Person, type Place } from '../../data/types';
import type { XNight } from '../../stats/crossStats';
import { MOOD_COLORS, type SDream } from '../../stats/dreamStats';
import { bestOf, discoveries, faceCards, nightCards, periodPhrase, realBands, topCats, topPairs, topPer, wakeBest, type FaceCard } from '../../stats/entityOverview';
import { MONTHS_SHORT, previousName, type DateRange, type PeriodKind } from '../../stats/periods';
import { faceEvents, kindDiff, personKpis, personStats, prepPeople } from '../../stats/personStats';
import { homeOf, placeKpis, placeStats, prepPlaceDreams, prepPlaces, type PDream, type PPlace, type PStat } from '../../stats/placeStats';
import { type AppIconName } from '../AppIcon';
import { PlaceIcon } from '../IconPicker';
import { MOOD_GRID, SLEEP_QUALITY, WAKE_ENERGY } from '../theme';
import {
  BestCard,
  BestGrid,
  ColorDot,
  EmptyNote,
  fmt1,
  Gold,
  HCard,
  HCards,
  InfoBlock,
  InfoRow,
  KIND_C,
  level,
  OutlineBtn,
  PairRow,
  PanelHero,
  PanelScroll,
  PanelTabs,
  PersonAvatar,
  plural,
  ps,
  RankRow,
  Section,
  TableRow,
  WordChip,
} from '../place/panelKit';

type Who = 'places' | 'people';
type Tab = 'overview' | 'rank' | 'feel' | 'explore' | 'together';
const TABS: Record<Who, { value: Tab; label: string }[]> = {
  places: [
    { value: 'overview', label: 'Aperçu' },
    { value: 'rank', label: 'Classement' },
    { value: 'feel', label: 'Ressenti' },
    { value: 'explore', label: 'Explorer' },
  ],
  people: [
    { value: 'overview', label: 'Aperçu' },
    { value: 'rank', label: 'Classement' },
    { value: 'feel', label: 'Ressenti' },
    { value: 'together', label: 'Ensemble' },
  ],
};
/** Combien de lignes avant « Voir plus » (classement : 30 ; listes de Ressenti : 6). */
const RANK_PAGE = 30;
const LIST_PAGE = 6;
const EMO_C = '#b9a8f0';

const pct = (v: number) => `${Math.round(v * 100)} %`;
const low = (s: string) => s.replace(/^(La |Le |Les |L’)/, (z) => z.toLowerCase());
const kmTxt = (km: number) => (km < 1 ? 'moins d’1 km' : `${Math.round(km).toLocaleString('fr-FR')} km`);
const span = (j: number) => (j < 45 ? plural(j, 'jour', 'jours') : j < 540 ? `${Math.round(j / 30.4)} mois` : `${fmt1(j / 365)} ans`);
const dshort = (t: number, today: string) => {
  const d = new Date(t);
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}${String(d.getUTCFullYear()) === today.slice(0, 4) ? '' : ' ' + d.getUTCFullYear()}`;
};
/** « + 40 min », « − 1 h 05 ». */
const durTxt = (h: number) => {
  const m = Math.round(Math.abs(h) * 60);
  const t = m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`;
  return `${h >= 0 ? '+' : '−'} ${t}`;
};

export interface EntityOverviewProps {
  who: Who;
  phone: boolean;
  kind: PeriodKind;
  range: DateRange;
  prev: DateRange | null;
  today: string;
  dreams: SDream[];
  nights: XNight[];
  places: Place[];
  people: Person[];
  /** « Chez toi » choisi dans les statistiques (sinon le lieu marqué « Chez moi », sinon le plus rêvé). */
  homeId?: string | null;
  /** Téléphone : « ‹ Tous les lieux » revient à la liste. */
  onBack?: () => void;
  /** Ouvre la page d'un lieu / d'une personne. */
  onOpen: (id: string) => void;
  /** Liste de rêves → page du rêve. */
  openDreams: (title: string, ids: string[]) => void;
}

interface Data {
  who: Who;
  phone: boolean;
  kind: PeriodKind;
  range: DateRange;
  prev: DateRange | null;
  today: string;
  all: PDream[];
  cur: PDream[];
  prevDreams: PDream[] | null;
  map: Map<string, PPlace>;
  st: PStat[];
  idsOf: (d: PDream) => string[];
  rawPlace: Map<string, Place>;
  rawPerson: Map<string, Person>;
  home: PPlace | null;
  onOpen: (id: string) => void;
  openDreams: (title: string, ids: string[]) => void;
}

function useData(props: EntityOverviewProps): Data {
  const all = prepPlaceDreams(props.dreams, props.nights);
  const inR = (r: DateRange) => (d: PDream) => d.date >= r.start && d.date <= r.end;
  const cur = all.filter(inR(props.range));
  let map: Map<string, PPlace>;
  let home: PPlace | null = null;
  if (props.who === 'places') {
    const base = prepPlaces(props.places, all);
    const h = homeOf(props.places, base, props.homeId).home;
    map = prepPlaces(props.places, all, h?.id);
    home = h ? (map.get(h.id) ?? null) : null;
  } else map = prepPeople(props.people, all);
  const idsOf = props.who === 'places' ? (d: PDream) => d.places : (d: PDream) => d.people;
  return {
    who: props.who,
    phone: props.phone,
    kind: props.kind,
    range: props.range,
    prev: props.prev,
    today: props.today,
    all,
    cur,
    prevDreams: props.prev ? all.filter(inR(props.prev)) : null,
    map,
    st: props.who === 'places' ? placeStats(cur, map) : personStats(cur, map),
    idsOf,
    rawPlace: new Map(props.places.filter((p) => !p.deleted).map((p) => [p.id, p])),
    rawPerson: new Map(props.people.filter((p) => !p.deleted).map((p) => [p.id, p])),
    home,
    onOpen: props.onOpen,
    openDreams: props.openDreams,
  };
}

/** Le dessin d'un lieu (teinté selon sa nature) ou le rond d'une personne. */
function Mark(props: { d: Data; id: string; size: number }) {
  const { d } = props;
  if (d.who === 'people') {
    const p = d.rawPerson.get(props.id);
    return p ? <PersonAvatar p={p} size={props.size} border={1.5} /> : null;
  }
  const p = d.rawPlace.get(props.id);
  const e = d.map.get(props.id);
  return <PlaceIcon name={p?.icon} size={props.size} color={KIND_C[e?.kind ?? 'real']} />;
}

// =============================================================================================
// La page
// =============================================================================================

export function EntityOverview(props: EntityOverviewProps) {
  const d = useData(props);
  const [tab, setTab] = useState<Tab>('overview');
  const scroll = useRef<{ scrollTo: (o: { y: number; animated?: boolean }) => void } | null>(null);
  const tabsY = useRef(0);
  const scrollY = useRef(0);
  const pick = (t: Tab) => {
    setTab(t);
    if (scrollY.current > tabsY.current) scroll.current?.scrollTo({ y: tabsY.current, animated: false });
  };
  const P = d.who === 'people';
  const empty = !d.st.length;
  const body = empty ? (
    <EmptyNote testID="ov-empty">{P ? 'Choisis une autre période pour retrouver les gens de tes rêves.' : 'Choisis une autre période pour retrouver tes lieux.'}</EmptyNote>
  ) : tab === 'overview' ? (
    <Overview d={d} go={pick} />
  ) : tab === 'rank' ? (
    <RankTab d={d} />
  ) : tab === 'feel' ? (
    <FeelTab d={d} />
  ) : tab === 'explore' ? (
    <ExploreTab d={d} />
  ) : (
    <TogetherTab d={d} />
  );
  return (
    <View style={ps.fill} testID={P ? 'people-overview' : 'places-overview'}>
      <PanelScroll
        scrollRef={scroll}
        onScroll={(y) => {
          scrollY.current = y;
        }}
        testID="ov-scroll"
        head={[<OvHero key="hero" d={d} onBack={props.onBack} />, <Head key="head" d={d} />]}
        tabs={
          <PanelTabs
            tabs={TABS[d.who]}
            value={tab}
            onChange={pick}
            testPrefix="ov-tab-"
            small={d.phone}
            onLayout={(e) => {
              tabsY.current = e.nativeEvent.layout.y;
            }}
          />
        }
      >
        {body}
      </PanelScroll>
    </View>
  );
}

/** L'image du haut : les dessins des lieux les plus rêvés / les médaillons des personnes, sur la tache de leurs rêves. */
function OvHero(props: { d: Data; onBack?: () => void }) {
  const { d } = props;
  const P = d.who === 'people';
  const H = d.phone ? 170 : 190;
  // Les couleurs des rêves de la période (avec un lieu / une personne), les plus notées d'abord.
  const cnt = new Map<string, number>();
  d.cur.forEach((x) => d.idsOf(x).some((id) => d.map.has(id)) && x.colors.forEach((c) => cnt.set(c, (cnt.get(c) ?? 0) + 1)));
  const cols = [...cnt.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map((x) => x[0]);
  // Le plus rêvé au milieu, puis de part et d'autre.
  const top = d.st.slice(0, d.phone ? 5 : 7);
  const order: number[] = [];
  top.forEach((_, i) => (i % 2 ? order.push(i) : order.unshift(i)));
  const mid = order.indexOf(0);
  return (
    <PanelHero height={H} cols={cols} glow={KIND_C.imag} id={`ov-${d.who}`} onBack={props.onBack} backLabel={P ? 'Toutes les personnes' : 'Tous les lieux'} backTestID="ov-back" testID="ov-hero">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
        {order.map((i, k) => {
          const x = top[i];
          const dist = Math.abs(k - mid);
          if (P) {
            const p = d.rawPerson.get(x.e.id);
            if (!p) return null;
            const s = i === 0 ? 74 : 60;
            return (
              <View key={x.e.id} style={{ marginLeft: k ? -12 : 0, zIndex: 10 - dist, borderRadius: s / 2, backgroundColor: '#1c1838' }}>
                <PersonAvatar p={p} size={s} border={3} bg="#1c1838" />
              </View>
            );
          }
          return (
            <View key={x.e.id} style={{ marginHorizontal: 6, opacity: 1 - dist * 0.12 }}>
              <PlaceIcon name={d.rawPlace.get(x.e.id)?.icon} size={58 - dist * 7} color={KIND_C[x.e.kind]} />
            </View>
          );
        })}
      </View>
    </PanelHero>
  );
}

function Head(props: { d: Data }) {
  const { d } = props;
  const P = d.who === 'people';
  const nDreams = d.cur.filter((x) => d.idsOf(x).some((id) => d.map.has(id))).length;
  const first = Math.min(...[...d.map.values()].map((e) => e.first ?? Infinity));
  const when = periodPhrase(d.kind, d.range, Number.isFinite(first) ? first : null);
  const by = { real: 0, imag: 0, veh: 0 };
  d.st.forEach((x) => by[x.e.kind]++);
  const line1 = d.st.length
    ? [P ? plural(d.st.length, 'personne', 'personnes') : plural(d.st.length, 'lieu', 'lieux'), P ? `${plural(nDreams, 'rêve', 'rêves')} avec quelqu’un` : plural(nDreams, 'rêve', 'rêves'), when].filter(Boolean).join(' · ')
    : [P ? 'Personne dans tes rêves' : 'Aucun lieu dans tes rêves', when].filter(Boolean).join(' ');
  const line2 = (P ? [by.real ? plural(by.real, 'réelle', 'réelles') : '', by.imag ? plural(by.imag, 'imaginaire', 'imaginaires') : ''] : [by.real ? plural(by.real, 'réel', 'réels') : '', by.imag ? plural(by.imag, 'imaginaire', 'imaginaires') : '', by.veh ? plural(by.veh, 'véhicule', 'véhicules') : '']).filter(Boolean).join(' · ');
  return (
    <View style={styles.head}>
      <Text style={ps.title} testID="ov-title">
        {P ? 'Les gens de tes rêves' : 'Tes lieux'}
      </Text>
      <Text style={ps.line1} testID="ov-line1">
        {line1}
      </Text>
      {!!line2 && <Text style={ps.line2}>{line2}</Text>}
    </View>
  );
}

// =============================================================================================
// Aperçu
// =============================================================================================

function Overview(props: { d: Data; go: (t: Tab) => void }) {
  const { d } = props;
  const P = d.who === 'people';
  const pn = previousName(d.kind, d.prev);
  const dl = (a: number, b: number | null, mode: 'n' | 'pct' | 'dec' = 'n') => {
    if (b === null) return '';
    const x = a - b;
    if (Math.abs(x) < (mode === 'pct' ? 0.01 : mode === 'dec' ? 0.05 : 0.5)) return `= vs ${pn}`;
    return `${x > 0 ? '▲' : '▼'} ${mode === 'pct' ? plural(Math.round(Math.abs(x) * 100), 'point', 'points') : mode === 'dec' ? fmt1(Math.abs(x)) : Math.round(Math.abs(x))} vs ${pn}`;
  };
  const join = (...s: (string | undefined)[]) => s.filter(Boolean).join(' · ') || undefined;
  const rows: { key: string; image: AppIconName; text: string; sub?: string }[] = [];
  if (!P) {
    const k = placeKpis(d.cur, d.prevDreams, d.map, d.range, d.prev);
    const nImag = d.st.filter((x) => x.e.kind === 'imag').length;
    const nVeh = d.st.filter((x) => x.e.kind === 'veh').length;
    rows.push({ key: 'visited', image: 'compte-lieux', text: plural(k.visited, 'lieu visité', 'lieux visités'), sub: join(dl(k.visited, k.prevVisited)) });
    rows.push({ key: 'news', image: 'nouveau-lieu', text: k.news ? plural(k.news, 'nouveau lieu', 'nouveaux lieux') : 'Aucun nouveau lieu', sub: join(dl(k.news, k.prevNews) || (k.news ? 'jamais rêvés avant' : '')) });
    rows.push({ key: 'with', image: 'reve-avec-lieu', text: `${pct(k.withAny)} de tes rêves ont un lieu`, sub: join(dl(k.withAny, k.prevWithAny, 'pct')) });
    rows.push({ key: 'imag', image: 'imaginaire', text: `${pct(k.imagShare)} d’imaginaires`, sub: join(`${nImag}${nVeh ? ` (et ${plural(nVeh, 'véhicule', 'véhicules')})` : ''} sur ${k.visited}`, dl(k.imagShare, k.prevImagShare, 'pct')) });
    if (k.top) rows.push({ key: 'top', image: 'le-plus', text: `Le plus visité : ${k.top.e.name}`, sub: plural(k.top.n, 'rêve', 'rêves') });
    if (k.far) rows.push({ key: 'far', image: 'le-plus-loin', text: `Le plus lointain : ${k.far.name}`, sub: `${kmTxt(k.far.km!)} de chez toi` });
  } else {
    const k = personKpis(d.cur, d.prevDreams, d.map, d.range, d.prev);
    const nImag = d.st.filter((x) => x.e.kind !== 'real').length;
    rows.push({ key: 'met', image: 'compte-personnes', text: plural(k.met, 'personne croisée', 'personnes croisées'), sub: join(dl(k.met, k.prevMet)) });
    rows.push({ key: 'news', image: 'nouvelle-personne', text: k.news ? plural(k.news, 'nouvelle personne', 'nouvelles personnes') : 'Aucune nouvelle personne', sub: join(dl(k.news, k.prevNews) || (k.news ? 'jamais vues avant' : '')) });
    rows.push({ key: 'with', image: 'reve-avec-quelquun', text: `${pct(k.withAny)} de tes rêves avec quelqu’un`, sub: join(dl(k.withAny, k.prevWithAny, 'pct')) });
    rows.push({ key: 'imag', image: 'imaginaire', text: `${pct(k.imagShare)} d’imaginaires`, sub: join(`${nImag} sur ${k.met}`, dl(k.imagShare, k.prevImagShare, 'pct')) });
    if (k.top) rows.push({ key: 'top', image: 'le-plus', text: `La plus présente : ${k.top.e.name}`, sub: plural(k.top.n, 'rêve', 'rêves') });
    rows.push({ key: 'per', image: 'par-reve', text: `${fmt1(k.perDream)} ${k.perDream >= 2 ? 'personnes' : 'personne'} par rêve`, sub: join('en moyenne', dl(k.perDream, k.prevPerDream, 'dec')) });
  }
  return (
    <View testID="ov-overview">
      <InfoBlock testID="ov-kpis">
        {rows.map((r) => (
          <InfoRow key={r.key} image={r.image} text={r.text} sub={r.sub} testID={`ov-kpi-${r.key}`} />
        ))}
      </InfoBlock>
      <Section title={P ? 'Qui revient le plus' : 'Les lieux qui reviennent'} testID="ov-top3">
        <Ranking d={d} max={3} />
        {d.st.length > 3 && <OutlineBtn label="Tout le classement ›" onPress={() => props.go('rank')} testID="ov-all-rank" />}
      </Section>
      <FacesSection d={d} go={props.go} />
    </View>
  );
}

/** Le classement (les `max` premiers, ou une page de `RANK_PAGE` avec « Voir plus »). */
function Ranking(props: { d: Data; max?: number }) {
  const { d } = props;
  const P = d.who === 'people';
  const [shown, setShown] = useState(RANK_PAGE);
  const limit = props.max ?? shown;
  const mx = Math.max(1, ...d.st.map((x) => x.n));
  const sub = (x: PStat) => {
    const last = x.e.last !== null ? `dernier rêve le ${dshort(x.e.last, d.today)}` : '';
    if (P) {
      const p = d.rawPerson.get(x.e.id);
      const lab = p ? PERSON_LINKS.find((l) => l[0] === personLink(p))![1].toLowerCase() : '';
      return [lab, last].filter(Boolean).join(' · ');
    }
    const p = d.rawPlace.get(x.e.id);
    const nat = x.e.kind === 'real' ? 'réel' : x.e.kind === 'veh' ? 'véhicule' : 'imaginaire';
    const role = x.e.kind === 'real' && p?.role && p.role !== 'passage' ? { home: 'chez toi', old: 'ancien chez toi', regular: 'lieu régulier' }[p.role] : '';
    return [nat, role, last].filter(Boolean).join(' · ');
  };
  return (
    <View style={{ gap: 10 }} testID="ov-ranking">
      {d.st.slice(0, limit).map((x, i) => (
        <RankRow key={x.e.id} rank={i + 1} mark={<Mark d={d} id={x.e.id} size={P ? 30 : 28} />} name={x.e.name} count={plural(x.n, 'rêve', 'rêves')} frac={x.n / mx} kind={x.e.kind} id={`ov-${x.e.id}`} sub={sub(x)} onPress={() => d.onOpen(x.e.id)} testID="ov-rank-row" />
      ))}
      {props.max === undefined && d.st.length > shown && <OutlineBtn label={`Voir plus (${d.st.length - shown})`} onPress={() => setShown(shown + RANK_PAGE)} testID="ov-rank-more" />}
    </View>
  );
}

function FacesSection(props: { d: Data; go: (t: Tab) => void }) {
  const { d } = props;
  const P = d.who === 'people';
  const cards = faceCards(d.map, d.range, d.today);
  if (!cards.length) return null;
  const { news, rets } = faceEvents(d.map, d.range);
  const TAG = { new: 'NOUVEAU', return: 'RETOUR', absence: 'ABSENCE' };
  const subOf = (c: FaceCard) => (c.type === 'new' ? dshort(c.t, d.today) : c.type === 'return' ? `après ${span(c.gap!)} · ${dshort(c.t, d.today)}` : `dernier rêve le ${dshort(c.t, d.today)}`);
  const when = d.kind === '30' ? 'Ce mois-ci' : d.kind === 'all' ? 'Depuis le début' : 'Sur la période';
  const nImag = news.filter((x) => x.e.kind !== 'real').length;
  const nRet = rets.length ? plural(rets.length, 'retour', 'retours') : 'aucun retour';
  const phrase = P
    ? `${when} : ${news.length ? plural(news.length, 'nouveau visage', 'nouveaux visages') : 'aucun nouveau visage'}, ${nRet}.`
    : `${when} : ${news.length ? plural(news.length, 'nouveau lieu', 'nouveaux lieux') : 'aucun nouveau lieu'}${news.length && nImag ? ` (dont ${nImag === news.length ? (news.length > 1 ? 'tous' : 'le seul') : nImag} imaginaire${nImag > 1 ? 's' : ''})` : ''}, ${nRet}.`;
  return (
    <Section title={P ? 'Nouveaux visages et retours' : 'Nouveaux lieux et retours'} note="les plus récents" noPadRight last testID="ov-faces">
      <HCards testID="ov-face-cards">
        {cards.map((c) => (
          <HCard key={`${c.type}-${c.e.id}-${c.t}`} mark={<Mark d={d} id={c.e.id} size={P ? 34 : 30} />} tag={TAG[c.type]} name={c.e.name} sub={subOf(c)} onPress={() => d.onOpen(c.e.id)} testID="ov-face-card" />
        ))}
      </HCards>
      <View style={{ paddingRight: 22, gap: 10 }}>
        <Gold>{phrase}</Gold>
        {!P && <OutlineBtn label="Tout explorer ›" onPress={() => props.go('explore')} testID="ov-all-explore" />}
      </View>
    </Section>
  );
}

// =============================================================================================
// Classement
// =============================================================================================

function RankTab(props: { d: Data }) {
  return (
    <Section title="Du plus rêvé au moins rêvé" note="barre rayée = imaginaire" last testID="ov-rank">
      <Ranking d={props.d} />
    </Section>
  );
}

// =============================================================================================
// Ressenti
// =============================================================================================

/** Une liste qui montre d'abord les `LIST_PAGE` plus rêvés, puis « Voir plus ». */
function Paged<T>(props: { items: T[]; render: (x: T) => ReactNode; testID?: string }) {
  const [all, setAll] = useState(false);
  return (
    <View testID={props.testID}>
      {(all ? props.items : props.items.slice(0, LIST_PAGE)).map(props.render)}
      {!all && props.items.length > LIST_PAGE && (
        <View style={{ paddingTop: 10 }}>
          <OutlineBtn label={`Voir plus (${props.items.length - LIST_PAGE})`} onPress={() => setAll(true)} />
        </View>
      )}
    </View>
  );
}

function FeelTab(props: { d: Data }) {
  const { d } = props;
  const P = d.who === 'people';
  const b = bestOf(d.st);
  const w = wakeBest(d.st);
  const moodOf = (v: number) => MOOD_GRID[level(v)].label;
  const emos = topPer(d.st, (x) => x.emos, 2);
  const cols = topPer(d.st, (x) => x.colors, 4);
  const cats = topCats(d.st);
  const anyBest = b.happy || b.lucid || b.clear || b.dark;
  return (
    <View testID="ov-feel">
      {anyBest && (
        <Section title={P ? 'Avec qui tes rêves sont…' : 'Où tes rêves sont…'} testID="ov-best">
          <BestGrid>
            {!!b.happy && <BestCard label="LES PLUS HEUREUX" dot={MOOD_COLORS[level(b.happy.v)]} name={b.happy.x.e.name} value={`humeur ${moodOf(b.happy.v)}`} onPress={() => d.onOpen(b.happy!.x.e.id)} testID="ov-best-happy" />}
            {!!b.lucid && <BestCard label="LES PLUS LUCIDES" dot={KIND_C.imag} name={b.lucid.x.e.name} value={`${plural(b.lucid.lucid ?? 0, 'rêve lucide', 'rêves lucides')} sur ${b.lucid.x.n}`} onPress={() => d.onOpen(b.lucid!.x.e.id)} testID="ov-best-lucid" />}
            {!!b.clear && <BestCard label="LES PLUS NETS" dot={MOOD_COLORS[4]} name={b.clear.x.e.name} value={`clarté ${fmt1(b.clear.v)} / 5`} onPress={() => d.onOpen(b.clear!.x.e.id)} testID="ov-best-clear" />}
            {!!b.dark && <BestCard label="LES PLUS SOMBRES" dot={MOOD_COLORS[level(b.dark.v)]} name={b.dark.x.e.name} value={`humeur ${moodOf(b.dark.v)}`} onPress={() => d.onOpen(b.dark!.x.e.id)} testID="ov-best-dark" />}
          </BestGrid>
          {!!b.happy && <Gold>{P ? `${b.happy.x.e.name} t’apporte les rêves les plus joyeux.` : `${b.happy.x.e.name} est le lieu de tes rêves les plus joyeux.`}</Gold>}
        </Section>
      )}
      {(w.mood || w.energy) && (
        <Section title="Le réveil d’après" testID="ov-wake">
          <BestGrid>
            {!!w.mood && <BestCard label="MEILLEURE HUMEUR AU RÉVEIL" dot={MOOD_COLORS[level(w.mood.v)]} name={w.mood.x.e.name} value={`${moodOf(w.mood.v)} en moyenne`} onPress={() => d.onOpen(w.mood!.x.e.id)} />}
            {!!w.energy && <BestCard label="PLUS D’ÉNERGIE" dot={KIND_C.veh} name={w.energy.x.e.name} value={WAKE_ENERGY[Math.max(0, Math.min(4, Math.round(w.energy.v) - 1))].label} onPress={() => d.onOpen(w.energy!.x.e.id)} />}
          </BestGrid>
        </Section>
      )}
      {emos.length > 0 && (
        <Section title="Les émotions de chacun" note="les 2 plus fréquentes" testID="ov-emotions">
          <Paged
            items={emos}
            render={(r) => (
              <TableRow key={r.x.e.id} mark={<Mark d={d} id={r.x.e.id} size={26} />} name={r.x.e.name} phone={d.phone} onPress={() => d.onOpen(r.x.e.id)}>
                {r.vals.map(([v]) => (
                  <WordChip key={v} text={v} color={EMO_C} />
                ))}
              </TableRow>
            )}
          />
        </Section>
      )}
      {cols.length > 0 && (
        <Section title="Les couleurs de chacun" testID="ov-colors">
          <Paged
            items={cols}
            render={(r) => (
              <TableRow key={r.x.e.id} mark={<Mark d={d} id={r.x.e.id} size={26} />} name={r.x.e.name} phone={d.phone} onPress={() => d.onOpen(r.x.e.id)}>
                {r.vals.map(([c]) => (
                  <ColorDot key={c} color={c} />
                ))}
              </TableRow>
            )}
          />
        </Section>
      )}
      {cats.length > 0 && (
        <Section title="Genre, type, météo, moment, étiquettes" note="ce qui revient le plus avec chacun" last testID="ov-cats">
          <Paged
            items={cats}
            render={(r) => (
              <TableRow key={r.x.e.id} mark={<Mark d={d} id={r.x.e.id} size={26} />} name={r.x.e.name} phone={d.phone} onPress={() => d.onOpen(r.x.e.id)}>
                {r.vals.map((c) => (
                  <WordChip key={c.cat} text={c.v} />
                ))}
              </TableRow>
            )}
          />
        </Section>
      )}
      {!anyBest && !(w.mood || w.energy) && !emos.length && !cols.length && !cats.length && <EmptyNote>Rien de noté (humeur, émotions, couleurs…) dans ces rêves sur cette période.</EmptyNote>}
    </View>
  );
}

// =============================================================================================
// Explorer (lieux)
// =============================================================================================

function ExploreTab(props: { d: Data }) {
  const { d } = props;
  const geo = realBands(d.st, d.home?.id ?? null);
  const disc = discoveries(d.map, d.kind, d.range, d.today);
  const nNew = disc.reduce((a, x) => a + x.es.length, 0);
  const lastNew = disc.length ? disc[disc.length - 1].es[disc[disc.length - 1].es.length - 1] : null;
  const pairs = topPairs(d.st, d.cur, d.idsOf);
  const unitNote = d.kind === '30' ? 'découvertes, semaine par semaine' : d.kind === 'all' ? 'découvertes, trimestre par trimestre' : 'découvertes, mois par mois';
  const firstDreams = (es: PPlace[]) => d.cur.filter((x) => es.some((e) => x.places.includes(e.id) && x.t === e.first)).map((x) => x.id);
  return (
    <View testID="ov-explore">
      <Section title="Tes rêves dans le monde réel" note={d.home ? `depuis chez toi : ${d.home.name}` : undefined} testID="ov-geo">
        {!d.home ? (
          <Text style={ps.empty}>Aucun vrai lieu avec une adresse pour l’instant : les distances partent de chez toi, choisi parmi tes vrais lieux.</Text>
        ) : (
          <View style={{ marginHorizontal: -22 }}>
            <InfoRow image="chez-moi" text="Chez toi" sub={`${d.home.name} · ${geo.home ? plural(geo.home.n, 'rêve', 'rêves') : 'pas rêvé sur cette période'}`} />
            {geo.bands.map((b) => (
              <InfoRow
                key={b.lab}
                icon="ellipse-outline"
                text={b.lab}
                sub={`${plural(b.n, 'rêve', 'rêves')} · ${b.xs
                  .slice(0, 3)
                  .map((x) => x.e.name)
                  .join(', ')}${b.xs.length > 3 ? '…' : ''}`}
              />
            ))}
            {!!geo.far && <InfoRow image="le-plus-loin" text="Le plus loin" sub={`${geo.far.e.name} · ${kmTxt(geo.far.e.km!)}`} />}
          </View>
        )}
        {!!d.home && !!geo.far && (
          <Gold>
            {geo.far.e.km! < 100
              ? `Tes vrais lieux restent proches : aucun à plus de ${Math.max(10, Math.ceil(geo.far.e.km! / 10) * 10)} km de chez toi.`
              : geo.nearShare
                ? `${pct(geo.nearShare)} de tes rêves dans de vrais lieux se passent à moins de 10 km de chez toi ; le plus lointain : ${geo.far.e.name} (${kmTxt(geo.far.e.km!)}).`
                : `Le plus lointain de tes vrais lieux : ${geo.far.e.name}, à ${kmTxt(geo.far.e.km!)} de chez toi.`}
          </Gold>
        )}
      </Section>
      {disc.length > 0 && (
        <Section title="Explorer" note={unitNote} noPadRight testID="ov-discover">
          <HCards testID="ov-discover-cards">
            {disc.map((x) => (
              <HCard
                key={x.lab}
                mark={<Mark d={d} id={x.es[0].id} size={30} />}
                tag={x.lab.toUpperCase()}
                name={plural(x.es.length, 'lieu', 'lieux')}
                sub={`${x.es
                  .slice(0, 2)
                  .map((e) => e.name)
                  .join(', ')}${x.es.length > 2 ? '…' : ''}`}
                onPress={() => d.openDreams(x.es.map((e) => e.name).join(', '), firstDreams(x.es))}
              />
            ))}
          </HCards>
          {!!lastNew && (
            <View style={{ paddingRight: 22 }}>
              <Gold>{`${plural(nNew, 'nouveau lieu', 'nouveaux lieux')} sur ta route ; le dernier : ${lastNew.name}.`}</Gold>
            </View>
          )}
        </Section>
      )}
      {pairs.length > 0 && (
        <Section title="Les lieux qui vont ensemble" note="rêves ensemble" last testID="ov-pairs">
          <Pairs d={d} pairs={pairs} />
          <Gold>{`${pairs[0].a.e.name} et ${low(pairs[0].b.e.name)} reviennent ensemble dans ${plural(pairs[0].n, 'rêve', 'rêves')}.`}</Gold>
        </Section>
      )}
    </View>
  );
}

function Pairs(props: { d: Data; pairs: ReturnType<typeof topPairs> }) {
  const { d } = props;
  return (
    <View style={{ gap: 8 }}>
      {props.pairs.map((p) => (
        <PairRow
          key={`${p.a.e.id}-${p.b.e.id}`}
          a={{ mark: <Mark d={d} id={p.a.e.id} size={24} />, name: p.a.e.name }}
          b={{ mark: <Mark d={d} id={p.b.e.id} size={24} />, name: p.b.e.name }}
          count={plural(p.n, 'rêve', 'rêves')}
          phone={d.phone}
          onPress={() => d.openDreams(`${p.a.e.name} + ${p.b.e.name}`, p.ids)}
          testID="ov-pair"
        />
      ))}
    </View>
  );
}

// =============================================================================================
// Ensemble (personnes)
// =============================================================================================

const NIGHT_L = { longer: 'NUITS PLUS LONGUES', quality: 'MEILLEURE QUALITÉ', shorter: 'NUITS PLUS COURTES', wakes: 'PLUS DE RÉVEILS' } as const;
const NIGHT_DOT = { longer: '#7480d8', quality: MOOD_COLORS[5], shorter: '#d48a6a', wakes: '#c9a35b' } as const;

function TogetherTab(props: { d: Data }) {
  const { d } = props;
  const pairs = topPairs(d.st, d.cur, d.idsOf);
  const k = kindDiff(d.cur, d.map);
  const nR = d.st.filter((x) => x.e.kind === 'real').length;
  const nI = d.st.length - nR;
  const mood = (v: number | null) => (v === null ? '' : `humeur ${MOOD_GRID[level(v)].label}`);
  const dm = k.mood.real !== null && k.mood.imag !== null ? k.mood.imag - k.mood.real : null;
  const dlu = k.lucid.real !== null && k.lucid.imag !== null ? k.lucid.imag - k.lucid.real : 0;
  const kindPhrase =
    !k.nReal || !k.nImag
      ? ''
      : dm !== null && Math.abs(dm) >= 0.3
        ? dm < 0
          ? 'Les personnages imaginaires viennent dans des rêves plus sombres.'
          : 'Les personnages imaginaires viennent dans des rêves plus joyeux.'
        : dlu > 0.15
          ? 'Avec des personnages imaginaires, tes rêves sont nettement plus lucides.'
          : dlu < -0.15
            ? 'Avec de vraies personnes, tes rêves sont nettement plus lucides.'
            : 'Vraies ou imaginaires : peu de différence sur cette période.';
  const nights = nightCards(d.st, d.cur);
  const nightVal = (c: (typeof nights)[number]) =>
    c.key === 'longer' || c.key === 'shorter' ? durTxt(c.diff) : c.key === 'quality' ? SLEEP_QUALITY[Math.max(0, Math.min(4, Math.round(c.v) - 1))].label : `${fmt1(c.v)} par nuit`;
  return (
    <View testID="ov-together">
      {pairs.length > 0 && (
        <Section title="Qui apparaît avec qui" note="rêves ensemble" testID="ov-pairs">
          <Pairs d={d} pairs={pairs} />
          <Gold>{`${pairs[0].a.e.name} et ${pairs[0].b.e.name} forment ton duo le plus fréquent (${plural(pairs[0].n, 'rêve', 'rêves')}).`}</Gold>
        </Section>
      )}
      <Section title="Vraies personnes et imaginaires" testID="ov-kinds">
        <BestGrid>
          {nR > 0 && <BestCard label="AVEC LES VRAIES" dot={KIND_C.real} name={plural(nR, 'personne', 'personnes')} value={[mood(k.mood.real), k.nReal ? plural(k.nReal, 'rêve', 'rêves') : ''].filter(Boolean).join(' · ')} />}
          {nI > 0 && <BestCard label="AVEC LES IMAGINAIRES" dot={KIND_C.imag} name={plural(nI, 'personnage', 'personnages')} value={[mood(k.mood.imag), k.nImag ? plural(k.nImag, 'rêve', 'rêves') : ''].filter(Boolean).join(' · ')} />}
        </BestGrid>
        {!!kindPhrase && <Gold>{kindPhrase}</Gold>}
      </Section>
      {nights.length > 0 ? (
        <Section title="Les nuits où ils viennent" note="comparé à l’ensemble de tes nuits" last testID="ov-nights">
          <BestGrid>
            {nights.map((c) => (
              <BestCard key={c.key} label={NIGHT_L[c.key]} dot={NIGHT_DOT[c.key]} name={c.x.e.name} value={nightVal(c)} onPress={() => d.onOpen(c.x.e.id)} />
            ))}
          </BestGrid>
        </Section>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { paddingTop: 16, paddingHorizontal: 22, paddingBottom: 10, gap: 4 },
});

