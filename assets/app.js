(function () {
  'use strict';
  var D = window.TB, $ = function (s) { return document.querySelector(s); };
  var NAVY = '#1d3a56', BLUE = '#77a6d5', LIGHT = '#e8f1f9', RED = '#c2413b', AMBER = '#d69e2e', GREEN = '#2f855a', SKY = '#a9c8e8';
  var ARR = D.arrete, WEEK_END = '2027-01-10';
  var CL = D.clients, FO = D.fournisseurs, DO = D.dossiers;
  var byN = {}; CL.forEach(function (c) { byN[c.n] = c; });
  var byF = {}; FO.forEach(function (f) { byF[f.id] = f; });
  var byD = {}; DO.forEach(function (d) { byD[d.id] = d; });
  var dosOf = function (n) { return n === 'TB-2026-1235' ? 'TB-2026-1214' : n; };
  var MOIS = { '2026-10': 'Octobre 2026', '2026-11': 'Novembre 2026', '2026-12': 'Décembre 2026', '2027-01': 'Janvier 2027' };
  var charts = [];
  var F = { client: '', mois: '', statut: '' };
  var view = 'ensemble';

  // ---------- formats ----------
  function n0(v) { return Math.round(v).toLocaleString('fr-FR'); }
  function money(v, s) { return '<span class="num">' + n0(v) + ' FCFA' + (s ? ' ' + s : '') + '</span>'; }
  function mc(v) { var a = Math.abs(v); return (a >= 1e6 ? (v / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' M' : a >= 1e3 ? Math.round(v / 1e3) + ' k' : v); }
  function fd(s) { var p = s.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function fds(s) { var p = s.split('-'); return p[2] + '/' + p[1]; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function pct(v) { return (v * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' %'; }

  // ---------- statuts ----------
  function sClient(c) { return c.statut === 'Payée' ? 'Payée' : c.statut === 'En retard' ? 'En retard' : 'À échoir'; }
  function sFourn(f) { return f.statut === 'Payée' ? 'Payée' : f.statut === 'En retard' ? 'En retard' : f.statut === 'À payer' ? 'À échoir' : 'Bloquée'; }
  function badgeC(c) {
    if (c.statut === 'Payée') return '<span class="b ok">Payée</span>';
    if (c.statut === 'En retard') return '<span class="b late">En retard · J+' + c.retard + '</span>';
    return '<span class="b due">À échoir · ' + fds(c.ech) + '</span>';
  }
  function badgeF(f) {
    var m = { 'Payée': 'ok', 'En retard': 'late', 'À payer': 'due', 'Contestée': 'warn', 'Sans dossier': 'blk' };
    return '<span class="b ' + m[f.statut] + '">' + f.statut + '</span>';
  }
  function badgeM(d) {
    if (d.encours) return '<span class="b due">À venir</span>';
    if (d.marge < 0) return '<span class="b late">Vendu à perte</span>';
    if (d.alerte) return '<span class="b warn">' + d.alerte + '</span>';
    return '<span class="b ok">Conforme</span>';
  }
  function ageBucket(c) {
    if (c.statut === 'Payée' || !c.reste) return null;
    if (c.statut !== 'En retard') return 0;
    return c.retard <= 30 ? 1 : c.retard <= 60 ? 2 : 3;
  }
  var AGE_L = ['À échoir', '1 à 30 jours', '31 à 60 jours', 'Plus de 60 jours'], AGE_C = [SKY, BLUE, AMBER, RED];

  // ---------- filtres ----------
  function fClients() {
    return CL.filter(function (c) {
      return (!F.client || c.client === F.client) && (!F.mois || c.date.slice(0, 7) === F.mois) && (!F.statut || sClient(c) === F.statut);
    });
  }
  function fFourn() {
    return FO.filter(function (f) {
      var cl = f.dossier ? byN[f.dossier].client : '';
      return (!F.client || cl === F.client) && (!F.mois || f.date.slice(0, 7) === F.mois) && (!F.statut || sFourn(f) === F.statut);
    });
  }
  function fDos() {
    return DO.filter(function (d) {
      var c = byN[d.id];
      return (!F.client || d.client === F.client) && (!F.mois || d.date.slice(0, 7) === F.mois) && (!F.statut || sClient(c) === F.statut);
    });
  }
  function initFilters() {
    var cs = []; CL.forEach(function (c) { if (cs.indexOf(c.client) < 0) cs.push(c.client); }); cs.sort();
    $('#f-client').innerHTML = '<option value="">Toutes les entreprises</option>' + cs.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
    $('#f-mois').innerHTML = '<option value="">Tous les mois</option>' + Object.keys(MOIS).map(function (k) { return '<option value="' + k + '">' + MOIS[k] + '</option>'; }).join('');
    $('#f-statut').innerHTML = '<option value="">Tous les statuts</option><option value="Payée">Payée</option><option value="À échoir">À échoir ou à payer</option><option value="En retard">En retard</option><option value="Bloquée">Bloquée (litige, sans dossier)</option>';
    [['client', '#f-client'], ['mois', '#f-mois'], ['statut', '#f-statut']].forEach(function (p) {
      $(p[1]).addEventListener('change', function (e) { F[p[0]] = e.target.value; e.target.classList.toggle('set', !!e.target.value); LIM = {}; render(); });
    });
    $('#f-reset').addEventListener('click', function () { setFilter('', '', ''); });
  }
  function setFilter(c, m, s) {
    F = { client: c, mois: m, statut: s };
    $('#f-client').value = c; $('#f-mois').value = m; $('#f-statut').value = s;
    ['#f-client', '#f-mois', '#f-statut'].forEach(function (k) { $(k).classList.toggle('set', !!$(k).value); });
    render();
  }

  // ---------- graphiques ----------
  function chart(id, cfg) {
    var el = document.getElementById(id); if (!el || !window.Chart) return;
    cfg.options = cfg.options || {};
    cfg.options.responsive = true; cfg.options.maintainAspectRatio = false;
    if (window.__CAPTURE) cfg.options.animation = false;
    charts.push(new Chart(el, cfg));
  }
  function axisM() { return { ticks: { callback: function (v) { return mc(v); }, color: '#5f7186' }, grid: { color: '#eef2f7' }, border: { display: false } }; }
  function tipM() { return { callbacks: { label: function (x) { return ' ' + x.dataset.label + ' : ' + n0(x.raw) + ' FCFA'; } } }; }
  function clearCharts() { charts.forEach(function (c) { c.destroy(); }); charts = []; }

  // ---------- blocs communs ----------
  function kpi(l, v, c, cls, act) { return '<div class="k ' + (cls || '') + (act ? ' click" data-act="' + act : '') + '"><div class="l">' + l + '</div><div class="v">' + v + '</div><div class="c">' + (c || '') + '</div></div>'; }
  function vM(v, s) { return '<span class="num">' + n0(v) + '</span><small>FCFA' + (s ? ' ' + s : '') + '</small>'; }
  function sum(a, k) { return a.reduce(function (s, x) { return s + (typeof k === 'function' ? k(x) : x[k]); }, 0); }
  function empty(t) { return '<div class="empty">' + (t || 'Aucune facture pour ces filtres.') + '</div>'; }

  function hero() {
    var t = byN['TB-2026-1214'], n = byN['TB-2026-1235'];
    return '<div class="hero"><div><div class="tag">Dossier suivi</div><h3>Mission Paris · Mme Aïssata Touré</h3><p>Lagune Énergie Conseil · séjour du 14 au 18/12, retour retardé au 19/12 : une nuit de plus refacturée au prix coûtant.</p>' +
      '<p style="margin-top:10px"><a class="lk" style="color:#fff" href="#dossier">Suivre le dossier de bout en bout →</a></p></div>' +
      '<button class="pill" type="button" data-inv="TB-2026-1214"><span>Facture TB-2026-1214 · 08/12/2026</span><b class="num">' + n0(t.ttc) + ' FCFA TTC</b><span class="num">' + n0(t.ht) + ' HT + ' + n0(t.tva) + ' TVA</span></button>' +
      '<button class="pill" type="button" data-inv="TB-2026-1235"><span>Nuit du 18/12 · facture TB-2026-1235</span><b class="num">' + n0(n.ttc) + ' FCFA TTC</b><span>165 € au taux fixe de 655,957 FCFA</span></button></div>';
  }

  // ---------- vue d'ensemble ----------
  function vEnsemble() {
    var c = fClients(), f = fFourn(), d = fDos().filter(function (x) { return !x.encours; });
    var ouv = c.filter(function (x) { return x.reste > 0; }), late = c.filter(function (x) { return x.statut === 'En retard'; });
    var fap = f.filter(function (x) { return x.statut !== 'Payée'; }), fw = fap.filter(function (x) { return x.ech >= ARR && x.ech <= WEEK_END && x.statut === 'À payer'; });
    var vendu = sum(d, 'vendu'), marge = sum(d, 'marge'), perte = d.filter(function (x) { return x.marge < 0; });
    var rel = c.filter(function (x) { return x.relance && x.relance.prete; });
    var h = hero();
    h += '<div class="grid kpis">' +
      kpi('Reste à encaisser', vM(sum(ouv, 'reste'), 'TTC'), ouv.length + ' factures ouvertes', '', 'clients') +
      kpi('Factures échues', vM(sum(late, 'reste'), 'TTC'), late.length + ' factures en retard · ' + rel.length + ' relances prêtes', late.length ? 'alert' : '', 'clients') +
      kpi('Fournisseurs à payer', vM(sum(fap, 'ttc'), 'TTC'), fw.length + ' échéances du 04 au 10/01 · ' + n0(sum(fw, 'ttc')) + ' FCFA', '', 'fournisseurs') +
      kpi('Marge brute', vM(marge, 'HT'), (vendu ? pct(marge / vendu) + ' du vendu · ' : '') + perte.length + ' dossier' + (perte.length > 1 ? 's' : '') + ' à perte', perte.length ? 'warnc' : '', 'marges') + '</div>';
    h += '<div class="grid cols2"><div class="card"><h2>Factures clients par mois d\'émission</h2><p class="sub">Payé, échu et à échoir, en FCFA TTC</p><div class="ch"><canvas id="c-mois"></canvas></div></div>' +
      '<div class="card"><h2>Ancienneté du reste à encaisser</h2><p class="sub">Retard compté depuis l\'échéance, au ' + fd(ARR) + '</p><div class="ch"><canvas id="c-age"></canvas></div></div></div>';
    h += '<div class="grid cols2"><div class="card"><h2>Fournisseurs à payer par catégorie</h2><p class="sub">Hôtels, transferts, assurances et compagnies, en FCFA TTC</p><div class="ch"><canvas id="c-cat"></canvas></div></div>' +
      '<div class="card"><h2>Marge par entreprise cliente</h2><p class="sub">Vendu HT moins coût réel des fournisseurs et des compagnies</p><div class="ch"><canvas id="c-mcl"></canvas></div></div></div>';
    // à traiter
    var al = [];
    c.filter(function (x) { return x.relance && x.relance.code === 'med'; }).forEach(function (x) { al.push(['', 'Mise en demeure à valider · ' + x.n, x.client + ' · J+' + x.retard + (x.relance.suivi ? ' · ' + x.relance.suivi.toLowerCase() : ''), x.reste, 'data-rel="' + x.n + '"']); });
    perte.forEach(function (x) { al.push(['', 'Vendu à perte · ' + x.id, x.client + ' · ' + x.objet, x.marge, 'data-dos="' + x.id + '"']); });
    f.filter(function (x) { return x.statut === 'Sans dossier'; }).forEach(function (x) { al.push(['amber', 'Facture reçue sans dossier · ' + x.fournisseur, x.note, x.ttc, 'data-sup="' + x.id + '"']); });
    h += '<div class="card"><h2>À traiter cette semaine</h2><p class="sub">Rien ne part sans validation de la direction</p><div class="alerts">' +
      (al.length ? al.map(function (a) { return '<div class="al ' + a[0] + '" ' + a[4] + '><div><b>' + esc(a[1]) + '</b><p>' + esc(a[2]) + '</p></div><div class="amt num">' + n0(a[3]) + ' FCFA</div></div>'; }).join('') : empty('Rien à traiter pour ces filtres.')) + '</div></div>';
    $('#v-ensemble').innerHTML = h;
    // graphiques
    var ms = Object.keys(MOIS).filter(function (k) { return k < '2027-01'; });
    if (F.mois) ms = ms.filter(function (k) { return k === F.mois; });
    var by = function (k, fn) { return sum(c.filter(function (x) { return x.date.slice(0, 7) === k; }), fn); };
    chart('c-mois', { type: 'bar', data: { labels: ms.map(function (k) { return MOIS[k].split(' ')[0]; }), datasets: [
      { label: 'Payé', data: ms.map(function (k) { return by(k, function (x) { return x.ttc - x.reste; }); }), backgroundColor: NAVY, borderRadius: 4 },
      { label: 'Échu', data: ms.map(function (k) { return by(k, function (x) { return x.statut === 'En retard' ? x.reste : 0; }); }), backgroundColor: RED, borderRadius: 4 },
      { label: 'À échoir', data: ms.map(function (k) { return by(k, function (x) { return x.statut === 'En retard' ? 0 : x.reste; }); }), backgroundColor: BLUE, borderRadius: 4 }] },
      options: { scales: { x: { stacked: true, grid: { display: false } }, y: Object.assign(axisM(), { stacked: true }) }, plugins: { legend: { position: 'bottom' }, tooltip: tipM() } } });
    ageChart('c-age', c);
    var cats = ['Hôtels', 'Transferts', 'Assurances', 'Compagnies'];
    var bc = function (s) { return cats.map(function (k) { return sum(fap.filter(function (x) { return x.cat === k && sFourn(x) === s; }), 'ttc'); }); };
    chart('c-cat', { type: 'bar', data: { labels: cats, datasets: [
      { label: 'À payer', data: bc('À échoir'), backgroundColor: BLUE, borderRadius: 4 },
      { label: 'En retard', data: bc('En retard'), backgroundColor: RED, borderRadius: 4 },
      { label: 'Bloquée', data: bc('Bloquée'), backgroundColor: '#8b6bbf', borderRadius: 4 }] },
      options: { indexAxis: 'y', scales: { x: Object.assign(axisM(), { stacked: true }), y: { stacked: true, grid: { display: false } } }, plugins: { legend: { position: 'bottom' }, tooltip: tipM() } } });
    var cls = []; d.forEach(function (x) { if (cls.indexOf(x.client) < 0) cls.push(x.client); });
    var mg = cls.map(function (k) { return sum(d.filter(function (x) { return x.client === k; }), 'marge'); });
    var ord = cls.map(function (k, i) { return [k, mg[i]]; }).sort(function (a, b) { return b[1] - a[1]; });
    chart('c-mcl', { type: 'bar', data: { labels: ord.map(function (x) { return x[0].split(' ')[0]; }), datasets: [{ label: 'Marge HT', data: ord.map(function (x) { return x[1]; }), backgroundColor: ord.map(function (x) { return x[1] < 0 ? RED : NAVY; }), borderRadius: 4 }] },
      options: { scales: { x: { grid: { display: false }, ticks: { autoSkip: false, maxRotation: 45, minRotation: 0 } }, y: axisM() }, plugins: { legend: { display: false }, tooltip: { callbacks: { title: function (x) { return ord[x[0].dataIndex][0]; }, label: function (x) { return ' Marge : ' + n0(x.raw) + ' FCFA HT'; } } } } } });
  }
  function ageChart(id, c) {
    var o = c.filter(function (x) { return ageBucket(x) !== null; });
    var v = [0, 1, 2, 3].map(function (b) { return sum(o.filter(function (x) { return ageBucket(x) === b; }), 'reste'); });
    chart(id, { type: 'doughnut', data: { labels: AGE_L, datasets: [{ data: v, backgroundColor: AGE_C, borderWidth: 2, borderColor: '#fff' }] },
      options: { cutout: '62%', plugins: { legend: { position: 'right', labels: { boxWidth: 12, generateLabels: function (ch) { return AGE_L.map(function (l, i) { return { text: l + ' · ' + mc(v[i]), fillStyle: AGE_C[i], strokeStyle: AGE_C[i], index: i }; }); } } }, tooltip: { callbacks: { label: function (x) { return ' ' + x.label + ' : ' + n0(x.raw) + ' FCFA TTC'; } } } } } });
  }

  // ---------- factures clients ----------
  function vClients() {
    var c = fClients(), ouv = c.filter(function (x) { return x.reste > 0; });
    var late = c.filter(function (x) { return x.statut === 'En retard'; }), pay = c.filter(function (x) { return x.statut === 'Payée'; });
    var av = c.filter(function (x) { return x.statut !== 'Payée' && x.statut !== 'En retard'; });
    var h = '<div class="grid kpis">' + kpi('Factures émises', vM(sum(c, 'ttc'), 'TTC'), c.length + ' factures') + kpi('Payées', vM(sum(pay, 'ttc'), 'TTC'), pay.length + ' factures soldées') +
      kpi('Échues', vM(sum(late, 'reste'), 'TTC'), late.length + ' factures en retard', late.length ? 'alert' : '') + kpi('À échoir', vM(sum(av, 'reste'), 'TTC'), av.length + ' factures dans les délais') + '</div>';
    var lanes = [['j7', 'Relance J+7', 'Ton courtois · rappel et demande d\'avis de virement'], ['j30', 'Relance J+30', 'Ton ferme · date de règlement sous 5 jours ouvrés'], ['med', 'Mise en demeure', 'À valider par la direction avant tout envoi']];
    h += '<div class="grid lanes">' + lanes.map(function (L) {
      var it = c.filter(function (x) { return x.relance && x.relance.code === L[0]; });
      return '<div class="lane ' + L[0] + '"><h3><span>' + L[1] + '</span><span class="num">' + it.length + '</span></h3><p class="sub">' + L[2] + '</p>' +
        (it.length ? it.map(function (x) {
          var r = x.relance;
          return '<div class="rc" data-rel="' + x.n + '"><div class="t"><span>' + x.n + '</span><span class="num">' + n0(x.reste) + '</span></div><div class="m">' + esc(x.client) + ' · J+' + x.retard + (r.suivi && r.suivi !== 'À valider' ? ' · ' + esc(r.suivi) : '') + '</div>' +
            '<div class="go">' + (r.prete ? 'Relance prête · voir le texte →' : 'Prévue le ' + fd(r.prevue) + ' · voir le texte →') + '</div></div>';
        }).join('') : '<p class="muted">Aucune facture à ce niveau.</p>') + '</div>';
    }).join('') + '</div>';
    h += '<div class="grid cols2"><div class="card"><h2>Ancienneté du reste à encaisser</h2><p class="sub">En FCFA TTC, au ' + fd(ARR) + '</p><div class="ch"><canvas id="c-age2"></canvas></div></div>' +
      '<div class="card"><h2>Reste à encaisser par entreprise cliente</h2><p class="sub">Échu et à échoir, en FCFA TTC</p><div class="ch"><canvas id="c-cli"></canvas></div></div></div>';
    var kc = cut('cli', c);
    h += '<div class="card"><h2>Toutes les factures clients</h2><p class="sub">Cliquer une ligne pour le détail HT, TVA, TTC et la relance</p><div class="tw">' + (c.length ? '<table class="resp"><thead><tr><th>Facture</th><th>Date</th><th>Entreprise</th><th>Objet</th><th class="r">Total TTC</th><th class="r">Reste dû</th><th>Statut</th></tr></thead><tbody>' +
      kc.rows.map(function (x) { return '<tr class="row" data-inv="' + x.n + '"><td class="first strong" data-l="Facture">' + x.n + '</td><td data-l="Date" class="num">' + fd(x.date) + '</td><td data-l="Entreprise">' + esc(x.client) + '</td><td data-l="Objet" class="wrap muted">' + esc(x.objet) + '</td><td class="r num" data-l="Total TTC">' + n0(x.ttc) + '</td><td class="r num" data-l="Reste dû">' + n0(x.reste) + '</td><td data-l="Statut">' + badgeC(x) + '</td></tr>'; }).join('') + '</tbody></table>' + kc.more : empty()) + '</div></div>';
    $('#v-clients').innerHTML = h;
    ageChart('c-age2', c);
    var cls = []; ouv.forEach(function (x) { if (cls.indexOf(x.client) < 0) cls.push(x.client); });
    cls.sort(function (a, b) { return sum(ouv.filter(function (x) { return x.client === b; }), 'reste') - sum(ouv.filter(function (x) { return x.client === a; }), 'reste'); });
    var g = function (late) { return cls.map(function (k) { return sum(ouv.filter(function (x) { return x.client === k && (x.statut === 'En retard') === late; }), 'reste'); }); };
    chart('c-cli', { type: 'bar', data: { labels: cls.map(function (k) { return k.split(' ')[0]; }), datasets: [{ label: 'Échu', data: g(true), backgroundColor: RED, borderRadius: 4 }, { label: 'À échoir', data: g(false), backgroundColor: BLUE, borderRadius: 4 }] },
      options: { indexAxis: 'y', scales: { x: Object.assign(axisM(), { stacked: true }), y: { stacked: true, grid: { display: false } } }, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { title: function (x) { return cls[x[0].dataIndex]; }, label: function (x) { return ' ' + x.dataset.label + ' : ' + n0(x.raw) + ' FCFA TTC'; } } } } } });
  }

  // ---------- fournisseurs ----------
  var LIM = {};
  function cut(key, a) { var n = LIM[key] || 15; return { rows: a.slice(0, n), more: a.length > n ? '<div class="acts"><button class="btn ghost" type="button" data-more="' + key + '">Afficher ' + Math.min(15, a.length - n) + ' de plus · ' + (a.length - n) + ' restantes</button></div>' : '' }; }
  function supTable(f, key) {
    var k = cut(key || 'sup', f), tail = k.more; f = k.rows;
    return f.length ? '<table class="resp"><thead><tr><th>Réf.</th><th>Fournisseur</th><th>Objet</th><th>Dossier</th><th class="r">Montant TTC</th><th>Échéance</th><th>Statut</th></tr></thead><tbody>' +
      f.map(function (x) { return '<tr class="row" data-sup="' + x.id + '"><td class="first strong" data-l="Réf.">' + x.id + '</td><td data-l="Fournisseur" class="wrap">' + esc(x.fournisseur) + '</td><td data-l="Objet" class="wrap muted">' + esc(x.objet) + '</td><td data-l="Dossier">' + (x.dossier || '<span class="b blk">Aucun</span>') + '</td><td class="r num" data-l="Montant TTC">' + n0(x.ttc) + '</td><td class="num" data-l="Échéance">' + fd(x.ech) + '</td><td data-l="Statut">' + badgeF(x) + '</td></tr>'; }).join('') + '</tbody></table>' + tail : empty();
  }
  function vFourn() {
    var f = fFourn(), ap = f.filter(function (x) { return x.statut !== 'Payée'; });
    var late = f.filter(function (x) { return x.statut === 'En retard'; });
    var wk = f.filter(function (x) { return x.statut === 'À payer' && x.ech >= ARR && x.ech <= WEEK_END; }).sort(function (a, b) { return a.ech < b.ech ? -1 : 1; });
    var blk = f.filter(function (x) { return x.statut === 'Sans dossier' || x.statut === 'Contestée'; });
    var h = '<div class="grid kpis">' + kpi('À payer', vM(sum(ap, 'ttc'), 'TTC'), ap.length + ' factures non réglées') + kpi('En retard', vM(sum(late, 'ttc'), 'TTC'), late.length + ' factures échues non payées', late.length ? 'alert' : '') +
      kpi('Échéances de la semaine', vM(sum(wk, 'ttc'), 'TTC'), wk.length + ' factures du 04 au 10/01/2027') + kpi('Bloquées', vM(sum(blk, 'ttc'), 'TTC'), blk.length + ' sans dossier ou contestées', blk.length ? 'alert' : '') + '</div>';
    h += '<div class="grid cols2"><div class="card"><h2>Échéances de la semaine</h2><p class="sub">Du lundi 04 au dimanche 10/01/2027 · à mettre dans le prochain lot de paiements</p><div class="tw">' +
      (wk.length ? '<table class="resp"><thead><tr><th>Échéance</th><th>Fournisseur</th><th>Dossier</th><th class="r">TTC</th></tr></thead><tbody>' + wk.map(function (x) { return '<tr class="row" data-sup="' + x.id + '"><td class="first num" data-l="Échéance">' + fd(x.ech) + '</td><td data-l="Fournisseur" class="wrap">' + esc(x.fournisseur) + '</td><td data-l="Dossier">' + x.dossier + '</td><td class="r num" data-l="TTC">' + n0(x.ttc) + '</td></tr>'; }).join('') + '</tbody></table>' : empty('Aucune échéance cette semaine pour ces filtres.')) + '</div></div>' +
      '<div class="card"><h2>À payer par catégorie</h2><p class="sub">En FCFA TTC, factures non réglées</p><div class="ch tall"><canvas id="c-cat2"></canvas></div></div></div>';
    h += '<div class="card" style="margin-bottom:16px"><h2>Factures reçues sans dossier ou contestées</h2><p class="sub">Ne pas payer avant rapprochement avec un dossier client</p><div class="alerts">' +
      (blk.length ? blk.map(function (x) { return '<div class="al ' + (x.statut === 'Contestée' ? 'amber' : '') + '" data-sup="' + x.id + '"><div><b>' + esc(x.fournisseur) + ' · ' + x.id + '</b><p>' + esc(x.objet) + ' · ' + esc(x.note) + '</p></div><div class="amt num">' + n0(x.ttc) + ' FCFA</div></div>'; }).join('') : empty('Aucune facture bloquée pour ces filtres.')) + '</div></div>';
    h += '<div class="card"><h2>Toutes les factures fournisseurs</h2><p class="sub">' + f.length + ' factures · cliquer une ligne pour le détail</p><div class="tw">' + supTable(f) + '</div></div>';
    $('#v-fournisseurs').innerHTML = h;
    var cats = ['Hôtels', 'Transferts', 'Assurances', 'Compagnies'];
    var bc = function (s) { return cats.map(function (k) { return sum(ap.filter(function (x) { return x.cat === k && sFourn(x) === s; }), 'ttc'); }); };
    chart('c-cat2', { type: 'bar', data: { labels: cats, datasets: [{ label: 'À payer', data: bc('À échoir'), backgroundColor: BLUE, borderRadius: 4 }, { label: 'En retard', data: bc('En retard'), backgroundColor: RED, borderRadius: 4 }, { label: 'Bloquée', data: bc('Bloquée'), backgroundColor: '#8b6bbf', borderRadius: 4 }] },
      options: { scales: { x: { stacked: true, grid: { display: false } }, y: Object.assign(axisM(), { stacked: true }) }, plugins: { legend: { position: 'bottom' }, tooltip: tipM() } } });
  }

  // ---------- marges ----------
  function vMarges() {
    var d = fDos(), dd = d.filter(function (x) { return !x.encours; }), perte = dd.filter(function (x) { return x.marge < 0; });
    var v = sum(dd, 'vendu'), co = sum(dd, 'cout');
    var h = '<div class="grid kpis">' + kpi('Vendu', vM(v, 'HT'), dd.length + ' dossiers clos') + kpi('Coût réel', vM(co, 'HT'), 'fournisseurs et compagnies') +
      kpi('Marge brute', vM(v - co, 'HT'), v ? pct((v - co) / v) + ' du vendu' : '') + kpi('Vendus à perte', vM(sum(perte, 'marge'), 'HT'), perte.length + ' dossier' + (perte.length > 1 ? 's' : ''), perte.length ? 'alert' : '') + '</div>';
    if (perte.length) h += '<div class="card" style="margin-bottom:16px"><h2>Alertes</h2><p class="sub">Dossiers dont le coût réel dépasse le prix vendu</p><div class="alerts">' + perte.map(function (x) {
      var cause = x.fournisseurs.map(function (i) { return byF[i]; }).filter(function (f) { return f.note && f.note.indexOf('4 nuits') < 0; })[0];
      return '<div class="al" data-dos="' + x.id + '"><div><b>' + x.id + ' · ' + esc(x.client) + '</b><p>' + esc(x.objet) + (cause ? ' · ' + esc(cause.note) : '') + '</p></div><div class="amt num">' + n0(x.marge) + ' FCFA</div></div>';
    }).join('') + '</div></div>';
    var hh = Math.max(260, dd.length * 24 + 60);
    h += '<div class="card" style="margin-bottom:16px"><h2>Prix vendu face au coût réel, par dossier</h2><p class="sub">En FCFA HT · rouge : vendu à perte</p><div class="ch" style="height:' + hh + 'px"><canvas id="c-dos"></canvas></div></div>';
    h += '<div class="card"><h2>Marge par dossier</h2><p class="sub">Cliquer un dossier pour voir ses factures et ses coûts</p><div class="tw">' + (d.length ? '<table class="resp"><thead><tr><th>Dossier</th><th>Entreprise</th><th>Objet</th><th class="r">Vendu HT</th><th class="r">Coût HT</th><th class="r">Marge HT</th><th class="r">Taux</th><th>Alerte</th></tr></thead><tbody>' +
      cut('dos', d).rows.map(function (x) { return '<tr class="row" data-dos="' + x.id + '"><td class="first strong" data-l="Dossier">' + x.id + '</td><td data-l="Entreprise">' + esc(x.client) + '</td><td data-l="Objet" class="wrap muted">' + esc(x.objet) + '</td><td class="r num" data-l="Vendu HT">' + n0(x.vendu) + '</td><td class="r num" data-l="Coût HT">' + n0(x.cout) + '</td><td class="r num strong" data-l="Marge HT"' + (x.marge < 0 ? ' style="color:#c2413b"' : '') + '>' + n0(x.marge) + '</td><td class="r num" data-l="Taux">' + (x.encours ? 'à venir' : pct(x.taux)) + '</td><td data-l="Alerte">' + badgeM(x) + '</td></tr>'; }).join('') + '</tbody></table>' + cut('dos', d).more : empty('Aucun dossier pour ces filtres.')) + '</div></div>';
    $('#v-marges').innerHTML = h;
    var s = dd.slice().sort(function (a, b) { return a.marge - b.marge; });
    chart('c-dos', { type: 'bar', data: { labels: s.map(function (x) { return x.id.replace('TB-2026-', '') + ' · ' + x.client.split(' ')[0]; }), datasets: [
      { label: 'Vendu HT', data: s.map(function (x) { return x.vendu; }), backgroundColor: s.map(function (x) { return x.marge < 0 ? RED : NAVY; }), borderRadius: 3 },
      { label: 'Coût réel HT', data: s.map(function (x) { return x.cout; }), backgroundColor: SKY, borderRadius: 3 }] },
      options: { indexAxis: 'y', onClick: function (e, el) { if (el.length) openDos(s[el[0].index].id); }, scales: { x: axisM(), y: { grid: { display: false }, ticks: { font: { size: 11 } } } },
        plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { afterBody: function (x) { var o = s[x[0].dataIndex]; return 'Marge : ' + n0(o.marge) + ' FCFA HT (' + pct(o.taux) + ')'; }, label: function (x) { return ' ' + x.dataset.label + ' : ' + n0(x.raw) + ' FCFA'; } } } } } });
  }

  // ---------- mission Paris ----------
  function vDossier() {
    var t = byN['TB-2026-1214'], n = byN['TB-2026-1235'], d = byD['TB-2026-1214'];
    var fs = d.fournisseurs.map(function (i) { return byF[i]; });
    var night = fs.filter(function (x) { return x.objet.indexOf('18/12') >= 0; })[0];
    var h = hero();
    h += '<div class="grid kpis">' + kpi('Facturé au client', vM(t.ttc + n.ttc, 'TTC'), '2 factures · TB-2026-1214 et TB-2026-1235') + kpi('Reste à encaisser', vM(t.reste + n.reste, 'TTC'), 'Échéances ' + fds(t.ech) + ' et ' + fds(n.ech) + '/2027') +
      kpi('Coût réel du dossier', vM(d.cout, 'HT'), fs.length + ' factures fournisseurs') + kpi('Marge du dossier', vM(d.marge, 'HT'), pct(d.taux) + ' du vendu', '', 'dos') + '</div>';
    h += '<div class="grid cols2"><div class="card"><h2>Le dossier, étape par étape</h2><p class="sub">Chaque étape s\'ouvre sur sa pièce</p><div class="tl">' +
      '<div class="st key click" data-inv="TB-2026-1214"><div class="d">08/12/2026</div><div class="t">Facture TB-2026-1214 émise</div><div class="x">' + n0(t.ht) + ' HT + ' + n0(t.tva) + ' TVA = ' + n0(t.ttc) + ' FCFA TTC · billets, 4 nuits d\'hôtel, transferts et frais de service</div></div>' +
      '<div class="st"><div class="d">14 au 18/12/2026</div><div class="t">Séjour à Paris</div><div class="x">Hébergement des nuits du 14 au 17/12 compris dans la facture de départ</div></div>' +
      '<div class="st key click" data-sup="' + night.id + '"><div class="d">18/12/2026</div><div class="t">Nuit supplémentaire du 18/12</div><div class="x">Retour retardé au 19/12 (AF 702) · l\'hôtel facture 165 €, soit ' + n0(night.ttc) + ' FCFA TTC</div></div>' +
      '<div class="st key click" data-inv="TB-2026-1235"><div class="d">21/12/2026</div><div class="t">Facture TB-2026-1235 au client</div><div class="x">Nuit refacturée au prix coûtant : ' + n0(n.ttc) + ' FCFA TTC, sans TVA (hôtel hors de Côte d\'Ivoire)</div></div>' +
      '<div class="st"><div class="d">' + fd(t.ech) + '</div><div class="t">Échéance de TB-2026-1214</div><div class="x">Rappel J-5 puis relance J+7 le ' + fd(t.relance && t.relance.prochaine ? '2027-01-14' : t.ech) + ' si rien n\'est reçu</div></div>' +
      '</div></div>' +
      '<div class="card"><h2>Factures fournisseurs du dossier</h2><p class="sub">Le coût réel qui fait la marge</p><div class="tw">' + supTable(fs, 'fs1214') + '</div>' +
      '<div class="acts"><button class="btn" type="button" data-dos="TB-2026-1214">Voir la marge du dossier</button><a class="btn ghost" target="_blank" rel="noopener" href="' + D.classeur + '">Ouvrir dans le classeur ↗</a></div></div></div>';
    $('#v-dossier').innerHTML = h;
  }

  // ---------- tiroir ----------
  function lines(c) {
    var ci = c.lieu !== 'Étranger', L = [];
    var add = function (lib, ttc, tax) { if (!ttc) return; var ht = tax ? Math.round(ttc / 1.18) : ttc; L.push({ lib: lib, ttc: ttc, ht: ht, tva: ttc - ht, taux: tax ? '18 %' : '0 %' }); };
    add('Billets d\'avion', c.billets, false); add(c.objet.indexOf('Acompte') === 0 ? 'Acompte séminaire (hébergement et services)' : 'Hébergement', c.hotel, ci);
    add('Transferts et autres', c.transferts, ci); add('Frais de service de l\'agence', c.frais, true);
    var dh = c.ht - sum(L, 'ht');
    if (dh && L.length) { var big = L.filter(function (x) { return x.tva; }).sort(function (a, b) { return b.ttc - a.ttc; })[0] || L[0]; big.ht += dh; big.tva -= dh; }
    return L;
  }
  function open(title, kicker, body) {
    $('#dr-t').innerHTML = '<div class="k1">' + kicker + '</div><h3>' + title + '</h3>';
    $('#dr-b').innerHTML = body; $('#dr-b').scrollTop = 0;
    $('#drawer').classList.add('on'); $('#scrim').classList.add('on'); $('#drawer').setAttribute('aria-hidden', 'false');
  }
  function close() { $('#drawer').classList.remove('on'); $('#scrim').classList.remove('on'); $('#drawer').setAttribute('aria-hidden', 'true'); }
  function relBlock(c) {
    var r = c.relance; if (!r || !r.texte) return '';
    var lab = r.code === 'med' ? 'Mise en demeure, à valider par la direction' : r.lib + (r.prete ? ', prête' : ', prévue le ' + fd(r.prevue));
    return '<h4>' + lab + '</h4>' + (r.suivi && r.suivi !== 'À valider' ? '<div class="note">Suivi noté : ' + esc(r.suivi) + '. À prendre en compte avant d\'envoyer.</div>' : '') +
      '<div class="muted" style="margin-bottom:6px"><b>Objet :</b> ' + esc(r.objet) + '</div><div class="msg" id="msg-' + c.n + '">' + esc(r.texte) + '</div>' +
      '<div class="acts"><button class="btn" type="button" data-copy="' + c.n + '">Copier le texte</button></div><p class="muted">Rien ne part depuis cette page : le texte est copié pour être envoyé après validation.</p>';
  }
  function openInv(n) {
    var c = byN[n], L = lines(c), d = byD[dosOf(n)];
    var b = '<dl class="dl"><dt>Entreprise</dt><dd>' + esc(c.client) + '</dd><dt>Objet</dt><dd>' + esc(c.objet) + '</dd><dt>Date</dt><dd class="num">' + fd(c.date) + '</dd><dt>Échéance</dt><dd class="num">' + fd(c.ech) + '</dd><dt>Statut</dt><dd>' + badgeC(c) + '</dd></dl>';
    b += '<table class="lines"><thead><tr><th>Ligne</th><th class="r">HT</th><th class="r">TVA</th><th class="r">TTC</th></tr></thead><tbody>' +
      L.map(function (x) { return '<tr><td>' + x.lib + ' <span class="muted">· ' + x.taux + '</span></td><td class="r num">' + n0(x.ht) + '</td><td class="r num">' + n0(x.tva) + '</td><td class="r num">' + n0(x.ttc) + '</td></tr>'; }).join('') +
      '<tr class="tot sum"><td>Total</td><td class="r num">' + n0(c.ht) + '</td><td class="r num">' + n0(c.tva) + '</td><td class="r num">' + n0(c.ttc) + '</td></tr></tbody></table>';
    if (n === 'TB-2026-1235') b += '<div class="note blue">Nuit du 18/12 à l\'hôtel de Paris : 165 € × 655,957 = ' + n0(c.ttc) + ' FCFA. Hôtel hors de Côte d\'Ivoire, donc sans TVA ivoirienne. Refacturée au prix coûtant, rattachée au dossier TB-2026-1214.</div>';
    if (n === 'TB-2026-1214') b += '<div class="note blue">Seuls les frais de service portent la TVA à 18 % : 35 000 TTC = 29 661 HT + 5 339 TVA. Billets exonérés, hôtel et transferts exécutés hors de Côte d\'Ivoire.</div>';
    b += '<dl class="dl" style="margin-top:14px"><dt>Avoirs imputés</dt><dd class="num">' + n0(c.avoirs) + ' FCFA</dd><dt>Encaissé</dt><dd class="num">' + n0(c.encaisse) + ' FCFA</dd><dt>Reste dû</dt><dd class="num">' + n0(c.reste) + ' FCFA TTC</dd></dl>';
    if (c.alerte) b += '<div class="note">' + esc(c.alerte) + '</div>';
    b += relBlock(c);
    if (d) b += '<h4>Dossier</h4><p>Marge du dossier ' + d.id + ' : <b class="num">' + n0(d.marge) + ' FCFA HT</b>' + (d.encours ? ' (séminaire à venir)' : ' · ' + pct(d.taux)) + ' · <span class="lk" data-dos="' + d.id + '">voir le dossier</span></p>';
    b += '<div class="acts"><a class="btn ghost" target="_blank" rel="noopener" href="' + D.classeur + '">Ouvrir le classeur détaillé ↗</a></div>';
    b += '<p class="muted" style="margin-top:14px">Travel Blue · ' + D.agence.ncc + ' · ' + D.agence.rccm + ' (numéros à confirmer)</p>';
    open('Facture ' + n, 'Facture client', b);
  }
  function openRel(n) { openInv(n); var m = document.getElementById('msg-' + n); if (m) m.scrollIntoView({ block: 'center' }); }
  function openSup(id) {
    var f = byF[id], d = f.dossier ? byD[dosOf(f.dossier)] : null;
    var b = '<dl class="dl"><dt>Fournisseur</dt><dd>' + esc(f.fournisseur) + '</dd><dt>Catégorie</dt><dd>' + f.cat + '</dd><dt>Objet</dt><dd>' + esc(f.objet) + '</dd><dt>Reçue le</dt><dd class="num">' + fd(f.date) + '</dd><dt>Échéance</dt><dd class="num">' + fd(f.ech) + '</dd><dt>Statut</dt><dd>' + badgeF(f) + '</dd>' +
      '<dt>Montant HT</dt><dd class="num">' + n0(f.ht) + ' FCFA</dd><dt>TVA récupérable</dt><dd class="num">' + n0(f.ttc - f.ht) + ' FCFA</dd><dt>Montant TTC</dt><dd class="num">' + n0(f.ttc) + ' FCFA</dd></dl>';
    if (f.note) b += '<div class="note' + (f.dossier && f.statut !== 'Contestée' && f.note.indexOf('non refacturé') < 0 && f.note.indexOf('hors devis') < 0 ? ' blue' : '') + '">' + esc(f.note) + '</div>';
    if (d) b += '<h4>Dossier client</h4><p><span class="lk" data-dos="' + d.id + '">' + d.id + ' · ' + esc(d.client) + '</span><br><span class="muted">' + esc(d.objet) + '</span></p>';
    else b += '<h4>Dossier client</h4><div class="note">Aucun dossier ne correspond à cette facture : à rapprocher avant de la mettre en paiement.</div>';
    if (f.statut !== 'Payée') b += '<p class="muted">Le paiement se fait sur les coordonnées bancaires déjà connues du fournisseur ; tout changement de compte se vérifie par un numéro déjà connu.</p>';
    open(f.id, 'Facture fournisseur', b);
  }
  function openDos(id) {
    var d = byD[id], fs = d.fournisseurs.map(function (i) { return byF[i]; });
    var b = '<dl class="dl"><dt>Entreprise</dt><dd>' + esc(d.client) + '</dd><dt>Objet</dt><dd>' + esc(d.objet) + '</dd><dt>Vendu HT</dt><dd class="num">' + n0(d.vendu) + ' FCFA</dd><dt>Coût réel HT</dt><dd class="num">' + n0(d.cout) + ' FCFA</dd>' +
      '<dt>Marge HT</dt><dd class="num"' + (d.marge < 0 ? ' style="color:#c2413b"' : '') + '>' + n0(d.marge) + ' FCFA</dd><dt>Taux de marge</dt><dd>' + (d.encours ? 'à venir' : pct(d.taux)) + '</dd><dt>Alerte</dt><dd>' + badgeM(d) + '</dd></dl>';
    if (d.encours) b += '<div class="note blue">' + esc(d.alerte) + ' : seul l\'acompte est facturé à ce jour.</div>';
    b += '<h4>Factures clients</h4><table class="lines"><tbody>' + d.factures.map(function (n) { var c = byN[n]; return '<tr class="row" data-inv="' + n + '"><td><span class="lk">' + n + '</span><br><span class="muted">' + esc(c.objet) + '</span></td><td class="r num">' + n0(c.ht) + ' HT</td></tr>'; }).join('') + '</tbody></table>';
    b += '<h4>Coûts : factures fournisseurs</h4><table class="lines"><tbody>' + fs.map(function (f) { return '<tr class="row" data-sup="' + f.id + '"><td><span class="lk">' + esc(f.fournisseur) + '</span><br><span class="muted">' + esc(f.objet) + '</span></td><td class="r num">' + n0(f.ht) + ' HT</td></tr>'; }).join('') +
      '<tr class="tot sum"><td>Coût réel</td><td class="r num">' + n0(d.cout) + ' HT</td></tr></tbody></table>';
    open('Dossier ' + id, 'Marge par dossier', b);
  }

  // ---------- navigation ----------
  var TITLES = { ensemble: ['Vue d\'ensemble', 'Factures clients et fournisseurs · situation au '], clients: ['Factures clients', 'Émises, échues, payées et relances prêtes · au '],
    fournisseurs: ['Factures fournisseurs', 'Hôtels, transferts, assurances et compagnies · au '], marges: ['Marge par dossier', 'Prix vendu face au coût réel · au '],
    dossier: ['Mission Paris · Mme Aïssata Touré', 'Lagune Énergie Conseil · dossier TB-2026-1214 · au '] };
  function render(keep) {
    clearCharts();
    ({ ensemble: vEnsemble, clients: vClients, fournisseurs: vFourn, marges: vMarges, dossier: vDossier })[view]();
  }
  function go(v) {
    if (!TITLES[v]) v = 'ensemble';
    view = v;
    document.querySelectorAll('.view').forEach(function (s) { s.classList.toggle('on', s.id === 'v-' + v); });
    document.querySelectorAll('#nav a, #tabs a').forEach(function (a) { a.classList.toggle('on', a.getAttribute('data-v') === v); });
    $('#v-title').textContent = TITLES[v][0]; $('#v-sub').textContent = TITLES[v][1] + fd(ARR);
    document.querySelector('.filters').style.display = v === 'dossier' ? 'none' : '';
    render(); window.scrollTo(0, 0);
    if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v);
  }
  function toast(t) { var e = $('#toast'); e.textContent = t; e.classList.add('on'); setTimeout(function () { e.classList.remove('on'); }, 1800); }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-inv],[data-sup],[data-dos],[data-rel],[data-copy],[data-act],[data-more]');
    if (!el) return;
    if (el.hasAttribute('data-more')) { var mk = el.getAttribute('data-more'), y = window.scrollY; LIM[mk] = (LIM[mk] || 15) + 15; render(); window.scrollTo(0, y); return; }
    if (el.hasAttribute('data-copy')) {
      var n = el.getAttribute('data-copy'), r = byN[n].relance, txt = 'Objet : ' + r.objet + '\n\n' + r.texte;
      var done = function () { toast('Texte copié'); };
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(txt).then(done, done); else done();
      return;
    }
    if (el.hasAttribute('data-act')) { var a = el.getAttribute('data-act'); if (a === 'dos') openDos('TB-2026-1214'); else location.hash = a; return; }
    if (el.hasAttribute('data-rel')) return openRel(el.getAttribute('data-rel'));
    if (el.hasAttribute('data-inv')) return openInv(el.getAttribute('data-inv'));
    if (el.hasAttribute('data-sup')) return openSup(el.getAttribute('data-sup'));
    if (el.hasAttribute('data-dos')) return openDos(el.getAttribute('data-dos'));
  });
  $('#dr-x').addEventListener('click', close); $('#scrim').addEventListener('click', close);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  window.addEventListener('hashchange', function () { go(location.hash.slice(1)); });

  if (window.Chart) { Chart.defaults.font.family = 'Inter, system-ui, sans-serif'; Chart.defaults.color = '#5f7186'; Chart.defaults.plugins.legend.labels.boxWidth = 12; }
  $('#tabs').innerHTML = Array.prototype.map.call(document.querySelectorAll('#nav a'), function (a) { return '<a data-v="' + a.getAttribute('data-v') + '" href="#' + a.getAttribute('data-v') + '">' + a.textContent.trim().replace('Mission Paris · A. Touré', 'Mission Paris') + '</a>'; }).join('');
  ['#sheet-link', '#sheet-top'].forEach(function (k) { $(k).href = D.classeur; });
  $('#arrete-side').textContent = 'Situation au ' + fd(ARR) + ' · montants en FCFA';
  $('#foot-id').textContent = D.agence.ncc + ' · ' + D.agence.rccm + ' · ' + D.agence.contact;
  initFilters();
  window.__tb = { go: go, openInv: openInv, openSup: openSup, openDos: openDos, openRel: openRel, close: close, setFilter: setFilter };
  go(location.hash.slice(1) || 'ensemble');
})();
