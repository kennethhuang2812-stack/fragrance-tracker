/* Moving saved things to another Home Screen icon. An iPhone gives every icon its own storage, so this copies it out as text and adds it back in. */
(()=>{
const {$,esc,ls,jget,okId}=App;
const TAG='DIP1:';
/* What is copied. Prices, exchange rates and which tab was open are left out. */
const MAPS=['fpt-local','lpt-local','fpt-notes','fpt-custom','fpt-seen','wt-local'],LISTS=['fpt-manual','lpt-manual','wt-manual'],BOUGHT='fpt-bought',
  WHOLE={'fpt-order':[],'sr-fav':[],'sr-sim':[],'rpc-state':{},'tvl-nights':{}},PLAIN=['fpt-cur','fpt-reg','fpt-mode','rpc-view','sr-only','sr-gym','sr-place'];
const isObj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const full=v=>Array.isArray(v)?v.length>0:isObj(v)&&Object.keys(v).length>0;

function collect(){const o={};
  for(const k of MAPS){const v=jget(k,{});if(full(v))o[k]=v}
  for(const k of LISTS){const v=jget(k,[]);if(full(v))o[k]=v}
  for(const k in WHOLE){const v=jget(k,WHOLE[k]);if(full(v))o[k]=v}
  const b=jget(BOUGHT,{});if(full(b))o[BOUGHT]=b;
  for(const k of PLAIN){const v=ls(k);if(v)o[k]=v}
  return o}
const pack=o=>{let s='';for(const b of new TextEncoder().encode(JSON.stringify(o)))s+=String.fromCharCode(b);return TAG+btoa(s)};
function unpack(t){try{const s=String(t||'').replace(/\s+/g,'');if(!s.startsWith(TAG))return null;
  const o=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.slice(TAG.length)),c=>c.charCodeAt(0))));return full(o)&&isObj(o)?o:null}catch(e){return null}}

/* Adding in never removes anything: bookmarks from both are kept, the newer note wins, and prices already here are not repeated. */
const JOIN={'fpt-notes':(a,b)=>(b.upd||0)>=(a.upd||0)?b:a,'fpt-seen':(a,b)=>Math.max(a,b),'fpt-custom':(a,b)=>b};
const joinLocal=(a,b)=>Object.assign({},a,b,a.fav||b.fav?{fav:true}:{});
const priceKey=m=>[m.pid,m.ml||m.size||m.kind,String(m.store||'').trim().toLowerCase(),m.date].join('|');
function merged(inc){const out={};
  for(const k of MAPS){if(!isObj(inc[k]))continue;const cur=jget(k,{}),join=JOIN[k]||joinLocal;
    for(const[id,v]of Object.entries(inc[k])){if(!okId(id)||!(k==='fpt-seen'?typeof v==='number':isObj(v)))continue;cur[id]=Object.hasOwn(cur,id)?join(cur[id],v):v}
    out[k]=JSON.stringify(cur)}
  for(const k of LISTS){if(!Array.isArray(inc[k]))continue;const cur=jget(k,[]),have=new Set(cur.filter(isObj).map(priceKey));
    for(const m of inc[k])if(isObj(m)&&!have.has(priceKey(m))){have.add(priceKey(m));cur.push(m)}
    out[k]=JSON.stringify(cur)}
  if(isObj(inc[BOUGHT])){const cur=jget(BOUGHT,{}),key=b=>[b.d,b.ml,b.store,b.p].join('|');
    for(const[id,v]of Object.entries(inc[BOUGHT])){if(!okId(id)||!Array.isArray(v))continue;const had=Object.hasOwn(cur,id)&&Array.isArray(cur[id])?cur[id]:[],have=new Set(had.filter(isObj).map(key));cur[id]=had.concat(v.filter(b=>isObj(b)&&!have.has(key(b))))}
    out[BOUGHT]=JSON.stringify(cur)}
  /* "own" only comes in a list of past purchases: it marks them owned, and leaves any status already chosen here alone. */
  if(Array.isArray(inc.own)){const cur=out['fpt-notes']?JSON.parse(out['fpt-notes']):jget('fpt-notes',{});
    for(const id of inc.own){if(!okId(id))continue;const m=Object.hasOwn(cur,id)&&isObj(cur[id])?cur[id]:{};if(m.v)continue;
      const first=((inc[BOUGHT]||{})[id]||[])[0],at=first?Date.parse(first.d):NaN;cur[id]=Object.assign({},m,{v:'own',oat:at||Date.now(),upd:m.upd||Date.now()})}
    out['fpt-notes']=JSON.stringify(cur)}
  for(const k in WHOLE)if(full(inc[k])&&Array.isArray(inc[k])===Array.isArray(WHOLE[k]))out[k]=JSON.stringify(inc[k]);
  for(const k of PLAIN)if(typeof inc[k]==='string'&&inc[k].length<20)out[k]=inc[k];
  return out}
