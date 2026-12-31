/* F9XR conversational lead flow.
   One question per screen (typeform-style) built as a small state machine:
   Enter advances, Shift+Enter adds a newline, Backspace on an empty field goes
   back, arrow keys move between choices. Submits to Formspree as JSON.
   Progressive enhancement: the whole flow is `hidden` until this script runs,
   and the <noscript> block points visitors at the classic contact form. */
(function () {
  'use strict';

  var form = document.getElementById('lead-flow');
  if (!form) return;

  var ENDPOINT = 'https://formspree.io/f/xwkazyon';

  /* Local ledger: every brief that leaves this browser is also kept in
     localStorage so it can be reviewed and exported as CSV on /pages/leads.html.
     Nothing here replaces Formspree — it is a browser-side copy only. */
  var LEAD_KEY = 'f9xr-leads';
  var LEAD_LIMIT = 200;

  /* Optional fan-out: paste a webhook URL (Google Apps Script, Make, Zapier,
     n8n, Slack incoming webhook…) and each brief is POSTed there as JSON too.
     Leave empty to disable. */
  var WEBHOOK_URL = '';

  var steps = Array.prototype.slice.call(form.querySelectorAll('[data-step]'));
  if (!steps.length) return;

  var progressBar = document.querySelector('[data-progress-bar]');
  var progressTrack = document.querySelector('[data-progress-track]');
  var progressLabel = document.querySelector('[data-progress-label]');
  var progressPct = document.querySelector('[data-progress-pct]');
  var summaryEl = document.getElementById('lead-summary');
  var submitBtn = document.getElementById('lead-submit');
  var announceEl = document.getElementById('flow-announce');
  var doneNameEl = form.querySelector('[data-done-name]');
  var card = form.closest('[data-flow-card]');

  var current = 0;
  var busy = false;
  var choiceGroups = Array.prototype.slice.call(form.querySelectorAll('[data-choice-group]'));

  var answers = {
    name: '', email: '', phone: '', business: '',
    services: [], budget: '', timeline: '', message: ''
  };

  /* Progress counts the real questions (1–8) plus the review step; the
     welcome and thank-you screens sit outside the counter. */
  var counted = steps.filter(function (s) {
    var key = s.getAttribute('data-step');
    return key !== 'welcome' && key !== 'done';
  });

  var LABELS = {
    name: 'Name',
    email: 'Email',
    phone: 'Phone / WhatsApp',
    business: 'Business',
    services: 'Services',
    budget: 'Budget',
    timeline: 'Timeline',
    message: 'Project details'
  };

  function step() { return steps[current]; }
  function stepKey(el) { return el.getAttribute('data-step'); }
  function field(key) { return form.querySelector('[data-field="' + key + '"] .field-input'); }

  function announce(message) {
    if (!announceEl) return;
    announceEl.textContent = '';
    window.setTimeout(function () { announceEl.textContent = message; }, 30);
  }

  /* ---- validation ---------------------------------------------------- */

  function value(key) {
    if (key === 'services' || key === 'budget' || key === 'timeline') return answers[key];
    var el = field(key);
    return el ? el.value.trim() : '';
  }

  function validate(key) {
    if (key === 'name') {
      return value('name').length < 2 ? 'Please tell us your name so we know who we are replying to.' : '';
    }
    if (key === 'email') {
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value('email'))
        ? '' : 'That email does not look right — please check it.';
    }
    if (key === 'phone') {
      return value('phone').replace(/\D/g, '').length >= 7
        ? '' : 'Please add a phone or WhatsApp number we can reach you on.';
    }
    if (key === 'services') {
      return answers.services.length ? '' : 'Pick at least one — or choose “Not sure yet”.';
    }
    if (key === 'budget') {
      return answers.budget ? '' : 'Choose a range. A rough guess is fine.';
    }
    if (key === 'timeline') {
      return answers.timeline ? '' : 'Let us know roughly when you want to start.';
    }
    return '';
  }

  function setError(stepEl, message) {
    var box = stepEl.querySelector('[data-error]');
    var input = stepEl.querySelector('.field-input');
    if (!box) return;
    if (message) {
      box.textContent = message;
      box.hidden = false;
      if (input) input.setAttribute('aria-invalid', 'true');
    } else {
      box.textContent = '';
      box.hidden = true;
      if (input) input.removeAttribute('aria-invalid');
    }
  }

  /* ---- rendering ----------------------------------------------------- */

  function focusStep(stepEl) {
    var target =
      stepEl.querySelector('.field-input') ||
      stepEl.querySelector('[data-choice]') ||
      stepEl.querySelector('[data-next]') ||
      stepEl.querySelector('button, a');
    if (!target) return;
    window.setTimeout(function () {
      try {
        target.focus({ preventScroll: true });
      } catch (e) {
        target.focus();
      }
    }, 60);
  }

  function updateProgress() {
    var index = counted.indexOf(step());
    var total = counted.length;
    var pct = index === -1 ? (stepKey(step()) === 'done' ? 100 : 0)
      : Math.round(((index + 1) / total) * 100);

    if (progressBar) progressBar.style.width = pct + '%';
    if (progressTrack) progressTrack.setAttribute('aria-valuenow', String(pct));
    if (progressPct) progressPct.textContent = pct + '%';
    if (progressLabel) {
      progressLabel.textContent = index === -1
        ? (stepKey(step()) === 'done' ? 'All done' : 'Ready when you are')
        : 'Step ' + (index + 1) + ' of ' + total;
    }
  }

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function renderSummary() {
    if (!summaryEl) return;
    var html = '';
    Object.keys(LABELS).forEach(function (key) {
      var v = value(key);
      if (Array.isArray(v)) v = v.join(', ');
      if (!v) v = '—';
      html += '<div class="summary-row">' +
        '<dt>' + escapeHtml(LABELS[key]) + '</dt>' +
        '<dd>' + escapeHtml(v) +
        ' <button type="button" class="btn-ghost" data-edit="' + key + '" aria-label="Edit ' +
        escapeHtml(LABELS[key]) + '" style="min-height:0;padding:0 0 0 .5rem;font-size:.6rem">Edit</button>' +
        '</dd></div>';
    });
    summaryEl.innerHTML = html;
  }

  function show(index) {
    current = Math.max(0, Math.min(index, steps.length - 1));
    var active = step();

    steps.forEach(function (s) {
      s.hidden = s !== active;
    });

    updateProgress();
    focusStep(active);

    var key = stepKey(active);
    if (key === 'review') renderSummary();

    var label = active.querySelector('.step-label');
    announce(label ? label.textContent.replace(/\s+/g, ' ').trim() : '');

    if (card && card.getBoundingClientRect().top < 60) {
      card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /* ---- navigation ---------------------------------------------------- */

  function advance() {
    var active = step();
    var key = stepKey(active);
    if (key === 'review' || key === 'done') return;

    var message = validate(key);
    if (message) {
      setError(active, message);
      announce(message);
      focusStep(active);
      return;
    }
    setError(active, '');
    show(current + 1);
  }

  function goBack() {
    if (current === 0) return;
    var active = step();
    setError(active, '');
    show(current - 1);
  }

  function goToStep(key) {
    var index = steps.findIndex(function (s) { return stepKey(s) === key; });
    if (index !== -1) show(index);
  }

  /* ---- choices ------------------------------------------------------- */

  function selectOption(option) {
    var group = option.closest('[data-choice-group]');
    if (!group) return;
    var key = group.getAttribute('data-choice-group');
    var multi = group.getAttribute('data-multi') === 'true';
    var val = option.getAttribute('data-choice');
    var options = Array.prototype.slice.call(group.querySelectorAll('[data-choice]'));

    function paint(el, on) {
      el.setAttribute('aria-checked', on ? 'true' : 'false');
      el.classList.toggle('is-selected', on);
    }

    if (multi) {
      var at = answers[key].indexOf(val);
      if (at === -1) answers[key].push(val); else answers[key].splice(at, 1);
      paint(option, at === -1);
      setError(step(), '');
    } else {
      answers[key] = val;
      options.forEach(function (el) { paint(el, el === option); });
      setError(step(), '');
      /* Single choice answers itself — glide to the next question. */
      window.setTimeout(function () {
        if (stepKey(step()) === key) advance();
      }, 240);
    }
  }

  /* ---- submission ---------------------------------------------------- */

  function captchaToken() {
    var el = form.querySelector('textarea[name="h-captcha-response"], input[name="h-captcha-response"]');
    return el && el.value ? el.value : '';
  }

  function resetCaptcha() {
    if (window.hcaptcha && typeof window.hcaptcha.reset === 'function') {
      try { window.hcaptcha.reset(); } catch (e) { /* widget may not be mounted yet */ }
    }
  }

  function buildBrief() {
    var lines = [
      'Name: ' + answers.name,
      'Email: ' + answers.email,
      'Phone: ' + answers.phone,
      'Business: ' + (answers.business || '—'),
      'Services: ' + (answers.services.join(', ') || '—'),
      'Budget: ' + (answers.budget || '—'),
      'Timeline: ' + (answers.timeline || '—'),
      'Details: ' + (answers.message || '—')
    ];
    return lines.join('\n');
  }

  function readLedger() {
    try {
      var raw = window.localStorage.getItem(LEAD_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveLead(record) {
    try {
      var ledger = readLedger();
      ledger.unshift(record);
      window.localStorage.setItem(LEAD_KEY, JSON.stringify(ledger.slice(0, LEAD_LIMIT)));
    } catch (e) { /* private mode or storage full: the brief still reached Formspree */ }
  }

  function notifyWebhook(record) {
    if (!WEBHOOK_URL || typeof fetch !== 'function') return;
    fetch(WEBHOOK_URL, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify(record)
    }).catch(function () { /* fire-and-forget */ });
  }

  function collect() {
    return {
      name: answers.name,
      email: answers.email,
      phone: answers.phone,
      business: answers.business,
      services: answers.services.join(', '),
      budget: answers.budget,
      timeline: answers.timeline,
      message: answers.message,
      brief: buildBrief(),
      _subject: 'New project brief — ' + (answers.name || 'Website') +
        (answers.services.length ? ' · ' + answers.services[0] : ''),
      _gotcha: ''
    };
  }

  function setBusy(on) {
    busy = on;
    if (!submitBtn) return;
    submitBtn.disabled = on;
    if (on) {
      submitBtn.innerHTML = '<span>Sending…</span> <i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>';
    } else {
      submitBtn.innerHTML = '<span>Send my brief</span> <i class="fa-solid fa-paper-plane" aria-hidden="true"></i>';
    }
  }

  function finish() {
    setBusy(false);
    resetCaptcha();
    var record = collect();
    record.receivedAt = new Date().toISOString();
    delete record._gotcha;
    saveLead(record);
    notifyWebhook(record);
    if (doneNameEl) doneNameEl.textContent = answers.name ? ', ' + answers.name.split(' ')[0] : '';
    if (window.F9XRCooldown && typeof window.F9XRCooldown.markSubmitted === 'function') {
      window.F9XRCooldown.markSubmitted();
    }
    show(steps.length - 1);
  }

  function submitLead() {
    if (busy) return;
    var active = step();

    if (!captchaToken()) {
      setError(active, 'Please complete the hCaptcha check so we know you are human.');
      return;
    }
    if (window.F9XRCooldown && typeof window.F9XRCooldown.getRemaining === 'function') {
      var wait = window.F9XRCooldown.getRemaining();
      if (wait > 0) {
        setError(active, 'Please wait ' + wait + ' second' + (wait === 1 ? '' : 's') + ' before sending again.');
        return;
      }
    }

    setError(active, '');
    setBusy(true);

    var payload = collect();
    payload['h-captcha-response'] = captchaToken();

    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (response) {
      if (response.ok) return response.json().catch(function () { return {}; });
      return response.json().then(function (body) {
        var msg = body && body.errors && body.errors[0] && body.errors[0].message;
        throw new Error(msg || 'Your brief could not be sent. Please try again.');
      }, function () {
        throw new Error('Your brief could not be sent. Please try again.');
      });
    }).then(function () {
      finish();
    }).catch(function (error) {
      setBusy(false);
      resetCaptcha();
      setError(step(), error.message || 'Network error. Please check your connection and try again.');
    });
  }

  function restart() {
    Object.keys(answers).forEach(function (key) {
      answers[key] = key === 'services' ? [] : '';
    });
    Object.keys(answers).forEach(function (key) {
      var el = field(key);
      if (el) el.value = '';
    });
    choiceGroups.forEach(function (group) {
      Array.prototype.forEach.call(group.querySelectorAll('[data-choice]'), function (option) {
        option.setAttribute('aria-checked', 'false');
        option.classList.remove('is-selected');
      });
    });
    if (doneNameEl) doneNameEl.textContent = '';
    steps.forEach(function (s) { setError(s, ''); });
    form.reset();
    show(0);
  }

  /* ---- events -------------------------------------------------------- */

  form.addEventListener('click', function (event) {
    var target = event.target;
    if (!target || !target.closest) return;

    var option = target.closest('[data-choice]');
    if (option) { selectOption(option); return; }

    if (target.closest('[data-next]')) { advance(); return; }
    if (target.closest('[data-skip]')) { setError(step(), ''); show(current + 1); return; }
    if (target.closest('[data-back]')) { goBack(); return; }
    if (target.closest('[data-restart]')) { restart(); return; }

    var edit = target.closest('[data-edit]');
    if (edit) goToStep(edit.getAttribute('data-edit'));
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    /* Enter inside a text input triggers an implicit submit: treat that as
       "advance" until the visitor reaches the review screen. */
    if (stepKey(step()) === 'review') submitLead();
    else advance();
  });

  form.addEventListener('keydown', function (event) {
    var target = event.target;
    if (!target) return;

    if (event.key === 'Enter' && target.tagName === 'TEXTAREA' && !event.shiftKey) {
      event.preventDefault();
      advance();
      return;
    }

    if (event.key === 'Backspace' && target.tagName === 'INPUT' && target.value === '') {
      event.preventDefault();
      goBack();
      return;
    }

    if (target.hasAttribute && target.hasAttribute('data-choice')) {
      var keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
      if (keys.indexOf(event.key) === -1) return;
      var group = target.closest('[data-choice-group]');
      var options = Array.prototype.slice.call(group.querySelectorAll('[data-choice]'));
      var at = options.indexOf(target);
      var forward = event.key === 'ArrowDown' || event.key === 'ArrowRight';
      var next = forward ? (at + 1) % options.length : (at - 1 + options.length) % options.length;
      event.preventDefault();
      options[next].focus();
    }
  });

  /* Text answers live in inputs, so mirror them into `answers` as they type
     (the review screen and the payload both read from it). */
  form.addEventListener('input', function (event) {
    var target = event.target;
    if (!target || !target.name) return;
    if (['name', 'email', 'phone', 'business', 'message'].indexOf(target.name) === -1) return;
    answers[target.name] = target.value.trim();
    if (target.getAttribute('aria-invalid') === 'true') setError(step(), '');
  });

  /* ---- ?package= prefill --------------------------------------------- */
  /* The packages pages link here with ?package=<slug>. When that is present
     we seed the message field so the brief arrives with the chosen package. */
  var PKG_LABELS = {
    'packages': 'F9XR Packages (Starter / Growth / Scale)',
    'small-business': 'Small Business package',
    'manufacturers': 'Manufacturers & B2B package'
  };
  (function prefillsFromQuery() {
    var slug = '';
    try {
      slug = (new URLSearchParams(window.location.search).get('package') || '').toLowerCase().trim();
    } catch (e) { return; }
    if (!slug || slug.length > 40) return;
    var label = PKG_LABELS[slug] || slug.replace(/[-_]+/g, ' ');
    var msgEl = form.querySelector('[name="message"]');
    if (msgEl && !msgEl.value.trim()) {
      msgEl.value = 'I am interested in the ' + label + '.';
      msgEl.dispatchEvent(new Event('input', { bubbles: true }));
    }
  })();

  /* ---- boot ---------------------------------------------------------- */

  form.hidden = false;
  show(0);
})();
