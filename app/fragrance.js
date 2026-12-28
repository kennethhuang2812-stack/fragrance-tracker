/* Fragrance: prices, deals, dupes, your notes and collection, quick add and the photo price reader. */
(()=>{
const {$,esc,num,okId,okUrl,okHex,tOf,fmtD,today,slug,fold,P,money,toAud,fromAud,CHEV,PLANE,IC,photo,tile,acc,toast,render}=App;
const ls$=App.ls,curNow=App.curNow;
const S={products:{},retailers:{},listings:{},meta:{},size:null,sizeFor:null,loaded:false,tmsg:'',mmsg:'',base:{},get mode(){return P.mode},get region(){return P.region}};
const SECS=['deals','frag','dupes'];S.sec=SECS.includes(ls$('fpt-sec'))?ls$('fpt-sec'):'deals';S.tab=ls$('fpt-tab')||'all';S.dtab=ls$('fpt-dtab')||'all';S.dkind=ls$('fpt-dkind')||'all';S.dsort=ls$('fpt-dsort')||'recent';S.msort=ls$('fpt-msort')||'added';S.sort={frag:ls$('fpt-sort-frag')||'default',dupes:ls$('fpt-sort-dupes')||'default'};
let ORDER=App.jget('fpt-order',[]);
let SEEN=App.jget('fpt-seen',{});
/* Watchlist and targets set on this phone sit on top of the shared data. */
let LOCAL={};try{LOCAL=JSON.parse(ls$('fpt-local')||'{}')||{}}catch(e){LOCAL={}}
function applyLocal(){const o={};for(const[id,p]of Object.entries(S.base)){const l=LOCAL[id];o[id]=l?Object.assign({},p,'fav'in l?{fav:l.fav}:{},'target'in l?{target:l.target}:{}):p}S.products=o}
let MAN=[];try{MAN=JSON.parse(ls$('fpt-manual')||'[]');if(!Array.isArray(MAN))MAN=[]}catch(e){MAN=[]}
/* Prices Ken types in himself: kept on this phone, merged in as extra store rows with their own history. */
let BYP=null,DL=null;
function applyManual(){const R=Object.assign({},S.baseR),L=Object.assign({},S.baseL),byName={};for(const[id,r]of Object.entries(S.baseR||{}))byName[String(r.name).trim().toLowerCase()]=id;
  for(const m of MAN){if(!m||!okId(m.pid)||!(m.price>0)||!(m.ml>0)||!/^\d{4}-\d\d-\d\d$/.test(m.date||''))continue;const name=String(m.store||'').trim();if(!name)continue;
    let rid=byName[name.toLowerCase()];if(!rid){rid='my-'+slug(name);if(!R[rid])R[rid]={name,shipFee:null,freeOver:null,note:'Store you added'}}
    const lid='my-'+m.pid+'-'+rid+'-'+m.ml;const l=L[lid]||(L[lid]={pid:m.pid,rid,ml:m.ml,cur:'AUD',hist:[],mine:true,stock:'unknown',via:'manual'});
    l.hist=l.hist.filter(h=>h.d!==m.date).concat({d:m.date,a:m.price});if(okUrl(m.url))l.url=m.url;if(num(m.ship)!=null)l.ship=m.ship}
  for(const l of Object.values(L))if(l.mine){const h=hist(l),last=h[h.length-1];l.price=l.aud=last.a;l.checked=last.d}
  S.retailers=R;S.listings=L;BYP=null;DL=null}
function saveManual(){ls$('fpt-manual',JSON.stringify(MAN));applyManual()}
let MYN={};try{MYN=JSON.parse(ls$('fpt-notes')||'{}')||{}}catch(_){MYN={}}
const LONG=[['Weak','Under 2 hrs'],['Moderate','2–4 hrs'],['Long','4–8 hrs'],['Very long','8–12 hrs'],['Beast','12+ hrs']],SILL=['Close','Moderate','Strong','Huge'],WHEN=['Spring','Summer','Autumn','Winter','Day','Night'],VERD=[['own','I own it'],['want','Want it'],['tried','Tried it'],['pass','Not for me']];
function myOf(id){const m=MYN[id];return m&&typeof m==='object'?m:{}}
function setMy(id,patch){const m=Object.assign({},myOf(id),patch,{upd:Date.now()});for(const k of Object.keys(m))if(m[k]===''||m[k]==null||(Array.isArray(m[k])&&!m[k].length))delete m[k];if(Object.keys(m).length<=1)delete MYN[id];else MYN[id]=m;ls$('fpt-notes',JSON.stringify(MYN))}
/* Bottles bought: when, what size, where and what was paid. Kept on this phone only. */
const BOUGHT=App.jget('fpt-bought',{});
const boughtOf=id=>Object.hasOwn(BOUGHT,id)&&Array.isArray(BOUGHT[id])?BOUGHT[id].filter(b=>b&&/^\d{4}-\d\d-\d\d$/.test(b.d||'')).sort((a,b)=>a.d<b.d?1:-1):[];
const monthOf=d=>new Date(d+'T12:00:00').toLocaleDateString('en-AU',{month:'long',year:'numeric'});
function boughtHtml(pid){const r=boughtOf(pid);return r.length?`<div class="label">What you bought</div><div class="group">${r.map(b=>`<div class="row"><div class="main"><div class="t">${esc(monthOf(b.d))}</div><div class="s">${[num(b.ml)?b.ml+'ml':'',b.store].filter(Boolean).map(esc).join(', ')}</div></div><div class="end"><div class="p${num(b.p)==null?' none':''}">${num(b.p)==null?'Price not saved':money(b.p)}</div></div></div>`).join('')}</div>`:''}
function starsHtml(n,cls){return`<span class="${cls||'mystars'}" aria-label="${n} out of 5">${'★'.repeat(n)}<span class="off">${'★'.repeat(5-n)}</span></span>`}
function myNotes(pid){const m=myOf(pid);const r=m.r||0;const chip=(grp,v,l,on,sub)=>`<button type="button" class="mchip${on?' on':''}" data-my="${grp}" data-v="${esc(v)}" aria-pressed="${!!on}">${esc(l)}${sub?`<small>${esc(sub)}</small>`:''}</button>`;
  return`<div class="mynotes">
  <div class="mrow"><div class="mh">My rating</div><div class="rate" role="radiogroup" aria-label="My rating">${[1,2,3,4,5].map(i=>`<button type="button" data-my="r" data-v="${i}" role="radio" aria-checked="${r===i}" aria-label="${i} star${i>1?'s':''}" class="${i<=r?'on':''}">★</button>`).join('')}</div></div>
  <div class="mrow"><div class="mh">Status</div><div class="mchips">${VERD.map(([v,l])=>chip('v',v,l,m.v===v)).join('')}</div></div>
  <div class="mrow"><div class="mh">Longevity</div><div class="mchips">${LONG.map(([l,sub],i)=>chip('lon',i+1,l,m.lon===i+1,sub)).join('')}</div></div>
  <div class="mrow"><div class="mh">Projection</div><div class="mchips">${SILL.map((l,i)=>chip('sil',i+1,l,m.sil===i+1)).join('')}</div></div>
  <div class="mrow"><div class="mh">Best for</div><div class="mchips">${WHEN.map(l=>chip('when',l,l,(m.when||[]).includes(l))).join('')}</div></div>
  <div class="mrow"><div class="mh">Notes<span id="mysaved" class="msaved">${m.upd?'Saved':''}</span></div><textarea id="mytxt" rows="3" maxlength="2000" placeholder="What it smells like to you, compliments, how it wears…">${esc(m.txt||'')}</textarea></div>
  </div><p class="mfoot">Saved on this phone only.${m.upd?' Last changed '+esc(fmtD(m.upd))+'.':''}</p>`}
function setLocal(id,patch){LOCAL[id]=Object.assign({},LOCAL[id],patch);ls$('fpt-local',JSON.stringify(LOCAL));applyLocal()}
/* Fragrances Ken adds himself (quick add): kept on this phone and shown like tracked ones, prices added by hand. */
let CUSTOM={};try{CUSTOM=JSON.parse(ls$('fpt-custom')||'{}')||{}}catch(_){CUSTOM={}}
const CCOL=['#8a5a44','#3d5a80','#6d597a','#b56576','#2a9d8f','#e09f3e','#335c67','#9e2a2b'];
function customProducts(){const o={};for(const[id,c]of Object.entries(CUSTOM)){if(!/^u-[a-z0-9-]+$/.test(id)||!c||!c.name)continue;const ml=num(c.ml)||100;o[id]={name:String(c.name).slice(0,80),brand:String(c.brand||'').slice(0,60),conc:String(c.conc||''),sizes:[ml],mainMl:ml,color:okHex(c.color),kind:'frag',cat:'all',custom:true,order:500,fav:false,target:null}}return o}
function addCustom(name,brand,ml){let base='u-'+slug(brand+' '+name),id=base,k=2;while(CUSTOM[id]||S.base[id])id=base+'-'+(k++);CUSTOM[id]={name,brand,ml,color:CCOL[Object.keys(CUSTOM).length%CCOL.length],added:Date.now()};ls$('fpt-custom',JSON.stringify(CUSTOM));S.base=Object.assign({},S.dataP||{},customProducts());applyLocal();return id}
function delCustom(id){delete CUSTOM[id];ls$('fpt-custom',JSON.stringify(CUSTOM));delete MYN[id];ls$('fpt-notes',JSON.stringify(MYN));delete LOCAL[id];ls$('fpt-local',JSON.stringify(LOCAL));S.base=Object.assign({},S.dataP||{},customProducts());applyLocal()}
const owns=id=>myOf(id).v==='own';
function setOwn(id,on){setMy(id,on?{v:'own',oat:myOf(id).oat||Date.now()}:{v:myOf(id).v==='own'?'':myOf(id).v,oat:''})}
function setWatch(id,on){setLocal(id,{fav:!!on})}
/* ---------- pricing ---------- */
const rname=id=>S.retailers[id]?.name||id;
function fx(cur){if(!cur||cur==='AUD')return 1;return num(S.meta.fx&&S.meta.fx[cur])}
function aud(l){if(num(l.aud)!=null)return l.aud;const f=fx(l.cur),p=num(l.price);return p!=null&&f?Math.round(p*f*100)/100:null}
function ship(l,a){const r=S.retailers[l.rid]||{};if(num(l.ship)!=null)return l.ship;if(num(r.freeOver)!=null&&a>=r.freeOver)return 0;return num(r.shipFee)}
function deliv(l,a){if(a==null)return null;const s=ship(l,a);if(s==null)return{v:a,unk:true,k:a+9.95};let v=a+s;if(S.retailers[l.rid]?.gstExtra)v*=1.1;v=Math.round(v*100)/100;return{v,unk:false,k:v}}
const priceOf=(l,a)=>a==null?null:S.mode==='list'?{v:a,unk:false,k:a}:deliv(l,a);
function hist(l){return(Array.isArray(l.hist)?l.hist:[]).filter(x=>x&&typeof x.d==='string'&&num(x.a)!=null).slice().sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0)}
function inRegion(l){const g=S.region;if(!g||g==='all'||l.mine)return true;const r=S.retailers[l.rid]||{},c=r.country;if(g==='DF')return!!r.dutyFree;if(g==='ND')return!r.dutyFree;return g==='AU'?c!=='NZ':c==='NZ'}
const isDF=rid=>!!(S.retailers[rid]&&S.retailers[rid].dutyFree);const dfTag=rid=>isDF(rid)?' <span class="tag df">'+PLANE+'Duty free</span>':'';
const byPid=()=>{if(!BYP){BYP=new Map();for(const[id,l]of Object.entries(S.listings))if(l&&num(l.ml)!=null){const k=BYP.get(l.pid);k?k.push(Object.assign({id},l)):BYP.set(l.pid,[Object.assign({id},l)])}}return BYP};
function listingsOf(pid){return(byPid().get(pid)||[]).filter(inRegion)}
/* A price is old when its store hasn't been read for 21 days while others have (prices are checked twice a week, and a full round takes about two weeks). Old prices only count if there's nothing newer. */
const isOld=l=>!l.mine&&!!l.checked&&tOf(latestDay())-tOf(l.checked)>21*864e5;
const current=ls=>{const f=ls.filter(l=>l.stock!=='out'&&aud(l)!=null&&!isOld(l));return f.length?f:ls};
function sizesOf(p,ls){return[...new Set([...(Array.isArray(p.sizes)?p.sizes.filter(n=>num(n)!=null):[]),...ls.map(l=>l.ml)])].sort((a,b)=>a-b)}
function mainMl(p,ls){if(num(p.mainMl)!=null)return p.mainMl;const c={};ls.forEach(l=>c[l.ml]=(c[l.ml]||0)+1);return Number(Object.keys(c).sort((a,b)=>c[b]-c[a])[0])||100}
function best(ls){let b=null;for(const l of current(ls)){if(l.stock==='out')continue;const p=priceOf(l,aud(l));if(p&&(!b||p.k<b.p.k))b={l,p}}return b}
function bestValue(ls){let b=null;for(const l of current(ls)){if(l.stock==='out')continue;const p=priceOf(l,aud(l));if(!p)continue;const per=p.v/l.ml*100,pk=p.k/l.ml*100;if(!b||pk<b.pk)b={l,p,per,pk}}return b}
const perMl=(k,ml)=>money(k/ml)+'/ml';
function seriesOf(l){return hist(l).map(x=>({t:tOf(x.d),v:priceOf(l,x.a)?.v})).filter(p=>p.v!=null&&!isNaN(p.t))}
function bestSeries(ls){const hs=ls.map(l=>[l,hist(l)]);const ds=[...new Set(hs.flatMap(([,h])=>h.map(x=>x.d)))].sort();
  return ds.map(d=>{let m=null;for(const[l,h]of hs){let x=null;for(const y of h){if(y.d<=d)x=y;else break}if(!x)continue;const p=priceOf(l,x.a);if(p&&(m==null||p.v<m))m=p.v}return m==null?null:{t:tOf(d),v:m}}).filter(Boolean)}
function lowOf(l){const s=seriesOf(l);return s.length?Math.min(...s.map(p=>p.v)):null}
function targetHit(p,ls){const t=p.target;if(!t||num(t.price)==null||num(t.ml)==null)return null;const b=best(ls.filter(l=>l.ml===t.ml));return{t,b,hit:!!(b&&b.p.v<=t.price)}}



const TABS=[['all','All'],['men','Men'],['unisex','Unisex'],['watch','Watching']];
const isDupe=p=>p&&p.kind==='dupe';
/* Best delivered (or listed) price per 100ml for a product, used to compare a dupe with its original. */
function per100(pid){const ls=listingsOf(pid);let m=null;for(const l of current(ls)){if(l.stock==='out')continue;const pr=priceOf(l,aud(l));if(!pr)continue;const v=pr.k/l.ml*100;if(m==null||v<m.v)m={v,p:pr.v,ml:l.ml}}return m}
const famOf=d=>d.family||d.orig;
function dupesOf(pid){return Object.entries(S.products).filter(([,d])=>isDupe(d)&&d.orig===pid)}
function flankersOf(pid){return Object.entries(S.products).filter(([,d])=>isDupe(d)&&!d.orig&&famOf(d)===pid)}
const SORTS={frag:[['default','My order'],['off','Biggest saving'],['price-asc','Price: low to high'],['price-desc','Price: high to low'],['per100','Best value (price per ml)'],['drop','Biggest price drops'],['seen','Recently viewed'],['mine','My rating'],['name','Name A to Z']],
  dupes:[['default','Original A to Z'],['price-asc','Price: low to high'],['price-desc','Price: high to low'],['per100','Best value (price per ml)'],['saving','Biggest saving vs original'],['drop','Biggest price drops'],['seen','Recently viewed'],['mine','My rating'],['name','Dupe name A to Z']]};
function shownPrice(pid){const p=S.products[pid],ls=listingsOf(pid),ml=mainMl(p,ls),b=best(ls.filter(l=>l.ml===ml));return b?b.p.k:null}
function dropPct(pid){let m=0;const now=Date.now();for(const l of listingsOf(pid)){const h=hist(l);if(h.length<2)continue;const a=h[h.length-2].a,b=h[h.length-1].a;if(b<a&&now-tOf(h[h.length-1].d)<30*864e5)m=Math.max(m,(a-b)/a)}return m}
function savingPct(pid){const d=S.products[pid];if(!d.orig)return null;const o=per100(d.orig),x=per100(pid);return o&&x?(o.v-x.v)/o.v:null}
function sortList(r,sec){const k=S.sort[sec]||'default';const by=(f,desc)=>{const v=new Map(r.map(([id])=>[id,f(id)]));r.sort((a,b)=>{const x=v.get(a[0]),y=v.get(b[0]);if(x==null&&y==null)return 0;if(x==null)return 1;if(y==null)return -1;return desc?y-x:x-y})};
  if(k==='off')by(id=>(dealOf(id)||{}).pct,1);else if(k==='price-asc')by(shownPrice);else if(k==='price-desc')by(shownPrice,1);else if(k==='per100')by(id=>(per100(id)||{}).v);
  else if(k==='drop')by(id=>dropPct(id)||null,1);else if(k==='seen')by(id=>SEEN[id]||null,1);else if(k==='saving')by(savingPct,1);else if(k==='mine')by(id=>myOf(id).r||null,1);
  else if(k==='name')r.sort((a,b)=>String(sec==='dupes'?a[1].dupeName:a[1].name).localeCompare(String(sec==='dupes'?b[1].dupeName:b[1].name)));return r}
/* Dupes that no store has a price for are left out of the lists. They still open from Saved and can be added with +. */
const priced=id=>(byPid().get(id)||[]).some(l=>aud(l)!=null);
function dtabs(){const ds=Object.entries(S.products).filter(([id,p])=>isDupe(p)&&priced(id)).map(x=>x[1]);const hs=[...new Set(ds.filter(d=>!d.clone).map(d=>d.house))].sort();return[['all','All'],...(ds.some(d=>d.fav)?[['watch','Watching']]:[]),...hs.map(h=>['h:'+h,h]),...(ds.some(d=>d.clone&&!d.ext)?[['clone','Clone brands']]:[]),...(ds.some(d=>d.ext)?[['ext','More originals']]:[])]}
function rank(id){const i=ORDER.indexOf(id);return i<0?1e4+(S.products[id].order??99):i}
function setOrder(ids){const full=Object.keys(S.products).filter(id=>okId(id)&&!isDupe(S.products[id])).sort((a,b)=>rank(a)-rank(b));const pos=ids.map(id=>full.indexOf(id)).filter(i=>i>=0).sort((a,b)=>a-b);pos.forEach((at,k)=>full[at]=ids[k]);ORDER=full;ls$('fpt-order',JSON.stringify(ORDER))}
function visible(){const all=Object.entries(S.products).filter(([id])=>okId(id)).sort((a,b)=>rank(a[0])-rank(b[0]));
  if(S.sec==='dupes'){if(!dtabs().some(x=>x[0]===S.dtab))S.dtab='all';const r=all.filter(([id,p])=>isDupe(p)&&priced(id)&&listingsOf(id).length&&(S.dtab==='all'||(S.dtab==='watch'?p.fav:S.dtab==='clone'?p.clone&&!p.ext:S.dtab==='ext'?p.ext:'h:'+p.house===S.dtab)));
    r.sort((a,b)=>String(a[1].name).localeCompare(String(b[1].name))||((per100(a[0])||{v:1e9}).v-(per100(b[0])||{v:1e9}).v));return sortList(r,'dupes')}
  const mine=all.filter(([,p])=>!isDupe(p));if(!TABS.some(x=>x[0]===S.tab)||(S.tab==='watch'&&!mine.some(([,p])=>p.fav)))S.tab='all';
  return sortList(mine.filter(([,p])=>S.tab==='all'||(S.tab==='watch'?p.fav:p.cat===S.tab)),'frag')}
function editHtml(ps){return`<div class="group" id="elist">${ps.map(([id,p],i)=>`<div class="row erow" data-id="${esc(id)}">${photo(p,'fragrance','th',160)}<div class="main"><div class="t">${esc(p.name)}</div><div class="s">${esc(p.brand)}</div></div><button class="mv" data-mv="-1" aria-label="Move ${esc(p.name)} up"${i?'':' disabled'}>▲</button><button class="mv" data-mv="1" aria-label="Move ${esc(p.name)} down"${i<ps.length-1?'':' disabled'}>▼</button><span class="handle" title="Drag to move"><svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true"><path d="M1 2h16M1 7h16M1 12h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></span></div>`).join('')}</div>`}
/* Today's best price against the lowest and highest best price since tracking began, for one size. */
function rangeOf(ls,b,usual){if(!b)return null;const s=bestSeries(ls.filter(l=>l.ml===b.l.ml&&(l.stock!=='out'||l.id===b.l.id))),v=s.map(x=>x.v).concat(b.p.v);
  return{now:b.p.v,lo:Math.min(...v),hi:Math.max(...v,usual||0),usual:usual||null,since:s.length?s[0].t:null}}
/* What a tile says about a fragrance: its best price at its usual size, against what it usually costs. */
function card(id,d){const p=S.products[id],dup=isDupe(p),ls=listingsOf(id),ml=d?d.ml:mainMl(p,ls),b0=d?d.b:best(ls.filter(l=>l.ml===ml)),bv=b0?null:bestValue(ls),b=b0||bv,at=b?b.l.ml:ml;d=d||(b?dealOf(id,at):null);
  const off=d&&d.off>=1&&d.pct>=.05,hit=targetHit(p,ls);let flag='';
  if(hit&&hit.hit)flag='Target hit';else if(dup&&p.orig&&b){const o=per100(p.orig),x=b.p.k/at*100;if(o&&x<o.v)flag=Math.round((1-x/o.v)*100)+'% less'}
  if(!flag&&myOf(id).r)flag='★'.repeat(myOf(id).r);
  return{w:'fragrance',id,p,brand:dup&&p.house?p.house+', like '+p.name:p.brand,name:dup&&p.house&&p.dupeName?p.dupeName:p.name,now:b?b.p.v:null,was:off?d.usual:null,extra:b&&b.p.unk?'+ delivery':'',sz:b?at+'ml':'',at:b?rname(b.l.rid):'',range:b?rangeOf(ls,b,d&&d.usual):null,pct:off?pctOff(d):0,flag,size:d?at:null}}
function gridHtml(){const ps=visible();if(S.edit&&S.sec==='frag')return editHtml(ps);return ps.length?App.board(ps.map(([id])=>card(id))):App.empty('Nothing here','Try another filter, or show all stores in Settings.')}
function saleOf(rid){const it=(S.meta.sales&&S.meta.sales.items)||[];return it.find(x=>x&&x.rid===rid)}
function saleItems(){const sl=S.meta.sales;return sl&&Array.isArray(sl.items)?sl.items.filter(x=>x&&x.title&&x.rid):[]}
function yoursAt(rid){const ps=new Set(),ds=new Set();for(const l of Object.values(S.listings)){if(!l||l.rid!==rid||!S.products[l.pid])continue;(isDupe(S.products[l.pid])?ds:ps).add(l.pid)}const b=[];if(ps.size)b.push(ps.size+' fragrance'+(ps.size>1?'s':''));if(ds.size)b.push(ds.size+' dupe'+(ds.size>1?'s':''));return b.length?'Stocks '+b.join(' and ')+' you track':''}
function pctOf(x){const n=(String(x.title||'').match(/\d+(?=\s*%)/g)||[]).map(Number);return n.length?Math.max(...n):0}
/* Current offers at the fragrance stores, for the Sales section. */
function offers(){const t=today();return saleItems().filter(x=>inRegion({rid:x.rid})&&!(x.ends&&x.ends<t)).map(x=>({store:rname(x.rid),title:x.title,detail:x.detail||'',code:x.code||'',ends:x.ends||'',url:okUrl(x.url),pct:pctOf(x),yours:yoursAt(x.rid)})).sort((a,b)=>b.pct-a.pct)}
/* ---------- best deals ---------- */
const DKINDS=[['all','All'],['frag','Fragrances'],['dupes','Dupes'],['watch','Watching']];
const DSORTS=[['recent','Newest first'],['pct','Biggest saving'],['amt','Most money off'],['low','New lows first'],['price','Price: low to high']];
const median=a=>{const s=a.slice().sort((x,y)=>x-y),n=s.length;return n?(n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2):null};
/* A deal is a bottle's best price today against its usual price: the middle of what each store charged for that size over the last 60 days (each store counts once). */
function dealList(){return allDeals().list}
const dealOf=(id,ml)=>{const o=allDeals().by.get(ml?id+'|'+ml:id);return o||null};
function allDeals(){const key=S.mode+S.region+JSON.stringify(P.cur);if(DL&&DL.key===key&&DL.at===S.products)return DL;const now=Date.now(),g={},byP={},by=new Map();
  for(const[id,l]of Object.entries(S.listings)){if(!l||!okId(l.pid)||!S.products[l.pid]||num(l.ml)==null||!inRegion(l))continue;const k=l.pid+'|'+l.ml;(g[k]||(g[k]=[])).push(Object.assign({id},l))}
  for(const ls of Object.values(g)){const pid=ls[0].pid,p=S.products[pid],ml=ls[0].ml,b=best(ls.filter(l=>l.mine||(l.checked&&now-tOf(l.checked)<=14*864e5)));if(!b)continue;
    const meds=[];let pts=0,first=Infinity;
    for(const l of ls){const h=hist(l);if(h.length)first=Math.min(first,tOf(h[0].d));const r=h.filter(x=>now-tOf(x.d)<=60*864e5).map(x=>priceOf(l,x.a)).filter(Boolean).map(x=>x.k);pts+=r.length;if(r.length)meds.push(median(r))}
    if(pts<3||!meds.length)continue;
    const usual=median(meds),cur=b.p.k,off=usual-cur,pct=off/usual,bh=hist(b.l),lastD=bh.length?bh[bh.length-1].d:null;
    let prev=null;for(const l of ls)for(const x of hist(l)){if(lastD&&x.d>=lastD)continue;const q=priceOf(l,x.a);if(q&&(prev==null||q.k<prev))prev=q.k}
    const low=prev!=null&&cur<prev-.5&&now-first>=14*864e5;
    let drop=null;if(bh.length>1){const a=priceOf(b.l,bh[bh.length-2].a),c=priceOf(b.l,bh[bh.length-1].a);if(a&&c&&c.k<a.k-.5&&now-tOf(lastD)<=7*864e5)drop=a.k-c.k}
    const t=p.target,hit=!!(t&&num(t.price)!=null&&t.ml===ml&&b.p.v<=t.price);
    let si=bh.length-1;while(si>0&&Math.abs(bh[si-1].a-bh[si].a)<.01)si--;const since=bh.length?bh[si].d:null;
    const d={pid,p,ml,b,usual:usual-(b.p.k-b.p.v),off:Math.max(0,off),pct:Math.max(0,pct),low,drop,hit,since,sale:!!saleOf(b.l.rid)};
    by.set(pid+'|'+ml,d);if(ml===mainMl(p,[]))by.set(pid,d);if(!(pct>=.05||low||hit))continue;const o=byP[pid];if(!o||d.pct>o.pct)byP[pid]=d}
  return DL={key,at:S.products,by,list:Object.values(byP)}}
function dealsShown(all){const k=S.dkind,s=S.dsort;const r=all.filter(d=>k==='all'||(k==='watch'?d.p.fav:k==='dupes'?isDupe(d.p):!isDupe(d.p)));
  r.sort((a,b)=>s==='recent'?(ageBand(a)-ageBand(b))||((a.ml<30)-(b.ml<30))||(b.pct-a.pct)||(b.off-a.off):s==='amt'?b.off-a.off:s==='low'?(b.low-a.low)||(b.hit-a.hit)||(b.pct-a.pct):s==='price'?a.b.p.k-b.b.p.k:(b.pct-a.pct)||(b.off-a.off));return r}
/* How fresh a deal is: 0 = new at the latest check, 1 = this week, 2 = this month, 3 = older. */
function latestDay(){if(S._ld&&S._ld.at===S.listings)return S._ld.d;let m='';for(const l of Object.values(S.listings))if(l&&typeof l.checked==='string'&&l.checked>m&&l.checked<=today())m=l.checked;S._ld={at:S.listings,d:m||today()};return S._ld.d}
function ageBand(d){if(!d.since)return 3;const a=(tOf(latestDay())-tOf(d.since))/864e5;return a<=1?0:a<=7?1:a<=31?2:3}
const BANDS=['New at the last check','This week','This month','Earlier'];
const pctOff=d=>Math.round(d.pct*100);
function dealsPage(){const all=dealList(),hasFav=all.some(d=>d.p.fav);if(!DKINDS.some(c=>c[0]===S.dkind)||(S.dkind==='watch'&&!hasFav))S.dkind='all';if(!DSORTS.some(c=>c[0]===S.dsort))S.dsort='recent';
  const r=dealsShown(all),top=App.chips('dk',DKINDS.filter(([k])=>k!=='watch'||hasFav),S.dkind)+App.sorter('dsort',DSORTS,S.dsort,r.length+(r.length===1?' deal':' deals'));
  if(!r.length)return top+App.empty('No deals right now',all.length?'Nothing here matches. Try All.':'Nothing is below its usual price at the moment.');
  let list='';if(S.dsort==='recent'){for(let g=0;g<4;g++){const a=r.filter(d=>ageBand(d)===g);if(a.length)list+=`<div class="sech"${list?'':' style="margin-top:6px"'}><h2>${BANDS[g]}</h2></div>`+App.grid(a.map(d=>card(d.pid,d)))}}else list=App.grid(r.map(d=>card(d.pid,d)));
  return top+list}
const plus=(n=20)=>`<svg width="${n}" height="${n}" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3.5v13M3.5 10h13" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`;const PLUS=plus();
const chk=(n=11)=>`<svg width="${n}" height="${n}" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 7.5l2.6 2.6L11 4.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
function actPills(pid,p){const o=owns(pid);return`<div class="acts2"><button type="button" class="apill${p.fav?' on':''}" data-watch="fragrance:${esc(pid)}" aria-pressed="${!!p.fav}">${p.fav?'Watching':'Watch price'}</button><button type="button" class="apill${o?' on':''}" data-own="${esc(pid)}" aria-pressed="${o}">${o?chk(15)+' I own this':'I own this'}</button></div>`}
/* ---------- my collection ---------- */
const MSORTS=[['added','Recently added'],['rating','My rating'],['value','Worth the most'],['name','Name A to Z']];
function worth(id){const p=S.products[id],ls=listingsOf(id),ml=num(myOf(id).oml)||num((boughtOf(id)[0]||{}).ml)||mainMl(p,ls),b=best(ls.filter(l=>l.ml===ml));return b?b.p.v:null}
function collection(mt){const ms=MSORTS.some(x=>x[0]===S.msort)?S.msort:'added';const of=v=>Object.entries(S.products).filter(([id])=>okId(id)&&myOf(id).v===v),r=of(mt);
  const key={added:([id])=>-(myOf(id).oat||myOf(id).upd||0),rating:([id])=>-(myOf(id).r||0),value:([id])=>-(worth(id)||0)};
  r.sort(ms==='name'?(a,b)=>String(a[1].name).localeCompare(String(b[1].name)):(a,b)=>key[ms](a)-key[ms](b)||String(a[1].name).localeCompare(String(b[1].name)));
  const val=mt==='own'?r.reduce((t,[id])=>t+(worth(id)||0),0):0;
  const sum=mt==='own'&&r.length?`<div class="csum"><div><b>${r.length}</b><span>bottle${r.length>1?'s':''}</span></div>${val?`<div><b>${money(val)}</b><span>to buy again today</span></div>`:''}</div>`:'';
  const none={own:['No bottles yet','Add the fragrances you already own to see what they cost today.'],want:['Your wishlist is empty','Mark a fragrance “Want it” in its notes, or add one here.'],tried:['Nothing tried yet','Mark a fragrance “Tried it” in its notes to keep track.']}[mt];
  return r.length?sum+(r.length>1?App.sorter('msort',MSORTS,ms,r.length+' saved'):'')+App.grid(r.map(([id])=>card(id)))+`<a class="addphoto" href="#add">Add more</a>`:App.empty(none[0],none[1],'<br><a class="btn" href="#add">Quick add</a>')}
/* ---------- quick add ---------- */
function qMatches(q){const f=fold(q).trim();const all=Object.entries(S.products).filter(([id])=>okId(id));
  if(!f){const seen=all.filter(([id])=>SEEN[id]).sort((a,b)=>SEEN[b[0]]-SEEN[a[0]]).slice(0,8);return seen.length?seen:all.filter(([,p])=>!isDupe(p)).sort((a,b)=>rank(a[0])-rank(b[0])).slice(0,8)}
  const ws=f.split(/\s+/);const sc=[];for(const[id,p]of all){const hay=fold([p.name,p.brand,p.dupeName,p.house].join(' '));if(!ws.every(w=>hay.includes(w)))continue;const nm=fold(isDupe(p)?p.dupeName||p.name:p.name);sc.push([id,p,(nm.startsWith(f)?0:nm.includes(f)?1:2)+(isDupe(p)?(p.ext?1.5:.5):0)])}
  return sc.sort((a,b)=>a[2]-b[2]||String(a[1].name).localeCompare(String(b[1].name))).slice(0,40).map(x=>[x[0],x[1]])}
function qRow([id,p]){const o=owns(id),w=!!p.fav;const sub=isDupe(p)?(p.ext?esc(p.brand)+' · original':esc(p.dupeName||'')+' · '+esc(p.house)+' dupe'):esc(p.brand)+(p.custom?' · added by you':'');
  return`<div class="row qrow">${photo(p,'fragrance','th',160)}<a class="main" href="#${esc(id)}"><div class="t">${esc(isDupe(p)&&!p.ext?p.dupeName||p.name:p.name)}</div><div class="s">${isDupe(p)&&!p.ext?'Dupe of '+esc(p.name)+' · '+esc(p.house):sub}</div></a>
  <button type="button" class="qb${o?' on own':''}" data-qown="${esc(id)}" aria-pressed="${o}" aria-label="${o?'Remove from':'Add to'} your collection">${o?chk(16):'+'}<span>Own</span></button><button type="button" class="qb${w?' on fav':''}" data-qwatch="${esc(id)}" aria-pressed="${w}" aria-label="${w?'Stop watching':'Watch'} the price"><b>${w?'★':'☆'}</b><span>Watch</span></button></div>`}
function qresHtml(){const q=S.qq||'';const r=qMatches(q);const t=q.trim();
  return`${t?'':`<div class="label">${Object.keys(SEEN).length?'Recently viewed':'Your fragrances'}</div>`}${r.length?`<div class="group">${r.map(qRow).join('')}</div>`:`<div class="group"><div class="empty">Nothing on your list matches “${esc(t)}”.</div></div>`}
  ${t?`<div class="label">Not on the list?</div><form class="group plain qnew" id="qnew"><div class="row"><div class="main"><div class="t">Add “${esc(t)}”</div><div class="s">As a new fragrance on this phone</div></div></div>
  <div class="row"><label class="sf" style="flex:1;margin:0"><span>Name</span><input name="qname" value="${esc(t)}" maxlength="80" autocomplete="off"></label></div>
  <div class="row"><div class="sf2" style="flex:1"><label class="sf" style="margin:0"><span>Brand</span><input name="brand" placeholder="e.g. Tom Ford" maxlength="60" autocomplete="off"></label><label class="sf" style="margin:0"><span>Size (ml)</span><input name="ml" inputmode="numeric" placeholder="100"></label></div></div>
  <div class="row"><div class="seg wide" role="group" aria-label="Add to">${[['own','My collection'],['watch','Watchlist'],['want','Wishlist']].map(([k,l])=>`<button type="button" data-qto="${k}" aria-pressed="${(S.qto||'own')===k}">${l}</button>`).join('')}</div></div>
  <div class="row"><button class="btn" type="submit">Add fragrance</button></div></form>`:''}`}
function addPage(){return`<div class="wrap"><div class="nav"><span></span><b class="ntitle">Quick add</b><a href="#" id="qdone">Done</a></div>
  
  <div class="search"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M11 11l3.5 3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><input class="find" id="qfind" type="search" placeholder="Name or brand" aria-label="Find a fragrance" value="${esc(S.qq||'')}" autocomplete="off" enterkeyhint="search"></div>
  <button type="button" class="addphoto" data-scan="" style="margin:0 0 8px">${IC.camera}Add a price from a photo</button>
  <div id="qres">${qresHtml()}</div></div>`}
function home(){const secs=[['deals','Deals'],['frag','All fragrances'],['dupes','Dupes']];let body;
  if(!Object.keys(S.products).length)body=App.waiting('data.json');
  else if(S.sec==='deals')body=dealsPage();
  else{const D=S.sec==='dupes',n=visible().length;body=App.chips('tab',D?dtabs():TABS.filter(([k])=>k!=='watch'||Object.values(S.products).some(p=>p.fav&&!isDupe(p))),D?S.dtab:S.tab)+(S.edit&&!D?`<div class="sortbar"><span>Drag the lines or use the arrows</span><span><button class="txt" id="oreset">Reset</button> <button class="txt" id="odone">Done</button></span></div>`:App.sorter('sort',SORTS[S.sec],S.sort[S.sec]||'default',n+(D?' dupes':' fragrances'),!D&&(S.sort.frag||'default')==='default'?'<button class="txt" id="oedit">Edit order</button>':''))+`<div id="grid">${gridHtml()}</div>`}
  return App.wrap(App.head('Fragrance',status(),true)+App.seg('sec',secs,S.sec)+(S.loaded?App.chips('reg',App.REGS,S.region||'all','Stores'):'')+body)}
function status(){const d=S.meta.lastRun?new Date(S.meta.lastRun):null;return App.off()||(d&&!isNaN(d)?'Prices checked '+esc(fmtD(d.getTime())):'')}
function about(){const used=new Set(Object.values(S.listings).map(l=>l&&l.rid));const rs=Object.entries(S.retailers).filter(([id])=>used.has(id)).map(([,r])=>r).sort((a,b)=>String(a.name).localeCompare(String(b.name))),names=f=>rs.filter(f).map(r=>esc(r.name)).join(', '),by=Object.entries(S.retailers).filter(([id,r])=>r.hand&&!used.has(id)).map(([,r])=>esc(r.name)).sort().join(', ');
  return`<p class="note" style="margin-top:0"><b>Fragrance.</b> A deal is today's best price for a bottle against its usual price: the middle of what each store charged for that size over the last 60 days. Delivered prices add standard delivery for one bottle, plus 10% GST where an overseas store charges it. “+ delivery” means the store only shows the cost at checkout.</p><p class="note"><b>New Zealand stores:</b> ${names(r=>r.country==='NZ')}.</p><p class="note"><b>Australian and other stores:</b> ${names(r=>r.country!=='NZ')}.</p>${by?`<p class="note"><b>Not read automatically</b>, because their sites block it: ${by}. Add their prices yourself on a fragrance's page.</p>`:''}`}
