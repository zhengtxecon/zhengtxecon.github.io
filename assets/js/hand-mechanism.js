import * as T from 'https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.min.js';

// Millimetre-scale parts are assembled around shared pin centres. Batch all
// rigid parts of a link into a single indexed draw, retaining finish and wear.
const V=(x,y,z=0)=>new T.Vector3(x,y,z);
const X=V(1,0),Z=V(0,0,1);
const graphite=0,titanium=1,brass=2,rubber=3,nickel=4,enamel=5;
function link(parent,at,material,build){
    const pos=[],norm=[],finish=[],idx=[];
    function add(g,c,p,rotation,ao=1){
        if(rotation)g.applyQuaternion(rotation);
        if(p)g.translate(p.x,p.y,p.z);
        const offset=pos.length/3;
        const {position,normal}=g.attributes;
        for(let i=0;i<position.count;i++){
            pos.push(position.getX(i),position.getY(i),position.getZ(i));
            norm.push(normal.getX(i),normal.getY(i),normal.getZ(i));
            finish.push(c,ao);
        }
        if(g.index)for(const i of g.index.array)idx.push(i+offset);
        else for(let i=0;i<position.count;i++)idx.push(i+offset);
        g.dispose();
    }
    // Turned, radiused cross sections with a configurable flat on the casing.
    function body(a,b,r,c,shape=1,squash=1,base=1,ao=1){
        const dir=b.clone().sub(a),l=dir.length();
        const bevel=Math.min(l*.19,r*.19),sides=r<5?10:32;
        const rings=[[0,.001],[0,.82],[bevel*.22,.92],[bevel*.6,.98],[bevel,1],
            [l*.48,1.018],[l-bevel,1],[l-bevel*.4,.98],[l-bevel*.13,.92],[l,.82],[l,.001]];
        const xyz=[],indices=[];
        const curve=v=>Math.sign(v)*Math.pow(Math.abs(v),shape);
        rings.forEach(([x,m],i)=>{
            const radius=r*m*(1+(base-1)*x/l);
            for(let n=0;n<sides;n++){
                const t=n*Math.PI*2/sides;
                xyz.push(x,radius*curve(Math.cos(t)),squash*radius*curve(Math.sin(t)));
                if(i===0)continue;
                const u=(i-1)*sides+n,v=(i-1)*sides+(n+1)%sides;
                indices.push(u,v,u+sides,v,v+sides,u+sides);
            }
        });
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setIndex(indices);g.computeVertexNormals();
        add(g,c,a,new T.Quaternion().setFromUnitVectors(X,dir.normalize()),ao);
    }
    function disc(p,r,z,d,c,n=36,ao=1){
        const g=new T.CylinderGeometry(r*.965,r,d,n);
        g.rotateX(Math.PI/2);
        add(g,c,p.clone().addScaledVector(Z,z),null,ao);
    }
    function pin(p,r,depth=1) {
        const h=r*depth;
        disc(p,r,0,2*h,graphite);
        disc(p,r*.915,h,.14*r,titanium);
        disc(p,r*.815,h+.09*r,.12*r,graphite);
        disc(p,r*.66,h+.14*r,.13*r,brass);
        disc(p,r*.61,h+.21*r,.12*r,graphite);
        const cap=new T.SphereGeometry(1,32,14);
        cap.scale(r*.47,r*.47,r*.19);
        add(cap,nickel,p.clone().addScaledVector(Z,h+.21*r));
        disc(p,r*.19,h+.39*r,.018*r,graphite,6);
        disc(p,r*.13,h+.405*r,.01*r,rubber,6);
        if(r>18)for(let i=0;i<6;i++){
            const a=i*Math.PI/3+.3;
            disc(p.clone().add(V(.768*r*Math.cos(a),.768*r*Math.sin(a))),r*.052,h+.175*r,r*.04,rubber,10);
        }
    }
    function cable(knots,r,c) {
        add(new T.TubeGeometry(new T.CatmullRomCurve3(knots),22,r,8,false),c);
    }
    // Two load-bearing rails, a recessed tendon, a dorsal armour plate and
    // narrow insulating seams. Both sides extend inside the pivot bearings.
    function bone(a,b,r,coat=titanium,actuator=false){
        const d=b.clone().sub(a),l=d.length();
        const side=V(-d.y,d.x).normalize();
        const p=(t,y=0,z=0)=>a.clone().addScaledVector(d,t).addScaledVector(side,y*r).addScaledVector(Z,z*r);
        const e=Math.min(.31,r*.76/l);
        body(a,b,r*.78,graphite,.74,.96,.97,.7);
        if(actuator){
            // The pointing finger has an open underside. A steel plunger
            // disappears into a sleeve below the removable ceramic cover.
            body(p(.11,.49,.06),p(.91,.49,.06),r*.55,coat,.54,1.68,1.13);
            body(p(.08,-.53,.09),p(.94,-.53,.09),r*.38,graphite,.64,1.29);
            body(p(.12,-.46,.67),p(.9,-.46,.67),r*.174,nickel);
            body(p(.54,-.46,.67),p(.84,-.46,.67),r*.258,titanium);
            for(const t of [.55,.59,.78]){
                body(p(t,-.46,.67),p(t+.018,-.46,.67),r*.277,t===.59?brass:graphite);
            }
            cable([p(.09,-.42,.69),p(.24,-.19,.89),p(.62,-.18,.89),p(.88,-.32,.88)],1.48,brass);
            body(p(.22,.39,.94),p(.76,.39,.94),r*.16,graphite,.51,.43);
            body(p(.27,.39,.98),p(.74,.39,.98),r*.065,rubber,.66,.46);
            for(const t of [.18,.815]){
                disc(p(t,.39),r*.125,r*.96,.08*r,nickel,18);
                disc(p(t,.39),r*.069,r*1.008,.034*r,graphite,6);
            }
            return;
        }
        body(p(.06,-.68),p(.94,-.68),r*.28,nickel,.66,1.75);
        body(p(.08,.17),p(.93,.17),r*.84,coat,.67,.99,1.055);
        body(p(e,.62,.29),p(1-e,.62,.29),r*.42,coat,.68,1.49);
        body(p(e*.68,-.32,.68),p(1-e*.68,-.32,.68),r*.225,rubber,.51,.97);
        body(p(e,-.32,.89),p(1-e,-.32,.89),r*.061,brass);
        for(const t of [e,1-e]){
            body(p(t-.013,.16),p(t+.013,.16),r*.866,graphite,.64,1.01,1.04);
            disc(p(t,.32),r*.117,r*.899,.076*r,nickel,14);
            disc(p(t,.32),r*.07,r*.945,.04*r,graphite,6);
        }
    }
    function pad(a,b,r,contact=false){
        const d=b.clone().sub(a).normalize();
        const back=b.clone().addScaledVector(d,-r);
        body(a,back,r,graphite,.66,.89,1.04);
        const top=V(-d.y,d.x).normalize().multiplyScalar(-r*.23);
        body(a.clone().add(top),back.clone().add(top),r*.86,enamel,.65,1.06,1.03);
        const q=new T.Quaternion().setFromUnitVectors(X,d);
        const cap=new T.SphereGeometry(1,32,20);
        cap.scale(r,r*.98,r*.91);
        add(cap,titanium,back,q);
        const insert=new T.SphereGeometry(1,28,16);
        insert.scale(r*.94,r*.48,r*.8);
        add(insert,rubber,back.clone().addScaledVector(top,-2.66).addScaledVector(d,-r*.22),q);
        for(let j=0;j<4;j++){
            const s=a.clone().lerp(back,.34+j*.083);
            body(s,s.clone().addScaledVector(d,1.4),r*1.055,j===0?nickel:graphite,.72,.96);
        }
        if(contact){
            const point=(t,y,z)=>a.clone().lerp(back,t).addScaledVector(top,y).addScaledVector(Z,z*r);
            body(point(.27,.44,.9),point(.93,.44,.9),r*.38,graphite,.61,.38,.81);
            body(point(.31,.44,.99),point(.91,.44,.99),r*.32,titanium,.64,.38,.8);
            for(let i=0;i<5;i++){
                const t=.52+i*.06;
                body(point(t,1.23,1.095),point(t+.056,-.27,1.095),.73,rubber);
            }
            disc(point(.405,.44,1.117),2.4,0,.6,nickel,18);
            disc(point(.405,.44,1.14),1.4,0,.38,rubber,6);
        }
    }
    build({body,disc,pin,cable,bone,pad});
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geometry.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
    geometry.setAttribute('finish',new T.Float32BufferAttribute(finish,2));
    geometry.setIndex(idx);
    const mesh=new T.Mesh(geometry,material);
    mesh.position.copy(at);parent.add(mesh);
    return mesh;
}

