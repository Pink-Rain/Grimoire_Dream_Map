/** Briques communes des modules de statistiques : cadre, titre, choix « croiser avec », phrase résumé, légende. */
import Ionicons from '@expo/vector-icons/Ionicons';
import { createContext, useContext, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import type { Person, Place } from '../../data/types';
import { MOOD_LEVEL_IMAGES, type SDream } from '../../stats/dreamStats';
import type { DateRange, PeriodKind } from '../../stats/periods';
import { AppIcon, type AppIconName } from '../AppIcon';
import { Title, Txt, type PressState } from '../components';
import { colors, fonts } from '../theme';

export interface StatsCtx {
  kind: PeriodKind;
  range: DateRange;
  prev: DateRange | null;
  prevName: string;
  today: string;
  first: string;
  all: SDream[];
  cur: SDream[];
  prevDreams: SDream[];
  places: Place[];
  people: Person[];
  phrases: boolean;
  phone: boolean;
  /** Ouvre la liste des rêves concernés. */
  open: (title: string, ids: string[]) => void;
}

export const Ctx = createContext<StatsCtx | null>(null);
export function useStats(): StatsCtx {
  return useContext(Ctx)!;
}

export const isLong = (k: PeriodKind) => k !== '30';

/**
 * Habillage des modules. Par défaut (Lieux, Personnes) : cadre bordé et pastilles. Dans le « livre » des
 * statistiques (Rêves, Sommeil, Croisées) : fond doux sans bordure, réglages en menus déroulants sur la ligne du
 * titre (`book`). `centered` = module du dos du livre (titre, réglages, phrase centrés ; `bare` = sans fond).
 */
export interface Chrome {
  book: boolean;
  phone: boolean;
  centered?: boolean;
  bare?: boolean;
  /** Sans le petit sous-titre en italique (dos du livre Sommeil). */
  noForm?: boolean;
}
export const ChromeCtx = createContext<Chrome>({ book: false, phone: false });
export const useChrome = () => useContext(ChromeCtx);

/** Marge intérieure (de chaque côté) d'un module dans le livre : largeur des dessins = largeur − 2 × cela. */
export const BOOK_CARD_PAD = 15;

/** Une tuile des chiffres clés sur la couverture du livre : deux par ligne, contenu centré. */
export const COVER_TILE: ViewStyle = {
  flexBasis: '46%',
  flexGrow: 0,
  flexShrink: 1,
  alignItems: 'center',
  paddingVertical: 14,
  paddingHorizontal: 12,
  borderRadius: 16,
  backgroundColor: 'rgba(255,255,255,0.035)',
  gap: 6,
};

/** Cadre d'un module. `w` = largeur du contenu (pour les dessins). */
export function Card(props: { children: ReactNode; accent?: boolean; style?: StyleProp<ViewStyle>; testID?: string }) {
  const c = useChrome();
  if (c.book)
    return (
      <View style={[c.bare ? styles.cardBare : styles.cardSoft, c.centered && { flexGrow: 1 }, props.style]} testID={props.testID}>
        {props.children}
      </View>
    );
  return (
    <View style={[styles.card, props.accent && { borderColor: colors.accent }, props.style]} testID={props.testID}>
      {props.children}
    </View>
  );
}

/**
 * Ligne du titre d'un module. `ctl` = réglages (croiser avec, colorer par…) : sous le titre dans l'ancienne mise
 * en page, sur la ligne du titre dans le livre (menus déroulants ; la ligne ne passe jamais à la ligne, c'est le
 * sous-titre qui passe dessous s'il manque de place).
 */
export function ModuleHead(props: { title: string; form?: string; right?: ReactNode; ctl?: ReactNode; big?: boolean }) {
  const c = useChrome();
  const form = c.noForm ? undefined : props.form;
  const controls = !!props.right || !!props.ctl;
  if (c.book && c.centered)
    return (
      <View style={{ alignItems: 'center', gap: 10 }}>
        <View style={{ alignItems: 'center', gap: 2 }}>
          <Title size={c.phone ? 26 : 30} style={{ textAlign: 'center' }}>
            {props.title}
          </Title>
          {!!form && (
            <Txt faint italic size={14} style={{ textAlign: 'center' }}>
              {form}
            </Txt>
          )}
        </View>
        {controls && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 }}>
            {props.right}
            {props.ctl}
          </View>
        )}
      </View>
    );
  if (c.book)
    return (
      <View style={styles.bookHead}>
        <View style={styles.bookTitle}>
          <Title size={20} style={{ lineHeight: 25 }}>
            {props.title}
          </Title>
          {!!form && (
            <Txt faint italic size={12.5} style={{ lineHeight: 17 }}>
              {form}
            </Txt>
          )}
        </View>
        {controls && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            {props.right}
            {props.ctl}
          </View>
        )}
      </View>
    );
  return (
    <>
      <View style={styles.head}>
        <Title size={props.big ? 26 : 24}>{props.title}</Title>
        {!!form && (
          <Txt faint italic size={14} style={{ flexShrink: 1 }}>
            {form}
          </Txt>
        )}
        <View style={{ flex: 1 }} />
        {props.right}
      </View>
      {props.ctl}
    </>
  );
}