function detail(pid){const p=S.products[pid];if(!p)return`<div class="wrap">${App.navBar()}${S.loaded?App.empty('Not found','This fragrance isn\'t tracked.'):App.waiting('data.json')}</div>`;
  const ls=listingsOf(pid),sizes=sizesOf(p,ls);if(S.sizeFor!==pid||!sizes.includes(S.size)){S.size=mainMl(p,ls);S.sizeFor=pid;if(!sizes.includes(S.size))S.size=sizes[0]}
  const sel=ls.filter(l=>l.ml===S.size),b=best(sel),bv=bestValue(ls),tg=p.target||{};
  const rows=sel.map(l=>({l,a:aud(l)})).map(x=>Object.assign(x,{p:priceOf(x.l,x.a),d:deliv(x.l,x.a)})).sort((x,y)=>(isOld(x.l)-isOld(y.l))||((x.l.stock==='out')-(y.l.stock==='out'))||(x.p?x.p.k:1e9)-(y.p?y.p.k:1e9)),day=App.usualDay(sel);
  const series=rows.filter(x=>x.l.price!=null||hist(x.l).length).map(x=>({name:rname(x.l.rid)+(x.l.mine?' (yours)':''),pts:seriesOf(x.l)})).filter(x=>x.pts.length);
  const buy=b&&okUrl(b.l.url),deal=b&&dealOf(pid,S.size),cut=deal&&deal.off>=1&&deal.pct>=.05;
  const perSize=sizes.map(ml=>({ml,b:best(ls.filter(l=>l.ml===ml))}));
  const opts=sizes.map(ml=>`<option value="${ml}"${(num(tg.ml)!=null?tg.ml:S.size)===ml?' selected':''}>${ml}ml</option>`).join('');
  const offers=rows.map((x,i)=>{const u=okUrl(x.l.url),lo=lowOf(x.l);const isBest=b&&x.l.id===b.l.id;
    /* Only what sets a store apart. Prices checked at the latest check don't say so on every row. */
    const bits=[];if(S.mode==='del'&&x.a!=null&&x.p&&Math.abs(x.a-x.p.v)>.004)bits.push(money(x.a)+' plus delivery');if(S.mode==='list'&&x.d&&!x.d.unk&&x.d.v>x.a+.004)bits.push(money(x.d.v)+' delivered');if(lo!=null&&x.p&&lo<x.p.v-.004)bits.push('Lowest '+money(lo));if(x.l.checked&&x.l.checked!==day)bits.push('Checked '+fmtD(x.l.checked));
    const st=isOld(x.l)?'Old price':x.l.mine?'Added by you':x.l.price==null?'Not checked yet':x.l.stock==='out'?'Out of stock':isDF(x.l.rid)?'Collect when you fly out':'';
    const inner=`<div class="main"><div class="t">${esc(rname(x.l.rid))}${x.l.mine?' <span class="tag info">Yours</span>':''}${saleOf(x.l.rid)?' <span class="tag sale">Sale</span>':''}${dfTag(x.l.rid)}</div>${st||bits.length?`<div class="s">${[st,...bits].filter(Boolean).map(esc).join('. ')}</div>`:''}</div><div class="end"><div class="p">${x.p?money(x.p.v):'—'}</div>${isBest?'<div class="best">Best price</div>':x.p&&b&&x.p.v>b.p.v?`<div class="s">${money(x.p.v-b.p.v)} more</div>`:''}${x.p&&x.p.unk?'<div class="s">+ delivery</div>':''}</div>${u?CHEV:''}`;
    return u?`<a class="row" href="${esc(u)}" target="_blank" rel="noopener">${inner}</a>`:`<div class="row">${inner}</div>`}).join('');
  const ALERT=`<form class="target group" id="tform"><div class="row"><div class="main"><div class="t">Size</div></div><select name="ml" aria-label="Size">${opts}</select></div><div class="row"><div class="main"><div class="t">At or under</div><div class="s">Delivered price</div></div><input name="price" type="number" inputmode="decimal" min="1" step="0.01" placeholder="0.00" aria-label="Target price" value="${num(tg.price)!=null?fromAud(tg.price):''}"></div><div class="row"><button class="btn" type="submit">Save target</button>${num(tg.price)!=null?'<button class="btn link" type="button" id="tclear">Clear</button>':''}</div></form><p class="tmsg" id="tmsg">${esc(S.tmsg)}</p>`;
  const SIZES=`<div class="group">${perSize.map(x=>`<div class="row"><div class="main"><div class="t">${esc(x.ml)}ml</div><div class="s">${x.b?esc(rname(x.b.l.rid))+' · '+money(x.b.p.v/x.ml)+'/ml':'Not found yet'}</div></div><div class="end"><div class="p${x.b?'':' none'}">${x.b?money(x.b.p.v)+(x.b.p.unk?' +':''):'—'}</div></div></div>`).join('')}</div>`;
  const link=(u,t,x)=>`<a class="row" href="${esc(u)}" target="_blank" rel="noopener"><div class="main"><div class="t">${t}</div><div class="s">${x}</div></div>${CHEV}</a>`;
  const LINKS=`<div class="group">${link('https://www.fragrantica.com/search/?query='+encodeURIComponent((isDupe(p)&&p.house?p.house+' '+(p.dupeName||p.name):(p.brand||'')+' '+p.name).trim()),'Fragrantica','Notes, ratings and how long it lasts')}${link('https://www.google.com.au/search?tbm=shop&gl=au&hl=en-AU&q='+encodeURIComponent(((isDupe(p)&&p.house?p.house+' '+(p.dupeName||p.name):(p.brand||'')+' '+p.name)+' '+(p.conc||'')).trim()),'Google Shopping','Screenshot a price there, then add it from the photo')}</div>`;
  return`<div class="wrap item">${App.navBar(App.star(card(pid)))}
  <button type="button" class="ph pic${okUrl(p.img)&&/^#/.test(p.imgBg||'')?' tint':''}" style="--c:${okHex(p.color)}${/^#[0-9a-f]{6}$/i.test(p.imgBg||'')?';background:'+p.imgBg:''}" data-zoom aria-label="View photo">${photo(p,'fragrance','',900,false).replace(/^<span[^>]*>|<\/span>$/g,'')}</button>
  <div class="dh"><div class="brand">${isDupe(p)?esc(p.dupeName)+' by '+esc(p.house):esc(p.brand)}${p.conc?', '+esc(p.conc):''}</div><h1>${esc(p.name)}</h1>
  ${actPills(pid,p)}</div>
  <div class="sizes" role="group" aria-label="Bottle size">${sizes.map(ml=>`<button data-size="${ml}" aria-pressed="${ml===S.size}">${ml}ml</button>`).join('')}</div>
  ${App.gaugeBig(rangeOf(ls,b,(dealOf(pid,S.size)||{}).usual))}
  ${bv&&bv.l.ml!==S.size?`<button class="card tip" data-size="${esc(bv.l.ml)}"><span><b>The ${esc(bv.l.ml)}ml is better value</b><span>${perMl(bv.p.k,bv.l.ml)} at ${esc(rname(bv.l.rid))}${b?`, against ${perMl(b.p.k,S.size)} for this one`:''}</span></span>${CHEV}</button>`:''}
  ${App.chart(series,S.size+'ml price history')}
  <div class="sech"><h2>Stores</h2>${App.modePick()}</div>${sel.length?`<div class="group">${offers}</div><p class="fine">Checked ${esc(fmtD(day||latestDay()))} unless a store says otherwise.</p>`:App.empty('No stores yet','No store found for '+S.size+'ml. You can add a price below.')}
  ${p.ext?`<div class="label">Inspired by</div><div class="group"><div class="row">${photo(p,'fragrance','th',160)}<div class="main"><div class="t">${esc(p.name)}</div><div class="s">${esc(p.brand)} · not on your list, so no % cheaper is shown</div></div></div></div>`:isDupe(p)&&!p.orig?(()=>{const o=S.products[famOf(p)];return o?`<div class="label">A flanker of</div><div class="group"><a class="row" href="#${esc(famOf(p))}">${photo(o,'fragrance','th',160)}<div class="main"><div class="t">${esc(o.name)}</div><div class="s">${esc(o.brand)} · a different version, so no % cheaper is shown</div></div>${CHEV}</a></div>`:''})():isDupe(p)?(()=>{const o=S.products[p.orig],op=per100(p.orig),dp=b?b.p.k/S.size*100:null;return o?`<div class="label">Inspired by</div><div class="group"><a class="row" href="#${esc(p.orig)}">${photo(o,'fragrance','th',160)}<div class="main"><div class="t">${esc(o.name)}</div><div class="s">${esc(o.brand)}${op?' · '+money(op.v/100)+'/ml':''}</div></div><div class="end">${op?`<div class="p">${money(op.p)}</div><div class="s">${esc(op.ml)}ml</div>`:'<div class="p none">No price yet</div>'}${op&&dp!=null&&dp<op.v?`<span class="tag hit">Dupe ${Math.round((1-dp/op.v)*100)}% cheaper</span>`:''}</div>${CHEV}</a></div>`:''})():(()=>{const ds=dupesOf(pid).map(([id,d])=>({id,d,b:per100(id)})).sort((x,y)=>(x.b?x.b.v:1e9)-(y.b?y.b.v:1e9));return ds.length?`<div class="label">Dupes</div><div class="group">${ds.map(x=>`<a class="row" href="#${esc(x.id)}"><div class="main"><div class="t">${esc(x.d.dupeName)}</div><div class="s">${esc(x.d.house)}${x.b?' · '+esc(x.b.ml)+'ml · '+money(x.b.v/100)+'/ml':''}</div></div><div class="end"><div class="p${x.b?'':' none'}">${x.b?money(x.b.p):'—'}</div></div>${CHEV}</a>`).join('')}</div>`:''})()}
  ${!isDupe(p)?(()=>{const fs=flankersOf(pid).map(([id,d])=>({id,d,b:per100(id)})).sort((x,y)=>String(x.d.name).localeCompare(String(y.d.name))||(x.b?x.b.v:1e9)-(y.b?y.b.v:1e9));return fs.length?`<div class="label">Dupes of flankers</div><div class="group">${fs.map(x=>`<a class="row" href="#${esc(x.id)}"><div class="main"><div class="t">${esc(x.d.name)}</div><div class="s">${esc(x.d.dupeName)} · ${esc(x.d.house)}${x.b?' · '+esc(x.b.ml)+'ml':''}</div></div><div class="end"><div class="p${x.b?'':' none'}">${x.b?money(x.b.p):'—'}</div></div>${CHEV}</a>`).join('')}</div>`:''})():''}
  ${p.clone&&p.note?`<p class="note">Community note: “${esc(p.note)}”</p>`:''}
  ${boughtHtml(pid)}
  <div class="accs">
  ${acc('notes','My notes',myNotes(pid))}
  ${acc('alert','Price alert',ALERT)}
  ${acc('sizes','Best price by size',SIZES)}
  ${acc('add','Add a price yourself',`<form class="target group" id="mform">
  <div class="row"><div class="main"><div class="t">Store</div></div><input name="store" list="storelist" placeholder="e.g. Priceline" autocomplete="off" style="width:58%;text-align:left" aria-label="Store"></div>
  <div class="row"><div class="main"><div class="t">Size (ml)</div></div><input name="ml" type="number" inputmode="numeric" min="1" step="1" list="sizelist" value="${esc(S.size)}" aria-label="Size in ml"></div>
  <div class="row"><div class="main"><div class="t">Price</div><div class="s">Shown on the store's site</div></div><input name="price" type="number" inputmode="decimal" min="0.01" step="0.01" placeholder="0.00" aria-label="Price"></div>
  <div class="row"><div class="main"><div class="t">Delivery</div><div class="s">Optional</div></div><input name="ship" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0.00" aria-label="Delivery cost"></div>
  <div class="row"><div class="main"><div class="t">Date</div><div class="s">Use an older date to add past prices</div></div><input name="date" type="date" max="${today()}" value="${today()}" aria-label="Date" style="width:150px"></div>
  <div class="row"><div class="main"><div class="t">Link</div><div class="s">Optional</div></div><input name="url" type="url" inputmode="url" placeholder="https://" autocomplete="off" style="width:58%;text-align:left" aria-label="Link to the product"></div>
  <div class="row"><button class="btn" type="submit">Save price</button></div></form><button class="addphoto" data-scan="${esc(pid)}"><svg width="20" height="20" viewBox="0 0 30 30" aria-hidden="true"><path d="M4 10.5A2.5 2.5 0 0 1 6.5 8h3l2-3h7l2 3h3A2.5 2.5 0 0 1 26 10.5v11A2.5 2.5 0 0 1 23.5 24h-17A2.5 2.5 0 0 1 4 21.5z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><circle cx="15" cy="15.5" r="4.5" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>Add from a screenshot or photo</button>
  <datalist id="storelist">${[...new Set(Object.values(S.retailers).map(r=>String(r.name)))].sort().map(n=>`<option value="${esc(n)}">`).join('')}</datalist><datalist id="sizelist">${sizes.map(m=>`<option value="${m}">`).join('')}</datalist>
  <p class="tmsg" id="mmsg">${esc(S.mmsg||'')}</p>
  ${(()=>{const mine=MAN.filter(m=>m&&m.pid===pid).sort((a,b)=>a.date<b.date?1:-1);return mine.length?`<div class="label">Prices you added</div><div class="group">${mine.map(m=>`<div class="row"><div class="main"><div class="t">${esc(m.store)} · ${esc(m.ml)}ml</div><div class="s">${esc(fmtD(m.date))} ${esc(String(m.date).slice(0,4))}${num(m.ship)!=null?' · delivery '+money(m.ship):''}</div></div><div class="end"><div class="p">${money(m.price)}</div></div><button class="btn link" data-del="${esc(m.id)}" aria-label="Delete this price">Delete</button></div>`).join('')}</div>`:''})()}
`)}
  ${acc('look','Reviews and other prices',LINKS)}
  ${p.custom?`<button class="addphoto danger" id="cdel" type="button">Remove this fragrance</button><p class="gshint">You added it yourself, so it's saved on this phone only.</p>`:''}
  </div>${b?App.buyBar(money(b.p.v)+(cut?` <s>${money(deal.usual)}</s>`:''),`${esc(rname(b.l.rid))}<br>${esc(S.size)}ml${b.p.unk?', plus delivery':S.mode==='del'?', delivered':', before delivery'}`,buy,'Shop',rname(b.l.rid)):''}</div>`}
/* ---------- add from photo ---------- */
const SCAN={items:[],worker:null,loading:null,pick:null};
const STORE_ALIASES=[['Chemist Warehouse',['chemist warehouse','chemistwarehouse']],['Priceline',['priceline']],['Myer',['myer']],['David Jones',['david jones','davidjones']],['Mecca',['mecca']],['Sephora',['sephora']],['Adore Beauty',['adore beauty','adorebeauty']],['TerryWhite Chemmart',['terrywhite','terry white','chemmart']],['Kmart',['kmart']],['Big W',['big w','bigw']],['Target',['target.com.au']],['Amazon Australia',['amazon']],['Harvey Norman',['harvey norman','harveynorman']],['Perfume Clearance Centre',['perfume clearance','perfumeclearancecentre']],['Healthylife',['healthylife']],['Strawberrynet',['strawberrynet']],['FragranceNet',['fragrancenet']],['Duty Free',['duty free','dutyfree','heinemann']],['Costco',['costco']],['Woolworths',['woolworths','everyday market']],['Coles',['coles']],['eBay Australia',['ebay']],['Facebook Marketplace',['facebook','marketplace']],['Gumtree',['gumtree']],['Kogan',['kogan']],['ALDI',['aldi']]];
const toks=t=>fold(t).replace(/[^a-z0-9]+/g,' ').trim().split(' ').filter(w=>w.length>1&&!['de','la','le','the','eau','pour','homme','and','for','by','men','man'].includes(w)||/^\d+$/.test(w));
function guessStores(text){const f=fold(text),out=[];for(const r of Object.values(S.retailers)){if(r&&r.name&&f.includes(fold(r.name))&&!out.includes(r.name))out.push(r.name)}for(const[n,al]of STORE_ALIASES)if(al.some(a=>f.includes(a))&&!out.some(o=>fold(o).includes(fold(n))||fold(n).includes(fold(o))))out.push(n);return out.slice(0,4)}
function guessPrices(text){const out=[];const lines=text.split(/\n/);for(const ln of lines){const bad=/\b(was|rrp|save|saving|off|afterpay|zip|klarna|humm|payments?|interest|instal|per\s*100|\/\s*ml|shipping|delivery|over|spend|orders?|gift card|points)\b/i.test(ln);for(const m of ln.matchAll(/\$\s?(\d{1,4}(?:,\d{3})*(?:\.\d{2})?)(?!\d)/g)){const v=Number(m[1].replace(/,/g,''));if(v>=5&&v<5000&&!out.some(o=>o.v===v))out.push({v,bad})}}
  return out.sort((a,b)=>a.bad-b.bad).map(o=>o.v).slice(0,5)}
function guessSizes(text){const c={};for(const m of fold(text).matchAll(/(\d{1,3}(?:\.\d)?)\s?m[l1i]\b/g)){const v=Math.round(Number(m[1]));if(v>=5&&v<=500)c[v]=(c[v]||0)+1}return Object.entries(c).sort((a,b)=>b[1]-a[1]).map(x=>Number(x[0])).slice(0,4)}
function guessProducts(text){const T=new Set(toks(text)),f=fold(text);const sc=[];for(const[id,p]of Object.entries(S.products)){if(!okId(id))continue;const name=isDupe(p)&&p.house?(p.dupeName||p.name):p.name,who=isDupe(p)&&p.house?p.house:p.brand;const nt=toks(name);if(!nt.length)continue;const hit=nt.filter(w=>T.has(w)).length/nt.length;if(hit<.5)continue;let v=hit*2+(f.includes(fold(name))?1.5:0);const bt=toks(who);if(bt.length&&bt.every(w=>T.has(w)))v+=1.5;const c=fold(p.conc||'');if(c&&((c.includes('toilette')&&/\bedt\b|toilette/.test(f))||(c.includes('parfum')&&!c.includes('eau')&&/\bparfum\b/.test(f)&&!/eau de parfum/.test(f))||(c.includes('eau de parfum')&&/\bedp\b|eau de parfum/.test(f))||(c.includes('elixir')&&/elixir/.test(f))))v+=.6;if(isDupe(p))v-=.3;sc.push([id,v])}return sc.sort((a,b)=>b[1]-a[1]).slice(0,4).map(x=>x[0])}
function loadOcr(){if(SCAN.loading)return SCAN.loading;SCAN.loading=new Promise((ok,no)=>{const sc=document.createElement('script');sc.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';sc.onload=()=>ok();sc.onerror=()=>{SCAN.loading=null;no(new Error('load'))};document.head.appendChild(sc)}).then(()=>Tesseract.createWorker('eng',1,{logger:m=>{const it=SCAN.items.find(x=>x.status==='reading');if(it&&m.status==='recognizing text'){it.prog=m.progress;const b=document.querySelector(`[data-prog="${it.id}"]`);if(b)b.style.width=Math.round(m.progress*100)+'%'}}})).then(w=>SCAN.worker=w);return SCAN.loading}
function shrink(file){return new Promise(res=>{const img=new Image();img.onload=()=>{const k=Math.min(1,2200/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);res(c)};img.onerror=()=>res(null);img.src=URL.createObjectURL(file)})}
function linesOf(data){const out=[];const push=ws=>{const t=ws.map(w=>w.text).join(' ').trim();if(t)out.push({t,x0:Math.min(...ws.map(w=>w.bbox.x0)),y0:Math.min(...ws.map(w=>w.bbox.y0)),x1:Math.max(...ws.map(w=>w.bbox.x1)),y1:Math.max(...ws.map(w=>w.bbox.y1))})};
  for(const bl of data.blocks||[])for(const pa of bl.paragraphs||[])for(const ln of pa.lines||[]){const ws=(ln.words||[]).filter(w=>w.text&&w.text.trim());if(!ws.length){continue}
    const h=Math.max(8,ln.bbox.y1-ln.bbox.y0);let seg=[ws[0]];for(let k=1;k<ws.length;k++){if(ws[k].bbox.x0-ws[k-1].bbox.x1>h*1.6){push(seg);seg=[]}seg.push(ws[k])}push(seg)}
  return out.sort((a,b)=>a.y0-b.y0||a.x0-b.x0)}
function priceCands(lines){const out=[];for(const L of lines){const bad=/\b(was|rrp|save|saving|off|afterpay|zip|klarna|humm|payments?|interest|instal|per\s*100|\/\s*ml|shipping|delivery|over|spend|orders?|gift card|points)\b/i.test(L.t);for(const m of L.t.matchAll(/\$\s?(\d{1,4}(?:,\d{3})*(?:\.\d{2})?)(?!\d)/g)){const v=Number(m[1].replace(/,/g,''));if(v>=5&&v<5000)out.push({v,bad,c:/\.\d\d$/.test(m[1]),x:(L.x0+L.x1)/2,y:(L.y0+L.y1)/2})}}const cents=out.filter(c=>c.c).length;if(cents*2>=out.length)out.forEach(c=>{if(!c.c)c.bad=true});return out}
function sizeOf(t){const m=fold(t).match(/(\d{1,3}(?:\.\d)?)\s?m(?:[l1i]\b|\b)/);if(!m)return null;const v=Math.round(Number(m[1]));return v>=5&&v<=500?v:null}
const GENERIC=new Set(['parfum','intense','elixir','noir','blue','bleu','gold','oud','sport','white','black','rose','vanilla','amber','silver','legend','classic','original','fresh','night','absolu','extreme','cologne','homme','femme','light','musk','royal','imperial','power','fire','aqua','ocean','wood','leather','tobacco','green','red','pink','energy','hero','icon','one','king','man']);
function findEntries(lines){if(!lines.length)return[];const lh=lines.reduce((a,L)=>a+(L.y1-L.y0),0)/lines.length||20;
  const near=(A,B)=>Math.abs(B.y0-A.y1)<lh*2.2&&Math.min(A.x1,B.x1)-Math.max(A.x0,B.x0)>-lh;
  const prods=Object.entries(S.products).filter(([id])=>okId(id)).map(([id,p])=>{const dup=isDupe(p)&&p.house;return{id,p,nt:toks(dup?(p.dupeName||p.name):p.name),bt:toks(dup?p.house:p.brand),dup:isDupe(p)}}).filter(x=>x.nt.length);
  const anchors=[];
  lines.forEach((L,i)=>{const win=[L];for(let j=i+1;j<lines.length&&win.length<3;j++)if(near(win[win.length-1],lines[j]))win.push(lines[j]);else if(lines[j].y0>L.y1+lh*3)break;
    const prev=lines.slice(Math.max(0,i-2),i).filter(P=>near(P,L));const W=new Set(toks(win.map(x=>x.t).join(' '))),Wf=fold(win.map(x=>x.t).join(' ')),P=new Set(toks(prev.map(x=>x.t).join(' ')));
    const own=new Set(toks(L.t));let best=null;
    for(const c of prods){if(!c.nt.every(w=>W.has(w)))continue;if(!c.nt.some(w=>own.has(w)))continue;const brand=c.bt.length&&c.bt.every(w=>W.has(w)||P.has(w));const short=c.nt.length===1&&(c.nt[0].length<=4||GENERIC.has(c.nt[0]));if(short&&!brand)continue;
      let v=c.nt.length*1.2+(brand?1.5:0)-(c.dup?.4:0);const cc=fold(c.p.conc||'');if(cc&&((cc.includes('toilette')&&/\bedt\b|toilette/.test(Wf))||(cc.includes('eau de parfum')&&/\bedp\b|eau de parfum/.test(Wf))||(cc==='parfum'&&/\bparfum\b/.test(Wf)&&!/eau de parfum/.test(Wf))||(cc.includes('elixir')&&/elixir/.test(Wf))))v+=.7;else if(cc&&((cc.includes('toilette')&&/eau de parfum|\bparfum\b|elixir/.test(Wf))||(cc.includes('parfum')&&/toilette|\bedt\b/.test(Wf))))v-=.8;
      if(!best||v>best.v||(v===best.v&&c.nt.length>best.c.nt.length))best={c,v}}
    if(best){const sz=win.map(x=>sizeOf(x.t)).find(Boolean)||null;anchors.push({pid:best.c.id,v:best.v,i,x:(L.x0+L.x1)/2,y:(L.y0+L.y1)/2,ml:sz,alts:[],t:win.map(x=>x.t).join(' ')})}});
  // keep the best anchor where windows overlap, and one per fragrance unless far apart
  const keep=[];for(const A of anchors.sort((a,b)=>b.v-a.v)){if(keep.some(K=>Math.abs(K.i-A.i)<=2&&Math.abs(K.x-A.x)<lh*8))continue;if(keep.some(K=>K.pid===A.pid&&K.ml===A.ml))continue;keep.push(A)}
  if(!keep.length)return[];const pc=priceCands(lines),goodP=pc.filter(c=>!c.bad).length?pc.filter(c=>!c.bad):pc;
  const dist=(A,c)=>{const dy=c.y-A.y,dx=c.x-A.x;return Math.hypot(dx*.8,dy)*(dy<-lh?2.5:1)};
  const pairs=[];keep.forEach((A,ai)=>goodP.forEach((c,ci)=>pairs.push([dist(A,c),ai,ci])));pairs.sort((a,b)=>a[0]-b[0]);const usedA=new Set(),usedC=new Set();
  for(const[d,ai,ci]of pairs){if(usedA.has(ai)||usedC.has(ci))continue;if(keep.length>1&&d>lh*25)continue;usedA.add(ai);usedC.add(ci);keep[ai].price=goodP[ci].v}
  keep.forEach(A=>{A.pc=[...new Set(pc.slice().sort((a,b)=>dist(A,a)-dist(A,b)).slice(0,3).map(c=>c.v))];if(A.price==null&&keep.length===1&&A.pc.length)A.price=A.pc[0];
    if(!A.ml){let bd=1e9;for(const L of lines){const z=sizeOf(L.t);if(!z)continue;const d=Math.hypot(((L.x0+L.x1)/2-A.x)*.8,(L.y0+L.y1)/2-A.y);if(d<bd&&d<lh*12){bd=d;A.ml=z}}}});
  if(keep.length){goodP.forEach((c,ci)=>{if(usedC.has(ci)||pc.filter(q=>!q.bad).length<2)return;const col=lines.filter(L=>L.y1<=c.y&&c.y-L.y1<lh*9&&L.x0<c.x+lh*6&&L.x1>c.x-lh*2&&!/\$\s?\d/.test(L.t)&&!/^[\d.\s()★*]+$/.test(L.t));const t=col.slice(-3).map(L=>L.t).join(' ');keep.push({pid:'',x:c.x,y:c.y,price:c.v,pc:[c.v],ml:sizeOf(t),t,orphan:1})})}
  return keep.sort((a,b)=>Math.abs(a.y-b.y)>lh*3?a.y-b.y:a.x-b.x)}
async function readNext(){if(SCAN.busy)return;const it=SCAN.items.find(x=>x.status==='queued');if(!it)return;SCAN.busy=true;it.status='reading';it.prog=0;render();
  try{await loadOcr();const cv=await shrink(it.file);if(!cv)throw new Error('img');
    let r=(await SCAN.worker.recognize(cv,{},{text:true,blocks:true})).data;let text=r.text||'',lines=linesOf(r);let ents=findEntries(lines);
    if(!ents.length||ents.some(x=>x.price==null)){const g2=cv.getContext('2d'),im=g2.getImageData(0,0,cv.width,cv.height),d=im.data;for(let i=0;i<d.length;i+=4){const y=.299*d[i]+.587*d[i+1]+.114*d[i+2],v=y<170?0:255;d[i]=d[i+1]=d[i+2]=v}g2.putImageData(im,0,0);
      await SCAN.worker.setParameters({tessedit_pageseg_mode:'11'});const r2=(await SCAN.worker.recognize(cv,{},{text:true,blocks:true})).data;await SCAN.worker.setParameters({tessedit_pageseg_mode:'3'});
      const e2=findEntries(lines.concat(linesOf(r2).filter(L=>!lines.some(M=>Math.abs(M.y0-L.y0)<4&&Math.abs(M.x0-L.x0)<8&&M.t===L.t))));if(e2.length>=ents.length&&e2.filter(x=>x.price!=null).length>=ents.filter(x=>x.price!=null).length)ents=e2;text+='\n'+(r2.text||'')}
    it.text=text;it.gs=guessStores(text);it.store=it.gs[0]||'';
    if(ents.length)it.e=ents.map(A=>({t:A.t||'',orphan:!!A.orphan,pid:A.pid,price:A.price!=null?A.price.toFixed(2):'',ml:A.ml||'',sc:A.ml?[]:((S.products[A.pid]||{}).sizes||[]).slice(0,6),on:A.price!=null&&!A.orphan,pc:A.pc||[],alts:A.orphan?guessProducts(A.t||''):[]}));
    else{const g={pids:guessProducts(text),prices:guessPrices(text),sizes:guessSizes(text)};const pid=g.pids[0]||SCAN.pick||'';it.e=[{pid,price:g.prices[0]!=null?g.prices[0].toFixed(2):'',ml:g.sizes[0]||(S.products[pid]&&S.products[pid].mainMl)||'',on:true,pc:g.prices,sc:g.sizes,alts:g.pids}]}
    if(SCAN.pick&&it.e.length===1&&!it.e[0].pid)it.e[0].pid=SCAN.pick;
    it.status=it.e.some(x=>x.pid||x.price!=='')?'read':'unsure'}
  catch(e){it.status='failed';it.err=e&&e.message==='load'?'Couldn\'t load the text reader. Check your internet connection and try again.':'Couldn\'t read this image.';it.e=[{pid:SCAN.pick||'',price:'',ml:'',on:true,pc:[],alts:[]}];it.store=''}
  SCAN.busy=false;render();readNext()}
function addFiles(files){for(const f of files){if(!/^image\//.test(f.type))continue;SCAN.items.push({id:'s'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),file:f,url:URL.createObjectURL(f),status:'queued',e:[],store:''})}render();readNext()}
function pOpt(id,sel){const p=S.products[id];if(!p)return'';const l=isDupe(p)&&p.house?`${p.dupeName||p.name} · ${p.house}`:`${p.name} · ${p.brand}`;return`<option value="${esc(id)}"${id===sel?' selected':''}>${esc(l)}</option>`}
function allOpts(sel){const e=Object.entries(S.products).filter(([id])=>okId(id));const fr=e.filter(([,p])=>!isDupe(p)).sort((a,b)=>String(a[1].name).localeCompare(String(b[1].name))),du=e.filter(([,p])=>isDupe(p)).sort((a,b)=>String(a[1].dupeName||a[1].name).localeCompare(String(b[1].dupeName||b[1].name)));return`<optgroup label="Fragrances">${fr.map(([id])=>pOpt(id,sel)).join('')}</optgroup><optgroup label="Dupes">${du.map(([id])=>pOpt(id,sel)).join('')}</optgroup>`}
function scanCard(it){const thumb=`<img class="sthumb" src="${it.url}" alt="">`;
  if(it.saved)return`<div class="scard done">${thumb}<div class="sdone"><div class="t">${esc(it.saved)}</div>${it.savedPid?`<a href="#${esc(it.savedPid)}">View fragrance ›</a>`:''}</div><svg class="tick" width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="12" fill="var(--good)"/><path d="M7.5 13.5l3.5 3.5 7.5-8" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></div>`;
  if(it.status==='queued'||it.status==='reading')return`<div class="scard">${thumb}<div class="sread"><div class="t">${it.status==='queued'?'Waiting…':SCAN.worker?'Reading the text…':'Getting the text reader ready…'}</div><div class="bar"><span data-prog="${it.id}" style="width:${Math.round((it.prog||0)*100)}%"></span></div></div></div>`;
  const E=it.e,multi=E.length>1,on=E.filter(x=>x.on).length;
  const chips=(ei,k,vals,cur,fmt)=>vals&&vals.length>1?`<div class="schips">${vals.map(v=>`<button type="button" class="mchip${Number(cur)===Number(v)?' on':''}" data-sfk="${k}" data-sfv="${esc(k==='price'?Number(v).toFixed(2):v)}" data-sid="${it.id}" data-ei="${ei}">${esc(fmt?fmt(v):v)}</button>`).join('')}</div>`:'';
  const ent=(x,ei)=>{const sel=`<select data-sf="pid" data-sid="${it.id}" data-ei="${ei}" aria-label="Fragrance"><option value="">Choose a fragrance…</option>${x.alts&&x.alts.length?`<optgroup label="Best matches">${x.alts.map(id=>pOpt(id,x.pid)).join('')}</optgroup>`:''}${allOpts(x.alts&&x.alts.includes(x.pid)?'':x.pid)}</select>`;
    return`<div class="sent${x.on?'':' off'}">${multi?`<button type="button" class="scheck" data-son="${ei}" data-sid="${it.id}" role="checkbox" aria-checked="${x.on}" aria-label="Include this one">${x.on?'<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 7.5l2.6 2.6L11 4.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>':''}</button>`:''}<div class="sbody">
    <label class="sf"><span>${multi?'Fragrance '+(ei+1):'Fragrance'}</span>${sel}</label>${x.t?`<div class="sread2">${x.orphan&&!x.pid?'Not on your list: ':'Read as: '}“${esc(x.t.length>90?x.t.slice(0,88)+'…':x.t)}”</div>`:''}
    <div class="sf2"><label class="sf"><span>Price</span><input data-sf="price" data-sid="${it.id}" data-ei="${ei}" inputmode="decimal" placeholder="0.00" value="${esc(x.price)}"></label><label class="sf"><span>Size (ml)</span><input data-sf="ml" data-sid="${it.id}" data-ei="${ei}" inputmode="numeric" placeholder="100" value="${esc(x.ml)}"></label></div>
    ${chips(ei,'price',x.pc,x.price,v=>money(v))}${x.sc&&x.sc.length&&!x.ml?`<div class="shint">Size not shown. Tap one:</div><div class="schips">${x.sc.map(v=>`<button type="button" class="mchip" data-sfk="ml" data-sfv="${esc(v)}" data-sid="${it.id}" data-ei="${ei}">${esc(v)}ml</button>`).join('')}</div>`:chips(ei,'ml',x.sc,x.ml,v=>v+'ml')}</div></div>`};
  const head=it.status==='failed'?esc(it.err):multi?`Found ${E.length} fragrances${E.some(x=>x.orphan&&!x.pid)?` (${E.filter(x=>x.orphan&&!x.pid).length} not on your list)`:''}`:E[0]&&E[0].pid&&E[0].price!==''?'Found the fragrance and price':E[0]&&(E[0].pid||E[0].price!=='')?'Found some of the details':'Couldn\'t spot the details';
  return`<form class="scard" data-sform="${it.id}"><div class="shead">${thumb}<div><div class="t">${head}</div><div class="s">${it.status==='failed'?'You can still fill it in below.':multi?'Untick any you don\'t want, then save.':'Check it, then save.'}</div></div><button type="button" class="sx" data-sskip="${it.id}" aria-label="Remove">×</button></div>
  <label class="sf"><span>Store${multi?' (for all)':''}</span><input data-sf="store" data-sid="${it.id}" list="storelist" placeholder="e.g. Priceline" value="${esc(it.store)}" autocomplete="off"></label>${it.gs&&it.gs.length>1?`<div class="schips">${it.gs.map(v=>`<button type="button" class="mchip${it.store===v?' on':''}" data-sfk="store" data-sfv="${esc(v)}" data-sid="${it.id}">${esc(v)}</button>`).join('')}</div>`:''}
  ${E.map(ent).join('')}
  <div class="smsg" id="smsg-${it.id}"></div><button class="btn" type="submit"${multi&&!on?' disabled':''}>${multi?`Save ${on} price${on===1?'':'s'}`:'Save price'}</button></form>`}
function scanPage(){const pick=SCAN.pick&&S.products[SCAN.pick];const n=SCAN.items.filter(x=>!x.saved).length,saved=SCAN.items.filter(x=>x.saved).length;
  const stores=[...new Set([...Object.values(S.retailers).map(r=>r&&r.name).filter(Boolean),...STORE_ALIASES.map(x=>x[0])])].sort();
  return`<div class="wrap"><div class="nav"><a href="${pick?'#'+esc(SCAN.pick):'#'}" aria-label="Back">${IC.back}Back</a>${SCAN.items.length?`<button id="sclear">Clear</button>`:''}</div>
  <div class="hdr" style="padding-top:14px"><h1>Add from photo</h1><p>Screenshots of store pages or photos of price tags. The text is read on your phone.${saved?` ${saved} saved.`:''}</p></div>
  <label class="spick"><input type="file" id="sfile" accept="image/*" multiple hidden>${IC.camera}<b>${n?'Add more':'Choose screenshots or photos'}</b><small>Take a photo, or pick from your library</small></label>
  <datalist id="storelist">${stores.map(x=>`<option value="${esc(x)}">`).join('')}</datalist>
  <div id="scards">${SCAN.items.slice().reverse().map(scanCard).join('')}</div>
  ${acc('tips','Tips for a good read','<p class="note" style="margin-top:0">Make sure the name, size and price are all on screen, and crop out “was” and Afterpay prices. Photos of shelf tags work best straight on, in good light. Images aren\'t kept.</p>')}</div>`}

/* ---------- events ---------- */
const on=(t,f)=>App.on(['fragrance','saved'],t,f);
const setF=(it,ei,k,v)=>{if(k==='store'||ei==null||ei==='')it.store=v;else if(it.e[+ei])it.e[+ei][k]=v};
on('click',e=>{const sk=e.target.closest('[data-sfk]');if(sk){const it=SCAN.items.find(x=>x.id===sk.dataset.sid);if(it){setF(it,sk.dataset.ei,sk.dataset.sfk,sk.dataset.sfv);render()}return}
  const so=e.target.closest('[data-son]');if(so){const it=SCAN.items.find(x=>x.id===so.dataset.sid);if(it&&it.e[+so.dataset.son]){it.e[+so.dataset.son].on=!it.e[+so.dataset.son].on;render()}return}
  const sx=e.target.closest('[data-sskip]');if(sx){SCAN.items=SCAN.items.filter(x=>x.id!==sx.dataset.sskip);render();return}
  if(e.target.closest('#sclear')){SCAN.items=[];render();return}
  const sg=e.target.closest('[data-scan]');if(sg){SCAN.pick=sg.dataset.scan||null;location.hash='scan';return}
const my=e.target.closest('[data-my]');if(my){const id=App.id();if(!S.products[id])return;const g=my.dataset.my,v=my.dataset.v,m=myOf(id);
    if(g==='when'){const w=new Set(m.when||[]);w.has(v)?w.delete(v):w.add(v);setMy(id,{when:WHEN.filter(x=>w.has(x))})}else if(g==='v')setMy(id,{v:m.v===v?'':v,oat:v==='own'&&m.v!=='own'?Date.now():''});else{const n=Number(v);setMy(id,{[g]:m[g]===n?'':n})}
    const y=scrollY;render();scrollTo(0,y);if(navigator.vibrate)try{navigator.vibrate(8)}catch(_){}return}
  const sc=e.target.closest('[data-sec]');if(sc){if(S.sec===sc.dataset.sec)return;S.edit=false;S.sec=SECS.includes(sc.dataset.sec)?sc.dataset.sec:'deals';ls$('fpt-sec',S.sec);render();scrollTo(0,0);return}
  const t=e.target.closest('[data-tab]');if(t){if(S.sec==='dupes'){S.dtab=t.dataset.tab;ls$('fpt-dtab',S.dtab)}else{S.tab=t.dataset.tab;ls$('fpt-tab',S.tab)}render();return}
  const z=e.target.closest('[data-size]');if(z){S.size=Number(z.dataset.size);render();return}
  const del=e.target.closest('[data-del]');if(del){MAN=MAN.filter(m=>String(m.id)!==del.dataset.del);saveManual();S.mmsg='Price deleted.';render();return}
  if(e.target.id==='tclear')saveTarget(null)});
on('submit',e=>{const sid=e.target.dataset&&e.target.dataset.sform;if(sid){e.preventDefault();const it=SCAN.items.find(x=>x.id===sid);if(!it)return;const m=t=>{const el=$('#smsg-'+sid);if(el)el.textContent=t};
    const store=String(it.store||'').trim(),todo=it.e.filter(x=>x.on||it.e.length===1),multi=it.e.length>1;if(!todo.length)return m('Tick at least one fragrance.');if(!store)return m('Enter the store.');
    const rows=[];for(const[k,x]of todo.entries()){const n=multi?` for fragrance ${it.e.indexOf(x)+1}`:'';const price=Number(String(x.price).replace(/[$,\s]/g,'')),ml=Math.round(Number(x.ml));
      if(!S.products[x.pid])return m('Choose which fragrance this is'+n+'.');if(!(price>0))return m('Enter the price'+n+'.');if(!(ml>0))return m('Enter the size in ml'+n+'.');rows.push({pid:x.pid,price,ml})}
    const d=new Date(),date=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    rows.forEach((r,k)=>MAN.push({id:String(Date.now()+k),pid:r.pid,store,ml:r.ml,price:r.price,ship:null,date,url:null,via:'photo'}));saveManual();
    if(rows.length===1){const p=S.products[rows[0].pid];it.saved=`${money(rows[0].price)} at ${store} · ${isDupe(p)&&p.dupeName?p.dupeName:p.name} ${rows[0].ml}ml`;it.savedPid=rows[0].pid}else{it.saved=`${rows.length} prices saved at ${store}`;it.savedPid=null}
    document.activeElement?.blur();render();return}
  if(e.target.id!=='mform')return;e.preventDefault();const f=e.target,pid=App.id(),msg=s=>{$('#mmsg').textContent=s};
  const store=f.store.value.trim().slice(0,60),ml=Math.round(Number(f.ml.value)),price=toAud(f.price.value),shipV=f.ship.value.trim(),ship=shipV===''?null:toAud(shipV),date=f.date.value,url=f.url.value.trim();
  if(!store)return msg('Enter the store name.');if(!(ml>0))return msg('Enter the bottle size in ml.');if(!(price>0))return msg('Enter a price above $0.');
  if(ship!=null&&!(ship>=0))return msg('Delivery should be $0 or more.');if(!/^\d{4}-\d\d-\d\d$/.test(date)||date>today())return msg('Pick a date that isn\'t in the future.');
  if(url&&!okUrl(url))return msg('Links need to start with https://');
  MAN.push({id:String(Date.now()),pid,store,ml,price,ship,date,url:url||null});saveManual();document.activeElement?.blur();S.mmsg=`Saved ${money(price)} at ${store} for ${ml}ml.`;if(ml!==S.size)S.size=ml;render()});
on('submit',e=>{if(e.target.id!=='tform')return;e.preventDefault();const ml=Number(e.target.ml.value),pr=Number(e.target.price.value);
  if(!(pr>0)){$('#tmsg').textContent='Enter a price above $0.';return}saveTarget({ml,price:toAud(pr)})});
on('click',e=>{
  const dk=e.target.closest('[data-dk]');if(dk){S.dkind=dk.dataset.dk;ls$('fpt-dkind',S.dkind);render();return}
  if(e.target.closest('#oedit')){S.edit=true;S.sort.frag='default';ls$('fpt-sort-frag','default');render();return}
  if(e.target.closest('#odone')){S.edit=false;render();return}
  if(e.target.closest('#oreset')){ORDER=[];ls$('fpt-order','[]');render();return}
  const mv=e.target.closest('[data-mv]');if(mv){const ids=[...document.querySelectorAll('#elist .erow')].map(r=>r.dataset.id);const id=mv.closest('.erow').dataset.id,i=ids.indexOf(id),k=i+Number(mv.dataset.mv);if(k<0||k>=ids.length)return;ids.splice(i,1);ids.splice(k,0,id);setOrder(ids);$('#grid').innerHTML=gridHtml();const b=document.querySelector(`#elist .erow[data-id="${CSS.escape(id)}"] [data-mv="${mv.dataset.mv}"]`);if(b&&!b.disabled)b.focus();return}
});
on('click',e=>{
  const ow=e.target.closest('[data-own]');if(ow){const id=ow.dataset.own;if(!S.products[id])return;const was=owns(id),n=S.products[id].name;setOwn(id,!was);const y=scrollY;render();scrollTo(0,y);toast(was?`Removed ${n} from your collection`:`Added ${n} to your collection`,()=>setOwn(id,was));return}
  const qo=e.target.closest('[data-qown]'),qw=e.target.closest('[data-qwatch]');if(qo||qw){const id=(qo||qw).dataset[qo?'qown':'qwatch'];const p=S.products[id];if(!p)return;const n=p.ext||!isDupe(p)?p.name:p.dupeName||p.name;
    if(qo){const was=owns(id);setOwn(id,!was);toast(was?`Removed ${n} from your collection`:`${n} added to your collection`,()=>{setOwn(id,was);const q=$('#qres');if(q)q.innerHTML=qresHtml()})}
    else{const was=!!p.fav;setWatch(id,!was);toast(was?`Stopped watching ${n}`:`Watching ${n}`,()=>{setWatch(id,was);const q=$('#qres');if(q)q.innerHTML=qresHtml()})}
    const q=$('#qres');if(q)q.innerHTML=qresHtml();return}
  const qt=e.target.closest('[data-qto]');if(qt){S.qto=qt.dataset.qto;document.querySelectorAll('[data-qto]').forEach(b=>b.setAttribute('aria-pressed',b===qt));return}
  if(e.target.closest('#qdone')){e.preventDefault();location.hash=S.backTo||'';return}
  if(e.target.closest('#cdel')){const id=App.id();if(CUSTOM[id]){const keep=CUSTOM[id],n=keep.name;delCustom(id);location.hash='';toast(`Removed ${n}`)}return}
});
on('input',e=>{if(e.target.id==='qfind'){S.qq=e.target.value;const q=$('#qres');if(q)q.innerHTML=qresHtml()}});
on('submit',e=>{if(e.target.id!=='qnew')return;e.preventDefault();const f=e.target,name=f.qname.value.trim().slice(0,80),brand=f.brand.value.trim().slice(0,60),ml=Math.round(Number(f.ml.value))||100;
  if(!name){f.qname.focus();return}const id=addCustom(name,brand,ml>0&&ml<2000?ml:100);const to=S.qto||'own';if(to==='own')setOwn(id,true);else if(to==='watch')setWatch(id,true);else setMy(id,{v:'want'});
  S.qq='';document.activeElement?.blur();render();toast(`${name} added to your ${to==='own'?'collection':to==='watch'?'watchlist':'wishlist'}`,()=>delCustom(id))});
