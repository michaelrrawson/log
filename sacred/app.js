// Sacred Sites: a 3D satellite map of sacred places Michael has been, each drawn as a small 3D model.
// Shares the Log's Mapbox token, Supabase project, editor login and photo bucket (see ../README.md).
"use strict";
const CFG = window.LOG_CONFIG || {};
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const STYLES = { satellite:"mapbox://styles/mapbox/satellite-streets-v12", terrain:"mapbox://styles/mapbox/outdoors-v12" };
const REGIONS = ["Utah","United States","Taiwan","Hong Kong and China","Japan and Korea","Southeast Asia","Mongolia"];
const Z3D = 6;            // below this zoom (globe view) the map shows pictures of the models instead of live 3D
const iconPx = z => Math.round(Math.max(30, Math.min(80, 8 + z*4.4)));
function toast(msg){ const t=$("#toast"); t.textContent=msg; t.hidden=false; clearTimeout(toast.t); toast.t=setTimeout(()=>t.hidden=true,2800); }

/* ---------- data ---------- */
const sb = (CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase) ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
  auth:{ lock: async (name, _t, fn) => {   // same stuck-lock guard as the Log
    if(!navigator.locks) return fn();
    const ctl=new AbortController(); const timer=setTimeout(()=>ctl.abort(),3000);
    try{ return await navigator.locks.request(name,{signal:ctl.signal},async()=>{ clearTimeout(timer); return fn(); }); }
    catch(err){ if(err&&err.name==="AbortError") return fn(); throw err; }
  } }
}) : null;
const pub = sb ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth:{ persistSession:false, autoRefreshToken:false, detectSessionInUrl:false, storageKey:"sb-sacred-public" } }) : null;
const photoUrl = p => sb ? sb.storage.from("photos").getPublicUrl(p.path).data.publicUrl : "";
let sites=[], selected=null, hover=null, canEdit=false, source="";
const norm = r => ({ ...r, lat:+r.lat, lng:+r.lng, name:r.name||"Untitled", place:r.place||"", country:r.country||"", region:r.region||"", tradition:r.tradition||"",
  model:r.model||"chapel", visits:r.visits||"", notes:r.notes||"", photos:Array.isArray(r.photos)?r.photos:[] });
async function loadSites(){
  if(pub){ const {data,error}=await pub.from("sacred_sites").select("*"); if(!error){ sites=data.map(norm); source="live"; return; } console.warn("Supabase unavailable, using built-in list", error); }
  sites=(window.SACRED_SEED||[]).map(norm); source="seed";
}
const byId = id => sites.find(s=>s.id===id);
const regionRank = r => { const i=REGIONS.indexOf(r); return i<0?REGIONS.length:i; };
const order = () => [...sites].sort((a,b)=>regionRank(a.region)-regionRank(b.region)||a.region.localeCompare(b.region)||a.name.localeCompare(b.name));

/* ---------- filter ---------- */
const filt={q:"",trad:new Set(),region:new Set()};
const isShown = s => (!filt.trad.size||filt.trad.has(s.tradition)) && (!filt.region.size||filt.region.has(s.region)) &&
  (!filt.q || [s.name,s.place,s.country,s.region,s.tradition,s.notes,s.visits].join(" ").toLowerCase().includes(filt.q));
const shown = () => order().filter(isShown);
function renderChips(){
  const tr=[...new Set(sites.map(s=>s.tradition).filter(Boolean))].sort(), rg=[...new Set(sites.map(s=>s.region).filter(Boolean))].sort((a,b)=>regionRank(a)-regionRank(b));
  const chip=(k,v)=>`<button type="button" class="chip${filt[k].has(v)?" on":""}" data-k="${k}" data-v="${esc(v)}">${esc(v)}</button>`;
  $("#chips").innerHTML=tr.map(v=>chip("trad",v)).join("")+`<span class="chipsep"></span>`+rg.map(v=>chip("region",v)).join("")+
    (filt.trad.size||filt.region.size?`<span class="chipsep"></span><button type="button" class="chip clear" data-clear="1">Clear</button>`:"");
}
$("#filterBtn").onclick=()=>{ const c=$("#chips"), open=c.hidden; c.hidden=!open; $("#filterBtn").setAttribute("aria-expanded",open); };
$("#chips").addEventListener("click",ev=>{ const b=ev.target.closest(".chip"); if(!b) return;
  if(b.dataset.clear){ filt.trad.clear(); filt.region.clear(); } else { const set=filt[b.dataset.k]; set.has(b.dataset.v)?set.delete(b.dataset.v):set.add(b.dataset.v); }
  afterFilter(); });
$("#q").addEventListener("input",ev=>{ filt.q=ev.target.value.trim().toLowerCase(); afterFilter(); });
function afterFilter(){ renderChips(); renderList(); declutter(true); if(!selected) renderSheet(); }

