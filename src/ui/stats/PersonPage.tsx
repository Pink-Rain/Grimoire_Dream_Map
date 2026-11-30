/**
 * Statistiques › Personnes › une personne, façon carte (maquette validée par la personne : « Personne, le fil »,
 * PersoFil.dc.html, planche P22). De la même famille que la page d'un lieu (src/ui/place/PlacePanel.tsx).
 * En haut : le camée (anneau des couleurs de vos rêves ensemble, son dessin ou son initiale), son nom, sa nature et
 * « Dans ta vie », « N rêves ensemble · depuis le… ». Boutons : Rêver avec <nom> (nouveau rêve avec elle / lui déjà
 * choisi), Dans ta vie, Modifier. Onglets : Votre histoire (rythme, rang, dernière fois ; la chaîne ; le fil de vos
 * rêves et ses jalons) · Ressenti (humeur avec / sans, mots, genres, types) · Autour (lieux, personnes) · Ses nuits.
 * Calculs : src/stats/personPage.ts, personStats.ts, placeStats.ts. Toujours son NOM dans les titres et les phrases.
 */
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop, SvgXml } from 'react-native-svg';
import { appStore } from '../../data/appStore';
import { personLink, type Person, type Place } from '../../data/types';
import { personIconXml } from '../../map/icons';
import type { XNight } from '../../stats/crossStats';
import { MOOD_COLORS, type SDream } from '../../stats/dreamStats';
import { periodPhrase } from '../../stats/entityOverview';
import { MONTHS_LONG, MONTHS_SHORT, previousName, ymd, type DateRange, type PeriodKind } from '../../stats/periods';
import { chainOf, nightCompare, NO_TYPE, placesTrend, threadOf, typeCells, type NightKey, type Step } from '../../stats/personPage';
import { countValues, moodShares, personStats, prepPeople, withoutPerson, withPerson } from '../../stats/personStats';
import { moodCounts, excerpt } from '../../stats/placePanel';
import { DAY, peopleAt, prepPlaceDreams, prepPlaces, sheetKpis, sheetWords, type PDream, type WordKind } from '../../stats/placeStats';
import { type PressState } from '../components';
import { DetailSheet } from '../DetailSheet';
import { PlaceIcon } from '../IconPicker';
import { colors, fonts, MOOD_GRID, SLEEP_QUALITY, WAKE_ENERGY } from '../theme';
import { arcPath } from './charts';
import { LINK_IMG, LinkChoice, linkLabel, PersonSettings } from '../place/PersonSettings';
import {
  ActionBar,
  BackPill,
  CARD,
  deName,
  EmptyNote,
  fmt1,
  Gold,
  GOLD,
  hash,
  InfoBlock,
  InfoRow,
  KIND_C,
  level,
  LINE,
  OutlineBtn,
  PANEL,
  PanelScroll,
  PanelTabs,
  PersonAvatar,
  plural,
  ps,
  RankRow,
  Round,
  Section,
  TRACK,
  WordChip,
} from '../place/panelKit';

type Tab = 'story' | 'feel' | 'around' | 'nights';
const TABS: { value: Tab; label: string }[] = [
  { value: 'story', label: 'Votre histoire' },
  { value: 'feel', label: 'Ressenti' },
  { value: 'around', label: 'Autour' },
  { value: 'nights', label: 'Ses nuits' },
];
const THREAD_PAGE = 30;
const PLACES_PAGE = 8;
const WORD_C: Record<WordKind, string> = { emo: '#b9a8f0', tags: '#e3b06a', genre: '#6fc2a8' };
const BOOK_C = ['#e0905a', '#c86a8a', '#d2a64b', '#7480d8', '#4aa8b5', '#ab9ae8', '#7fc7a8', '#9fa3b5'];
const TYPE_C: Record<string, string> = { [NO_TYPE]: '#3a3366' };
const TYPE_PAL = ['#ab9ae8', '#e0905a', '#4aa8b5', '#c86a8a', '#d2a64b', '#7fc7a8'];
const CHAIN_ON = '#7480d8';

const span = (j: number) => (j < 45 ? plural(j, 'jour', 'jours') : j < 540 ? `${Math.round(j / 30.4)} mois` : `${fmt1(j / 365)} ans`);
/** « 26 nov. » cette année, « 26 nov. 2025 » sinon. */
const dshort = (t: number, today: string) => {
  const d = new Date(t);
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}${String(d.getUTCFullYear()) === today.slice(0, 4) ? '' : ' ' + d.getUTCFullYear()}`;
};
/** « 2 septembre » cette année, « 2 septembre 2025 » sinon. */
const dlong = (t: number, today: string) => {
  const d = new Date(t);
  return `${d.getUTCDate() === 1 ? '1er' : d.getUTCDate()} ${MONTHS_LONG[d.getUTCMonth()]}${String(d.getUTCFullYear()) === today.slice(0, 4) ? '' : ' ' + d.getUTCFullYear()}`;
};
const ago = (t: number, today: string) => {
  const j = Math.round((Date.parse(today + 'T00:00:00Z') - t) / DAY);
  return j <= 0 ? 'aujourd’hui' : j === 1 ? 'hier' : `il y a ${span(j)}`;
};
const hm = (h: number) => {
  const m = Math.round(h * 60);
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
};
const durTxt = (h: number) => {
  const m = Math.round(Math.abs(h) * 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`;
};