type Opt<T extends string> = { value: T; label: string; disabled?: boolean };

/**
 * Menu déroulant compact du livre des statistiques : « Colorer par  humeur ⌄ ». La liste s'ouvre sous le bouton,
 * par-dessus la page ; les croisements rangés dans un autre module y sont listés à part, grisés.
 */
export function Dropdown<T extends string>(props: { prefix?: string; shown: string; heading: string; value: T; options: Opt<T>[]; onChange: (v: T) => void; testID?: string }) {
  const c = useChrome();
  const win = useWindowDimensions();
  const ref = useRef<ComponentRef<typeof Pressable>>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [menu, setMenu] = useState<{ w: number; h: number } | null>(null);
  const open = () => {
    setMenu(null);
    ref.current?.measureInWindow((x, y, w, h) => setAnchor({ x, y, w, h }));
  };
  const close = () => setAnchor(null);
  const near = props.options.filter((o) => !o.disabled);
  const far = props.options.filter((o) => o.disabled);
  let pos: ViewStyle = { left: 0, top: 0 };
  let maxH = win.height - 24;
  if (anchor) {
    const mw = menu?.w ?? 220;
    const mh = menu?.h ?? 0;
    const left = c.centered ? anchor.x + anchor.w / 2 - mw / 2 : anchor.x + anchor.w - mw;
    const below = win.height - (anchor.y + anchor.h) - 14;
    const above = anchor.y - 14;
    const down = mh <= below || below >= above;
    maxH = Math.max(120, down ? below : above);
    pos = {
      left: Math.max(8, Math.min(win.width - mw - 8, left)),
      top: down ? anchor.y + anchor.h + 6 : Math.max(8, anchor.y - 6 - Math.min(mh, maxH)),
    };
  }
  return (
    <>
      <Pressable
        ref={ref}
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${props.heading} : ${props.shown}`}
        testID={props.testID}
        style={({ hovered }: PressState) => [styles.dd, hovered && { backgroundColor: colors.surfaceHover }]}
      >
        {!!props.prefix && (
          <Text style={styles.ddText} numberOfLines={1}>
            {props.prefix}
          </Text>
        )}
        <Text style={[styles.ddText, { color: colors.text, fontFamily: fonts.bodySemi }]} numberOfLines={1}>
          {props.shown}
        </Text>
        <Ionicons name="chevron-down" size={13} color={colors.accent} />
      </Pressable>
      <Modal visible={!!anchor} transparent animationType="none" onRequestClose={close}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Fermer le menu" testID="dropdown-backdrop" />
        <View
          style={[styles.menu, pos, { opacity: menu ? 1 : 0 }]}
          onLayout={(e) => setMenu({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
          testID={props.testID ? `${props.testID}-menu` : undefined}
        >
          <ScrollView style={{ maxHeight: maxH }} contentContainerStyle={{ padding: 6 }}>
            <Text style={styles.menuHead}>{props.heading.toUpperCase()}</Text>
            {near.map((o) => {
              const on = o.value === props.value;
              return (
                <Pressable
                  key={o.value}
                  onPress={() => {
                    close();
                    if (!on) props.onChange(o.value);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  testID={props.testID ? `${props.testID}-${o.value}` : undefined}
                  style={({ hovered }: PressState) => [styles.menuItem, on && { backgroundColor: colors.surfaceActive }, !on && hovered && { backgroundColor: colors.surfaceHover }]}
                >
                  <View style={[styles.menuDot, on && { backgroundColor: colors.accent }]} />
                  <Text style={[styles.menuText, on && { color: colors.text, fontFamily: fonts.bodySemi }]}>{o.label}</Text>
                </Pressable>
              );
            })}
            {far.length > 0 && (
              <View style={styles.menuFar}>
                <Text style={styles.menuHead}>RANGÉS AILLEURS</Text>
                {far.map((o) => (
                  <Text key={o.value} style={[styles.menuText, styles.menuOff]} testID={props.testID ? `${props.testID}-${o.value}` : undefined}>
                    {o.label}
                  </Text>
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

/** Petites pastilles de choix (croiser avec, colorer par, onglets). */
export function Pills<T extends string>(props: { value: T; options: { value: T; label: string; disabled?: boolean }[]; onChange: (v: T) => void; label?: string; testID?: string; strong?: boolean }) {
  const c = useChrome();
  if (c.book) {
    const cur = props.options.find((o) => o.value === props.value);
    return <Dropdown prefix={c.phone ? undefined : props.label} shown={cur?.label ?? ''} heading={props.label || 'Afficher'} value={props.value} options={props.options} onChange={props.onChange} testID={props.testID} />;
  }
  return (
    <View style={styles.pillRow}>
      {!!props.label && (
        <Txt faint size={14}>
          {props.label}
        </Txt>
      )}
      {props.options.map((o) => {
        const on = o.value === props.value;
        if (o.disabled)
          return (
            <View key={o.value} style={[styles.pill, styles.pillOff]} accessibilityState={{ disabled: true }} testID={props.testID ? `${props.testID}-${o.value}` : undefined}>
              <Text style={[styles.pillText, { color: colors.faint }]}>{o.label}</Text>
            </View>
          );
        return (
          <Pressable
            key={o.value}
            onPress={() => props.onChange(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            testID={props.testID ? `${props.testID}-${o.value}` : undefined}
            style={({ hovered }: PressState) => [styles.pill, on && (props.strong ? styles.pillStrong : styles.pillOn), !on && hovered && { backgroundColor: colors.surfaceHover }]}
          >
            <Text style={[styles.pillText, on && props.strong && { color: colors.accentText, fontFamily: fonts.bodySemi }, on && !props.strong && { fontFamily: fonts.bodySemi }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Choix « × croiser avec » : « rien » + les dimensions permises. */
export function CrossPicker(props: { value: string; options: { value: string; label: string; disabled?: boolean }[]; onChange: (v: string) => void; testID: string }) {
  const c = useChrome();
  if (c.book) {
    const options = [{ value: 'none', label: 'rien' }, ...props.options];
    const cur = options.find((o) => o.value === props.value);
    // Téléphone : « Croiser ⌄ » tant que rien n'est choisi, ensuite seulement le choix.
    const shown = c.phone && props.value === 'none' ? 'Croiser' : (cur?.label ?? '');
    return <Dropdown prefix={c.phone ? undefined : 'Croiser avec'} shown={shown} heading="Croiser avec" value={props.value} options={options} onChange={props.onChange} testID={props.testID} />;
  }
  return <Pills label="× croiser avec" value={props.value} options={[{ value: 'none', label: 'rien' }, ...props.options]} onChange={props.onChange} testID={props.testID} strong />;
}

export function Phrase(props: { children: ReactNode }) {
  const s = useStats();
  const c = useChrome();
  if (!s.phrases || !props.children) return null;
  return (
    <Txt italic size={c.book && !c.centered ? 15 : 16} style={[{ color: '#e8c48f' }, c.centered && { textAlign: 'center', alignSelf: 'center', maxWidth: 460 }]} testID="stats-phrase">
      ✦ {props.children}
    </Txt>
  );
}

export function Hint(props: { children: ReactNode }) {
  const c = useChrome();
  return (
    <Txt faint size={c.book ? 13 : 14} style={c.centered ? { textAlign: 'center' } : undefined}>
      {props.children}
    </Txt>
  );
}

export interface LegendItem {
  color?: string;
  label: string;
  ring?: boolean;
  round?: boolean;
  image?: string;
  /** Losange (véhicule), trait (plein ou pointillé), étoile. */
  dia?: boolean;
  line?: 'solid' | 'dashed';
  lineW?: number;
  /** Petite bande de plusieurs couleurs (ex. couleur = humeur). */
  colors?: string[];
}
export function Legend(props: { items: LegendItem[] }) {
  const c = useChrome();
  return (
    <View style={[styles.legend, c.centered && { justifyContent: 'center' }]}>
      {props.items.map((it, i) => (
        <View key={i} style={styles.legendItem}>
          {it.image ? (
            <AppIcon name={it.image as AppIconName} size={22} />
          ) : it.colors ? (
            <View style={{ flexDirection: 'row', width: 30, height: 12, borderRadius: 6, overflow: 'hidden' }}>
              {it.colors.map((c) => (
                <View key={c} style={{ flex: 1, backgroundColor: c }} />
              ))}
            </View>
          ) : !it.color ? null : it.line ? (
            <View style={{ width: 22, height: 0, borderTopWidth: it.lineW ?? 2, borderStyle: it.line, borderColor: it.color }} />
          ) : it.dia ? (
            <View style={{ width: 10, height: 10, marginHorizontal: 2, backgroundColor: it.color, borderRadius: 2, transform: [{ rotate: '45deg' }] }} />
          ) : (
            <View style={[styles.sw, (it.round || it.ring) && { borderRadius: 7 }, it.ring ? { borderWidth: 2, borderColor: it.color } : { backgroundColor: it.color }]} />
          )}
          <Txt muted size={14}>
            {it.label}
          </Txt>
        </View>
      ))}
    </View>
  );
}

export function Empty(props: { children?: ReactNode }) {
  return (
    <Txt faint italic size={15} style={{ paddingVertical: 12 }}>
      {props.children ?? 'Rien de noté sur cette période.'}
    </Txt>
  );
}

export function SmallCaps(props: { children: ReactNode }) {
  return <Text style={styles.caps}>{props.children}</Text>;
}

/** Une ligne de rêve (liste des rêves concernés) : touche = ouvre sa page. */
export function DreamRow(props: { d: SDream; onPress: () => void }) {
  const { d } = props;
  return (
    <Pressable onPress={props.onPress} accessibilityRole="button" testID="stats-dream-row" style={({ hovered }: PressState) => [styles.dreamRow, hovered && { backgroundColor: colors.surfaceHover }]}>
      <AppIcon name={d.kind === 'quick' ? 'lune-contour' : 'lune-crepuscule'} size={24} />
      <View style={{ flex: 1 }}>
        <Txt size={16} numberOfLines={1}>
          {d.title || 'Sans titre'}
        </Txt>
        <Txt faint size={13}>
          {new Date(Date.parse(d.date + 'T12:00:00')).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        </Txt>
      </View>
      {d.mood !== null && <AppIcon name={MOOD_LEVEL_IMAGES[d.mood] as AppIconName} size={24} />}
      {d.lucidity !== null && <AppIcon name={`lucidite-b-${d.lucidity}` as AppIconName} size={22} />}
    </Pressable>
  );
}

export const fmt1 = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',');
export const pct = (v: number) => `${Math.round(v * 100)} %`;
export const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

const styles = StyleSheet.create({
  card: { padding: 18, borderRadius: 18, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.borderSoft, gap: 12 },
  cardSoft: { paddingVertical: 13, paddingHorizontal: BOOK_CARD_PAD, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.022)', gap: 10 },
  cardBare: { paddingVertical: 4, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  bookHead: { flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'center', gap: 12 },
  bookTitle: { flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 10 },
  dd: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 32, paddingHorizontal: 11, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  ddText: { color: colors.muted, fontFamily: fonts.body, fontSize: 14 },
  menu: {
    position: 'absolute',
    minWidth: 200,
    maxWidth: 360,
    borderRadius: 14,
    backgroundColor: '#1b1735',
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#04030c',
    shadowOpacity: 0.6,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
  menuHead: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 6, color: colors.faint, fontFamily: fonts.body, fontSize: 12, letterSpacing: 2 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 38, paddingHorizontal: 12, borderRadius: 9 },
  menuDot: { width: 7, height: 7, borderRadius: 4 },
  menuText: { color: '#d8cbe8', fontFamily: fonts.body, fontSize: 15 },
  menuOff: { color: '#7d759c', paddingHorizontal: 12, paddingVertical: 5 },
  menuFar: { marginTop: 6, marginHorizontal: 2, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.borderSoft },
  pillRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  pill: { paddingHorizontal: 11, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  pillOn: { backgroundColor: colors.surfaceActive, borderColor: colors.surfaceActive },
  pillOff: { borderStyle: 'dashed', backgroundColor: 'transparent' },
  pillStrong: { backgroundColor: colors.accent, borderColor: colors.accent },
  pillText: { color: colors.text, fontFamily: fonts.body, fontSize: 14 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, columnGap: 14 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sw: { width: 14, height: 14, borderRadius: 3 },
  caps: { color: colors.faint, fontFamily: fonts.body, fontSize: 13, letterSpacing: 1.5 },
  dreamRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 10, borderWidth: 1, borderColor: colors.borderSoft },
});
