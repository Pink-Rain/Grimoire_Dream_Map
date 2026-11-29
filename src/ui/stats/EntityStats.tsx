/**
 * Onglets « Lieux » et « Personnes » des statistiques (ils marchent pareil, demande de la personne) :
 * - à gauche, la liste de tous les lieux / toutes les personnes, du plus rêvé au moins rêvé (à égalité : le dernier
 *   rêvé au-dessus), avec une barre de recherche et un bouton de filtres (réels / imaginaires, récents, A → Z) ;
 * - en haut de la liste, « Tout » = les statistiques de tous les lieux / toutes les personnes ;
 * - toucher un lieu / une personne ouvre sa fiche entière à droite (au téléphone : en plein écran, avec un retour).
 * Calculs : src/stats/entityStats.ts.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Person, Place } from '../../data/types';
import { placeSizeLabel } from '../../data/types';
import { LUCIDITY_COLORS, MOOD_COLORS, MOOD_LEVEL_IMAGES, LUCIDITY_SHORT, type SDream } from '../../stats/dreamStats';
import {
  crowd,
  discoveries,
  entityDetail,
  entityRows,
  ENTITY_SCALE_RANGE,
  filterRows,
  meanByEntity,
  overview,
  pairs,
  personEntities,
  placeEntities,
  sortRows,
  timeline,
  type Entity,
  type EntityFilter,
  type EntityKind,
  type EntityRow,
  type EntityScale,
  type EntitySort,
  type EntityType,
} from '../../stats/entityStats';
import type { DateRange } from '../../stats/periods';
import { AppIcon, type AppIconName } from '../AppIcon';
import { Button, Field, Title, Txt, type PressState } from '../components';
import { PlaceIcon } from '../IconPicker';
import { CLARITY_LEVELS, colors, fonts, MOOD_GRID } from '../theme';
import { WatercolorDot } from '../widgets';
import { MeanView } from './charts';
import { Card, DreamRow, Empty, fmt1, Hint, ModuleHead, Phrase, Pills, plural, SmallCaps } from './kit';
import { Mosaic } from './Mosaic';

const TYPE_COLORS: Record<EntityType, string> = { real: '#3f8fa8', imaginary: '#b9a6f0', vehicle: '#e8c48f' };

const WORDS = {
  places: {
    all: 'Tous les lieux',
    one: 'lieu',
    many: 'lieux',
    search: 'Chercher un lieu…',
    none: 'Aucun lieu pour l’instant : ajoute-en dans un rêve, ils apparaîtront ici.',
    back: 'Tous les lieux',
    crowdTitle: 'Un lieu ou plusieurs',
    pairsTitle: 'Lieux qui vont ensemble',
    meanTitle: 'Humeur selon le lieu',
    other: 'Qui tu y croises',
    same: 'Lieux des mêmes rêves',
  },
  people: {
    all: 'Toutes les personnes',
    one: 'personne',
    many: 'personnes',
    search: 'Chercher une personne…',
    none: 'Aucune personne pour l’instant : ajoute-en dans un rêve, elles apparaîtront ici.',
    back: 'Toutes les personnes',
    crowdTitle: 'Seul·e ou entouré·e',
    pairsTitle: 'Duos qui reviennent',
    meanTitle: 'Humeur selon la personne',
    other: 'Où tu la croises',
    same: 'Avec qui elle apparaît',
  },
};

function typeLabel(kind: EntityKind, t: EntityType): string {
  if (kind === 'people') return t === 'real' ? 'Personne réelle' : 'Personnage imaginaire';
  return t === 'real' ? 'Lieu réel' : t === 'vehicle' ? 'Véhicule' : 'Lieu imaginaire';
}

const longDate = (d: string) => new Date(Date.parse(d + 'T12:00:00')).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
/** « 3 nov. » cette année, « 3 nov. 2025 » sinon. */
const shortDate = (d: string) =>
  new Date(Date.parse(d + 'T12:00:00')).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...(d.slice(0, 4) === String(new Date().getFullYear()) ? {} : { year: 'numeric' }) });