/* ---------- pictures of the models (list, overview, globe view) ---------- */
const thumbs={};
let studio=null;
function studioRenderer(){
  if(studio) return studio;
  const r=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true}); r.setPixelRatio(1); r.setClearColor(0x000000,0);
  const scene=new THREE.Scene(); SacredModels.lights(scene);
  const cam=new THREE.PerspectiveCamera(30,1,.01,100);
  studio={r,scene,cam}; return studio;
}
function makeThumbs(){
  stopViewer(); const {r,scene,cam}=studioRenderer(); r.setSize(160,160);
  cam.aspect=1; cam.updateProjectionMatrix(); cam.position.set(0,1.25,2.3); cam.lookAt(0,.38,0);
  for(const s of sites){ if(thumbs[s.model]) continue;
    const m=SacredModels.build(s.model); m.rotation.y=-.5; scene.add(m); r.clear(); r.render(scene,cam); thumbs[s.model]=r.domElement.toDataURL("image/png"); scene.remove(m); }
}
const thumb = s => thumbs[s.model] || "";

/* ---------- list ---------- */
function renderList(){
  const l=shown(), box=$("#list");
  $("#nSites").textContent=sites.length; $("#nCountries").textContent=new Set(sites.map(s=>s.country).filter(Boolean)).size;
  $("#nTrad").textContent=new Set(sites.map(s=>s.tradition).filter(Boolean)).size;
  if(!l.length){ box.innerHTML=`<p class="emptylist">${sites.length?"Nothing matches.":"No sites yet."}</p>`; return; }
  let html="", last=null;
  for(const s of l){ if(s.region!==last){ html+=`<div class="year label">${esc(s.region||"Elsewhere")}</div>`; last=s.region; }
    html+=`<button type="button" class="site-row" data-id="${esc(s.id)}"${s.id===selected?' aria-current="true"':""}>${thumb(s)?`<img src="${thumb(s)}" alt="">`:`<span class="ph0"></span>`}<span><span class="t">${esc(s.name)}</span><span class="m">${esc(s.place)}</span></span></button>`; }
  box.innerHTML=html;
}
$("#list").addEventListener("click",ev=>{ const b=ev.target.closest(".site-row"); if(b) select(b.dataset.id,{fly:true}); });
$("#tally").onclick=()=>{ select(null); fitAll(); };

