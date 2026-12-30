import * as E from './engine.mjs';
import * as L from './legacy-engine.mjs';
// Preserve cash totals by actual date; transfer between old accounts cancels in unified balance.
// Future plans are deliberately not migrated as cash. Keep old backup unchanged.
const cfg=(kind,v)=>({name:v.name,active:true,mode:kind==='expense'?(v.method==='flex'?'flex':'monthly'):'flex',limit:kind==='expense'?v.amount:null});
export function migrateV1(old){
 L.validate(old);let s=E.blank(),mapping=new Map();
 for(const m of old.masters){
  let vs=new Map(m.versions.map(v=>[v.from,{from:v.from,...cfg(m.kind,v)}]));
  for(let item of old.items.filter(x=>x.masterId===m.id).sort((a,b)=>a.month.localeCompare(b.month))){vs.set(item.month,{from:item.month,...cfg(m.kind,item),active:!item.skipped})}
  let check=E.today().slice(0,7);if(!m.active){let v=[...vs.values()].sort((a,b)=>a.from.localeCompare(b.from)).filter(v=>v.from<=check).at(-1)??m.versions[0];vs.set(check,{...cfg(m.kind,{name:v.name,amount:v.limit??v.amount??null,method:v.mode==='flex'?'flex':'monthly'}),from:check,active:false})}
  let c={id:m.id,kind:m.kind,recurring:true,versions:[...vs.values()].sort((a,b)=>a.from.localeCompare(b.from))};s.categories.push(c);mapping.set(m.id,c.id)
 }
 for(const o of old.items.filter(x=>x.masterId===null)){
  if(!old.tx.some(t=>t.itemId===o.id))continue;
  let c={id:o.id,kind:o.kind,recurring:false,versions:[{from:o.month,...cfg(o.kind,o)}]};s.categories.push(c);mapping.set(o.id,c.id)
 }
 for(const a of old.accounts)s.balanceEvents.push({id:a.id,date:a.openDate,amount:a.opening,type:'legacy-opening',label:'Saldo awal: '+a.name.slice(0,88)});
 let transfers=0;
 for(const t of old.tx){if(t.kind==='transfer'){transfers++;continue}if(t.kind==='adjust'){s.balanceEvents.push({id:t.id,date:t.date,amount:t.direction==='in'?t.amount:-t.amount,type:'legacy-adjust',label:'Penyesuaian V1.0'});continue}
  const item=old.items.find(x=>x.id===t.itemId);s.tx.push({id:t.id,kind:t.kind,date:t.date,amount:t.amount,label:item.name,categoryId:mapping.get(item.masterId??item.id),note:t.note})
 }
 s.settings={pin:old.settings.pin,theme:old.settings.theme};s.migration={from:'1.0.0',transfers};E.validate(s);
 // Independent legacy engine reconciliation at every actual event date, checked before import.
 const dates=[...new Set([...old.accounts.map(a=>a.openDate),...old.tx.map(t=>t.date)])].sort();
 for(let d of dates)if(E.balance(s,d)!==L.balances(old,d).total)throw Error('Saldo migrasi tidak cocok pada '+d);
 return s;
}