/** Le dessin d'un lieu, ou l'initiale d'une personne dans un rond (couleur = réelle / imaginaire). */
export function EntityMark(props: { e: Pick<Entity, 'name' | 'type' | 'icon'>; kind: EntityKind; size: number }) {
  const s = props.size;
  if (props.kind === 'places') return <PlaceIcon name={props.e.icon} size={s} color={TYPE_COLORS[props.e.type]} />;
  return (
    <View style={{ width: s, height: s, borderRadius: s / 2, borderWidth: 1.5, borderColor: TYPE_COLORS[props.e.type], alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.03)' }}>
      <Text style={{ color: TYPE_COLORS[props.e.type], fontFamily: fonts.display, fontSize: s * 0.5, lineHeight: s * 0.62 }}>{(props.e.name.trim()[0] ?? '?').toUpperCase()}</Text>
    </View>
  );
}

export interface EntityTabProps {
  kind: EntityKind;
  phone: boolean;
  width: number;
  all: SDream[];
  cur: SDream[];
  range: DateRange;
  today: string;
  places: Place[];
  people: Person[];
  /** null = la liste (téléphone) ; 'all' = Tout ; sinon l'id du lieu / de la personne. */
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** Ouvrir un lieu / une personne de l'autre onglet. */
  onOther: (kind: EntityKind, id: string) => void;
  open: (title: string, ids: string[]) => void;
  onOpenDream: (id: string) => void;
  onShowOnMap?: (placeId: string) => void;
  bottomInset: number;
}

export function EntityTab(props: EntityTabProps) {
  const { kind } = props;
  const w = WORDS[kind];
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<EntityFilter>('all');
  const [sort, setSort] = useState<EntitySort>('count');
  const [showFilters, setShowFilters] = useState(false);

  const placeEnts = useMemo(() => placeEntities(props.places), [props.places]);
  const peopleEnts = useMemo(() => personEntities(props.people), [props.people]);
  const ents = kind === 'places' ? placeEnts : peopleEnts;
  const rows = useMemo(() => entityRows(ents, kind, props.all, props.cur), [ents, kind, props.all, props.cur]);
  const shown = sortRows(filterRows(rows, query, filter), sort);
  const maxN = Math.max(1, ...rows.map((r) => r.n));
  const usedCount = rows.filter((r) => r.n > 0).length;
  const filtersOn = filter !== 'all' || sort !== 'count';

  // Téléphone : la liste, ou la page choisie en plein écran. PC : « Tout » par défaut.
  const sel = props.phone ? props.selected : (props.selected ?? 'all');
  const selRow = sel && sel !== 'all' ? rows.find((r) => r.id === sel) : undefined;

  const list = (
    <View style={{ gap: 10 }}>
      <View style={styles.searchRow}>
        <View style={styles.search}>
          <AppIcon name="rechercher" size={22} />
          <Field value={query} onChangeText={setQuery} placeholder={w.search} style={styles.searchField} testID={`ent-search-${kind}`} />
        </View>
        <Pressable
          onPress={() => setShowFilters(!showFilters)}
          accessibilityRole="button"
          accessibilityLabel="Filtrer et ranger"
          accessibilityState={{ expanded: showFilters }}
          {...({ title: 'Filtrer et ranger' } as object)}
          testID={`ent-filters-${kind}`}
          style={({ hovered }: PressState) => [styles.filterBtn, (showFilters || filtersOn) && { borderColor: colors.accent }, hovered && { backgroundColor: colors.surfaceHover }]}
        >
          <Ionicons name="options-outline" size={22} color={filtersOn ? colors.accent : colors.text} />
          {filtersOn && <View style={styles.dot} />}
        </Pressable>
      </View>
      {showFilters && (
        <View style={styles.filterPanel} testID={`ent-filter-panel-${kind}`}>
          <Pills
            label="Montrer"
            value={filter}
            onChange={setFilter}
            testID={`ent-type-${kind}`}
            options={[
              { value: 'all', label: 'Tous' },
              { value: 'real', label: kind === 'people' ? 'Réelles' : 'Réels' },
              { value: 'imaginary', label: kind === 'people' ? 'Imaginaires' : 'Imaginaires' },
              ...(kind === 'places' ? [{ value: 'vehicle' as const, label: 'Véhicules' }] : []),
            ]}
          />
          <Pills
            label="Ranger"
            value={sort}
            onChange={setSort}
            testID={`ent-sort-${kind}`}
            options={[
              { value: 'count', label: 'Plus rêvés' },
              { value: 'recent', label: 'Récents' },
              { value: 'alpha', label: 'A → Z' },
            ]}
          />
        </View>
      )}
      <Pressable
        onPress={() => props.onSelect('all')}
        accessibilityRole="button"
        accessibilityState={{ selected: sel === 'all' }}
        testID={`ent-all-${kind}`}
        style={({ hovered }: PressState) => [styles.row, styles.allRow, sel === 'all' && styles.rowOn, sel !== 'all' && hovered && { backgroundColor: colors.surfaceHover }]}
      >
        <AppIcon name={kind === 'places' ? 'compte-lieux' : 'compte-personnes'} size={32} />
        <View style={{ flex: 1 }}>
          <Txt weight="semi" size={17}>
            Tout
          </Txt>
          <Txt faint size={13}>
            {w.all} · {usedCount} rêvé{usedCount > 1 ? 's' : ''} sur la période
          </Txt>
        </View>
        {props.phone && <AppIcon name="voir-plus" size={18} />}
      </Pressable>
      {!rows.length ? (
        <Txt faint italic size={15} style={{ padding: 8 }}>
          {w.none}
        </Txt>
      ) : !shown.length ? (
        <Txt faint italic size={15} style={{ padding: 8 }}>
          Rien ne correspond.
        </Txt>
      ) : (
        shown.map((r) => <ListRow key={r.id} r={r} kind={kind} max={maxN} on={sel === r.id} phone={props.phone} onPress={() => props.onSelect(r.id)} />)
      )}
    </View>
  );

  const paneW = props.phone ? props.width : props.width - 330 - 18;
  const page =
    sel === 'all' ? (
      <Overview {...props} rows={rows} paneW={paneW} />
    ) : selRow ? (
      <Fiche {...props} key={selRow.id} row={selRow} rows={rows} placeEnts={placeEnts} peopleEnts={peopleEnts} paneW={paneW} />
    ) : (
      <Empty>{kind === 'places' ? 'Ce lieu n’existe plus.' : 'Cette personne n’existe plus.'}</Empty>
    );

  if (props.phone) {
    if (!sel)
      return (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 60 + props.bottomInset }} testID={`ent-list-${kind}`}>
          {list}
        </ScrollView>
      );
    return (
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 14, paddingBottom: 60 + props.bottomInset }} testID={`ent-page-${kind}`}>
        <Pressable onPress={() => props.onSelect(null)} accessibilityRole="button" testID={`ent-back-${kind}`} style={styles.back}>
          <AppIcon name="retour" size={22} />
          <Txt muted size={16}>
            {w.back}
          </Txt>
        </Pressable>
        {page}
      </ScrollView>
    );
  }
  return (
    <View style={{ flex: 1, flexDirection: 'row', gap: 18, minHeight: 0 }}>
      <View style={styles.listCol}>
        <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 40 + props.bottomInset }} testID={`ent-list-${kind}`}>
          {list}
        </ScrollView>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 18, paddingBottom: 60 + props.bottomInset }} testID={`ent-page-${kind}`}>
        {page}
      </ScrollView>
    </View>
  );
}

