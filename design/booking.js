/* SVC and ADDONS are injected by the server from the database (prices and add-ons Edie edits in the admin). */
const SIZES=[['S','Small'],['M','Medium'],['L','Large'],['X','Extra large']];
let st={svc:SVC[0]?SVC[0].id:null,size:'S',day:null,time:null,add:[],days:null,slots:null,busy:false,err:''};
const fmtDur=m=>m>=60?m/60+(m===60?' hour':' hours'):m+' minutes';
const short=m=>m>=60?m/60+'h':m+' min';
const dayDate=d=>new Date(d+'T12:00:00');
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

/* free days for the chosen service, then the free times of the chosen day */
let reqDays=0,reqSlots=0;
async function loadDays(){
  const n=++reqDays; st.days=null; st.slots=null; render();
  try{
    const j=await (await fetch(`/api/slots?service=${st.svc}&staff=any&days=90`)).json();
    if(n!==reqDays)return;
    st.days=(j.days||[]).filter(d=>d.n).slice(0,8).map(d=>d.day);
    if(!st.days.includes(st.day)) st.day=st.days[0]||null;
  }catch(e){ if(n===reqDays) st.days=[]; }
  loadSlots();
}
async function loadSlots(){
  const n=++reqSlots; st.slots=null; render();
  if(!st.day){ st.slots=[]; render(); return; }
  try{
    const j=await (await fetch(`/api/slots?service=${st.svc}&staff=any&day=${st.day}&days=1`)).json();
    if(n!==reqSlots)return;
    st.slots=(j.slots||[]).map(s=>s.t);
  }catch(e){ if(n===reqSlots) st.slots=[]; }
  if(st.time&&!st.slots.includes(st.time)) st.time=null;
  render();
}

function render(){
  const s=SVC.find(x=>x.id===st.svc); if(!s) return;
  svcChips.innerHTML=SVC.map(x=>`<button class="chip ${x.id===st.svc?'on':''}" data-s="${x.id}">${esc(x.name)}<small>${short(x.mins)}</small></button>`).join('');
  sizeChips.innerHTML=SIZES.map(([k,l])=>`<button class="chip ${k===st.size?'on':''}" data-z="${k}">${l}</button>`).join('');
  const ex=st.add.reduce((a,id)=>a+(ADDONS.find(x=>x.id===id)||{p:0}).p,0);
  addChips.innerHTML=ADDONS.map(a=>`<button class="chip ${st.add.includes(a.id)?'on':''}" data-ad="${a.id}">${esc(a.name)} <small>€${a.p}</small></button>`).join('');
  const groups=[...new Set(ADDONS.map(a=>a.g))];
  addCards.innerHTML=groups.map(g=>`<div class="adgrp">${esc(g)}</div><div class="adds">${ADDONS.filter(a=>a.g===g).map(a=>`<div class="add ${st.add.includes(a.id)?'on':''}"><div class="h"><h4>${esc(a.name)}</h4><b>€${a.p}</b></div><p>${esc(a.desc)}</p><button data-ad="${a.id}">${st.add.includes(a.id)?'✓ Added':'+ Add to booking'}</button></div>`).join('')}</div>`).join('');
  priceTxt.textContent=`${s.prices[st.size]||''}${ex?' + €'+ex+' add-ons':''} · takes about ${fmtDur(s.mins)}`;
  if(st.days===null) days.innerHTML='<p class="note" style="grid-column:1/-1;margin:0">Loading free days…</p>';
  else if(!st.days.length) days.innerHTML=`<p class="note" style="grid-column:1/-1;margin:0">No free days right now – please call <a href="tel:+353838726366">+353 83 872 6366</a>.</p>`;
  else days.innerHTML=st.days.map(d=>{const dt=dayDate(d);return `<button class="day ${d===st.day?'on':''}" data-d="${d}"><small>${dt.toLocaleString('en-IE',{weekday:'short'}).toUpperCase()}</small><b>${dt.getDate()}</b><small>${dt.toLocaleString('en-IE',{month:'short'}).toUpperCase()}</small></button>`}).join('');
  if(st.slots===null) times.innerHTML=st.day?'<span class="note" style="margin:0">Loading times…</span>':'';
  else if(!st.slots.length) times.innerHTML=st.day?'<span class="note" style="margin:0">This day is full – try another.</span>':'';
  else times.innerHTML=st.slots.map(t=>`<button class="chip ${st.time===t?'on':''}" data-t="${t}">${t}</button>`).join('');
  const ok=st.time&&fName.value.trim()&&fPhone.value.replace(/\D/g,'').length>5&&!st.busy;
  goBtn.disabled=!ok;
  goBtn.textContent=st.busy?'Booking…':!st.time?'Choose a time':ok?`Book ${st.time} on ${dayDate(st.day).toLocaleString('en-IE',{weekday:'short'})} ${dayDate(st.day).getDate()} ${dayDate(st.day).toLocaleString('en-IE',{month:'short'})}`:'Add your name & number';
  bookNote.textContent=st.err||'Your booking is confirmed straight away.';
  bookNote.style.color=st.err?'#b42318':'';
  svcCards.innerHTML=SVC.map(x=>{const one=x.prices.S===x.prices.X;return `<article><img src="${esc(x.img)}" alt="${esc(x.name)}"><div class="b"><div class="t"><h3>${esc(x.name)}</h3><span class="p">${esc(one?x.prices.S:'from '+String(x.prices.S||'').split('–')[0])}</span></div><div class="d">⏱ ${fmtDur(x.mins).replace('minutes','min')}${one?'':'<br>Small '+esc(x.prices.S)+' · Medium '+esc(x.prices.M)+' · Large '+esc(x.prices.L)+' · XL '+esc(x.prices.X)}</div><p>${esc(x.desc)}</p><a class="btn" href="#book" data-pick="${x.id}">Book</a></div></article>`}).join('');
}

