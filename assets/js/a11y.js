/* F9XR progressive accessibility layer.
   Adds the state the markup cannot express on its own: disclosure buttons,
   closed overlays kept out of the tab order, Escape handling and the marquee
   pause control. Loads on every page; no-ops where the pieces are absent. */
(function () {
    'use strict';

    function each(list, fn) {
        Array.prototype.forEach.call(list, fn);
    }

    /* --- Disclosure widgets (FAQ, process) --- */
    function syncDisclosures() {
        each(document.querySelectorAll('.faq-item'), function (item, i) {
            var btn = item.querySelector('button');
            var panel = item.querySelector('.faq-content, .faq-answer');
            if (!btn || !panel) return;
            if (!panel.id) panel.id = 'faq-panel-' + i;
            btn.setAttribute('aria-controls', panel.id);
            // Two open-state conventions exist: .faq-item.open (panel animated by
            // ui.js) and .active on the button (tool-page FAQ styling).
            var isOpen = item.classList.contains('open') || btn.classList.contains('active');
            btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        });

        each(document.querySelectorAll('.process-item'), function (item, i) {
            var btn = item.querySelector('button');
            var panel = item.querySelector('.process-content');
            if (!btn) return;
            if (panel) {
                if (!panel.id) panel.id = 'process-panel-' + i;
                btn.setAttribute('aria-controls', panel.id);
            }
            btn.setAttribute('aria-expanded', item.classList.contains('active') ? 'true' : 'false');
        });
    }

    /* Pages carry their own toggle helpers; re-sync after they run. */
    document.addEventListener('click', function (e) {
        var target = e.target;
        if (!target || !target.closest) return;
        if (!target.closest('.faq-item > button, .process-item > button')) return;
        window.requestAnimationFrame(syncDisclosures);
    }, true);

    /* --- Closed overlays must not be reachable --- */
    function syncOverlays() {
        var menu = document.getElementById('mobile-menu');
        if (menu && !menu.classList.contains('opacity-100')) {
            menu.setAttribute('aria-hidden', 'true');
            menu.setAttribute('inert', '');
        }
    }

    document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        var menu = document.getElementById('mobile-menu');
        if (menu && menu.classList.contains('opacity-100') && typeof window.toggleMobileMenu === 'function') {
            window.toggleMobileMenu();
            return;
        }
        var search = document.getElementById('search-modal');
        if (search && !search.classList.contains('invisible') && typeof window.closeSearchModal === 'function') {
            window.closeSearchModal();
        }
    });

    /* --- Marquee pause control fallback --- */
    if (typeof window.toggleMarquee !== 'function') {
        window.toggleMarquee = function (btn) {
            var band = btn && btn.closest('[data-marquee-band]');
            if (!band) return;
            var paused = band.classList.toggle('marquee-paused');
            btn.setAttribute('aria-pressed', paused ? 'true' : 'false');
            btn.setAttribute('aria-label', paused ? 'Resume scrolling brand text' : 'Pause scrolling brand text');
            var icon = btn.querySelector('i');
            if (icon) icon.className = paused ? 'fa-solid fa-play text-[10px]' : 'fa-solid fa-pause text-[10px]';
        };
    }

    function boot() {
        syncDisclosures();
        syncOverlays();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
