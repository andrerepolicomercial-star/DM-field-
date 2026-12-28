(function(root){
'use strict';
const DAYS=['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo'];
const CATS=[
{id:'orderDays',label:'Dia de pedido',all:'Todos os dias',values:c=>c.orderDays.length?c.orderDays:['Não informado'],order:DAYS},
{id:'status',label:'Status de visita',all:'Todas as visitas e coberturas',values:c=>[c.status,'candies:'+c.candies,'spirits:'+c.spirits,'artd:'+c.artd],order:['Pendentes','Visitados','Sem confirmação']},
{id:'localStatus',label:'Atendimento no DM',all:'Todos os status',values:c=>[c.localStatus],order:['Atendido no DM','Retornar / não atendido','Sem visita local']},
{id:'seller',label:'Vendedor',all:'Todos os vendedores',values:c=>[c.seller]},
{id:'sellerRoute',label:'Rota do vendedor',all:'Todas as rotas',values:c=>[c.sellerRoute],numeric:true},
{id:'candies',label:'Cobertura Candies',all:'Todas as coberturas',values:c=>[c.candies],order:['Sem compra','Com compra','Sem dados']},
{id:'spirits',label:'Cobertura Spirits',all:'Todas as coberturas',values:c=>[c.spirits],order:['Sem compra','Com compra','Sem dados']},
{id:'artd',label:'Cobertura ARTD',all:'Todas as coberturas',values:c=>[c.artd],order:['Sem compra','Com compra','Sem dados']},
{id:'channel',label:'Canal / tipo de negócio',all:'Todos os canais',values:c=>[c.channel]},
{id:'segment',label:'Segmentação',all:'Todos os segmentos',values:c=>[c.segment]},
{id:'city',label:'Cidade',all:'Todas as cidades',values:c=>[c.city]},
{id:'bairro',label:'Bairro',all:'Todos os bairros',values:c=>[c.bairro]},
{id:'week',label:'Semana da rota',all:'Todas as semanas',values:c=>[c.week],numeric:true},
{id:'action',label:'Objetivo comercial',all:'Todas as ações',values:c=>[c.action]},
{id:'frequency',label:'Periodicidade',all:'Todas as periodicidades',values:c=>[c.frequency]},
{id:'period',label:'Período',all:'Todos os períodos',values:c=>[c.period]}
];
const categoryById=id=>CATS.find(c=>c.id===id);
const fold=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const COVERAGE_GROUPS=[{id:'candies',label:'Candies'},{id:'spirits',label:'Spirits'},{id:'artd',label:'ARTD'}];
const visitLabels={'Pendentes':'Sem visita (a fazer)','Visitados':'Com visita (total)','Para voltar':'Sem atendimento · para voltar','Feitas':'Pesquisa concluída','Sem visita ou retorno':'Sem visita ou para voltar','Visita sem detalhe':'Com visita · situação desconhecida','Sem confirmação':'Sem confirmação'};
function visitMatch(c,v){const stage=c.officialStage;switch(v){case 'Para voltar':return stage==='returning';case 'Feitas':return stage==='completed';case 'Sem visita ou retorno':return c.status==='Pendentes'||stage==='returning';case 'Visita sem detalhe':return stage==='unclassified'||(!stage&&c.status==='Visitados');default:return c.status===v;}}
const STATUS_GROUPS=[{id:'visit',label:'Visitação e atendimento oficial',choices:Object.keys(visitLabels)},...COVERAGE_GROUPS.map(g=>({...g,choices:['Com compra','Sem compra','Sem dados']}))];
const STATUS_GROUP_BY_ID=id=>STATUS_GROUPS.find(g=>g.id===id);
const groupOf=v=>String(v).includes(':')?String(v).split(':')[0]:'visit';
const groupKey=(id,v)=>id==='visit'?v:id+':'+v;
const coverageLabel=v=>v==='Com compra'?'Com cobertura':v==='Sem compra'?'Sem cobertura':'Sem dados';
function statusKeyLabel(key){const g=groupOf(key);return g==='visit'?(visitLabels[key]||key):(STATUS_GROUP_BY_ID(g)?.label||g)+' · '+coverageLabel(String(key).split(':').slice(1).join(':'))}
function statusMatches(c,slot,ignore=''){
 const visit=[...slot.selected].filter(k=>groupOf(k)==='visit');
 if(ignore!=='visit'&&visit.length&&!visit.some(v=>visitMatch(c,v)))return false;
 const matches=[];
 for(const g of COVERAGE_GROUPS){if(ignore===g.id)continue;const picks=[...slot.selected].filter(k=>groupOf(k)===g.id);if(picks.length)matches.push(picks.includes(groupKey(g.id,c[g.id])))}
 return !matches.length||(slot.coverageMode==='any'?matches.some(Boolean):matches.every(Boolean));
}
function filterRows(base,slots,query='',exclude=-1){
 const q=fold(query.trim());
 return base.filter(c=>(!q||fold([c.name,c.pv,c.bairro,c.city,c.seller,c.address].join(' ')).includes(q))&&slots.every((slot,i)=>i===exclude||!slot.selected.size||(slot.category==='status'?statusMatches(c,slot):categoryById(slot.category).values(c).some(v=>slot.selected.has(v)))));
}
function facetOptions(base,slots,index,query=''){
 const slot=slots[index],cat=categoryById(slot.category),other=filterRows(base,slots,query,index);
 if(slot.category==='status'){
  return STATUS_GROUPS.flatMap(g=>{const specific=slot.coverageMode==='any'&&g.id!=='visit'?{...slot,selected:new Set([...slot.selected].filter(k=>groupOf(k)==='visit'))}:slot;const eligible=other.filter(c=>statusMatches(c,specific,g.id));return g.choices.map(v=>({value:groupKey(g.id,v),label:g.id==='visit'?visitLabels[v]:coverageLabel(v),group:g.id,count:eligible.filter(c=>g.id==='visit'?visitMatch(c,v):c[g.id]===v).length}))});
 }
 const values=new Set(base.flatMap(c=>cat.values(c))),counts=new Map();
 for(const c of other)for(const v of new Set(cat.values(c)))counts.set(v,(counts.get(v)||0)+1);
 for(const v of slot.selected)values.add(v);
 const rank=v=>{const n=cat.order?.indexOf(v)??-1;return n<0?999:n};
 return [...values].sort((a,b)=>rank(a)-rank(b)||String(a).localeCompare(String(b),'pt-BR',{numeric:!!cat.numeric})).map(value=>({value,label:value,count:counts.get(value)||0}));
}
const initSlots=()=>[{category:'orderDays',selected:new Set()},{category:'status',selected:new Set(),coverageMode:'all'},{category:'seller',selected:new Set()}];

const dayValues=raw=>{
 const tokens=fold(raw).split(/[^a-z]+/).map(x=>x.slice(0,3));
 return DAYS.filter(d=>tokens.includes(fold(d).slice(0,3)));
};
const purchaseValues=raw=>{
 const check=x=>x===true?'Com compra':x===false?'Sem compra':'Sem dados';
 return {candies:check(raw?.[0]),spirits:check(raw?.slice(1,4).some(x=>x===true)?true:raw?.slice(1,4).length===3&&raw.slice(1,4).every(x=>x===false)?false:null),artd:check(raw?.[4])};
};
let slots=initSlots(),owner=null,active=-1,ctx=null,initialized=false;
const E=id=>root.document.getElementById('dmFacet'+id);
const search=()=>ctx?.query||'';
function summary(slot){const cat=categoryById(slot.category),v=[...slot.selected].map(x=>slot.category==='status'?statusKeyLabel(x):x);if(!v.length)return slot.category==='status'?'Todos os status':cat.all;if(v.length===1)return v[0];return v.length+' selecionados';}
function renderButtons(){const el=E('Buttons');if(!el)return;el.innerHTML=slots.map((s,i)=>'<button type="button" class="dmFacetButton '+(s.selected.size?'active':'')+'" data-slot="'+i+'" aria-expanded="'+(active===i)+'" aria-label="'+esc(categoryById(s.category).label+' — '+summary(s))+'"><div><strong>'+esc(categoryById(s.category).label)+'</strong><small>'+esc(summary(s))+'</small></div><span aria-hidden="true">⌄</span></button>').join('');}
function renderOptions(){
 if(active<0||!ctx)return;
 const el=E('Options'),oldScroll=el.scrollTop,focused=root.document.activeElement?.dataset?.value,slot=slots[active],cat=categoryById(slot.category),q=fold(E('OptionSearch').value),isStatus=slot.category==='status';
 E('CoverageModeRow').hidden=!isStatus;E('CoverageMode').value=slot.coverageMode||'all';
 E('Hint').textContent=isStatus?'Sem visita e para voltar são situações diferentes. Combine com a cobertura do painel Karen.':slot.category==='seller'&&ctx.base.length&&ctx.base.every(c=>c.seller==='Sem vendedor cadastrado')?'Vínculos de vendedores ainda não recebidos da nuvem. O administrador pode recuperá-los em Nuvem e backup.':'Marque uma ou mais opções.';
 const options=facetOptions(ctx.base,slots,active,search()).filter(x=>fold([x.label||x.value,x.group?STATUS_GROUP_BY_ID(x.group)?.label:''].join(' ')).includes(q));
 const count=filterRows(ctx.base,slots,search(),active).length;
 const option=o=>'<label class="dmFacetOption '+(!o.count&&!slot.selected.has(o.value)?'zero':'')+'"><input type="checkbox" data-value="'+esc(o.value)+'" '+(slot.selected.has(o.value)?'checked':'')+'><span>'+esc(o.label||o.value)+'</span><small>'+o.count+'</small></label>';
 let body='';
 if(isStatus){for(const g of STATUS_GROUPS){const list=options.filter(o=>o.group===g.id);if(!list.length)continue;body+='<div class="dmFacetGroup"><span>'+esc(g.label)+'</span><button type="button" data-clear-group="'+g.id+'">Todos</button></div>'+list.map(option).join('')}}
 else body=options.map(option).join('');
 el.innerHTML='<label class="dmFacetOption dmFacetAll"><input type="checkbox" id="dmFacetAllValues" '+(!slot.selected.size?'checked':'')+'><span>'+esc(cat.all)+'</span><small>'+count+'</small></label>'+body;
 el.scrollTop=oldScroll;if(focused!==undefined)[...el.querySelectorAll('[data-value]')].find(e=>e.dataset.value===focused)?.focus({preventScroll:true});
}
function openFilter(i,button){const r=button.getBoundingClientRect();active=i;E('Title').textContent='Filtro '+(i+1);E('Category').innerHTML=CATS.map(c=>'<option value="'+c.id+'" '+(c.id===slots[i].category?'selected':'')+' '+(slots.some((s,k)=>k!==i&&s.category===c.id)?'disabled':'')+'>'+esc(c.label)+'</option>').join('');E('OptionSearch').value='';E('Options').scrollTop=0;E('Sort').value=ctx.sort;E('Overlay').hidden=false;E('Popover').hidden=false;renderButtons();renderOptions();const p=E('Popover');if(root.innerWidth>760){p.style.left=Math.max(12,Math.min(r.left,root.innerWidth-p.offsetWidth-12))+'px';p.style.top=Math.max(12,Math.min(r.bottom+7,root.innerHeight-p.offsetHeight-12))+'px'}E('Category').focus();}
function closeFilter(focus=true){const index=active;active=-1;if(!initialized)return;E('Overlay').hidden=true;E('Popover').hidden=true;renderButtons();if(focus&&index>=0)E('Buttons').querySelector('[data-slot="'+index+'"]')?.focus();}
function changed(){ctx?.onChange();}
function initialize(){if(initialized||!E('Buttons'))return;initialized=true;
 E('Buttons').addEventListener('click',e=>{const b=e.target.closest('[data-slot]');if(b&&ctx)openFilter(Number(b.dataset.slot),b)});
 E('Category').addEventListener('change',e=>{if(active<0)return;slots[active]={category:e.target.value,selected:new Set(),coverageMode:'all'};E('OptionSearch').value='';E('Options').scrollTop=0;changed()});
 E('Options').addEventListener('change',e=>{if(active<0)return;const s=slots[active];if(e.target.id==='dmFacetAllValues')s.selected.clear();else if('value'in e.target.dataset){const v=e.target.dataset.value;if(e.target.checked)s.selected.add(v);else s.selected.delete(v)}changed()});
 E('Options').addEventListener('click',e=>{const b=e.target.closest('[data-clear-group]');if(!b||active<0)return;const s=slots[active];for(const key of [...s.selected])if(groupOf(key)===b.dataset.clearGroup)s.selected.delete(key);changed()});
 E('CoverageMode').addEventListener('change',e=>{if(active>=0&&slots[active].category==='status'){slots[active].coverageMode=e.target.value;changed()}});
 E('OptionSearch').addEventListener('input',renderOptions);
 E('Close').onclick=E('Apply').onclick=E('Overlay').onclick=()=>closeFilter();
 E('ResetSlot').onclick=()=>{if(active>=0){slots[active].selected.clear();changed()}};
 E('ClearAll').onclick=()=>{clear();ctx?.onClear()};
 E('Sort').onchange=e=>ctx?.onSort(e.target.value);
 root.document.addEventListener('keydown',e=>{if(e.key==='Escape'&&active>=0){e.preventDefault();closeFilter()}});
}
function clear(){slots.forEach(s=>s.selected.clear());}
function setOwner(next){if(owner!==next){owner=next;clear();closeFilter(false);}}
function setStatus(v,whole=false){if(whole)clear();if(v==='all'){const s=slots.find(s=>s.category==='status');if(s)for(const k of [...s.selected])if(groupOf(k)==='visit')s.selected.delete(k);return;}
 const map={done:'Visitados',pending:'Pendentes',unknown:'Sem confirmação',returning:'Para voltar',completed:'Feitas',needsAction:'Sem visita ou retorno',unclassified:'Visita sem detalhe'};if(!map[v])return;
 let i=slots.findIndex(s=>s.category==='status');if(i<0){i=1;slots[i]={category:'status',selected:new Set(),coverageMode:'all'};}
 for(const k of [...slots[i].selected])if(groupOf(k)==='visit')slots[i].selected.delete(k);slots[i].selected.add(map[v]);
}
function statusChoice(){const s=slots.find(s=>s.category==='status');const v=[...(s?.selected||[])].filter(k=>groupOf(k)==='visit');return v.length===0?'all':v.length===1?({'Visitados':'done','Pendentes':'pending','Sem confirmação':'unknown','Para voltar':'returning','Feitas':'completed','Sem visita ou retorno':'needsAction','Visita sem detalhe':'unclassified'}[v[0]]||''):'';
}
function apply(base,query){return filterRows(base,slots,query);}
function render(context){ctx=context;initialize();if(!initialized)return;renderButtons();if(active>=0)renderOptions();}
const api={CATS,STATUS_GROUPS,initSlots,filterRows,facetOptions,dayValues,purchaseValues,apply,render,setOwner,setStatus,statusChoice,clear,close:closeFilter};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.dmFacets=api;
})(typeof window!=='undefined'?window:globalThis);
