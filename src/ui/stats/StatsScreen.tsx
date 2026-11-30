/**
 * Écran « Statistiques » : onglets (Rêves, Sommeil, Croisées, Lieux, Personnes), période (30 jours, 6 mois,
 * 1 an, Tout) avec ‹ ›, phrases résumé. Rêves, Sommeil, Croisées : un livre qui ne défile pas (StatsBook.tsx).
 * Lieux et Personnes : la liste (EntityStats.tsx) avec leur propre période (« Tout » au départ) ; à droite (au téléphone : en
 * plein écran) les pages façon carte : « Tout » (EntityOverview.tsx), un lieu (src/ui/place/PlacePanel.tsx), une personne
 * (PersonPage.tsx).
 */
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { appStore, useStoreVersion } from '../../data/appStore';
import { localDateString } from '../../data/records';
import { inPeriod, prepareDreams, type SDream } from '../../stats/dreamStats';
import { periodLabel, periodRange, previousName, previousRange, shiftAnchor, type PeriodKind } from '../../stats/periods';
import { AppIcon, type AppIconName } from '../AppIcon';
import { IconButton, Title, Txt, type PressState } from '../components';
import { DetailSheet } from '../DetailSheet';
import { colors, fonts, TOUCH } from '../theme';
import type { BookTab } from '../../stats/book';
import { ChromeCtx, Ctx, DreamRow, Pills, type StatsCtx } from './kit';
import { SleepCtx, type SleepCtxT } from './SleepModules';
import { StatsBook } from './StatsBook';
import { hm, prepareSleeps, sleepsIn, type SSleep } from '../../stats/sleepStats';
import { linkNights, nightsIn } from '../../stats/crossStats';
import { CrossCtx, type CrossCtxT } from './CrossModules';
import { EntityTab } from './EntityStats';
import { PlacePanel } from '../place/PlacePanel';
import { PanelColumn } from '../place/panelKit';
import { EntityOverview } from './EntityOverview';
import { PersonPage } from './PersonPage';
import type { EntityKind } from '../../stats/entityStats';

type StatsTab = 'dreams' | 'sleep' | 'cross' | 'places' | 'people';
const TABS: { value: StatsTab; label: string }[] = [
  { value: 'dreams', label: 'Rêves' },
  { value: 'sleep', label: 'Sommeil' },
  { value: 'cross', label: 'Croisées' },
  { value: 'places', label: 'Lieux' },
  { value: 'people', label: 'Personnes' },
];
const PERIODS: { value: PeriodKind; label: string }[] = [
  { value: '30', label: '30 jours' },
  { value: '6m', label: '6 mois' },
  { value: '1a', label: '1 an' },
  { value: 'all', label: 'Tout' },
];

