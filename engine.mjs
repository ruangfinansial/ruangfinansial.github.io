// V1.3: actual cash ledger, recurring estimates and separate month-end projection.
export const MAX=999_999_999_999;
export const id=()=>crypto.randomUUID(), clone=o=>structuredClone(o);
export const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Makassar',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export const monthOf=d=>d.slice(0,7);
export function monthOK(m){return typeof m==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(m)&&+m.slice(0,4)>=1900&&+m.slice(0,4)<=9998}
export function days(m){if(!monthOK(m))throw Error('Bulan tidak valid');const [y,n]=m.split('-').map(Number);return new Date(Date.UTC(y,n,0)).getUTCDate()}
export function dateOK(d){return typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&monthOK(monthOf(d))&&+d.slice(8)>=1&&+d.slice(8)<=days(monthOf(d))}
export const monthEnd=m=>m+'-'+String(days(m)).padStart(2,'0');
export function nextMonth(m,n=1){if(!monthOK(m))throw Error('Bulan tidak valid');let [y,k]=m.split('-').map(Number),v=new Date(Date.UTC(y,k-1+n,1)).toISOString().slice(0,7);if(!monthOK(v))throw Error('Bulan di luar rentang');return v}
export function addDays(d,n){if(!dateOK(d))throw Error('Tanggal tidak valid');let t=new Date(d+'T00:00:00Z');t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10)}
export const rp=x=>'Rp'+new Intl.NumberFormat('id-ID',{maximumFractionDigits:0}).format(x);
export const MODES={daily:'Harian',weekly:'Mingguan',monthly:'Bulanan',flex:'Fleksibel'};
export function money(x,optional=false,signed=false){if(optional&&x===null)return x;if(!Number.isSafeInteger(x)||Math.abs(x)>MAX||(!signed&&x<0))throw Error('Nominal harus Rupiah bulat (maks. 999.999.999.999)');return x}
export function parseAmount(v,optional=false,signed=false){let s=String(v??'').trim().replace(/^Rp\s*/i,'');if(!s&&optional)return null;let neg=s.startsWith('-');if(neg&&!signed)throw Error('Nominal tidak boleh negatif');let a=neg?s.slice(1):s;if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(a))throw Error('Masukkan Rupiah bulat, contoh 250000 atau 250.000');return money(Number((neg?'-':'')+a.replaceAll('.','')),optional,signed)}
export function sum(a){let n=0;for(let x of a){if(!Number.isSafeInteger(x)||!Number.isSafeInteger(n+x))throw Error('Total melampaui batas aman');n+=x}return n}
function name(v){if(typeof v!=='string'||!v.trim()||v.trim().length>100)throw Error('Nama harus 1–100 karakter');return v.trim()}
export function blank(){return {schema:2,rev:0,categories:[],tx:[],balanceEvents:[],settings:{pin:null,theme:'auto'},migration:null}}
function kindOK(k){return k==='income'||k==='expense'}
function config(kind,v){const x={name:name(v.name),active:v.active!==false,mode:kind==='expense'?(v.mode??'flex'):'flex',limit:kind==='expense'?money(v.limit??null,true):null,estimate:kind==='income'?money(v.estimate??null,true):null};if(!Object.hasOwn(MODES,x.mode))throw Error('Periode tidak valid');return x}
export function category(s,k){let c=s.categories.find(x=>x.id===k);if(!c)throw Error('Pos tidak ditemukan');return c}
export function version(c,m){return c.versions.filter(v=>v.from<=m).at(-1)??c.versions[0]}
export const label=(c,m)=>version(c,m).name;
export function validate(s){
 if(!s||s.schema!==2||!Number.isSafeInteger(s.rev)||s.rev<0||!Array.isArray(s.categories)||!Array.isArray(s.tx)||!Array.isArray(s.balanceEvents))throw Error('Format data Ruang Finansial tidak valid');
 const ids=new Set();const unique=x=>{if(!x||typeof x.id!=='string'||!x.id||ids.has(x.id))throw Error('ID tidak valid/duplikat');ids.add(x.id)};
 for(let c of s.categories){unique(c);if(!kindOK(c.kind)||typeof c.recurring!=='boolean'||!Array.isArray(c.versions)||!c.versions.length)throw Error('Kategori tidak valid');
  let prev='';for(let v of c.versions){if(!monthOK(v.from)||v.from<=prev||typeof v.active!=='boolean')throw Error('Versi pos tidak valid');const check=config(c.kind,v);if(check.name!==v.name||check.mode!==v.mode||check.limit!==v.limit||(Object.hasOwn(v,'estimate')&&check.estimate!==v.estimate)||(!c.recurring&&check.estimate!==null))throw Error('Pengaturan pos tidak valid');prev=v.from}}
 for(let t of s.tx){unique(t);const c=category(s,t.categoryId);if(!kindOK(t.kind)||t.kind!==c.kind||!dateOK(t.date)||money(t.amount)<=0)throw Error('Transaksi tidak valid');name(t.label);if(typeof t.note!=='string'||t.note.length>200)throw Error('Catatan lama tidak valid')}
 for(let e of s.balanceEvents){unique(e);if(!dateOK(e.date)||!['initial','legacy-opening','legacy-adjust'].includes(e.type))throw Error('Saldo awal/penyesuaian tidak valid');money(e.amount,false,true);name(e.label)}
 if(s.balanceEvents.filter(e=>e.type==='initial').length>1)throw Error('Saldo awal ganda');
 if(!s.settings||!['auto','light','dark'].includes(s.settings.theme))throw Error('Pengaturan tidak valid');
 const pin=s.settings.pin;if(pin!==null&&(!pin||typeof pin.salt!=='string'||typeof pin.hash!=='string'||! /^[A-Za-z0-9+/]{22}==$/.test(pin.salt)||! /^[A-Za-z0-9+/]{43}=$/.test(pin.hash)))throw Error('Format PIN tidak valid');
 if(s.migration!==null&&(!s.migration||s.migration.from!=='1.0.0'||!Number.isSafeInteger(s.migration.transfers)||s.migration.transfers<0))throw Error('Metadata migrasi tidak valid');
 // Limit positive and negative aggregates independently: every period subset is safe integer.
 sum(s.tx.map(t=>t.amount));sum(s.balanceEvents.filter(e=>e.amount>=0).map(e=>e.amount));sum(s.balanceEvents.filter(e=>e.amount<0).map(e=>e.amount));
 sum([...s.tx.map(t=>t.amount),...s.balanceEvents.map(e=>Math.abs(e.amount))]);
 return s;
}
export function createCategory(s,kind,input,m,recurring=true){if(!kindOK(kind)||!monthOK(m)||typeof recurring!=='boolean')throw Error('Pos tidak valid');let v=config(kind,input);if(!recurring&&v.estimate!==null)throw Error('Estimasi hanya untuk pendapatan tetap');let c={id:id(),kind,recurring,versions:[{from:m,...v}]};s.categories.push(c);return c}
export function changeCategory(s,cid,input,m){if(!monthOK(m))throw Error('Bulan tidak valid');let c=category(s,cid),v=config(c.kind,input);if(!c.recurring&&v.estimate!==null)throw Error('Estimasi hanya untuk pendapatan tetap');c.versions=c.versions.filter(x=>x.from<m);c.versions.push({from:m,...v});return c}
export function periodRange(mode,d){if(!dateOK(d)||!Object.hasOwn(MODES,mode))throw Error('Periode/tanggal tidak valid');if(mode==='daily')return {start:d,end:d};if(mode==='weekly'){let weekday=(new Date(d+'T00:00:00Z').getUTCDay()+6)%7;return {start:addDays(d,-weekday),end:addDays(d,6-weekday)}}return {start:monthOf(d)+'-01',end:monthEnd(monthOf(d))}}
export function categoryActual(s,cid,start,end,exceptId=null){return sum(s.tx.filter(t=>t.categoryId===cid&&t.date>=start&&t.date<=end&&t.id!==exceptId).map(t=>t.amount))}
export function categoryUsage(s,cid,d,{through='9998-12-31',exceptId=null}={}){let c=category(s,cid),v=version(c,monthOf(d)),r=periodRange(v.mode,d),used=categoryActual(s,cid,r.start,r.end<through?r.end:through,exceptId);
 return {...r,mode:v.mode,limit:v.limit,used,remaining:v.limit===null?null:v.limit-used,pct:v.limit===null?null:v.limit===0?(used?100:0):used/v.limit*100}
}
export function actuals(s,start,end){if(!dateOK(start)||!dateOK(end)||start>end)throw Error('Rentang tanggal tidak valid');let rows=s.tx.filter(t=>t.date>=start&&t.date<=end);
 const income=sum(rows.filter(t=>t.kind==='income').map(t=>t.amount)),expense=sum(rows.filter(t=>t.kind==='expense').map(t=>t.amount)),opening=balanceBefore(s,start),adjustment=sum(s.balanceEvents.filter(e=>e.date>=start&&e.date<=end).map(e=>e.amount));return {rows,income,expense,opening,adjustment,net:income-expense,closing:sum([opening,adjustment,income,-expense])}}
