(function(){
'use strict';
const SHEET='1Rz3FfQ2l2C0G9LT-VaM-WVZ2TjgTaiMnR8ehdhOQD-M';
const iso=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
function validate(name,d,f){
 if(!d||typeof d!=='object')return false;
 if(name==='cancel'){
  const fields=['district','community','buildingType','rooms','saleDate','cancelDate','cancelType','count'];
  return d.sourceUrl===f.sourceUrl&&iso(d.snapshotDate)&&d.snapshotDate>=f.snapshotDate&&d.snapshotDate<=new Date().toISOString().slice(0,10)&&typeof d.coverageLabel==='string'&&d.coverageLabel.length<=250&&Array.isArray(d.notes)&&d.notes.length>=1&&d.notes.length<=30&&d.notes.every(x=>typeof x==='string'&&x.length<=1500)&&Array.isArray(d.records)&&d.records.length>0&&d.records.length<=100000&&d.records.every(r=>r&&Object.keys(r).every(k=>fields.includes(k))&&['community','buildingType','cancelType'].every(k=>typeof r[k]==='string'&&r[k].length<=200)&&(r.district===null||typeof r.district==='string'&&r.district.length<=10)&&(r.rooms===null||Number.isInteger(r.rooms)&&r.rooms>=0&&r.rooms<=100)&&iso(r.saleDate)&&iso(r.cancelDate)&&(r.count===undefined||Number.isInteger(r.count)&&r.count>0));
 }
 if(name==='population'){
  const whole=n=>Number.isInteger(n)&&n>=0;
  const age=a=>Array.isArray(a)&&a.length===2&&a.every(g=>Array.isArray(g)&&g.length===21&&g.every(whole));
  const sum=a=>a.flat().reduce((x,y)=>x+y,0);
  const month=m=>typeof m==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(m);
  return Object.keys(d).every(k=>['date','month','regions'].includes(k))&&iso(d.date)&&d.date>=f.date&&d.date<=new Date().toISOString().slice(0,10)&&month(d.month)&&d.month>=f.month&&d.month<=d.date.slice(0,7)&&Array.isArray(d.regions)&&d.regions.length===23&&d.regions.every((r,i)=>r&&Object.keys(r).every(k=>['name','age','birth','death','change','years'].includes(k))&&r.name===f.regions[i].name&&age(r.age)&&whole(r.birth)&&whole(r.death)&&Number.isInteger(r.change)&&Array.isArray(r.years)&&r.years.length>=f.regions[i].years.length&&r.years.length<=60&&r.years.every((y,j)=>y&&Object.keys(y).every(k=>['y','pop','birth','death','tfr','rate','age'].includes(k))&&y.y===2011+j&&y.y<=+d.month.slice(0,4)&&whole(y.pop)&&whole(y.birth)&&whole(y.death)&&Number.isFinite(y.tfr)&&y.tfr>=0&&Number.isFinite(y.rate)&&y.rate>=0&&age(y.age)&&sum(y.age)===y.pop))&&d.regions.every(r=>r.years.length===d.regions[0].years.length)&&sum(d.regions[0].age)===d.regions.slice(1).reduce((n,r)=>n+sum(r.age),0);
 }
 if(name==='sales'){
  if(!d.meta||!Array.isArray(d.shapes)||d.shapes.length!==f.shapes.length)return false;
  const m=d.meta, p=m.period;
  const arrays=['statsUnpaired','boundaryNoStats','boundaryNoTransactions'];
  return Array.isArray(p)&&p.length===2&&p.every(iso)&&p[0]<=p[1]&&p[1]>=f.meta.period[1]&&p[1]<=new Date().toISOString().slice(0,10)&&Number.isInteger(m.total)&&m.total>0&&Number.isFinite(m.cityMedian)&&m.cityMedian>=0&&arrays.every(k=>Array.isArray(m[k])&&m[k].every(s=>typeof s==='string'&&s.length<=20))&&JSON.stringify(m.vb)===JSON.stringify(f.meta.vb)&&d.shapes.every((r,i)=>{const b=f.shapes[i];return r.name===b.name&&r.d===b.d&&r.x===b.x&&r.y===b.y&&Number.isInteger(r.n)&&r.n>=0&&(r.n===0?r.v===null:Number.isFinite(r.v)&&r.v>=0);})&&d.shapes.reduce((s,r)=>s+r.n,0)===m.total;
 }
 return false;
}
function cells(csv){
 // Exactly one ASCII cell per row. Reject any unexpected CSV structure.
 return csv.trim().split(/\r?\n/).map(line=>{const s=line.startsWith('"')&&line.endsWith('"')?line.slice(1,-1):line;if(!/^[A-Za-z0-9_:+/=.\-]+$/.test(s))throw Error('bad row');return s;});
}
async function decode(csv,name,f){
 const [header,...rows]=cells(csv), h=header.split(':');
 if(h.length!==7||h[0]!=='ecard-v1'||h[1]!==name||!iso(h[2])||!/^[a-f0-9]{64}$/.test(h[3])||!/^[1-9][0-9]*$/.test(h[4])||!/^[1-9][0-9]*$/.test(h[5])||+h[4]!==rows.length||rows.length>2000||+h[5]>15000000||!/^[1-9][0-9]*$/.test(h[6]))throw Error('bad header');
 const enc=rows.map((r,i)=>{const prefix=String(i+1).padStart(4,'0')+':';if(!r.startsWith(prefix)||r.length>20005)throw Error('bad sequence');return r.slice(prefix.length);}).join('');
 const bytes=Uint8Array.from(atob(enc),c=>c.charCodeAt(0));
 if(bytes.length!==+h[5])throw Error('bad length');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 if(hash!==h[3])throw Error('bad checksum');
 const d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 if(!validate(name,d,f)||(name==='cancel'?d.records.reduce((s,r)=>s+(r.count??1),0):name==='population'?d.regions.length:d.meta.total)!==+h[6]||(name==='cancel'?d.snapshotDate:name==='population'?d.month+'-01':d.meta.period[1])!==h[2])throw Error('bad dataset');
 return d;
}
async function load(name,fallback){
 const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),3500);
 try{
 const u='https://docs.google.com/spreadsheets/d/'+SHEET+'/gviz/tq?tqx=out:csv&headers=0&sheet='+encodeURIComponent('週更_'+name)+'&t='+Date.now();
 const response=await fetch(u,{cache:'no-store',credentials:'omit',signal:controller.signal});
 if(!response.ok)throw Error('HTTP');
 const data=await decode(await response.text(),name,fallback);
 return {data,live:true};
 }catch{return {data:fallback,live:false};}finally{clearTimeout(timeout);}
}
window.ecardWeekly={load,validate,decode};
})();