function ListRow(props: { r: EntityRow; kind: EntityKind; max: number; on: boolean; phone: boolean; onPress: () => void }) {
  const { r } = props;
  const short = props.kind === 'people' ? (r.type === 'real' ? 'Réelle' : 'Imaginaire') : r.type === 'real' ? 'Réel' : r.type === 'vehicle' ? 'Véhicule' : 'Imaginaire';
  const sub = r.last ? `${short} · dernier rêve : ${shortDate(r.last)}` : `${short} · pas encore rêvé`;
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: props.on }}
      accessibilityLabel={`${r.name}, ${plural(r.n, 'rêve', 'rêves')}`}
      testID="ent-row"
      style={({ hovered }: PressState) => [styles.row, props.on && styles.rowOn, !props.on && hovered && { backgroundColor: colors.surfaceHover }, r.n === 0 && { opacity: 0.6 }]}
    >
      <EntityMark e={r} kind={props.kind} size={32} />
      <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
        <Txt size={16} numberOfLines={1}>
          {r.name}
        </Txt>
        <View style={styles.miniTrack}>
          <View style={{ width: `${(r.n / props.max) * 100}%`, height: '100%', borderRadius: 2, backgroundColor: TYPE_COLORS[r.type] }} />
        </View>
        <Txt faint size={12} numberOfLines={1}>
          {sub}
        </Txt>
      </View>
      <Text style={styles.count}>{r.n}</Text>
      {props.phone && <AppIcon name="voir-plus" size={18} />}
    </Pressable>
  );
}

// =============================================================================================
// Vue « Tout »
// =============================================================================================

type PageProps = EntityTabProps & { rows: EntityRow[]; paneW: number };

function Overview(props: PageProps) {
  const { kind, rows, cur } = props;
  const w = WORDS[kind];
  const o = overview(rows, kind, cur, props.range);
  const twoCols = props.paneW >= 760;
  const colW = twoCols ? (props.paneW - 18) / 2 : props.paneW;
  if (!rows.length)
    return (
      <Card>
        <Empty>{w.none}</Empty>
      </Card>
    );
  const types: EntityType[] = kind === 'places' ? ['real', 'imaginary', 'vehicle'] : ['real', 'imaginary'];
  const typeName = (t: EntityType, n: number) =>
    kind === 'people' ? (t === 'real' ? `${n} réelle${n > 1 ? 's' : ''}` : `${n} imaginaire${n > 1 ? 's' : ''}`) : t === 'real' ? `${n} réel${n > 1 ? 's' : ''}` : t === 'vehicle' ? `${n} véhicule${n > 1 ? 's' : ''}` : `${n} imaginaire${n > 1 ? 's' : ''}`;
  return (
    <>
      <View style={styles.kpis} testID={`ent-kpis-${kind}`}>
        <Tile label={kind === 'places' ? 'LIEUX RÊVÉS' : 'PERSONNES RÊVÉES'} phone={props.phone}>
          <Text style={styles.big}>{o.used}</Text>
          <View style={styles.split}>
            {types.map((t) => (
              <View key={t} style={{ flex: o.byType[t], backgroundColor: TYPE_COLORS[t] }} />
            ))}
          </View>
          <Txt muted size={14}>
            {types.map((t) => typeName(t, o.byType[t])).join(' · ')}
          </Txt>
        </Tile>
        <Tile label="NOUVEAUX" phone={props.phone}>
          <Text style={styles.big}>{o.discovered}</Text>
          <Txt muted size={14}>
            rêvés pour la première fois
          </Txt>
        </Tile>
        <Tile label="QUI REVIENNENT" phone={props.phone}>
          <Text style={styles.big}>{o.recurring}</Text>
          <Txt muted size={14}>
            dans au moins 2 rêves
          </Txt>
        </Tile>
        <Tile label={kind === 'places' ? 'RÊVES AVEC UN LIEU' : 'RÊVES AVEC QUELQU’UN'} phone={props.phone}>
          <Text style={styles.big}>{o.dreams ? Math.round((o.withAny / o.dreams) * 100) : 0} %</Text>
          <Txt muted size={14}>
            {o.withAny ? `${fmt1(o.perDream)} ${o.perDream >= 2 ? w.many : w.one} par rêve en moyenne` : `sur ${plural(o.dreams, 'rêve', 'rêves')}`}
          </Txt>
        </Tile>
      </View>
      <Discoveries {...props} />
      <MeanModule {...props} />
      <Mosaic cols={twoCols ? 2 : 1} colW={colW} gap={18} layoutKey={`${kind}|${props.range.start}|${props.range.end}|${Math.round(props.paneW)}`} testID={`ent-overview-${kind}`}>
        <CrowdModule {...props} />
        <PairsModule {...props} />
      </Mosaic>
    </>
  );
}

function Tile(props: { label: string; phone: boolean; children: ReactNode }) {
  return (
    <View style={[styles.kpi, { minWidth: props.phone ? 150 : 170 }]}>
      <SmallCaps>{props.label}</SmallCaps>
      {props.children}
    </View>
  );
}

