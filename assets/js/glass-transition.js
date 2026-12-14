// The same outlines draw the cracks and reveal the new page through each shard.
const tau = Math.PI * 2;
const duration = 1180;
const random = (a, b) => a + Math.random() * (b - a);
const clamp = x => Math.max(0, Math.min(1, x));
function smooth(a, b, t) {
    const x = clamp((t - a) / (b - a));
    return x * x * (3 - 2 * x);
}

function surface(w, h, scale) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(w * scale);
    canvas.height = Math.ceil(h * scale);
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    return ctx;
}

// Midpoints are shared by neighbouring pieces so there are no gaps at rest.
function split(a, b, roughness) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    if (Math.hypot(dx, dy) < 17) return [a, b];
    const along = random(.35, .65), offset = random(-roughness, roughness);
    const mid = [a[0] + dx * along - dy * offset, a[1] + dy * along + dx * offset];
    return [...split(a, mid, roughness * .83).slice(0, -1), ...split(mid, b, roughness * .83)];
}

function path(points) {
    const line = new Path2D();
    line.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) line.lineTo(...points[i]);
    return line;
}

function fracture(ice, x, y, radius, w, h) {
    const count = w < 600 ? 18 : 29;
    const radii = [0, 14, 39, 87];
    while (radii.at(-1) < radius * 1.45) radii.push(radii.at(-1) * 1.62 + 25);
    const shards = [];
    const interval = tau / count;
    const rays = Array.from({ length: count }, (_, i) => {
        const angle = (i + random(-.32, .32)) * interval;
        const points = radii.map(r => {
            const length = r * random(.79, 1.21);
            const direction = angle + random(-.12, .12) * interval;
            return [Math.cos(direction) * length, Math.sin(direction) * length];
        });
        const edges = points.slice(1).map((p, j) => split(points[j], p, .038));
        return { angle, points, edges };
    });

    function seam(points, strength) {
        const line = path(points);
        ice.save();
        ice.globalAlpha = strength;
        ice.strokeStyle = '#11335188';
        ice.lineWidth = 1.95;
        ice.stroke(line);
        ice.translate(-.6, -.5);
        ice.strokeStyle = '#ecffff';
        ice.lineWidth = 1.12;
        ice.stroke(line);
        ice.translate(.9, 1.4);
        ice.strokeStyle = '#7be7ff90';
        ice.lineWidth = .7;
        ice.stroke(line);
        ice.restore();
    }

    rays.forEach(({angle, points, edges}, i) => {
        const neighbour = rays[(i + 1) % count];
        let inner = [points[0]], start = 0;
        for (let j = 1; j < radii.length; j++) {
            const last = j === radii.length - 1;
            // A few uninterrupted, long splinters break up the concentric rings.
            if (!last && Math.random() < (j < 3 ? .21 : .47)) continue;
            const outer = split(points[j], neighbour.points[j], .062);
            const outline = [
                ...edges.slice(start, j).flat(), ...outer,
                ...neighbour.edges.slice(start, j).flat().reverse(), ...inner.slice().reverse()
            ];
            const polygon = path(outline);
            polygon.closePath();
            const shine = ice.createLinearGradient(...points[start], ...neighbour.points[j]);
            const distance = (.6 * radii[start] + .4 * radii[j]) / radius;
            start = j;
            inner = outer;
            // Omit off-screen pieces from the clip path rebuilt during the reveal.
            if (!outline.some(([px, py]) => px + x >= -17 && px + x <= w + 17
                && py + y >= -17 && py + y <= h + 17)) continue;
            const at = .32 + .28 * Math.min(distance, 1) + random(0, .1);
            const coords = outline.map(([px, py]) => Math.round(px + x) + ' ' + Math.round(py + y));
            shards.push({ polygon, at, clip: 'M' + coords.join(' ') + 'Z' });
            shine.addColorStop(0, 'rgba(217,250,255,' + random(.08, .55) + ')');
            shine.addColorStop(random(.25, .9), 'rgba(122,197,238,.035)');
            shine.addColorStop(1, 'rgba(36,94,146,' + random(.03, .26) + ')');
            ice.fillStyle = shine;
            ice.fill(polygon);
            if (!last) seam(outer, random(.38, .94));
        }
        seam(edges.flat(), random(.72, 1));
        for (const edge of edges) {
            if (Math.random() < .42) continue;
            const p = edge[Math.floor(edge.length * .55)];
            const length = random(7, 38), a = angle + random(.24, .83);
            seam(split(p, [p[0] + Math.cos(a) * length, p[1] + Math.sin(a) * length], .1), .47);
        }
    });
    return shards.sort((a, b) => a.at - b.at);
}

