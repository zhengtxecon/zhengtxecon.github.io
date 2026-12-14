import { film } from './london.js';
import { sculpture } from './crystal-hand.js';
import { Vector3, WebGLRenderer } from 'https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.min.js';

const pages=['index','research','teaching','cv','blog','contact'];
const titles=['Home','Research','Teaching','CV','News','Contact'];
const actions=['About me','Paper details','Course details','View CV','Read update','Contact details'];
const loci=['','The neighbourhood','The portico','Academic journey','South Bank','Bloomsbury'];
const num=i=>String(i+1).padStart(2,'0');
const text=el=>el?.textContent.replace(/\s+/g,' ').trim()||'';
const arrow='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>';
const vector=(x,y,z)=>new Vector3(x,y,z);

// Read the same semantic articles used by the two reading modes. Only copy
// text and links, never run another page's scripts or duplicate interactive IDs.
function entries(doc,id) {
    const list=selector=>Array.from(doc.querySelectorAll(selector));
    const one=selector=>doc.querySelector(selector);
    if(id===0) {
        const heading=one('#hero-section h1');
        return [{title:heading?.firstChild.textContent.trim(),zh:text(heading?.querySelector('span')),
            meta:text(one('.intro .affiliation')),body:[text(one('.intro .bio'))],img:one('.portrait img')?.getAttribute('src')}];
    }
    if(id===1)return list('article.paper').map(p=>({
        id:p.id,title:text(p.querySelector('h3')),meta:text(p.querySelector('.paper-meta')) || 'Work in Progress',
        body:[text(p.querySelector('.byline')),...Array.from(p.querySelectorAll('.paper-panel p,.venues,.journal'),text)],
        link:p.querySelector('a.paper-link')?.getAttribute('href'),label:text(p.querySelector('a.paper-link'))
    }));
    if(id===2)return list('article.teaching-course').map(p=>({
        id:p.id,title:text(p.querySelector('h3')),meta:text(p.closest('section')?.querySelector('h2')),
        body:Array.from(p.querySelectorAll('.course-year'),year=>[text(year.querySelector('dt')),text(year.querySelector('dd')),text(year.querySelector('p'))].join(' · '))
    }));
    if(id===3)return list('.entry[id^="degree-"]').reverse().map(p=>({
        id:p.id,title:text(p.querySelector('h3')),meta:text(p.querySelector('.period')),
        body:Array.from(p.querySelectorAll('p'),text),link:one('a.download')?.getAttribute('href'),label:'Download CV (PDF)'
    }));
    if(id===4)return list('main article').filter(a=>a.querySelector('h3')).map(p=>({
        id:p.id,title:text(p.querySelector('h3')),meta:text(p.querySelector('time')),
        body:[text(p.querySelector('h3 + p'))],link:p.querySelector('a[href]')?.getAttribute('href'),label:'Read post'
    }));
    const emails=list('address a[href^="mailto:"]').map(text);
    return [{title:emails[0],meta:'UCL Economics',body:[emails[1],one('address:not(:has(a))')?.innerHTML.split(/<br\s*\/?>/i).map(s=>s.trim()).join('\n')],
        link:'mailto:'+emails[0],label:'Send email'}];
}