export interface PersonPageProps {
  id: string;
  phone: boolean;
  kind: PeriodKind;
  range: DateRange;
  prev: DateRange | null;
  today: string;
  dreams: SDream[];
  nights: XNight[];
  places: Place[];
  people: Person[];
  /** « ‹ Toutes les personnes ». */
  onBack?: () => void;
  onOpenDream: (id: string) => void;
  onOpenPlace?: (id: string) => void;
  onOpenPerson?: (id: string) => void;
  /** « Rêver avec <nom> » : nouveau rêve complet avec cette personne déjà choisie. */
  onDreamWith?: (id: string) => void;
  /** Liste de rêves → page du rêve. */
  openDreams: (title: string, ids: string[]) => void;
}

function useData(props: PersonPageProps) {
  const raw = props.people.find((p) => p.id === props.id && !p.deleted);
  if (!raw) return null;
  const all = prepPlaceDreams(props.dreams, props.nights);
  const people = prepPeople(props.people, all);
  const places = prepPlaces(props.places, all);
  const inR = (r: DateRange) => (d: PDream) => d.date >= r.start && d.date <= r.end;
  const cur = all.filter(inR(props.range));
  return {
    ...props,
    p: raw,
    e: people.get(raw.id)!,
    name: raw.name || 'Sans nom',
    cur,
    here: withPerson(cur, raw.id),
    others: withoutPerson(cur, raw.id),
    allHere: withPerson(all, raw.id),
    prevDreams: props.prev ? all.filter(inR(props.prev)) : null,
    st: personStats(cur, people),
    places,
    rawPlace: new Map(props.places.filter((p) => !p.deleted).map((p) => [p.id, p])),
    rawPerson: new Map(props.people.filter((p) => !p.deleted).map((p) => [p.id, p])),
  };
}
type Data = NonNullable<ReturnType<typeof useData>>;

export function PersonPage(props: PersonPageProps) {
  const d = useData(props);
  const [tab, setTab] = useState<Tab>('story');
  const [sheet, setSheet] = useState<'link' | 'edit' | null>(null);
  const scroll = useRef<{ scrollTo: (o: { y: number; animated?: boolean }) => void } | null>(null);
  const tabsY = useRef(0);
  const scrollY = useRef(0);
  if (!d) return null;
  const pick = (t: Tab) => {
    setTab(t);
    if (scrollY.current > tabsY.current) scroll.current?.scrollTo({ y: tabsY.current, animated: false });
  };
  const body = tab === 'story' ? <StoryTab d={d} /> : tab === 'feel' ? <FeelTab d={d} /> : tab === 'around' ? <AroundTab d={d} /> : <NightsTab d={d} />;
  return (
    <View style={ps.fill} testID="person-page">
      <PanelScroll
        scrollRef={scroll}
        onScroll={(y) => {
          scrollY.current = y;
        }}
        testID="person-page-scroll"
        head={[<Cameo key="cameo" d={d} />, <Actions key="actions" d={d} onLink={() => setSheet('link')} onEdit={() => setSheet('edit')} />]}
        tabs={
          <PanelTabs
            tabs={TABS}
            value={tab}
            onChange={pick}
            testPrefix="person-tab-"
            small={d.phone}
            onLayout={(e) => {
              tabsY.current = e.nativeEvent.layout.y;
            }}
          />
        }
      >
        {body}
      </PanelScroll>
      <DetailSheet visible={sheet === 'link'} title={`${d.name} dans ta vie`} phone={d.phone} onClose={() => setSheet(null)} testID="person-link-sheet">
        <LinkChoice p={d.p} phone={d.phone} onPicked={() => setSheet(null)} />
      </DetailSheet>
      <DetailSheet visible={sheet === 'edit'} title="Modifier la personne" phone={d.phone} onClose={() => setSheet(null)} testID="person-settings-sheet">
        <PersonSettings personId={d.p.id} phone={d.phone} withName />
      </DetailSheet>
    </View>
  );
}

// =============================================================================================
// L'en-tête : le camée, le nom, les boutons
// =============================================================================================

