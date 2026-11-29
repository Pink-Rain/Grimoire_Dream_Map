/**
 * Onglet « Personnes » des statistiques : la fiche d'une personne.
 * D'après la page validée « Fiche d'une personne · page validée (mosaïque) » (canevas « Statistiques », composants
 * Valide-Fiche-Perso.dc.html, Perso.dc.html et FichePerso.dc.html), dessinée avec les pièces de l'app comme les autres
 * onglets. Ordre choisi par la personne : « En bref » (6 tuiles), l'en-tête (camée : avatar en anneau, sans cadre), puis
 * la mosaïque : ses apparitions dans le temps (30 j : calendrier à pastilles · 6 mois : chaîne des semaines · 1 an :
 * jour × mois · Tout : jalons), l'humeur avec elle·lui (pyramide avec / sans), ce que tu ressens (nuage de mots),
 * les lieux où elle·il apparaît (30 j : bulles · 6 mois : sucettes · 1 an : lieu × humeur · Tout : arbre), qui vient
 * avec elle·lui (constellation), les nuits avec elle·lui (horloge polaire), quels genres (bibliothèque), quels types
 * (cent cases), vos rêves (cartes).
 * « En bref », le nuage de mots et les cartes des rêves sont ceux de la fiche d'un lieu (PlaceSheetModules.tsx).
 * Calculs : src/stats/personStats.ts (+ placeStats.ts).
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Circle, G, Path, Rect, SvgXml } from 'react-native-svg';
import { appStore } from '../../data/appStore';
import { PERSON_LINKS, personLink, type Person, type PersonLink, type Place } from '../../data/types';
import { personIconXml, searchPersonIcons } from '../../map/icons';
import type { XNight } from '../../stats/crossStats';
import { MOOD_COLORS, MOOD_LEVEL_IMAGES, type SDream } from '../../stats/dreamStats';
import { addDays, dayMs, MONTHS_SHORT, type DateRange, type PeriodKind } from '../../stats/periods';
import { countValues, dayMonthGrid, milestones, moodShares, nightRings, personStats, placesWith, prepPeople, shareOf, weekChain, withoutPerson, withPerson } from '../../stats/personStats';
import { bucketsOf, DAY, peopleAt, prepPlaceDreams, prepPlaces, type PDream, type PPlace } from '../../stats/placeStats';
import { AppIcon, type AppIconName } from '../AppIcon';
import { Txt, type PressState } from '../components';
import { colors, fonts, MOOD_GRID } from '../theme';
import { arcPath, circlePath, GOLD, KIND_COLORS, Stage, StageDot, StageText } from './charts';
import { Card, Empty, Legend, ModuleHead, Phrase } from './kit';
import { Mosaic } from './Mosaic';
import { PersonMed } from './PlaceModules';
import { Chip, DreamsModule, EditRow, SheetCtx, SheetKpis, useSheet, WordsModule, type SheetCtxT } from './PlaceSheetModules';

const MUTE = colors.faint;
const ROSE = '#e39aa8';
const GREEN = '#7fc7a8';
/** Avec elle·lui (rose) ; sans elle·lui / tes habitudes (bleu). */
const PK = '#f4b6d2';
const HB = '#a9c1f2';
const DARK = '#1d1940';
const STEP5 = ['#221d42', '#3b3366', '#5b4a9e', '#8f7cd6', '#cbbdfa'];
const step = (v: number, mx: number) => STEP5[v <= 0 ? 0 : Math.min(4, 1 + Math.floor((v / Math.max(1, mx)) * 3.999))];
const QCOL = '#6f86c9';
const ECOL = '#d48f52';
const GCOL: Record<string, string> = { Aventure: '#d48f52', Mystère: '#6f86c9', Comédie: '#e8c48f', Quotidien: '#9fa3b5', Fantastique: '#ab9ae8', Horreur: '#a34d6d' };
const TCOL: Record<string, string> = { 'Sans type': '#5a5380', Cauchemar: '#a34d6d', 'Mauvais rêve': '#b8707d', Récurrent: '#4fa3b5', 'Faux réveil': '#e39aa8' };
const PALETTE = ['#d48f52', '#6f86c9', '#e8c48f', '#ab9ae8', '#7fc7a8', '#a34d6d', '#4fa3b5', '#cbbdfa', '#9fa3b5', '#e39aa8'];
const colorOf = (known: Record<string, string>, k: string, i: number) => known[k] ?? PALETTE[i % PALETTE.length];
type W = { w: number };

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const short = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const pct = (v: number) => `${Math.round(v * 100)} %`;
const low = (s: string) => s.replace(/^(La |Le |Les |L’)/, (z) => z.toLowerCase());
const level = (v: number) => Math.max(0, Math.min(5, Math.round(v)));
const hash = (s: string) => {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
};
const dstr = (t: number) => {
  const d = new Date(t);
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
/** « 7 janv. 26 » : une date courte pour les petits écrans. */
const dshortY = (t: number) => {
  const d = new Date(t);
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`;
};
const ids = (ds: PDream[]) => ds.map((d) => d.id);
const avgMood = (ds: PDream[]) => {
  const m = ds.filter((d) => d.mood !== null);
  return m.length ? m.reduce((a, d) => a + d.mood!, 0) / m.length : null;
};
const WD = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
const P2 = (cx: number, cy: number, r: number, a: number) => [cx + Math.sin(a) * r, cy - Math.cos(a) * r];

// =============================================================================================
// L'en-tête : camée (avatar en anneau), modifiable
// =============================================================================================

/** L'avatar : un anneau des couleurs de vos rêves ensemble (sinon sa couleur), son dessin (ou son initiale) au centre. */
function Avatar(props: { p: Person; cols: [string, number][]; size: number }) {
  const s = props.size;
  const accent = props.p.real ? KIND_COLORS.real : KIND_COLORS.imag;
  const tot = props.cols.reduce((a, b) => a + b[1], 0) || 1;
  let a0 = 0;
  const arcs = props.cols.length
    ? props.cols.map(([c, n]) => {
        const a1 = a0 + (n / tot) * Math.PI * 2;
        const d = arcPath(s / 2 - 16, s / 2, a0, Math.max(a0 + 0.01, a1 - 0.1));
        a0 = a1;
        return { c, d };
      })
    : [{ c: accent, d: '' }];
  const xml = personIconXml(props.p.icon, accent);
  return (
    <View style={{ width: s, height: s }}>
      <Svg width={s} height={s} style={StyleSheet.absoluteFill}>
        <G transform={`translate(${s / 2},${s / 2})`}>{props.cols.length ? arcs.map((a, i) => <Path key={i} d={a.d} fill={a.c} />) : <Path d={circlePath(0, 0, s / 2) + circlePath(0, 0, s / 2 - 16)} fill={accent} fillRule="evenodd" />}</G>
        <Circle cx={s / 2} cy={s / 2} r={s / 2 - 16} fill={DARK} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]} pointerEvents="none">
        {xml ? <SvgXml xml={xml} width={64} height={64} /> : <Text style={{ color: accent, fontFamily: fonts.display, fontSize: 52, lineHeight: 60 }}>{(props.p.name.trim()[0] ?? '?').toUpperCase()}</Text>}
      </View>
    </View>
  );
}

/** Icônes dessinées de « Dans ta vie » d'une personne (commande n° 4). */
const LINK_IMG: Record<PersonLink, AppIconName> = { famille: 'lien-famille', ami: 'lien-ami', amour: 'lien-amour', travail: 'lien-travail', animal: 'lien-animal', inconnu: 'lien-inconnu', personnage: 'lien-personnage' };

const savePerson = (id: string, fields: Partial<Person>) => appStore.save('people', id, fields);

function Cameo(props: { p: Person }) {
  const s = useSheet();
  const p = props.p;
  const accent = p.real ? KIND_COLORS.real : KIND_COLORS.imag;
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(p.name);
  const [q, setQ] = useState('');
  useEffect(() => setName(p.name), [p.id, p.name]);
  const link = personLink(p);
  const linkL = PERSON_LINKS.find((x) => x[0] === link)![1];
  const colCnt = new Map<string, number>();
  s.allHere.forEach((d) => d.colors.forEach((c) => colCnt.set(c, (colCnt.get(c) ?? 0) + 1)));
  const cols = [...colCnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const emos = countValues(s.allHere, (d) => d.emos).map((x) => x[0]);
  const topPlace = placesWith(s.allHere, s.places)[0];
  const icons = searchPersonIcons(q).slice(0, 36);
  const badges: { txt: string; color: string; image?: AppIconName }[] = [{ txt: linkL, color: accent, image: LINK_IMG[link] }, ...emos.slice(0, 2).map((x) => ({ txt: x, color: '#cbbdfa' }))];
  return (
    <View style={{ gap: 12 }} testID="person-cameo">
      <View style={[styles.cameo, s.phone && { flexDirection: 'column', alignItems: 'flex-start' }]}>
        <Avatar p={p} cols={cols} size={150} />
        <View style={{ flex: 1, minWidth: 0, gap: 4, alignSelf: 'stretch' }}>
          <Text style={styles.nameLabel}>NOM</Text>
          <TextInput
            value={name}
            onChangeText={(t) => {
              setName(t);
              if (t.trim()) savePerson(p.id, { name: t.trim() });
            }}
            onBlur={() => setName(p.name)}
            accessibilityLabel="Nom"
            style={[styles.nameInput, s.phone && { fontSize: 28 }]}
            testID="person-sheet-name"
          />
          <Text style={[styles.kindTxt, { color: accent }]}>{`${p.real ? 'Vraie personne' : 'Personnage imaginaire'} · ${linkL}`.toUpperCase()}</Text>
          <Txt muted size={14}>
            {s.e.first !== null ? `Dans tes rêves depuis le ${dstr(s.e.first)} · ${plural(s.allHere.length, 'rêve', 'rêves')}${topPlace ? ` · souvent à « ${topPlace.e.name} »` : ''}` : 'Pas encore dans tes rêves'}
          </Txt>
          <View style={styles.badges}>
            {badges.map((b) => (
              <View key={b.txt} style={[styles.badge, { borderColor: b.color + '66' }]}>
                {!!b.image && <AppIcon name={b.image} size={16} />}
                <Text style={[styles.badgeText, { color: b.color }]}>{b.txt}</Text>
              </View>
            ))}
            <View style={{ flex: 1 }} />
            <Pressable onPress={() => setEdit(!edit)} accessibilityRole="button" accessibilityState={{ expanded: edit }} testID="person-sheet-edit" style={[styles.editBtn, edit && styles.editBtnOn]}>
              {!edit && <AppIcon name="modifier" size={18} />}
            <Text style={[styles.editBtnText, edit && { color: colors.accentText }]}>{edit ? 'Fermer' : 'Modifier'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
      {edit && (
        <View style={styles.editPanel} testID="person-sheet-panel">
          <EditRow label="NATURE" phone={s.phone}>
            <Chip label="Vraie personne" image="personne" on={p.real} onPress={() => savePerson(p.id, { real: true })} testID="person-nature-real" />
            <Chip label="Imaginaire" image="imaginaire" on={!p.real} onPress={() => savePerson(p.id, { real: false })} testID="person-nature-imag" />
          </EditRow>
          <EditRow label="DANS TA VIE" phone={s.phone}>
            {PERSON_LINKS.map(([k, l]) => (
              <Chip key={k} label={l} image={LINK_IMG[k]} on={link === k} onPress={() => savePerson(p.id, { link: k })} testID={`person-link-${k}`} />
            ))}
          </EditRow>
          <EditRow label="ICÔNE" phone={s.phone} note="tes icônes dessinées viendront ici">
            <View style={{ width: '100%', gap: 8 }}>
              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <Chip label="Son initiale" on={!p.icon} onPress={() => savePerson(p.id, { icon: null })} testID="person-icon-none" />
                <TextInput value={q} onChangeText={setQ} placeholder="Chercher un dessin…" placeholderTextColor={MUTE} style={styles.iconSearch} testID="person-icon-search" />
              </View>
              <ScrollView style={{ maxHeight: 170 }} contentContainerStyle={styles.iconGrid}>
                {icons.map((ic) => {
                  const on = p.icon === ic.name;
                  return (
                    <Pressable
                      key={ic.name}
                      onPress={() => savePerson(p.id, { icon: ic.name })}
                      accessibilityLabel={ic.label}
                      accessibilityState={{ selected: on }}
                      style={({ hovered }: PressState) => [styles.iconCell, on && styles.iconCellOn, !on && hovered && { backgroundColor: colors.surfaceHover }]}
                    >
                      <SvgXml xml={personIconXml(ic.name, colors.text)!} width={24} height={24} />
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          </EditRow>
        </View>
      )}
    </View>
  );
}

// =============================================================================================
// Les modules
// =============================================================================================

/** Ses apparitions dans le temps — une forme par période (calendrier, chaîne, jour × mois, jalons). */
function TimeModule({ w }: W) {
  const s = useSheet();
  const pl = low(s.e.name);
  let form = '';
  let body: ReactNode = null;
  let legend: { label: string; color?: string; round?: boolean; ring?: boolean; colors?: string[] }[] = [];
  let phrase = '';
  if (s.kind === '30') {
    form = 'calendrier à pastilles';
    const t0 = dayMs(s.range.start);
    const nD = Math.round((dayMs(s.range.end) - t0) / DAY) + 1;
    const off = (new Date(t0).getUTCDay() + 6) % 7;
    const rows = Math.ceil((off + nD) / 7);
    const H = 40 + rows * 66;
    body = (
      <Stage w={w} W={600} H={H} testID="person-time">
        {(k) => (
          <>
            {WD.map((l, i) => (
              <StageText key={l} x={48 + i * 84} y={16} s={k} size={12} color={MUTE} width={60}>
                {l}
              </StageText>
            ))}
            {Array.from({ length: nD }, (_, dd) => {
              const t = t0 + dd * DAY;
              const kk = off + dd;
              const cx = 48 + (kk % 7) * 84;
              const cy = 62 + Math.floor(kk / 7) * 66;
              const ds = s.here.filter((d) => d.t === t);
              const future = t > dayMs(s.today);
              const m = avgMood(ds);
              return (
                <View key={dd} style={StyleSheet.absoluteFill} pointerEvents="box-none">
                  <StageText x={cx - 30} y={cy - 22} s={k} anchor="start" size={12} color={future ? colors.border : MUTE} width={30}>
                    {dd + 1}
                  </StageText>
                  {ds.length ? (
                    <StageDot x={cx} y={cy + 4} s={k} size={(22 + ds.length * 10) * Math.min(1, k + 0.2)} color={m === null ? colors.muted : MOOD_COLORS[level(m)]} label={`${dd + 1} · ${plural(ds.length, 'rêve', 'rêves')}`} onPress={() => s.open(dstr(t), ids(ds))} />
                  ) : !future ? (
                    <StageDot x={cx} y={cy + 4} s={k} size={7} color={colors.borderSoft} />
                  ) : null}
                </View>
              );
            })}
          </>
        )}
      </Stage>
    );
    legend = [{ label: 'une pastille = une nuit avec elle·lui (couleur = humeur du rêve)', color: MOOD_COLORS[4], round: true }];
    phrase = s.here.length ? `${s.e.name} est venu·e ${plural(s.here.length, 'nuit', 'nuits')} ce mois-ci.` : `${s.e.name} n’est pas venu·e ce mois-ci.`;
  } else if (s.kind === '6m') {
    form = 'chaîne des semaines';
    const { on, best, bEnd, t0 } = weekChain(s.here, s.range, s.today);
    const perRow = 9;
    const X = (i: number) => 50 + (i % perRow) * 62;
    const Y = (i: number) => 60 + Math.floor(i / perRow) * 80;
    const H = 40 + Math.ceil(on.length / perRow) * 80;
    const inBest = (i: number) => i <= bEnd && i > bEnd - best;
    const marks = bucketsOf('6m', s.range, s.today).map((b) => ({ lab: b.lab, i: Math.floor((dayMs(b.start) - t0) / (7 * DAY)) }));
    body = (
      <Stage
        w={w}
        W={600}
        H={H}
        testID="person-time"
        svg={
          <G>
            {on.map((v, i) =>
              i < on.length - 1 && v && on[i + 1] && Math.floor(i / perRow) === Math.floor((i + 1) / perRow) ? (
                <Path key={i} d={`M${X(i)},${Y(i)}L${X(i + 1)},${Y(i + 1)}`} stroke={inBest(i) && inBest(i + 1) ? GOLD : PK} strokeWidth={6} strokeLinecap="round" />
              ) : null,
            )}
          </G>
        }
      >
        {(k) => (
          <>
            {marks.map((m) => (
              <StageText key={m.lab} x={X(m.i)} y={Y(m.i) - 30} s={k} size={11} color={MUTE} width={60}>
                {m.lab}
              </StageText>
            ))}
            {on.map((v, i) => {
              const sz = v ? 30 + Math.min(3, v) * 4 : 26;
              const ws = t0 + i * 7 * DAY;
              const wk = s.here.filter((d) => d.t >= ws && d.t < ws + 7 * DAY);
              return (
                <StageDot
                  key={i}
                  x={X(i)}
                  y={Y(i)}
                  s={k}
                  size={sz * Math.min(1, k + 0.2)}
                  shape="ring"
                  border={v ? 5 : 2}
                  fill={colors.paper}
                  color={v ? (inBest(i) ? GOLD : PK) : colors.borderSoft}
                  label={`semaine du ${dstr(ws)} : ${plural(v, 'rêve', 'rêves')}`}
                  onPress={v ? () => s.open(`semaine du ${dstr(ws)}`, ids(wk)) : undefined}
                >
                  {v > 1 && <Text style={{ color: colors.text, fontSize: 12, fontFamily: fonts.body }}>{v}</Text>}
                </StageDot>
              );
            })}
          </>
        )}
      </Stage>
    );
    legend = [
      { label: 'un maillon par semaine où elle·il est venu·e', color: PK, ring: true },
      { label: 'la plus longue chaîne, en or', color: GOLD, ring: true },
    ];
    phrase = `${on.filter(Boolean).length} semaines sur ${on.length} avec ${pl} ; la plus longue chaîne : ${plural(best, 'semaine', 'semaines')} d’affilée.`;
  } else if (s.kind === '1a') {
    form = 'jour × mois';
    const g = dayMonthGrid(s.here);
    const mx = Math.max(1, ...g.flat());
    body = (
      <Stage
        w={w}
        W={600}
        H={276}
        testID="person-time"
        svg={
          <G>
            {g.map((row, j) => row.map((v, m) => <Rect key={`${j}-${m}`} x={90 + m * 41} y={30 + j * 34} width={37} height={30} rx={5} fill={step(v, mx)} />))}
          </G>
        }
      >
        {(k) => (
          <>
            {MONTHS_SHORT.map((m, i) => (
              <StageText key={m} x={90 + i * 41 + 18} y={14} s={k} size={11} color={MUTE} width={40}>
                {m}
              </StageText>
            ))}
            {WD.map((l, j) => (
              <StageText key={l} x={10} y={45 + j * 34} s={k} anchor="start" size={13} color={colors.muted} width={70}>
                {l}
              </StageText>
            ))}
          </>
        )}
      </Stage>
    );
    legend = [{ label: 'plus clair = plus de nuits avec elle·lui', colors: STEP5 }];
    const wd = WD.map((l, j) => ({ l, n: g[j].reduce((a, b) => a + b, 0) })).sort((a, b) => b.n - a.n)[0];
    phrase = s.here.length ? `${s.e.name} vient surtout la nuit du ${wd.l.replace('.', '')}.` : '';
  } else {
    form = 'jalons';
    const ms = milestones(s.allHere);
    const X = (i: number) => 50 + i * 100;
    const got = s.allHere.length;
    body = (
      <Stage
        w={w}
        W={600}
        H={200}
        testID="person-time"
        svg={
          <G>
            <Rect x={50} y={108.5} width={500} height={3} fill={colors.border} />
            {ms.map((m, i) => (i < ms.length - 1 && ms[i + 1].t !== null ? <Rect key={m.n} x={X(i)} y={108.5} width={100} height={3} fill={PK} /> : null))}
          </G>
        }
      >
        {(k) =>
          ms.map((m, i) => (
            <View key={m.n} style={StyleSheet.absoluteFill} pointerEvents="none">
              <StageDot x={X(i)} y={110} s={k} size={54 * Math.min(1, k + 0.15)} shape="ring" border={m.t !== null ? 3 : 2} fill={colors.paper} color={m.t !== null ? PK : colors.border}>
                <Text style={{ fontFamily: fonts.display, fontSize: 20, color: m.t !== null ? colors.text : '#5a5380' }}>{m.n}</Text>
              </StageDot>
              <StageText x={X(i)} y={160} s={k} size={k < 0.8 ? 11 : 13} color={m.t !== null ? colors.muted : '#5a5380'} width={100 * k}>
                {m.n === 1 ? '1er rêve' : `${m.n}e rêve`}
              </StageText>
              <StageText x={X(i)} y={180} s={k} size={k < 0.8 ? 10 : 12} italic={m.t === null} color={m.t !== null ? MUTE : '#5a5380'} width={100 * k}>
                {m.t !== null ? (k < 0.8 ? dshortY(m.t) : dstr(m.t)) : `encore ${m.n - got}`}
              </StageText>
            </View>
          ))
        }
      </Stage>
    );
    legend = [{ label: 'les grands moments de vos rêves ensemble', color: PK }];
    const nx = ms.find((m) => m.t === null);
    phrase = nx ? `Prochain jalon : le ${nx.n}e rêve avec ${pl}, encore ${nx.n - got}.` : 'Tous les jalons sont atteints.';
  }
  return (
    <Card testID="mod-person-time">
      <ModuleHead title="Ses apparitions dans le temps" form={form} />
      <Legend items={legend} />
      {body}
      <Phrase>{phrase}</Phrase>
    </Card>
  );
}

/** L'humeur avec elle·lui — pyramide avec / sans. */
function MoodModule({ w }: W) {
  const s = useSheet();
  const others = withoutPerson(s.cur, s.e.id);
  const A = moodShares(s.here);
  const B = moodShares(others);
  const mx = Math.max(0.01, ...A, ...B);
  const pl = low(s.e.name);
  const has = s.here.some((d) => d.mood !== null);
  const d0 = A[4] + A[5] - B[4] - B[5];
  return (
    <Card testID="mod-person-mood">
      <ModuleHead title="L’humeur avec elle·lui" form="pyramide avec / sans" />
      <Legend
        items={[
          { label: `tes rêves avec ${pl}`, color: PK },
          { label: 'tes rêves sans elle·lui', color: HB },
        ]}
      />
      {!has ? (
        <Empty>Aucune humeur notée dans vos rêves ensemble sur cette période.</Empty>
      ) : (
        <Stage
          w={w}
          W={600}
          H={310}
          testID="person-mood"
          svg={
            <G>
              {MOOD_GRID.map((_, i) => {
                const y = 280 - i * 46;
                return (
                  <G key={i}>
                    <Rect x={250 - (A[i] / mx) * 220} y={y - 15} width={Math.max(0.1, (A[i] / mx) * 220)} height={30} rx={6} fill={PK} />
                    <Rect x={350} y={y - 15} width={Math.max(0.1, (B[i] / mx) * 220)} height={30} rx={6} fill={HB} />
                  </G>
                );
              })}
            </G>
          }
        >
          {(k) => (
            <>
              <StageText x={150} y={14} s={k} size={14} color={PK} width={200}>
                {`avec ${short(pl, 22)}`}
              </StageText>
              <StageText x={460} y={14} s={k} size={14} color={HB} width={120}>
                sans
              </StageText>
              {MOOD_GRID.map((g, i) => {
                const y = 280 - i * 46;
                const sz = 34 * Math.min(1, k + 0.2);
                return (
                  <View key={i} style={StyleSheet.absoluteFill} pointerEvents="box-none">
                    <Pressable onPress={() => s.open(`${s.e.name} · ${g.label}`, ids(s.here.filter((d) => d.mood !== null && level(d.mood) === i)))} accessibilityLabel={g.label} style={{ position: 'absolute', left: 300 * k - sz / 2, top: y * k - sz / 2 }}>
                      <AppIcon name={MOOD_LEVEL_IMAGES[i] as AppIconName} size={sz} />
                    </Pressable>
                    <StageText x={244 - (A[i] / mx) * 220} y={y} s={k} anchor="end" size={12} color={colors.muted} width={50}>
                      {pct(A[i])}
                    </StageText>
                    <StageText x={356 + (B[i] / mx) * 220} y={y} s={k} anchor="start" size={12} color={colors.muted} width={50}>
                      {pct(B[i])}
                    </StageText>
                  </View>
                );
              })}
            </>
          )}
        </Stage>
      )}
      <Phrase>{has ? `Rêves « bien » ou mieux : ${pct(A[4] + A[5])} avec ${pl}, ${pct(B[4] + B[5])} sans (${d0 >= 0 ? '+' : '−'}${Math.round(Math.abs(d0) * 100)} pts).` : ''}</Phrase>
    </Card>
  );
}

const kindLegend = [
  { label: 'lieu réel', color: KIND_COLORS.real, round: true },
  { label: 'lieu imaginaire', color: KIND_COLORS.imag, round: true },
  { label: 'véhicule', color: KIND_COLORS.veh, round: true },
];

/** Les lieux où elle·il apparaît — une forme par période. */
function PlacesModule({ w }: W) {
  const s = useSheet();
  const pl = low(s.e.name);
  const L = placesWith(s.here, s.places);
  const others = withoutPerson(s.cur, s.e.id);
  const at = (id: string) => ids(s.here.filter((d) => d.places.includes(id)));
  const tap = (e: PPlace) => s.open(`${s.e.name} · ${e.name}`, at(e.id));
  let form = '';
  let body: ReactNode = null;
  let legend: { label: string; color?: string; round?: boolean }[] = kindLegend;
  let phrase = '';
  if (!L.length) body = <Empty>Aucun lieu noté dans vos rêves ensemble sur cette période.</Empty>;
  else if (s.kind === '30') {
    form = 'bulles alignées';
    const L2 = L.slice(0, 5);
    const mx = Math.max(1, ...L2.map((x) => x.n));
    body = (
      <Stage w={w} W={600} H={220} testID="person-places">
        {(k) =>
          L2.map((x, i) => {
            const cx = 70 + i * 115;
            const sz = (30 + Math.sqrt(x.n / mx) * 70) * k;
            return (
              <View key={x.e.id} style={StyleSheet.absoluteFill} pointerEvents="box-none">
                <StageDot x={cx} y={100} s={k} size={sz} color={KIND_COLORS[x.e.kind]} label={`${x.e.name} · ${x.n}`} onPress={() => tap(x.e)}>
                  <Text style={{ fontFamily: fonts.display, fontSize: 20 * k, color: '#1b1022' }}>{x.n}</Text>
                </StageDot>
                <StageText x={cx} y={172} s={k} size={13} color={colors.muted} width={108 * k} lines={2} onPress={() => tap(x.e)}>
                  {x.e.name}
                </StageText>
              </View>
            );
          })
        }
      </Stage>
    );
    phrase = `${plural(L.length, 'lieu', 'lieux')} avec ${pl} ce mois-ci.`;
  } else if (s.kind === '6m') {
    form = 'sucettes divergentes';
    const dd = L.slice(0, 8).map((x) => ({ x, d: shareOf(s.here, (d) => d.places.includes(x.e.id)) - shareOf(others, (d) => d.places.includes(x.e.id)) }));
    const mx = Math.max(0.05, ...dd.map((z) => Math.abs(z.d)));
    const cx = 400;
    const H = 50 + dd.length * 38;
    body = (
      <Stage
        w={w}
        W={600}
        H={H}
        testID="person-places"
        svg={
          <G>
            <Rect x={cx - 1} y={20} width={2} height={dd.length * 38 + 14} fill={colors.border} />
            {dd.map((z, r) => {
              const y = 40 + r * 38;
              const x2 = cx + (z.d / mx) * 170;
              return <Rect key={z.x.e.id} x={Math.min(cx, x2)} y={y - 1.5} width={Math.abs(x2 - cx)} height={3} fill={z.d >= 0 ? GREEN : ROSE} />;
            })}
          </G>
        }
      >
        {(k) => (
          <>
            <StageText x={cx - 8} y={10} s={k} anchor="end" size={12} color={MUTE} width={200}>
              ◂ moins qu’habituellement
            </StageText>
            <StageText x={cx + 8} y={10} s={k} anchor="start" size={12} color={MUTE} width={100}>
              plus ▸
            </StageText>
            {dd.map((z, r) => {
              const y = 40 + r * 38;
              const x2 = cx + (z.d / mx) * 170;
              return (
                <View key={z.x.e.id} style={StyleSheet.absoluteFill} pointerEvents="box-none">
                  <StageText x={10} y={y} s={k} anchor="start" size={14} color={colors.text} width={210 * k} onPress={() => tap(z.x.e)}>
                    {z.x.e.name}
                  </StageText>
                  <StageDot x={x2} y={y} s={k} size={14} color={z.d >= 0 ? GREEN : ROSE} onPress={() => tap(z.x.e)} label={z.x.e.name} />
                  <StageText x={x2 + (z.d >= 0 ? 12 : -12)} y={y} s={k} anchor={z.d >= 0 ? 'start' : 'end'} size={12} color={colors.muted} width={70}>
                    {`${z.d >= 0 ? '+' : '−'}${Math.round(Math.abs(z.d) * 100)} pts`}
                  </StageText>
                </View>
              );
            })}
          </>
        )}
      </Stage>
    );
    legend = [
      { label: 'plus souvent avec elle·lui que dans tes autres rêves', color: GREEN, round: true },
      { label: 'moins souvent', color: ROSE, round: true },
    ];
    const top = [...dd].sort((a, b) => b.d - a.d)[0];
    phrase = top && top.d > 0 ? `« ${top.x.e.name} » est le lieu le plus lié à ${pl}.` : '';
  } else if (s.kind === '1a') {
    form = 'lieu × humeur';
    const L2 = L.slice(0, 7);
    const tot = L2.reduce((a, b) => a + b.n, 0) || 1;
    let x = 10;
    const cols = L2.map((z) => {
      const wd = (z.n / tot) * 580;
      const ds = s.here.filter((d) => d.places.includes(z.e.id) && d.mood !== null);
      let y = 290;
      const parts = MOOD_GRID.map((_, i) => {
        const h = ds.length ? (ds.filter((d) => level(d.mood!) === i).length / ds.length) * 270 : 0;
        const r = { y: y - h, h, c: MOOD_COLORS[i] };
        y -= h;
        return r;
      }).filter((p) => p.h > 0);
      const c = { z, x, wd, parts };
      x += wd;
      return c;
    });
    body = (
      <Stage
        w={w}
        W={600}
        H={330}
        testID="person-places"
        svg={
          <G>
            {cols.map((c) =>
              c.parts.length ? (
                c.parts.map((p, i) => <Rect key={`${c.z.e.id}-${i}`} x={c.x + 1.5} y={p.y + 1.5} width={Math.max(0.5, c.wd - 3)} height={Math.max(0.5, p.h - 3)} rx={3} fill={p.c} />)
              ) : (
                <Rect key={c.z.e.id} x={c.x + 1.5} y={21.5} width={Math.max(0.5, c.wd - 3)} height={267} rx={3} fill={colors.borderSoft} />
              ),
            )}
          </G>
        }
      >
        {(k) =>
          cols.map((c) => (
            <View key={c.z.e.id} style={StyleSheet.absoluteFill} pointerEvents="box-none">
              <Pressable onPress={() => tap(c.z.e)} accessibilityLabel={c.z.e.name} style={{ position: 'absolute', left: c.x * k, top: 20 * k, width: c.wd * k, height: 270 * k }} />
              <StageText x={c.x + c.wd / 2} y={306} s={k} size={12} color={colors.muted} width={Math.max(20, c.wd * k)} lines={2}>
                {c.z.e.name}
              </StageText>
            </View>
          ))
        }
      </Stage>
    );
    legend = [...MOOD_GRID.map((g, i) => ({ label: g.label, color: MOOD_COLORS[i] })), { label: 'largeur = rêves avec elle·lui' }];
    phrase = 'Chaque colonne : un lieu, découpé selon l’humeur des rêves que vous y faites.';
  } else {
    form = 'arbre';
    const cx = 300;
    const cy = 210;
    const mx = Math.max(1, ...L.map((x) => x.n));
    const groups = (
      [
        ['real', 'réels'],
        ['imag', 'imaginaires'],
        ['veh', 'véhicules'],
      ] as const
    )
      .map(([k, lab]) => ({ k, lab, it: L.filter((x) => x.e.kind === k).slice(0, 8) }))
      .filter((g) => g.it.length);
    const total = Math.min(24, groups.reduce((a, g) => a + g.it.length, 0)) || 1;
    let a0 = 0;
    const branches = groups.map((g) => {
      const span0 = (g.it.length / total) * Math.PI * 2 * 0.95;
      const am = a0 + span0 / 2;
      const [hx, hy] = P2(cx, cy, 80, am);
      const leaves = g.it.map((x, j) => {
        const a = a0 + (j + 0.5) * (span0 / g.it.length);
        const [lx, ly] = P2(cx, cy, 170, a);
        return { x, lx, ly, a, sz: 10 + Math.sqrt(x.n / mx) * 22 };
      });
      a0 += span0 + 0.15;
      return { g, hx, hy, am, leaves };
    });
    body = (
      <Stage
        w={w}
        W={600}
        H={420}
        testID="person-places"
        svg={
          <G>
            {branches.map((b) => (
              <G key={b.g.k}>
                <Path d={`M${cx},${cy}L${b.hx},${b.hy}`} stroke={KIND_COLORS[b.g.k]} strokeWidth={2.5} strokeLinecap="round" />
                {b.leaves.map((l) => (
                  <Path key={l.x.e.id} d={`M${b.hx},${b.hy}L${l.lx},${l.ly}`} stroke={colors.border} strokeWidth={1.5} />
                ))}
              </G>
            ))}
            <Circle cx={cx} cy={cy} r={30} fill={colors.paper} stroke={PK} strokeWidth={2.5} />
          </G>
        }
      >
        {(k) => (
          <>
            {branches.map((b) => (
              <View key={b.g.k} style={StyleSheet.absoluteFill} pointerEvents="box-none">
                <StageDot x={b.hx} y={b.hy} s={k} size={16} color={KIND_COLORS[b.g.k]} />
                <StageText x={b.hx + (Math.sin(b.am) >= 0 ? 12 : -12)} y={b.hy - 14} s={k} anchor={Math.sin(b.am) >= 0 ? 'start' : 'end'} size={13} color={KIND_COLORS[b.g.k]} width={100}>
                  {b.g.lab}
                </StageText>
                {b.leaves.map((l) => {
                  const side = Math.sin(l.a);
                  return (
                    <View key={l.x.e.id} style={StyleSheet.absoluteFill} pointerEvents="box-none">
                      <StageDot x={l.lx} y={l.ly} s={k} size={l.sz} color={KIND_COLORS[b.g.k]} label={`${l.x.e.name} · ${l.x.n}`} onPress={() => tap(l.x.e)} />
                      <StageText x={l.lx + (side > 0.2 ? l.sz / 2 + 4 : side < -0.2 ? -l.sz / 2 - 4 : 0)} y={l.ly + (Math.abs(side) <= 0.2 ? (Math.cos(l.a) > 0 ? -l.sz / 2 - 10 : l.sz / 2 + 10) : 0)} s={k} anchor={side > 0.2 ? 'start' : side < -0.2 ? 'end' : 'middle'} size={12} color={colors.muted} width={k < 0.8 ? 90 : 130} onPress={() => tap(l.x.e)}>
                        {short(l.x.e.name, 18)}
                      </StageText>
                    </View>
                  );
                })}
              </View>
            ))}
            <StageText x={cx} y={cy} s={k} size={12} color={colors.text} width={58}>
              {short(s.e.name, 10)}
            </StageText>
          </>
        )}
      </Stage>
    );
    phrase = `${plural(L.length, 'lieu partagé', 'lieux partagés')}, rangés par nature.`;
  }
  return (
    <Card testID="mod-person-places">
      <ModuleHead title="Les lieux où elle·il apparaît" form={form} />
      {L.length > 0 && <Legend items={legend} />}
      {body}
      <Phrase>{phrase}</Phrase>
    </Card>
  );
}

/** Qui vient avec elle·lui — constellation. */
function PeopleModule({ w }: W) {
  const s = useSheet();
  const H = 420;
  const cx = 300;
  const cy = 210;
  const L = peopleAt(s.here, s.cur)
    .filter((x) => x.k !== s.e.id)
    .map((x) => {
      const raw = s.people.get(x.k);
      return { ...x, p: raw && !raw.deleted ? { id: raw.id, name: raw.name || 'Sans nom', kind: raw.real ? ('real' as const) : ('imag' as const) } : null };
    })
    .filter((x): x is typeof x & { p: { id: string; name: string; kind: 'real' | 'imag' } } => !!x.p)
    .slice(0, 10);
  const mx = Math.max(1, ...L.map((x) => x.n));
  const pts = L.map((x, i) => {
    const a = i * 2.39996 + 0.6;
    const r = 175 - (x.n / mx) * 85;
    const slot = x.n / mx > 0.6 ? 1 : x.n / mx > 0.3 ? 2 : 3;
    return { x, px: cx + Math.sin(a) * r * 1.35, py: cy - Math.cos(a) * r * 0.95, slot, sz: 22 + (x.n / mx) * 12 };
  });
  const tap = (p: { id: string; name: string }) => s.open(`${s.e.name} + ${p.name}`, ids(s.here.filter((d) => d.people.includes(p.id))));
  return (
    <Card testID="mod-person-people">
      <ModuleHead title="Qui vient avec elle·lui" form="constellation" />
      <Legend
        items={[
          { label: 'trait doré = souvent ensemble', color: GOLD, line: 'solid', lineW: 2.4 },
          { label: 'plus près = plus souvent', color: '#cbbdfa', round: true },
        ]}
      />
      <Stage
        w={w}
        W={600}
        H={H}
        testID="person-people"
        svg={
          <G>
            {Array.from({ length: 40 }, (_, k) => (
              <Circle key={k} cx={hash('s' + k + s.e.id) * 600} cy={hash('t' + k + s.e.id) * H} r={(1.5 + hash('u' + k) * 1.5) / 2} fill={colors.text} fillOpacity={0.35} />
            ))}
            {pts.map((p) => (
              <Path key={p.x.k} d={`M${cx},${cy}L${p.px.toFixed(1)},${p.py.toFixed(1)}`} stroke={p.slot === 1 ? GOLD : '#cbbdfa'} strokeWidth={p.slot === 1 ? 2.4 : p.slot === 2 ? 1.4 : 0.8} strokeOpacity={p.slot === 1 ? 0.9 : 0.6} />
            ))}
          </G>
        }
      >
        {(k) => (
          <>
            {pts.map((p) => (
              <View key={p.x.k} style={StyleSheet.absoluteFill} pointerEvents="box-none">
                <Pressable onPress={() => tap(p.x.p)} accessibilityLabel={`${p.x.p.name} · ${plural(p.x.n, 'rêve', 'rêves')} ensemble`} style={{ position: 'absolute', left: p.px * k - p.sz / 2, top: p.py * k - p.sz / 2 }}>
                  <PersonMed e={p.x.p} size={p.sz} />
                </Pressable>
                <StageText x={p.px} y={p.py + 24} s={k} size={11} color={colors.muted} width={140} onPress={() => tap(p.x.p)}>
                  {`${short(p.x.p.name, 20)} · ${p.x.n}`}
                </StageText>
              </View>
            ))}
            <StageDot x={cx} y={cy} s={k} size={36} shape="star" color={GOLD} label={s.e.name} />
            <StageText x={cx} y={cy + 30} s={k} size={13} serif color={GOLD} width={200}>
              {short(s.e.name, 24)}
            </StageText>
            {!L.length && (
              <StageText x={cx} y={cy + 62} s={k} size={12} italic color={MUTE} width={260}>
                toujours seul·e avec toi
              </StageText>
            )}
          </>
        )}
      </Stage>
      <Phrase>{L[0] ? `${L[0].p.name} l’accompagne le plus souvent (${plural(L[0].n, 'rêve', 'rêves')}).` : ''}</Phrase>
    </Card>
  );
}

/** Icônes des trois mesures (les mêmes que dans l'onglet Sommeil). */
const NIGHT_IMG: AppIconName[] = ['qualite-4', 'energie-4', 'humeur-amour'];

/** Les nuits avec elle·lui — horloge polaire (qualité, énergie, humeur au réveil). */
function NightsModule({ w }: W) {
  const s = useSheet();
  const others = withoutPerson(s.cur, s.e.id);
  const rings = nightRings(s.here, others);
  const RC = [QCOL, ECOL, MOOD_COLORS[4]];
  const cx = 210;
  const cy = 180;
  const any = rings.some((r) => r.v !== null);
  return (
    <Card testID="mod-person-nights">
      <ModuleHead title="Les nuits avec elle·lui" form="horloge polaire" />
      <Legend
        items={[
          { label: 'anneau rempli = la moyenne des nuits avec elle·lui', color: QCOL },
          { label: 'trait bleu = tes autres nuits', color: HB, line: 'solid', lineW: 3 },
        ]}
      />
      {!any ? (
        <Empty>Aucune nuit notée avant vos rêves ensemble (il faut lier le rêve à sa nuit).</Empty>
      ) : (
        <Stage
          w={w}
          W={600}
          H={360}
          testID="person-nights"
          svg={
            <G transform={`translate(${cx},${cy})`}>
              {rings.map((r, k) => {
                const r1 = 160 - k * 44;
                const r0 = r1 - 30;
                const tick = r.hv !== null ? `M${P2(0, 0, r1 + 2, r.hv * Math.PI * 2).join(',')}L${P2(0, 0, r1 + 12, r.hv * Math.PI * 2).join(',')}` : '';
                return (
                  <G key={r.lab}>
                    <Path d={circlePath(0, 0, r1) + circlePath(0, 0, r0)} fill="#221d42" fillRule="evenodd" />
                    {r.v !== null && <Path d={r.v >= 0.999 ? circlePath(0, 0, r1) + circlePath(0, 0, r0) : arcPath(r0, r1, 0, Math.max(0.02, r.v * Math.PI * 2))} fill={RC[k]} fillRule="evenodd" />}
                    {!!tick && <Path d={tick} stroke={HB} strokeWidth={4} strokeLinecap="round" />}
                  </G>
                );
              })}
            </G>
          }
        >
          {(k) =>
            rings.map((r, i) => (
              <View key={r.lab} style={StyleSheet.absoluteFill} pointerEvents="none">
                <View style={{ position: 'absolute', left: 366 * k, top: 80 * k + i * 70 * k - 14 }}>
                  <AppIcon name={NIGHT_IMG[i]} size={26} />
                </View>
                <StageText x={400} y={80 + i * 70} s={k} anchor="start" size={15} color={RC[i]} width={190}>
                  {r.lab}
                </StageText>
                <StageText x={400} y={102 + i * 70} s={k} anchor="start" size={13} color={colors.muted} width={190}>
                  {`${r.v === null ? '—' : pct(r.v)} · d’habitude ${r.hv === null ? '—' : pct(r.hv)}`}
                </StageText>
              </View>
            ))
          }
        </Stage>
      )}
      <Phrase>{any ? 'Un anneau qui dépasse le trait bleu : ces nuits-là sont meilleures que d’habitude.' : ''}</Phrase>
    </Card>
  );
}

/** Quels genres de rêves avec elle·lui — bibliothèque. */
function GenresModule({ w }: W) {
  const s = useSheet();
  const items = countValues(s.here, (d) => d.genres);
  const mx = Math.max(1, ...items.map((x) => x[1]));
  const H = 230;
  const y = 200;
  const hBase = 120;
  let x = 40;
  const books = items.map(([k, n], i) => {
    const wd = 24 + Math.sqrt(n / mx) * 52;
    const hh = hBase - (i % 3) * 12 - hash(k) * 14;
    const b = { k, n, x, wd, hh, c: colorOf(GCOL, k, i) };
    x += wd + 4;
    return b;
  });
  const W0 = Math.max(600, x + 20);
  const lift = (k: string) => {
    const a = shareOf(s.here, (d) => d.genres.includes(k));
    const b = shareOf(s.cur, (d) => d.genres.includes(k));
    return b ? a / b : 0;
  };
  const topG = [...items].filter((x2) => x2[1] >= 2).sort((a, b) => lift(b[0]) - lift(a[0]))[0];
  return (
    <Card testID="mod-person-genres">
      <ModuleHead title="Quels genres de rêves avec elle·lui" form="bibliothèque" />
      <Legend items={[{ label: 'un livre = un genre (épaisseur = combien de rêves)', color: GOLD, round: true }]} />
      {!items.length ? (
        <Empty>Aucun genre noté dans vos rêves ensemble sur cette période.</Empty>
      ) : (
        <Stage
          w={w}
          W={W0}
          H={H}
          testID="person-genres"
          svg={
            <G>
              {books.map((b) => (
                <G key={b.k}>
                  <Rect x={b.x} y={y - b.hh} width={b.wd - 3} height={b.hh} rx={2} fill={b.c} />
                  <Rect x={b.x} y={y - b.hh} width={b.wd - 3} height={3} fill={GOLD} fillOpacity={0.55} />
                  <Rect x={b.x} y={y - 3} width={b.wd - 3} height={3} fill={GOLD} fillOpacity={0.55} />
                </G>
              ))}
              <Rect x={24} y={y} width={Math.max(300, x - 10)} height={8} fill="#5a4033" />
              <Rect x={24} y={y} width={Math.max(300, x - 10)} height={1} fill={GOLD} fillOpacity={0.5} />
            </G>
          }
        >
          {(k) => (
            <>
              <StageText x={30} y={y - hBase - 34} s={k} anchor="start" size={13} serif color={colors.muted} width={200}>
                Les genres
              </StageText>
              {books.map((b) => (
                <Pressable
                  key={b.k}
                  onPress={() => s.open(`${s.e.name} · ${b.k}`, ids(s.here.filter((d) => d.genres.includes(b.k))))}
                  accessibilityLabel={`${b.k} : ${plural(b.n, 'rêve', 'rêves')}`}
                  style={{ position: 'absolute', left: b.x * k, top: (y - b.hh) * k, width: (b.wd - 3) * k, height: b.hh * k, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}
                >
                  <View style={{ width: b.hh * k, alignItems: 'center', transform: [{ rotate: '-90deg' }] }}>
                    <Text numberOfLines={1} style={{ fontSize: 11 * Math.max(0.8, k), letterSpacing: 0.6, color: b.c === GOLD || b.c === '#e8c48f' ? '#2a2238' : '#fffaf0', fontFamily: fonts.body }}>{`${b.k} · ${b.n}`}</Text>
                  </View>
                </Pressable>
              ))}
            </>
          )}
        </Stage>
      )}
      <Phrase>{topG && lift(topG[0]) >= 1.3 ? `Avec ${low(s.e.name)}, tes rêves sont plus souvent « ${topG[0]} » (×${String(Math.round(lift(topG[0]) * 10) / 10).replace('.', ',')}).` : items.length ? 'Une bibliothèque de vos rêves ensemble, rangée par genre.' : ''}</Phrase>
    </Card>
  );
}

/** Quels types de rêves avec elle·lui — cent cases. */
function TypesModule({ w }: W) {
  const s = useSheet();
  const typesOf = (d: PDream) => (d.types.length ? d.types : ['Sans type']);
  const counts = countValues(s.here, typesOf).slice(0, 6);
  // Chaque rêve compte pour une case partagée entre ses types : 100 cases = vos rêves ensemble.
  const weight = new Map<string, number>();
  s.here.forEach((d) => {
    const ts = typesOf(d);
    ts.forEach((t) => weight.set(t, (weight.get(t) ?? 0) + 1 / ts.length));
  });
  const cells: string[] = [];
  counts.forEach(([k]) => {
    const nn = Math.round(((weight.get(k) ?? 0) / (s.here.length || 1)) * 100);
    for (let j = 0; j < nn; j++) cells.push(k);
  });
  while (cells.length > 100) cells.pop();
  const col = (k: string) => colorOf(TCOL, k, counts.findIndex((c) => c[0] === k));
  return (
    <Card testID="mod-person-types">
      <ModuleHead title="Quels types de rêves avec elle·lui" form="cent cases" />
      {!s.here.length ? (
        <Empty>Pas de rêve ensemble sur cette période.</Empty>
      ) : (
        <Stage
          w={w}
          W={600}
          H={Math.max(290, 40 + counts.length * 44)}
          testID="person-types"
          svg={
            <G>
              {cells.map((k, i) => (
                <Rect key={i} x={30 + (i % 10) * 24} y={30 + Math.floor(i / 10) * 24} width={20} height={20} rx={5} fill={col(k)} />
              ))}
              {counts.map(([k], i) => (
                <Rect key={k} x={323} y={53 + i * 44} width={14} height={14} rx={4} fill={col(k)} />
              ))}
            </G>
          }
        >
          {(k) =>
            counts.map(([t, n], i) => {
              const s2 = n / (s.here.length || 1);
              const g = shareOf(s.cur, (d) => typesOf(d).includes(t));
              const same = Math.abs(s2 - g) < 0.03;
              return (
                <View key={t} style={StyleSheet.absoluteFill} pointerEvents="box-none">
                  <StageText x={346} y={53 + i * 44} s={k} anchor="start" size={13} color={colors.text} width={250} onPress={() => s.open(`${s.e.name} · ${t}`, ids(s.here.filter((d) => typesOf(d).includes(t))))}>
                    {`${t} · ${pct(s2)}`}
                  </StageText>
                  <StageText x={346} y={70 + i * 44} s={k} anchor="start" size={11} color={same ? MUTE : s2 > g ? GREEN : ROSE} width={250}>
                    {same ? 'comme d’habitude' : `${s2 > g ? '▲' : '▼'} d’habitude ${pct(g)}`}
                  </StageText>
                </View>
              );
            })
          }
        </Stage>
      )}
      <Phrase>{s.here.length ? 'Cent cases = vos rêves ensemble, rangés par type ; à droite, la comparaison avec tous tes rêves.' : ''}</Phrase>
    </Card>
  );
}

// =============================================================================================
// La page
// =============================================================================================

const MODULES = [TimeModule, MoodModule, WordsModule, PlacesModule, PeopleModule, NightsModule, GenresModule, TypesModule, DreamsModule];

export function PersonSheetPage(props: {
  id: string;
  width: number;
  phone: boolean;
  kind: PeriodKind;
  range: DateRange;
  prev: DateRange | null;
  today: string;
  dreams: SDream[];
  nights: XNight[];
  places: Place[];
  people: Person[];
  open: (title: string, ids: string[]) => void;
  openDream: (id: string) => void;
}) {
  const person = props.people.find((p) => p.id === props.id && !p.deleted);
  if (!person) return null;
  const all = prepPlaceDreams(props.dreams, props.nights);
  const people = prepPeople(props.people, all);
  const places = prepPlaces(props.places, all);
  const inR = (r: DateRange) => (d: PDream) => d.date >= r.start && d.date <= r.end;
  const cur = all.filter(inR(props.range));
  const ctx: SheetCtxT = {
    who: 'people',
    e: people.get(person.id)!,
    st: personStats(cur, people),
    idsOf: (d) => d.people,
    kind: props.kind,
    range: props.range,
    prev: props.prev,
    today: props.today,
    cur,
    here: withPerson(cur, person.id),
    allHere: withPerson(all, person.id),
    prevDreams: props.prev ? all.filter(inR(props.prev)) : null,
    places,
    rawById: new Map(props.places.map((p) => [p.id, p])),
    people: new Map(props.people.map((p) => [p.id, p])),
    home: null,
    phone: props.phone,
    open: props.open,
    openDream: props.openDream,
  };
  const twoCols = !props.phone && props.width >= 900;
  const colW = twoCols ? (props.width - 18) / 2 : props.width;
  return (
    <SheetCtx.Provider value={ctx}>
      <View style={{ gap: 18 }} testID="person-sheet">
        <SheetKpis />
        <Cameo key={person.id} p={person} />
        <Mosaic cols={twoCols ? 2 : 1} colW={colW} gap={18} layoutKey={`psheet|${person.id}|${props.kind}|${props.range.start}|${Math.round(props.width)}`} testID="person-sheet-mosaic">
          {MODULES.map((M, i) => (
            <M key={i} w={colW - 40} />
          ))}
        </Mosaic>
      </View>
    </SheetCtx.Provider>
  );
}

const styles = StyleSheet.create({
  cameo: { flexDirection: 'row', gap: 22, alignItems: 'center', padding: 22, borderRadius: 18, backgroundColor: DARK, borderWidth: 1, borderColor: colors.borderSoft },
  nameLabel: { fontFamily: fonts.body, fontSize: 11, letterSpacing: 2.2, color: colors.muted },
  nameInput: { width: '100%', borderBottomWidth: 1, borderStyle: 'dashed', borderColor: '#5a5380', color: '#fffaf0', fontFamily: fonts.display, fontSize: 36, lineHeight: 42, paddingVertical: 2, outlineStyle: 'none' } as object,
  kindTxt: { fontFamily: fonts.body, fontSize: 13, letterSpacing: 1 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginTop: 6 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: '#100e22bb', borderWidth: 1 },
  badgeText: { fontFamily: fonts.body, fontSize: 12 },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 10, backgroundColor: '#100e22cc', borderWidth: 1, borderColor: GOLD + '88' },
  editBtnOn: { backgroundColor: GOLD, borderColor: GOLD },
  editBtnText: { fontFamily: fonts.body, fontSize: 14, color: GOLD },
  editPanel: { gap: 12, paddingVertical: 16, paddingHorizontal: 18, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  iconSearch: { flex: 1, minWidth: 160, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: colors.border, color: colors.text, fontFamily: fonts.body, fontSize: 14, outlineStyle: 'none' } as object,
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  iconCell: { width: 36, height: 36, borderRadius: 10, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  iconCellOn: { backgroundColor: GOLD + '33', borderColor: GOLD, borderWidth: 1.5 },
});
