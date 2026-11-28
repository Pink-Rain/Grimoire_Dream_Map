// Côtes du monde pour la carte (Natural Earth 1:10m, domaine public, via le paquet world-atlas) : seulement pour
// que la terre autour d'un VRAI lieu s'arrête à la vraie mer (Marseille a toujours la mer au sud). Jamais affichées
// comme fond de carte. Allégées (~600 m de précision, plus grossières près des pôles) et rangées en un texte base64
// compact : pour chaque contour : nombre de points (Int32), premier point en millièmes de degré (2 × Int32), puis
// les écarts : 2 × Int8, ou -128 suivi de 2 × Int16 quand l'écart est grand. Décodé par scripts/map/continents.js.

const TOLERANCE = 0.006; // degrés (~300 m)
const MIN_AREA = 0.0004; // degrés² : les îlots plus petits (~4 km²) sont ignorés

function decodeArcs(topo) {
  const [sx, sy] = topo.transform.scale;
  const [tx, ty] = topo.transform.translate;
  return topo.arcs.map((arc) => {
    let x = 0;
    let y = 0;
    return arc.map(([dx, dy]) => {
      x += dx;
      y += dy;
      return [x * sx + tx, y * sy + ty];
    });
  });
}

function ringPoints(arcs, indexes) {
  const out = [];
  for (const i of indexes) {
    const arc = i >= 0 ? arcs[i] : arcs[~i].slice().reverse();
    for (let k = out.length ? 1 : 0; k < arc.length; k++) out.push(arc[k]);
  }
  return out;
}

function simplify(points, tol) {
  if (points.length < 4) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = points[a];
    const [bx, by] = points[b];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1e-12;
    let worst = -1;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((points[i][0] - ax) * dy - (points[i][1] - ay) * dx) / len;
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (worst > tol) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

function area(points) {
  let s = 0;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) s += (points[j][0] - points[i][0]) * (points[j][1] + points[i][1]);
  return Math.abs(s / 2);
}

export function buildCoast(topo) {
  const arcs = decodeArcs(topo);
  const rings = [];
  const geoms = topo.objects.land.geometries ?? [topo.objects.land];
  for (const g of geoms) {
    const polys = g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : [];
    for (const poly of polys) for (const r of poly) rings.push(ringPoints(arcs, r));
  }
  const ints = [];
  let count = 0;
  for (const raw of rings) {
    if (area(raw) < MIN_AREA) continue;
    // Un contour est une boucle (premier point = dernier) : on le simplifie en deux moitiés.
    const mid = Math.floor(raw.length / 2);
    const polar = raw.every(([, y]) => Math.abs(y) > 60);
    const tol = polar ? TOLERANCE * 4 : TOLERANCE;
    const halves = simplify(raw.slice(0, mid + 1), tol).concat(simplify(raw.slice(mid), tol).slice(1));
    const pts = halves.map(([x, y]) => [Math.round(x * 1000), Math.round(y * 1000)]);
    // Écarts trop grands pour 16 bits : on ajoute des points intermédiaires.
    const fixed = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [px, py] = fixed[fixed.length - 1];
      const [x, y] = pts[i];
      const steps = Math.ceil(Math.max(Math.abs(x - px), Math.abs(y - py)) / 32000);
      for (let s = 1; s <= steps; s++) fixed.push([Math.round(px + ((x - px) * s) / steps), Math.round(py + ((y - py) * s) / steps)]);
    }
    if (fixed.length < 3) continue;
    ints.push(fixed);
    count += fixed.length;
  }
  const bytes = [];
  const i32 = (v) => {
    const b = Buffer.alloc(4);
    b.writeInt32LE(v);
    bytes.push(...b);
  };
  const i16 = (v) => {
    const b = Buffer.alloc(2);
    b.writeInt16LE(v);
    bytes.push(...b);
  };
  for (const r of ints) {
    i32(r.length);
    i32(r[0][0]);
    i32(r[0][1]);
    for (let i = 1; i < r.length; i++) {
      const dx = r[i][0] - r[i - 1][0];
      const dy = r[i][1] - r[i - 1][1];
      if (dx >= -127 && dx <= 127 && dy >= -127 && dy <= 127) bytes.push(dx & 255, dy & 255);
      else {
        bytes.push(128);
        i16(dx);
        i16(dy);
      }
    }
  }
  const buf = Buffer.from(bytes);
  return { b64: buf.toString('base64'), rings: ints.length, points: count };
}