/* ---------- map ---------- */
let map=null, styleKey="satellite", markers={}, models={}, drawn=new Set(), flatNow=null;
function initMap(){
  if(!window.mapboxgl || !CFG.mapboxToken){ $("#mapErr").hidden=false; $("#mapErr").textContent="The map couldn't load. Check the Mapbox token in config.js."; return; }
  mapboxgl.accessToken=CFG.mapboxToken;
  map=new mapboxgl.Map({container:"map", style:STYLES.satellite, projection:"globe", center:[-170,35], zoom:1.6, pitch:0, antialias:true});
  window.__sacredMap=map;
  map.addControl(new mapboxgl.NavigationControl({visualizePitch:true}),"top-right");
  map.addControl(new mapboxgl.ScaleControl({unit:"imperial"}),"bottom-left");
  map.on("style.load",setupStyle);
  map.on("render",()=>declutter(false));
  ["mousedown","touchstart","wheel"].forEach(ev=>map.on(ev,stopCam));
  map.on("click",ev=>{ if(picking){ picking(ev.lngLat); } });
  map.on("error",e=>{ if(e&&e.error&&/401|403|token/i.test(String(e.error.message||e.error.status))){ $("#mapErr").hidden=false; $("#mapErr").textContent="Mapbox refused the token. If it's restricted, check that this site's address is on its URL list."; } });
}
function setupStyle(){
  if(!map.getSource("dem")) map.addSource("dem",{type:"raster-dem",url:"mapbox://mapbox.mapbox-terrain-dem-v1",tileSize:512,maxzoom:14});
  map.setTerrain({source:"dem",exaggeration:1.35});
  map.setFog({range:[1,9],color:"rgb(186,210,235)","high-color":"rgb(36,92,223)","horizon-blend":0.03,"space-color":"rgb(8,10,20)","star-intensity":0.25});
  if(!map.getLayer("sacred3d")) map.addLayer(layer3d());
}
// One custom layer draws every visible model. Each is rendered on its own with its whole transform folded into
// the projection matrix, computed in double precision here, so tiny models far from the origin don't jitter.
function layer3d(){
  let renderer, scene, camera;
  return { id:"sacred3d", type:"custom", renderingMode:"3d",
    onAdd(m, gl){ renderer=new THREE.WebGLRenderer({canvas:m.getCanvas(), context:gl, antialias:true}); renderer.autoClear=false;
      scene=new THREE.Scene(); SacredModels.lights(scene); camera=new THREE.Camera();
      for(const k of Object.keys(models)) delete models[k]; },
    render(gl, matrix){
      const z=map.getZoom(); if(z<Z3D) return;
      const base=new THREE.Matrix4().fromArray(matrix), now=performance.now(), px=iconPx(z);
      let spin=false;
      for(const id of drawn){ const s=byId(id); if(!s) continue;
        let g=models[s.id];
        if(!g || g.userData.model!==s.model){ if(g) scene.remove(g); g=SacredModels.build(s.model); g.userData.model=s.model; models[s.id]=g; scene.add(g); }
        const on=s.id===selected, size=px*(on?1.6:s.id===hover?1.25:1);
        const elev=map.queryTerrainElevation([s.lng,s.lat],{exaggerated:true})||0;
        const mc=mapboxgl.MercatorCoordinate.fromLngLat([s.lng,s.lat],elev);
        const mpp=40075016.686*Math.cos(s.lat*Math.PI/180)/(512*Math.pow(2,z));
        const k=mc.meterInMercatorCoordinateUnits()*size*mpp;
        const rot=on&&!reduce ? (now/1000*.35)%(Math.PI*2) : 0; if(on&&!reduce) spin=true;
        const l=new THREE.Matrix4().makeTranslation(mc.x,mc.y,mc.z).scale(new THREE.Vector3(k,-k,k))
          .multiply(new THREE.Matrix4().makeRotationX(Math.PI/2)).multiply(new THREE.Matrix4().makeRotationY(rot));
        for(const o of scene.children) if(o.isGroup) o.visible = o===g;
        camera.projectionMatrix=base.clone().multiply(l);
        renderer.resetState(); renderer.render(scene,camera);
      }
      if(spin) map.triggerRepaint();
    } };
}
function drawMarkers(){
  if(!map) return;
  for(const m of Object.values(markers)) m.remove(); markers={};
  for(const s of sites){
    const wrap=document.createElement("div"); wrap.className="mkwrap";
    const el=document.createElement("button"); el.type="button"; el.className="siteMk"+(s.id===selected?" on":""); el.setAttribute("aria-label",s.name); wrap.appendChild(el);
    el.innerHTML=`<img alt="" src="${thumb(s)}"><span class="tip">${esc(s.name)}<span class="mono">${esc(s.place)}</span></span><span class="n"></span>`;
    el.addEventListener("click",ev=>{ ev.stopPropagation(); if(picking) return; const n=+el.dataset.n||0;
      if(n>0 && map.getZoom()<13){ const pts=[s,...(groups[s.id]||[]).map(byId)]; const b=new mapboxgl.LngLatBounds(); pts.forEach(p=>b.extend([p.lng,p.lat]));
        stopCam(); map.fitBounds(b,{padding:120,maxZoom:15.5,pitch:50,duration:reduce?0:1800}); return; }
      select(s.id,{fly:true}); });
    el.addEventListener("mouseenter",()=>{ hover=s.id; map.triggerRepaint(); });
    el.addEventListener("mouseleave",()=>{ if(hover===s.id){ hover=null; map.triggerRepaint(); } });
    markers[s.id]=new mapboxgl.Marker({element:wrap,anchor:"bottom"}).setLngLat([s.lng,s.lat]).addTo(map);
  }
  declutter(true);
}
// Keep icons from piling on top of each other: the selected site wins, then sites in list order; a site hidden
// behind another adds to that one's count, and clicking a counted icon zooms in on the group.
let groups={}, lastSig="";
function declutter(force){
  if(!map || !Object.keys(markers).length) return;
  const z=map.getZoom(), px=iconPx(z), flat=z<Z3D, R=px*.62;
  if(flat!==flatNow){ flatNow=flat; $("#chartwrap").classList.toggle("flat",flat); }
  $("#map").style.setProperty("--px",px+"px");
  const c=map.getCenter(), rad=Math.PI/180, far=z<5 ? (s=>{ const a=Math.sin(s.lat*rad)*Math.sin(c.lat*rad)+Math.cos(s.lat*rad)*Math.cos(c.lat*rad)*Math.cos((s.lng-c.lng)*rad); return a<.12; }) : (()=>false);
  const list=shown().filter(s=>!far(s)), sel=list.find(s=>s.id===selected), pri=sel?[sel,...list.filter(s=>s!==sel)]:list;
  const kept=[], g={};
  for(const s of pri){ const p=map.project([s.lng,s.lat]);
    const near=kept.find(k=>Math.hypot(k.p.x-p.x,k.p.y-p.y)<R);
    if(near) (g[near.s.id]=g[near.s.id]||[]).push(s.id); else kept.push({s,p}); }
  const keep=new Set(kept.map(k=>k.s.id));
  const sig=[...keep].join()+"|"+Object.entries(g).map(([k,v])=>k+v.length).join()+"|"+selected;
  if(!force && sig===lastSig) return; lastSig=sig; groups=g; drawn=keep;
  for(const [id,m] of Object.entries(markers)){ const w=m.getElement(), el=w.firstChild, n=(g[id]||[]).length;
    w.style.display=keep.has(id)?"":"none"; el.dataset.n=n; el.querySelector(".n").textContent=n?"+"+n:""; el.classList.toggle("on",id===selected); }
  map.triggerRepaint();
}
// Longitudes are circular: centre on the widest gap's opposite side so a US-to-Asia set spans the Pacific, not Europe.
function lngSpan(l){
  const xs=[...new Set(l.map(s=>((s.lng%360)+360)%360))].sort((a,b)=>a-b); if(xs.length<2) return {c:l[0].lng,w:0,from:l[0].lng};
  let gap=-1, at=0; xs.forEach((x,i)=>{ const nx=i===xs.length-1?xs[0]+360:xs[i+1]; if(nx-x>gap){ gap=nx-x; at=i; } });
  const from=xs[(at+1)%xs.length], w=360-gap; let c=from+w/2; if(c>180) c-=360; return {c,w,from};
}
function fitAll(){
  if(!map) return; const l=shown(); if(!l.length) return; stopCam();
  const sp=lngSpan(l), lat=(Math.min(...l.map(s=>s.lat))+Math.max(...l.map(s=>s.lat)))/2;
  if(sp.w>100){ map.flyTo({center:[sp.c,Math.max(-60,Math.min(60,lat))],zoom:1.5,pitch:0,bearing:0,duration:reduce?0:2400,essential:true}); return; }
  const b=new mapboxgl.LngLatBounds(); l.forEach(s=>{ let x=s.lng; while(x<sp.from-1e-9) x+=360; b.extend([x>180?x-360:x,s.lat]); });
  if(l.length===1){ flyTo(l[0]); return; }
  map.fitBounds(b,{padding:{top:90,bottom:70,left:60,right:60},maxZoom:12.5,pitch:l.length>1&&sp.w<3?45:0,bearing:0,duration:reduce?0:2200});
}
$("#mapctl").addEventListener("click",ev=>{ const b=ev.target.closest("button"); if(!b||!map) return;
  if(b.dataset.z==="all") fitAll();
  if(b.dataset.z==="globe"){ stopCam(); map.flyTo({center:[-170,35],zoom:1.5,pitch:0,bearing:0,duration:reduce?0:2200}); }
  if(b.dataset.z==="style"){ styleKey=styleKey==="satellite"?"terrain":"satellite"; b.textContent=styleKey==="satellite"?"Terrain":"Satellite"; map.setStyle(STYLES[styleKey]); } });