/** Le camée : un anneau des couleurs de vos rêves ensemble (sinon sa couleur), son dessin ou son initiale au centre. */
function CameoRing(props: { p: Person; cols: [string, number][]; size: number }) {
  const s = props.size;
  const accent = props.p.real ? KIND_C.real : KIND_C.imag;
  const tot = props.cols.reduce((a, b) => a + b[1], 0) || 1;
  const R = s / 2;
  const T = 6;
  let a0 = 0;
  const arcs = props.cols.map(([c, n]) => {
    const a1 = a0 + (n / tot) * Math.PI * 2;
    const dd = arcPath(R - T, R, a0, props.cols.length === 1 ? a1 - 0.0001 : a1);
    a0 = a1;
    return { c, d: dd };
  });
  const xml = personIconXml(props.p.icon, accent);
  return (
    <View style={{ width: s, height: s }} testID="person-cameo-ring">
      <Svg width={s} height={s} style={StyleSheet.absoluteFill}>
        {arcs.length ? <G transform={`translate(${R},${R})`}>{arcs.map((a, i) => <Path key={i} d={a.d} fill={a.c} />)}</G> : <Circle cx={R} cy={R} r={R - T / 2} stroke={accent} strokeWidth={T} fill="none" />}
        <Circle cx={R} cy={R} r={R - T} fill="#1c1838" />
      </Svg>
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]} pointerEvents="none">
        {xml ? <SvgXml xml={xml} width={s * 0.52} height={s * 0.52} /> : <Text style={{ color: accent, fontFamily: fonts.display, fontSize: s * 0.45, lineHeight: s * 0.55 }}>{(props.p.name.trim()[0] ?? '?').toUpperCase()}</Text>}
      </View>
    </View>
  );
}

