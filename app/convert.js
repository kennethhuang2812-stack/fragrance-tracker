/* Convert: what a price from another country really costs once Wise and card fees are added.
   The sums, the card list and the saved rates come from Ken's price calculator. */
(()=>{
const {$,esc,ls,jget,render}=App;
const COUNTRIES=[["NZD","New Zealand"],["AUD","Australia"],["USD","United States"],["GBP","United Kingdom"],["EUR","Eurozone"],["CAD","Canada"],["SGD","Singapore"],["JPY","Japan"],["HKD","Hong Kong"],["CHF","Switzerland"],["CNY","China"],["INR","India"]];
const NAME=Object.fromEntries(COUNTRIES);
const CARDS=[["Kiwibank credit or debit",1.85],["ANZ NZ personal credit",0],["ANZ NZ debit",1.3],["ASB personal Visa credit",0],["ASB Visa Debit",2.1],["BNZ credit or debit",2.25],["Westpac NZ Fee Free Mastercard",0],["Westpac NZ other personal",1.83],["American Express NZ",2.5],["Wise debit card (about 0.4 to 0.7%)",0.6]];
// Offline fallback, captured 21 December 2026. Units of each currency per 1 USD.
const SNAP_DATE="21 December 2026";
const SNAP_RATES={USD:1,NZD:1.866959,AUD:1.546979,GBP:0.782327,EUR:0.936057,CAD:1.441632,SGD:1.302168,JPY:161.649079,HKD:7.835264,CHF:0.868417,CNY:6.708389,INR:92.585127};
// Wise fee per pair: [fixed fee in the sending currency, share of the amount sent].
const SNAP_FEES={"NZDAUD":[1.341,0.002494],"NZDUSD":[2.082,0.002892],"NZDGBP":[1.192,0.002990],"NZDEUR":[1.141,0.002594],"NZDCAD":[1.691,0.002494],"NZDSGD":[1.991,0.002694],"NZDJPY":[3.022,0.003290],"NZDHKD":[1.462,0.002890],"NZDCHF":[2.371,0.002496],"NZDCNY":[5.933,0.008135],"NZDINR":[1.393,0.003883],"AUDNZD":[1.334,0.003289],"AUDUSD":[1.668,0.003387],"AUDGBP":[0.851,0.003485],"AUDEUR":[0.807,0.003090],"AUDCAD":[1.353,0.002992],"AUDSGD":[1.651,0.003188],"AUDJPY":[2.562,0.003784],"AUDHKD":[1.127,0.003389],"AUDCHF":[1.993,0.002992],"AUDCNY":[4.748,0.008625],"AUDINR":[0.993,0.004378],"USDNZD":[7.340,0.003088],"USDAUD":[7.142,0.002789],"USDGBP":[7.008,0.003287],"USDEUR":[6.981,0.002890],"USDCAD":[7.362,0.002789],"USDSGD":[7.570,0.002987],"USDJPY":[8.086,0.003586],"USDHKD":[7.209,0.003189],"USDCHF":[7.882,0.002789],"USDCNY":[9.488,0.008429],"USDINR":[7.082,0.004185],"GBPNZD":[0.787,0.003486],"GBPAUD":[0.622,0.003187],"GBPUSD":[1.009,0.003585],"GBPEUR":[0.513,0.003292],"GBPCAD":[0.802,0.003187],"GBPSGD":[0.956,0.003386],"GBPJPY":[1.485,0.003988],"GBPHKD":[0.679,0.003585],"GBPCHF":[1.152,0.003187],"GBPCNY":[2.489,0.008821],"GBPINR":[0.586,0.004575],"EURNZD":[1.272,0.004582],"EURAUD":[1.072,0.004283],"EURUSD":[1.532,0.004678],"EURGBP":[0.972,0.004782],"EURCAD":[1.292,0.004283],"EURSGD":[1.452,0.004483],"EURJPY":[2.073,0.005073],"EURHKD":[1.132,0.004682],"EURCHF":[1.682,0.004283],"EURCNY":[3.300,0.009904],"EURINR":[1.043,0.005671],"CADNZD":[2.360,0.004678],"CADAUD":[2.075,0.004381],"CADUSD":[2.624,0.004777],"CADGBP":[1.909,0.004875],"CADEUR":[1.870,0.004478],"CADSGD":[2.655,0.004581],"CADJPY":[3.553,0.005174],"CADHKD":[2.164,0.004777],"CADCHF":[2.975,0.004381],"CADCNY":[5.540,0.009997],"CADINR":[2.033,0.005762],"SGDNZD":[1.135,0.002195],"SGDAUD":[0.846,0.001900],"SGDUSD":[1.471,0.002297],"SGDGBP":[0.647,0.002392],"SGDEUR":[0.612,0.001998],"SGDCAD":[1.116,0.001897],"SGDJPY":[2.456,0.002694],"SGDHKD":[0.931,0.002297],"SGDCHF":[1.786,0.001897],"SGDCNY":[3.922,0.007542],"SGDINR":[0.732,0.003292],"JPYNZD":[222.207,0.007149],"JPYAUD":[197.332,0.006853],"JPYUSD":[262.457,0.007250],"JPYGBP":[186.790,0.007346],"JPYEUR":[182.624,0.006951],"JPYCAD":[223.332,0.006853],"JPYSGD":[244.957,0.007048],"JPYHKD":[203.499,0.007247],"JPYCHF":[280.291,0.006855],"JPYCNY":[597.540,0.012442],"JPYINR":[206.499,0.008229],"HKDNZD":[10.091,0.004183],"HKDAUD":[8.361,0.003885],"HKDUSD":[11.938,0.004281],"HKDGBP":[7.345,0.004381],"HKDEUR":[7.137,0.003984],"HKDCAD":[10.081,0.003885],"HKDSGD":[11.794,0.004083],"HKDJPY":[17.665,0.004678],"HKDCHF":[13.770,0.003885],"HKDCNY":[26.962,0.009509],"HKDINR":[7.927,0.005272],"CHFNZD":[1.608,0.002494],"CHFAUD":[1.386,0.002194],"CHFUSD":[1.798,0.002597],"CHFGBP":[1.219,0.002696],"CHFEUR":[1.206,0.002297],"CHFCAD":[1.556,0.002194],"CHFSGD":[1.817,0.002396],"CHFJPY":[2.462,0.002991],"CHFHKD":[1.438,0.002597],"CHFCNY":[3.391,0.007841],"CHFINR":[1.286,0.003587],"CNYNZD":[21.751,0.006063],"CNYAUD":[20.374,0.005767],"CNYUSD":[23.769,0.006162],"CNYGBP":[19.699,0.006260],"CNYEUR":[19.453,0.005865],"CNYCAD":[22.144,0.005767],"CNYSGD":[23.752,0.005964],"CNYJPY":[26.636,0.006557],"CNYHKD":[21.060,0.006162],"CNYCHF":[26.334,0.005766],"CNYINR":[20.020,0.007148]};
const money=(n,c)=>new Intl.NumberFormat('en-GB',{style:'currency',currency:c}).format(n);
const set=(k,v)=>ls(k,JSON.stringify(v));
const pctText=n=>+n.toFixed(2)+'%',HOUR=36e5;
let rates=SNAP_RATES,ratesAt=null,live=false,liveFees=jget('rpc-fees',{});const tried=new Set();

/* ---------- Calculation ---------- */
const convert=(amount,from,to,r=rates)=>amount/r[from]*r[to];
// Wise takes its fee out of the amount sent, so sent = needed + fixed + share*sent.
function wiseCost(needed,fee){const sent=(needed+fee[0])/(1-fee[1]);return{total:sent,fee:sent-needed}}
// A surcharge is added by the shop first; the card's currency fee then applies to all of it.
function cardCost(needed,surchargePct,fxPct){const surcharge=needed*surchargePct/100,fx=(needed+surcharge)*fxPct/100;return{total:needed+surcharge+fx,surcharge,fx}}
function feeFor(from,to){const l=liveFees[from+to];return l&&Date.now()-l.at<24*HOUR?l.fee:SNAP_FEES[from+to]||null}
function quote(price,from,home,opt){
  const needed=convert(price,from,home),same=from===home,fee=same?[0,0]:feeFor(home,from);
  return{needed,same,wise:fee&&(needed>0?wiseCost(needed,fee):{total:0,fee:0}),card:cardCost(needed,opt.surcharge,same?0:opt.cardFee)};
}
function choose(q,pay){
  if(pay==="card")return"card";
  if(pay==="wise")return q.wise?"wise":null;
  return q.wise&&q.wise.total<=q.card.total?"wise":"card";
}

/* ---------- live rates and fees ---------- */
async function getJSON(url){const r=await fetch(url,{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error("HTTP "+r.status);return r.json()}
async function loadRates(force){
  const c=jget("rpc-rates",{});
  if(!force&&c.rates&&Date.now()-c.got<6*HOUR){rates=c.rates;ratesAt=c.at;live=true;return}
  try{
    const d=await getJSON("https://open.er-api.com/v6/latest/USD");
    if(d.result!=="success"||!COUNTRIES.every(([k])=>d.rates[k]>0))throw Error("Incomplete rates");
    rates=Object.fromEntries(COUNTRIES.map(([k])=>[k,d.rates[k]]));ratesAt=d.time_last_update_unix*1000;live=true;
    set("rpc-rates",{rates,at:ratesAt,got:Date.now()});
  }catch{if(c.rates){rates=c.rates;ratesAt=c.at}live=false}
}
async function loadFee(from,to){
  const key=from+to,l=liveFees[key];
  if(from===to||tried.has(key)||!SNAP_FEES[key]||(l&&Date.now()-l.at<12*HOUR))return;
  tried.add(key);
  try{
    const pts=await Promise.all([200,5000].map(async n=>{
      const amt=Math.round(convert(n,"NZD",from));
      const d=await getJSON(`https://api.wise.com/v3/comparisons/?sourceCurrency=${from}&targetCurrency=${to}&sendAmount=${amt}`);
      return[amt,d.providers.find(p=>p.alias==="wise").quotes[0].fee];
    }));
    const share=(pts[1][1]-pts[0][1])/(pts[1][0]-pts[0][0]),fixed=pts[0][1]-share*pts[0][0];
    if(!(share>=0&&share<.2&&isFinite(fixed)))throw Error("Unexpected fee");
    liveFees[key]={fee:[fixed,share],at:Date.now()};set("rpc-fees",liveFees);
  }catch{/* keep the saved fee; the status line says so */}
}
let timer;
function queueFees(){clearTimeout(timer);timer=setTimeout(async()=>{const s=state,ps=[[s.home,s.a.c],[s.home,s.b.c],...(view==='all'?COUNTRIES.map(([k])=>[k,s.wCountry]):[])];
  for(let i=0;i<ps.length;i+=4){await Promise.all(ps.slice(i,i+4).map(p=>loadFee(...p)));draw()}},400)}
/* Rates are only fetched once the tab is opened, then again when they are 6 hours old. */
let asked=0;function wake(){if(Date.now()-asked<6*HOUR)return;asked=Date.now();loadRates().then(()=>{draw();queueFees()})}

/* ---------- what's typed in ---------- */
const DEFAULTS={home:'NZD',preset:'0',cardFee:'1.85',surcharge:'0',item:'',pay:'best',wPrice:'100',wCountry:'USD'},SIDE={price:'',ship:'',tax:''};
const saved=jget('rpc-state',{}),state={...DEFAULTS,...saved,a:{c:'NZD',...SIDE,...saved.a},b:{c:'AUD',...SIDE,...saved.b}};
let view=ls('rpc-view')==='all'?'all':'two';
const num=v=>{const n=parseFloat(v);return n>0?n:0};
const opt=()=>({cardFee:num(state.cardFee),surcharge:num(state.surcharge)});
const countries=sel=>COUNTRIES.map(([c,n])=>`<option value="${c}"${c===sel?' selected':''}>${n} (${c})</option>`).join('');
const field=(l,id,v,ph='')=>`<label class="sf"><span>${l}</span><input id="cv-${id}" type="number" min="0" step="any" inputmode="decimal" value="${esc(v)}" placeholder="${ph}"></label>`;
const select=(l,id,o)=>`<label class="sf"><span>${l}</span><select id="cv-${id}">${o}</select></label>`;

function side(k){const s=state[k],base=num(s.price)+num(s.ship),tax=base*num(s.tax)/100,q=quote(base+tax,s.c,state.home,opt()),method=choose(q,state.pay);return{s,base,tax,q,method,total:method?q[method].total:null,ok:num(s.price)>0}}
const line=(a,b,c='')=>`<div class="ln ${c}"><span>${a}</span><span>${b}</span></div>`;
/* Every cent between the shelf price and what leaves the account, in the order it's added. */
function sideOut(r,cheap){const h=state.home,{q,s}=r;if(!r.ok)return'';if(r.total===null)return`<p class="note">Wise can't send from ${NAME[h]}. Choose Card instead.</p>`;
  const w=q.wise,same=q.same;
  return`<details><summary><span>Costs you${same?'':r.method==='card'?' by card':' with Wise'}</span><b${cheap?' class="good"':''}>${money(r.total,h)}</b></summary>${line('Price and shipping',money(r.base,s.c))}${r.tax?line('Tax added',money(r.tax,s.c)):''}${same?'':line('At the mid-market rate',money(q.needed,h))}
  ${w&&!same?line('Wise fee',money(w.fee,h))+line('Total with Wise',money(w.total,h),'sum'):''}${same?'':line(`Card currency fee, ${pctText(num(state.cardFee))}`,money(q.card.fx,h))}${q.card.surcharge?line(`Shop surcharge, ${pctText(num(state.surcharge))}`,money(q.card.surcharge,h)):''}${line('Total by card',money(q.card.total,h),'sum')}</details>`}
const cheaper=(a,b)=>a.ok&&b.ok&&a.total!==null&&b.total!==null&&Math.abs(a.total-b.total)>=.005*Math.min(a.total,b.total)?(a.total<b.total?'a':'b'):'';
function verdict(a,b){const h=state.home,item=esc(state.item.trim()||'It');
  if(!a.ok||!b.ok)return`<h2>Where is it cheaper?</h2><p>Type the price in ${a.ok?NAME[b.s.c]:b.ok?NAME[a.s.c]:'each country'} below.</p>`;
  if(a.total===null||b.total===null)return'<h2>Choose Card to compare these two</h2>';
  const d=Math.abs(a.total-b.total),lo=a.total<b.total?a:b,hi=lo===a?b:a,top=hi.total;
  const bar=r=>`<span class="vs${r===lo?' on':''}"><i style="width:${(r.total/top*100).toFixed(1)}%"></i><span>${NAME[r.s.c]}</span><b>${money(r.total,h)}</b></span>`;
  if(!cheaper(a,b))return`<h2>About the same in both</h2><p>${item} costs ${money(a.total,h)} or ${money(b.total,h)}, fees included.</p>`;
  return`<h2>Buy it in ${NAME[lo.s.c]}, save <em>${money(d,h)}</em></h2><div class="bars">${bar(lo)}${bar(hi)}</div><p>${item} with every fee included.${lo.q.needed>hi.q.needed?' Before fees, it looked cheaper in the other country.':''}</p>`}
function world(){const p=num(state.wPrice),from=state.wCountry,all=COUNTRIES.slice().sort((x,y)=>(y[0]===state.home)-(x[0]===state.home));return`<div class="group">${all.map(([c,n])=>{const q=quote(p,from,c,opt()),w=q.wise,m=choose(q,'best');
  return`<div class="row"><span class="cc">${c}</span><div class="main"><div class="t">${n}${c===state.home?' <span class="tag">You</span>':''}</div><div class="s">${q.same?'No conversion':`${money(q.needed,c)} before fees`}</div></div><div class="end"><div class="p">${money(q[m].total,c)}</div><div class="s">${q.same?'by card':m==='wise'?'with Wise':'by card'}</div></div></div>`}).join('')}</div>`}
function status(){const when=ratesAt?new Date(ratesAt).toLocaleString('en-AU',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}):SNAP_DATE;return live?`Exchange rates from ${esc(when)}`:`Saved exchange rates from ${esc(when)}`}
function feeNote(){const need=[[state.home,state.a.c],[state.home,state.b.c]].filter(([x,y])=>x!==y&&SNAP_FEES[x+y]);return need.every(([x,y])=>{const l=liveFees[x+y];return l&&Date.now()-l.at<24*HOUR})?'':` Wise fees are saved ones from ${SNAP_DATE}.`}

/* Typing only redraws the answers, so the keyboard stays up. */
function draw(){const st=$('#cv-status');if(!st)return;st.innerHTML=status();$('#cv-fee').textContent=feeNote();
  if(view==='two'){const a=side('a'),b=side('b');$('#cv-verdict').innerHTML=verdict(a,b);const ch=cheaper(a,b);['a','b'].forEach((k,i)=>{const el=$(`#cv-${k}-out`),open=el.querySelector('details[open]');el.innerHTML=sideOut(i?b:a,ch===k);if(open&&el.querySelector('details'))el.querySelector('details').open=true})}
  else $('#cv-world').innerHTML=world();$('#cv-card').textContent=cardLine()}
const cardLine=()=>`From ${NAME[state.home]}, ${pctText(num(state.cardFee))} card fee`;
/* The two prices are the page: country on the left, a big number on the right. Shipping and tax stay tucked away until needed. */
const pick=(id,c)=>`<label class="cpick"><span class="cc">${c}</span><span class="nm">${NAME[c]}</span>${App.CHEV}<select id="cv-${id}" aria-label="Country">${countries(c)}</select></label>`;
const amount=(id,v,c)=>`<input class="amount" id="cv-${id}" type="number" min="0" step="any" inputmode="decimal" value="${esc(v)}" placeholder="0" aria-label="Price in ${NAME[c]}">`;
const sideForm=k=>{const s=state[k],xs=num(s.ship)||num(s.tax),a=side('a'),b=side('b');return`<section class="card cside"><div class="crow">${pick(k+'-c',s.c)}${amount(k+'-price',s.price,s.c)}</div>
  <div id="cv-${k}-out">${sideOut(k==='a'?a:b,cheaper(a,b)===k)}</div>
  <details class="xtra" data-acc="cvx${k}"${xs||App.OPEN.has('cvx'+k)?' open':''}><summary>Shipping and tax</summary><div class="sf2">${field('Shipping',k+'-ship',s.ship,'0')}${field('Tax or duty, %',k+'-tax',s.tax,'0')}</div></details></section>`};
function home(){setTimeout(wake,0);const cardForm=select('You pay from','home',countries(state.home))+select('Your card','preset',CARDS.map(([n,f],i)=>`<option value="${i}"${String(i)===state.preset?' selected':''}>${n}${n.startsWith('Wise')?'':', '+f+'%'}</option>`).join('')+`<option value="custom"${state.preset==='custom'?' selected':''}>Other card</option>`)+`<div class="sf2">${field('Card currency fee, %','cardFee',state.cardFee)}${field("Shop's card surcharge, %",'surcharge',state.surcharge)}</div>`;
  return App.wrap(App.head('Convert','<span id="cv-status">'+status()+'</span>')+App.seg('cv',[['two','Compare two'],['all','Everywhere']],view)+
  
  (view==='two'?`<div class="verdict" id="cv-verdict" aria-live="polite">${verdict(side('a'),side('b'))}</div>${sideForm('a')}${sideForm('b')}
  ${select('Pay with','pay',[['best','Whichever costs less'],['wise','Wise or bank transfer'],['card','Card']].map(([k,n])=>`<option value="${k}"${k===state.pay?' selected':''}>${n}</option>`).join('')).replace('class="sf"','class="sf paysel"')}`
  :`<section class="card cside"><div class="crow">${pick('wCountry',state.wCountry)}${amount('wPrice',state.wPrice,state.wCountry)}</div></section><div id="cv-world">${world()}</div>`)+
  `<details class="acc cvcard" data-acc="cvcard"${App.OPEN.has('cvcard')?' open':''}><summary><span id="cv-card">${cardLine()}</span></summary><div class="in">${cardForm}${view==='two'?`<label class="sf"><span>Name the item</span><input id="cv-item" type="text" maxlength="80" value="${esc(state.item)}" placeholder="Headphones, a bag, a watch"></label>`:''}</div></details>`+
  `<p class="fine">${view==='two'?"Many shops only take cards, so choose Card if that's your only option. US and Canadian shelf prices usually leave out sales tax. ":''}These are estimates.<span id="cv-fee">${feeNote()}</span> Check <a href="https://wise.com/nz/pricing/" target="_blank" rel="noopener"><u>Wise</u></a> and your card's terms before you pay. <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener"><u>Rates By Exchange Rate API</u></a>.</p>`)}

App.on('convert','click',e=>{const b=e.target.closest('[data-cv]');if(b){view=b.dataset.cv;ls('rpc-view',view);render();scrollTo(0,0);queueFees()}});
App.on('convert','input',e=>{const id=(e.target.id||'').replace(/^cv-/,'');if(id===e.target.id)return;
  if(/^[ab]-/.test(id))state[id[0]][id.slice(2)]=e.target.value;else state[id]=e.target.value;
  if(id==='preset'&&CARDS[state.preset])$('#cv-cardFee').value=state.cardFee=String(CARDS[state.preset][1]);
  if(id==='cardFee')$('#cv-preset').value=state.preset='custom';
  set('rpc-state',state);if(/-c$|wCountry/.test(id)){document.activeElement.blur();render()}else draw();if(/home|-c$|wCountry/.test(id))queueFees()});
App.MODS.convert={home,about:()=>'<p class="note"><b>Convert.</b> Wise fees come from its public comparison service. Card totals start from the mid-market rate, and Visa and Mastercard set their own, which can differ a little. Card fees are from <a href="https://www.moneyhub.co.nz/best-credit-card-overseas-fees.html" target="_blank" rel="noopener"><u>MoneyHub NZ</u></a>, read December 2026.</p>'};
})();
