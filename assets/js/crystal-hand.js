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
    uniform vec3 focus;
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
        return vec3(1.,.43,.115)*power*(bounce+2.4*spec)/(1.+.00043*len*len);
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
               m<3.5?vec3(.026,.031,.035):m<4.5?vec3(.74,.78,.81):vec3(.57,.6,.61);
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
        gl_FragColor=vec4(grade(c),1.);
    }`;

// Smooth skin weights are authored on a single, watertight glass surface.
// Both faces use identical rotations, including the bends at the finger bases.
const glassVertex=`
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
const backFragment=`
    varying vec3 N,world;
    void main(){
        gl_FragColor=vec4(normalize(N)*.5+.5,clamp((world.z+400.)/800.,0.,1.));
    }`;
const glassFragment=studio+`
    uniform sampler2D back;
    uniform sampler2D caustic;
    uniform float glassReady;
    uniform vec2 resolution;
    uniform float scale;
    // Shallow folds across the digital joints, expressed in the local
    // tangent of each knuckle rather than locked to the camera.
    float fold(vec2 p,vec2 axis){
        vec2 d=vec2(dot(p,axis),dot(p,vec2(-axis.y,axis.x)));
        float x=d.x+.007*d.y*d.y+.47*sin(d.y*.23);
        float crease=sin(x*.93)*exp(-.036*x*x);
        return crease*(1.-smoothstep(12.,30.,abs(d.y)));
    }
    void main(){
        vec3 n=normalize(N);
        // Engraved ridges follow the pad in its unbent coordinates.
        vec2 pad=rest.xy-vec2(-67.,-35.);
        pad=mat2(.94,-.342,.342,.94)*pad;
        float etch=length(vec2(.68*pad.x,pad.y+.002*pad.x*pad.x));
        float line=sin(etch*1.85+.16*pad.x+sin(.12*pad.y));
        float printMask=(1.-smoothstep(14.,28.,etch))*smoothstep(24.,46.,rest.z);
        n=normalize(n+vec3(.042,.061,0.)*line*printMask);
        vec2 hand=rest.xy+vec2(1061.,-358.);
        float folds=fold(hand-vec2(866.,-439.),vec2(.88,.48))
                   +fold(hand-vec2(954.,-404.),vec2(.94,.34))
                   +fold(hand-vec2(904.,-537.),vec2(.94,-.34))
                   +fold(hand-vec2(995.,-588.),vec2(.7,-.71))
                   +fold(hand-vec2(946.,-692.),vec2(.38,-.92))
                   +fold(hand-vec2(867.,-746.),vec2(.37,-.93))
                   +fold(hand-vec2(829.,-606.),vec2(.94,.34));
        vec2 nail=mat2(.91,-.415,.415,.91)*(hand-vec2(885.,-584.));
        vec2 corner=abs(nail)-vec2(18.,10.);
        float rim=length(max(corner,vec2(0.)))+min(max(corner.x,corner.y),0.)-9.;
        float cuticle=exp(-rim*rim*.27)*smoothstep(152.,185.,rest.z);
        n=normalize(n+vec3(.075,.037,0.)*folds+vec3(nail*.005,0.)*cuticle);
        n=normalize(n+vec3(sin(.127*rest.x+.44*sin(.44*rest.y)),sin(rest.y*.18+rest.z*.12),0.)*.009);
        vec2 uv=gl_FragCoord.xy/resolution;
        vec4 exitFace=texture2D(back,uv);
        float thickness=clamp(world.z-(exitFace.a*800.-400.),0.,330.);
        vec3 ray=refract(vec3(0.,0.,-1.),n,.68);
        vec2 shift=ray.xy*thickness*.68*scale/resolution;
        vec4 other=texture2D(back,uv+shift);
        vec3 b=normalize(mix(exitFace,other,step(.001,other.a)).rgb*2.-1.);
        vec3 outRay=refract(ray,-b,1.47);
        float tir=1.-step(.01,length(outRay));
        vec3 inner=reflect(ray,b);
        vec3 r=reflect(vec3(0.,0.,-1.),n);
        float edge=pow(1.-clamp(n.z,0.,1.),3.);
        float fresnel=.057+.86*edge;
        vec3 fog=exp(-thickness*vec3(.009,.005,.0038));
        vec3 through=mix(vec3(.022,.054,.076),vec3(.004,.011,.019),smoothstep(0.,235.,thickness));
        through+=room(outRay,.055)*.21*(1.-tir);
        through+=room(inner,.041)*(.12+tir*.61);
        vec3 c=through*fog+vec3(.007,.017,.026)*(1.-fog);
        c=mix(c,room(r,.025),fresnel);
        // The internal light field is baked on this sculpt at rest. Project
        // in bind coordinates, keeping Fresnel, occlusion and contact live.
        vec2 filmUV=(hand-vec2(113.,-1066.))/vec2(1024.,768.);
        vec3 bounce=texture2D(caustic,filmUV).rgb;
        float mask=smoothstep(0.,.075,min(filmUV.x,filmUV.y))*glassReady;
        c=mix(c,c*.56+bounce*(.49+.4*max(n.z,0.)),mask);
        c+=vec3(.12,.22,.31)*edge*(.55+.45*n.y);
        c+=.018*printMask*(1.+line)+.034*cuticle;
        c+=vec3(.04,.067,.082)*smoothstep(175.,196.,rest.z)*(1.-smoothstep(-5.,0.,rim));
        c*=1.-.52*smoothstep(96.,650.,length(world-focus));
        c+=contact(n,1.12);
        float dist=length(world-focus);
        float wave=exp(-pow(abs(dist-age*530.)/44.,2.))*exp(-age*3.);
        // The moving amber source lights the same ridges as the studio.
        float ridges=dot(bounce,vec3(.22,.68,.1))*mask;
        c+=vec3(1.,.46,.145)*(.12+.72*edge+tir*.33+1.62*ridges)*(wave*.69+power*exp(-dist*.011));
        // Faint tool marks in the optical casting catch grazing light.
        float fleck=hash(floor((rest.xy+rest.z*.31)*1.2));
        c+=smoothstep(.996,.9999,fleck)*.075*(1.+edge);
        gl_FragColor=vec4(grade(c),1.);
    }`;

