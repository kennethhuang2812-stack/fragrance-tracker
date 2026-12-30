/* Shared by every section: settings, formatting, routing, photo tiles, the chart, sheets and toasts. */
const App=(()=>{
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ls=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){return null}};
const jget=(k,d)=>{try{const v=JSON.parse(ls(k)||'null');return v&&typeof v==='object'&&Array.isArray(v)===Array.isArray(d)?v:d}catch(e){return d}};
const num=v=>typeof v==='number'&&isFinite(v)?v:null;
const okId=s=>typeof s==='string'&&/^[a-z0-9-]+$/i.test(s);
const okUrl=u=>typeof u==='string'&&u.startsWith('https://')?u:null;
const okHex=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c)?c:'#8e8e93';
const tOf=d=>Date.parse(d+'T00:00:00');
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fmtD=d=>{const x=new Date(typeof d==='number'?d:tOf(d));return isNaN(x)?'':x.getDate()+' '+MON[x.getMonth()]+(x.getFullYear()!==new Date().getFullYear()?' '+x.getFullYear():'')};
const today=()=>new Date().toLocaleDateString('en-CA');
const slug=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'store';
const fold=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();

/* ---------- settings shared by fragrance and drinks ---------- */
const REG=[['all','All stores'],['AU','Australian stores'],['NZ','NZ stores'],['DF','Airport duty free'],['ND','Shops only (no duty free)']],REGS=[['all','All stores'],['AU','Australia'],['NZ','New Zealand'],['DF','Duty free']];
const CURS=[['AUD','Australian dollar'],['NZD','New Zealand dollar'],['USD','US dollar'],['EUR','Euro'],['GBP','British pound'],['CAD','Canadian dollar'],['SGD','Singapore dollar'],['MYR','Malaysian ringgit'],['HKD','Hong Kong dollar'],['JPY','Japanese yen'],['CNY','Chinese yuan'],['KRW','South Korean won'],['INR','Indian rupee'],['THB','Thai baht'],['PHP','Philippine peso'],['IDR','Indonesian rupiah'],['CHF','Swiss franc']];
const pickOne=(list,v,d)=>list.some(c=>c[0]===v)?v:d;
const P={cur:pickOne(CURS,ls('fpt-cur'),'AUD'),region:pickOne(REG,ls('fpt-reg'),'all'),mode:ls('fpt-mode')==='list'?'list':'del',fx:{}};
/* Prices are kept in Australian dollars. rate() = AUD per one unit of the chosen currency. */
const rate=()=>{const f=P.cur==='AUD'?1:Number(P.fx[P.cur]);return f>0?f:1};
const curNow=()=>rate()===1?'AUD':P.cur;
const NF={};const nf=(c,d)=>NF[c+d]||(NF[c+d]=new Intl.NumberFormat('en-AU',Object.assign({style:'currency',currency:c,currencyDisplay:'narrowSymbol'},d?{maximumFractionDigits:0,minimumFractionDigits:0}:{})));
/* Whole amounts of 1,000 or more leave the cents off, so a $6,699 watch reads as one. */
const money=v=>{if(v==null||!isFinite(v))return'—';const x=Number(v)/rate();return nf(curNow(),x>=1000&&Number.isInteger(x)?1:0).format(x)};
const money0=v=>nf(curNow(),1).format(Number(v)/rate());
const toAud=v=>Math.round(Number(v)*rate()*100)/100;
const fromAud=v=>Math.round(Number(v)/rate()*100)/100;

/* ---------- where we are ---------- */
const TABS=['today','fragrance','drinks','watches','flights','sales','convert','saved'];/* Saved is the bookmark at the top, the rest are the bar */
let tab=TABS.includes(ls('app-tab'))?ls('app-tab'):'today';
const MODS={};
/* '' = the current tab. '#d/<id>' = a drink. '#w/<id>' = a watch. '#f/MEL-AKL' = a flight route. '#<id>' = a fragrance (unchanged, so old links keep working). */
function route(){let h='';try{h=decodeURIComponent(location.hash.slice(1))}catch(e){}
  if(TABS.includes(h)){tab=h;ls('app-tab',tab);history.replaceState(null,'',location.pathname+location.search);h=''}
  if(h.startsWith('d/')&&okId(h.slice(2)))return{w:'drinks',page:'item',id:h.slice(2)};
  if(h.startsWith('w/')&&okId(h.slice(2)))return{w:'watches',page:'item',id:h.slice(2)};
  if(/^f\/[A-Z]{3}-[A-Z]{3}$/.test(h))return{w:'flights',page:'item',id:h.slice(2)};
  if(h==='search')return{w:'search',page:'search'};
  if(h==='add'||h==='scan')return{w:'fragrance',page:h};
  if(okId(h))return{w:'fragrance',page:'item',id:h};
  return{w:tab,page:'home'}}