function Discoveries(props: PageProps) {
  const b = discoveries(props.rows, props.kind, props.cur, props.range, props.today);
  const max = Math.max(1, ...b.map((x) => x.fresh + x.back));
  const H = 120;
  const total = b.reduce((a, x) => a + x.fresh, 0);
  const best = [...b].sort((x, y) => y.fresh - x.fresh)[0];
  return (
    <Card testID="ent-mod-discoveries">
      <ModuleHead title="Nouveaux et retours" form="ton monde qui grandit" />
      {!props.cur.length ? (
        <Empty />
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: H + 40 }}>
            {b.map((x, i) => (
              <Pressable
                key={i}
                disabled={!x.dreamIds.length}
                onPress={() => props.open(`${x.label} : ${plural(x.fresh, 'nouveau', 'nouveaux')}, ${plural(x.back, 'retour', 'retours')}`, x.dreamIds)}
                style={({ hovered }: PressState) => [{ flex: 1, alignItems: 'center', gap: 3, borderRadius: 8, paddingTop: 4 }, hovered && x.dreamIds.length > 0 && { backgroundColor: colors.surfaceHover }]}
              >
                <Txt weight="semi" size={13}>
                  {x.fresh + x.back || ''}
                </Txt>
                <View style={{ width: '70%', height: ((x.fresh + x.back) / max) * H, borderTopLeftRadius: 5, borderTopRightRadius: 5, overflow: 'hidden', opacity: x.future ? 0.3 : 1 }}>
                  <View style={{ flex: x.back, backgroundColor: '#6f5fa8' }} />
                  <View style={{ flex: x.fresh, backgroundColor: colors.accent }} />
                </View>
                <Txt faint size={12} numberOfLines={1}>
                  {x.label}
                </Txt>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
            <LegendDot color={colors.accent} label="rêvés pour la première fois" />
            <LegendDot color="#6f5fa8" label="déjà rêvés avant, revenus" />
          </View>
          <Phrase>{total ? `${props.kind === 'places' ? plural(total, 'nouveau lieu', 'nouveaux lieux') : plural(total, 'nouvelle personne', 'nouvelles personnes')} sur la période${best && best.fresh > 1 && b.length > 1 ? `, surtout en ${best.label}` : ''}.`.replace(/\.\.$/, '.') : ''}</Phrase>
        </>
      )}
    </Card>
  );
}

function LegendDot(props: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: props.color }} />
      <Txt muted size={14}>
        {props.label}
      </Txt>
    </View>
  );
}

const SCALE_HEADS: Record<EntityScale, { image?: string; label: string }[]> = {
  humeur: MOOD_LEVEL_IMAGES.map((image) => ({ image, label: '' })),
  lucidite: [0, 1, 2, 3, 4, 5].map((l) => ({ image: `lucidite-b-${l}`, label: '' })),
  clarte: CLARITY_LEVELS.map((c) => ({ image: c.image, label: c.label })),
};
function scaleColor(s: EntityScale, v: number): string {
  if (s === 'lucidite') return LUCIDITY_COLORS[Math.round(v)] ?? LUCIDITY_COLORS[0];
  if (s === 'clarte') return ['#4a4470', '#6a5f99', '#8f7fae', '#b8a7d8', '#e0d4f5'][Math.round(v) - 1] ?? '#8f7fae';
  return MOOD_COLORS[Math.round(v)] ?? MOOD_COLORS[2];
}
function scaleLabel(s: EntityScale, v: number): string {
  const l = Math.round(v);
  if (s === 'lucidite') return LUCIDITY_SHORT[l] ?? fmt1(v);
  if (s === 'clarte') return CLARITY_LEVELS.find((c) => c.value === l)?.label ?? fmt1(v);
  return MOOD_GRID[l]?.label ?? fmt1(v);
}
const SCALE_WORD: Record<EntityScale, string> = { humeur: 'humeur', lucidite: 'lucidité', clarte: 'clarté' };

function MeanModule(props: PageProps) {
  const [scale, setScale] = useState<EntityScale>('humeur');
  const rows = meanByEntity(props.rows, props.kind, props.cur, scale);
  const [lo, hi] = ENTITY_SCALE_RANGE[scale];
  const w = WORDS[props.kind];
  const top = [...rows].sort((a, b) => b.avg - a.avg)[0];
  const low = [...rows].sort((a, b) => a.avg - b.avg)[0];
  const phrase =
    rows.length >= 2 && top.avg - low.avg >= 0.8
      ? scale === 'humeur'
        ? `Tes rêves les plus heureux : avec ${top.cat.label} ; les plus sombres : avec ${low.cat.label}.`
        : `Ta ${SCALE_WORD[scale]} est la plus haute avec ${top.cat.label}, la plus basse avec ${low.cat.label}.`
      : '';
  return (
    <Card testID="ent-mod-mean">
      <ModuleHead
        title={scale === 'humeur' ? w.meanTitle : `${SCALE_WORD[scale][0].toUpperCase()}${SCALE_WORD[scale].slice(1)} selon ${props.kind === 'places' ? 'le lieu' : 'la personne'}`}
        right={
          <Pills
            value={scale}
            onChange={setScale}
            testID="ent-mean-scale"
            options={[
              { value: 'humeur', label: 'humeur' },
              { value: 'lucidite', label: 'lucidité' },
              { value: 'clarte', label: 'clarté' },
            ]}
          />
        }
      />
      {!rows.length ? (
        <Empty>Il faut au moins 2 rêves notés avec un même {w.one} pour voir une moyenne.</Empty>
      ) : (
        <MeanView rows={rows} min={lo} max={hi} heads={SCALE_HEADS[scale]} color={(v) => scaleColor(scale, v)} label={(v) => scaleLabel(scale, v)} onRow={(r) => props.onSelect(r.cat.key)} testID="ent-mean" />
      )}
      <Phrase>{phrase}</Phrase>
      {rows.length > 0 && <Hint>Touche une ligne pour ouvrir sa fiche.</Hint>}
    </Card>
  );
}

