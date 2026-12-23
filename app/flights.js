/* Flights: the watched trip, Melbourne and Auckland fares by day, and the cheapest out-and-back trips.
   Reads travel/data.json (written by the flight check) and shares its code in travel/lib/. */
(()=>{
const {$,esc,ls,jget,okUrl,money0,render,CHEV}=App;
let D=null,R=null,L=null,failed=false,pick=null;
Promise.all(['flights','pairs','links'].map(f=>import(`../travel/lib/${f}.js`))).then(m=>{L=Object.assign({},...m);render()}).catch(()=>{failed=true;render()});
const nights=(()=>{const v=jget('tvl-nights',{});return v.min>=1&&v.max>=v.min?v:{min:3,max:30}})();
const way={};/* which direction's calendar is showing, per route */
const ready=()=>!!(D&&R&&L);

const epoch=d=>Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8,10))/864e5;
const fromEpoch=n=>new Date(n*864e5).toISOString().slice(0,10);
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Melbourne'}).format(new Date());
const age=d=>epoch(today())-epoch(d.slice(0,10));
const ago=d=>{const n=age(d);return n<=0?'today':n===1?'yesterday':n+' days ago'};
const hm=m=>m==null?'':`${Math.floor(m/60)}h ${String(m%60).padStart(2,'0')}m`;
const day=d=>L.fmtDate(d);
const place=c=>R.places[c]||{label:c,q:c},label=c=>place(c).label;
const first=a=>String(a).split(/ and |, /)[0];
const short=n=>String(n||'').replace(/ International| Airport/g,'').trim();
const days=dir=>(D.days||{})[dir]||{};
const low=dir=>{const t=today();let m=null;for(const[d,x]of Object.entries(days(dir))){const f=d>t&&L.shown(x);if(f&&(!m||f.price<m.f.price))m={d,f,checked:x.checked}}return m};
const pairs=(a,b,limit)=>L.bestPairs(days(`${a}-${b}`),days(`${b}-${a}`),{minNights:nights.min,maxNights:nights.max,limit,roundTrips:(D.roundTrips||{})[`${a}-${b}`]||[],after:today()});
const priced=()=>R.pairs.filter(p=>low(`${p.a}-${p.b}`)||low(`${p.b}-${p.a}`));
const out=(u,text,cls='btn')=>`<a class="${cls}" href="${esc(u)}" target="_blank" rel="noopener">${text}</a>`;

/* ---------- a journey Ken has to make (routes.json "watches") ---------- */
const via=o=>o.stops===0?'Non-stop':'1 stop'+(o.via&&o.via.length?' in '+o.via.map(short).join(' and '):'');
const trips=()=>(R.watches||[]).filter(w=>w.date>=today()).map(w=>({w,rec:(D.watches||{})[w.id],left:epoch(w.date)-epoch(today())}));
const leftText=n=>n===0?'Today':n===1?'Tomorrow':`In ${n} days`;
function change(rec){const h=(rec.hist||[]).filter(x=>x.low!=null);if(rec.status!=='ok'||h.length<2)return'';const[p,q]=h.slice(-2),d=q.low-p.low;
  return d===0?`Same price as ${day(p.d)}`:`${d<0?'Down':'Up'} ${money0(Math.abs(d))} since ${day(p.d)}`}
const old=rec=>!!(rec&&rec.checked)&&age(rec.lastGood||rec.checked)>2;
function pass({w,rec,left},link){const o=rec&&rec.status!=='none'&&(rec.options||[])[0],tag=link?'button type="button" data-go="flights"':'div';
  return`<${tag} class="pass"><span class="k"><b>${esc(w.label)}</b><span>${leftText(left)}</span></span>
  <span class="legs"><span><b>${esc(w.from)}</b>${esc(label(w.from))}</span><span class="path"><i></i>${App.PLANE}<i></i></span><span><b>${esc(w.to)}</b>${esc(label(w.to))}</span></span>
  <span class="ft"><span>${esc(day(w.date))}<br>Land by ${esc(day(w.arriveBy))}</span><span class="amt">${o?money0(o.price):'No price'}<small${old(rec)?' class="old"':''}>${rec&&rec.checked?'checked '+ago(rec.lastGood||rec.checked):'not checked yet'}</small></span></span></${link?'button':'div'}>`}
