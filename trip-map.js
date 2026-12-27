/* Jordan Taxi Tours: no API key required. Pins are approximate reference points.
   Details: Leaflet + OSM standard tiles (attribution visible), with local schematic fallback. */
(function(){
"use strict";
const points=Object.freeze({
 "jerash":[32.27591,35.89141,"Jerash Visitor Center"],
 "ajloun":[32.32521,35.72728,"Ajloun Castle"],
 "umm-qais":[32.65417,35.68750,"Umm Qais archaeological site"],
 "pella":[32.44972,35.61564,"Pella archaeological site"],
 "umm-al-jimal":[32.3267,36.3697,"Umm al-Jimal archaeological site"],
 "amman":[31.95193,35.93333,"Downtown Amman"],
 "dead-sea":[31.720,35.585,"Amman Beach Dead Sea"],
 "madaba":[31.715,35.793,"St George Church Madaba"],
 "nebo":[31.7667,35.7250,"Mount Nebo"],
 "as-salt":[32.04261,35.72831,"As-Salt historic center"],
 "main-hot-springs":[31.60944,35.61028,"Main Hot Springs"],
 "baptism-site":[31.8463,35.5774,"Baptism Site Visitor Center"],
 "wadi-mujib":[31.46712,35.57315,"Wadi Mujib Adventure Center"],
 "iraq-al-amir":[31.9128,35.7514,"Qasr al-Abd Iraq al-Amir"],
 "umm-ar-rasas":[31.4995,35.9198,"Umm ar-Rasas archaeological site"],
 "petra":[30.32432,35.46784,"Petra Visitor Center"],
 "wadi-rum":[29.63923,35.43499,"Wadi Rum Visitor Center"],
 "dana":[30.67472,35.61028,"Dana Village"],
 "aqaba":[29.5267,35.0078,"Aqaba city center"],
 "karak":[31.18048,35.70167,"Karak Castle"],
 "shobak":[30.53149,35.56091,"Shobak Castle"],
 "little-petra":[30.37511,35.45091,"Little Petra"],
 "desert-castles":[31.80175,36.58725,"Quseir Amra"],
 "azraq-wetland":[31.83377,36.82129,"Azraq Wetland Reserve"],
 "shaumari":[31.74484,36.77932,"Shaumari Wildlife Reserve"]
});
const colors=["#b35c21","#176b74","#6752a1","#247948","#b13961","#225caa","#956421"];
const rad=n=>n*Math.PI/180;
function km(a,b){
 const u=rad(b[0]-a[0]),v=rad(b[1]-a[1]);
 const h=Math.sin(u/2)**2+Math.cos(rad(a[0]))*Math.cos(rad(b[0]))*Math.sin(v/2)**2;
 return 6371.0088*2*Math.asin(Math.sqrt(Math.min(1,h)));
}
function routeKm(ids){let total=0;for(let i=1;i<ids.length;i++)total+=km(points[ids[i-1]],points[ids[i]]);return total;}
function groups(ids){const parts=[];for(let i=0;i<ids.length-1;i+=4)parts.push(ids.slice(i,i+5));return parts;}
function directions(ids){
 if(ids.length<2||ids.length>5||ids.some(id=>!points[id]))return null;
 const p=id=>points[id][2]+", Jordan";
 const params=new URLSearchParams({api:"1",origin:p(ids[0]),destination:p(ids.at(-1)),travelmode:"driving"});
 if(ids.length>2)params.set("waypoints",ids.slice(1,-1).map(p).join("|"));
 return "https://www.google.com/maps/dir/?"+params;
}
function placeUrl(id){return "https://www.google.com/maps/search/?"+new URLSearchParams({api:"1",query:points[id][2]+", Jordan"});}
if(typeof module==="object"&&module.exports){module.exports={points,km,routeKm,groups,directions,placeUrl};return;}
const api=window.JTT_MAP_API,root=document.getElementById("trip-map");
if(!api||!root)return;
const lang=document.documentElement.lang||"en",t=window.JTT_MAP_LABELS[lang]||window.JTT_MAP_LABELS.en;
const $=id=>document.getElementById(id);
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const link=(label,url,cls)=>{const a=node("a",label,cls);a.href=url;a.target="_blank";a.rel="noopener noreferrer";return a;};
const daySelect=$("mapDay"),destSelect=$("mapDestination"),street=$("mapStreet"),sketch=$("mapSketch"),status=$("mapStatus"),retry=$("mapRetry");
const canvas=$("mapCanvas"),pinLayer=$("mapPins"),placePanel=$("mapPlace"),routesPanel=$("mapRoutes");
let map=null,markerLayer=null,lineLayer=null,markers={},mode="sketch",currentPlace=null,selectedDay="all",loadAttempt=0,started=false,loading=false,latLngs=[],sketchBounds=null;
const number=new Intl.NumberFormat(lang,{maximumFractionDigits:0});
const format=n=>number.format(n)+" km";
function list(){return api.getPlaces().filter(d=>Object.hasOwn(points,d.id));}
function name(id){const d=list().find(x=>x.id===id);return d?.[lang]||d?.en||id;}
function plan(){return api.getPlan().map((day,i)=>({index:i,region:day.region,ids:day.ids.filter(id=>Object.hasOwn(points,id))}));}
function relevant(){return plan().filter(d=>selectedDay==="all"||String(d.index)===selectedDay);}
function selection(){
 const result={};for(const d of relevant())d.ids.forEach((id,i)=>{(result[id]??=[]).push({day:d.index+1,order:i+1});});return result;
}
function syncSelects(){
 const ds=plan(); if(selectedDay!=="all"&&!ds.some(d=>String(d.index)===selectedDay))selectedDay="all";
 daySelect.replaceChildren(new Option(t.all,"all"),...ds.map(d=>new Option(t.day+" "+number.format(d.index+1)+" · "+api.getRegions()[d.region],String(d.index))));daySelect.value=selectedDay;
 destSelect.replaceChildren(new Option(t.find,""),...list().map(d=>new Option(d[lang]||d.en,d.id)));destSelect.value=currentPlace||"";
}
function renderRoutes(){
 const selected=relevant();routesPanel.replaceChildren();
 const active=selected.filter(d=>d.ids.length);
 if(!active.length){routesPanel.append(node("p",selectedDay==="all"?t.empty:t.noStops,"map-muted"));return;}
 for(const d of active){
  const article=node("article",undefined,"map-route-card");article.style.setProperty("--route-color",colors[d.index%colors.length]);
  article.append(node("h4",t.day+" "+number.format(d.index+1)+" · "+api.getRegions()[d.region]),node("p",t.distance+": "+format(routeKm(d.ids)),"map-distance"));
  const ol=node("ol",undefined,"map-stop-list");
  d.ids.forEach((id,i)=>{const li=node("li");const b=node("button",name(id),"map-stop");b.type="button";b.addEventListener("click",()=>focusPlace(id));li.append(b);if(i>0)li.append(node("span",format(km(points[d.ids[i-1]],points[id])),"map-leg"));ol.append(li);});
  article.append(ol);
  if(d.ids.length===1){article.append(link(t.location,placeUrl(d.ids[0]),"map-directions"));}
  else {const chunks=groups(d.ids);chunks.forEach((ids,i)=>article.append(link(t.directions+(chunks.length>1?" · "+t.part+" "+number.format(i+1):""),directions(ids),"map-directions")));}
  routesPanel.append(article);
 }
}
function showPlace(id){
 if(!points[id])return;currentPlace=id;destSelect.value=id;const d=list().find(x=>x.id===id);if(!d)return;
 placePanel.hidden=false;placePanel.replaceChildren();
 const title=node("div",undefined,"map-place-head"),h=node("h4",name(id)),close=node("button","×","map-close");
 close.type="button";close.setAttribute("aria-label",t.close);close.addEventListener("click",()=>{currentPlace=null;destSelect.value="";placePanel.hidden=true;});
 title.append(h,close);placePanel.append(title,node("p",(api.getRegions()[d.region]||"")+" · "+t.refpoint+(['dead-sea','desert-castles','wadi-rum','petra','dana','baptism-site'].includes(id)?": "+points[id][2]:""),"map-muted"));
 const used=plan().filter(day=>day.ids.includes(id));if(used.length)placePanel.append(node("p",t.selected+": "+used.map(day=>t.day+" "+number.format(day.index+1)).join(" · "),"map-place-used"));
 const actions=node("div",undefined,"map-place-actions"),add=node("button",t.add,"btn"),detail=node("a",t.details,"btn ghost");
 add.type="button";add.addEventListener("click",()=>api.addDestination(id));detail.href="../"+id+"/";
 actions.append(add,detail,link(t.location,placeUrl(id),"map-directions"));placePanel.append(actions);
}
function markerLabel(x){return !x?"":selectedDay==="all"?String(x[0].day):String(x[0].order);}
function markerColor(x){return x?colors[(x[0].day-1)%colors.length]:"#967c50";}
function paintMap(){
 if(!map)return;markerLayer.clearLayers();lineLayer.clearLayers();markers={};latLngs=[];
 const sel=selection();
 for(const d of relevant()){
  if(d.ids.length>1)window.L.polyline(d.ids.map(id=>points[id].slice(0,2)),{color:colors[d.index%colors.length],weight:4,opacity:.9,dashArray:"7 8",interactive:false}).addTo(lineLayer);
 }
 for(const d of list()){
  const pos=points[d.id].slice(0,2),active=sel[d.id],marker=window.L.marker(pos,{title:name(d.id),alt:name(d.id),keyboard:true,zIndexOffset:active?1000:0,
   icon:window.L.divIcon({className:"jtt-map-marker "+(active?"active":""),html:'<span style="--pin-color:'+markerColor(active)+'">'+markerLabel(active)+'</span>',iconSize:active?[30,30]:[22,22],iconAnchor:active?[15,15]:[11,11]})});
  marker.bindTooltip(node("span",name(d.id)),{direction:"top",offset:[0,-12]});
  marker.on("click",()=>showPlace(d.id));marker.addTo(markerLayer);markers[d.id]=marker;latLngs.push(pos);
 }
}
function fit(all){
 const chosen=Object.keys(selection()).map(id=>points[id].slice(0,2));
 if(!map){if(all||!chosen.length)sketchBounds=null;else{const a=chosen.map(p=>p[0]),o=chosen.map(p=>p[1]),minA=Math.min(...a),maxA=Math.max(...a),minO=Math.min(...o),maxO=Math.max(...o),padA=Math.max(.12,(maxA-minA)*.16),padO=Math.max(.12,(maxO-minO)*.16);sketchBounds=[minA-padA,maxA+padA,minO-padO,maxO+padO];}schematic();return;}
 const bounds=all||!chosen.length?latLngs:chosen;
 if(bounds.length===1)map.setView(bounds[0],12);else if(bounds.length)map.fitBounds(bounds,{padding:[36,36],maxZoom:11});
}
function focusPlace(id){if(!points[id])return;showPlace(id);if(map&&mode==="street"){map.setView(points[id].slice(0,2),Math.max(10,map.getZoom()));markers[id]?.openTooltip();}else if(sketchBounds){const p=points[id];if(p[0]<sketchBounds[0]||p[0]>sketchBounds[1]||p[1]<sketchBounds[2]||p[1]>sketchBounds[3]){sketchBounds=null;schematic();}}}
/* Local fallback uses geographic positions, not a fabricated road map. */
function schematic(){
 const w=sketch.clientWidth,h=sketch.clientHeight;if(!w||!h)return;
 const dpr=Math.min(window.devicePixelRatio||1,2);canvas.width=w*dpr;canvas.height=h*dpr;
 const ctx=canvas.getContext("2d");ctx.scale(dpr,dpr);ctx.clearRect(0,0,w,h);
 const [minLat,maxLat,minLon,maxLon]=sketchBounds||[29.35,32.82,34.78,37.05];
 const xs=(w-44)/(maxLon-minLon),ys=(h-50)/(maxLat-minLat);
 const project=(p)=>[22+(p[1]-minLon)*xs,25+(maxLat-p[0])*ys];
 ctx.strokeStyle="#554b3a";ctx.lineWidth=1;ctx.fillStyle="#b8a98c";ctx.font="10px sans-serif";
 for(let la=Math.ceil(minLat);la<=maxLat;la++){const y=project([la,minLon])[1];ctx.beginPath();ctx.moveTo(15,y);ctx.lineTo(w-12,y);ctx.stroke();ctx.fillText(la+"°N",18,y-3);}
 for(let lo=Math.ceil(minLon);lo<=maxLon;lo++){const x=project([minLat,lo])[0];ctx.beginPath();ctx.moveTo(x,16);ctx.lineTo(x,h-16);ctx.stroke();ctx.fillText(lo+"°E",Math.min(w-35,x+3),18);}
 ctx.font="bold 12px sans-serif";ctx.fillText("↑ N",w-35,16);
 for(const d of relevant()){if(d.ids.length<2)continue;ctx.strokeStyle=colors[d.index%colors.length];ctx.lineWidth=3;ctx.setLineDash([7,6]);ctx.beginPath();d.ids.forEach((id,i)=>{const [x,y]=project(points[id]);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});ctx.stroke();}
 ctx.setLineDash([]);pinLayer.replaceChildren();
 const sel=selection();
 for(const d of list()){
  const [x,y]=project(points[d.id]);if(x<12||x>w-12||y<12||y>h-12)continue;const active=sel[d.id],b=node("button",markerLabel(active),"map-sketch-pin"+(active?" active":""));b.type="button";b.title=name(d.id);b.setAttribute("aria-label",name(d.id));b.style.left=x+"px";b.style.top=y+"px";b.style.setProperty("--pin-color",markerColor(active));b.addEventListener("click",()=>showPlace(d.id));pinLayer.append(b);
 }
}
function refresh(){
 syncSelects();renderRoutes();if(currentPlace)showPlace(currentPlace);
 if(map&&mode==="street")paintMap();else schematic();
}
function showSketch(message){if(map){map.remove();map=null;}mode="sketch";street.hidden=true;sketch.hidden=false;status.textContent=message;retry.hidden=false;schematic();}
function leaflet(){
 const existing=document.getElementById("jttLeafletCSS");
 const cssReady=existing?.sheet?Promise.resolve():new Promise((resolve,reject)=>{
  existing?.remove();const css=document.createElement("link");css.id="jttLeafletCSS";css.rel="stylesheet";css.href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";css.integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=";css.crossOrigin="anonymous";
  const timer=setTimeout(()=>{css.remove();reject(new Error("Map stylesheet timeout"));},9000);
  css.onload=()=>{clearTimeout(timer);resolve();};css.onerror=()=>{clearTimeout(timer);css.remove();reject(new Error("Map stylesheet unavailable"));};document.head.append(css);
 });
 const jsReady=window.L?Promise.resolve(window.L):new Promise((resolve,reject)=>{
  const script=document.createElement("script");script.src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";script.integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=";script.crossOrigin="anonymous";
  const timer=setTimeout(()=>{script.remove();reject(new Error("Map library timeout"));},9000);
  script.onload=()=>{clearTimeout(timer);window.L?resolve(window.L):reject(new Error("Map library unavailable"));};
  script.onerror=()=>{clearTimeout(timer);script.remove();reject(new Error("Map library unavailable"));};document.head.append(script);
 });
 return Promise.all([cssReady,jsReady]).then(([,L])=>L);
}
async function loadStreet(){
 if(loading||mode==="street")return;loading=true;retry.hidden=true;status.textContent=t.loading;const attempt=++loadAttempt;
 try{
  const L=await leaflet();if(attempt!==loadAttempt)return;
  street.hidden=false;sketch.hidden=true;mode="street";
  map=L.map(street,{scrollWheelZoom:false,zoomControl:true,attributionControl:true,minZoom:5,maxZoom:19}).setView([31.2,35.85],7);
  const tiles=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',maxZoom:19});
  let loaded=false;tiles.on("tileload",()=>{loaded=true;});tiles.addTo(map);
  markerLayer=L.layerGroup().addTo(map);lineLayer=L.layerGroup().addTo(map);paintMap();map.invalidateSize();fit(true);
  setTimeout(()=>{if(attempt===loadAttempt&&map&&!loaded)showSketch(t.fallback);},8000);
  status.textContent=""; 
 }catch(e){if(attempt===loadAttempt)showSketch(t.fallback);}
 finally{loading=false;}
}
daySelect.addEventListener("change",()=>{selectedDay=daySelect.value;refresh();fit(false);});
destSelect.addEventListener("change",()=>{if(destSelect.value)focusPlace(destSelect.value);else{currentPlace=null;placePanel.hidden=true;}});
$("mapReset").addEventListener("click",()=>{selectedDay="all";refresh();fit(true);});
$("mapFit").addEventListener("click",()=>fit(false));retry.addEventListener("click",loadStreet);
window.JTT_MAP_REFRESH=refresh;
if("ResizeObserver" in window)new ResizeObserver(()=>{if(mode==="sketch")schematic();else map?.invalidateSize();}).observe(root);
else window.addEventListener("resize",()=>{if(mode==="sketch")schematic();else map?.invalidateSize();});
refresh();
if("IntersectionObserver" in window){const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)&&!started){started=true;observer.disconnect();loadStreet();}},{rootMargin:"150px"});observer.observe(root);}
else loadStreet();
})();
