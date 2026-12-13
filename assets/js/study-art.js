// Draw the study's materials locally. No scene models or texture services are needed.
export function artwork(THREE) {
    let seed = 37433;
    function random() {
        seed = (1664525 * seed + 1013904223) >>> 0;
        return seed / 4294967296;
    }
    function canvas(w, h, paint) {
        const surface = document.createElement('canvas');
        surface.width = w;
        surface.height = h;
        const ctx = surface.getContext('2d');
        paint(ctx, w, h);
        const texture = new THREE.CanvasTexture(surface);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 4;
        return texture;
    }
    function line(ctx, coords, color, width = 1) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        for (let i = 0; i < coords.length; i += 2) ctx.lineTo(coords[i], coords[i+1]);
        ctx.stroke();
    }
    function grain(ctx, w, h, count) {
        for (let i = 0; i < count; i++) {
            ctx.fillStyle = random() > .45 ? '#00000016' : '#ffffef18';
            ctx.fillRect(random()*w, random()*h, 1.6, 1.6);
        }
    }
    const wood = canvas(1024, 512, (c, w, h) => {
        c.fillStyle = '#ac7150';
        c.fillRect(0,0,w,h);
        for (let i=0; i<2600; i++) {
            const y = random()*h;
            const x = random()*1150 - 200;
            const a = 4*Math.sin(y*.1);
            c.strokeStyle = random() > .44 ? '#431b0e26' : '#ffce8926';
            c.lineWidth = random()*1.3;
            c.beginPath();
            c.moveTo(x,y);
            c.bezierCurveTo(x+115,y+a,x+235,y-a,x+random()*570,y+1);
            c.stroke();
        }
        grain(c,w,h,58000);
    });
    const sky = canvas(1200, 1200, (c,w,h) => {
        const sky = c.createLinearGradient(0,0,0,1100);
        ['#233863','#665781','#d18075','#ffc07d','#fbca88'].forEach((v,i)=>sky.addColorStop(i/4,v));
        c.fillStyle = sky; c.fillRect(0,0,w,h);
        const sun = c.createRadialGradient(928,692,8,928,692,398);
        sun.addColorStop(0,'#ffe996');
        sun.addColorStop(.4,'#ff9d4e77');
        sun.addColorStop(1,'#ffad4a00');
        c.fillStyle=sun; c.fillRect(0,0,w,h);
        c.fillStyle='#fff8cd'; c.beginPath(); c.arc(928,692,42,0,Math.PI*2); c.fill();
        for(let i=0;i<130;i++){
            const x=random()*w, y=120+random()*635;
            c.fillStyle=i%2?'#fed6a824':'#51416713';
            c.beginPath(); c.ellipse(x,y,random()*215,random()*10, -.03,0,2*Math.PI); c.fill();
        }
        for(let layer=0;layer<3;layer++){
            const tone=['#b37470','#815967','#45405a'][layer];
            for(let x=-30;x<w;){
                const width=10+random()*65;
                const y=800+layer*68+random()*96;
                c.fillStyle=tone; c.fillRect(x,y,width,h-y);
                c.fillRect(x+width*.21,y-random()*46,width*.24,52);
                c.fillRect(x+width*.72,y-random()*80,2,88);
                for(let j=0;j<width-8;j+=12) for(let k=11;k<132;k+=16){
                    c.fillStyle=random()>.72?'#ffce8d':'#35264545';
                    c.fillRect(x+4+j,y+k,5,8);
                }
                x+=width;
            }
        }
        // A distant clock tower and the riverfront at dusk.
        c.fillStyle='#413949';
        c.fillRect(288,643,86,492);
        c.fillRect(280,648,102,14);
        c.fillRect(281,745,99,13);
        c.beginPath(); c.moveTo(279,644); c.lineTo(311,568); c.lineTo(331,456);
        c.lineTo(351,568); c.lineTo(383,644); c.fill();
        for(let j=0;j<6;j++) c.fillRect(290+16*j,597,3,58);
        for(let j=0;j<6;j++) { c.fillStyle='#a97860'; c.fillRect(298+12*j,768,3,167); }
        c.fillStyle='#ffda94'; c.beginPath(); c.arc(331,704,31,0,Math.PI*2); c.fill();
        line(c,[316,692,331,704,334,682],'#3a3640',4);
        for(let j=0;j<12;j++){
            const a=j*Math.PI/6;
            line(c,[331+24*Math.cos(a),704+24*Math.sin(a),331+29*Math.cos(a),704+29*Math.sin(a)],'#574044',2);
        }
        for (let i=0;i<7;i++) {
            const x=520+random()*180, y=500+random()*75;
            line(c,[x-12,y-5,x,y+2,x+12,y-7],'#503c48',2.5);
        }
        c.fillStyle='#393142'; c.fillRect(0,1050,w,150);
        for(let i=0;i<230;i++){
            c.fillStyle=i%3?'#ffa46d75':'#717691'; c.fillRect(random()*w,1050+random()*150,random()*64,2);
        }
        grain(c,w,h,130000);
    });
    let blank;
    const board = canvas(1024,620,(c,w,h)=>{
        c.fillStyle='#224740'; c.fillRect(0,0,w,h);
        for(let i=0;i<650;i++){
            const x=random()*w, y=random()*h;
            line(c,[x,y,x+random()*230,y-30+random()*60],'#eee4c404',24);
        }
        const chalk='#f1f1da', ochre='#f6c585';
        c.font='italic 47px Georgia'; c.fillStyle=chalk;
        c.fillText('Market equilibrium',72,88);
        line(c,[70,108,518,105],ochre,2);
        blank=c.getImageData(0,0,w,h);
        line(c,[107,163,109,524,572,522],chalk,3);
        c.font='italic 32px Georgia';
        c.fillText('P',70,173); c.fillText('Q',570,566);
        c.fillText('P*',55,364); c.fillText('Q*',307,563);
        c.fillText('S',535,196); c.fillText('D',538,477);
        for(let i=0;i<3;i++){
            c.beginPath(); c.moveTo(148,210+i); c.quadraticCurveTo(312,384+i,524,462);
            c.strokeStyle='#e6efdeaa'; c.lineWidth=2; c.stroke();
            line(c,[146,472+i,521,199+i],'#ffcd8edb',1.7);
        }
        c.setLineDash([9,9]); line(c,[110,347,319,347,319,522],chalk,2); c.setLineDash([]);
        c.beginPath(); c.arc(319,347,9,0,Math.PI*2); c.fillStyle=ochre; c.fill();
        c.font='italic 38px Georgia'; c.fillStyle=chalk;
        c.fillText('Qᵈ = a − bP',646,229); c.fillText('Qˢ = c + dP',646,296);
        line(c,[646,333,891,333],ochre,2);
        c.fillText('P* =',646,424); c.fillText('a − c',752,396); c.fillText('b + d',752,455);
        line(c,[742,410,855,410],chalk,2);
        grain(c,w,h,115000);
    });
    // Reveal the chalk from left to right when the visitor approaches the board.
    const surface=board.image;
    const drawing=document.createElement('canvas');
    drawing.width=surface.width;
    drawing.height=surface.height;
    drawing.getContext('2d').drawImage(surface,0,0);
    let previous=1;
    function sketch(progress) {
        const step=Math.round(32*progress)/32;
        if(step===previous) return;
        const ctx=surface.getContext('2d');
        ctx.putImageData(blank,0,0);
        const width=Math.round(step*surface.width);
        if(width) ctx.drawImage(drawing,0,0,width,620,0,0,width,620);
        board.needsUpdate=true;
        previous=step;
    }
    const paper = canvas(512,690,(c,w,h)=>{
        c.fillStyle='#fff8df'; c.fillRect(0,0,w,h);
        c.textAlign='center'; c.fillStyle='#302b25'; c.font='bold 31px Georgia';
        c.fillText('Working Papers',256,98);
        c.font='italic 18px Georgia'; c.fillText('Tianxiang Zheng',256,139);
        line(c,[66,162,443,162],'#4e392a',2);
        for(let j=0;j<24;j++) {
            if(j>8 && j<19) continue;
            for(let x=68; x<414;){
                const width=12+random()*44;
                c.fillStyle='#31281ec4'; c.fillRect(x,195+j*17,width,4); x+=width+6;
            }
        }
        line(c,[117,362,117,488,401,488],'#49423e',2);
        for (let j=0;j<86;j++){
            const x=random()*260;
            c.fillStyle='#3b516db5'; c.fillRect(126+x,469-x*.27-random()*38,4,4);
        }
        line(c,[120,452,396,376],'#9f5139',2); grain(c,w,h,18000);
    });
    const letter = canvas(640,390,(c,w,h)=>{
        c.fillStyle='#f3e4bd'; c.fillRect(0,0,w,h);
        line(c,[0,h,320,159,w,h],'#aa8a5c',3);
        line(c,[0,0,320,200,w,0],'#9b7248',3); grain(c,w,h,15000);
    });
    const pool = canvas(256,256,(c,w,h)=>{
        const g=c.createRadialGradient(128,128,0,128,128,128);
        g.addColorStop(0,'white'); g.addColorStop(.45,'#ffffff80'); g.addColorStop(1,'#ffffff00');
        c.fillStyle=g; c.fillRect(0,0,w,h);
    });
    const typed = canvas(512,300,(c,w,h)=>{
        c.fillStyle='#fff4d9'; c.fillRect(0,0,w,h);
        c.fillStyle='#393029'; c.font='bold 28px Courier New'; c.fillText('London',51,70);
        for(let j=0;j<7;j++) c.fillRect(50,106+22*j,280+random()*123,5);
    });
    const spine=canvas(256,768,(c,w,h)=>{
        c.fillStyle='#722f29'; c.fillRect(0,0,w,h);
        c.strokeStyle='#f5c87a'; c.lineWidth=6;
        c.strokeRect(20,25,w-40,h-50); c.strokeRect(31,37,w-62,h-74);
        c.fillStyle='#ffdf9b'; c.textAlign='center';
        c.font='85px Georgia'; c.fillText('CV',128,306);
        c.font='italic 52px Georgia'; c.fillText('T. Z.',128,578);
        line(c,[67,364,189,364],'#f5c87a',4);
        grain(c,w,h,20000);
    });
    // Typeset short excerpts from the live page on the paper and inside covers.
    const bookLeft=canvas(480,768,()=>{});
    const bookRight=canvas(480,768,()=>{});
    function typeset(texture, label, title, paragraphs, page) {
        const {width:w,height:h}=texture.image;
        const c=texture.image.getContext('2d');
        c.fillStyle='#fff4d9'; c.fillRect(0,0,w,h);
        c.textAlign='center';
        c.fillStyle='#7f5335'; c.font='small-caps 26px Georgia'; c.fillText(label,w/2,66,w-74);
        line(c,[40,90,w-40,90],'#855835',2);
        let y=161;
        function wrap(text, height, limit) {
            let row='';
            for(const word of text.trim().split(/\s+/)){
                if(row && c.measureText(row+' '+word).width>w-82){
                    if(y+height>limit){ c.fillText(row+'…',w/2,y,w-76); y=limit+1; return; }
                    c.fillText(row,w/2,y,w-76); y+=height; row='';
                }
                row+=(row?' ':'')+word;
            }
            if (row && y<=limit) c.fillText(row,w/2,y,w-76);
            y+=height;
        }
        const book=texture!==paper;
        c.fillStyle='#2e2019'; c.font=book?'bold 46px Georgia':'bold 38px Georgia';
        wrap(title,book?54:45,h-180);
        y+=28;
        c.font=book?'35px Georgia':'27px Georgia';
        for(const paragraph of paragraphs) {
            if (y>h-82) break;
            wrap(paragraph,book?43:34,h-82);
            y+=21;
        }
        c.font='italic 23px Georgia'; c.fillText(page,w/2,h-35);
        grain(c,w,h,9500);
        texture.needsUpdate=true;
    }
    function showPage(entry,number,count) {
        const text=selector=>entry.querySelector(selector)?.textContent.trim() || '';
        const page=number+' / '+count;
        if(entry.classList.contains('paper')){
            typeset(paper,entry.closest('section').querySelector('h2').textContent,
                text('h3'), [text('.byline'),text('.paper-meta')].filter(Boolean),page);
        } else {
            const excerpt=text('dd, li p') || text('li');
            typeset(bookLeft,document.querySelector('h1').textContent,text('h2'),[],page);
            typeset(bookRight,text('.period') || text('h2'),text('dt, li h3'),[excerpt],'·');
        }
    }
    return { wood, sky, board, paper, letter, pool, typed, spine, sketch, random, bookLeft, bookRight, showPage };
}
