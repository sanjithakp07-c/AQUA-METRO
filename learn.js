(function () {
  'use strict';
  var P = { R: [70, 150, 'Reservoir'], A: [220, 70, 'Plant'], B: [220, 230, 'Plant 2'], C: [390, 70, 'Tank'], D: [390, 230, 'Tank 2'], E: [550, 150, 'Junction'], F: [700, 70, 'Riverside'], G: [700, 230, 'Harbour'] };
  var EG = [['R', 'A'], ['R', 'B'], ['A', 'C'], ['B', 'D'], ['C', 'D'], ['C', 'E'], ['D', 'E'], ['E', 'F'], ['E', 'G']];
  var COL = ['#0d1b2a', '#0077c8', '#00a86b', '#ff7a00', '#7b5cd6', '#e5173f'];
  var broken = {}, step = 0;
  var svg = document.getElementById('demo'), msg = document.getElementById('demo-msg');

  function levels() {
    var lv = { R: 0 }, q = ['R'];
    while (q.length) {
      var u = q.shift();
      EG.forEach(function (e, i) {
        if (broken[i]) return;
        var v = e[0] === u ? e[1] : (e[1] === u ? e[0] : null);
        if (v && lv[v] === undefined) { lv[v] = lv[u] + 1; q.push(v); }
      });
    }
    return lv;
  }
  function draw() {
    var lv = levels(), max = 0, h = '', k;
    for (k in lv) if (lv[k] > max) max = lv[k];
    EG.forEach(function (e, i) {
      var a = P[e[0]], b = P[e[1]], la = lv[e[0]], lb = lv[e[1]];
      var wet = !broken[i] && la !== undefined && lb !== undefined && Math.max(la, lb) <= step;
      var col = broken[i] ? '#e5173f' : (wet ? '#0077c8' : '#b8c4cc');
      h += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="' + col + '" stroke-width="8" stroke-linecap="round"' + (broken[i] ? ' stroke-dasharray="3 12"' : '') + '/>';
      h += '<line data-i="' + i + '" x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="transparent" stroke-width="30" style="cursor:pointer"/>';
    });
    var reached = 0, cut = 0;
    Object.keys(P).forEach(function (id) {
      var p = P[id], l = lv[id], on = l !== undefined && l <= step, dead = l === undefined && step >= max + 1;
      if (on) reached++; if (l === undefined) cut++;
      h += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="18" fill="' + (on ? COL[Math.min(l, 5)] : '#fff') + '" stroke="' + (dead ? '#e5173f' : '#0d1b2a') + '" stroke-width="5"/>';
      if (on) h += '<text x="' + p[0] + '" y="' + (p[1] + 5) + '" text-anchor="middle" font-weight="800" font-size="15" fill="#fff" style="pointer-events:none">' + l + '</text>';
      h += '<text x="' + p[0] + '" y="' + (p[1] - 28) + '" text-anchor="middle" font-weight="700" font-size="14" fill="#0d1b2a" style="pointer-events:none">' + p[2] + '</text>';
    });
    svg.innerHTML = h;
    if (step === 0) msg.textContent = 'Water starts at the reservoir (hop 0). Press Next hop.';
    else if (step > max) msg.textContent = 'Done after ' + max + ' hops. ' + (cut ? cut + ' stop' + (cut > 1 ? 's are' : ' is') + ' cut off: no path reaches ' + (cut > 1 ? 'them.' : 'it.') : 'Every stop has water.');
    else msg.textContent = 'Hop ' + step + ': water has reached ' + reached + ' of ' + Object.keys(P).length + ' stops. The number on a stop is how many pipes it is from the reservoir.';
  }
  svg.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-i]'); if (!t) return;
    var i = t.getAttribute('data-i'); broken[i] = !broken[i]; step = 0; draw();
  });
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-demo]'); if (!b) return;
    if (b.getAttribute('data-demo') === 'next') { var m = 0, lv = levels(); for (var k in lv) if (lv[k] > m) m = lv[k]; if (step <= m) step++; }
    else { broken = {}; step = 0; }
    draw();
  });
  draw();
})();