export function StatsScreen(props: {
  phone: boolean;
  bottomInset?: number;
  onOpenDream: (id: string) => void;
  onOpenSleep: (id: string) => void;
  /** Page d'un lieu : « Sur la carte » (la carte, avec ce lieu choisi) et « Rêver ici » (nouveau rêve avec ce lieu). */
  onShowOnMap?: (placeId: string) => void;
  onDreamHere?: (placeId: string) => void;
  /** Page d'une personne : « Rêver avec <nom> » (nouveau rêve avec cette personne). */
  onDreamWith?: (personId: string) => void;
}) {
  useStoreVersion();
  const today = localDateString();
  const [tab, setTab] = useState<StatsTab>('dreams');
  // Lieux et Personnes ont leur propre période (« Tout » au départ : toute l'histoire d'un lieu ou d'une personne).
  const [periodA, setPeriodA] = useState<{ kind: PeriodKind; anchor: string }>({ kind: '30', anchor: today });
  const [periodB, setPeriodB] = useState<{ kind: PeriodKind; anchor: string }>({ kind: 'all', anchor: today });
  const isEnt = tab === 'places' || tab === 'people';
  const { kind, anchor } = isEnt ? periodB : periodA;
  const setPeriod = isEnt ? setPeriodB : setPeriodA;
  const setKind = (k: PeriodKind) => setPeriod({ kind: k, anchor: today });
  const setAnchor = (a: string) => setPeriod((p) => ({ ...p, anchor: a }));
  const [picked, setPicked] = useState<Record<EntityKind, string | null>>({ places: null, people: null });
  // « Chez toi » des distances (onglet Lieux) : le lieu marqué « Chez moi » (bouton « Chez toi » de sa page), sinon le
  // plus rêvé. (L'ancienne cible permettait d'en choisir un autre le temps de la session ; plus de choix ici.)
  const [placeHome] = useState<string | null>(null);
  const [phrases, setPhrases] = useState(true);
  const [width, setWidth] = useState(0);
  const [sheet, setSheet] = useState<{ title: string; ids: string[]; sleep?: boolean } | null>(null);

  const all = prepareDreams(appStore.list('dreams'));
  const sleeps = prepareSleeps(appStore.list('sleeps'));
  const allNights = sleeps.filter((x) => !x.nap);
  const crossFirst = [sleeps[0]?.date, all[0]?.date].filter((x): x is string => !!x).sort()[0];
  const first = (tab === 'sleep' ? sleeps[0]?.date : tab === 'cross' ? crossFirst : all[0]?.date) ?? today;
  const range = periodRange(kind, anchor, first, today);
  const prev = previousRange(kind, range);
  const cur = inPeriod(all, range);
  // Pour « Tout », on compare à la première année.
  const prevDreams = prev ? inPeriod(all, prev) : inPeriod(all, { start: first, end: `${first.slice(0, 4)}-12-31` });
  const byId = useMemo(() => new Map(all.map((d) => [d.id, d])), [all]);
  const sleepById = useMemo(() => new Map(sleeps.map((x) => [x.id, x])), [sleeps]);

  const ctx: StatsCtx = {
    kind,
    range,
    prev,
    prevName: previousName(kind, prev),
    today,
    first,
    all,
    cur,
    prevDreams,
    places: appStore.list('places'),
    people: appStore.list('people'),
    phrases,
    phone: props.phone,
    open: (title, ids) => ids.length && setSheet({ title, ids }),
  };
  const curSleeps = sleepsIn(sleeps, range);
  const sctx: SleepCtxT = {
    kind,
    range,
    prev,
    prevName: previousName(kind, prev),
    today,
    first,
    allNights,
    nights: curSleeps.filter((x) => !x.nap),
    naps: curSleeps.filter((x) => x.nap),
    prevNights: prev ? sleepsIn(allNights, prev) : [],
    phone: props.phone,
    open: (title, ids) => {
      if (ids.length) setSheet({ title, ids, sleep: true });
    },
  };
  const linked = useMemo(() => linkNights(sleeps, all), [sleeps, all]);
  const curLinked = nightsIn(linked, range);
  const prevLinked = prev ? nightsIn(linked, prev) : [];
  const xctx: CrossCtxT = {
    kind,
    range,
    today,
    prevName: previousName(kind, prev),
    nights: curLinked.filter((x) => !x.s.nap),
    naps: curLinked.filter((x) => x.s.nap),
    prevNights: prevLinked.filter((x) => !x.s.nap),
    prevNaps: prevLinked.filter((x) => x.s.nap),
    hasPrev: !!prev,
    phone: props.phone,
    openNights: (title, ids) => {
      if (ids.length) setSheet({ title, ids, sleep: true });
    },
    openDreams: (title, ids) => {
      if (ids.length) setSheet({ title, ids });
    },
  };
  const pad = props.phone ? 12 : 24;
  const innerW = inner();

  function inner() {
    // Lieux et Personnes : liste + mosaïque, plus large (1600 px, comme la maquette validée).
    return Math.min(width - (props.phone ? 12 : 24) * 2, isEnt ? 1600 : 1280);
  }

  const tabsRow = (
    <View style={[styles.row, props.phone ? styles.tabsPhone : { flexShrink: 1, maxWidth: '100%' }]}>
      {TABS.map((t) => (
        <Pressable key={t.value} onPress={() => setTab(t.value)} accessibilityRole="tab" accessibilityState={{ selected: tab === t.value }} testID={`stats-tab-${t.value}`} style={({ hovered }: PressState) => [styles.tab, props.phone && styles.tabPhone, tab === t.value && styles.tabOn, tab !== t.value && hovered && { backgroundColor: colors.surfaceHover }]}>
          <SteadyText label={t.label} style={props.phone ? { ...styles.tabText, fontSize: 14 } : styles.tabText} on={tab === t.value} onStyle={{ color: colors.accentText, fontFamily: fonts.bodySemi }} />
        </Pressable>
      ))}
    </View>
  );
  const periods = (
    <View style={styles.seg}>
      {PERIODS.map((p) => (
        <Pressable key={p.value} onPress={() => setKind(p.value)} accessibilityRole="button" accessibilityState={{ selected: kind === p.value }} testID={`stats-period-${p.value}`} style={[styles.segItem, kind === p.value && styles.segOn]}>
          <SteadyText label={p.label} style={styles.segText} on={kind === p.value} onStyle={{ color: colors.text, fontFamily: fonts.bodySemi }} />
        </Pressable>
      ))}
    </View>
  );
  const periodNav = (
    <View style={[styles.row, props.phone && { flexWrap: 'nowrap' }]}>
      {/* Flèches remplacées par une place vide sur « Tout », et nom de la période à largeur fixe (PC) :
          la barre reste au pixel près à la même place sur toutes les pages (demande de la personne). */}
      {kind !== 'all' ? <IconButton image="chevron-gauche" size={14} label="Période précédente" onPress={() => setAnchor(shiftAnchor(kind, range.start, -1))} testID="stats-prev" /> : <View style={styles.arrowSlot} />}
      <Title size={props.phone ? 17 : 19} numberOfLines={1} style={[{ textAlign: 'center' }, !props.phone && { width: 240 }, props.phone && { flexShrink: 1 }]} testID="stats-period-label">
        {periodLabel(kind, range)}
      </Title>
      {kind !== 'all' ? <IconButton image="chevron-droit" size={14} label="Période suivante" onPress={() => setAnchor(shiftAnchor(kind, range.start, 1))} testID="stats-next" /> : <View style={styles.arrowSlot} />}
    </View>
  );
  const phrasesToggle = (
    <Pressable onPress={() => setPhrases(!phrases)} accessibilityRole="switch" accessibilityState={{ checked: phrases }} testID="stats-phrases" style={[styles.toggle, phrases && styles.toggleOn, props.phone && { paddingVertical: 5 }]}>
      <Text style={[styles.segText, phrases && { color: '#e8c48f' }]}>{phrases ? '✦ Phrases résumé : oui' : 'Phrases résumé : non'}</Text>
    </Pressable>
  );
  // Téléphone (maquette validée P11) : les onglets sur une ligne, puis sur une seule ligne la période (menu
  // déroulant), son nom entre ‹ › et les phrases résumé (✦) : le livre garde le plus de place possible.
  const bar = props.phone ? (
    <View style={styles.barPhone}>
      {tabsRow}
      <View style={styles.phoneLine}>
        <ChromeCtx.Provider value={{ book: true, phone: true }}>
          <Pills label="Période" value={kind} options={PERIODS} onChange={setKind} testID="stats-period" />
        </ChromeCtx.Provider>
        <View style={{ flexShrink: 1 }}>{periodNav}</View>
        <Pressable
          onPress={() => setPhrases(!phrases)}
          accessibilityRole="switch"
          accessibilityLabel={phrases ? 'Phrases résumé : oui' : 'Phrases résumé : non'}
          accessibilityState={{ checked: phrases }}
          testID="stats-phrases"
          hitSlop={9}
          style={[styles.starToggle, phrases && styles.toggleOn]}
        >
          <Text style={{ color: phrases ? '#e8c48f' : colors.faint, fontSize: 13 }}>✦</Text>
        </Pressable>
      </View>
    </View>
  ) : (
    <View style={styles.bar}>
      {tabsRow}
      <View style={{ flex: 1 }} />
      {periods}
      {periodNav}
      {phrasesToggle}
    </View>
  );

  return (
    <View style={styles.fill} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} testID="stats-screen">
      {isEnt ? (
        <View style={{ flex: 1, paddingHorizontal: pad, paddingTop: 16, alignItems: 'center' }}>
          <View style={{ width: '100%', maxWidth: 1600, gap: 18, flex: 1, minHeight: 0 }}>
            {/* La barre (onglets, période) reste à la même place que dans les autres onglets (1280 px, centrée). */}
            <View style={{ width: '100%', maxWidth: 1280, alignSelf: 'center' }}>{bar}</View>
            {width === 0 ? null : (
              <Ctx.Provider value={ctx}>
                <EntityTab
                  key={tab}
                  kind={tab as EntityKind}
                  phone={props.phone}
                  width={innerW}
                  all={all}
                  cur={cur}
                  places={ctx.places}
                  people={ctx.people}
                  selected={picked[tab as EntityKind]}
                  onSelect={(id) => setPicked((p) => ({ ...p, [tab]: id }))}
                  ownScroll={() => true}
                  renderPage={(sel) => {
                    const openDreams = (title: string, ids: string[]) => {
                      if (ids.length) setSheet({ title, ids });
                    };
                    const ent = tab as EntityKind;
                    // Les pages façon carte : une colonne centrée (620 px au plus) sur PC, tout l'écran au téléphone.
                    if (sel === 'all')
                      return (
                        <PanelColumn phone={props.phone}>
                          <EntityOverview
                            key={ent}
                            who={ent}
                            phone={props.phone}
                            kind={kind}
                            range={range}
                            prev={prev}
                            today={today}
                            dreams={all}
                            nights={linked}
                            places={ctx.places}
                            people={ctx.people}
                            homeId={placeHome}
                            onBack={props.phone ? () => setPicked((p) => ({ ...p, [ent]: null })) : undefined}
                            onOpen={(id) => setPicked((p) => ({ ...p, [ent]: id }))}
                            openDreams={openDreams}
                          />
                        </PanelColumn>
                      );
                    if (tab === 'people')
                      return (
                        <PanelColumn phone={props.phone}>
                          <PersonPage
                            key={sel}
                            id={sel}
                            phone={props.phone}
                            kind={kind}
                            range={range}
                            prev={prev}
                            today={today}
                            dreams={all}
                            nights={linked}
                            places={ctx.places}
                            people={ctx.people}
                            onBack={() => setPicked((p) => ({ ...p, people: props.phone ? null : 'all' }))}
                            onOpenDream={props.onOpenDream}
                            onOpenPlace={(id) => {
                              setPicked((p) => ({ ...p, places: id }));
                              setTab('places');
                            }}
                            onOpenPerson={(id) => setPicked((p) => ({ ...p, people: id }))}
                            onDreamWith={props.onDreamWith}
                            openDreams={openDreams}
                          />
                        </PanelColumn>
                      );
                    // La page d'un lieu « façon Google Maps » (la même que sur la carte, sans la carte), en une colonne.
                    return (
                      <PanelColumn phone={props.phone}>
                        <PlacePanel
                          key={sel}
                          placeId={sel}
                          context="stats"
                          layout="column"
                          phone={props.phone}
                          period={{ kind, range, prev, today }}
                          homeId={placeHome}
                          heroHeight={props.phone ? 210 : 250}
                          onBack={() => setPicked((p) => ({ ...p, places: props.phone ? null : 'all' }))}
                          onOpenDream={props.onOpenDream}
                          onOpenPlace={(id) => setPicked((p) => ({ ...p, places: id }))}
                          onOpenPerson={(id) => {
                            setPicked((p) => ({ ...p, people: id }));
                            setTab('people');
                          }}
                          onShowOnMap={props.onShowOnMap}
                          onDreamHere={props.onDreamHere}
                          testID="place-sheet"
                        />
                      </PanelColumn>
                    );
                  }}
                  bottomInset={props.bottomInset ?? 0}
                />
              </Ctx.Provider>
            )}
          </View>
        </View>
      ) : (
      <View style={styles.fill}>
        {/* Rêves, Sommeil, Croisées : un livre qui ne défile jamais (maquettes validées P8 à P11). La barre reste
            exactement où elle était sur PC. */}
        <View style={{ paddingHorizontal: pad, paddingTop: 16, alignItems: 'center' }}>
          <View style={{ width: '100%', maxWidth: 1280 }}>{bar}</View>
        </View>
        {width === 0 ? null : (
          <Ctx.Provider value={ctx}>
            <SleepCtx.Provider value={sctx}>
              <CrossCtx.Provider value={xctx}>
                <StatsBook tab={tab as BookTab} kind={kind} phone={props.phone} period={periodLabel(kind, range)} bottomInset={props.bottomInset ?? 0} />
              </CrossCtx.Provider>
            </SleepCtx.Provider>
          </Ctx.Provider>
        )}
      </View>
      )}
      <DetailSheet visible={!!sheet} title={sheet?.title ?? ''} phone={props.phone} onClose={() => setSheet(null)} testID={sheet?.sleep ? 'stats-sleeps-sheet' : 'stats-dreams-sheet'}>
        {sheet?.sleep
          ? sheet.ids
              .map((id) => sleepById.get(id))
              .filter((x): x is SSleep => !!x)
              .sort((a, b) => b.date.localeCompare(a.date) || (b.bed ?? 0) - (a.bed ?? 0))
              .map((x) => (
                <SleepRow
                  key={x.id}
                  s={x}
                  onPress={() => {
                    setSheet(null);
                    props.onOpenSleep(x.id);
                  }}
                />
              ))
          : null}
        {(sheet?.sleep ? [] : (sheet?.ids ?? []))
          .map((id) => byId.get(id))
          .filter((d): d is SDream => !!d)
          .sort((a, b) => b.date.localeCompare(a.date))
          .map((d) => (
            <DreamRow
              key={d.id}
              d={d}
              onPress={() => {
                setSheet(null);
                props.onOpenDream(d.id);
              }}
            />
          ))}
      </DetailSheet>
    </View>
  );
}