export function createPane([x, y]) {
    const root = document.documentElement;
    const w = innerWidth, h = innerHeight;
    const radius = Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
    const scale = Math.min(devicePixelRatio, 1.5, Math.sqrt(3200000 / (w * h)));
    const ctx = surface(w, h, scale);
    const ice = surface(w, h, scale);
    ctx.canvas.id = 'glass-pane';
    ctx.canvas.setAttribute('aria-hidden', 'true');
    ice.translate(x, y);
    const shards = fracture(ice, x, y, radius, w, h);
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, '#dcfcffbc');
    glow.addColorStop(.26, '#afd9fa55');
    glow.addColorStop(1, '#3678ab2b');
    let next = 0, clip = '';
    let raf, start, removed = false;

    function draw(now) {
        if (removed) return;
        start ??= now;
        const t = clamp((now - start) / duration);
        const light = smooth(0, .24, t) * (1 - smooth(.55, .95, t));
        if (next < shards.length && t >= shards[next].at) {
            while (next < shards.length && t >= shards[next].at) clip += shards[next++].clip;
            root.style.setProperty('--front', next === shards.length ? 'none' : `path("${clip}")`);
        }
        ctx.clearRect(0, 0, w, h);
        ctx.save();
        ctx.globalAlpha = light;
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);
        // Cracks travel out, then seal behind the second wave.
        ctx.beginPath();
        ctx.arc(x, y, radius * (1 - (1 - clamp((t - .06) / .39)) ** 2), 0, tau);
        ctx.clip();
        ctx.drawImage(ice.canvas, 0, 0, w, h);
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = '#e3fbff';
        for (const shard of shards) {
            const flash = 1 - Math.abs(shard.at - t) / .095;
            if (flash <= 0) continue;
            ctx.globalAlpha = .58 * flash * flash;
            ctx.fill(shard.polygon);
        }
        ctx.restore();
        const band = t * 1.95 - .29;
        const glint = ctx.createRadialGradient(x, y, 0, x, y, radius);
        glint.addColorStop(clamp(band - .16), '#efffff00');
        glint.addColorStop(clamp(band), '#e8ffff80');
        glint.addColorStop(clamp(band + .12), '#efffff00');
        ctx.fillStyle = glint;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
        if (t > .55) {
            const sealed = smooth(.55, .98, t);
            const fade = ctx.createRadialGradient(x, y, 0, x, y, radius);
            fade.addColorStop(clamp(sealed * 1.3 - .3), '#0000');
            fade.addColorStop(clamp(sealed * 1.3), '#000');
            ctx.globalCompositeOperation = 'destination-in';
            ctx.fillStyle = fade;
            ctx.fillRect(0, 0, w, h);
            ctx.globalCompositeOperation = 'source-over';
        }
        if (t < 1) raf = requestAnimationFrame(draw);
    }

    return {
        mount() {
            root.style.setProperty('--glass-duration', duration + 'ms');
            root.style.setProperty('--impact', `${x}px ${y}px`);
            root.style.setProperty('--front', 'inset(100%)');
            document.body.append(ctx.canvas);
        },
        play() { if (!removed) raf = requestAnimationFrame(draw); },
        remove() {
            removed = true;
            cancelAnimationFrame(raf);
            ctx.canvas.remove();
            root.style.removeProperty('--glass-duration');
            root.style.removeProperty('--impact');
            root.style.removeProperty('--front');
        }
    };
}
