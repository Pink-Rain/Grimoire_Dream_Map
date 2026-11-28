/**
 * Mosaïque (façon « masonry ») : deux colonnes indépendantes, chaque module garde sa propre hauteur.
 * Chaque module va dans la colonne la plus courte. La répartition n'est recalculée que quand `layoutKey`
 * change (onglet, période, largeur) : ouvrir un croisement ne fait pas sauter les modules d'une colonne à
 * l'autre, seule leur position verticale suit. Les modules sont placés en absolu dans un même parent, donc
 * ils ne sont jamais démontés (leurs réglages restent).
 */
import { Children, useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

export function Mosaic(props: { cols: 1 | 2; colW: number; gap: number; layoutKey: string; children: ReactNode; testID?: string }) {
  const items = Children.toArray(props.children);
  const heights = useRef<number[]>([]);
  const [, bump] = useState(0);
  const [plan, setPlan] = useState<{ key: string; col: number[] } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const replan = () => {
    const tops = [0, 0];
    const col = items.map((_, i) => {
      const c = tops[0] <= tops[1] ? 0 : 1;
      tops[c] += (heights.current[i] ?? 0) + props.gap;
      return c;
    });
    setPlan({ key: props.layoutKey, col });
  };
  const schedule = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(replan, 120);
  };
  useEffect(() => {
    if (props.cols === 2) schedule();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.layoutKey, props.cols, items.length]);

  if (props.cols === 1)
    return (
      <View style={{ gap: props.gap }} testID={props.testID}>
        {items}
      </View>
    );

  const col = plan && plan.col.length === items.length ? plan.col : items.map((_, i) => i % 2);
  const tops = [0, 0];
  const pos = items.map((_, i) => {
    const c = col[i];
    const top = tops[c];
    tops[c] += (heights.current[i] ?? 0) + props.gap;
    return { left: c * (props.colW + props.gap), top };
  });
  const measured = items.every((_, i) => heights.current[i] !== undefined);
  return (
    <View style={{ height: Math.max(0, Math.max(tops[0], tops[1]) - props.gap), opacity: measured ? 1 : 0 }} testID={props.testID}>
      {items.map((it, i) => (
        <View
          key={i}
          style={{ position: 'absolute', width: props.colW, left: pos[i].left, top: pos[i].top }}
          onLayout={(e) => {
            const h = e.nativeEvent.layout.height;
            if (heights.current[i] === h) return;
            heights.current[i] = h;
            bump((v) => v + 1);
            if (!plan || plan.key !== props.layoutKey) schedule();
          }}
        >
          {it}
        </View>
      ))}
    </View>
  );
}
