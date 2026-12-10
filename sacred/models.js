// Sacred Sites: a little 3D miniature for every site, built from simple shapes with three.js.
// Each model stands on a round plinth like a museum diorama. Units are loose "metres", +Y up, front faces +Z.
// SacredModels.build(key) returns a THREE.Group normalised to fit a unit box (height and width <= 1, feet at 0).
// To add a model: write a function in SITES (or reuse a GENERIC one) and set the site's `model` to its key.
(function(){
  const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.149.0/build/three.min.js";
  let T = null, loading = null;
  function load(){
    if(window.THREE){ T = window.THREE; return Promise.resolve(); }
    if(!loading) loading = new Promise((res, rej) => { const s=document.createElement("script"); s.src=THREE_URL; s.onload=()=>{ T=window.THREE; res(); }; s.onerror=rej; document.head.appendChild(s); });
    return loading;
  }

  const C = {
    white:0xf3f0e7, granite:0xe2ddd2, grey:0xb9b3a7, slc:0xc9c0ae, gold:0xdcaa34, brick:0x9b4c34, slate:0x4b4e55,
    sand:0xdcc89c, verm:0xd2442a, dark:0x37302b, green:0x3c7a57, yellow:0xe3ab2d, wood:0x7d5535, rock:0x917e66,
    lime:0xd8cdb2, grass:0x5d8a3c, water:0x4b8cc0, bronze:0x8c6c3c, blue:0x4c77a8, red:0xb1332a, stone:0xcac3b4,
    plate:0xeae6dc, win:0x55606d, tree:0x4f7d3a, tree2:0x3d6b33, pink:0xd77b78, sky:0x9fc6e8, snow:0xffffff
  };
  const mats = {};
  function mat(c){
    if(!mats[c]){ const shiny = c===C.gold || c===C.bronze;
      mats[c] = new T.MeshPhongMaterial({ color:c, flatShading:true, shininess:shiny?90:10, specular:shiny?0x8a6a20:0x0c0c0c }); }
    return mats[c];
  }
  const glass = (c, o) => new T.MeshPhongMaterial({ color:c, transparent:true, opacity:o, depthWrite:false, flatShading:true });

  // ---- primitives: every one is placed by its base (y = bottom) ----
  let G = null;
  const add = (geo, c, x, y, z) => { const m = new T.Mesh(geo, typeof c === "number" ? mat(c) : c); m.position.set(x, y, z); G.add(m); return m; };
  const box  = (w, h, d, c, x=0, y=0, z=0) => add(new T.BoxGeometry(w, h, d), c, x, y+h/2, z);
  const cyl  = (rt, rb, h, c, x=0, y=0, z=0, s=16) => add(new T.CylinderGeometry(rt, rb, h, s), c, x, y+h/2, z);
  const cone = (r, h, c, x=0, y=0, z=0, s=8) => add(new T.ConeGeometry(r, h, s), c, x, y+h/2, z);
  const pyr  = (w, h, c, x=0, y=0, z=0) => { const g=new T.ConeGeometry(Math.SQRT1_2, 1, 4); g.rotateY(Math.PI/4); const m=add(g,c,x,y+h/2,z); m.scale.set(w,h,w); return m; };
  const sph  = (r, c, x=0, y=0, z=0, sy=1, sx=1) => { const m=add(new T.SphereGeometry(r, 16, 10), c, x, y, z); m.scale.set(sx, sy, sx); return m; };
  const dome = (r, c, x=0, y=0, z=0, sy=1) => { const m=add(new T.SphereGeometry(r, 18, 8, 0, Math.PI*2, 0, Math.PI/2), c, x, y, z); m.scale.y=sy; return m; };
  // hipped roof: a truncated pyramid w x d at the eaves, top shrunk by k (0 = pointed)
  const hip  = (w, d, h, c, x=0, y=0, z=0, k=.18) => { const g=new T.CylinderGeometry(k*Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1); g.rotateY(Math.PI/4); const m=add(g,c,x,y+h/2,z); m.scale.set(w,h,d); return m; };
  // gabled roof, ridge along x
  const gable = (w, d, h, c, x=0, y=0, z=0) => { const s=new T.Shape(); s.moveTo(-d/2,0); s.lineTo(d/2,0); s.lineTo(0,h); s.closePath();
    const g=new T.ExtrudeGeometry(s,{depth:w, bevelEnabled:false}); g.translate(0,0,-w/2); g.rotateY(Math.PI/2); return add(g,c,x,y,z); };
  const group = (x=0, y=0, z=0, ry=0, fn) => { const p=G, g=new T.Group(); g.position.set(x,y,z); g.rotation.y=ry; p.add(g); G=g; fn(); G=p; return g; };

  // ---- shared pieces ----
  function plate(r, top=C.grass){ cyl(r, r*1.03, .2, C.plate, 0, -.22, 0, 48); cyl(r*.97, r*.97, .02, top, 0, -.02, 0, 48); }
  function path(len, w=.8, z0=0){ box(w, .012, len, C.stone, 0, 0, z0+len/2); }
  function windows(w, h, d, n, y0=.3, hh=.5, c=C.win){
    for(let i=0;i<n;i++){ const x=-w/2+w*(i+.5)/n;
      box(w/n*.32, h*hh, .03, c, x, y0, d/2+.01); box(w/n*.32, h*hh, .03, c, x, y0, -d/2-.01); }
  }
  function tree(x, z, h=1.2, c=C.tree){ cyl(.05, .07, h*.35, C.wood, x, 0, z, 5); sph(h*.32, c, x, h*.62, z, 1.15); }
  function pine(x, z, h=1.4, c=C.tree2){ cyl(.05, .06, h*.25, C.wood, x, 0, z, 5); cone(h*.28, h*.8, c, x, h*.2, z, 7); }
  function moroni(x, y, z, s=.6, flat=false){
    return group(x, y, z, 0, () => {
      const g=G; if(flat){ g.rotation.z=-Math.PI/2.2; }
      cone(.12*s, .9*s, C.gold, 0, 0, 0, 6); sph(.09*s, C.gold, 0, .98*s, 0);
      const t=add(new T.CylinderGeometry(.015*s, .05*s, .6*s, 5), C.gold, 0, .9*s, .2*s); t.rotation.x=Math.PI/2.5;
    });
  }
  // classic temple spire: square base, octagonal drum, needle. top: "gold" tip or plain. mor: angel Moroni
  function spire(x, z, y0, H, b, c, top, mor, ms=.7){
    box(b, H*.28, b, c, x, y0, z);
    box(b*1.12, H*.03, b*1.12, c, x, y0+H*.28, z);
    cyl(b*.36, b*.42, H*.24, c, x, y0+H*.31, z, 8);
    cone(b*.36, H*.45, c, x, y0+H*.55, z, 8);
    if(top==="gold") cone(b*.36*.32*1.1, H*.45*.32, C.gold, x, y0+H*.55+H*.45*.68, z, 8);
    if(mor) moroni(x, y0+H, z, ms);
  }
  function lds(o){
    const w=o.w||4.4, d=o.d||2.8, h=o.h||2, c=o.c||C.white, sh=o.sh||4.4, mor=o.mor!==false, top=o.top||"";
    plate(o.r || Math.max(w,d)*.6+1, C.grass); path(1.6, .9, d/2);
    box(w, h, d, c); box(w+.14, .14, d+.14, c, 0, h, 0);
    windows(w, h, d, o.win||5, .35, o.wh||.5);
    box(.9, h*.55, .14, C.win, 0, 0, d/2+.02);
    const y=h+.14, b=o.b||1.05;
    if(o.sp==="twin"){ spire(-w*.38,0,y,sh*.92,b,c,top,false); spire(w*.38,0,y,sh,b,c,top,mor); }
    else spire(0,0,y,sh,b,c,top,mor,o.ms);
  }
  function stupa(x, z, r, c=C.white, tip=C.gold, y=0){
    cyl(r*1.25, r*1.35, r*.35, c, x, y, z, 12); cyl(r*1.05, r*1.15, r*.3, c, x, y+r*.35, z, 12);
    dome(r, c, x, y+r*.65, z, 1.05); box(r*.55, r*.3, r*.55, c, x, y+r*1.65, z);
    cone(r*.3, r*1.6, tip, x, y+r*1.95, z, 10);
  }
  function chedi(x, z, r, c=C.gold, y=0){ // Thai bell-shaped chedi
    cyl(r*1.2, r*1.4, r*.4, c, x, y, z, 12); cyl(r, r*1.2, r*.3, c, x, y+r*.4, z, 12);
    sph(r, c, x, y+r*1.3, z, 1.05); for(let i=0;i<4;i++) cyl(r*(.38-i*.07), r*(.42-i*.07), r*.18, c, x, y+r*2.2+i*r*.18, z, 10);
    cone(r*.14, r*1.5, c, x, y+r*2.9, z, 8);
  }
  function pagoda(tiers, w, th, c, roof, x=0, z=0, y0=0, shrink=.88, tip=C.gold){
    let y=y0, ww=w;
    for(let i=0;i<tiers;i++){ box(ww, th, ww, c, x, y, z); hip(ww*1.55, ww*1.55, th*.42, roof, x, y+th, z, .55); y+=th*1.32; ww*=shrink; }
    cyl(.04*w, .06*w, w*.9, tip, x, y, z, 6); sph(.09*w, tip, x, y+w*.9, z);
  }
  function hall(w, d, h, wall, roof, x=0, z=0, y=0, tiers=1, cols=C.red){
    box(w*1.06, .18, d*1.08, C.stone, x, y, z);
    box(w, h, d, wall, x, y+.18, z);
    for(let i=0;i<6;i++){ const cx=x-w/2+w*(i+.5)/6; box(.09, h, .09, cols, cx, y+.18, z+d/2+.08); }
    let yy=y+.18+h, ww=w*1.45, dd=d*1.6;
    for(let t=0;t<tiers;t++){ hip(ww, dd, h*.55, roof, x, yy, z, t===tiers-1?.42:.7); yy+=h*.42; if(t<tiers-1){ box(w*.6, h*.35, d*.6, wall, x, yy-h*.05, z); yy+=h*.3; ww*=.72; dd*=.72; } }
    return yy;
  }
  function buddha(s, c, x=0, y=0, z=0){ // seated, lotus position
    cyl(s*.95, s*1.05, s*.25, c, x, y, z, 16);              // lotus base
    sph(s*.85, c, x, y+s*.38, z, .38, 1);                    // crossed legs
    cyl(s*.42, s*.62, s*1.0, c, x, y+s*.45, z, 12);          // torso and robe
    sph(s*.36, c, x, y+s*1.5, z+.02);                        // shoulders
    sph(s*.3, c, x, y+s*1.82, z);                            // head
    sph(s*.13, c, x, y+s*2.12, z);                           // ushnisha
    const a=add(new T.CylinderGeometry(s*.12, s*.14, s*.7, 6), c, x+s*.42, y+s*1.2, z+s*.25); a.rotation.x=.9;
    const b=add(new T.CylinderGeometry(s*.12, s*.14, s*.7, 6), c, x-s*.42, y+s*1.2, z+s*.25); b.rotation.x=.9;
  }
  function torii(x, z, s, ry=0, c=C.verm){
    group(x, 0, z, ry, () => {
      cyl(s*.06, s*.07, s*1.0, c, -s*.42, 0, 0, 8); cyl(s*.06, s*.07, s*1.0, c, s*.42, 0, 0, 8);
      box(s*1.0, s*.07, s*.1, c, 0, s*.78, 0);
      box(s*1.25, s*.09, s*.16, C.dark, 0, s*1.0, 0); box(s*1.12, s*.06, s*.13, c, 0, s*.95, 0);
      box(s*.08, s*.2, s*.08, c, 0, s*.8, 0);
      cyl(s*.075, s*.075, s*.08, C.dark, -s*.42, 0, 0, 8); cyl(s*.075, s*.075, s*.08, C.dark, s*.42, 0, 0, 8);
    });
  }
  function thaiRoof(w, d, h, c, x=0, y=0, z=0, tiers=3, trim=C.gold){ // stacked steep gables with gold ridge ornaments
    let yy=y, ww=w, hh=h;
    for(let i=0;i<tiers;i++){ gable(ww, d*(1-i*.12), hh, c, x, yy, z); box(ww, .05, .06, trim, x, yy+hh, z);
      cone(.06, .5, trim, x-ww/2, yy+hh-.05, z, 5); cone(.06, .5, trim, x+ww/2, yy+hh-.05, z, 5);
      yy+=hh*.38; ww*=.72; hh*=.92; }
  }
  function hill(r, h, c=C.grass, x=0, z=0, sx=1, sz=1){ const m=dome(r, c, x, 0, z, h/r); m.scale.x=sx; m.scale.z=sz; return m; }
  const onHill = (r, h, x, z, sx=1, sz=1) => { const q=(x/(r*sx))**2+(z/(r*sz))**2; return q>=1 ? 0 : h*Math.sqrt(1-q)-.05; };
  function hillTree(r, h, x, z, th, sx=1, sz=1, f=tree){ const y=onHill(r,h,x,z,sx,sz); group(0,y,0,0,()=>f(x,z,th)); }
  function boat(len, w, h, c1, c2, x=0, y=0, z=0){ // simple hull with upswept ends, along x
    const s=new T.Shape(); s.moveTo(-len/2,h*1.6); s.quadraticCurveTo(-len*.42,0,-len*.25,0); s.lineTo(len*.25,0); s.quadraticCurveTo(len*.42,0,len/2,h*1.6); s.lineTo(len*.38,h); s.lineTo(-len*.38,h); s.closePath();
    const g=new T.ExtrudeGeometry(s,{depth:w, bevelEnabled:false}); g.translate(0,0,-w/2); const m=add(g,c1,x,y,z);
    if(c2) box(len*.7, h*.18, w*1.02, c2, x, y+h*.45, z);
    return m;
  }

  // ---- the sites ----
  const SITES = {
    // Latter-day Saint temples
    slc(){ plate(4.3); path(1.8,.9,1.3); const c=C.slc; box(5.2,2.4,2.6,c); box(5.4,.14,2.8,c,0,2.4); windows(5.2,2.4,2.6,7,.4,.45);
      for(const sx of [-1,1]) for(const z of [-.78,0,.78]){ const mid=z===0, H=mid?(sx>0?3.9:3.6):3.15, x=sx*2.85;
        box(.62,H,.62,c,x,0,z); box(.74,.14,.74,c,x,H,z); for(const [a,b] of [[-.28,-.28],[.28,-.28],[-.28,.28],[.28,.28]]) cone(.07,.35,c,x+a,H+.14,z+b,4);
        pyr(.5,mid?1.2:.9,c,x,H+.14,z); }
      moroni(2.85,3.9+.14+1.2,0,.8); },
    stgeorge(){ plate(3.8); path(1.6,.9,1.4); const c=C.white; box(4.8,2.5,2.8,c); windows(4.8,2.5,2.8,6,.35,.55);
      for(let i=0;i<14;i++) box(.18,.22,.18,c,-2.3+i*4.6/13,2.5,1.32), box(.18,.22,.18,c,-2.3+i*4.6/13,2.5,-1.32);
      box(1.3,4,1.3,c,2.1,0,0); for(const [a,b] of [[-.55,-.55],[.55,-.55],[-.55,.55],[.55,.55]]) box(.2,.35,.2,c,2.1+a,4,b);
      cyl(.42,.48,.6,c,2.1,4,0,8); dome(.42,c,2.1,4.6,0); cone(.05,.5,C.dark,2.1,4.95,0,5);
      box(.9,3,.9,c,-2.1,0,0); for(const [a,b] of [[-.35,-.35],[.35,-.35],[-.35,.35],[.35,.35]]) box(.16,.3,.16,c,-2.1+a,3,b); },
    ogden(){ lds({w:4.4,d:3,h:2.2,c:0xf1ebdc,sh:4.2,b:1.2,win:6}); box(4.6,.3,3.2,0xf1ebdc,0,0,0); },
    jordanriver(){ lds({w:5.2,d:3,h:2,sh:5.2,b:.95,win:7,wh:.65}); },
    bountiful(){ lds({w:4.6,d:2.2,h:2.1,sh:4.6,b:1,win:5}); box(2.1,2.1,4,C.white,0,0,0); box(2.24,.14,4.14,C.white,0,2.1,0);
      for(const [a,b] of [[-2.3,-1.1],[2.3,-1.1],[-2.3,1.1],[2.3,1.1]]) { box(.3,2.6,.3,C.white,a,0,b); cone(.15,.5,C.white,a,2.6,b,4); } },
    timp(){ lds({w:4.2,d:2.8,h:2.2,c:C.granite,sh:4.8,b:1,win:5}); },
    monticello(){ lds({w:2.8,d:2.1,h:1.6,sh:3.2,b:.85,win:3,r:2.6}); },
    oquirrh(){ lds({w:4.6,d:3,h:2.3,c:0xf6f2e6,sh:4.8,b:1.05,win:6}); },
    brigham(){ lds({w:4.6,d:2.6,h:2.4,sp:"twin",sh:4.4,b:1.1,win:5}); },
    rockcanyon(){ lds({w:4.8,d:3,h:2.1,sh:4.4,b:1.1,win:6,mor:false,top:"gold"});
      for(let i=0;i<6;i++){ const x=-2.4+4.8*(i+.5)/6; sph(.16,C.win,x,1.4,1.51,1,1); } },
    citycenter(){ plate(3.4); path(1.4,.8,1.2); const c=C.brick; box(3.8,2.2,2.4,c); gable(3.8,2.5,1.1,C.slate,0,2.2,0); windows(3.8,2.2,2.4,5,.35,.55,0xe8e2d6);
      box(1.1,3.6,1.1,c,0,0,1.1); pyr(1.0,1.6,C.slate,0,3.6,1.1); moroni(0,5.2,1.1,.7);
      for(const [a,b] of [[-1.9,-1.2],[1.9,-1.2],[-1.9,1.2],[1.9,1.2]]){ box(.45,2.9,.45,c,a,0,b); pyr(.42,.8,C.slate,a,2.9,b); } },
    lindon(){ lds({w:4.2,d:2.7,h:2,sh:4.4,b:1,win:5,mor:false,top:"gold"}); },
    syracuse(){ lds({w:4.6,d:2.9,h:2.1,sh:4.6,b:1.1,win:6,mor:false,top:"gold",c:0xf7f3ea}); },
    boston(){ lds({w:4.4,d:2.6,h:2.2,c:C.granite,sh:5.4,b:1,win:5}); },
    sandiego(){ plate(3.8); path(1.6,.9,1.6); const c=C.white; box(4.8,2.2,3.2,c); windows(4.8,2.2,3.2,6,.3,.6);
      for(const x of [-1.2,1.2]){ box(1.1,3.2,1.1,c,x,0,0); for(let i=0;i<3;i++) box(1.1-i*.2,.4,1.1-i*.2,c,x,3.2+i*.4,0); pyr(.5,2.2,c,x,4.4,0); }
      moroni(1.2,6.6,0,.65); },
    oakland(){ plate(3.8); path(1.6,.9,2.3); const c=C.granite; box(4.6,1.8,4.6,c); box(3.2,.6,3.2,c,0,1.8,0);
      spire(0,0,2.4,3.6,1.1,c,"gold",true,.65);
      for(const [a,b] of [[-1.3,-1.3],[1.3,-1.3],[-1.3,1.3],[1.3,1.3]]){ box(.55,1.2,.55,c,a,1.8,b); pyr(.45,1.2,c,a,3,b); cone(.08,.3,C.gold,a,4.05,b,6); } },
    la(){ plate(4.2); path(1.8,1,1.9); const c=C.white; box(6,2.3,3.6,c); box(6.2,.14,3.8,c,0,2.3,0); windows(6,2.3,3.6,9,.3,.6);
      box(1.6,2.2,1.6,c,0,2.44,0); box(1.2,1.6,1.2,c,0,4.64,0); pyr(1,1.4,c,0,6.24,0); moroni(0,7.6,0,.8); },
    idahofalls(){ plate(3.6); path(1.6,.9,1.5); const c=C.white; box(4.4,1.8,3,c); windows(4.4,1.8,3,6,.25,.6);
      box(2.2,1,2,c,0,1.8,0); box(1.5,1,1.5,c,0,2.8,0); box(1,1,1,c,0,3.8,0); cyl(.3,.38,.7,c,0,4.8,0,8); cone(.3,.5,c,0,5.5,0,8); moroni(0,6,0,.65); },
    taipei(){ plate(3.6); path(1.6,.9,1.3); box(3.8,1.4,2.6,C.white); hip(4.2,3,1.1,C.blue,0,1.4,0,.5);
      for(const sx of [-1,1]) for(const z of [-.9,0,.9]){ const H=z?3:(sx>0?4.2:3.6); box(.3,H,.3,C.white,sx*2.5,0,z); cone(.2,.6,C.white,sx*2.5,H,z,4); }
      moroni(2.5,4.8,0,.55); },
    seoul(){ plate(3.6); path(1.6,.9,1.3); const c=C.grey; box(3.8,1.6,2.6,c); hip(4.2,3,1.1,0x7f7d78,0,1.6,0,.5);
      for(const sx of [-1,1]) for(const z of [-.9,0,.9]){ const H=z?3:(sx>0?4.4:3.7); box(.3,H,.3,C.white,sx*2.5,0,z); cone(.2,.6,C.white,sx*2.5,H,z,4); }
      moroni(2.5,5,0,.55); },
    tokyo(){ lds({w:3.4,d:2.6,h:2.8,c:C.granite,sh:4,b:.95,win:4,wh:.6,r:2.9}); },
    hongkong(){ plate(2.8); path(1.2,.8,1.2); const c=0xe6e2da; box(2.6,4,2.4,c); for(let i=0;i<4;i++) box(2.64,.12,2.44,C.win,0,.6+i*.9,0);
      spire(0,0,4,2.8,.9,c,"",true,.55); },
    bangkok(){ plate(3.6); path(1.6,.9,2.2); const c=C.white; box(4.2,1.6,4.2,c); windows(4.2,1.6,4.2,6,.25,.6);
      let y=1.6; for(let i=0;i<9;i++){ const s=1.8-i*.15; box(s,.32,s,c,0,y,0); box(s+.12,.05,s+.12,C.gold,0,y+.32,0); y+=.37; }
      cone(.18,1.2,C.gold,0,y,0,8);
      for(const [a,b] of [[-1.6,-1.6],[1.6,-1.6],[-1.6,1.6],[1.6,1.6]]){ let yy=1.6; for(let i=0;i<4;i++){ box(.6-i*.1,.25,.6-i*.1,c,a,yy,b); yy+=.25; } cone(.1,.6,C.gold,a,yy,b,6); } },

    // church history sites
    kirtland(){ plate(3.4); path(1.4,.8,1.3); const c=C.white; box(4,2.4,2.6,c); gable(4,2.7,1,C.slate,0,2.4,0); windows(4,2.4,2.6,5,.35,.5);
      box(1.1,1.3,1.1,c,2.2,2.4,0); box(.85,.7,.85,c,2.2,3.7,0); cyl(.32,.36,.6,c,2.2,4.4,0,8); dome(.32,c,2.2,5,0); cone(.04,.4,C.dark,2.2,5.25,0,5);
      box(.5,.8,.05,C.red,2.3,0,1.31); },
    nauvoo(){ plate(3.4); path(1.4,.8,1.25); const c=C.lime; box(4,2.6,2.4,c); gable(4,2.5,.7,C.slate,0,2.6,0); windows(4,2.6,2.4,6,.3,.55);
      for(let i=0;i<7;i++) box(.16,2.6,.1,c,-1.9+i*3.8/6,0,1.25);
      box(1,1,1,C.white,2,2.6,0); box(.8,.8,.8,C.white,2,3.6,0); cyl(.32,.36,.6,C.white,2,4.4,0,8); dome(.34,C.gold,2,5,0); moroni(2,5.35,0,.6,true); },
    carthage(){ plate(2.8); path(1.2,.6,.95); const c=0xb7a487; box(3,1.9,1.9,c); gable(3,2,.8,C.dark,0,1.9,0); windows(3,1.9,1.9,4,.25,.3,0x3f5a3a); windows(3,1.9,1.9,4,1.15,.3,0x3f5a3a);
      box(.25,.6,.3,c,-1.35,2.3,0); box(.25,.6,.3,c,1.35,2.3,0); box(1.2,1.1,1.2,c,-.5,0,-1.4); gable(1.2,1.25,.5,C.dark,-.5,1.1,-1.4); },
    liberty(){ plate(2.4,C.stone); const c=0x8d887d; box(2,.12,2,c,0,0,0);
      box(2,1.4,.3,c,0,.12,-.85); box(.3,1.4,1.4,c,-.85,.12,.15); box(.3,1.4,.8,c,.85,.12,-.15);  // cut away on one side to show the dungeon
      box(.5,.5,.05,0x1c1c1c,0,.7,-.69); for(let i=0;i<4;i++) box(.04,.5,.06,0x555555,-.18+i*.12,.7,-.68);
      box(1.4,.06,.9,0x6b4a2e,-.15,.12,-.2); dome(2.1,glass(0xdde8f0,.12),0,0,0,.85); },
    adam(){ plate(3.4); hill(3.1,1.4,0x6f9a46); for(const [x,z,h] of [[-1.9,1.2,1.2],[-1.3,2,1],[2.1,-.6,1.3],[1.5,-1.7,1.1],[-.6,-2.3,1.2],[2.3,.9,1]]) hillTree(3.1,1.4,x,z,h);
      for(const [x,z,w] of [[0,0,.5],[.45,.1,.35],[-.4,.15,.35],[.05,.45,.3]]) box(w,.28,w*.8,0xb9b2a4,x,1.3,z); box(.7,.12,.5,0xa9a294,0,1.58,.05); },
    cumorah(){ plate(3.6); hill(3.3,1.9,0x6f9a46,0,0,1,.75); hillTree(3.3,1.9,-2.2,.9,1.3,1,.75,pine); hillTree(3.3,1.9,2.1,-1.1,1.4,1,.75,pine); hillTree(3.3,1.9,-1.3,-1.5,1.1,1,.75);
      box(.7,.5,.7,C.white,0,1.85,0); cyl(.18,.24,2.6,C.white,0,2.35,0,10); box(.42,.18,.42,C.white,0,4.9,0); moroni(0,5.08,0,.75); },
    grove(){ plate(3.2,0x5f8a3e); const T0=[[-1.9,.4],[-1.5,-1.3],[-.6,-2],[.8,-1.9],[1.8,-1.1],[2.1,.6],[1.4,1.7],[-.1,2.2],[-1.4,1.7],[-2.3,-.5],[.3,-2.6]];
      T0.forEach(([x,z],i)=>{ cyl(.07,.09,1.9,C.wood,x,0,z,6); sph(.75+(i%3)*.12,i%2?C.tree:C.tree2,x,2.3+(i%4)*.15,z,1.2); });
      add(new T.CylinderGeometry(.55,.9,3.4,20,1,true), glass(0xfff3c4,.28), 0, 1.7, .1); cyl(.9,.9,.02,0xf2e7a8,0,0,.1,24); },
    harmony(){ plate(3.2); box(6.2,.03,1.3,C.water,0,0,-1.8); box(1.6,1,1.1,C.white,.2,0,.4); gable(1.6,1.2,.6,C.slate,.2,1,.4); box(.2,.5,.2,C.brick,.8,1.2,.4);
      tree(-1.6,.6,1.4); tree(-1.1,1.6,1.1); tree(1.9,1.3,1.2); box(.5,.6,.5,C.stone,-.4,0,1.8); box(.7,.1,.7,C.stone,-.4,0,1.8); },

    // other churches and sites in Utah and Taiwan
    madeleine(){ plate(3.6); path(1.6,.9,2.2); const c=0xc9a479; box(4,2.2,2.2,c); gable(4,2.3,1.3,C.slate,0,2.2,0); windows(4,2.2,2.2,6,.3,.55);
      for(const z of [-.75,.75]){ box(.9,3.6,.9,c,2.3,0,z); pyr(.8,1.7,C.slate,2.3,3.6,z); }
      box(.8,2.5,1.6,c,2.3,0,0); cyl(.35,.35,.04,C.win,2.71,1.7,0,16).rotation.z=Math.PI/2; },
    summum(){ plate(2.8,C.stone); pyr(3,2.6,0xc9ad82); pyr(.48,.42,C.gold,0,2.18,0); box(.6,.8,.1,0x8a6a44,0,0,1.0); },
    jhangyuan(){ plate(3.2); path(1.2,.7,1.3); boat(4.6,1.8,.9,0x8a5a36,0xf2efe6,0,0,0); box(2.6,1,1.4,C.white,0,.9,0); gable(2.8,1.6,.6,C.blue,0,1.9,0);
      box(.1,1,.1,C.white,1.1,2.4,0); box(.5,.1,.1,C.white,1.1,3,0); },
    yayin(){ plate(2.8,0x6f9a46); box(2,1.1,1.3,C.white); gable(2.1,1.45,.65,C.blue,0,1.1,0); box(.6,.9,.6,C.white,1.1,0,0); pyr(.55,.6,C.blue,1.1,.9,0);
      box(.06,.6,.06,C.white,1.1,1.5,0); box(.32,.06,.06,C.white,1.1,1.85,0);
      boat(1.8,.45,.32,C.white,C.red,-.4,0,1.5); box(1.3,.05,.47,0x1b1b1b,-.4,.22,1.5); },

    // Buddhist sites
    tenthousand(){ plate(3.2); pagoda(9,1.1,.42,C.pink,C.yellow,.6,-.4,0,.9);
      for(let i=0;i<7;i++){ const z=2.2-i*.42; buddha(.12,C.gold,-1.3,0,z); buddha(.12,C.gold,-1.9,.0,z); } hall(1.4,.9,.6,C.red,C.yellow,1.6,1.4); },
    polin(){ plate(3.6); for(let i=0;i<3;i++) cyl(1.5-i*.3,1.6-i*.3,.35,C.stone,-.6,i*.35,-.4,24); buddha(1,C.bronze,-.6,1.05,-.4);
      hall(1.6,1,.7,C.red,C.yellow,1.8,1.6,0,2); path(1.5,.5,1.6); },
    fgs(){ plate(3.8,C.stone); box(1.8,.4,1.6,C.grey,0,0,-1.5); buddha(1.15,C.bronze,0,.4,-1.5);
      for(const x of [-1.5,1.5]) for(const z of [-.2,.9,2]) pagoda(4,.45,.42,0xd8cdb8,0x6b5b4a,x,z,0,.85); box(1,.01,3.6,0xe4dccb,0,0,.8); },
    chungtai(){ plate(3.4,C.stone); const c=0xd2ccc0; box(4.2,1.1,3,c); hip(4.6,3.4,.5,0x8d8a84,0,1.1,0,.6);
      let y=1.5, w=2; for(let i=0;i<7;i++){ box(w,.5,w*.9,c,0,y,0); box(w*.98,.18,w*.9+.02,C.win,0,y+.18,0); hip(w*1.25,w*1.15,.18,0x8d8a84,0,y+.5,0,.75); y+=.62; w*=.88; }
      cyl(.18,.3,.6,c,0,y,0,8); sph(.3,C.gold,0,y+.9,0); cone(.05,.8,C.gold,0,y+1.1,0,6); },
    phutok(){ plate(3,0x6e8f46); const r=add(new T.CylinderGeometry(.9,1.4,4.4,7,4),C.rock,0,2.2,0); r.rotation.y=.3;
      dome(.95,C.tree,0,4.35,0,.6); for(let i=0;i<4;i++){ const t=add(new T.TorusGeometry(1.42-i*.12,.05,4,18),C.wood,0,.8+i*.95,0); t.rotation.x=Math.PI/2; }
      stupa(1.9,1.2,.35,C.white,C.gold); pine(-2,.8,1.1); },
    tigercave(){ plate(3.4,0x6e8f46); const h=add(new T.ConeGeometry(2.6,4.2,7,3),0x7f8a74,0,2.1,0); h.rotation.y=.4;
      for(let i=0;i<10;i++){ const a=i*.7, rr=2.4-i*.22; box(.2,.05,.4,C.white,Math.cos(a)*rr,i*.42,Math.sin(a)*rr); }
      cyl(.9,.9,.2,C.white,0,3.6,0,16); chedi(.35,-.1,.35,C.gold,3.8); buddha(.35,C.gold,-.45,3.8,.3); },
    yinhe(){ plate(3,0x587d3b); const c=0x7c7466; box(4.2,4,1.6,c,0,0,-1.1); box(2,2.1,.9,0x23201c,-.5,.8,-.3);
      box(1.6,.9,1,C.white,-.5,.8,.15); hip(2.1,1.5,.55,C.red,-.5,1.7,.15,.4); for(const x of [-1.15,.15]) box(.06,.9,.06,C.red,x,.8,.66);
      box(.4,3.9,.12,glass(0xd8eefc,.8),1.4,.1,-.25); cyl(.6,.6,.03,C.water,1.4,0,.4,16); pine(-1.8,1.2,1.1); tree(1.9,1.4,1); },
    xiengthong(){ plate(3.4); path(1.3,.7,1.1); box(3.2,1.1,1.8,0xf0e6d0); box(.7,.8,.05,C.gold,0,.05,.92);
      thaiRoof(4.4,2.6,1.5,0x2f2620,0,.75,0,3); for(let i=0;i<5;i++) cone(.05,.35,C.gold,-.6+i*.3,2.35,0,5);
      tree(-2,1.4,1.5); pine(2.1,-1.3,1.2); },
    wisunarat(){ plate(3.4); cyl(1.15,1.25,.4,0xe9e4d8,-1,0,-.4,20); cyl(1.05,1.1,.25,0xe9e4d8,-1,.4,-.4,20); dome(1.0,0xd9d3c4,-1,.65,-.4,1); cone(.08,.5,C.gold,-1,1.6,-.4,6);
      box(1.8,.9,1.2,0xf0e6d0,1.3,0,.6); thaiRoof(2.4,1.7,.9,0x2f2620,1.3,.65,.6,2); tree(1.9,-1.7,1.2); },
    luohan(){ plate(3.2,C.stone); const y=hall(2.8,1.6,1,C.red,0x4a4642,0,-.4,0,2); cone(.05,.3,C.gold,0,y-.1,-.4,6);
      cyl(.25,.3,.35,C.bronze,0,0,1.5,10); dome(.27,C.bronze,0,.35,1.5); for(const x of [-1.6,1.6]) pagoda(5,.35,.32,C.white,0x4a4642,x,1.5,0,.86); },
    khamar(){ plate(3.6,0xd9c08e); for(let i=0;i<16;i++){ const a=i/16*Math.PI*2; stupa(Math.cos(a)*2.9,Math.sin(a)*2.9,.18,C.white,C.gold); }
      box(1.6,1,1.2,C.white,0,0,0); hip(2.1,1.6,.6,0x5a4636,0,1,0,.4); cone(.05,.3,C.gold,0,1.55,0,6); stupa(.9,1.4,.28,C.white,C.gold); stupa(-.9,1.4,.28,C.white,C.gold); },
    aripala(){ plate(3.6,0x5f8a3e); hill(3.4,.9,0x6c8f4a);
      sph(1.15,0xf2ece0,0,2.25,-.6,.95,1.05); for(const sx of [-1,1]){ const e=sph(.85,0xe6dccb,sx*1.15,2.2,-.7,1.05,.25); e.rotation.y=sx*.35; }
      box(1.6,.25,.5,C.gold,0,3.15,-.6); hip(1.8,.8,.35,C.gold,0,3.35,-.6,.2);
      for(let i=0;i<8;i++) box(.55,.18,.3,C.stone,0,.9+1.1-i*.15,.5+i*.28);  // the trunk: steps down the hill
      sph(.12,0x2b2b2b,-.45,2.45,.42); sph(.12,0x2b2b2b,.45,2.45,.42); },
    gandan(){ plate(3.4,C.stone); path(1.4,.8,1.3); const c=C.white; box(2.6,3,2.2,c); box(2.62,.35,2.22,C.red,0,2.4,0);
      hip(3.4,3,.6,0x3d6e55,0,3,0,.55); box(1.8,.6,1.5,c,0,3.4,0); hip(2.5,2.1,.5,0x3d6e55,0,4,0,.3); cone(.12,.6,C.gold,0,4.4,0,6);
      for(const x of [-2.2,2.2]) stupa(x,.8,.35,C.white,C.gold); },
    choijin(){ plate(3.4,C.stone); hall(2.4,1.4,.9,C.red,0x3f7a57,0,-.6,0,2); hall(1.2,.7,.55,C.red,0x3f7a57,-1.8,1.4); hall(1.2,.7,.55,C.red,0x3f7a57,1.8,1.4);
      box(4.8,.5,.15,0xc4b9a6,0,0,2.6); },

    // Japan
    fushimi(){ plate(3.2,0x5f8a3e); for(let i=0;i<7;i++) torii(0,2.2-i*.65,1.5,0); box(1.6,.01,4.6,C.stone,0,0,0);
      for(const [x,z] of [[-1.6,1.3],[1.7,.8],[-1.7,-1.2],[1.5,-1.6]]) pine(x,z,1.6); },
    kinkaku(){ plate(3.4,C.water); box(2.2,.2,2.2,C.stone,-.2,0,-.4); const x=-.2, z=-.4;
      box(1.6,.7,1.3,0xf1e8d4,x,.2,z); hip(2.1,1.8,.3,0x5c4a36,x,.9,z,.6);
      box(1.4,.6,1.1,C.gold,x,1.2,z); hip(1.9,1.6,.3,0x5c4a36,x,1.8,z,.6);
      box(1,.55,.85,C.gold,x,2.1,z); hip(1.5,1.3,.6,0x5c4a36,x,2.65,z,.08); cone(.05,.35,C.gold,x,3.2,z,5);
      box(1.2,.15,.9,0x6d8f45,1.6,0,1.4); pine(1.6,1.4,.9); pine(-2,1.2,1); },
    kiyomizu(){ plate(3.6,0x5f8a3e); for(let i=0;i<5;i++) for(let j=0;j<4;j++) cyl(.06,.06,1.4,C.wood,-1.6+i*.55,0,.4+j*.45,6);
      box(2.8,.12,1.8,0x9c7b55,-.5,1.4,1.05); box(2.6,1,1.8,0xa47e55,-.5,1.52,-.6); hip(3.6,2.9,.9,0x4a3b30,-.5,2.52,-.6,.35);
      pagoda(3,.55,.55,C.verm,0x3d3530,1.9,-1.3,0,.9); },
  };

  // generic shapes for sites added later; pick one in the Edit form
  const GENERIC = {
    "temple-lds":   () => lds({}),
    "temple-lds-gold": () => lds({mor:false, top:"gold"}),
    "chapel":       () => { plate(2.6); box(2,1.1,1.3,C.white); gable(2.1,1.45,.65,C.slate,0,1.1,0); box(.6,1.2,.6,C.white,1.1,0,0); pyr(.6,1.2,C.slate,1.1,1.2,0); },
    "church":       () => SITES.madeleine(),
    "buddhist-hall":() => { plate(3); hall(2.6,1.5,1,C.red,C.yellow,0,0,0,2); },
    "pagoda":       () => { plate(2.4); pagoda(5,.8,.5,C.verm,0x3d3530); },
    "stupa":        () => { plate(2.4); stupa(0,0,1,C.white,C.gold); },
    "thai-temple":  () => { plate(3); box(2.6,1,1.6,C.white); thaiRoof(3.6,2.2,1.3,C.red,0,.7,0,3); chedi(1.8,-1,.3); },
    "shrine":       () => { plate(2.8,0x5f8a3e); torii(0,1.2,1.6); box(1.4,.7,1,0xa47e55,0,0,-.6); gable(1.5,1.4,.7,0x4a3b30,0,.7,-.6); },
    "mosque":       () => { plate(3); box(2.4,1.2,2.4,C.white); cyl(.8,.8,.3,C.white,0,1.2,0,16); dome(.8,0x6ea3a0,0,1.5,0,1.2); cone(.04,.4,C.gold,0,2.4,0,5);
                            cyl(.16,.2,3.2,C.white,1.6,0,1.2,10); cone(.18,.6,0x6ea3a0,1.6,3.2,1.2,10); },
    "hill":         () => { plate(3); hill(2.8,1.6,0x6f9a46); hillTree(2.8,1.6,-1.4,1,1.2); hillTree(2.8,1.6,1.5,-.8,1.1); },
    "grove":        () => SITES.grove(),
    "monument":     () => { plate(2.4); box(.8,.5,.8,C.stone); cyl(.2,.26,2.4,C.stone,0,.5,0,10); },
  };

  const LABELS = { "temple-lds":"Temple with angel Moroni", "temple-lds-gold":"Temple with gold-tipped spire", chapel:"Chapel", church:"Cathedral", "buddhist-hall":"Buddhist hall",
    pagoda:"Pagoda", stupa:"Stupa", "thai-temple":"Thai temple", shrine:"Shinto shrine", mosque:"Mosque", hill:"Sacred hill", grove:"Grove", monument:"Monument" };

  function build(key){
    T = T || window.THREE;
    if(!T) throw new Error("three.js not loaded");
    const root = new T.Group(); G = root;
    (SITES[key] || GENERIC[key] || GENERIC.chapel)();
    G = null;
    const b = new T.Box3().setFromObject(root), s = new T.Vector3(); b.getSize(s);
    const k = 1 / Math.max(s.x, s.z, s.y * 1.15);
    const outer = new T.Group(); root.position.set(-(b.min.x+b.max.x)/2*k, -b.min.y*k, -(b.min.z+b.max.z)/2*k); root.scale.setScalar(k);
    outer.add(root); outer.userData.height = s.y * k;
    outer.traverse(o => { if(o.isMesh) o.frustumCulled = false; });
    return outer;
  }
  function lights(scene){
    T = T || window.THREE;
    scene.add(new T.HemisphereLight(0xffffff, 0x5a6070, .7));
    const sun = new T.DirectionalLight(0xfff4e2, .75); sun.position.set(.6, 1, .8); scene.add(sun);
    const fill = new T.DirectionalLight(0xdfe8ff, .25); fill.position.set(-.8, .4, -.6); scene.add(fill);
  }

  window.SacredModels = { load, build, lights, has: k => !!(SITES[k] || GENERIC[k]), generic: LABELS, sites: () => Object.keys(SITES) };
})();