/* The trade the list is really about: what the shorter non-stop flight costs on top of the cheapest one. */
function trade(os){const c=os[0],n=os.find(o=>o.stops===0);if(!c||!n||n===c||!c.mins||!n.mins||c.mins-n.mins<45)return'';
  return`<section class="card trade"><h2>${n.price>c.price?`Fly non-stop for ${money0(n.price-c.price)} more`:'Non-stop costs no more'}</h2><p>${esc(n.airlines)} gets there ${esc(hm(c.mins-n.mins))} sooner than the cheapest flight.</p></section>`}
/* One line per flight, like a departures board. The bar is the length of the journey. */
function board(os){const long=Math.max(...os.map(o=>o.mins||0)),low=Math.min(...os.map(o=>o.price));
  return`<div class="group fl">${os.map(o=>`<div class="row"><div class="main"><div class="t">${esc(o.dep)} <span class="ar">to</span> ${esc(o.arr)}${o.arrDate>o.depDate?`<sup>${esc(day(o.arrDate).slice(0,3))}</sup>`:''}</div><div class="s">${esc(o.airlines)}${o.nums&&o.nums.length?' '+esc(o.nums.join(' + ')):''}, ${esc(short(o.fromAirport))}</div>${o.mins?`<div class="dur"><i class="${o.stops?'stop':'non'}" style="width:${Math.round(o.mins/long*100)}%"></i></div>`:''}<div class="s">${esc(via(o))}${o.mins?', '+hm(o.mins):''}</div></div><div class="end"><div class="p">${money0(o.price)}</div>${o===os[0]&&o.price===low?'<div class="best">Cheapest</div>':''}</div></div>`).join('')}</div>`}
function trip(t){const{w,rec}=t;let h=pass(t);
  if(rec){if(rec.status==='error')h+=`<p class="note off">The last check didn't work: ${esc(rec.reason)}.</p>`;
    else if(rec.status==='none')h+=`<p class="note off">The last check found no flight landing by ${esc(day(w.arriveBy))}.</p>`;
}
  h+=out(L.googleUrl(place(w.from).q,place(w.to).q,w.date),'Check today\'s price');
  if(rec){const os=(rec.options||[]).slice(0,5);if(rec.status!=='none'&&os.length)h+=trade(os)+board(os);
    const c=change(rec),lows=(rec.hist||[]).filter(x=>x.low!=null).sort((a,b)=>a.low-b.low);
    h+=`<p class="fine">${[c,lows.length>1?`Lowest seen ${money0(lows[0].low)} on ${day(lows[0].d)}`:'','No budget airlines, up to 1 stop'].filter(Boolean).map(esc).join('. ')}.</p>`}
  return h}

/* ---------- one route ---------- */
function calendar(dir){const D1=days(dir),t=epoch(today()),last=Object.keys(D1).filter(d=>epoch(d)>t).sort().pop();if(!last)return App.empty('No prices yet','Nothing has been found this way.');
  const dates=Array.from({length:epoch(last)-t},(_,i)=>fromEpoch(t+1+i)),prices=dates.map(d=>L.shown(D1[d])).filter(Boolean).map(f=>f.price).sort((a,b)=>a-b);
  /* "Old" means older than the newest check of this route, so one late check doesn't fade the whole month. */
  const newest=dates.reduce((m,d)=>D1[d]&&D1[d].checked>m?D1[d].checked:m,'');
  const rank=p=>prices.length<2?0:prices.filter(x=>x<p).length/(prices.length-1);
  const cells=['M','T','W','T','F','S','S'].map(w=>`<span class="wd" aria-hidden="true">${w}</span>`);for(let i=(new Date(epoch(dates[0])*864e5).getUTCDay()+6)%7;i>0;i--)cells.push('<span></span>');
  for(const d of dates){const x=D1[d],f=L.shown(x),dn=+d.slice(8,10),n=dn===1||d===dates[0]?`${dn} ${day(d).slice(-3)}`:dn;
    if(!f){const why=x?'no flight on a full-service airline':'no price yet';cells.push(`<span class="cell none" role="img" aria-label="${esc(day(d))}: ${why}"><i>${n}</i><b>–</b></span>`);continue}
    const r=rank(f.price);cells.push(`<button type="button" class="cell${f.price===prices[0]?' lo':r<.34?' q1':r>=.75?' hi':' q2'}${epoch(newest)-epoch(x.checked)>2?' stale':''}" data-dir="${esc(dir)}" data-date="${esc(d)}" aria-label="${esc(day(d))}: ${money0(f.price)} on ${esc(f.airlines)}, checked ${esc(ago(x.checked))}"><i>${n}</i><b>${money0(f.price)}</b></button>`)}
  return`<div class="card calc"><div class="cal">${cells.join('')}</div><p class="fine">The greener the day, the cheaper. Tap one for its flights.</p></div>`}
