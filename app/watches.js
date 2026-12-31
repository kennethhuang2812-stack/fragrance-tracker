/* Watches Ken wants to buy: the best price new and the best price second-hand, each followed over time. */
(()=>{
const {$,esc,num,okId,okUrl,tOf,fmtD,today,slug,fold,toAud,fromAud,CHEV,photo,acc,toast,render,jget}=App;
const ls$=App.ls,money=v=>v==null||!isFinite(v)?'—':App.money0(v);/* watches cost enough that cents only get in the way */
const S={products:{},retailers:{},listings:{},meta:{},loaded:false,kind:null,kindFor:null,sort:'order',list:'mine',sale:false,f:{},jsort:'deal',tmsg:'',mmsg:''};
const KINDS=[['new','New'],['used','Second-hand']],KN={new:'New',used:'Second-hand'};
const SORTS=[['order','Your order'],['gap','Biggest gap'],['price','Price: low to high'],['name','Name A to Z'],['size','Size: small to large'],['g-type','By type'],['g-move','By movement'],['g-dial','By dial colour'],['g-extra','By complication'],['g-brand','By brand'],['g-age','By age']];S.sort=SORTS.some(s=>s[0]===ls$('wt-sort'))?ls$('wt-sort'):'order';
/* Favourites, targets and prices typed in are kept on this phone only. */
let LOCAL=jget('wt-local',{}),MAN=jget('wt-manual',[]);
/* Ideas are suggestions kept apart from the list. Adding one, or taking it off again, is remembered on this phone. */
const isIdea=pid=>!!S.products[pid].idea&&!(LOCAL[pid]||{}).add;
/* The Limited list: every limited edition, from My list and Ideas together. */
const isLimited=pid=>S.products[pid].group==='Limited editions'||!!S.products[pid].limited;
const isFav=pid=>!!(LOCAL[pid]||{}).fav;
function setLocal(id,k,v){const o=Object.assign({},LOCAL[id],{[k]:v});if(!v)delete o[k];if(Object.keys(o).length)LOCAL[id]=o;else delete LOCAL[id];ls$('wt-local',JSON.stringify(LOCAL))}
const LAND={JP:'Japan',SG:'Singapore',AE:'UAE',NL:'Netherlands',FR:'France',US:'USA',DK:'Denmark'},SIGN={AUD:'$',JPY:'¥',USD:'US$',EUR:'€',SGD:'S$',AED:'AED '};
const land=c=>{try{return LAND[c]||new Intl.DisplayNames(['en-AU'],{type:'region'}).of(c)}catch(e){return c}};
const label=p=>[p.brand,p.ref].filter(Boolean).join(' ');
const okKind=k=>k==='new'||k==='used';
const DAY=864e5,OLD=10,MINE=30;/* days before a store's price, or one typed in, is too old to call today's */

/* ---------- prices ---------- */
const rname=id=>(S.retailers[id]&&S.retailers[id].name)||id;
const mine=pid=>MAN.filter(m=>m&&m.pid===pid&&okKind(m.kind)&&m.price>0&&/^\d{4}-\d\d-\d\d$/.test(m.date||'')&&m.store);
/* Every row asks for its watch's listings and the last check date, so both are worked out once per load, not once per ask. */
let INDEX={};
function index(){if(INDEX.from===S.listings&&INDEX.day===today())return INDEX;const by=new Map();let last='';
  for(const [id,l] of Object.entries(S.listings)){if(!l)continue;if(l.checked>last&&l.checked<=today())last=l.checked;if(!by.has(l.pid))by.set(l.pid,[]);by.get(l.pid).push([id,l])}
  return INDEX={from:S.listings,day:today(),last,by}}
const latest=()=>index().last||today();
const isOld=l=>l.mine?Date.now()-tOf(l.checked)>MINE*DAY:tOf(latest())-tOf(l.checked)>OLD*DAY;
function listingsOf(pid,kind){return[...(index().by.get(pid)||[]).filter(([,l])=>l.kind===kind&&num(l.aud)!=null).map(([id,l])=>Object.assign({id,at:rname(l.rid)},l)),
  ...mine(pid).filter(m=>m.kind===kind).map(m=>({id:'my-'+m.id,pid,kind,at:m.store,aud:m.price,url:m.url,checked:m.date,stock:'in',mine:true}))]}
const live=ls=>ls.filter(l=>l.stock!=='out'&&!isOld(l)).sort((a,b)=>a.aud-b.aud);
const best=(pid,kind)=>live(listingsOf(pid,kind))[0]||null;
/* The best price on each day it was checked, with prices typed in counted on their own day. */
function points(pid,kind){const by={},m=((S.products[pid].market||{})[kind]||[]).filter(x=>x&&typeof x.d==='string'&&num(x.a)!=null);
  for(const x of m)by[x.d]={v:x.a,n:rname(x.at)};for(const x of mine(pid))if(x.kind===kind&&(!by[x.date]||x.price<by[x.date].v))by[x.date]={v:x.price,n:x.store};
  return Object.keys(by).sort().map(d=>({t:tOf(d),v:by[d].v,n:by[d].n})).filter(p=>!isNaN(p.t))}
const median=a=>{const s=a.slice().sort((x,y)=>x-y),n=s.length;return n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2};
function rangeOf(pid,kind){const b=best(pid,kind);if(!b)return null;const p=points(pid,kind),v=p.map(x=>x.v).concat(b.aud),near=p.filter(x=>Date.now()-x.t<=90*DAY).map(x=>x.v);
  return{now:b.aud,lo:Math.min(...v),hi:Math.max(...v),usual:near.length>6?median(near):null,since:p.length?p[0].t:null}}
/* What it has gone for: dealers' last asking price before a watch sold, and auction results. When Ken wants one dial colour, the same colour counts first. */
const past=pid=>(S.products[pid].past||[]).filter(x=>x&&num(x.aud)!=null&&typeof x.d==='string');
function usualOf(pid){const all=past(pid),c=S.products[pid].dial||[],same=all.filter(x=>x.dial&&c.some(k=>x.dial.toLowerCase().includes(k))),use=same.length>1||same.length&&all.length<3?same:all;
  return use.length>1?{v:median(use.map(x=>x.aud)),n:use.length}:null}
/* How good one offer is: its price against what the same watch usually goes for, in the same dial colour when enough of those have sold.
   With too few past prices, the middle of what sellers are asking stands in. Both sides include GST, so the share off is the same in yen. */
function dealOf(pid,l){const all=past(pid),c=(l.dial||'').toLowerCase().split(' ')[0],same=c?all.filter(x=>(x.dial||'').toLowerCase().includes(c)):[],ask=live(listingsOf(pid,'used')).filter(x=>x.id!==l.id);
  const use=same.length>1?same:all.length>2?all:ask.length>2?ask:null;if(!use)return null;const v=median(use.map(x=>x.aud));return{v,off:Math.round((1-l.aud/v)*100),asking:use===ask}}
const inJapan=l=>(l.country||(S.retailers[l.rid]||{}).country)==='JP';
const yen=l=>{const r=S.listings&&S.meta.jpy;return l.cur==='JPY'?l.price:r?Math.round(l.aud/1.1/r/100)*100:null};
/* The bookmark sits beside the link, under the photo, because a button can't go inside a link. */
const mark=pid=>App.star({w:'watches',id:pid,name:S.products[pid].name,p:{fav:isFav(pid)}});
const faved=(pid,a)=>`<div class="lw">${a}${mark(pid)}</div>`;
/* The best offer in Japan for each watch, best deal first. */
function japan(){return Object.keys(S.products).filter(okId).map(pid=>{const a=live(listingsOf(pid,'used')).filter(inJapan).map(l=>({pid,l,deal:dealOf(pid,l)}));return a.sort((x,y)=>(y.deal?y.deal.off:-999)-(x.deal?x.deal.off:-999)||x.l.aud-y.l.aud)[0]}).filter(Boolean)
  .sort((x,y)=>S.jsort==='price'?x.l.aud-y.l.aud:(y.deal?y.deal.off:-999)-(x.deal?x.deal.off:-999)||x.l.aud-y.l.aud)}
function jrow({pid,l,deal}){const p=S.products[pid],y=yen(l),off=deal&&deal.off>=5?deal.off:0;
  return faved(pid,`<a class="row li wt" href="#w/${esc(pid)}">${photo(p,'watches','th',200)}<div class="main"><div class="t">${esc(p.name)}</div><div class="s">${esc(label(p))}</div><div class="s">${esc([l.at,l.dial&&l.dial+' dial',l.year,l.cond].filter(Boolean).join(', '))}</div></div><div class="end"><div class="p">${y?'¥'+y.toLocaleString('en-AU'):money(l.aud/1.1)}</div><div class="s">${y?'About '+money(l.aud/1.1):''}</div>${off?`<div class="best">${off}% less</div>`:''}</div></a>`)}
const about$=v=>{const s=v>=1e4?500:v>=2000?100:v>=500?50:10;return money(Math.round(v/s)*s)};
/* Both markets side by side. gap = how much less second-hand costs than new. */
function pair(pid){const n=best(pid,'new'),u=best(pid,'used');return{n,u,low:n&&u?Math.min(n.aud,u.aud):(n||u||{}).aud??null,gap:n&&u?n.aud-u.aud:null,pct:n&&u?(n.aud-u.aud)/n.aud:null}}
function hitOf(pid){const t=(LOCAL[pid]||{}).target;if(!t||!okKind(t.kind)||!(t.price>0))return null;const b=best(pid,t.kind);return{t,hit:!!b&&b.aud<=t.price}}

/* ---------- filters ---------- */
/* What each watch can be narrowed by. The facts are in its `spec`, except brand and price. o = the order to show them in; the first one a watch has is its heading when sorted that way. */
const spec=pid=>S.products[pid].spec||{};
const PRICES=[0,500,1000,2500,5000,10000,Infinity],band=v=>v==null?-1:PRICES.findIndex((x,i)=>v>=x&&v<PRICES[i+1]);
const priceName=i=>i<0?'No price yet':i===0?'Under '+money(500):i===5?money(1e4)+' or more':money(PRICES[i])+' to '+money(PRICES[i+1]);
const SIZES=['37 mm or less','38 to 41 mm','Over 41 mm'],sizeOf=n=>SIZES[n<38?0:n<=41?1:2];
const FACETS=[
  {k:'type',l:'Type',o:['Diver','Chronograph','Travel','Skeleton','Sports','Field and pilot','Dress','Everyday','Pocket watch']},
  {k:'move',l:'Movement',o:['Automatic','Hand-wound','Spring Drive','Battery','Solar','Kinetic','Tuning fork','Electronic']},
  {k:'dial',l:'Dial colour',o:['Black','White','Silver','Grey','Cream','Gold','Brown','Orange','Red','Pink','Purple','Blue','Teal','Green','See-through']},
  {k:'extra',l:'Complications',all:true,o:['Perpetual calendar','Moonphase','Alarm','Chronograph','World time','Second time zone','Sweep-back hands','Power gauge','Small seconds','Day of the week','Date','Time only']},
  {k:'size',l:'Size',o:SIZES},
  {k:'price',l:'Price',o:[0,1,2,3,4,5].map(String),name:v=>priceName(+v)},
  {k:'brand',l:'Brand'},
  {k:'age',l:'Made in',o:['1960s','1970s','1980s and 90s','2000s on']},
  {k:'metal',l:'Case material',o:['Steel','Titanium','Steel and gold','Gold','Gold-plated','Platinum','Bronze','Ceramic','Carbon','Bioceramic']},
  {k:'shape',l:'Case shape',o:['Round','Cushion','Square','Barrel','Angular','Oval']}];
const facet=k=>FACETS.find(f=>f.k===k),nameOf=(f,v)=>f.name?f.name(v):v;
/* l = one offer in Japan, which has its own price and sometimes its own dial colour. */
function valuesOf(pid,k,l){const p=S.products[pid],s=spec(pid);
  if(k==='brand')return[p.brand];
  if(k==='price'){const v=l?l.aud:pair(pid).low??(usualOf(pid)||{}).v,b=band(v);return b<0?[]:[String(b)]}
  if(k==='size')return[...new Set((s.size||[]).map(sizeOf))];
  if(k==='dial'&&l&&l.dial){const c=facet('dial').o.filter(x=>l.dial.toLowerCase().includes(x.toLowerCase()));if(c.length)return c}
  if(k==='extra')return s.extra&&!s.extra.length?['Time only']:s.extra||[];
  return s[k]||[]}
const picked=k=>S.f[k]||[],nPicked=()=>FACETS.reduce((n,f)=>n+picked(f.k).length,0);
const fits=(x,f)=>{const w=picked(f.k);if(!w.length)return true;const v=valuesOf(x.pid,f.k,x.l);return f.all?w.every(a=>v.includes(a)):w.some(a=>v.includes(a))};
const pass=(x,but)=>FACETS.every(f=>f.k===but||fits(x,f));
const narrow=a=>nPicked()?a.filter(pid=>pass({pid})):a;
/* The watches the filter sheet counts: the list that is open, before filters. */
const pool=()=>S.list==='japan'?japan():ids(S.list).filter(id=>!S.sale||pair(id).low!=null).map(pid=>({pid}));
const inOrder=(f,vals)=>f.o?f.o.filter(v=>vals.has(v)):[...vals].sort((a,b)=>a.localeCompare(b));
function toggle(k,v){const a=picked(k),f=facet(k);let b=a.includes(v)?a.filter(x=>x!==v):[...a,v];
  if(f.all&&!a.includes(v))b=v==='Time only'?[v]:b.filter(x=>x!=='Time only');if(b.length)S.f[k]=b;else delete S.f[k]}
function sheetBody(){const all=pool(),hits=all.filter(x=>pass(x)).length;
  return`<div class="fhead"><h2>Filter</h2>${nPicked()?'<button type="button" class="txt" data-wclear>Clear all</button>':''}</div>${FACETS.map(f=>{const by=new Map(),others=all.filter(x=>pass(x,f.k)),T='Time only',only=picked(f.k).includes(T);
    for(const x of all)for(const v of valuesOf(x.pid,f.k,x.l))by.set(v,0);for(const x of others)for(const v of valuesOf(x.pid,f.k,x.l))if(!f.all||only||v===T||fits(x,f))by.set(v,by.get(v)+1);
    if(by.size<2&&!picked(f.k).length)return'';let vs=inOrder(f,new Set([...by.keys(),...picked(f.k)])),more=0;
    if(f.k==='brand'&&!S.brands&&vs.length>10){const top=[...vs].sort((a,b)=>(by.get(b)||0)-(by.get(a)||0)).slice(0,8),keep=vs.filter(v=>top.includes(v)||picked('brand').includes(v));more=vs.length-keep.length;vs=keep}
    return`<h3 id="wf-${f.k}">${f.l}</h3><div class="fset" role="group" aria-labelledby="wf-${f.k}">${vs.map(v=>{const on=picked(f.k).includes(v),n=by.get(v)||0;return`<button type="button" data-wf="${f.k}" data-v="${esc(v)}" aria-pressed="${on}"${n||on?'':' disabled'}>${esc(nameOf(f,v))}<span>${n}</span></button>`}).join('')}${more?`<button type="button" class="more" data-wbrands>${more} more brands</button>`:''}</div>`}).join('')}
    <div class="ffoot"><button type="button" class="btn" data-close>${hits?`Show ${hits} ${hits===1?'watch':'watches'}`:'No watches match'}</button></div>`}
App.SHEETS.wfilter=()=>`<div id="wfilter">${sheetBody()}</div>`;
function refresh(){const w=$('#wfilter');if(!w)return;const d=w.closest('dialog'),y=d.scrollTop,a=document.activeElement,k=a&&a.dataset.wf,v=a&&a.dataset.v;w.innerHTML=sheetBody();d.scrollTop=y;
  ([...w.querySelectorAll('[data-wf]')].find(b=>b.dataset.wf===k&&b.dataset.v===v)||w.querySelector('.fhead')).focus?.({preventScroll:true})}
const filterBtn=()=>{const n=nPicked();return`<button type="button" class="wsale wfil" data-sheet="wfilter" aria-haspopup="dialog" aria-pressed="${n>0}">Filter${n?` (${n})`:''}</button>`};
/* What is switched on, each one tap from gone. */
const onNow=n=>nPicked()?`<div class="tabs fon" role="group" aria-label="Filters on"><span>${n} ${n===1?'watch':'watches'}</span>${FACETS.flatMap(f=>picked(f.k).map(v=>`<button type="button" data-wf="${f.k}" data-v="${esc(v)}" aria-label="Remove ${esc(nameOf(f,v))}">${esc(nameOf(f,v))}<i aria-hidden="true"></i></button>`)).join('')}<button type="button" class="txt" data-wclear>Clear all</button></div>`:'';
const noMatch=()=>App.empty('No watches match','Take off a filter to see more.','<br><button type="button" class="btn" data-wclear>Clear all filters</button>');
/* Lists sorted by a fact get a heading for each one. */
function sorted(items,key,html){const f=facet(key),by=new Map();for(const x of items){const v=valuesOf(x.pid,key,x.l),h=(f.o?f.o.find(o=>v.includes(o)):v[0])||'';if(!by.has(h))by.set(h,[]);by.get(h).push(x)}
  return inOrder(f,new Set(by.keys())).concat(by.has('')&&f.o?['']:[]).map((h,i)=>`<div class="sech"${i?'':' style="margin-top:6px"'}><h2>${esc(h||'Not known')}</h2><span class="s">${by.get(h).length}</span></div><div class="group">${by.get(h).map(html).join('')}</div>`).join('')}

/* ---------- list ---------- */
const bar=(b,l,top,on)=>`<span class="vs${on?' on':''}">${b?`<i style="width:${Math.round(b.aud/top*100)}%"></i>`:''}<span>${l}</span><b>${b?money(b.aud):'None'}</b></span>`;
const one=b=>`<div class="end"><div class="p">${money(b.aud)}</div><div class="s">${b.kind==='used'?'Second-hand':'New'}</div></div>`;
const bars=({n,u})=>{const top=Math.max(n?n.aud:0,u?u.aud:0);return bar(n,'New',top,!!(n&&u&&n.aud<u.aud))+bar(u,'Second-hand',top,!!(n&&u&&u.aud<n.aud))};
/* Headings whose rows show both the version (with its size) and why the watch is here, on every list. */
const SAY_WHY=['Latest finds','Skeleton','Worldtimers','GMT','Tudor','Divers','Limited editions','Kinetic Auto Relay','Fluted bezels','Sports watches with bracelets','Small Japanese makers','Seikos you sent','More Japanese finds','Day-dates and moonphases','Golden Season watches','Royal Pop pocket watches'];
function row(pid){const p=S.products[pid],x=pair(pid),h=hitOf(pid),pc=x.pct==null?0:Math.round(Math.abs(x.pct)*100);
  const both=x.n&&x.u,us=both||x.n||x.u?null:usualOf(pid),idea=isIdea(pid),hit=h&&h.hit?'<span class="tag hit">Target hit</span>':'',sub=`<div class="s">${esc(label(p))}</div>${(!idea||!p.why||SAY_WHY.includes(p.group))&&p.look?`<div class="s">${esc(p.look)}</div>`:''}`,why=p.why&&(idea||SAY_WHY.includes(p.group))?`<div class="why">${esc(p.why)}</div>`:'';
  if(both)return faved(pid,`<a class="row li duty" href="#w/${esc(pid)}">${photo(p,'watches','th',200)}<div class="main"><div class="top"><div class="t">${esc(p.name)}</div>${hit||(pc&&x.gap>0?`<div class="best">${pc}% less</div>`:'')}</div>${sub}${bars(x)}</div>${why}</a>`);
  return faved(pid,`<a class="row li wt" href="#w/${esc(pid)}">${photo(p,'watches','th',200)}<div class="main"><div class="t">${esc(p.name)}</div>${sub}${hit}</div>${x.n||x.u?one(x.n||x.u):`<div class="end"><div class="p none">${us?'About '+about$(us.v):'None for sale'}</div>${us?'<div class="s">None for sale</div>':''}</div>`}${why}</a>`)}
const rows=ids=>`<div class="group">${ids.map(row).join('')}</div>`;
/* In Ken's own order the list keeps its headings. Any other order is one run, so it can be compared. */
function grouped(a){const by=new Map();for(const id of a){const g=S.products[id].group||'';if(!by.has(g))by.set(g,[]);by.get(g).push(id)}
  return by.size<2?rows(a):[...by].map(([g,l],i)=>`<div class="sech"${i?'':' style="margin-top:6px"'}><h2>${esc(g||'More')}</h2></div>${rows(l)}`).join('')}
function ids(want='mine'){const a=Object.keys(S.products).filter(okId).filter(id=>want==='all'||(want==='fav'?isFav(id):want==='limited'?isLimited(id):isIdea(id)===(want==='ideas'))).sort((x,y)=>(S.products[x].order??99)-(S.products[y].order??99)),k=S.sort;if(k==='order'||k.startsWith('g-'))return a;
  const v=new Map(a.map(id=>[id,k==='name'?S.products[id].brand+' '+S.products[id].name:k==='gap'?pair(id).gap:k==='size'?(spec(id).size||[])[0]:pair(id).low]));
  return a.sort((x,y)=>{const p=v.get(x),q=v.get(y);if(p==null||q==null)return(p==null)-(q==null);return k==='name'?p.localeCompare(q):k==='gap'?q-p:p-q})}
function home(){const mineN=ids().length,ideas=ids('ideas').length,limited=ids('limited').length,J=japan(),L=S.list==='fav'?'fav':S.list==='limited'&&limited?'limited':S.list==='japan'&&J.length?'japan':S.list==='ideas'&&ideas?'ideas':'mine',all=L==='japan'?[]:ids(L),full=narrow(all),JF=J.filter(x=>pass(x)),onSale=full.filter(id=>pair(id).low!=null),a=S.sale?onSale:full,d=S.meta.lastRun?new Date(S.meta.lastRun):null,un=Array.isArray(S.meta.unread)?S.meta.unread:[];
  const body=!S.loaded?App.waiting('watches/data.json'):!mineN&&!ideas?App.empty('No watches yet','Tell Claude which watches you want, by model name or reference number, and their new and second-hand prices show here.')
    :App.seg('wlist',[['mine','My list'],...(ideas?[['ideas','Ideas']]:[]),...(limited?[['limited','Limited']]:[]),...(J.length?[['japan','Japan']]:[]),['fav','Favourites']],L)+(L==='fav'&&!all.length?App.empty('No favourites yet','Tap the bookmark under any watch to keep it here.'):L==='japan'?App.sorter('wjsort',[['deal','Best deal'],['price','Price: low to high'],...SORTS.filter(x=>x[0].startsWith('g-'))],S.jsort,filterBtn()+(nPicked()?'':`<span class="s">${J.length} for sale</span>`))+onNow(JF.length)+`${!JF.length?noMatch():S.jsort.startsWith('g-')?sorted(JF,S.jsort.slice(2),jrow):`<div class="group">${JF.map(jrow).join('')}</div>`}<p class="fine">Prices in Japan, without Australian GST. "Less" compares with what the same watch usually goes for, or with other sellers when few have sold. Mercari and Yahoo sellers post within Japan, so you need a Japanese account and address, or a buying service such as Buyee. Photos here show the model, and the one for sale can have another dial colour, so check the seller's photos and condition before you buy.</p>`:(all.length>3||nPicked()?App.sorter('wsort',L==='limited'?[['order','Brand A to Z'],...SORTS.filter(x=>x[0]!=='order'&&(x[0]!=='g-brand'||S.sort==='g-brand'))]:SORTS,S.sort,`${filterBtn()}<button type="button" class="wsale" id="wsale" aria-pressed="${S.sale}">For sale<b> now</b> (${onSale.length})</button>`):'')+onNow(a.length)+(a.length?S.sort.startsWith('g-')?sorted(a.map(pid=>({pid})),S.sort.slice(2),x=>row(x.pid)):S.sort==='order'&&L==='limited'?sorted(a.map(pid=>({pid})),'brand',x=>row(x.pid)):S.sort==='order'&&L!=='fav'?grouped(a):rows(a):nPicked()?noMatch():App.empty('None for sale right now','Stores are checked every day, and Chrono24 once a week.'))+`<p class="fine">Grey prices are what it usually goes for second-hand, when none is for sale. Overseas prices are in Australian dollars with 10% GST added, before shipping.${un.length?` Couldn't read ${esc(un.join(', '))} last time.`:''}</p>`);
  return App.wrap(App.head('Watches',App.off()||(d&&!isNaN(d)?'Prices checked '+esc(fmtD(d.getTime())):''))+body)}

/* ---------- one watch ---------- */
function answer(pid,x){const us=usualOf(pid);
  if(x.u&&!x.n){const o=us?us.v-x.u.aud:0,far=us&&Math.abs(o)>us.v*.05;return`<section class="card"><h2>${!us?`Second-hand from ${money(x.u.aud)}`:!far?'About the usual price':o>0?`<span class="good">${about$(o)}</span> under the usual price`:`${about$(-o)} over the usual price`}</h2><p class="fine">${us?`It usually goes for about ${about$(us.v)} second-hand. `:''}None new at the stores checked.</p></section>`}
  if(!x.n&&!x.u)return`<section class="card"><h2>None for sale right now</h2>${us?`<p class="fine">It usually goes for about ${about$(us.v)} second-hand.</p>`:''}</section>`;
  if(x.gap==null)return`<section class="card"><h2>New from ${money(x.n.aud)}</h2><p class="fine">None second-hand at the stores checked.${us?` It usually goes for about ${about$(us.v)} used.`:''}</p></section>`;
  const g=Math.abs(x.gap);return`<section class="card"><h2>${g<1?'The same price new or second-hand':x.gap>0?`Second-hand saves <span class="good">${money(g)}</span>`:`New is <span class="good">${money(g)}</span> cheaper`}</h2><div class="bars">${bars(x)}</div></section>`}
function offer(l,first,day){const u=okUrl(l.url),out=l.stock==='out',old=isOld(l);
  const c=l.country||(S.retailers[l.rid]||{}).country,far=!l.mine&&!l.landed&&c&&c!=='AU'&&land(c),bits=[l.mine?'Added by you':out?'Out of stock':old?'Old price':'',far?`${far}, ${SIGN[l.cur]||l.cur+' '}${Math.round(l.price).toLocaleString('en-AU')} plus GST`:l.landed?`${SIGN[l.cur]||l.cur+' '}${Math.round(l.price).toLocaleString('en-AU')}, shipping and tax included`:'',l.year,l.dial&&l.dial+' dial',l.cond,l.set,num(l.was)&&l.was>l.aud?'Was '+money(l.was):'',l.checked&&l.checked!==day?'Checked '+fmtD(l.checked):''].filter(Boolean);
  const inner=`<div class="main"><div class="t">${esc(l.at)}</div>${bits.length?`<div class="s">${bits.map(esc).join('. ')}</div>`:''}</div><div class="end"><div class="p">${money(l.aud)}</div>${first?'<div class="best">Best price</div>':''}</div>${u?CHEV:''}`;
  return u?`<a class="row" href="${esc(u)}" target="_blank" rel="noopener">${inner}</a>`:`<div class="row">${inner}</div>`}
const out=(t,s,url)=>`<a class="row" href="${esc(url)}" target="_blank" rel="noopener"><div class="main"><div class="t">${t}</div><div class="s">${s}</div></div>${CHEV}</a>`;
function elsewhere(p){const q=encodeURIComponent(p.ref?label(p):p.brand+' '+p.name);return`<div class="sech"><h2>Look further</h2></div><div class="group">${out('Chrono24','Dealers around the world','https://www.chrono24.com.au/search/index.htm?dosearch=true&query='+q)}${out('Sold on eBay','What this watch went for lately','https://www.ebay.com.au/sch/i.html?LH_Sold=1&LH_Complete=1&_nkw='+q)}</div><p class="fine">Chrono24 is checked once a week, so newer listings show there first. eBay isn't checked. You can add a price you find below.</p>`}
const facts=pid=>`<div class="group">${FACETS.filter(f=>f.k!=='price'&&f.k!=='brand').map(f=>{const v=f.k==='size'?(spec(pid).size||[]).map(n=>n+' mm'):valuesOf(pid,f.k);return v.length?`<div class="row"><div class="main"><div class="t">${f.l}</div></div><div class="fv">${esc(v.join(', '))}</div></div>`:''}).join('')}</div>`;
function detail(pid){const p=Object.hasOwn(S.products,pid)?S.products[pid]:null;if(!p)return`<div class="wrap">${App.navBar()}${S.loaded?App.empty('Not found',"This watch isn't on your list."):App.waiting('watches/data.json')}</div>`;
  const x=pair(pid),old=past(pid);if(S.kindFor!==pid){S.kindFor=pid;S.kind=x.u&&(!x.n||x.u.aud<x.n.aud)||!x.n&&!x.u?'used':'new'}
  const k=S.kind,idea=isIdea(pid),all=listingsOf(pid,k),on=live(all),b=on[0],gone=k==='used'?all.filter(l=>l.stock==='out').sort((a,c)=>String(c.gone).localeCompare(String(a.gone))):[],rest=all.filter(l=>!on.includes(l)&&!gone.includes(l)).sort((a,c)=>a.aud-c.aud),shown=[...on,...rest],day=App.usualDay(shown);
  const t=(LOCAL[pid]||{}).target||{},pts=points(pid,k),opts=c=>KINDS.map(([v,n])=>`<option value="${v}"${v===c?' selected':''}>${n}</option>`).join('');
  const ALERT=`<form class="f group" id="wtform"><div class="row"><div class="main"><div class="t">Market</div></div><select name="kind" aria-label="Market">${opts(t.kind||k)}</select></div><div class="row"><div class="main"><div class="t">At or under</div></div><input name="price" type="number" inputmode="decimal" min="1" step="0.01" placeholder="0.00" aria-label="Target price" value="${num(t.price)!=null?fromAud(t.price):''}"></div><div class="row"><button class="btn" type="submit">Save target</button>${num(t.price)!=null?'<button class="btn link" type="button" id="wtclear">Clear</button>':''}</div></form><p class="tmsg" id="wtmsg">${esc(S.tmsg)}</p>`;
  const added=mine(pid).sort((a,c)=>a.date<c.date?1:-1);
  const ADD=`<form class="f group" id="wmform"><div class="row"><div class="main"><div class="t">Market</div></div><select name="kind" aria-label="Market">${opts(k)}</select></div>
  <div class="row"><div class="main"><div class="t">Store or seller</div></div><input name="store" placeholder="e.g. Chrono24" autocomplete="off" maxlength="60" style="width:58%;text-align:left" aria-label="Store or seller"></div>
  <div class="row"><div class="main"><div class="t">Price</div></div><input name="price" type="number" inputmode="decimal" min="0.01" step="0.01" placeholder="0.00" aria-label="Price"></div>
  <div class="row"><div class="main"><div class="t">Date</div></div><input name="date" type="date" max="${today()}" value="${today()}" aria-label="Date" style="width:150px"></div>
  <div class="row"><div class="main"><div class="t">Link</div><div class="s">Optional</div></div><input name="url" type="url" inputmode="url" placeholder="https://" autocomplete="off" style="width:58%;text-align:left" aria-label="Link to the watch"></div>
  <div class="row"><button class="btn" type="submit">Save price</button></div></form><p class="tmsg" id="wmmsg">${esc(S.mmsg)}</p>
  ${added.length?`<div class="label">Prices you added</div><div class="group">${added.map(m=>`<div class="row"><div class="main"><div class="t">${esc(m.store)}</div><div class="s">${KN[m.kind]}, ${esc(fmtD(m.date))}</div></div><div class="end"><div class="p">${money(m.price)}</div></div><button class="btn link" type="button" data-wdel="${esc(m.id)}" aria-label="Delete this price">Delete</button></div>`).join('')}</div>`:''}`;
  return`<div class="wrap item">${App.navBar(mark(pid))}
  <button type="button" class="ph pic" style="--c:${App.okHex(p.color)}" data-zoom aria-label="View photo">${photo(p,'watches','',900,false).replace(/^<span[^>]*>|<\/span>$/g,'')}</button>
  <div class="dh"><div class="brand">${esc([p.brand,p.ref].filter(Boolean).join(', '))}</div><h1>${esc(p.name)}</h1>${p.look?`<div class="look">${esc(p.look)}</div>`:''}</div>
  ${idea||p.why?`<section class="card">${p.why?`<p class="whyt">${esc(p.why)}</p>`:''}${idea?'<button type="button" class="btn" id="wtadd">Add to my list</button>':''}</section>`:''}
  ${answer(pid,x)}
  <div style="margin-top:28px">${App.seg('wkind',KINDS,k)}</div>
  ${App.gaugeBig(rangeOf(pid,k))}
  ${pts.length?App.chart([{name:KN[k],pts}],KN[k]+' price history'):''}
  <div class="sech"><h2>${k==='used'?'For sale now':'Stores'}</h2>${on.length>1?`<span class="s">${on.length} for sale</span>`:''}</div>${shown.length?`<div class="group">${shown.map(l=>offer(l,l===b,day)).join('')}</div><p class="fine">Checked ${esc(fmtD(day||latest()))} unless it says otherwise.</p>`:`<div class="group"><div class="empty">${k==='used'?'None for sale second-hand at the stores checked.':'None for sale new at the stores checked.'}</div></div>`}
  ${k==='used'&&old.length?`<div class="sech"><h2>What it has gone for</h2></div><div class="group">${old.map(l=>{const u=okUrl(l.url),s=[l.auction?'Sold at auction':l.seen?'Sold, seen '+fmtD(l.d):'Sold by dealer',l.seen?'':fmtD(l.d),l.year&&'Made '+l.year,l.dial&&l.dial+' dial'].filter(Boolean).map(esc).join('. ');return`<a class="row" href="${esc(u||'#w/'+pid)}" target="_blank" rel="noopener"><div class="main"><div class="t">${esc(rname(l.rid))}</div><div class="s">${s}</div></div><div class="end"><div class="p">${money(l.aud)}</div></div>${CHEV}</a>`}).join('')}</div><p class="fine">Dealer prices are the last price asked, with the date it was listed. Mercari doesn't say when a watch sold, so those show the day it was first seen as sold. Auction prices leave out the buyer's fee. All include 10% GST if from overseas, at today's exchange rate.</p>`:''}
  ${elsewhere(p)}
  <div class="accs">${gone.length?acc('wgone',`No longer for sale (${gone.length})`,`<div class="group">${gone.map(l=>`<div class="row"><div class="main"><div class="t">${esc(l.at)}</div><div class="s">${[l.year,l.cond,l.set,'gone by '+fmtD(l.gone)].filter(Boolean).map(esc).join('. ')}</div></div><div class="end"><div class="p">${money(l.aud)}</div></div></div>`).join('')}</div><p class="fine">The last price asked before the listing went.</p>`):''}${p.spec?acc('wspec','Details',facts(pid)):''}${acc('walert','Price alert',ALERT)}${acc('wadd','Add a price yourself',ADD)}</div>${p.idea&&!idea?'<button type="button" class="btn line" id="wtdrop" style="margin-top:20px">Take off my list</button>':''}
  ${b?App.buyBar(money(b.aud),`${esc(b.at)}<br>${esc([KN[k],b.year].filter(Boolean).join(', '))}`,okUrl(b.url),k==='used'?'View':'Shop',b.at):''}</div>`}

/* ---------- events ---------- */
const on=(t,f)=>App.on('watches',t,f);
const saveMan=()=>ls$('wt-manual',JSON.stringify(MAN));
const setTarget=(id,t)=>setLocal(id,'target',t);
on('click',e=>{const k=e.target.closest('[data-wkind]');if(k){S.kind=k.dataset.wkind==='used'?'used':'new';const y=scrollY;render();scrollTo(0,y);return}
  const del=e.target.closest('[data-wdel]');if(del){const was=MAN;MAN=MAN.filter(m=>String(m.id)!==del.dataset.wdel);saveMan();S.mmsg='';render();toast('Price deleted',()=>{MAN=was;saveMan()});return}
  const wl=e.target.closest('[data-wlist]');if(wl){S.list=['ideas','limited','japan','fav'].includes(wl.dataset.wlist)?wl.dataset.wlist:'mine';S.sale=false;render();return}
  const wf=e.target.closest('[data-wf]'),clear=e.target.closest('[data-wclear]');if(wf||clear||e.target.closest('[data-wbrands]')){if(wf)toggle(wf.dataset.wf,wf.dataset.v);else if(clear)S.f={};else S.brands=true;if(e.target.closest('dialog'))refresh();else render();return}
  if(e.target.closest('#wsale')){S.sale=!S.sale;render();return}
  if(e.target.id==='wtadd'||e.target.id==='wtdrop'){const id=App.id(),add=e.target.id==='wtadd',y=scrollY,put=v=>setLocal(id,'add',v);put(add);render();scrollTo(0,y);toast(add?'Added to your list':'Back in Ideas',()=>put(!add));return}
  if(e.target.id==='wtclear'){setTarget(App.id(),null);S.tmsg='Target cleared.';render()}});
on('change',e=>{if(e.target.id==='wjsort'){S.jsort=['price',...SORTS.map(x=>x[0]).filter(x=>x.startsWith('g-'))].includes(e.target.value)?e.target.value:'deal';render();return}if(e.target.id==='wsort'){S.sort=e.target.value;ls$('wt-sort',S.sort);render()}});
/* The list behind the filter sheet catches up when it closes. */
document.addEventListener('close',e=>{if(e.target.querySelector?.('#wfilter')){S.brands=false;e.target.querySelector('#wfilter').remove();render()}},true);
on('submit',e=>{const f=e.target,id=App.id();if(!Object.hasOwn(S.products,id))return;
  if(f.id==='wtform'){e.preventDefault();const v=Number(f.price.value);if(!(v>0)){$('#wtmsg').textContent='Enter a price above $0.';return}document.activeElement?.blur();const kind=f.kind.value;setTarget(id,{kind,price:toAud(v)});S.tmsg=`Saved. You'll see "Target hit" when it's ${money(toAud(v))} or less ${kind==='used'?'second-hand':'new'}.`;render()}
  if(f.id==='wmform'){e.preventDefault();const msg=s=>{$('#wmmsg').textContent=s},store=f.store.value.trim(),price=toAud(f.price.value),date=f.date.value,url=f.url.value.trim(),kind=f.kind.value;
    if(!store)return msg('Enter the store or seller.');if(!(price>0))return msg('Enter a price above $0.');if(!/^\d{4}-\d\d-\d\d$/.test(date)||date>today())return msg("Pick a date that isn't in the future.");if(url&&!okUrl(url))return msg('Links need to start with https://');
    MAN=MAN.concat({id:String(Date.now()),pid:id,kind,store,price,date,url:url||null});saveMan();document.activeElement?.blur();S.kind=kind;S.mmsg=`Saved ${money(price)} at ${store}.`;render()}});

/* ---------- data ---------- */
function take(d){if(!d||typeof d!=='object')return;S.products=d.products||{};S.retailers=d.retailers||{};S.listings=d.listings||{};S.meta=d.meta||{};S.loaded=true}
App.source('watches/data.json',null,take);
function search(q){const ws=fold(q).trim().split(/\s+/).filter(Boolean);return ws.length?ids('all').filter(id=>{const p=S.products[id];return ws.every(w=>fold([p.brand,p.name,p.ref,p.look,...(p.refs||[]),...Object.values(p.spec||{}).flat(),'watch'].join(' ')).includes(w))}):[]}
function about(){const l=k=>Object.values(S.retailers).filter(r=>r.kind===k).map(r=>r.name).sort().map(esc).join(', ');
  return`<p class="note"><b>Watches.</b> Matched by reference number, so only the exact watch counts. Prices from overseas stores have 10% GST added and leave out shipping. Second-hand prices are what sellers are asking, which can be more than a watch sells for.</p>${Object.keys(S.retailers).length?`<p class="note">New: ${l('new')}. Second-hand: ${l('used')}.</p>`:''}`}
App.MODS.watches={home,item:detail,about,rows,search,
  says:['Favourite','Added to favourites','Removed from favourites'],watching:isFav,watch:(id,v)=>setLocal(id,'fav',!!v),watched:()=>ids('fav'),redraw:()=>S.list==='fav',
  leave(){S.tmsg='';S.mmsg='';S.kindFor=null},ready:()=>S.loaded,
  /* For Today: targets hit first, then favourites, wherever they are kept. */
  priced(){const n=id=>((hitOf(id)||{}).hit?2:0)+(isFav(id)?1:0);return[...new Set([...ids(),...ids('fav')])].filter(id=>pair(id).low!=null).sort((a,b)=>n(b)-n(a))},
  zoom(id){const p=S.products[id];return p&&{p,name:p.name,sub:label(p)+(p.imgFrom?'. Photo from '+rname(p.imgFrom):'')}}};
})();
