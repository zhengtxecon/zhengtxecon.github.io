import * as T from 'https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.min.js';
import {mechanism} from './hand-mechanism.js';

const fingertips=[
    // Contact positions on the sculpted pads, in scene units.
    [1040,375,33,0], [1071,645,-47,-.53], [969,760,-114,-.79],
    [884,816,-136,-.96], [927,566,174,-.13]
];
const pivot=[1061,358,0];
const point=([x,y,z])=>new T.Vector3(x,-y,z);
// Plan in fingertip space. Preserve velocity when a new button interrupts a
// reach, with an outward arc that clears the other fingers on long moves.
function reachMotion() {
    const start=new T.Vector4(),tangent=new T.Vector4(),velocity=new T.Vector4();
    const pose=new T.Vector4(),last=new T.Vector4(),end=new T.Vector4();
    let key=null,began=0,duration=0,bow=0;
    function sample(position,angle,id,now,dt,still) {
        // Express rotation in equivalent travel at the knuckle.
        end.set(position.x,position.y,position.z,angle*160);
        if(key===null||still) {
            pose.copy(end);velocity.setScalar(0);duration=0;
        }else if(id!==key) {
            start.copy(pose);
            const distance=last.subVectors(end,start).length();
            duration=Math.min(.59,.125+.019*Math.sqrt(distance));
            began=now;
            tangent.copy(velocity).multiplyScalar(duration).clampLength(0,Math.min(380,distance*1.8));
            bow=Math.min(150,Math.max(0,Math.hypot(end.y-start.y,end.z-start.z)-48)*.33);
        }
        key=id;
        const u=duration?Math.min(1,(now-began)/duration):1;
        const blend=u*u*u*(10+u*(-15+6*u));
        const arc=16*u*u*(1-u)*(1-u)*bow;
        last.copy(pose);
        pose.lerpVectors(start,end,blend).addScaledVector(tangent,u*(1-u)**3*(1+3*u));
        pose.x+=arc;
        pose.z+=arc*.75;
        if(u>0)velocity.subVectors(pose,last).multiplyScalar(1/Math.max(.006,dt));
        return {pose,progress:u,turn:velocity.w/160};
    }
    return {sample,reset(){key=null;bow=0;tangent.setScalar(0);}};
}

// Exact critically damped joint response, independent of the refresh rate.
function joint(rate) {
    let x=0,v=0;
    return (goal,dt,still)=>{
        if(still){x=goal;v=0;return x;}
        const decay=Math.exp(-rate*dt),d=x-goal,s=v+rate*d;
        x=goal+(d+s*dt)*decay;
        v=(v-rate*s*dt)*decay;
        return x;
    };
}

