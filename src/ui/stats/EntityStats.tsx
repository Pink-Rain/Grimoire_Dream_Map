/**
 * Onglets « Lieux » et « Personnes » des statistiques (ils marchent pareil, demande de la personne) :
 * - à gauche, la liste de tous les lieux / toutes les personnes, du plus rêvé au moins rêvé (à égalité : le dernier
 *   rêvé au-dessus), avec une barre de recherche et un bouton de filtres (réels / imaginaires, récents, A → Z) ;
 * - en haut de la liste, « Tout » = les statistiques de tous les lieux / toutes les personnes ;
 * - toucher un lieu / une personne ouvre sa fiche entière à droite (au téléphone : en plein écran, avec un retour).
 * Les pages viennent de StatsScreen (`renderPage`) : « Tout » (PlaceModules.tsx, PersonModules.tsx), la fiche d'une
 * personne (PersonSheetModules.tsx), la page d'un lieu (src/ui/place/PlacePanel.tsx, qui défile toute seule : `ownScroll`).
 * Calculs de la liste : src/stats/entityStats.ts.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Person, Place } from '../../data/types';
import type { SDream } from '../../stats/dreamStats';
import {
  entityRows,
  filterRows,
  personEntities,
  placeEntities,
  sortRows,
  type Entity,
  type EntityFilter,
  type EntityKind,
  type EntityRow,
  type EntitySort,
  type EntityType,
} from '../../stats/entityStats';
import { AppIcon } from '../AppIcon';
import { Field, Title, Txt, type PressState } from '../components';
import { SvgXml } from 'react-native-svg';
import { personIconXml } from '../../map/icons';
import { PlaceIcon } from '../IconPicker';
import { colors, fonts } from '../theme';
import { Card, Pills, plural } from './kit';
import { KIND_COLORS } from './charts';

const PLACE_TINT: Record<EntityType, string> = { real: KIND_COLORS.real, imaginary: KIND_COLORS.imag, vehicle: KIND_COLORS.veh };
const TYPE_COLORS: Record<EntityType, string> = { real: '#3f8fa8', imaginary: '#b9a6f0', vehicle: '#e8c48f' };

const WORDS = {
  places: {
    all: 'Tous les lieux',
    search: 'Chercher un lieu…',
    none: 'Aucun lieu pour l’instant : ajoute-en dans un rêve, ils apparaîtront ici.',
    back: 'Tous les lieux',
  },
  people: {
    all: 'Toutes les personnes',
    search: 'Chercher une personne…',
    none: 'Aucune personne pour l’instant : ajoute-en dans un rêve, elles apparaîtront ici.',
    back: 'Toutes les personnes',
  },
};

/** « 3 nov. » cette année, « 3 nov. 2025 » sinon. */
const shortDate = (d: string) =>
  new Date(Date.parse(d + 'T12:00:00')).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...(d.slice(0, 4) === String(new Date().getFullYear()) ? {} : { year: 'numeric' }) });

/** Le dessin d'un lieu ; pour une personne, son dessin (s'il est choisi) ou son initiale, dans un rond (couleur = réelle / imaginaire). */
export function EntityMark(props: { e: Pick<Entity, 'name' | 'type' | 'icon'>; kind: EntityKind; size: number }) {
  const s = props.size;
  // Lieux : leur dessin, teinté comme dans les statistiques (réel orangé, imaginaire mauve, véhicule vert).
  if (props.kind === 'places') return <PlaceIcon name={props.e.icon} size={s} color={PLACE_TINT[props.e.type]} />;
  const xml = personIconXml(props.e.icon, TYPE_COLORS[props.e.type]);
  if (xml)
    return (
      <View style={{ width: s, height: s, borderRadius: s / 2, borderWidth: 1.5, borderColor: TYPE_COLORS[props.e.type], alignItems: 'center', justifyContent: 'center' }}>
        <SvgXml xml={xml} width={s * 0.66} height={s * 0.66} />
      </View>
    );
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
  places: Place[];
  people: Person[];
  /** null = la liste (téléphone) ; 'all' = Tout ; sinon l'id du lieu / de la personne. */
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** Contenu de « Tout » (`'all'`) ou d'une fiche (id) ; null ou absent : « Bientôt ». `width` = largeur de la page. */
  renderPage?: (sel: string, width: number) => ReactNode | null;
  /** La page choisie défile toute seule (page d'un lieu) : pas de défilement autour, ni de retour au téléphone (elle a le sien). */
  ownScroll?: (sel: string) => boolean;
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
          <AppIcon name="filtres" size={24} />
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
  const custom = props.renderPage && (sel === 'all' || selRow) ? props.renderPage(sel!, paneW) : null;
  const page = custom ? (
    custom
  ) : sel === 'all' ? (
      <Soon title={w.all} />
    ) : selRow ? (
      <Soon title={selRow.name} mark={<EntityMark e={selRow} kind={kind} size={48} />} />
    ) : (
      <Card>
        <Txt faint italic>{kind === 'places' ? 'Ce lieu n’existe plus.' : 'Cette personne n’existe plus.'}</Txt>
      </Card>
    );

  const own = !!custom && !!sel && !!props.ownScroll?.(sel);
  if (props.phone) {
    if (own)
      return (
        <View style={{ flex: 1, minHeight: 0, marginHorizontal: -12, paddingBottom: props.bottomInset }} testID={`ent-page-${kind}`}>
          {page}
        </View>
      );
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
      {own ? (
        <View style={{ flex: 1, minHeight: 0, paddingBottom: 16 + props.bottomInset }} testID={`ent-page-${kind}`}>
          {page}
        </View>
      ) : (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 18, paddingBottom: 60 + props.bottomInset }} testID={`ent-page-${kind}`}>
          {page}
        </ScrollView>
      )}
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
          <View style={{ width: `${(r.n / props.max) * 100}%`, height: '100%', borderRadius: 2, backgroundColor: props.kind === 'places' ? PLACE_TINT[r.type] : TYPE_COLORS[r.type] }} />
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

/** « Tout » ou fiche d'un lieu / d'une personne : contenu à venir (la personne choisit ce qui va dedans). */
function Soon(props: { title: string; mark?: ReactNode }) {
  return (
    <Card testID="ent-soon">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        {props.mark}
        <Title size={28} style={{ flexShrink: 1 }}>
          {props.title}
        </Title>
      </View>
      <View style={{ alignItems: 'center', paddingVertical: 40, gap: 10 }}>
        <AppIcon name="logo-grand" size={80} />
        <Title size={22}>Bientôt</Title>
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
});
