import * as T from 'https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.min.js';
import { london } from './study-art.js';

// Eye and focus at each chapter. The route rises above the roofline in transit.
const shots = [
    [-21,14,44, 0,7.6,0],
    [26,30,55, 49,3.6,22],
    [83,6.3,55, 94,8.7,21],
    [143,47,78, 141,35,19],
    [-3,10,-9, 31,11.3,-18],
    [101,5,43, 94,6.8,23]
];
// Zenith, horizon, haze, skylight and key light travel from dawn to evening.
const palettes = [
    [0x102748,0xf9b999,0xcd9e93,0xb8d4ff,0xffce9e],
    [0x234f79,0xf4d8b0,0xb2c4cb,0xd4edff,0xffdebb],
    [0x376b99,0xfce5c5,0xa8c0ce,0xd5e6ff,0xffddaf],
    [0x283951,0xffaa7b,0xd59f89,0xb9d3ef,0xffb676],
    [0x0b1b39,0xc87a70,0x605368,0x91afe6,0xff9874],
    [0x050f25,0x36517d,0x1e3658,0x6e8ac2,0xffba74]
].map(row=>row.map(v=>new T.Color(v)));

const noise = `
    uniform sampler2D grain;
    float n(vec2 p){return texture2D(grain,p/256.).r;}
    float clouds(vec2 p){
        float f=0.;
        for(int i=0;i<6;i++){
            f+=n(p)*pow(.52,float(i));
            p=mat2(1.7,1.21,-1.21,1.7)*p;
        }
        return f;
    }`;
const skyShader=noise+`
    varying vec3 ray;
    uniform vec3 zenith, horizon;
    uniform float t, night;
    void main(){
        vec3 d=normalize(ray);
        float h=max(0.,d.y);
        float a=length(d-normalize(vec3(.69,.075,-.72)));
        vec3 col=mix(horizon,zenith,1.-exp(-h*6.1));
        vec2 q=d.xz/(h+.032)*vec2(2.,4.2)+vec2(t*.009,10.);
        float mist=smoothstep(.82,1.51,clouds(q))*smoothstep(0.,.18,h);
        col=mix(col,mix(horizon,vec3(.58,.65,.83),smoothstep(.08,.55,h)),.34*mist);
        col+=vec3(1.,.58,.23)*(1.-night)*(.36*exp(-a*5.)+.47*exp(-a*26.)+.82*(1.-smoothstep(.019,.021,a)));
        vec2 star=d.xy*800.;
        float spark=step(.996,n(floor(star)+.5))*(1.-smoothstep(.08,.48,length(fract(star)-.5)));
        col+=spark*(.34+night)*smoothstep(.08,.38,h);
        gl_FragColor=vec4(col,1.);
    }`;
const waterShader=noise+`
    varying vec3 world;
    uniform sampler2D mirror;
    uniform vec2 resolution;
    uniform float t;
    void main(){
        vec2 uv=gl_FragCoord.xy/resolution;
        vec2 q=world.xz*vec2(1.6,10.);
        float f=n(q+vec2(t*.27,t*1.7))-.5;
        float g=n(q*.43-vec2(t*.6,t*1.12))-.5;
        float v=n(q*.12-vec2(0.,t*.8))-.5;
        float strength=clamp(23./distance(cameraPosition,world),.21,1.);
        vec2 w=vec2(.007*(f+g),.077*f+.088*g+.05*v)*strength;
        vec3 reflection=texture2D(mirror,vec2(uv.x,1.-uv.y)+w).rgb;
        float fresnel=pow(1.-abs(normalize(cameraPosition-world).y),2.);
        vec3 col=mix(vec3(.047,.128,.203),reflection,.46+.46*fresnel);
        col+=.09*(f+g)+.028*v;
        col+=vec3(.69,.48,.24)*smoothstep(.75,.99,f+g)*smoothstep(.36,.61,reflection.r);
        gl_FragColor=vec4(col,1.);
    }`;

