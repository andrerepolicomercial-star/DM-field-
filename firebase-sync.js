/* DM Field V8.2 — correção de reconexão na mesma sessão. */
const $=id=>document.getElementById(id), bridge=window.dmBridge;
for(const id of ['cloudEmail','cloudPassword']) $(id).parentElement.style.display='none';
$('cloudLogout').style.display='none';
$('cloudLogin').textContent='Identificar este dispositivo';
const intro=$('cloudStatus').nextElementSibling;if(intro?.tagName==='P')intro.textContent='Acesso automático pelo link de convite. Não exige e-mail, senha ou cadastro manual de aparelho.';
const cfg=window.DM_FIREBASE_CONFIG, configured=!!(cfg?.projectId&&cfg?.apiKey&&cfg?.appId);
const prefix='dmfield-cloud-v1-'+(cfg?.projectId||'local')+'-', queueKey=prefix+'outbox', linkedKey=prefix+'linked';
const kinds=['clients','visits','manual','directory'];
let api,auth,db,user,unsubscribe,ready=false,working=false,epoch=0,issue='',online=false,diskHandle=null,diskChain=Promise.resolve();
const inviteKey=prefix+'pending-invite', archiveKey=prefix+'local-archive';
let role='none';window.dmRole=role;function setRole(r){role=r;window.dmRole=r;document.documentElement.dataset.dmRole=r; $('cloudInvite').disabled=r!=='admin';$('dmRestoreSellerButton').disabled=r!=='admin';$('dmV7Role').textContent='V8.2 · Perfil: '+({admin:'Administrador',operator:'Operador autorizado',none:'Não autorizado'}[r]||r);if(r==='none'&&document.getElementById('sellerReport').classList.contains('active'))document.querySelector('[data-page=field]').click();}setRole('none');
let known=new Map(),baseline=recordMap(bridge.read()),queue={};
try{queue=JSON.parse(localStorage.getItem(queueKey)||'{}')||{}}catch{}
function docKey(kind,id){return kind+'_'+encodeURIComponent(String(id))}
function recordMap(s){const m=new Map();for(const kind of kinds){const list=kind==='directory'?Object.entries(s.directory||{}).map(([id,data])=>({id,data})): (s[kind]||[]).map(data=>({id:data.id,data}));for(const r of list)if(typeof r.id==='string'&&r.id)m.set(docKey(kind,r.id),{kind,id:r.id,deleted:false,data:r.data})}return m}
function stable(x){if(Array.isArray(x))return x.map(stable);if(x&&typeof x==='object')return Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])]));return x}
function same(a,b){return !!a&&!!b&&JSON.stringify(stable(a))===JSON.stringify(stable(b))}
function inviteFromURL(){const t=new URLSearchParams(location.hash.slice(1)).get('convite');if(t&&/^[a-f0-9]{64}$/.test(t)){localStorage.setItem(inviteKey,t);return t}return localStorage.getItem(inviteKey)||''}
function archiveLocal(records){if(!records.length)return;const old=JSON.parse(localStorage.getItem(archiveKey)||'[]');localStorage.setItem(archiveKey,JSON.stringify([...old,{at:new Date().toISOString(),records}]))}
let checkedOrphans=false;
function reconcileOrphans(local,changes){if(role!=='operator'||checkedOrphans)return;checkedOrphans=true;const orphan=[...local.entries()].filter(([k,r])=>r.kind==='visits'&&!known.has(k)&&!queue[k]);if(orphan.length)issue='Há '+orphan.length+' visita(s) somente neste aparelho. Registros locais preservados; confira com o administrador.';}
function setStatus(t){$('cloudStatus').textContent=t;$('syncBanner').textContent=t;$('syncChip').textContent=ready&&online?'● Nuvem': '● Local';$('cloudIdentity').textContent=user?'Identificação do dispositivo (UID): '+user.uid:'Dispositivo ainda não identificado';$('cloudMerge').disabled=role!=='admin'||!ready||!online;$('cloudRetry').disabled=!configured;$('cloudLogin').disabled=!api||!!user;$('cloudLogout').disabled=!user;const s=bridge.read();$('cloudCounts').textContent=`${s.clients.length} clientes · ${s.visits.length} visitas · ${s.manual.length} registros Analytics · ${Object.keys(queue).length} alterações pendentes de envio.`}
function status(){queueMicrotask(()=>window.dispatchEvent(new Event('dm-cloud-status')));const s=bridge.read(),linked=(s.clients||[]).filter(c=>c.dmSellerName),pending=Object.values(queue).filter(r=>r.kind==='clients'&&r.data?.dmSellerName||r.kind==='directory'&&r.data?.['Vendedor Atual']).length;const verified=linked.filter(c=>{const k=docKey('clients',c.id),r=known.get(k);return !queue[k]&&r&&!r.deleted&&r.data?.dmSellerName===c.dmSellerName&&r.data?.dmSellerPhone===c.dmSellerPhone&&JSON.stringify(stable(r.data?.dmCommercial||{}))===JSON.stringify(stable(c.dmCommercial||{}));}).length;$('dmV7CloudStatus').textContent=`V8.2 · ${linked.length} vínculos no aparelho · ${verified} confirmados na nuvem nesta sessão · ${pending} documentos de vendedores pendentes.${issue?' '+issue:''}`;const n=Object.keys(queue).length;setStatus(issue?'Atenção: '+issue:!configured?'Modo local — configure firebase-config.js.':!user?'Modo local — identificando o dispositivo.':!ready?'Conectando ao banco autorizado…':!online?'Offline — registros locais preservados.':n?'Sincronizando · '+n+' alteração(ões) pendente(s)':'Conectado · sem alterações pendentes')}
function durableQueue(){try{localStorage.setItem(queueKey,JSON.stringify(queue));return true}catch{issue='Não foi possível guardar a fila local. Exporte um backup imediatamente.';status();return false}}
function enqueue(r){queue[docKey(r.kind,r.id)]={...r,nonce:globalThis.crypto?.randomUUID?.()||String(Date.now())+Math.random()}}
function diskWrite(s){if(!diskHandle)return;const h=diskHandle,txt=JSON.stringify(s,null,2);diskChain=diskChain.catch(()=>{}).then(async()=>{if(h!==diskHandle)return;const w=await h.createWritable();await w.write(txt);await w.close();$('cloudDiskStatus').textContent='Cópia física atualizada em '+new Date().toLocaleString('pt-BR')+' · '+h.name}).catch(e=>{$('cloudDiskStatus').textContent='Falha ao gravar arquivo: '+e.message+'. Use Baixar backup JSON.';diskHandle=null})}
window.dmCloud={version:'v9.0',visitActor(){return (role==='admin'?'Administrador':'Operador autorizado')+(user?.uid?' · dispositivo '+user.uid.slice(-8):'');},refreshStatus:status,sellerRestoreIdentity(){return role==='admin'&&user?.uid&&auth?.currentUser?.uid===user.uid?user.uid:'';},canRestoreSellerDirectory(){return configured&&role==='admin'&&ready&&online;},async waitForSellerRestore(){const uid=auth?.currentUser?.uid||user?.uid;if(!uid)throw Error('Dispositivo não identificado. Confirme a conexão administrativa.');const end=Date.now()+20000;while(Date.now()<end){if(auth?.currentUser?.uid!==uid)throw Error('Identidade do dispositivo mudou. Reabra com o administrador.');if(role==='operator')throw Error('Este dispositivo é operador, não administrador.');if(user?.uid===uid&&this.canRestoreSellerDirectory())return;await new Promise(resolve=>setTimeout(resolve,200));}throw Error('Não foi possível confirmar a conexão administrativa. Confira a rede e tente novamente.');},restoreSellerDirectory(s,ids){if(!this.canRestoreSellerDirectory())throw Error('Nuvem administrativa não conectada.');const after=recordMap(s),before={...queue};let count=0;for(const id of new Set(ids)){for(const kind of ['clients','directory']){const k=docKey(kind,id),r=after.get(k);if(!r)continue;if(kind==='clients'&&known.get(k)?.deleted)continue;if(!same(r,known.get(k))||queue[k]){enqueue(r);count++;}}}try{if(!durableQueue())throw Error('Não foi possível guardar a fila local.');localStorage.setItem('dmfield-real-v2',JSON.stringify(s));}catch(err){queue=before;try{durableQueue()}catch{}throw err;}baseline=after;diskWrite(s);status();void flush();return count;},localChanged(s){const after=recordMap(s);if(configured&&role!=='none'&&(ready||localStorage.getItem(linkedKey)==='yes')){for(const [k,r] of after)if(!same(r,baseline.get(k))&&(role==='admin'||(role==='operator'&&r.kind==='visits'&&!baseline.has(k))))enqueue(r);for(const [k,r] of baseline)if(role==='admin'&&!after.has(k))enqueue({kind:r.kind,id:r.id,deleted:true,data:null});durableQueue()}baseline=after;diskWrite(s);status();void flush()},rebase(s){baseline=recordMap(s);diskWrite(s);status()},isDeleted(kind,id){const k=docKey(kind,id);return !!(queue[k]?.deleted||known.get(k)?.deleted)}};
async function flush(){if(!ready||!online||!user||role==='none'||working||!Object.keys(queue).length)return;working=true;const e=epoch;try{while(e===epoch&&ready&&online&&user&&Object.keys(queue).length){const part=Object.entries(queue).filter(([k,r])=>role==='admin'||(r.kind==='visits'&&!r.deleted&&!known.has(k))).slice(0,role==='admin'?80:1);if(!part.length){issue='Há alterações antigas não autorizadas nesta sessão. Use o computador administrador para conferi-las.';break;}const batch=api.writeBatch(db);for(const [k,r] of part){const {nonce,...body}=r;batch.set(api.doc(db,'dmField','v1','records',k),{...body,updatedAt:api.serverTimestamp(),by:user.uid})}await batch.commit();if(e!==epoch)break;for(const [k,r] of part){const {nonce,...body}=r;known.set(k,body);if(queue[k]?.nonce===r.nonce)delete queue[k]}durableQueue();issue='';status()}}catch(err){issue='Envio pendente: '+(err.code||err.message)+'; os dados continuam no navegador.'}finally{working=false;status();if(e!==epoch&&ready&&online)void flush()}}
// Uma autorização já confirmada é preservada somente para o mesmo UID,
// dentro da mesma sessão. Revogação explícita e troca de UID bloqueiam o acesso.
let connecting=false;
function denied(err){return ['permission-denied','unauthenticated','auth/user-disabled','auth/user-token-expired','auth/invalid-user-token'].includes(err?.code)}
function revoke(){ready=false;online=false;known=new Map();setRole('none');}
async function connect(u){
  if(connecting&&u?.uid&&u.uid===user?.uid)return;
  const sameSession=!!(u?.uid&&u.uid===user?.uid&&auth?.currentUser?.uid===u.uid&&ready&&role!=='none');
  const e=++epoch;connecting=!!u;unsubscribe?.();unsubscribe=null;online=false;
  if(!sameSession){revoke();checkedOrphans=false;}
  user=u;issue='';status();if(!u){connecting=false;return;}
  let member;
  try{
    const token=inviteFromURL(),ref=api.doc(db,'dmFieldMembers',u.uid);
    member=await api.getDocFromServer(ref);if(e!==epoch)return;
    if(!member.exists()&&token&&/^[a-f0-9]{64}$/.test(token)){await api.setDoc(ref,{authorized:true,role:'operator',invite:token});if(e!==epoch)return;member=await api.getDocFromServer(ref);}
    if(e!==epoch)return;
    if(!member.exists()||member.data().authorized!==true){revoke();issue='Abra o link de acesso compartilhado pelo administrador.';status();return;}
    const r=member.data().role||'admin';if(!['admin','operator'].includes(r)){revoke();throw Error('Permissão desconhecida');}
    if(role!==r){ready=false;known=new Map();checkedOrphans=false;setRole(r);}
    if(token){localStorage.removeItem(inviteKey);if(location.hash)history.replaceState(null,'',location.pathname+location.search);}
    if(r==='operator'&&!sameSession){const privateData=bridge.read();const removals=Object.keys(privateData.directory||{}).map(id=>({kind:'directory',id,deleted:true,data:null})).concat((privateData.manual||[]).map(x=>({kind:'manual',id:x.id,deleted:true,data:null})));if(removals.length)baseline=recordMap(bridge.apply(removals));}
    if(e!==epoch)return;
    const collection=api.collection(db,'dmField','v1','records');const source=role==='admin'?collection:api.query(collection,api.where('kind','in',['clients','visits']));
    unsubscribe=api.onSnapshot(source,{includeMetadataChanges:true},snap=>{
      if(e!==epoch)return;
      try{
        if(snap.metadata.fromCache){online=false;status();return;}
        if(snap.metadata.hasPendingWrites){status();return;}
        online=true;const changes=[],local=recordMap(bridge.read());known=new Map();
        for(const d of snap.docs){const r=d.data();if(!kinds.includes(r.kind)||typeof r.id!=='string'||d.id!==docKey(r.kind,r.id)||typeof r.deleted!=='boolean'||(!r.deleted&&(!r.data||typeof r.data!=='object')))continue;const body={kind:r.kind,id:r.id,deleted:r.deleted,data:r.deleted?null:r.data};known.set(d.id,body);if(queue[d.id]){if(role==='operator'&&body.kind==='visits'){const {nonce,...pending}=queue[d.id];if(!same(pending,body))archiveLocal([pending]);delete queue[d.id];durableQueue();}else continue;}if(body.deleted?local.has(d.id):!same(body,local.get(d.id)))changes.push(body)}
        issue='';reconcileOrphans(local,changes);if(changes.length){const s=bridge.apply(changes);baseline=recordMap(s);diskWrite(s)}
        ready=true;localStorage.setItem(linkedKey,'yes');status();void flush();
      }catch(err){issue='Falha ao aplicar dados: '+err.message;status()}
    },err=>{if(e!==epoch)return;unsubscribe=null;online=false;if(denied(err))revoke();issue=denied(err)?'Acesso não autorizado ou convite revogado. Solicite um link válido ao administrador.':'Banco indisponível: '+(err.code||err.message);status()});
  }catch(err){if(e===epoch){if(denied(err))revoke();issue=sameSession&&!denied(err)&&role!=='none'?'Reconexão pendente. Atendimentos locais preservados.':'Acesso indisponível: '+(err.code||err.message)+'. Abra o link de convite válido ou tente novamente.';status()}}
  finally{if(e===epoch)connecting=false;}
}
let identifying=false;
async function identify(){if(!api||!auth||identifying||auth.currentUser)return;identifying=true;try{issue='';await api.signInAnonymously(auth)}catch(e){issue='Não foi possível identificar o dispositivo: '+(e.code||e.message);status()}finally{identifying=false}}
$('cloudLogin').onclick=()=>void identify();
$('cloudLogout').onclick=()=>{};
$('cloudMerge').onclick=()=>{if(role!=='admin'||!ready||!online)return;const local=recordMap(bridge.read());let count=0;for(const [k,r] of local)if(!known.has(k)&&!queue[k]){enqueue(r);count++}durableQueue();issue='';status();if(!count) $('cloudStatus').textContent='Nenhum registro local ausente na nuvem.';void flush()};
$('cloudRetry').onclick=()=>{issue='';if(!api){void initialize();return}if(!user)void identify();else void connect(user)};
$('cloudDisk').onclick=async()=>{if(role!=='admin')return;if(!window.showSaveFilePicker){$('cloudDiskStatus').textContent='Este navegador não permite vincular um arquivo. Use Baixar backup JSON.';return}try{diskHandle=await window.showSaveFilePicker({suggestedName:'dm-field-backup-local.json',types:[{description:'Backup JSON',accept:{'application/json':['.json']}}]});diskWrite(bridge.read())}catch(e){if(e.name!=='AbortError')$('cloudDiskStatus').textContent='Não foi possível selecionar arquivo: '+e.message}};
$('cloudDiskStop').onclick=()=>{if(role!=='admin')return;diskHandle=null;$('cloudDiskStatus').textContent='Arquivo desvinculado. Os registros continuam no navegador.'};
window.addEventListener('online',()=>{if(!api&&configured)void initialize();else if(user&&!unsubscribe)void connect(user);else void flush()});window.addEventListener('offline',()=>{online=false;status()});
let initializing=false;
async function initialize(){if(!configured||api||initializing)return;initializing=true;try{const v='12.6.0',base='https://www.gstatic.com/firebasejs/'+v+'/';const [app,a,f]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);const instance=app.initializeApp(cfg);auth=a.getAuth(instance);db=f.getFirestore(instance);api={...a,...f};await a.setPersistence(auth,a.browserLocalPersistence);a.onAuthStateChanged(auth,u=>{connect(u);if(!u)void identify()},e=>{issue='Falha na autenticação: '+e.message;status()});issue='';status()}catch(e){issue='Não foi possível carregar Firebase: '+e.message+'. O modo local continua disponível.';status()}finally{initializing=false}}
$('cloudInvite').onclick=async()=>{if(role!=='admin'||!ready||!online)return;const button=$('cloudInvite');button.disabled=true;try{const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');await api.setDoc(api.doc(db,'dmFieldInvites',token),{active:true,createdAt:api.serverTimestamp(),by:user.uid});const url=new URL(location.href);url.hash='convite='+token;$('cloudInviteLink').value=url.href;$('cloudInviteLink').classList.remove('hide');$('cloudInviteCopy').classList.remove('hide');}catch(e){issue='Falha ao criar link: '+(e.code||e.message);status()}finally{button.disabled=false}};
$('cloudInviteCopy').onclick=async()=>{try{await navigator.clipboard.writeText($('cloudInviteLink').value);$('cloudInviteCopy').textContent='Link copiado'}catch{$('cloudInviteLink').select()}};
status();void initialize();
window.addEventListener('hashchange',()=>{if(user&&location.hash.includes('convite='))void connect(user)});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&user){if(!unsubscribe&&navigator.onLine)void connect(user);else if(ready&&online)void flush()}});
$('visitForm')?.addEventListener('submit',e=>{if(!ready||role==='none'){e.preventDefault();e.stopImmediatePropagation();alert('Abra o link de convite e confirme a conexão antes de registrar a visita.');}},true);
