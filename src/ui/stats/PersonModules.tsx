/**
 * Onglet « Personnes » des statistiques, vue « Tout » (la fiche d'une personne viendra plus tard : la personne la
 * prépare). D'après la page validée (canevas « Statistiques », « Personnes · page validée (« Tout ») — DA de Sommeil »,
 * composant Personnes.dc.html). Ordre : chiffres clés (3 par rangée), puis la mosaïque : qui revient le plus
 * (hémicycle), vraies et imaginaires (dans le temps, puis haltères), nouveaux visages et retours (frise), qui apparaît
 * avec qui (constellation), l'humeur (podium), lucidité et clarté (nuage), le réveil (papillon), les émotions (fleurs),
 * les couleurs (nuancier), genre / type / météo / moment / étiquettes (bulles), les nuits où ils viennent (quadrants).
 * Les modules communs avec les lieux sont ceux de PlaceModules.tsx (contexte `who: 'people'`).
 * Calculs : src/stats/personStats.ts (+ placeStats.ts pour les modules communs).
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { G, Path, Rect } from 'react-native-svg';
import type { Person } from '../../data/types';
import type { XNight } from '../../stats/crossStats';
import { LUCIDITY_SHORT, type SDream } from '../../stats/dreamStats';
import { addDays, dayMs, MONTHS_SHORT, previousName, type DateRange, type PeriodKind } from '../../stats/periods';
import { faceEvents, kindDiff, kindShares, nightQuad, personKpis, personStats, prepPeople, RETURN_DAYS } from '../../stats/personStats';
import { bucketsOf, DAY, few, prepPlaceDreams, type PDream, type PPlace, type PStat } from '../../stats/placeStats';
import { AppIcon, type AppIconName } from '../AppIcon';
import { Txt, type PressState } from '../components';
import { CLARITY_LEVELS, colors, fonts, MOOD_GRID, SLEEP_QUALITY, WAKE_ENERGY } from '../theme';
import { GOLD, KIND_COLORS, Stage, StageDot, StageText } from './charts';
import { Card, Empty, fmt1, Hint, Legend, ModuleHead, Phrase, SmallCaps } from './kit';
import { Mosaic } from './Mosaic';
import { ConstModule, FlowersModule, LucClaModule, OthersModule, PersonMed, PlaceCtx, PodiumModule, SwatchModule, usePlace, WakeModule, type PlaceCtxT } from './PlaceModules';

const MUTE = colors.faint;
const ROSE = '#e39aa8';
const GREEN = '#7fc7a8';
const PCOL = ['#e8a96c', '#ab9ae8', '#7fc7a8', '#e39aa8'];
type W = { w: number };

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const short = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const pct = (v: number) => `${Math.round(v * 100)} %`;
const low = (s: string) => s.replace(/^(La |Le |Les |L’)/, (z) => z.toLowerCase());
const ids = (x: PStat) => x.ds.map((d) => d.id);
const dstr = (t: number) => {
  const d = new Date(t);
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
const span = (j: number) => (j < 45 ? `${j} j` : j < 540 ? `${Math.round(j / 30.4)} mois` : `${fmt1(j / 365)} ans`);
const hash = (s: string) => {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
};
/** Courbe douce passant par les points (comme dans la maquette). */
function curve(p: number[][]): string {
  if (!p.length) return '';
  let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] ?? p[i];
    const p1 = p[i];
    const p2 = p[i + 1];
    const p3 = p[i + 2] ?? p2;
    d += `C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)},${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)},${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}
const band = (up: number[][], lo: number[][]) => curve(up) + 'L' + curve([...lo].reverse()).slice(1) + 'Z';

// =============================================================================================
// Chiffres clés
// =============================================================================================

function PersonKpis(props: { people: Map<string, PPlace> }) {
  const s = usePlace();
  const k = personKpis(s.cur, s.prevDreams, props.people, s.range, s.prev);
  const pn = previousName(s.kind, s.prev);
  const dl = (a: number, b: number | null, mode: 'n' | 'pct' | 'dec' = 'n') => {
    if (b === null) return null;
    const d = a - b;
    if (Math.abs(d) < (mode === 'pct' ? 0.01 : mode === 'dec' ? 0.05 : 0.5)) return { text: `= vs ${pn}`, color: MUTE };
    return { text: `${d > 0 ? '▲' : '▼'} ${mode === 'pct' ? `${Math.round(Math.abs(d) * 100)} pts` : mode === 'dec' ? fmt1(Math.abs(d)) : Math.round(Math.abs(d))} vs ${pn}`, color: d > 0 ? GREEN : ROSE };
  };
  const tiles: { title: string; value: string; image?: AppIconName; sub: { text: string; color: string } | null }[] = [
    { title: 'PERSONNES CROISÉES', value: String(k.met), image: 'compte-personnes', sub: dl(k.met, k.prevMet) },
    { title: 'NOUVELLES', value: String(k.news), image: 'nouvelle-personne', sub: dl(k.news, k.prevNews) ?? { text: 'jamais vues avant', color: MUTE } },
    { title: 'RÊVES AVEC QUELQU’UN', value: pct(k.withAny), image: 'reve-avec-quelquun', sub: dl(k.withAny, k.prevWithAny, 'pct') },
    { title: 'IMAGINAIRES', value: pct(k.imagShare), image: 'imaginaire', sub: dl(k.imagShare, k.prevImagShare, 'pct') },
    { title: 'LA PLUS PRÉSENTE', value: k.top ? short(k.top.e.name, 22) : '—', image: 'le-plus', sub: k.top ? { text: plural(k.top.n, 'rêve', 'rêves'), color: MUTE } : null },
    { title: 'PAR RÊVE', value: fmt1(k.perDream), image: 'par-reve', sub: dl(k.perDream, k.prevPerDream, 'dec') ?? { text: 'personnes en moyenne', color: MUTE } },
  ];
  return (
    <View style={styles.kpis} testID="people-kpis">
      {tiles.map((t) => (
        <View key={t.title} style={[styles.kpi, { flexBasis: s.phone ? '45%' : '14%' }]}>
          <SmallCaps>{t.title}</SmallCaps>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {!!t.image && <AppIcon name={t.image} size={32} />}
            <Text style={[styles.kpiValue, { flexShrink: 1 }, t.value.length > 12 && { fontSize: 22, lineHeight: 28 }]} numberOfLines={2}>
              {t.value}
            </Text>
          </View>
          {!!t.sub?.text && (
            <Txt size={14} style={{ color: t.sub.color }}>
              {t.sub.text}
            </Txt>
          )}
        </View>
      ))}
    </View>
  );
}

// =============================================================================================
// Les modules propres aux personnes
// =============================================================================================

/** Qui revient le plus — hémicycle (l'assemblée de tes rêves : vraies à gauche, imaginaires à droite). */
function HemiModule({ w }: W) {
  const s = usePlace();
  const list = [...s.st].sort((a, b) => (a.e.kind === b.e.kind ? b.n - a.n : a.e.kind === 'real' ? -1 : 1));
  const N = list.length;
  const W0 = 540;
  const H = 312;
  const cx = 270;
  const cy = 282;
  const radii = (R: number) => Array.from({ length: R }, (_, k) => 112 + (k * 150) / Math.max(1, R - 1));
  let rows = 2;
  while (rows < 7 && radii(rows).reduce((a, r) => a + Math.floor((Math.PI * r) / 26), 0) < N) rows++;
  const rs = radii(rows);
  const tot = rs.reduce((a, r) => a + r, 0);
  const seats: { a: number; x: number; y: number }[] = [];
  rs.forEach((r) => {
    const k = Math.max(1, Math.round((N * r) / tot));
    for (let j = 0; j < k; j++) {
      const a = -Math.PI / 2 + (k === 1 ? Math.PI / 2 : (j * Math.PI) / (k - 1));
      seats.push({ a, x: cx + r * Math.sin(a), y: cy - r * Math.cos(a) });
    }
  });
  seats.sort((p, q) => p.a - q.a);
  const mx = Math.max(1, ...list.map((x) => x.n));
  const sz = Math.min(22, Math.max(13, 400 / Math.max(N, 18)));
  const nr = list.filter((x) => x.e.kind === 'real').length;
  return (
    <Card testID="mod-people-hemi">
      <ModuleHead title="Qui revient le plus" form="hémicycle" />
      <Legend
        items={[
          { label: 'vraie personne', color: KIND_COLORS.real, round: true },
          { label: 'personnage imaginaire', color: KIND_COLORS.imag, ring: true },
          { label: 'plus vif = plus souvent', color: GOLD, round: true },
        ]}
      />
      {!N ? (
        <Empty>Personne dans tes rêves sur cette période.</Empty>
      ) : (
        <>
          <Stage w={w} W={W0} H={H} testID="people-hemi">
            {(k) => (
              <>
                {list.map((x, i) => {
                  const p = seats[Math.min(seats.length - 1, Math.round((i * (seats.length - 1)) / Math.max(1, N - 1)))];
                  return (
                    <StageDot
                      key={x.e.id}
                      x={p.x}
                      y={p.y}
                      s={k}
                      size={sz}
                      shape={x.e.kind === 'real' ? 'circle' : 'ring'}
                      color={KIND_COLORS[x.e.kind]}
                      fill="transparent"
                      opacity={0.35 + 0.65 * Math.sqrt(x.n / mx)}
                      label={`${x.e.name} · ${plural(x.n, 'rêve', 'rêves')}`}
                      onPress={() => s.open(x.e.name, ids(x))}
                    />
                  );
                })}
                <StageText x={cx} y={cy - 58} s={k} size={44} serif color={colors.text} width={160}>
                  {N}
                </StageText>
                <StageText x={cx} y={cy - 24} s={k} size={14} color={colors.muted} width={200}>
                  {N > 1 ? 'personnes croisées' : 'personne croisée'}
                </StageText>
                <StageText x={8} y={cy + 22} s={k} anchor="start" size={15} serif color={KIND_COLORS.real} width={180}>
                  {`${nr} vraie${nr > 1 ? 's' : ''}`}
                </StageText>
                <StageText x={532} y={cy + 22} s={k} anchor="end" size={15} serif color={KIND_COLORS.imag} width={180}>
                  {`${N - nr} imaginaire${N - nr > 1 ? 's' : ''}`}
                </StageText>
              </>
            )}
          </Stage>
          <View style={styles.cells}>
            {s.st.slice(0, 6).map((x, i) => (
              <Pressable key={x.e.id} onPress={() => s.open(x.e.name, ids(x))} style={({ hovered }: PressState) => [styles.cell, { flexBasis: s.phone || w < 420 ? '47%' : '31%' }, hovered && { backgroundColor: colors.surfaceHover }]}>
                <PersonMed e={x.e} size={30} />
                <Txt size={14} numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
                  {`${i + 1}. ${x.e.name}`}
                </Txt>
                <Text style={styles.cellN}>{x.n}</Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
      <Phrase>{N ? `L’assemblée de tes rêves : ${N} siège${N > 1 ? 's' : ''}, ${nr} vraie${nr > 1 ? 's' : ''} personne${nr > 1 ? 's' : ''} à gauche, ${N - nr} imaginaire${N - nr > 1 ? 's' : ''} à droite ; ${s.st[0].e.name} au premier rang.` : ''}</Phrase>
    </Card>
  );
}

const KD: { k: 'real' | 'mix' | 'imag'; label: string; color: string }[] = [
  { k: 'real', label: 'seulement des vraies', color: KIND_COLORS.real },
  { k: 'mix', label: 'les deux', color: GOLD },
  { k: 'imag', label: 'seulement des imaginaires', color: KIND_COLORS.imag },
];

/** Vraies personnes et imaginaires — dans le temps (parts des rêves avec quelqu'un, tranche après tranche). */
function KindTimeModule({ w, people }: W & { people: Map<string, PPlace> }) {
  const s = usePlace();
  const bk = bucketsOf(s.kind, s.range, s.today);
  const sh = kindShares(s.cur, people, bk);
  const nb = bk.length;
  const X = (i: number) => 46 + (nb > 1 ? (i * 470) / (nb - 1) : 235);
  const Y = (v: number) => 250 - v * 220;
  let base = bk.map(() => 0);
  const bands = KD.map((kd) => {
    const top = base.map((b, i) => b + sh[i][kd.k]);
    const d = band(
      top.map((v, i) => [X(i), Y(v)]),
      base.map((v, i) => [X(i), Y(v)]),
    );
    const mid = Math.floor(nb / 2);
    const lab = sh[mid] && sh[mid][kd.k] > 0.12 ? { x: X(mid), y: Y(base[mid] + sh[mid][kd.k] / 2), t: pct(sh[mid][kd.k]) } : null;
    base = top;
    return { kd, d, lab };
  });
  const share = (ds: PDream[] | null) => {
    if (!ds) return null;
    const r = kindShares(ds, people, [{ start: '0000-01-01', end: '9999-12-31' }])[0];
    return r.n ? r.imag : null;
  };
  const cur0 = share(s.cur);
  const prev0 = share(s.prevDreams);
  const any = sh.some((x) => x.n > 0);
  return (
    <Card testID="mod-people-kindtime">
      <ModuleHead title="Vraies personnes et imaginaires" form="dans le temps" />
      <Legend items={KD.map((kd) => ({ label: kd.label, color: kd.color }))} />
      {!any || nb < 2 ? (
        <Empty>Pas assez de rêves avec quelqu’un sur cette période.</Empty>
      ) : (
        <Stage
          w={w}
          W={540}
          H={290}
          testID="people-kindtime"
          svg={
            <G>
              {bands.map((b) => (
                <Path key={b.kd.k} d={b.d} fill={b.kd.color} fillOpacity={0.88} />
              ))}
            </G>
          }
        >
          {(k) => (
            <>
              {bands.map((b) =>
                b.lab ? (
                  <StageText key={b.kd.k} x={b.lab.x} y={b.lab.y} s={k} size={14} bold color="#1b1022" width={60}>
                    {b.lab.t}
                  </StageText>
                ) : null,
              )}
              {bk.map((b, i) =>
                nb <= 12 || i % 2 === 0 ? (
                  <StageText key={b.start} x={X(i)} y={270} s={k} size={11} color={MUTE} width={60}>
                    {b.lab}
                  </StageText>
                ) : null,
              )}
              <StageText x={38} y={Y(1)} s={k} anchor="end" size={11} color={MUTE} width={40}>
                100 %
              </StageText>
              <StageText x={38} y={Y(0)} s={k} anchor="end" size={11} color={MUTE} width={40}>
                0
              </StageText>
            </>
          )}
        </Stage>
      )}
      <Phrase>{cur0 !== null ? `Rêves rien qu’avec des imaginaires : ${pct(cur0)} sur la période${prev0 !== null ? ` (${pct(prev0)} la période d’avant)` : ''}.` : ''}</Phrase>
    </Card>
  );
}

/** Vraies personnes et imaginaires — quelle différence (haltères). */
function KindDiffModule({ people }: W & { people: Map<string, PPlace> }) {
  const s = usePlace();
  const k = kindDiff(s.cur, people);
  const rows: { lab: string; sub: string; v: { real: number | null; imag: number | null }; lo: number; hi: number }[] = [
    { lab: 'Humeur du rêve', sub: `${MOOD_GRID[0].label} → ${MOOD_GRID[5].label}`, v: k.mood, lo: 0, hi: 5 },
    { lab: 'Lucidité', sub: `${LUCIDITY_SHORT[0].toLowerCase()} → ${LUCIDITY_SHORT[5].toLowerCase()}`, v: k.lucid, lo: 0, hi: 5 },
    { lab: 'Clarté', sub: `${CLARITY_LEVELS[0].label.toLowerCase()} → ${CLARITY_LEVELS[4].label.toLowerCase()}`, v: k.clarity, lo: 1, hi: 5 },
    { lab: 'Énergie au réveil', sub: `${WAKE_ENERGY[0].label} → ${WAKE_ENERGY[4].label}`, v: k.energy, lo: 1, hi: 5 },
  ];
  const dlu = k.lucid.real !== null && k.lucid.imag !== null ? k.lucid.imag - k.lucid.real : 0;
  const X = (v: number, lo: number, hi: number) => `${((v - lo) / (hi - lo)) * 100}%` as const;
  return (
    <Card testID="mod-people-kinddiff">
      <ModuleHead title="Vraies personnes et imaginaires" form="quelle différence" />
      <Legend
        items={[
          { label: `rêves avec seulement des vraies personnes (${k.nReal})`, color: KIND_COLORS.real, round: true },
          { label: `avec seulement des imaginaires (${k.nImag})`, color: KIND_COLORS.imag, round: true },
        ]}
      />
      {!k.nReal || !k.nImag ? (
        <Empty>Il faut des rêves avec seulement des vraies personnes et d’autres avec seulement des imaginaires.</Empty>
      ) : (
        <View style={{ gap: 16 }}>
          {rows.map((r) => {
            const a = r.v.real;
            const b = r.v.imag;
            const d = a !== null && b !== null ? b - a : null;
            return (
              <View key={r.lab} style={styles.dbRow}>
                <View style={{ width: s.phone ? 110 : 150 }}>
                  <Txt size={15}>{r.lab}</Txt>
                  <Txt faint size={12}>
                    {r.sub}
                  </Txt>
                </View>
                <View style={{ flex: 1, height: 28 }}>
                  <View style={styles.dbLine} />
                  {a !== null && b !== null && <View style={[styles.dbBar, { left: X(Math.min(a, b), r.lo, r.hi), width: `${(Math.abs(a - b) / (r.hi - r.lo)) * 100}%` }]} />}
                  {a !== null && <View accessibilityLabel={`vraies : ${fmt1(a)}`} style={[styles.dbDot, { left: X(a, r.lo, r.hi), backgroundColor: KIND_COLORS.real }]} />}
                  {b !== null && <View accessibilityLabel={`imaginaires : ${fmt1(b)}`} style={[styles.dbDot, { left: X(b, r.lo, r.hi), backgroundColor: KIND_COLORS.imag }]} />}
                </View>
                <Txt size={14} style={{ width: 70, textAlign: 'right', color: d === null || Math.abs(d) < 0.1 ? MUTE : colors.muted }}>
                  {d === null ? '—' : `${d >= 0 ? '▲ +' : '▼ −'}${fmt1(Math.abs(d))}`}
                </Txt>
              </View>
            );
          })}
        </View>
      )}
      <Phrase>
        {!k.nReal || !k.nImag
          ? ''
          : dlu > 0.15
            ? 'Avec des personnages imaginaires, tes rêves sont nettement plus lucides.'
            : dlu < -0.15
              ? 'Avec de vraies personnes, tes rêves sont nettement plus lucides.'
              : 'Vraies ou imaginaires : peu de différence de lucidité sur cette période.'}
      </Phrase>
    </Card>
  );
}

/** Nouveaux visages, retours et absences — frise (arrivées au-dessus, retours en dessous). */
function FacesModule({ w, people }: W & { people: Map<string, PPlace> }) {
  const s = usePlace();
  const { news, rets } = faceEvents(people, s.range);
  const W0 = 600;
  const H = 400;
  const t0 = dayMs(s.range.start);
  const t1 = Math.min(dayMs(s.range.end), dayMs(s.today)) + DAY;
  const X = (t: number) => 34 + ((t - t0) / Math.max(DAY, t1 - t0)) * 532;
  const Y0 = 200;
  const ticks: [number, string][] = [];
  if (s.kind === '30')
    for (let i = 0; i < 5; i++) {
      const d = addDays(s.range.start, i * 7);
      ticks.push([dayMs(d), String(Number(d.slice(8)))]);
    }
  else if (s.kind === 'all')
    for (let y = Number(s.range.start.slice(0, 4)); y <= Number(s.today.slice(0, 4)); y++) {
      ticks.push([dayMs(`${y}-01-01`), String(y)]);
      ticks.push([dayMs(`${y}-07-01`), `juil. ${String(y).slice(2)}`]);
    }
  else bucketsOf(s.kind, s.range, s.today).forEach((b, i) => (s.kind === '6m' || i % 2 === 0) && ticks.push([dayMs(b.start), b.lab]));
  const K = s.kind === '30' ? 99 : s.kind === '6m' ? 8 : 6;
  const bigU = new Set([...news].sort((a, b) => b.e.dates.length - a.e.dates.length).slice(0, K));
  const bigD = new Set([...rets].sort((a, b) => b.gap - a.gap).slice(0, K));
  const LV = [62, 104, 146];
  type Mark = { key: string; e: PPlace; x: number; y: number; big: boolean; lab: string; right: boolean; c: string; tip: string; dir: number };
  const marks: Mark[] = [];
  const place = (list: { e: PPlace; t: number; gap?: number }[], big: Set<unknown>, dir: number, c: string) => {
    const rowsUsed: [number, number][][] = LV.map(() => []);
    list.forEach((x, i) => {
      const px = X(x.t);
      const tip = dir < 0 ? `première fois le ${dstr(x.t)}` : `revient après ${span(x.gap!)}`;
      const small = { key: `${dir}-${i}`, e: x.e, x: px, y: Y0 + dir * 22, big: false, lab: '', right: true, c, tip, dir };
      if (!big.has(x)) return marks.push(small);
      const lab = dir < 0 ? short(x.e.name, 16) : `${short(x.e.name, 12)} · ${span(x.gap!)}`;
      const wl = lab.length * 6.5 + 8;
      const right = px + 18 + wl < 592;
      const sp: [number, number] = right ? [px - 18, px + 18 + wl] : [px - 18 - wl, px + 18];
      const li = rowsUsed.findIndex((r) => r.every(([p, q]) => sp[1] < p - 4 || sp[0] > q + 4));
      if (li < 0) return marks.push(small);
      rowsUsed[li].push(sp);
      marks.push({ key: `${dir}-${i}`, e: x.e, x: px, y: Y0 + dir * LV[li], big: true, lab, right, c, tip, dir });
    });
  };
  place(news, bigU, -1, GOLD);
  place(rets, bigD, 1, GREEN);
  const tap = (m: Mark) => s.open(`${m.e.name} · ${m.tip}`, s.cur.filter((d) => d.people.includes(m.e.id)).map((d) => d.id));
  return (
    <Card testID="mod-people-faces">
      <ModuleHead title="Nouveaux visages, retours et absences" form={s.kind === '30' ? 'frise du mois' : 'frise'} />
      <Stage
        w={w}
        W={W0}
        H={H}
        testID="people-faces"
        svg={
          <G>
            <Rect x={30} y={Y0 - 1} width={540} height={2} fill={colors.border} />
            {marks
              .filter((m) => m.big)
              .map((m) => (
                <Rect key={m.key} x={m.x - 0.75} y={Math.min(Y0 + m.dir * 8, m.y - m.dir * 16)} width={1.5} height={Math.abs(m.y - m.dir * 16 - (Y0 + m.dir * 8))} fill={colors.border} />
              ))}
          </G>
        }
      >
        {(k) => (
          <>
            {ticks.map(([t, l]) =>
              t >= t0 && t <= t1 ? (
                <View key={l} pointerEvents="none" style={{ position: 'absolute', left: X(t) * k - 40, top: Y0 * k - 9, width: 80, alignItems: 'center' }}>
                  <Text style={styles.tick}>{l}</Text>
                </View>
              ) : null,
            )}
            {marks.map((m) =>
              m.big ? (
                <View key={m.key} style={StyleSheet.absoluteFill} pointerEvents="box-none">
                  <Pressable onPress={() => tap(m)} accessibilityLabel={`${m.e.name} · ${m.tip}`} style={{ position: 'absolute', left: m.x * k - 15, top: m.y * k - 15 }}>
                    <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#1d1940', borderWidth: 2, borderColor: m.c, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ color: m.c, fontFamily: fonts.display, fontSize: 15, lineHeight: 19 }}>{(m.e.name.trim()[0] ?? '?').toUpperCase()}</Text>
                    </View>
                  </Pressable>
                  <StageText x={m.right ? m.x + 20 : m.x - 20} y={m.y} s={k} anchor={m.right ? 'start' : 'end'} size={13} color={m.dir < 0 ? colors.text : colors.muted} width={170} onPress={() => tap(m)}>
                    {m.lab}
                  </StageText>
                </View>
              ) : (
                <StageDot key={m.key} x={m.x} y={m.y} s={k} size={9} color={m.c} label={`${m.e.name} · ${m.tip}`} onPress={() => tap(m)} />
              ),
            )}
            <StageText x={34} y={18} s={k} anchor="start" size={14} color={GOLD} width={300}>
              ▲ nouvelles personnes
            </StageText>
            <StageText x={34} y={386} s={k} anchor="start" size={14} color={GREEN} width={360}>
              {`▼ retours après ${Math.round(RETURN_DAYS / 30)} mois ou plus`}
            </StageText>
            {!news.length && !rets.length && (
              <StageText x={300} y={120} s={k} size={14} color={MUTE} italic width={420}>
                Ni nouvelle personne ni retour sur cette période.
              </StageText>
            )}
          </>
        )}
      </Stage>
      {s.kind !== '30' && (news.length > K || rets.length > K) && <Hint>Les petits points près du trait : les autres arrivées et retours.</Hint>}
      <Phrase>{`${s.kind === '30' ? 'Ce mois-ci' : 'Sur la période'} : ${plural(news.length, 'nouveau visage', 'nouveaux visages')}, ${plural(rets.length, 'retour', 'retours')}.`}</Phrase>
    </Card>
  );
}

/** Les nuits où ils viennent — quadrants durée × qualité (les 4 personnes les plus rêvées). */
function NightsQuadModule({ w }: W) {
  const s = usePlace();
  const { L, pts, gh, gq } = nightQuad(s.st, s.cur);
  const W0 = 600;
  const H = 420;
  const cx = 300;
  const cy = 200;
  const HW = 260;
  const HH = 170;
  const X = (h: number) => cx + ((h - gh) / 2.6) * HW;
  const Y = (q: number) => cy - ((q - gq) / 2.2) * HH;
  const quads: [number, number, string, string, number][] = [
    [cx + 3, cy - HH, GREEN, 'longues et bonnes', 0],
    [cx - HW, cy - HH, KIND_COLORS.imag, 'courtes mais bonnes', 1],
    [cx + 3, cy + 3, '#d48f52', 'longues mais agitées', 2],
    [cx - HW, cy + 3, ROSE, 'courtes et agitées', 3],
  ];
  const sc = pts.length > 250 ? 0.7 : pts.length > 120 ? 0.85 : 1;
  const best = L.map((x) => {
    const mine = pts.filter((p) => p.d.people.includes(x.e.id));
    return { x, n: mine.length, sc: mine.length ? mine.reduce((a, p) => a + (p.h - gh) / 2.6 + (p.q - gq) / 2.2, 0) / mine.length : -9 };
  })
    .filter((y) => !few(y.n))
    .sort((a, b) => b.sc - a.sc)[0];
  return (
    <Card testID="mod-people-nights">
      <ModuleHead title="Les nuits où ils viennent" form="quadrants durée × qualité" />
      <Legend items={[...L.map((x, i) => ({ label: x.e.name, color: PCOL[i], round: true })), { label: 'nuits sans elles', color: colors.border, round: true }]} />
      {!pts.length ? (
        <Empty>Aucune nuit notée (durée et qualité) avant les rêves de cette période.</Empty>
      ) : (
        <Stage
          w={w}
          W={W0}
          H={H}
          testID="people-nights"
          svg={
            <G>
              {quads.map(([x, y, c, , i]) => (
                <Rect key={i} x={x} y={y} width={HW - 3} height={HH - 3} rx={12} fill={c} fillOpacity={0.08} />
              ))}
              <Rect x={cx - HW} y={cy - 0.75} width={2 * HW} height={1.5} fill={colors.border} />
              <Rect x={cx - 0.75} y={cy - HH} width={1.5} height={2 * HH} fill={colors.border} />
            </G>
          }
        >
          {(k) => (
            <>
              {quads.map(([x, y, c, l, i]) => (
                <StageText key={i} x={x + (i % 2 ? 10 : HW - 13)} y={y + (i < 2 ? 16 : HH - 18)} s={k} anchor={i % 2 ? 'start' : 'end'} size={13} italic color={c} width={200}>
                  {l}
                </StageText>
              ))}
              {pts.map((p) => {
                const jx = (hash(p.d.id) - 0.5) * 16;
                const jy = (hash(p.d.id + 'y') - 0.5) * 0.8 * (HH / 2.2);
                const px = Math.max(cx - HW + 6, Math.min(cx + HW - 6, X(p.h) + jx));
                const py = Math.max(cy - HH + 6, Math.min(cy + HH - 6, Y(p.q) + jy));
                return (
                  <StageDot
                    key={p.d.id}
                    x={px}
                    y={py}
                    s={k}
                    size={(p.k < 0 ? 7 : 11) * sc}
                    color={p.k < 0 ? colors.border : PCOL[p.k]}
                    label={`${dstr(p.d.t)} · ${fmt1(p.h)} h · ${SLEEP_QUALITY[Math.max(0, Math.min(4, Math.round(p.q) - 1))].label.toLowerCase()}`}
                    onPress={() => s.open(dstr(p.d.t), [p.d.id])}
                  />
                );
              })}
              <StageText x={cx + HW} y={cy + HH + 18} s={k} anchor="end" size={12} color={MUTE}>
                plus long ▸
              </StageText>
              <StageText x={cx + 6} y={cy - HH - 12} s={k} anchor="start" size={12} color={MUTE} width={200}>
                ▴ meilleure qualité
              </StageText>
            </>
          )}
        </Stage>
      )}
      {!!pts.length && <Hint>Le centre = tes habitudes (durée et qualité moyennes).</Hint>}
      <Phrase>{best && best.sc > 0 ? `Les pastilles de ${low(best.x.e.name)} tombent surtout dans « longues et bonnes ».` : ''}</Phrase>
    </Card>
  );
}

// =============================================================================================
// La page « Tout »
// =============================================================================================

export function PeopleAllPage(props: {
  width: number;
  phone: boolean;
  kind: PeriodKind;
  range: DateRange;
  prev: DateRange | null;
  today: string;
  dreams: SDream[];
  nights: XNight[];
  people: Person[];
  open: (title: string, ids: string[]) => void;
}) {
  const all = prepPlaceDreams(props.dreams, props.nights);
  const people = prepPeople(props.people, all);
  const inR = (r: DateRange) => (d: PDream) => d.date >= r.start && d.date <= r.end;
  const cur = all.filter(inR(props.range));
  const ctx: PlaceCtxT = {
    kind: props.kind,
    range: props.range,
    prev: props.prev,
    today: props.today,
    cur,
    prevDreams: props.prev ? all.filter(inR(props.prev)) : null,
    places: people,
    st: personStats(cur, people),
    homes: [],
    home: null,
    setHomeId: () => {},
    phone: props.phone,
    open: props.open,
    who: 'people',
    idsOf: (d) => d.people,
  };
  const twoCols = !props.phone && props.width >= 900;
  const colW = twoCols ? (props.width - 18) / 2 : props.width;
  const w = colW - 40;
  return (
    <PlaceCtx.Provider value={ctx}>
      <View style={{ gap: 18 }} testID="people-all">
        <PersonKpis people={people} />
        <Mosaic cols={twoCols ? 2 : 1} colW={colW} gap={18} layoutKey={`people|${props.kind}|${props.range.start}|${Math.round(props.width)}`} testID="people-mosaic">
          <HemiModule w={w} />
          <KindTimeModule w={w} people={people} />
          <KindDiffModule w={w} people={people} />
          <FacesModule w={w} people={people} />
          <ConstModule w={w} />
          <PodiumModule w={w} />
          <LucClaModule w={w} />
          <WakeModule w={w} />
          <FlowersModule w={w} />
          <SwatchModule w={w} />
          <OthersModule w={w} />
          <NightsQuadModule w={w} />
        </Mosaic>
      </View>
    </PlaceCtx.Provider>
  );
}

const styles = StyleSheet.create({
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  kpi: { flexGrow: 1, flexShrink: 1, minWidth: 0, padding: 14, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft, gap: 6 },
  kpiValue: { color: colors.text, fontFamily: fonts.display, fontSize: 30, lineHeight: 34 },
  cells: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { flexGrow: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft },
  cellN: { fontFamily: fonts.display, fontSize: 20, color: GOLD },
  dbRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dbLine: { position: 'absolute', left: 0, right: 0, top: 13, height: 2, backgroundColor: colors.border },
  dbBar: { position: 'absolute', top: 11, height: 6, borderRadius: 3, backgroundColor: '#5a5380' },
  dbDot: { position: 'absolute', top: 4, width: 20, height: 20, marginLeft: -10, borderRadius: 10, borderWidth: 2, borderColor: colors.text },
  tick: { fontFamily: fonts.body, fontSize: 12, color: MUTE, backgroundColor: colors.paper, paddingHorizontal: 4 },
});
