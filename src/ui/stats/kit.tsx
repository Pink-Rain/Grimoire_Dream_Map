/** Briques communes des modules de statistiques : cadre, titre, choix « croiser avec », phrase résumé, légende. */
import { createContext, useContext, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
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

/** Cadre d'un module. `w` = largeur du contenu (pour les dessins). */
export function Card(props: { children: ReactNode; accent?: boolean; style?: StyleProp<ViewStyle>; testID?: string }) {
  return (
    <View style={[styles.card, props.accent && { borderColor: colors.accent }, props.style]} testID={props.testID}>
      {props.children}
    </View>
  );
}

export function ModuleHead(props: { title: string; form?: string; right?: ReactNode; big?: boolean }) {
  return (
    <View style={styles.head}>
      <Title size={props.big ? 26 : 24}>{props.title}</Title>
      {!!props.form && (
        <Txt faint italic size={14} style={{ flexShrink: 1 }}>
          {props.form}
        </Txt>
      )}
      <View style={{ flex: 1 }} />
      {props.right}
    </View>
  );
}

/** Petites pastilles de choix (croiser avec, colorer par, onglets). */
export function Pills<T extends string>(props: { value: T; options: { value: T; label: string; disabled?: boolean }[]; onChange: (v: T) => void; label?: string; testID?: string; strong?: boolean }) {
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
  return <Pills label="× croiser avec" value={props.value} options={[{ value: 'none', label: 'rien' }, ...props.options]} onChange={props.onChange} testID={props.testID} strong />;
}

export function Phrase(props: { children: ReactNode }) {
  const s = useStats();
  if (!s.phrases || !props.children) return null;
  return (
    <Txt italic size={16} style={{ color: '#e8c48f' }} testID="stats-phrase">
      ✦ {props.children}
    </Txt>
  );
}

export function Hint(props: { children: ReactNode }) {
  return (
    <Txt faint size={14}>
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
  return (
    <View style={styles.legend}>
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
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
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
