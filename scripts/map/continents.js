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

  window.createContinents = function (o) {
    var map = o.map, L = o.L;
    var pane = map.createPane('continents');
    pane.style.zIndex = 350;
    pane.style.pointerEvents = 'none';
    var canvas = L.DomUtil.create('canvas', 'leaflet-zoom-animated', pane);
    var drawnBounds = null;
    var areas = [];
    var labels = []; // noms dessinés (pour les toucher), en coordonnées de calque
    var stainCache = {};
    var pending = false;

    var drawnZoom = null;
    // Zoom sans animation (barre de zoom, pincement) : la toile suit en s'étirant, en attendant d'être redessinée.
    map.on('zoom', function () {
      if (!drawnBounds || drawnZoom === null) return;
      L.DomUtil.setTransform(canvas, map.latLngToLayerPoint(drawnBounds.getNorthWest()), map.getZoomScale(map.getZoom(), drawnZoom));
    });
    map.on('zoomanim', function (e) {
      if (!drawnBounds) return;
      var scale = map.getZoomScale(e.zoom);
      var offset = map._latLngBoundsToNewLayerBounds(drawnBounds, e.zoom, e.center).min;
      L.DomUtil.setTransform(canvas, offset, scale);
    });

    function schedule() {
      if (pending) return;
      pending = true;
      requestAnimationFrame(function () {
        pending = false;
        draw();
      });
    }

    // ---------------------------------------------------------------- Le champ de terre
    function radiusPx(p, zoom, lat) {
      var mpp = (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (256 * Math.pow(2, zoom));
      var geo = (0.7 * SIZE_METERS[Math.max(0, Math.min(6, Math.round(p.size) - 1))]) / mpp;
      return GEN * Math.max(geo, (o.mini ? 0.5 : 1.6) * o.iconPx(p.size, zoom));
    }
    function collect(zoom) {
      var out = [], ms = o.getMarkers();
      for (var id in ms) {
        var c = ms[id];
        if (c.place.kind !== 'place') continue;
        var ll = c.marker.getLatLng();
        var lp = map.latLngToLayerPoint(ll);
        out.push({ c: c, p: c.place, terrain: c.place.terrain || 'land', lp: lp, r: radiusPx(c.place, zoom, ll.lat) });
      }
      return out;
    }
    function computeField(items, topLeft, W, H, cell, zoom) {
      var gw = Math.ceil(W / cell) + 1, gh = Math.ceil(H / cell) + 1, n = gw * gh;
      var cont = new Float32Array(n), moatC = new Float32Array(n), wet = new Float32Array(n);
      var noise = new Float32Array(n).fill(NaN);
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
      var lands = items.filter(function (it) { return it.terrain === 'land'; });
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
        if (it.terrain === 'land') each(it, 2.6, function (k, d2) { cont[k] += Math.exp(-d2 / r2); });
        else if (it.terrain === 'island') {
          var m2 = r2 * 1.35 * 1.35, sc = room(it, lands);
          it.isleRoom = isles.map(function (o2) { return o2 === it ? 0 : smooth(0.5, 1.2, it.lp.distanceTo(o2.lp) / ((it.r + o2.r) / 2)); });
          if (sc > 0) each(it, 3.5, function (k, d2) { moatC[k] += sc * Math.exp(-d2 / m2); });
        } else {
          // Un lieu « Eau » creuse toujours, même tout près d'un autre lieu (un lac dans une ville).
          var w2 = r2 * 0.95 * 0.95;
          each(it, 2.6, function (k, d2) { wet[k] += Math.exp(-d2 / w2); });
        }
      });
      var f = new Float32Array(n);
      // Le fossé d'une île et le creux d'une eau retranchent une part de la terre (pas une quantité fixe) : même une terre
      // faite de beaucoup de lieux s'ouvre autour d'une île ou d'un lac.
      for (var k = 0; k < n; k++) {
        f[k] = cont[k] > 0.02 ? Math.min(cont[k], 1.3) * (1 - Math.min(1, 1.2 * moatC[k])) * (1 - Math.min(1, 1.3 * wet[k])) + nz(k) : -1;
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
          var own = Math.exp(-d2 / o2) + nz(k) - 1.3 * moat;
          if (own > f[k]) f[k] = own;
        });
      });
      return { f: f, gw: gw, gh: gh, cell: cell, abs: abs };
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

    // ---------------------------------------------------------------- Taches d'aquarelle (comme stainSvg de runtime.js)
    function stainPaths(place) {
      var cols = place.colors && place.colors.length ? place.colors.slice(0, 4) : null;
      var r = rng(o.hash(place.id)), list = cols || ['#b8955c'], out = [];
      for (var i = 0; i < list.length; i++) {
        var cx = 100 + (r() - 0.5) * 44, cy = 100 + (r() - 0.5) * 44, rad = 50 + r() * 18, pts = [], n = 10;
        for (var k = 0; k < n; k++) {
          var a = (k / n) * Math.PI * 2, rr = rad * (0.7 + r() * 0.35);
          pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
        }
        out.push({ pts: pts, color: list[i], alpha: cols ? 0.5 - i * 0.05 : 0.16 });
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

      canvas.width = PW;
      canvas.height = PH;
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
      L.DomUtil.setPosition(canvas, topLeft);
      drawnBounds = L.latLngBounds(map.layerPointToLatLng(topLeft), map.layerPointToLatLng(topLeft.add([W, H])));
      drawnZoom = zoom;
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
      // 5. Taches d'aquarelle des lieux : sur la terre pour un lieu Terre / Île, sur l'eau pour un lieu Eau.
      var landSt = layer(PW, PH), waterSt = layer(PW, PH), any = [false, false];
      [landSt, waterSt].forEach(function (cv) { cv.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0); });
      items.forEach(function (it) {
        if (it.c.hidden || !map.hasLayer(it.c.marker)) return;
        var px = o.iconPx(it.p.size, zoom);
        if (it.c.group && it.c.group.count > 1) px = Math.max(px, 30);
        var img = stainImage(it.p, px, dpr);
        var x = it.lp.x - topLeft.x - 2 * px - img.margin, y = it.lp.y - topLeft.y - 1.9 * px - img.margin;
        var wet = it.terrain === 'water';
        (wet ? waterSt : landSt).getContext('2d').drawImage(img.cv, x, y, img.S + img.margin * 2, img.S + img.margin * 2);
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
      var lands = items.filter(function (it) { return it.terrain === 'land'; });
      var parent = lands.map(function (_, i) { return i; });
      function find(i) { return parent[i] === i ? i : (parent[i] = find(parent[i])); }
      for (var i = 0; i < lands.length; i++) {
        for (var j = i + 1; j < lands.length; j++) {
          var a = lands[i], b = lands[j], d = a.lp.distanceTo(b.lp);
          if (d > 2.6 * (a.r + b.r)) continue;
          var h = d / 2;
          if (Math.exp(-(h * h) / (a.r * a.r)) + Math.exp(-(h * h) / (b.r * b.r)) > T + 0.05) parent[find(i)] = find(j);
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
      var waterItems = items.filter(function (it) { return it.terrain === 'water'; });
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