// camera glide between nearby sites without bobbing over 3D terrain (same approach as the Log)
const easeIO = t => t<.5 ? 4*t*t*t : 1-Math.pow(-2*t+2,3)/2;
let camAnim=null;
function stopCam(){ if(camAnim){ cancelAnimationFrame(camAnim.raf); camAnim=null; } }
function slerp(a,b,t){ let d=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3]; if(d<0){ b=b.map(v=>-v); d=-d; }
  if(d>.9995){ const r=a.map((v,i)=>v+(b[i]-v)*t), n=Math.hypot(...r); return r.map(v=>v/n); }
  const th=Math.acos(d), s0=Math.sin((1-t)*th)/Math.sin(th), s1=Math.sin(t*th)/Math.sin(th); return a.map((v,i)=>v*s0+b[i]*s1); }
function glideTo(cam){
  stopCam(); const from=map.getFreeCameraOptions(), p0=from.position, q0=[...from.orientation];
  map.jumpTo(cam); const to=map.getFreeCameraOptions(), p1=to.position, q1=[...to.orientation]; map.setFreeCameraOptions(from);
  const d=Math.hypot(p1.x-p0.x,p1.y-p0.y), km=d*40075;
  const dur=km<40?Math.min(2400,1400+km*25):Math.min(4500,2400+Math.log10(1+km)*650), lift=km<40?d*.12:d*.45, t0=performance.now(); camAnim={raf:0};
  const step=now=>{ const t=Math.min(1,(now-t0)/dur), e=easeIO(t);
    map.setFreeCameraOptions(new mapboxgl.FreeCameraOptions(new mapboxgl.MercatorCoordinate(p0.x+(p1.x-p0.x)*e,p0.y+(p1.y-p0.y)*e,p0.z+(p1.z-p0.z)*e+lift*Math.sin(Math.PI*e)),slerp(q0,q1,e)));
    if(t<1&&camAnim){ camAnim.raf=requestAnimationFrame(step); return; } if(!camAnim) return; camAnim=null;
    map.easeTo({...cam,duration:900,easing:t=>1-Math.pow(1-t,3),essential:true}); };
  camAnim.raf=requestAnimationFrame(step);
}
function flyTo(s){
  if(!map) return; const cam={center:[s.lng,s.lat],zoom:16.3,pitch:62,bearing:-25,padding:{top:120,bottom:0,left:0,right:0}};
  map.stop(); if(reduce){ stopCam(); map.jumpTo(cam); return; }
  if(map.getZoom()<6){ stopCam(); map.flyTo({...cam,duration:4200,curve:1.4,easing:easeIO,essential:true}); return; }
  glideTo(cam);
}

/* ---------- selection, links ---------- */
function setUrl(id,title){ try{ const u=new URL(location.href); u.searchParams.delete("s"); if(id) u.searchParams.set("s",id); history.replaceState(null,"",u); document.title=title?`${title} · Sacred Sites`:"Sacred Sites"; }catch{} }
function select(id,{fly=false}={}){
  selected=id&&byId(id)?id:null; const s=byId(selected);
  setUrl(selected,s&&s.name); $("#readBtn").hidden=!s;
  renderList(); renderSheet(); declutter(true);
  const row=document.querySelector(`.site-row[aria-current="true"]`); if(row) row.scrollIntoView({block:"nearest"});
  if(s&&fly) flyTo(s);
}
$("#readBtn").onclick=()=>$("#sheet").scrollIntoView({behavior:reduce?"auto":"smooth"});