export function film(stage,renderer) {
    const scene=new T.Scene(), camera=new T.PerspectiveCamera(43,1,.22,410);
    const hemi=new T.HemisphereLight(0xd9ebff,0x7d7183,1.45);
    const key=new T.DirectionalLight(0xffdda8,2.1);
    key.position.set(48,45,18);
    scene.add(hemi,key);
    scene.fog=new T.FogExp2(0xc6a497,.007);
    const city=london(scene);
    const bytes=new Uint8Array(256*256);
    crypto.getRandomValues(bytes);
    const texture=new T.DataTexture(bytes,256,256,T.RedFormat);
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.magFilter=texture.minFilter=T.LinearFilter; texture.needsUpdate=true;
    const uniforms={
        grain:{value:texture},t:{value:0},night:{value:0},
        zenith:{value:new T.Color()},horizon:{value:new T.Color()},
        resolution:{value:new T.Vector2()}
    };
    const sky=new T.Mesh(new T.SphereGeometry(290,32,18),new T.ShaderMaterial({
        side:T.BackSide,depthWrite:false,uniforms,
        vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:skyShader
    }));
    sky.renderOrder=-100;scene.add(sky);
    const mirrored=new T.PerspectiveCamera();
    const target=new T.WebGLRenderTarget(1,1);
    target.texture.colorSpace=T.SRGBColorSpace;
    uniforms.mirror={value:target.texture};
    const water=new T.Mesh(new T.PlaneGeometry(46,255),new T.ShaderMaterial({
        uniforms,vertexShader:`varying vec3 world;void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
        fragmentShader:waterShader
    }));
    water.rotation.x=-Math.PI/2;water.position.z=-25;scene.add(water);
    const eye=new T.Vector3(), focus=new T.Vector3(), tmp=new T.Vector3();
    let w,h,small,offsetX,offsetY;
    function resize() {
        w=stage.clientWidth||innerWidth;h=stage.clientHeight||innerHeight;
        small=w/h<1.05;
        renderer.getDrawingBufferSize(uniforms.resolution.value);
        target.setSize(Math.min(1024,w),Math.min(640,h));
        camera.fov=small?59:43;
        camera.aspect=w/h;
        offsetX=small?0:-.155*w;
        offsetY=small ? .165*h : -.015*h;
        camera.setViewOffset(w,h,offsetX,offsetY,w,h);
    }
    resize();
    function render(time,p,mouse,zoom,intro) {
        const i=Math.min(4,Math.floor(p)), a=p-i;
        const smooth=a*a*(3-2*a);
        const vals=shots[i].map((x,k)=>T.MathUtils.lerp(x,shots[i+1][k],smooth));
        eye.fromArray(vals);focus.fromArray(vals,3);
        const lift=Math.sin(Math.PI*a)**2;
        eye.y+=lift*[14,20,15,47,35][i];
        eye.z+=lift*12;
        if(zoom) {
            focus.lerp(tmp.copy(zoom.point),zoom.strength);
            eye.lerp(tmp.copy(zoom.point).add(zoom.delta),zoom.strength);
        }
        if(small)eye.sub(focus).multiplyScalar(Math.max(1.04,.69*h/w)).add(focus);
        if(p>3.5&&p<4.5) {
            // Backing away on narrow portrait screens must not cross the west bank.
            eye.x=Math.max(-19,eye.x);
        }
        eye.x+=mouse.x*1.25-intro*8;
        eye.y+=mouse.y*.74+intro*7;
        eye.z+=intro*9;
        camera.position.copy(eye);camera.lookAt(focus);camera.updateMatrixWorld();
        const colors=[uniforms.zenith.value,uniforms.horizon.value,scene.fog.color,hemi.color,key.color];
        colors.forEach((color,j)=>color.lerpColors(palettes[i][j],palettes[i+1][j],smooth));
        uniforms.zenith.value.convertLinearToSRGB();uniforms.horizon.value.convertLinearToSRGB();
        uniforms.t.value=time;
        const night=uniforms.night.value=T.MathUtils.smoothstep(p,3,5);
        key.intensity=1.78+.76*Math.sin(p*1.1)-night*.89;
        hemi.intensity=1.36-night*.34;
        scene.fog.density=.0072+lift*.003;
        city.animate(time,p);
        // Mirror the real model, including the banks, traffic, skyline and sky.
        water.visible=false;
        if(p<1.55 || p>3.22){
            mirrored.copy(camera);
            mirrored.setViewOffset(w,h,offsetX,-offsetY,w,h);
            mirrored.position.y*=-1;
            mirrored.lookAt(focus.x,-focus.y,focus.z);
            sky.position.copy(mirrored.position);
            renderer.setRenderTarget(target);
            renderer.render(scene,mirrored);
            renderer.setRenderTarget(null);
            water.visible=true;
        }
        sky.position.copy(eye);
        renderer.render(scene,camera);
    }
    function project(point){
        tmp.copy(point).project(camera);
        return [(1+tmp.x)*w/2,(1-tmp.y)*h/2];
    }
    function dispose(){
        const resources=new Set([target,texture]);
        scene.traverse(o=>{
            if(o.isInstancedMesh)resources.add(o);
            if(o.geometry)resources.add(o.geometry);
            if(o.material)resources.add(o.material);
            if(o.material?.map)resources.add(o.material.map);
        });
        resources.forEach(r=>r.dispose());
    }
    return {render,resize,project,dispose,hubs:city.hubs.map(a=>new T.Vector3(...a)),
        schools:city.schools.map(a=>new T.Vector3(...a).add(new T.Vector3(0,8.6,0)))};
}