const id=()=>route().id||'';
const on=(w,type,fn)=>document.addEventListener(type,e=>{if([].concat(w).includes(route().w))fn(e)});

/* ---------- icons ---------- */
const svg=(d,n=24,v=24)=>`<svg width="${n}" height="${n}" viewBox="0 0 ${v} ${v}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC={
  today:svg('<path d="M4 20V9.5L12 4l8 5.5V20z"/><path d="M9.5 20v-6h5v6"/>'),
  fragrance:svg('<rect x="5.5" y="9" width="13" height="12" rx="2.5"/><path d="M10 9V6h4v3M9 3.5h6M5.5 15h13"/>'),
  drinks:svg('<path d="M9.8 3h4.4v5l2.3 3.4V20a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-8.600l2.300-3.400zM7.500 14.500h9"/>'),
  watches:svg('<circle cx="12" cy="12" r="5.700"/><path d="M8.700 7.300L9.400 3h5.200l.700 4.300M8.700 16.700l.700 4.300h5.200l.700-4.300M12 9.200V12l1.800 1.300"/>'),
  sales:svg('<path d="M4 12.300V5a1 1 0 0 1 1-1h7.300l7.900 7.900a1.200 1.200 0 0 1 0 1.700l-6.600 6.600a1.200 1.200 0 0 1-1.700 0z"/><circle cx="8.400" cy="8.400" r="1.100"/>'),
  flights:svg('<path d="M12 3c-1 0-1.600 1-1.600 2.200V9.500L3.500 14v2l6.900-2v4l-2 1.500V21l3.600-1 3.600 1v-1.500l-2-1.500v-4l6.900 2v-2l-6.900-4.500V5.200C13.600 4 13 3 12 3z"/>'),
  convert:svg('<path d="M4 8.500h15M15 4.500l4 4-4 4M20 15.500H5M9 11.500l-4 4 4 4"/>'),
  saved:svg('<path d="M6.500 3.500h11v17L12 16.300 6.500 20.500z"/>'),
  search:svg('<circle cx="10.800" cy="10.800" r="6.300"/><path d="M15.600 15.600L20.500 20.500"/>'),
  plus:svg('<path d="M12 5v14M5 12h14"/>'),
  set:svg('<path d="M4 8h9M18.500 8H20M4 16h1.500M11 16h9"/><circle cx="15.700" cy="8" r="2.500"/><circle cx="8.300" cy="16" r="2.500"/>'),
  back:svg('<path d="M14.500 5l-7 7 7 7"/>'),
  camera:svg('<path d="M4 9a2 2 0 0 1 2-2h2.300l1.500-2.500h4.400L15.700 7H18a2 2 0 0 1 2 2v8.500a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.500"/>',22)};
const STAR='<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.500 3.500h11v17L12 16.300 6.500 20.500z" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linejoin="round"/></svg>';
const CHEV='<svg class="chev" width="8" height="14" viewBox="0 0 8 14" aria-hidden="true"><path d="M1 1l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const PLANE='<svg class="pl" width="11" height="11" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21 16v-2l-8-5V3.500a1.500 1.500 0 0 0-3 0V9l-8 5v2l8-2.500V19l-2 1.500V22l3.500-1 3.500 1v-1.500L13 19v-5.500z"/></svg>';
/* Drawn stand-ins for the few products with no photo, in the product's own colour. */
const BLANK={
  fragrance:'<svg class="blank" viewBox="0 0 60 80" aria-hidden="true"><rect x="22" y="4" width="16" height="14" rx="2" fill="#2a2a2c"/><rect x="26" y="18" width="8" height="6" fill="#9a9aa0"/><rect x="8" y="24" width="44" height="52" rx="6" fill="currentColor"/><path d="M14 30h7v40h-7z" fill="#fff" opacity=".28"/></svg>',
  watches:'<svg class="blank" viewBox="0 0 60 80" aria-hidden="true"><path d="M20 2h20l3 22H17zM17 56h26l-3 22H20z" fill="#3a3a3d"/><circle cx="30" cy="40" r="22" fill="#b9b9be"/><circle cx="30" cy="40" r="18" fill="currentColor"/><path d="M30 28v12l8 5" fill="none" stroke="#fff" stroke-width="2.500" stroke-linecap="round"/></svg>',
  drinks:'<svg class="blank" viewBox="0 0 60 80" aria-hidden="true"><path d="M16 8h28l4 7v52l-4 7H16l-4-7V15z" fill="currentColor"/><path d="M16 8h28v3H16zM16 71h28v3H16z" fill="#b9b9be"/><path d="M12 30h36v24H12z" fill="#fff" opacity=".88"/><path d="M17 15h6v52h-6z" fill="#fff" opacity=".22"/></svg>'};

/* ---------- photo tiles ---------- */
const BAD=new Set();
const small=(u,w)=>/^https:\/\/(cdn\.shopify|img\.secondvintage)\.com\//.test(u)?u.replace(/([?&](?:width|height)=)\d+/,'$1'+w):u;
function photo(p,kind,cls='',w=420,lazy=true){const u=okUrl(p.img),bg=/^#[0-9a-f]{6}$/i.test(p.imgBg||'')?p.imgBg:'',ok=u&&!BAD.has(u);
  return`<span class="ph ${cls}${ok&&bg?' tint':''}" style="--c:${okHex(p.color)}${ok&&bg?';background:'+bg:''}">${ok?`<img src="${esc(small(u,w))}" data-u="${esc(u)}" alt="" referrerpolicy="no-referrer" decoding="async"${lazy?' loading="lazy"':' fetchpriority="high"'}>`:''}${BLANK[kind]||BLANK.fragrance}</span>`}
document.addEventListener('error',e=>{const i=e.target;if(i.tagName==='IMG'&&i.dataset.u){BAD.add(i.dataset.u);const h=i.closest('.ph');if(h){h.classList.add('bad');h.classList.remove('tint');h.style.background=''}}},true);
/* One product: {w, id, p, brand, name, now, was, extra, meta, pct, ml} — brand, name, extra and meta are plain text. */
const href=t=>(t.w==='drinks'?'#d/':'#')+esc(t.id);
/* A section that calls it something else gives its own words: the button's name, then what is said when it goes on and off. */
const star=t=>`<button type="button" class="star" data-watch="${t.w}:${esc(t.id)}" aria-pressed="${!!t.p.fav}" aria-label="${MODS[t.w].says?MODS[t.w].says[0]:t.p.fav?'Stop watching':'Watch'} ${esc(t.name)}">${STAR}</button>`;
const price=t=>`<div class="pr"><b>${t.now==null?'<small>No price yet</small>':money(t.now)}</b>${t.was?`<s aria-label="usually ${esc(money(t.was))}">${money(t.was)}</s>`:''}</div>`;
const pctTag=t=>t.pct>=1?`<span class="pc">${t.pct}% off</span>`:'';
const opens=t=>`href="${href(t)}"${t.size!=null?` data-dsize="${esc(t.size)}" data-id="${esc(t.id)}" data-w="${t.w}"`:''}`;
/* Where today's price sits between the lowest and highest seen. The notch is the usual price. r = {now, lo, hi, usual, since}. */
const spread=r=>r&&r.now!=null&&r.hi-r.lo>Math.max(1,r.hi*.015);
const at=(r,v)=>Math.round(Math.min(1,Math.max(0,(v-r.lo)/(r.hi-r.lo)))*1000)/10;
/* In words, and whether to call it good. Honest about how little has been seen: "yet" and "since" always mean since tracking began. */
function verdict(r){if(!spread(r))return null;const u=r.usual,p=u?(u-r.now)/u:0;
  if(r.now<=r.lo+.01)return{t:'Lowest price yet',good:1};if(p>=.15)return{t:'Great price',good:1};if(p>=.05)return{t:'Good price',good:1};
  if(r.now>=r.hi-.01)return{t:'Highest price yet'};if(u&&p<-.03)return{t:'Dearer than usual'};return{t:'About the usual price'}}
const gauge=r=>{if(!spread(r))return'';const v=verdict(r);return`<span class="gauge${v.good?' good':''}" role="img" aria-label="${esc(v.t)}. Seen from ${esc(money(r.lo))} to ${esc(money(r.hi))}" style="--at:${at(r,r.now)}%${r.usual?`;--us:${at(r,r.usual)}%`:''}">${r.usual?'<i></i>':''}<b></b></span>`};
const gaugeBig=r=>{const v=verdict(r);if(!v)return'';const off=r.usual&&r.usual-r.now>=1?`${money(r.usual-r.now)} under the usual ${money(r.usual)}`:r.usual&&r.now-r.usual>=1?`${money(r.now-r.usual)} over the usual ${money(r.usual)}`:'';
  return`<section class="card verd"><h2 class="${v.good?'good':''}">${v.t}</h2>${off?`<p>${off}</p>`:''}${gauge(r)}<div class="ends"><span><b>${money(r.lo)}</b>Lowest</span><span><b>${money(r.hi)}</b>Highest</span></div><p class="fine">Best price at any store${r.since?` since ${esc(fmtD(r.since))}`:''}.${r.usual?' The notch is the usual price.':''}</p></section>`};
const tile=t=>`<div class="tile"><a ${opens(t)}>${photo(t.p,t.w)}<div class="tb"><div class="n">${esc(t.name)}</div><div class="b">${esc(t.brand)}</div>${price(t)}${t.pct>=1||t.range?`<div class="gl">${gauge(t.range)}${pctTag(t)}</div>`:''}<div class="m">${esc([t.sz,t.extra].filter(Boolean).join(' '))}${t.at?`<br>${esc(t.at)}`:''}</div>${t.flag?`<div class="m fl">${esc(t.flag)}</div>`:''}</div></a>${star(t)}</div>`;
/* One line per product, for comparing: the price column always lines up. */
const line=t=>`<a class="row li" ${opens(t)}>${photo(t.p,t.w,'th',200)}<div class="main"><div class="t">${esc(t.name)}</div><div class="s">${esc(t.brand)}</div><div class="s">${esc([[t.sz,t.extra].filter(Boolean).join(' '),t.at].filter(Boolean).join(', '))}</div></div><div class="end"><div class="p${t.now==null?' none':''}">${t.now==null?'No price':money(t.now)}</div>${t.pct>=1?`<div class="best">${t.pct}% off</div>`:t.flag?`<div class="s">${esc(t.flag)}</div>`:''}${gauge(t.range)}</div></a>`;
const lead=(t,k)=>`<a class="lead card" ${opens(t)}>${photo(t.p,t.w,'',900,false)}<div class="in">${k?`<div class="k">${esc(k)}</div>`:''}<h2>${esc(t.name)}</h2><div class="b">${esc([t.brand,t.sz,t.at].filter(Boolean).join(', '))}</div>${price(t)}<div class="gl">${gauge(t.range)}${pctTag(t)}</div></div></a>`;
/* Long lists draw 40 tiles at first; the button draws the rest. */
let ALL=false;const some=(a,f,cls)=>{const n=ALL||a.length<=48?a.length:40;return`<div class="${cls}">${a.slice(0,n).map(f).join('')}</div>${n<a.length?`<button type="button" class="btn line more" data-more>Show all ${a.length}</button>`:''}`};
const grid=a=>some(a,tile,'grid'),board=a=>some(a,line,'group');
const rail=a=>`<div class="rail">${a.map(tile).join('')}</div>`;

/* ---------- page furniture ---------- */
const TITLES={today:'Today',fragrance:'Fragrance',drinks:'Drinks',watches:'Watches',flights:'Flights',sales:'Sales',convert:'Convert',saved:'Saved'};
const head=(t,sub,add)=>`<div class="tbar"><span class="tt" aria-hidden="true">${esc(t)}</span><a class="ib" href="#search" aria-label="Search">${IC.search}</a>${add?`<a class="ib" href="#add" aria-label="Quick add">${IC.plus}</a>`:''}<button class="ib${tab==='saved'?' on':''}" type="button" data-go="saved" aria-label="Saved"${tab==='saved'?' aria-current="page"':''}>${IC.saved}</button><button class="ib" type="button" data-sheet="settings" aria-label="Settings">${IC.set}</button></div><div class="hdr"><h1>${esc(t)}</h1>${sub?`<p>${sub}</p>`:''}</div>`;
const seg=(attr,list,cur)=>`<div class="seg" role="group" aria-label="Show">${list.map(([k,l])=>`<button type="button" data-${attr}="${esc(k)}" aria-pressed="${k===cur}">${esc(l)}</button>`).join('')}</div>`;
const chips=(attr,list,cur,name)=>`<div class="tabs${name?' quiet':''}" role="group" aria-label="${esc(name||'Filter')}">${list.map(([k,l])=>`<button type="button" data-${attr}="${esc(k)}" aria-pressed="${k===cur}">${esc(l)}</button>`).join('')}</div>`;
const sorter=(sid,list,cur,left='',right='')=>`<div class="sortbar"><span id="count">${left}</span>${right}<select id="${sid}" aria-label="Sort by">${list.map(([k,l])=>`<option value="${k}"${k===cur?' selected':''}>${l}</option>`).join('')}</select></div>`;
const empty=(t,s,more='')=>`<div class="empty"><b>${esc(t)}</b>${esc(s)}${more}</div>`;
/* What a page shows before its prices are here: loading, or a way out if they can't be reached. */
const waiting=(url,what='prices')=>{const s=DATA.find(x=>x.url===url);return s&&s.fail&&!s.busy?empty(`Couldn't load ${what}`,'Check your connection, then try again.','<br><button type="button" class="btn" data-reload>Try again</button>'):empty('Loading '+what,'This takes a moment the first time.')};
const OPEN=new Set();
const acc=(k,t,body)=>`<details class="acc" data-acc="${k}"${OPEN.has(k)?' open':''}><summary>${esc(t)}</summary><div class="in">${body}</div></details>`;
document.addEventListener('toggle',e=>{const k=e.target.dataset&&e.target.dataset.acc;if(k)e.target.open?OPEN.add(k):OPEN.delete(k)},true);
const tabbar=()=>`<nav class="tabbar" aria-label="Sections">${TABS.filter(k=>k!=='saved').map(k=>`<button type="button" data-go="${k}"${tab===k?' aria-current="page"':''}>${IC[k]}<span>${TITLES[k]}</span></button>`).join('')}</nav>`;
const wrap=body=>`<div class="wrap home">${body}</div>${tabbar()}`;
const backLabel=()=>TITLES[tab];
const navBar=(right='')=>`<div class="nav"><a href="#" data-back>${IC.back}${esc(backLabel())}</a>${right}</div>`;

