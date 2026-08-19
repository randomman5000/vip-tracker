/* ============================================================
 * app.js — Main application: tracker grid, region tabs,
 * dashboard, ReDep tracking, filters, bulk actions.
 * Requires parser.js (VIPParser) and storage.js (VIPStore).
 * ============================================================ */
(function () {
  'use strict';

  /* ---------------- State ---------------- */
  var monthKey = VIPStore.currentMonthKey();
  var region = 'ALL';        // ALL | ON | AB
  var searchQuery = '';
  var filterMode = 'all';    // all | pending | done | priority
  var expanded = {};         // vipId -> bool (ReDep row expanded)
  var pendingParse = null;   // last parse result awaiting apply

  var $ = function (sel) { return document.querySelector(sel); };
  var $$ = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };

  function data() { return VIPStore.getMonth(monthKey); }

  function fmt(n) {
    return '$' + Number(n || 0).toLocaleString('en-CA', { maximumFractionDigits: 0 });
  }

  function toast(msg, kind) {
    var el = $('#toast');
    el.textContent = msg;
    el.className = 'toast show ' + (kind || '');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.className = 'toast'; }, 2600);
  }

  /* ---------------- Derived helpers ---------------- */

  function visibleBooks() {
    return data().books.filter(function (b) {
      return region === 'ALL' || b.region === region;
    });
  }

  function vipMatchesSearch(vip, books) {
    if (!searchQuery) return true;
    var q = searchQuery.toLowerCase();
    if ((vip.name || '').toLowerCase().indexOf(q) !== -1) return true;
    return books.some(function (b) {
      return vip.assignments[b.id] && b.name.toLowerCase().indexOf(q) !== -1;
    });
  }

  function vipIsDone(vip) {
    var asg = Object.keys(vip.assignments || {});
    var depsDone = asg.length > 0 && asg.every(function (k) { return vip.assignments[k].done; });
    var redepsDone = (vip.redeps || []).every(function (r) { return r.done; });
    return depsDone && redepsDone;
  }

  function vipInRegion(vip, books) {
    if (region === 'ALL') return true;
    return books.some(function (b) { return vip.assignments[b.id]; });
  }

  function visibleVips() {
    var books = visibleBooks();
    return data().vips.filter(function (v) {
      if (!vipInRegion(v, books)) return false;
      if (!vipMatchesSearch(v, books)) return false;
      if (filterMode === 'pending' && vipIsDone(v)) return false;
      if (filterMode === 'done' && !vipIsDone(v)) return false;
      if (filterMode === 'priority' && !v.priority) return false;
      return true;
    });
  }

  /* ---------------- Rendering: dashboard ---------------- */

  function renderDashboard() {
    var d = data();
    var books = visibleBooks();
    var bookIds = {};
    books.forEach(function (b) { bookIds[b.id] = b; });

    var depTotal = 0, depDone = 0, depMoney = 0, depMoneyDone = 0;
    var rdTotal = 0, rdDone = 0, rdMoney = 0, rdMoneyDone = 0;
    var perBook = {};
    books.forEach(function (b) { perBook[b.id] = { name: b.name, total: 0, done: 0, paused: b.paused }; });

    d.vips.forEach(function (v) {
      Object.keys(v.assignments || {}).forEach(function (bid) {
        if (!bookIds[bid]) return;
        var a = v.assignments[bid];
        depTotal++; depMoney += a.amount || 0;
        perBook[bid].total++;
        if (a.done) { depDone++; depMoneyDone += a.amount || 0; perBook[bid].done++; }
      });
      (v.redeps || []).forEach(function (r) {
        if (r.bookId && !bookIds[r.bookId]) return;
        rdTotal++; rdMoney += r.amount || 0;
        if (r.done) { rdDone++; rdMoneyDone += r.amount || 0; }
      });
    });

    var overall = (depTotal + rdTotal) ? Math.round(100 * (depDone + rdDone) / (depTotal + rdTotal)) : 0;
    $('#overallPct').textContent = overall + '%';
    var circ = 2 * Math.PI * 52;
    var ring = $('#ringFill');
    ring.style.strokeDasharray = circ;
    ring.style.strokeDashoffset = circ * (1 - overall / 100);

    $('#statVipsDone').textContent = depDone;
    $('#statVipsTotal').textContent = depTotal;
    $('#barVips').style.width = (depTotal ? 100 * depDone / depTotal : 0) + '%';
    $('#statVipsMoney').textContent = fmt(depMoneyDone) + ' placed of ' + fmt(depMoney);

    $('#statRedepsDone').textContent = rdDone;
    $('#statRedepsTotal').textContent = rdTotal;
    $('#barRedeps').style.width = (rdTotal ? 100 * rdDone / rdTotal : 0) + '%';
    $('#statRedepsMoney').textContent = fmt(rdMoneyDone) + ' placed of ' + fmt(rdMoney);

    var bb = $('#bookBars');
    bb.innerHTML = '';
    if (!books.length) {
      bb.innerHTML = '<span class="empty-hint">No books yet — paste your assignments to begin.</span>';
    } else {
      books.forEach(function (b) {
        var p = perBook[b.id];
        var pct = p.total ? Math.round(100 * p.done / p.total) : 0;
        var row = document.createElement('div');
        row.className = 'book-bar-row' + (b.paused ? ' paused' : '');
        row.innerHTML =
          '<span class="bb-name" title="' + escapeHtml(b.name) + '">' + escapeHtml(b.name) +
          (b.paused ? ' <em class="pill pill-paused">PAUSED</em>' : '') + '</span>' +
          '<div class="bar bar-sm"><div class="bar-fill fill-green" style="width:' + pct + '%"></div></div>' +
          '<span class="bb-pct">' + p.done + '/' + p.total + '</span>';
        bb.appendChild(row);
      });
    }
  }

  function renderCountdown() {
    var parts = monthKey.split('-');
    var end = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10), 0, 23, 59, 59);
    var now = new Date();
    var days = Math.ceil((end - now) / 86400000);
    var el = $('#countdownDays');
    if (days < 0) { el.textContent = '—'; $('#countdown').classList.add('over'); $('.countdown-label').textContent = 'month over'; }
    else {
      el.textContent = days;
      $('#countdown').classList.toggle('urgent', days <= 5);
      $('.countdown-label').textContent = days === 1 ? 'day left' : 'days left';
    }
  }

  /* ---------------- Rendering: grid ---------------- */

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function renderGrid() {
    var d = data();
    var books = visibleBooks();
    var vips = visibleVips();
    var table = $('#trackerGrid');
    var empty = $('#emptyState');

    if (!books.length && !d.vips.length) {
      table.innerHTML = '';
      empty.style.display = 'flex';
      return;
    }
    empty.style.display = 'none';

    var html = '<thead><tr><th class="col-vip">VIP / Client</th>';
    books.forEach(function (b) {
      html += '<th class="col-book' + (b.paused ? ' paused' : '') + '" data-book="' + b.id + '">' +
        '<span class="book-name">' + escapeHtml(b.name) + '</span>' +
        (b.budget ? '<span class="book-budget">' + escapeHtml(b.budget) + '</span>' : '') +
        (b.paused ? '<span class="pill pill-paused">PAUSED</span>' : '') +
        '<span class="bulk-btns">' +
        '<button class="mini-btn" data-action="bulk-done" data-book="' + b.id + '" title="Mark all done for this book">✓ all</button>' +
        '<button class="mini-btn" data-action="bulk-undo" data-book="' + b.id + '" title="Mark all pending for this book">↺ all</button>' +
        '</span></th>';
    });
    html += '<th class="col-redeps">ReDeps</th><th class="col-tools"></th></tr></thead><tbody>';

    vips.forEach(function (v) {
      var done = vipIsDone(v);
      html += '<tr class="vip-row' + (done ? ' row-done' : '') + (v.priority ? ' row-priority' : '') + '" data-vip="' + v.id + '">';
      html += '<td class="col-vip"><div class="vip-cell">' +
        '<button class="star-btn' + (v.priority ? ' on' : '') + '" data-action="priority" data-vip="' + v.id + '" title="Toggle priority">★</button>' +
        '<span class="vip-name" data-action="rename" data-vip="' + v.id + '" title="Click to rename">' + escapeHtml(v.name) + '</span>' +
        (v.note ? '<span class="vip-note-ind" title="' + escapeHtml(v.note) + '">💬</span>' : '') +
        '</div></td>';

      books.forEach(function (b) {
        var a = (v.assignments || {})[b.id];
        if (!a) {
          html += '<td class="cell cell-empty" data-vip="' + v.id + '" data-book="' + b.id + '" title="Click to add a deposit for this book"><span class="plus">＋</span></td>';
        } else {
          html += '<td class="cell ' + (a.done ? 'cell-done' : 'cell-pending') + '" data-vip="' + v.id + '" data-book="' + b.id + '" ' +
            'title="' + (a.done ? 'Done — click to mark pending' : 'Pending — click to mark done') + (a.note ? ' | Note: ' + escapeHtml(a.note) : '') + '">' +
            '<span class="cell-amt">' + (a.done ? '✓ ' : '') + fmt(a.amount) + '</span>' +
            (a.note ? '<span class="cell-note-ind">💬</span>' : '') +
            '</td>';
        }
      });

      // ReDeps summary cell
      var rds = v.redeps || [];
      var rdone = rds.filter(function (r) { return r.done; }).length;
      html += '<td class="col-redeps"><button class="redep-toggle' + (rds.length && rdone === rds.length ? ' all-done' : '') + '" data-action="expand" data-vip="' + v.id + '">' +
        (rds.length ? ('🔄 ' + rdone + '/' + rds.length) : '🔄 add') +
        ' <i class="chev">' + (expanded[v.id] ? '▾' : '▸') + '</i></button></td>';

      html += '<td class="col-tools">' +
        '<button class="mini-btn" data-action="cellnote" data-vip="' + v.id + '" title="Edit VIP note">💬</button>' +
        '<button class="mini-btn danger" data-action="delete" data-vip="' + v.id + '" title="Delete VIP">🗑</button>' +
        '</td></tr>';

      // Expanded ReDep sub-row
      if (expanded[v.id]) {
        html += '<tr class="redep-row" data-vip="' + v.id + '"><td colspan="' + (books.length + 3) + '"><div class="redep-strip">' +
          '<span class="redep-label">ReDeps for <b>' + escapeHtml(v.name) + '</b>:</span>';
        rds.forEach(function (r, i) {
          var bname = '';
          var bk = d.books.filter(function (x) { return x.id === r.bookId; })[0];
          if (bk) bname = bk.name;
          html += '<button class="redep-chip ' + (r.done ? 'chip-done' : 'chip-pending') + '" data-action="redep" data-vip="' + v.id + '" data-idx="' + i + '" ' +
            'title="' + escapeHtml(bname) + (r.done ? ' — done, click to undo' : ' — pending, click to complete') + '">' +
            (r.done ? '✓ ' : '') + fmt(r.amount) + (bname ? ' <small>' + escapeHtml(bname.replace(/\s*\((ON|AB)\)/, '')) + '</small>' : '') +
            '</button>';
        });
        html += '<button class="mini-btn" data-action="redep-add" data-vip="' + v.id + '" title="Add a ReDep slot">＋ ReDep</button>';
        if (rds.length) html += '<button class="mini-btn danger" data-action="redep-del" data-vip="' + v.id + '" title="Remove last ReDep slot">－</button>';
        html += '</div></td></tr>';
      }
    });

    html += '</tbody>';
    table.innerHTML = html;
  }

  /* ---------------- Rendering: summary panel ---------------- */

  function renderSummary() {
    var books = visibleBooks();
    var list = $('#summaryList');
    if (!books.length) {
      list.innerHTML = '<span class="empty-hint">Parsed budget types, ReDep rules and special instructions per book will appear here.</span>';
      return;
    }
    list.innerHTML = books.map(function (b) {
      var rows = '';
      (b.redepRules || []).forEach(function (r) {
        var bits = [];
        if (r.countPerVip) bits.push(r.countPerVip.min === r.countPerVip.max ? r.countPerVip.max + ' per VIP' : r.countPerVip.min + '–' + r.countPerVip.max + ' per VIP');
        if (r.range) bits.push(fmt(r.range.min) + '–' + fmt(r.range.max));
        if (r.avg) bits.push('avg ' + fmt(r.avg));
        rows += '<div class="sum-line">🔄 <b>ReDeps' + (r.source ? ' (' + escapeHtml(r.source) + ')' : '') + ':</b> ' +
          (bits.length ? escapeHtml(bits.join(' · ')) : escapeHtml(r.note || '')) + '</div>' +
          (bits.length && r.note ? '<div class="sum-note">' + escapeHtml(r.note) + '</div>' : '');
      });
      (b.notes || []).forEach(function (n) {
        rows += '<div class="sum-note">📝 ' + escapeHtml(n) + '</div>';
      });
      return '<div class="sum-card' + (b.paused ? ' paused' : '') + '">' +
        '<div class="sum-head"><span class="sum-name">' + escapeHtml(b.name) + '</span>' +
        (b.budget ? '<span class="pill pill-budget">' + escapeHtml(b.budget) + '</span>' : '') +
        (b.paused ? '<span class="pill pill-paused">PAUSED</span>' : '') + '</div>' +
        (rows || '<div class="sum-note">No special instructions.</div>') +
        '</div>';
    }).join('');
  }

  function renderAll() {
    renderDashboard();
    renderGrid();
    renderSummary();
    renderCountdown();
  }

  /* ---------------- Mutations ---------------- */

  function findVip(id) {
    return data().vips.filter(function (v) { return v.id === id; })[0];
  }

  function toggleCell(vipId, bookId) {
    var v = findVip(vipId);
    if (!v) return;
    var a = v.assignments[bookId];
    if (!a) {
      var amt = prompt('Deposit amount for this book (numbers only):', '2500');
      if (amt === null) return;
      var n = parseFloat(String(amt).replace(/[$,\s]/g, ''));
      if (isNaN(n) || n <= 0) { toast('Invalid amount', 'error'); return; }
      v.assignments[bookId] = { amount: n, done: false, note: '' };
    } else {
      a.done = !a.done;
    }
    VIPStore.save();
    renderAll();
  }

  function editCellNote(vipId, bookId) {
    var v = findVip(vipId);
    if (!v) return;
    var a = v.assignments[bookId];
    if (!a) return;
    var note = prompt('Note for ' + v.name + ' on this book:', a.note || '');
    if (note === null) return;
    a.note = note.trim();
    VIPStore.save();
    renderAll();
  }

  function bulkBook(bookId, done) {
    var count = 0;
    data().vips.forEach(function (v) {
      var a = v.assignments[bookId];
      if (a && a.done !== done) { a.done = done; count++; }
    });
    VIPStore.save();
    renderAll();
    toast(count + ' deposit' + (count === 1 ? '' : 's') + ' marked ' + (done ? 'done' : 'pending'));
  }

  /* ---------------- Parse & apply ---------------- */

  var SAMPLE = [
    'ONTARIO', '',
    '—> MGM-S (ON) - Extended + Direct  <—',
    'New VIPs - Direct: $2000, $2286, $2400, $2500, $2888',
    'New VIPs - Extended: Five (5) new VIPs from extended budget in range of $2000 - $3000',
    'ReDeps - Direct: Each of them get 2-3 ReDeps of $1200 - $1800 ($1500 avg) from direct budget',
    'ReDeps - Extended: Each of them get as many as you can, but make sure they each get at least 3 ReDeps each.', '',
    '—> DraftKings-CTM (ON) - Direct Only  <—',
    'NEW: $2,650, $2,480, $2,315, $2,225, $2,430, $2,460',
    'ReDep: Will be used for extended, comments to follow', '',
    '—> BetRivers-CTM - Extended Only <—',
    'NEW: Five (5) new VIPs, range of $2000 - $3000, average of $2500',
    'ReDeps: All three (3) VIPs from July get two ReDeps each with a range of $1000 - $1500, average of $1250', '',
    '—> BetMGM-GD (ON) - Direct Budget <—',
    'NEW August VIPs: Twelve (12) new VIPs, range of $2000 - $3000, average of $2500',
    'ReDeps: each VIP can get up to 3 ReDeps with a range of $900 - $1600', '',
    '—> PointsBet - Extended Budget <—',
    'NEW August VIPs: Ten (10) new VIPs from extended budget with a range of $2000 - $3000, each get 5 ReDeps', '',
    'ALBERTA', '',
    '—> BetRivers-GD (AB) - PAUSED <—', '',
    '—> Bet365 - Direct <—',
    'NEW: $2,100, $2,350',
    'ReDeps: 2 ReDeps each, range of $1000 - $1400'
  ].join('\n');

  function doParse() {
    var raw = $('#rawInput').value;
    if (!raw.trim()) { toast('Paste your assignment text first', 'error'); return; }
    var result = VIPParser.parse(raw);
    pendingParse = result;
    var pv = $('#parsePreview');

    if (!result.books.length) {
      pv.innerHTML = '<div class="pv-warn">⚠ No books detected. Make sure book headers look like <code>—&gt; BookName (ON) - Direct &lt;—</code></div>';
      $('#applyActions').hidden = true;
      return;
    }

    var totalVips = 0, totalRedeps = 0;
    var html = result.books.map(function (b) {
      var vipCount = b.vipGroups.reduce(function (s, g) { return s + g.amounts.length; }, 0);
      var slots = VIPParser.redepSlotsPerVip(b);
      totalVips += vipCount;
      totalRedeps += vipCount * slots.slots;
      return '<div class="pv-book' + (b.paused ? ' paused' : '') + '">' +
        '<b>' + escapeHtml(b.name) + '</b>' +
        (b.budget ? ' <span class="pill pill-budget">' + escapeHtml(b.budget) + '</span>' : '') +
        (b.paused ? ' <span class="pill pill-paused">PAUSED</span>' : '') +
        '<div class="pv-detail">' + vipCount + ' VIPs' +
        (vipCount ? ' (' + b.vipGroups.map(function (g) {
          return (g.source ? g.source + ': ' : '') + g.amounts.map(fmt).join(', ');
        }).join(' | ') + ')' : '') +
        (slots.slots ? ' · ' + slots.slots + ' ReDep slot' + (slots.slots > 1 ? 's' : '') + '/VIP' + (slots.amount ? ' @ ' + fmt(slots.amount) : '') : '') +
        '</div></div>';
    }).join('');

    html = '<div class="pv-total">✅ Parsed <b>' + result.books.length + '</b> books · <b>' + totalVips +
      '</b> new VIPs · <b>' + totalRedeps + '</b> ReDep slots</div>' + html;

    if (result.warnings.length) {
      html += result.warnings.map(function (w) { return '<div class="pv-warn">⚠ ' + escapeHtml(w) + '</div>'; }).join('');
    }
    pv.innerHTML = html;
    $('#applyActions').hidden = false;
  }

  function applyParse() {
    if (!pendingParse) return;
    var replace = $('#chkReplace').checked;
    var d = replace ? VIPStore.emptyMonth() : data();
    if (replace) VIPStore.replaceMonth(monthKey, d);

    pendingParse.books.forEach(function (pb) {
      // Reuse existing book with same name, else create
      var book = d.books.filter(function (b) { return b.name === pb.name; })[0];
      if (!book) {
        book = { id: VIPStore.uid(), name: pb.name, region: pb.region, budget: pb.budget, paused: pb.paused, notes: pb.notes, redepRules: pb.redepRules };
        d.books.push(book);
      } else {
        book.budget = pb.budget || book.budget;
        book.paused = pb.paused;
        book.notes = (book.notes || []).concat(pb.notes);
        book.redepRules = (book.redepRules || []).concat(pb.redepRules);
      }

      var slots = VIPParser.redepSlotsPerVip(pb);
      var existingForBook = d.vips.filter(function (v) { return v.assignments[book.id]; }).length;
      var idx = existingForBook;

      pb.vipGroups.forEach(function (g) {
        g.amounts.forEach(function (amt) {
          idx++;
          var shortName = pb.name.replace(/\s*\((ON|AB)\)\s*$/, '');
          var vip = {
            id: VIPStore.uid(),
            name: shortName + ' VIP ' + idx + (g.source ? ' (' + g.source.charAt(0) + ')' : ''),
            priority: false,
            note: '',
            assignments: {},
            redeps: []
          };
          vip.assignments[book.id] = { amount: amt, done: false, note: '' };
          for (var s = 0; s < slots.slots; s++) {
            vip.redeps.push({ bookId: book.id, amount: slots.amount || Math.round(amt * 0.5), done: false });
          }
          d.vips.push(vip);
        });
      });
    });

    VIPStore.save();
    pendingParse = null;
    $('#applyActions').hidden = true;
    $('#parsePreview').innerHTML = '';
    $('#rawInput').value = '';
    closeDrawer();
    renderAll();
    toast('Assignments added to ' + monthKey + ' ✔', 'success');
  }

  /* ---------------- Drawer ---------------- */

  function openDrawer() {
    $('#inputDrawer').classList.add('open');
    $('#drawerBackdrop').classList.add('show');
    $('#rawInput').focus();
  }
  function closeDrawer() {
    $('#inputDrawer').classList.remove('open');
    $('#drawerBackdrop').classList.remove('show');
  }

  /* ---------------- Export / import ---------------- */

  function doExport() {
    var blob = new Blob([VIPStore.exportJSON()], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'vip-tracker-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    URL.revokeObjectURL(a.href);
    toast('Backup downloaded', 'success');
  }

  function doImport(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var merge = confirm('OK = MERGE with existing data (imported months overwrite same months).\nCancel = REPLACE everything with the backup.');
        var months = VIPStore.importJSON(String(reader.result), merge ? 'merge' : 'replace');
        toast('Imported months: ' + months.join(', '), 'success');
        renderAll();
      } catch (e) {
        toast('Import failed: ' + e.message, 'error');
      }
    };
    reader.readAsText(file);
  }

  /* ---------------- Events ---------------- */

  function shiftMonth(delta) {
    var parts = monthKey.split('-');
    var dt = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1 + delta, 1);
    monthKey = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0');
    $('#monthInput').value = monthKey;
    expanded = {};
    renderAll();
  }

  function bindEvents() {
    // Month
    $('#monthInput').value = monthKey;
    $('#monthInput').addEventListener('change', function () {
      if (this.value) { monthKey = this.value; expanded = {}; renderAll(); }
    });
    $('#monthPrev').addEventListener('click', function () { shiftMonth(-1); });
    $('#monthNext').addEventListener('click', function () { shiftMonth(1); });

    // Region tabs
    $('#regionTabs').addEventListener('click', function (e) {
      var btn = e.target.closest('.tab');
      if (!btn) return;
      region = btn.dataset.region;
      $$('.tab').forEach(function (t) { t.classList.toggle('active', t === btn); });
      renderAll();
    });

    // Search / filter
    $('#searchInput').addEventListener('input', function () { searchQuery = this.value.trim(); renderGrid(); });
    $('#filterSelect').addEventListener('change', function () { filterMode = this.value; renderGrid(); });

    // Drawer
    $('#btnInput').addEventListener('click', openDrawer);
    $('#btnEmptyInput').addEventListener('click', openDrawer);
    $('#btnCloseDrawer').addEventListener('click', closeDrawer);
    $('#drawerBackdrop').addEventListener('click', closeDrawer);
    $('#btnSample').addEventListener('click', function () { $('#rawInput').value = SAMPLE; });
    $('#btnParse').addEventListener('click', doParse);
    $('#btnApply').addEventListener('click', applyParse);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDrawer(); });

    // Export / import
    $('#btnExport').addEventListener('click', doExport);
    $('#btnImport').addEventListener('click', function () { $('#importFile').click(); });
    $('#importFile').addEventListener('change', function () {
      if (this.files[0]) doImport(this.files[0]);
      this.value = '';
    });

    // Add VIP manually
    $('#btnAddVip').addEventListener('click', function () {
      var name = prompt('New VIP / client name:', 'VIP ' + (data().vips.length + 1));
      if (!name) return;
      data().vips.push({ id: VIPStore.uid(), name: name.trim(), priority: false, note: '', assignments: {}, redeps: [] });
      VIPStore.save();
      renderAll();
      toast('VIP added — click ＋ in a book column to assign a deposit');
    });

    // Grid interactions (event delegation)
    $('#trackerGrid').addEventListener('click', function (e) {
      var t = e.target.closest('[data-action]');
      if (t) {
        var action = t.dataset.action;
        var vipId = t.dataset.vip;
        var v = vipId ? findVip(vipId) : null;
        if (action === 'bulk-done') return bulkBook(t.dataset.book, true);
        if (action === 'bulk-undo') return bulkBook(t.dataset.book, false);
        if (action === 'priority' && v) { v.priority = !v.priority; VIPStore.save(); renderGrid(); return; }
        if (action === 'rename' && v) {
          var name = prompt('Rename VIP:', v.name);
          if (name && name.trim()) { v.name = name.trim(); VIPStore.save(); renderAll(); }
          return;
        }
        if (action === 'expand' && v) { expanded[vipId] = !expanded[vipId]; renderGrid(); return; }
        if (action === 'redep' && v) {
          var r = v.redeps[parseInt(t.dataset.idx, 10)];
          if (r) { r.done = !r.done; VIPStore.save(); renderAll(); }
          return;
        }
        if (action === 'redep-add' && v) {
          var amt = prompt('ReDep amount:', '1500');
          if (amt === null) return;
          var n = parseFloat(String(amt).replace(/[$,\s]/g, ''));
          if (isNaN(n) || n <= 0) { toast('Invalid amount', 'error'); return; }
          var firstBook = Object.keys(v.assignments)[0] || null;
          v.redeps.push({ bookId: firstBook, amount: n, done: false });
          VIPStore.save(); renderAll();
          return;
        }
        if (action === 'redep-del' && v) { v.redeps.pop(); VIPStore.save(); renderAll(); return; }
        if (action === 'cellnote' && v) {
          var note = prompt('Note for ' + v.name + ':', v.note || '');
          if (note === null) return;
          v.note = note.trim(); VIPStore.save(); renderAll();
          return;
        }
        if (action === 'delete' && v) {
          if (confirm('Delete "' + v.name + '" and all their deposits/ReDeps?')) {
            var d = data();
            d.vips = d.vips.filter(function (x) { return x.id !== vipId; });
            VIPStore.save(); renderAll();
          }
          return;
        }
      }
      // Plain cell click -> toggle
      var cell = e.target.closest('td.cell');
      if (cell) toggleCell(cell.dataset.vip, cell.dataset.book);
    });

    // Right-click a cell -> note
    $('#trackerGrid').addEventListener('contextmenu', function (e) {
      var cell = e.target.closest('td.cell:not(.cell-empty)');
      if (cell) {
        e.preventDefault();
        editCellNote(cell.dataset.vip, cell.dataset.book);
      }
    });

    // Keep countdown fresh
    setInterval(renderCountdown, 60000);
  }

  /* ---------------- Init ---------------- */
  bindEvents();
  renderAll();
})();