function CrowdModule(props: PageProps) {
  const known = new Set(props.rows.map((r) => r.id));
  const b = crowd(props.kind, props.cur, known);
  const max = Math.max(1, ...b.map((x) => x.n));
  const w = WORDS[props.kind];
  const alone = b[0];
  const many = b.slice(2).filter((x) => x.mood !== null);
  const manyMood = many.length ? many.reduce((a, x) => a + x.mood! * x.n, 0) / many.reduce((a, x) => a + x.n, 0) : null;
  const phrase =
    alone.mood !== null && manyMood !== null && Math.abs(alone.mood - manyMood) >= 0.6
      ? props.kind === 'people'
        ? manyMood > alone.mood
          ? 'Tes rêves sont plus heureux quand il y a du monde.'
          : 'Tes rêves sont plus heureux quand tu y es seul·e.'
        : manyMood > alone.mood
          ? 'Tes rêves qui voyagent entre plusieurs lieux sont plus heureux.'
          : 'Tes rêves sans lieu précis sont plus heureux.'
      : '';
  return (
    <Card testID="ent-mod-crowd">
      <ModuleHead title={w.crowdTitle} form={`${w.many} par rêve · visage = humeur moyenne`} />
      {!props.cur.length ? (
        <Empty />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          {b.map((x) => (
            <Pressable
              key={x.label}
              disabled={!x.n}
              onPress={() => props.open(`Rêves avec ${x.label === 'aucun' ? `aucun ${w.one}` : `${x.label} ${x.label === '1' ? w.one : w.many}`}`, x.ids)}
              style={({ hovered }: PressState) => [{ flex: 1, alignItems: 'center', gap: 4, borderRadius: 10, paddingVertical: 4 }, hovered && x.n > 0 && { backgroundColor: colors.surfaceHover }]}
            >
              <Txt weight="semi" size={14}>
                {x.n || ''}
              </Txt>
              <View style={{ width: '65%', height: Math.max(x.n ? 3 : 0, (x.n / max) * 100), borderTopLeftRadius: 6, borderTopRightRadius: 6, backgroundColor: x.mood !== null ? MOOD_COLORS[Math.round(x.mood)] : colors.border }} />
              {x.mood !== null ? <AppIcon name={MOOD_LEVEL_IMAGES[Math.round(x.mood)] as AppIconName} size={28} /> : <View style={{ height: 28 }} />}
              <Txt faint size={13}>
                {x.label}
              </Txt>
            </Pressable>
          ))}
        </View>
      )}
      <Phrase>{phrase}</Phrase>
    </Card>
  );
}

function PairsModule(props: PageProps) {
  const list = pairs(props.rows, props.kind, props.cur);
  const w = WORDS[props.kind];
  const max = Math.max(1, ...list.map((p) => p.n));
  return (
    <Card testID="ent-mod-pairs">
      <ModuleHead title={w.pairsTitle} form="dans les mêmes rêves, au moins 2 fois" />
      {!list.length ? (
        <Empty>Aucun duo qui revient sur cette période.</Empty>
      ) : (
        list.map((p) => (
          <Pressable key={p.a.id + p.b.id} onPress={() => props.open(`${p.a.name} et ${p.b.name}`, p.ids)} style={({ hovered }: PressState) => [styles.pair, hovered && { backgroundColor: colors.surfaceHover }]}>
            <EntityMark e={p.a} kind={props.kind} size={26} />
            <Txt size={15} numberOfLines={1} style={{ flexShrink: 1 }}>
              {p.a.name}
            </Txt>
            <Txt faint>+</Txt>
            <EntityMark e={p.b} kind={props.kind} size={26} />
            <Txt size={15} numberOfLines={1} style={{ flexShrink: 1 }}>
              {p.b.name}
            </Txt>
            <View style={{ flex: 1, minWidth: 30, height: 6, borderRadius: 3, backgroundColor: colors.surfaceHover, marginHorizontal: 6 }}>
              <View style={{ width: `${(p.n / max) * 100}%`, height: '100%', borderRadius: 3, backgroundColor: colors.accent }} />
            </View>
            <Txt weight="semi" size={15}>
              {p.n}
            </Txt>
          </Pressable>
        ))
      )}
    </Card>
  );
}

// =============================================================================================
// Fiche d'un lieu / d'une personne
// =============================================================================================