document.addEventListener('click',e=>{const b=e.target.closest('[data-s],[data-z],[data-d],[data-t],[data-pick],[data-ad]');if(!b)return;
  let reload=false,slots=false;
  if(b.dataset.s){st.svc=Number(b.dataset.s);st.time=null;reload=true}
  if(b.dataset.pick){st.svc=Number(b.dataset.pick);st.time=null;reload=true}
  if(b.dataset.z)st.size=b.dataset.z;
  if(b.dataset.d){st.day=b.dataset.d;st.time=null;slots=true}
  if(b.dataset.t)st.time=b.dataset.t;
  if(b.dataset.ad){const k=b.dataset.ad;st.add=st.add.includes(k)?st.add.filter(x=>x!==k):[...st.add,k]}
  st.err='';
  if(reload)loadDays();else if(slots)loadSlots();else render()});
['fName','fPhone','fDog','fEmail'].forEach(id=>document.getElementById(id).addEventListener('input',render));

goBtn.onclick=async()=>{
  st.busy=true;st.err='';render();
  try{
    const r=await fetch('/api/book',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({serviceId:st.svc,size:st.size,addons:st.add,day:st.day,time:st.time,name:fName.value,phone:fPhone.value,email:fEmail.value,pet:fDog.value,website:fWeb.value})});
    const j=await r.json().catch(()=>({}));
    if(!r.ok){st.busy=false;st.err=j.error||'Something went wrong. Please try again or give us a call.';if(r.status===409)loadSlots();else render();return}
    const s=SVC.find(x=>x.id===st.svc);
    doneTxt.textContent=`${s.name}${st.add.length?' + '+st.add.map(k=>ADDONS.find(a=>a.id===k).name).join(', '):''} on ${j.when}.${j.emailed?' We\'ve emailed you the details.':''} See you then!`;
    bookForm.hidden=true;done.hidden=false;
  }catch(e){st.err='No connection. Please try again.'}
  st.busy=false;render();
};
function resetBook(){st.time=null;st.add=[];fName.value=fPhone.value=fDog.value=fEmail.value='';bookForm.hidden=false;done.hidden=true;loadSlots()}
loadDays();