function glassGeometry(data) {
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
    for(let i=0;i<1150;i++)data.push(Math.random(),Math.random(),Math.random());
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(data,3));
    const material=new T.ShaderMaterial({
        uniforms,transparent:true,blending:T.AdditiveBlending,depthTest:false,depthWrite:false,
        vertexShader:`
            uniform float t,age,ratio,power;
            uniform vec3 focus;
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
                    alpha=(1.-arc)*(.1+.36*power);
                    size=1.+2.1*z;
                }else if(z<.82){
                    p=focus+normalize(dir)*wave*(95.+u*240.);
                    alpha=exp(-age*3.3)*(.11+u*.58);
                    size=1.+u*3.6;
                }else{
                    p=vec3(u*1830.-1100.,mod(position.y*1140.+t*8.,1140.)-650.,z*1400.-1230.);
                    size=1.1+pow(z,29.)*10.;
                    alpha=.21*(.62+.38*sin(a*4.+t*.76));
                }
                color=mix(vec3(1.,.53,.12),vec3(1.,.87,.57),u)*alpha;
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
            uniform float power,t,age;
            void main(){
                vec2 p=(st-.5)*480.;
                float r=length(p);
                float burst=exp(-age*4.);
                float ring=exp(-r*r*.11);
                float glow=exp(-r*.024)*.29+exp(-r*.135)*.86+.7*ring;
                float flare=exp(-abs(p.y)*.48-abs(p.x)*.012)*(.13*power+burst);
                vec3 amber=vec3(1.,.62,.3);
                gl_FragColor=vec4(amber*glow*power+vec3(1.,.88,.62)*(flare+ring*.35+burst*exp(-r*.041)),1.);
            }`
    }));
}