// A dark studio with broad overhead softboxes, narrow edge strips and a
// warm bounce below the lens. Both materials see the same environment.
const studio=`
    uniform vec3 focus,ink;
    uniform float age,power,t;
    uniform sampler2D sky;
    uniform float studioReady;
    varying vec3 N,world,rest;
    float hash(vec2 p){
        vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
    }
    float strip(float v,float w,float blur){
        return 1.-smoothstep(w,w+blur,abs(v));
    }
    vec3 room(vec3 r,float b) {
        float s=r.y+.24*r.x-.09*r.z;
        float top=smoothstep(.1,.95,s);
        vec3 l=vec3(.008,.013,.019)+vec3(.15,.22,.29)*top;
        l+=vec3(1.7,2.15,2.65)*strip(s-.78,.081,b)*smoothstep(-.72,-.28,r.z);
        l+=vec3(2.2,2.3,2.38)*strip(s-.62,.009,.023+b)*smoothstep(-.28,.44,r.z);
        l+=vec3(1.1,1.54,1.96)*strip(r.x+.67+.09*r.y,.055,.026+b)*smoothstep(.09,.55,r.y+.4*r.z);
        l+=vec3(.86,.57,.34)*strip(s+.58,.035,.025+b)*smoothstep(-.64,.55,r.x);
        l+=vec3(.31,.39,.49)*strip(r.y-.23*r.x+.08,.048,.06+b)*smoothstep(.02,.55,-r.z);
        l+=vec3(1.6,1.84,2.1)*strip(r.x-.45+.19*r.y,.016,.015+b)*smoothstep(.12,.93,r.z);
        // Lat-long capture of the Cycles set in camera space. Decode the
        // 3.2 stops of headroom and prefilter reflections by surface finish.
        vec2 uv=vec2(atan(r.x,r.y+1.e-6)*.15915494,asin(clamp(r.z,-1.,1.))*.31830989)+.5;
        vec3 setLight=textureLod(sky,uv,clamp(1.+b*21.,1.,6.3)).rgb*9.19;
        return mix(l,l*.56+setLight*.53,studioReady);
    }
    vec3 grade(vec3 c){
        c=max(c,vec3(0.));
        c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
        float grain=(hash(floor(gl_FragCoord.xy))-.5)*.024;
        return pow(c,vec3(.49))*.96+grain;
    }
    vec3 contact(vec3 n,float diffusion) {
        vec3 d=focus-world;
        float len=length(d);
        vec3 l=d/max(1.,len);
        float bounce=.068+diffusion*max(dot(n,l),0.);
        float spec=pow(max(0.,dot(n,normalize(l+vec3(0.,0.,1.)))),24.);
        return ink*ink*power*(bounce+2.4*spec)/(1.+.00043*len*len);
    }
`;
const metalVertex=`
    attribute vec2 finish;
    varying vec2 surface;
    varying vec3 N,world,rest;
    void main(){
        surface=finish;rest=position;
        N=normalMatrix*normal;
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`;
const metalFragment=studio+`
    varying vec2 surface;
    uniform mat4 keyMatrix;
    uniform sampler2D shadowMapKey;
    float visibility(vec3 n){
        vec3 uv=(keyMatrix*vec4(world+n*1.25,1.)).xyz*.5+.5;
        if(any(lessThan(uv,vec3(0.)))||any(greaterThan(uv,vec3(1.))))return 1.;
        float sum=0.;
        vec2 d=vec2(.0016,.0003);
        for(int i=0;i<8;i++){
            vec2 offset=d*sqrt(float(i)+.5);
            float z=textureLod(shadowMapKey,uv.xy+offset,0.).r;
            sum+=smoothstep(-.0014,.0001,z-uv.z+.00068);
            d=mat2(-.73737,.67549,-.67549,-.73737)*d;
        }
        return sum*.125;
    }
    void main(){
        float m=surface.x;
        vec3 n=normalize(N);
        vec2 uv=vec2(rest.x+.45*rest.y,rest.y-.45*rest.x+.36*rest.z);
        float brushing=hash(floor(uv*vec2(.04,2.2)))-.5;
        float grit=hash(floor(uv*1.68))-.5;
        float patina=sin(uv.x*.17+.6*sin(uv.y*.55))*sin(uv.y*.22+rest.z*.21);
        float rough=m<.5?.17:m<1.5?.085:m<2.5?.048:m<3.5?.29:m<4.5?.045:.14;
        rough*=1.+.19*patina;
        n=normalize(n+rough*vec3(grit*.15,brushing*.26,0.));
        vec3 r=reflect(vec3(0.,0.,-1.),n);
        float edge=pow(1.-max(n.z,0.),3.);
        float key=max(0.,dot(n,vec3(-.54,.78,.32)));
        float lit=visibility(n);
        vec3 a=m<.5?vec3(.067,.082,.1):m<1.5?vec3(.45,.5,.55):m<2.5?vec3(.64,.33,.132):
               m<3.5?vec3(.026,.031,.035):m<4.5?vec3(.74,.78,.81):vec3(.84,.87,.97);
        float enamel=step(4.5,m);
        vec3 spec=mix(a,vec3(.29,.32,.34),enamel);
        vec3 c=room(r,rough)*(spec+edge*.32)*mix(.29,1.,lit);
        c+=vec3(.086,.137,.194)*pow(max(0.,dot(n,vec3(.78,.01,.625))),6.)*(.2+edge);
        c+=a*(.017+lit*key*.084+enamel*(.02+.21*key*lit));
        c+=vec3(.19,.32,.49)*edge*key*lit;
        c*=surface.y*(1.+brushing*.093+grit*.061+.068*patina);
        float falloff=1.-.68*smoothstep(65.,530.,length(world-focus));
        c*=falloff;
        c+=contact(n,.72)*(.6+.48*a);
        vec3 edgeInk=mix(vec3(.21,.42,1.),ink,.24);
        gl_FragColor=vec4(grade(c)+edgeInk*(.44*edge+.065*enamel),1.);
    }`;

