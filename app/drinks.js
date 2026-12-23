/* Drinks: prices, deals and duty free. */
(()=>{
const {$,esc,num,okId,okUrl,tOf,fmtD,today,slug,fold,P,money,toAud,fromAud,CHEV,PLANE,photo,acc,toast,render}=App;
const ls$=App.ls;
const okSize=s=>typeof s==='string'&&/^(\d{1,2}x)?\d{2,4}ml$|^1L$/.test(s);
const S={products:{},retailers:{},listings:{},meta:{},duty:null,size:null,sizeFor:null,loaded:false,tmsg:'',mmsg:'',base:{},get region(){return P.region}};
const SECS=['deals','all','duty'];S.sec=SECS.includes(ls$('lpt-sec'))?ls$('lpt-sec'):'deals';S.tab=ls$('lpt-tab')||'all';S.sort=ls$('lpt-sort')||'default';S.dcat=ls$('lpt-dcat')||'all';
/* Watchlist and targets set on this phone sit on top of the shared data. */
let LOCAL={};try{LOCAL=JSON.parse(ls$('lpt-local')||'{}')||{}}catch(e){LOCAL={}}
function applyLocal(){const o={};for(const[id,p]of Object.entries(S.base)){const l=LOCAL[id];o[id]=l?Object.assign({},p,'fav'in l?{fav:l.fav}:{},'target'in l?{target:l.target}:{}):p}S.products=o}
let MAN=[];try{MAN=JSON.parse(ls$('lpt-manual')||'[]');if(!Array.isArray(MAN))MAN=[]}catch(e){MAN=[]}
/* Prices typed in on this phone: merged in as extra store rows with their own history. */
let LATEST=null;
function applyManual(){const R=Object.assign({},S.baseR),L=Object.assign({},S.baseL),byName={};for(const[id,r]of Object.entries(S.baseR||{}))byName[String(r.name).trim().toLowerCase()]=id;
  for(const m of MAN){if(!m||!okId(m.pid)||!(m.price>0)||!okSize(m.size)||!/^\d{4}-\d\d-\d\d$/.test(m.date||''))continue;const name=String(m.store||'').trim();if(!name)continue;
    let rid=byName[name.toLowerCase()];if(!rid){rid='my-'+slug(name);if(!R[rid])R[rid]={name,note:'Store you added'}}
    const lid='my-'+m.pid+'-'+rid+'-'+m.size;const l=L[lid]||(L[lid]={pid:m.pid,rid,size:m.size,cur:'AUD',hist:[],mine:true,stock:'unknown',via:'manual'});
    l.hist=l.hist.filter(h=>h.d!==m.date).concat({d:m.date,a:m.price});if(okUrl(m.url))l.url=m.url}
  for(const l of Object.values(L))if(l.mine){const h=hist(l),last=h[h.length-1];l.price=l.aud=last.a;l.checked=last.d}
  S.retailers=R;S.listings=L;LATEST=null}
function saveManual(){ls$('lpt-manual',JSON.stringify(MAN));applyManual()}
function setLocal(id,patch){LOCAL[id]=Object.assign({},LOCAL[id],patch);ls$('lpt-local',JSON.stringify(LOCAL));applyLocal()}

/* ---------- sizes and standard drinks ---------- */
function vol(k){const m=/^(?:(\d+)x)?(\d+)ml$/.exec(k);if(k==='1L')return{n:1,ml:1000,total:1000};if(!m)return null;const n=+(m[1]||1),ml=+m[2];return{n,ml,total:n*ml}}
function sizeLabel(k){const v=vol(k);if(!v)return String(k);const one=v.ml>=1000?(v.ml/1000)+'L':v.ml+'ml';return v.n>1?v.n+' × '+one:one}
const sizeKey=k=>{const v=vol(k);return v?v.total*100+v.n:0};
/* Australian standard drink = 10 g of alcohol; ethanol weighs 0.789 g per ml. */
function stdOf(p,k){const v=vol(k),abv=num(p.abv);return v&&abv?v.total*abv/100*0.789/10:null}

/* ---------- pricing ---------- */
const rname=id=>S.retailers[id]?.name||id;
function aud(l){return num(l.aud)!=null?l.aud:num(l.price)}
function hist(l){return(Array.isArray(l.hist)?l.hist:[]).filter(x=>x&&typeof x.d==='string'&&num(x.a)!=null).slice().sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0)}
function inRegion(l){const g=S.region;if(!g||g==='all'||l.mine)return true;const r=S.retailers[l.rid]||{},nz=r.country==='NZ';if(g==='DF')return!!r.dutyFree;if(g==='ND')return!r.dutyFree;return g==='NZ'?nz:!nz}
const isDF=rid=>!!(S.retailers[rid]&&S.retailers[rid].dutyFree);const dfTag=rid=>isDF(rid)?' <span class="tag df">'+PLANE+'Duty free</span>':''; function listingsOf(pid){return Object.entries(S.listings).filter(([,l])=>l&&l.pid===pid&&okSize(l.size)&&inRegion(l)).map(([id,l])=>Object.assign({id},l))}
function sizesOf(p,ls){return[...new Set([...(Array.isArray(p.sizes)?p.sizes.filter(okSize):[]),...ls.map(l=>l.size)])].sort((a,b)=>sizeKey(a)-sizeKey(b))}
function mainSize(p,ls){if(okSize(p.main))return p.main;return sizesOf(p,ls)[0]}
/* A price is old when its store hasn't been read for 10 days while others have. Old prices only count if there's nothing newer. */
const latest=()=>LATEST||(LATEST=Object.values(S.listings).reduce((m,l)=>l&&l.checked>m&&l.checked<=today()?l.checked:m,'')||today());
const isOld=l=>!l.mine&&!!l.checked&&tOf(latest())-tOf(l.checked)>10*864e5;
const current=ls=>{const f=ls.filter(l=>l.stock!=='out'&&aud(l)!=null&&!isOld(l));return f.length?f:ls};
function best(ls){let b=null;for(const l of current(ls)){if(l.stock==='out')continue;const a=aud(l);if(a!=null&&(!b||a<b.v))b={l,v:a}}return b}
function seriesOf(l){return hist(l).map(x=>({t:tOf(x.d),v:x.a})).filter(p=>!isNaN(p.t))}
function bestSeries(ls){const hs=ls.map(l=>hist(l));const ds=[...new Set(hs.flatMap(h=>h.map(x=>x.d)))].sort();
  return ds.map(d=>{let m=null;for(const h of hs){let x=null;for(const y of h){if(y.d<=d)x=y;else break}if(x&&(m==null||x.a<m))m=x.a}return m==null?null:{t:tOf(d),v:m}}).filter(Boolean)}
function lowOf(l){const s=seriesOf(l);return s.length?Math.min(...s.map(p=>p.v)):null}
function perStd(pid){const p=S.products[pid];let m=null;for(const l of current(listingsOf(pid))){if(l.stock==='out')continue;const a=aud(l),sd=stdOf(p,l.size);if(a==null||!sd)continue;const v=a/sd;if(m==null||v<m.v)m={v,l,a,sd}}return m}
function targetHit(p,ls){const t=p.target;if(!t||num(t.price)==null||!okSize(t.size))return null;const b=best(ls.filter(l=>l.size===t.size));return{t,b,hit:!!(b&&b.v<=t.price)}}

/* ---------- views ---------- */
const CATS=[['spirits','Spirits'],['beer','Beer'],['wine','Wine'],['rtd','Premix']];
const SORTS=[['default','Popular'],['price-asc','Price: low to high'],['price-desc','Price: high to low'],['std','Cheapest per std drink'],['off','Biggest saving'],['name','Name A to Z']];
function shownPrice(pid){const p=S.products[pid],ls=listingsOf(pid),b=best(ls.filter(l=>l.size===mainSize(p,ls)));return b?b.v:null}
/* A drink is a deal when its best price is under the store's own "was" price, or at least 5% under what the shops usually charge
   (the middle of each store's last 60 days for that size). */
const median=a=>{const s=a.slice().sort((x,y)=>x-y),n=s.length;return n?(n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2):null};
function dealAt(pid,size){const ls=listingsOf(pid).filter(l=>l.size===size),b=best(ls);if(!b||isOld(b.l))return null;const now=Date.now(),meds=ls.map(l=>median(hist(l).filter(x=>now-tOf(x.d)<=60*864e5).map(x=>x.a))).filter(v=>v!=null);
  const was=num(b.l.was)&&b.l.was>b.v?b.l.was:0,usual=Math.max(was,meds.length>1||(meds.length&&hist(b.l).length>2)?median(meds):0);return usual&&(usual-b.v)/usual>=.05&&usual-b.v>=1?{b,size,usual,pct:(usual-b.v)/usual,special:was>0}:null}
function dealOf(pid){const p=S.products[pid];return dealAt(pid,mainSize(p,listingsOf(pid)))}
function dealList(){return Object.keys(S.products).filter(okId).map(id=>({id,d:dealOf(id)})).filter(x=>x.d).sort((a,b)=>b.d.pct-a.d.pct)}
function sortList(r){const k=S.sort;const by=(f,desc)=>{const v=new Map(r.map(([id])=>[id,f(id)]));r.sort((a,b)=>{const x=v.get(a[0]),y=v.get(b[0]);if(x==null&&y==null)return 0;if(x==null)return 1;if(y==null)return -1;return desc?y-x:x-y})};
  if(k==='price-asc')by(shownPrice);else if(k==='price-desc')by(shownPrice,1);else if(k==='std')by(id=>(perStd(id)||{}).v);
  else if(k==='off')by(id=>(dealOf(id)||{}).pct,1);
  else if(k==='name')r.sort((a,b)=>String(a[1].name).localeCompare(String(b[1].name)));return r}
function visible(){const all=Object.entries(S.products).filter(([id])=>okId(id)&&listingsOf(id).length).sort((a,b)=>(a[1].order??99)-(b[1].order??99));if(S.tab!=='all'&&!CATS.some(c=>c[0]===S.tab))S.tab='all';
  return sortList(all.filter(([,p])=>S.tab==='all'||p.cat===S.tab))}
function rangeOf(ls,b,usual){if(!b)return null;const s=bestSeries(ls.filter(l=>l.size===b.l.size&&(l.stock!=='out'||l.id===b.l.id))),v=s.map(x=>x.v).concat(b.v);
  return{now:b.v,lo:Math.min(...v),hi:Math.max(...v,usual||0),usual:usual||null,since:s.length?s[0].t:null}}
/* A standard drink is what makes a bottle, a slab and a bigger bottle comparable, so every tile carries it. */
function card(id){const p=S.products[id],ls=listingsOf(id),k=mainSize(p,ls),b=best(ls.filter(l=>l.size===k)),d=dealAt(id,k),hit=targetHit(p,ls);let flag=hit&&hit.hit?'Target hit':'';
  const sd=stdOf(p,k),each=b&&sd?money(b.v/sd)+' a drink':'';if(!flag&&S.sort==='std'&&S.sec==='all'){const ps=perStd(id);if(ps&&ps.l.size!==k)flag=money(ps.v)+' in '+sizeLabel(ps.l.size)}
  return{w:'drinks',id,p,brand:p.type,name:p.name,now:b?b.v:null,was:d?d.usual:null,extra:'',sz:sizeLabel(k)+(each?', '+each:''),at:b?rname(b.l.rid):'',range:rangeOf(ls,b,d&&d.usual),pct:d?Math.round(d.pct*100):0,flag}}
function dutyItems(){const D=S.duty;if(!D||!Array.isArray(D.items))return[];const fx=num((S.meta.fx||{}).NZD);if(!fx)return[];
  return D.items.filter(it=>it&&okId(it.pid)&&S.products[it.pid]&&okSize(it.size)&&num(it.price)!=null).map(it=>{const L=vol(it.size).total/1000,each=it.price*fx,dl=it.deal&&num(it.deal.price)&&num(it.deal.n)>1?it.deal:null,pair=dl?dl.price/dl.n*fx:null,use=pair??each;
    let m=null,mdf=null;for(const[,l]of Object.entries(S.listings)){if(!l||l.pid!==it.pid||l.stock==='out')continue;const rr=S.retailers[l.rid]||{};if(rr.country==='NZ'&&!rr.dutyFree)continue;const a=aud(l),lv=vol(l.size);if(a==null||!lv)continue;const pl=a/(lv.total/1000);if(rr.dutyFree){if(rr.airport==='MEL'&&(!mdf||pl<mdf.pl))mdf={pl,l}}else if(!m||pl<m.pl)m={pl,l}}
    const melb=m?m.pl*L:null,mel=mdf?mdf.pl*L:null;return Object.assign({},it,{L,each,pair,use,dl,m,melb,mdf,mel,save:melb!=null?melb-use:null,pct:melb?(melb-use)/melb:null})}).sort((a,b)=>(b.pct??-9)-(a.pct??-9))}
function dutyRow(x){const p=S.products[x.pid],top=Math.max(x.use,x.melb||0,x.mel||0),bar=(v,l,c)=>v==null?'':`<span class="vs ${c}"><i style="width:${Math.round(v/top*100)}%"></i><span>${l}</span><b>${money(v)}</b></span>`;
  return`<a class="row li duty" href="#d/${esc(x.pid)}">${photo(p,'drinks','th',200)}<div class="main"><div class="top"><div class="t">${esc(x.title||p.name)}</div>${x.save!=null&&Math.round(x.pct*100)?`<div class="${x.save>0?'best':'worse'}">${Math.round(Math.abs(x.pct)*100)}% ${x.save>0?'less':'more'}</div>`:''}</div>
  ${bar(x.use,'Auckland airport','on')}${bar(x.mel,'Melbourne airport','')}${bar(x.melb,'Melbourne shops','')}
  ${x.pair!=null?`<div class="s">${esc(x.dl.label)}, or ${money(x.each)} for one</div>`:''}</div></a>`}
function dutyPicks(xs){const g={};for(const x of xs)if(x.dl&&x.dl.group){(g[x.dl.group]=g[x.dl.group]||[]).push(x)}
  const out=[];for(const k in g){const a=g[k].filter(x=>x.save!=null).sort((p,q)=>q.save-p.save);if(a.length<1)continue;const two=a.length>1?a[0].save+a[1].save:a[0].save*2,L=a[0].L*2;if(L>S.duty.allowanceL+1e-9)continue;out.push({k,names:g[k].map(x=>(x.title||'').replace(/ 1L$| 1\.125L$/,'')),cost:a[0].pair*2,L,two,label:a[0].dl.label})}
  for(const x of xs)if(x.pair==null&&x.L<=S.duty.allowanceL&&x.L>=1.5&&x.save!=null)out.push({names:[x.title],cost:x.use,L:x.L,two:x.save});
  return out.sort((p,q)=>q.two-p.two).slice(0,3)}
function dutyPage(){const xs=dutyItems();if(!xs.length)return App.empty('No duty free prices','There are none saved right now.');const D=S.duty,pk=dutyPicks(xs);
  const full=pk[0]?Math.min(100,pk[0].L/D.allowanceL*100):0;
  return`${pk.length?`<section class="card allow"><div class="k">Best use of your ${esc(D.allowanceL)} L</div><h2>Save up to <span class="good">${money(pk[0].two)}</span></h2><p>${pk[0].names.length>1?'Any 2 of '+esc(pk[0].names.join(', ')):esc(pk[0].names[0])}. ${esc(String(pk[0].L).replace(/\.0+$/,''))} L for ${money(pk[0].cost)}.</p>
  <div class="meter" role="img" aria-label="Uses ${esc(pk[0].L)} of ${esc(D.allowanceL)} litres"><i style="width:${full}%"></i></div><p class="fine">Uses ${esc(pk[0].L)} L of the ${esc(D.allowanceL)} L each adult can bring into Australia. Going over means paying duty on all of it, not just the extra.</p></section>
  ${pk.length>1?`<div class="group">${pk.slice(1).map(p=>`<div class="row"><div class="main"><div class="t">${p.names.length>1?'Any 2 of '+esc(p.names.join(', ')):esc(p.names[0])}</div><div class="s">${esc(String(p.L).replace(/\.0+$/,''))} L for ${money(p.cost)}</div></div><div class="end"><div class="best">Save up to<br>${money(p.two)}</div></div></div>`).join('')}</div>`:''}`:''}
  <div class="sech"><h2>All duty free</h2></div><div class="group">${xs.map(dutyRow).join('')}</div>
  <p class="fine">${esc(D.store)} pre-order prices from ${esc(fmtD(D.checked))}, turned into ${esc(App.curNow())}. Shop prices are for the same amount.</p>`}
function dutyDetail(pid){const xs=dutyItems().filter(x=>x.pid===pid);return xs.length?`<div class="label">Duty free, ${esc(S.duty.store)}</div><div class="group">${xs.map(dutyRow).join('')}</div>`:''}
function home(){const D=S.duty&&dutyItems().length,secs=[['deals','Deals'],['all','All drinks'],...(D?[['duty','Duty free']]:[])];if(S.sec==='duty'&&!D&&S.loaded)S.sec='deals';let body;
  if(!Object.keys(S.products).length)body=App.empty('Loading prices','This takes a moment the first time.');
  else if(S.sec==='duty')body=dutyPage();
  else if(S.sec==='deals'){const all=dealList(),cats=CATS.filter(c=>all.some(x=>S.products[x.id].cat===c[0]));if(!cats.some(c=>c[0]===S.dcat))S.dcat='all';const r=all.filter(x=>S.dcat==='all'||S.products[x.id].cat===S.dcat);
    body=all.length?(cats.length>1?App.chips('dcat',[['all','All '+all.length],...cats],S.dcat):'')+App.grid(r.map(x=>card(x.id))):App.empty('No deals right now','Nothing is under its usual price at these stores.')}
  else{const r=visible();body=App.chips('tab',[['all','All'],...CATS],S.tab)+App.sorter('sort',SORTS,S.sort,r.length+' drinks')+(r.length?App.board(r.map(([id])=>card(id))):App.empty('Nothing here','Try another filter, or show all stores in Settings.'))}
  const d=S.meta.lastRun?new Date(S.meta.lastRun):null;return App.wrap(App.head('Drinks',App.off()||(d&&!isNaN(d)?'Prices checked '+esc(fmtD(d.getTime())):''))+App.seg('sec',secs,S.sec)+body)}
function about(){const used=new Set(Object.values(S.listings).map(l=>l&&l.rid));const rs=Object.entries(S.retailers).filter(([id])=>used.has(id)).map(([,r])=>String(r.name)).sort((a,b)=>a.localeCompare(b));
  return`<p class="note"><b>Drinks.</b> Shelf prices from each store's website, before delivery. A deal is under the store's own “was” price, or at least 5% under what the shops usually charge for that size. A standard drink is 10 g of alcohol, so a slab and a bottle can be compared.</p><p class="note">Stores read: ${rs.map(esc).join(', ')}.</p>`}
function detail(pid){const p=S.products[pid];if(!p)return`<div class="wrap">${App.navBar()}${S.loaded?App.empty('Not found','This drink isn\'t tracked.'):App.empty('Loading prices','One moment.')}</div>`;
  const ls=listingsOf(pid),sizes=sizesOf(p,ls);if(S.sizeFor!==pid||!sizes.includes(S.size)){S.size=mainSize(p,ls);S.sizeFor=pid;if(!sizes.includes(S.size))S.size=sizes[0]}
  const sel=ls.filter(l=>l.size===S.size),b=best(sel),tg=p.target||{},sd=stdOf(p,S.size);
  const rows=sel.map(l=>({l,a:aud(l)})).sort((x,y)=>(isOld(x.l)-isOld(y.l))||((x.l.stock==='out')-(y.l.stock==='out'))||(x.a??1e9)-(y.a??1e9)),day=App.usualDay(sel);
  const series=rows.filter(x=>hist(x.l).length).map(x=>({name:rname(x.l.rid)+(x.l.mine?' (yours)':''),pts:seriesOf(x.l)})).filter(x=>x.pts.length);
  const perSize=sizes.map(k=>({k,b:best(ls.filter(l=>l.size===k)),sd:stdOf(p,k)}));
  const opts=sizes.map(k=>`<option value="${esc(k)}"${(okSize(tg.size)?tg.size:S.size)===k?' selected':''}>${esc(sizeLabel(k))}</option>`).join('');
  const bi=b?rows.findIndex(x=>x.l.id===b.l.id):-1,buy=b&&okUrl(b.l.url),cut=dealAt(pid,S.size);
  const offers=rows.map((x,i)=>{const u=okUrl(x.l.url),lo=lowOf(x.l);
    const bits=[];if(x.l.cur&&x.l.cur!=='AUD'&&num(x.l.price)!=null)bits.push(x.l.cur.slice(0,2)+'$'+Number(x.l.price).toFixed(2));if(num(x.l.was)&&x.a!=null&&x.l.was>x.a)bits.push('Was '+money(x.l.was));if(lo!=null&&x.a!=null&&lo<x.a-.004)bits.push('Lowest '+money(lo));if(x.l.checked&&x.l.checked!==day)bits.push('Checked '+fmtD(x.l.checked));
    const st=isOld(x.l)?'Old price':x.l.mine?'Added by you':x.l.note&&!/^Couldn/.test(x.l.note)?x.l.note:x.a==null?'Not checked yet':x.l.stock==='out'?'Out of stock':isDF(x.l.rid)?'Collect when you fly out':'';
    const inner=`<div class="main"><div class="t">${esc(rname(x.l.rid))}${x.l.mine?' <span class="tag info">Yours</span>':''}${dfTag(x.l.rid)}</div>${st||bits.length?`<div class="s">${[st,...bits].filter(Boolean).map(esc).join('. ')}</div>`:''}</div><div class="end"><div class="p">${money(x.a)}</div>${i===bi?'<div class="best">Best price</div>':sd&&x.a!=null?`<div class="s">${money(x.a/sd)} a drink</div>`:''}</div>${u?CHEV:''}`;
    return u?`<a class="row" href="${esc(u)}" target="_blank" rel="noopener">${inner}</a>`:`<div class="row">${inner}</div>`}).join('');
  const ALERT=`<form class="f group" id="tform"><div class="row"><div class="main"><div class="t">Size</div></div><select name="size" aria-label="Size">${opts}</select></div><div class="row"><div class="main"><div class="t">At or under</div></div><input name="price" type="number" inputmode="decimal" min="1" step="0.01" placeholder="0.00" aria-label="Target price" value="${num(tg.price)!=null?fromAud(tg.price):''}"></div><div class="row"><button class="btn" type="submit">Save target</button>${num(tg.price)!=null?'<button class="btn link" type="button" id="tclear">Clear</button>':''}</div></form>
  <p class="tmsg" id="tmsg">${esc(S.tmsg)}</p>`;
  const SIZES=`<div class="group">${perSize.map(x=>`<div class="row"><div class="main"><div class="t">${esc(sizeLabel(x.k))}</div><div class="s">${x.b?esc(rname(x.b.l.rid))+(x.sd?' · '+money(x.b.v/x.sd)+' per std drink':''):'Not found yet'}</div></div><div class="end"><div class="p${x.b?'':' none'}">${x.b?money(x.b.v):'—'}</div></div></div>`).join('')}</div>`;
  return`<div class="wrap item">${App.navBar(App.star(card(pid)))}
  <button type="button" class="ph pic" style="--c:${App.okHex(p.color)}" data-zoom aria-label="View photo">${photo(p,'drinks','',900,false).replace(/^<span[^>]*>|<\/span>$/g,'')}</button>
  <div class="dh"><div class="brand">${esc(p.type)}${num(p.abv)?', '+esc(p.abv)+'%':''}</div><h1>${esc(p.name)}</h1>
  <div class="acts2"><button type="button" class="apill${p.fav?' on':''}" data-watch="drinks:${esc(pid)}" aria-pressed="${!!p.fav}">${p.fav?'Watching':'Watch price'}</button></div></div>
  <div class="sizes" role="group" aria-label="Size">${sizes.map(k=>`<button data-size="${esc(k)}" aria-pressed="${k===S.size}">${esc(sizeLabel(k))}</button>`).join('')}</div>
  ${App.gaugeBig(rangeOf(ls,b,(cut||{}).usual))}
  ${b&&sd?(()=>{const m=perStd(pid);return m&&m.l.size!==S.size&&m.v<b.v/sd-.01?`<button class="card tip" data-size="${esc(m.l.size)}"><span><b>${esc(sizeLabel(m.l.size))} is better value</b><span>${money(m.v)} a standard drink at ${esc(rname(m.l.rid))}, against ${money(b.v/sd)} for this one</span></span>${CHEV}</button>`:''})():''}
  ${App.chart(series,sizeLabel(S.size)+' price history')}
  <div class="sech"><h2>Stores</h2>${sd?'<span class="s">per standard drink</span>':''}</div>${sel.length?`<div class="group">${offers}</div><p class="fine">Checked ${esc(fmtD(day||latest()))} unless a store says otherwise.</p>`:`<div class="group"><div class="empty">No store found for ${esc(sizeLabel(S.size))} yet.</div></div>`}
  ${dutyDetail(pid)}
  <div class="accs">${acc('alert','Price alert',ALERT)}${acc('sizes','Best price by size',SIZES)}${acc('add','Add a price yourself',`<form class="f group" id="mform">
  <div class="row"><div class="main"><div class="t">Store</div></div><input name="store" list="storelist" placeholder="e.g. Dan Murphy's" autocomplete="off" style="width:58%;text-align:left" aria-label="Store"></div>
  <div class="row"><div class="main"><div class="t">Size</div></div><select name="size" aria-label="Size">${sizes.map(k=>`<option value="${esc(k)}"${k===S.size?' selected':''}>${esc(sizeLabel(k))}</option>`).join('')}</select></div>
  <div class="row"><div class="main"><div class="t">Price</div><div class="s">Shelf or website price</div></div><input name="price" type="number" inputmode="decimal" min="0.01" step="0.01" placeholder="0.00" aria-label="Price"></div>
  <div class="row"><div class="main"><div class="t">Date</div><div class="s">Use an older date to add past prices</div></div><input name="date" type="date" max="${today()}" value="${today()}" aria-label="Date" style="width:150px"></div>
  <div class="row"><div class="main"><div class="t">Link</div><div class="s">Optional</div></div><input name="url" type="url" inputmode="url" placeholder="https://" autocomplete="off" style="width:58%;text-align:left" aria-label="Link to the product"></div>
  <div class="row"><button class="btn" type="submit">Save price</button></div></form>
  <datalist id="storelist">${[...new Set([...Object.values(S.retailers).map(r=>String(r.name)),'Liquorland','First Choice Liquor','Vintage Cellars','Woolworths'])].sort().map(n=>`<option value="${esc(n)}">`).join('')}</datalist>
  <p class="tmsg" id="mmsg">${esc(S.mmsg)}</p>
  ${(()=>{const mine=MAN.filter(m=>m&&m.pid===pid).sort((a,b)=>a.date<b.date?1:-1);return mine.length?`<div class="label">Prices you added</div><div class="group">${mine.map(m=>`<div class="row"><div class="main"><div class="t">${esc(m.store)} · ${esc(sizeLabel(m.size))}</div><div class="s">${esc(fmtD(m.date))} ${esc(String(m.date).slice(0,4))}</div></div><div class="end"><div class="p">${money(m.price)}</div></div><button class="btn link" data-del="${esc(m.id)}" aria-label="Delete this price">Delete</button></div>`).join('')}</div>`:''})()}
`)}</div>${b?App.buyBar(money(b.v)+(cut?` <s>${money(cut.usual)}</s>`:''),`${esc(rname(b.l.rid))}<br>${esc(sizeLabel(S.size))}${sd?`, ${money(b.v/sd)} a drink`:''}`,buy,'Shop',rname(b.l.rid)):''}</div>`}
/* ---------- events ---------- */
const on=(t,f)=>App.on('drinks',t,f);
on('click',e=>{
  const t=e.target.closest('[data-tab]');if(t){S.tab=t.dataset.tab;ls$('lpt-tab',S.tab);render();return}
  const dc=e.target.closest('[data-dcat]');if(dc){S.dcat=dc.dataset.dcat;ls$('lpt-dcat',S.dcat);render();return}
  const sc=e.target.closest('[data-sec]');if(sc){if(S.sec===sc.dataset.sec)return;S.sec=SECS.includes(sc.dataset.sec)?sc.dataset.sec:'deals';ls$('lpt-sec',S.sec);render();scrollTo(0,0);return}
  const z=e.target.closest('[data-size]');if(z){S.size=z.dataset.size;render();return}
  const del=e.target.closest('[data-del]');if(del){MAN=MAN.filter(m=>String(m.id)!==del.dataset.del);saveManual();S.mmsg='Price deleted.';render();return}
  if(e.target.id==='tclear')saveTarget(null)});
on('submit',e=>{if(e.target.id!=='mform')return;e.preventDefault();const f=e.target,pid=App.id(),msg=s=>{$('#mmsg').textContent=s};
  const store=f.store.value.trim().slice(0,60),size=f.size.value,price=toAud(f.price.value),date=f.date.value,url=f.url.value.trim();
  if(!store)return msg('Enter the store name.');if(!okSize(size))return msg('Pick a size.');if(!(price>0))return msg('Enter a price above $0.');
  if(!/^\d{4}-\d\d-\d\d$/.test(date)||date>today())return msg('Pick a date that isn\'t in the future.');
  if(url&&!okUrl(url))return msg('Links need to start with https://');
  MAN.push({id:String(Date.now()),pid,store,size,price,date,url:url||null});saveManual();document.activeElement?.blur();S.mmsg=`Saved ${money(price)} at ${store} for ${sizeLabel(size)}.`;S.size=size;render()});
on('submit',e=>{if(e.target.id!=='tform')return;e.preventDefault();const size=e.target.size.value,pr=Number(e.target.price.value);
  if(!(pr>0)){$('#tmsg').textContent='Enter a price above $0.';return}saveTarget({size,price:toAud(pr)})});
on('change',e=>{if(e.target.id==='sort'){S.sort=e.target.value;ls$('lpt-sort',S.sort);render()}});
function saveTarget(t){const id=App.id();if(!okId(id)||!S.products[id])return;document.activeElement?.blur();
  setLocal(id,{target:t});S.tmsg=t?`Saved. You'll see "Target hit" when ${sizeLabel(t.size)} is ${money(t.price)} or less.`:'Target cleared.';render()}
/* ---------- data ---------- */
function take(d){if(!d||typeof d!=='object')return;S.base=d.products||{};S.baseR=d.retailers||{};S.baseL=d.listings||{};applyManual();S.meta=d.meta||{};S.duty=d.duty||null;applyLocal();S.loaded=true}
App.source('alcohol/data.json','lpt-data',take);

function search(q){const ws=fold(q).trim().split(/\s+/).filter(Boolean);return ws.length?Object.entries(S.products).filter(([id,p])=>okId(id)&&ws.every(w=>fold([p.name,p.brand,p.type,p.cat].join(' ')).includes(w))).map(([id])=>card(id)):[]}
App.MODS.drinks={home,item:detail,about,leave(){S.tmsg='';S.mmsg='';},
  watching:id=>!!(S.products[id]&&S.products[id].fav),watch:(id,v)=>setLocal(id,{fav:!!v}),pickSize(){},zoom(id){const p=S.products[id];return p&&{p,name:p.name,sub:p.type+(p.imgFrom?'. Photo from '+rname(p.imgFrom):'')}},
  ready:()=>S.loaded,deals:()=>dealList().map(x=>card(x.id)),watched:()=>Object.entries(S.products).filter(([id,p])=>p.fav&&okId(id)).map(([id])=>card(id)),search,checked:()=>S.meta.lastRun};
})();
