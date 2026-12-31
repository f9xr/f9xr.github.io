/* F9XR Packages: interactive pricing, quarterly toggle, SMM add-on, WhatsApp
   quote, currency display and FAQ.

   Prices are authored and invoiced in INR. The currency switcher is a display
   convenience: rates below are indicative fallbacks, and are refreshed from
   open.er-api.com the first time a visitor picks another currency. */
(function () {
  'use strict';

  var WA = '919123442431';
  var STORE_KEY = 'f9xr-currency';
  var RATES_URL = 'https://open.er-api.com/v6/latest/INR';

  /* 1 INR = rate units of the currency (fallback values). */
  var CURRENCIES = {
    INR: { symbol: '₹', rate: 1, name: 'Indian Rupee' },
    USD: { symbol: '$', rate: 0.0114, name: 'US Dollar' },
    EUR: { symbol: '€', rate: 0.0105, name: 'Euro' },
    GBP: { symbol: '£', rate: 0.0090, name: 'British Pound' },
    AED: { symbol: 'AED ', rate: 0.0418, name: 'UAE Dirham' },
    AUD: { symbol: 'A$', rate: 0.0175, name: 'Australian Dollar' },
    CAD: { symbol: 'C$', rate: 0.0158, name: 'Canadian Dollar' },
    SGD: { symbol: 'S$', rate: 0.0152, name: 'Singapore Dollar' }
  };

  var smmOn = false;
  var quarterlyOn = false;
  var currency = 'INR';
  var ratesAreLive = false;

  function money(inrAmount) {
    var c = CURRENCIES[currency] || CURRENCIES.INR;
    if (currency === 'INR') return '₹' + Math.round(inrAmount).toLocaleString('en-IN');
    return c.symbol + Math.round(inrAmount * c.rate).toLocaleString('en-US');
  }

  /* Kept for the WhatsApp message: the quote we actually invoice is in INR. */
  function inr(n) {
    return '₹' + Math.round(Number(n)).toLocaleString('en-IN');
  }

  function waUrl(text) {
    return 'https://wa.me/' + WA + '?text=' + encodeURIComponent(text);
  }

  function storedCurrency() {
    try {
      var saved = window.localStorage.getItem(STORE_KEY);
      return saved && CURRENCIES[saved] ? saved : 'INR';
    } catch (e) {
      return 'INR';
    }
  }

  /* ---- static prices (setup fees, add-ons, FAQ, tables) --------------- */

  function convertStatic() {
    var scope = document.getElementById('main-content') || document.body;
    if (!scope || !document.createTreeWalker) return;
    var walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        /* __inr keeps the original INR text once a node has been converted, so
           switching back to INR (or between two currencies) still works. */
        var source = node.__inr !== undefined ? node.__inr : node.nodeValue;
        if (!source || source.indexOf('₹') === -1) return NodeFilter.FILTER_REJECT;
        var parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (/^(SCRIPT|STYLE|TEXTAREA|OPTION)$/.test(parent.tagName)) return NodeFilter.FILTER_REJECT;
        /* Live price nodes are written by updateCards in the active currency. */
        if (parent.closest && parent.closest('[data-monthly-price],[data-smm-breakdown]')) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var nodes = [];
    var node;
    while ((node = walker.nextNode())) nodes.push(node);

    nodes.forEach(function (textNode) {
      if (textNode.__inr === undefined) textNode.__inr = textNode.nodeValue;
      textNode.nodeValue = textNode.__inr.replace(/₹\s?(\d[\d,]*(?:\.\d+)?)/g, function (m, amount) {
        return money(parseFloat(amount.replace(/,/g, '')));
      });
    });
  }

  function updateCards(flash) {
    document.querySelectorAll('[data-pricing-grid]').forEach(function (g) {
      g.classList.toggle('smm-active', smmOn);
    });

    var pill = document.getElementById('smm-status-pill');
    if (pill) {
      pill.textContent = smmOn ? 'SMM Included' : 'SMM Off';
      pill.classList.toggle('bg-accent-blue', smmOn);
      pill.classList.toggle('text-white', smmOn);
      pill.classList.toggle('bg-white/10', !smmOn);
      pill.classList.toggle('text-platinum/70', !smmOn);
    }

    document.querySelectorAll('[data-pkg-card]').forEach(function (card) {
      var tier = card.getAttribute('data-tier-name') || 'Growth Package';
      var setup = parseInt(card.getAttribute('data-setup') || '0', 10);
      var base = parseInt(card.getAttribute('data-base-monthly') || '0', 10);
      var smm = parseInt(card.getAttribute('data-smm-monthly') || '0', 10);
      var smmDesc = card.getAttribute('data-smm-desc') || 'SMM Add-On';

      var rawMonthly = base + (smmOn ? smm : 0);
      var effMonthly = quarterlyOn ? Math.round(rawMonthly * 0.9) : rawMonthly;

      var mEl = card.querySelector('[data-monthly-price]');
      if (mEl) {
        mEl.textContent = money(effMonthly);
        if (flash) {
          mEl.classList.remove('pkg-price-updated');
          void mEl.offsetWidth;
          mEl.classList.add('pkg-price-updated');
        }
      }

      var bEl = card.querySelector('[data-smm-breakdown]');
      if (bEl) {
        var notes = [];
        if (smmOn) notes.push('Includes +' + money(smm) + '/mo SMM');
        if (quarterlyOn) notes.push('10% quarterly off (Save ' + money((rawMonthly - effMonthly) * 3) + '/qtr)');
        bEl.textContent = notes.join(' · ');
        bEl.classList.toggle('hidden', notes.length === 0);
      }

      var waBtn = card.querySelector('[data-pkg-wa]');
      if (waBtn) {
        var approx = currency === 'INR' ? '' : ' (≈ ' + money(effMonthly) + '/mo)';
        var msg = 'Hi F9XR Team, I would like to select "' + tier + '".\n' +
          '• One-Time Setup: ' + inr(setup) + '\n' +
          '• Monthly Rate: ' + inr(effMonthly) + '/mo' + approx + (quarterlyOn ? ' (Quarterly Prepay - 10% Off)' : ' (Monthly)') + '\n' +
          '• SMM Add-On: ' + (smmOn ? 'YES (+' + inr(smm) + '/mo - ' + smmDesc + ')' : 'NO') + '\n' +
          'Please share the onboarding steps.';
        waBtn.setAttribute('href', waUrl(msg));
      }
    });
  }

  /* ---- currency switcher ---------------------------------------------- */

  function currencyNote() {
    var c = CURRENCIES[currency];
    if (currency === 'INR') {
      return 'Prices are quoted and invoiced in INR. Pick another currency to see an approximate conversion.';
    }
    return 'Approximate conversion at 1 INR = ' + c.rate + ' ' + currency +
      (ratesAreLive ? ' (live rate)' : ' (indicative rate)') +
      '. Quotes, invoices and payments are always in INR.';
  }

  function applyCurrency(code, flash) {
    currency = CURRENCIES[code] ? code : 'INR';
    try {
      window.localStorage.setItem(STORE_KEY, currency);
    } catch (e) { /* storage blocked: display-only */ }

    var select = document.getElementById('pkg-currency-select');
    if (select && select.value !== currency) select.value = currency;

    var note = document.querySelector('[data-currency-note]');
    if (note) note.textContent = currencyNote();

    updateCards(flash !== false);
    convertStatic();
  }

  function refreshRates() {
    if (ratesAreLive || typeof fetch !== 'function') return;
    fetch(RATES_URL).then(function (response) {
      return response.ok ? response.json() : null;
    }).then(function (data) {
      if (!data || !data.rates) return;
      var changed = false;
      Object.keys(CURRENCIES).forEach(function (code) {
        if (code === 'INR') return;
        var rate = data.rates[code];
        if (typeof rate === 'number' && rate > 0) {
          CURRENCIES[code].rate = rate;
          changed = true;
        }
      });
      if (!changed) return;
      ratesAreLive = true;
      if (currency !== 'INR') applyCurrency(currency, false);
      else {
        var note = document.querySelector('[data-currency-note]');
        if (note) note.textContent = currencyNote();
      }
    }).catch(function () { /* offline: keep the fallback table */ });
  }

  function buildSwitcher() {
    var host = document.querySelector('[data-currency-switcher]');
    if (!host) return;

    var wrap = document.createElement('label');
    wrap.className = 'pkg-glass flex items-center justify-between sm:justify-start gap-3 px-5 py-3.5 rounded-2xl border-white/20 hover:border-accent-blue-light/60 transition-colors cursor-pointer select-none';
    wrap.setAttribute('for', 'pkg-currency-select');

    var caption = document.createElement('span');
    caption.className = 'text-xs font-black uppercase tracking-widest text-platinum/70';
    caption.textContent = 'Currency';
    wrap.appendChild(caption);

    var select = document.createElement('select');
    select.id = 'pkg-currency-select';
    select.className = 'text-sm font-extrabold rounded-lg px-2 py-1.5 cursor-pointer';
    select.style.background = '#0d0d0d';
    select.style.color = '#f8f9fa';
    select.style.border = '1px solid rgba(255,255,255,0.15)';
    Object.keys(CURRENCIES).forEach(function (code) {
      var option = document.createElement('option');
      option.value = code;
      option.textContent = code + (code === 'INR' ? ' ₹' : ' ' + CURRENCIES[code].symbol.trim());
      select.appendChild(option);
    });
    select.value = currency;
    select.addEventListener('change', function () {
      refreshRates();
      applyCurrency(select.value, true);
    });
    wrap.appendChild(select);
    host.appendChild(wrap);

    var note = document.createElement('p');
    note.setAttribute('data-currency-note', '');
    note.className = 'text-xs font-medium text-platinum/60 mt-2 max-w-md';
    note.textContent = currencyNote();
    host.appendChild(note);
  }

  /* ---- controls -------------------------------------------------------- */

  function initControls() {
    var sw = document.getElementById('smm-addon-toggle');
    if (sw) {
      var flip = function () {
        smmOn = !smmOn;
        sw.setAttribute('aria-checked', smmOn ? 'true' : 'false');
        updateCards(true);
      };
      sw.addEventListener('click', flip);
      var lbl = document.getElementById('smm-addon-label');
      if (lbl) {
        lbl.addEventListener('click', function (e) {
          if (e.target.closest && e.target.closest('#smm-addon-toggle')) return;
          flip();
        });
      }
    }

    document.querySelectorAll('[data-billing-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        quarterlyOn = btn.getAttribute('data-billing-mode') === 'quarterly';
        document.querySelectorAll('[data-billing-mode]').forEach(function (b) {
          b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
        });
        updateCards(true);
      });
    });
  }

  function initFaq() {
    document.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-pkg-faq-toggle]') : null;
      if (!btn) return;
      var item = btn.closest('.faq-item');
      if (!item) return;

      var open = item.classList.contains('open');
      document.querySelectorAll('#faq .faq-item').forEach(function (o) {
        o.classList.remove('open');
        var ob = o.querySelector('[data-pkg-faq-toggle]');
        if (ob) ob.setAttribute('aria-expanded', 'false');
      });

      if (!open) {
        item.classList.add('open');
        btn.setAttribute('aria-expanded', 'true');
      }
    });
  }

  function initAudit() {
    document.querySelectorAll('[data-wa-audit]').forEach(function (a) {
      var aud = a.getAttribute('data-wa-audit') || 'Indian MSME / Local Business';
      a.setAttribute('href', waUrl(
        'Hi F9XR Team, I would like a Free 5-Min AI & SEO Audit for my ' + aud + '.\n' +
        'Business Name: \nCity: \nWebsite / Google Maps Link: '
      ));
    });
  }

  function boot() {
    currency = storedCurrency();
    buildSwitcher();
    updateCards(false);
    convertStatic();
    initControls();
    initFaq();
    initAudit();
    if (currency !== 'INR') refreshRates();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