/* ---------- the sheet ---------- */
let viewer=null;
function renderSheet(){
  const box=$("#sheetIn"), s=byId(selected); stopViewer();
  if(!s){ box.innerHTML=overviewHTML(); box.querySelectorAll("[data-open]").forEach(b=>b.onclick=()=>{ select(b.dataset.open,{fly:true}); $("#chartwrap").scrollIntoView({behavior:reduce?"auto":"smooth"}); }); return; }
  const gmaps=`https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}`, gearth=`https://earth.google.com/web/@${s.lat},${s.lng},400a,900d,35y,0h,60t,0r`;
  box.innerHTML=`
    <div class="kicker label"><span>${esc(s.tradition)}</span><span>${esc(s.region)}</span></div>
    <h2 class="ttl">${esc(s.name)}</h2>
    <p class="place">${esc([s.place,s.country].filter(Boolean).join(" · "))}</p>
    <dl class="specs">
      <div><dt class="label">Visited</dt><dd>${s.visits?esc(s.visits):`<span style="color:var(--muted)">Date to add</span>`}</dd></div>
      <div><dt class="label">Tradition</dt><dd>${esc(s.tradition||"—")}</dd></div>
      <div><dt class="label">Coordinates</dt><dd><span id="dec">${s.lat.toFixed(5)}, ${s.lng.toFixed(5)}</span> · <button type="button" id="copyBtn">Copy</button></dd></div>
      <div><dt class="label">Elsewhere</dt><dd><a href="${gmaps}" target="_blank" rel="noopener">Google Maps</a> · <a href="${gearth}" target="_blank" rel="noopener">Google Earth</a></dd></div>
      <div><dt class="label">Share</dt><dd><button type="button" id="shareBtn">Copy link</button></dd></div>
    </dl>
    <div class="block"><div class="bhead label"><span>Experiences</span></div><p class="notes${s.notes?"":" empty"}">${s.notes?esc(s.notes):(canEdit?"Nothing written yet. Choose Edit to write about being here.":"Nothing written yet.")}</p></div>
    <div class="block"><div class="bhead label"><span>Photos</span><span class="mono">${s.photos.length}</span></div>
      ${s.photos.length||canEdit?`<div class="gallery" id="gallery">${s.photos.map((p,i)=>`<figure class="ph"><img src="${esc(photoUrl(p))}" alt="${esc(p.name||`Photo ${i+1} from ${s.name}`)}" loading="lazy">${canEdit?`<button class="x" type="button" data-del="${i}">Remove</button>`:""}</figure>`).join("")}${canEdit?`<button class="drop" id="drop" type="button"><strong>Add photos</strong><span>Click or drop images</span></button>`:""}</div>`:`<p class="notes empty">No photos.</p>`}
      <input type="file" id="fileIn" accept="image/*" multiple hidden><p class="status" id="upStatus"></p></div>
    <div class="block"><div class="bhead label"><span>Model</span><span>Drag to turn</span></div><div class="viewer" id="viewer"></div></div>
    ${canEdit?`<div class="acts"><button class="btn solid label" id="editBtn" type="button">Edit</button><span class="sp"></span><span id="delWrap"><button class="del label" id="delBtn" type="button">Delete site</button></span></div>`:""}`;
  const q=x=>box.querySelector(x);
  q("#copyBtn").onclick=async()=>{ try{ await navigator.clipboard.writeText(q("#dec").textContent); q("#copyBtn").textContent="Copied"; }catch{ q("#copyBtn").textContent="Select and copy"; } };
  q("#shareBtn").onclick=async ev=>{ const url=location.origin+location.pathname+"?s="+encodeURIComponent(s.id), btn=ev.target;
    try{ await navigator.clipboard.writeText(url); btn.textContent="Link copied"; }catch{ btn.textContent=url; } setTimeout(()=>{ if(btn.isConnected) btn.textContent="Copy link"; },2400); };
  box.querySelectorAll(".ph img").forEach(m=>{ const set=()=>{ if(m.naturalWidth) m.closest(".ph").style.setProperty("--ar",(m.naturalWidth/m.naturalHeight).toFixed(3)); }; m.complete?set():m.addEventListener("load",set,{once:true}); });
  const gal=q("#gallery"); if(gal) gal.addEventListener("click",ev=>{ const d=ev.target.closest("[data-del]"); if(d){ removePhoto(s,+d.dataset.del,d); return; }
    const img=ev.target.closest("img"); if(img) lightbox(s.photos.map(p=>photoUrl(p)),[...gal.querySelectorAll("img")].indexOf(img)); });
  const drop=q("#drop"); if(drop){ drop.onclick=()=>q("#fileIn").click(); q("#fileIn").onchange=ev=>uploadPhotos(s,[...ev.target.files]);
    drop.addEventListener("dragover",ev=>{ev.preventDefault();drop.classList.add("over");}); drop.addEventListener("dragleave",()=>drop.classList.remove("over"));
    drop.addEventListener("drop",ev=>{ev.preventDefault();drop.classList.remove("over");uploadPhotos(s,[...ev.dataTransfer.files].filter(f=>f.type.startsWith("image/")));}); }
  if(q("#editBtn")) q("#editBtn").onclick=()=>openForm(s);
  const dw=q("#delWrap"); if(dw) dw.addEventListener("click",async ev=>{ const a=ev.target.closest("button"); if(!a) return;
    if(a.id==="delBtn"){ dw.innerHTML=`<span>Delete for good?</span> <button class="del" type="button" id="delYes">Delete</button> <button class="link" type="button" id="delNo">Keep</button>`; return; }
    if(a.id==="delNo"){ dw.innerHTML=`<button class="del label" id="delBtn" type="button">Delete site</button>`; return; }
    if(a.id==="delYes"){ const {error}=await sb.from("sacred_sites").delete().eq("id",s.id); if(error){ toast("Couldn't delete: "+error.message); return; }
      if(s.photos.length) await sb.storage.from("photos").remove(s.photos.map(p=>p.path)); selected=null; toast("Deleted"); refresh(); } });
  startViewer(q("#viewer"), s.model);
}
function overviewHTML(){
  const l=shown(), counts={}; sites.forEach(s=>counts[s.tradition]=(counts[s.tradition]||0)+1);
  return `<div class="kicker label"><span>Overview</span></div>
    <h2 class="ttl">Sacred places I've been</h2>
    <p class="place">${sites.length} sites in ${new Set(sites.map(s=>s.country)).size} countries. Pick one on the map or below to read about it.</p>
    <div class="block"><div class="bhead label"><span>By tradition</span></div><ul class="trads">${Object.entries(counts).sort((a,b)=>b[1]-a[1]).map(([t,n])=>`<li><span>${esc(t||"Other")}</span><span class="mono">${n}</span></li>`).join("")}</ul></div>
    <div class="block"><div class="bhead label"><span>Every site</span><span class="mono">${l.length}</span></div>
      <div class="overview">${l.map(s=>`<button type="button" data-open="${esc(s.id)}">${thumb(s)?`<img src="${thumb(s)}" alt="">`:""}<span class="t">${esc(s.name)}</span><span class="m">${esc(s.place)}</span></button>`).join("")}</div></div>
    ${source==="seed"?`<p class="status">Showing the built-in list; the database didn't answer, so notes and photos aren't shown.</p>`:""}`;
}
// a slowly turning model you can drag around
function startViewer(el, key){
  if(!el) return; const {r,scene,cam}=studioRenderer(); stopViewer();
  const m=SacredModels.build(key); scene.add(m); el.appendChild(r.domElement);
  const st={m,el,ry:-.5,rx:.42,drag:null,raf:0,auto:!reduce};
  const size=()=>{ const w=el.clientWidth, h=el.clientHeight; r.setPixelRatio(Math.min(2,devicePixelRatio||1)); r.setSize(w,h,false); cam.aspect=w/h; cam.updateProjectionMatrix(); };
  const ro=new ResizeObserver(size); ro.observe(el); size(); st.ro=ro;
  el.onpointerdown=ev=>{ st.drag={x:ev.clientX,y:ev.clientY,ry:st.ry,rx:st.rx}; st.auto=false; el.setPointerCapture(ev.pointerId); };
  el.onpointermove=ev=>{ if(!st.drag) return; st.ry=st.drag.ry+(ev.clientX-st.drag.x)*.01; st.rx=Math.max(.05,Math.min(1.2,st.drag.rx+(ev.clientY-st.drag.y)*.006)); };
  el.onpointerup=el.onpointercancel=()=>{ st.drag=null; };
  const tick=()=>{ if(!el.isConnected){ stopViewer(); return; } if(st.auto) st.ry+=.004;
    const d=2.9; cam.position.set(0, .4+Math.sin(st.rx)*d, Math.cos(st.rx)*d); cam.lookAt(0,.4,0); m.rotation.y=st.ry;
    r.render(scene,cam); st.raf=requestAnimationFrame(tick); };
  viewer=st; tick();
}
function stopViewer(){ if(!viewer) return; cancelAnimationFrame(viewer.raf); viewer.ro&&viewer.ro.disconnect(); studio.scene.remove(viewer.m); viewer=null; }