/* drag to reorder (touch and mouse) */
let DRAG=null;
document.addEventListener('pointerdown',e=>{const h=e.target.closest('.handle');if(!h)return;const r=h.closest('.erow');e.preventDefault();h.setPointerCapture(e.pointerId);DRAG={r,h,y:e.clientY,off:0};r.classList.add('drag')});
document.addEventListener('pointermove',e=>{if(!DRAG)return;e.preventDefault();const {r}=DRAG;DRAG.off=e.clientY-DRAG.y;r.style.transform=`translateY(${DRAG.off}px)`;
  const prev=r.previousElementSibling,next=r.nextElementSibling;
  if(next&&DRAG.off>next.offsetHeight/2){const h=next.offsetHeight;r.parentNode.insertBefore(next,r);DRAG.y+=h;DRAG.off-=h;r.style.transform=`translateY(${DRAG.off}px)`}
  else if(prev&&-DRAG.off>prev.offsetHeight/2){const h=prev.offsetHeight;r.parentNode.insertBefore(r,prev);DRAG.y-=h;DRAG.off+=h;r.style.transform=`translateY(${DRAG.off}px)`}
  const vh=innerHeight;if(e.clientY<80)scrollBy(0,-8);else if(e.clientY>vh-110)scrollBy(0,8)},{passive:false});
