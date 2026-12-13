// Run before first paint. Each view uses the same page, links, headings and IDs.
(() => {
    'use strict';
    const root = document.documentElement;
    const key = 'tz-site-view';
    const base = new URL('../../', document.currentScript.src);
    const views = [
        ['classic', 'Classic'],
        ['glass', 'Glass'],
        ['immersive', 'Immersive']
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
            <span class="view-prism" aria-hidden="true"><i></i><i></i><i></i></span>
            <span class="view-label">Switch view</span>
            <svg width="10" height="7" viewBox="0 0 12 8" aria-hidden="true"><path d="m1 1.5 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>
        </summary><div role="group" aria-label="Website view">${views.map(([id,label]) =>
            `<button type="button" data-mode="${id}">
                <span class="view-preview" aria-hidden="true"><i></i></span>
                <span>${label}</span>
            </button>`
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
        function openStudy(prepare = false) {
            const stage = document.createElement('div');
            stage.id = 'study';
            stage.toggleAttribute('data-preparing', prepare);
            stage.inert = prepare;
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
            const session = {
                stage,
                close() { controller.abort(); stage.remove(); },
                reveal() { stage.inert = false; stage.removeAttribute('data-preparing'); }
            };
            study = session;
            session.ready = import(new URL('assets/js/study.js', base)).then(module => {
                if (signal.aborted) return;
                session.portraitRect = module.showStudy({ stage, section, base, signal, content });
                // Let WebGL draw before capturing the destination of the transition.
                return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            }).catch(error => {
                if (signal.aborted) return;
                console.warn('Study unavailable', error);
                stage.className = 'study-unavailable';
                stage.innerHTML = '<p role="status">The 3D study could not load. You can still read this page below.</p>';
            });
            return session;
        }

        // During a View Transition hit testing returns the root, so locate the
        // reader's paragraph or entry before asking the browser for a snapshot.
        function readingPosition() {
            if (scrollY <= 80) return null;
            const point = document.elementFromPoint(innerWidth / 2, 100);
            if (point?.closest('#study')) return null;
            const entries = 'article:not(.blog-post), .entry, .note, .blog-post-content :is(p,h2,h3,pre,li), .cv-sections h2';
            const marker = point?.closest(entries) || Array.from(main.querySelectorAll(entries)).find(el => {
                const rect = el.getBoundingClientRect();
                return rect.bottom > 100 && rect.top < innerHeight;
            }) || point?.closest('main section');
            return marker && main.contains(marker) ? { marker, top: marker.getBoundingClientRect().top } : null;
        }

        function apply(mode, initial = false, position = initial ? null : readingPosition()) {
            if (mode === 'classic' && !initial) loadClassicType();
            const [id, label] = views.find(([id]) => id === mode);
            root.dataset.view = id;
            root.toggleAttribute('data-reading', id !== 'glass');
            trigger.setAttribute('aria-label', 'Switch view, current view ' + label);
            options.forEach(button => button.setAttribute('aria-pressed', button.dataset.mode === id));
            if (mode === 'immersive') {
                if (!study) openStudy();
                study.reveal();
            } else {
                study?.close();
                study = null;
            }
            if (mode === 'glass') window.dispatchEvent(new Event('glassvisible'));
            if (!initial) {
                // Skip page-load entrances before measuring the destination.
                if (root.dataset.reflow) {
                    for (const animation of document.getAnimations()) {
                        if (animation instanceof CSSAnimation && animation.effect?.target?.closest('main,header,section')
                            && animation.effect.getTiming().iterations === 1) animation.finish();
                    }
                }
                if (position) {
                    const {marker,top} = position;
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

        // Give matching elements the same identity before and after layout. Limit
        // snapshots to the visible part of the document, even on long CVs and posts.
        const shared = [
            '#main-nav .nav-brand', '#main-nav .nav-link', '#main-nav .nav-btn',
            '.greeting', '.affiliation', '.bio', '.actions a', '.interests', '.note', '.research-intro p',
            '.section-heading', '.paper', '.teaching-award', '.teaching-school h2', '.teaching-course',
            '.cv-actions', '.cv-side', '.cv-sections > section', '.contact-card', '.citation-stat',
            '.collection-card', '.blog-post-content > p', 'main article.reveal'
        ].join(',');
        const named = new Map();
        function nameVisible(element, name) {
            if (!element) return;
            const box = element.getBoundingClientRect();
            if (!box.width || !box.height || box.bottom < 0 || box.top > innerHeight || box.height > innerHeight * 2) return;
            named.set(element, name);
        }
        function measure() {
            nameVisible(picker, 'switcher');
            document.querySelectorAll(shared).forEach((element, i) => nameVisible(element, 'item-' + i));
            const stage = study?.stage;
            const inRoom = stage && !stage.inert && stage.getBoundingClientRect().bottom > 100;
            const title = inRoom && stage.querySelector('.study-title');
            nameVisible(title?.offsetWidth ? title : document.querySelector('h1'), 'page-title');
            if (!inRoom) {
                nameVisible(document.querySelector('#hero-section .portrait img'), 'portrait');
            } else {
                const frame = study.portraitRect?.();
                if (!frame) return;
                // Cover the photo already painted into the canvas while its moving
                // counterpart travels. Both layers follow the projected frame.
                const {rect,clip} = frame;
                const mat = document.createElement('div');
                mat.className = 'study-photo-mat';
                mat.style.cssText = `left:${rect.x}px;top:${rect.y}px;width:${rect.width}px;height:${rect.height}px;clip-path:polygon(${clip})`;
                const target = mat.cloneNode();
                target.className = 'study-photo-target';
                stage.append(mat, target);
                nameVisible(target, 'portrait');
            }
        }
        function capture() {
            measure();
            for (const [element, name] of named) {
                element.style.viewTransitionName = name;
                if (name !== 'portrait' && name !== 'switcher') element.style.viewTransitionClass = 'moving-copy';
            }
        }
        function clearCapture() {
            for (const element of named.keys()) {
                element.style.removeProperty('view-transition-name');
                element.style.removeProperty('view-transition-class');
            }
            named.clear();
            study?.stage.querySelectorAll('.study-photo-mat,.study-photo-target').forEach(el => el.remove());
        }
        const reduced = matchMedia('(prefers-reduced-motion: reduce)');
        let request = 0;
        let active;
        // Resizing invalidates the viewport used for the captured elements.
        window.addEventListener('resize', event => {
            if (event.isTrusted) active?.skipTransition();
        });
        async function switchView(mode) {
            const token = ++request;
            active?.skipTransition();
            active = null;
            clearCapture();
            delete root.dataset.reflow;
            picker.removeAttribute('aria-busy');
            if (study?.stage.inert) {
                study.close();
                study = null;
            }
            if (mode === root.dataset.view) return;
            if (reduced.matches || !document.startViewTransition) {
                apply(mode);
                return;
            }
            if (mode === 'immersive') {
                picker.setAttribute('aria-busy', 'true');
                const room = openStudy(true);
                // Don't block reading or navigation on a slow module download.
                await Promise.race([room.ready, new Promise(resolve => setTimeout(resolve, 1600))]);
                if (token !== request) return;
                picker.removeAttribute('aria-busy');
            }
            const position = readingPosition();
            root.dataset.reflow = mode === 'immersive' ? 'enter' : study ? 'leave' : 'layout';
            capture();
            active = document.startViewTransition(() => {
                if (token !== request) return;
                clearCapture();
                apply(mode, false, position);
                capture();
            });
            try {
                await active.finished;
            } catch (error) {
                if (!['TimeoutError', 'AbortError'].includes(error.name)) throw error;
                if (token === request && root.dataset.view !== mode) apply(mode, false, position);
            } finally {
                if (token === request) {
                    clearCapture();
                    delete root.dataset.reflow;
                    active = null;
                }
            }
        }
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
                switchView(mode);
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