function SleepRow(props: { s: SSleep; onPress: () => void }) {
  const { s } = props;
  const day = new Date(Date.parse(s.date + 'T12:00:00')).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <Pressable onPress={props.onPress} accessibilityRole="button" testID="stats-sleep-row" style={({ hovered }: PressState) => [styles.dreamRow, hovered && { backgroundColor: colors.surfaceHover }]}>
      <AppIcon name={s.nap ? 'sieste' : 'sommeil'} size={24} />
      <View style={{ flex: 1 }}>
        <Txt size={16} numberOfLines={1}>
          {s.nap ? 'Sieste' : 'Nuit'} du {day}
        </Txt>
        <Txt faint size={13}>
          {[s.bed !== null && s.up !== null ? `${clockText(s.bed)} → ${clockText(s.up)}` : null, s.sleep !== null ? `${hm(s.sleep)} de sommeil` : null].filter(Boolean).join(' · ')}
        </Txt>
      </View>
      {s.quality !== null && <AppIcon name={`qualite-${s.quality}` as AppIconName} size={24} />}
      {s.energy !== null && <AppIcon name={`energie-${s.energy}` as AppIconName} size={24} />}
    </Pressable>
  );
}
/**
 * Texte d'un bouton qui passe en gras quand il est choisi, sans changer de largeur : la place du gras est toujours
 * réservée (copie invisible), pour que rien ne bouge d'un pixel dans la barre.
 */