function endDrag(){if(!DRAG)return;const {r}=DRAG;r.style.transform='';r.classList.remove('drag');DRAG=null;setOrder([...document.querySelectorAll('#elist .erow')].map(x=>x.dataset.id));$('#grid').innerHTML=gridHtml()}
document.addEventListener('pointerup',endDrag);document.addEventListener('pointercancel',endDrag);
on('change',e=>{if(e.target.id==='sfile'){addFiles([...e.target.files]);e.target.value='';return}if(e.target.dataset&&e.target.dataset.sf==='pid'){const it=SCAN.items.find(x=>x.id===e.target.dataset.sid),x=it&&it.e[+e.target.dataset.ei];if(x){x.pid=e.target.value;x.on=true;const p=S.products[x.pid];if(p&&!x.ml)x.sc=(p.sizes||[]).slice(0,6);document.activeElement?.blur();render()}return}if(e.target.id==='msort'){S.msort=e.target.value;ls$('fpt-msort',S.msort);render();return}if(e.target.id==='dsort'){S.dsort=e.target.value;ls$('fpt-dsort',S.dsort);render();return}if(e.target.id==='sort'){S.sort[S.sec]=e.target.value;S.edit=false;ls$('fpt-sort-'+S.sec,e.target.value);render()}});
function saveTarget(t){const id=App.id();if(!okId(id)||!S.products[id])return;document.activeElement?.blur();
  setLocal(id,{target:t});S.tmsg=t?`Saved. You'll see "Target hit" when ${t.ml}ml is ${money(t.price)} or less delivered.`:'Target cleared.';render()}
