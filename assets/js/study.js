import * as T from 'https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.min.js';
import { artwork } from './study-art.js';

// Distances are in scene units, with the desktop at y = 0 and the window to the north.
const places = {
    teaching: ['Teaching', [-5.35, 3.46, -3.3], [-4.93, 4.35, .82]],
    index: ['Profile', [3.6, 1.05, -.75], [3.32, 1.76, 2.1]],
    research: ['Research', [-.1, .06, 1.12], [0, 3.15, 3.55]],
    cv: ['CV', [4.84, 3.2, -2.95], [4.4, 3.22, 1.65]],
    blog: ['News', [-2.62, .57, .34], [-2.45, 2.07, 3.3]],
    contact: ['Contact', [2.32, .04, 1.46], [2.15, 2.36, 3.57]]
};

function buildRoom(scene, base, refresh) {
    const art = artwork(T);
    const { random } = art;
    const fixed = new T.Group();
    scene.add(fixed);
    const cube = new T.BoxGeometry();
    const plane = new T.PlaneGeometry();
    const materials = new Map();
    function material(value) {
        if (value.isMaterial) return value;
        if (!materials.has(value)) materials.set(value,new T.MeshStandardMaterial({ color: value, roughness: .8 }));
        return materials.get(value);
    }
    function wood(color) {
        return new T.MeshStandardMaterial({color, map:art.wood, roughness:.63});
    }
    function group(x,y,z, parent=fixed) {
        const g=new T.Group();
        g.position.set(x,y,z);
        parent.add(g);
        return g;
    }
    function mesh(parent,geometry,mat,x,y,z) {
        const object=new T.Mesh(geometry,material(mat));
        object.position.set(x,y,z);
        object.receiveShadow=true;
        object.castShadow=true;
        parent.add(object);
        return object;
    }
    function box(p,x,y,z,w,h,d,m) {
        const obj=mesh(p,cube,m,x,y,z);
        obj.scale.set(w,h,d);
        return obj;
    }
    function cyl(p,x,y,z,r,h,m,top=r) {
        return mesh(p,new T.CylinderGeometry(top,r,h,32),m,x,y,z);
    }
    function face(p,x,y,z,w,h,map,unlit=false) {
        const m=unlit ? new T.MeshBasicMaterial({map}) : new T.MeshStandardMaterial({map,roughness:.92});
        const obj=mesh(p,plane,m,x,y,z);
        obj.scale.set(w,h,1);
        obj.castShadow=false;
        return obj;
    }
    function shadow(x,z,w,d,opacity=.83) {
        const m=new T.MeshBasicMaterial({map:art.pool,color:0x1c0e08,transparent:true,opacity,depthWrite:false});
        const obj=mesh(fixed,plane,m,x,.008,z);
        obj.rotation.x=-Math.PI/2;
        obj.scale.set(w,d,1);
        obj.castShadow=false;
    }
    const walnut=wood(0x976a4e), oak=wood(0xe6be88), mahogany=wood(0x774439);
    const desk=wood(0xd39771);
    const gold=new T.MeshStandardMaterial({color:0xc2944f,roughness:.28,metalness:.55});
    const brass=new T.MeshStandardMaterial({color:0xf2cb81,roughness:.31,metalness:.43});
    const ebony=new T.MeshStandardMaterial({color:0x182126,roughness:.33,metalness:.22});
    const green=0x163e36, ink=0x102321;
    function frame(p,x,y,z,w,h,r,mat) {
        for(const sign of [-1,1]){
            box(p,x,y+sign*h/2,z,w+r,r,r,mat);
            box(p,x+sign*w/2,y,z,r,h,r,mat);
        }
    }
    const studio=group(0,0,0);
    // Wall, carved wainscot, picture rail and deep window reveal.
    box(studio,0,2.65,-4.12,34,13,.26,0x193d3e);
    for(let i=-11;i<=11;i++) {
        const x=i*1.5;
        box(studio,x,.1,-3.92,1.49,2.6,.12,walnut);
        frame(studio,x,.1,-3.8,1.22,2.21,.055,oak);
        box(studio,x+.75,3.3,-3.92,.075,8,.08,0x36574c);
    }
    for(const y of [1.43,6.1,6.34]){
        box(studio,0,y,-3.76,35,.15,.26,walnut);
        box(studio,0,y+.1,-3.71,35,.045,.3,gold);
    }
    const win=group(-.52,3.42,-3.87);
    face(win,0,.18,0,5.07,5.48,art.sky,true);
    frame(win,0,.15,.07,5.14,5.55,.23,oak);
    frame(win,0,.15,.19,4.95,5.31,.055,brass);
    for(const x of [-.84,.84]) box(win,x,.17,.12,.085,5.37,.19,walnut);
    for(const y of [-1.28,.38,1.93]) box(win,0,y,.15,5,.075,.16,walnut);
    box(win,0,-2.59,.25,5.67,.22,.71,oak);
    for(let i=0;i<11;i++) {
        const blind=box(win,0,2.85-i*.155,.31,5.19,.043,.19,walnut);
        blind.rotation.x=.52;
    }
    for(const x of [-2,2]) cyl(win,x,1.94,.36,.012,2.12,brass);
    // Blackboard with a brass rail, chalk sticks and a wooden eraser.
    const blackboard=group(-5.35,3.53,-3.63);
    box(blackboard,0,0,0,4.15,2.74,.2,ink);
    const chalk=face(blackboard,0,0,.11,4.04,2.55,art.board);
    frame(blackboard,0,0,.15,4.13,2.66,.14,oak);
    frame(blackboard,0,0,.235,4.26,2.79,.032,gold);
    box(blackboard,0,-1.38,.23,4.36,.085,.35,oak);
    box(blackboard,1.32,-1.26,.25,.5,.12,.18,mahogany);
    for(let i=0;i<3;i++) box(blackboard,-1.15+.32*i,-1.3,.35,.24,.04,.045,0xfff7d3);

    // Bindings share geometry after batching. One volume can slide out independently.
    const cases=group(5.35,0,-3.52);
    const bindings=[0x76382e,0x373934,0x324560,0x2d5348,0x835134,0x522932,0x594637,0x182a35];
    box(cases,0,3,-.26,6.15,7,.32,0x28170e);
    let volume, cover, leaf;
    for(let j=0;j<5;j++){
        const y=.3+1.22*j;
        box(cases,0,y,.04,6.35,.13,.94,oak);
        box(cases,0,y,.535,6.35,.03,.04,gold);
        for(let side=0;side<2;side++){
            for(let x=-2.89+3.02*side; x<-.35+3.02*side;){
                const special=side===0 && j===2 && !volume && x> -1;
                const h=special ? 1.02 : .66+random()*.44, w=special ? .32 : .14+random()*.17;
                const b=group(x+w/2,.078+y+h/2,.16+random()*.085,cases);
                const m=special?0x933f31:bindings[Math.floor(random()*bindings.length)];
                if(special) {
                    volume=b;
                    box(b,0,0,.3,w,h,.045,m);
                    box(b,-.14,0,0,.04,h,.62,m);
                    box(b,0,0,0,.24,h-.04,.58,0xf1deb9);
                    face(b,0,0,.324,w*.96,h*.93,art.spine);
                    face(b,.122,0,0,.575,h-.05,art.bookRight).rotation.y=Math.PI/2;
                    cover=group(.145,0,.3,b);
                    box(cover,0,0,-.3,.04,h,.62,m);
                    face(cover,-.022,0,-.3,.575,h-.05,art.bookLeft).rotation.y=-Math.PI/2;
                    leaf=group(.128,0,.29,b);
                    box(leaf,0,0,-.29,.003,.97,.58,0xffefcc);
                } else {
                    box(b,0,0,0,w,h,.6,m);
                    for(const k of [-.39,.28,.385]) box(b,0,h*k,.305,w*.94,.017,.018,gold);
                    box(b,0,h*.1,.309,w*.59,.06,.015,brass);
                }
                x+=w+.015;
            }
        }
    }
    for(const x of [-3.1,0,3.1]){
        box(cases,x,3,.14,.21,7,1.1,walnut);
        box(cases,x,3,.7,.09,7,.08,oak);
    }
    for(let i=0;i<3;i++) box(cases,0,6.25+.14*i,.14,6.65,.12,1.25+i*.16,oak);
    // Writing desk, edge mouldings and leather inlay.
    box(fixed,0,-.21,.21,15,.36,5.96,walnut);
    for(let j=0;j<7;j++) box(fixed,0,-.052,-2.34+.847*j,15,.104,.845,desk);
    box(fixed,0,-.135,3.2,15,.065,.07,gold);
    box(fixed,0,-.4,3.15,15,.14,.16,mahogany);
    box(fixed,-.32,.013,.8,4.19,.026,3.38,0x213f36);
    const seam=group(-.32,.031,.8);
    seam.rotation.x=-Math.PI/2;
    frame(seam,0,0,0,4.03,3.2,.012,gold);

    // A green glass banker's lamp with turned brass fittings.
    const lamp=group(-4.57,0,-.32);
    lamp.scale.y=.92;
    shadow(-4.57,-.32,2.2,1.68);
    cyl(lamp,0,.07,0,.61,.14,walnut,.58);
    cyl(lamp,0,.18,0,.55,.09,gold,.38);
    cyl(lamp,0,.28,0,.31,.15,brass,.12);
    cyl(lamp,0,1.28,0,.066,1.98,gold);
    for(const y of [.45,1.76,1.85,2.21]) cyl(lamp,0,y,0,.105,.09,brass);
    cyl(lamp,0,2.23,0,.045,1.75,gold).rotation.z=Math.PI/2;
    for(const x of [-.84,.84]) cyl(lamp,x,2.35,0,.055,.29,gold);
    const shade=new T.MeshStandardMaterial({color:0x0c694a,emissive:0x06472b,roughness:.19,side:T.DoubleSide});
    const hood=mesh(lamp,new T.CylinderGeometry(.47,.47,1.65,40,1,false,-Math.PI*.08,Math.PI*1.16),shade,0,2.4,0);
    hood.rotation.z=Math.PI/2;
    cyl(lamp,.32,1.86,.11,.012,.77,brass);
    cyl(lamp,.32,1.46,.11,.048,.09,gold);
    const bulb=new T.MeshBasicMaterial({color:0xffedab});
    box(lamp,0,2.27,0,1.47,.065,.74,bulb);
    const glow=new T.Sprite(new T.SpriteMaterial({map:art.pool,color:0xffaf49,transparent:true,opacity:.38,blending:T.AdditiveBlending,depthWrite:false}));
    glow.position.set(-4.57,1.94,.24); glow.scale.set(3.3,1.9,1); scene.add(glow);

    // A manual typewriter with a moving carriage, curved key banks and individual key tops.
    const type=group(-2.8,.055,.37);
    type.rotation.y=.21;
    shadow(-2.86,.45,3,2.8);
    box(type,0,.18,0,2.05,.34,1.62,ebony);
    box(type,0,.36,-.36,2,.47,.95,ebony);
    box(type,0,.1,.81,2.06,.046,.04,gold);
    box(type,0,.33,.79,1.08,.07,.1,ink);
    cyl(type,0,.74,-.43,.17,2.34,ebony).rotation.z=Math.PI/2;
    for(const x of [-1.2,1.2]) cyl(type,x,.74,-.43,.12,.15,brass).rotation.z=Math.PI/2;
    box(type,0,.74,-.15,1.89,.042,.06,brass);
    for(let j=0;j<4;j++) for(let k=0;k<10;k++){
        const x=-.837+k*.181+(j%2)*.05;
        cyl(type,x,.56-j*.065,.14+j*.16,.077,.06,gold);
        cyl(type,x,.597-j*.065,.14+j*.16,.063,.018,0xf3e1b9);
    }
    const roll=face(type,0,1.1,-.49,1.57,.91,art.typed);
    roll.rotation.x=-.18;
    // Manuscript, envelope and the portrait use their own pivot points.
    const pad=group(-.14,.04,1.14);
    pad.rotation.y=-.13;
    for(let i=0;i<5;i++) box(pad,0,i*.018,0,1.52,.018,1.97,0xe1ccb0).rotation.y=random()*.18-.09;
    const sheet=face(pad,0,.087,0,1.5,1.97,art.paper);
    sheet.rotation.x=-Math.PI/2;
    const envelope=group(2.32,.042,1.5);
    envelope.rotation.y=-.23;
    shadow(2.33,1.5,2.64,1.68);
    box(envelope,0,0,0,1.63,.04,1,0xe0cda2);
    const stationery=face(envelope,0,.024,0,1.63,1,art.letter);
    stationery.rotation.x=-Math.PI/2;
    const flap=group(0,.028,-.5,envelope);
    const triangle=new T.BufferGeometry();
    triangle.setAttribute('position',new T.Float32BufferAttribute([-.815,0,0,0,0,.66,.815,0,0],3));
    triangle.computeVertexNormals();
    mesh(flap,triangle,new T.MeshStandardMaterial({color:0xfff5d8,side:T.DoubleSide}),0,0,0);
    cyl(flap,0,.022,.59,.132,.046,0x893021);
    cyl(flap,0,.052,.59,.089,.02,0xb74c29);
    const photo=group(3.63,.98,-.73);
    shadow(3.6,-.72,2.4,1.48);
    photo.rotation.set(-.13,-.25,0);
    box(photo,0,0,0,1.54,1.99,.14,walnut);
    frame(photo,0,0,.085,1.41,1.87,.086,brass);
    box(photo,0,0,.09,1.31,1.78,.045,0xffedc7);
    const portrait=new T.TextureLoader().load(new URL('assets/images/profile.jpg',base).href,refresh);
    portrait.colorSpace=T.SRGBColorSpace;
    portrait.repeat.x=.78; portrait.offset.x=.11;
    const portraitPlane=face(photo,0,0,.119,1.09,1.4,portrait);

    // A stack of cloth-bound books, coffee and a potted plant.
    function stack(x,z,count) {
        shadow(x,z,3.1,2.6);
        for (let i=0;i<count;i++) {
            const book=group(x,.17+i*.328,z);
            book.rotation.y=random()*.52-.28;
            const width=1.7+random()*.39;
            const cloth=bindings[(i*3+2)%bindings.length];
            for(const y of [-.138,.138]) box(book,0,y,0,width,.041,1.26,cloth);
            box(book,0,0,0,width-.08,.24,1.19,0xe3c79c);
            box(book,0,0,.605,width,.28,.1,cloth);
            for(const u of [-.42,-.37,.37,.42]) box(book,u*width,0,.658,.025,.245,.01,gold);
            box(book,0,0,.66,.59,.065,.01,brass);
        }
    }
    stack(4.87,1.57,3); stack(-5.4,1.76,2); stack(1.37,-1.44,2);
    const cup=group(1.48,.348,-1.4);
    cyl(cup,0,.58,0,.26,.53,0xf2dfbd,.34);
    cyl(cup,0,.852,0,.34,.024,brass);
    cyl(cup,0,.868,0,.316,.014,0x40251a);
    mesh(cup,new T.TorusGeometry(.18,.043,8,24),0xf2dfbd,.328,.59,0);
    const plant=group(5.44,0,-1.39);
    cyl(plant,0,.51,0,.42,1.02,green,.61);
    cyl(plant,0,1,0,.625,.105,gold);
    cyl(plant,0,1.06,0,.59,.06,0x352419);
    for(let i=0;i<29;i++){
        const branch=group(0,1.08,0,plant);
        branch.rotation.order='YXZ';
        branch.rotation.y=random()*Math.PI*2;
        branch.rotation.x=.2+random()*1.16;
        const h=.65+random()*.99;
        cyl(branch,0,h*.35,0,.013,h*.7,0x445224);
        const leaf=mesh(branch,new T.SphereGeometry(1,10,8),[0x255739,0x48632e,0x36542c][i%3],0,h*.81,0);
        leaf.scale.set(.17,h*.44,.035);
        leaf.rotation.x=.27;
    }
    const pencil=group(.97,.093,1.32);
    pencil.rotation.y=-.23;
    cyl(pencil,0,0,0,.04,1.6,ebony).rotation.x=Math.PI/2;
    cyl(pencil,0,0,.83,.041,.17,brass,.004).rotation.x=Math.PI/2;
    cyl(pencil,0,0,-.31,.046,.048,brass).rotation.x=Math.PI/2;

    // Batch fixed geometry by material. Keep only the pieces that move separate.
    const moving = [roll, volume, sheet, envelope, photo, chalk];
    fixed.updateMatrixWorld(true);
    for (const object of moving) scene.attach(object);
    const batches=new Map();
    const geometries=new Set();
    fixed.traverse(obj=>{
        if (!obj.isMesh) return;
        geometries.add(obj.geometry);
        const key=obj.material;
        if(!batches.has(key)) batches.set(key,{position:[],normal:[],uv:[],cast:obj.castShadow});
        const batch=batches.get(key);
        const geom=obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
        geom.applyMatrix4(obj.matrixWorld);
        for(const name of ['position','normal','uv']) batch[name].push(...geom.attributes[name].array);
        geom.dispose();
    });
    scene.remove(fixed);
    for (const geom of geometries) geom.dispose();
    for (const [mat, batch] of batches) {
        const geometry=new T.BufferGeometry();
        for(const name of ['position','normal','uv']) {
            geometry.setAttribute(name, new T.Float32BufferAttribute(batch[name],name==='uv'?2:3));
        }
        const obj=mesh(scene,geometry,mat,0,0,0);
        obj.castShadow=batch.cast;
    }

    scene.add(new T.HemisphereLight(0xffead4,0x826a69,1.02));
    const key=new T.DirectionalLight(0xffe3c2,1.94);
    key.position.set(-3.8,7,4.45);
    key.castShadow=true;
    Object.assign(key.shadow.camera,{left:-8,right:8,top:6,bottom:-6,near:.1,far:22});
    key.shadow.mapSize.set(1536,1536);
    key.shadow.normalBias=.018;
    key.shadow.bias=-.0002;
    scene.add(key);
    const lampLight=new T.PointLight(0xffbf61,10,5,1.7);
    lampLight.position.set(-4.55,1.83,.08); scene.add(lampLight);
    const sunset=new T.PointLight(0xffaf68,20,9,1.85);
    sunset.position.set(.86,3.42,-2.41); scene.add(sunset);
    const fill=new T.PointLight(0xffebc8,5,6,1.8);
    fill.position.set(3.7,3.1,1.65); scene.add(fill);
    const dustGeo=new T.BufferGeometry();
    const motes=[];
    for(let i=0;i<280;i++) motes.push(12*random()-6,random()*6,random()*5-3.1);
    dustGeo.setAttribute('position',new T.Float32BufferAttribute(motes,3));
    const dust=new T.Points(dustGeo,new T.PointsMaterial({
        size:.025,map:art.pool,color:0xffda95,transparent:true,opacity:.56,depthWrite:false,blending:T.AdditiveBlending
    }));
    scene.add(dust);
    const baseY=roll.position.y, binding=volume.position.clone(), tilt=photo.rotation.y;
    function animate(weights,time,draw,opening,flip) {
        dust.position.y=.09*Math.sin(time*.28);
        dust.position.x=.11*Math.sin(time*.18);
        volume.position.z=binding.z+.65*weights.cv+1.85*opening;
        volume.position.x=binding.x+opening*(4.85-binding.x);
        volume.position.y=binding.y+.08*opening;
        volume.rotation.y=-.16*weights.cv-(Math.PI/2-.16)*opening;
        cover.rotation.y=-Math.PI*.975*Math.max(0,2*opening-1);
        leaf.visible=flip>0 && flip<1 && opening>.95;
        leaf.rotation.y=-Math.PI*flip;
        roll.position.y=baseY+.28*weights.blog;
        sheet.position.y=.13+.36*weights.research+.26*Math.sin(flip*Math.PI);
        sheet.rotation.x=-Math.PI/2+.31*weights.research;
        sheet.position.x=-.14+.65*Math.sin(2*Math.PI*flip);
        envelope.position.y=.042+.26*weights.contact;
        envelope.rotation.x=.22*weights.contact;
        flap.rotation.x=-2.42*weights.contact;
        photo.rotation.y=tilt+.17*weights.index;
        art.sketch(draw);
        chalk.material.emissive.setRGB(.043*weights.teaching,.066*weights.teaching,.05*weights.teaching);
    }
    return { animate, portraitPlane, showPage:art.showPage, dispose:()=>key.shadow.dispose() };
}