function Fiche(props: PageProps & { row: EntityRow; placeEnts: Entity[]; peopleEnts: Entity[] }) {
  const { kind, row } = props;
  const w = WORDS[kind];
  const det = entityDetail(row.id, kind, props.all, props.cur, props.rows, props.placeEnts, props.peopleEnts);
  const place = kind === 'places' ? props.places.find((p) => p.id === row.id) : undefined;
  const twoCols = props.paneW >= 760;
  const colW = twoCols ? (props.paneW - 18) / 2 : props.paneW;
  const fem = kind === 'people';
  const facts: string[] = [];
  facts.push(row.total ? `${plural(row.total, 'rêve', 'rêves')} en tout` : 'Pas encore rêvé');
  if (det.first) facts.push(`premier rêve le ${longDate(det.first)}`);
  if (det.last && det.last !== det.first) facts.push(`dernier le ${longDate(det.last)}`);
  const extra: string[] = [];
  if (place?.address) extra.push(place.address);
  if (place && place.kind === 'place') extra.push(`taille : ${placeSizeLabel(place.size).toLowerCase()}`);
  const canMap = !!place && !!props.onShowOnMap && (place.kind === 'vehicle' ? !!place.route : place.lat !== undefined);

  const modules = [
    <TimelineModule key="t" {...props} dreams={det.dreams} />,
    <CompareModule key="c" name={row.name} compare={det.compare} n={det.dreams.length} />,
    <MoodsModule key="m" moods={det.moods} name={row.name} open={props.open} />,
    <EmotionsModule key="e" emotions={det.emotions} name={row.name} open={props.open} />,
    <CompanionsModule key="o" title={w.other} kind={kind === 'places' ? 'people' : 'places'} list={det.otherKind} onPick={(id) => props.onOther(kind === 'places' ? 'people' : 'places', id)} open={props.open} empty={kind === 'places' ? 'Personne n’y a été croisé sur cette période.' : 'Aucun lieu noté avec elle sur cette période.'} />,
    <CompanionsModule key="s" title={w.same} kind={kind} list={det.sameKind} onPick={(id) => props.onSelect(id)} open={props.open} empty={kind === 'places' ? 'Aucun autre lieu dans ses rêves sur cette période.' : 'Personne d’autre dans ses rêves sur cette période.'} />,
    ...(det.colors.length ? [<ColorsModule key="k" colors={det.colors} open={props.open} />] : []),
    ...(det.tags.length ? [<TagsModule key="g" tags={det.tags} open={props.open} />] : []),
  ];

  return (
    <>
      <Card accent testID={`ent-fiche-${kind}`}>
        <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <EntityMark e={row} kind={kind} size={64} />
          <View style={{ flex: 1, minWidth: 200, gap: 2 }}>
            <Title size={30} testID="ent-fiche-name">
              {row.name}
            </Title>
            <Txt style={{ color: TYPE_COLORS[row.type] }} size={16}>
              {typeLabel(kind, row.type)}
            </Txt>
            {extra.length > 0 && (
              <Txt faint size={14}>
                {extra.join(' · ')}
              </Txt>
            )}
          </View>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {canMap && <Button small label="Voir sur la carte" image="voir-carte" onPress={() => props.onShowOnMap!(row.id)} testID="ent-show-map" />}
            {det.dreams.length > 0 && <Button small label={`Ses rêves (${det.dreams.length})`} image="lune-crepuscule" onPress={() => props.open(row.name, det.dreams.map((d) => d.id))} testID="ent-dreams" />}
          </View>
        </View>
        <Txt muted size={16}>
          {facts.join(' · ')}
        </Txt>
        <View style={styles.kpis}>
          <Tile label="SUR LA PÉRIODE" phone={props.phone}>
            <Text style={styles.big}>{det.dreams.length}</Text>
            <Txt muted size={14}>
              {det.dreams.length > 1 ? 'rêves' : 'rêve'} · {Math.round(det.share * 100)} % de tes rêves
            </Txt>
          </Tile>
          <Tile label="CLASSEMENT" phone={props.phone}>
            <Text style={styles.big}>{det.rank ? `n° ${det.rank}` : '—'}</Text>
            <Txt muted size={14}>
              {det.rank ? `${fem ? 'des personnes' : 'des lieux'} les plus rêvé${fem ? 'e' : ''}s` : 'pas rêvé sur la période'}
            </Txt>
          </Tile>
          <Tile label="REVIENT" phone={props.phone}>
            <Text style={styles.big}>{det.gap !== null ? (det.gap < 1.5 ? 'chaque jour' : `${Math.round(det.gap)} j`) : '—'}</Text>
            <Txt muted size={14}>
              {det.gap !== null ? 'en moyenne entre deux rêves' : 'il faut au moins 2 jours de rêves'}
            </Txt>
          </Tile>
        </View>
      </Card>
      {!det.dreams.length ? (
        <Card>
          <Empty>{fem ? 'Elle' : 'Il'} n’apparaît dans aucun rêve sur cette période. Choisis « Tout » en haut pour voir toute son histoire.</Empty>
        </Card>
      ) : (
        <Mosaic cols={twoCols ? 2 : 1} colW={colW} gap={18} layoutKey={`${row.id}|${props.range.start}|${props.range.end}|${Math.round(props.paneW)}|${modules.length}`} testID="ent-fiche-mosaic">
          {modules}
        </Mosaic>
      )}
      {det.dreams.length > 0 && (
        <Card testID="ent-fiche-dreams">
          <ModuleHead title="Ses rêves" form="du plus récent au plus ancien" />
          {[...det.dreams]
            .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
            .slice(0, 30)
            .map((d) => (
              <DreamRow key={d.id} d={d} onPress={() => props.onOpenDream(d.id)} />
            ))}
          {det.dreams.length > 30 && <Hint>… et {det.dreams.length - 30} autres : touche « Ses rêves » en haut pour tous les voir.</Hint>}
        </Card>
      )}
    </>
  );
}

function TimelineModule(props: PageProps & { dreams: SDream[]; row: EntityRow }) {
  const b = timeline(props.dreams, props.range, props.today);
  const max = Math.max(1, ...b.map((x) => x.n));
  const H = 100;
  return (
    <Card testID="ent-mod-timeline">
      <ModuleHead title="Au fil du temps" form="couleur = humeur moyenne" />
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 5, height: H + 40 }}>
        {b.map((x, i) => (
          <Pressable
            key={i}
            disabled={!x.n}
            onPress={() => props.open(`${props.row.name} · ${x.label}`, x.ids)}
            style={({ hovered }: PressState) => [{ flex: 1, alignItems: 'center', gap: 3, borderRadius: 8, paddingTop: 4 }, hovered && x.n > 0 && { backgroundColor: colors.surfaceHover }]}
          >
            <Txt weight="semi" size={13}>
              {x.n || ''}
            </Txt>
            <View style={{ width: '70%', height: Math.max(x.n ? 4 : 1, (x.n / max) * H), borderTopLeftRadius: 5, borderTopRightRadius: 5, backgroundColor: x.n ? (x.mood !== null ? MOOD_COLORS[Math.round(x.mood)] : '#8f7fae') : colors.border, opacity: x.future ? 0.3 : 1 }} />
            <Txt faint size={12} numberOfLines={1}>
              {x.label}
            </Txt>
          </Pressable>
        ))}
      </View>
    </Card>
  );
}