on('input',e=>{const sf=e.target.dataset&&e.target.dataset.sf;if(sf){const it=SCAN.items.find(x=>x.id===e.target.dataset.sid);if(it)setF(it,e.target.dataset.ei,sf,e.target.value);return}if(e.target.id!=='mytxt')return;const id=App.id();if(!S.products[id])return;setMy(id,{txt:e.target.value.slice(0,2000)});const sv=$('#mysaved');if(sv)sv.textContent='Saved'});
/* ---------- data ---------- */
function take(d){if(!d||typeof d!=='object')return;S.dataP=d.products||{};S.base=Object.assign({},S.dataP,customProducts());S.baseR=d.retailers||{};S.baseL=d.listings||{};applyManual();S.meta=d.meta||{};P.fx=S.meta.fx||{};S._ld=null;applyLocal();S.loaded=true}
App.source('data.json','fpt-data',take);

function search(q){const f=fold(q).trim(),ws=f.split(/\s+/),out=[];if(!f)return out;for(const[id,p]of Object.entries(S.products)){if(!okId(id)||(isDupe(p)&&!priced(id)))continue;const hay=fold([p.name,p.brand,p.dupeName,p.house].join(' '));if(!ws.every(w=>hay.includes(w)))continue;const nm=fold(p.name);out.push([id,(nm.startsWith(f)?0:nm.includes(f)?1:2)+(isDupe(p)?3:0)])}
  return out.sort((a,b)=>a[1]-b[1]).map(([id])=>({dupe:isDupe(S.products[id]),t:card(id)}))}
