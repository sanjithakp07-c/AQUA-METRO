(function () {
  'use strict';

  var TY = {
    reservoir: { label: 'Reservoir', r: 20 },
    treatment: { label: 'Treatment plant', r: 15 },
    tank: { label: 'Water tank', r: 15 },
    home: { label: 'Neighbourhood', r: 11 }
  };
  var LN = { A: '#0077c8', B: '#00a86b', C: '#ff7a00', X: '#7b5cd6' };
  var ST = { ok: 'Running', leak: 'Leaking', blocked: 'Blocked', maint: 'Under maintenance' };

  var nodes = [], edges = [], mode = 'select', addType = 'home';
  var sel = null, pend = null, uid = 100, alerts = [], drag = null, last = null;

  var svg = document.getElementById('svg');
  var $ = function (id) { return document.getElementById(id); };

  function seed() {
    nodes = [
      ['R', 'reservoir', 'Central Reservoir', 80, 310],
      ['T1', 'treatment', 'Plant North', 250, 170],
      ['T2', 'treatment', 'Plant South', 250, 450],
      ['K1', 'tank', 'North Tank', 430, 90],
      ['K2', 'tank', 'Central Tank', 430, 310],
      ['K3', 'tank', 'South Tank', 430, 530],
      ['H1', 'home', 'Riverside', 640, 60],
      ['H2', 'home', 'Lakeview', 640, 190],
      ['H3', 'home', 'Maple Park', 640, 310],
      ['H4', 'home', 'Old Town', 640, 430],
      ['H5', 'home', 'Hillcrest', 640, 560],
      ['H6', 'home', 'Sunrise', 840, 130],
      ['H7', 'home', 'Greenfield', 840, 300],
      ['H8', 'home', 'Harbour', 840, 490]
    ].map(function (a) { return { id: a[0], type: a[1], name: a[2], x: a[3], y: a[4] }; });
    edges = [
      ['R', 'T1', 'A'], ['T1', 'K1', 'A'], ['K1', 'H1', 'A'], ['K1', 'H2', 'A'], ['H2', 'H6', 'A'],
      ['R', 'T2', 'B'], ['T2', 'K3', 'B'], ['K3', 'H5', 'B'], ['K3', 'H4', 'B'], ['H4', 'H8', 'B'], ['H5', 'H8', 'B'],
      ['T1', 'K2', 'C'], ['T2', 'K2', 'C'], ['K2', 'H2', 'C'], ['K2', 'H3', 'C'], ['K2', 'H4', 'C'],
      ['H3', 'H7', 'C'], ['H7', 'H8', 'C'], ['H6', 'H7', 'C']
    ].map(function (a, i) { return { id: 'E' + i, a: a[0], b: a[1], line: a[2], status: 'ok' }; });
    sel = null; pend = null; alerts = [];
    say('Map loaded: ' + nodes.length + ' stops, ' + edges.length + ' pipes.');
  }

  function say(t) { alerts.unshift(t); if (alerts.length > 30) alerts.pop(); }
  function N(id) { for (var i = 0; i < nodes.length; i++) if (nodes[i].id === id) return nodes[i]; return null; }
  function E(id) { for (var i = 0; i < edges.length; i++) if (edges[i].id === id) return edges[i]; return null; }

  /* Breadth-first search from every reservoir. active=false ignores damage (the original plan). */
  function bfs(active) {
    var dist = {}, par = {}, q = [];
    nodes.forEach(function (n) { if (n.type === 'reservoir') { dist[n.id] = 0; q.push(n.id); } });
    while (q.length) {
      var u = q.shift();
      for (var i = 0; i < edges.length; i++) {
        var e = edges[i];
        if (active && e.status !== 'ok') continue;
        var v = e.a === u ? e.b : (e.b === u ? e.a : null);
        if (!v || dist[v] !== undefined) continue;
        dist[v] = dist[u] + 1; par[v] = { p: u, e: e.id }; q.push(v);
      }
    }
    return { dist: dist, par: par };
  }
  function pathEdges(par, id) { var s = []; while (par[id]) { s.push(par[id].e); id = par[id].p; } return s; }
  function pathNodes(par, id) { var s = [id]; while (par[id]) { id = par[id].p; s.push(id); } return s.reverse(); }

  function analyse() {
    var cur = bfs(true), base = bfs(false), rer = {}, alt = {}, rerCount = 0, tree = {}, dir = {};
    Object.keys(cur.par).forEach(function (k) { tree[cur.par[k].e] = true; dir[cur.par[k].e] = cur.par[k].p; });
    nodes.forEach(function (n) {
      if (cur.dist[n.id] === undefined) return;
      var broken = pathEdges(base.par, n.id).some(function (id) { var e = E(id); return e && e.status !== 'ok'; });
      if (broken) { rer[n.id] = true; rerCount++; pathEdges(cur.par, n.id).forEach(function (id) { alt[id] = true; }); }
    });
    var aff = nodes.filter(function (n) { return cur.dist[n.id] === undefined; }).map(function (n) { return n.id; });
    return { cur: cur, rer: rer, rerCount: rerCount, alt: alt, aff: aff, tree: tree, dir: dir };
  }

  /* Metro-style 45-degree route between two stops */
  function pts(a, b) {
    var dx = b.x - a.x, dy = b.y - a.y, adx = Math.abs(dx), ady = Math.abs(dy);
    var diag = Math.min(adx, ady), sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1, m;
    if (adx >= ady) m = { x: a.x + sx * (adx - diag), y: a.y };
    else m = { x: a.x, y: a.y + sy * (ady - diag) };
    return [{ x: a.x, y: a.y }, m, { x: b.x, y: b.y }];
  }
  function dPath(p) { return 'M' + p[0].x + ' ' + p[0].y + 'L' + p[1].x + ' ' + p[1].y + 'L' + p[2].x + ' ' + p[2].y; }
  function midPt(p) {
    var l1 = Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y), l2 = Math.hypot(p[2].x - p[1].x, p[2].y - p[1].y);
    var h = (l1 + l2) / 2;
    if (h <= l1 && l1 > 0) { var t = h / l1; return { x: p[0].x + (p[1].x - p[0].x) * t, y: p[0].y + (p[1].y - p[0].y) * t }; }
    var t2 = l2 > 0 ? (h - l1) / l2 : 0;
    return { x: p[1].x + (p[2].x - p[1].x) * t2, y: p[1].y + (p[2].y - p[1].y) * t2 };
  }

  function stopShape(n, cls) {
    var c = cls + ' ';
    if (n.type === 'reservoir') return '<circle class="stop core ' + c + '" r="20"/><circle class="dot" r="8"/>';
    if (n.type === 'treatment') return '<rect class="stop ' + c + '" x="-14" y="-14" width="28" height="28" rx="5"/>';
    if (n.type === 'tank') return '<rect class="stop ' + c + '" x="-18" y="-11" width="36" height="22" rx="11"/>';
    return '<circle class="stop ' + c + '" r="11"/>';
  }

  function render() {
    var A = analyse(); last = A;
    var h = '', i;
    var hi = {};
    if (sel && sel.k === 'n' && A.cur.dist[sel.id] !== undefined) pathEdges(A.cur.par, sel.id).forEach(function (id) { hi[id] = true; });

    var geo = {};
    edges.forEach(function (e) { geo[e.id] = pts(N(e.a), N(e.b)); });

    edges.forEach(function (e) {
      var d = dPath(geo[e.id]), ok = e.status === 'ok';
      if (hi[e.id]) h += '<path class="under" d="' + d + '"/>';
      if (sel && sel.k === 'e' && sel.id === e.id) h += '<path class="selpipe" d="' + d + '"/>';
      h += '<path class="base' + (ok && !A.tree[e.id] ? ' standby' : '') + '" stroke="' + (ok ? LN[e.line] : LN.X + '33') + '" d="' + d + '"/>';
      if (!ok) h += '<path class="ov ' + e.status + '" d="' + d + '"/>';
      if (ok && A.tree[e.id]) {
        var rev = A.dir[e.id] !== e.a;
        h += '<path class="flow' + (rev ? ' rev' : '') + (A.alt[e.id] ? ' alt' : '') + '" d="' + d + '"/>';
      }
    });
    edges.forEach(function (e) {
      var d = dPath(geo[e.id]);
      if (e.status !== 'ok') {
        var m = midPt(geo[e.id]), col = { leak: '#f5b700', blocked: '#e5173f', maint: '#7b5cd6' }[e.status], g = { leak: '!', blocked: '\u00d7', maint: 'M' }[e.status];
        h += '<g class="bdg"><circle cx="' + m.x + '" cy="' + m.y + '" r="12" fill="' + col + '"/><text x="' + m.x + '" y="' + (m.y + 5) + '">' + g + '</text></g>';
      }
      h += '<path data-e="' + e.id + '" d="' + d + '" fill="none" stroke="transparent" stroke-width="30" style="cursor:pointer"/>';
    });

    nodes.forEach(function (n) {
      var cls = [];
      if (A.aff.indexOf(n.id) >= 0) cls.push('aff');
      if (A.rer[n.id]) cls.push('rer');
      if (sel && sel.k === 'n' && sel.id === n.id) cls.push('sel');
      if (pend === n.id) cls.push('pend');
      var r = TY[n.type].r;
      h += '<g data-n="' + n.id + '" transform="translate(' + n.x + ' ' + n.y + ')" style="cursor:grab">' +
        stopShape(n, cls.join(' ')) +
        '<text class="lbl" x="0" y="' + (-(r + 9)) + '" text-anchor="middle">' + n.name + '</text></g>';
    });
    svg.innerHTML = h;

    var homes = nodes.filter(function (n) { return n.type === 'home'; });
    var served = homes.filter(function (n) { return A.cur.dist[n.id] !== undefined; }).length;
    var down = edges.filter(function (e) { return e.status !== 'ok'; }).length;
    var affN = A.aff.length;
    var st = [
      ['', 'Stops connected', nodes.length - affN],
      ['bad', 'Stops cut off', affN],
      ['bad', 'Pipes unavailable', down],
      ['alt', 'Stops rerouted', A.rerCount],
      ['alt', 'Alternative pipes in use', Object.keys(A.alt).length],
      ['', 'Neighbourhoods served', served + '/' + homes.length]
    ];
    $('stats').innerHTML = st.map(function (s) { return '<div class="stat ' + s[0] + '"><b>' + s[2] + '</b><small>' + s[1] + '</small></div>'; }).join('');

    var pill = $('pill');
    if (affN) { pill.className = 'pill bad'; pill.textContent = affN + (affN > 1 ? ' stops' : ' stop') + ' cut off'; }
    else if (A.rerCount) { pill.className = 'pill warn'; pill.textContent = 'Running · ' + A.rerCount + ' rerouted'; }
    else { pill.className = 'pill'; pill.textContent = 'Normal service'; }

    $('log').innerHTML = alerts.map(function (l) { return '<li>' + l + '</li>'; }).join('');
    var hints = {
      select: 'Select: tap a pipe to break it, or a stop to trace its route. Drag stops to move them.',
      add: 'Add: tap an empty spot on the map to place a ' + TY[addType].label.toLowerCase() + '.',
      connect: pend ? 'Now tap the second stop to lay the pipe.' : 'Connect: tap two stops to lay a pipe between them.'
    };
    $('hint').textContent = hints[mode];
    inspector(A);
  }

  function inspector(A) {
    var el = $('insp');
    if (!sel) { el.innerHTML = '<p>Tap a pipe to mark it leaking, blocked or under maintenance. Tap a stop to see how water reaches it.</p>'; return; }
    if (sel.k === 'e') {
      var e = E(sel.id); if (!e) { sel = null; return inspector(A); }
      el.innerHTML = '<p><b>' + N(e.a).name + ' \u2194 ' + N(e.b).name + '</b><br>Status: ' + ST[e.status] + '</p>' +
        '<div class="row"><button data-act="s:leak">Leak</button><button data-act="s:blocked">Block</button><button data-act="s:maint">Maintenance</button>' +
        '<button class="on" data-act="s:ok">Restore</button><button class="hot" data-act="del">Remove pipe</button></div>';
    } else {
      var n = N(sel.id); if (!n) { sel = null; return inspector(A); }
      var d = A.cur.dist[n.id], msg;
      if (d === undefined) msg = '<span class="badtxt">No water. This stop cannot be reached from the reservoir.</span>';
      else {
        var route = pathNodes(A.cur.par, n.id).map(function (id) { return N(id).name; }).join(' \u2192 ');
        msg = (A.rer[n.id] ? '<span class="alttxt">Supplied by an alternative route</span>' : '<span class="good">Supplied normally</span>') +
          '<div class="route">' + route + '<br>' + d + (d === 1 ? ' pipe' : ' pipes') + ' from the reservoir</div>';
      }
      el.innerHTML = '<p><b>' + n.name + '</b><br>' + TY[n.type].label + '</p><p style="margin-top:6px">' + msg + '</p>' +
        '<div class="row"><button class="hot" data-act="del">Remove stop</button></div>';
    }
  }

  function setStatus(s) {
    if (!sel || sel.k !== 'e') return;
    var e = E(sel.id); if (!e) return;
    e.status = s;
    var A = analyse();
    say(N(e.a).name + ' \u2194 ' + N(e.b).name + ': ' + ST[s].toLowerCase() + '. ' +
      (A.aff.length ? A.aff.length + ' stop(s) cut off.' : 'Nobody cut off.') + (A.rerCount ? ' ' + A.rerCount + ' rerouted.' : ''));
    render();
  }
  function removeSel() {
    if (!sel) return;
    if (sel.k === 'e') { edges = edges.filter(function (e) { return e.id !== sel.id; }); say('Pipe removed.'); }
    else {
      var n = N(sel.id); if (!n) { sel = null; return render(); }
      nodes = nodes.filter(function (x) { return x.id !== n.id; });
      edges = edges.filter(function (e) { return e.a !== n.id && e.b !== n.id; });
      say(n.name + ' removed with its pipes.');
    }
    sel = null; render();
  }
  function breakRandom() {
    var ok = edges.filter(function (e) { return e.status === 'ok'; });
    if (!ok.length) return;
    var e = ok[Math.floor(Math.random() * ok.length)];
    sel = { k: 'e', id: e.id };
    setStatus(['leak', 'blocked', 'maint'][Math.floor(Math.random() * 3)]);
  }
  function restoreAll() { edges.forEach(function (e) { e.status = 'ok'; }); say('All pipes restored.'); render(); }


  /* ---------- critical pipe finder ---------- */
  function findCritical() {
    var baseCut = analyse().aff.length, res = [];
    edges.forEach(function (e) {
      if (e.status !== 'ok') return;
      e.status = 'blocked';
      var A = analyse();
      res.push({ e: e, cut: A.aff.length - baseCut, rer: A.rerCount });
      e.status = 'ok';
    });
    if (!res.length) { say('No working pipes to test.'); render(); return; }
    res.sort(function (x, y) { return y.cut - x.cut || y.rer - x.rer; });
    var top = res[0];
    sel = { k: 'e', id: top.e.id };
    if (top.cut === 0) {
      say('Resilient: no single pipe failure cuts anyone off. Busiest pipe: ' + N(top.e.a).name + ' \u2194 ' + N(top.e.b).name + ' (' + top.rer + ' stops reroute if it fails).');
    } else {
      res.slice(0, 3).forEach(function (r, i) {
        if (r.cut > 0) say((i === 0 ? 'Most critical pipe: ' : 'Also risky: ') + N(r.e.a).name + ' \u2194 ' + N(r.e.b).name + ' (cuts off ' + r.cut + ' stop' + (r.cut > 1 ? 's' : '') + ').');
      });
    }
    render();
  }

  /* ---------- disaster scenarios ---------- */
  var SCN = {
    flood: { name: 'Monsoon flood', text: 'Silt blocks the pipes feeding Old Town and the south tank. Water has to find a way round.', br: [['E8', 'blocked'], ['E6', 'blocked'], ['E15', 'leak']] },
    burst: { name: 'Main line burst', text: 'Both pipes leaving the reservoir fail at once. The worst day for the city.', br: [['E0', 'leak'], ['E5', 'leak']] },
    quake: { name: 'Earthquake', text: 'Every pipe into Central Tank cracks. The tank is stranded, but neighbourhoods may still be fed from other sides.', br: [['E11', 'leak'], ['E12', 'leak'], ['E13', 'leak'], ['E14', 'leak'], ['E15', 'leak']] },
    maint: { name: 'Planned maintenance', text: 'The north branch is shut for repairs. See who loses water and who gets rerouted.', br: [['E1', 'maint'], ['E3', 'maint']] },
    harbour: { name: 'Harbour crunch', text: 'All three pipes into Harbour are taken out. Can anything reach it?', br: [['E9', 'blocked'], ['E10', 'blocked'], ['E17', 'blocked']] }
  };
  function applyScenario(id) {
    var sc = SCN[id]; if (!sc) return;
    seed();
    sc.br.forEach(function (b) { var e = E(b[0]); if (e) e.status = b[1]; });
    var A = analyse();
    var names = A.aff.map(function (x) { return N(x).name; });
    say(sc.name + ': ' + (A.aff.length ? A.aff.length + ' stop(s) cut off, ' : 'nobody cut off, ') + A.rerCount + ' rerouted.');
    var box = document.getElementById('scn-result');
    if (box) {
      box.innerHTML = '<p><b>' + sc.name + '</b></p><p>' + sc.text + '</p>' +
        '<p style="margin-top:8px"><span class="' + (A.aff.length ? 'badtxt' : 'good') + '">' +
        (A.aff.length ? 'Cut off: ' + names.join(', ') : 'Everyone still has water') + '</span></p>' +
        '<p style="margin-top:4px"><span class="alttxt">' + A.rerCount + ' stop' + (A.rerCount === 1 ? '' : 's') + ' supplied by a new route</span></p>' +
        '<p style="margin-top:8px;font-size:13px">Now tap a stop on the map to see its new route, or fix pipes one by one.</p>';
    }
    var btns = document.querySelectorAll('[data-act^="scn:"]');
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('on', btns[i].getAttribute('data-act') === 'scn:' + id);
    render();
  }

  function tools() {
    function b(label, m, t, cls) {
      var on = mode === m && (!t || addType === t);
      return '<button class="' + (on ? 'on ' : '') + (cls || '') + '" data-act="m:' + m + (t ? ':' + t : '') + '">' + label + '</button>';
    }
    $('tools').innerHTML = b('Select', 'select') + b('+ Reservoir', 'add', 'reservoir') + b('+ Plant', 'add', 'treatment') +
      b('+ Tank', 'add', 'tank') + b('+ Neighbourhood', 'add', 'home') + b('Connect', 'connect') + '<button data-act="critical">Find critical pipe</button>' +
      '<span class="spacer"></span><button class="hot" data-act="chaos">Break a random pipe</button>' +
      '<button data-act="restore">Restore all</button><button data-act="reset">Reset map</button>';
  }

  document.addEventListener('click', function (ev) {
    var t = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!t) return;
    var p = t.getAttribute('data-act').split(':');
    if (p[0] === 'm') { mode = p[1]; if (p[2]) addType = p[2]; pend = null; tools(); render(); }
    else if (p[0] === 's') setStatus(p[1]);
    else if (p[0] === 'del') removeSel();
    else if (p[0] === 'chaos') breakRandom();
    else if (p[0] === 'restore') restoreAll();
    else if (p[0] === 'critical') findCritical();
    else if (p[0] === 'scn') applyScenario(p[1]);
    else if (p[0] === 'reset') { seed(); render(); }
  });

  function svgPoint(ev) {
    var pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  }

  svg.addEventListener('pointerdown', function (ev) {
    var g = ev.target.closest('[data-n]'), pe = ev.target.closest('[data-e]');
    if (g) {
      var id = g.getAttribute('data-n');
      if (mode === 'connect') {
        if (!pend) pend = id;
        else if (pend !== id) {
          var dup = edges.some(function (e) { return (e.a === pend && e.b === id) || (e.a === id && e.b === pend); });
          if (dup) say('Those two stops are already connected.');
          else { edges.push({ id: 'E' + (uid++), a: pend, b: id, line: 'X', status: 'ok' }); say('New pipe: ' + N(pend).name + ' \u2194 ' + N(id).name + '.'); }
          pend = null;
        }
        render(); return;
      }
      sel = { k: 'n', id: id }; drag = { id: id };
      try { svg.setPointerCapture(ev.pointerId); } catch (x) { /* ignore */ }
      render(); return;
    }
    if (pe) { sel = { k: 'e', id: pe.getAttribute('data-e') }; render(); return; }
    if (mode === 'add') {
      var p = svgPoint(ev), nid = 'N' + (uid++);
      nodes.push({ id: nid, type: addType, name: TY[addType].label + ' ' + (uid - 100), x: Math.round(p.x), y: Math.round(p.y) });
      say('Added ' + N(nid).name + '. Use Connect to lay a pipe to it.');
      sel = { k: 'n', id: nid }; render(); return;
    }
    sel = null; render();
  });
  svg.addEventListener('pointermove', function (ev) {
    if (!drag) return;
    var p = svgPoint(ev), n = N(drag.id); if (!n) return;
    n.x = Math.round(Math.max(30, Math.min(970, p.x)));
    n.y = Math.round(Math.max(30, Math.min(590, p.y)));
    render();
  });
  function endDrag() { drag = null; }
  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', endDrag);
  document.addEventListener('keydown', function (ev) {
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && sel && document.activeElement === document.body) { ev.preventDefault(); removeSel(); }
  });

  seed(); tools(); render();
})();