function Cameo(props: { d: Data }) {
  const { d } = props;
  const cnt = new Map<string, number>();
  d.allHere.forEach((x) => x.colors.forEach((c) => cnt.set(c, (cnt.get(c) ?? 0) + 1)));
  const cols = [...cnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const n = d.here.length;
  const when = d.kind === 'all' ? '' : periodPhrase(d.kind, d.range);
  const first = d.e.first;
  return (
    <View style={[styles.cameo, d.phone && !!d.onBack && { paddingTop: 58 }]} testID="person-head">
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <RadialGradient id="pp-glow" cx="50%" cy="0%" r="75%">
            <Stop offset="0" stopColor="#2b2456" />
            <Stop offset="1" stopColor={PANEL} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width="100%" height="100%" fill="url(#pp-glow)" />
      </Svg>
      {!!d.onBack && <BackPill label="Toutes les personnes" onPress={d.onBack} testID="person-back" />}
      <CameoRing p={d.p} cols={cols} size={116} />
      <Text style={[ps.title, { textAlign: 'center', marginTop: 6 }]} testID="person-name">
        {d.name}
      </Text>
      <Text style={styles.nature}>{`${d.p.real ? 'Personne réelle' : 'Personne imaginaire'} · ${linkLabel(d.p)}`}</Text>
      <Text style={styles.together} testID="person-together">
        {n ? (
          <>
            <Text style={{ color: GOLD }}>{`${plural(n, 'rêve', 'rêves')} ensemble${when ? ' ' + when : ''}`}</Text>
            {first !== null ? ` · depuis le ${dlong(first, d.today)}` : ''}
          </>
        ) : d.allHere.length ? (
          `Pas de rêve ensemble ${when || 'sur cette période'}`
        ) : (
          'Pas encore dans tes rêves'
        )}
      </Text>
    </View>
  );
}

function Actions(props: { d: Data; onLink: () => void; onEdit: () => void }) {
  const { d } = props;
  return (
    <ActionBar style={{ borderTopWidth: 1, borderTopColor: LINE, borderBottomWidth: 0 }}>
      {!!d.onDreamWith && <Round label={`Rêver avec ${d.name}`} image="nouveau-reve-b" on onPress={() => d.onDreamWith!(d.p.id)} testID="person-dream-with" />}
      <Round label="Dans ta vie" image={LINK_IMG[personLink(d.p)]} onPress={props.onLink} testID="person-life" />
      <Round label="Modifier" image="modifier" onPress={props.onEdit} testID="person-edit" />
    </ActionBar>
  );
}

// =============================================================================================
// Votre histoire
// =============================================================================================

function StoryTab(props: { d: Data }) {
  const { d } = props;
  const k = sheetKpis(d.e, d.cur, d.prevDreams, d.st, (x) => x.people);
  const pn = previousName(d.kind, d.prev);
  const delta = k.prevN === null ? '' : k.n > k.prevN ? `▲ ${k.n - k.prevN} vs ${pn}` : k.n < k.prevN ? `▼ ${k.prevN - k.n} vs ${pn}` : `autant qu’en ${pn}`;
  const rows: { key: string; image: 'stat-rythme' | 'stat-rang' | 'stat-derniere-fois'; text: string; sub?: string }[] = [];
  if (k.meanGap !== null) rows.push({ key: 'rhythm', image: 'stat-rythme', text: k.meanGap === 1 ? 'Un rêve par jour en moyenne' : `Un rêve tous les ${k.meanGap} jours`, sub: `plus long silence : ${span(k.maxGap!)}` });
  else if (d.allHere.length) rows.push({ key: 'rhythm', image: 'stat-rythme', text: 'Un seul rêve ensemble pour l’instant' });
  if (k.rank) rows.push({ key: 'rank', image: 'stat-rang', text: `${k.rank}${k.rank === 1 ? 're' : 'e'} de tes ${plural(k.ranked, 'personne', 'personnes')}`, sub: [k.share !== null ? `${Math.round(k.share * 100)} % de tes rêves` : '', delta].filter(Boolean).join(' · ') });
  if (k.last !== null) rows.push({ key: 'last', image: 'stat-derniere-fois', text: `Dernier rêve ${ago(k.last, d.today)}`, sub: `le ${dshort(k.last, d.today)}` });
  return (
    <View testID="person-story">
      {rows.length > 0 && (
        <InfoBlock testID="person-rows">
          {rows.map((r) => (
            <InfoRow key={r.key} image={r.image} text={r.text} sub={r.sub} testID={`person-row-${r.key}`} />
          ))}
        </InfoBlock>
      )}
      {!d.here.length ? (
        <EmptyNote>{d.allHere.length ? `Pas de rêve avec ${d.name} sur cette période.` : `Pas encore de rêve avec ${d.name}.`}</EmptyNote>
      ) : (
        <>
          <ChainSection d={d} />
          <Thread d={d} />
        </>
      )}
    </View>
  );
}

const CHAIN_T = { day: 'Ses jours', week: 'Ses semaines', month: 'Ses mois' } as const;
const CHAIN_N = { day: 'jour', week: 'semaine', month: 'mois' } as const;

function ChainSection(props: { d: Data }) {
  const { d } = props;
  const c = chainOf(d.kind, d.range, d.today, d.here);
  if (!c.cells.length) return null;
  const inBest = (i: number) => i <= c.bestEnd && i > c.bestEnd - c.best;
  const gap = c.cells.length > 40 ? 2 : c.cells.length > 20 ? 3 : 5;
  const lab = (iso: string, isEnd: boolean) => {
    const { y, m, d: dd } = ymd(iso);
    if (c.unit === 'day') return `${dd === 1 ? '1er' : dd} ${MONTHS_SHORT[m]}`;
    if (c.unit === 'week') return `${isEnd ? 'fin' : 'début'} ${MONTHS_SHORT[m]}`;
    return `${MONTHS_SHORT[m]} ${y}`;
  };
  const last = c.cells[c.cells.length - 1];
  const current = d.range.end >= d.today;
  const endLab = current ? { day: 'aujourd’hui', week: 'cette semaine', month: 'ce mois-ci' }[c.unit] : lab(last.end, true);
  const u = CHAIN_N[c.unit];
  const full = c.cells.filter((x) => x.n).length;
  return (
    <Section title={CHAIN_T[c.unit]} note={`un maillon par ${u}, en or : la plus longue chaîne`} testID="person-chain">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap }}>
        {c.cells.map((x, i) => (
          <Pressable
            key={x.start}
            onPress={x.n ? () => d.openDreams(`${d.name} · ${lab(x.start, false)}`, x.ids) : undefined}
            disabled={!x.n}
            accessibilityLabel={`${lab(x.start, false)} : ${plural(x.n, 'rêve', 'rêves')}`}
            style={[styles.link, x.n ? { backgroundColor: inBest(i) ? '#d8b56b' : CHAIN_ON } : styles.linkOff]}
          />
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={ps.axis}>{lab(c.cells[0].start, false)}</Text>
        <Text style={ps.axis}>{endLab}</Text>
      </View>
      <Gold>
        {c.best > 1
          ? `${plural(full, u, c.unit === 'month' ? 'mois' : u + 's')} sur ${c.cells.length} avec ${d.name} ; la plus longue chaîne : ${plural(c.best, u, c.unit === 'month' ? 'mois' : u + 's')} d’affilée.`
          : `${plural(full, u, c.unit === 'month' ? 'mois' : u + 's')} sur ${c.cells.length} avec ${d.name}.`}
      </Gold>
    </Section>
  );
}

function stepText(s: Step, name: string): string {
  if (s.type === 'first') return 'Votre première rencontre en rêve';
  if (s.type === 'nth') return `${s.n}e rêve avec ${name}`;
  return `De retour après ${span(s.gap)} de silence`;
}

function Thread(props: { d: Data }) {
  const { d } = props;
  const [limit, setLimit] = useState(THREAD_PAGE);
  const t = threadOf(d.here, d.allHere, limit);
  const thisYear = Number(d.today.slice(0, 4));
  return (
    <View style={styles.thread} testID="person-thread">
      <Text style={[ps.sub, { marginBottom: 10 }]}>Vos rêves, du plus récent au tout premier</Text>
      <View style={{ paddingLeft: 34 }}>
        <View style={styles.threadLine} pointerEvents="none">
          <Svg width="100%" height="100%" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="pp-line" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={colors.accent} />
                <Stop offset="0.6" stopColor="#5b4fa0" />
                <Stop offset="1" stopColor="#3a3366" />
              </LinearGradient>
            </Defs>
            <Rect x={0} y={0} width="100%" height="100%" fill="url(#pp-line)" />
          </Svg>
        </View>
        {t.items.map((it) => {
          if (it.kind === 'month')
            return (
              <View key={it.key} style={styles.threadItem}>
                <View style={[styles.dot, { backgroundColor: '#3a3366' }]} />
                <Text style={styles.month}>{`${MONTHS_LONG[it.m].charAt(0).toUpperCase()}${MONTHS_LONG[it.m].slice(1)}${it.y !== thisYear ? ' ' + it.y : ''}`}</Text>
              </View>
            );
          if (it.kind === 'step')
            return (
              <View key={it.key} style={styles.threadItem} testID="person-step">
                <View style={[styles.dot, { backgroundColor: GOLD }]} />
                <View style={styles.step}>
                  <Text style={styles.stepText}>✦ {stepText(it.step, d.name)}</Text>
                </View>
              </View>
            );
          return <DreamItem key={it.key} d={d} x={it.d} />;
        })}
      </View>
      {t.more > 0 && <OutlineBtn label={`Voir plus (${t.more})`} onPress={() => setLimit(limit + THREAD_PAGE)} testID="person-thread-more" />}
    </View>
  );
}

function DreamItem(props: { d: Data; x: PDream }) {
  const { d, x } = props;
  const lv = x.mood === null ? null : level(x.mood);
  const text = appStore.get('dreams', x.id)?.text ?? '';
  const chips = [
    ...x.places.map((id) => d.rawPlace.get(id)?.name).filter((n): n is string => !!n).slice(0, 2),
    ...x.people.filter((id) => id !== d.p.id).map((id) => d.rawPerson.get(id)?.name).filter((n): n is string => !!n).slice(0, 2),
    ...(x.lucid !== null && x.lucid >= 1 ? ['lucide'] : []),
  ];
  return (
    <View style={styles.threadItem}>
      <View style={[styles.dot, styles.dotBig, { backgroundColor: lv === null ? '#5a4a7a' : MOOD_COLORS[lv] }]} />
      <Pressable onPress={() => d.onOpenDream(x.id)} accessibilityRole="button" testID="person-dream-card" style={({ hovered }: PressState) => [styles.dreamCard, hovered && { backgroundColor: colors.surfaceHover }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
          <Text style={styles.dreamTitle} numberOfLines={2}>
            {x.title.trim() || 'Rêve sans titre'}
          </Text>
          <Text style={[ps.axis, { fontSize: 12.5 }]}>{dshort(x.t, d.today)}</Text>
        </View>
        {!!text.trim() && <Text style={styles.dreamText}>{excerpt(text, 120)}</Text>}
        {chips.length > 0 && (
          <View style={[ps.chips, { marginTop: 2 }]}>
            {chips.map((c, i) => (
              <WordChip key={c + i} text={c} outline />
            ))}
          </View>
        )}
      </Pressable>
    </View>
  );
}

// =============================================================================================
// Ressenti
// =============================================================================================

function FeelTab(props: { d: Data }) {
  const { d } = props;
  if (!d.here.length) return <EmptyNote>{`Pas de rêve avec ${d.name} sur cette période.`}</EmptyNote>;
  return (
    <View testID="person-feel">
      <MoodSection d={d} />
      <WordsSection d={d} />
      <GenresSection d={d} />
      <TypesSection d={d} />
    </View>
  );
}

function MoodSection(props: { d: Data }) {
  const { d } = props;
  const A = moodShares(d.here);
  const B = moodShares(d.others);
  const ca = moodCounts(d.here);
  const cb = moodCounts(d.others);
  const ta = ca.reduce((a, b) => a + b, 0);
  const tb = cb.reduce((a, b) => a + b, 0);
  if (!ta) return null;
  const mx = Math.max(0.01, ...A, ...B);
  const good = (c: number[]) => c[4] + c[5];
  return (
    <Section title={`L’humeur avec ${d.name}`} testID="person-mood">
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={ps.axis}>{`tes rêves sans ${d.name}`}</Text>
        <Text style={ps.axis}>{`tes rêves avec ${d.name}`}</Text>
      </View>
      {[5, 4, 3, 2, 1, 0].map((lv) => (
        <Pressable key={lv} onPress={() => d.openDreams(`${d.name} · ${MOOD_GRID[lv].label}`, d.here.filter((x) => x.mood !== null && level(x.mood) === lv).map((x) => x.id))} accessibilityLabel={`${MOOD_GRID[lv].label} : ${ca[lv]} avec, ${cb[lv]} sans`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1, alignItems: 'flex-end' }}>
            <View style={{ height: 12, borderTopLeftRadius: 6, borderBottomLeftRadius: 6, backgroundColor: '#5a5480', width: `${(B[lv] / mx) * 100}%` }} />
          </View>
          <Text style={styles.moodLab}>{MOOD_GRID[lv].label}</Text>
          <View style={{ flex: 1 }}>
            <View style={{ height: 12, borderTopRightRadius: 6, borderBottomRightRadius: 6, backgroundColor: MOOD_COLORS[lv], width: `${(A[lv] / mx) * 100}%` }} />
          </View>
        </Pressable>
      ))}
      <Gold>{`Avec ${d.name}, ${good(ca)} ${good(ca) > 1 ? 'rêves' : 'rêve'} sur ${ta} ${good(ca) > 1 ? 'sont' : 'est'} « ${MOOD_GRID[4].label} » ou « ${MOOD_GRID[5].label} »${tb ? ` (contre ${good(cb)} sur ${tb} sans)` : ''}.`}</Gold>
    </Section>
  );
}

function WordsSection(props: { d: Data }) {
  const { d } = props;
  const words = sheetWords(d.here, d.cur, 'all');
  if (!words.length) return null;
  const cloud = [...words]
    .sort((a, b) => b.n - a.n)
    .slice(0, 18)
    .sort((a, b) => hash(a.w + d.p.id) - hash(b.w + d.p.id));
  const mx = Math.max(1, ...cloud.map((x) => x.n));
  const top = [...words].sort((a, b) => b.r * Math.min(1, b.n / 2) - a.r * Math.min(1, a.n / 2))[0];
  const has = (x: { w: string; kind: WordKind }) => (z: PDream) => (x.kind === 'emo' ? z.emos : x.kind === 'tags' ? z.tags : [...z.genres, ...z.types]).includes(x.w);
  return (
    <Section title={`Ce que tu ressens avec ${d.name}`} testID="person-words">
      <View style={ps.cloud}>
        {cloud.map((x) => {
          const fs = 14 + Math.sqrt(x.n / mx) * 13;
          return (
            <Text key={x.kind + x.w} onPress={() => d.openDreams(`${d.name} · ${x.w}`, d.here.filter(has(x)).map((z) => z.id))} style={{ fontFamily: fonts.display, fontSize: fs, lineHeight: fs * 1.25, color: WORD_C[x.kind], opacity: 0.6 + Math.min(1, x.n / mx) * 0.4 }}>
              {x.w}
            </Text>
          );
        })}
      </View>
      {top && top.n >= 2 && top.r >= 1.5 ? <Gold>{`« ${top.w} » est le mot ${deName(d.name)} : ${fmt1(top.r)} fois plus qu’ailleurs.`}</Gold> : null}
    </Section>
  );
}

function GenresSection(props: { d: Data }) {
  const { d } = props;
  const items = countValues(d.here, (x) => x.genres).slice(0, 8);
  if (!items.length) return null;
  const mx = Math.max(1, ...items.map((x) => x[1]));
  return (
    <Section title="Quels genres de rêves" testID="person-genres">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
        <View style={styles.shelf}>
          {items.map(([g, n], i) => {
            const w = 26 + (n / mx) * 34;
            const h = 112 - (i % 3) * 10;
            return (
              <Pressable key={g} onPress={() => d.openDreams(`${d.name} · ${g}`, d.here.filter((x) => x.genres.includes(g)).map((x) => x.id))} accessibilityLabel={`${g} : ${plural(n, 'rêve', 'rêves')}`} style={[styles.book, { width: w, height: h, backgroundColor: BOOK_C[i % BOOK_C.length] }]}>
                <View style={{ width: h - 8, alignItems: 'center', transform: [{ rotate: '-90deg' }] }}>
                  <Text numberOfLines={1} style={styles.bookText}>
                    {g}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
      <Text style={ps.axis}>un livre = un genre, épaisseur = nombre de rêves</Text>
    </Section>
  );
}

function TypesSection(props: { d: Data }) {
  const { d } = props;
  const t = typeCells(d.here, 40);
  const col = (k: string) => TYPE_C[k] ?? TYPE_PAL[t.legend.filter((x) => x[0] !== NO_TYPE).findIndex((x) => x[0] === k) % TYPE_PAL.length];
  const cells = [...t.cells];
  while (cells.length < 40) cells.push('');
  return (
    <Section title="Quels types de rêves" last testID="person-types">
      {[0, 1].map((r) => (
        <View key={r} style={{ flexDirection: 'row', gap: 3 }}>
          {cells.slice(r * 20, r * 20 + 20).map((k, i) => (
            <View key={i} style={{ flex: 1, aspectRatio: 1, borderRadius: 3, backgroundColor: k ? col(k) : '#262047' }} />
          ))}
        </View>
      ))}
      <View style={styles.legend}>
        {t.legend.map(([k, n]) => (
          <Pressable key={k} onPress={() => d.openDreams(`${d.name} · ${k}`, d.here.filter((x) => (x.types.length ? x.types : [NO_TYPE]).includes(k)).map((x) => x.id))} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: col(k) }} />
            <Text style={styles.legendText}>{`${k} · ${n}`}</Text>
          </Pressable>
        ))}
      </View>
    </Section>
  );
}

// =============================================================================================
// Autour
// =============================================================================================

function AroundTab(props: { d: Data }) {
  const { d } = props;
  const [all, setAll] = useState(false);
  const L = placesTrend(d.here, d.others, d.places);
  const mx = Math.max(1, ...L.map((x) => x.n));
  const ppl = peopleAt(d.here, d.cur)
    .filter((x) => x.k !== d.p.id)
    .map((x) => ({ ...x, p: d.rawPerson.get(x.k) }))
    .filter((x): x is typeof x & { p: Person } => !!x.p)
    .slice(0, 12);
  if (!L.length && !ppl.length) return <EmptyNote>{d.here.length ? `Ni lieu ni autre personne dans tes rêves avec ${d.name} sur cette période.` : `Pas de rêve avec ${d.name} sur cette période.`}</EmptyNote>;
  return (
    <View testID="person-around">
      {L.length > 0 && (
        <Section title={`Les lieux où ${d.name} apparaît`} note="▲ plus souvent qu’ailleurs" testID="person-places">
          <View style={{ gap: 10 }}>
            {(all ? L : L.slice(0, PLACES_PAGE)).map((x) => (
              <RankRow
                key={x.e.id}
                mark={<PlaceIcon name={d.rawPlace.get(x.e.id)?.icon} size={26} color={KIND_C[x.e.kind]} />}
                name={x.e.name}
                count={plural(x.n, 'rêve', 'rêves')}
                frac={x.n / mx}
                kind={x.e.kind}
                id={`pp-${x.e.id}`}
                trend={x.trend}
                onPress={d.onOpenPlace ? () => d.onOpenPlace!(x.e.id) : undefined}
                testID="person-place-row"
              />
            ))}
            {!all && L.length > PLACES_PAGE && <OutlineBtn label={`Voir plus (${L.length - PLACES_PAGE})`} onPress={() => setAll(true)} />}
          </View>
        </Section>
      )}
      {ppl.length > 0 && (
        <Section title={`Qui vient avec ${d.name}`} last testID="person-people">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
            {ppl.map((x) => (
              <Pressable key={x.k} onPress={d.onOpenPerson ? () => d.onOpenPerson!(x.k) : undefined} accessibilityRole="button" accessibilityLabel={x.p.name} style={ps.person} testID="person-with">
                <PersonAvatar p={x.p} size={50} />
                <Text style={ps.personName} numberOfLines={2}>
                  {x.p.name}
                </Text>
                <Text style={ps.axis}>{plural(x.n, 'rêve', 'rêves')}</Text>
              </Pressable>
            ))}
          </View>
          <Gold>{`${d.name} et ${ppl[0].p.name} viennent souvent ensemble (${plural(ppl[0].n, 'rêve', 'rêves')}).`}</Gold>
        </Section>
      )}
    </View>
  );
}

// =============================================================================================
// Ses nuits
// =============================================================================================

const NIGHT_L: Record<NightKey, string> = { dur: 'Durée', quality: 'Qualité', energy: 'Énergie au réveil', wakeMood: 'Humeur au réveil', wakes: 'Réveils la nuit' };
const clampI = (v: number, n: number) => Math.max(0, Math.min(n - 1, Math.round(v) - 1));
const nightWord = (k: NightKey, v: number) =>
  k === 'dur' ? hm(v) : k === 'quality' ? SLEEP_QUALITY[clampI(v, 5)].label : k === 'energy' ? WAKE_ENERGY[clampI(v, 5)].label : k === 'wakeMood' ? MOOD_GRID[level(v)].label : `${fmt1(v)} par nuit`;

function NightsTab(props: { d: Data }) {
  const { d } = props;
  const rows = nightCompare(d.here, d.others);
  if (!rows.length) return <EmptyNote>{`Aucune nuit notée avant tes rêves avec ${d.name} sur cette période (il faut lier le rêve à sa nuit).`}</EmptyNote>;
  const nN = Math.max(...rows.map((r) => r.n));
  const frag = (r: (typeof rows)[number]): string => {
    const up = r.a > r.b;
    if (r.k === 'dur') return up ? `plus longues de ${durTxt(r.a - r.b)}` : `plus courtes de ${durTxt(r.b - r.a)}`;
    if (r.k === 'quality') return up ? 'de meilleure qualité' : 'de moins bonne qualité';
    if (r.k === 'energy') return up ? 'suivies d’un réveil plus en forme' : 'suivies d’un réveil plus fatigué';
    if (r.k === 'wakeMood') return up ? 'suivies d’une meilleure humeur au réveil' : 'suivies d’une humeur plus basse au réveil';
    return up ? 'plus agitées (plus de réveils)' : 'plus calmes (moins de réveils)';
  };
  const big = rows
    .filter((r) => Math.abs(r.na - r.nb) >= 0.06)
    .sort((a, b) => Math.abs(b.na - b.nb) - Math.abs(a.na - a.nb))
    .slice(0, 2);
  const phrase = nN < 3 ? `Seulement ${plural(nN, 'nuit liée', 'nuits liées')} avec ${d.name} : à suivre.` : big.length ? `Les nuits où ${d.name} vient sont ${big.map(frag).join(' et ')}.` : `Les nuits où ${d.name} vient ressemblent à tes autres nuits.`;
  return (
    <Section title={`Les nuits avec ${d.name}`} note={`● avec ${d.name} · ○ tes autres nuits`} last testID="person-nights">
      {rows.map((r) => {
        const lo = Math.min(r.na, r.nb);
        return (
          <View key={r.k} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }} testID={`person-night-${r.k}`}>
            <Text style={[styles.nightLab, d.phone && { width: 96 }]}>{NIGHT_L[r.k]}</Text>
            <View style={{ flex: 1, height: 16 }}>
              <View style={styles.nightTrack} />
              <View style={{ position: 'absolute', top: 7, height: 2, backgroundColor: colors.accent, left: `${lo * 100}%`, width: `${Math.abs(r.na - r.nb) * 100}%` }} />
              <View style={[styles.nightOther, { left: `${r.nb * 100}%` }]} />
              <View style={[styles.nightWith, { left: `${r.na * 100}%` }]} />
            </View>
            <Text style={[styles.nightWord, d.phone && { width: 80 }]} numberOfLines={1}>
              {nightWord(r.k, r.a)}
            </Text>
          </View>
        );
      })}
      <Gold>{phrase}</Gold>
    </Section>
  );
}

const styles = StyleSheet.create({
  cameo: { alignItems: 'center', gap: 4, paddingTop: 30, paddingHorizontal: 24, paddingBottom: 14, overflow: 'hidden' },
  nature: { color: colors.muted, fontFamily: fonts.body, fontSize: 15, lineHeight: 20, textAlign: 'center' },
  together: { color: colors.text, fontFamily: fonts.body, fontSize: 15, lineHeight: 20, textAlign: 'center' },
  link: { flex: 1, height: 14, borderRadius: 7 },
  linkOff: { borderWidth: 1.5, borderColor: '#3a3366' },
  thread: { paddingTop: 16, paddingHorizontal: 22, paddingBottom: 6, gap: 0 },
  threadLine: { position: 'absolute', left: 11, top: 6, bottom: 18, width: 2 },
  threadItem: { position: 'relative', marginBottom: 12 },
  dot: { position: 'absolute', left: -31, top: 6, width: 18, height: 18, borderRadius: 9, borderWidth: 3, borderColor: PANEL },
  dotBig: { left: -32, top: 5, width: 20, height: 20, borderRadius: 10 },
  month: { color: colors.muted, fontFamily: fonts.body, fontSize: 15, letterSpacing: 2, fontVariant: ['small-caps'], paddingTop: 4 },
  step: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: '#6a5630', backgroundColor: '#221c33' },
  stepText: { color: GOLD, fontFamily: fonts.bodyItalic, fontSize: 15, lineHeight: 20 },
  dreamCard: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14, backgroundColor: CARD, gap: 3 },
  dreamTitle: { flex: 1, color: colors.text, fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 21 },
  dreamText: { color: '#d8cbe8', fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  moodLab: { width: 74, textAlign: 'center', color: colors.muted, fontFamily: fonts.body, fontSize: 12.5 },
  shelf: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 118, paddingHorizontal: 4, borderBottomWidth: 3, borderBottomColor: '#6a5630', flexGrow: 1 },
  book: { borderTopLeftRadius: 3, borderTopRightRadius: 3, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  bookText: { color: '#1a1530', fontFamily: fonts.bodySemi, fontSize: 12.5 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6 },
  legendText: { color: colors.text, fontFamily: fonts.body, fontSize: 13 },
  nightLab: { width: 130, color: colors.muted, fontFamily: fonts.body, fontSize: 14.5 },
  nightTrack: { position: 'absolute', left: 0, right: 0, top: 7, height: 2, backgroundColor: TRACK },
  nightOther: { position: 'absolute', top: 2, width: 12, height: 12, marginLeft: -6, borderRadius: 6, borderWidth: 2, borderColor: colors.muted, backgroundColor: PANEL },
  nightWith: { position: 'absolute', top: 1, width: 14, height: 14, marginLeft: -7, borderRadius: 7, backgroundColor: colors.accent },
  nightWord: { width: 96, textAlign: 'right', color: GOLD, fontFamily: fonts.body, fontSize: 14.5 },
});
