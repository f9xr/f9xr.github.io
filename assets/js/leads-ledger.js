/* Reads the browser-local lead ledger written by lead-flow.js and renders it
   with CSV / JSON export. Nothing here talks to a server — the ledger lives in
   localStorage under `f9xr-leads`, so it only ever contains briefs submitted
   from this browser. */
(function () {
  'use strict';

  var KEY = 'f9xr-leads';
  var list = document.getElementById('leads-list');
  if (!list) return;

  var empty = document.getElementById('leads-empty');
  var countEl = document.getElementById('leads-count');
  var statusEl = document.getElementById('leads-status');

  var COLUMNS = [
    { key: 'receivedAt', label: 'Received', width: 'w-40' },
    { key: 'name', label: 'Name' },
    { key: 'email', label: 'Email' },
    { key: 'phone', label: 'Phone' },
    { key: 'business', label: 'Business' },
    { key: 'services', label: 'Services' },
    { key: 'budget', label: 'Budget' },
    { key: 'timeline', label: 'Timeline' },
    { key: 'message', label: 'Details' }
  ];

  function read() {
    try {
      var raw = window.localStorage.getItem(KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function write(rows) {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(rows));
      return true;
    } catch (e) {
      return false;
    }
  }

  function esc(text) {
    return String(text == null ? '' : text).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function when(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  }

  function say(message) {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.classList.remove('hidden');
    window.setTimeout(function () { statusEl.classList.add('hidden'); }, 2600);
  }

  function render() {
    var rows = read();

    if (countEl) countEl.textContent = rows.length + (rows.length === 1 ? ' brief saved' : ' briefs saved');
    if (empty) empty.classList.toggle('hidden', rows.length > 0);

    list.innerHTML = rows.map(function (row, index) {
      var cells = COLUMNS.map(function (col) {
        var value = row[col.key];
        if (Array.isArray(value)) value = value.join(', ');
        if (!value) value = '—';
        return '<div class="' + (col.width || '') + '">' +
          '<div class="text-[10px] font-black uppercase tracking-widest text-platinum/50 mb-1">' +
          esc(col.label) + '</div>' +
          '<div class="text-sm font-semibold text-white break-words">' +
          (col.key === 'receivedAt' ? esc(when(value)) : esc(value)) + '</div></div>';
      }).join('');

      var mail = row.email
        ? '<a href="mailto:' + esc(row.email) + '" class="text-xs font-black uppercase tracking-widest text-accent-blue-light hover:text-white transition-colors">Reply</a>'
        : '';
      var wa = row.phone
        ? '<a href="https://wa.me/' + esc(String(row.phone).replace(/\D/g, '')) +
          '" target="_blank" rel="noopener noreferrer" class="text-xs font-black uppercase tracking-widest text-accent-blue-light hover:text-white transition-colors">WhatsApp</a>'
        : '';

      return '<article class="p-6 rounded-3xl border border-white/10 bg-white/5">' +
        '<div class="flex items-center justify-between gap-4 mb-5">' +
        '<span class="text-[10px] font-black uppercase tracking-widest text-platinum/50">#' + (rows.length - index) + '</span>' +
        '<div class="flex items-center gap-4">' + mail + wa +
        '<button type="button" data-delete="' + index + '" class="text-xs font-black uppercase tracking-widest text-platinum/50 hover:text-red-400 transition-colors">Delete</button>' +
        '</div></div>' +
        '<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">' + cells + '</div>' +
        '</article>';
    }).join('');
  }

  function csvCell(value) {
    var text = Array.isArray(value) ? value.join('; ') : (value == null ? '' : String(value));
    return '"' + text.replace(/"/g, '""').replace(/\r?\n/g, ' ') + '"';
  }

  function exportCsv() {
    var rows = read();
    if (!rows.length) { say('Nothing to export yet.'); return; }
    var header = ['receivedAt', 'name', 'email', 'phone', 'business', 'services', 'budget', 'timeline', 'message'];
    var lines = [header.join(',')];
    rows.forEach(function (row) {
      lines.push(header.map(function (key) { return csvCell(row[key]); }).join(','));
    });
    var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'f9xr-leads-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    say('Exported ' + rows.length + ' brief' + (rows.length === 1 ? '' : 's') + ' to CSV.');
  }

  function copyJson() {
    var rows = read();
    if (!rows.length) { say('Nothing to copy yet.'); return; }
    var text = JSON.stringify(rows, null, 2);
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { say('Ledger copied as JSON.'); }, function () { say('Could not copy.'); });
      return;
    }
    var area = document.createElement('textarea');
    area.value = text;
    area.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); say('Ledger copied as JSON.'); } catch (e) { say('Could not copy.'); }
    document.body.removeChild(area);
  }

  document.addEventListener('click', function (event) {
    var target = event.target;
    if (!target || !target.closest) return;

    if (target.closest('#leads-export')) { exportCsv(); return; }
    if (target.closest('#leads-copy')) { copyJson(); return; }

    if (target.closest('#leads-clear')) {
      if (!read().length) { say('The ledger is already empty.'); return; }
      if (window.confirm('Delete every saved brief from this browser? This cannot be undone.')) {
        write([]);
        render();
        say('Ledger cleared.');
      }
      return;
    }

    var del = target.closest('[data-delete]');
    if (del) {
      var rows = read();
      var index = parseInt(del.getAttribute('data-delete'), 10);
      if (!isNaN(index) && rows[index]) {
        rows.splice(index, 1);
        write(rows);
        render();
        say('Brief deleted.');
      }
    }
  });

  render();
})();