export function showStudy({stage,section,base,signal,content}) {
    const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate=false;
    renderer.shadowMap.needsUpdate=true;
    const scene=new T.Scene();
    scene.background=new T.Color(0x182729);
    const camera=new T.PerspectiveCamera(40,1,.1,65);
    const canvas=renderer.domElement;
    canvas.setAttribute('aria-hidden','true');
    const cameraPos=new T.Vector3(), target=new T.Vector3();
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    const home = section === 'index';
    const names=Object.keys(places);
    const weights=Object.fromEntries(names.map(name=>[name,0]));
    let open=home, hover='', pending='', mobile=0, travel=0;
    let width=1,height=1,compact=false, visible=true, raf, last=0;
    let pointerX=0,pointerY=0,dx=0,dy=0;
    const room=buildRoom(scene,base,wake);
    const entries=[...document.querySelectorAll('.research-list .paper, .cv-sections > section')];
    let current=Math.max(0,entries.findIndex(el=>el.id===location.hash.slice(1)));
    let turned=-Infinity;
    const bar=document.createElement('div');
    bar.className='study-bar';
    bar.innerHTML=`<span class="study-title"></span>
        <div class="study-controls">
            <button class="study-step" type="button" aria-label="Pan left">←</button>
            <button class="study-step" type="button" aria-label="Pan right">→</button>
            <button type="button" class="study-expand">Explore study</button>
            <button type="button" class="study-next" hidden></button>
            <button type="button" class="study-read">Read ↓</button>
        </div>`;
    const title=bar.querySelector('.study-title');
    const expand=bar.querySelector('.study-expand');
    const read=bar.querySelector('.study-read');
    const next=bar.querySelector('.study-next');
    const steps=bar.querySelectorAll('.study-step');
    const heading=document.querySelector('h1');
    const sectionName = section==='blog' ? 'News' : section==='cv' ? 'Curriculum Vitae' :
        section==='index' ? heading.firstChild.textContent.trim() : places[section][0];
    title.textContent=sectionName;
    title.setAttribute('aria-hidden','true');
    read.textContent=home ? 'Read profile ↓' : 'Read ↓';
    function showEntry() {
        room.showPage(entries[current],current+1,entries.length);
        next.textContent=section==='cv'?'Turn page':'Next paper';
        const entry=entries[current].querySelector('h2,h3').textContent;
        read.setAttribute('aria-label','Read '+entry);
        read.title=entry;
        next.title='Next: '+entries[(current+1)%entries.length].querySelector('h2,h3').textContent;
    }
    if (entries.length) showEntry();
    next.addEventListener('click',()=>{
        current=(current+1)%entries.length;
        turned=performance.now();
        showEntry();
        wake();
    });
    stage.replaceChildren(canvas);
    const tags={};
    const positions={};
    const projected={};
    for (const [key,[name,coords]] of Object.entries(places)) {
        const link=document.createElement('a');
        link.className='study-mark';
        link.hidden=true;
        link.textContent=name;
        link.href=new URL(key+'.html',base).href;
        link.addEventListener('pointerenter',()=>{hover=key; wake();});
        link.addEventListener('pointerleave',()=>{hover=''; wake();});
        link.addEventListener('focus',()=>{hover=key; wake();});
        link.addEventListener('blur',()=>{hover=''; wake();});
        link.addEventListener('click',event=>{
            if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button) return;
            event.preventDefault();
            enter(key);
        });
        stage.append(link);
        tags[key]=link;
        positions[key]=new T.Vector3(...coords);
        projected[key]=new T.Vector3();
    }
    stage.append(bar);

    function scrollToPage() {
        const destination=entries[current] || content;
        const focus=destination.querySelector('h2,h3') && entries.length ? destination.querySelector('h2,h3') : heading;
        focus.setAttribute('tabindex','-1');
        focus.focus({preventScroll:true});
        if (entries.length) history.replaceState(history.state,'','#'+destination.id);
        window.scrollTo({top:destination.getBoundingClientRect().top+scrollY-76,behavior:reduce.matches?'instant':'smooth'});
    }
    function enter(key) {
        if(pending) return;
        const samePage = location.pathname===new URL(tags[key].href).pathname || (key==='index' && home);
        if (samePage && !open) return scrollToPage();
        pending=key;
        hover='';
        wake();
        setTimeout(()=>{
            if (signal.aborted || !pending) return;
            if (samePage) {
                scrollToPage();
                pending='';
                wake();
            } else location.assign(tags[key].href);
        }, reduce.matches?0:850);
    }
    function updateButtons() {
        expand.hidden=home;
        next.hidden=open || entries.length<2;
        expand.textContent=open?'Close view':'Explore study';
        expand.setAttribute('aria-expanded',String(open));
        for(const step of steps) step.hidden=!open||!compact;
    }
    expand.addEventListener('click',()=>{
        open=!open; mobile=0; hover='';
        stage.classList.toggle('is-wide',open);
        updateButtons();
        window.scrollTo({top:0,behavior:'instant'});
        resize();
    });
    read.addEventListener('click',scrollToPage);
    steps.forEach((step,i)=>step.addEventListener('click',()=>{
        mobile+=i===0?-1:1;
        if(mobile>1) mobile=-1;
        if(mobile< -1) mobile=1;
        wake();
    }));
    // Keep the frame stationary while the homepage portrait travels into it.
    const enteringHome=home && stage.hasAttribute('data-preparing');
    const start=performance.now() - (enteringHome ? 1350 : 0);
    function resize(){
        width=stage.clientWidth; height=stage.clientHeight;
        if(!width||!height) return;
        compact=width/height<1.17;
        camera.aspect=width/height;
        // In portrait orientation the frame is outside the central desk view.
        if (!last && enteringHome && camera.aspect<.96) mobile=1;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5,Math.sqrt(2600000/(width*height))));
        renderer.setSize(width,height,false);
        updateButtons(); wake();
    }
    const look=new T.Vector3(), eye=new T.Vector3();
    let opening=0;
    function frame(now){
        raf=0;
        if(!visible || signal.aborted || document.hidden) return;
        const dt=Math.min(.08,(now-last)/1000);
        if(last && dt<.029){ wake(); return; }
        const first=!last;
        last=now;
        const k=first||reduce.matches?1:1-Math.exp(-dt*5.4);
        const focused=pending || (!open && section);
        const t=reduce.matches?1:T.MathUtils.clamp((now-start)/1350,0,1);
        const flip=reduce.matches?1:T.MathUtils.clamp((now-turned)/610,0,1);
        const bookTarget=focused==='cv' && entries.length && section==='cv' ? Math.min(1,t*1.45) : 0;
        opening+=reduce.matches?bookTarget-opening:(bookTarget-opening)*k;
        const intro=(1-t)**3;
        const pan=compact?mobile*3.55:0;
        if(focused){
            eye.fromArray(places[focused][2]);
            look.copy(positions[focused]);
            if(focused==='teaching') {
                look.y=3.24;
                if(camera.aspect<1.35) eye.z+=1.25;
            }
            if(focused==='cv') {
                look.x=4.55;
                look.y=3.0+(compact ? .22 : .32)*opening;
                look.z+=2.28*opening;
                eye.x+=.15*opening;
                eye.y+=.3*opening;
                eye.z+=.12*opening;
            }
            if(focused==='contact') look.y=.25;
            if(focused==='research') look.z=1.14;
            eye.lerp(look,-.15-intro*.62);
        } else {
            eye.set(pan*.6,4.25+intro*.75,9.85+intro*1.15);
            look.set(pan,1.66,0);
        }
        cameraPos.lerp(eye,k);
        target.lerp(look,k);
        dx+=(pointerX-dx)*k; dy+=(pointerY-dy)*k;
        camera.position.copy(cameraPos);
        if(!reduce.matches) {
            camera.position.x+=dx*.24;
            camera.position.y+=dy*.14;
        }
        camera.lookAt(target);
        let fov=39;
        if (focused==='cv') fov=T.MathUtils.lerp(31,Math.max(27,30/camera.aspect),opening);
        if (!focused) fov=T.MathUtils.clamp(2*Math.atan(.55/camera.aspect)*180/Math.PI,36,50);
        camera.fov+=(fov-camera.fov)*k;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        let moving=false;
        for (const key of names) {
            const p=projected[key].copy(positions[key]).project(camera);
            p.x=(p.x+1)*width/2; p.y=(1-p.y)*height/2;
            const tag=tags[key];
            const canSee=open && !pending && p.x>24 && p.x<width-24 && p.y>20 && p.y<height-50;
            tag.hidden=!canSee;
            if(canSee){
                const x=Math.max(8,Math.min(width-tag.offsetWidth-8,p.x-tag.offsetWidth/2));
                const offset={index:.113,teaching:.112,cv:.035,blog:.081,research:.055,contact:.047}[key];
                const y=Math.max(8,Math.min(height-tag.offsetHeight-(compact?115:76),p.y+height*offset));
                tag.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px)';
                tag.classList.toggle('lit',hover===key);
            }
            const desired=focused===key ? 1 : hover===key ? .67 : 0;
            weights[key]+=(desired-weights[key])*k;
            if(Math.abs(weights[key]-desired)>.002) moving=true;
        }
        room.animate(weights,reduce.matches?0:now*.001,focused==='teaching'?t:1,opening,flip);
        renderer.render(scene,camera);
        if(!reduce.matches && (moving || travel || t<1 || flip<1 || Math.abs(dx-pointerX)+Math.abs(dy-pointerY)>.004 ||
            cameraPos.distanceToSquared(eye)>.00002 || target.distanceToSquared(look)>.00002)) wake();
        travel=Math.max(0,travel-dt);
    }
    function wake() {
        if(!raf && !signal.aborted) raf=requestAnimationFrame(frame);
    }
    function nearest(event) {
        const rect=canvas.getBoundingClientRect();
        const x=event.clientX-rect.left,y=event.clientY-rect.top;
        let best=1,hit='';
        for(const name of names){
            const p=projected[name];
            const area=name==='teaching'||name==='cv'?1.5:1;
            const d=((x-p.x)/(height*.128*area))**2+((y-p.y)/(height*.106*area))**2;
            if(d<best){ hit=name; best=d; }
        }
        return hit;
    }
    canvas.addEventListener('pointermove',event=>{
        if(!open || event.pointerType==='touch') return;
        const rect=canvas.getBoundingClientRect();
        pointerX=(event.clientX-rect.left)/width-.5;
        pointerY=(event.clientY-rect.top)/height-.5;
        hover=nearest(event);
        canvas.style.cursor=hover?'pointer':'default';
        travel=.6; wake();
    });
    canvas.addEventListener('pointerleave',()=>{pointerX=pointerY=0; hover=''; travel=.6; wake();});
    canvas.addEventListener('click',event=>{
        if(!open) return;
        const hit=nearest(event);
        if(hit) enter(hit);
    });
    const resizeObserver=new ResizeObserver(resize);
    const visibility=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting; if(visible) wake();});
    visibility.observe(stage);
    resizeObserver.observe(stage);
    document.addEventListener('visibilitychange',wake,{signal});
    window.addEventListener('pageshow',()=>{pending=''; wake();},{signal});
    signal.addEventListener('abort',()=>{
        cancelAnimationFrame(raf);
        visibility.disconnect();
        resizeObserver.disconnect();
        room.dispose();
        const resources=new Set();
        scene.traverse(obj=>{
            if (obj.geometry) resources.add(obj.geometry);
            if (obj.material) {
                resources.add(obj.material);
                if (obj.material.map) resources.add(obj.material.map);
            }
        });
        resources.forEach(item=>item.dispose());
        renderer.dispose();
        renderer.forceContextLoss();
    });
    resize();

    // Project the four corners only when switching, including any pan or camera tilt.
    return function portraitRect() {
        if (!home || !last) return null;
        const corners=[[-.5,.5],[.5,.5],[.5,-.5],[-.5,-.5]].map(([x,y])=>{
            const point=new T.Vector3(x,y,0).applyMatrix4(room.portraitPlane.matrixWorld).project(camera);
            return new T.Vector2((1+point.x)*width/2,(1-point.y)*height/2);
        });
        const bounds=new T.Box2().setFromPoints(corners);
        if (bounds.min.x<0 || bounds.max.x>width) return null;
        const rect=new DOMRect(bounds.min.x,bounds.min.y,bounds.max.x-bounds.min.x,bounds.max.y-bounds.min.y);
        const clip=corners.map(p=>`${p.x-rect.x}px ${p.y-rect.y}px`).join(',');
        return {rect,clip};
    };
}