/* ---------- photos ---------- */
const setStatus=(t,err)=>{ const p=$("#upStatus"); if(p){ p.textContent=t; p.classList.toggle("err",!!err); } };
async function shrink(file){
  try{ const bmp=await createImageBitmap(file), sc=Math.min(1,2400/Math.max(bmp.width,bmp.height)), c=document.createElement("canvas");
    c.width=Math.round(bmp.width*sc); c.height=Math.round(bmp.height*sc); c.getContext("2d").drawImage(bmp,0,0,c.width,c.height);
    return await new Promise(r=>c.toBlob(b=>r(b||file),"image/jpeg",.86)); }catch{ return file; }
}
async function uploadPhotos(s,files){
  if(!files.length||!sb) return; const added=[];
  for(let i=0;i<files.length;i++){ setStatus(`Uploading ${i+1} of ${files.length}…`);
    const blob=await shrink(files[i]), path=`sacred/${s.id}/${Date.now()}-${i}.jpg`;
    const {error}=await sb.storage.from("photos").upload(path,blob,{contentType:"image/jpeg",upsert:false});
    if(error){ setStatus(`${files[i].name}: ${error.message}`,true); continue; } added.push({path,name:files[i].name.replace(/\.[^.]+$/,"")}); }
  if(!added.length) return;
  const {error}=await sb.from("sacred_sites").update({photos:[...s.photos,...added]}).eq("id",s.id);
  if(error){ setStatus("Photos uploaded but couldn't be attached: "+error.message,true); return; }
  toast(`Added ${added.length} photo${added.length>1?"s":""}`); refresh();
}
async function removePhoto(s,i,btn){
  if(!btn.classList.contains("armed")){ btn.classList.add("armed"); btn.textContent="Remove?"; setTimeout(()=>{ if(btn.isConnected){ btn.classList.remove("armed"); btn.textContent="Remove"; } },3000); return; }
  const photos=[...s.photos]; const [gone]=photos.splice(i,1);
  const {error}=await sb.from("sacred_sites").update({photos}).eq("id",s.id); if(error){ setStatus("Couldn't remove that photo: "+error.message,true); return; }
  if(gone) await sb.storage.from("photos").remove([gone.path]); refresh();
}
function lightbox(srcs,start){
  let i=Math.max(0,start||0); const many=srcs.length>1, lb=document.createElement("div"); lb.className="lightbox"; lb.setAttribute("role","dialog"); lb.setAttribute("aria-modal","true");
  lb.innerHTML=`<div class="lbstage"><img alt=""></div><button type="button" class="lbclose" aria-label="Close">×</button>${many?`<button type="button" class="lbnav lbprev" aria-label="Previous">‹</button><button type="button" class="lbnav lbnext" aria-label="Next">›</button><span class="lbcount mono"></span>`:""}`;
  const img=lb.querySelector("img"), show=()=>{ img.src=srcs[i]; if(many) lb.querySelector(".lbcount").textContent=`${i+1} / ${srcs.length}`; }, go=d=>{ i=(i+d+srcs.length)%srcs.length; show(); };
  const close=()=>{ lb.remove(); document.removeEventListener("keydown",k,true); };
  const k=ev=>{ if(ev.key==="Escape") close(); else if(ev.key==="ArrowRight") go(1); else if(ev.key==="ArrowLeft") go(-1); };
  lb.addEventListener("click",ev=>{ const b=ev.target.closest("button"); if(b){ b.classList.contains("lbprev")?go(-1):b.classList.contains("lbnext")?go(1):close(); return; } if(ev.target!==img) close(); });
  document.addEventListener("keydown",k,true); document.body.appendChild(lb); show();
}