/* The one thing to do on a product page stays in reach at the bottom. */
const buyBar=(price,sub,url,label,at='')=>`<div class="buy"><div><b>${price}</b><span>${sub}</span></div>${url?`<a class="btn" href="${esc(url)}" target="_blank" rel="noopener" aria-label="${esc(label+' at '+at)}">${label}</a>`:''}</div>`;
/* The day most of a product's stores were read, so only the exceptions need to say when. */
const usualDay=ls=>{const c={};for(const l of ls)if(l.checked)c[l.checked]=(c[l.checked]||0)+1;return Object.keys(c).sort((a,b)=>c[b]-c[a]||(a<b?1:-1))[0]||''};

let TT=null;function toast(msg,undo){let t=$('#toast');if(!t){t=document.createElement('div');t.id='toast';t.setAttribute('role','status');document.body.appendChild(t)}
  t.innerHTML=`<span>${esc(msg)}</span>${undo?'<button type="button" id="tundo">Undo</button>':''}`;t.className='show';clearTimeout(TT);TT=setTimeout(()=>{t.className=''},undo?4200:2200);
  t.onclick=e=>{if(e.target.id==='tundo'){undo();t.className='';render()}}}

/* ---------- the price chart ---------- */
/* One bold line, the best price at any store, over quiet grey lines for each store. Drag along it to read a day. */
let SERIES=[],BEST=[];
const fmtBest=p=>`<b>${money(p.v)}</b><span>${esc(p.n)}, ${esc(fmtD(p.t))}</span>`;
/* Each day's lowest price, with every store holding its last known price until it changes. */
function bestOf(ser){const ts=[...new Set(ser.flatMap(x=>x.pts.map(p=>p.t)))].sort((a,b)=>a-b);return ts.map(t=>{let m=null;for(const x of ser){let q=null;for(const p of x.pts){if(p.t<=t)q=p;else break}if(q&&(!m||q.v<m.v))m={t,v:q.v,n:q.n||x.name}}return m}).filter(Boolean)}
let GEO=null;
function drawChart(){const s=$('#chart');if(!s)return;const W=s.clientWidth,H=s.clientHeight;if(!W||!H)return;const pts=SERIES.flatMap(x=>x.pts);GEO=null;
  if(!pts.length){s.innerHTML=`<text x="${W/2}" y="${H/2}" text-anchor="middle" fill="var(--muted)" font-size="15">No prices yet</text>`;return}
  const L=6,R=8,T=22,B=26,ts=pts.map(p=>p.t),t0=Math.min(...ts),t1=Math.max(...ts),bv=BEST.map(p=>p.v),cap=Math.max(...bv)*1.6;let v0=Math.min(...bv),v1=Math.min(cap,Math.max(...pts.map(p=>p.v)));const sp=Math.max(v1-v0,v1*.12,4);v0=Math.max(0,v0-sp*.12);v1=Math.max(v1,v0+sp);
  const X=t=>t1===t0?W-R:L+(t-t0)/(t1-t0)*(W-L-R),Y=v=>T+(1-(v-v0)/(v1-v0))*(H-T-B),n=v=>v.toFixed(1),path=ps=>ps.map((p,i)=>i?`H${n(X(p.t))}V${n(Y(p.v))}`:`M${n(X(p.t))} ${n(Y(p.v))}`).join('');
  let g=`<clipPath id="cc"><rect x="0" y="${T-8}" width="${W}" height="${H-B-T+14}"/></clipPath><g clip-path="url(#cc)">`;
  SERIES.forEach(x=>{if(x.pts.length>1)g+=`<path d="${path(x.pts)}" fill="none" stroke="var(--quiet)" stroke-width="1.5"/>`});
  if(BEST.length>1)g+=`<path d="${path(BEST)}V${H-B}H${n(X(BEST[0].t))}Z" fill="var(--brand)" opacity=".07"/><path d="${path(BEST)}" fill="none" stroke="var(--brand)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
  const e=BEST[BEST.length-1],lo=BEST.reduce((a,b)=>b.v<a.v?b:a),hi=BEST.reduce((a,b)=>b.v>a.v?b:a);
  g+=`</g><circle cx="${n(X(e.t))}" cy="${n(Y(e.v))}" r="5" fill="var(--brand)" stroke="var(--card)" stroke-width="2.5"/>`;
  const tag=(p,up)=>{const x=X(p.t),a=x<40?'start':x>W-40?'end':'middle';return`<text x="${n(a==='start'?L:a==='end'?W-R:x)}" y="${n(Y(p.v)+(up?-9:18))}" text-anchor="${a}" font-size="12" font-weight="600" fill="var(--muted)">${money0(p.v)}</text>`};
  if(hi.v-lo.v>.5)g+=tag(hi,1)+tag(lo,0);
  g+=`<text x="${L}" y="${H-4}" font-size="12" fill="var(--muted)">${fmtD(t0)}</text>`;if(t1!==t0)g+=`<text x="${W-R}" y="${H-4}" text-anchor="end" font-size="12" fill="var(--muted)">${fmtD(t1)}</text>`;
  g+=`<g id="cur-x" visibility="hidden"><line y1="${T-6}" y2="${H-B}" stroke="var(--ink)" stroke-width="1"/><circle r="5.5" fill="var(--brand)" stroke="var(--card)" stroke-width="2.5"/></g>`;
  s.innerHTML=g;GEO={X,Y,W}}
function scrub(e){const s=$('#chart'),r=$('#cread'),c=$('#cur-x');if(!GEO||!s||!r||!c||BEST.length<2)return;
  if(e.type!=='pointermove'&&e.type!=='pointerdown'){c.setAttribute('visibility','hidden');r.innerHTML=fmtBest(BEST[BEST.length-1]);return}
  const x=e.clientX-s.getBoundingClientRect().left;let p=BEST[0];for(const q of BEST)if(GEO.X(q.t)<=x+4)p=q;
  c.setAttribute('visibility','visible');const X=GEO.X(p.t).toFixed(1);c.firstChild.setAttribute('x1',X);c.firstChild.setAttribute('x2',X);c.lastChild.setAttribute('cx',X);c.lastChild.setAttribute('cy',GEO.Y(p.v).toFixed(1));r.innerHTML=fmtBest(p)}
['pointerdown','pointermove','pointerup','pointercancel','pointerout'].forEach(t=>document.addEventListener(t,e=>{if(e.target.closest&&e.target.closest('#fig'))scrub(e)}));
const ro=new ResizeObserver(drawChart);
const chart=(ser,label)=>{SERIES=ser;BEST=bestOf(ser);const one=BEST.length<2;return`<section class="card chartc"><h3>Price history</h3>${BEST.length?`<div class="cread" id="cread" aria-live="off">${fmtBest(BEST[BEST.length-1])}</div>`:''}${one&&BEST.length?'<p class="fine">The line starts once there is a second check.</p>':`<div class="chart" id="fig"><svg id="chart" role="img" aria-label="${esc(label)}${BEST.length?`. Now ${esc(money(BEST[BEST.length-1].v))}, lowest ${esc(money(Math.min(...BEST.map(p=>p.v))))}`:''}"></svg></div>${ser.length>1?'<p class="fine">The red line is the best price at any store. Grey lines are the stores.</p>':''}`}</section>`};

/* ---------- drawing the page ---------- */
let pending=false,shown='',enter='';const POS={};
const typing=()=>{const a=document.activeElement;return a&&a.closest&&a.closest('#app')&&(a.tagName==='TEXTAREA'||(a.tagName==='INPUT'&&!/^(checkbox|radio|file)$/.test(a.type)))};
function render(){if(typing()){pending=true;return}pending=false;const r=route();shown=r.page==='home'?'home:'+tab:r.page+':'+(r.id||'');
  const m=MODS[r.w];if(!m)return;/* saved prices can arrive before every script has run; the last one draws */
  $('#app').innerHTML=r.page==='home'?m.home():r.page==='item'?m.item(r.id):m[r.page]();
  if(enter){const w=$('#app>.wrap');if(w)w.classList.add(...enter.split(' '));enter=''}
  ro.disconnect();const f=$('#fig');if(f)ro.observe(f)}
document.addEventListener('focusout',()=>setTimeout(()=>{if(pending)render()},0));
let lastY=0;
addEventListener('scroll',()=>{const c=document.body.classList,y=Math.max(0,scrollY),end=y+innerHeight>document.documentElement.scrollHeight-60;c.toggle('scrolled',y>30);
  if(y<80||end||y<lastY-12)c.remove('tuck');else if(y>lastY+12)c.add('tuck');if(Math.abs(y-lastY)>12||y<80)lastY=y;if(shown.startsWith('home:')&&!route().id&&route().page==='home')POS[shown]=scrollY},{passive:true});
/* Opening a product: its photo grows out of the tile, and shrinks back into it on return. */
const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const phOf=k=>{const a=[...document.querySelectorAll('#app a[href]')].filter(x=>x.getAttribute('href')===k).map(x=>x.querySelector('.ph')).filter(Boolean);return a.find(x=>{const r=x.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight})};
let was=location.hash;
addEventListener('hashchange',()=>{const from=was,r=route();was=location.hash;closeZoom();document.activeElement&&document.activeElement.blur();Object.values(MODS).forEach(m=>m.leave&&m.leave(from.slice(1)));
  const go=()=>{render();scrollTo(0,r.page==='home'?POS['home:'+tab]||0:0)};
  if(document.startViewTransition&&!calm()){const out=r.page==='item'?phOf(location.hash):null;if(out)out.style.viewTransitionName='pic';
    const vt=document.startViewTransition(()=>{if(out)out.style.viewTransitionName='';go();if(r.page==='home'&&from){const b=phOf(from);if(b){b.style.viewTransitionName='pic';vt&&vt.finished.finally(()=>{b.style.viewTransitionName=''})}}});vt.finished.catch(()=>{});return}
  enter='enter';go()});

/* ---------- photo zoom ---------- */
function closeZoom(){const z=$('.zoom');if(z){z.remove();document.body.style.overflow=''}}
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeZoom()});

/* ---------- settings ---------- */
const SHEETS={settings:()=>`<h2>Settings</h2>
  <div class="row set"><div class="main"><div class="t">Prices in</div></div><select id="cur" aria-label="Currency">${CURS.filter(([c])=>c==='AUD'||Number(P.fx[c])>0).map(([c,n])=>`<option value="${c}"${c===curNow()?' selected':''}>${esc(n)}</option>`).join('')}</select></div>
  <div class="row set"><div class="main"><div class="t">Stores</div></div><select id="reg" aria-label="Which stores">${REG.map(([k,n])=>`<option value="${k}"${P.region===k?' selected':''}>${n}</option>`).join('')}</select></div>
  <div class="row set"><div class="main"><div class="t">Fragrance prices</div><div class="s">With or without delivery</div></div>${modePick()}</div>
  <button type="button" class="row" data-sheet="brands" style="width:100%;border-width:.5px 0 0;background:none;text-align:left"><span class="main"><span class="t">My brands</span><br><span class="s">Ranked first in Sales</span></span>${CHEV}</button>
  <button type="button" class="row" data-sheet="move" style="width:100%;border-width:.5px 0 0;background:none;text-align:left"><span class="main"><span class="t">Move saved things</span><br><span class="s">Copy them to a new Home Screen icon</span></span>${CHEV}</button>
  ${acc('how','How prices work',Object.values(MODS).map(m=>m.about?m.about():'').join(''))}
  <button type="button" class="btn" data-close style="margin-top:22px">Done</button>`};
const modePick=()=>`<div class="pick" role="group" aria-label="Fragrance price shown"><button type="button" data-mode="del" aria-pressed="${P.mode==='del'}">Delivered</button><button type="button" data-mode="list" aria-pressed="${P.mode==='list'}">Listed</button></div>`;
function sheet(k){let d=$('dialog.sheet');if(!d){d=document.createElement('dialog');d.className='sheet';document.body.appendChild(d);d.addEventListener('click',e=>{if(e.target===d||e.target.closest('[data-close]'))d.close()})}
  d.setAttribute('aria-label',{wfilter:'Filter watches',brands:'My brands',move:'Move saved things',flight:'Flights that day',sale:'Sale'}[k]||'Settings');d.innerHTML='<div class="grab" tabindex="-1" autofocus></div>'+SHEETS[k]();if(!d.open)d.showModal();d.scrollTop=0}

document.addEventListener('click',e=>{const q=s=>e.target.closest(s);let b;if(q('[data-reload]')){loadAll();render();return}if((b=q('[data-reg]'))){P.region=b.dataset.reg;ls('fpt-reg',P.region);render();return}if(q('[data-more]')){ALL=true;render();return}
  if(q('.seg button,.tabs button,.tabbar button'))ALL=false;
  if(q('.zoom')){closeZoom();return}
  if((b=q('[data-go]'))){if(tab===b.dataset.go&&route().page==='home'){scrollTo({top:0,behavior:calm()?'auto':'smooth'});return}{const a=TABS.indexOf(tab),z=TABS.indexOf(b.dataset.go);enter=z>a?'enter from-r':'enter from-l'}tab=b.dataset.go;ls('app-tab',tab);document.body.classList.remove('tuck');if(location.hash.slice(1)){location.hash='';return}render();scrollTo(0,POS['home:'+tab]||0);return}
  if((b=q('[data-sheet]'))){sheet(b.dataset.sheet);return}
  if((b=q('[data-mode]'))){P.mode=b.dataset.mode==='list'?'list':'del';ls('fpt-mode',P.mode);document.querySelectorAll('[data-mode]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.mode===P.mode));render();return}
  if((b=q('[data-watch]'))){const[w,i]=b.dataset.watch.split(':'),m=MODS[w],on=!m.watching(i);m.watch(i,on);b.setAttribute('aria-pressed',on);toast((m.says||['','Watching the price','Stopped watching'])[on?1:2],()=>m.watch(i,!on));if(route().w==='saved'||route().page==='item'||(route().w===w&&m.redraw&&m.redraw())){const y=scrollY;render();scrollTo(0,y)}return}
  if((b=q('[data-code]'))){const c=b.querySelector('.c'),done=t=>{c.textContent=t;setTimeout(()=>{c.textContent='Copy'},1600)};try{navigator.clipboard.writeText(b.dataset.code).then(()=>done('Copied'),()=>done('Hold to copy'))}catch(_){done('Hold to copy')}return}
  if((b=q('[data-dsize]')))MODS[b.dataset.w].pickSize(b.dataset.id,b.dataset.dsize);
  if((b=q('[data-zoom]'))){const r=route(),z=MODS[r.w].zoom(r.id);if(!z||!okUrl(z.p.img))return;const d=document.createElement('div');d.className='zoom';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-label','Photo');
    d.innerHTML=`<button class="x" aria-label="Close">×</button>${photo(z.p,r.w,'',900,false)}<div class="cap"><b>${esc(z.name)}</b>${esc(z.sub)}</div>`;document.body.appendChild(d);document.body.style.overflow='hidden';d.querySelector('.x').focus({preventScroll:true})}
});
document.addEventListener('change',e=>{if(e.target.id==='cur'){P.cur=e.target.value;ls('fpt-cur',P.cur);render()}if(e.target.id==='reg'){P.region=e.target.value;ls('fpt-reg',P.region);render()}});

/* ---------- data: always fresh from the network, with the last copy kept for offline ---------- */
const DATA=[];let offline=false;
const box=async()=>{try{return await caches.open('mega-data')}catch(e){return null}};
function source(url,old,take){DATA.push({url,old,take,ready:false})}
/* A stalled connection must never leave a page on "Loading" for good: each try gives up when nothing arrives for 15 seconds, then one more follows. */
async function grab(url){const ac=new AbortController();let t;const alive=()=>{clearTimeout(t);t=setTimeout(()=>ac.abort(),15e3)};alive();
  try{const r=await fetch(url+'?t='+Date.now(),{cache:'no-store',signal:ac.signal});if(!r.ok)throw new Error(r.status);const parts=[],rd=r.body.getReader();for(;;){const{done,value}=await rd.read();if(done)break;alive();parts.push(value)}
    const text=await new Blob(parts).text();return{text,data:JSON.parse(text)}}finally{clearTimeout(t)}}
async function load(s){if(s.busy)return;s.busy=true;try{await loadOne(s)}finally{s.busy=false;offline=DATA.some(x=>x.fail);render()}}
async function loadOne(s){const c=await Promise.race([box(),new Promise(r=>setTimeout(r,3e3,null))]);
  if(!s.ready&&c){const h=await c.match(s.url);if(h){try{s.take(await h.json());s.ready=true;render()}catch(e){}}}
  try{const got=await grab(s.url).catch(()=>grab(s.url));s.take(got.data);s.ready=true;s.fail=false;
    if(c)try{await c.put(s.url,new Response(got.text,{headers:{'Content-Type':'application/json'}}));if(s.old)localStorage.removeItem(s.old)}catch(e){}}
  catch(e){s.fail=true;if(!s.ready&&s.old){const d=jget(s.old,{});if(d.products){s.take(d);s.ready=true}}}}
const loadAll=()=>DATA.forEach(load);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')loadAll()});
const off=()=>offline?'<span class="off">Offline, showing the last prices</span>':'';

return{$,esc,ls,jget,num,okId,okUrl,okHex,tOf,fmtD,today,slug,fold,P,REG,REGS,money,money0,toAud,fromAud,curNow,MODS,SHEETS,route,id,on,IC,CHEV,PLANE,photo,tile,line,lead,grid,board,gauge,gaugeBig,verdict,rail,price,star,head,seg,chips,sorter,empty,waiting,acc,OPEN,wrap,navBar,buyBar,usualDay,backLabel,toast,chart,render,sheet,modePick,source,loadAll,off,get tab(){return tab},isTyping:typing}
})();