export function balanceBefore(s,d){return sum([...s.balanceEvents.filter(e=>e.date<d).map(e=>e.amount),...s.tx.filter(t=>t.date<d).map(t=>t.kind==='income'?t.amount:-t.amount)])}
export function balance(s,d=today()){return sum([...s.balanceEvents.filter(e=>e.date<=d).map(e=>e.amount),...s.tx.filter(t=>t.date<=d).map(t=>t.kind==='income'?t.amount:-t.amount)])}
export function monthReport(s,m){if(!monthOK(m))throw Error('Bulan tidak valid');return actuals(s,m+'-01',monthEnd(m))}
export function categoriesFor(s,kind,m){if(!monthOK(m))throw Error('Bulan tidak valid');const start=m+'-01',end=monthEnd(m);let found=new Set(s.tx.filter(t=>t.kind===kind&&t.date>=start&&t.date<=end).map(t=>t.categoryId));return s.categories.filter(c=>c.kind===kind&&(found.has(c.id)||(c.recurring&&c.versions[0].from<=m&&version(c,m).active)))}
// Shared monthly plan: same active recurring categories and whole-rupiah rounding as V1.2.
function monthlyPlans(s,m){
 if(!monthOK(m))throw Error('Bulan tidak valid');
 const n=BigInt(days(m)), plans=[];
 for(const c of s.categories){
  if(!c.recurring||c.versions[0].from>m)continue;
  const v=version(c,m);
  if(!v.active)continue;
  const k=c.kind, nominal=k==='income'?(v.estimate??null):v.limit;
  let amount=nominal===null?null:BigInt(nominal);
  if(amount!==null&&k==='expense'){
   if(v.mode==='daily')amount*=n;
   else if(v.mode==='weekly')amount=(amount*n+3n)/7n;
  }
  plans.push({id:c.id,kind:k,amount});
 }
 return plans;
}
// Monthly plan only: no ledger writes; null/missing amount means unknown, not zero.
export function monthlyEstimate(s,m){
 const result={income:0n,expense:0n,incomeCount:0,expenseCount:0,incomeMissing:0,expenseMissing:0};
 for(const p of monthlyPlans(s,m)){
  const k=p.kind;
  if(p.amount===null){result[k+'Missing']++;continue}
  result[k]+=p.amount;result[k+'Count']++;
 }
 return {...result,net:result.incomeCount&&result.expenseCount?result.income-result.expense:null};
}
// Project only the currently running calendar month from realized cash as of the given day.
// Every planned category consumes its own monthly estimate, never another category's.
// Actual overruns/extra transactions are already in cash, so remaining amounts cannot be negative.
export function monthlyProjection(s,m,asOf=today()){
 if(!monthOK(m)||!dateOK(asOf))throw Error('Bulan atau tanggal tidak valid');
 if(monthOf(asOf)!==m)return {balance:null,remainingIncome:null,remainingExpense:null,projected:null,reason:'outside-month'};
 const plans=monthlyPlans(s,m),used=new Map(),start=m+'-01';
 for(const t of s.tx)if(t.date>=start&&t.date<=asOf)used.set(t.categoryId,(used.get(t.categoryId)??0n)+BigInt(t.amount));
 let remainingIncome=0n,remainingExpense=0n,incomeCount=0,expenseCount=0;
 for(const p of plans){
  if(p.amount===null)continue;
  const diff=p.amount-(used.get(p.id)??0n),rem=diff>0n?diff:0n;
  if(p.kind==='income'){remainingIncome+=rem;incomeCount++}
  else{remainingExpense+=rem;expenseCount++}
 }
 const available=BigInt(balance(s,asOf)),ready=incomeCount>0&&expenseCount>0;
 return {balance:available,remainingIncome,remainingExpense,projected:ready?available+remainingIncome-remainingExpense:null,reason:ready?null:'incomplete'};
}
export function addTx(s,input,{now=today()}={}){
 if(!dateOK(input.date)||input.date>now)throw Error('Tanggal harus valid dan tidak boleh masa depan');
 const c=category(s,input.categoryId),a=money(input.amount);if(a<=0)throw Error('Jumlah harus lebih dari Rp0');
 let old=input.id?s.tx.find(t=>t.id===input.id):null;if(input.id&&!old)throw Error('Transaksi tidak ditemukan');if(old&&old.kind!==c.kind)throw Error('Jenis transaksi tidak boleh diubah');
 let t={id:old?.id??id(),kind:c.kind,categoryId:c.id,date:input.date,amount:a,label:old&&old.categoryId===c.id?old.label:label(c,monthOf(input.date)),note:old?.note??''};
 if(old)s.tx[s.tx.indexOf(old)]=t;else s.tx.push(t);return t
}
export function deleteTx(s,tid){if(!s.tx.some(t=>t.id===tid))throw Error('Transaksi tidak ditemukan');s.tx=s.tx.filter(t=>t.id!==tid)}
export function warnings(s,input){const c=category(s,input.categoryId);if(c.kind!=='expense')return [];const u=categoryUsage(s,c.id,input.date,{exceptId:input.id??null});
 return u.limit!==null&&u.used+input.amount>u.limit?['Jumlah pengeluaran '+MODES[u.mode].toLowerCase()+' menjadi '+rp(u.used+input.amount)+', melebihi batas '+rp(u.limit)+'. Tetap simpan?']:[]}
export function setOpening(s,amount,date){money(amount,false,true);if(!dateOK(date)||date>today())throw Error('Tanggal saldo awal tidak valid');if(s.migration)throw Error('Saldo awal hasil migrasi dipertahankan. Gunakan V1.0 untuk riwayat asal.');
 let e=s.balanceEvents.find(x=>x.type==='initial');if(e)Object.assign(e,{date,amount});else s.balanceEvents.push({id:id(),date,amount,type:'initial',label:'Saldo awal'})}
export const csvCell=v=>{let s=String(v??'');if(typeof v!=='number'&&/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
export const csv=rows=>'\uFEFF'+rows.map(r=>r.map(csvCell).join(';')).join('\r\n');