/* ---------- editor sign-in (same editors as the Log) ---------- */
async function initAuth(){
  if(!sb){ $("#who").textContent="Read-only copy"; return; }
  $("#authBtn").hidden=false;
  const upd=async session=>{ canEdit=false;
    if(session){ const {data}=await sb.rpc("is_admin"); canEdit=data===true; }
    $("#authBtn").textContent=session?"Sign out":"Editor sign in"; $("#who").textContent=session?(canEdit?"Editing":"Signed in, view only"):"";
    $("#addBtn").hidden=!canEdit; renderSheet(); };
  sb.auth.onAuthStateChange((_e,session)=>upd(session));
  const {data:{session}}=await sb.auth.getSession(); upd(session);
  $("#authBtn").onclick=async()=>{ const {data:{session}}=await sb.auth.getSession(); if(session){ await sb.auth.signOut(); toast("Signed out"); return; } openSignIn(); };
}
function openSignIn(){
  const root=document.createElement("div");
  root.innerHTML=`<div class="scrim"></div><form class="side" role="dialog" aria-modal="true" aria-label="Editor sign in">
    <div class="shead"><span class="label">Editor sign in</span><button class="xclose" type="button" aria-label="Close">×</button></div>
    <p class="notes">Enter your editor email. You'll get a link that signs you in on this device (the same sign-in as the Log).</p>
    <div class="f"><label class="label" for="siEmail">Email</label><input id="siEmail" type="email" required autocomplete="email"></div>
    <p class="formerr" id="siErr"></p><div class="acts"><span class="sp"></span><button class="btn solid label" type="submit">Send link</button></div></form>`;
  document.body.appendChild(root); const close=()=>root.remove();
  root.querySelector(".scrim").onclick=close; root.querySelector(".xclose").onclick=close; setTimeout(()=>root.querySelector("#siEmail").focus(),40);
  root.querySelector("form").onsubmit=async ev=>{ ev.preventDefault(); const email=root.querySelector("#siEmail").value.trim();
    const {error}=await sb.auth.signInWithOtp({email,options:{emailRedirectTo:location.origin+location.pathname}});
    if(error){ root.querySelector("#siErr").textContent="Couldn't send the link: "+error.message; return; } close(); toast("Check your email for the sign-in link"); };
}

