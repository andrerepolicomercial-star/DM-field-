'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {main,projectPolls,withPurchases}=require('./sync-rota.cjs');
const {validateSnapshot}=require('../../coverage.js');
const now=new Date('2026-12-28T18:07:00Z');
const period='2026-12';
const B=Array.from({length:200},(_,i)=>String(1000000+i));
const A=Array.from({length:200},(_,i)=>String(2000000+i));
function poll(owner,codes,n){
 return {nome:owner+' dezembro 2026',clientes:codes.map(cod=>({cod})),respostas:codes.slice(0,n).map(cod=>({cod,r:{situacao:'falou',obs:'Observação sintética'}}))};
}
const polls=[poll('Candies RGYN B',B,195),poll('Spiritz RGYN A',A,178)];
const variable={mes:period,eu:{base:200,visitados:195,candiesCobertura:72,spirits:49,artd:34}};
function sales(artd=34){
 return {MES_LABEL:'dezembro/26',FONTES:{venda:true},COV_GRUPO:{NOVOS_NEG:['PERFETTI TT','CAMPARI','DREHER','APEROL','ARTD KO']},CLIENT_ROSTER:{B:B.map(x=>[x]),A:A.map(x=>[x])},COBERTOS:{B:{'PERFETTI TT':B.slice(0,80),CAMPARI:B.slice(0,49),DREHER:[],APEROL:[],'ARTD KO':B.slice(0,artd)},A:{'PERFETTI TT':A.slice(0,65),CAMPARI:A.slice(0,45),DREHER:[],APEROL:[],'ARTD KO':A.slice(0,20)}}};
}
const env={ROTA_EMAIL:'mock',ROTA_PASSWORD:'mock',DM_SYNC_EMAIL:'mock',DM_SYNC_PASSWORD:'mock'};
const resp=(v,status=200)=>({ok:status>=200&&status<300,status,json:async()=>v});
const fieldsValue=(doc,k)=>doc.fields[k].stringValue;
function simulate({db=new Map(),rota=true,karen=true,sourceDate='2026-12-25T17:09:33Z',artd=34,role='sync'}={}){
 const writes=[];
 global.fetch=async(url,opt={})=>{
  const u=new URL(url);
  if(u.host==='identitytoolkit.googleapis.com')return resp({idToken:'mock',localId:'mock'});
  if(u.host==='firestore.googleapis.com'){
   if(u.pathname.includes('/dmFieldMembers/'))return resp({fields:{authorized:{booleanValue:true},role:{stringValue:role}}});
   if(u.pathname.endsWith(':commit')){
    for(const w of JSON.parse(opt.body).writes){writes.push(w);const d=w.update;db.set(d.name.split('/documents/')[1],d);}
    return resp({writeResults:[]});
   }
   const d=db.get(u.pathname.split('/documents/')[1]);return d?resp(d):resp({},404);
  }
  if(u.host==='api.github.com')return karen?resp([{sha:'a'.repeat(40),commit:{committer:{date:sourceDate}}}]):resp({},503);
  if(u.host==='raw.githubusercontent.com')return resp(sales(artd));
  if(u.host.endsWith('supabase.co')){
   if(!rota)return resp({},503);
   if(u.pathname.includes('/auth/'))return resp({access_token:'mock'});
   if(u.pathname.endsWith('/quem_sou'))return resp({papel:'desenvolvedor',categorias:[{id:'nn',nome:'Novos Negócios'}]});
   if(u.pathname.endsWith('/minhas_pesquisas'))return resp({pesquisas:polls});
   if(u.pathname.endsWith('/minha_variavel'))return resp(variable);
  }
  throw Error('unexpected mock endpoint');
 };
 return {db,writes};
}
test('duas carteiras, 195 visitas e variável oficial, indicadores Karen de data distinta',async()=>{
 const {db,writes}=simulate();await main(env,now);
 const b=db.get('dmFieldOfficial/2026-12_B'),a=db.get('dmFieldOfficial/2026-12_A');
 const s=JSON.parse(fieldsValue(b,'payload')),t=JSON.parse(fieldsValue(a,'payload'));
 assert.equal(s.official.visits,195);assert.equal(s.pending.length,5);
 assert.deepEqual([s.official.candies,s.official.spirits,s.official.artd],[72,49,34]);
 assert.equal(t.official.visits,178);
 assert.equal(s.purchaseUpdated,'2026-12-25T17:09:33.000Z');assert.equal(s.capturedAt,now.toISOString());
 assert.equal(validateSnapshot(s).purchaseFlags.size,200);
 assert.equal(s.privateDetails,undefined);assert.ok(writes.every(x=>/\/dmFieldOfficial(?:Details)?\//.test(x.update.name)));
 assert.ok(writes.every(x=>!x.delete));assert.ok(!JSON.stringify(b).includes('Observação sintética'));
 const newer=simulate({db,rota:false,sourceDate:'2026-12-28T18:10:00Z',artd:40});
 await assert.rejects(()=>main(env,new Date('2026-12-28T18:12:00Z')),/Rota Dev 0\/2; Big Bets 2\/2/);
 const after=JSON.parse(fieldsValue(db.get('dmFieldOfficial/2026-12_B'),'payload'));
 assert.equal(after.capturedAt,now.toISOString());assert.equal(after.official.visits,195);
 assert.equal(after.purchaseUpdated,'2026-12-28T18:10:00.000Z');
 assert.equal(Object.values(after.purchaseFlags).filter(x=>x[4]).length,40);
 assert.ok(newer.writes.every(x=>!x.update.name.includes('OfficialDetails')));
 const stale=simulate({db,karen:false});
 await assert.rejects(()=>main(env,new Date('2026-12-28T18:17:00Z')),/Rota Dev 2\/2; Big Bets 0\/2/);
 const saved=JSON.parse(fieldsValue(stale.db.get('dmFieldOfficial/2026-12_B'),'payload'));
 assert.equal(saved.purchaseUpdated,after.purchaseUpdated);
 assert.equal(saved.capturedAt,'2026-12-28T18:17:00.000Z');
 assert.equal(Object.values(saved.purchaseFlags).filter(x=>x[4]).length,40);
});
test('recusa carteira incompleta, preserva dados antigos da Karen, e não grava sem papel sync',async()=>{
 assert.throws(()=>projectPolls([poll('Candies RGYN B',B.slice(0,100),80)],null,'André',period,now.toISOString()),/Carteira incompleta/);
 const {snap}=projectPolls(polls,variable,'André',period,now.toISOString());
 const recent=withPurchases(snap,{payload:sales(40),at:'2026-12-28T12:00:00Z'},null);
 const previous=withPurchases(snap,{payload:sales(30),at:'2026-12-25T12:00:00Z'},recent);
 assert.equal(previous.purchaseUpdated,recent.purchaseUpdated);
 assert.equal(Object.values(previous.purchaseFlags).filter(x=>x[4]).length,40);
 const {writes}=simulate({role:'viewer'});await assert.rejects(()=>main(env,now),/perfil sync autorizado/);assert.equal(writes.length,0);
});
test('interface usa a cópia verificada mais recente e mostra a data real da fonte',async()=>{
 const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
 const clients=B.map(pv=>({pv,owner:'André'}));
 const doc={getElementById:()=>null,addEventListener:()=>{},hidden:false};
 let renders=0;
 const w={dmRole:'viewer',document:doc,dmCoverageClients:()=>clients,addEventListener:()=>{},renderAll:()=>{renders++}};
 const fakeFetch=async(url)=>String(url).includes('api.github.com')?resp([{sha:'a'.repeat(40),commit:{committer:{date:'2026-12-25T12:00:00Z'}}}]):resp(sales(30));
 vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../../coverage.js'),'utf8'),{window:w,document:doc,fetch:fakeFetch,AbortController,setTimeout,clearTimeout,setInterval:()=>{},console,Intl,Date,localStorage:{getItem:()=>null}});
 for(let i=0;i<30&&renders===0;i++)await new Promise(r=>setImmediate(r));
 const {snap}=projectPolls(polls,variable,'André',period,now.toISOString());
 const newer=withPurchases(snap,{payload:sales(40),at:'2026-12-28T15:00:00Z'},null);
 w.dmCoverage.setWorkerSnapshots([{owner:'André',period,payload:JSON.stringify(newer),generation:'a'.repeat(64)}]);
 const x=w.dmCoverage.summary('André',period);
 assert.equal(x.official,195);assert.equal(x.officialPending,5);assert.equal(x.artd,40);
 assert.equal(x.commercialAt,'2026-12-28T15:00:00Z');assert.equal(x.commercialSource,'snapshot');
});