function atmosphere() {
    const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
        depthTest:false,depthWrite:false,
        vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,1.,1.);}`,
        fragmentShader:`
            varying vec2 st;
            void main(){
                vec2 p=st-vec2(.66,.56);
                float beam=st.x-st.y*.42;
                float shaft=exp(-pow(abs(beam-.35)*5.,2.))*(.62+.38*st.y);
                float haze=exp(-dot(p,p)*6.);
                float grain=fract(sin(dot(gl_FragCoord.xy,vec2(17.36,77.28)))*43912.34)-.5;
                vec3 bg=vec3(.009,.023,.034)+vec3(.038,.086,.12)*haze;
                bg+=vec3(.063,.111,.141)*shaft*(.84+.105*sin(beam*63.)+.031*sin(beam*179.));
                bg+=vec3(.026,.062,.076)*exp(-abs(beam-.42)*19.)*st.y;
                gl_FragColor=vec4(bg+grain*.018,1.);
            }`
    }));
    mesh.renderOrder=-10;mesh.frustumCulled=false;
    return mesh;
}


// A small aperture pass places focus at the meeting point. The depth buffer
// also occludes grazing light in the gaps between neighbouring metal parts.
function lens(uniforms,camera) {
    const frame=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1)});
    const screen=new T.Scene();
    const centre=new T.Vector3();
    const material=new T.ShaderMaterial({
        depthTest:false,depthWrite:false,
        uniforms:{frame:{value:frame.texture},depthMap:{value:frame.depthTexture},
            resolution:uniforms.resolution,scale:uniforms.scale,centre:{value:centre},
            range:{value:camera.far-camera.near}},
        vertexShader:`
            varying vec2 st;
            void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}
        `,
        fragmentShader:`
            uniform sampler2D frame,depthMap;
            uniform vec2 resolution;
            uniform vec3 centre;
            uniform float scale,range;
            varying vec2 st;
            void main(){
                vec3 c=texture2D(frame,st).rgb;
                float depth=texture2D(depthMap,st).r;
                float radial=length((st-centre.xy)*resolution)/scale;
                float dz=abs(depth-centre.z)*range;
                float defocus=smoothstep(58.,458.,dz*.82+radial*.63);
                float radius=.51+scale*2.64*defocus;
                vec2 offset=vec2(.0,1.);
                vec3 acc=c*1.5;
                float shadow=0.;
                bool model=depth<.999;
                if(model||max(c.r,c.b)>.06){
                    for(int i=0;i<12;i++){
                        offset=mat2(-.73737,.67549,-.67549,-.73737)*offset;
                        float d=sqrt((float(i)+.5)/12.);
                        vec2 dp=offset*d/resolution;
                        acc+=textureLod(frame,st+dp*radius,0.).rgb;
                        if(model){
                            float occluder=textureLod(depthMap,st+dp*scale*20.,0.).r;
                            float delta=(depth-occluder)*range;
                            shadow+=smoothstep(5.,28.,delta)*(1.-smoothstep(42.,142.,delta));
                        }
                    }
                    c=acc/13.5;
                    c*=exp(-.105*shadow);
                }
                vec2 v=st-vec2(.58,.52);
                c*=1.-.53*dot(v,v);
                float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5;
                gl_FragColor=vec4(c+grain*.018,1.);
            }
        `
    });
    const quad=new T.Mesh(new T.PlaneGeometry(2,2),material);
    quad.frustumCulled=false;screen.add(quad);
    return {
        resize(w,h){frame.setSize(w,h);},
        draw(renderer,scene){
            centre.copy(uniforms.focus.value).project(camera).multiplyScalar(.5).addScalar(.5);
            renderer.setRenderTarget(frame);
            renderer.render(scene,camera);
            renderer.setRenderTarget(null);
            renderer.render(screen,camera);
        },
        dispose(){frame.dispose();quad.geometry.dispose();material.dispose();}
    };
}

export function sculpture(renderer,stage,signal,wake,reduced,choose) {
    const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,1,5000);
    camera.position.z=2000;
    const back=new T.WebGLRenderTarget(1,1);
    const shadow=new T.WebGLRenderTarget(1024,1024,{depthTexture:new T.DepthTexture(1024,1024)});
    const key=new T.OrthographicCamera(-495,495,495,-495,40,2260);
    key.layers.set(2);
    const depthOnly=new T.MeshDepthMaterial({colorWrite:false});
    const keyTarget=new T.Vector3(),keyOffset=new T.Vector3(-594,858,352);
    const base=point(pivot);
    const roots=[[751,525,4],[827,547,-61],[824,603,-114],[761,690,-118],[722,675,103]].map(a=>point(a).sub(base));
    const uniforms={
        focus:{value:new T.Vector3()},power:{value:1},age:{value:8},t:{value:0},ratio:{value:1},
        back:{value:back.texture},resolution:{value:new T.Vector2()},scale:{value:1},
        root:{value:roots},bend:{value:new Float32Array(5)},
        sky:{value:null},caustic:{value:null},studioReady:{value:0},glassReady:{value:0},
        keyMatrix:{value:new T.Matrix4()},shadowMapKey:{value:shadow.depthTexture}
    };
    // These optical maps refine the live shaders progressively, so the
    // chapter controls need not wait on either image before accepting input.
    const loader=new T.TextureLoader();
    function loadLight(path,name,ready){
        const texture=loader.load(new URL(path,import.meta.url).href,()=>{
            if(signal.aborted)return;
            uniforms[name].value=texture;
            uniforms[ready].value=1;
            wake();
        },undefined,()=>{if(!signal.aborted)console.warn('Lighting texture unavailable',name);});
        texture.colorSpace=T.SRGBColorSpace;
        texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
        if(name==='sky')texture.wrapS=T.RepeatWrapping;
        return texture;
    }
    const sky=loadLight('../images/hand-studio.webp','sky','studioReady');
    const caustic=loadLight('../images/glass-optics.webp','caustic','glassReady');
    const optics=lens(uniforms,camera);
    const human=new T.Group();
    const glass=new T.ShaderMaterial({uniforms,vertexShader:glassVertex,fragmentShader:glassFragment});
    const rear=new T.ShaderMaterial({uniforms,vertexShader:glassVertex,fragmentShader:backFragment,side:T.BackSide});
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
            skin=new T.Mesh(glassGeometry(data),glass);
            skin.layers.enable(1);human.add(skin);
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
    const screenColor=new T.Color();
    const spark=light(uniforms);
    scene.add(atmosphere(),field(uniforms),spark);
    const local=fingertips.map(p=>point(p).sub(base));
    const target=new T.Vector3(),screen=new T.Vector3(),pointer=new T.Vector2();
    const buttons=Array.from(stage.querySelectorAll('.city-dots button'));
    const on=(el,name,fn)=>el.addEventListener(name,fn,{signal});
    let w,h,scale,cx,cy,drag,hover=0,armed=0,arrived=null;
    let yaw=0,pitch=0,releaseTimer,previousTime;
    function resize(){
        w=stage.clientWidth;h=stage.clientHeight;
        const compact=w/h<=1.05||w<=680;
        scale=compact?Math.min(w/1080,h/1420):Math.min(Math.max(h/934,w/1680),h/821,w/1330);
        cx=w*(compact ? .517 : .694);
        cy=h*(compact ? .226 : .36);
        camera.left=-cx/scale;camera.right=(w-cx)/scale;
        camera.top=cy/scale;camera.bottom=(cy-h)/scale;
        camera.updateProjectionMatrix();camera.updateMatrixWorld();
        uniforms.ratio.value=uniforms.scale.value=scale*renderer.getPixelRatio();
        const size=renderer.getDrawingBufferSize(uniforms.resolution.value);
        back.setSize(Math.ceil(size.x*.8),Math.ceil(size.y*.8));
        optics.resize(size.x,size.y);
    }
    resize();

    function highlight(i){
        clearTimeout(releaseTimer);releaseTimer=undefined;
        if(armed||i===hover)return;
        hover=i;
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
        if(stage.dataset.chapter!=='index'||stage.inert||e.target.closest('button,dialog,a,nav'))return 0;
        const bounds=stage.getBoundingClientRect();
        pointer.set(e.clientX-bounds.left,e.clientY-bounds.top);
        let best=0,distance=Math.max(21,scale*58);
        local.forEach((v,j)=>{
            screen.copy(v).applyQuaternion(human.quaternion).add(human.position);
            const d=Math.hypot(cx+screen.x*scale-pointer.x,cy-screen.y*scale-pointer.y);
            if(d<distance){distance=d;best=j+1;}
        });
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
            if(drag.moved){
                highlight(0);
                yaw=T.MathUtils.clamp(dx/w*.76,-.17,.17);
                pitch=T.MathUtils.clamp(dy/h*.7,-.11,.11);
                wake();
            }
        }else if(!e.target.closest('.city-dots')){
            const i=near(e);
            if(i)highlight(i);else relax();
        }
    });
    on(stage,'pointerdown',e=>{
        if(stage.dataset.chapter!=='index'||stage.inert||e.button||!e.isPrimary||e.target.closest('button,dialog,a,nav'))return;
        const i=near(e);
        drag={id:e.pointerId,x:e.clientX,y:e.clientY,i};
        stage.setPointerCapture(e.pointerId);
        highlight(i);
    });
    function release(e) {
        if(drag?.id!==e.pointerId)return;
        const tap=e.type==='pointerup'&&!drag.moved&&drag.i;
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
        const gap=armed?recoil*35:hover?14:29+Math.sin(t*1.13)*3+intro*50;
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
        const close=1-T.MathUtils.smoothstep(distance,30,105);
        const focus=uniforms.focus.value;
        // Smooth the offset, not the world position. The light can settle
        // between the tips without detaching or jumping on a target change.
        screen.subVectors(target,robot.position).multiplyScalar(close*.5);
        glowOffset.lerp(screen,resetPose?1:1-Math.exp(-elapsed*26));
        focus.copy(robot.position).add(glowOffset);
        spark.position.copy(focus);
        const power=.26+close*(hover?1.12:1.01)+press*.47;
        uniforms.power.value=luminance(power,elapsed,resetPose);
        uniforms.t.value=t;
        uniforms.age.value=arrived===null?8:now-arrived;
        palm.getWorldPosition(keyTarget);
        key.position.copy(keyTarget).add(keyOffset);
        key.lookAt(keyTarget);key.updateMatrixWorld();
        uniforms.keyMatrix.value.multiplyMatrices(key.projectionMatrix,key.matrixWorldInverse);
        scene.overrideMaterial=depthOnly;
        renderer.setRenderTarget(shadow);
        renderer.render(scene,key);
        scene.overrideMaterial=null;
        renderer.setRenderTarget(null);
        if(skin){
            // A depth and exit-normal pass gives the front shell its thickness.
            const clear=renderer.getClearColor(screenColor),alpha=renderer.getClearAlpha();
            camera.layers.set(1);skin.material=rear;
            renderer.setRenderTarget(back);renderer.setClearColor(0,0);
            renderer.render(scene,camera);
            renderer.setRenderTarget(null);renderer.setClearColor(clear,alpha);
            camera.layers.set(0);skin.material=glass;
        }
        optics.draw(renderer,scene);
        return arrived!==null&&now-arrived>.265?armed:0;
    }
    function dispose(){
        scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
        rear.dispose();back.dispose();optics.dispose();
        sky.dispose();caustic.dispose();shadow.dispose();depthOnly.dispose();
    }
    return {render,resize,dispose,activate,reset};
}
