// Leave the full paper text in the document when JavaScript is unavailable.
for (const actions of document.querySelectorAll('.paper-actions')) {
    for (const button of actions.querySelectorAll('button')) {
        const panel = document.getElementById(button.getAttribute('aria-controls'));
        panel.inert = true;
        button.addEventListener('click', () => {
            panel.inert = !panel.inert;
            button.setAttribute('aria-expanded', String(!panel.inert));
        });
    }
    actions.hidden = false;
}

// An illustrative surface, independent of the papers' empirical estimates.
function drawLandscape(svg) {
    const guides = svg.querySelector('.guides');
    const mesh = svg.querySelector('.mesh');
    const section = svg.querySelector('.section-line');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    function add(parent, tag, attrs) {
        const node = document.createElementNS(svg.namespaceURI, tag);
        for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
        parent.append(node);
        return node;
    }
    function height(x, y) {
        const hill = (a, b, w, d) => Math.exp(-(((x - a) / w) ** 2 + ((y - b) / d) ** 2));
        return 171 * hill(-.23, -.14, .315, .43) + 125 * hill(.48, .02, .29, .48)
            + 55 * hill(-.65, .33, .26, .33) + 30 * hill(.07, .54, .43, .3);
    }
    function point(x, y, z = height(x, y)) {
        return [(360 + 252*x - 78*y).toFixed(2), (218 + 36*x + 46*y - z).toFixed(2)];
    }

    // Draw each strip over the previous one to hide the far side of the peaks.
    const sample = (n, fn) => Array.from({length: n + 1}, (_, i) => fn(2*i/n - 1));
    const line = points => 'M' + points.join('L');
    const path = (parent, d) => add(parent, 'path', {d});
    for (const t of [-1, -.5, 0, .5, 1]) {
        path(guides, line([point(t, -1.24, 0), point(t, 1.25, 0)]));
        path(guides, line([point(-1.11, t, 0), point(1.1, t, 0)]));
    }
    for (const [x, y, label] of [[180,22,'f(x, y)'], [575,301,'x'], [9,214,'y']]) {
        add(guides, 'text', {x, y}).textContent = label;
    }
    path(guides, line([point(-1,-1,106), point(-1,-1,0)]));
    const rows = sample(38, y => sample(60, x => point(x,y)));
    rows.forEach((row, i) => {
        if (!i) return;
        const prev = rows[i-1];
        const band = line(row) + 'L' + [...prev].reverse().join('L') + 'Z';
        add(mesh, 'path', {d: band, fill: 'url(#ridge)', stroke: 'none'});
        path(mesh, line(row) + row.map((p,j) => line([p,prev[j]])).join(''));
    });

    // Trace a moving cross-section, with its highest point projected onto the base.
    const stem = path(section, '');
    const curve = path(section, '');
    const marker = add(section, 'circle', {r: 4});
    const initial = -.23;
    let position = initial;
    let frame;
    let target = initial;
    function trace(x) {
        let peakY = -1;
        let maxZ = -Infinity;
        const slice = sample(80, y => {
            const z = height(x, y);
            if (z > maxZ) {
                peakY = y;
                maxZ = z;
            }
            return point(x, y, z);
        });
        const peak = point(x, peakY, maxZ);
        curve.setAttribute('d', line(slice));
        stem.setAttribute('d', line([peak, point(x, peakY, 0), point(x,1,0)]));
        marker.setAttribute('cx', peak[0]);
        marker.setAttribute('cy', peak[1]);
    }
    trace(position);
    function step() {
        position += (target - position) * .18;
        trace(position);
        frame = Math.abs(target - position) > .001 ? requestAnimationFrame(step) : null;
    }
    function moveTo(x) {
        target = x;
        if (!frame) frame = requestAnimationFrame(step);
    }
    svg.addEventListener('pointermove', event => {
        if (event.pointerType === 'touch' || reduced.matches) return;
        const {left, width} = svg.getBoundingClientRect();
        const x = ((event.clientX - left) / width * 720 - 360) / 252;
        moveTo(Math.max(-.97, Math.min(.97, x)));
    });
    svg.addEventListener('pointerleave', () => {
        if (!reduced.matches) moveTo(initial);
    });
}

drawLandscape(document.querySelector('.landscape'));