// Smooth skin weights are authored on a single, watertight surface.
// Both faces use identical rotations, including the bends at the finger bases.
const weaveVertex=`
    uniform vec3 root[5];
    uniform float bend[5];
    attribute vec4 weight;
    attribute float thumb;
    varying vec3 N,world,rest;
    void main(){
        rest=position;
        vec3 v=position,n=normal;
        for(int i=0;i<5;i++){
            float w=i==4?thumb:weight[min(i,3)];
            vec2 d=position.xy-root[i].xy;
            float a=bend[i]*w*smoothstep(0.,126.,length(d));
            float s=sin(a),c=cos(a);
            mat2 rot=mat2(c,s,-s,c);
            v.xy+=rot*d-d;
            n.xy=rot*n.xy;
        }
        N=normalMatrix*n;
        world=(modelMatrix*vec4(v,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`;
// A family of travelling level sets on the skinned hand. The contours
// stay attached to the anatomy as the finger bones lift and relax.
const weaveFragment=`
    uniform float age,t,power,tension;
    uniform vec3 focus,ink;
    varying vec3 world,N,rest;
    float thread(float phase,float weight){
        float width=max(fwidth(phase),.012);
        float x=abs(fract(phase+.5)-.5);
        float a=1.-smoothstep(.0,width*weight,x);
        return mix(a,.16, smoothstep(.31,.75,width));
    }
    void main(){
        vec3 n=normalize(N);
        vec3 p=rest;
        float d=length(world-focus);
        float arrive=exp(-d*.005)*power;
        float pulse=exp(-pow(abs(d-age*1460.)/65.,2.))*exp(-age*2.);
        float s=p.x*.73+p.y*.68;
        float v=-p.x*.68+p.y*.73;
        float flow=sin(.013*s-t*.59+sin(v*.014))*.63+sin(.005*s+t*.28)*.37;
        float pull=exp(-d*.006)*(tension*18.+6.)*sin(d*.058-t*3.8);
        float z=p.z*.74+v*.58+flow*23.+16.*sin(.014*p.x+.012*p.z+t*.4);
        float phase=(z+pull+pulse*24.)/6.75-t*.27;
        float fibers=thread(phase,1.38);
        float bright=thread(phase/6.,1.94);
        float secondary=thread((s+flow*33.+p.z*.54)/19.-t*.09,.9);
        float glint=pow(max(0.,cos(.027*s-.105*z-t*2.2)),22.);
        float fringe=pow(1.-abs(n.z),2.6);
        float shade=.46+.54*max(0.,dot(n,normalize(vec3(-.22,.86,.62))));
        float gradient=.5+.5*sin(.008*s+.012*v-.6+t*.29);
        vec3 blue=mix(vec3(.32,.24,.98),vec3(.095,.89,1.),gradient);
        blue=mix(blue,vec3(.72,.44,.99),smoothstep(20.,170.,p.z)*.91);
        float dye=clamp(arrive*1.32+pulse*.8+tension*.18,0.,1.);
        vec3 silk=mix(blue,ink,dye);
        vec3 snow=mix(silk,vec3(1.),.58);
        vec3 c=vec3(.009,.013,.054)+silk*(.044+shade*.09+.14*fringe);
        c+=silk*shade*(fibers*.96+secondary*.09);
        c+=snow*(.39*bright+.36*fringe+.56*glint*fibers);
        c+=ink*(.5*arrive*arrive+.48*pulse);
        c+=snow*pow(fibers*secondary,2.)*.58;
        gl_FragColor=vec4(c,1.);
    }`;

function handGeometry(data) {
    // Vertex count, triangle count, signed sixteenth-unit XYZ, signed
    // normals, five normalized skin weights, then 16-bit triangle indices.
    const [n,count]=new Uint32Array(data,0,2);
    const v=new Int16Array(data,8,n*3),offset=8+n*6;
    const normals=new Int8Array(data,offset,n*3);
    const weights=new Uint8Array(data,offset+3*n,n*5);
    const p=new Float32Array(n*3),w=new Uint8Array(n*4),thumb=new Uint8Array(n);
    for(let i=0;i<n;i++){
        p[3*i]=v[3*i]/16-pivot[0];
        p[3*i+1]=v[3*i+1]/16+pivot[1];
        p[3*i+2]=v[3*i+2]/16;
        w.set(weights.subarray(5*i,5*i+4),4*i);
        thumb[i]=weights[5*i+4];
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(p,3));
    g.setAttribute('normal',new T.BufferAttribute(normals,3,true));
    g.setAttribute('weight',new T.BufferAttribute(w,4,true));
    g.setAttribute('thumb',new T.BufferAttribute(thumb,1,true));
    g.setIndex(new T.BufferAttribute(new Uint16Array(data,8+14*n,count*3),1));
    return g;
}

