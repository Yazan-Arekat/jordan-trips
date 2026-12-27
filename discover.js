"use strict";
const siteRoot=new URL("./",document.currentScript.src);
function localMedia(url){if(typeof url!=="string")return url;for(const prefix of ["https://jordantaxitours.com/","https://jordantaxitours.netlify.app/"])if(url.startsWith(prefix+"images/"))return new URL(url.slice(prefix.length),siteRoot).href;if(url.startsWith("/images/"))return new URL(url.slice(1),siteRoot).href;return url;}
const original=JSON.parse(document.getElementById("destinationData").textContent);
let places=original;
const lang=document.documentElement.lang;
const ar=lang==="ar", tr=(en,a)=>ar?a:(window.JTT_DICT?.[lang]?.[en]||en);
const regions={north:tr("Northern Jordan","شمال الأردن"),central:tr("Central Jordan","وسط الأردن"),south:tr("Southern Jordan","جنوب الأردن"),east:tr("Eastern Jordan","شرق الأردن")};
const defaultRegions=["north","central","south","east"];
const $=id=>document.getElementById(id);
function makeDay(i){return {region:defaultRegions[Math.min(i,defaultRegions.length-1)],ids:[]};}
function normalizePlan(input,available=original){
 if(!Array.isArray(input)||input.length<1||input.length>14)return null;
 return input.map((day,i)=>{
  if(!day||!Object.hasOwn(regions,day.region)||!Array.isArray(day.ids))return makeDay(i);
  return {region:day.region,ids:[...new Set(day.ids)].filter(id=>typeof id==="string"&&available.some(d=>d.id===id&&d.region===day.region))};
 });
}
function bookingReady(days){return days.length>0&&days.every(day=>day.ids.length>0);}
function bookingURL(days){
 if(!bookingReady(days))return null;
 return new URL((window.JTT_DICT?.[lang]?lang+"/":"")+"?"+new URLSearchParams({lang,tour:"custom",plan:JSON.stringify(days)})+"#booking",siteRoot).href;
}
function loadPlan(){try{return normalizePlan(JSON.parse(sessionStorage.getItem("jtt-planner-v1")||"null"))||[makeDay(0),makeDay(1),makeDay(2)];}catch(_){return [makeDay(0),makeDay(1),makeDay(2)];}}
let plan=loadPlan();
function save(){try{sessionStorage.setItem("jtt-planner-v1",JSON.stringify(plan));}catch(_){}}
function name(id){return (places.find(d=>d.id===id)||original.find(d=>d.id===id))?.[lang]||id;}
function el(tag,text,className){const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(className)x.className=className;return x;}
function refreshSummary(){
 const root=$("summary");root.replaceChildren();
 for(const [i,day] of plan.entries()){
  const row=el("div",undefined,"summary-row");row.append(el("strong",tr("Day ","اليوم ")+(i+1)+" · "+regions[day.region]),el("p",day.ids.length?day.ids.map(name).join(" → "):tr("No destinations selected yet.","لم يتم اختيار أي وجهة بعد.")));root.append(row);
 }
 const ready=bookingReady(plan);$("continueBooking").disabled=!ready;
 $("planStatus").textContent=ready?tr("Your itinerary is ready. Add your travel date and passenger details on the next step.","برنامجك جاهز. أضف تاريخ الرحلة وبيانات الركاب في الخطوة التالية."):tr("Choose at least one destination for every day.","اختر وجهة واحدة على الأقل لكل يوم.");
 save();
 if(typeof window.JTT_MAP_REFRESH==="function"){try{window.JTT_MAP_REFRESH();}catch(e){console.warn("Trip map update failed",e);}}
}
function renderDay(i){
 const day=plan[i], card=el("article",undefined,"day-card");card.id="day-"+(i+1);
 const top=el("div",undefined,"day-top"),h=el("h3",tr("Day ","اليوم ")+(i+1)),select=el("select");
 select.setAttribute("aria-label",tr("Region for day ","منطقة اليوم ")+(i+1));
 for(const [key,label] of Object.entries(regions)){select.add(new Option(label,key));}select.value=day.region;
 select.addEventListener("change",()=>{
  const next=select.value;
  if(day.ids.length&&!confirm(tr("Changing the region will clear the destinations selected for this day. Continue?","تغيير المنطقة سيحذف الوجهات المختارة لهذا اليوم. متابعة؟"))){select.value=day.region;return;}
  day.region=next;day.ids=[];card.replaceWith(renderDay(i));refreshSummary();
 });
 top.append(h,select);card.append(top,el("p",tr("Select one or more destinations in this region.","اختر وجهة واحدة أو أكثر من هذه المنطقة."),"day-hint"));
 const options=el("div",undefined,"day-options");
 for(const d of places.filter(d=>d.region===day.region)){
  const label=el("label",undefined,"day-option"),input=el("input");input.type="checkbox";input.checked=day.ids.includes(d.id);
  input.addEventListener("change",()=>{if(input.checked&&!day.ids.includes(d.id))day.ids.push(d.id);else if(!input.checked)day.ids=day.ids.filter(x=>x!==d.id);refreshSummary();});
  label.append(input,el("span",d[lang]));options.append(label);
 }
 card.append(options);return card;
}
function renderDays(){const root=$("days");root.replaceChildren(...plan.map((_,i)=>renderDay(i)));$("dayCount").value=String(plan.length);refreshSummary();}
$("dayCount").addEventListener("change",()=>{
 const n=Number($("dayCount").value);
 if(!Number.isInteger(n)||n<1||n>14){$("dayCount").value=String(plan.length);return;}
 if(n<plan.length&&plan.slice(n).some(d=>d.ids.length)&&!confirm(tr("Reducing the number of days will remove their selected destinations.","تقليل عدد الأيام سيحذف الوجهات المختارة في الأيام المحذوفة. هل تريد المتابعة؟"))){$("dayCount").value=String(plan.length);return;}
 if(n<plan.length)plan=plan.slice(0,n);else while(plan.length<n)plan.push(makeDay(plan.length));
 renderDays();
});
$("continueBooking").addEventListener("click",()=>{const url=bookingURL(plan);if(url)location.assign(url);});
function addDestination(id){
 const d=places.find(x=>x.id===id);if(!d)return;
 $("addTitle").textContent=tr("Add ","أضف ")+d[lang]+tr(" to your itinerary"," إلى برنامجك");
 const options=$("dayOptions");options.replaceChildren();
 for(let i=0;i<plan.length;i++){
  const day=plan[i],b=el("button",tr("Day ","اليوم ")+(i+1)+" · "+regions[day.region]+(day.ids.includes(id)?tr(" — Added"," — تمت الإضافة"):""),"btn ghost");
  b.type="button";b.disabled=day.region!==d.region||day.ids.includes(id);
  b.addEventListener("click",()=>{day.ids.push(id);$("addDialog").close();renderDays();$("day-"+(i+1)).scrollIntoView({block:"center"});});options.append(b);
 }
 if(!plan.some(day=>day.region===d.region)){
  options.append(el("p",tr("Choose this region for a day or add a new day first.","اختر هذه المنطقة لأحد الأيام أو أضف يومًا جديدًا أولاً.")));
  if(plan.length<14){const b=el("button",tr("Add a new day here","أضف يومًا جديدًا لهذه المنطقة"),"btn");b.type="button";b.addEventListener("click",()=>{plan.push({region:d.region,ids:[id]});$("addDialog").close();renderDays();$("day-"+plan.length).scrollIntoView({block:"center"});});options.append(b);}
 }
 $("addDialog").showModal();
}
document.querySelectorAll("[data-add]").forEach(a=>a.addEventListener("click",e=>{e.preventDefault();addDestination(a.dataset.add);}));
function applyDestinations(remote){
 if(!Array.isArray(remote))return;
 places=original.map(d=>{
  const r=remote.find(x=>x&&x.id===d.id);if(!r)return d;
  const copy={...d};
  for(const key of ["ar","en","descAr","descEn"])if(typeof r[key]==="string"&&r[key].trim())copy[key]=r[key];
  if(Array.isArray(r.images)){const valid=r.images.filter(u=>typeof u==="string"&&/^https:\/\//i.test(u));if(valid.length)copy.images=valid;}
  return copy;
 });
 for(const d of places){
  const card=document.querySelector('[data-place="'+d.id+'"]');if(!card)continue;
  card.querySelector("h4").textContent=d[lang];card.querySelector("p").textContent=d[ar?"descAr":lang==="en"?"descEn":"desc"+lang]||d.descEn;
  const img=card.querySelector("img");img.alt=d[lang];img.src=localMedia(d.images[0]);
 }
 renderDays();
}
function decodeFirestore(v){if(Array.isArray(v))return v.map(decodeFirestore);if(v!==null&&typeof v==="object"){if(Object.keys(v).length===1&&Array.isArray(v.__jttArray))return v.__jttArray.map(decodeFirestore);return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,decodeFirestore(x)]));}return v;}
window.JTT_MAP_API=Object.freeze({getPlan:()=>plan,getPlaces:()=>places,getRegions:()=>regions,addDestination});
renderDays();
document.querySelectorAll("[data-category]").forEach(button=>button.addEventListener("click",()=>{
 const category=button.dataset.category;
 document.querySelectorAll("[data-category]").forEach(b=>b.setAttribute("aria-pressed",String(b===button)));
 document.querySelectorAll("#catalog .place").forEach(card=>card.hidden=category!=="all"&&!card.dataset.categories.split(" ").includes(category));
 document.querySelectorAll("#catalog .region").forEach(section=>section.hidden=!section.querySelector(".place:not([hidden])"));
}));
const initialPlace=new URLSearchParams(location.search).get("add");
if(initialPlace&&original.some(d=>d.id===initialPlace)){addDestination(initialPlace);}
// Read the same public destination configuration as the existing website. No write or admin authorization is performed here.
import("https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js").then(async ({initializeApp})=>{
 const {getFirestore,doc,getDoc}=await import("https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js");
 const app=initializeApp({apiKey:"AIzaSyBI-pkITDaIOQXqVj4hRElPcVXJ_4KUfY4",authDomain:"jordan-taxi-tours.firebaseapp.com",projectId:"jordan-taxi-tours",storageBucket:"jordan-taxi-tours.firebasestorage.app",messagingSenderId:"510283508900",appId:"1:510283508900:web:316a78cb4b5c38d9a9ca31"});
 const snap=await getDoc(doc(getFirestore(app),"siteConfig","main"));if(snap.exists())applyDestinations(decodeFirestore(snap.data()).destinations);
}).catch(()=>{ /* Built-in destinations remain available if Firebase is unreachable. */ });
