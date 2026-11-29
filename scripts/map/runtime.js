/* Moteur de la carte des rêves (tourne dans une page à part : WebView sur Android, iframe sur web/PC).
 * Aucune carte géographique : un parchemin vierge où n'apparaissent que les lieux rêvés.
 * Reçoit l'état depuis l'app ({type:'state', places, selectedId, fit, view}) et renvoie
 * les actions (select, move, view). Voir src/map/DreamMap.tsx. */
(function () {
  'use strict';
  var L = window.L;

  // ------------------------------------------------------------ Communication avec l'app
  function send(msg) {
    var s = JSON.stringify(msg);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s);
    else if (window.parent && window.parent !== window) window.parent.postMessage({ __dreammap: true, payload: s }, '*');
  }
  function onMessage(e) {
    var d = e.data;
    if (d && d.__dreammapHost) d = d.payload;
    if (typeof d === 'string') {
      try {
        d = JSON.parse(d);
      } catch (_) {
        return;
      }
    }
    if (!d || !d.type) return;
    if (d.type === 'state') applyState(d);
    else if (d.type === 'focus') focus(d.id);
    else if (d.type === 'fit') fitAll(true);
  }
  window.addEventListener('message', onMessage);
  document.addEventListener('message', onMessage);

  // ------------------------------------------------------------ Calculs (identiques à src/map/geometry.ts)
  var MIN_PX = 16, MAX_PX = 180;
  function iconPx(size, zoom) {
    var factor = Math.min(1.7, Math.max(0.42, Math.pow(2, (zoom - 12) * 0.3)));
    var px = (22 + 12 * (size || 3)) * factor;
    return Math.round(Math.min(MAX_PX, Math.max(MIN_PX, px)));
  }
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function rng(seed) {
    var s = seed || 1;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ------------------------------------------------------------ La carte
  var map = L.map('map', {
    crs: L.CRS.EPSG3857,
    zoomControl: false,
    attributionControl: false,
    minZoom: 2,
    maxZoom: 20,
    // Zoom continu (comme Google Maps) : la molette et le pincement avancent par petits pas.
    zoomSnap: 0,
    zoomDelta: 0.75,
    wheelPxPerZoomLevel: 130,
    wheelDebounceTime: 25,
    maxBounds: [[-85, -200], [85, 200]],
    maxBoundsViscosity: 0.8,
    worldCopyJump: false,
    tap: true,
  }).setView([46.6, 2.4], 5);

  // Papier : texture dessinée tuile par tuile (elle suit la carte quand on la déplace).
  var Paper = L.GridLayer.extend({
    createTile: function (c) {
      var tile = document.createElement('canvas');
      tile.width = tile.height = 256;
      var g = tile.getContext('2d');
      var r = rng(hash(c.x + ':' + c.y + ':' + c.z));
      for (var i = 0; i < 260; i++) {
        var a = r() * 0.07;
        g.fillStyle = r() > 0.5 ? 'rgba(220,200,255,' + a + ')' : 'rgba(5,3,15,' + (a * 1.6) + ')';
        g.fillRect(r() * 256, r() * 256, 1 + r() * 1.6, 1 + r() * 1.6);
      }
      g.lineWidth = 0.6;
      for (var j = 0; j < 9; j++) {
        g.strokeStyle = 'rgba(200,180,255,' + (0.025 + r() * 0.03) + ')';
        g.beginPath();
        var x = r() * 256, y = r() * 256, ang = r() * Math.PI, len = 10 + r() * 40;
        g.moveTo(x, y);
        g.quadraticCurveTo(x + Math.cos(ang) * len * 0.5 + r() * 6, y + Math.sin(ang) * len * 0.5 + r() * 6, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
        g.stroke();
      }
      return tile;
    },
  });
  new Paper({ pane: 'tilePane', updateWhenZooming: false, keepBuffer: 4 }).addTo(map);

  // Méridiens et parallèles à l'encre, plus fins quand on zoome.
  var gridRenderer = L.canvas({ padding: 0.3 });
  var gridLayer = L.layerGroup().addTo(map);
  function gridStep(z) {
    if (z < 3) return 30;
    if (z < 5) return 10;
    if (z < 7) return 5;
    if (z < 9) return 1;
    if (z < 11) return 0.25;
    if (z < 13) return 0.05;
    if (z < 15) return 0.01;
    return 0.002;
  }
  function drawGrid() {
    gridLayer.clearLayers();
    var b = map.getBounds().pad(0.3);
    var step = gridStep(map.getZoom());
    var style = { renderer: gridRenderer, color: '#6b5f9e', weight: 1, opacity: 0.28, dashArray: '1 7', interactive: false };
    var s = Math.max(-85, b.getSouth()), n = Math.min(85, b.getNorth());
    var w = Math.max(-200, b.getWest()), e = Math.min(200, b.getEast());
    var count = 0;
    for (var lat = Math.ceil(s / step) * step; lat <= n && count < 80; lat += step, count++) L.polyline([[lat, w], [lat, e]], style).addTo(gridLayer);
    count = 0;
    for (var lon = Math.ceil(w / step) * step; lon <= e && count < 80; lon += step, count++) L.polyline([[s, lon], [n, lon]], style).addTo(gridLayer);
  }
  map.on('moveend', drawGrid);

  // ------------------------------------------------------------ Lieux
  var markers = {}; // id -> { marker, place }
  var places = [];
  var selectedId = null;
  var firstState = true;
  // Continents, îles et océans (scripts/map/continents.js) : dessinés sous les lieux.
  var strokes = []; // coups de pinceau (collection strokes), dans l'ordre où ils ont été faits
  var continents = window.createContinents({
    map: map,
    L: L,
    iconPx: iconPx,
    hash: hash,
    getMarkers: function () { return markers; },
    getStrokes: function () { return strokes; },
  });
  map.on('moveend', function () {
    if (!sliding) continents.refresh();
  });
  map.on('resize', continents.refresh);

  function stainSvg(place) {
    // Pas de couleur choisie dans les rêves = pas de tache (les couleurs ne servent que si on les utilise).
    var list = (place.colors || []).slice(0, 4);
    if (!list.length) return '';
    var r = rng(hash(place.id));
    var out = '<svg class="stain" viewBox="0 0 200 200" aria-hidden="true">';
    for (var i = 0; i < list.length; i++) {
      var cx = 100 + (r() - 0.5) * 44, cy = 100 + (r() - 0.5) * 44;
      var rad = 50 + r() * 18;
      var pts = [], n = 10;
      for (var k = 0; k < n; k++) {
        var a = (k / n) * Math.PI * 2, rr = rad * (0.7 + r() * 0.35);
        pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
      }
      var d = 'M' + ((pts[0][0] + pts[n - 1][0]) / 2).toFixed(1) + ' ' + ((pts[0][1] + pts[n - 1][1]) / 2).toFixed(1);
      for (var q = 0; q < n; q++) {
        var p = pts[q], o = pts[(q + 1) % n];
        d += ' Q' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + ' ' + ((p[0] + o[0]) / 2).toFixed(1) + ' ' + ((p[1] + o[1]) / 2).toFixed(1);
      }
      var op = 0.5 - i * 0.05;
      out += '<path d="' + d + 'Z" fill="' + esc(list[i]) + '" fill-opacity="' + op + '" filter="url(#wc)"/>';
    }
    return out + '</svg>';
  }

  function iconFor(place, group) {
    var px = iconPx(place.size, map.getZoom(), place.lat);
    var count = group ? group.count : 1;
    if (count > 1) px = Math.max(px, 30); // un regroupement reste lisible même tout petit
    // Le nom apparaît en fondu entre 20 et 30 px (rien ne surgit d'un coup).
    var always = place.id === selectedId || count > 1;
    var showLabel = always || px >= 20;
    var lblAlpha = always ? 1 : Math.max(0, Math.min(1, (px - 20) / 10));
    var fontPx = Math.max(12, Math.min(22, Math.round(px * 0.2)));
    var label = count > 1 ? group.label : place.name;
    var cls = 'pl' + (place.id === selectedId ? ' sel' : '') + (place.kind === 'vehicle' ? ' veh' : '') + (place.real ? ' real' : ' dream') + (place.draggable ? ' drag' : '') + (count > 1 ? ' grp' : '') + (markers[place.id] && markers[place.id].back ? ' back' : '');
    var html =
      '<div class="' + cls + '" style="width:' + px + 'px;height:' + px + 'px">' +
      // Les taches des lieux sont dessinées avec les continents (coupées à la côte) ; celles des véhicules, ici.
      (place.kind === 'vehicle' ? '<div class="stainWrap">' + stainSvg(place) + '</div>' : '') +
      '<svg class="ico" viewBox="0 0 512 512" role="img" aria-label="' + esc(place.name) + '">' + place.icon + '</svg>' +
      (count > 1 ? badge(px, count) : '') +
      (showLabel ? '<div class="lbl' + (count > 1 && group.area ? ' area' : '') + '" style="font-size:' + fontPx + 'px;opacity:' + lblAlpha.toFixed(2) + '">' + esc(label) + '</div>' : '') +
      '</div>';
    if (markers[place.id]) markers[place.id].iconZoom = map.getZoom();
    return L.divIcon({ className: 'plWrap', html: html, iconSize: [px, px], iconAnchor: [px / 2, px / 2] });
  }

  function badge(px, count) {
    var b = Math.round(Math.max(15, Math.min(24, px * 0.42)));
    return '<div class="badge" style="min-width:' + b + 'px;height:' + b + 'px;line-height:' + (b - 2) + 'px;font-size:' + Math.round(b * 0.6) + 'px;right:' + -Math.round(b * 0.75) + 'px;top:' + -Math.round(b * 0.45) + 'px">×' + count + '</div>';
  }

  function zOffset(place) {
    var z = (place.layer || 0) * 100000 + (8 - place.size) * 1000;
    if (place.kind === 'vehicle') z += 500;
    if (place.id === selectedId) z += 10000000;
    return z;
  }

  // ------------------------------------------------------------ Apparitions et disparitions en douceur
  function showMarker(m) {
    if (m.leaveTimer) {
      clearTimeout(m.leaveTimer);
      m.leaveTimer = null;
      var el0 = m.marker.getElement();
      if (el0) el0.classList.remove('leaving');
    }
    if (map.hasLayer(m.marker)) return;
    m.marker.addTo(map);
    var el = m.marker.getElement();
    if (el) {
      el.classList.add('entering');
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          el.classList.remove('entering');
        });
      });
    }
  }
  function hideMarker(m) {
    if (!map.hasLayer(m.marker) || m.leaveTimer) return;
    var el = m.marker.getElement();
    if (el) el.classList.add('leaving');
    m.leaveTimer = setTimeout(function () {
      m.leaveTimer = null;
      var e2 = m.marker.getElement();
      if (e2) e2.classList.remove('leaving');
      if (m.hidden) map.removeLayer(m.marker);
    }, 300);
  }
  // Pendant un zoom, les dessins grandissent ou rétrécissent avec la carte au lieu de sauter à la fin.
  function iconScale(m, zoom, animate) {
    var el = m.marker.getElement(), pl = el && el.firstChild;
    if (!pl || !m.iconZoom) return;
    var base = iconPx(m.place.size, m.iconZoom), to = iconPx(m.place.size, zoom);
    if (m.group && m.group.count > 1) {
      base = Math.max(base, 30);
      to = Math.max(to, 30);
    }
    pl.style.transition = animate ? 'transform 0.3s cubic-bezier(0.2, 0.7, 0.3, 1)' : 'none';
    pl.style.transform = 'scale(' + (to / base).toFixed(4) + ')';
  }
  map.on('zoomanim', function (e) {
    for (var id in markers) iconScale(markers[id], e.zoom, true);
  });
  map.on('zoom', function () {
    if (map._animatingZoom) return;
    for (var id in markers) iconScale(markers[id], map.getZoom(), false);
  });

  function upsert(place) {
    var cur = markers[place.id];
    if (!cur) {
      var start = vehicleStart(place);
      var m = L.marker(start || [place.lat, place.lon], { icon: iconFor(place), draggable: !!place.draggable, keyboard: true, title: place.name, riseOnHover: false, autoPanOnFocus: false });
      m.on('click', function (e) {
        if (drawing) {
          // En dessinant un trajet, toucher un lieu ajoute un point sur ce lieu.
          var ll = m.getLatLng();
          send({ type: 'tap', lat: ll.lat, lon: ll.lng });
          return;
        }
        var c = markers[place.id];
        if (c && c.group && c.group.count > 1 && zoomInto(c.group)) return;
        send({ type: 'select', id: place.id });
      });
      m.on('dragstart', function () {
        m._dragging = true;
      });
      m.on('drag', continents.refresh); // la terre suit le lieu qu'on fait glisser
      m.on('dragend', function () {
        m._dragging = false;
        var ll = m.getLatLng();
        markers[place.id].place.lat = ll.lat;
        markers[place.id].place.lon = ll.lng;
        send({ type: 'move', id: place.id, lat: ll.lat, lon: ll.lng });
        declutter();
        continents.refresh();
      });
      m.addTo(map);
      markers[place.id] = { marker: m, place: place };
      cur = markers[place.id];
      setupTrip(cur);
    } else {
      cur.place = place;
      setupTrip(cur);
      if (cur.trip) moveVehicle(cur, true);
      else if (!cur.marker._dragging) cur.marker.setLatLng([place.lat, place.lon]);
      cur.marker.setIcon(iconFor(place, cur.group));
      if (cur.marker.dragging) place.draggable ? cur.marker.dragging.enable() : cur.marker.dragging.disable();
    }
    cur.marker.setZIndexOffset(zOffset(place));
  }

  // ------------------------------------------------------------ Regroupement au dézoom
  // Chaque lieu connaît ses zones (`groups` : pays → région → département → ville → quartier → lieux parents →
  // lui-même ; voir src/map/cluster.ts). Quand deux dessins se chevauchent, on les range sous leur zone commune
  // la plus précise — en commençant toujours par les zones les plus précises : on passe ainsi de la ville au
  // département, à la région, au pays. Un regroupement porte toujours le nom de sa zone, jamais celui d'un lieu
  // au hasard (sauf si la zone EST un lieu : « Cité de verre ×3 »). Les véhicules rejoignent le regroupement
  // qu'ils touchent.
  function footprint(px, label) {
    if (px < 24 || !label) return { w: px, h: px };
    // Le nom s'écrit sous le dessin : il prend de la place en largeur.
    var fontPx = Math.max(12, Math.min(22, Math.round(px * 0.2)));
    return { w: Math.max(px, Math.min(260, label.length * fontPx * 0.56 + 12)), h: px + fontPx + 8 };
  }
  function priority(a, b) {
    if ((a.id === selectedId) !== (b.id === selectedId)) return a.id === selectedId ? -1 : 1;
    if (b.size !== a.size) return b.size - a.size;
    if ((b.layer || 0) !== (a.layer || 0)) return (b.layer || 0) - (a.layer || 0);
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  }
  /** Zone commune la plus précise de deux ascendances (même logique que commonNode, src/map/cluster.ts). */
  function commonNode(a, b) {
    var best = null;
    for (var i = 0; i < a.length; i++) {
      var n = a[i];
      if (best && n.rank <= best.rank) continue;
      for (var j = 0; j < b.length; j++) if (b[j].key === n.key) { best = n; break; }
    }
    return best;
  }
  function selfKey(c) {
    var g = c.place.groups || [];
    return g.length ? g[g.length - 1].key : 'place:' + c.place.id;
  }
  /** Le lieu qui représente un regroupement : le lieu choisi, sinon le lieu qui EST la zone, sinon le plus gros. */
  function pickLead(members, node) {
    var sorted = members.slice().sort(function (a, b) { return priority(a.place, b.place); });
    if (sorted[0].place.id === selectedId) return sorted[0];
    if (node) for (var i = 0; i < sorted.length; i++) if (selfKey(sorted[i]) === node.key) return sorted[i];
    return sorted[0];
  }
  /** Nom d'un regroupement sans zone commune : les grandes zones de ses lieux (« France · Japon »). */
  function mixedLabel(members) {
    var count = {};
    var names = [];
    for (var i = 0; i < members.length; i++) {
      var g = members[i].place.groups;
      var top = g && g.length ? g[0].label : members[i].place.name;
      if (!count[top]) names.push(top);
      count[top] = (count[top] || 0) + 1;
    }
    names.sort(function (a, b) { return count[b] - count[a] || (a < b ? -1 : 1); });
    return names.length <= 2 ? names.join(' · ') : names.slice(0, 2).join(', ') + ' +' + (names.length - 2);
  }
  function hasNode(groups, key) {
    for (var i = 0; i < (groups || []).length; i++) if (groups[i].key === key) return true;
    return false;
  }
  /** Lieux imaginaires sans parent (« Terres rêvées ») : ils se rangent dans le regroupement qu'ils touchent. */
  function isOrphan(item) {
    return item.path.length > 0 && item.path[0].key === 'dreamlands' && item.path.length <= 2 && item.members.length === 1;
  }
  function absorbingNode(orphan, other) {
    if (!isOrphan(orphan) || isOrphan(other)) return null;
    if (other.node) return other.node;
    var p = other.path;
    return p.length ? p[p.length - 1] : null;
  }
  function uniqNames(list) {
    return list.filter(function (v, i) { return v && list.indexOf(v) === i; });
  }
  function makeItem(members, node, zoom) {
    var lead = pickLead(members, node);
    var single = members.length === 1;
    var label = single ? lead.place.name : node ? node.label : mixedLabel(members);
    // Lieux imaginaires sans parent : le regroupement prend le nom de leur terre (Terres de la Cité de verre…).
    if (!single && node && node.key === 'dreamlands' && landNames) {
      var lns = uniqNames(members.map(function (m) { return landNames[m.place.id]; }));
      if (lns.length === 1) label = lns[0];
    }
    var px = iconPx(lead.place.size, zoom);
    if (!single) px = Math.max(px, 30);
    // Ascendance du regroupement : celle de sa zone (on ne peut plus descendre plus bas).
    var path = single ? lead.place.groups || [] : [];
    if (!single && node) {
      var holder = lead;
      if (!hasNode(lead.place.groups, node.key)) for (var h = 0; h < members.length; h++) if (hasNode(members[h].place.groups, node.key)) holder = members[h];
      var g = holder.place.groups || [];
      for (var i = 0; i < g.length; i++) {
        path.push(g[i]);
        if (g[i].key === node.key) break;
      }
    }
    return {
      members: members,
      lead: lead,
      node: single ? null : node,
      label: label,
      path: path,
      pt: map.latLngToLayerPoint(lead.marker.getLatLng()),
      fp: footprint(px, px >= 28 || !single ? label : ''),
    };
  }
  function overlaps(a, b) {
    return Math.abs(a.pt.x - b.pt.x) < (a.fp.w + b.fp.w) / 2 * 0.85 && Math.abs(a.pt.y - b.pt.y) < (a.fp.h + b.fp.h) / 2 * 0.85;
  }
  function declutter() {
    var zoom = map.getZoom();
    landNames = continents.landNames();
    var items = [];
    var vehicles = [];
    var free = [];
    for (var id in markers) {
      var c = markers[id];
      if (c.marker._dragging) free.push(c);
      else if (c.place.kind === 'vehicle') vehicles.push(c);
      else items.push(makeItem([c], null, zoom));
    }
    // On regroupe d'abord les chevauchements qui ont la zone commune la plus précise, un à la fois.
    for (var guard = 0; guard < 2000; guard++) {
      var best = null;
      for (var i = 0; i < items.length; i++) {
        for (var j = i + 1; j < items.length; j++) {
          if (!overlaps(items[i], items[j])) continue;
          var node = commonNode(items[i].path, items[j].path);
          // Un lieu imaginaire sans parent qui touche un autre regroupement le rejoint (sans changer son nom).
          if (!node) node = absorbingNode(items[i], items[j]) || absorbingNode(items[j], items[i]);
          var rank = node ? (node.key === 'dreamlands' ? 0 : node.rank) : -1;
          if (node && node !== commonNode(items[i].path, items[j].path)) rank = -0.5;
          if (!best || rank > best.rank) best = { i: i, j: j, node: node, rank: rank };
        }
      }
      if (!best) break;
      // On ne cache que ce qui gêne : les deux qui se chevauchent. Le regroupement prend le nom de leur zone
      // commune ; s'il touche ensuite un autre lieu de la même zone, celui-ci le rejoindra au tour suivant.
      var merged = items[best.i].members.concat(items[best.j].members);
      var keep = [];
      for (var k = 0; k < items.length; k++) if (k !== best.i && k !== best.j) keep.push(items[k]);
      keep.push(makeItem(merged, best.node, zoom));
      items = keep;
    }
    for (var f = 0; f < free.length; f++) items.push({ members: [free[f]], lead: free[f], node: null, label: free[f].place.name });
    for (var n = 0; n < items.length; n++) {
      var gr = items[n];
      gr.vehicles = [];
      gr.shown = -1;
      for (var q = 0; q < gr.members.length; q++) {
        var m = gr.members[q];
        var lead = m === gr.lead;
        m.group = null;
        m.hidden = !lead;
        if (!lead) hideMarker(m);
      }
    }
    for (var v = 0; v < vehicles.length; v++) {
      vehicles[v].group = null;
      vehicles[v].hidden = false;
      vehicles[v].marker.setIcon(iconFor(vehicles[v].place));
      vehicles[v].marker.setZIndexOffset(zOffset(vehicles[v].place));
    }
    lastItems = items;
    lastVehicles = vehicles;
    assignVehicles();
  }
  var lastItems = [];
  var lastVehicles = [];
  var landNames = null;
  /**
   * Les véhicules rejoignent le regroupement qu'ils touchent (sauf le véhicule choisi) et en ressortent en
   * continuant leur voyage. Appelé après chaque regroupement et pendant que les véhicules avancent.
   */
  function assignVehicles() {
    var zoom = map.getZoom();
    for (var h = 0; h < lastItems.length; h++) lastItems[h].vehicles = [];
    for (var v = 0; v < lastVehicles.length; v++) {
      var vc = lastVehicles[v];
      if (!markers[vc.place.id]) continue;
      var host = null;
      if (vc.place.id !== selectedId) {
        var vi = { pt: map.latLngToLayerPoint(vc.marker.getLatLng()), fp: footprint(iconPx(vc.place.size, zoom), '') };
        for (var k = 0; k < lastItems.length; k++) {
          if (lastItems[k].members.length > 1 && overlaps(lastItems[k], vi)) {
            host = lastItems[k];
            break;
          }
        }
      }
      if (host) host.vehicles.push(vc);
      vc.hidden = !!host;
      if (host) hideMarker(vc);
      else showMarker(vc);
    }
    for (var n = 0; n < lastItems.length; n++) {
      var gr = lastItems[n];
      var count = gr.members.length + gr.vehicles.length;
      if (count === gr.shown) continue;
      gr.shown = count;
      var info = { count: count, area: count > 1 && (!gr.node || gr.node.area), label: gr.label, members: gr.members.concat(gr.vehicles) };
      gr.lead.group = info;
      gr.lead.marker.setIcon(iconFor(gr.lead.place, info));
      showMarker(gr.lead);
      gr.lead.marker.setZIndexOffset(zOffset(gr.lead.place));
    }
  }
  /** Clic sur un regroupement : on zoome pour séparer ses lieux. Faux s'ils sont au même endroit. */
  function zoomInto(group) {
    var pts = group.members.map(function (m) { return m.marker.getLatLng(); });
    var b = L.latLngBounds(pts);
    var target = Math.min(map.getMaxZoom(), map.getBoundsZoom(b.pad(0.6)));
    if (target <= map.getZoom() + 0.2) {
      if (map.getZoom() >= map.getMaxZoom() - 0.5) return false;
      target = Math.min(map.getMaxZoom(), map.getZoom() + 2);
    }
    map.flyTo(b.getCenter(), target, { duration: 0.7 });
    return true;
  }
  map.on('zoomend', function () {
    if (!sliding) declutter();
  });

  // ------------------------------------------------------------ Véhicules qui voyagent
  // Lents et contemplatifs : un véhicule avance sur son trajet d'après l'heure réelle (le monde continue de vivre
  // quand la carte est fermée). Aller, pause, retour (dessin retourné), pause ; ou boucle si le trajet revient à
  // son départ. Un long voyage dure plus longtemps, mais pas en proportion (sinon les grands trajets sembleraient
  // figés) : environ 2 min pour une rue, 5 min pour 10 km, 10 min pour 600 km. Il ralentit quand la souris
  // s'approche, s'arrête quand on le choisit. « Réduire les animations » : il reste immobile.
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var STATION_PAUSE = 25000;
  function meters(a, b) {
    var dLat = (b[0] - a[0]) * 111320;
    var dLon = (b[1] - a[1]) * 111320 * Math.cos(((a[0] + b[0]) / 2) * Math.PI / 180);
    return Math.sqrt(dLat * dLat + dLon * dLon);
  }
  function makeTrip(id, path) {
    var cum = [0], total = 0;
    for (var i = 1; i < path.length; i++) {
      total += meters(path[i - 1], path[i]);
      cum.push(total);
    }
    var loop = path.length > 2 && meters(path[0], path[path.length - 1]) < Math.max(30, total * 0.05);
    var oneWay = (2 + 3 * Math.log10(1 + total / 1000)) * 60000;
    var cycle = loop ? oneWay : 2 * (oneWay + STATION_PAUSE);
    return { key: JSON.stringify(path), path: path, cum: cum, total: total, loop: loop, oneWay: oneWay, cycle: cycle, seed: (hash(id) % 10000) / 10000 };
  }
  function pointAlong(trip, d) {
    var c = trip.cum, p = trip.path;
    for (var i = 1; i < c.length; i++) {
      if (d <= c[i] || i === c.length - 1) {
        var seg = c[i] - c[i - 1];
        var f = seg > 0 ? Math.max(0, Math.min(1, (d - c[i - 1]) / seg)) : 0;
        return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * f, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * f];
      }
    }
    return p[0];
  }
  /** Où en est le voyage à cette heure : position et sens (retour = dessin retourné). */
  function tripAt(trip, clock) {
    var t = ((clock + trip.seed * trip.cycle) % trip.cycle + trip.cycle) % trip.cycle;
    if (trip.loop) return { ll: pointAlong(trip, (t / trip.oneWay) * trip.total), back: false };
    // Départ et arrivée en douceur.
    var ease = function (x) { return 0.5 - 0.5 * Math.cos(Math.PI * x); };
    if (t < STATION_PAUSE) return { ll: trip.path[0], back: false };
    t -= STATION_PAUSE;
    if (t < trip.oneWay) return { ll: pointAlong(trip, ease(t / trip.oneWay) * trip.total), back: false };
    t -= trip.oneWay;
    if (t < STATION_PAUSE) return { ll: trip.path[trip.path.length - 1], back: true };
    t -= STATION_PAUSE;
    return { ll: pointAlong(trip, (1 - ease(Math.min(1, t / trip.oneWay))) * trip.total), back: true };
  }
  function vehicleStart(place) {
    if (!place.path || place.path.length < 2) return null;
    return tripAt(makeTrip(place.id, place.path), Date.now()).ll;
  }
  function setupTrip(cur) {
    var path = cur.place.path;
    if (!path || path.length < 2) {
      cur.trip = null;
      return;
    }
    var key = JSON.stringify(path);
    if (cur.trip && cur.trip.key === key) return;
    cur.trip = makeTrip(cur.place.id, path);
    if (cur.clock === undefined) {
      cur.clock = Date.now();
      cur.speed = 1;
    }
    moveVehicle(cur, true);
  }
  function moveVehicle(cur, force) {
    var at = tripAt(cur.trip, cur.clock);
    var old = cur.marker.getLatLng();
    if (force || Math.abs(old.lat - at.ll[0]) > 1e-9 || Math.abs(old.lng - at.ll[1]) > 1e-9) cur.marker.setLatLng(at.ll);
    if (at.back !== !!cur.back) {
      cur.back = at.back;
      var el = cur.marker.getElement && cur.marker.getElement();
      var pl = el && el.querySelector('.pl');
      if (pl) pl.classList.toggle('back', cur.back);
    }
    drawWake(cur);
  }
  // Petite traînée d'encre derrière le véhicule : là où il était ces 40 dernières secondes, de plus en plus pâle.
  var wakeRenderer = L.canvas({ padding: 0.3 });
  var wakeLayer = L.layerGroup().addTo(map);
  function drawWake(cur) {
    if (!cur.wake) cur.wake = [];
    var show = !reduceMotion && !cur.hidden && map.hasLayer(cur.marker);
    var pts = [];
    if (show) for (var k = 0; k <= 5; k++) pts.push(tripAt(cur.trip, cur.clock - k * 8000).ll);
    for (var i = 0; i < 5; i++) {
      var seg = show && (pts[i][0] !== pts[i + 1][0] || pts[i][1] !== pts[i + 1][1]) ? [pts[i], pts[i + 1]] : null;
      if (!seg) {
        if (cur.wake[i]) {
          wakeLayer.removeLayer(cur.wake[i]);
          cur.wake[i] = null;
        }
        continue;
      }
      if (!cur.wake[i]) cur.wake[i] = L.polyline(seg, { renderer: wakeRenderer, color: '#d9b98a', weight: 2, opacity: 0.32 * (1 - i / 5), dashArray: '2 5', interactive: false, lineCap: 'round' }).addTo(wakeLayer);
      else cur.wake[i].setLatLngs(seg);
    }
  }
  function clearWake(cur) {
    if (!cur.wake) return;
    for (var i = 0; i < cur.wake.length; i++) if (cur.wake[i]) wakeLayer.removeLayer(cur.wake[i]);
    cur.wake = [];
  }
  var pointer = null;
  map.on('mousemove', function (e) {
    pointer = e.containerPoint;
  });
  map.on('mouseout', function () {
    pointer = null;
  });
  var lastTick = 0, lastAssign = 0;
  function tick(now) {
    requestAnimationFrame(tick);
    if (now - lastTick < 90) return; // une dizaine d'images par seconde suffit pour un voyage lent
    var dt = lastTick ? Math.min(now - lastTick, 60000) : 0;
    lastTick = now;
    if (map._animatingZoom) return;
    var moved = false;
    for (var id in markers) {
      var cur = markers[id];
      if (!cur.trip) continue;
      var target = 1;
      if (id === selectedId) target = 0;
      else if (pointer && map.hasLayer(cur.marker)) {
        var pt = map.latLngToContainerPoint(cur.marker.getLatLng());
        if (pt.distanceTo(pointer) < iconPx(cur.place.size, map.getZoom()) / 2 + 40) target = 0.12;
      }
      cur.speed += (target - cur.speed) * Math.min(1, dt / 500);
      cur.clock += dt * cur.speed;
      moveVehicle(cur, false);
      moved = true;
    }
    if (moved && now - lastAssign > 600) {
      lastAssign = now;
      assignVehicles();
    }
  }
  if (!reduceMotion) requestAnimationFrame(tick);
  // Dans un regroupement ou au départ d'un zoom : la traînée suit.
  map.on('zoomend', function () {
    for (var id in markers) if (markers[id].trip) drawWake(markers[id]);
  });

  // Trajet d'un véhicule : invisible d'habitude, montré en pointillés quand le véhicule est choisi ou qu'on le dessine.
  var drawing = false;
  var routeLayer = L.layerGroup().addTo(map);
  function showRoute(points, editing) {
    routeLayer.clearLayers();
    if (!points || !points.length) return;
    var ll = points.map(function (p) { return [p[0], p[1]]; });
    if (ll.length > 1) L.polyline(ll, { color: '#d48f52', weight: 3, opacity: 0.85, dashArray: '6 7', interactive: false }).addTo(routeLayer);
    if (editing)
      ll.forEach(function (p, i) {
        L.circleMarker(p, { radius: i === ll.length - 1 ? 6 : 4, color: '#fbe3bd', weight: 1.5, fillColor: '#d48f52', fillOpacity: 1, interactive: false }).addTo(routeLayer);
      });
  }

  function applyState(s) {
    places = s.places || [];
    selectedId = s.selectedId || null;
    drawing = !!s.drawing;
    document.getElementById('map').classList.toggle('drawing', drawing);
    showRoute(s.route, drawing);
    var seen = {};
    var added = [];
    for (var i = 0; i < places.length; i++) {
      var p = places[i];
      if (typeof p.lat !== 'number' || typeof p.lon !== 'number' || isNaN(p.lat) || isNaN(p.lon)) continue;
      seen[p.id] = true;
      if (!markers[p.id]) added.push(p);
      upsert(p);
    }
    for (var id in markers) {
      if (!seen[id]) {
        clearWake(markers[id]);
        map.removeLayer(markers[id].marker);
        delete markers[id];
      }
    }
    document.getElementById('empty').style.display = places.length ? 'none' : 'flex';
    continents.setAreas(s.areas);
    var ns = (s.strokes || []).slice().sort(function (a, b) { return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0; });
    if (ns.length !== strokes.length || (ns.length && ns[ns.length - 1].id !== strokes[strokes.length - 1].id)) paintPreview.clearLayers();
    strokes = ns;
    declutter();
    continents.refresh();
    setTimeout(setupMini, 0);
    if (firstState) {
      firstState = false;
      if (s.view && places.length) {
        map.setView([s.view.lat, s.view.lon], s.view.zoom, { animate: false });
        // La fenêtre a pu changer de taille (format téléphone…) : si des lieux sont hors de vue, on recadre.
        var vb = map.getBounds().pad(-0.08);
        var out = places.some(function (p) {
          return !vb.contains([p.lat, p.lon]);
        });
        if (out) fitAll(false);
      } else fitAll(false);
      drawGrid();
    } else if (s.fit) fitAll(true);
    else if (added.length) {
      // Un nouveau lieu vient d'apparaître : on recadre pour le montrer.
      var b = map.getBounds();
      var hidden = added.some(function (a) {
        return !b.contains([a.lat, a.lon]);
      });
      var crowded = map.getZoom() < 8;
      if (hidden || crowded) fitAll(true);
    }
  }

  function fitAll(animate) {
    var pts = [];
    for (var id in markers) pts.push(markers[id].marker.getLatLng());
    if (!pts.length) return map.setView([46.6, 2.4], 5, { animate: animate });
    if (pts.length === 1) return map.setView(pts[0], 12, { animate: animate });
    map.fitBounds(L.latLngBounds(pts).pad(0.25), { animate: animate, maxZoom: 14 });
  }

  function focus(id) {
    var c = markers[id];
    if (!c) return;
    var targetZoom = Math.max(map.getZoom(), Math.min(16, 19 - c.place.size * 1.6));
    if (c.hidden) targetZoom = Math.max(targetZoom, Math.min(map.getMaxZoom(), map.getZoom() + 3));
    map.flyTo(c.marker.getLatLng(), targetZoom, { duration: 0.8 });
  }

  map.on('click', function (e) {
    if (paint.on) return;
    if (drawing) return send({ type: 'tap', lat: e.latlng.lat, lon: e.latlng.lng });
    // Toucher le nom d'une terre ou d'une eau : pour le renommer.
    var area = continents.labelAt(e.layerPoint);
    if (area) return send({ type: 'area', kind: area.kind === 'land' ? 'land' : 'water', placeId: area.placeId, autoName: area.autoName, name: area.text, areaId: area.area ? area.area.id : null });
    send({ type: 'select', id: null });
  });
  var viewTimer = null;
  map.on('moveend', function () {
    clearTimeout(viewTimer);
    viewTimer = setTimeout(function () {
      var c = map.getCenter();
      send({ type: 'view', lat: c.lat, lon: c.lng, zoom: map.getZoom() });
    }, 300);
  });

  // Boutons zoom / tout voir
  document.getElementById('zin').onclick = function () {
    map.zoomIn();
  };
  document.getElementById('zout').onclick = function () {
    map.zoomOut();
  };
  document.getElementById('zfit').onclick = function () {
    fitAll(true);
  };

  // ------------------------------------------------------------ Pinceau
  // Le bouton au-dessus de « + » ouvre un petit menu vers la gauche : Terre, Eau, Gomme, taille, Annuler, Terminé.
  // Pendant qu'on peint, la carte ne bouge pas (on peut toujours zoomer à deux doigts ou à la molette).
  // Chaque trait est envoyé à l'app (message « stroke ») qui l'enregistre ; le trait en cours est montré en aperçu.
  var paint = { on: false, mode: 'land', size: 22 };
  var paintBtn = document.getElementById('zpaint'), paintBar = document.getElementById('paintbar'), mapEl = document.getElementById('map');
  var paintPreview = L.layerGroup().addTo(map);
  try {
    var saved = JSON.parse(localStorage.getItem('dreammap-paint') || 'null');
    if (saved) {
      paint.mode = saved.mode || 'land';
      paint.size = saved.size || 22;
    }
  } catch (_) {}
  function savePaint() {
    try {
      localStorage.setItem('dreammap-paint', JSON.stringify({ mode: paint.mode, size: paint.size }));
    } catch (_) {}
  }
  function showPaint() {
    paintBtn.setAttribute('aria-pressed', String(paint.on));
    paintBar.classList.toggle('on', paint.on);
    mapEl.classList.toggle('painting', paint.on);
    if (paint.on) map.dragging.disable();
    else map.dragging.enable();
    [].forEach.call(paintBar.querySelectorAll('[data-mode]'), function (b) {
      var on = b.getAttribute('data-mode') === paint.mode;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    document.getElementById('psize').value = paint.size;
  }
  paintBtn.onclick = function () {
    paint.on = !paint.on;
    showPaint();
  };
  [].forEach.call(paintBar.querySelectorAll('[data-mode]'), function (b) {
    b.onclick = function () {
      paint.mode = b.getAttribute('data-mode');
      savePaint();
      showPaint();
    };
  });
  document.getElementById('psize').oninput = function (e) {
    paint.size = +e.target.value;
    savePaint();
  };
  document.getElementById('pundo').onclick = function () {
    send({ type: 'strokeUndo' });
  };
  document.getElementById('pdone').onclick = function () {
    paint.on = false;
    showPaint();
  };
  L.DomEvent.disableClickPropagation(paintBar);
  L.DomEvent.disableScrollPropagation(paintBar);
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && paint.on) {
      paint.on = false;
      showPaint();
    }
  });
  var PAINT_COLORS = { land: 'rgba(160,130,210,0.55)', water: 'rgba(8,6,24,0.75)', erase: 'rgba(232,196,143,0.35)' };
  var stroke = null, pointers = {};
  function strokePoint(e) {
    var r = mapEl.getBoundingClientRect();
    return map.containerPointToLatLng([e.clientX - r.left, e.clientY - r.top]);
  }
  mapEl.addEventListener('pointerdown', function (e) {
    pointers[e.pointerId] = true;
    if (!paint.on || e.button > 0) return;
    if (Object.keys(pointers).length > 1) {
      // deux doigts : on zoome, on ne peint pas
      stroke = null;
      paintPreview.clearLayers();
      return;
    }
    var ll = strokePoint(e);
    stroke = { pts: [ll], last: map.latLngToContainerPoint(ll) };
    stroke.line = L.polyline([ll], { color: PAINT_COLORS[paint.mode], weight: paint.size * 2, lineCap: 'round', lineJoin: 'round', interactive: false, dashArray: paint.mode === 'erase' ? '2 10' : null }).addTo(paintPreview);
    stroke.dot = L.circleMarker(ll, { radius: paint.size, stroke: false, fillColor: PAINT_COLORS[paint.mode], fillOpacity: 1, interactive: false }).addTo(paintPreview);
    e.preventDefault();
  }, true);
  mapEl.addEventListener('pointermove', function (e) {
    if (!stroke || !paint.on) return;
    var ll = strokePoint(e), cp = map.latLngToContainerPoint(ll);
    if (cp.distanceTo(stroke.last) < Math.max(3, paint.size * 0.3)) return;
    stroke.last = cp;
    stroke.pts.push(ll);
    stroke.line.setLatLngs(stroke.pts);
  }, true);
  function endStroke(e) {
    delete pointers[e.pointerId];
    if (!stroke || !paint.on) return;
    var st = stroke;
    stroke = null;
    var lat = st.pts[0].lat, mpp = (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (256 * Math.pow(2, map.getZoom()));
    send({
      type: 'stroke',
      mode: paint.mode,
      radius: paint.size * mpp,
      points: st.pts.map(function (q) { return [+q.lat.toFixed(6), +q.lng.toFixed(6)]; }),
    });
  }
  mapEl.addEventListener('pointerup', endStroke, true);
  mapEl.addEventListener('pointercancel', endStroke, true);
  showPaint();
  paint.on = false;
  showPaint();

  // ------------------------------------------------------------ Barre de zoom (haut = plus près)
  // Pendant qu'on la fait glisser, on ne refait pas les regroupements ni les continents (la toile s'étire) :
  // c'est fait une fois, au lâcher.
  var sliding = false;
  var zs = document.getElementById('zslide'), zth = document.getElementById('zthumb'), zRaf = 0, zWanted = null;
  function zRange() {
    return map.getMaxZoom() - map.getMinZoom();
  }
  function showZoom() {
    var h = zs.clientHeight - 16;
    zth.style.top = 8 + (1 - (map.getZoom() - map.getMinZoom()) / zRange()) * h + 'px';
    zs.setAttribute('aria-valuenow', map.getZoom().toFixed(1));
  }
  function zoomFromPointer(e) {
    var r = zs.getBoundingClientRect();
    var f = 1 - Math.max(0, Math.min(1, (e.clientY - r.top - 8) / (r.height - 16)));
    return map.getMinZoom() + f * zRange();
  }
  function wantZoom(z) {
    zWanted = z;
    if (zRaf) return;
    zRaf = requestAnimationFrame(function () {
      zRaf = 0;
      map.setZoom(zWanted, { animate: false });
    });
  }
  function endSlide() {
    if (!sliding) return;
    sliding = false;
    zs.classList.remove('on');
    setTimeout(function () {
      declutter();
      continents.refresh();
    }, 30);
  }
  zs.addEventListener('pointerdown', function (e) {
    sliding = true;
    zs.classList.add('on');
    try {
      zs.setPointerCapture(e.pointerId);
    } catch (_) {}
    wantZoom(zoomFromPointer(e));
    e.preventDefault();
    e.stopPropagation();
  });
  zs.addEventListener('pointermove', function (e) {
    if (sliding) wantZoom(zoomFromPointer(e));
  });
  zs.addEventListener('pointerup', endSlide);
  zs.addEventListener('pointercancel', endSlide);
  zs.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') map.setZoom(map.getZoom() + 0.5);
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') map.setZoom(map.getZoom() - 0.5);
    else return;
    e.preventDefault();
  });
  L.DomEvent.disableClickPropagation(zs);
  map.on('zoom zoomend', showZoom);
  showZoom();

  // ------------------------------------------------------------ Mini-carte (PC)
  // Vue d'ensemble de tous les lieux (terres comprises), avec le cadre de ce qu'on voit ; appuyer ou glisser
  // dedans déplace la carte, comme le navigateur de Krita.
  var miniEl = document.getElementById('mini');
  var mini = null, miniCont = null, miniRect = null, miniDots = null, miniDrag = false;
  function updateMiniRect() {
    if (mini && miniRect) miniRect.setBounds(map.getBounds());
  }
  function miniGo(e) {
    var r = miniEl.getBoundingClientRect();
    map.panTo(mini.containerPointToLatLng([e.clientX - r.left, e.clientY - r.top]), { animate: false });
  }
  function setupMini() {
    var pts = [];
    for (var id in markers) if (markers[id].place.kind === 'place') pts.push(markers[id].marker.getLatLng());
    var want = window.innerWidth >= 700 && pts.length > 0;
    miniEl.classList.toggle('on', want);
    if (!want) return;
    if (!mini) {
      mini = L.map(miniEl, {
        crs: L.CRS.EPSG3857,
        zoomControl: false,
        attributionControl: false,
        dragging: false,
        scrollWheelZoom: false,
        doubleClickZoom: false,
        boxZoom: false,
        keyboard: false,
        touchZoom: false,
        zoomSnap: 0,
        minZoom: 0,
        maxZoom: 20,
      }).setView([46, 2], 3);
      miniCont = window.createContinents({ map: mini, L: L, iconPx: iconPx, hash: hash, mini: true, getMarkers: function () { return markers; }, getStrokes: function () { return strokes; } });
      miniDots = L.layerGroup().addTo(mini);
      miniRect = L.rectangle(map.getBounds(), { color: '#e8c48f', weight: 1.5, fillColor: '#e8c48f', fillOpacity: 0.1, interactive: false }).addTo(mini);
      L.DomEvent.disableClickPropagation(miniEl);
      L.DomEvent.disableScrollPropagation(miniEl);
      miniEl.addEventListener('pointerdown', function (e) {
        miniDrag = true;
        try {
          miniEl.setPointerCapture(e.pointerId);
        } catch (_) {}
        miniGo(e);
        e.preventDefault();
      });
      miniEl.addEventListener('pointermove', function (e) {
        if (miniDrag) miniGo(e);
      });
      miniEl.addEventListener('pointerup', function () {
        miniDrag = false;
      });
      miniEl.addEventListener('pointercancel', function () {
        miniDrag = false;
      });
      map.on('move', updateMiniRect);
    }
    mini.invalidateSize();
    mini.fitBounds(L.latLngBounds(pts).pad(0.35), { animate: false, maxZoom: 13 });
    miniDots.clearLayers();
    pts.forEach(function (ll) {
      L.circleMarker(ll, { radius: 2.2, stroke: false, fillColor: '#fff3dc', fillOpacity: 0.95, interactive: false }).addTo(miniDots);
    });
    miniCont.refresh();
    updateMiniRect();
  }
  window.addEventListener('resize', function () {
    if (places.length) setupMini();
  });

  window.__dreamMap = { map: map, markers: markers, continents: continents }; // pour les tests
  drawGrid();
  send({ type: 'ready' });
})();