function field(uniforms) {
    const data=[];
    for(let i=0;i<2400;i++)data.push(Math.random(),Math.random(),Math.random());
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(data,3));
    const material=new T.ShaderMaterial({
        uniforms,transparent:true,blending:T.AdditiveBlending,depthTest:false,depthWrite:false,
        vertexShader:`
            uniform float t,age,ratio,power;
            uniform vec3 focus,ink;
            varying vec3 color;
            void main(){
                float u=position.x,a=position.y*6.283185,z=position.z;
                float wave=1.-exp(-5.*age);
                float arc=fract(u+t*(.06+z*.045));
                vec3 dir=vec3(cos(a),sin(a),z*2.-1.);
                vec3 p;
                float size,alpha;
                if(z<.46) {
                    float r=(7.+145.*arc*arc)*(.5+power*.65);
                    p=focus+normalize(vec3(cos(a+t),sin(a+t),sin(u*51.)))*r;
                    p.y+=arc*arc*54.;
                    alpha=(1.-arc)*(.11+.46*power);
                    size=1.+2.1*z;
                }else if(z<.82){
                    p=focus+normalize(dir)*wave*(95.+u*240.);
                    alpha=exp(-age*3.3)*(.11+u*.58);
                    size=1.+u*3.6;
                }else{
                    p=vec3(u*1830.-1100.,mod(position.y*1140.+t*8.,1140.)-650.,z*1400.-1230.);
                    size=1.15+pow(z,29.)*2.6;
                    alpha=.48*(.62+.38*sin(a*4.+t*.76));
                }
                color=mix(ink,vec3(.82,.94,1.),u)*alpha;
                gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
                gl_PointSize=max(1.,size*ratio);
            }`,
        fragmentShader:`
            varying vec3 color;
            void main(){gl_FragColor=vec4(color,1.-smoothstep(.03,.5,length(gl_PointCoord-.5)));}
        `
    });
    const points=new T.Points(geometry,material);
    points.frustumCulled=false;
    return points;
}

