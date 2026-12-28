/* Today, Saved and Search: the pages that draw on every section. */
(()=>{
const {$,esc,ls,MODS,render}=App;
const {fragrance:F,drinks:R,sales:X,flights:Y,watches:W}=MODS;
const more=(t,go,l='See all')=>`<div class="sech"><h2>${esc(t)}</h2><button type="button" data-go="${go}">${l}</button></div>`;
/* The lead is the best saving on a full-size bottle with a photo: your watchlist first, and only where the delivered price is known if possible. */
function pickLead(fr){const ok=fr.filter(({d,t})=>d.ml>=30&&t.pct>=10&&d.p.img).sort((a,b)=>b.d.pct-a.d.pct),known=x=>!x.t.extra;
  return ok.find(x=>x.d.p.fav&&known(x))||ok.find(x=>x.d.p.kind!=='dupe'&&known(x))||ok[0]}
function today(){const date=new Date().toLocaleDateString('en-AU',{weekday:'long',day:'numeric',month:'long'});let h=App.head('Today',App.off()||esc(date));
  if(!F.ready()&&!R.ready())return App.wrap(h+App.waiting('data.json'));
  const fr=F.deals(),top=pickLead(fr),rest=fr.filter(x=>x!==top&&!x.d.p.fav&&x.d.ml>=30&&x.d.p.kind!=='dupe'&&x.t.pct>0).sort((a,b)=>b.d.pct-a.d.pct).slice(0,12).map(x=>x.t),dr=R.deals().slice(0,12);
  /* Ken's order: flights, then the big sales, then everything else. */
  h+=Y.trip();
  h+=X.band(true);const s=X.top(3);if(s.length)h+=X.rows(s);
  const mine=[...F.watched(),...R.watched()].filter(t=>t.now!=null).sort((a,b)=>b.pct-a.pct);
  if(mine.length)h+=more('Watching','saved',mine.length>3?`All ${mine.length}`:'See all')+App.board(mine.slice(0,3));
  const wt=W.priced();if(wt.length)h+=more('Watches','watches',wt.length>3?`All ${wt.length}`:'See all')+W.rows(wt.slice(0,3));
  if(top)h+=`<div class="sech"><h2>Best buy today</h2></div>`+App.lead(top.t);
  if(rest.length)h+=more('More fragrance deals','fragrance')+App.rail(rest);
  if(dr.length)h+=more('Drinks deals','drinks')+App.rail(dr);
  return App.wrap(h)}
const SECS=[['watch','Watching'],['own','Owned'],['want','Want'],['tried','Tried']];let sec=SECS.some(s=>s[0]===ls('fpt-mtab'))?ls('fpt-mtab'):'watch';
function saved(){let b;if(sec==='watch'){const f=F.watched(),d=R.watched(),w=W.watched();b=(f.length?(d.length||w.length?'<div class="sech" style="margin-top:6px"><h2>Fragrance</h2></div>':'')+App.board(f):'')+(d.length?`<div class="sech"${f.length?'':' style="margin-top:6px"'}><h2>Drinks</h2></div>`+App.board(d):'')+(w.length?`<div class="sech"${f.length||d.length?'':' style="margin-top:6px"'}><h2>Favourite watches</h2></div>`+W.rows(w):'')||App.empty('Nothing watched yet','Tap the bookmark on any fragrance, drink or watch to follow its price here.')}
  else b=F.collection(sec);
  return App.wrap(App.head('Saved','Kept on this phone',true)+App.seg('mt',SECS,sec)+b)}
App.on('saved','click',e=>{const m=e.target.closest('[data-mt]');if(m){sec=m.dataset.mt;ls('fpt-mtab',sec);render();scrollTo(0,0)}});
let q='';
function results(){const t=q.trim();if(!t){const r=F.recent();return r.length?'<div class="sech" style="margin-top:22px"><h2>Seen lately</h2></div>'+App.board(r):''}
  const f=F.search(t),a=f.filter(x=>!x.dupe).map(x=>x.t),b=f.filter(x=>x.dupe).map(x=>x.t),d=R.search(t),s=X.search(t),y=Y.search(t),w=W.search(t),sect=(n,x,h)=>x.length?`<div class="sech" style="margin-top:28px"><h2>${n}</h2><span class="s">${x.length}</span></div>${h}`:'';
  return sect('Fragrances',a,App.board(a.slice(0,30)))+sect('Drinks',d,App.board(d))+sect('Watches',w,W.rows(w))+sect('Flights',y,'<div class="group">'+y.join('')+'</div>')+sect('Dupes',b,App.board(b.slice(0,30)))+sect('Sales',s,X.rows(s))||App.empty('No matches','Check the spelling, or add a fragrance yourself.','<br><a class="btn" href="#add">Add a fragrance</a>')}
const search=()=>`<div class="wrap">${App.navBar()}<div class="search" style="margin-top:8px">${App.IC.search}<input class="find" id="find" type="search" placeholder="Fragrances, drinks, watches, cities" aria-label="Search everything" value="${esc(q)}" autocomplete="off" enterkeyhint="search"></div><div id="res">${results()}</div></div>`;
App.on('search','input',e=>{if(e.target.id==='find'){q=e.target.value;$('#res').innerHTML=results()}});
addEventListener('hashchange',()=>{if(location.hash==='#search')setTimeout(()=>{const i=$('#find');if(i)i.focus({preventScroll:true})},60)});
MODS.today={home:today};MODS.saved={home:saved};MODS.search={search,leave(){if(!location.hash.slice(1))q=''}};
render();App.loadAll();
if('serviceWorker'in navigator){const had=!!navigator.serviceWorker.controller;let done=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had&&!done&&!App.isTyping()){done=true;location.reload()}});
  addEventListener('load',()=>navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>{r.update();document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')r.update()})}).catch(()=>{}))}
})();
