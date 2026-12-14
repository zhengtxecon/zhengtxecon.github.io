// A compressed London skyline, built in metres relative to the bridge deck.
import * as T from 'https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.min.js';

export function london(scene) {
    let seed = 58672;
    const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const pi = Math.PI, V = T.Vector3, tau = 2*pi;
    const cube = new T.BoxGeometry(), sphere = new T.SphereGeometry(.5,16,10);
    const cylinder = new T.CylinderGeometry(.5,.5,1,16), cone = new T.ConeGeometry(.5,1,4);
    const tube = new T.CylinderGeometry(.5,.5,1,6);
    const stone = '#c3b5a0', roof = '#324658', trim = '#e6d5b9', zinc = '#547582', iron = '#273941';
    const ivory = '#ffeac2', gold = '#ffb15e', light = new T.MeshBasicMaterial();
    const matte = new T.MeshLambertMaterial({flatShading:true});
    const batches = new Map(), matrix = new T.Object3D(), up = new V(0,1,0);
    const glows = [];
    // Batch repeated masonry, lights and street furniture, with separate
    // bounding volumes for each district so close-ups skip offscreen geometry.
    let district = 0;
    function put(geo,x,y,z,w,h,d,col,ry=0,mat=matte,rz=0) {
        const key = district+'-'+geo.id+'-'+mat.id;
        if (!batches.has(key)) batches.set(key,{geo,mat,items:[]});
        matrix.position.set(x,y,z);
        matrix.scale.set(w,h,d);
        if (ry.isQuaternion) matrix.quaternion.copy(ry);
        else matrix.rotation.set(0,ry,rz);
        matrix.updateMatrix();
        batches.get(key).items.push([matrix.matrix.clone(),new T.Color(col)]);
    }
    const box = (...a)=>put(cube,...a), round = (...a)=>put(cylinder,...a);
    const bulb = (x,y,z,size,col=ivory)=> {
        put(sphere,x,y,z,size,size,size,col,0,light);
        glows.push(x,y,z);
    };
    function bar(a,b,t,c,mat) {
        const v = new V(...b).sub(new V(...a)), m = new V(...a).addScaledVector(v,.5);
        put(tube,m.x,m.y,m.z,t,v.length(),t,c,new T.Quaternion().setFromUnitVectors(up,v.normalize()),mat);
    }
    function canvasMap(w,h,draw) {
        const c = document.createElement('canvas');
        c.width=w; c.height=h;
        draw(c.getContext('2d'),w,h);
        const map=new T.CanvasTexture(c);
        map.colorSpace=T.SRGBColorSpace;
        map.anisotropy=4;
        return map;
    }
    // Window grids have continuous floor bands and occasional illuminated rooms.
    function facade(cols,rows,tint,prob) {
        const map=canvasMap(cols*16,rows*20,(ctx,w,h)=>{
            ctx.fillStyle=tint; ctx.fillRect(0,0,w,h);
            for(let y=0;y<rows;y++) {
                ctx.fillStyle='#17273288';ctx.fillRect(0,y*20+17,w,2);
                ctx.fillStyle='#ffffff26';ctx.fillRect(0,y*20,w,1);
                let lit=false;
                for(let x=0;x<cols;x++) {
                    if(rand()<.73) lit=rand()<prob;
                    ctx.fillStyle=lit ? ['#ffc581','#fff0ce','#f2ba72','#ffdfb7'][Math.floor(rand()*4)] :
                        ['#233746','#30465a','#456079','#597184','#182b39'][Math.floor(rand()*5)];
                    ctx.fillRect(16*x+2,20*y+3,12,12);
                    ctx.fillStyle='#1321346c';ctx.fillRect(16*x+2,20*y+3,12,2);
                    ctx.fillRect(16*x+7,20*y+3,1,12);
                    if(rand()<.3) ctx.fillRect(16*x+2,20*y+10,12,5);
                }
            }
        });
        return new T.MeshBasicMaterial({map});
    }
    const town=[facade(8,5,'#5c5d61',.19),facade(6,4,'#746760',.28),facade(9,6,'#707983',.08)];
    const high=[facade(11,25,'#283844',.18),facade(8,16,'#384c5a',.35),facade(15,30,'#576879',.08)];
    // Embankments and a deliberately irregular silhouette beyond the river.
    for (const sign of [-1,1]) {
        district++;
        box(sign*110,.4,-30,176,.82,230,'#405063');
        box(sign*22,.61,-30,.34,1.26,230,stone);
        box(sign*22.3,1.14,-30,.23,.08,230,'#eab26a',0,light);
        for (let i=0;i<82;i++){
            const z=82-i*2.6;
            box(sign*22.6,1.68,z,.055,1.6,.055,iron);
            bulb(sign*22.6,2.51,z,.14);
        }
        for(let a=0;a<15;a++) for(let b=0;b<27;b++){
            const x=sign*(29+a*8.8), z=65-7.6*b;
            if(z> -4 && sign>0 || Math.abs(z)<4 || (sign>0&&a<2&&z>-34)) continue;
            const tall=z< -45 && rand()<.2;
            const w=4+rand()*4, h=tall?10+rand()*21:2+rand()*(z< -35?10:5);
            const list=tall?high:town, c=list[Math.floor(rand()*list.length)];
            box(x,.8+h/2,z,w,h,6,'#becddd',0,c);
            box(x,.88+h,z,w+.13,.21,6.1,roof);
            if(rand()>.3)box(x,1.25+h,z,w*.55,.6,3,zinc);
            if(tall) {box(x,2+h,z,.08,3,.08,iron);bulb(x,3.5+h,z,.16,'#ff6243');}
        }
    }
    for(let i=0;i<118;i++) {
        const h=rand()*17+2;
        box(rand()*300-150,h/2,-138-rand()*52,rand()*8+2,h,10,'#59748a');
    }
    for(const z of [-40,-78,-112]) {
        box(0,2,z,46,.52,2.5,stone);
        for(let i=-20;i<=20;i+=5){
            box(i,.9,z,.8,2,3,stone);
            bulb(i,2.58,z,.12);
        }
    }
    // Tapered glass spire and the Gherkin's winding diagonal ribs.
    const shard = new T.CylinderGeometry(.03,5.4,39,6);
    put(shard,32,20,-67,1,1,1,'#cedfea',0,high[2]);
    for(let i=0;i<6;i++) {
        const a=i*tau/6;
        bar([32+5.4*Math.sin(a),.9,-67+5.4*Math.cos(a)],[32,39.5+(i%3)*.85,-67],.13,'#adbbc2');
    }
    const gherkin = new T.LatheGeometry(Array.from({length:19},(_,i)=>
        new T.Vector2(4.4*Math.sqrt(1-((i-6)/12)**2),i*1.32)),32);
    put(gherkin,49,.8,-44,1,1,1,'#cce0ea',0,high[0]);
    for(let i=0;i<10;i++) for(const s of [-1,1]){
        let prev;
        for(let j=0;j<=18;j++){
            const a=i*tau/10+s*j*.154,r=4.45*Math.sqrt(1-((j-6)/12)**2);
            const p=[49+r*Math.sin(a),.8+j*1.32,-44+r*Math.cos(a)];
            if(prev)bar(prev,p,.094,'#a1bbce');
            prev=p;
        }
    }
    district++;
    // Tower Bridge. Paired granite piers, corner turrets, high walkways,
    // suspension chains and independently moving traffic on the lower deck.
    for(const s of [-1,1]) {
        const x=10*s;
        box(x,1.2,0,5.5,2.4,7.1,'#81786b');
        for(const z of [-3.5,3.5])round(x,1.2,z,5.5,2.4,5.5,stone);
        box(x,2.8,0,5.15,1,7,trim);
        for (const z of [-3.5,3.5]) {
            for(const y of [.39,1.96,2.37])round(x,y,z,5.64,.115,5.64,'#a19583');
            round(x,2.5,z,5.62,.13,5.62,trim);
            for(let i=0;i<15;i++){
                const a=i*tau/15;
                round(x+2.72*Math.sin(a),1.22,z+2.72*Math.cos(a),.12,1.58,.12,'#908679');
            }
        }
        for(const z of [-2.22,2.22]){
            box(x,8,z,4,10,1.26,stone);
            const face=z>0?1:-1;
            for (const y of [3.75,4.16,7.57,7.89,8.38,11.81,12.36,12.92])
                box(x,y,z+face*.67,4.57,.14,.23,trim);
            for (let i=-2;i<=2;i++){
                const u=x+.68*i;
                box(u,5.82,z+face*.644,.33,1.65,.06,iron);
                box(u,5.82,z+face*.68,.16,1.55,.045,'#edb479',0,light);
                for(const side of [-1,1]){
                    bar([u+side*.25,6.62,z+face*.72],[u,7.08,z+face*.72],.103,trim);
                    box(u+side*.242,5.76,z+face*.71,.065,1.84,.109,trim);
                }
                box(u,4.84,z+face*.7,.58,.13,.26,trim);
            }
            for(let i=-6;i<=6;i++)box(x+i*.326,12.6,z+face*.74,.17,.43,.21,trim);
            for (let j=-1;j<2;j++) {
                box(x+j*1.06,10.1,z*1.291,.48,2.2,.05,iron);
                box(x+j*1.06,10.18,z*1.31,.19,1.94,.045,ivory,0,light);
                bar([x+j*1.06-.36,11.18,z*1.32],[x+j*1.06,11.7,z*1.32],.135,trim);
                bar([x+j*1.06+.36,11.18,z*1.32],[x+j*1.06,11.7,z*1.32],.135,trim);
            }
            for(const k of [-1,1]){
                const p=x+k*1.96;
                box(p,8.35,z,.85,10.9,1.33,'#c7bcae');
                for(const y of [4,7.6,8.1,11.9,13.6])box(p,y,z,1,.21,1.55,trim);
                for(const n of [-1,1])box(p+n*.32,8.42,z+face*.72,.13,10.76,.19,trim);
                for(const y of [5.9,10.06,12.8])box(p,y,z+face*.685,.23,1.17,.112,iron);
                put(cone,p,14.95,z,1.76,2.63,1.99,zinc,pi/4);
                bar([p,16.2,z],[p,16.85,z],.05,trim);
                bulb(p,16.34,z,.085);
                box(p,9.8,z*1.314,.09,3.6,.08,gold,0,light);
            }
        }
        box(x,10.4,0,3.95,5.25,4.2,stone);
        for(const y of [8.15,11.88,12.72])box(x,y,0,4.42,.25,5.98,trim);
        for(const q of [-1,1])for(let i=-1;i<=1;i++){
            box(x+q*1.99,9.9,i*.99,.08,2.25,.43,iron);
            box(x+q*2.05,9.9,i*.99,.05,1.85,.2,gold,0,light);
        }
        for(const q of [-1,1]) for(const side of [-1,1]){
            bar([x+q*2,6,side*1.72],[x+q*2,7.96,0],.32,stone);
            bar([x+q*2,11.85,side*1.64],[x+q*2,12.69,0],.16,trim);
        }
        put(cone,x,14.28,0,5.9,3.3,6.3,'#436c79',pi/4);
        box(x,15.9,0,.066,2.7,.066,trim);
        box(x+.57,16.92,0,1.12,.58,.05,'#b84c43');
        for(const z of [-1.52,1.52]){
            let last;
            for(let n=0;n<=28;n++){
                const u=n/28,px=s*(11.9+14*u),py=3.96+7.64*(1-u)**2;
                const p=[px,py,z];
                if(last)bar(last,p,.23,'#72aaca');
                if(n%2===0) {bar([px,3.48,z],p,.075,'#79b1cd');bulb(px,py+.11,z,.093);}
                last=p;
            }
        }
    }
    box(0,3.24,0,54,.44,3.32,roof);
    for(const z of [-1.46,1.46]){
        box(0,11.32,z,16.2,.95,.9,stone);
        box(0,11.34,z*1.32,16.2,.47,.045,'#ffaa58',0,light);
        for(const y of [10.79,11.89])box(0,y,z,16.2,.22,1.02,zinc);
        for(let j=-8;j<8;j++){
            bar([j,10.87,z*1.34],[j+1,11.81,z*1.34],.119,roof);
            bar([j,11.81,z*1.34],[j+1,10.87,z*1.34],.085,trim);
        }
        box(0,3.14,z*1.13,54,.16,.16,'#6cacc7');
        box(0,3.64,z*1.13,54,.066,.066,gold,0,light);
        for(let j=-26;j<27;j++) {
            bar([j,2.69,z],[j+1,3.07,z],.109,zinc);
            bar([j,3.07,z],[j+1,2.69,z],.109,zinc);
        }
        box(0,2.66,z,54,.12,.18,'#78a9b4');
        for(let j=-26;j<=26;j+=2){
            box(j,3.85,z,.04,.91,.04,iron);bulb(j,4.31,z,.124);
        }
    }
    // A riverside housing district, a glass office, a factory and five sites
    // linked by animated, illustrative flows.
    district++;
    const hubs=[[35,5,18],[47,5,30],[59,13,18],[35,5,30],[71,6.5,18]];
    const roads=['#737e81','#a7a699','#aaa69c'];
    for(let x=29;x<=76;x+=12){
        box(x,.86,22,2.9,.05,51,roof);
        for(let j=0;j<23;j++)box(x,.904,j*2,.08,.02,.8,trim);
    }
    for(let z=0;z<50;z+=12)box(50,.87,z,57,.05,2.65,roof);
    function tree(x,z,size) {
        round(x,1.45,z,.15,1.45,.15,'#635349');
        put(sphere,x,1.98,z,size,size*1.48,size,'#466954');
        put(sphere,x-.22,2.1,z+.12,size*.72,size*1.22,size*.8,'#668264');
    }
    for(let j=0;j<4;j++)for(let k=0;k<4;k++){
        const x=35+j*12,z=6+k*12;
        box(x,.94,z,9.1,.16,9.1,roads[k%3]);
        if(j===2&&k===1){
            for(let p=-1;p<=1;p++){
                const h=10-p*2;
                box(x+p*2.85,h/2+1,z,2.55,h,4,'#ffffff',0,high[1]);
                for(let f=0;f<=h;f++)box(x+p*2.85,f+1,z,2.7,.09,4.2,trim);
            }
        }else if(j===3&&k===1){
            box(x,2,z,8,2,6,'#bbbbbb',0,town[1]);
            for(let p=-1;p<=1;p++) {
                box(x+p*2.65,3,z,2.7,.3,6,zinc,0,matte,.34);
                round(x+p*2.32,4,z-2,.56,5,.56,'#944e3b');
                round(x+p*2.32,6.35,z-2,.58,.4,.58,trim);
            }
        }else{
            for(const s of [-1,1])for(let n=-1;n<=1;n++){
                const a=x+n*2.7,b=z+s*2.15;
                box(a,2.45,b,2.66,2.94,2.8,['#ae7355','#bb886c','#c6a383'][Math.floor(rand()*3)]);
                for(const p of [-1,1]) {
                    box(a,4.25,b+p*.74,2.69,.18,1.77,roof,pi/2,matte,p*.48);
                    for(const f of [1.86,3.13]) {
                        box(a+p*.56,f,b+1.43,.75,.95,.081,trim);
                        box(a+p*.56,f,b+1.48,.56,.74,.042,rand()>.62?ivory:iron,0,light);
                        box(a+p*.56,f,b+1.51,.6,.055,.03,stone);
                    }
                }
                box(a+.53,1.81,b+1.51,.72,1.56,.1,'#29475a');
                box(a+1.05,4.7,b,.37,.93,.42,stone);
            }
        }
        tree(x+4,z+3,1.4);tree(x-3.75,z-3,1.15);
        bulb(x-4.4,2,z+4,.16);
    }

    district++;
    // The portico at Bloomsbury, with a copper dome, carved cornice,
    // paired staircases and a warm colonnade behind the steps.
    function college(x,y,z,s) {
        function b(a,h,c,w,v,d,color,m){box(x+a*s,y+h*s,z+c*s,w*s,v*s,d*s,color,0,m);}
        function r(a,h,c,w,v,color){round(x+a*s,y+h*s,z+c*s,w*s,v*s,w*s,color);}
        b(0,4,-3,26,8,8,stone);
        for(let i=0;i<9;i++)b(0,.095+i*.19,4.85-i*.32,14-i*.19,.19,4.4,trim);
        for(let i=-3;i<=3;i++){
            const a=i*1.94;
            r(a,4.94,4,.79,6.49,'#f2e2c7');
            for(const c of [2.09,7.65,7.99])r(a,c,4,1.02,.27,trim);
            b(a,1.87,4,1.12,.36,1.12,stone);
            b(a,8.14,4,1.23,.22,1.19,trim);
            for(let j=0;j<10;j++) {
                const turn=tau*j/10;
                r(a+.386*Math.sin(turn),4.86,4+.386*Math.cos(turn),.062,5.4,stone);
            }
        }
        for(const k of [-1,1])for(let j=0;j<6;j++){
            const a=k*(.96+1.96*j);
            b(a,4.18,1,.99,6,.29,roof);
            for(const h of [2.55,5.79]) {
                b(a,h,1.18,.8,2.29,.09,j%2===0?gold:ivory,light);
                b(a,h,1.24,.078,2.36,.052,iron);
                b(a,h,1.24,.86,.06,.052,iron);
                b(a,h+1.35,1.24,1.37,.17,.42,trim);
            }
        }
        for(const h of [7.85,8.3])b(0,h,-3,26.67,.33,8.64,trim);
        b(0,8.73,2.58,13.52,1.1,4.79,stone);
        b(0,9.32,2.58,14,.28,5.2,trim);
        for(let i=0;i<34;i++)b(0,9.48+i*.069,2.53,13.15-i*.383,.074,4.75,stone);
        for(const a of [-1,1]) {
            box(x+a*3.47*s,y+10.57*s,z+2.6*s,7.63*s,.32*s,5.27*s,trim,0,matte,-a*.34);
        }
        r(0,9.6,-2,8,3.49,stone);
        for(let i=0;i<24;i++)r(3.9*Math.cos(i*tau/24),9.81,-2+3.9*Math.sin(i*tau/24),.43,3.1,trim);
        r(0,11.34,-2,8.67,.54,trim);
        put(sphere,x,y+11.5*s,z-2*s,8.36*s,7.1*s,8.36*s,'#568486');
        r(0,15.28,-2,1.58,1.4,trim);
        put(sphere,x,y+16*s,z-2*s,1.85*s,1.29*s,1.85*s,zinc);
        r(0,17.01,-2,.073,1.6,stone);
        const label=canvasMap(1024,96,(ctx)=>{
            ctx.fillStyle='#493c30';ctx.font='56px Georgia';ctx.textAlign='center';
            ctx.fillText('U N I V E R S I T Y   C O L L E G E',512,69);
        });
        put(new T.PlaneGeometry(),x,y+8.72*s,z+5*s,10*s,.95*s,1,'white',0,new T.MeshBasicMaterial({map:label,transparent:true}));
    }
    college(94,.84,19,1.18);
    for(let s of [-1,1]){
        box(94+s*18,5,27,7.26,8.38,31,'white',0,town[1]);
        box(94+s*18,9.29,27,7.78,.54,31.42,trim);
        for(let n=0;n<8;n++){
            const z=29+n*3;
            tree(94+s*12,z,2.74);
            box(94+s*9.69,2.63,z,.09,3.61,.09,iron);
            bulb(94+s*9.69,4.51,z,.39);
        }
        box(94+s*8,.89,41,6,.09,22,'#69856b');
    }
    box(94,.892,40,9,.12,25,'#c4b9a6');
    for(let n=0;n<21;n++)box(94,.961,26+n*1.32,8.9,.021,.035,'#9f9488');
    // A little contact shading anchors the columns and trees to the ground.
    const shadow=new T.MeshBasicMaterial({map:canvasMap(64,64,ctx=>{
        const fade=ctx.createRadialGradient(32,32,1,32,32,32);
        fade.addColorStop(0,'#110d14aa');fade.addColorStop(1,'#110d1400');
        ctx.fillStyle=fade;ctx.fillRect(0,0,64,64);
    }),transparent:true,depthWrite:false});
    const flat=new T.PlaneGeometry().rotateX(-pi/2);
    for(let j=-3;j<=3;j++)put(flat,94+j*2.29,2.87,23.7,3.56,1,3.24,'white',0,shadow);
    for(const s of [-1,1])for(let n=0;n<8;n++)put(flat,94+s*12,.962,29+n*3,6,1,6,'white',0,shadow);
    // Academic timeline above the clouds, with one miniature per institution.
    district++;
    const academicDistrict=district, timeline=new T.Group();
    scene.add(timeline);
    const schools=[[126,31,20],[141,32,17],[156,33,20]];
    for(const [x,y,z] of schools) {
        round(x,y-.47,z,13.4,.84,13.4,'#455970');
        round(x,y-.09,z,13.49,.085,13.49,ivory,0,light);
        round(x,y,z,13.58,.19,13.58,stone);
    }
    for(const s of [-1,1]) {
        box(126+s*2.59,32.65,20,4.18,3.12,3,'white',0,town[1]);
        box(126+s*2.59,34.29,20,4.29,.29,3.4,trim);
    }
    box(126,34.4,20,2.2,6.8,2.25,stone);
    for(const h of [35.52,37.82])box(126,h,20,2.5,.26,2.5,trim);
    put(cone,126,38.66,20,3.5,1.49,3.5,zinc,pi/4);
    put(cylinder,126,36.76,21.16,1.33,.12,1.33,ivory,new T.Quaternion().setFromAxisAngle(new V(1,0,0),pi/2),light);
    bar([126,36.77,21.25],[126.35,37.05,21.25],.074,iron);
    bar([126,36.77,21.25],[125.65,36.78,21.25],.074,iron);
    for(let i=0;i<8;i++){
        box(141,32.59+i*.96,17,7.18,.94,5.3,'white',0,town[2]);
        box(141,33.07+i*.96,17,7.68,.18,5.7,trim,i*.064);
    }
    college(156,33.06,20,.423);
    bar([126,30.5,20],[141,31.5,17],.084,gold,light);
    bar([141,31.5,17],[156,32.5,20],.084,gold,light);
    // An illuminated observation wheel near the second bend.
    district++;
    for(let i=0;i<18;i++){
        const z=-33+i*1.64;
        tree(25,z,1.5);
        tree(38,z,1.86);
        bulb(27,1.8,z,.147);
        box(27,1.28,z,.075,1.1,.075,iron);
    }
    box(31,.91,-19,9,.1,28,'#827669');
    for(let i=0;i<8;i++) {
        const h=5+rand()*5;
        box(47,.82+h/2,-31+i*3.6,5,h,3.42,'#ccc7c2',0,town[i%3]);
        box(47,h+.85,-31+i*3.6,5.37,.26,3.62,roof);
    }
    const wheel=new T.Group();
    wheel.position.set(31,12,-18);
    wheel.rotation.y=-.66;
    const wheelPoint=(x,y,z)=>new V(x,y,z).applyQuaternion(wheel.quaternion).add(wheel.position).toArray();
    scene.add(wheel);
    for (const r of [9.8,10.34]){
        const rim=new T.Mesh(new T.TorusGeometry(r,.086,7,112),new T.MeshBasicMaterial({color:0xffda9d}));
        wheel.add(rim);
    }
    for(let i=0;i<32;i++){
        const angle=i*tau/32;
        const pod=new T.Mesh(sphere,new T.MeshBasicMaterial({color:0xffefd6}));
        pod.scale.set(.76,.76,1.27);
        pod.position.set(Math.cos(angle)*10.39,Math.sin(angle)*10.39,0);wheel.add(pod);
        for(const j of [-1,1]) {
            const a=wheelPoint(Math.cos(angle)*9.8,Math.sin(angle)*9.8,0);
            bar(wheelPoint(0,0,j*1.3),a,.04,'#d9c9af');
            bar(a,wheelPoint(Math.cos(angle+.098)*10.34,Math.sin(angle+.098)*10.34,0),.067,ivory,light);
        }
    }
    for(const s of [-1,1])bar(wheelPoint(0,0,-1.3),wheelPoint(s*5,-11,-5),.58,trim);
    put(sphere,31,12,-18,2.37,2.37,3.44,trim,-.66);
    // Assemble the static scene once.
    for(const [key,{geo,mat,items}] of batches) {
        const mesh=new T.InstancedMesh(geo,mat,items.length);
        items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);});
        (key.startsWith(academicDistrict+'-')?timeline:scene).add(mesh);
    }
    batches.clear();
    const halo=canvasMap(64,64,ctx=>{
        const g=ctx.createRadialGradient(32,32,0,32,32,32);
        g.addColorStop(0,'#ffe7b8ff');g.addColorStop(.16,'#ffae5577');g.addColorStop(.5,'#ff952812');g.addColorStop(1,'#fe800000');
        ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
    });
    function points(arr,size,map,color) {
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(arr,3));
        const mesh=new T.Points(geo,new T.PointsMaterial({size,color,map,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false}));
        scene.add(mesh);return mesh;
    }
    points(glows,2.39,halo,0xffd08e);
    const movers=points(new Float32Array(32*3),.86,halo,0xffc381);
    const arcs=new T.Group(), paths=[];
    scene.add(arcs);
    hubs.forEach((a,i)=>{
        for(const j of [1,2]) {
            const b=hubs[(i+j)%5], control=new V(...a).lerp(new V(...b),.5);
            control.y+=j*4;
            const path=new T.QuadraticBezierCurve3(new V(...a),control,new V(...b));
            const line=new T.Line(new T.BufferGeometry().setFromPoints(path.getPoints(48)),
                new T.LineBasicMaterial({color:0xffde96,transparent:true,opacity:.72}));
            arcs.add(line);paths.push(path);
        }
    });
    const traffic=points(new Float32Array(48*3),1.18,halo,0xffeebb);
    const bus=new T.Group();
    for(const [y,h,w,c] of [[.4,.8,.47,0xa42f24],[.6,.17,.49,0xffd698],[.29,.17,.49,0xffdcad]]) {
        const m=new T.Mesh(cube,new T.MeshBasicMaterial({color:c}));
        m.scale.set(1.73,h,w);m.position.y=y;bus.add(m);
    }
    scene.add(bus);
    const boat=new T.Group();
    for(const [y,w,h,d,c] of [[.17,.95,.38,3.4,0x203747],[.54,.81,.34,2.7,0xffdc97],[.79,.91,.16,2.95,0xbed0d1]]){
        const m=new T.Mesh(cube,new T.MeshBasicMaterial({color:c}));m.scale.set(w,h,d);m.position.y=y;boat.add(m);
    }
    scene.add(boat);
    const temp=new V();
    return { hubs,schools,animate(time,p) {
        timeline.visible=p>2.25 && p<3.72;
        wheel.rotation.z=time*.039;
        bus.position.set(((time*2.47+30)%53)-26.5,3.49,.66);
        boat.position.set(4,.01,31-(time*1.13+13)%67);
        arcs.visible=movers.visible=p>.5&&p<1.6;
        const moving=movers.geometry.attributes.position;
        if(arcs.visible)for(let i=0;i<32;i++){
            paths[i%paths.length].getPoint((time*.32+i*.276)%1,temp);
            moving.setXYZ(i,temp.x,temp.y,temp.z);
        }
        moving.needsUpdate=arcs.visible;
        const lights=traffic.geometry.attributes.position;
        for(let i=0;i<48;i++){
            const dir=i%2?1:-1, u=(time*(.051+.018*(i%3))+i*.7321)%1;
            if(i<20)lights.setXYZ(i,dir*(u*52-26),3.62,dir*1.01);
            else lights.setXYZ(i,dir*24.7,1.1,u*136-68);
        }
        lights.needsUpdate=true;
        traffic.frustumCulled=movers.frustumCulled=false;
    }};
}