function tripsList(a,b){const list=pairs(a,b,5),opts=sel=>Array.from({length:56},(_,i)=>i+1).map(n=>`<option value="${n}"${n===sel?' selected':''}>${n}</option>`).join('');
  return`<div class="sech"><h2>Cheapest trips</h2><span class="nights"><select id="nmin" aria-label="Fewest nights">${opts(nights.min)}</select> to <select id="nmax" aria-label="Most nights">${opts(nights.max)}</select> nights</span></div>
  <div class="group pairs">${list.map(p=>`<a class="row" href="${esc(L.googleUrl(p.outFlight.fromQ||place(a).q,p.outFlight.toQ||place(b).q,p.out,p.back))}" target="_blank" rel="noopener"><div class="main"><div class="t">${esc(day(p.out))} to ${esc(day(p.back))}</div><div class="s">${p.nights} night${p.nights===1?'':'s'}, ${esc(p.rt?p.rt.airlines+' return ticket':first(p.outFlight.airlines)===first(p.backFlight.airlines)?first(p.outFlight.airlines):`${first(p.outFlight.airlines)} out, ${first(p.backFlight.airlines)} back`)}</div></div><div class="end p">${money0(p.price)}</div>${CHEV}</a>`).join('')||'<p class="note">No trips of that length yet. Try a wider range.</p>'}</div>`}
function route(a,b){const k=`${a}-${b}`,i=way[k]||0,dir=i?`${b}-${a}`:k,p=pairs(a,b,1)[0],l=low(dir);
  return`${p?`<div class="fare"><div class="big">${money0(p.price)}</div><p>${esc(label(a))} and back, ${esc(day(p.out))} to ${esc(day(p.back))}, ${p.nights} night${p.nights===1?'':'s'}</p></div>`:''}
  ${App.seg('way',[[0,`To ${label(b)}`],[1,`To ${label(a)}`]],i).replace('class="seg"',`class="seg" data-route="${esc(k)}"`)}
  ${l?`<p class="note" style="margin:0 2px 12px">Cheapest one way is <b>${money0(l.f.price)}</b> on ${esc(day(l.d))} with ${esc(first(l.f.airlines))}.</p>`:''}${calendar(dir)}${tripsList(a,b)}`}
function sales(){const t=today(),best={};for(const s of((D.sales||{}).items||[])){if(s.ends&&s.ends<t||!okUrl(s.url))continue;const k=s.airline+(s.dir||s.title);if(!best[k]||s.price<best[k].price)best[k]=s}
  const xs=Object.values(best);return xs.length?`<div class="sech"><h2>Airline sales</h2></div><div class="group airsales">${xs.map(s=>`<a class="row" href="${esc(s.url)}" target="_blank" rel="noopener"><div class="main"><div class="t">${s.dir?s.dir.split('-').map(c=>esc(label(c))).join(' to '):esc(s.title)}</div><div class="s">${esc(s.airline)}${s.fare?', '+esc(s.fare)+' fare':''}${s.ends?', ends '+esc(day(s.ends)):''}</div></div>${s.price?`<div class="end p">${money0(s.price)}</div>`:''}${CHEV}</a>`).join('')}</div>`:''}
const routeRow=p=>{const a=low(`${p.a}-${p.b}`),b=low(`${p.b}-${p.a}`);return`<a class="row" href="#f/${esc(p.a)}-${esc(p.b)}"><div class="main"><div class="t">${esc(label(p.a))} and ${esc(label(p.b))}</div><div class="s">${[a&&money0(a.f.price)+' out',b&&money0(b.f.price)+' back'].filter(Boolean).join(', ')}, checked ${esc(ago([a,b].filter(Boolean).map(x=>x.checked).sort()[0]))}</div></div>${CHEV}</a>`};

function status(){const m=D.meta||{};if(App.off())return App.off();if(!m.lastRun)return'Not checked yet';const d=m.lastRun.slice(0,10),c=m.coverage||{},t='Prices checked '+esc(age(d)<2?ago(d):day(d));
  return age(d)>2?`<span class="off">${t}, ${age(d)} days ago</span>`:t+(m.searches>0&&!c.mainDaysFresh&&!c.otherDaysFresh?', <span class="off">found no new prices</span>':'')}