/* ---------- add / edit ---------- */
let picking=null;
function openForm(s){
  const isNew=!s; s=s||{name:"",place:"",country:"",region:"",tradition:"",model:"temple-lds",visits:"",notes:"",lat:"",lng:"",photos:[]};
  const opts=[...SacredModels.sites().map(k=>[k,"This site's own model: "+((sites.find(x=>x.id===k)||{}).name||k)]), ...Object.entries(SacredModels.generic)];
  const dl=(id,vals)=>`<datalist id="${id}">${[...new Set(vals.filter(Boolean))].sort().map(v=>`<option value="${esc(v)}">`).join("")}</datalist>`;
  const root=document.createElement("div");
  root.innerHTML=`<div class="scrim"></div><form class="side" novalidate role="dialog" aria-modal="true" aria-label="${isNew?"Add site":"Edit site"}">
    <div class="shead"><span class="label">${isNew?"New site":"Edit"}</span><button class="xclose" type="button" aria-label="Close">×</button></div>
    <div class="fields">
      <div class="f w"><label class="label" for="fName">Name</label><input id="fName" value="${esc(s.name)}" placeholder="Manti Utah Temple"></div>
      <div class="f w"><label class="label" for="fPlace">Place</label><input id="fPlace" value="${esc(s.place)}" placeholder="Manti, Utah"></div>
      <div class="f"><label class="label" for="fCountry">Country</label><input id="fCountry" list="dlC" value="${esc(s.country)}"></div>
      <div class="f"><label class="label" for="fRegion">Region (list group)</label><input id="fRegion" list="dlR" value="${esc(s.region)}"></div>
      <div class="f"><label class="label" for="fTrad">Tradition</label><input id="fTrad" list="dlT" value="${esc(s.tradition)}"></div>
      <div class="f"><label class="label" for="fVisits">Visited</label><input id="fVisits" value="${esc(s.visits)}" placeholder="June 2024; again March 2026"></div>
      <div class="f w"><label class="label" for="fLoc">Location (lat, lng)</label><div class="row"><input id="fLoc" value="${s.lat!==""?esc(s.lat+", "+s.lng):""}" placeholder="39.27, -111.64" inputmode="decimal"><button type="button" id="pickBtn">Pick on map</button></div></div>
      <div class="f w"><label class="label" for="fModel">Icon</label><select id="fModel">${opts.map(([k,l])=>`<option value="${esc(k)}"${k===s.model?" selected":""}>${esc(l)}</option>`).join("")}</select>
        <span class="hintx">For a custom model of a new place, ask Claude to build one.</span></div>
      <div class="f w"><label class="label" for="fNotes">Experiences</label><textarea id="fNotes" placeholder="What it was like to be here">${esc(s.notes)}</textarea></div>
    </div>${dl("dlC",sites.map(x=>x.country))}${dl("dlR",[...REGIONS,...sites.map(x=>x.region)])}${dl("dlT",sites.map(x=>x.tradition))}
    <p class="formerr" id="fErr"></p>
    <div class="acts"><button class="link" type="button" id="fCancel">Cancel</button><span class="sp"></span><button class="btn solid label" type="submit">${isNew?"Add site":"Save"}</button></div></form>`;
  document.body.appendChild(root);
  const q=x=>root.querySelector(x), close=()=>{ picking=null; $("#chartwrap").classList.remove("picking"); root.remove(); };
  q(".scrim").onclick=close; q(".xclose").onclick=close; q("#fCancel").onclick=close;
  q("#pickBtn").onclick=()=>{ root.style.display="none"; $("#chartwrap").classList.add("picking"); $("#chartwrap").scrollIntoView({block:"start"}); toast("Click the map where the site is");
    picking=ll=>{ q("#fLoc").value=`${ll.lat.toFixed(5)}, ${ll.lng.toFixed(5)}`; picking=null; $("#chartwrap").classList.remove("picking"); root.style.display=""; }; };
  setTimeout(()=>q("#fName").focus(),40);
  q("form").onsubmit=async ev=>{ ev.preventDefault();
    const [lat,lng]=q("#fLoc").value.split(/[,\s]+/).filter(Boolean).map(Number), name=q("#fName").value.trim();
    if(!name){ q("#fErr").textContent="Give it a name."; return; }
    if(!isFinite(lat)||!isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180){ q("#fErr").textContent="Location needs a latitude and longitude, like 39.27, -111.64, or pick it on the map."; return; }
    const row={name,place:q("#fPlace").value.trim(),country:q("#fCountry").value.trim(),region:q("#fRegion").value.trim(),tradition:q("#fTrad").value.trim(),
      visits:q("#fVisits").value.trim(),model:q("#fModel").value,notes:q("#fNotes").value.replace(/\s+$/,""),lat,lng};
    let res;
    if(isNew){ row.id=name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,40)+"-"+Math.random().toString(36).slice(2,6); res=await sb.from("sacred_sites").insert(row); }
    else res=await sb.from("sacred_sites").update(row).eq("id",s.id);
    if(res.error){ q("#fErr").textContent="Couldn't save: "+res.error.message; return; }
    close(); toast(isNew?"Site added":"Saved"); await refresh(); select(isNew?row.id:s.id,{fly:isNew||lat!==s.lat||lng!==s.lng});
  };
}
$("#addBtn").onclick=()=>openForm(null);

/* ---------- start ---------- */
async function refresh(){ await loadSites(); if(selected&&!byId(selected)) selected=null; makeThumbs(); renderChips(); renderList(); renderSheet(); drawMarkers(); }
(async function start(){
  initMap();
  await loadSites(); makeThumbs(); renderChips(); renderList();
  const want=new URL(location.href).searchParams.get("s");
  const go=()=>{ drawMarkers(); if(want&&byId(want)) select(want,{fly:true}); else { renderSheet(); fitAll(); } };
  if(map){ if(map.loaded()) go(); else map.once("load",go); } else renderSheet();
  initAuth();
})();
