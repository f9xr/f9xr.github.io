/* F9XR shared UI behaviors.
   Loaded deferred on every content page. Provides the globals used by
   data-* delegated controls (toggleFAQ, openLLM, openSearchModal,
   toggleMobileMenu, toggleMarquee) plus site search, smart header,
   back-to-top, reveal observer, the "more tools" grid on tool pages and the
   optional click spark (enabled by adding data-click-spark to this script
   tag). */
(function () {
  'use strict';

  var script = document.currentScript || document.querySelector('script[src*="assets/js/ui.js"]');
  var ROOT_PREFIX = '';
  if (script) {
    var srcMatch = (script.getAttribute('src') || '').match(/^([\s\S]*?)assets\/js\/ui\.js(?:\?|#|$)/);
    if (srcMatch) ROOT_PREFIX = srcMatch[1];
  }

  function each(list, fn) {
    Array.prototype.forEach.call(list, fn);
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* --- FAQ accordions ---------------------------------------------------
     One implementation for every markup variant. `.faq-item.open` is the
     single open state; panels either animate through inline max-height
     (.faq-content / .faq-answer with max-h-0 or inline max-height) or are
     driven by page CSS that keys off `.faq-item.open`. */
  function faqIcon(item, btn) {
    return (btn && btn.querySelector('i')) || item.querySelector('.faq-icon i') || item.querySelector('i');
  }

  function updateFaqIcon(item, btn, open) {
    var icon = faqIcon(item, btn);
    if (!icon) return;
    var cls = icon.className || '';
    if (/group-\[\.open\]:rotate-45/.test(cls)) return; // rotated by CSS via .faq-item.open
    if (open && /\bfa-plus\b/.test(cls)) {
      icon.className = cls.replace(/\bfa-plus\b/, 'fa-minus');
    } else if (!open && /\bfa-minus\b/.test(cls)) {
      icon.className = cls.replace(/\bfa-minus\b/, 'fa-plus');
    }
  }

  function resetFaqItem(item) {
    item.classList.remove('open');
    var btn = item.querySelector('button');
    if (btn) {
      btn.classList.remove('active');
      btn.setAttribute('aria-expanded', 'false');
    }

    var answer = item.querySelector('.faq-answer');
    if (answer) {
      var classDriven = !!item.querySelector('.faq-icon') ||
        answer.classList.contains('max-h-0') || answer.classList.contains('opacity-0');
      if (classDriven) {
        answer.classList.add('max-h-0', 'opacity-0');
        answer.classList.remove('opacity-100');
      }
      if (classDriven || answer.style.maxHeight !== '') {
        answer.style.maxHeight = '0px';
      }
    }

    var content = item.querySelector('.faq-content');
    if (content && (content.classList.contains('max-h-0') || content.style.maxHeight !== '')) {
      content.classList.add('max-h-0');
      content.style.maxHeight = '0px';
    }

    updateFaqIcon(item, btn, false);
  }

  window.toggleFAQ = function (button) {
    if (!button) return;
    var item = button.closest ? button.closest('.faq-item') : null;
    if (!item) item = button.parentElement;
    if (!item) return;

    var isOpen = item.classList.contains('open');
    each(document.querySelectorAll('.faq-item'), resetFaqItem);
    if (isOpen) return;

    item.classList.add('open');
    button.classList.add('active');
    button.setAttribute('aria-expanded', 'true');

    var answer = item.querySelector('.faq-answer');
    if (answer) {
      var classDriven = !!item.querySelector('.faq-icon') ||
        answer.classList.contains('max-h-0') || answer.classList.contains('opacity-0');
      if (classDriven) {
        answer.classList.remove('max-h-0', 'opacity-0');
        answer.classList.add('opacity-100');
      }
      answer.style.maxHeight = answer.scrollHeight + 'px';
    } else {
      var content = item.querySelector('.faq-content');
      if (content && (content.classList.contains('max-h-0') || content.style.maxHeight !== '')) {
        content.classList.remove('max-h-0');
        content.style.maxHeight = content.scrollHeight + 'px';
      }
    }

    updateFaqIcon(item, button, true);
  };

  /* --- Outbound "ask an LLM" links ------------------------------------- */
  window.openLLM = function (btn) {
    if (!btn) return;
    var rawUrl = btn.getAttribute('data-url');
    if (!rawUrl) return;
    var url = rawUrl.indexOf('PAGE_URL') !== -1
      ? rawUrl.replace('PAGE_URL', encodeURIComponent(window.location.href))
      : rawUrl;
    window.open(url, '_blank', 'noopener');
  };

  /* --- Mobile menu ------------------------------------------------------ */
  window.toggleMobileMenu = function () {
    var menu = document.getElementById('mobile-menu');
    if (!menu) return;
    var icon = document.getElementById('menu-icon');
    var btn = document.getElementById('menu-btn');
    var isOpen = menu.classList.contains('opacity-100');

    if (!isOpen) {
      menu.classList.remove('opacity-0', 'pointer-events-none');
      menu.classList.add('opacity-100', 'pointer-events-auto');
      menu.removeAttribute('inert');
      menu.setAttribute('aria-hidden', 'false');
      if (icon) icon.classList.replace('fa-bars-staggered', 'fa-xmark');
      if (btn) {
        btn.classList.add('hidden');
        btn.setAttribute('aria-expanded', 'true');
        btn.setAttribute('aria-label', 'Close menu');
      }
      document.body.style.overflow = 'hidden';
      var firstLink = menu.querySelector('a, button');
      if (firstLink) firstLink.focus();
    } else {
      menu.classList.add('opacity-0', 'pointer-events-none');
      menu.classList.remove('opacity-100', 'pointer-events-auto');
      menu.setAttribute('inert', '');
      menu.setAttribute('aria-hidden', 'true');
      if (icon) icon.classList.replace('fa-xmark', 'fa-bars-staggered');
      if (btn) {
        btn.classList.remove('hidden');
        btn.setAttribute('aria-expanded', 'false');
        btn.setAttribute('aria-label', 'Open menu');
      }
      document.body.style.overflow = '';
      if (btn) btn.focus();
    }
  };

  window.addEventListener('resize', function () {
    if (window.innerWidth >= 1024) {
      var menu = document.getElementById('mobile-menu');
      if (menu && menu.classList.contains('opacity-100')) window.toggleMobileMenu();
    }
  });

  /* --- Marquee pause control ------------------------------------------- */
  window.toggleMarquee = function (btn) {
    var band = btn && btn.closest('[data-marquee-band]');
    if (!band) return;
    var paused = band.classList.toggle('marquee-paused');
    btn.setAttribute('aria-pressed', paused ? 'true' : 'false');
    btn.setAttribute('aria-label', paused ? 'Resume scrolling brand text' : 'Pause scrolling brand text');
    var icon = btn.querySelector('i');
    if (icon) icon.className = paused ? 'fa-solid fa-play text-[10px]' : 'fa-solid fa-pause text-[10px]';
  };

  /* --- Site search ------------------------------------------------------ */
  window.openSearchModal = function () {
    var modal = document.getElementById('search-modal');
    if (!modal) return;
    modal.classList.remove('invisible', 'opacity-0');
    var clearBtn = document.getElementById('search-clear-btn');
    if (clearBtn) clearBtn.classList.add('hidden');
    document.body.style.overflow = 'hidden';
    setTimeout(function () {
      var input = document.getElementById('search-input');
      if (input) input.focus();
    }, 100);
    window.renderSearchResults('');
  };

  window.closeSearchModal = function () {
    var modal = document.getElementById('search-modal');
    if (!modal) return;
    modal.classList.add('invisible', 'opacity-0');
    document.body.style.overflow = '';
    var input = document.getElementById('search-input');
    if (input) input.value = '';
    var clearBtn = document.getElementById('search-clear-btn');
    if (clearBtn) clearBtn.classList.add('hidden');
  };

  window.clearSearchInput = function () {
    var input = document.getElementById('search-input');
    if (input) input.value = '';
    var clearBtn = document.getElementById('search-clear-btn');
    if (clearBtn) clearBtn.classList.add('hidden');
    window.renderSearchResults('');
    if (input) input.focus();
  };

  window.renderSearchResults = function (query) {
    var resultsContainer = document.getElementById('search-results');
    if (!resultsContainer) return;
    resultsContainer.innerHTML = '';
    if (!query || typeof SEARCH_INDEX === 'undefined') return;

    var matches = SEARCH_INDEX.filter(function (item) {
      return item.title.toLowerCase().indexOf(query) !== -1 || item.path.toLowerCase().indexOf(query) !== -1;
    });
    if (!matches.length) {
      resultsContainer.innerHTML = '<div class="text-white/70 text-center py-8">No results found for &quot;' + escapeHtml(query) + '&quot;</div>';
      return;
    }

    matches.forEach(function (match) {
      var el = document.createElement('a');
      el.href = ROOT_PREFIX + match.path;
      el.className = 'bg-white/5 border border-white/5 hover:border-accent-blue/50 hover:bg-white/10 transition-colors p-4 rounded-xl flex items-center justify-between group';
      el.innerHTML = '<div class="text-white font-bold text-lg">' + escapeHtml(match.title) + '</div>' +
        '<i class="fa-solid fa-arrow-right text-white/70 group-hover:text-accent-blue-light group-hover:-rotate-45 transition-ui"></i>';
      resultsContainer.appendChild(el);
    });
  };

  document.addEventListener('input', function (e) {
    if (!e.target || e.target.id !== 'search-input') return;
    var val = e.target.value;
    var clearBtn = document.getElementById('search-clear-btn');
    if (clearBtn) clearBtn.classList.toggle('hidden', !val);
    window.renderSearchResults(val.toLowerCase());
  });

  /* --- Smart header + back-to-top -------------------------------------- */
  function initScrollChrome() {
    var header = document.getElementById('main-header');
    var backToTop = document.getElementById('backToTop');
    if (!header && !backToTop) return;
    var lastY = window.scrollY;
    window.addEventListener('scroll', function () {
      var y = window.scrollY;
      if (header) {
        if (y > lastY && y > 100) header.classList.add('-translate-y-full');
        else header.classList.remove('-translate-y-full');
      }
      if (backToTop) {
        if (y > 600) backToTop.classList.remove('hidden');
        else backToTop.classList.add('hidden');
      }
      lastY = y;
    }, { passive: true });
    if (backToTop) {
      backToTop.addEventListener('click', function () {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
  }

  /* --- Scroll reveal ---------------------------------------------------- */
  var revealObserver = null;

  window.f9xrObserveReveals = function (els) {
    if (!els || !els.length) return;
    if (!revealObserver) {
      each(els, function (el) { el.classList.add('active'); });
      return;
    }
    each(els, function (el) { revealObserver.observe(el); });
  };

  function initReveal() {
    if ('IntersectionObserver' in window) {
      revealObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('active');
            revealObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.1 });
    }
    var items = document.querySelectorAll('.reveal');
    if (!items.length) return;
    window.f9xrObserveReveals(items);
  }

  /* --- Lazy third-party embeds (performance audit) -----------------------
     hCaptcha and Cal.com are only needed once the form or booking widget is
     approached. Loading them on intent keeps the initial page light. */
  var hcaptchaLoading = false;

  function loadHCaptcha() {
    if (hcaptchaLoading || window.hcaptcha || document.querySelector('script[data-f9xr-hcaptcha]')) return;
    hcaptchaLoading = true;
    var pre = document.createElement('link');
    pre.rel = 'preconnect';
    pre.href = 'https://js.hcaptcha.com';
    pre.crossOrigin = '';
    document.head.appendChild(pre);
    var s = document.createElement('script');
    s.src = 'https://js.hcaptcha.com/1/api.js';
    s.async = true;
    s.defer = true;
    s.setAttribute('data-f9xr-hcaptcha', '');
    s.onerror = function () {
      hcaptchaLoading = false;
      if (s.parentNode) s.parentNode.removeChild(s);
    };
    document.head.appendChild(s);
  }

  function initLazyHCaptcha() {
    var widgets = document.querySelectorAll('.h-captcha');
    if (!widgets.length) return;
    var form = widgets[0].closest ? widgets[0].closest('form') : null;
    var onIntent = function (e) {
      if (form && e.target && e.target.nodeType === 1 && form.contains(e.target)) loadHCaptcha();
    };
    document.addEventListener('focusin', onIntent, true);
    document.addEventListener('pointerdown', onIntent, true);
    document.addEventListener('submit', function (e) {
      if (form && e.target === form) loadHCaptcha();
    }, true);
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) loadHCaptcha();
        });
      }, { rootMargin: '300px 0px' });
      each(widgets, function (w) { io.observe(w); });
    } else {
      loadHCaptcha();
    }
  }

  function markCaptchaFields(root) {
    var selector = 'textarea[name="h-captcha-response"], input[name="h-captcha-response"], textarea[name="g-recaptcha-response"], input[name="g-recaptcha-response"]';
    var list = [];
    if (root && root.nodeType === 1 && root.matches && root.matches(selector)) list.push(root);
    if (root && root.querySelectorAll) each(root.querySelectorAll(selector), function (el) { list.push(el); });
    each(list, function (field) {
      if (field.getAttribute('aria-hidden') !== 'true') field.setAttribute('aria-hidden', 'true');
      if (field.getAttribute('tabindex') !== '-1') field.setAttribute('tabindex', '-1');
    });
  }

  function initCaptchaFieldObserver() {
    markCaptchaFields(document);
    if (!('MutationObserver' in window)) return;
    var mo = new MutationObserver(function (mutations) {
      each(mutations, function (m) {
        each(m.addedNodes, function (node) {
          if (node.nodeType === 1) markCaptchaFields(node);
        });
      });
    });
    mo.observe(document.body || document.documentElement, { childList: true, subtree: true });
  }

  var calLoaded = false;

  function loadCal() {
    if (calLoaded || window.__f9xrCalLoaded) return;
    var el = document.getElementById('my-cal-inline-30min');
    if (!el) return;
    calLoaded = true;
    window.__f9xrCalLoaded = true;
    (function (C, A, L) {
      var p = function (a, ar) { a.q.push(ar); };
      var d = C.document;
      C.Cal = C.Cal || function () {
        var cal = C.Cal;
        var ar = arguments;
        if (!cal.loaded) {
          cal.ns = {};
          cal.q = cal.q || [];
          var script = d.createElement('script');
          script.src = A;
          script.async = true;
          d.head.appendChild(script);
          cal.loaded = true;
        }
        if (ar[0] === L) {
          var api = function () { p(api, arguments); };
          var namespace = ar[1];
          api.q = api.q || [];
          if (typeof namespace === 'string') {
            cal.ns[namespace] = cal.ns[namespace] || api;
            p(cal.ns[namespace], ar);
            p(cal, ['initNamespace', namespace]);
          } else p(cal, ar);
          return;
        }
        p(cal, ar);
      };
    })(window, 'https://app.cal.com/embed/embed.js', 'init');
    window.Cal('init', '30min', { origin: 'https://app.cal.com' });
    window.Cal.ns['30min']('inline', {
      elementOrSelector: '#my-cal-inline-30min',
      config: { layout: 'month_view', theme: 'dark' },
      calLink: 'f9xr-glzk1q/30min'
    });
    window.Cal.ns['30min']('ui', {
      hideEventTypeDetails: false,
      layout: 'month_view',
      cssVarsPerTheme: {
        dark: {
          'cal-brand': '#2563eb',
          'cal-bg': 'transparent',
          'cal-text': '#f8f9fa'
        }
      }
    });
  }

  function initLazyCal() {
    var el = document.getElementById('my-cal-inline-30min');
    if (!el) return;
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            loadCal();
            io.disconnect();
          }
        });
      }, { rootMargin: '400px 0px' });
      io.observe(el);
    } else {
      loadCal();
    }
    var host = el.closest ? (el.closest('section') || el) : el;
    host.addEventListener('pointerdown', loadCal, { passive: true });
    host.addEventListener('focusin', loadCal);
  }

  /* Pause infinite animations while offscreen or in a hidden tab. */
  function initAnimationPause() {
    var anims = document.querySelectorAll('.animate-marquee, .animate-float, .animate-bounce, .animate-pulse, .animate-spin');
    if (!anims.length) return;
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          entry.target.classList.toggle('anim-paused', !entry.isIntersecting);
        });
      }, { threshold: 0 });
      each(anims, function (el) { io.observe(el); });
    }
    var syncVisibility = function () {
      document.documentElement.classList.toggle('anim-paused', document.hidden);
    };
    document.addEventListener('visibilitychange', syncVisibility);
    syncVisibility();
  }

  /* --- "More tools" grid on tool pages --------------------------------- */
  function renderNetworkTools() {
    var grid = document.getElementById('seo-tools-grid');
    if (!grid) return;
    var current = window.location.pathname.split('/').pop() || '';
    var tools = [
      { title: 'Website Cost Calculator', desc: 'Estimate web design and development pricing in Indian market.', path: 'website-cost.html', icon: 'fa-calculator' },
      { title: 'Local SEO Score Calculator', desc: 'Audit local search rankings, reviews, and Google Maps visibility.', path: 'local-seo-score.html', icon: 'fa-chart-line' },
      { title: 'GBP Completeness Checker', desc: 'Verify Google Business Profile completeness and ranking readiness.', path: 'gbp-checker.html', icon: 'fa-store' },
      { title: 'Website Redesign Calculator', desc: 'Calculate expected ROI and conversion lift from a website redesign.', path: 'redesign-calculator.html', icon: 'fa-arrow-trend-up' },
      { title: 'Marketing Budget Calculator', desc: 'Calculate optimal marketing spend allocation across growth channels.', path: 'marketing-budget.html', icon: 'fa-wallet' },
      { title: 'Digital Presence Score', desc: 'Assess your brand visibility across organic search, social, and web.', path: 'digital-presence.html', icon: 'fa-globe' },
      { title: 'Freelancer Quote Generator', desc: 'Generate professional hourly or fixed project client quotes.', path: 'freelancer-quote.html', icon: 'fa-file-invoice-dollar' },
      { title: 'Social Hashtag Generator', desc: 'Discover high-engagement niche hashtags for social platforms.', path: 'hashtag-generator.html', icon: 'fa-hashtag' }
    ].filter(function (t) { return t.path !== current; });

    grid.innerHTML = '';
    tools.slice(0, 4).forEach(function (t) {
      var card = document.createElement('a');
      card.href = t.path;
      card.className = 'group block bg-gunmetal/40 backdrop-blur-[8px] border border-white/10 rounded-3xl p-6 transition-ui duration-300 hover:border-accent-blue/50 hover:-translate-y-1 hover:shadow-[0_10px_30px_rgba(37, 99, 235,0.2)]';
      card.innerHTML = '<div style="width:40px;height:40px;border-radius:12px;font-size:1rem;margin-bottom:.75rem;background:#2563eb;color:#fff;display:flex;align-items:center;justify-content:center" class="group-hover:scale-110 transition-transform"><i class="fa-solid ' + t.icon + '"></i></div>' +
        '<h3 style="font-size:1rem;margin-bottom:.35rem;color:#f8f9fa;font-weight:700" class="group-hover:text-accent-blue-light transition-colors">' + t.title + '</h3>' +
        '<p class="text-xs text-platinum/70 mb-3">' + t.desc + '</p>' +
        '<div style="font-size:.8rem;color:#2563eb;font-weight:700" class="flex items-center gap-2">Try Free Tool <i class="fas fa-arrow-right group-hover:translate-x-2 transition-transform"></i></div>';
      grid.appendChild(card);
    });
  }

  /* --- Click spark (opt-in via data-click-spark) ------------------------ */
  function initClickSpark() {
    if (!('customElements' in window) || customElements.get('click-spark')) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    class ClickSpark extends HTMLElement {
      constructor() {
        super();
        this.attachShadow({ mode: 'open' });
        this.root = document.documentElement;
      }

      connectedCallback() {
        this.shadowRoot.innerHTML = '<style>:host{pointer-events:none;position:fixed;top:0;left:0;width:100%;height:100%;z-index:9999}</style><canvas id="sparkCanvas"></canvas>';
        this.canvas = this.shadowRoot.getElementById('sparkCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.sparks = [];

        this.resize();
        window.addEventListener('resize', () => this.resize());
        document.addEventListener('click', (e) => this.addSparks(e));
        requestAnimationFrame(() => this.animate());
      }

      resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
      }

      addSparks(e) {
        for (let i = 0; i < 8; i++) {
          this.sparks.push({
            x: e.clientX,
            y: e.clientY,
            angle: Math.random() * Math.PI * 2,
            velocity: 2 + Math.random() * 2,
            life: 1,
            color: '#ffffff'
          });
        }
      }

      animate() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.sparks.forEach((spark, index) => {
          spark.x += Math.cos(spark.angle) * spark.velocity;
          spark.y += Math.sin(spark.angle) * spark.velocity;
          spark.life -= 0.02;
          spark.velocity *= 0.95;

          this.ctx.globalAlpha = spark.life;
          this.ctx.fillStyle = spark.color;
          this.ctx.beginPath();
          this.ctx.arc(spark.x, spark.y, 2, 0, Math.PI * 2);
          this.ctx.fill();

          if (spark.life <= 0) this.sparks.splice(index, 1);
        });
        requestAnimationFrame(() => this.animate());
      }
    }

    customElements.define('click-spark', ClickSpark);
    document.body.appendChild(document.createElement('click-spark'));
  }

  /* --- Delegated action controls ----------------------------------------
     One click listener for every shared control. Markup opts in with a
     data-* attribute instead of an inline onclick handler. */
  document.addEventListener('click', function (e) {
    var target = e.target && e.target.closest;
    if (!target) return;
    var t = target.call(e.target, '[data-faq-toggle],[data-open-llm],[data-toggle-menu],[data-search-open],[data-search-close],[data-search-clear],[data-marquee-toggle]');
    if (!t) return;
    if (t.hasAttribute('data-faq-toggle')) window.toggleFAQ(t);
    else if (t.hasAttribute('data-open-llm')) window.openLLM(t);
    else if (t.hasAttribute('data-toggle-menu')) window.toggleMobileMenu();
    else if (t.hasAttribute('data-search-open')) window.openSearchModal();
    else if (t.hasAttribute('data-search-close')) window.closeSearchModal();
    else if (t.hasAttribute('data-search-clear')) window.clearSearchInput();
    else if (t.hasAttribute('data-marquee-toggle')) window.toggleMarquee(t);
  });

  /* --- Init ------------------------------------------------------------- */
  function init() {
    initScrollChrome();
    initReveal();
    renderNetworkTools();
    initLazyHCaptcha();
    initCaptchaFieldObserver();
    initLazyCal();
    initAnimationPause();
    if (script && script.hasAttribute('data-click-spark')) initClickSpark();
  }

  // Wait for DOMContentLoaded so layout.js has injected the header/footer first.
  // ui.js is deferred, so readyState is "interactive" here and this still fires.
  if (document.readyState === 'complete') {
    init();
  } else {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  }
})();
