// Display local time in the profile, including summer time.
const london = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});
const time = document.querySelector('.location time');

function setClock() {
    const now = new Date();
    time.textContent = london.format(now);
    setTimeout(setClock, 60000 - Date.now() % 60000);
}
setClock();

const index = document.querySelector('.cv-index');
const links = [...index.querySelectorAll('.index-links a')];
const sections = links.map(link => document.querySelector(link.hash));
const selector = document.createElement('select');
selector.setAttribute('aria-label', 'Jump to CV section');
for (const link of links) selector.add(new Option(link.textContent, link.hash));
selector.addEventListener('change', () => {
    location.hash = selector.value;
});
index.prepend(selector);
let active;
let pending = false;

function updateIndex() {
    pending = false;
    const top = parseFloat(getComputedStyle(sections[0]).scrollMarginTop) + 12;
    let current = 0;
    sections.forEach((section, i) => {
        if (section.getBoundingClientRect().top <= top) current = i;
    });
    if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
        current = sections.length - 1;
    }
    const link = links[current];
    if (active !== link) {
        active?.removeAttribute('aria-current');
        link.setAttribute('aria-current', 'location');
        active = link;
        selector.selectedIndex = current;
    }
    index.style.setProperty('--marker', link.offsetTop + 'px');
}

function queueUpdate() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(updateIndex);
}
window.addEventListener('scroll', queueUpdate, {passive: true});
window.addEventListener('resize', queueUpdate);
document.querySelector('.summary').addEventListener('toggle', queueUpdate);
document.fonts.ready.then(queueUpdate);
updateIndex();