const waiting=()=>failed?App.empty("Couldn't load flights",'Check your connection and open the app again.'):App.empty('Loading flights','One moment.');
function home(){if(!ready())return App.wrap(App.head('Flights',App.off())+waiting());const[a,b]=R.main,more=priced();
  return App.wrap(App.head('Flights',status())+trips().map(trip).join('')+`<div class="sech"><h2>${esc(label(a))} and ${esc(label(b))}</h2></div>`+route(a,b)+sales()+(more.length?`<div class="sech"><h2>Other routes</h2></div><div class="group others">${more.map(routeRow).join('')}</div>`:''))}
function item(id){const[a,b]=id.split('-');if(!ready())return`<div class="wrap">${App.navBar()}${waiting()}</div>`;
  return`<div class="wrap">${App.navBar()}<div class="hdr"><h1>${esc(label(a))} and ${esc(label(b))}</h1></div>${route(a,b)}</div>`}

/* ---------- one day's flights ---------- */
function option(f){return f?`<div class="row"><div class="main"><div class="t">${esc(f.airlines)}</div><div class="s">${esc(f.dep)} to ${esc(f.arr)}${f.arrDate>f.depDate?' the next day':''}, ${esc(hm(f.mins))}<br>${esc(via(f))}${f.fromAirport&&f.toAirport?`. ${esc(short(f.fromAirport))} to ${esc(short(f.toAirport))}`:''}${f.operated?`<br>Flown by ${esc(f.operated)}`:''}${/Air New Zealand/.test(f.airlines)?'<br>May not include a checked bag':''}</div></div><div class="end p">${money0(f.price)}</div></div>`:''}
function hist(h){h=(h||[]).filter(x=>typeof x.a==='number');if(!h.length)return'';const p=[];if(h.length>1){const n=h[h.length-1],o=h[h.length-2],d=n.a-o.a;p.push(d?`${d<0?'Down':'Up'} ${money0(Math.abs(d))} since ${day(o.d)}`:`Same price as ${day(o.d)}`)}
  p.push(`Lowest seen ${money0(Math.min(...h.map(x=>x.a)))}`);return`<p class="note">${esc(p.join('. '))}.</p>`}
App.SHEETS.flight=()=>{const{dir,date}=pick,x=days(dir)[date],[a,b]=dir.split('-'),f=L.shown(x),from=(f&&f.fromQ)||place(a).q,to=(f&&f.toQ)||place(b).q,air=f&&L.airlineUrl(f.airlines);
  return`<h2>${esc(day(date))}</h2><p class="note" style="margin:0 0 14px">${esc(label(a))} to ${esc(label(b))}, checked ${esc(ago(x.checked))}</p><div class="group">${option(x.nonstop)}${option(x.onestop)}</div>${hist(x.hist)}
  <div style="margin-top:18px">${out(L.googleUrl(from,to,date),'Search on Google Flights')}${out(L.skyscannerUrl(from,to,date),'Skyscanner','btn line')}${air?out(air,esc(first(f.airlines)),'btn line'):''}</div>`};

App.on('flights','click',e=>{let b=e.target.closest('[data-date]');if(b){pick={dir:b.dataset.dir,date:b.dataset.date};App.sheet('flight');return}
  b=e.target.closest('[data-way]');if(b){way[b.parentElement.dataset.route]=+b.dataset.way;const y=scrollY;render();scrollTo(0,y)}});
App.on('flights','change',e=>{const k=e.target.id;if(k!=='nmin'&&k!=='nmax')return;const v=+e.target.value;if(k==='nmin'){nights.min=v;nights.max=Math.max(v,nights.max)}else{nights.max=v;nights.min=Math.min(v,nights.min)}ls('tvl-nights',JSON.stringify(nights));const y=scrollY;render();scrollTo(0,y)});
App.source('travel/data.json',null,d=>{if(d&&d.days)D=d});
App.source('travel/routes.json',null,d=>{if(d&&d.pairs)R=d});
App.MODS.flights={home,item,ready,trip:()=>ready()?trips().map(t=>pass(t,true)).join(''):'',
  about:()=>'<p class="note"><b>Flights.</b> One adult in economy. Budget airlines are left out, and so are flights with more than one stop. The cheapest fare may not include a checked bag.</p>',
  search(q){if(!ready())return[];const f=App.fold(q).trim(),[a,b]=R.main,hit=p=>App.fold(label(p.a)+' '+label(p.b)+' flights').includes(f);return f?[{a,b,main:1},...priced()].filter(hit).map(p=>p.main?`<button type="button" class="row" data-go="flights" style="width:100%;border-width:.5px 0 0;background:none;text-align:left"><span class="main t">${esc(label(a))} and ${esc(label(b))}</span>${CHEV}</button>`:routeRow(p)):[]}};
})();
