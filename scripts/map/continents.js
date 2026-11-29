/* Continents, îles et océans de la carte des rêves (style « E » validé par la personne : docs/maquettes/continents.html).
 * La terre n'existe que là où on a rêvé : chaque lieu dégage une flaque de terre, deux flaques proches se soudent.
 * Île = un fossé de mer autour ; Eau = creuse la terre. Mer étoilée avec lignes d'eau, terre d'aquarelle légère,
 * côte en trait d'or fin. Taches d'aquarelle des lieux coupées à la côte. Noms automatiques géographiques.
 * Dessiné dans une toile (canvas) sous les dessins des lieux, recalculée quand la vue change.
 * Utilisé par runtime.js : window.createContinents({ map, L, iconPx, hash, send, getMarkers, getSelectedId }). */
(function () {
  'use strict';

  var T = 0.5; // niveau de la côte
  var GEN = 0.8; // place de la terre autour de chaque lieu (réglage choisi par la personne : 80)
  var SIZE_METERS = [40, 200, 1000, 5000, 25000, 120000, 600000];
  /** Taille réelle (m), y compris entre deux tailles (même calcul que placeSizeMeters, src/data/types.ts). */
  function sizeM(level) {
    var l = Math.max(1, Math.min(7, +level || 3)), lo = SIZE_METERS[Math.floor(l) - 1], hi = SIZE_METERS[Math.ceil(l) - 1], t = l - Math.floor(l);
    return Math.exp(Math.log(lo) * (1 - t) + Math.log(hi) * t);
  }

  // ---------------------------------------------------------------- Petits outils
  function h2(x, y) {
    var s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
  }
  function vnoise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y) {
    return (vnoise(x / 70, y / 70) - 0.5) * 0.16 + (vnoise(x / 26 + 9, y / 26 + 3) - 0.5) * 0.09 + (vnoise(x / 11 + 4, y / 11 + 7) - 0.5) * 0.04;
  }
  function uniq(list) {
    return list.filter(function (v, i) { return v && list.indexOf(v) === i; });
  }
  // « de » devant un nom : de Paris, d'Occitanie, de la Cité de verre, du Palais d'ambre, de l'Île aux lanternes.
  // Pour un lieu imaginaire, le genre est deviné (on peut toujours renommer à la main).
  var FEM = ['tour', 'forêt', 'foret', 'cité', 'cite', 'mer', 'cabane', 'gare', 'montagne', 'vallée', 'ville', 'plage', 'maison', 'grotte', 'rue', 'place', 'route', 'école', 'église', 'chambre', 'cour', 'tente', 'clairière', 'citadelle'];
  function deName(name, proper) {
    var first = name.split(/[\s'’-]/)[0], low = first.toLowerCase();
    var vowel = /^[aeiouyàâéèêëîïôöûüh]/i.test(first);
    if (proper) return (vowel ? 'd’' : 'de ') + name;
    var art = name.match(/^(le|la|les) (.*)$/i), elided = name.match(/^l['’](.*)$/i);
    if (art) return { le: 'du ', la: 'de la ', les: 'des ' }[art[1].toLowerCase()] + art[2];
    if (elided) return 'de l’' + elided[1];
    if (vowel) return 'de l’' + name;
    var fem = FEM.indexOf(low) >= 0 || /(e|é|ée|ion|té|ure|ière|ette|esse|ance|ence)$/.test(low);
    return (fem ? 'de la ' : 'du ') + name;
  }
  var WATER_WORDS = /^(lac|mer|océan|ocean|golfe|baie|étang|etang|lagune|fjord|anse)\b/i;
  function mostDreamed(list) {
    return list.slice().sort(function (a, b) { return (b.dreams || 0) - (a.dreams || 0) || b.size - a.size || (a.name < b.name ? -1 : 1); })[0];
  }

  // ---------------------------------------------------------------- Vraies côtes (scripts/map/build-coast.mjs)
  var coastRings = null;
  function coast() {
    if (coastRings) return coastRings;
    coastRings = [];
    var b64 = window.COAST_B64;
    if (!b64) return coastRings;
    var bin = atob(b64), n = bin.length, u8 = new Uint8Array(n);
    for (var i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
    var dv = new DataView(u8.buffer), off = 0;
    while (off + 12 <= n) {
      var cnt = dv.getInt32(off, true), x = dv.getInt32(off + 4, true), y = dv.getInt32(off + 8, true);
      off += 12;
      var pts = new Float64Array(cnt * 2), minX = x, maxX = x, minY = y, maxY = y;
      pts[0] = x / 1000;
      pts[1] = y / 1000;
      for (var k = 1; k < cnt; k++) {
        var b = dv.getInt8(off);
        if (b === -128) {
          x += dv.getInt16(off + 1, true);
          y += dv.getInt16(off + 3, true);
          off += 5;
        } else {
          x += b;
          y += dv.getInt8(off + 1);
          off += 2;
        }
        pts[k * 2] = x / 1000;
        pts[k * 2 + 1] = y / 1000;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      coastRings.push({ pts: pts, minX: minX / 1000, maxX: maxX / 1000, minY: minY / 1000, maxY: maxY / 1000 });
    }
    return coastRings;
  }
  /** Ce point (vrai lieu) est-il sur la vraie terre ? */
  var pipCache = {};
  function realLandAt(lat, lon) {
    var key = lat.toFixed(4) + ',' + lon.toFixed(4);
    if (key in pipCache) return pipCache[key];
    var inside = false;
    coast().forEach(function (r) {
      if (lon < r.minX || lon > r.maxX || lat < r.minY || lat > r.maxY) return;
      var p = r.pts, n = p.length / 2;
      for (var i = 0, j = n - 1; i < n; j = i++) {
        var yi = p[i * 2 + 1], yj = p[j * 2 + 1];
        if (yi > lat !== yj > lat && lon < ((p[j * 2] - p[i * 2]) * (lat - yi)) / (yj - yi) + p[i * 2]) inside = !inside;
      }
    });
    if (Object.keys(pipCache).length > 5000) pipCache = {};
    pipCache[key] = inside;
    return inside;
  }

  window.createContinents = function (o) {
    var map = o.map, L = o.L;
    var pane = map.createPane('continents');
    pane.style.zIndex = 350;
    pane.style.pointerEvents = 'none';
    // Deux toiles : la nouvelle apparaît en fondu par-dessus l'ancienne (rien ne saute d'un coup).
    function sheet() {
      var cv = L.DomUtil.create('canvas', 'leaflet-zoom-animated', pane);
      cv.style.opacity = '0';
      cv.style.transition = 'opacity 0.25s ease';
      return { cv: cv, bounds: null, zoom: null };
    }
    var sheets = [sheet(), sheet()], cur = 0, canvas = sheets[0].cv;
    function reveal(sh) {
      var old = sheets[cur];
      cur = sheets.indexOf(sh);
      sh.cv.style.zIndex = '2';
      old.cv.style.zIndex = '1';
      sh.cv.style.opacity = '1';
      if (old !== sh) old.cv.style.opacity = '0'; // fondu enchaîné : l'ancienne s'efface pendant que la nouvelle apparaît
    }
    var areas = [];
    var labels = []; // noms dessinés (pour les toucher), en coordonnées de calque
    var stainCache = {};
    var pending = false;

    // Zoom sans animation (barre de zoom, pincement) : les toiles suivent en s'étirant, en attendant d'être redessinées.
    map.on('zoom', function () {
      if (map._animatingZoom) return;
      sheets.forEach(function (sh) {
        if (sh.bounds) L.DomUtil.setTransform(sh.cv, map.latLngToLayerPoint(sh.bounds.getNorthWest()), map.getZoomScale(map.getZoom(), sh.zoom));
      });
    });
    map.on('zoomanim', function (e) {
      sheets.forEach(function (sh) {
        if (!sh.bounds) return;
        L.DomUtil.setTransform(sh.cv, map._latLngBoundsToNewLayerBounds(sh.bounds, e.zoom, e.center).min, map.getZoomScale(e.zoom, sh.zoom));
      });
    });

    // Redessiné un court instant après le dernier mouvement (pendant un zoom à la molette, on attend la fin).
    var waitTimer = null;
    function schedule() {
      clearTimeout(waitTimer);
      waitTimer = setTimeout(function () {
        if (pending) return;
        pending = true;
        requestAnimationFrame(function () {
          pending = false;
          draw();
        });
      }, 70);
    }

    // ---------------------------------------------------------------- Le champ de terre
    function radiusPx(p, zoom, lat) {
      var mpp = (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (256 * Math.pow(2, zoom));
      var geo = (0.7 * sizeM(p.size)) / mpp;
      // Échelle réaliste (demande de la personne, comme Google Maps) : la terre et les lacs ont leur vraie taille, ils
      // rétrécissent et disparaissent quand on dézoome. (La mini-carte garde un minimum pour rester lisible.)
      return GEN * (o.mini ? Math.max(geo, 0.5 * o.iconPx(p.size, zoom)) : geo);
    }
    function collect(zoom) {
      var out = [], ms = o.getMarkers();
      for (var id in ms) {
        var c = ms[id];
        if (c.place.kind !== 'place') continue;
        var ll = c.marker.getLatLng();
        var lp = map.latLngToLayerPoint(ll);
        var terrain = c.place.terrain || 'land';
        var clip = !!c.place.real && terrain !== 'water' && !o.noCoast && realLandAt(ll.lat, ll.lng);
        out.push({ c: c, p: c.place, terrain: terrain, lp: lp, ll: ll, clip: clip, r: radiusPx(c.place, zoom, ll.lat) });
      }
      return out;
    }
    // Vraie terre sur la grille (0 = mer, 1 = terre), seulement s'il y a de vrais lieux.
    function realGrid(items, topLeft, gw, gh, cell, zoom) {
      if (!items.some(function (it) { return it.clip; })) return null;
      var rings = coast();
      if (!rings.length) return null;
      var origin = map.getPixelOrigin(), scale = 256 * Math.pow(2, zoom);
      var x0 = origin.x + topLeft.x, y0 = origin.y + topLeft.y;
      var nw = map.layerPointToLatLng(topLeft), se = map.layerPointToLatLng(topLeft.add([gw * cell, gh * cell]));
      var cv = layer(gw, gh), g = cv.getContext('2d');
      g.fillStyle = '#fff';
      g.filter = 'blur(1.2px)'; // côte adoucie : le tracé du monde est approximatif à l'échelle d'une ville
      g.beginPath();
      rings.forEach(function (r) {
        if (r.maxX < nw.lng || r.minX > se.lng || r.maxY < se.lat || r.minY > nw.lat) return;
        var p = r.pts, n = p.length / 2;
        for (var i = 0; i < n; i++) {
          var lon = p[i * 2], s = Math.max(-0.9999, Math.min(0.9999, Math.sin((p[i * 2 + 1] * Math.PI) / 180)));
          var px = (((lon + 180) / 360) * scale - x0) / cell, py = ((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * scale - y0) / cell;
          if (i) g.lineTo(px, py);
          else g.moveTo(px, py);
        }
        g.closePath();
      });
      g.fill('evenodd');
      var data = g.getImageData(0, 0, gw, gh).data, out = new Float32Array(gw * gh);
      for (var k = 0; k < out.length; k++) out[k] = data[k * 4 + 3] / 255;
      return out;
    }
    function computeField(items, topLeft, W, H, cell, zoom) {
      var gw = Math.ceil(W / cell) + 1, gh = Math.ceil(H / cell) + 1, n = gw * gh;
      var real = realGrid(items, topLeft, gw, gh, cell, zoom);
      function clipW(it, k) {
        return it.clip && real ? real[k] : 1;
      }
      var cont = new Float32Array(n), moatC = new Float32Array(n), wet = new Float32Array(n);
      var noise = new Float32Array(n).fill(NaN);
      // Les petites terres (à l'écran) ont des côtes moins tourmentées, sinon elles s'émietteraient.
      var calm = new Float32Array(n);
      var abs = topLeft.add(map.getPixelOrigin());
      function nz(k) {
        if (isNaN(noise[k])) {
          var i = k % gw, j = (k - i) / gw;
          noise[k] = fbm(abs.x + i * cell, abs.y + j * cell);
        }
        return noise[k];
      }
      function each(it, reach, fn) {
        var cx = (it.lp.x - topLeft.x) / cell, cy = (it.lp.y - topLeft.y) / cell, rr = (reach * it.r) / cell;
        var i0 = Math.max(0, Math.floor(cx - rr)), i1 = Math.min(gw - 1, Math.ceil(cx + rr));
        var j0 = Math.max(0, Math.floor(cy - rr)), j1 = Math.min(gh - 1, Math.ceil(cy + rr));
        for (var j = j0; j <= j1; j++) {
          var dy = (j - cy) * cell;
          for (var i = i0; i <= i1; i++) {
            var dx = (i - cx) * cell;
            fn(j * gw + i, dx * dx + dy * dy);
          }
        }
      }
      // Quand on dézoome, une île ou une eau peut se retrouver presque sur un lieu voisin : on ne creuse alors plus
      // (sinon tout disparaîtrait), on laisse les flaques se confondre.
      var lands = items.filter(function (it) { return it.terrain === 'land' || it.terrain === 'shore'; });
      var isles = items.filter(function (it) { return it.terrain === 'island'; });
      function smooth(a, b, x) {
        var t = Math.max(0, Math.min(1, (x - a) / (b - a)));
        return t * t * (3 - 2 * t);
      }
      // (comparé au rayon de l'île elle-même : en gros zoom, une ville voisine a un rayon immense à l'écran, et la
      // comparer à ce rayon empêchait l'île de se détacher.)
      function room(it, others) {
        var best = 1;
        others.forEach(function (o2) {
          if (o2 === it) return;
          best = Math.min(best, smooth(0.5, 1.2, it.lp.distanceTo(o2.lp) / it.r));
        });
        return best;
      }
      items.forEach(function (it) {
        var r2 = it.r * it.r;
        if (it.terrain === 'land' || it.terrain === 'shore') {
          var big = Math.min(1, it.r / 70);
          each(it, 2.6, function (k, d2) {
            var g0 = Math.exp(-d2 / r2) * clipW(it, k);
            cont[k] += g0;
            calm[k] += g0 * big;
          });
        }
        else if (it.terrain === 'island') {
          var m2 = r2 * 1.35 * 1.35, sc = room(it, lands);
          it.isleRoom = isles.map(function (o2) { return o2 === it ? 0 : smooth(0.5, 1.2, it.lp.distanceTo(o2.lp) / ((it.r + o2.r) / 2)); });
          if (sc > 0) each(it, 3.5, function (k, d2) { moatC[k] += sc * Math.exp(-d2 / m2); });
        } else if (!it.p.river) {
          // Un lieu « Eau » creuse toujours, même tout près d'un autre lieu (un lac dans une ville). (Une rivière est
          // dessinée à part.)
          var w2 = r2 * 0.95 * 0.95;
          each(it, 2.6, function (k, d2) { wet[k] += Math.exp(-d2 / w2); });
        }
      });
      // Rivage : l'eau d'un côté du lieu (celui choisi, sinon celui où il y a le moins de terre).
      items.forEach(function (it) {
        if (it.terrain !== 'shore') return;
        var v;
        if (typeof it.p.shoreDir === 'number') {
          var a = (it.p.shoreDir * Math.PI) / 180;
          v = { x: Math.sin(a), y: -Math.cos(a) };
        } else {
          var best = Infinity;
          for (var q = 0; q < 16; q++) {
            var ang = (q / 16) * Math.PI * 2, dir = { x: Math.sin(ang), y: -Math.cos(ang) };
            var sx = it.lp.x + dir.x * it.r * 1.3, sy = it.lp.y + dir.y * it.r * 1.3, val = 0;
            var gi = Math.round((sx - topLeft.x) / cell), gj = Math.round((sy - topLeft.y) / cell);
            if (gi >= 0 && gj >= 0 && gi < gw && gj < gh) val = cont[gj * gw + gi] - wet[gj * gw + gi];
            else lands.forEach(function (o2) { val += Math.exp(-(Math.pow(sx - o2.lp.x, 2) + Math.pow(sy - o2.lp.y, 2)) / (o2.r * o2.r)); });
            if (val < best - 1e-6) {
              best = val;
              v = dir;
            }
          }
        }
        it.shoreVec = v;
        var c = { lp: L.point(it.lp.x + v.x * it.r * 1.05, it.lp.y + v.y * it.r * 1.05), r: it.r };
        var s2 = it.r * it.r * 0.64;
        each(c, 2.4, function (k, d2) { wet[k] += Math.exp(-d2 / s2); });
      });
      var f = new Float32Array(n);
      // Le fossé d'une île et le creux d'une eau retranchent une part de la terre (pas une quantité fixe) : même une terre
      // faite de beaucoup de lieux s'ouvre autour d'une île ou d'un lac.
      for (var k = 0; k < n; k++) {
        f[k] = cont[k] > 0.02 ? Math.min(cont[k], 1.3) * (1 - Math.min(1, 1.2 * moatC[k])) * (1 - Math.min(1, 1.3 * wet[k])) + nz(k) * Math.max(0.15, calm[k] / cont[k]) : -1;
      }
      // Chaque île : sa flaque, moins un chenal vers les autres îles (deux îles voisines ne se soudent pas).
      isles.forEach(function (it, i) {
        var o2 = it.r * it.r * 0.81;
        each(it, 2.4, function (k, d2) {
          var x = (k % gw) * cell, y = Math.floor(k / gw) * cell, moat = 0;
          for (var j = 0; j < isles.length; j++) {
            if (j === i || !it.isleRoom[j]) continue;
            var b = isles[j], dx = x - (b.lp.x - topLeft.x), dy = y - (b.lp.y - topLeft.y);
            moat += it.isleRoom[j] * Math.exp(-(dx * dx + dy * dy) / (b.r * b.r));
          }
          var own = Math.exp(-d2 / o2) * clipW(it, k) + nz(k) - 1.3 * moat;
          if (own > f[k]) f[k] = own;
        });
      });
      applyStrokes(f, gw, gh, cell, topLeft, zoom, nz);
      return { f: f, gw: gw, gh: gh, cell: cell, abs: abs };
    }

    // ---------------------------------------------------------------- Coups de pinceau
    // Ce qu'on peint gagne toujours : chaque coup (terre, eau, gomme) remplace la carte sous le pinceau, dans l'ordre
    // où ils ont été faits. La gomme rend la carte automatique. Les coups qui se suivent avec le même outil sont
    // dessinés ensemble dans une petite image (rapide).
    function applyStrokes(f, gw, gh, cell, topLeft, zoom, nz) {
      var list = (o.getStrokes && o.getStrokes()) || [];
      if (!list.length) return;
      var nw = map.layerPointToLatLng(topLeft), se = map.layerPointToLatLng(topLeft.add([gw * cell, gh * cell]));
      var runs = [];
      list.forEach(function (st) {
        if (!st.points || !st.points.length) return;
        var pad = (st.radius / 111000) * 3;
        var lats = st.points.map(function (q) { return q[0]; }), lons = st.points.map(function (q) { return q[1]; });
        if (Math.min.apply(null, lats) - pad > nw.lat || Math.max.apply(null, lats) + pad < se.lat) return;
        if (Math.min.apply(null, lons) - pad * 1.5 > se.lng || Math.max.apply(null, lons) + pad * 1.5 < nw.lng) return;
        var last = runs[runs.length - 1];
        if (last && last.mode === st.mode) last.list.push(st);
        else runs.push({ mode: st.mode, list: [st] });
      });
      if (!runs.length) return;
      // La gomme rend la carte automatique : on la garde de côté avant les coups de pinceau.
      var autoF = runs.some(function (r) { return r.mode === 'erase'; }) ? f.slice() : null;
      runs.forEach(function (run) {
        var cv = layer(gw, gh), g = cv.getContext('2d'), maxR = 0;
        g.strokeStyle = g.fillStyle = '#fff';
        g.lineCap = g.lineJoin = 'round';
        run.list.forEach(function (st) {
          var mpp = (40075016.686 * Math.cos((st.points[0][0] * Math.PI) / 180)) / (256 * Math.pow(2, zoom));
          var rr = st.radius / mpp / cell;
          maxR = Math.max(maxR, rr);
          var pts = st.points.map(function (q) { var lp = map.latLngToLayerPoint(q); return [(lp.x - topLeft.x) / cell, (lp.y - topLeft.y) / cell]; });
          g.beginPath();
          if (pts.length === 1) {
            g.arc(pts[0][0], pts[0][1], rr, 0, Math.PI * 2);
            g.fill();
          } else {
            g.lineWidth = rr * 2;
            g.moveTo(pts[0][0], pts[0][1]);
            for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
            g.stroke();
          }
        });
        // Bord doux, pour que la côte peinte reste dessinée à la main.
        var soft = layer(gw, gh), sg = soft.getContext('2d');
        sg.filter = 'blur(' + Math.max(0.6, Math.min(6, maxR * 0.3)) + 'px)';
        sg.drawImage(cv, 0, 0);
        var a = sg.getImageData(0, 0, gw, gh).data;
        for (var k = 0; k < f.length; k++) {
          var w = a[k * 4 + 3] / 255;
          if (w <= 0.003) continue;
          if (run.mode === 'land') f[k] = f[k] * (1 - w) + (0.95 + nz(k) * 0.6) * w;
          else if (run.mode === 'water') f[k] = f[k] * (1 - w) + -0.35 * w;
          else if (autoF) f[k] = f[k] * (1 - w) + autoF[k] * w;
        }
      });
    }

    // Lignes de niveau (carrés marchants) : la côte et les lignes d'eau.
    function contour(F, level) {
      var f = F.f, gw = F.gw, gh = F.gh, c = F.cell, segs = [];
      function lerp(a, b) { return (level - a) / (b - a); }
      for (var j = 0; j < gh - 1; j++) {
        for (var i = 0; i < gw - 1; i++) {
          var a = f[j * gw + i], b = f[j * gw + i + 1], d = f[(j + 1) * gw + i], e = f[(j + 1) * gw + i + 1];
          var idx = (a > level ? 8 : 0) | (b > level ? 4 : 0) | (e > level ? 2 : 0) | (d > level ? 1 : 0);
          if (idx === 0 || idx === 15) continue;
          var x = i * c, y = j * c;
          var top = [x + lerp(a, b) * c, y], right = [x + c, y + lerp(b, e) * c], bottom = [x + lerp(d, e) * c, y + c], left = [x, y + lerp(a, d) * c];
          switch (idx) {
            case 1: case 14: segs.push(left, bottom); break;
            case 2: case 13: segs.push(bottom, right); break;
            case 3: case 12: segs.push(left, right); break;
            case 4: case 11: segs.push(top, right); break;
            case 6: case 9: segs.push(top, bottom); break;
            case 7: case 8: segs.push(left, top); break;
            case 5: segs.push(left, top, bottom, right); break;
            case 10: segs.push(top, right, left, bottom); break;
          }
        }
      }
      return segs;
    }
    function strokeSegs(g, segs) {
      g.beginPath();
      for (var i = 0; i < segs.length; i += 2) {
        g.moveTo(segs[i][0], segs[i][1]);
        g.lineTo(segs[i + 1][0], segs[i + 1][1]);
      }
      g.stroke();
    }
    function landMask(F) {
      var cv = document.createElement('canvas');
      cv.width = F.gw;
      cv.height = F.gh;
      var g = cv.getContext('2d'), img = g.createImageData(F.gw, F.gh);
      for (var k = 0; k < F.f.length; k++) {
        var t = (F.f[k] - (T - 0.025)) / 0.05;
        img.data[k * 4 + 3] = Math.round(255 * Math.max(0, Math.min(1, t)));
        img.data[k * 4] = img.data[k * 4 + 1] = img.data[k * 4 + 2] = 255;
      }
      g.putImageData(img, 0, 0);
      return cv;
    }
    function layer(w, h) {
      var cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      return cv;
    }


    // ---------------------------------------------------------------- Rivières
    // Sans tracé à la main, une rivière se dessine seule : de sa source (un lieu choisi, sinon le lieu Rivière) en
    // passant par le lieu Rivière, jusqu'à son embouchure (un lieu choisi, sinon l'eau la plus proche). Elle contourne
    // les lieux qui ne sont pas des rivages, puis serpente. Calculée en mètres (Mercator), donc la même à tous les zooms ;
    // refaite seulement quand un lieu change.
    var EARTH = 6378137, riverCache = { sig: null, list: [] };
    function proj(lat, lon) {
      var s = Math.max(-0.9999, Math.min(0.9999, Math.sin((lat * Math.PI) / 180)));
      return { x: (EARTH * lon * Math.PI) / 180, y: (EARTH * Math.log((1 + s) / (1 - s))) / 2 };
    }
    function unproj(x, y) {
      return L.latLng(((2 * Math.atan(Math.exp(y / EARTH)) - Math.PI / 2) * 180) / Math.PI, ((x / EARTH) * 180) / Math.PI);
    }
    // Rayon de la terre d'un lieu en mètres (Mercator), tel qu'il est dessiné à ce zoom : la rivière suit la terre
    // qu'on voit (au dézoom, la terre s'élargit autour des dessins).
    function geoR(p, zoom) {
      var cos = Math.cos((p.lat * Math.PI) / 180), mpp = (40075016.686 * cos) / (256 * Math.pow(2, zoom));
      return (radiusPx(p, zoom, p.lat) * mpp) / cos;
    }
    // Vraie terre autour d'un point, dessinée une fois dans une petite image (bien plus rapide que de tester chaque point).
    function realRaster(cx, cy, half) {
      var N = 256, cv = layer(N, N), g = cv.getContext('2d'), sw = unproj(cx - half, cy - half), ne = unproj(cx + half, cy + half);
      g.fillStyle = '#fff';
      g.beginPath();
      coast().forEach(function (r) {
        if (r.maxX < sw.lng || r.minX > ne.lng || r.maxY < sw.lat || r.minY > ne.lat) return;
        var p = r.pts, n = p.length / 2;
        for (var i = 0; i < n; i++) {
          var q = proj(p[i * 2 + 1], p[i * 2]), px = ((q.x - (cx - half)) / (2 * half)) * N, py = ((cy + half - q.y) / (2 * half)) * N;
          if (i) g.lineTo(px, py);
          else g.moveTo(px, py);
        }
        g.closePath();
      });
      g.fill('evenodd');
      var data = g.getImageData(0, 0, N, N).data;
      return function (x, y) {
        var i = Math.floor(((x - (cx - half)) / (2 * half)) * N), j = Math.floor(((cy + half - y) / (2 * half)) * N);
        if (i < 0 || j < 0 || i >= N || j >= N) return 1;
        return data[(j * N + i) * 4 + 3] / 255;
      };
    }
    function segDist(P, A, B) {
      var dx = B.x - A.x, dy = B.y - A.y, l2 = dx * dx + dy * dy || 1;
      var t = Math.max(0, Math.min(1, ((P.x - A.x) * dx + (P.y - A.y) * dy) / l2));
      return { d: Math.hypot(P.x - (A.x + t * dx), P.y - (A.y + t * dy)), t: t };
    }
    function resample(pts, n) {
      var cum = [0];
      for (var i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
      var L0 = cum[cum.length - 1], out = [], j = 1;
      for (var k = 0; k <= n; k++) {
        var s = (L0 * k) / n;
        while (j < pts.length - 1 && cum[j] < s) j++;
        var a = pts[j - 1], b = pts[j], seg = cum[j] - cum[j - 1] || 1, t = (s - cum[j - 1]) / seg;
        out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
      return { pts: out, length: L0 };
    }
    function chaikin(pts, iters) {
      for (var it = 0; it < iters; it++) {
        var out = [pts[0]];
        for (var i = 0; i < pts.length - 1; i++) {
          var a = pts[i], b = pts[i + 1];
          out.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
        }
        out.push(pts[pts.length - 1]);
        pts = out;
      }
      return pts;
    }
    function rivers() {
      var ms = o.getMarkers(), all = [];
      for (var id in ms) if (ms[id].place.kind === 'place') all.push(ms[id].place);
      var sig = all.map(function (p) { return [p.id, p.lat, p.lon, p.size, p.terrain || '', p.shoreDir, JSON.stringify(p.river || '')].join('|'); }).join(';');
      var zi = Math.round(map.getZoom());
      sig += '@' + zi;
      if (sig === riverCache.sig) return riverCache.list;
      var geo = all.map(function (p) {
        var t = p.terrain || 'land';
        return { p: p, terrain: t, P: proj(p.lat, p.lon), R: geoR(p, zi), clip: !!p.real && t !== 'water' && realLandAt(p.lat, p.lon) };
      });
      var byId = {};
      geo.forEach(function (g) { byId[g.p.id] = g; });
      var list = [];
      geo.forEach(function (rv) {
        if (rv.terrain !== 'water' || !rv.p.river) return;
        var rd = rv.p.river, latlngs;
        if (rd.points && rd.points.length >= 2) latlngs = rd.points.map(function (q) { return L.latLng(q[0], q[1]); });
        else latlngs = autoCourse(rv, rd, geo, byId);
        if (latlngs && latlngs.length >= 2) list.push({ id: rv.p.id, lat: rv.p.lat, widthM: 0.06 * sizeM(rv.p.size), latlngs: latlngs });
      });
      riverCache = { sig: sig, list: list };
      return list;
    }
    function autoCourse(rv, rd, geo, byId) {
      var from = rd.fromId && byId[rd.fromId], to = rd.toId && byId[rd.toId];
      var S = from ? from.P : rv.P;
      var pts = [S];
      if (from) pts.push(rv.P);
      var lands = geo.filter(function (g) { return g.terrain === 'land' || g.terrain === 'shore' || g.terrain === 'island'; });
      var lakes = geo.filter(function (g) { return g.terrain === 'water' && !g.p.river; });
      var start = pts[pts.length - 1];
      var maxR = rv.R;
      lands.forEach(function (g) {
        if (Math.hypot(g.P.x - start.x, g.P.y - start.y) < 3 * g.R) maxR = Math.max(maxR, g.R);
      });
      var E, dir;
      if (to) {
        E = to.P;
      } else {
        // L'eau la plus proche : un lac, ou le premier endroit sans terre dans l'une des 24 directions.
        var step = 0.12 * maxR, half = step * 82, raster = lands.some(function (g) { return g.clip; }) ? realRaster(start.x, start.y, half) : null;
        var landAt = function (x, y) {
          var v = 0, w = 0;
          lands.forEach(function (g) {
            var d2 = Math.pow(x - g.P.x, 2) + Math.pow(y - g.P.y, 2);
            if (d2 > 9 * g.R * g.R) return;
            v += Math.exp(-d2 / (g.R * g.R)) * (g.clip && raster ? raster(x, y) : 1);
          });
          lakes.forEach(function (g) {
            w += Math.exp(-(Math.pow(x - g.P.x, 2) + Math.pow(y - g.P.y, 2)) / Math.pow(0.95 * g.R, 2));
          });
          return Math.min(v, 1.3) * (1 - Math.min(1, 1.3 * w));
        };
        if (landAt(start.x, start.y) < T) return null; // déjà dans l'eau : rien à dessiner
        var bestD = Infinity;
        lakes.forEach(function (g) {
          var d = Math.hypot(g.P.x - start.x, g.P.y - start.y) - 0.9 * g.R;
          if (d < bestD) {
            bestD = d;
            E = g.P;
            dir = null;
          }
        });
        for (var q = 0; q < 24; q++) {
          var a = (q / 24) * Math.PI * 2, dx = Math.sin(a), dy = Math.cos(a);
          for (var k = 1; k <= 80 && k * step < bestD; k++) {
            if (landAt(start.x + dx * k * step, start.y + dy * k * step) < T) {
              bestD = k * step;
              E = { x: start.x + dx * k * step, y: start.y + dy * k * step };
              dir = { x: dx, y: dy };
              break;
            }
          }
        }
        if (!E) return null;
        // On prolonge dans l'eau : quand on dézoome, la terre s'élargit, la rivière doit toujours atteindre la mer.
        if (dir) E = { x: E.x + dir.x * maxR * 2, y: E.y + dir.y * maxR * 2 };
      }
      pts.push(E);
      // Contourner les lieux qui ne sont pas des rivages (sauf la source, l'embouchure et la rivière elle-même).
      var skip = [rv.p.id, rd.fromId, rd.toId];
      var obs = geo.filter(function (g) {
        if (skip.indexOf(g.p.id) >= 0 || (g.terrain !== 'land' && g.terrain !== 'island')) return false;
        var c = 0.55 * g.R;
        return Math.hypot(g.P.x - S.x, g.P.y - S.y) > c && Math.hypot(g.P.x - E.x, g.P.y - E.y) > c;
      });
      for (var pass = 0; pass < 4; pass++) {
        var out = [pts[0]], changed = false;
        for (var i = 1; i < pts.length; i++) {
          var A = out[out.length - 1], B = pts[i];
          var hits = obs
            .map(function (g) { var sd = segDist(g.P, A, B); return { g: g, d: sd.d, t: sd.t }; })
            .filter(function (h) { return h.d < 0.55 * h.g.R && h.t > 0 && h.t < 1; })
            .sort(function (x, y) { return x.t - y.t; });
          hits.forEach(function (h) {
            var vx = B.x - A.x, vy = B.y - A.y, len = Math.hypot(vx, vy) || 1, nx = -vy / len, ny = vx / len;
            var side = (vx * (h.g.P.y - A.y) - vy * (h.g.P.x - A.x)) > 0 ? 1 : -1;
            out.push({ x: h.g.P.x - nx * side * 0.55 * h.g.R * 1.4, y: h.g.P.y - ny * side * 0.55 * h.g.R * 1.4 });
            changed = true;
          });
          out.push(B);
        }
        pts = out;
        if (!changed) break;
      }
      // Serpenter : quelques méandres, nuls aux deux bouts.
      var rs = resample(chaikin(pts, 2), 90), Lg = rs.length, seed = o.hash(rv.p.id) % 1000;
      var amp = Math.min(0.05 * Lg, 0.6 * maxR), lambda = Math.max(Lg / 4, 1);
      var res = rs.pts.map(function (q, idx, arr) {
        if (idx === 0 || idx === arr.length - 1) return q;
        var a = arr[idx - 1], b = arr[idx + 1], tx = b.x - a.x, ty = b.y - a.y, tl = Math.hypot(tx, ty) || 1;
        var s0 = (idx / (arr.length - 1)) * Lg, env = Math.sin((Math.PI * s0) / Lg);
        var off = amp * env * (0.7 * Math.sin((2 * Math.PI * s0) / lambda + seed) + 0.3 * Math.sin((2 * Math.PI * s0) / (lambda * 0.43) + seed * 1.7));
        return { x: q.x - (ty / tl) * off, y: q.y + (tx / tl) * off };
      });
      return chaikin(res, 1).map(function (q) { return unproj(q.x, q.y); });
    }

    // ---------------------------------------------------------------- Taches d'aquarelle (comme stainSvg de runtime.js)
    function stainPaths(place) {
      var list = (place.colors || []).slice(0, 4), r = rng(o.hash(place.id)), out = [];
      for (var i = 0; i < list.length; i++) {
        var cx = 100 + (r() - 0.5) * 44, cy = 100 + (r() - 0.5) * 44, rad = 50 + r() * 18, pts = [], n = 10;
        for (var k = 0; k < n; k++) {
          var a = (k / n) * Math.PI * 2, rr = rad * (0.7 + r() * 0.35);
          pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
        }
        out.push({ pts: pts, color: list[i], alpha: 0.5 - i * 0.05 });
      }
      return out;
    }
    function rng(seed) {
      var s = seed || 1;
      return function () {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
      };
    }
    // Une tache, dessinée une fois pour une taille donnée puis réutilisée (le filtre d'aquarelle coûte cher).
    function stainImage(place, px, dpr) {
      var key = place.id + '|' + px + '|' + dpr + '|' + (place.colors || []).join(',');
      if (stainCache[key]) return stainCache[key];
      var S = px * 4, margin = Math.ceil(S * 0.25), size = Math.ceil((S + margin * 2) * dpr);
      var raw = layer(size, size), g = raw.getContext('2d');
      g.scale(dpr, dpr);
      g.translate(margin, margin);
      g.scale(S / 200, S / 200);
      stainPaths(place).forEach(function (sp) {
        var p = sp.pts, n = p.length;
        g.beginPath();
        g.moveTo((p[0][0] + p[n - 1][0]) / 2, (p[0][1] + p[n - 1][1]) / 2);
        for (var q = 0; q < n; q++) {
          var a = p[q], b = p[(q + 1) % n];
          g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        }
        g.closePath();
        g.globalAlpha = sp.alpha;
        g.fillStyle = sp.color;
        g.fill();
      });
      var out = layer(size, size), og = out.getContext('2d');
      og.filter = 'url(#wc)';
      og.drawImage(raw, 0, 0);
      og.filter = 'none';
      var img = { cv: out, margin: margin, S: S };
      stainCache[key] = img;
      var keys = Object.keys(stainCache);
      if (keys.length > 400) delete stainCache[keys[0]];
      return img;
    }

    // ---------------------------------------------------------------- Dessin
    function draw() {
      var size = map.getSize();
      if (!size.x || !size.y) return;
      var zoom = map.getZoom();
      var pad = 0.2, W = Math.round(size.x * (1 + 2 * pad)), H = Math.round(size.y * (1 + 2 * pad));
      var topLeft = map.containerPointToLayerPoint([-size.x * pad, -size.y * pad]).round();
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      var cell = o.mini ? 3 : size.x < 640 ? 6 : 5;
      var items = collect(zoom);
      var F = computeField(items, topLeft, W, H, cell, zoom);
      var mask = landMask(F);
      var gw = F.gw, gh = F.gh;
      var PW = Math.round(W * dpr), PH = Math.round(H * dpr);

      var sh = sheets[1 - cur];
      canvas = sh.cv;
      canvas.width = PW;
      canvas.height = PH;
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
      L.DomUtil.setPosition(canvas, topLeft);
      sh.bounds = L.latLngBounds(map.layerPointToLatLng(topLeft), map.layerPointToLatLng(topLeft.add([W, H])));
      sh.zoom = zoom;
      var g = canvas.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      var land = function (x, y) {
        var i = Math.round(x / cell), j = Math.round(y / cell);
        if (i < 0 || j < 0 || i >= gw || j >= gh) return -1;
        return F.f[j * gw + i];
      };
      function fillMask(target, color, blur) {
        var tmp = layer(PW, PH), t = tmp.getContext('2d');
        t.imageSmoothingEnabled = true;
        t.drawImage(mask, 0, 0, gw * cell * dpr, gh * cell * dpr);
        t.globalCompositeOperation = 'source-in';
        t.fillStyle = color;
        t.fillRect(0, 0, PW, PH);
        target.save();
        target.setTransform(1, 0, 0, 1, 0, 0);
        if (blur) target.filter = 'blur(' + blur * dpr + 'px)';
        target.drawImage(tmp, 0, 0);
        target.restore();
      }
      function clipTo(tmp, inside) {
        var t = tmp.getContext('2d');
        t.save();
        t.setTransform(1, 0, 0, 1, 0, 0);
        t.filter = 'none';
        t.globalAlpha = 1;
        t.globalCompositeOperation = inside ? 'destination-in' : 'destination-out';
        t.imageSmoothingEnabled = true;
        t.drawImage(mask, 0, 0, gw * cell * dpr, gh * cell * dpr);
        t.restore();
      }

      if (o.mini) {
        // Mini-carte : la terre et sa côte, rien d'autre.
        fillMask(g, 'rgba(100,80,140,0.75)', 0.6);
        g.save();
        g.strokeStyle = 'rgba(232,196,143,0.85)';
        g.lineWidth = 0.9;
        strokeSegs(g, contour(F, T));
        g.restore();
        labels = [];
        reveal(sh);
        return;
      }
      // 1. Mer étoilée (les étoiles ne se posent pas sur la terre).
      var STAR = 46, abs = F.abs;
      g.save();
      for (var by = Math.floor(abs.y / STAR); by * STAR < abs.y + H; by++) {
        for (var bx = Math.floor(abs.x / STAR); bx * STAR < abs.x + W; bx++) {
          var hh = h2(bx * 1.37 + zoom * 7.1, by * 0.91);
          if (hh > 0.62) continue;
          var sx = bx * STAR + h2(bx, by + 3) * STAR - abs.x, sy = by * STAR + h2(bx + 5, by) * STAR - abs.y;
          if (land(sx, sy) > T - 0.04) continue;
          var sr = 0.3 + h2(bx + 2, by + 9) * 1.1;
          g.fillStyle = 'rgba(239,229,207,' + (0.15 + h2(bx + 7, by + 1) * 0.6).toFixed(2) + ')';
          g.beginPath();
          g.arc(sx, sy, sr, 0, Math.PI * 2);
          g.fill();
        }
      }
      g.restore();
      // 2. Lignes de vent, depuis des roses posées au large (toujours aux mêmes endroits à ce zoom).
      var ROSE = 1500;
      g.save();
      g.strokeStyle = 'rgba(184,149,92,0.13)';
      g.lineWidth = 0.8;
      for (var ry = Math.floor((abs.y - ROSE) / ROSE); ry * ROSE < abs.y + H + ROSE; ry++) {
        for (var rx = Math.floor((abs.x - ROSE) / ROSE); rx * ROSE < abs.x + W + ROSE; rx++) {
          var cx = rx * ROSE + (0.25 + h2(rx, ry) * 0.5) * ROSE - abs.x, cy = ry * ROSE + (0.25 + h2(ry, rx) * 0.5) * ROSE - abs.y;
          for (var k = 0; k < 16; k++) {
            var a = (k / 16) * Math.PI * 2;
            g.beginPath();
            g.moveTo(cx, cy);
            g.lineTo(cx + Math.cos(a) * ROSE * 1.2, cy + Math.sin(a) * ROSE * 1.2);
            g.stroke();
          }
        }
      }
      g.restore();
      // 3. Lignes d'eau qui suivent la côte.
      var levels = [0.07, 0.14, 0.22, 0.31];
      g.save();
      g.lineWidth = 0.9;
      for (var l = 0; l < levels.length; l++) {
        g.strokeStyle = 'rgba(212,143,82,' + (0.42 - l * 0.09) + ')';
        strokeSegs(g, contour(F, T - levels[l]));
      }
      g.restore();
      // 4. Terre : lavis violet transparent, puis taches roses et pêche floues.
      fillMask(g, 'rgba(75,58,108,0.55)', 1.5);
      // (dessinées en petit avec des dégradés doux puis agrandies : bien plus rapide qu'un flou)
      var TS = 4, tw = Math.ceil(W / TS), th = Math.ceil(H / TS);
      var tints = layer(tw, th), tg = tints.getContext('2d');
      tg.scale(1 / TS, 1 / TS);
      var TINT = 240, cols = [[214, 143, 130, 0.16], [240, 190, 150, 0.12], [140, 110, 200, 0.18], [212, 143, 82, 0.12]];
      for (var ty = Math.floor(abs.y / TINT) - 1; ty * TINT < abs.y + H + TINT; ty++) {
        for (var tx = Math.floor(abs.x / TINT) - 1; tx * TINT < abs.x + W + TINT; tx++) {
          var px = tx * TINT + h2(tx + 11, ty) * TINT - abs.x, py = ty * TINT + h2(tx, ty + 13) * TINT - abs.y;
          var rad = 90 + h2(tx + 6, ty + 2) * 150, col = cols[Math.floor(h2(tx + 3, ty + 4) * 4) % 4];
          var grad = tg.createRadialGradient(px, py, 0, px, py, rad);
          grad.addColorStop(0, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + col[3] * 0.9 + ')');
          grad.addColorStop(1, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0)');
          tg.fillStyle = grad;
          tg.fillRect(px - rad, py - rad, rad * 2, rad * 2);
        }
      }
      tg.setTransform(1, 0, 0, 1, 0, 0);
      tg.globalCompositeOperation = 'destination-in';
      tg.imageSmoothingEnabled = true;
      tg.drawImage(mask, 0, 0, (gw * cell) / TS, (gh * cell) / TS);
      g.save();
      g.imageSmoothingEnabled = true;
      g.drawImage(tints, 0, 0, tw * TS, th * TS);
      g.restore();
      // 5. Taches d'aquarelle des lieux : toujours coupées à la côte (demande de la personne) : sur la terre pour
      // un lieu Terre / Île / Rivage, sur l'eau pour un lieu Eau. Un lieu sans couleur choisie n'a pas de tache.
      var landSt = layer(PW, PH), waterSt = layer(PW, PH), any = [false, false];
      [landSt, waterSt].forEach(function (cv) { cv.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0); });
      // La tache couvre la terre du lieu (demande de la personne : tant qu'on voit de la terre, on voit les taches),
      // même quand le lieu est rangé dans un regroupement ; jamais plus petite que son dessin.
      items.forEach(function (it) {
        if (!it.p.colors || !it.p.colors.length) return;
        var px = Math.max(o.iconPx(it.p.size, zoom), it.r);
        if (it.c.group && it.c.group.count > 1) px = Math.max(px, 30);
        if (it.r < 1.5 && px < 4) return;
        // Taille arrondie par crans de 12 % (le filtre d'aquarelle n'est refait qu'à chaque cran). Une grande tache est
        // peinte en petit (120 px au plus) puis agrandie : l'aquarelle est floue, ça ne se voit pas, et ça reste léger.
        px = Math.min(4000, Math.pow(1.12, Math.round(Math.log(Math.max(px, 1)) / Math.log(1.12))));
        var pr = Math.min(px, 120), k = px / pr, icon = Math.min(px, o.iconPx(it.p.size, zoom));
        var img = stainImage(it.p, pr, dpr), full = (img.S + img.margin * 2) * k;
        var x = it.lp.x - topLeft.x - 2 * px - img.margin * k, y = it.lp.y - topLeft.y - 2 * px + 0.1 * icon - img.margin * k;
        var wet = it.terrain === 'water', target = wet ? waterSt : landSt;
        target.getContext('2d').drawImage(img.cv, x, y, full, full);
        any[wet ? 1 : 0] = true;
      });
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'screen';
      if (any[0]) {
        clipTo(landSt, true);
        g.drawImage(landSt, 0, 0);
      }
      if (any[1]) {
        clipTo(waterSt, false);
        g.drawImage(waterSt, 0, 0);
      }
      g.restore();
      // 5b. Rivières : creusées dans la terre, bordées d'un trait d'or.
      var rl = rivers();
      if (rl.length) {
        var carve = layer(PW, PH), cg = carve.getContext('2d'), banks = layer(PW, PH), bk = banks.getContext('2d');
        [cg, bk].forEach(function (c) {
          c.setTransform(dpr, 0, 0, dpr, 0, 0);
          c.lineCap = c.lineJoin = 'round';
        });
        rl.forEach(function (rv) {
          var pts = rv.latlngs.map(function (ll) { return map.latLngToLayerPoint(ll).subtract(topLeft); });
          var mpp = (40075016.686 * Math.cos((rv.lat * Math.PI) / 180)) / (256 * Math.pow(2, zoom));
          var w = Math.max(2.2, Math.min(22, rv.widthM / mpp));
          for (var i = 1; i < pts.length; i++) {
            var wi = w * (0.4 + (0.6 * i) / (pts.length - 1));
            bk.strokeStyle = 'rgba(232,196,143,0.85)';
            bk.lineWidth = wi + 2.4;
            bk.beginPath();
            bk.moveTo(pts[i - 1].x, pts[i - 1].y);
            bk.lineTo(pts[i].x, pts[i].y);
            bk.stroke();
            cg.strokeStyle = '#000';
            cg.lineWidth = wi;
            cg.beginPath();
            cg.moveTo(pts[i - 1].x, pts[i - 1].y);
            cg.lineTo(pts[i].x, pts[i].y);
            cg.stroke();
          }
        });
        bk.save();
        bk.setTransform(1, 0, 0, 1, 0, 0);
        bk.globalCompositeOperation = 'destination-out';
        bk.drawImage(carve, 0, 0);
        bk.restore();
        clipTo(banks, true);
        clipTo(carve, true);
        g.save();
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalCompositeOperation = 'destination-out';
        g.drawImage(carve, 0, 0);
        g.globalCompositeOperation = 'source-over';
        g.drawImage(banks, 0, 0);
        g.restore();
      }
      // 6. La côte : un trait d'or fin.
      g.save();
      g.shadowColor = 'rgba(232,196,143,0.45)';
      g.shadowBlur = 3;
      g.strokeStyle = 'rgba(232,196,143,0.9)';
      g.lineWidth = 1.1;
      g.lineJoin = g.lineCap = 'round';
      strokeSegs(g, contour(F, T));
      g.restore();
      // 7. Les noms.
      labels = names(F, items, topLeft, W, H, zoom);
      drawLabels(g, labels, topLeft);
      reveal(sh);
    }

    // ---------------------------------------------------------------- Noms automatiques
    // Terres d'un seul tenant (sur la grille).
    function regions(F, wantLand) {
      var seen = new Uint8Array(F.f.length), out = [];
      for (var s0 = 0; s0 < F.f.length; s0++) {
        if (seen[s0] || (F.f[s0] > T) !== wantLand) continue;
        var stack = [s0], cells = [], border = false, sx = 0, sy = 0;
        seen[s0] = 1;
        while (stack.length) {
          var k = stack.pop(), i = k % F.gw, j = (k - i) / F.gw;
          cells.push(k);
          sx += i;
          sy += j;
          if (i === 0 || j === 0 || i === F.gw - 1 || j === F.gh - 1) border = true;
          var nb = [i > 0 ? k - 1 : -1, i < F.gw - 1 ? k + 1 : -1, k - F.gw, k + F.gw];
          for (var q = 0; q < 4; q++) {
            var m = nb[q];
            if (m < 0 || m >= F.f.length || seen[m] || (F.f[m] > T) !== wantLand) continue;
            seen[m] = 1;
            stack.push(m);
          }
        }
        out.push({ cells: cells, set: new Set(cells), border: border, n: cells.length, x: (sx / cells.length) * F.cell, y: (sy / cells.length) * F.cell });
      }
      return out;
    }
    function cellOf(F, x, y) {
      return Math.max(0, Math.min(F.gh - 1, Math.round(y / F.cell))) * F.gw + Math.max(0, Math.min(F.gw - 1, Math.round(x / F.cell)));
    }
    // Terres de toute la carte (pas seulement de l'écran) : deux lieux Terre sont sur la même terre si leurs
    // flaques se soudent (de proche en proche).
    function components(items) {
      var lands = items.filter(function (it) { return it.terrain === 'land' || it.terrain === 'shore'; });
      var parent = lands.map(function (_, i) { return i; });
      function find(i) { return parent[i] === i ? i : (parent[i] = find(parent[i])); }
      for (var i = 0; i < lands.length; i++) {
        for (var j = i + 1; j < lands.length; j++) {
          var a = lands[i], b = lands[j], d = a.lp.distanceTo(b.lp);
          if (d > 2.6 * (a.r + b.r)) continue;
          var h = d / 2;
          if (Math.exp(-(h * h) / (a.r * a.r)) + Math.exp(-(h * h) / (b.r * b.r)) <= T + 0.05) continue;
          // Un vrai lieu ne se soude pas par-dessus la vraie mer (sauf avec un lieu rêvé tout proche, qui la comble).
          if (a.clip || b.clip) {
            var mid = map.layerPointToLatLng(a.lp.add(b.lp).divideBy(2));
            if (!realLandAt(mid.lat, mid.lng)) {
              if (a.clip && b.clip) continue;
              if (d > (a.clip ? b : a).r * 1.6) continue;
            }
          }
          parent[find(i)] = find(j);
        }
      }
      var groups = {};
      lands.forEach(function (it, i) {
        var root = find(i);
        (groups[root] = groups[root] || []).push(it);
        it.comp = root;
      });
      return groups;
    }
    function archipelagos(items) {
      var isles = items.filter(function (it) { return it.terrain === 'island'; }), done = [], out = [];
      isles.forEach(function (a) {
        if (done.indexOf(a) >= 0) return;
        var group = [a], k = 0;
        while (k < group.length) {
          var cur = group[k++];
          isles.forEach(function (b) {
            if (group.indexOf(b) < 0 && done.indexOf(b) < 0 && cur.lp.distanceTo(b.lp) < 1.4 * (cur.r + b.r)) group.push(b);
          });
        }
        group.forEach(function (b) { done.push(b); });
        if (group.length < 2) return;
        var big = mostDreamed(group.map(function (it) { return it.p; }));
        var auto = /^île /i.test(big.name) ? 'Îles ' + big.name.slice(4) : 'Archipel ' + deName(big.name, false);
        var ov = override('water', function (x) { return x.autoName === auto; });
        out.push({ group: group, auto: auto, area: ov, text: ov ? ov.name : auto });
      });
      return out;
    }
    function landName(comp, all, comps) {
      var ps = comp.map(function (it) { return it.p; });
      var real = ps.filter(function (p) { return p.real && p.region; });
      if (real.length) {
        var regs = uniq(real.map(function (p) { return p.region; }));
        if (regs.length === 1) return 'Terres ' + deName(regs[0], true);
        var country = real[0].country;
        var same = Object.keys(comps).map(function (k) { return comps[k]; }).filter(function (c) {
          return c.length >= 2 && c.some(function (it) { return it.p.country === country; });
        });
        if (same.length > 1 || !country) return 'Terres ' + direction(centroid(comp), same.map(centroid));
        return 'Terres ' + deName(country, true);
      }
      return 'Terres ' + deName(mostDreamed(ps).name, false);
    }
    function centroid(list) {
      var x = 0, y = 0;
      list.forEach(function (it) { x += it.lp.x; y += it.lp.y; });
      return { x: x / list.length, y: y / list.length };
    }
    function direction(c, others) {
      var m = centroid(others.map(function (o2) { return { lp: o2 }; }));
      var dx = c.x - m.x, dy = c.y - m.y;
      return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'du Levant' : 'du Ponant') : dy > 0 ? 'du Midi' : 'du Nord';
    }
    function override(kind, test) {
      var found = areas.filter(function (a) { return a.kind === kind && test(a); });
      found.sort(function (a, b) { return a.createdAt < b.createdAt ? -1 : 1; });
      return found[0] || null;
    }

    function names(F, items, topLeft, W, H, zoom) {
      if (items.length < 2) return [];
      var out = [], local = function (it) { return { x: it.lp.x - topLeft.x, y: it.lp.y - topLeft.y }; };
      var comps = components(items);
      var minArea = 9000 / (F.cell * F.cell);
      // Terres visibles.
      regions(F, true).forEach(function (m) {
        if (m.n < minArea) return;
        var inside = items.filter(function (it) { var q = local(it); return it.terrain === 'land' && m.set.has(cellOf(F, q.x, q.y)); });
        if (!inside.length) return;
        var counts = {};
        inside.forEach(function (it) { counts[it.comp] = (counts[it.comp] || 0) + 1; });
        var root = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; })[0];
        var comp = comps[root];
        var ov = override('land', function (a) { return comp.some(function (it) { return it.p.id === a.placeId; }); });
        if (!ov && comp.length < 2) return;
        var auto = landName(comp, items, comps);
        out.push({ kind: 'land', text: ov ? ov.name : auto, autoName: auto, area: ov, placeId: mostDreamed(comp.map(function (it) { return it.p; })).id, x: m.x, y: m.y, n: m.n * F.cell * F.cell, spots: spots(F, m.cells, 2) });
      });
      // Lacs et mers fermées (visibles en entier). Un lac peut être fait de plusieurs eaux (séparées par des îlots) :
      // toutes celles creusées par le même lieu « Eau » portent son nom, écrit une seule fois.
      var waterItems = items.filter(function (it) { return it.terrain === 'water' && !it.p.river; });
      var lakes = [];
      regions(F, false).forEach(function (w) {
        if (w.border || w.n < 25) return;
        var near = waterItems.filter(function (it) {
          var q = local(it), reach = it.r * 1.1;
          if (w.set.has(cellOf(F, q.x, q.y))) return true;
          for (var c = 0; c < w.cells.length; c += 2) {
            var k = w.cells[c], x = (k % F.gw) * F.cell, y = Math.floor(k / F.gw) * F.cell;
            if ((x - q.x) * (x - q.x) + (y - q.y) * (y - q.y) < reach * reach) return true;
          }
          return false;
        });
        var named = mostDreamed(near.filter(function (it) { return WATER_WORDS.test(it.p.name); }).map(function (it) { return it.p; })), auto;
        if (named) auto = named.name;
        else {
          var reach = Math.sqrt(w.n) * F.cell;
          var shore = items.filter(function (it) { var q = local(it); return it.terrain !== 'water' && Math.hypot(q.x - w.x, q.y - w.y) < reach + it.r * 1.5; });
          if (!shore.length) return;
          var t = mostDreamed(shore.map(function (it) { return it.p; }));
          auto = (w.n * F.cell * F.cell > 22000 ? 'Mer ' : 'Lac ') + deName(t.name, !!t.real);
        }
        var ov = override('water', function (a) { return a.autoName === auto; });
        lakes.push({ kind: 'lake', text: ov ? ov.name : auto, autoName: auto, area: ov, x: w.x, y: w.y, n: w.n, spots: ring(w.x, w.y, 45) });
      });
      // Un seul nom par lac (sur sa plus grande eau), et pas s'il est déjà écrit sous le dessin du lieu « Eau ».
      var shownNames = items.filter(function (it) { return !it.c.hidden && map.hasLayer(it.c.marker); }).map(function (it) { return it.p.name; });
      lakes.sort(function (a, b) { return b.n - a.n; }).forEach(function (l) {
        if (out.some(function (o2) { return o2.kind === 'lake' && o2.text === l.text; })) return;
        if (shownNames.indexOf(l.text) >= 0) return;
        out.push(l);
      });
      // Archipels : des îles proches les unes des autres, d'après la plus grande.
      archipelagos(items).forEach(function (a) {
        var c = centroid(a.group), top = Math.min.apply(null, a.group.map(function (it) { return it.lp.y - it.r; }));
        out.push({ kind: 'isles', text: a.text, autoName: a.auto, area: a.area, x: c.x - topLeft.x, y: top - topLeft.y - 10, spots: ring(c.x - topLeft.x, top - topLeft.y, 90) });
      });
      // La mer : d'après sa place sur la carte.
      var sea = regions(F, false).filter(function (w) { return w.border; }).sort(function (a, b) { return b.n - a.n; })[0];
      if (sea && sea.n * F.cell * F.cell > (W * H) / 5 && items.length >= 3) {
        out.push({ kind: 'ocean', text: '', x: W / 2, y: H / 2, spots: spots(F, sea.cells, 4) });
      }
      // Deux terres visibles avec le même nom (une terre coupée par l'écran ou par une rivière) : écrit une fois.
      var seenLand = {};
      out = out.filter(function (l) {
        if (l.kind !== 'land') return true;
        if (seenLand[l.text] && seenLand[l.text].n >= l.n) return false;
        seenLand[l.text] = l;
        return true;
      });
      out = out.filter(function (l) { return l.kind !== 'land' || seenLand[l.text] === l; });
      // Un regroupement de lieux qui porte déjà le nom de sa terre : pas besoin de l'écrire deux fois.
      var packNames = items.filter(function (it) { return !it.c.hidden && it.c.group && it.c.group.count > 1; }).map(function (it) { return it.c.group.label; });
      out = out.filter(function (l) { return l.kind === 'ocean' || packNames.indexOf(l.text) < 0; });
      place(out, items, topLeft, F, W, H);
      // Nom de la mer, une fois placée : Mer du Milieu entre les terres, sinon du Nord, du Midi, du Levant, du Ponant.
      out.forEach(function (l) {
        if (l.kind !== 'ocean') return;
        var all = centroid(items), xs = items.map(function (it) { return it.lp.x; }), ys = items.map(function (it) { return it.lp.y; });
        var span = Math.max(Math.max.apply(null, xs) - Math.min.apply(null, xs), Math.max.apply(null, ys) - Math.min.apply(null, ys), 1);
        var dx = (l.x + topLeft.x - all.x) / span, dy = (l.y + topLeft.y - all.y) / span;
        var auto = Math.hypot(dx, dy) < 0.25 ? 'Mer du Milieu' : 'Mer ' + (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'du Levant' : 'du Ponant') : dy > 0 ? 'du Midi' : 'du Nord');
        var ov = override('water', function (a) { return a.autoName === auto; });
        l.autoName = auto;
        l.area = ov;
        l.text = ov ? ov.name : auto;
      });
      return out.filter(function (l) { return l.text && l.placed; });
    }
    function spots(F, cells, stride) {
      var pts = [];
      for (var c = 0; c < cells.length; c += stride) {
        var k = cells[c];
        pts.push({ x: (k % F.gw) * F.cell, y: Math.floor(k / F.gw) * F.cell });
      }
      return pts;
    }
    function ring(cx, cy, r) {
      var pts = [];
      for (var y = -r; y <= r; y += 8) for (var x = -r * 1.4; x <= r * 1.4; x += 8) pts.push({ x: cx + x, y: cy + y });
      return pts;
    }
    function style(l) {
      if (l.kind === 'land') return { size: Math.max(12, Math.min(22, 11 + Math.sqrt(l.n) / 40)), upper: true, em: 0.24 };
      if (l.kind === 'ocean') return { size: 18, upper: true, em: 0.3 };
      return { size: l.kind === 'isles' ? 15 : 13, upper: false, em: 0.1 };
    }
    function overlap(a, b) {
      var w = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1), h = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1);
      return w > 0 && h > 0 ? w * h : 0;
    }
    // Chaque nom va là où il couvre le moins de dessins, de noms de lieux et d'autres noms, sur la partie visible.
    function place(list, items, topLeft, F, W, H) {
      var size = map.getSize(), pad = { x: (W - size.x) / 2, y: (H - size.y) / 2 };
      var obstacles = [];
      items.forEach(function (it) {
        if (it.c.hidden || !map.hasLayer(it.c.marker)) return;
        var px = o.iconPx(it.p.size, map.getZoom()), x = it.lp.x - topLeft.x, y = it.lp.y - topLeft.y;
        var label = it.c.group && it.c.group.count > 1 ? it.c.group.label : it.p.name, lw = label.length * Math.max(12, px * 0.2) * 0.55 + 8;
        obstacles.push({ x1: x - px / 2, x2: x + px / 2, y1: y - px / 2, y2: y + px / 2, w: 3 });
        if (px >= 28 || it.c.group) obstacles.push({ x1: x - lw / 2, x2: x + lw / 2, y1: y + px / 2, y2: y + px / 2 + 30, w: 3 });
      });
      var order = { lake: 0, isles: 1, land: 2, ocean: 3 };
      list.slice().sort(function (a, b) { return order[a.kind] - order[b.kind]; }).forEach(function (l) {
        var st = style(l), sample = l.kind === 'ocean' ? 'MER DU PONANT' : st.upper ? l.text.toUpperCase() : l.text;
        var w = sample.length * st.size * (0.62 + st.em) + 10, h = st.size + 6, best = null;
        l.spots.forEach(function (pt) {
          // Seulement dans la partie visible de l'écran.
          if (pt.x - w / 2 < pad.x + 8 || pt.x + w / 2 > W - pad.x - 8 || pt.y - h / 2 < pad.y + 8 || pt.y + h / 2 > H - pad.y - 8) return;
          var r = { x1: pt.x - w / 2, x2: pt.x + w / 2, y1: pt.y - h / 2, y2: pt.y + h / 2 }, rp = { x1: r.x1 - 6, x2: r.x2 + 6, y1: r.y1 - 6, y2: r.y2 + 6 }, cost = Math.hypot(pt.x - l.x, pt.y - l.y) * (l.kind === 'ocean' ? 0.05 : l.kind === 'land' ? 0.15 : 0.4);
          for (var q = 0; q < obstacles.length; q++) cost += overlap(rp, obstacles[q]) * obstacles[q].w;
          if (l.kind === 'ocean') {
            for (var sy = r.y1; sy <= r.y2; sy += 8) for (var sx = r.x1; sx <= r.x2; sx += 10) if (F.f[cellOf(F, sx, sy)] > T) cost += 60;
          }
          if (!best || cost < best.cost) best = { cost: cost, x: pt.x, y: pt.y, r: r };
        });
        if (!best) return;
        l.x = best.x;
        l.y = best.y;
        l.placed = true;
        l.rect = { x1: best.r.x1 + topLeft.x, x2: best.r.x2 + topLeft.x, y1: best.r.y1 + topLeft.y, y2: best.r.y2 + topLeft.y };
        obstacles.push({ x1: best.r.x1, x2: best.r.x2, y1: best.r.y1, y2: best.r.y2, w: 4 });
      });
    }
    function spaced(g, text, x, y, size, em) {
      var gap = size * em, widths = [], total = 0;
      for (var i = 0; i < text.length; i++) {
        var w = g.measureText(text[i]).width;
        widths.push(w);
        total += w + (i ? gap : 0);
      }
      var cx = x - total / 2;
      g.textAlign = 'left';
      for (var j = 0; j < text.length; j++) {
        g.fillText(text[j], cx, y);
        cx += widths[j] + gap;
      }
    }
    function drawLabels(g, list) {
      g.save();
      g.textBaseline = 'middle';
      list.forEach(function (l) {
        var st = style(l), text = st.upper ? l.text.toUpperCase() : l.text;
        g.font = 'italic ' + st.size.toFixed(1) + 'px "IM Fell English", Georgia, serif';
        g.fillStyle = l.kind === 'land' ? 'rgba(232,196,143,0.6)' : l.kind === 'ocean' ? 'rgba(232,196,143,0.5)' : 'rgba(232,196,143,0.7)';
        g.shadowColor = 'rgba(17,14,37,0.9)';
        g.shadowBlur = 4;
        spaced(g, text, l.x, l.y, st.size, st.em);
      });
      g.restore();
    }

    return {
      refresh: schedule,
      labels: function () { return labels; }, // pour les tests
      drawNow: function () { var t = performance.now(); draw(); return performance.now() - t; }, // pour les tests
      /** Nom de la terre (ou de l'archipel) de chaque lieu, pour nommer les regroupements de lieux imaginaires. */
      landNames: function () {
        var zoom = map.getZoom(), items = collect(zoom), out = {};
        var comps = components(items);
        Object.keys(comps).forEach(function (k) {
          var comp = comps[k];
          var ov = override('land', function (a) { return comp.some(function (it) { return it.p.id === a.placeId; }); });
          if (!ov && comp.length < 2) return;
          var name = ov ? ov.name : landName(comp, items, comps);
          comp.forEach(function (it) { out[it.p.id] = name; });
        });
        archipelagos(items).forEach(function (a) {
          a.group.forEach(function (it) { out[it.p.id] = a.text; });
        });
        return out;
      },
      setAreas: function (list) {
        areas = list || [];
      },
      /** Le nom de terre ou d'eau sous ce point (coordonnées de calque), ou null. */
      labelAt: function (lp) {
        for (var i = 0; i < labels.length; i++) {
          var r = labels[i].rect;
          if (r && lp.x >= r.x1 - 4 && lp.x <= r.x2 + 4 && lp.y >= r.y1 - 4 && lp.y <= r.y2 + 4) return labels[i];
        }
        return null;
      },
    };
  };
})();