export function showStudy({stage, section, base, signal}) {
    const initial=Math.max(0,pages.indexOf(section));
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const url=i=>new URL(pages[i]+'.html',base);
    const cached=new Map();
    function load(i) {
        if(!cached.has(i)){
            const source=i===initial ? Promise.resolve(document) :
                fetch(url(i),{signal}).then(async r=>{
                    if(!r.ok)throw new Error(r.statusText);
                    return new DOMParser().parseFromString(await r.text(),'text/html');
                });
            cached.set(i,source.then(doc=>entries(doc,i)).catch(()=>[]));
        }
        return cached.get(i);
    }
    stage.innerHTML=`
        <div class="city-shade"></div>
        <div class="city-location"><svg width="34" height="34" viewBox="0 0 36 36" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="18" cy="18" r="14.7" opacity=".6"/><path d="m24 9-4 11-8 7 4-11Z"/><path d="m24 9-4 11-4-4Z" fill="currentColor"/><path d="M18 1v5m0 24v5M1 18h5m24 0h5"/></svg> London <span></span></div>
        <div class="city-copy">
            <div class="city-label"></div>
            <h2></h2>
            <div class="city-entry" aria-live="polite"></div>
            <div class="city-pager"><button aria-label="Previous item">${arrow}</button><span></span><button aria-label="Next item">${arrow}</button></div>
            <button class="city-action"><i>${arrow}</i><span></span></button>
        </div>
        <div class="city-pins"></div>
        <nav class="city-dots" aria-label="Chapters">${titles.map((name,i)=>`<button data-jump="${i}" aria-label="${name}"><span>${name}</span></button>`).join('')}</nav>
        <div class="city-bottom">
            <button class="city-count" aria-label="Next chapter"><strong></strong><i></i>06</button>
            <button class="city-scroll">${arrow}<span>Scroll to explore</span></button>
            <button class="city-index">Index <i></i></button>
        </div>
        <dialog class="city-dialog"><button class="city-close" aria-label="Close">×</button><div></div></dialog>`;
    const $=s=>stage.querySelector(s), on=(node,name,fn,options={})=>node.addEventListener(name,fn,{...options,signal});
    const renderer=new WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
    const canvas=renderer.domElement;
    canvas.setAttribute('aria-hidden','true');
    canvas.className='city-canvas';
    stage.prepend(canvas);
    let world,hand;
    function resize() {
        const w=stage.clientWidth||innerWidth,h=stage.clientHeight||innerHeight;
        renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.sqrt(4400000/(w*h))));
        renderer.setSize(w,h,false);
        world?.resize();
        hand?.resize();
    }
    resize();
    const copy=$('.city-copy'), pager=$('.city-pager'), action=$('.city-action'), pins=$('.city-pins');
    const dialog=$('dialog'), panel=$('dialog > div');
    const dots=[...stage.querySelectorAll('.city-dots button')];
    let chapter=initial, index=0, items=[], raf, time=0, prev=0;
    let from=initial, position=initial, start=0, duration=0, intro=initial===0?1:0;
    let zoom, strength=0, cut=false;
    const pointer={x:0,y:0},mouse={x:0,y:0};
    const ease=x=>x*x*(3-2*x);
    function go(i,first=false,contact=false) {
        if (dialog.open) dialog.close();
        i=(i+pages.length)%pages.length;
        if(i===chapter&&!first)return;
        if(chapter===0&&!first&&!contact&&!reduced.matches&&stage.classList.contains('hand-ready')){
            hand.activate(i);
            return;
        }
        from=position;chapter=i;
        start=performance.now();
        cut=from===0||i===0||Math.abs(from-i)>1.25;
        if(i===0) {
            hand??=sculpture(renderer,stage,signal,wake,reduced,go);
            hand.reset();
            copy.append($('.city-dots'));
        }else{
            world??=film(stage,renderer);
            pins.after($('.city-dots'));
            stage.classList.remove('over-hand');
        }
        duration=first||reduced.matches?0:cut?840:1650;
        zoom=null;strength=0;
        items=[];index=0;
        stage.dataset.chapter=pages[i];
        copy.classList.toggle('city-home',i===0);
        $('.city-location span').textContent=loci[i];
        $('.city-count strong').textContent=num(i);
        $('.city-scroll span').textContent=i===5?'Back to start':'Scroll to explore';
        $('.city-scroll').setAttribute('aria-label',i===5?'Back to start':'Scroll to explore');
        $('.city-scroll').classList.toggle('return',i===5);
        dots.forEach((d,j)=>d.setAttribute('aria-current',String(i===j)));
        pins.replaceChildren();
        update();
        load(i).then(data=>{
            if(signal.aborted||i!==chapter)return;
            items=data;
            update();
            if(i===1||i===3) {
                const points=i===1?world.hubs:world.schools;
                points.forEach((pos,j)=>{
                    if(!items[j])return;
                    const btn=document.createElement('button');
                    btn.type='button';btn.textContent=i===1?num(j):['UNNC','LSE','UCL'][j];
                    btn.setAttribute('aria-label',items[j].title);
                    btn.setAttribute('aria-pressed',String(j===0));
                    btn.point=pos;
                    btn.onclick=()=>select(j);
                    pins.append(btn);
                });
            }
            wake();
        });
        if(!first&&!reduced.matches)copy.animate([{opacity:0,transform:'translateY(18px)'},{opacity:1,transform:'none'}],
            {duration:720,delay:Math.min(440,duration*.29),easing:'cubic-bezier(.22,.7,.24,1)',fill:'backwards'});
        wake();
    }
    function update() {
        const item=items[index],home=chapter===0;
        $('.city-label').textContent=home?(item?.meta||'UCL Economics'):item?.meta||loci[chapter];
        const title=$('.city-copy h2');
        title.textContent=home?item?.title||'Tianxiang Zheng':titles[chapter];
        const entry=$('.city-entry');
        entry.replaceChildren();
        if(home) {
            const zh=document.createElement('span');zh.lang='zh-Hans';zh.textContent=item?.zh||'郑天翔';
            title.append(zh);
        }else if(item){
            entry.textContent=item.title;
            if(chapter===3){
                const uni=document.createElement('small');uni.textContent=item.body[0];entry.append(uni);
            }
        }
        pager.hidden=items.length<2;
        pager.querySelector('span').textContent=num(index)+' / '+String(items.length).padStart(2,'0');
        action.lastElementChild.textContent=actions[chapter];
        [...pins.children].forEach((pin,j)=>pin.setAttribute('aria-pressed',String(j===(chapter===3?Math.min(2,index):index))));
    }
    function select(n) {
        if(!items.length)return;
        index=(n+items.length)%items.length;
        update();
        if(!reduced.matches)$('.city-entry').animate([{opacity:.1,transform:'translateX(10px)'},{opacity:1,transform:'none'}],{duration:440});
        wake();
    }
    function add(tag,content) {
        const el=document.createElement(tag);
        el.textContent=content;panel.append(el);return el;
    }
    function openIndex(){
        panel.replaceChildren();add('small','Index');
        titles.forEach((name,i)=>{
            const btn=add('button',name);
            btn.dataset.num=num(i);btn.onclick=()=>go(i);
            btn.setAttribute('aria-current',String(i===chapter));
        });
        dialog.showModal();
    }
    async function read(){
        const i=chapter;
        const item=(await load(i))[index];
        if(i!==chapter||signal.aborted)return;
        panel.replaceChildren();
        add('small',titles[i]);
        if(item?.img) {
            const img=add('img','');img.src=new URL(item.img,base);img.alt=item.title;
        }
        add('h3',item?.title||titles[i]);
        if(item?.meta)add('strong',item.meta);
        for(const paragraph of item?.body||[])if(paragraph)add('p',paragraph);
        if(item?.link) {
            const link=add('a',item.label+' ↗');link.href=new URL(item.link,base);
            if(i===3)link.download='';
            if(link.origin!==location.origin&&!link.href.startsWith('mailto:')){link.target='_blank';link.rel='noopener';}
        }
        const full=url(i);full.searchParams.set('read','1');
        if(item?.id)full.hash=item.id;
        add('a',i===0?'Full profile →':'Full '+titles[i]+' page →').href=full;
        dialog.showModal();dialog.scrollTop=0;
        if(i===1||i===3) {
            const point=i===1?world.hubs[index]:world.schools[Math.min(2,index)];
            if(point)zoom={point,delta:i===1?vector(-9,11,15):vector(-4,2,19),strength:0};
        }
        wake();
    }
    on(dialog,'close',wake);
    on($('.city-close'),'click',()=>dialog.close());
    on(dialog,'click',event=>{if(event.target===dialog)dialog.close();});
    on($('.city-index'),'click',openIndex);
    on(action,'click',read);
    on(pager.firstElementChild,'click',()=>select(index-1));
    on(pager.lastElementChild,'click',()=>select(index+1));
    dots.forEach((el,i)=>on(el,'click',()=>go(i)));
    on($('.city-count'),'click',()=>go(chapter+1));
    on($('.city-scroll'),'click',()=>go(chapter+1));
    let lastWheel=0,lastJump=0,sum=0,touch;
    on(stage,'wheel',e=>{
        if(dialog.open||e.ctrlKey||Math.abs(e.deltaY)<Math.abs(e.deltaX))return;
        e.preventDefault();
        const now=performance.now();
        if(now-lastWheel>170)sum=0;
        lastWheel=now;
        sum+=e.deltaY*(e.deltaMode?24:1);
        if(Math.abs(sum)>32 && (!lastJump||now-lastJump>1050)){
            lastJump=now;
            const step=Math.sign(sum);sum=0;
            if(chapter+step>=0)go(chapter+step);
        }
    },{passive:false});
    on(stage,'touchstart',e=>{touch=e.touches.length===1?e.touches[0]:null;},{passive:true});
    // A sweep that starts on the star or a finger plays the instrument.
    // Keep ordinary swipes on the rest of the page for chapter navigation.
    on(stage,'touchmove',()=>{if(stage.classList.contains('tuning'))touch=null;},{passive:true});
    on(stage,'touchend',e=>{
        if(!touch||dialog.open)return;
        const dy=touch.clientY-e.changedTouches[0].clientY;
        const dx=touch.clientX-e.changedTouches[0].clientX;
        if(Math.abs(dy)>48&&Math.abs(dy)>Math.abs(dx)){
            if(chapter+Math.sign(dy)>=0)go(chapter+Math.sign(dy));
        }else if(Math.abs(dx)>48 && items.length>1)select(index+Math.sign(dx));
        touch=null;
    });
    on(window,'keydown',e=>{
        if(stage.inert||dialog.open||e.altKey||e.metaKey||e.ctrlKey||e.target.closest('.view-picker'))return;
        if(['ArrowDown','PageDown'].includes(e.key))go(chapter+1);
        else if(['ArrowUp','PageUp'].includes(e.key))go(Math.max(0,chapter-1));
        else if(e.key==='Home')go(0);
        else if(e.key==='End')go(5);
        else if(e.key==='ArrowRight')select(index+1);
        else if(e.key==='ArrowLeft')select(index-1);
        else return;
        e.preventDefault();
    });
    on(stage,'pointermove',e=>{
        if(e.pointerType!=='mouse'||reduced.matches)return;
        pointer.x=e.clientX/innerWidth-.5;pointer.y=.5-e.clientY/innerHeight;
    });
    function wake(){
        if(!raf&&!signal.aborted&&!document.hidden)raf=requestAnimationFrame(frame);
    }
    function frame(now){
        raf=0;
        const dt=Math.min(.08,(now-prev)*.001)||.016;
        prev=now;time+=dt;
        const u=duration?Math.min(1,Math.max(0,(now-start)/duration)):1;
        position=cut?(u<.5?from:chapter):from+(chapter-from)*ease(u);
        if(cut||u<1) $('.city-canvas').style.opacity=cut?Math.cos(u*Math.PI)**2:1;
        if(u===1)cut=false;
        intro=reduced.matches?0:intro*Math.exp(-dt*1.48);
        mouse.x+=(pointer.x-mouse.x)*(1-Math.exp(-dt*3.5));
        mouse.y+=(pointer.y-mouse.y)*(1-Math.exp(-dt*3.5));
        strength+=((zoom&&dialog.open?1:0)-strength)*(reduced.matches?1:1-Math.exp(-dt*4.6));
        if(zoom)zoom.strength=strength;
        if(!dialog.open&&strength<.001)zoom=null;
        if(position===0) {
            const destination=hand.render(time,dt,mouse,intro);
            if(destination&&chapter===0)go(destination,false,true);
        }
        else world.render(time,position,mouse,zoom,intro);
        pins.hidden=u<.85||dialog.open;
        if(!pins.hidden)for(const pin of pins.children) {
            const [x,y]=world.project(pin.point);
            pin.style.transform='translate3d('+x.toFixed(1)+'px,'+y.toFixed(1)+'px,0) translate(-50%,-100%)';
        }
        if(!reduced.matches)wake();
    }
    on(window,'resize',()=>{resize();wake();});
    on(document,'visibilitychange',wake);
    on(reduced,'change',wake);
    on(signal,'abort',()=>{
        cancelAnimationFrame(raf);
        world?.dispose();hand?.dispose();
        renderer.dispose();renderer.forceContextLoss();
    });
    stage.classList.add('is-tour');
    go(initial,true);
}