App.MODS.fragrance={home,item:id=>{if(S.products[id]&&S.seenId!==id){S.seenId=id;SEEN[id]=Date.now();ls$('fpt-seen',JSON.stringify(SEEN))}return detail(id)},add:addPage,scan:scanPage,about,
  leave(from){if(location.hash==='#add'){if(from!=='add')S.backTo=from;S.qq=''}S.tmsg='';S.mmsg='';if(!App.id())S.seenId=null},
  watching:id=>!!(S.products[id]&&S.products[id].fav),watch:(id,v)=>setWatch(id,v),pickSize(id,ml){S.sizeFor=id;S.size=Number(ml)},
  zoom(id){const p=S.products[id];return p&&{p,name:isDupe(p)&&p.house?p.dupeName:p.name,sub:(isDupe(p)&&p.house?p.house:p.brand||'')+(p.imgFrom?'. Photo from '+rname(p.imgFrom):'')}},
  ready:()=>S.loaded,deals:()=>dealList().map(d=>({d,t:card(d.pid,d)})),watched:()=>Object.entries(S.products).filter(([id,p])=>p.fav&&okId(id)).map(([id])=>card(id)),recent:()=>Object.keys(SEEN).filter(id=>S.products[id]).sort((a,b)=>SEEN[b]-SEEN[a]).slice(0,8).map(id=>card(id)),
  collection,offers,search,checked:()=>S.meta.lastRun};
})();