// Three tilted orbits share a focus between the fingertips.
// Project their front and back arcs separately using real depth testing.
function orrery(uniforms){
    const paths=new T.Group();
    const material=new T.ShaderMaterial({
        uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
        vertexShader:`
            uniform float t,age,tension,proximity,motif;
            uniform vec3 focus;
            attribute vec3 param;
            varying vec3 orbit;
            void main(){
                float u=param.x,id=param.y,edge=param.z;
                float angle=.42+id*1.91+.15*sin(t*.34+id)+motif*.21;
                float radius=(87.+id*42.)*(1.-.22*tension)*(.28+.72*proximity);
                radius*=1.+.88*(1.-exp(-age*4.))*exp(-age*2.4);
                float tilt=.31+.16*sin(t*.39+.73+id*2.);
                vec2 p=vec2(cos(u),sin(u)*tilt)*radius;
                vec2 norm=normalize(vec2(cos(u)*tilt,sin(u)));
                p+=norm*edge*7.;
                p=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p;
                vec3 q=focus+vec3(p,sin(u)*radius*.91);
                orbit=vec3(u,id,edge);
                gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
            }`,
        fragmentShader:`
            uniform float t,age,tension,proximity,ratio,motif;
            uniform vec3 ink;
            varying vec3 orbit;
            void main(){
                float u=orbit.x,id=orbit.y;
                float head=t*(.45+.19*id)*(id>1.5?-1.:1.)+id*2.638+motif;
                float d=mod(head-u+3.14159,6.283185)-3.14159;
                float speed=id>1.5?-1.:1.;
                float trail=exp(-abs(d)*2.1)*smoothstep(-.03,.09,d*speed);
                float dash=step(.76,fract(u*15.2789));
                float line=1.-smoothstep(0.,.16/max(.38,ratio),abs(orbit.z));
                float bead=length(vec2(d*(11.+id*5.),orbit.z));
                float satellite=1.-smoothstep(.16,.38,bead);
                float glow=exp(-bead*3.);
                vec3 color=mix(ink,vec3(.62,.82,1.),id*.33);
                float light=(.26+.22*dash+.54*trail)*line+.64*glow+satellite;
                gl_FragColor=vec4((color*light+vec3(.74)*satellite)*proximity,1.);
            }`
    });
    const param=[],index=[];
    for(let i=0;i<3;i++){
        for(let k=0;k<=240;k++){
            const j=param.length/3;
            for(const sign of [-1,1])param.push(k*Math.PI/120,i,sign);
            if(k<240)index.push(j,j+2,j+1,j+1,j+2,j+3);
        }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('param',new T.Float32BufferAttribute(param,3));
    g.setAttribute('position',g.attributes.param);
    g.setIndex(index);
    const rings=new T.Mesh(g,material);
    material.side=T.DoubleSide;material.forceSinglePass=true;
    rings.frustumCulled=false;
    paths.add(rings);
    return paths;
}

function light(uniforms) {
    return new T.Mesh(new T.PlaneGeometry(480,480),new T.ShaderMaterial({
        uniforms,transparent:true,blending:T.AdditiveBlending,depthTest:false,depthWrite:false,
        vertexShader:`
            varying vec2 st;
            void main(){
                st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
            }`,
        fragmentShader:`
            varying vec2 st;
            uniform vec3 ink;
            uniform float power,t,age,tension,proximity,motif;
            void main(){
                vec2 p=(st-.5)*480.;
                float r=length(p);
                float a=atan(p.y,p.x+1.e-5);
                float burst=exp(-age*6.);
                float glow=.26*exp(-r*.025)+.72*exp(-r*.11);
                float intensity=4.+floor(motif+.5);
                float corona=pow(abs(cos((a+t*.18)*intensity)),14.);
                float star=pow(abs(cos((a+.29)*2.)),52.);
                float sun=1.-smoothstep(4.,7.8+sin(t*1.9),r);
                float spokes=(corona*.62+star)*exp(-r*.058)*proximity;
                float wave=exp(-abs(r-age*540.)*.33)*burst;
                vec3 c=ink*(glow+spokes+wave)*power;
                c+=vec3(1.,.98,.88)*(sun+.73*star*exp(-r*.084)+burst*exp(-r*.036));
                gl_FragColor=vec4(c,1.);
            }`
    }));
}

function atmosphere(uniforms) {
    const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
        uniforms,depthTest:false,depthWrite:false,
        vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,1.,1.);}`,
        fragmentShader:`
            varying vec2 st;
            uniform vec2 sunPosition;
            uniform vec3 ink;
            uniform float t,tension;
            void main(){
                vec2 p=st-sunPosition;
                float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5;
                vec3 bg=vec3(.018,.023,.063);
                bg+=vec3(.024,.06,.125)*exp(-dot(p,p)*5.);
                bg+=vec3(.066,.026,.107)*exp(-abs(p.x*.86+p.y*.39+.23)*5.);
                bg+=ink*exp(-length(p)*9.)*(.067+.095*tension);
                float vignette=clamp(1.-1.05*dot(st-.5,st-.5),.45,1.);
                gl_FragColor=vec4(bg*vignette+grain*.025,1.);
            }`
    }));
    mesh.renderOrder=-10;mesh.frustumCulled=false;
    return mesh;
}

export function sculpture(renderer,stage,signal,wake,reduced,choose) {
    const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,1,5000);
    camera.position.z=2000;
    // Display-referred colours for the five navigation destinations.
    const tones=['#ffb453','#61eaff','#c29bff','#ff7695','#83f8b0'];
    const palette=tones.map(hex=>new T.Color(hex).convertLinearToSRGB());
    const shadow=new T.WebGLRenderTarget(1024,1024,{depthTexture:new T.DepthTexture(1024,1024)});
    const key=new T.OrthographicCamera(-495,495,495,-495,40,2260);
    key.layers.set(2);
    const depthOnly=new T.MeshDepthMaterial({colorWrite:false});
    const keyTarget=new T.Vector3(),keyOffset=new T.Vector3(-594,858,352);
    const base=point(pivot);
    const roots=[[751,525,4],[827,547,-61],[824,603,-114],[761,690,-118],[722,675,103]].map(a=>point(a).sub(base));
    const uniforms={
        focus:{value:new T.Vector3()},power:{value:1},age:{value:8},t:{value:0},ratio:{value:1},
        ink:{value:palette[0].clone()},motif:{value:0},proximity:{value:1},
        sunPosition:{value:new T.Vector2()},tension:{value:0},
        root:{value:roots},bend:{value:new Float32Array(5)},
        sky:{value:null},studioReady:{value:0},
        keyMatrix:{value:new T.Matrix4()},shadowMapKey:{value:shadow.depthTexture}
    };
    const sky=new T.TextureLoader().load(new URL('../images/hand-studio.webp',import.meta.url).href,()=>{
        if(signal.aborted)return;
        uniforms.sky.value=sky;uniforms.studioReady.value=1;wake();
    });
    sky.colorSpace=T.SRGBColorSpace;
    sky.wrapS=T.RepeatWrapping;
    const human=new T.Group();
    const weave=new T.ShaderMaterial({uniforms,vertexShader:weaveVertex,fragmentShader:weaveFragment});
    const steel=new T.ShaderMaterial({uniforms,vertexShader:metalVertex,fragmentShader:metalFragment});
    const {root:robot,middle,proximal,palm,folded}=mechanism(steel);
    robot.traverse(part=>part.layers.enable(2));
    scene.add(human,robot);
    let skin;
    fetch(new URL('../data/glass-hand.json',import.meta.url),{signal})
        .then(response=>{
            if(!response.ok)throw Error('Glass hand mesh: '+response.status);
            return response.json();
        }).then(({mesh})=>{
            const bytes=Uint8Array.from(atob(mesh),c=>c.charCodeAt(0));
            const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
            return new Response(stream).arrayBuffer();
        }).then(data=>{
            if(signal.aborted)return;
            skin=new T.Mesh(handGeometry(data),weave);
            human.add(skin);
            stage.classList.add('hand-ready');wake();
        }).catch(error=>{
            if(signal.aborted)return;
            console.error(error);stage.classList.add('hand-unavailable');
        });
    const digits=roots.map((root,i)=>({
        tip:point(fingertips[i]).sub(base).sub(root),flex:joint(15+i)
    }));
    const axis=new T.Vector3(0,0,1);
    const curled=folded.map((part,i)=>({...part,flex:joint(13-i*1.5)}));
    const reach=reachMotion(),wrist=joint(16),luminance=joint(21);
    const glowOffset=new T.Vector3();
    const starTarget=new T.Vector3(),flight=new T.Vector3();
    const chord=joint(14),orbit=joint(12),attraction=joint(13);
    const spark=light(uniforms);
    scene.add(atmosphere(uniforms),orrery(uniforms),field(uniforms),spark);
    const local=fingertips.map(p=>point(p).sub(base));
    const target=new T.Vector3(),screen=new T.Vector3(),pointer=new T.Vector2();
    const buttons=Array.from(stage.querySelectorAll('.city-dots button'));
    buttons.slice(1).forEach((b,i)=>b.style.setProperty('--tone',tones[i]));
    const on=(el,name,fn)=>el.addEventListener(name,fn,{signal});
    let w,h,scale,cx,cy,drag,hover=0,armed=0,arrived=null;
    let yaw=0,pitch=0,releaseTimer,previousTime,starHit=false,pluck=-10;
    function resize(){
        w=stage.clientWidth;h=stage.clientHeight;
        const compact=w/h<=1.05||w<=680;
        scale=compact?Math.min(w/1080,h/1420):Math.min(Math.max(h/934,w/1680),h/821,w/1330);
        cx=w*(compact ? .517 : .694);
        cy=h*(compact ? .226 : .36);
        camera.left=-cx/scale;camera.right=(w-cx)/scale;
        camera.top=cy/scale;camera.bottom=(cy-h)/scale;
        camera.updateProjectionMatrix();camera.updateMatrixWorld();
        uniforms.ratio.value=scale*renderer.getPixelRatio();
    }
    resize();

    function highlight(i){
        clearTimeout(releaseTimer);releaseTimer=undefined;
        if(armed||i===hover)return;
        hover=i;
        stage.style.setProperty('--tone',tones[(i||1)-1]);
        buttons.forEach((b,j)=>b.classList.toggle('linked',i>0&&i===j));
        stage.classList.toggle('over-hand',!!i);
        wake();
    }
    function relax(){
        if(!hover||armed||releaseTimer)return;
        releaseTimer=setTimeout(()=>highlight(0),105);
    }
    signal.addEventListener('abort',()=>clearTimeout(releaseTimer),{once:true});
    function near(e) {
        starHit=false;
        if(stage.dataset.chapter!=='index'||stage.inert||e.target.closest('button,dialog,a,nav'))return 0;
        const bounds=stage.getBoundingClientRect();
        pointer.set(e.clientX-bounds.left,e.clientY-bounds.top);
        let best=0,distance=Math.max(21,scale*58);
        local.forEach((v,j)=>{
            screen.copy(v).applyQuaternion(human.quaternion).add(human.position);
            const d=Math.hypot(cx+screen.x*scale-pointer.x,cy-screen.y*scale-pointer.y);
            if(d<distance){distance=d;best=j+1;}
        });
        const star=uniforms.focus.value;
        const gap=Math.hypot(cx+star.x*scale-pointer.x,cy-star.y*scale-pointer.y);
        starHit=gap<Math.max(13,scale*24)&&gap<distance;
        return best;
    }
    buttons.forEach((btn,i)=>{
        const preview=()=>{if(stage.dataset.chapter==='index')highlight(i);};
        on(btn,'pointerenter',preview);on(btn,'focus',preview);
        on(btn,'pointerleave',relax);on(btn,'blur',relax);
    });
    on(stage,'pointermove',e=>{
        if(!e.isPrimary||stage.dataset.chapter!=='index')return;
        if(drag) {
            const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
            if(Math.hypot(dx,dy)>9)drag.moved=true;
            if(drag.moved&&drag.star){
                const hit=near(e);
                if(hit&&hit!==hover)pluck=performance.now()*.001;
                highlight(hit);
                stage.classList.add('tuning');
                wake();
            }else if(drag.moved){
                highlight(0);
                yaw=T.MathUtils.clamp(dx/w*.76,-.17,.17);
                pitch=T.MathUtils.clamp(dy/h*.7,-.11,.11);
                wake();
            }
        }else if(!e.target.closest('.city-dots')){
            const i=near(e);
            stage.classList.toggle('near-star',starHit);
            if(starHit&&!hover)return;
            if(i)highlight(i);else relax();
        }else stage.classList.remove('near-star');
    });
    on(stage,'pointerdown',e=>{
        if(armed||stage.dataset.chapter!=='index'||stage.inert||e.button||!e.isPrimary||e.target.closest('button,dialog,a,nav'))return;
        const i=near(e);
        drag={id:e.pointerId,x:e.clientX,y:e.clientY,i:starHit?0:i,star:starHit||!!i};
        stage.setPointerCapture(e.pointerId);
        if(!starHit)highlight(i);
    });
    function release(e) {
        if(drag?.id!==e.pointerId)return;
        const tap=e.type==='pointerup'&&!drag.moved&&drag.i;
        if(drag.star&&!tap)pluck=performance.now()*.001;
        stage.classList.remove('tuning','near-star');
        drag=null;
        if(tap)choose(tap);
        else highlight(0);
        wake();
    }
    for(const type of ['pointerup','pointercancel','lostpointercapture'])on(stage,type,release);
    on(stage,'pointerleave',relax);

    function activate(i){
        if(armed===i)return;
        armed=0;
        highlight(i);
        armed=i;arrived=null;
        uniforms.age.value=8;
        wake();
    }
    function reset(){
        armed=0;arrived=null;drag=null;previousTime=undefined;
        stage.classList.remove('tuning','near-star');
        pluck=-10;
        uniforms.age.value=8;highlight(0);reach.reset();
    }
    function render(time,dt,mouse,intro){
        const now=performance.now()*.001,still=reduced.matches;
        const resetPose=previousTime===undefined||still;
        const elapsed=resetPose?dt:Math.max(0,now-previousTime);
        previousTime=now;
        const t=still?0:time;
        const follow=still?1:1-Math.exp(-dt*7);
        if(!drag){yaw*=1-follow*.53;pitch*=1-follow*.53;}
        human.rotation.x+=((still?0:pitch+mouse.y*.064)-human.rotation.x)*follow;
        human.rotation.y+=((still?0:yaw+mouse.x*.084)-human.rotation.y)*follow;
        const j=(armed||hover||1)-1;
        const age=arrived===null?8:now-arrived;
        const press=age<.32?Math.sin(Math.PI*age/.32)**2:0;
        const recoil=arrived===null?0:T.MathUtils.smoothstep(age,.28,.68);
        human.position.set(-intro*33-press*2,still?0:Math.sin(t*.86)*2.6-intro*23,0);
        // Lift the chosen finger from its base. Neighbours relax slightly.
        // Use the very same displaced points for lighting, picking and contact.
        digits.forEach(({tip,flex},i)=>{
            const idle=still?0:.006*Math.sin(t*1.04+i*.67);
            const lift=i===j&&hover ? (armed ? .062 : .047)*(1-recoil)-press*.026 : 0;
            const relaxOther=hover&&i!==j?-.009:0;
            const bend=flex(lift+idle+relaxOther,elapsed,resetPose);
            uniforms.bend.value[i]=bend;
            local[i].copy(tip).applyAxisAngle(axis,bend).add(roots[i]);
        });
        target.copy(local[j]).applyQuaternion(human.quaternion).add(human.position);
        const angle=fingertips[j][3];
        const gap=armed?recoil*40:hover?27:57+Math.sin(t*1.13)*4+intro*50;
        const approach=.61+angle;
        const destination=screen.copy(target);
        destination.x+=Math.cos(approach)*gap;
        destination.y+=Math.sin(approach)*gap;
        const {pose,progress,turn}=reach.sample(destination,angle,armed?-armed:hover,now,elapsed,still);
        robot.position.set(pose.x,pose.y,pose.z);
        robot.rotation.order='ZXY';
        robot.rotation.z=pose.w/160;
        robot.rotation.x=.28;
        const k=still?1:1-Math.exp(-dt*8);
        robot.rotation.y+=((.32+(still?0:mouse.x*.11))-robot.rotation.y)*(resetPose?1:k);
        const lag=T.MathUtils.clamp(-turn*.041,-.115,.115);
        const flexion=wrist(lag+.026*press,elapsed,resetPose);
        middle.rotation.z=flexion*.58;
        proximal.rotation.z=flexion*.42;
        palm.rotation.z=-robot.rotation.z*.33+flexion*.6;
        palm.rotation.x=.14;
        curled.forEach(({lower,upper,end,flex},i)=>{
            const curl=(i===0 ? -.52 : 1)*(hover ? .044 : 0)+lag*.69+press*.048;
            const angle=flex(curl,elapsed,resetPose);
            lower.rotation.z=angle*.5+(i===0?-.14:.055*i);
            upper.rotation.z=angle*.68+(i===0?-.16:.14*i);
            end.rotation.z=angle*.37+(i===0?0:.09*i);
        });
        if(armed&&arrived===null&&progress===1){
            arrived=now;
        }
        // Keep the glow on the moving titanium tip until the last few cm.
        const distance=robot.position.distanceTo(target);
        const playing=drag?.star&&drag.moved;
        const close=playing?1:1-T.MathUtils.smoothstep(distance,30,105);
        const focus=uniforms.focus.value;
        // Smooth the offset, not the world position. The light can settle
        // between the tips without detaching or jumping on a target change.
        screen.subVectors(target,robot.position).multiplyScalar(close*.5);
        glowOffset.lerp(screen,resetPose?1:1-Math.exp(-elapsed*26));
        starTarget.copy(robot.position).add(glowOffset);
        if(playing){
            starTarget.set((pointer.x-cx)/scale,(cy-pointer.y)/scale,hover?target.z:60);
            if(hover)starTarget.lerp(target,.17);
            flight.copy(starTarget).sub(robot.position).sub(glowOffset);
        }else{
            flight.multiplyScalar(resetPose?0:Math.exp(-elapsed*10));
            starTarget.add(flight);
        }
        focus.copy(starTarget);
        spark.position.copy(focus);
        uniforms.sunPosition.value.set((cx+focus.x*scale)/w,1.-(cy-focus.y*scale)/h);
        uniforms.ink.value.lerp(palette[j],resetPose?1:1-Math.exp(-elapsed*9));
        uniforms.tension.value=chord(hover?1:0,elapsed,resetPose);
        uniforms.motif.value=orbit(j,elapsed,resetPose);
        uniforms.proximity.value=attraction(close,elapsed,resetPose);
        const power=.23+close*(hover?1.05:1.01)+press*.53;
        uniforms.power.value=luminance(power,elapsed,resetPose);
        uniforms.t.value=t;
        uniforms.age.value=arrived===null?(still||armed?8:Math.min(8,now-pluck)):now-arrived;
        palm.getWorldPosition(keyTarget);
        key.position.copy(keyTarget).add(keyOffset);
        key.lookAt(keyTarget);key.updateMatrixWorld();
        uniforms.keyMatrix.value.multiplyMatrices(key.projectionMatrix,key.matrixWorldInverse);
        scene.overrideMaterial=depthOnly;
        renderer.setRenderTarget(shadow);
        renderer.render(scene,key);
        scene.overrideMaterial=null;
        renderer.setRenderTarget(null);
        renderer.render(scene,camera);
        return arrived!==null&&now-arrived>.265?armed:0;
    }
    function dispose(){
        scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
        sky.dispose();shadow.dispose();depthOnly.dispose();
    }
    return {render,resize,dispose,activate,reset};
}