export function mechanism(material) {
    const root=new T.Group();
    const A=V(49,65,-2), B=V(87,82,-5), C=V(141,69,-7);
    const tip=link(root,V(0,0),material,({pad,pin})=>{
        pad(A,V(0,0),22,true);pin(A,19,1.18);
    });
    const middle=link(tip,A,material,({bone,pin})=>{
        bone(V(0,0),B,22,enamel,true);pin(B,27,1.03);
    });
    const proximal=link(middle,B,material,({bone,pin,cable})=>{
        bone(V(0,0),C,28,enamel,true);pin(C,36,1.15);
        cable([V(-6,-18,-7),V(24,-21,-7),V(99,14,-8),V(136,39,-12)],4,graphite);
        cable([V(-8,-18,-6),V(22,-18,-4),V(102,18,-4),V(138,44,-11)],1.65,brass);
    });
    const fingers=[
        [V(177,7,73),V(-62,-111,27),V(-122,-169,48),V(-156,-226,55),33],
        [V(17,-57,-46),V(-78,-170,0),V(-51,-277,8),V(15,-321,16),26],
        [V(63,-70,-100),V(-46,-159,-3),V(-22,-259,3),V(46,-286,9),23],
        [V(113,-67,-151),V(-18,-153,2),V(2,-224,5),V(65,-234,8),20]
    ];
    const palm=link(proximal,C,material,({body,disc,cable,pin})=>{
        const O=V(0,0),W=V(234,104,-29);
        body(V(37,-12,-36),W,91,graphite,.75,1.24,.94);
        // Overlapping dorsal plates follow the metacarpals. Leave the dark
        // tendon channel and its two retaining screws visible between them.
        const shell=(s,y=0,z=0)=>V(51+.895*s-.446*y,36+.446*s+.895*y,6-.069*s+z);
        body(shell(0),shell(203),63,graphite,.72,1.34,1.16);
        body(shell(9,31,3),shell(182,32,3),37,enamel,.64,2.32,1.12);
        body(shell(17,-26,6),shell(165,-29,6),22,titanium,.69,3.82,1.27);
        body(shell(26,-5,83),shell(163,-5,89),3.1,rubber);
        body(shell(26,-5,85),shell(163,-5,91),1.3,brass);
        for(const x of [30,153]){
            const p=shell(x,19,88+x*.04);
            disc(p,6.4,0,5,graphite);disc(p,4.6,3,2,nickel);disc(p,2.7,4.3,1,rubber,6);
        }
        for(let i=0;i<7;i++){
            const x=87+i*7;
            body(shell(x,55,75),shell(x+7,71,12),1.9,graphite);
        }
        body(V(9,3,38),V(211,72,60),35,titanium,.65,.67,1.56);
        body(O,V(189,110,38),34,enamel,.62,.89,1.31);
        for(let i=0;i<4;i++){
            const [p,,,,r]=fingers[i];
            body(p,V(178+i*12,60,-24-i*21),r*1.37,graphite,.63,1.1,1.25);
            pin(p,r*1.23);
            cable([p,V(p.x+59,p.y-21,p.z+6),V(196,7,-13),W],5,i===1?brass:rubber);
        }
        for(const [x,y,z] of [[58,52,68],[124,76,78],[195,126,76]]){
            disc(V(x,y,z),6,0,5,nickel);disc(V(x,y,z),3,3,3,rubber,6);
        }
        pin(W,69,1.24);
        const direction=V(.909,.417,-.025).normalize();
        const q=(s,y=0,z=0)=>W.clone().addScaledVector(direction,s).add(V(-.417*y,.909*y,z));
        body(q(0),q(1560),84,graphite,.86,1,1.36);
        for(let j=0;j<8;j++){
            body(q(51+j*10),q(57+j*10),87,j===6?brass:rubber);
        }
        body(q(136),q(1550),101,titanium,.71,1,1.34);
        body(q(165,52,32),q(1500,70,46),62,enamel,.57,1.29,1.32);
        body(q(170,-50,42),q(1500,-60,62),51,graphite,.6,1.2,1.36);
        for(const d of [143,153,207,214,386,397,408]){
            body(q(d),q(d+4),102+d*.025,d===153?brass:graphite,.77);
        }
    });
    const folded=fingers.map(([p,a,b,c,r],i)=>{
        const lower=link(palm,p,material,({bone,pin})=>{
            bone(V(0,0),a,r,i<2?enamel:titanium);pin(a,r*1.04);
        });
        const upper=link(lower,a,material,({bone,pin})=>{
            bone(V(0,0),b.clone().sub(a),r*.84);pin(b.clone().sub(a),r*.85);
        });
        const end=link(upper,b.clone().sub(a),material,({pad})=>pad(V(0,0),c.clone().sub(b),r*.79));
        return {lower,upper,end};
    });
    return {root,middle,proximal,palm,folded};
}