function CompareModule(props: { name: string; compare: ReturnType<typeof entityDetail>['compare']; n: number }) {
  const rows = props.compare.filter((c) => c.here !== null);
  const mood = props.compare.find((c) => c.scale === 'humeur');
  const diff = mood && mood.here !== null && mood.others !== null && mood.n >= 2 ? mood.here - mood.others : 0;
  const phrase = diff >= 0.6 ? `Tes rêves avec ${props.name} sont plus heureux que les autres.` : diff <= -0.6 ? `Tes rêves avec ${props.name} sont plus sombres que les autres.` : '';
  return (
    <Card testID="ent-mod-compare">
      <ModuleHead title="Ses rêves et les autres" form="moyennes sur la période" />
      {!rows.length ? (
        <Empty>Ni humeur, ni lucidité, ni clarté notées dans ses rêves.</Empty>
      ) : (
        rows.map((c) => {
          const [lo, hi] = ENTITY_SCALE_RANGE[c.scale];
          const pos = (v: number) => `${((v - lo) / (hi - lo)) * 100}%` as const;
          return (
            <View key={c.scale} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Txt weight="semi" size={15} style={{ width: 80 }}>
                  {SCALE_WORD[c.scale][0].toUpperCase() + SCALE_WORD[c.scale].slice(1)}
                </Txt>
                <AppIcon name={(SCALE_HEADS[c.scale][Math.round(c.here!) - lo]?.image ?? 'lune-contour') as AppIconName} size={26} />
                <Txt size={15}>{scaleLabel(c.scale, c.here!)}</Txt>
                <Txt faint size={13}>
                  ({fmt1(c.here!)}
                  {c.others !== null ? ` · les autres ${fmt1(c.others)}` : ''})
                </Txt>
              </View>
              <View style={{ height: 22, marginLeft: 88, marginRight: 10, justifyContent: 'center' }}>
                <View style={{ height: 2, backgroundColor: colors.border }} />
                {c.others !== null && <View style={{ position: 'absolute', left: pos(c.others), marginLeft: -7, width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: colors.faint }} />}
                <View style={{ position: 'absolute', left: pos(c.here!), marginLeft: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: scaleColor(c.scale, c.here!), borderWidth: 2, borderColor: colors.text }} />
              </View>
            </View>
          );
        })
      )}
      {rows.length > 0 && (
        <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: colors.muted, borderWidth: 2, borderColor: colors.text }} />
            <Txt muted size={14}>
              avec {props.name}
            </Txt>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: colors.faint }} />
            <Txt muted size={14}>
              tes autres rêves
            </Txt>
          </View>
        </View>
      )}
      <Phrase>{phrase}</Phrase>
    </Card>
  );
}

function MoodsModule(props: { moods: { level: number; n: number; ids: string[] }[]; name: string; open: (t: string, ids: string[]) => void }) {
  const list = props.moods;
  const max = Math.max(1, ...list.map((m) => m.n));
  const noted = list.some((m) => m.n > 0);
  return (
    <Card testID="ent-mod-moods">
      <ModuleHead title="Humeur de ses rêves" />
      {!noted ? (
        <Empty>Aucune humeur notée dans ses rêves.</Empty>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
          {list.map((m) => (
            <Pressable
              key={m.level}
              disabled={!m.n}
              onPress={() => props.open(`${props.name} · ${MOOD_GRID[m.level].label}`, m.ids)}
              style={({ hovered }: PressState) => [{ flex: 1, alignItems: 'center', gap: 4, borderRadius: 10, paddingVertical: 4 }, hovered && m.n > 0 && { backgroundColor: colors.surfaceHover }]}
            >
              <Txt weight="semi" size={14}>
                {m.n || ''}
              </Txt>
              <View style={{ width: '60%', height: Math.max(m.n ? 3 : 0, (m.n / max) * 80), borderTopLeftRadius: 6, borderTopRightRadius: 6, backgroundColor: MOOD_COLORS[m.level] }} />
              <AppIcon name={MOOD_LEVEL_IMAGES[m.level] as AppIconName} size={30} dim={!m.n} />
            </Pressable>
          ))}
        </View>
      )}
    </Card>
  );
}