function SteadyText(props: { label: string; style: TextStyle; on: boolean; onStyle: TextStyle }) {
  return (
    <View>
      <Text style={[props.style, props.onStyle, { opacity: 0 }]} aria-hidden>
        {props.label}
      </Text>
      <Text style={[props.style, props.on && props.onStyle, StyleSheet.absoluteFill, { textAlign: 'center' }]}>{props.label}</Text>
    </View>
  );
}

const clockText = (m: number) => {
  const v = ((m % 1440) + 1440) % 1440;
  return `${Math.floor(v / 60)} h ${String(v % 60).padStart(2, '0')}`;
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  barPhone: { alignItems: 'center', gap: 4 },
  phoneLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, alignSelf: 'stretch' },
  starToggle: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  tabsPhone: { flexWrap: 'nowrap', gap: 4, alignSelf: 'stretch', justifyContent: 'center' },
  tabPhone: { flexShrink: 1, paddingHorizontal: 9, paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  tab: { paddingHorizontal: 16, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  tabOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  tabText: { color: colors.text, fontFamily: fonts.body, fontSize: 16 },
  seg: { flexDirection: 'row', gap: 4, padding: 3, borderWidth: 1, borderColor: colors.border, borderRadius: 12 },
  segItem: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 9 },
  segOn: { backgroundColor: colors.surfaceActive },
  segText: { color: colors.muted, fontFamily: fonts.body, fontSize: 15 },
  arrowSlot: { width: TOUCH, height: TOUCH },
  toggle: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  toggleOn: { borderColor: colors.ochre, backgroundColor: 'rgba(210,166,75,0.12)' },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  kpi: { flex: 1, padding: 14, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft, gap: 6 },
  kpiRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  caps: { color: colors.faint, fontFamily: fonts.body, fontSize: 13, letterSpacing: 1.5 },
  big: { color: colors.text, fontFamily: fonts.display, fontSize: 38 },
  mid: { color: colors.text, fontFamily: fonts.display, fontSize: 28 },
  dreamRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 10, borderWidth: 1, borderColor: colors.borderSoft },
});
