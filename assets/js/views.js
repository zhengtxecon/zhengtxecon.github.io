// Run before first paint. Each view uses the same page, links, headings and IDs.
(() => {
    'use strict';
    const root = document.documentElement;
    const key = 'tz-site-view';
    const base = new URL('../../', document.currentScript.src);
    const views = [
        ['classic', 'Classic', 'book-open'],
        ['glass', 'Glass', 'layers'],
        ['immersive', 'Immersive', 'box']
    ];
    const valid = value => views.some(([id]) => id === value);
    const requested = new URL(location.href).searchParams.get('view');
    let saved;
    try { saved = localStorage.getItem(key); } catch {}
    root.dataset.view = valid(requested) ? requested : valid(saved) ? saved : 'classic';
    root.toggleAttribute('data-reading', root.dataset.view !== 'glass');
    function loadClassicType() {
        if (document.getElementById('classic-type')) return;
        const font = document.createElement('link');
        font.id = 'classic-type';
        font.rel = 'stylesheet';
        font.href = 'https://fonts.googleapis.com/css2?family=Source+Serif+4:wght@600;700&display=swap';
        document.head.appendChild(font);
    }
    if (root.dataset.view === 'classic') loadClassicType();
    if (valid(requested)) {
        try { localStorage.setItem(key, requested); } catch {}
    }

    document.addEventListener('DOMContentLoaded', () => {
        const main = document.querySelector('main');
        const picker = document.createElement('details');
        picker.className = 'view-picker';
        picker.innerHTML = `<summary aria-label="Switch view">
            <iconify-icon width="16" aria-hidden="true"></iconify-icon><span></span>
            <svg width="11" height="8" viewBox="0 0 12 8" aria-hidden="true"><path d="m1 1.5 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>
        </summary><div role="group" aria-label="Website view">${views.map(([id,label,icon]) =>
            `<button type="button" data-mode="${id}"><iconify-icon icon="lucide:${icon}" width="16" aria-hidden="true"></iconify-icon>${label}</button>`
        ).join('')}</div>`;
        const trigger = picker.querySelector('summary');
        const options = picker.querySelectorAll('button');
        function mount() {
            const mobile = document.getElementById('mobile-menu-btn');
            if (!mobile) return false;
            mobile.parentElement.classList.add('nav-actions');
            mobile.before(picker);
            return true;
        }
        const placeholder = document.getElementById('header-placeholder');
        if (!mount() && placeholder) {
            const observer = new MutationObserver(() => { if (mount()) observer.disconnect(); });
            observer.observe(placeholder, { childList: true });
        }
        document.addEventListener('click', event => {
            if (!picker.contains(event.target)) picker.open = false;
        });
        picker.addEventListener('focusout', event => {
            if (event.relatedTarget && !picker.contains(event.relatedTarget)) picker.open = false;
        });
        picker.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                picker.open = false;
                trigger.focus();
            }
        });
        trigger.addEventListener('click', () => {
            const menu = document.getElementById('mobile-menu');
            if (!picker.open && menu && !menu.classList.contains('hidden')) {
                document.getElementById('mobile-menu-btn').click();
            }
        });

        let study;
        function openStudy() {
            const stage = document.createElement('div');
            stage.id = 'study';
            stage.setAttribute('role', 'region');
            stage.setAttribute('aria-label', 'Interactive study');
            const page = location.pathname.split('/').pop() || 'index.html';
            const section = page.startsWith('blog') || document.body.dataset.root === '../' ? 'blog'
                : page === 'citations.html' ? 'research' : page === 'thank-you.html' ? 'contact'
                : page.split('.')[0];
            stage.dataset.section = section;
            stage.innerHTML = '<p class="study-loading" role="status">Opening the study…</p>';
            const content = document.querySelector('body > section, body > header, body > main');
            content.before(stage);
            const controller = new AbortController();
            const signal = controller.signal;
            study = { close() { controller.abort(); stage.remove(); } };
            import(new URL('assets/js/study.js', base)).then(module => {
                if (!signal.aborted) module.showStudy({ stage, section, base, signal, content });
            }).catch(error => {
                if (signal.aborted) return;
                console.warn('Study unavailable', error);
                stage.className = 'study-unavailable';
                stage.innerHTML = '<p role="status">The 3D study could not load. You can still read this page below.</p>';
            });
        }

        function apply(mode, initial = false) {
            if (mode === 'classic' && !initial) loadClassicType();
            const [id, label, icon] = views.find(([id]) => id === mode);
            const marker = !initial && scrollY > 80 && document.elementFromPoint(innerWidth / 2, 100)
                ?.closest('article, main section, .blog-post-content p, .entry, .note');
            const top = marker && marker.getBoundingClientRect().top;
            root.dataset.view = id;
            root.toggleAttribute('data-reading', id !== 'glass');
            trigger.querySelector('span').textContent = label;
            trigger.querySelector('iconify-icon').setAttribute('icon', 'lucide:' + icon);
            trigger.setAttribute('aria-label', 'Switch view, current view ' + label);
            options.forEach(button => button.setAttribute('aria-pressed', button.dataset.mode === id));
            if (mode === 'immersive') {
                if (!study) openStudy();
            } else {
                study?.close();
                study = null;
            }
            if (mode === 'glass') window.dispatchEvent(new Event('glassvisible'));
            if (!initial) {
                if (marker && main.contains(marker)) {
                    window.scrollBy({ top: marker.getBoundingClientRect().top - top, behavior: 'instant' });
                } else if (location.hash && document.getElementById(location.hash.slice(1))) {
                    document.getElementById(location.hash.slice(1)).scrollIntoView({behavior: 'instant'});
                } else {
                    window.scrollTo({ top: 0, behavior: 'instant' });
                }
                window.dispatchEvent(new Event('resize'));
            }
        }
        apply(root.dataset.view, true);
        for (const option of options) {
            option.addEventListener('click', () => {
                const mode = option.dataset.mode;
                picker.open = false;
                trigger.focus({preventScroll: true});
                try { localStorage.setItem(key, mode); } catch {}
                const url = new URL(location.href);
                if (url.searchParams.has('view')) {
                    url.searchParams.delete('view');
                    history.replaceState(history.state, '', url);
                }
                if (mode !== root.dataset.view) apply(mode);
            });
        }
        window.addEventListener('pageshow', event => {
            if (!event.persisted || new URL(location.href).searchParams.has('view')) return;
            let mode;
            try { mode = localStorage.getItem(key); } catch {}
            if (valid(mode) && mode !== root.dataset.view) apply(mode);
        });
    });
})();