function EmotionsModule(props: { emotions: { label: string; n: number; lift: number; ids: string[] }[]; name: string; open: (t: string, ids: string[]) => void }) {
  const list = props.emotions;
  const max = Math.max(1, ...list.map((e) => e.n));
  const strong = list.filter((e) => e.n >= 2 && e.lift >= 1.5).sort((a, b) => b.lift - a.lift)[0];
  return (
    <Card testID="ent-mod-emotions">
      <ModuleHead title="Émotions" form="▲ = plus souvent que d’habitude" />
      {!list.length ? (
        <Empty>Aucune émotion notée dans ses rêves.</Empty>
      ) : (
        list.map((e) => (
          <Pressable key={e.label} onPress={() => props.open(`${props.name} · ${e.label}`, e.ids)} style={({ hovered }: PressState) => [styles.hrow, hovered && { backgroundColor: colors.surfaceHover }]}>
            <Txt size={15} numberOfLines={1} style={{ width: 130 }}>
              {e.label}
            </Txt>
            <View style={styles.track}>
              <View style={{ width: `${(e.n / max) * 100}%`, height: '100%', borderRadius: 6, backgroundColor: e.lift >= 1.5 ? colors.accent : e.lift <= 0.67 ? '#6f5fa8' : '#8f7fae' }} />
            </View>
            <Txt weight="semi" size={15} style={{ minWidth: 22, textAlign: 'right' }}>
              {e.n}
            </Txt>
            <Txt size={13} style={{ width: 16, color: e.lift >= 1.5 ? '#7fc7a8' : e.lift <= 0.67 ? '#e39aa8' : 'transparent' }}>
              {e.lift >= 1.5 ? '▲' : e.lift <= 0.67 ? '▼' : '·'}
            </Txt>
          </Pressable>
        ))
      )}
      <Phrase>{strong ? `${strong.label} revient ${fmt1(strong.lift)} fois plus souvent avec ${props.name} que dans tes autres rêves.` : ''}</Phrase>
    </Card>
  );
}

function CompanionsModule(props: { title: string; kind: EntityKind; list: ReturnType<typeof entityDetail>['sameKind']; onPick: (id: string) => void; open: (t: string, ids: string[]) => void; empty: string }) {
  const max = Math.max(1, ...props.list.map((c) => c.n));
  return (
    <Card testID="ent-mod-companions">
      <ModuleHead title={props.title} form="touche pour ouvrir sa fiche" />
      {!props.list.length ? (
        <Empty>{props.empty}</Empty>
      ) : (
        props.list.map((c) => (
          <Pressable key={c.id} onPress={() => props.onPick(c.id)} accessibilityRole="button" testID="ent-companion" style={({ hovered }: PressState) => [styles.hrow, hovered && { backgroundColor: colors.surfaceHover }]}>
            <EntityMark e={c} kind={props.kind} size={26} />
            <Txt size={15} numberOfLines={1} style={{ width: 130 }}>
              {c.name}
            </Txt>
            <View style={styles.track}>
              <View style={{ width: `${(c.n / max) * 100}%`, height: '100%', borderRadius: 6, backgroundColor: TYPE_COLORS[c.type] }} />
            </View>
            <Txt weight="semi" size={15} style={{ minWidth: 22, textAlign: 'right' }}>
              {c.n}
            </Txt>
          </Pressable>
        ))
      )}
    </Card>
  );
}

function ColorsModule(props: { colors: { hex: string; name: string; n: number; ids: string[] }[]; open: (t: string, ids: string[]) => void }) {
  const max = Math.max(1, ...props.colors.map((c) => c.n));
  return (
    <Card testID="ent-mod-colors">
      <ModuleHead title="Couleurs de ses rêves" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 6 }}>
        {props.colors.slice(0, 8).map((c, i) => (
          <Pressable key={c.hex} onPress={() => props.open(c.name, c.ids)} style={({ hovered }: PressState) => [{ alignItems: 'center', gap: 2, padding: 4, borderRadius: 12 }, hovered && { backgroundColor: colors.surfaceHover }]}>
            <WatercolorDot color={c.hex} size={Math.round(34 + 46 * Math.sqrt(c.n / max))} seed={i + 3} />
            <Txt muted size={14}>
              {c.name} · {c.n}
            </Txt>
          </Pressable>
        ))}
      </View>
    </Card>
  );
}

function TagsModule(props: { tags: { label: string; n: number; ids: string[] }[]; open: (t: string, ids: string[]) => void }) {
  const max = Math.max(1, ...props.tags.map((t) => t.n));
  return (
    <Card testID="ent-mod-tags">
      <ModuleHead title="Étiquettes, genres, ambiances" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        {props.tags.map((t) => (
          <Pressable key={t.label} onPress={() => props.open(t.label, t.ids)} style={({ hovered }: PressState) => [styles.tag, hovered && { backgroundColor: colors.surfaceHover }]}>
            <Text style={{ color: colors.text, fontFamily: fonts.body, fontSize: 14 + Math.round((t.n / max) * 6) }}>{t.label}</Text>
            <Txt faint size={13}>
              {t.n}
            </Txt>
          </Pressable>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  listCol: { width: 330, flexShrink: 0, borderRadius: 18, borderWidth: 1, borderColor: colors.borderSoft, backgroundColor: colors.paper, overflow: 'hidden' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  searchField: { flex: 1, borderWidth: 0, backgroundColor: 'transparent', minWidth: 0 },
  filterBtn: { width: 46, height: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 7, right: 7, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  filterPanel: { gap: 8, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.borderSoft, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: 'transparent' },
  allRow: { borderColor: colors.borderSoft, backgroundColor: colors.surface },
  rowOn: { backgroundColor: colors.surfaceActive, borderColor: colors.accent },
  miniTrack: { height: 4, borderRadius: 2, backgroundColor: colors.surfaceHover, overflow: 'hidden' },
  count: { color: colors.text, fontFamily: fonts.display, fontSize: 22, minWidth: 26, textAlign: 'right' },
  back: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, alignSelf: 'flex-start' },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  kpi: { flex: 1, padding: 14, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft, gap: 6 },
  big: { color: colors.text, fontFamily: fonts.display, fontSize: 34 },
  split: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.surfaceHover },
  pair: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 6, borderRadius: 10 },
  hrow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, paddingHorizontal: 4, borderRadius: 8 },
  track: { flex: 1, height: 12, borderRadius: 6, backgroundColor: colors.surfaceHover, overflow: 'hidden' },
  tag: { flexDirection: 'row', alignItems: 'baseline', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
});