/* All of it or none of it, so a full phone can't leave half a copy behind. */
function store(out){const old={};try{for(const k in out){old[k]=localStorage.getItem(k);localStorage.setItem(k,out[k])}return true}
  catch(e){for(const k in old)try{old[k]===null?localStorage.removeItem(k):localStorage.setItem(k,old[k])}catch(_){}return false}}

const size=v=>Array.isArray(v)?v.length:isObj(v)?Object.keys(v).length:0;
const n=(c,one,many)=>c?[c+' '+(c===1?one:many)]:[];
function counts(o){return[...n(size(o['fpt-local'])+size(o['lpt-local'])+size(o['wt-local']),'bookmark or alert','bookmarks and alerts'),...n(size(o['fpt-notes']),'rating or note','ratings and notes'),
  ...n(size(o[BOUGHT]),'fragrance bought','fragrances bought'),...n(size(o['fpt-manual'])+size(o['lpt-manual'])+size(o['wt-manual']),'price you added','prices you added'),...n(size(o['fpt-custom']),'fragrance you added','fragrances you added')].join(', ')}

App.SHEETS.move=()=>{const c=counts(collect());return`<h2>Move saved things</h2><p class="note" style="margin:0 0 18px">Each icon on your Home Screen keeps its own saved things. Copy them in the old icon, then open the new icon, come back to this page and paste.</p>
  <button type="button" class="btn" id="mv-copy">Copy my saved things</button><p class="note" style="margin:10px 0 24px;text-align:center">${c?'In this icon: '+esc(c):'Nothing saved in this icon yet'}</p>
  <button type="button" class="btn line" id="mv-paste">Paste saved things here</button><p class="note" id="mv-msg" role="status" style="text-align:center"></p>
  <label class="sf" id="mv-box" hidden><span></span><textarea id="mv-text" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea></label>
  <button type="button" class="btn line" data-close style="margin-top:22px">Done</button>`};
const say=t=>{$('#mv-msg').textContent=t};
function box(label,text){const b=$('#mv-box');b.hidden=false;b.querySelector('span').textContent=label;const t=$('#mv-text');t.readOnly=text!=='';t.value=text;t.focus();if(text)t.select()}
function add(t){const inc=unpack(t);if(!inc)return false;
  if(!store(merged(inc))){say('This phone is out of space, so nothing was added.');return true}
  try{sessionStorage.setItem('mv-done','1')}catch(e){}location.reload();return true}
document.addEventListener('click',async e=>{
  if(e.target.closest('#mv-copy')){const t=pack(collect());
    try{await navigator.clipboard.writeText(t);$('#mv-box').hidden=true;say('Copied. Now open the new icon and paste.')}catch(_){box('Copy all of this text',t);say('Copy the text below, then paste it in the new icon.')}return}
  if(e.target.closest('#mv-paste')){const typed=$('#mv-text');if(!$('#mv-box').hidden&&!typed.readOnly&&typed.value.trim()){if(!add(typed.value))say('That isn’t a copy from this app. Go back to the old icon and tap Copy again.');return}
    let t='';try{t=await navigator.clipboard.readText()}catch(_){}
    if(add(t))return;box('Paste here, then tap the button again','');say(t?'What you last copied isn’t from this app. Tap Copy in the old icon first.':'Hold in the box below and tap Paste.')}});
try{if(sessionStorage.getItem('mv-done')){sessionStorage.removeItem('mv-done');addEventListener('load',()=>App.toast('Your saved things are here'))}}catch(e){}
})();
