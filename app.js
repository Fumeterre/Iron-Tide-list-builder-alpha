/* Iron Tide Army Builder — local-first, sans serveur.
 * Données : data.js (généré par tools/import_odb.py depuis les OdB Excel V3.60 et le Budget détaillé V3.60). */
'use strict';
const APP_VERSION='V4.9',DATA_VERSION=(window.IRON_TIDE_DATA?.meta?.version)||'V3.60';
const $=id=>document.getElementById(id), E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const id=()=>Math.random().toString(36).slice(2,11),money=n=>Number.isFinite(n)?`${Math.round(n*100)/100} pts`:'prix indisponible';
// data.js expose window.IRON_TIDE_DATA ; repli sur les anciens blocs JSON intégrés à index.html.
const DATA=window.IRON_TIDE_DATA||($('catalogue-data')?{catalogue:JSON.parse($('catalogue-data').textContent),baremes:JSON.parse($('baremes-data').textContent),doctrines:JSON.parse($('doctrines-data').textContent)}:null);
if(!DATA){document.getElementById('app').innerHTML='<p style="padding:20px">Données introuvables : vérifier que <b>data.js</b> est présent à côté de index.html.</p>';throw new Error('data.js manquant');}
const DB=DATA.catalogue,B=DATA.baremes,DOC=DATA.doctrines,ID_ALIASES=DATA.idAliases||{};
// Captures : uniquement les références explicitement présentes dans l’OdB de la nation receveuse.
// Les canons tractés capturés ont +1 niveau de rareté (plafond ***), sans Agent double automatique.
 // Aucun véhicule capturé synthétique n’est créé : les variantes doivent provenir des OdB.
const MOTO=B.universalTransport?.Motos??5;
DB.push({id:'universal-motos',nation:'Allemagne',name:'Motos (transport universel)',kind:'transport',formations:['transport'],subtype:'Motos',traction:'roues',size:'TP',speed:'Très rapide',armor:'Non blindé',traits:'Transport (1)',costs:{Early:MOTO,Mid:MOTO,Late:MOTO},source:'Transport universel',sourceRow:0,universal:true});
const SIDECAR={standard:B.universalTransport?.standard??3,mmg:B.universalTransport?.mmg??5,hmg:B.universalTransport?.hmg??7};
for(const x of DB){if(!x.captured)continue;if(x.kind==='gun'&&/tract/i.test(String(x.mounting||''))){x.rarity=Math.min(3,Number(x.rarity||0)+1);x.agentDouble=false;}else{x.agentDouble=true;x.rarity=Math.max(1,Number(x.rarity||0));}}
const KINDS={offtable:'Artillerie hors table',reserve:'Infanterie de Réserve',scout:'Section d’éclaireurs',horseScout:'Éclaireurs à cheval',sniper:'Section de snipers URSS',inf:'Infanterie',cav:'Cavalerie',genie:'Génie',recon:'Reconnaissance blindée',reconMotor:'Reconnaissance motorisée',light:'Chars légers',medium:'Chars moyens',heavy:'Chars lourds',assault:'Canons d’assaut',td:'Chasseurs de chars',at:'Antichar',art:'Artillerie rapprochée',aa:'Antiaérien',air:'Support aérien',transport:'Transports / soutien',fort:'Fortifications'};
const PERIOD_END_YEAR={Pre:1938,Early:1941,Mid:1943,Late:1945,Weird:1949};
const FRONTS=['EST','OUEST','AFRIQUE','ITALIE','FINLANDE','ASIE'];
// La période est déduite de l'année, y compris après chargement/import.
// OdB V3.60 : Pré-War 1936-38, Early 1939-41, Mid 1942-43, Late 1944-45, Weird War 1946-49.
const periodForYear=y=>Number(y)<=1938?'Pre':Number(y)<=1941?'Early':Number(y)<=1943?'Mid':Number(y)<=1945?'Late':'Weird';
const YEAR_MIN=1936,YEAR_MAX=1949;
function syncPeriodFromYear(){state.year=Math.max(YEAR_MIN,Math.min(YEAR_MAX,Math.floor(Number(state.year)||1945)));state.period=periodForYear(state.year);}
// Les tableaux de l'OdB Word allemand couvrent 1939-1945 : avant 1939 on applique 1939, après 1945 on applique 1945.
const deYearClamp=()=>Math.max(1939,Math.min(1945,Number(state.year)||1945));

const PERIOD=[['Pre','Pré-War'],['Early','Early War'],['Mid','Mid War'],['Late','Late War'],['Weird','Weird War']],EXPS=['Novice','Vétéran','Élite','As'],MORALES=['Hésitant','Vaillant','Tenace'];
let state={name:'Ma force Iron Tide',front:'EST',period:'Late',year:1945,month:12,season:'',budget:2000,fortBudget:300,independentForts:[],corps:[{id:id(),nation:'Allemagne',group:'standard',doctrine:0,formations:[]}] ,custom:[]};
let view='army',search='',editId=null;
const CATALOG_INDEX=new Map(DB.map(x=>[x.id,x]));
// Indexation paresseuse : le catalogue statique ne change pas ; les personnalisations
// sont reindexées au début de chaque cycle d'interface.
let customIndex=new Map(),allCache=null,candidateCache=new Map();
function refreshIndexes(){customIndex=new Map((state.custom||[]).map(x=>[x.id,x]));allCache=DB.concat(state.custom||[]);candidateCache.clear();}
const all=()=>allCache||DB.concat(state.custom||[]),item=key=>CATALOG_INDEX.get(key)||CATALOG_INDEX.get(ID_ALIASES[key])||customIndex.get(key)||state.custom.find(x=>x.id===key),corps=key=>state.corps.find(x=>x.id===key),formation=key=>state.corps.flatMap(c=>c.formations).find(f=>f.id===key);
const normalizeMorale=v=>v==='Déterminé'?'Vaillant':v;
const deFromSeptember1944=()=>Number(state.year)>1944||(Number(state.year)===1944&&Number(state.month||12)>=9);
const normalizeExp=v=>typeof v==='string'&&/^entra[iî]n[eé]$/i.test(v.trim())?'Vétéran':v;
const opts=(arr,val)=>arr.map(x=>{let [v,label]=Array.isArray(x)?x:[x,x];return `<option value="${E(v)}" ${String(v)===String(normalizeExp(val))?'selected':''}>${E(label)}</option>`}).join('');
const sel=(key,arr,val,extra='')=>`<select data-action="${key}" ${extra}>${opts(arr,val)}</select>`;
const field=(name,action,value,typ='text',extra='')=>`<label>${name}<input data-action="${action}" type="${typ}" value="${E(value)}" ${extra}></label>`;
// V4.8 : les options sont des boutons bascule (la case à cocher reste dans le bouton, masquée, pour le clavier
// et les gestionnaires « change »). Le prix final « (+N pts) » est affiché en pastille à droite du nom.
function optParts(label){const m=String(label).match(/^(.*?)\s*\(((?:\+|−|-)\s*[^()]*|0 pt[s]?)\)(.*)$/);return m?{name:m[1],price:m[2],rest:m[3].replace(/^\s*·\s*/,'')}:{name:label,price:'',rest:''}}
function optButtonInner(label){const p=optParts(label);return `<span class="opt-name">${p.name}${p.rest?`<small>${p.rest}</small>`:''}</span>${p.price?`<span class="opt-price">${p.price}</span>`:''}`}
const chk=(label,act,checked,extra='')=>`<label class="opt-btn${checked?' on':''}"><input type="checkbox" class="opt-input" data-action="${act}" ${checked?'checked':''} ${extra}>${optButtonInner(label)}</label>`;
const optStatic=(label,kind,title='')=>`<span class="opt-btn ${kind}"${title?` title="${title}"`:''}>${optButtonInner(label)}</span>`;
const mkUnit=()=>({id:id(),type:'Ligne',command:false,exp:null,morale:null,osc:false,fan:false,as:false,options:[],transportId:''});
const mkFormation=(kind,corpId)=>({id:id(),corpId,kind,name:KINDS[kind],exp:'Vétéran',morale:'Vaillant',osc:false,fan:false,units:[],structure:kind==='reserve'?'reserve':['scout','horseScout'].includes(kind)?'scout':kind==='sniper'?'sniper':'standard',size:'standard',infType:'Ligne',engineer:false,reinforceEngineer:false,sections:[],hq:mkUnit(),reserveUnits:[],scoutSource:'',scoutType:'Ligne',scoutCount:3,sniperCount:2,sniperHQ:'Réserve',models:[],support:[],obs:false,command:false,forts:[]});
const isInf=f=>['inf','cav','genie','reserve','scout','horseScout','sniper'].includes(f.kind),isGun=f=>['at','art','aa'].includes(f.kind),isArmor=f=>['light','medium','heavy','assault','td'].includes(f.kind);
const isEligibleAs=f=>isArmor(f)||isGun(f)||f.kind==='air';
// Toutes les formations ont un coût structurel nul : seules les unités, options et supports sont facturés.
function baseFormation(f){return 0}
function adjust(base,exp,morale,osc,fan){if(base==null)return null;let tier=base<=100?0:base<=200?1:2;return base+(B.experience[normalizeExp(exp)]?.[tier]||0)+(B.morale[normalizeMorale(morale)]??0)+(osc?B.morale.Oscillant:0)+(fan?B.morale.Fanatique:0)}
function unitPrice(f,u){let table=['cav','horseScout'].includes(f.kind)?B.cav:B.inf,extra=['cav','horseScout'].includes(f.kind)?B.cavOptions:B.infOptions;let n=(table[u.type]||0)+(u.command?(table.Commandement||0):0);for(let opt of u.options)n+=extra[opt]||0;let tr=item(u.transportId);if(tr){let p=tr.costs[state.period];if(p==null)return null;n+=p}return adjust(n,u.exp||f.exp,u.morale||f.morale,u.osc||f.osc,u.fan||f.fan)}
function canAdaptTracks(x){return /^(chenill[eé]|semi[- ]?chenill[eé])/i.test(String(x?.traction||'').trim())}
// Restrictions nationales et catégories, appliquées aussi aux anciennes sauvegardes.
function zimmeritEligible(x){
 if(!x||x.nation!=='Allemagne'||x.kind!=='armor')return false;
 const role=String(x.armorRole||'').toLowerCase();
 const desc=[x.name,x.subtype,x.type].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const front=Number(String(x.armor||'').match(/\d+/)?.[0]||0);
 const engineer=/genie|pionier|pioneer|bergepanzer|raumpanzer|minenraum|bruckenleger|brueckenleger|bruckenleger|flammpanzer|flam(m)?|dozer/.test(desc);
 const assault=role==='assault'||/canon d.assaut|sturmgeschutz|sturmpanzer/.test(desc);
 const heavyTD=/jagdtiger|jagdpanther|ferdinand|elefant|chasseur de chars lourd/.test(desc)||(role==='td'&&front>=17);
 return role==='medium'||role==='heavy'||engineer||assault||heavyTD;
}
const VEHICLE_EQUIPMENT={
 light:['Blindage improvisé','Schürzen','MG antiaérienne','HMG antiaérienne','Plateforme radio'],
 medium:['Blindage improvisé','Schürzen','Optique IR','MG antiaérienne','HMG antiaérienne','Plateforme radio'],
 heavy:['Blindage improvisé','Schürzen','Optique IR','MG antiaérienne','HMG antiaérienne','Plateforme radio'],
 assault:['Schürzen','Optique IR','MG antiaérienne','HMG antiaérienne'],
 td:['Télémètre','Schürzen','Optique IR','MG antiaérienne','HMG antiaérienne'],
 selfpropelled:['Télémètre','MG antiaérienne','HMG antiaérienne'],
 transport:['MG antiaérienne','HMG antiaérienne','Transport de munitions','Plateforme radio','Plateforme de réparation','Équipement génie'],
 engineer:['Équipement génie','Lames Rhino','Lame bulldozer','Roll Miner','Masses Crab','2 traverses','Pont','Fascine']
};
function vehicleCategory(x){if(x?.id==='universal-motos')return 'motos';if(x?.kind==='transport')return 'transport';let role=String(x?.armorRole||'').toLowerCase();let name=String(x?.name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();if(/genie|pionier|pioneer|bergepanzer|raumpanzer|minenraum|bruckenleger|brueckenleger|crab|dozer/.test(name))return 'engineer';if(x?.kind==='gun'&&x?.mounting!=='tracté')return 'selfpropelled';return VEHICLE_EQUIPMENT[role]?role:null}
function isExtraAllowed(x,k){let cat=vehicleCategory(x);if(cat==='motos')return false;if(k==='Zimmerit')return true;if(/chenilles adaptées/i.test(k))return state.front==='EST'&&canAdaptTracks(x);if(!cat)return true;return VEHICLE_EQUIPMENT[cat].some(v=>normEquipment(v)===normEquipment(k))}
function tankArmorEligible(x){return x?.kind==='armor'&&['light','medium','heavy'].includes(String(x.armorRole||'').toLowerCase());}
// Budget V3.60 : blindage additionnel facturé par zone (5 pts) —
// Schürzen : caisse latérale, tourelle ; Blindage improvisé : caisse frontale, caisse latérale, tourelle.
const ARMOR_ZONES={
 'Schürzen':[['caisse-laterale','Caisse latérale','Schürzen caisse latérale'],['tourelle','Tourelle (frontale & latérale)','Schürzen tourelle frontale & Latérale']],
 'Blindage improvisé':[['caisse-frontale','Caisse frontale','Blindage improvisé caisse frontale'],['caisse-laterale','Caisse latérale','Blindage improvisé caisse latérale'],['tourelle','Tourelle (frontale & latérale)','Blindage improvisé tourelle frontal & latérale']]
};
function vehicleOptionPrice(label){const key=normEquipment(label);for(const [k,v] of Object.entries(B.vehicleOptions||{}))if(normEquipment(k)===key)return v;return null}
// Anciennes sauvegardes : armorHull / armorTurret -> zones.
function armorZones(m){if(Array.isArray(m.armorZones))return m.armorZones;const z=[];if(m.armorHull)z.push(m.armorExtra==='Schürzen'?'caisse-laterale':'caisse-frontale');if(m.armorTurret)z.push('tourelle');return z}
function armorZoneIncluded(x,type,zone){const c=normEquipment(x?.constant||'');if(type==='Schürzen')return zone==='tourelle'?/schurzen tourelle/.test(c):/schurzen caisse/.test(c);return false}
function armorZonePrice(type,zone){const def=(ARMOR_ZONES[type]||[]).find(z=>z[0]===zone);if(!def)return null;return vehicleOptionPrice(def[2])??vehicleOptionPrice(type)??5}
function armorExtraPrice(m,x){if(!tankArmorEligible(x)||!ARMOR_ZONES[m.armorExtra])return 0;if(!allowedVehicleOption(x,m.armorExtra))return null;let n=0;for(const z of armorZones(m)){if(armorZoneIncluded(x,m.armorExtra,z))continue;const p=armorZonePrice(m.armorExtra,z);if(p==null)return null;n+=p}return n}
function armorExtraMarkup(f,m,x){
 if(!tankArmorEligible(x))return '';
 const current=m.armorExtra||'',zones=armorZones(m),eligible=Object.keys(ARMOR_ZONES).filter(k=>allowedVehicleOption(x,k)&&(odbOptionalEquipment(x,k)||isExtraAllowed(x,k)||current===k));
 const entries=eligible.map(k=>`<div class="unit"><b>${E(k)}</b><div class="options">${ARMOR_ZONES[k].map(([z,label])=>armorZoneIncluded(x,k,z)?optStatic(`${E(k)} · ${E(label)} <small>de série</small>`,'included'):chk(`${E(k)} · ${E(label)} (+${money(armorZonePrice(k,z))})`,'armorZone',current===k&&zones.includes(z),`data-f="${f.id}" data-m="${m.id}" data-value="${E(k)}" data-zone="${z}"`)).join('')}</div></div>`);
 return entries.length?`<details class="unit"><summary>Blindage optionnel — par zone (Budget V3.60)</summary>${entries.join('')}<p class="muted">Une seule catégorie de blindage additionnel à la fois ; chaque zone cochée est facturée. Schürzen : Allemagne uniquement, à partir de 1943.</p></details>`:'';
}
function engineerCargoPrice(m,x){if(!(m.options||[]).includes('Équipement génie')||!allowedVehicleOption(x,'Équipement génie'))return 0;const qty=(v,max)=>Math.max(0,Math.min(max,Math.trunc(Number(v)||0)));return qty(m.engineerPanzerfaust,3)*(B.infOptions['Panzerfaust']||0)+qty(m.engineerCharges,2)*(B.infOptions['Charge explosive']||B.infOptions['Charges explosives']||0)}
function panzerfaustCount(f){let units=[f.hq,...(f.reserveUnits||[]),...(f.sections||[]).flatMap(x=>x.units),...(f.engineerSection?.units||[])];return units.reduce((n,u)=>n+(u?.options||[]).filter(k=>/panzerfaust/i.test(k)).length,0)}
function panzerfaustLimit(f){return Number.isFinite(f.panzerfaustLimit)?f.panzerfaustLimit:3}
// Groupe 2 : le plafond Panzerfaust s'applique par section, non à la compagnie entière.
function panzerfaustInSection(sec){return (sec?.units||[]).reduce((n,u)=>n+(u.options||[]).filter(k=>/panzerfaust/i.test(k)).length,0)}
function panzerfaustCanAdd(f,u){const sec=(f.sections||[]).find(s=>(s.units||[]).some(x=>x.id===u.id));return !sec||panzerfaustInSection(sec)<panzerfaustLimit(f)}
function allowedVehicleOption(x,k){
 {const o=odbExtra(x,k);if(o)return o.avail;}
 const key=normEquipment(k);
 if(key==='optique ir')return x?.nation==='Allemagne';
 if(key==='stabilisateur')return x?.nation==='USA';
 if(key==='zimmerit')return state.year>=1943&&zimmeritEligible(x);if(key==='schurzen')return x?.nation==='Allemagne'&&state.year>=1943&&tankArmorEligible(x)&&isExtraAllowed(x,k);
 if(key==='roquettes tulip')return x?.nation==='Commonwealth'&&formationsOf(x).includes('medium')&&state.year>=1944;
 if(odbMgOption(x,k))return true;
 if(!isExtraAllowed(x,k))return false;
 return true;
}
function allowedDraftOption(k){
 const key=normEquipment(k);
 if(key==='optique ir')return draft.nation==='Allemagne';
 if(key==='stabilisateur')return draft.nation==='USA';
 if(key==='zimmerit')return state.year>=1943&&draft.kind==='armor'&&draft.nation==='Allemagne'&&(!draft.sourceId||zimmeritEligible(item(draft.sourceId)));
 return true;
}
const INF_GROUPS={
 'Traits':['Reco','Indépendantes','Tirailleurs','Chasseurs de char','Troupe de montagne','Commando','Troupe Coloniale','Résistant/partisan'],
 'Équipements antipersonnel':['Grenade','Grenade à fusil','Grenade fumigène','Marqueur fumigène'],
 'Équipements antichar':['Grenade Antichar','Grenade Antichar à fusil','Mine Magnétique','Charge explosive','Panzerfaust','Goliath (Allemagne)','Borgward IV'],
 'Autres équipements':['Cordes/échelles','Canot','Armure']};
function infantryOptionsUI(f,u,sec){const base=infOptTable(f),extras=(!('Optique IR' in base)&&infIrAllowed(f,u))?{...base,'Optique IR':INF_IR_PRICE()}:base,eng=!!(f.engineer||sec?.genie),nation=corps(f.corpId)?.nation;
 const grouped=new Set(Object.values(INF_GROUPS).flat());const groups={...INF_GROUPS,'Autres équipements disponibles':Object.keys(extras).filter(k=>!grouped.has(k))};return Object.entries(groups).map(([group,keys])=>{const choices=keys.filter(k=>k in extras&&(!ENGINEER_RE.test(k)||eng||(deG2(f)&&deG2UnitAllowed(f,k)))&&(!/goliath|borgward/i.test(k)||nation==='Allemagne')&&(!['Reco','Indépendantes'].includes(k)||!['scout','horseScout'].includes(f.kind))&&(!deG2(f)||!g2Table(f)?.unit?.length||!/panzerfaust|charges? explosives?|grenades? fumig|v[eé]los?$/i.test(k)||deG2UnitAllowed(f,k))&&(k!=='Optique IR'||infIrAllowed(f,u)));
 return `<details class="option-category"><summary>${E(group)} (${choices.filter(k=>(u.options||[]).includes(k)).length})</summary><div class="options">${choices.map(k=>chk(`${E(k)} (+${money(extras[k])})`,'g3UnitOption',(u.options||[]).includes(k),`data-f="${f.id}" data-u="${u.id}" data-value="${E(k)}"`)).join('')||'<span class="muted">Aucune option disponible</span>'}</div></details>`}).join('');
}
function cloneIds(obj){const copy=JSON.parse(JSON.stringify(obj));const walk=v=>{if(!v||typeof v!=='object')return;if(Array.isArray(v)){v.forEach(walk);return}for(const [k,x] of Object.entries(v)){if(k==='id')v[k]=id();else if(k!=='catalogId'&&k!=='corpId'&&k!=='transportId'&&k!=='tractorId'&&k!=='scoutSource')walk(x)}};walk(copy);return copy}
function airCategory(x){if(x?.airCategory)return x.airCategory;let t=[x.name,x.subtype,x.type,x.traits,x.weapon].join(' ').toLowerCase();if(/bombardier|bomber|heinkel he 111|he 111|ju 88|pe-8|tb-3|il-4|db-3|b-17|b-24|tu-2/.test(t))return 'Bombardier';if(/attaque|assaut|stuka|ju 87|il-2|il-10|hs 129|strike|chasseur-bombardier|fighter.bomber|fw 190 f|su-2|pe-2/.test(t))return 'Attaque';return 'Chasse'}
// V4.5 : l'artillerie hors table coûte 0,75 × le prix de ses pièces (pièce de l'OdB ou coût saisi).
function artilleryOfftablePrice(f){if(f.kind!=='offtable')return 0;const qty=f.batterySize==='full'?6:3;const unit=offtableUnitCost(f);return unit==null?null:Math.ceil(qty*unit*OFFTABLE_COEF)}
function modelPrice(f,m){let x=item(m.catalogId);if(!x)return null;let base=m.customPrice!=null?Number(m.customPrice):x.costs?.[state.period];if(base==null||!Number.isFinite(base))return null;let extras=0;for(const k of (m.options||[])){if(!allowedVehicleOption(x,k)||equipmentIncluded(x,k))return null;const price=optionCost(x,k);if(price==null)return null;extras+=price;}if(!logisticOptionsValid(m))return null;if(m.armorExtra&&!allowedVehicleOption(x,m.armorExtra))return null;if(m.chenilles&&state.front==='EST'&&canAdaptTracks(x))extras+=B.vehicleOptions['Chenilles adaptées']||5;if(x.id==='universal-motos')extras+=(SIDECAR[m.sidecar]||0);extras+=engineerCargoPrice(m,x);let armorExtra=armorExtraPrice(m,x);if(armorExtra==null)return null;extras+=armorExtra;let droneCost=deEngineerDronePrice(f,m,x);if(droneCost==null)return null;extras+=droneCost;let p=adjust(base+extras,m.exp||f.exp,m.morale||f.morale,m.osc??f.osc,m.fan??f.fan);if(m.escort&&escortAllowed(f)){let ep=escortPrice(f,m);if(ep!=null)p+=ep}if(m.tractorId){let t=item(m.tractorId);if(t){if(t.costs[state.period]==null)return null;p+=t.costs[state.period]}}return p}
function formationPrice(f){let n=baseFormation(f);if(isInf(f)){let base=infantryFormationPrice(f);if(!deG2(f))return base;let extra=deG2SupportPrice(f);return base==null||extra==null?null:base+extra;}if(f.kind==='offtable')return artilleryOfftablePrice(f);for(let u of f.units){let p=unitPrice(f,u);if(p==null)return null;n+=p}for(let m of f.models){let p=modelPrice(f,m);if(p==null)return null;n+=p}if(!['light','medium','heavy','recon','assault','td','air','transport'].includes(f.kind))for(let s of f.support)n+=supportCost(s);if(f.obs)n+=B.support['Observateur supplémentaire']||15;if(f.obsTransportId){let tp=transportPrice(f.obsTransportId,f.obsSidecar);if(tp==null)return null;n+=tp}for(let k of f.forts)n+=B.fortifications[k]||0;return n}
function rareOf(x){if(!x)return 0;let r=x.rarity||0;if(x.obsolete)r=Math.max(r,2);return r}
function rarity(f){let r=Math.max(0,...f.models.map(m=>modelRarity(m)));let c=corps(f.corpId);return c?.nation==='URSS'&&c.group==='guard'?Math.max(2,r):r}
function frontOk(x){
 const t=String(x.theater||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
 if(!t||/^(ALL|TOUS|TOUS FRONTS)$/.test(t))return true;
 // Les fronts de l'OdB sont des théâtres autorisés, pas des noms à égalité stricte.
 const patterns={EST:/FRONT\s*EST|FRON\s*EST|RUSS|SOVI|POLOG|FINLAND|FINLAN/,OUEST:/FRONT\s*OUEST|FRONT\s*OEST|FRANCE|NORMAND|ARDENN|BELGI|NORVEGE/,AFRIQUE:/AFRI|TUNIS|LIBY|EGYP/,ITALIE:/ITAL|SICIL/,FINLANDE:/FINLAN|FRONT\s*EST/,ASIE:/ASIE|PACIFI|BIRMAN|INDE/};
 return !!patterns[state.front]?.test(t);
}
// V3.56 — groupes d'armées et unités détachées (colonnes AG–AJ des OdB).
const SOV_GROUPS=[['patriotic','Armée patriotique'],['guard','Garde soviétique'],['reserve','Réserve'],['nkvd','NKVD']];
// Nations disponibles : groupes d'armées (colonnes « Groupe … War » des OdB) et types de corps
// (colonne « Affectation de formation »). corpsFilter : la colonne Affectation filtre les références.
const NATIONS={
 Allemagne:{label:'Allemagne',css:'de',groups:[['standard','Heer'],['ss','SS'],['luftwaffe','Luftwaffe'],['reserve','Réserve']],defaultGroup:'standard',corpsTypes:[['infanterie','Corps d’infanterie'],['blinde','Corps blindé']],corpsFilter:true},
 URSS:{label:'URSS',css:'urss',groups:SOV_GROUPS,defaultGroup:'patriotic',corpsTypes:[['infanterie','Corps d’infanterie'],['blinde','Corps blindé'],['aeroportees','Troupes aéroportées'],['montagne','Fusiliers de montagne']],corpsFilter:true},
 Commonwealth:{label:'Commonwealth',ordersReady:true,css:'uk',groups:[['britanniques','Britanniques'],['ecossais','Écossais'],['canadiens','Canadiens'],['tchecoslovaques','Tchécoslovaques'],['polonais','Polonais'],['asie','Asie-Pacifique'],['reserve','Réserve']],defaultGroup:'britanniques',corpsTypes:[['infanterie','Compagnie d’infanterie'],['blinde','Compagnie blindée']],corpsFilter:true,provisional:false},
 Pologne:{label:'Pologne',css:'pl',groups:[['wp1939','Armée polonaise (1939)'],['lwp','Armée populaire (LWP)'],['reserve','Réserve']],defaultGroup:'wp1939',corpsTypes:[['infanterie','Division d’infanterie'],['blinde','Brigade blindée'],['cavalerie','Brigade de cavalerie']],corpsFilter:true,provisional:true}
};
const nationOf=c=>NATIONS[c?.nation]||NATIONS.Allemagne;
function groupKey(c){const n=nationOf(c);if(c.nation==='URSS'&&c.group==='standard')return 'patriotic';return n.groups.some(g=>g[0]===c.group)?c.group:n.defaultGroup}
function groupLabel(c){const n=nationOf(c);return (n.groups.find(g=>g[0]===groupKey(c))||n.groups[0])[1]}
function corpsTypeLabel(c){const n=nationOf(c);return (n.corpsTypes.find(t=>t[0]===(c.armyCorps||'infanterie'))||n.corpsTypes[0])[1]}
// Affectation de formation (URSS / Commonwealth / Pologne) : une référence affectée à un autre
// type de corps n'est pas recrutable. Les références sans affectation restent ouvertes.
// Allemagne : l'affectation (Grenadier / Panzergrenadier) est choisie par le joueur avec le groupe.
const DE_AFFECTATIONS=[['grenadier','Grenadier'],['panzergrenadier','Panzergrenadier'],['fallschirmjager','Fallschirmjäger'],['gebirgsjager','Gebirgsjäger']];
// Troupes spécialisées : accès à leurs références propres + celles de l'infanterie de ligne.
const AFFECTATION_INHERIT={fallschirmjager:['grenadier'],gebirgsjager:['grenadier'],aeroportees:['infanterie'],montagne:['infanterie']};
function corpsAffectationKey(c){if(c?.nation!=='Allemagne')return c?.armyCorps||'infanterie';if(DE_AFFECTATIONS.some(a=>a[0]===c.germanAffectation))return c.germanAffectation;return c.germanPanzergrenadier?'panzergrenadier':'grenadier'}
function corpsAffectationLabel(c){if(c?.nation!=='Allemagne')return corpsTypeLabel(c);return (DE_AFFECTATIONS.find(a=>a[0]===corpsAffectationKey(c))||DE_AFFECTATIONS[0])[1]}
function corpsTypeOk(x,c){if(!nationOf(c).corpsFilter||x?.universal||!Array.isArray(x?.corpsRestrictions)||!x.corpsRestrictions.length)return true;const k=corpsAffectationKey(c);return [k,...(AFFECTATION_INHERIT[k]||[])].some(a=>x.corpsRestrictions.includes(a))}
function groupFlags(x,c){if(!x||!c)return {native:true,detached:false,eligible:true};if(x.universal||x.catalogueLegacy)return {native:true,detached:false,eligible:true};if(!x.groupByPeriod){const ok=corpsTypeOk(x,c);return {native:ok,detached:false,eligible:ok}};let tags=x.groupByPeriod[state.period]||[],group=groupLabel(c);
 // Une unité « Détachée » peut rejoindre n'importe quel groupe et n'importe quelle compagnie (affectation ignorée).
 let native=tags.includes(group)&&corpsTypeOk(x,c),detached=!native&&tags.includes('Détachée');return {native,detached,eligible:native||detached}}
function isDetached(x,c){return groupFlags(x,c).detached}
// V4.3 : une unité détachée rend sa FORMATION détachée.
// Limite : 3 formations détachées par groupe de combat (corps) ; Réserve soviétique : 2.
const DETACHED_FORMATION_LIMIT=3;
const LIST_DETACHED_LIMIT=DETACHED_FORMATION_LIMIT; // compatibilité
function detachedLimit(c){return c.nation==='URSS'&&c.group==='reserve'?2:DETACHED_FORMATION_LIMIT}
function formationDetached(f,c){c=c||corps(f.corpId);if(!c)return false;if((f.models||[]).some(m=>isDetached(item(m.catalogId),c)))return true;return c.nation==='URSS'&&c.group==='nkvd'&&!['inf','reserve','genie','cav','scout','horseScout','sniper'].includes(f.kind)&&!(f.models||[]).length}
function detachedCount(c){return c.formations.filter(f=>formationDetached(f,c)).length}
function listDetachedCount(){return state.corps.reduce((n,c)=>n+detachedCount(c),0)}
function sovProfile(f){let c=corps(f.corpId);if(c?.nation!=='URSS')return null;let g=c.group==='standard'?'patriotic':c.group;return {g,inf:['inf','reserve','genie','scout','sniper'].includes(f.kind)}}
function sovExpChoices(f,command=false){let p=sovProfile(f);if(!p)return EXPS.filter(x=>x!=='As'||isEligibleAs(f));if(p.g==='patriotic')return command?['Novice','Vétéran']:p.inf?['Novice','Vétéran']:['Novice'];if(p.g==='reserve')return command?['Novice','Vétéran']:['Novice'];if(p.g==='guard')return EXPS.filter(x=>x!=='Novice'&&(x!=='As'||isEligibleAs(f)));return EXPS.filter(x=>x!=='As'||isEligibleAs(f))}
function sovMoraleChoices(f){let p=sovProfile(f);return !p?MORALES:p.g==='patriotic'?['Hésitant','Vaillant']:p.g==='reserve'?['Hésitant']:p.g==='guard'?['Vaillant','Tenace']:MORALES}
function sovIssues(f){let p=sovProfile(f),out=[];if(!p)return out;let exp=normalizeExp(f.exp),mor=normalizeMorale(f.morale);if(!sovExpChoices(f).includes(exp))out.push('Expérience non autorisée pour '+groupLabel(corps(f.corpId)));if(!sovMoraleChoices(f).includes(mor))out.push('Moral non autorisé pour '+groupLabel(corps(f.corpId)));for(const m of f.models){if(m.exp&&!sovExpChoices(f,!!(m.command||f.command)).includes(normalizeExp(m.exp)))out.push('Expérience du véhicule '+(item(m.catalogId)?.name||'')+' non autorisée');if(m.morale&&!sovMoraleChoices(f).includes(normalizeMorale(m.morale)))out.push('Moral du véhicule non autorisé');}if(isInf(f)){let units=[f.hq,...(f.sections||[]).flatMap(s=>s.units||[]),...(f.reserveUnits||[])];for(const u of units){if(u.exp&&!sovExpChoices(f,u===f.hq||!!u.command).includes(normalizeExp(u.exp)))out.push('Expérience individuelle non autorisée');if(u.morale&&!sovMoraleChoices(f).includes(normalizeMorale(u.morale)))out.push('Moral individuel non autorisé')}}return [...new Set(out)]}
function sovAsCount(c){return c.formations.reduce((n,f)=>n+(f.exp==='As'?1:0)+(f.models||[]).filter(m=>m.exp==='As').length,0)}
function sovCorpsIssues(c){if(c.nation!=='URSS')return [];let a=[],g=c.group==='standard'?'patriotic':c.group;if(g==='patriotic'&&sovAsCount(c)>1)a.push('Armée patriotique : un seul As par corps');if(g==='reserve'&&sovAsCount(c)>0)a.push('Réserve : aucun As autorisé');if(g==='nkvd')for(const f of c.formations)if(!['inf','reserve','genie','cav','scout','horseScout','sniper'].includes(f.kind)&&!f.models.length)a.push('NKVD : formation non dédiée sans unité détachée : '+f.name);return a}
function available(x,c){
 if(x.nation!==c.nation&&!x.universal)return false;
 if(x.costs?.[state.period]==null)return false;
 if(!frontOk(x))return false;
 if(!groupFlags(x,c).eligible)return false;
 // Les périodes d'introduction et les fronts sont définis dans les colonnes OdB.
 // Une ancienne date importée ne doit pas contredire la période corrigée dans l'Excel.
 return true;
}
// Multi-rôles : une référence OdB peut figurer dans plusieurs formations, sans duplication du catalogue.
// V4.0 : la feuille OdB d'origine définit la formation PRINCIPALE (x.formations, calculé à l'import).
// Les fiches personnalisées et anciennes sauvegardes retombent sur armorRole / roleKey.
function formationsOf(x){if(Array.isArray(x?.formations)&&x.formations.length)return x.formations;if(!x)return [];if(x.kind==='air')return ['air'];if(x.kind==='transport')return ['transport'];if(x.kind==='armor')return [x.armorRole].filter(Boolean);return [x.roleKey].filter(Boolean)}
function roleMatches(x,kind){return formationsOf(x).includes(kind)}
// V0.8.9 : familles de chassis et mélanges explicitement autorisés par l'OdB Word.
function deTankFamily(x){let n=String(x?.name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();if(/panzer\s*(?:ii|2)\b/.test(n))return 'panzer-ii';if(/panzer\s*(?:iii|3)\b/.test(n))return 'panzer-iii';if(/panzer\s*(?:iv|4)\b/.test(n))return 'panzer-iv';if(/panzer\s*(?:i|1)\b/.test(n))return 'panzer-i';if(/panzer\s*38\s*\(t\)/.test(n))return 'panzer-38t';if(/tiger\s*ii|tigre\s*ii/.test(n))return 'tiger-ii';if(/tiger\s*i\b|tigre\s*i\b/.test(n))return 'tiger-i';if(/stug\s*iii/.test(n))return 'stug-iii';if(/stug\s*iv/.test(n))return 'stug-iv';if(/stuh\s*42|stuh/.test(n))return 'stuh';if(/panther/.test(n))return 'panther';if(/hetzer/.test(n))return 'hetzer';if(/brummbar|brummb[aä]r/.test(n))return 'brummbar';if(/t-?34/.test(n))return 't34';if(/kv\s*-?\s*1/.test(n))return 'kv1';
 // Regrouper les variantes d'un même châssis sans mélanger des familles distinctes.
 let sov=n.match(/\b(t|bt|kv|is|isu|su|ba|gaz|zis)\s*[- ]?\s*(\d{1,3})(?!\d)/);
 if(sov)return sov[1]+'-'+sov[2];
 return n.replace(/\b(ausf|mod|version|variante)\b.*$/,'').replace(/\s*\([^)]*\)/g,'').replace(/\s+/g,' ').trim()}
function deMainModels(f){return (f.models||[]).filter(m=>!m.deHeavyEscort&&!m.isFormationSupport)}
function deMixAllowed(f,x){
 if(!x)return false;
 if(!['light','medium','heavy','assault','td','recon','reconMotor','art','at','aa'].includes(f.kind))return true;
 const existing=deMainModels(f).filter(m=>!m.isFormationSupport).map(m=>item(m.catalogId)).filter(Boolean);
 if(!existing.length)return true;
 const family=deTankFamily(x);
 if(existing.every(y=>deTankFamily(y)===family))return true;
 // Exceptions explicites déjà présentes dans la V3.62 : uniquement Allemagne et années indiquées.
 if(corps(f.corpId)?.nation==='Commonwealth')return ukMixAllowed(f,x,existing);
 if(corps(f.corpId)?.nation!=='Allemagne')return false;
 const pairs=[['panzer-i','panzer-ii',1939,1941,'light'],['panzer-i','panzer-38t',1939,1941,'light'],['stuh','stug-iii',1943,1947,'assault'],['stuh','stug-iv',1944,1947,'assault'],['stug-iii','stug-iv',1944,1947,'assault']];
 return existing.every(y=>pairs.some(([a,b,from,to,kind])=>kind===f.kind&&state.year>=from&&state.year<=to&&((deTankFamily(y)===a&&family===b)||(deTankFamily(y)===b&&family===a))));
}
function deHeavyEscortCandidates(f){if(corps(f.corpId)?.nation!=='Allemagne'||f.kind!=='heavy')return [];return all().filter(x=>x.nation==='Allemagne'&&x.kind==='armor'&&deTankFamily(x)==='panzer-iii'&&/\b(?:L|M|N)\b/i.test(x.name)&&available(x,corps(f.corpId))&&state.year>=1942&&state.year<=1943&&deMainModels(f).some(m=>deTankFamily(item(m.catalogId))==='tiger-i'));}
function deEngineerCarrier(f,x){return corps(f.corpId)?.nation==='Allemagne'&&f.deArmoredEngineer&&((f.kind==='heavy'&&deTankFamily(x)==='tiger-i')||(f.kind==='assault'&&deTankFamily(x)==='stug-iii'&&/\b(?:F|G|H)\b/i.test(x.name)))}
function deEngineerDronePrice(f,m,x){if(!m.deDrone)return 0;if(!deEngineerCarrier(f,x))return null;return B.infOptions[m.deDrone==='goliath'?'Goliath (Allemagne)':'Borgward IV']??null;}
// V0.9.8 : catégories de reconnaissance distinctes, basées sur les champs OdB.
// Un transport d'éclaireurs n'est jamais un véhicule de reconnaissance autonome.
function hasRecoTrait(x){return /(?:^|[,;\s])Reco(?:\s*[,;]|\s*$)/i.test(String(x?.traits||''));}
function reconEligible(x,kind){
 // V4.0 : feuille « Reconnaissance » (chenillé -> recon, roues/semi-chenillé -> reconMotor)
 // + chars légers chenillés portant le trait « Reco » (règle V0.9.8), calculés à l'import.
 if(Array.isArray(x?.formations))return x.formations.includes(kind);
 if(!x||!['armor','gun'].includes(x.kind))return false;
 const traits=String(x.traits||'');
 if(!hasRecoTrait(x))return false;
 const raw=[x.traction,x.mounting,x.subtype].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const wheels=/roue|semi.?chenill/.test(raw),tracked=/chenill/.test(raw)&&!/semi.?chenill/.test(raw);
 const transport=/\btransport\s*\(|\btransporteur\b/i.test([x.type,x.role,x.subtype,x.traits].join(' '));
 if(transport)return false;
 if(kind==='reconMotor')return wheels;
 if(kind==='recon')return tracked&&x.kind==='armor'&&x.armorRole==='light';
 return false;
}

// V3.60 : rattachements issus des colonnes G des OdB V12/V11.
// Les affectations d'infanterie de Génie ne sont valides QUE pour une formation entière de Génie.
function supportNorm(v){return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();}
function supportLabels(x){return String(x?.supportFormations||'').split(/[;,]/).map(supportNorm).filter(Boolean);}
// Règles de support issues de la colonne G (x.supportRules, calculé à l'import) :
// {kind, requires} — requires = option logistique obligatoire (« si option … »).
const SUPPORT_RULE_KIND={inf:'inf',reserve:'inf',scout:'inf',sniper:'inf',genie:'genie',cav:'cav',horseScout:'cav'};
function supportRules(x,kind){if(!Array.isArray(x?.supportRules))return null;const k=SUPPORT_RULE_KIND[kind]||kind;return x.supportRules.filter(r=>r.kind===k)}
// Options exigées pour servir de support dans cette formation ([] = aucune condition).
function supportRequirement(x,kind){const rules=supportRules(x,kind);if(!rules||!rules.length||rules.some(r=>!r.requires))return [];return [...new Set(rules.map(r=>r.requires))]}
function hasFormationSupport(x,kind){
 const rules=supportRules(x,kind);if(rules)return rules.length>0;
 const labels=supportLabels(x);
 const match=(pattern)=>labels.some(s=>s.includes('support de formation')&&pattern.test(s));
 const infantry=s=>/support de formation/.test(s)&&/infanterie/.test(s)&&!/infanterie de genie/.test(s);
 if(kind==='genie')return labels.some(s=>/support de formation/.test(s)&&/infanterie de genie/.test(s));
 if(['inf','reserve','scout','sniper'].includes(kind))return labels.some(infantry);
 if(['cav','horseScout'].includes(kind))return match(/cavalerie/);
 const patterns={light:/char leger/,medium:/char moyen/,heavy:/char lourd/,assault:/canon d assaut/,td:/chasseur de char/,at:/antichar/,aa:/antiaerien/,art:/appui feu rapproche/};
 return !!patterns[kind]&&match(patterns[kind]);
}
function logisticsRole(k){return /^(Transport de munitions|Plateforme de réparation)$/.test(k);}
function logisticOptionsValid(m){const o=m?.options||[];return !(o.includes('Plateforme de réparation')&&o.includes('Transport de munitions'));}
function odbOptionalEquipment(x,k){
 const source=String(x?.additional||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const key=String(k||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 // Une option exigée par la colonne « Support de formations » (« si option … ») est explicite dans l'OdB.
 if((x?.supportRules||[]).some(r=>r.requires&&normEquipment(r.requires)===normEquipment(k)))return true;
 return source.includes(key);
}
function optionCost(x,k){const o=typeof odbExtra==='function'?odbExtra(x,k):null;if(o)return o.price;return baseOptionCost(x,k)}
function baseOptionCost(x,k){if(k==='Zimmerit')return 2;const mg=odbMgOption(x,k);if(mg)return mg.price;let t=x.kind==='gun'?B.gunOptions:B.vehicleOptions;return t[k]??B.vehicleOptions[k]??B.gunOptions[k]??null;}
function isPrimaryModel(f,x){
 if(!x||isInf(f))return false;
 if(['recon','reconMotor'].includes(f.kind))return reconEligible(x,f.kind);
 if(f.kind==='air')return x.kind==='air'&&airCategory(x)===(f.airCategory||'Chasse');
 if(f.kind==='transport')return x.kind==='transport';
 // Feuille d'origine = formation principale (corrige p. ex. les chars légers soviétiques « Reco »
 // et ceux qui portent aussi « Support de formation Char léger »).
 return formationsOf(x).includes(f.kind);
}
// Peut servir de support (colonne G). Une même référence peut être principale ET support
// (ex. un char léger en support d'une formation de chars légers d'un autre modèle).
function canSupport(f,x){
 if(!x||['recon','reconMotor','air','transport','offtable'].includes(f.kind))return false;
 if(typeof ukTdSupportOk==='function'&&ukTdSupportOk(f,x))return true;
 if(isInf(f))return x.kind==='transport'||(['gun','armor'].includes(x.kind)&&hasFormationSupport(x,f.kind));
 return ['armor','gun','transport'].includes(x.kind)&&hasFormationSupport(x,f.kind);
}
function isSupportModel(f,x){return canSupport(f,x)&&(isInf(f)||!isPrimaryModel(f,x))}
// Mode de recrutement d'une référence : principale si possible, sinon support.
function recruitMode(f,x){
 if(!x)return null;
 const lim=limits(f),room=!lim||deMainModels(f).length<lim[1];
 if(isPrimaryModel(f,x)&&room&&deMixAllowed(f,x))return 'primary';
 if(ukTdSupportOk(f,x))return ukTdCount(f)<1?'support':null;
 if(canSupport(f,x))return 'support';
 return null;
}
function candidates(f){
 if(candidateCache.has(f.id))return candidateCache.get(f.id);
 const c=corps(f.corpId),result=all().filter(x=>available(x,c)).filter(x=>
  isPrimaryModel(f,x)&&deMixAllowed(f,x)||canSupport(f,x));
 candidateCache.set(f.id,result);return result;
}
// V0.8.2 — règles explicites de traction et de capacité, sans capacité inventée.
// Classe des tracteurs (traits « Tracteur léger/moyen/lourd », « Tracteur (armes transportables) »)
// et des canons tractés (traits « Canon léger/moyen/lourd » ; à défaut, estimation par calibre à l'import).
const TRACTOR_RANK={'transportable':0.5,'léger':1,'moyen':2,'lourd':3};
function tractorRank(x){return TRACTOR_RANK[String(x?.tractorClass||'').toLowerCase()]||0}
function gunClassOf(x){return String(x?.gunClass||(['léger','moyen','lourd'].includes(String(x?.weight||'').toLowerCase())?x.weight.toLowerCase():'')).toLowerCase()}
function gunRank(x){if(x?.transportable)return 0.5;return TRACTOR_RANK[gunClassOf(x)]||1}
function tractorCompatible(g,t,c){return !!(g&&t&&g.kind==='gun'&&g.mounting==='tracté'&&t.kind==='transport'&&tractorRank(t)>0&&tractorRank(t)>=gunRank(g)&&available(t,c))}
function tractorChoices(g,c){return all().filter(t=>tractorCompatible(g,t,c))}
function transportCapacity(x){if(!x)return null;const txt=[x.constant,x.traits].join(' ; ');const match=txt.match(/Transport\s*\(\s*(\d+)\s*(?:\+\s*(?:Support|St))?\s*\)/i);return match?Number(match[1]):null}
function transportCanCarrySupport(x){return /Transport\s*\(\s*\d+\s*\+\s*(?:Support|St)\s*\)/i.test([x?.constant,x?.traits].join(' ; '))}
function transportCheck(f,tid,needed,supportCount,label,count=1){if(!tid)return [];let x=item(tid),c=corps(f.corpId),a=[];if(!x||x.kind!=='transport'||!available(x,c))return [label+' : transport indisponible ou interdit.'];let cap=transportCapacity(x);if(x.id==='universal-motos')cap=1;if(cap==null)a.push(label+' : capacité de transport non renseignée dans l’OdB (à vérifier).');else if(needed>cap*Math.max(1,Number(count)||1))a.push(label+' : '+needed+' unités pour '+(cap*Math.max(1,Number(count)||1))+' places (« '+x.name+' » × '+count+').');if(supportCount>0&&!transportCanCarrySupport(x))a.push(label+' : transport sans capacité Support explicitement indiquée.');return a}
// V0.9.4 — règles d'expérience/moral de l'introduction OdB Allemagne.
// « Entraîné » et « Vétéran » correspondent au même niveau budgétaire.
// « Déterminé » est un synonyme validé de « Vaillant », sans barème distinct.
function deProfile(f){
 const c=corps(f.corpId);if(c?.nation!=='Allemagne')return null;
 const name=String(f.germanOdbFormation||f.name||'').toLowerCase();
 const has=(...parts)=>parts.some(x=>name.includes(x));
 const group=c.group||'standard';let exp=['Vétéran'],morale=['Vaillant'],fan=false,fanAllowed=false;
 if(group==='ss'){exp=['Vétéran','Élite'];morale=['Tenace'];fan=state.front==='EST';fanAllowed=true;}
 else if(group==='luftwaffe'){exp=['Vétéran'];morale=[state.year>=1944?'Hésitant':'Vaillant'];}
 else if(group==='standard'){exp=['Vétéran'];morale=deFromSeptember1944()?['Hésitant']:['Vaillant'];fanAllowed=true;}
 else if(group==='reserve'){exp=['Novice','Vétéran'];morale=['Hésitant','Vaillant'];}
 if(has('gebirgsjäger','gebirgsjager')){exp=['Élite'];morale=['Vaillant'];}
 if(has('pionnier')){exp=['Élite'];morale=['Tenace'];}
 if(has('fallschirm')){exp=['Élite'];morale=['Tenace'];}
 if(has('chasseurs de char')){exp=['Vétéran'];morale=['Vaillant'];}
 if(has('volksgrenadier')){exp=['Novice'];morale=['Vaillant','Hésitant'];}
 if(has('volkstürm','volksturm')){exp=['Novice'];morale=['Hésitant','Vaillant'];}
 return {exp,morale,fan,fanAllowed,group};
}
function deApplyProfile(f){const r=deProfile(f);if(!r)return;f.exp=r.exp[0];f.morale=r.morale[0];f.fan=r.fan;}
function deProfileIssues(f){const r=deProfile(f);if(!r)return deTypeIssues(f);const a=[...deTypeIssues(f)];
 const check=(label,exp,morale,fan)=>{
  if(exp&&!r.exp.includes(normalizeExp(exp)))a.push(label+' : expérience '+exp+' non conforme au groupe / à la formation ('+r.exp.join(' ou ')+')');
  if(morale&&!r.morale.includes(normalizeMorale(morale)))a.push(label+' : moral '+morale+' non conforme au groupe / à la formation ('+r.morale.join(' ou ')+')');
  if(r.fan&&!fan)a.push(label+' : Fanatique obligatoire (SS, front Est)');
  if(fan&&!r.fanAllowed&&!r.fan)a.push(label+' : Fanatique non autorisé explicitement par le groupe');
 };
 check('Formation',f.exp,f.morale,!!f.fan);
 const units=[];if(f.hq)units.push(['QG',f.hq]);for(const [i,sec] of (f.sections||[]).entries())for(const [j,u] of (sec.units||[]).entries())units.push(['Section '+(i+1)+' / unité '+(j+1),u]);
 for(const [i,u] of (f.units||[]).entries())units.push(['Unité '+(i+1),u]);
 for(const [i,m] of (f.models||[]).entries())units.push(['Véhicule '+(i+1),m]);
 for(const [label,u] of units)if(u.exp||u.morale||u.fan)check(label,u.exp||f.exp,u.morale||f.morale,!!(u.fan||f.fan));
 return a;
}
function formationIssues(f){let a=[],c=corps(f.corpId),l=limits(f);if(['recon','reconMotor'].includes(f.kind)&&(f.obs||f.command||(f.support||[]).length||f.models.some(m=>m.isFormationSupport)))a.push('Reconnaissance : OBS, commandement et supports d’infanterie interdits.');if(c&&!deHorseAllowed(c)&&['cav','horseScout'].includes(f.kind))a.push('Cavalerie et éclaireurs à cheval interdits pour ce corps');a.push(...deG2Issues(f),...deProfileIssues(f),...sovIssues(f),...ukIssues(f));if(c?.nation==='Allemagne'&&['inf','reserve','genie','cav','scout','horseScout'].includes(f.kind)){let spec=DE_INF_FORMATIONS.find(x=>x.name===f.germanOdbFormation);if(!spec)a.push('Formation absente de la liste nominative de l’OdB allemand : recréer avec le sélecteur OdB');else if(deYearClamp()<spec.from||deYearClamp()>spec.to)a.push('Formation indisponible en '+state.year+' selon l’OdB allemand ('+spec.from+'–'+spec.to+')');if(spec?.name.includes('Pionniers')&&f.dePioneerMode==='attached'&&!deHostOptions(f).some(x=>x.id===f.deHost))a.push('Section de Pionniers : formation hôte obligatoire');}if(['light','medium','heavy','assault','td','recon','reconMotor','art','at','aa'].includes(f.kind)&&deMainModels(f).some(m=>!deMixAllowed({...f,models:f.models.filter(z=>z.id!==m.id)},item(m.catalogId))))a.push('Mélange de références principales interdit : seules les variantes et exceptions OdB sont admises.');if(l&&deMainModels(f).length&&(deMainModels(f).length<l[0]||deMainModels(f).length>l[1]))a.push('Effectif '+deMainModels(f).length+' hors limites '+l[0]+'–'+l[1]);if(isGun(f)){for(let m of f.models){let g=item(m.catalogId);if(!g||!available(g,c)||!roleMatches(g,f.kind))a.push('Canon incompatible avec cette formation : '+(g?.name||m.catalogId));if(g?.mounting==='tracté'){if(m.tractorId&&!tractorCompatible(g,item(m.tractorId),c))a.push('Tracteur incompatible avec '+g.name);if(!m.tractorId)a.push('Tracteur non sélectionné pour '+g.name+' (mobilité à vérifier)')}else if(m.tractorId)a.push('Tracteur affecté à une pièce non tractée')}}
if(c?.nation==='Allemagne'&&['light','medium','heavy','assault','td','recon','reconMotor'].includes(f.kind)){let mains=deMainModels(f);for(let i=1;i<mains.length;i++){let test={...f,models:mains.slice(0,i)};if(!deMixAllowed(test,item(mains[i].catalogId)))a.push('Mélange de modèles non autorisé par la structure OdB Word : '+(item(mains[i].catalogId)?.name||'?'));}for(const m of f.models){let x=item(m.catalogId);if(m.deHeavyEscort&&(f.kind!=='heavy'||deTankFamily(x)!=='panzer-iii'||state.year<1942||state.year>1943||!mains.some(z=>deTankFamily(item(z.catalogId))==='tiger-i')))a.push('Escorte Panzer III incompatible (Tigre I, 1942–1943)');if(m.deHeavyEscort&&f.models.filter(z=>z.deHeavyEscort).length>3)a.push('Maximum 3 Panzer III d’escorte');if(m.deDrone&&!deEngineerCarrier(f,x))a.push('Goliath/Borgward : uniquement formation de génie Tigre I ou StuG');}}
if(['recon','reconMotor'].includes(f.kind)&&f.models.some(m=>!reconEligible(item(m.catalogId),f.kind)))a.push('Référence incompatible avec cette catégorie de reconnaissance');
if(isInf(f)){a.push(...infantrySupportIssues(f,f.models));normalizeFormation(f);if(f.kind!=='sniper'){for(let [i,sec] of (f.sections||[]).entries()){let min=['scout','horseScout'].includes(f.kind)?2:3,max=4;if(sec.units.length<min||sec.units.length>max)a.push('Section '+(i+1)+' : effectif '+sec.units.length+' hors '+min+'–'+max);if(panzerfaustInSection(sec)>panzerfaustLimit(f))a.push('Section '+(i+1)+' : trop de Panzerfaust');a.push(...transportCheck(f,sec.transportId,sec.units.length,(sec.support||[]).length,'Section '+(i+1),sec.transportCount||1))}}if(!['scout','horseScout','sniper'].includes(f.kind))a.push(...transportCheck(f,f.hq.transportId,1,(f.support||[]).length,'QG',f.hq.transportCount||1));if(!f.engineer&&(f.sections||[]).filter(sec=>sec.genie).length>1)a.push('Plusieurs sections Génie sélectionnées');}
for(let m of f.models){let x=item(m.catalogId);if(!x||!available(x,c))a.push('Référence indisponible : '+(x?.name||m.catalogId)+(x&&!corpsTypeOk(x,c)?' (affectation OdB : '+(x.formationRestrictions||'?')+')':''));if(x&&m.isFormationSupport&&!isInf(f)&&!canSupport(f,x))a.push('Support non autorisé par la colonne « Support de formations » : '+x.name);if(x&&m.isFormationSupport){const req=supportRequirement(x,f.kind);if(req.length&&!req.some(k=>(m.options||[]).some(o=>normEquipment(o)===normEquipment(k))))a.push(x.name+' : support conditionnel — activer l’option '+req.join(' ou '));}if(x&&isInf(f)&&x.kind!=='transport'&&!hasFormationSupport(x,f.kind))a.push('Support non autorisé pour cette formation : '+x.name);if(!logisticOptionsValid(m))a.push('Un seul équipement logistique actif par véhicule : '+(x?.name||m.catalogId));for(const opt of (m.options||[])){if(x&&!allowedVehicleOption(x,opt))a.push('Équipement interdit : '+opt+' / '+x.name);if(x&&optionCost(x,opt)==null)a.push('Tarif option absent : '+opt+' / '+x.name);}if(m.tractorId&&x?.mounting!=='tracté')a.push('Tracteur sur unité non tractée');}
return a}
function canDuplicateModel(f){let l=limits(f);return !l||deMainModels(f).length<l[1]}
function limits(f){if(corps(f.corpId)?.nation==='Commonwealth'){const l=ukLimits(f);if(l)return l}let sov=corps(f.corpId)?.nation==='URSS';if(['light','medium','assault','td'].includes(f.kind))return sov?[2,10]:[2,5];if(f.kind==='heavy')return sov?[2,5]:[1,3];if(f.kind==='reconMotor')return [1,3];if(f.kind==='recon')return [1,5];if(isGun(f)){let first=deMainModels(f)[0]&&item(deMainModels(f)[0].catalogId);let weight=gunClassOf(first)||'moyen',mount=first?.mounting||'tracté';return weight==='lourd'?[1,3]:mount!=='tracté'?[2,4]:weight==='léger'?[2,6]:[2,4]}return null}
function parseLimit(s){if(!s)return [0,Infinity];if(s.endsWith('+'))return [Number(s.slice(0,-1)),Infinity];if(s.includes('-'))return s.split('-').map(Number);return [Number(s),Number(s)]}
function deG4Audit(){
 const errors=[], warnings=[], info=[];
 for(const c of state.corps){
  const rare=c.formations.filter(f=>rarity(f)>0);
  if(rare.length>3)errors.push(c.nation+' : plus de 3 formations rares');
  if(rare.filter(f=>rarity(f)>=2).length>2)errors.push(c.nation+' : plus de 2 formations très rares');
  if(rare.filter(f=>rarity(f)>=3).length>1)errors.push(c.nation+' : plus de 1 prototype');if(detachedCount(c)>detachedLimit(c))errors.push(groupLabel(c)+' : '+detachedCount(c)+' formations détachées (maximum '+detachedLimit(c)+' par groupe de combat)');errors.push(...sovCorpsIssues(c));
  for(const f of c.formations){
   const sp=c.nation==='Allemagne'?deSpec(f):null;
   if(sp){
    if(state.year<sp.from||state.year>deEnd(sp.to))errors.push(f.name+' : hors période OdB ('+sp.from+'–'+deEnd(sp.to)+')');
    
    if(sp.reduce&&f.size==='reduite'&&state.year<sp.reduce)errors.push(f.name+' : compagnie réduite non autorisée avant '+sp.reduce);
    if(sp.reduce&&f.sections.length!== (f.size==='reduite'?2:3)&&f.dePioneerMode!=='attached')errors.push(f.name+' : nombre de sections incompatible avec la structure');
    if(sp.name.includes('Pionniers')&&f.dePioneerMode==='attached'&&!deHostOptions(f).some(h=>h.id===f.deHost))errors.push(f.name+' : formation hôte obligatoire');
    if(sp.name.includes('Volkstürm')){
     const host=c.formations.find(h=>h.id===f.deHost);
     if(f.deHost&&(!host||!['inf','genie'].includes(host.kind)))errors.push(f.name+' : référence de formation hôte invalide');
    }
    if(sp.name.includes('Panzergrenadiers')&&f.sections.filter(x=>x.genie).length>1)errors.push(f.name+' : plus d’une section de Pionniers');
    if(sp.name.includes('Volksgrenadiers')&&f.sections.filter(x=>x.type==='Ligne').length>1)errors.push(f.name+' : plus d’une section de Ligne');
   }
   for(const t of formationIssues(f)){
    if(/capacité de transport non renseignée|mobilité à vérifier|ancien support|à migrer/i.test(t))warnings.push(f.name+' : '+t);
    else errors.push(f.name+' : '+t);
   }
   if(formationPrice(f)==null)errors.push(f.name+' : tarif à confirmer, total non définitif');
  }
 }
 if(state.year>=1946)info.push('Weird War : budgets et groupes de la colonne Weird War des OdB ; compagnies d’infanterie allemandes selon l’OdB 1945.');if(state.year<=1938)info.push('Pré-War : budgets et groupes de la colonne Pré-War des OdB ; compagnies d’infanterie allemandes selon l’OdB 1939.');
 return {errors:[...new Set(errors)],warnings:[...new Set(warnings)],info};
}
function deG4Markup(){const a=deG4Audit();return `<section class="panel"><h2>Conformité</h2><p class="muted">${a.errors.length} erreur(s) · ${a.warnings.length} avertissement(s) · ${a.info.length} information(s). Les listes importées sont conservées sans suppression automatique.</p>${a.errors.map(t=>`<p class="warning">⛔ Erreur : ${E(t)}</p>`).join('')}${a.warnings.map(t=>`<p class="warning">⚠ Avertissement : ${E(t)}</p>`).join('')}${a.info.map(t=>`<p class="muted">ℹ ${E(t)}</p>`).join('')}${!a.errors.length?'<p class="good">Aucune erreur détectée par les contrôles structurés.</p>':''}</section>`}
function migrationReport(s){let unknown=[],invalid=[];for(const c of s.corps||[])for(const f of c.formations||[]){if(c.nation==='Allemagne'&&['inf','reserve','genie','cav','scout','horseScout'].includes(f.kind)&&!deSpec(f))unknown.push(f.name);for(const m of f.models||[])if(!item(m.catalogId))unknown.push(m.catalogId)}return {unknown:[...new Set(unknown)],version:s.schemaVersion||'ancienne',count:(s.corps||[]).reduce((n,c)=>n+(c.formations||[]).length,0)}}
function warnings(){let a=[],forms=state.corps.flatMap(c=>c.formations);for(const c of state.corps){const rares=c.formations.filter(f=>rarity(f)>0);if(rares.length>3)a.push(`${c.nation} : ${rares.length} formations rares (maximum 3 par corps).`);if(rares.filter(f=>rarity(f)>=2).length>2)a.push(`${c.nation} : plus de 2 formations ** ou ***.`);if(rares.filter(f=>rarity(f)>=3).length>1)a.push(`${c.nation} : plus d’une formation ***.`);a.push(...sovCorpsIssues(c),...ukCorpsIssues(c));}for(const c of state.corps)if(detachedCount(c)>detachedLimit(c))a.push(`${c.name||groupLabel(c)} : ${detachedCount(c)} formations détachées (maximum ${detachedLimit(c)} par groupe de combat${detachedLimit(c)===2?' — Réserve soviétique':''}).`);let grand=0;for(let c of state.corps){let total=0;let counts={};for(let f of c.formations){counts[f.kind]=(counts[f.kind]||0)+1;for(const issue of formationIssues(f))a.push(`${f.name} : ${issue}.`);if(f.kind==='cav')counts.light=(counts.light||0)+1;let p=formationPrice(f);if(p==null)a.push(`${f.name} : budget manquant dans l’OdB.`);else total+=p;let l=limits(f);if(['light','medium','heavy','assault','td','recon','reconMotor','art','at','aa'].includes(f.kind)&&deMainModels(f).some(m=>!deMixAllowed({...f,models:f.models.filter(z=>z.id!==m.id)},item(m.catalogId))))a.push('Mélange de références principales interdit : seules les variantes et exceptions OdB sont admises.');if(l&&deMainModels(f).length&&(deMainModels(f).length<l[0]||deMainModels(f).length>l[1]))a.push(`${f.name} : ${f.models.length} pièce(s), limites indicatives ${l[0]}–${l[1]}.`);if(isInf(f))for(const [si,sec] of (f.sections||[]).entries())if(panzerfaustInSection(sec)>panzerfaustLimit(f))a.push(`${f.name} / section ${si+1} : ${panzerfaustInSection(sec)} Panzerfaust (maximum ${panzerfaustLimit(f)} par section).`);if(f.kind==='sniper'&&c.nation!=='URSS')a.push('Section de snipers : URSS uniquement.');if(['recon','reconMotor'].includes(f.kind)&&f.models.some(m=>!reconEligible(item(m.catalogId),f.kind)))a.push(`${f.name} : unité incompatible avec la reconnaissance terrestre (avions à placer en support aérien).`)}let d=DOC[c.doctrine]||DOC[0];for(let [k,v] of Object.entries(d.limits)){let [min,max]=parseLimit(v),n=counts[k]||0;if(n<min||n>max)a.push(`${c.nation} / ${d.name} : ${KINDS[k]||k} ${n}, requis ${v}.`)}if(c===state.corps[0])grand=total;else if(total>state.budget/2)a.push('Le corps auxiliaire dépasse 50 % du budget total.')}if(state.corps.length>1&&grand<state.budget/2)a.push('Le corps principal est inférieur à 50 % du budget de référence.');let total=forms.reduce((n,f)=>n+(formationPrice(f)||0),0);if(total>state.budget)a.push(`Budget dépassé de ${money(total-state.budget)}.`);return a}
function summary(){let forms=state.corps.flatMap(c=>c.formations),cost=forms.reduce((n,f)=>n+(formationPrice(f)||0),0),fort=state.independentForts.reduce((n,k)=>n+(B.fortifications[k]||0),0),rare=forms.filter(f=>rarity(f));return `<div class="stats"><div><small>Armée</small><b>${money(cost)} / ${money(state.budget)}</b></div><div><small>Formations</small><b>${forms.length}</b></div><div><small>Rareté (total des corps)</small><b>${rare.length} · ** ${rare.filter(f=>rarity(f)>=2).length} · *** ${rare.filter(f=>rarity(f)>=3).length}</b></div><div><small>Formations détachées</small><b>${state.corps.reduce((n,c)=>n+detachedCount(c),0)} / ${state.corps.reduce((n,c)=>n+detachedLimit(c),0)}</b></div><div><small>Fortifications indépendantes</small><b>${money(fort)} / ${money(state.fortBudget)}</b></div></div>`}
function header(){return `<header><div><h1>IRON TIDE</h1><p>12–20mm WW2 Wargame · Builder ${APP_VERSION} · OdB / Budget ${E(DATA_VERSION)} · ${Object.keys(NATIONS).map(E).join(' / ')}</p></div><nav><button data-action="tab" data-value="army" class="${view==='army'?'active':''}">Armée</button><button data-action="tab" data-value="fort" class="${view==='fort'?'active':''}">Fortifications</button></nav></header>`}
function army(){for(let c of state.corps)for(let f of c.formations){if(isInf(f))normalizeFormation(f);if(c.nation==='Allemagne'&&deSpec(f))deApply(f);if(c.nation==='Commonwealth'&&ukSpec(f))ukApply(f);if(['scout','horseScout'].includes(f.kind)){let src=scoutSources(f).find(x=>x.id===f.scoutSource);if(src){f.scoutSource=src.id;f.infType=src.infType;f.exp=src.exp;f.morale=src.morale}}}return `<section class="panel"><h2>Paramètres de bataille</h2><div class="grid">${field('Nom de la liste','listName',state.name)}<label>Front${sel('front',FRONTS,state.front)}</label><label>Période${sel('period',PERIOD,state.period)}</label>${field('Année','year',state.year,'number','min="1936" max="1949"')}<label>Saison${sel('season',['Printemps','Été','Automne','Hiver'].map(x=>[x,x]),state.season||'Hiver')}</label><label>Mois${sel('month',(SEASON_MONTHS[state.season||'Hiver']||SEASON_MONTHS.Hiver).map(n=>[n,MONTH_NAMES[n-1]]),state.month||12)}</label>${field('Budget global (pts)','budget',state.budget,'number','min="1"')}</div></section>${summary()}<section class="panel"><div class="line"><h2>Corps d’armée</h2>${state.corps.length<2?'<button data-action="addCorps">+ Corps auxiliaire</button>':''}</div>${state.corps.map((c,i)=>corpMarkup(c,i)).join('')}</section><section class="panel"><h2>Contrôles de composition</h2>${(W=>W.length?W.map(x=>`<p class="warning">⚠ ${E(x)}</p>`).join(''):'<p class="good">Aucun avertissement détecté par les contrôles disponibles. Vérifier les exceptions OdB non structurées.</p>')(warnings())}</section>${deG4Markup()}${saveMarkup()}`}
KINDS.art='Formation d’Appui Feu';KINDS.at='Formation anti-char';KINDS.aa='Formation anti-aérienne';
const DE_CORPS_TYPES=[['infanterie','Corps d’infanterie'],['blinde','Corps blindé']];

function normalizeGermanCorps(c){
 if(c?.nation!=='Allemagne')return;
 if(c.armyCorps==='pzgrenadier'){c.armyCorps='infanterie';c.germanPanzergrenadier=true;}
 if(c.armyCorps==='detache')c.armyCorps='infanterie';
}
function germanInfantryAllowed(c,spec){
 if(!spec||c?.nation!=='Allemagne'||!['inf','genie'].includes(spec.kind))return true;
 if(spec.kind==='genie')return true;
 const cls=/panzergrenadier|pzgrenadier/i.test(spec.name)?'panzergrenadier':/fallschirm/i.test(spec.name)?'fallschirmjager':/gebirgs/i.test(spec.name)?'gebirgsjager':'grenadier';
 return cls===corpsAffectationKey(c);
}
function deHorseAllowed(c){return c?.nation!=='Allemagne'||c.armyCorps!=='blinde';}
const FORM_GROUPS={'Infanterie et cavalerie':['inf','reserve','genie','cav','sniper'],'Formation blindée':['light','medium','heavy'],'Canons d’assaut et chasseurs de chars':['assault','td'],'Reconnaissance':['scout','horseScout','reconMotor','recon'],'Formations de canons':['art','at','aa','offtable'],'Aviation':['air'],'Logistique':['transport']};
const DE_INF_FORMATIONS=[
 {name:'Compagnie de Grenadiers',kind:'inf',from:1939,to:1945,reduce:1940},
 {name:'Compagnie de Gebirgsjäger',kind:'inf',from:1939,to:1945,reduce:1940},
 {name:'Compagnie de Panzergrenadiers',kind:'inf',from:1939,to:1945,reduce:1939},
 {name:'Compagnie de Pionniers',kind:'genie',from:1939,to:1945,reduce:1939},
 {name:'Compagnie de Fallschirmjäger',kind:'inf',from:1939,to:1945,reduce:1942},
 {name:'Section d’éclaireurs',kind:'scout',from:1939,to:1945},
 {name:'Section de chasseurs de char',kind:'inf',from:1943,to:1945,section:true},
 {name:'Compagnie de Volksgrenadiers',kind:'inf',from:1944,to:1945,reduce:1944},
 {name:'Détachement de Volkstürm',kind:'inf',from:1945,to:1945,section:true},
 {name:'Section d’éclaireurs à cheval',kind:'horseScout',from:1939,to:1945}
];
function deEnd(y){return Number(y)===1945?1947:Number(y)}
function deYear(){return Math.min(1945,Number(state.year)||1945)}
function deInfAllowed(){const y=deYearClamp();return DE_INF_FORMATIONS.filter(x=>y>=x.from&&y<=x.to&&(!x.west||state.front==='OUEST'))}
function deInfSelected(c){return deInfAllowed().filter(x=>(deHorseAllowed(c)||x.kind!=='horseScout')&&germanInfantryAllowed(c,x)).find(x=>x.name===c.nextGermanInf)}
function deSpec(f){return DE_INF_FORMATIONS.find(x=>x.name===f.germanOdbFormation)}
function deHostOptions(f){let c=corps(f.corpId);return (c?.formations||[]).filter(x=>x.id!==f.id&&['inf','genie'].includes(x.kind)&&x.germanOdbFormation!=='Détachement de Volkstürm')}
function deRulesMarkup(f){let sp=deSpec(f);if(!sp)return '';let y=deYear(), options=[];
 if(sp.reduce)options.push(`<label>Structure${sel('companySize',[["standard","Compagnie complète · 3 sections"],...(y>=sp.reduce?[["reduite","Compagnie réduite · 2 sections"]]:[])],f.size||'standard',`data-f="${f.id}"`)}</label>`);
 if(sp.name.includes('Grenadiers')&&!sp.name.includes('Volks'))options.push(`<label>Variante de section${sel('deVariant',[["","Standard"],...(y<=1941?[["quatre","4 groupes par section"]]:[])],f.deVariant==='quatre'?'quatre':'',`data-f="${f.id}"`)}</label>`);
 if(sp.name.includes('Gebirgsjäger'))options.push(`<label>Variante de section${sel('deVariant',[["","Standard"],...(y<=1941?[["quatre","4 groupes par section"]]:[])],f.deVariant==='quatre'?'quatre':'',`data-f="${f.id}"`)}</label>`);
 if(sp.name.includes('Panzergrenadiers'))options.push(chk('Convertir une section en Pionniers (max. 1)','dePioneer',!!f.dePioneer,`data-f="${f.id}"`));
 if(sp.name.includes('Fallschirmjäger'))options.push(`${y<=1941?'Compagnie d’Assaut':'Compagnie Lourde'}${y<=1941?' · Aéroportée possible':''}${y>=1944?' · Troupes de choc possibles':''}`,chk('Section de Pionniers (1942–1945)','dePioneer',!!f.dePioneer,`data-f="${f.id}" ${y<1942?'disabled':''}`),...(y<=1941?[chk('Aéroportée','deAirborne',!!f.deAirborne,`data-f="${f.id}"`)]:[]),...(y>=1944?[chk('Troupes de choc','deShock',!!f.deShock,`data-f="${f.id}"`)]:[]));
 if(sp.name.includes('Volksgrenadiers'))options.push(chk('Une section de Ligne','deLine',!!f.deLine,`data-f="${f.id}"`));
 if(sp.name.includes('Pionniers'))options.push(`<label>Organisation${sel('dePioneerMode',[["company","Compagnie"],["attached","Section rattachée à une formation"]],f.dePioneerMode||'company',`data-f="${f.id}"`)}</label>`);
 if(sp.name.includes('Pionniers')&&f.dePioneerMode==='attached')options.push(`<label>Formation hôte${sel('deHost',[['','Sélectionner une formation hôte'],...deHostOptions(f).map(x=>[x.id,x.name])],f.deHost||'',`data-f="${f.id}"`)}</label>`);
 if(sp.name.includes('éclaireurs')&&!sp.name.includes('cheval'))options.push(`<label>Catégorie${sel('deScoutType',[["Ligne","Ligne"],[PM_TYPE,"PM"],...(y>=1943?[["Lourde","Lourde"]]:[]),...(y>=1944?[["Assaut","Assaut"]]:[])],f.deScoutType||'Ligne',`data-f="${f.id}"`)}</label>`);
 if(sp.name.includes('cheval'))options.push(`<label>Effectif${sel('deHorseCount',[[2,'2 unités'],[3,'3 unités'],...(y<=1943?[[4,'4 unités (+1)']]:[])],f.sections?.[0]?.units?.length||2,`data-f="${f.id}"`)}</label>`);
 if(sp.name.includes('chasseurs de char'))options.push('Formation d’infanterie antichar distincte des chasseurs de chars blindés.');
 const tr=deTypeRules(f);
 return `<div class="unit"><h4>Structure validée — OdB Allemagne / Groupe 1</h4><div class="grid">${options.join('')}</div>${tr?`<p class="muted">Types de section (OdB Word) : ${E(tr.note)} Choisir le type dans chaque section.</p>`:''}</div>`;
}
function deApply(f){let sp=deSpec(f);if(!sp)return;let y=deYear();
 if(sp.kind==='genie'){f.engineer=true;f.sections.forEach(sec=>sec.genie=true)}else if(corps(f.corpId)?.nation==='Allemagne'){f.engineer=false;}
 if(sp.section||sp.kind==='scout'||sp.kind==='horseScout'||f.dePioneerMode==='attached'){f.sections=f.sections.slice(0,1);if(!f.sections.length)f.sections=[mkSection(f.infType||'Ligne',sp.kind==='genie')];}
 {const r=deTypeRules(f);if(r){if(!r.allowed.includes(f.infType))f.infType=r.def;f.sections.forEach(x=>{if(!x.genie&&!r.allowed.includes(x.type)){x.type=r.def;x.units.forEach(u=>u.type=r.def)}})}};if(y<1942)f.dePioneer=false;
 if(sp.name.includes('Volksgrenadiers')&&f.deLine&&f.sections[0]){f.sections[0].type='Ligne';f.sections[0].units.forEach(u=>u.type='Ligne')}
 if(sp.name.includes('Volksgrenadiers')&&!f.deLine)f.sections.forEach(x=>{if(!x.genie&&x.type==='Ligne'&&f.sections.filter(s=>s.type==='Ligne').length>1){x.type=PM_TYPE;x.units.forEach(u=>u.type=PM_TYPE)}});
 if(sp.name.includes('Panzergrenadiers')||sp.name.includes('Fallschirmjäger'))f.sections.forEach((x,i)=>{x.genie=!!f.dePioneer&&i===0});
 if(sp.name.includes('éclaireurs')&&!sp.name.includes('cheval')&&f.sections[0]){if(f.deScoutType==='PM')f.deScoutType=PM_TYPE;f.infType=f.deScoutType||'Ligne';f.sections[0].type=f.infType;f.sections[0].units.forEach(u=>u.type=f.infType)}
 if(sp.name.includes('cheval')){let n=Math.min(y<=1943?4:3,Math.max(2,Number(f.deHorseCount)||2));let sec=f.sections[0];while(sec.units.length<n)sec.units.push({...mkUnit(),type:sec.type});sec.units=sec.units.slice(0,n)}
 if(sp.name.includes('Grenadiers')&&!sp.name.includes('Volks')||sp.name.includes('Gebirgsjäger')){if(f.deVariant==='quatre'&&y<=1941)f.sections.forEach(x=>{while(x.units.length<4)x.units.push({...mkUnit(),type:x.type})});}
}

// V0.9.4 — Informations de doctrine (sans effet automatique ni coût d'armée).
const IT_SOVIET_ORDERS=['Sacrifice','Terre Brûlée','Cible prioritaire'];
function itGermanOrders(c){
 const group=({'standard':'Heer','ss':'SS','luftwaffe':'Luftwaffe','reserve':'Réserve'})[c.group]||'Heer';
 const logistics=[
  '<li><b>Bergepanzer III</b> : 2 PC (disponibilité selon l’OdB).</li>',
  ...(Number(state.year)>=1944?['<li><b>Bergepanther</b> : 3 PC (à partir de 1944).</li>','<li><b>Bergetiger</b> : 3 PC (à partir de 1944).</li>']:[])
 ].join('');
 const specifics={
  Heer:'<b>Auftragstaktik</b> — Une fois par partie, pendant la phase de commandement, toutes les unités d’infanterie sont considérées comme indépendantes jusqu’à la phase de commandement suivante.',
  SS:'<b>Jusqu’au dernier sang</b> — Pendant la phase de commandement : +1 à l’assaut au corps à corps et aux tests d’expérience des unités d’infanterie ; relance de leur premier test de résilience échoué. Aucun décrochage ni déroute. Effet jusqu’à la phase de commandement suivante.',
  Luftwaffe:'<b>Défense antiaérienne</b> — +1 au jet de touche des armes Anti-aérien.<p><b>Support aérien local</b> — Un avion supplémentaire indépendamment du niveau de support aérien du front, sans dépasser quatre appareils au total.</p>',
  'Réserve':'<b>Populeuse</b> — Une fois par partie, en phase de commandement, une formation de réserve entièrement éliminée revient avec 50 % de ses effectifs (arrondis au supérieur), équipements et supports conservés. Coût : 3 PC si moins de 100 pts ; 4 PC si plus de 100 pts. <i>À 100 pts exactement : coût à confirmer.</i> La formation compte comme nouvelle pour les pertes et points de victoire.<p><b>Règles de groupe</b> : Armement obsolète ; Unités hétéroclites (selon l’OdB).</p>'
 };
 return `<section class="special-orders"><h4>Ordres spéciaux nationaux — Allemagne</h4><p><b>Support logistique blindé</b> — Un véhicule entre par le bord de table du joueur :</p><ul>${logistics}</ul><p><b>Chaîne de commandement</b> — 2 PC : une unité d’une section ou formation sans commandement devient son unité de commandement pour le reste de la partie.</p><h4>Ordre spécial du groupe — ${E(group)}</h4><p>${specifics[group]}</p><p class="muted">Aucun PC n’est automatiquement dépensé : ces ordres s’activent pendant la partie.</p></section>`;
}
function itSovietOrders(c){
 const choice=IT_SOVIET_ORDERS.includes(c.battleOrder)?c.battleOrder:'';
 return `<section class="special-orders"><h4>Doctrine soviétique — après choix du scénario</h4><p>Une seule doctrine parmi trois, quel que soit le groupe soviétique. Les effets restent à renseigner.</p>${field('Scénario (à renseigner après sa sélection)','battleScenario',c.battleScenario||'','text',`data-c="${c.id}"`)}<label>Doctrine choisie${sel('battleOrder',[['','Non choisie'],...IT_SOVIET_ORDERS.map(x=>[x,x])],choice,`data-c="${c.id}" ${c.battleScenario?'':'disabled'}`)}</label><p class="muted">${choice&&c.battleScenario?E(choice)+' — description à venir.':'La doctrine ne peut être choisie qu’après le scénario.'}</p></section>`;
}

// ===================================================================================
// V4.4 — Commonwealth : formations OdB (base Blitzkrieg V2, adaptées aux groupes Iron Tide),
// profils d'expérience / moral, capacités spéciales et ordres de groupe (OdB Word Commonwealth).
// Le budget reste celui d'Iron Tide : unités d'infanterie au barème, supports au barème SUPPORTS,
// traits d'unité au barème TRAIT EQUIPEMENT INFANTERIE. Les points Blitzkrieg ne sont pas repris.
// ===================================================================================
const UK_ALL_GROUPS=['britanniques','ecossais','canadiens','tchecoslovaques','polonais','asie','reserve'];
// Supports : [libellé barème, de, à, max, drapeau]. drapeau 'obsolete42' = Réserve / obsolète à partir de 1942.
const UK_COMPANY_SUPPORTS=[['MMG',1939,1947,2],['HMG',1939,1947,2],['Mortier léger',1939,1947,1],['Fusil antichar',1939,1945,3,'obsolete42'],['PIAT',1942,1947,3]];
const UK_INF_FORMATIONS=[
 {name:'Compagnie d’infanterie',kind:'inf',from:1939,to:1947,groups:UK_ALL_GROUPS,type:'Ligne',reduce:1939,variants:['quatre'],supports:UK_COMPANY_SUPPORTS,unit:[],
  note:'Cdt de compagnie + 3 sections de 3 groupes (2 en compagnie réduite). Supports détachés du bataillon : 1-2 MMG ou HMG, mortier 2", fusils Boys (1939-42) puis PIAT (1942+). Section à 4 groupes à partir de 1944 (bataillons de type B).'},
 {name:'Compagnie de Gurkhas',kind:'inf',from:1939,to:1947,groups:['asie'],type:'Ligne',reduce:1939,supports:UK_COMPANY_SUPPORTS,unit:[],profile:{exp:['Élite'],morale:['Tenace']},
  note:'Unités Gurkhas : Élite et Tenaces (OdB Commonwealth, groupe Asie-Pacifique).'},
 {name:'Compagnie de Pionniers',kind:'genie',from:1939,to:1947,groups:UK_ALL_GROUPS,type:'Ligne',pioneer:true,supports:[['Lance-flammes',1943,1947,1],['PIAT',1942,1947,1]],unit:[['Charge explosive',1939,1947],['Grenade fumigène',1939,1947]],
  note:'Section de pionniers du bataillon (déminage, démolition). Lance-flammes à partir de 1943. Peut être rattachée à une compagnie.'},
 {name:'Compagnie de Parachutistes',kind:'inf',from:1942,to:1947,groups:['britanniques','canadiens','polonais','asie'],type:'Assaut',reduce:1942,pioneerSection:true,supports:[['MMG',1942,1947,2],['Mortier léger',1942,1947,1],['PIAT',1942,1947,2],['Lance-flammes',1942,1947,1]],unit:[['Charge explosive',1942,1947]],profile:{exp:['Élite'],morale:['Vaillant','Tenace']},
  note:'Troupes d’assaut Élite (1st/6th Airborne, 1st Canadian Parachute Bn, brigade parachutiste polonaise, 50th Indian Parachute Bde). Une section peut être convertie en pionniers (lance-flammes, charges).'},
 {name:'Section de Commandos',kind:'inf',from:1940,to:1947,groups:['britanniques','ecossais','polonais','asie'],type:'Assaut',section:true,sizes:[4,5,6],traits:['Commando'],supports:[['Mortier léger',1940,1947,1],['Mortier moyen',1940,1947,1],['Lance-flammes',1940,1947,1],['PIAT',1942,1947,1]],unit:[['Charge explosive',1940,1947],['Grenade fumigène',1940,1947]],profile:{exp:['Élite'],morale:['Vaillant','Tenace']},
  note:'Groupe de commandos Élite, troupes d’assaut (trait Commando au barème). Army Commandos dès 1940, No. 11 (Scottish), No. 10 Inter-Allied (troupe polonaise), 3rd Commando Brigade en Birmanie.'}
];
const UK_CS_RE=/\bCS\b|close support/i, UK_FIREFLY_RE=/firefly/i, UK_SPECIAL_CHURCHILL_RE=/avre|crocodile/i;
function ukCorps(f){const c=corps(f?.corpId);return c?.nation==='Commonwealth'?c:null}
function ukYear(){return Math.max(1939,Math.min(1947,Number(state.year)||1945))}
function ukGroupKey(c){return groupKey(c)}
function ukInfAllowed(c){const y=ukYear(),g=ukGroupKey(c);return UK_INF_FORMATIONS.filter(x=>y>=x.from&&y<=x.to&&x.groups.includes(g))}
function ukInfSelected(c){return ukInfAllowed(c).find(x=>x.name===c.nextUkInf)||ukInfAllowed(c)[0]}
function ukSpec(f){return ukCorps(f)?UK_INF_FORMATIONS.find(x=>x.name===f.ukOdbFormation):null}
// Supports de groupe : Flamme canadienne (un support lance-flammes par formation d'infanterie).
function ukSupportRows(f){const sp=ukSpec(f);if(!sp)return [];const y=ukYear();let rows=sp.supports.filter(r=>y>=r[1]&&y<=r[2]);
 if(groupKey(ukCorps(f))==='canadiens'&&sp.kind==='inf'&&!rows.some(r=>r[0]==='Lance-flammes'))rows=[...rows,['Lance-flammes',1939,1947,1,'canadian']];return rows}
function ukUnitAllowed(f,k){const sp=ukSpec(f),y=ukYear();return !!sp&&(sp.unit||[]).some(r=>r[0]===k&&y>=r[1]&&y<=r[2])}
function ukApply(f){const sp=ukSpec(f);if(!sp)return;const c=ukCorps(f),y=ukYear();
 f.infType=sp.type;f.engineer=sp.kind==='genie';
 if(sp.section||f.ukPioneerMode==='attached'){f.sections=(f.sections||[]).slice(0,1);if(!f.sections.length)f.sections=[mkSection(sp.type,sp.kind==='genie')];}
 if(sp.section&&f.sections[0]){const n=Math.min(Math.max(...sp.sizes),Math.max(Math.min(...sp.sizes),Number(f.ukSize)||sp.sizes[0]));const sec=f.sections[0];while(sec.units.length<n)sec.units.push({...mkUnit(),type:sp.type});sec.units=sec.units.slice(0,n)}
 const quatre=f.ukVariant==='quatre'&&y>=1944;
 for(const [i,sec] of (f.sections||[]).entries()){
  sec.genie=sp.kind==='genie'||(!!sp.pioneerSection&&!!f.ukPioneer&&i===0);
  if(!sec.genie||sp.kind==='genie'){sec.type=sp.type;sec.units.forEach(u=>u.type=sp.type)}
  if(sp.variants?.includes('quatre')&&!sp.section){while(quatre&&sec.units.length<4)sec.units.push({...mkUnit(),type:sec.type});if(!quatre&&sec.units.length>3)sec.units=sec.units.slice(0,3)}
 }
 if(f.hq)f.hq.type=sp.type;
 // Traits imposés (barème) : Commando ; Montagne tchécoslovaque.
 const forced=[...(sp.traits||[]),...(groupKey(c)==='tchecoslovaques'&&f.ukCzechMode==='montagne'&&sp.kind==='inf'?['Troupe de montagne']:[])];
 const managed=['Commando','Troupe de montagne'];
 for(const u of [f.hq,...(f.sections||[]).flatMap(s=>s.units)].filter(Boolean)){u.options=(u.options||[]).filter(k=>!managed.includes(k)||forced.includes(k));for(const k of forced)if(!u.options.includes(k))u.options.push(k)}
 f.ukShock=groupKey(c)==='ecossais'&&sp.kind==='inf'||groupKey(c)==='tchecoslovaques'&&f.ukCzechMode==='choc';
}
// Profils d'expérience / moral par groupe (OdB Commonwealth) — Entraîné = Vétéran au barème, Confiant = Vaillant.
function ukProfile(f){const c=ukCorps(f);if(!c)return null;const g=groupKey(c),y=Number(state.year),sp=ukSpec(f);
 let exp=['Vétéran'],morale=['Vaillant'],fanAllowed=false,why='';
 if(g==='britanniques'){exp=(y<=1941||state.front==='AFRIQUE')?['Vétéran','Novice']:['Vétéran'];morale=y>=1944?['Vaillant','Hésitant']:['Vaillant'];why='Vétérans (Recrues possibles en début de guerre et en Afrique) ; moral Confiant puis Hésitant possible.'}
 else if(g==='canadiens'){exp=y>=1944&&['inf','genie','light','medium','heavy'].includes(f.kind)?['Vétéran','Élite']:['Vétéran'];morale=['Vaillant'];why='Entraînés ou Vétérans, Vaillants ; Élite possible à partir de 1944 (infanterie et blindés).'}
 else if(g==='ecossais'){exp=['Vétéran'];morale=['Vaillant','Tenace'];why='Vétérans, Tenaces possibles.'}
 else if(g==='tchecoslovaques'){exp=['Vétéran'];morale=['Vaillant'];fanAllowed=true;why='Vétérans et Vaillants ; Fanatiques possibles.'}
 else if(g==='polonais'){exp=['Vétéran','Élite'];morale=['Vaillant'];why='Groupe sans profil dans l’OdB Word : volontaires motivés, Élite possible (Blitzkrieg V2) — à confirmer.'}
 else if(g==='asie'){exp=['Vétéran'];morale=['Vaillant'];why='Vétérans ; Gurkhas Élite et Tenaces.'}
 else if(g==='reserve'){exp=['Novice','Vétéran'];morale=['Hésitant','Vaillant'];why='Réserve.'}
 if(sp?.profile){exp=sp.profile.exp;morale=sp.profile.morale;}
 if(f.ukGuard){exp=['Élite'];morale=['Vaillant'];why='Troupe de la Garde : Élite et Vaillante.'}
 return {exp,morale,fanAllowed,why};
}
function ukApplyProfile(f){const r=ukProfile(f);if(!r)return;f.exp=r.exp[0];f.morale=r.morale[0];f.fan=false}
function ukGuardCount(c){return c.formations.filter(f=>f.ukGuard).length}
function ukGuardMax(c){return Math.floor(c.formations.length/2)}
function ukProfileIssues(f){const r=ukProfile(f);if(!r)return [];const a=[];
 if(f.exp&&!r.exp.includes(normalizeExp(f.exp)))a.push(f.name+' : expérience '+f.exp+' non conforme au groupe Commonwealth ('+r.exp.join(' ou ')+')');
 if(f.morale&&!r.morale.includes(normalizeMorale(f.morale))&&!(r.fanAllowed&&normalizeMorale(f.morale)==='Fanatique'))a.push(f.name+' : moral '+f.morale+' non conforme ('+r.morale.join(' ou ')+(r.fanAllowed?' ou Fanatique':'')+')');
 if(f.fan&&!r.fanAllowed)a.push(f.name+' : Fanatique réservé aux Tchécoslovaques');
 return a}
function ukIssues(f){const c=ukCorps(f);if(!c)return [];const a=[...ukProfileIssues(f)];const sp=ukSpec(f),y=ukYear();
 if(isInf(f)&&['inf','genie'].includes(f.kind)&&!sp)a.push(f.name+' : formation hors liste OdB Commonwealth — recréer avec le sélecteur');
 if(sp){if(y<sp.from||y>sp.to)a.push(sp.name+' : indisponible en '+state.year);if(!sp.groups.includes(groupKey(c)))a.push(sp.name+' : non autorisée pour le groupe '+groupLabel(c));
  if(f.ukVariant==='quatre'&&y<1944)a.push(sp.name+' : sections à 4 groupes à partir de 1944');
  if(f.ukPioneerMode==='attached'&&!f.ukHost)a.push(sp.name+' : formation hôte à sélectionner');}
 if(f.kind==='medium'&&ukTdCount(f)>1)a.push(f.name+' : un seul chasseur de char par section de chars moyens');
 if(f.ukGuard&&groupKey(c)!=='britanniques')a.push(f.name+' : Troupe de la Garde réservée aux Britanniques');
 if(f.kind&&['light','medium','heavy'].includes(f.kind)){const ms=deMainModels(f).map(m=>item(m.catalogId)).filter(Boolean);
  const cs=ms.filter(x=>UK_CS_RE.test(x.name)).length,ff=ms.filter(x=>UK_FIREFLY_RE.test(x.name)).length,sp2=ms.filter(x=>UK_SPECIAL_CHURCHILL_RE.test(x.name)).length;
  if(cs&&cs<ms.length&&cs>2)a.push(f.name+' : 1 ou 2 chars « CS » au maximum dans une section mixte');
  if(ff&&ff<ms.length&&(ff>2||ms.length-ff<2))a.push(f.name+' : seuls les 3ᵉ et 4ᵉ chars peuvent être des Sherman Firefly');
  if(sp2&&sp2<ms.length&&sp2>2)a.push(f.name+' : 1 ou 2 Churchill AVRE / Crocodile au maximum');}
 return a}
function ukCorpsIssues(c){if(c.nation!=='Commonwealth')return [];const a=[];if(ukGuardCount(c)>ukGuardMax(c))a.push(groupLabel(c)+' : '+ukGuardCount(c)+' formations de la Garde (maximum la moitié du groupement : '+ukGuardMax(c)+')');return a}
// Familles de chars pour les sections mixtes (Blitzkrieg V2).
function ukFamily(x){const n=String(x?.name||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
 const fams=['firefly','cromwell','comet','centurion','sherman','churchill','valentine','matilda','crusader','covenanter','cavalier','centaur','stuart','chaffee','grant','lee','ram','grizzly','tetrarch','locust','light tank mk vi','cruiser mk iv','cruiser mk iii','cruiser mk ii','cruiser mk i','daimler','dingo','humber','staghound','otter','marmon','morris','white','archer','achilles','m10','challenger','avenger','sexton','priest','bishop','deacon'];
 for(const k of fams)if(n.includes(k))return k;return deTankFamily(x)}
const UK_WHEELED_MIX=['morris','marmon','humber','white'];
function ukMixAllowed(f,x,existing){const fx=ukFamily(x),fams=existing.map(ukFamily),same=fams.every(k=>k===fx);if(same)return true;
 const all=[...fams,fx];
 if(['medium','heavy','light'].includes(f.kind)){
  if(UK_CS_RE.test(x.name)||existing.some(y=>UK_CS_RE.test(y.name))){const base=all.map(k=>k);const gun=[...existing,x].filter(y=>!UK_CS_RE.test(y.name)).map(ukFamily);if(new Set(gun).size<=1)return true}
  if(fx==='firefly'||fams.includes('firefly')){return all.every(k=>['firefly','sherman','cromwell','comet'].includes(k))}
  if(UK_SPECIAL_CHURCHILL_RE.test(x.name)||existing.some(y=>UK_SPECIAL_CHURCHILL_RE.test(y.name)))return all.every(k=>k==='churchill')}
 if(['reconMotor','recon'].includes(f.kind))return all.every(k=>UK_WHEELED_MIX.includes(k));
 if(f.kind==='assault')return all.every(k=>['sexton','priest','centaur','sherman','bishop'].includes(k));
 if(f.kind==='td')return all.every(k=>['archer','achilles','m10'].includes(k))||all.every(k=>['challenger','firefly'].includes(k));
 return false}
// Tailles de section (Blitzkrieg V2) pour les formations de véhicules et de canons.
function ukLimits(f){const ms=deMainModels(f).map(m=>item(m.catalogId)).filter(Boolean),names=ms.map(x=>String(x.name).toLowerCase()).join(' | ');
 switch(f.kind){
  case 'light':return [2,3];case 'medium':case 'heavy':return [2,4];case 'assault':return [1,3];
  case 'td':return /challenger|firefly/.test(names)?[2,3]:[2,4];
  case 'at':return /17.?pdr|17 livres|17-pounder|17 pounder/.test(names)?[1,2]:[1,3];
  case 'aa':return /3\.7/.test(names)?[1,2]:[1,3];
  case 'art':return /mortier|mortar/.test(names)?[2,4]:[1,3];
  case 'recon':case 'reconMotor':return /dingo/.test(names)?[2,5]:/morris|marmon|humber|white/.test(names)?[2,3]:[2,4];
 }
 return null}
const UK_GROUP_RULES={
 britanniques:{abilities:['<b>Troupe de la Garde</b> — Les troupes les mieux entraînées : Élite et Vaillantes. Elles peuvent former jusqu’à la moitié du Groupement Tactique (case « Garde » sur chaque formation).','<b>Discipline de tir</b> — Les formations d’infanterie sont considérées Tir rapide pour les activations d’opportunité.'],order:null},
 canadiens:{abilities:['<b>Flamme canadienne</b> — Un support d’infanterie lance-flammes peut être ajouté à chaque formation d’infanterie (remplaçable par une chenillette Carrier WASP). Les LF canadiens ne tombent à court de fuel que sur un double 1 naturel ou un 1 naturel après jet d’incident.'],order:'<b>Assaut renforcé</b> (phase de commandement) — Les formations d’infanterie effectuant un assaut annulent la première blessure infligée par un tir d’opportunité.'},
 ecossais:{abilities:['<b>Troupe de choc</b> — Les formations d’infanterie écossaises sont troupes de choc. Les véhicules ont +1 à leur assaut.'],order:'<b>Highland Charge</b> (phase de commandement) — La distance des assauts est augmentée de 2" jusqu’à la phase de commandement du tour suivant.'},
 tchecoslovaques:{abilities:['Les formations d’infanterie peuvent être classées <b>Troupe de choc</b> ou <b>Montagne</b> (trait Troupe de montagne au barème).','Formations améliorables en <b>Fanatiques</b>.','Matériel britannique exclusivement (filtré par l’OdB).'],order:null},
 asie:{abilities:['<b>Gurkhas</b> — Unités Élite et Tenaces (formation « Compagnie de Gurkhas »).','Excellence en jungle, montagne et combat rapproché.'],order:'<b>Guerre de jungle</b> (phase de commandement) — L’infanterie ignore le premier malus de mouvement dû à un terrain difficile ou dangereux durant le tour ; +1 à l’assaut lancé depuis un terrain difficile. Effet jusqu’à la prochaine phase de commandement.'},
 polonais:{abilities:[],order:'Ordre national polonais (voir ci-dessus).'},
 reserve:{abilities:['Règles de Réserve générales.'],order:null}
};
function itCommonwealthOrders(c){const g=groupKey(c),r=UK_GROUP_RULES[g]||{abilities:[],order:null};
 return `<section class="special-orders"><h4>Caractéristiques communes — Commonwealth</h4><ul><li><b>Efficacité antichar</b> — APCBC : +1 au jet de pénétration. APDS : +3 au jet de pénétration mais −1 en précision à 24". APCNR (Littlejohn) : +2 au jet de pénétration à portée effective uniquement.</li><li><b>Équipement américain</b> — Armes et véhicules d’origine américaine : règles et munitions américaines lorsqu’elles diffèrent.</li><li><b>Réserve d’infanterie</b> — Une formation d’infanterie peut être placée en Réserve Mobile ; lors d’une phase de commandement ultérieure, annoncer son arrivée : elle entre pendant la phase de bataille sur 2+ (1D6) depuis le bord de table.</li></ul><h4>Capacités du groupe — ${E(groupLabel(c))}</h4>${g==='polonais'?`<p class="muted">Forces armées polonaises à l’Ouest (front Ouest et Italie) : règles nationales de l’OdB Pologne.</p>${POLISH_RULES}`:`<ul>${r.abilities.map(x=>`<li>${x}</li>`).join('')}</ul>`}<h4>Ordre spécial du groupe</h4><p>${r.order||'<span class="muted">Aucun ordre spécial pour ce groupe dans l’OdB Word.</span>'}</p>${g==='britanniques'?`<p class="muted">Garde : ${ukGuardCount(c)} / ${ukGuardMax(c)} formation(s).</p>`:''}<p class="muted">Aucun PC n’est automatiquement dépensé : ces ordres s’activent pendant la partie.</p></section>`}
function ukRulesMarkup(f){const c=ukCorps(f);if(!c)return '';const sp=ukSpec(f),g=groupKey(c),y=ukYear(),opts=[];
 if(sp){
  if(sp.reduce&&!sp.section&&f.ukPioneerMode!=='attached')opts.push(`<label>Structure${sel('ukCompanySize',[['standard','Compagnie complète · 3 sections'],...(y>=sp.reduce?[['reduite','Compagnie réduite · 2 sections']]:[])],f.size||'standard',`data-f="${f.id}"`)}</label>`);
  if(sp.variants?.includes('quatre'))opts.push(`<label>Sections${sel('ukVariant',[['','3 groupes'],...(y>=1944?[['quatre','4 groupes (bataillon de type B)']]:[])],f.ukVariant||'',`data-f="${f.id}"`)}</label>`);
  if(sp.section)opts.push(`<label>Effectif${sel('ukSize',sp.sizes.map(n=>[n,n+' unités']),f.ukSize||sp.sizes[0],`data-f="${f.id}"`)}</label>`);
  if(sp.pioneerSection)opts.push(chk('Une section de pionniers (lance-flammes, charges)','ukPioneer',!!f.ukPioneer,`data-f="${f.id}"`));
  if(sp.pioneer)opts.push(`<label>Organisation${sel('ukPioneerMode',[['company','Formation indépendante'],['attached','Section rattachée à une compagnie']],f.ukPioneerMode||'company',`data-f="${f.id}"`)}</label>`);
  if(sp.pioneer&&f.ukPioneerMode==='attached')opts.push(`<label>Formation hôte${sel('ukHost',[['','Sélectionner'],...c.formations.filter(x=>x.id!==f.id&&x.kind==='inf').map(x=>[x.id,x.name])],f.ukHost||'',`data-f="${f.id}"`)}</label>`);
  if(g==='tchecoslovaques'&&sp.kind==='inf')opts.push(`<label>Spécialité tchécoslovaque${sel('ukCzechMode',[['','Aucune'],['choc','Troupe de choc'],['montagne','Montagne (+'+money(B.infOptions['Troupe de montagne']||10)+'/unité)']],f.ukCzechMode||'',`data-f="${f.id}"`)}</label>`);
 }
 if(g==='britanniques')opts.push(chk('Troupe de la Garde (Élite, Vaillante — moitié du groupement au plus)','ukGuard',!!f.ukGuard,`data-f="${f.id}"`));
 const p=ukProfile(f);
 if(!sp&&!opts.length)return `<p class="muted">Profil Commonwealth : ${E(p.exp.join(' / '))} · ${E(p.morale.join(' / '))}. ${E(p.why)}</p>`;
 return `<div class="unit"><h4>${sp?'Structure OdB Commonwealth — '+E(sp.name):'Commonwealth'}</h4>${sp?`<p class="muted">${E(sp.note)}</p>`:''}<div class="grid">${opts.join('')}</div><p class="muted">Profil : ${E(p.exp.join(' / '))} · ${E(p.morale.join(' / '))}${f.ukShock?' · Troupe de choc':''}. ${E(p.why)}</p></div>`}

// ===================================================================================
// V4.5 — Lisibilité des fiches, armes antichar d'infanterie, artillerie hors table,
// options Commonwealth (roquettes Tulip, chasseur de char en section de chars moyens).
// ===================================================================================
// Fiche courte : catégorie de canon (75L), AC, PdF, taille, vitesse — ou classe de canon tracté.
function unitStats(x){if(!x)return '';const v=s=>{s=String(s??'').trim();return s&&s!=='-'&&s!=='0'?s:''};const p=[];
 const gun=v(x.convertedGun);if(gun)p.push(gun);
 const ac=v(x.gunAC);if(ac)p.push('AC '+ac);
 const pdf=v(x.firepower);if(pdf)p.push('PdF '+pdf.replace(/\s+/g,''));
 if(x.kind==='gun'&&x.mounting==='tracté'){const g=gunClassOf(x);p.push(x.transportable?'Arme transportable':g?'Canon '+g:'Pièce tractée')}
 else{const sz=v(x.size);if(sz)p.push('Taille '+sz);const sp=v(x.speed);if(sp)p.push(sp.replace(/^Normal$/,'Normale'))}
 const ar=v(x.armor);if(ar&&x.kind!=='air')p.push('Blindage '+ar.replace(/\s+/g,''));
 return p.join(' · ')}
function unitOptionLabel(x,f){const c=f?corps(f.corpId):null;const s=unitStats(x);return `${x.name}${s?' — '+s:''} · ${money(x.costs?.[state.period])}${c&&isDetached(x,c)?' · détachée':''}`}

// Armes antichar d'infanterie (supports comme MMG/HMG) : « 5 + budget AC » (Budget V3.60, feuilles de référence).
// Disponibilité par nation : Panzerschreck (Allemagne, dates de l'OdB Word), PIAT (Commonwealth), Bazooka (nations US — aucune pour l'instant).
const AT_INF_WEAPONS={Panzerschreck:{Allemagne:[1942,1949]},PIAT:{Commonwealth:[1942,1949]},Bazooka:{USA:[1943,1949]}};
const INF_SUPPORT_KINDS=['inf','reserve','genie','cav','scout','horseScout'];
function atInfWeapons(c){const y=Number(state.year);return Object.entries(AT_INF_WEAPONS).filter(([k,n])=>{const r=n[c?.nation];return r&&y>=r[0]&&y<=r[1]&&supportPrice(k)!==undefined}).map(([k])=>k)}
function infSupportEntries(f,{engineer=false,withObs=true}={}){const c=corps(f.corpId);let e=Object.entries(B.support).filter(([k])=>(withObs||k!=='Observateur supplémentaire')&&(!ENGINEER_RE.test(k)||engineer));
 if(INF_SUPPORT_KINDS.includes(f.kind))e=[...e,...atInfWeapons(c).map(k=>[k,supportPrice(k)])];return e}
function supportCost(k){const p=supportPrice(k);return p===undefined?0:p}

// Roquettes Tulip : chars moyens Commonwealth, 1944 (rareté **) puis 1945+ (*). Budget MUNITIONS : 10 pts en option.
function tulipRarity(){return Number(state.year)<=1944?2:1}
function modelRarity(m){const x=item(m.catalogId);let r=rareOf(x);for(const k of m.options||[]){const o=odbExtra(x,k)||odbMgOption(x,k);if(o&&o.rarity)r=Math.max(r,o.rarity)}if((m.options||[]).includes('Roquettes Tulip')&&!equipmentIncluded(x,'Roquettes Tulip'))r=Math.max(r,tulipRarity());return r}
// MMG / HMG sur transports d'infanterie et véhicules de commandement.
const HQ_RE=/\bHQ\b|commandement|befehl|command|kommandeur|\bOP\b/i;
function isTransportOrHQ(x){return !!x&&(x.kind==='transport'&&/transport\s*\(/i.test(x.traits||'')||HQ_RE.test(x.name||'')||/plateforme radio \(hq\)/i.test(x.additional||''))}
const MG_MOUNTS=['MG caisse','HMG caisse'];

// Commonwealth : 0-1 chasseur de char partageant le châssis de la section de chars moyens ou un châssis Sherman.
const UK_TD_CHASSIS=[[/achilles|\bm10\b|wolverine|3-inch gmc/i,'sherman'],[/archer/i,'valentine'],[/challenger|avenger/i,'cromwell']];
function ukTdChassis(x){for(const [re,k] of UK_TD_CHASSIS)if(re.test(x?.name||''))return k;return null}
function ukTdSupportOk(f,x){const c=corps(f.corpId);if(c?.nation!=='Commonwealth'||f.kind!=='medium'||!formationsOf(x).includes('td'))return false;const ch=ukTdChassis(x);if(!ch)return false;
 const fams=deMainModels(f).map(m=>ukFamily(item(m.catalogId)));return ch==='sherman'||fams.includes(ch)||(!fams.length)}
function ukTdCount(f){return f.models.filter(m=>m.ukTd).length}

// Artillerie hors table : pièce de l'OdB (formations d'appui feu) ou coût saisi, ×0,75.
const OFFTABLE_COEF=0.75;
function offtablePieces(f){const c=corps(f.corpId);return all().filter(x=>available(x,c)&&formationsOf(x).includes('art'))}
function offtableUnitCost(f){if(f.offtablePiece){const x=item(f.offtablePiece);const v=x?.costs?.[state.period];return v==null?null:Number(v)}const u=f.offtableUnitPrice==null?NaN:Number(f.offtableUnitPrice);return Number.isFinite(u)&&u>=0?u:null}

// Règles nationales polonaises (OdB Pologne) — aussi pour le groupe Polonais du Commonwealth.
const POLISH_RULES=`<ul><li><b>Caractéristique nationale</b> — Le coût en points de commandement de l’ordre de décrochage (« On s’arrache ! ») n’est que d’1 PC.</li><li><b>Ordre national</b> (phase de commandement, une fois par partie) — Jusqu’à la phase de commandement suivante, les unités polonaises sont toujours considérées commandées. Elles bénéficient d’un bonus de mouvement de +2".</li></ul>`;
function itPolishOrders(c){return `<section class="special-orders"><h4>Règles nationales — Pologne</h4>${POLISH_RULES}<p class="muted">Ordres de groupe et formations d’infanterie à compléter (OdB Word).</p></section>`}

// ===================================================================================
// V4.6 — Mitrailleuses de l'OdB (format du 18/12/2026) : « [n×]MMG|HMG position (Nom) [**] ».
// MMG se lit MG au barème (même coût) ; le nom entre parenthèses est ignoré pour le prix ;
// « ** » = option capturée, rareté reportée sur la formation.
// ===================================================================================
function splitTopLevel(s){const out=[];let depth=0,cur='';for(const ch of String(s||'')){if(ch==='(')depth++;if(ch===')')depth=Math.max(0,depth-1);if(depth===0&&/[,;\/]/.test(ch)){if(cur.trim())out.push(cur.trim());cur='';continue}cur+=ch}if(cur.trim())out.push(cur.trim());return out}
const MG_POS={aa:'AA',caisse:'caisse',coaxiale:'coaxiale',tourelle:'Tourelle','arrière':'arrière','arriere':'arrière','télécommandée':'télécommandée','telecommandee':'télécommandée'};
const MG_ITEM_RE=/^(?:(\d+)\s*[x×]\s*)?(MMG|HMG)\s+(AA|caisse|coaxiale|tourelle|arri[eè]re|t[ée]l[ée]command[ée]e)\b(.*?)(\*+)?\s*$/i;
const _mgCache=new Map();
function odbMgOptions(x){if(!x)return [];if(_mgCache.has(x.id))return _mgCache.get(x.id);const out=[];
 for(const label of splitTopLevel(x.additional)){const m=label.match(MG_ITEM_RE);if(!m)continue;
  const qty=Number(m[1]||1),cat=m[2].toUpperCase()==='MMG'?'MG':'HMG',pos=MG_POS[m[3].toLowerCase()]||m[3],key=cat+' '+pos;
  const unit=vehicleOptionPrice(key);out.push({label,key,qty,price:unit==null?null:qty*unit,rarity:(m[5]||'').length,captured:/captur/i.test(label)})}
 _mgCache.set(x.id,out);return out}
function odbMgOption(x,k){return odbMgOptions(x).find(o=>o.label===k)||null}
// Clés génériques MG/HMG du barème : masquées quand l'OdB décrit ses mitrailleuses (évite les doublons).
const GENERIC_MG_KEY=/^(\/\s*)?\s*h?mg\s/i;

// ===================================================================================
// V4.7 — Équipements additionnels de l'OdB (colonne « Équipement additionnel ») :
// chaque élément devient une option tarifée au barème : mitrailleuses (V4.6), optiques IR par arme,
// munitions (feuille MUNITIONS), équipements du barème véhicule / canon, « +N points ».
// Les éléments sans tarif restent visibles, signalés « tarif à compléter ».
// ===================================================================================
const AMMO_ALIASES=[[/^door knocker/i,'HEAT'],[/^obus sp[eé]cial.*heat/i,'HEAT'],[/^apcnr/i,'APCNR'],[/^apcbc/i,'APCBC'],[/^apds/i,'APDS'],[/^apcr/i,'APCR'],[/^aphe/i,'APHE'],[/^heat/i,'HEAT'],[/^wp\b/i,'WP'],[/^he\b/i,'HE'],[/^ap\b/i,'AP']];
const ODB_SKIP=/^(sch[uü]rzen|blindage improvis|chenilles? adapt|sans fum|-)$/i;
function odbPeriodOk(label){const t=String(label).toLowerCase(),y=Number(state.year),p=state.period;
 const yr=t.match(/\((?:[^()]*?)(19\d\d)\s*[-–]\s*(19)?(\d\d)\)/);if(yr){const a=Number(yr[1]),b=Number((yr[2]||'19')+yr[3]);return y>=a&&y<=(b===1945?1949:b)}
 const per=t.match(/\(([^()]*(?:early|mid|late)[^()]*)\)/i);if(per){const s=per[1];const ok={Pre:/early/.test(s),Early:/early/.test(s),Mid:/mid/.test(s),Late:/late/.test(s),Weird:/late/.test(s)};return !!ok[p]}
 return true}
const BUDGET_ALIASES=[[/^dispositif amphibie|^amphibie/i,'Amphibie'],[/^plate-?forme radio/i,'Plateforme radio'],[/^plate-?forme (de )?r[eé]paration/i,'Plateforme de réparation'],[/^plate-?forme (de )?tir/i,'Plateforme de Tir'],[/^[eé]quipement de g[eé]nie/i,'Equipement de génie']];
// V4.9 — barème VEHICULE / CANON AC / PUISSANCE FEU du Budget détaillé V3.60.
const TRACTION_PTS={'Hippomobile':0,'Roue':3,'Semi-chenillé':5,'Chenillé':10,'Chenille ou Roue':12};
const PDF_DIE_PTS={D6:3,D8:5,D10:7};
const MAIN_WEAPON_PTS={canon:15,obusier:10};
function tractionKey(t){t=normEquipment(t||'');if(/chenille ou roue/.test(t))return 'Chenille ou Roue';if(/semi/.test(t))return 'Semi-chenillé';if(/chenill/.test(t))return 'Chenillé';if(/roue/.test(t))return 'Roue';if(/hippo/.test(t))return 'Hippomobile';return null}
function firepowerPts(s){let n=0;for(const m of String(s||'').matchAll(/(\d*)\s*D(6|8|10)/gi))n+=(Number(m[1])||1)*PDF_DIE_PTS['D'+m[2]];return n}
// « canon supplémentaire = prix canon » : armement (Canon 15 / Obusier-Roquette-Mortier 10) + coût AC + PdF de la catégorie.
function gunCategoryRef(label){const name=normEquipment(label.replace(/\([^()]*\)/g,' '));
 let r=DB.find(y=>y.convertedGun&&y.gunAC!==''&&y.firepower&&normEquipment(y.weapon||'')===name);if(r)return r;
 const cal=label.match(/(\d+(?:[.,]\d+)?)\s*(mm|cm)/i);if(!cal)return null;let mm=Number(cal[1].replace(',','.'))*(cal[2].toLowerCase()==='cm'?10:1);
 const suf=/roquette/i.test(label)?'Ro':/mortier/i.test(label)?'Mo':/obusier|haubitze/i.test(label)?'ob':'L';
 return DB.find(y=>y.convertedGun===`${mm}${suf}`&&y.gunAC!==''&&y.firepower)||null}
function gunCategoryPrice(ref){if(!ref)return null;const cat=ref.convertedGun;const arm=/(Ro|Mo|ob)$/.test(cat)?MAIN_WEAPON_PTS.obusier:MAIN_WEAPON_PTS.canon;return arm+(B.canonAC[String(Number(ref.gunAC)||0)]??0)+firepowerPts(ref.firepower)}
function budgetKeyFor(x,label){{const al=BUDGET_ALIASES.find(([re])=>re.test(label.trim()));if(al&&(B.vehicleOptions[al[1]]!=null||B.gunOptions[al[1]]!=null))return al[1]}const n=normEquipment(label.replace(/\([^()]*\)/g,' ')),nf=normEquipment(label);const keys=[...new Set([...Object.keys(B.vehicleOptions),...Object.keys(B.gunOptions)])].filter(k=>!GENERIC_MG_KEY.test(k)&&!/^\//.test(k.trim()));
 let best=null;for(const k of keys){const nk=normEquipment(k);if(!nk)continue;if((n===nk||nf===nk||n.startsWith(nk+' ')||n.startsWith(nk))&&(!best||nk.length>normEquipment(best).length))best=k}return best}
const _odbCache=new Map();
function odbExtraOptions(x){if(!x||x.kind==='air')return [];const ck=x.id+'|'+state.year+'|'+state.period;if(_odbCache.has(ck))return _odbCache.get(ck);const out=[];const tbl=x.kind==='gun'?B.gunOptions:B.vehicleOptions;
 const push=o=>{if(!out.some(y=>y.value===o.value))out.push({rarity:0,avail:true,note:'',...o})};
 for(const raw of splitTopLevel(x.additional)){let label=raw.replace(/^[-–]\s*/,'').trim();if(!label||ODB_SKIP.test(label)||/^sch[uü]rzen|^blindage improvis|^chenilles? adapt/i.test(label))continue;
  const stars=(label.match(/(\*+)\s*$/)||[])[1]?.length||0;const avail=odbPeriodOk(label);
  const mg=odbMgOption(x,raw)||odbMgOption(x,label);if(mg){push({value:mg.label,label:mg.label,price:mg.price,rarity:mg.rarity,avail,kind:'mg'});continue}
  const ir=label.match(/^optique ir\b\s*(?:\(([^()]*)\))?/i);if(ir){const p=tbl['Optique IR']??B.vehicleOptions['Optique IR']??10;
   const weapons=ir[1]?[ir[1]]:[...(v(x.convertedGun)?['canon']:[]),...(/\b[MH]?MG AA\b/i.test(String(x.constant)+' '+String(x.additional))?['MG AA']:[])];
   (weapons.length?weapons:['']).forEach(w=>push({value:w?`Optique IR (${w})`:'Optique IR',label:w?`Optique IR (${w})`:'Optique IR',price:p,avail,kind:'ir'}));continue}
  const am=AMMO_ALIASES.find(([re])=>re.test(label));if(am){const k=am[1];const row=B.ammo?.[k];const p=row?row[1]:(['HE','AP'].includes(k)?0:null);push({value:label,label,price:p,avail,kind:'ammo',note:row?`munition ${k}, barème MUNITIONS`:(p===0?'munition standard, sans ligne au barème':'')});continue}
  const pts=label.match(/\+\s*(\d+)\s*points?/i);if(pts){push({value:label,label,price:Number(pts[1]),avail,kind:'points'});continue}
  if(/^semi-?chenill/i.test(label)){const cur=TRACTION_PTS[tractionKey(x.traction||x.mounting)]??TRACTION_PTS.Roue;push({value:label,label,price:Math.max(0,TRACTION_PTS['Semi-chenillé']-cur),avail,kind:'budget',note:'traction semi-chenillée (5) au lieu de '+(tractionKey(x.traction||x.mounting)||'Roue').toLowerCase()+' ('+cur+')'});continue}
  if(/(\d+(?:[.,]\d+)?)\s*(mm|cm)\b/i.test(label)&&/kwk|pak|flak|canon|roquette|mortier|obusier/i.test(label)){const ref=gunCategoryRef(label);if(ref){push({value:label,label,price:gunCategoryPrice(ref),avail,rarity:stars,kind:'gun',note:'canon supplémentaire, catégorie '+ref.convertedGun+' (AC '+ref.gunAC+', PdF '+ref.firepower+')'});continue}}
  if(/^charges? explosives?$/i.test(label)){push({value:label,label,price:B.infOptions['Charge explosive']??null,avail,kind:'inf'});continue}
  if(/panzerfaust/i.test(label)){push({value:label,label,price:B.infOptions.Panzerfaust??10,avail,kind:'inf'});continue}
  if(/^piat\b/i.test(label)){push({value:label,label,price:supportPrice('PIAT')??null,avail,kind:'inf'});continue}
  const key=budgetKeyFor(x,label);if(key){const value=normEquipment(label)===normEquipment(key)?key:label;push({value,label,price:baseOptionCost(x,key),key,avail,rarity:stars,kind:'budget'});continue}
  push({value:label,label,price:null,avail,kind:'unpriced'})}
 _odbCache.set(ck,out);return out;
 function v(s){s=String(s??'').trim();return s&&s!=='-'&&s!=='0'?s:''}}
function odbExtra(x,k){return odbExtraOptions(x).find(o=>o.value===k||normEquipment(o.value)===normEquipment(k))||null}

// Infanterie allemande — types de section autorisés par l'OdB Word (V4.7).
const PM_TYPE='PM / automatiques';
function deTypeRules(f){const sp=deSpec(f);if(!sp)return null;const y=deYear(),n=sp.name;
 if(n.includes('Grenadiers')&&!n.includes('Volks')&&!n.includes('Panzer'))return {def:'Ligne',allowed:['Ligne',...(y>=1944?['Assaut']:[])],cap:y>=1944?{type:'Assaut',share:0.5}:null,hq:['Ligne',PM_TYPE],note:'Ligne ; à partir de 1944, jusqu’à 50 % des sections Assaut (StG 44).'};
 if(n.includes('Gebirgsjäger'))return {def:'Ligne',allowed:['Ligne',...(y>=1942?['Lourde']:[])],note:'Ligne ; sections Lourdes à partir de 1942.'};
 if(n.includes('Panzergrenadiers'))return {def:'Lourde',allowed:['Lourde',...(y>=1944?['Assaut']:[])],cap:y>=1944?{type:'Assaut',share:0.5}:null,note:'Lourde ; à partir de 1944, jusqu’à 50 % des sections Assaut.'};
 if(n.includes('Fallschirmjäger'))return {def:y<=1941?'Assaut':'Lourde',allowed:y<=1941?['Assaut']:['Lourde',...(y>=1944?['Assaut']:[])],note:y<=1941?'Assaut jusqu’en 1941.':'Lourde à partir de 1942'+(y>=1944?' ; sections Assaut possibles (StG 44).':'.')};
 if(n.includes('Volksgrenadiers'))return {def:PM_TYPE,allowed:[PM_TYPE,'Ligne'],cap:{type:'Ligne',max:1},note:'Deux sections PM (MP 40) ; une section de Ligne au plus.'};
 if(n.includes('chasseurs de char'))return {def:PM_TYPE,allowed:[PM_TYPE],note:'Infanterie PM.'};
 if(n.includes('cheval'))return {def:'Ligne',allowed:['Ligne',...(y<=1941?[PM_TYPE]:[])],note:'Ligne ; PM possible de 1939 à 1941.'};
 if(n.includes('éclaireurs'))return {def:'Ligne',allowed:['Ligne',PM_TYPE,...(y>=1943?['Lourde']:[]),...(y>=1944?['Assaut']:[])],note:'Ligne, PM ; Lourde dès 1943, Assaut dès 1944.'};
 return null}
// Types par défaut à la création (les formations sauvegardées gardent leurs types autorisés).
function deInitTypes(f){const r=deTypeRules(f);if(!r)return;f.infType=r.def;(f.sections||[]).forEach(x=>{if(!x.genie){x.type=r.def;x.units.forEach(u=>u.type=r.def)}});if(f.hq&&r.hq&&!r.hq.includes(f.hq.type))f.hq.type=r.hq[0]}
function deCombatSections(f){return (f.sections||[]).filter(s=>!s.genie)}
function deTypeIssues(f){const r=deTypeRules(f);if(!r)return [];const a=[],secs=deCombatSections(f);
 for(const s of secs)if(!r.allowed.includes(s.type))a.push(`${f.name} : type ${s.type} non prévu par l’OdB (${r.allowed.join(', ')})`);
 if(r.cap){const n=secs.filter(s=>s.type===r.cap.type).length,max=r.cap.max??Math.ceil(secs.length*r.cap.share);if(n>max)a.push(`${f.name} : ${n} section(s) ${r.cap.type} (maximum ${max})`)}
 return a}
// Équipements d'unité de l'OdB Word : noms du barème (singulier) et Optique IR d'infanterie.
const DE_UNIT_KEY={'Charges explosives':'Charge explosive','Grenades fumigènes':'Grenade fumigène','Vélos':'Vélo'};
function deUnitKey(k){return DE_UNIT_KEY[k]||k}
const INF_IR_PRICE=()=>B.infOptions?.['Optique IR']??B.vehicleOptions?.['Optique IR']??10;
function infIrAllowed(f,u){const c=corps(f.corpId);if(c?.nation!=='Allemagne')return false;const sp=deSpec(f),y=deYear(),t=u?.type||f.infType,exp=normalizeExp(u?.exp||f.exp);
 if(!sp)return false;if(sp.name==='Section d’éclaireurs')return y>=1945&&['Assaut','Lourde'].includes(t);
 if(sp.name.includes('Grenadiers')&&!sp.name.includes('Volks')&&!sp.name.includes('Panzer'))return y>=1944&&exp==='Élite';
 if(sp.name.includes('Panzergrenadiers'))return y>=1944&&exp==='Élite'&&t==='Assaut';return false}

function itPendingOrders(c){return `<section class="special-orders"><h4>Ordres spéciaux nationaux — ${E(nationOf(c).label)}</h4><p class="muted">À compléter depuis l’OdB Word de la nation (ordres nationaux et ordres de groupe).</p></section>`}
function corpMarkup(c,i){let d=DOC[c.doctrine]||DOC[0],p=c.formations.reduce((n,f)=>n+(formationPrice(f)||0),0);let group=c.nextGroup||'Infanterie et cavalerie',allowed=(FORM_GROUPS[group]||FORM_GROUPS['Infanterie et cavalerie']).filter(k=>(k!=='sniper'||c.nation==='URSS')&&(c.nation!=='Allemagne'||(!['cav','reserve'].includes(k)&&(deHorseAllowed(c)||k!=='horseScout'))));if(c.nation==='Allemagne'&&group==='Infanterie et cavalerie')allowed=[...new Set(deInfAllowed().filter(x=>!['scout','horseScout'].includes(x.kind)&&(deHorseAllowed(c)||x.kind!=='horseScout')&&germanInfantryAllowed(c,x)).map(x=>x.kind))];if(c.nation==='Commonwealth'&&group==='Infanterie et cavalerie'){const uk=ukInfSelected(c);allowed=uk?[uk.kind]:[];}if(!allowed.includes(c.nextKind))c.nextKind=allowed[0]||'';return `<article class="corp ${c.nation==='Allemagne'?('nation-de-'+(({Pre:'early',Weird:'late'})[state.period]||state.period.toLowerCase())):'nation-'+nationOf(c).css}"><div class="line"><h3>${i===0?'Corps principal':'Corps auxiliaire'} <span class="pill">${money(p)}</span></h3>${i?`<button class="danger" data-action="removeCorps" data-c="${c.id}">Retirer</button>`:''}</div><div class="grid"><label>Nation${sel('nation',Object.keys(NATIONS).map(k=>[k,NATIONS[k].label]),c.nation,`data-c="${c.id}"`)}</label><label>Groupe d’armées${sel('group',nationOf(c).groups,groupKey(c),`data-c="${c.id}"`)}</label>${c.nation!=='Allemagne'?`<label>Type de corps${sel('armyCorps',nationOf(c).corpsTypes,c.armyCorps||'infanterie',`data-c="${c.id}"`)}</label>`:''}${c.nation==='Allemagne'?`<label>Type de corps${sel('armyCorps',DE_CORPS_TYPES,c.armyCorps||'infanterie',`data-c="${c.id}"`)}</label><label>Affectation${sel('germanAffectation',DE_AFFECTATIONS,corpsAffectationKey(c),`data-c="${c.id}"`)}</label>`:''}<label>Structure / doctrine${sel('doctrine',DOC.map((x,j)=>[j,x.name]),c.doctrine,`data-c="${c.id}"`)}</label></div><p class="muted">Groupe : ${E(groupLabel(c))} · Formations détachées ${detachedCount(c)}/${detachedLimit(c)}${c.nation==='URSS'&&c.group==='guard'?' · Formations (+**) · Radio autorisée':''}</p><p class="muted">${d.note&&d.note!=='-'?E(d.note)+' · ':''}Limites : ${Object.entries(d.limits).map(([k,v])=>`${KINDS[k]||k} ${v}`).join(' · ')}</p>${nationOf(c).provisional?`<p class="warning">OdB ${E(nationOf(c).label)} en cours de construction : groupes, ordres nationaux et formations d’infanterie à compléter (OdB Word). Les budgets marqués « à valider » dans l’OdB sont signalés sur chaque fiche.</p>`:''}${nationOf(c).corpsFilter?`<p class="muted">Affectation : ${E(corpsAffectationLabel(c))} — seules les références dont l’« Affectation de formation » OdB correspond sont proposées${c.nation==='Allemagne'?' (certains véhicules, dont les Sd.Kfz. 250/251, sont réservés aux Panzergrenadiers)':''}.</p>`:''}${c.nation==='Allemagne'?itGermanOrders(c):c.nation==='URSS'?itSovietOrders(c):c.nation==='Commonwealth'?itCommonwealthOrders(c):c.nation==='Pologne'?itPolishOrders(c):itPendingOrders(c)}<div class="formation-picker"><h4>Ajouter une formation selon la structure</h4><div class="grid"><label>1. Catégorie${sel('newGroup',Object.keys(FORM_GROUPS),group,`data-c="${c.id}"`)}</label><label>2. Type de formation${c.nation==='Commonwealth'&&group==='Infanterie et cavalerie'?sel('newUkInf',ukInfAllowed(c).map(x=>[x.name,x.name]),ukInfSelected(c)?.name||'',`data-c="${c.id}"`):c.nation==='Allemagne'&&group==='Infanterie et cavalerie'?sel('newGermanInf',deInfAllowed().filter(x=>!['scout','horseScout'].includes(x.kind)&&germanInfantryAllowed(c,x)).map(x=>[x.name,x.name]),deInfSelected(c)?.name||deInfAllowed()[0]?.name||'',`data-c="${c.id}"`):sel('newKind',allowed.map(k=>[k,KINDS[k]]),c.nextKind,`data-c="${c.id}"`)}</label>${!['inf','genie','reserve','cav','scout','horseScout','sniper'].includes(c.nextKind)?(()=>{let cs=primaryCandidates(c,c.nextKind),cfgs=[...new Set(cs.map(configurationOf))],configuration=cfgs.includes(c.nextConfiguration)?c.nextConfiguration:cfgs[0],items=cs.filter(x=>configurationOf(x)===configuration);return `<label>3. Configuration${sel('newConfiguration',cfgs.map(x=>[x,x]),configuration||'',`data-c="${c.id}"`)}</label><label>3. Unité principale${sel('newPrimary', [['',items.length?'Choisir une unité':'Aucune référence disponible'],...items.map(x=>[x.id,`${x.kind==='air'?airCategory(x)+' · ':''}${unitOptionLabel(x)}${isDetached(x,c)?' · détachée':''}`])],items.some(x=>x.id===c.nextPrimary)?c.nextPrimary:'',`data-c="${c.id}"`)}</label>${cs.length?'':`<p class="muted">Aucune référence OdB pour : front ${E(state.front)}, ${state.year}, ${E(groupLabel(c))}${nationOf(c).corpsFilter?', '+E(corpsTypeLabel(c)):''}.</p>`}<label>4. Nombre d'exemplaires <input type="number" min="1" max="20" step="1" data-action="newPrimaryCount" data-c="${c.id}" value="${Math.max(1,Math.min(20,Number(c.nextPrimaryCount)||1))}"></label>`})():`<p class="muted">3. Unité : personnalisation de l’infanterie après création de la formation.</p>`}</div><button data-action="addFormation" data-c="${c.id}">+ Ajouter</button></div><h4>Mes formations (${c.formations.length})</h4>${c.formations.length?c.formations.map(f=>`<details class="formation-shell" ${f.id===editId?'open':''}><summary>${E(f.name)} · ${money(formationPrice(f))} ${rarity(f)?'· '+('*'.repeat(rarity(f))):''}${formationDetached(f,c)?' · <span class="rare">Détachée</span>':''}</summary>${formationMarkup(f)}</details>`).join(''):'<p class="muted">Choisissez une catégorie et ajoutez votre première formation.</p>'}</article>`}
function formationMarkup(f){if(corps(f.corpId)?.nation==='Allemagne'){if(f.kind==='genie'){f.engineer=true;f.sections?.forEach(sec=>sec.genie=true)}else f.engineer=false}let inf=isInf(f),choices=candidates(f),lim=limits(f),rare=rarity(f),det=f.models.filter(m=>isDetached(item(m.catalogId),corps(f.corpId))).length;return `<article class="formation"><div class="line"><h3>${E(f.name)} <span class="pill">${money(formationPrice(f))}</span>${rare?` <span class="rare">${'*'.repeat(rare)}</span>`:''}${det?` <span class="rare">Détachée ×${det}</span>`:''}</h3><div class="toolbar"><button class="small" data-action="duplicateFormation" data-f="${f.id}">Dupliquer</button><button class="danger small" data-action="removeFormation" data-f="${f.id}">Supprimer</button></div></div><div class="grid">${field('Nom de formation','formationName',f.name,'text',`data-f="${f.id}"`)}<label>Expérience${sel('formationExp',sovExpChoices(f),f.exp,`data-f="${f.id}"`)}</label><label>Moral${sel('formationMorale',sovMoraleChoices(f),f.morale,`data-f="${f.id}"`)}</label>${chk('Oscillant','formationOsc',f.osc,`data-f="${f.id}"`)}${chk('Fanatique','formationFan',f.fan,`data-f="${f.id}"`)}</div><p class="muted">Valeurs héritées par chaque unité, sauf exception individuelle. ${lim?`Effectif de référence : ${lim[0]}–${lim[1]}.`:''}</p>${deProfile(f)?`<p class="muted">OdB allemand — expérience : ${E(deProfile(f).exp.join(' / '))} ; moral : ${E(deProfile(f).morale.join(' / '))}${deProfile(f).fan?' ; Fanatique obligatoire sur le front Est':''}. Les écarts sont signalés dans les contrôles.</p>`:''}${deRulesMarkup(f)}${ukRulesMarkup(f)}${corps(f.corpId)?.nation==='Allemagne'&&state.year>=1945&&['inf','genie'].includes(f.kind)&&!f.name.includes('Volkstürm')?`<button class="small" data-action="addVolksturm" data-f="${f.id}">+ Renfort : section de Volkstürm</button>`:''}${inf?`<p class="muted">Panzerfaust : ${panzerfaustCount(f)} / ${panzerfaustLimit(f)}</p>`:''}${f.kind==='offtable'?offtableMarkup(f):inf?infMarkupV4(f):`${f.kind==='air'?`<label>Catégorie aérienne${sel('airCategory',['Chasse','Attaque','Bombardier','Reco'],f.airCategory||'Chasse',`data-f="${f.id}"`)}</label>`:''}${modelListMarkup(f,choices)}`}${inf?'':supportMarkup(f)}${formationIssues(f).length?`<div class="unit"><b>Contrôles de formation</b>${formationIssues(f).map(t=>`<p class="warning">⚠ ${E(t)}</p>`).join('')}</div>`:''}${f.forts.length?`<p>Fortifications intégrées : ${f.forts.map(E).join(', ')}</p>`:''}</article>`}
function offtableMarkup(f){const pieces=offtablePieces(f),x=f.offtablePiece?item(f.offtablePiece):null;return `<p class="muted">Artillerie hors table : demi-batterie = 3 pièces, batterie = 6 pièces ; coût = pièces × prix de la pièce × ${OFFTABLE_COEF}. L’OBS est gratuit. Les pièces proposées sont celles des formations d’appui feu de l’OdB disponibles pour ce corps.</p><div class="grid"><label>Format${sel('batterySize',[['half','Demi-batterie · 3 pièces'],['full','Batterie complète · 6 pièces']],f.batterySize||'half',`data-f="${f.id}"`)}</label><label>Pièce (OdB appui feu)${sel('offtablePiece',[['','Coût saisi manuellement'],...pieces.map(y=>[y.id,unitOptionLabel(y,f)])],f.offtablePiece||'',`data-f="${f.id}"`)}</label>${f.offtablePiece?'':field('Coût complet d’une pièce (budget détaillé)','offtableUnitPrice',f.offtableUnitPrice??'','number',`min="0" step="0.01" data-f="${f.id}"`)}</div>${x?`<p class="muted">${E(x.name)} — ${E(unitStats(x))}</p>`:''}${x&&!pieces.some(y=>y.id===x.id)?'<p class="warning">Pièce indisponible pour ce corps, cette période ou ce front.</p>':''}<p><b>Total : ${money(artilleryOfftablePrice(f))}</b> · OBS inclus, gratuit</p>`}
// Groupe 3 — unités structurées, QG, sections, renforts et transports.
const INF_TYPES=['Servants / équipe légère','Milice','Réserve','Ligne','Lourde','Assaut','PM / automatiques','Commissaire politique'];
const ENGINEER_RE=/charge explosive|mine magn[eé]tique|goliath|borgward|lance-flammes/i;
const mkSection=(type='Ligne',genie=false)=>({id:id(),type,genie,units:Array.from({length:3},()=>({...mkUnit(),type})),support:[],transportId:'',sidecar:''});
function initializeFormation(f){if(f.kind==='reserve'){f.reserveUnits=Array.from({length:4},()=>({...mkUnit(),type:'Réserve'}));f.infType='Réserve'}else if(['scout','horseScout'].includes(f.kind)){f.sections=[mkSection('Ligne')];if(f.kind==='horseScout')f.sections[0].units.pop()}else if(f.kind==='sniper'){f.sniperCount=2}else if(['inf','cav','genie'].includes(f.kind)){f.sections=Array.from({length:3},()=>mkSection('Ligne',f.kind==='genie'));f.engineer=f.kind==='genie'}f.hq={...mkUnit(),type:f.infType,command:true};}
function normalizeFormation(f){if(!isInf(f))return;if(!f.hq)f.hq={...mkUnit(),type:f.infType||'Ligne',command:true};if(!f.infType)f.infType=f.kind==='reserve'?'Réserve':'Ligne';if(!Array.isArray(f.sections))f.sections=[];if(!Array.isArray(f.reserveUnits))f.reserveUnits=[];if(f.kind==='reserve'&&!f.reserveUnits.length)f.reserveUnits=Array.from({length:4},()=>({...mkUnit(),type:f.infType}));if(['inf','cav','genie'].includes(f.kind)&&!f.sections.length){f.sections=Array.from({length:3},()=>mkSection(f.infType,f.kind==='genie'));if(f.units?.length){f.sections[0].units=f.units.map(u=>({...u,options:u.options||[]})).slice(0,4);f.units=[]}}if(['scout','horseScout'].includes(f.kind)&&!f.sections.length){f.sections=[mkSection(f.infType)];if(f.kind==='horseScout')f.sections[0].units.pop();}if(f.kind==='sniper'&&!f.sniperCount)f.sniperCount=2;}
function infTable(f){return ['cav','horseScout'].includes(f.kind)?B.cav:B.inf}
function infOptTable(f){return ['cav','horseScout'].includes(f.kind)?B.cavOptions:B.infOptions}
function infCost(f,u,command=false){const t=infTable(f),o=infOptTable(f);let n=(t[u.type]||0)+(command?(t.Commandement||0):0);for(let k of (u.options||[])){if(k==='Optique IR'&&!(k in o)){if(infIrAllowed(f,u))n+=INF_IR_PRICE();continue}if((!ENGINEER_RE.test(k)||u.genie||f.engineer||f.kind==='genie'||(deG2(f)&&deG2UnitAllowed(f,k)))&&k!=='Reco'&&k!=='Indépendantes')n+=o[k]||0}return adjust(n,u.exp||f.exp,u.morale||f.morale,u.osc||f.osc,u.fan||f.fan)}
function transportPrice(tid,sidecar=''){if(!tid)return 0;let x=item(tid);if(!x)return null;let p=x.costs?.[state.period];if(p==null)return null;return p+(x.id==='universal-motos'?(SIDECAR[sidecar]||0):0)}
function infantryFormationPrice(f){normalizeFormation(f);if(['scout','horseScout'].includes(f.kind)){let src=scoutSources(f).find(x=>x.id===f.scoutSource);if(src){f.scoutSource=src.id;f.infType=src.infType;f.exp=src.exp;f.morale=src.morale;f.sections[0].type=src.infType;for(let u of f.sections[0].units){u.type=src.infType;u.exp=null;u.morale=null}}}let n=baseFormation(f);if(f.kind==='reserve'){
 n+=infCost(f,f.hq,true);for(let u of f.reserveUnits)n+=infCost(f,u);if(f.reinforceEngineer){{let sp=sectionPrice(f,f.engineerSection||mkSection('Ligne',true));if(sp==null)return null;n+=sp}}}
 else if(f.kind==='sniper'){let hq={...f.hq,type:f.sniperHQ==='Sniper'?'Servants / équipe légère':f.sniperHQ};n+=infCost(f,hq,true);if(f.sniperHQ==='Sniper')n+=B.support.Sniper||0;n+=(f.sniperCount||2)*(B.support.Sniper||0)}
 else{if(!['scout','horseScout'].includes(f.kind))n+=infCost(f,f.hq,true);for(let sec of f.sections){let sp=sectionPrice(f,sec);if(sp==null)return null;n+=sp}}
 const hqTr=['scout','horseScout','sniper'].includes(f.kind)?0:transportPrice(f.hq.transportId,f.hq.sidecar);if(hqTr==null)return null;n+=hqTr*Math.max(1,Number(f.hq.transportCount)||1);
 for(let m of f.models){let p=modelPrice(f,m);if(p==null)return null;n+=p}
 for(let k of f.support||[])n+=supportCost(k);
 return n;
}
function sectionPrice(f,sec){let n=0;for(let u of sec.units){n+=infCost(f,{...u,genie:sec.genie||f.engineer})}let tr=transportPrice(sec.transportId,sec.sidecar);if(tr==null)return null;n+=tr*Math.max(1,Number(sec.transportCount)||1);for(let k of sec.support||[])n+=supportCost(k);return n}
function escortAllowed(f){const nation=corps(f.corpId)?.nation;if(nation==='URSS')return state.year>=1941&&['light','medium','heavy','assault','td'].includes(f.kind);return nation==='Allemagne'&&state.year>=1943&&state.front==='EST'&&['medium','heavy','assault'].includes(f.kind)}
function escortPrice(f,m){let n=m.escort==='pm'?10:m.escort==='assault'?15:0;if(!n)return 0;for(let k of m.escortOptions||[]){if(k!=='Reco'&&k!=='Indépendantes'&&!ENGINEER_RE.test(k))n+=B.infOptions[k]||0}return adjust(n,m.escortExp||f.exp,m.escortMorale||f.morale,false,false)}
function escortMarkup(f,m){if(!escortAllowed(f))return '';let sov=corps(f.corpId)?.nation==='URSS',v=m.escort||'';return `<details><summary>${sov?'Tankodesantniki':'Escorte de char'} ${v?'— '+money(escortPrice(f,m)):''}</summary><div class="grid"><label>Unité rattachée${sel('escortType',sov?[['','Aucune'],['pm','PM · 10 pts']]:[['','Aucune'],['pm','PM · 10 pts'],['assault','Assaut · 15 pts']],v,`data-f="${f.id}" data-m="${m.id}"`)}</label>${v?`<label>Expérience${sel('escortExp',EXPS.filter(x=>x!=='As'),m.escortExp||f.exp,`data-f="${f.id}" data-m="${m.id}"`)}</label><label>Moral${sel('escortMorale',MORALES,m.escortMorale||f.morale,`data-f="${f.id}" data-m="${m.id}"`)}</label>`:''}</div>${v?`<div class="options">${Object.entries(B.infOptions).filter(([k])=>!['Reco','Indépendantes','Commando','Troupe Coloniale','Résistant/partisan'].includes(k)&&!ENGINEER_RE.test(k)).map(([k,p])=>chk(`${E(k)} (+${money(p)})`,'escortOption',(m.escortOptions||[]).includes(k),`data-f="${f.id}" data-m="${m.id}" data-value="${E(k)}"`)).join('')}</div><p class="muted">Commandement assuré par la formation blindée · ni Indépendant ni Reco · 1 unité par char.</p>`:''}</details>`}
// Groupe 2 : supports d'infanterie allemands, sans tarifs supposés.
const DE_G2={
 'Cie Grenadiers':[['MMG',1939,1945,2],['HMG',1939,1945,2],['Mortier léger',1939,1943,1],['Mortier moyen',1942,1945,1],['Fusil antichar',1939,1945,1,'obsolete42'],['Panzerschreck',1942,1945,1]],
 'Cie de Gebirgsjäger':[['MMG',1939,1945,2],['HMG',1939,1945,2],['Fusil antichar',1939,1945,1,'obsolete42'],['Panzerschreck',1942,1945,1]],
 'Cie de Pzgrenadiers':[['Lance-flammes',1939,1945,1],['HMG',1939,1945,2],['Mortier moyen',1942,1945,1],['Fusil antichar',1939,1945,1,'obsolete42'],['Panzerschreck',1942,1945,2]],
 'Cie de Pionniers':[['MMG',1941,1945,1],['Mortier moyen',1939,1945,1],['Lance-flammes',1939,1945,1],['Panzerschreck',1942,1945,1]],
 'Cie de Fallschirmjäger':[['MMG',1942,1945,1],['Mortier moyen',1942,1945,1],['Panzerschreck',1942,1945,1],['Lance-flammes',1942,1945,1]],
 'Section d’éclaireurs':[['Panzerschreck',1942,1945,1]],
 'Section de chasseurs de char':[['Panzerschreck',1942,1945,2]],
 'Cie de Volksgrenadiers':[['MMG',1944,1945,1],['HMG',1944,1945,1],['Panzerschreck',1944,1945,1]],
 'Détachement de Volkstürm':[['Panzerschreck',1944,1945,1]],
 'Section d’éclaireurs Cavalerie':[['MMG',1939,1945,1],['Panzerschreck',1942,1945,1]]
};
const DE_G2_UNIT={
 'Cie Grenadiers':[['Panzerfaust',1942,1945]],
 'Cie de Gebirgsjäger':[['Panzerfaust',1942,1945]],
 'Cie de Pzgrenadiers':[['Panzerfaust',1942,1945]],
 'Cie de Pionniers':[['Charges explosives',1939,1945],['Grenades fumigènes',1939,1945]],
 'Cie de Fallschirmjäger':[['Panzerfaust',1942,1945],['Charges explosives',1942,1945]],
 'Section d’éclaireurs':[['Panzerfaust',1943,1945],['Optique IR',1945,1945]],
 'Section de chasseurs de char':[['Charges explosives',1943,1945],['Panzerfaust',1943,1945]],
 'Cie de Volksgrenadiers':[['Panzerfaust',1944,1945],['Vélos',1945,1945]],
 'Détachement de Volkstürm':[['Panzerfaust',1945,1945],['Vélos',1945,1945]]
};
// V4.4 : les compagnies créées par le sélecteur portent le nom complet (« Compagnie de Grenadiers »)
// alors que les supports Groupe 2 sont indexés par le nom abrégé de l'OdB Word (« Cie Grenadiers ») :
// sans cette table, le panneau de supports allemands n'apparaissait jamais.
const DE_G2_KEY={'Compagnie de Grenadiers':'Cie Grenadiers','Compagnie de Gebirgsjäger':'Cie de Gebirgsjäger','Compagnie de Panzergrenadiers':'Cie de Pzgrenadiers','Compagnie de Pionniers':'Cie de Pionniers','Compagnie de Fallschirmjäger':'Cie de Fallschirmjäger','Compagnie de Volksgrenadiers':'Cie de Volksgrenadiers','Section d’éclaireurs à cheval':'Section d’éclaireurs Cavalerie'};
function deG2Key(f){return DE_G2_KEY[f.germanOdbFormation]||f.germanOdbFormation}
// Supports « OdB » par formation : Allemagne (OdB Word Groupe 2) et Commonwealth (module V4.4).
function g2Table(f){const c=corps(f?.corpId);if(c?.nation==='Allemagne'){const k=deG2Key(f);return Object.prototype.hasOwnProperty.call(DE_G2,k)?{key:k,rows:DE_G2[k],unit:DE_G2_UNIT[k]||[],year:deYearClamp()}:null}if(c?.nation==='Commonwealth'&&typeof ukSpec==='function'){const sp=ukSpec(f);return sp?{key:sp.name,rows:ukSupportRows(f),unit:sp.unit||[],year:ukYear()}:null}return null}
function deG2(f){return !!g2Table(f)}
// MMG + HMG ≤ 2 : Grenadiers (OdB Allemagne) et compagnies Commonwealth (« 1 ou 2 MMG ou HMG »).
function g2MgPair(f){const t=g2Table(f);return !!t&&(t.key==='Cie Grenadiers'||(corps(f.corpId)?.nation==='Commonwealth'&&t.rows.some(r=>r[0]==='MMG')&&t.rows.some(r=>r[0]==='HMG')))}
function deG2SupportRows(f){const t=g2Table(f);if(!t)return [];return t.rows.filter(r=>t.year>=r[1]&&t.year<=r[2])}
function deG2UnitAllowed(f,k){const t=g2Table(f);return !!t&&t.unit.some(r=>(r[0]===k||(typeof deUnitKey==='function'&&deUnitKey(r[0])===k))&&t.year>=r[1]&&t.year<=r[2])}
function deG2SupportCount(f,k){return Number((f.deG2Supports||{})[k]||0)}
// Budget V3.60 : « Panzerschreck / PIAT : 5 + budget AC ». L'AC n'étant pas fournie par le budget,
// le tarif reste « à confirmer » tant que B.antitankWeapons[k].ac n'est pas renseigné dans data.js.
function antitankAC(w){let ac=w.ac;for(const [y,v] of Object.entries(w.acByYear||{}))if(Number(state.year)>=Number(y))ac=v;return ac}
function supportPrice(k){if(B.support[k]!==undefined)return B.support[k];const w=B.antitankWeapons?.[k];if(!w)return undefined;const a=antitankAC(w);if(a==null)return undefined;const ac=B.canonAC?.[String(a)];return ac==null?undefined:w.base+ac}
function deG2SupportPrice(f){let sum=0;for(let [k,n] of Object.entries(f.deG2Supports||{})){if(!n)continue;const p=supportPrice(k);if(p===undefined)return null;sum+=Number(n)*p}return sum}
function deG2SupportMarkup(f){let rows=deG2SupportRows(f);return `<details open><summary>${corps(f.corpId)?.nation==='Commonwealth'?'Supports — OdB Commonwealth':'Supports allemands — OdB Groupe 2'}</summary><div class="grid">${rows.map(([k,from,to,max,obsolete])=>{let price=supportPrice(k),n=deG2SupportCount(f,k),mg=k==='MMG'||k==='HMG',maxAllowed=mg&&g2MgPair(f)?Math.min(max,2-deG2SupportCount(f,k==='MMG'?'HMG':'MMG')):max;return `<label>${E(k)} ${price===undefined?'— tarif à confirmer':'('+money(price)+' / support)'}${obsolete&&state.year>=1942?' — Réserve, * (obsolète)':''}${sel('deG2SupportCount',Array.from({length:maxAllowed+1},(_,i)=>[i,String(i)]),Math.min(n,maxAllowed),`data-f="${f.id}" data-value="${E(k)}"`)}</label>`}).join('')}</div><p class="muted">Les supports dont le tarif manque restent signalés, jamais comptés gratuitement. ${corps(f.corpId)?.nation==='Commonwealth'?'Compagnie : MMG + HMG ≤ 2.':'Grenadiers : MMG + HMG ≤ 2.'}</p></details>`}
function deG2Issues(f){let out=[];if(!deG2(f))return out;let allowed=deG2SupportRows(f);for(let [k,n] of Object.entries(f.deG2Supports||{})){if(!n)continue;let row=allowed.find(r=>r[0]===k);if(!row)out.push('Support allemand indisponible en '+state.year+' : '+k);else if(n>row[3])out.push('Quota dépassé : '+k);if(supportPrice(k)===undefined)out.push((B.antitankWeapons?.[k]?k+' : 5 pts + budget AC — AC à renseigner (Budget V3.60)':'Tarif manquant pour '+k)+' : budget non calculable')}if(g2MgPair(f)&&deG2SupportCount(f,'MMG')+deG2SupportCount(f,'HMG')>2)out.push((corps(f.corpId)?.nation==='Commonwealth'?'Compagnie':'Grenadiers')+' : maximum deux supports MG additionnels, MMG et/ou HMG');for(let k of f.support||[])out.push('Ancien support QG à migrer vers les supports OdB : '+k);for(let sec of f.sections||[]){for(let k of sec.support||[])out.push('Ancien support de section à migrer vers les supports OdB : '+k);for(let u of sec.units||[])for(let k of u.options||[]){if(/panzerfaust|charges explosives|grenades fumig[eè]nes|optique ir|v[eé]los/i.test(k)){let canonical=/panzerfaust/i.test(k)?'Panzerfaust':/charges explosives/i.test(k)?'Charges explosives':/grenades fumig/i.test(k)?'Grenades fumigènes':/optique ir/i.test(k)?'Optique IR':'Vélos';if(!deG2UnitAllowed(f,canonical))out.push('Équipement hors OdB/période : '+k)}}}return [...new Set(out)]}
function sectionSupportMarkup(f,sec){if(deG2(f))return '<p class="muted">Supports allemands : sélection au niveau de la formation selon l’OdB.</p>';return `<details><summary>Supports de section (${(sec.support||[]).length})</summary><div class="options">${infSupportEntries(f,{engineer:!!(sec.genie||f.engineer),withObs:false}).map(([k,p])=>chk(`${E(k)} (${money(p)})`,'sectionSupport',(sec.support||[]).includes(k),`data-f="${f.id}" data-sec="${sec.id}" data-value="${E(k)}"`)).join('')}</div></details>`}
function transportArmored(x){return !/non blind[eé]|sans blindage/i.test(String(x.armor||''))&&(/blind[eé]/i.test(String(x.armor||''))||/half.track|semi.chenill[eé]|sdkfz 25[01]|m3 half/i.test(String(x.name||'')))}
function transportSelector(f,action,tid,sidecar,extra){let list=all().filter(x=>x.kind==='transport'&&available(x,corps(f.corpId)));const type=String(f.transportClass||'all');if(type!=='all')list=list.filter(x=>transportArmored(x)===(type==='armored'));return `<div class="grid"><label>Catégorie de transport${sel('transportClass',[['all','Tous'],['armored','Blindé'],['unarmored','Non blindé']],f.transportClass||'all',`data-f="${f.id}"`)}</label><label>Transport${sel(action,[['','Sans transport'],...list.map(x=>[x.id,`${x.name} · ${money(x.costs[state.period])}`])],tid||'',extra)}</label>${tid==='universal-motos'?`<label>Side-car${sel(action+'Sidecar',[['','Aucun'],['standard','Standard (+3) Transport (1) + ST'],['mmg','MMG (+5)'],['hmg','HMG (+7)']],sidecar||'',extra)}</label>`:''}</div>`}
function infantryRole(f,u,sec){if(u===f.hq)return 'Commandement de compagnie';if(!sec)return 'Unité de réserve';const i=sec.units.indexOf(u);return i===0?'Chef de section':`Unité de combat ${i}`;}
function infantryUnitMarkup(f,u,sec){let table=infTable(f),extras=infOptTable(f),eng=!!(f.engineer||sec?.genie);return `<details class="unit infantry-personalization" data-panel-key="inf-unit-${u.id}"><summary><b>${E(infantryRole(f,u,sec))}</b> · ${E(u.type||f.infType)} · ${money(infCost(f,{...u,genie:eng}))} · Personnaliser</summary><div class="line">${['scout','horseScout'].includes(f.kind)&&u!==f.hq?`<span>Type commun : ${E(f.infType)}</span>`:`<label>Type${sel('g3UnitType',Object.keys(table).filter(k=>k!=='Commandement'),u.type,`data-f="${f.id}" data-u="${u.id}"`)}</label>`}<b>${money(infCost(f,{...u,genie:eng}))}</b>${sec||f.kind==='reserve'?`<button class="small" data-action="duplicateInfUnit" data-f="${f.id}" data-u="${u.id}" data-sec="${sec?.id||''}">Dupliquer</button>`:''}</div><div class="grid"><label>Expérience${sel('g3UnitExp',[['','Formation'],...sovExpChoices(f,u===f.hq||!!u.command).filter(x=>x!=='As').map(x=>[x,x])],u.exp||'',`data-f="${f.id}" data-u="${u.id}"`)}</label><label>Moral${sel('g3UnitMorale',[['','Formation'],...sovMoraleChoices(f).map(x=>[x,x])],u.morale||'',`data-f="${f.id}" data-u="${u.id}"`)}</label></div><details><summary>Traits et équipements (${(u.options||[]).length})</summary><div class="grid">${infantryOptionsUI(f,u,sec)}</div></details></details>`}
function sectionMarkup(f,sec,i){return `<details class="unit section-card" data-panel-key="section-${sec.id}"><summary><b>${E(sec.name||`Section ${i+1}`)}</b> · ${E(sec.type)} · ${money(sectionPrice(f,sec))} · Personnaliser</summary><div class="line"><h4>${E(sec.name||`Section ${i+1}`)} — ${E(sec.type)}</h4><b>${money(sectionPrice(f,sec))}</b><button class="small" data-action="duplicateSection" data-f="${f.id}" data-sec="${sec.id}">Dupliquer la section</button><button class="small danger" data-action="deleteSection" data-f="${f.id}" data-sec="${sec.id}">Supprimer la section</button></div><div class="grid">${field('Nom de la section','sectionName',sec.name||`Section ${i+1}`,'text',`data-f="${f.id}" data-sec="${sec.id}"`)}${['scout','horseScout'].includes(f.kind)?`<span>Type lié : ${E(f.infType)}</span>`:`<label>Type de la section${sel('sectionType',(deTypeRules(f)&&!sec.genie?deTypeRules(f).allowed:Object.keys(infTable(f)).filter(k=>k!=='Commandement')),sec.type,`data-f="${f.id}" data-sec="${sec.id}"`)}</label>`}${['scout','horseScout'].includes(f.kind)?'':!f.engineer?chk('Section Génie','sectionEngineer',sec.genie,`data-f="${f.id}" data-sec="${sec.id}" ${!sec.genie&&f.sections.some(x=>x.genie)?'disabled':''}`):'<span>Compagnie Génie</span>'}</div>${sec.units.map(u=>infantryUnitMarkup(f,u,sec)).join('')}${sec.units.length<4?`<button class="small" data-action="sectionAddUnit" data-f="${f.id}" data-sec="${sec.id}">+ Unité</button>`:''}${sec.units.length>(f.kind==='horseScout'?2:3)?`<button class="small danger" data-action="sectionRemoveUnit" data-f="${f.id}" data-sec="${sec.id}">Retirer une unité</button>`:''}${sectionSupportMarkup(f,sec)}${transportSelector(f,'sectionTransport',sec.transportId,sec.sidecar,`data-f="${f.id}" data-sec="${sec.id}"`)}${sec.transportId?`<label>Nombre de transports affectés à la section${sel('sectionTransportCount',Array.from({length:12},(_,i)=>[i+1,String(i+1)]),sec.transportCount||1,`data-f="${f.id}" data-sec="${sec.id}"`)}</label>`:''}</details>`}
function scoutSources(f){return corps(f.corpId).formations.filter(g=>g.id!==f.id&&(f.kind==='horseScout'?g.kind==='cav':['inf','genie','reserve'].includes(g.kind)))}
function infMarkupV4(f){normalizeFormation(f);let isReserve=f.kind==='reserve',isScout=['scout','horseScout'].includes(f.kind),isSniper=f.kind==='sniper',sources=isScout?scoutSources(f):[];if(isScout){let src=sources.find(x=>x.id===f.scoutSource);if(src){f.scoutSource=src.id;f.infType=src.infType;f.exp=src.exp;f.morale=src.morale}if(f.sections.length!==1)f.sections=[f.sections[0]||mkSection(f.infType)];f.sections[0].type=f.infType;for(let u of f.sections[0].units){u.type=f.infType;u.exp=null;u.morale=null}}
 let top=isSniper?`<h4>Section de snipers soviétiques</h4><div class="grid"><label>QG${sel('sniperHQ',[['Réserve','Réserve'],['Ligne','Ligne'],['PM / automatiques','PM'],['Sniper','Support Sniper']],f.sniperHQ||'Réserve',`data-f="${f.id}"`)}</label><label>Supports Sniper${sel('sniperCount',[[2,'2 supports indépendants'],[3,'3 supports indépendants']],f.sniperCount||2,`data-f="${f.id}"`)}</label></div><label>Expérience QG${sel('g3UnitExp',[['','Formation'],...EXPS.filter(x=>x!=='As').map(x=>[x,x])],f.hq.exp||'',`data-f="${f.id}" data-u="${f.hq.id}"`)}</label><label>Moral QG${sel('g3UnitMorale',[['','Formation'],...MORALES.map(x=>[x,x])],f.hq.morale||'',`data-f="${f.id}" data-u="${f.hq.id}"`)}</label><p class="muted">Tous les supports Sniper sont indépendants, sans radio.</p>`:isScout?`<h4>${f.kind==='horseScout'?'Section d’éclaireurs à cheval (2 à 4 unités)':'Section d’éclaireurs à pied (3 à 4 unités)'}</h4>${sources.length?`<label>Formation de référence${sel('scoutSource',[['','Aucune — type commun libre'],...sources.map(x=>[x.id,`${x.name} · ${x.infType} · ${x.exp} · ${x.morale}`])],f.scoutSource,`data-f="${f.id}"`)}</label><p class="muted">Si une formation de référence est choisie : type, expérience et moral synchronisés. Sinon, type commun à toutes les unités de la section, hors commandement spécifié.</p><label>Type commun${sel('infType',Object.keys(infTable(f)).filter(k=>k!=='Commandement'),f.infType,`data-f="${f.id}"`)}</label>`:`<label>Type de section${sel('infType',Object.keys(infTable(f)).filter(k=>k!=='Commandement'),f.infType,`data-f="${f.id}"`)}</label>`}`:isReserve?`<h4>Groupe de Réserve : QG + 4 à 8 unités</h4><div class="grid"><label>Type initial${sel('infType',INF_TYPES,f.infType,`data-f="${f.id}"`)}</label>${chk('Renfort Génie (section de 3 à 4 unités)','reinforceEngineer',f.reinforceEngineer,`data-f="${f.id}"`)}</div>`:`<div class="grid"><label>Structure${sel('companySize',[['reduite','Réduite · 2 sections'],['standard','Standard · 3 sections'],['augmentee','Augmentée · 4 sections']],f.size||'standard',`data-f="${f.id}"`)}</label><label>Type initial${sel('infType',INF_TYPES,f.infType,`data-f="${f.id}"`)}</label>${corps(f.corpId)?.nation==='Allemagne'?'':chk('Compagnie entière de Génie','companyEngineer',f.engineer,`data-f="${f.id}"`)}</div>`;
 let hq=isSniper||isScout?'':`<div class="unit"><h4>QG de compagnie</h4>${infantryUnitMarkup(f,f.hq)}${transportSelector(f,'hqTransport',f.hq.transportId,f.hq.sidecar,`data-f="${f.id}"`)}${f.hq.transportId?`<label>Nombre de transports du QG${sel('hqTransportCount',Array.from({length:8},(_,i)=>[i+1,String(i+1)]),f.hq.transportCount||1,`data-f="${f.id}"`)}</label>`:''}<details><summary>Supports rattachés au QG</summary><div class="options">${deG2(f)?'<p>Utiliser le panneau Supports de l’OdB ci-dessous.</p>':infSupportEntries(f,{engineer:true}).map(([k,p])=>chk(`${E(k)} (${money(p)})`,'support',(f.support||[]).includes(k),`data-f="${f.id}" data-value="${E(k)}"`)).join('')}</div></details></div>`;
 let body=isSniper?'':isReserve?`<div class="subhead"><b>Groupe de Réserve (${f.reserveUnits.length}/8)</b>${f.reserveUnits.length<8?`<button class="small" data-action="reserveAdd" data-f="${f.id}">+ Unité</button>`:''}</div>${f.reserveUnits.map(u=>`<div>${infantryUnitMarkup(f,u)}${f.reserveUnits.length>4?`<button class="small danger" data-action="reserveRemove" data-f="${f.id}" data-u="${u.id}">Retirer</button>`:''}</div>`).join('')}${f.reinforceEngineer?sectionMarkup(f,f.engineerSection||(f.engineerSection=mkSection('Ligne',true)),0):''}`:f.sections.map((sec,i)=>sectionMarkup(f,sec,i)).join('');
 return `<div class="unit">${top}</div>${hq}${body}${deG2(f)?deG2SupportMarkup(f):''}${!isSniper?modelListMarkup(f,candidates(f)):''}`;
}
function findInfUnit(f,uid){return [f.hq,...(f.reserveUnits||[]),...(f.sections||[]).flatMap(s=>s.units),...(f.engineerSection?.units||[])].find(x=>x?.id===uid)}
function findSection(f,sid){return [...(f.sections||[]),f.engineerSection].find(x=>x?.id===sid)}
function infMarkup(f){let table=['cav','horseScout'].includes(f.kind)?B.cav:B.inf,options=['cav','horseScout'].includes(f.kind)?B.cavOptions:B.infOptions;return `<div class="subhead"><b>Unités d’infanterie / cavalerie</b><button class="small" data-action="addUnit" data-f="${f.id}">+ Unité</button></div>${f.units.map(u=>`<div class="unit"><div class="line"><label>Type${sel('unitType',Object.keys(table).filter(k=>!k.toLowerCase().includes('commandement')),u.type,`data-f="${f.id}" data-u="${u.id}"`)}</label><b>${money(unitPrice(f,u))}</b><button class="danger small" data-action="removeUnit" data-f="${f.id}" data-u="${u.id}">Retirer</button></div><div class="grid">${chk('Commandement (+ supplément)','unitCommand',u.command,`data-f="${f.id}" data-u="${u.id}"`)}<label>Expérience${sel('unitExp',[['','Formation'],...EXPS.filter(x=>x!=='As').map(x=>[x,x])],u.exp||'',`data-f="${f.id}" data-u="${u.id}"`)}</label><label>Moral${sel('unitMorale',[['','Formation'],...MORALES.map(x=>[x,x])],u.morale||'',`data-f="${f.id}" data-u="${u.id}"`)}</label><label>Transport facultatif${sel('unitTransport',[['','Sans transport'],...all().filter(x=>x.kind==='transport'&&available(x,corps(f.corpId))).map(x=>[x.id,x.name])],u.transportId||'',`data-f="${f.id}" data-u="${u.id}"`)}</label></div><details><summary>Équipements et compétences</summary><div class="options">${Object.entries(options).filter(([k])=>f.kind==='genie'||!/charge explosive|mine magnétique|goliath|borgward/i.test(k)).map(([k,v])=>chk(`${E(k)} (${money(v)})`,'unitOption',u.options.includes(k),`data-f="${f.id}" data-u="${u.id}" data-value="${E(k)}"`)).join('')}</div></details></div>`).join('')}${modelListMarkup(f,candidates(f))}`}
const SEASON_MONTHS={Printemps:[3,4,5], 'Été':[6,7,8], Automne:[9,10,11], Hiver:[12,1,2]};
const MONTH_NAMES=['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
function configurationOf(x){let raw=String(x.mounting||'').toLowerCase();if(/semi.?chenill/.test(raw))return 'Semi-chenillé';if(/chenill/.test(raw))return 'Chenillé';if(/roue/.test(raw))return 'Roue';if(/port[eé]/.test(raw))return 'Porté';if(/tract/.test(raw))return 'Tracté';let desc=String(x.subtype||'').toLowerCase();if(/semi.?chenill/.test(desc))return 'Semi-chenillé';if(/chenill/.test(desc))return 'Chenillé';if(/roue/.test(desc))return 'Roue';return 'Autre';}
function configuredChoices(f,choices){
 const label=x=>(recruitMode(f,x)==='primary'?'Formation · ':'Support · ')+configurationOf(x);
 let groups=[...new Set(choices.map(label))].sort((a,b)=>(a.startsWith('Support')-b.startsWith('Support'))||a.localeCompare(b));
 let selected=groups.includes(f.configuration)?f.configuration:(groups[0]||'');
 return {groups,selected,items:choices.filter(x=>label(x)===selected)};
}
function primaryCandidates(c,kind){let temp=mkFormation(kind,c.id);if(kind==='air')return all().filter(x=>available(x,c)&&x.kind==='air').sort((a,b)=>airCategory(a).localeCompare(airCategory(b))||a.name.localeCompare(b.name));return all().filter(x=>available(x,c)&&isPrimaryModel(temp,x));}
// V3.62 : supports d'infanterie — deux familles maximum, une seule référence par famille.
// Les canons antichars tractés, portés et automoteurs forment UNE famille « Antichar ».
function infantrySupportType(x){
 const t=supportNorm([x?.type,x?.role,x?.subtype,x?.roleKey,x?.armorRole].join(' '));
 if(/anti char|antichar|chasseur de char/.test(t))return 'Antichar';
 if(/anti aerien|antiaerien/.test(t))return 'Antiaérien';
 if(/canon d assaut/.test(t))return 'Canon d’assaut';
 if(/appui feu rapproche|artillerie rapprochee|obusier/.test(t))return 'Appui-feu rapproché';
 if(/mortier/.test(t))return 'Mortier';
 if(/mitrailleuse|\bmmg\b|\bhmg\b/.test(t))return 'Mitrailleuse';
 return t||'Support spécialisé';
}
function infantrySupportCaliber(x){
 const txt=String(x?.weapon||x?.name||'');
 let m=txt.match(/(?:^|[^\d])(\d+(?:[.,]\d+)?)\s*cm\b/i);
 if(m)return Number(m[1].replace(',','.'))*10;
 m=txt.match(/(?:^|[^\d])(\d+(?:[.,]\d+)?)\s*mm\b/i);
 if(m)return Number(m[1].replace(',','.'));
 return null;
}
function infantrySupportLimit(x){const mm=infantrySupportCaliber(x);return mm===null?null:mm<40?2:1;}
function infantrySupportIssues(f,proposed){
 if(!isInf(f))return [];
 const entries=proposed.filter(m=>{const x=item(m.catalogId);return x&&x.kind!=='transport'});
 const groups=new Map(),errors=[];
 for(const m of entries){
  const x=item(m.catalogId),type=infantrySupportType(x);
  if(!groups.has(type))groups.set(type,[]);
  groups.get(type).push({x,m});
  if(!hasFormationSupport(x,f.kind))errors.push('Support non autorisé par l’OdB : '+x.name);
 }
 if(groups.size>2)errors.push('Maximum deux types de supports par formation d’infanterie (actuellement '+groups.size+').');
 for(const [type,items] of groups){
  const refs=new Set(items.map(({x})=>x.id));
  if(refs.size>1)errors.push('Une seule référence par type « '+type+' » : mélange de matériels interdit.');
  const max=infantrySupportLimit(items[0].x);
  if(max===null)errors.push('Calibre indéterminé : vérifier le support '+items[0].x.name+' avant recrutement.');
  else if(items.length>max)errors.push(type+' : '+items.length+' unité(s), maximum '+max+' selon le calibre '+infantrySupportCaliber(items[0].x)+' mm.');
 }
 return errors;
}
function canAddInfantrySupport(f,x){if(!isInf(f)||x.kind==='transport')return true;return infantrySupportIssues(f,[...f.models,{catalogId:x.id}]).length===0;}
function modelListMarkup(f,choices){let cfg=configuredChoices(f,choices),shown=cfg.items.filter(x=>(!isInf(f)||canAddInfantrySupport(f,x))&&(!search||x.name.toLowerCase().includes(search.toLowerCase()))).slice(0,750);return `<div class="subhead"><b>${isInf(f)?'Appuis attachés':'Unités et supports'} (${f.models.length})</b></div>${f.models.map(m=>modelMarkup(f,m)).join('')}<div class="toolbar"><label>Filtre catalogue <input data-action="search" placeholder="Rechercher…" value="${E(search)}"></label><label>Configuration${sel('modelConfiguration',cfg.groups.map(x=>[x,x]),cfg.selected,`data-f="${f.id}"`)}</label><label>Choisir un modèle${sel('catalogChoice',shown.map(x=>[x.id,unitOptionLabel(x,f)]),f.choice||shown[0]?.id||'',`data-f="${f.id}"`)}</label><button data-action="addModel" data-f="${f.id}" ${!shown.length?'disabled':''}>+ Recruter</button></div>${corps(f.corpId)?.nation==='Allemagne'&&f.kind==='heavy'?`<div class="unit"><b>Escorte de Tigre I : Panzer III</b><p class="muted">Escorte Panzer III L/M/N, 1942–1943, maximum 3 ; ne compte pas dans les 1–3 Tigre I.</p>${sel('deEscortChoice',deHeavyEscortCandidates(f).map(x=>[x.id,x.name]),f.deEscortChoice||deHeavyEscortCandidates(f)[0]?.id||'',`data-f="${f.id}"`)}<button data-action="deAddHeavyEscort" data-f="${f.id}">+ Ajouter Panzer III escorte</button></div>`:''}${corps(f.corpId)?.nation==='Allemagne'&&['heavy','assault'].includes(f.kind)?`<div class="unit">${chk('Formation de génie blindé (Tigre I / StuG)','deArmoredEngineer',!!f.deArmoredEngineer,`data-f="${f.id}"`)}<p class="muted">Un Goliath ou Borgward IV par char éligible, coût séparé.</p></div>`:''}${isGun(f)?'<p class="muted">Canon tracté, porté ou automoteur : catégories conservées depuis les OdB. Les tracteurs ne sont proposés qu’aux canons tractés.</p>':''}`}
// Équipements de série : cases cochées et verrouillées, déjà payées dans le prix OdB.
// La colonne « équipement additionnel » est une indication, pas une option de série certaine.
function normEquipment(t){return String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\b1\s*x\s*(mg|hmg)\b/g,'$1').replace(/co[ -]?axiale/g,'coaxiale').replace(/anti[ -]?aerienne/g,'antiaerienne').replace(/fumigenes?/g,'fumigene').replace(/\breco\b/g,'reconnaissance').replace(/\bcoduite double\b|\bconduite double\b/g,'double conduite').replace(/\bpivot\b/g,'pivot').replace(/\bfirecrackers+s?\b/g,'firecracker').replace(/[^a-z0-9+]+/g,' ').trim()}
function equipmentIncluded(x,k){
 // Inspect each separated trait rather than searching the entire string: 'Sans radio'
 // must not activate 'Radio', and 'Sans fumigènes' must not activate smoke launchers.
 const raw=[x.constant,x.traits].filter(v=>v&&v!=='-').join(' ; ');
 const tokens=raw.split(/[;,/]/).map(normEquipment).filter(Boolean);
 const key=normEquipment(k).replace(/^\s*(?:mg|hmg)\s+/,'$&');
 const aliases={
  'lance fumigene':['fumigene','lance fumigene'],
  'reconnaissance':['reconnaissance'],
  'mg coaxiale':['mg coaxiale'], 'mg caisse':['mg caisse'],
  'mg antiaerienne':['mg aa','mg antiaerienne'], 'mg tourelle':['mg tourelle'],
  'hmg coaxiale':['hmg coaxiale'], 'hmg caisse':['hmg caisse'],
  'hmg antiaerienne':['hmg aa','hmg antiaerienne'], 'hmg tourelle':['hmg tourelle'],
  'equipement genie':['equipement de genie','equipement genie'],
  'double conduite':['double conduite'], 'pivot 360':['pivot 360'],
  'plateforme tir':['plateforme de tir','plateforme tir'],
  'optiques mediocres':['mauvaises optiques','mauvaise optique','optiques mediocres'],
  'tir rapide':['cadence tir rapide','tir rapide'],
  'optique ir':['optique ir','viseur ir']
 };
 const keys=aliases[key]||[key];
 return tokens.some(token=>{
   // A negated capability cannot imply a positive one.
   if(/^sans\s/.test(token) && key!=='sans radio')return false;
   if(key==='sans radio')return /^sans\s+radio$/.test(token);
   return keys.some(a=>a&&new RegExp('(?:^|\\s)'+a.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?:$|\\s|\\()').test(token));
 });
}
function modelOptionMarkup(x,m,availableOpts,f){
 const opts=[...new Set([...Object.keys(availableOpts),...Object.keys(B.vehicleOptions),...Object.keys(B.gunOptions)])];
 // V4.7 : toutes les entrées de la colonne « Équipement additionnel » de l'OdB, puis les options de règle
 // (Zimmerit, Stabilisateur, Roquettes Tulip, Optique IR générique) quand l'OdB ne les cite pas.
 const odb=odbExtraOptions(x),hasIr=odb.some(o=>o.kind==='ir');
 const odbEntries=odb.map(o=>{if(equipmentIncluded(x,o.label))return optStatic(`${E(o.label)} <small>de série</small>`,'included');
  if(o.price==null)return optStatic(`${E(o.label)} <small>tarif à compléter au budget</small>`,'blocked','Aucune ligne correspondante au Budget détaillé V3.60');
  if(!o.avail)return optStatic(`${E(o.label)} <small>hors période</small>`,'blocked');
  return chk(`${E(o.label)}${o.rarity?' — rareté '+'*'.repeat(o.rarity):''} (${o.price?'+'+money(o.price):'0 pt'})${o.note?' · '+E(o.note):''}`,'modelOption',(m.options||[]).some(k=>normEquipment(k)===normEquipment(o.value)),`data-f="${f.id}" data-m="${m.id}" data-value="${E(o.value)}"`)});
 const eligible=opts.filter(k=>['Zimmerit','Stabilisateur','Roquettes Tulip',...(hasIr?[]:['Optique IR'])].includes(k)&&!odbExtra(x,k)&&allowedVehicleOption(x,k));
 const entries=[...odbEntries,...eligible.map(k=>{
  const included=equipmentIncluded(x,k),p=optionCost(x,k);
  if(included)return `<label class="muted"><input type="checkbox" checked disabled> ${E(k)} (de série, inclus)</label>`;
  const lbl=k==='Roquettes Tulip'?`Roquettes Tulip — rareté ${'*'.repeat(tulipRarity())}`:k==='MG caisse'&&isTransportOrHQ(x)?'MMG (transport / QG)':k==='HMG caisse'&&isTransportOrHQ(x)?'HMG (transport / QG)':k;
  return chk(`${E(lbl)} (${p==null?'tarif à confirmer':'+'+money(p)})`,'modelOption',(m.options||[]).includes(k),`data-f="${f.id}" data-m="${m.id}" data-value="${E(k)}"`);
 })];
 return entries.join('')||'<span class="muted">Aucun équipement optionnel autorisé pour cette période et cette référence.</span>';
}
function modelMarkup(f,m){let x=item(m.catalogId);if(!x)return `<p class="warning">Référence manquante : ${E(m.catalogId)}</p>`;let tract=x.kind==='gun'&&x.mounting==='tracté',tractors=tractorChoices(x,corps(f.corpId));let availableOpts=isGun(f)?B.gunOptions:B.vehicleOptions;return `<details class="unit vehicle-card"><summary><b>${E(x.name)}</b>${unitStats(x)?` <span class="muted">${E(unitStats(x))}</span>`:''}${m.ukTd?' · Chasseur de char (0-1)':m.isFormationSupport?' · Support de formation':''} · ${money(modelPrice(f,m))}${isDetached(x,corps(f.corpId))?" · Détachée":""} · personnaliser</summary><div class="line"><div><b>${E(x.name)}</b> ${x.rarity?' <span class="rare">'+('*'.repeat(x.rarity))+'</span>':''}<p class="unit-stats"><b>${E(unitStats(x)||'—')}</b></p><p class="muted">${[x.subtype,x.mounting].filter(v=>v&&v!=='-').map(E).join(' · ')}${x.subtype||x.mounting?' · ':''}<span title="${E(x.weapon)}">${E(x.type||'')}</span> · ${E(x.source)} ligne ${x.sourceRow}${x.formationRestrictions?' · Affectation : '+E(x.formationRestrictions):''}</p>${x.notes&&/valider|vérifier|estim|régression/i.test(x.notes)?`<p class="muted">ⓘ OdB : ${E(x.notes)}</p>`:''}<p class="muted">Inclus dans le coût OdB : ${E(x.constant||'—')} · Traits : ${E(x.traits||'—')} · Équipement additionnel indiqué : ${E(x.additional||'—')}</p></div><b>${money(modelPrice(f,m))}</b><button class="small" data-action="duplicateModel" data-f="${f.id}" data-m="${m.id}">Dupliquer</button><button class="danger small" data-action="removeModel" data-f="${f.id}" data-m="${m.id}">Retirer</button></div><div class="grid"><label>Expérience${sel('modelExp',[['','Formation'],...sovExpChoices(f,!!(m.command||f.command)).map(x=>[x,x])],m.exp||'',`data-f="${f.id}" data-m="${m.id}"`)}</label><label>Moral${sel('modelMorale',[['','Formation'],...sovMoraleChoices(f).map(x=>[x,x])],m.morale||'',`data-f="${f.id}" data-m="${m.id}"`)}</label>${tract?`<label>Tracteur compatible (canon ${E(x.transportable?'transportable':gunClassOf(x)||'classe inconnue')}${x.gunClassEstimated?', classe estimée d’après le calibre':''})${sel('tractor',[['','Aucun'],...tractors.map(y=>[y.id,`${y.name} · tracteur ${y.tractorClass}`])],m.tractorId||'',`data-f="${f.id}" data-m="${m.id}"`)}</label>`:''}${state.front==='EST'&&canAdaptTracks(x)?chk('Chenilles adaptées','chenilles',m.chenilles,`data-f="${f.id}" data-m="${m.id}"`):''}</div><details><summary>Équipements optionnels spécifiques à la nation</summary><div class="options">${modelOptionMarkup(x,m,availableOpts,f)}</div></details>${armorExtraMarkup(f,m,x)}${m.deHeavyEscort?'<p class="muted">Panzer III — escorte de Tigre I (hors quota des chars lourds).</p>':''}${deEngineerCarrier(f,x)?`<label>Engin de génie attaché (maximum 1 par char)${sel('deDrone',[['','Aucun'],['goliath','Goliath · '+money(B.infOptions['Goliath (Allemagne)'])],['borgward','Borgward IV · '+money(B.infOptions['Borgward IV'])]],m.deDrone||'',`data-f="${f.id}" data-m="${m.id}"`)}</label>`:''}${x.id==='universal-motos'?`<label>Side-car${sel('sidecar',[['','Sans side-car'],['standard','Standard +3 pts · Transport (1) + ST'],['mmg','MMG +5 pts'],['hmg','HMG +7 pts']],m.sidecar||'',`data-f="${f.id}" data-m="${m.id}"`)}</label>`:''}${(m.options||[]).includes('Équipement génie')?`<div class="unit"><b>Équipement de Génie — Firecracker (4+)</b><p class="muted">Explosifs transportés, non utilisables comme armement du véhicule. Aucun réapprovisionnement.</p><div class="grid"><label>Panzerfaust emportés${sel('engineerPanzerfaust',[[0,'0'],[1,'1'],[2,'2'],[3,'3']],m.engineerPanzerfaust||0,`data-f="${f.id}" data-m="${m.id}"`)}</label><label>Charges explosives emportées${sel('engineerCharges',[[0,'0'],[1,'1'],[2,'2']],m.engineerCharges||0,`data-f="${f.id}" data-m="${m.id}"`)}</label></div></div>`:''}${(m.options||[]).includes('Transport de munitions')?'<p class="muted">Transport de munitions : réapprovisionne les munitions épuisées et le carburant des lance-flammes ; ne donne pas Firecracker.</p>':''}${escortMarkup(f,m)}</div></details>`}
function supportMarkup(f){if(['light','medium','heavy','recon','reconMotor','air','transport'].includes(f.kind))return '';
 if(['assault','td'].includes(f.kind))return `<details><summary>Observateur (OBS)</summary>${chk('OBS rattaché','obs',f.obs,`data-f="${f.id}"`)}${f.obs?`<p class="muted">OBS : ${money(B.support['Observateur supplémentaire']||15)}. Un transport peut être affecté ci-dessous.</p>${transportSelector(f,'obsTransport',f.obsTransportId||'',f.obsSidecar||'',`data-f="${f.id}"`)}`:''}</details>`;
 return `<details><summary>OBS, commandement et supports</summary><div class="options">${isGun(f)?chk('Observateur (OBS)','obs',f.obs,`data-f="${f.id}"`)+chk('Unité de commandement','command',f.command,`data-f="${f.id}"`):''}${Object.entries(B.support).filter(([k])=>!['Grippée','Viseur IR'].includes(k)).map(([k,v])=>chk(`${E(k)} (${money(v)})`,'support',f.support.includes(k),`data-f="${f.id}" data-value="${E(k)}"`)).join('')}</div></details>`}
function saveMarkup(){return `<section class="panel"><h2>Sauvegarder / partager</h2><div class="toolbar"><button data-action="save">Sauvegarder localement</button><button data-action="export">Exporter JSON</button><label class="filebutton">Importer JSON<input id="import" type="file" accept=".json,application/json"></label><button data-action="print">Imprimer / PDF</button><button data-action="reset" class="danger">Nouvelle liste</button></div><p class="muted">Builder ${APP_VERSION} — OdB et Budget ${E(DATA_VERSION)} (${Object.entries(DATA.meta?.counts||{}).map(([n,c])=>E(n)+' '+c).join(' · ')}). Restrictions historiques incomplètes signalées dans les contrôles.</p></section>`}
function forts(){let total=state.independentForts.reduce((n,k)=>n+(B.fortifications[k]||0),0);return `<section class="panel"><h2>Fortifications indépendantes</h2><p>Cette liste est distincte du budget global et ne nécessite pas de doctrine.</p><div class="grid">${field('Budget dédié','fortBudget',state.fortBudget,'number','min="0"')}<label>Fortification${sel('indFortChoice',Object.entries(B.fortifications).map(([k,v])=>[k,`${k} · ${money(v)}`]),state.fortChoice||Object.keys(B.fortifications)[0])}</label></div><button data-action="addIndFort">+ Ajouter</button><h3>Total : ${money(total)} / ${money(state.fortBudget)}</h3>${state.independentForts.map((x,i)=>`<div class="line unit"><span>${E(x)} — ${money(B.fortifications[x])}</span><button class="small danger" data-action="removeIndFort" data-index="${i}">Retirer</button></div>`).join('')}${saveMarkup()}</section>`}
let draft={kind:'inf',name:'Nouvelle unité',nation:'Allemagne',base:15,exp:'Vétéran',morale:'Vaillant',osc:false,fan:false,as:false,options:[],sourceId:''};
function workshopPrice(){let n=Number(draft.base);if(!Number.isFinite(n))return null;for(let k of draft.options.filter(k=>allowedDraftOption(k)))n+= (B.infOptions[k]??B.cavOptions[k]??B.vehicleOptions[k]??B.gunOptions[k]??0);return adjust(n,draft.exp,draft.morale,draft.osc,draft.fan)}
function workshop(){let options=draft.kind==='inf'?B.infOptions:draft.kind==='cav'?B.cavOptions:draft.kind==='gun'?B.gunOptions:B.vehicleOptions;let sources=all().filter(x=>x.nation===draft.nation&&((draft.kind==='gun'&&x.kind==='gun')||(draft.kind==='armor'&&x.kind==='armor')||(draft.kind==='transport'&&x.kind==='transport')||(draft.kind==='air'&&x.kind==='air')));return `<section class="panel"><h2>Calculateur universel</h2><p>Barèmes fixes du budget actualisé. Le blindage des véhicules existants est conservé : aucun éditeur de blindage. Les créations sont enregistrées comme copies personnelles.</p><div class="grid"><label>Catégorie${sel('draftKind',[['inf','Infanterie'],['cav','Cavalerie'],['armor','Véhicule blindé'],['gun','Canon / artillerie / AA'],['transport','Transport'],['air','Aviation'],['fort','Fortification'],['support','Support']],draft.kind)}</label><label>Nation${sel('draftNation',['Allemagne','URSS'],draft.nation)}</label>${field('Nom','draftName',draft.name)}<label>Charger une unité existante${sel('draftSource',[['','Nouvelle unité'],...sources.map(x=>[x.id,x.name])],draft.sourceId)}</label>${field('Coût de base officiel ou OdB (pts)','draftBase',draft.base,'number','step="0.01"')}<label>Expérience${sel('draftExp',EXPS.filter(x=>x!=='As'||['armor','gun','air'].includes(draft.kind)),draft.exp)}</label><label>Moral${sel('draftMorale',MORALES,draft.morale)}</label>${chk('Oscillant','draftOsc',draft.osc)}${chk('Fanatique','draftFan',draft.fan)}</div><details><summary>Traits et équipements (${draft.options.length})</summary><div class="options">${Object.entries(options).filter(([k])=>allowedDraftOption(k)).map(([k,v])=>chk(`${E(k)} (${money(v)})`,'draftOption',draft.options.includes(k),`data-value="${E(k)}"`)).join('')}</div></details><div class="stats"><div><small>Prix recalculé</small><b>${money(workshopPrice())}</b></div><div><small>Coût de base</small><b>${money(Number(draft.base))}</b></div></div><div class="toolbar"><button data-action="draftSave">Enregistrer dans ma bibliothèque</button><button data-action="draftReset">Nouvelle fiche</button></div><p class="muted">Le calculateur applique les suppléments d’expérience par tranche (0–100 / 101–200 / plus de 200) et le moral du budget. Les caractéristiques techniques des matériels créés doivent être renseignées dans leurs fiches de référence ; les prix ne sont pas extrapolés automatiquement.</p><h3>Bibliothèque personnalisée (${state.custom.length})</h3>${state.custom.map(x=>`<div class="line unit"><span>${E(x.name)} · ${E(x.nation)} · ${money(x.costs?.[state.period])}</span><button data-action="deleteCustom" data-id="${x.id}" class="small danger">Supprimer</button></div>`).join('')}</section>${deG4Markup()}${saveMarkup()}`}
// Preserve open panels by stable identity rather than index, and keep focus/scroll across updates.
let renderPending=false;
function panelKey(el){if(el.dataset.panelKey)return el.dataset.panelKey;const shell=el.closest('.formation-shell');const fid=shell?.querySelector('[data-f]')?.dataset.f;const summary=el.querySelector(':scope > summary')?.textContent?.trim().slice(0,100)||'';return (fid||'root')+'|'+summary+'|'+[...el.parentElement.children].filter(x=>x.tagName==='DETAILS'&&x.querySelector(':scope > summary')?.textContent?.trim()===summary).indexOf(el);}

// Centralized formation validation shared by selectors and legality diagnostics.
function formationEligibility(c,kind){
 if(!c)return {ok:false,reason:'Corps absent'};
 if(c.nation==='Allemagne'&&['horseScout','cav'].includes(kind)&&/panzergrenadier|pzgrenadier|blind[eé]/i.test(c.armyCorps||''))return {ok:false,reason:'Cavalerie interdite pour ce corps'};
 return {ok:true,reason:''};
}
function render(){
 refreshIndexes();const app=$('app');const previous=[...app.querySelectorAll('details')];const openKeys=new Set(previous.filter(d=>d.open).map(panelKey));
 const active=document.activeElement;const focusKey=active?.dataset?.action?{action:active.dataset.action,f:active.dataset.f,u:active.dataset.u,m:active.dataset.m,sec:active.dataset.sec,selection:typeof active.selectionStart==='number'?active.selectionStart:null}:null;
 const scrollX=window.scrollX,scrollY=window.scrollY;
 document.title='Iron Tide — Army Builder '+APP_VERSION;
 document.body.dataset.warPeriod=({Pre:'early',Early:'early',Mid:'mid',Late:'late',Weird:'late'})[state.period]||'late';
 app.innerHTML=header()+`<main>${view==='army'?army():forts()}</main>`;
 for(const d of app.querySelectorAll('details'))if(openKeys.has(panelKey(d)))d.open=true;
 for(const d of app.querySelectorAll('.formation-shell'))if(d.querySelector(`[data-f="${editId}"]`))d.open=true;
 if(focusKey){const matches=[...app.querySelectorAll('[data-action]')];const match=matches.find(e=>Object.entries(focusKey).every(([k,v])=>k==='selection'||v==null||e.dataset[k]===v));if(match){match.focus({preventScroll:true});if(focusKey.selection!=null&&match.setSelectionRange)try{match.setSelectionRange(focusKey.selection,focusKey.selection)}catch(_){}}}
 window.scrollTo(scrollX,scrollY);
 document.dispatchEvent(new CustomEvent('iron-tide:rendered'));
}
function scheduleRender(){if(renderPending)return;renderPending=true;requestAnimationFrame(()=>{renderPending=false;render()})}

function download(name,content,type){let blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500)}
function update(e){candidateCache.clear();allCache=null;let el=e.target,a=el.dataset.action;if(!a)return;let f=formation(el.dataset.f),c=corps(el.dataset.c),u=f?.units.find(x=>x.id===el.dataset.u),m=f?.models.find(x=>x.id===el.dataset.m),v=el.type==='checkbox'?el.checked:el.value,choice=el.dataset.value;
 if(a==='listName')state.name=v;else if(a==='month')state.month=Math.min(12,Math.max(1,Number(v)||12));else if(['front','period','season'].includes(a)){state[a]=v;if(a==='period')state.year=PERIOD_END_YEAR[v]||state.year;if(a==='season'&&!SEASON_MONTHS[v]?.includes(Number(state.month)))state.month=SEASON_MONTHS[v][0];}else if(['year','budget','fortBudget'].includes(a)){state[a]=Number(v);if(a==='year'){syncPeriodFromYear();candidateCache.clear();allCache=null;}}
 else if(a==='nation'){if(c.formations.length&&!confirm('Changer de nation supprime les formations de ce corps. Continuer ?')){render();return}c.nation=v;c.group=(NATIONS[v]||NATIONS.Allemagne).defaultGroup;c.armyCorps='infanterie';c.germanPanzergrenadier=false;c.germanAffectation='grenadier';c.formations=[];c.battleScenario='';c.battleOrder='';}else if(a==='group'){c.group=v;for(const ff of c.formations){/* Conserver les choix existants, mais signaler les écarts. */}}else if(a==='battleScenario'){c.battleScenario=v;c.battleOrder='';}else if(a==='battleScenarioOther')c.battleScenarioOther=v;else if(a==='battleOrder'&&c.battleScenario&&IT_SOVIET_ORDERS.includes(v))c.battleOrder=v;else if(a==='doctrine')c.doctrine=Number(v);
 else if(a==='newGroup'){c.nextGroup=v;c.nextKind=FORM_GROUPS[v][0];c.nextPrimary='';c.nextConfiguration=''}else if(a==='newKind'){c.nextKind=v;c.nextPrimary='';c.nextConfiguration='';}else if(a==='newConfiguration'){c.nextConfiguration=v;c.nextPrimary='';}else if(a==='newPrimary')c.nextPrimary=v;else if(a==='newPrimaryCount')c.nextPrimaryCount=Math.max(1,Math.min(20,Math.floor(Number(v)||1)));else if(a==='armyCorps'){c.armyCorps=v;c.nextGermanInf='';if(c.nation==='Allemagne'&&v==='blinde'){c.germanPanzergrenadier=true;c.germanAffectation='panzergrenadier';}}else if(a==='germanAffectation'){c.germanAffectation=v;c.germanPanzergrenadier=v==='panzergrenadier';c.nextGermanInf='';}else if(a==='germanPanzergrenadier'){c.germanPanzergrenadier=v;c.nextGermanInf='';}else if(a==='newGermanInf')c.nextGermanInf=v;else if(a==='newUkInf')c.nextUkInf=v;else if(a==='modelConfiguration'){f.configuration=v;f.choice='';}else if(a==='airCategory'){f.airCategory=v;f.choice=''}else if(a==='batterySize')f.batterySize=v;else if(a==='offtableUnitPrice')f.offtableUnitPrice=Math.max(0,Number(v)||0);else if(a==='offtablePiece'){f.offtablePiece=v;if(v){const x=item(v);if(x&&/^Artillerie hors table/.test(f.name||''))f.name='Artillerie hors table — '+x.name}}else if(a==='obsTransport')f.obsTransportId=v;else if(a==='obsTransportSidecar')f.obsSidecar=v;else if(a==='formationName')f.name=v;else if(a==='sectionName'){const sec=findSection(f,el.dataset.sec);if(sec)sec.name=v;}else if(a==='formationExp')f.exp=v;else if(a==='formationMorale')f.morale=normalizeMorale(v);else if(a==='formationOsc')f.osc=v;else if(a==='formationFan')f.fan=v;
 else if(a==='unitType')u.type=v;else if(a==='unitCommand')u.command=v;else if(a==='unitExp')u.exp=v||null;else if(a==='unitMorale')u.morale=v?normalizeMorale(v):null;else if(a==='unitTransport')u.transportId=v;else if(a==='unitOption')u.options=v?[...new Set([...u.options,choice])]:u.options.filter(x=>x!==choice);
 else if(a==='deArmoredEngineer')f.deArmoredEngineer=v;else if(a==='deEscortChoice')f.deEscortChoice=v;else if(a==='deDrone')m.deDrone=v;else if(a==='transportClass')f.transportClass=v;else if(a==='catalogChoice')f.choice=v;else if(a==='modelExp')m.exp=v||null;else if(a==='modelMorale')m.morale=v?normalizeMorale(v):null;else if(a==='tractor'){let g=item(m.catalogId);m.tractorId=!v||tractorCompatible(g,item(v),corps(f.corpId))?v:'';}else if(a==='chenilles')m.chenilles=v;else if(a==='armorExtra'){m.armorExtra=v;m.armorHull=!!v;m.armorTurret=false;}
 else if(a==='armorZone'){
  const x=item(m.catalogId),k=choice,zone=el.dataset.zone;
  if(ARMOR_ZONES[k]&&allowedVehicleOption(x,k)){
   let zones=armorZones(m);if(v&&m.armorExtra!==k){m.armorExtra=k;zones=[];}
   zones=v?[...new Set([...zones,zone])]:zones.filter(z=>z!==zone);
   m.armorZones=zones;delete m.armorHull;delete m.armorTurret;if(!zones.length)m.armorExtra='';
  }
 }
 else if(a==='armorHull'||a==='armorTurret'){
  const x=item(m.catalogId),k=choice||m.armorExtra;
  if(allowedVehicleOption(x,k)&&(odbOptionalEquipment(x,k)||isExtraAllowed(x,k)||m.armorExtra===k)){
   if(v&&m.armorExtra!==k){m.armorExtra=k;m.armorHull=false;m.armorTurret=false;}
   if(a==='armorHull')m.armorHull=v;else m.armorTurret=v;
   if(!m.armorHull&&!m.armorTurret)m.armorExtra='';
  }
 }
 else if(a==='modelOption'){if(!['Schürzen','Blindage improvisé'].includes(choice)&&allowedVehicleOption(item(m.catalogId),choice)&&!equipmentIncluded(item(m.catalogId),choice))m.options=v?[...new Set([...(m.options||[]).filter(k=>!(logisticsRole(k)&&logisticsRole(choice))),choice])]:(m.options||[]).filter(x=>x!==choice);}
 else if(a==='obs'){if(!['recon','reconMotor'].includes(f.kind))f.obs=v;}else if(a==='command'){if(!['recon','reconMotor'].includes(f.kind))f.command=v;}else if(a==='support')f.support=v?[...new Set([...f.support,choice])]:f.support.filter(x=>x!==choice);else if(a==='fortChoice')f.fortChoice=v;else if(a==='indFortChoice')state.fortChoice=v;
 else if(a==='deG2SupportCount'){let k=choice,n=Math.max(0,Number(v)||0),row=deG2SupportRows(f).find(r=>r[0]===k);if(row){let cap=row[3];if(g2MgPair(f)&&['MMG','HMG'].includes(k))cap=Math.min(cap,2-deG2SupportCount(f,k==='MMG'?'HMG':'MMG'));f.deG2Supports={...(f.deG2Supports||{}),[k]:Math.min(cap,n)};}}else if(a==='deVariant'){f.deVariant=v;deApply(f)}
 else if(a==='ukCompanySize'){f.size=v;const n=v==='reduite'?2:3;while(f.sections.length<n)f.sections.push(mkSection(f.infType,f.engineer));f.sections=f.sections.slice(0,n);ukApply(f)}
 else if(['ukVariant','ukSize','ukPioneerMode','ukHost','ukCzechMode'].includes(a)){f[a]=v;if(a==='ukPioneerMode'&&v==='company'&&f.sections.length<3){while(f.sections.length<3)f.sections.push(mkSection(f.infType,true))}ukApply(f)}
 else if(a==='ukPioneer'){f.ukPioneer=v;ukApply(f)}
 else if(a==='ukGuard'){f.ukGuard=v;ukApplyProfile(f)}else if(a==='dePioneer'){f.dePioneer=v;deApply(f)}else if(a==='deLine'){f.deLine=v;deApply(f)}else if(a==='deAirborne')f.deAirborne=v;else if(a==='deShock')f.deShock=v;else if(a==='dePioneerMode'){f.dePioneerMode=v;deApply(f)}else if(a==='deHost')f.deHost=v;else if(a==='deScoutType'){f.deScoutType=v;deApply(f)}else if(a==='deHorseCount'){f.deHorseCount=Number(v);deApply(f)}else if(a==='companySize'){f.size=v;let count={reduite:2,standard:3,augmentee:4}[v]||3;if(deSpec(f))count=Math.min(3,count);while(f.sections.length<count)f.sections.push(mkSection(f.infType,f.engineer));f.sections=f.sections.slice(0,count)}
 else if(a==='infType'){f.infType=v;if(f.kind==='reserve'){f.reserveUnits.forEach(u=>u.type=v)}else if(['scout','horseScout'].includes(f.kind)){f.sections[0].type=v;f.sections[0].units.forEach(u=>u.type=v)}else{f.sections.forEach(sec=>{sec.type=v;sec.units.forEach(u=>u.type=v)})}}
 else if(a==='companyEngineer'){if(corps(f.corpId)?.nation==='Allemagne'&&f.kind!=='genie')return;f.engineer=v;if(v)f.sections.forEach(sec=>sec.genie=true);else f.sections.forEach(sec=>sec.genie=false)}
 else if(a==='sectionType'){let sec=findSection(f,el.dataset.sec);sec.type=v;sec.units.forEach(u=>u.type=v)}
 else if(a==='sectionEngineer'){let sec=findSection(f,el.dataset.sec);if(v&&f.sections.some(x=>x!==sec&&x.genie)&&!f.engineer)return;sec.genie=v}
 else if(a==='reinforceEngineer'){f.reinforceEngineer=v;if(v&&!f.engineerSection)f.engineerSection=mkSection('Ligne',true)}
 else if(a==='scoutSource'){f.scoutSource=v}
 else if(a==='sniperHQ')f.sniperHQ=v;else if(a==='sniperCount')f.sniperCount=Number(v);
 else if(['g3UnitType','g3UnitExp','g3UnitMorale','g3UnitOption'].includes(a)){let uu=findInfUnit(f,el.dataset.u);if(uu){if(a==='g3UnitType'){if(['scout','horseScout'].includes(f.kind)&&uu!==f.hq){f.infType=v;f.scoutSource='';for(const section of f.sections){section.type=v;for(const member of section.units)member.type=v}}else uu.type=v;}else if(a==='g3UnitExp')uu.exp=v||null;else if(a==='g3UnitMorale')uu.morale=v?normalizeMorale(v):null;else if(!v||!/panzerfaust/i.test(choice)||panzerfaustCanAdd(f,uu)||((uu.options||[]).includes(choice)))uu.options=v?[...new Set([...(uu.options||[]),choice])]:(uu.options||[]).filter(k=>k!==choice)}}
 else if(a==='infOptionSelect'){let uu=findInfUnit(f,el.dataset.u);if(uu&&v&&!(uu.options||[]).includes(v)&&(!/panzerfaust/i.test(v)||panzerfaustCanAdd(f,uu)))uu.options=[...(uu.options||[]),v]}
 else if(a==='sectionSupport'){let sec=findSection(f,el.dataset.sec);sec.support=v?[...new Set([...(sec.support||[]),choice])]:(sec.support||[]).filter(k=>k!==choice)}
 else if(a==='hqTransportCount')f.hq.transportCount=Math.max(1,Number(v)||1);else if(a==='sectionTransportCount')findSection(f,el.dataset.sec).transportCount=Math.max(1,Number(v)||1);else if(a==='hqTransport')f.hq.transportId=v;else if(a==='hqTransportSidecar')f.hq.sidecar=v;
 else if(a==='sectionTransport')findSection(f,el.dataset.sec).transportId=v;else if(a==='sectionTransportSidecar')findSection(f,el.dataset.sec).sidecar=v;
 else if(a==='escortType')m.escort=v;else if(a==='escortExp')m.escortExp=v;else if(a==='escortMorale')m.escortMorale=normalizeMorale(v);else if(a==='escortOption')m.escortOptions=v?[...new Set([...(m.escortOptions||[]),choice])]:(m.escortOptions||[]).filter(k=>k!==choice);
 else if(a==='sidecar')m.sidecar=v;else if(a==='engineerPanzerfaust')m.engineerPanzerfaust=Math.max(0,Math.min(3,Number(v)));else if(a==='engineerCharges')m.engineerCharges=Math.max(0,Math.min(2,Number(v)));
 else if(a==='search'){search=v;}else if(a.startsWith('draft')){let key={draftKind:'kind',draftNation:'nation',draftName:'name',draftBase:'base',draftExp:'exp',draftMorale:'morale',draftOsc:'osc',draftFan:'fan',draftSource:'sourceId'}[a];if(a==='draftOption')draft.options=allowedDraftOption(choice)&&v?[...new Set([...draft.options,choice])]:draft.options.filter(x=>x!==choice);else if(a==='draftSource'){draft.sourceId=v;let x=item(v);if(x){draft.name=x.name+' — variante';draft.base=x.costs[state.period]??x.baseCost??0;draft.kind=x.kind==='gun'?'gun':x.kind==='air'?'air':x.kind==='transport'?'transport':'armor';draft.options=[]}}else if(key)draft[key]=v;}
 scheduleRender();}
function click(e){candidateCache.clear();allCache=null;let el=e.target.closest('button[data-action]');if(!el)return;let a=el.dataset.action,f=formation(el.dataset.f),c=corps(el.dataset.c);if(a==='tab'){view=el.dataset.value;search='';render();return}
 if(a==='addCorps')state.corps.push({id:id(),nation:'URSS',group:'patriotic',doctrine:0,formations:[]});else if(a==='removeCorps')state.corps=state.corps.filter(x=>x.id!==c.id);
 else if(a==='addFormation'){if(!c.nextGroup)c.nextGroup='Infanterie et cavalerie';let de=c.nation==='Allemagne'&&['Infanterie et cavalerie','Reconnaissance'].includes(c.nextGroup);let recGroup=c.nextGroup==='Reconnaissance';let spec=de&&(!recGroup||['scout','horseScout'].includes(c.nextKind))?(recGroup?DE_INF_FORMATIONS.find(x=>x.kind===c.nextKind):deInfSelected(c)||deInfAllowed().find(x=>!['scout','horseScout'].includes(x.kind)&&germanInfantryAllowed(c,x))):null;if(de&&!spec&&!recGroup){alert('Aucune formation allemande disponible pour cette année selon l’OdB Word.');return}let ukNew=c.nation==='Commonwealth'&&c.nextGroup==='Infanterie et cavalerie'?ukInfSelected(c):null;if(c.nation==='Commonwealth'&&c.nextGroup==='Infanterie et cavalerie'&&!ukNew){alert('Aucune formation Commonwealth disponible pour ce groupe et cette année.');return}let kind=spec?.kind||ukNew?.kind||c.nextKind||'inf';if(c.nation==='Allemagne'&&(!deHorseAllowed(c)&&['cav','horseScout'].includes(kind)||['cav','reserve'].includes(kind))){alert('Formation non autorisée dans l’OdB allemand.');return}if(spec?.kind==='horseScout'&&!deHorseAllowed(c)){alert('Éclaireurs à cheval interdits pour ce corps.');return}let nf=mkFormation(kind,c.id);initializeFormation(nf);if(c.nation==='URSS'){let g=c.group==='standard'?'patriotic':c.group;if(g==='patriotic'||g==='reserve')nf.exp='Novice';if(g==='reserve')nf.morale='Hésitant';if(g==='guard'){nf.exp='Vétéran';nf.morale='Vaillant';}}if(c.nextKind==='reconMotor')nf.name='Section de reconnaissance motorisée';else if(c.nextKind==='recon')nf.name='Formation de reconnaissance blindée';if(spec){nf.name=spec.name;nf.germanOdbFormation=spec.name;nf.dePioneerMode='company';nf.deHorseCount=2;deInitTypes(nf);deApply(nf);}deApplyProfile(nf);if(ukNew){nf.name=ukNew.name;nf.ukOdbFormation=ukNew.name;nf.ukPioneerMode='company';ukApply(nf);}if(c.nation==='Commonwealth')ukApplyProfile(nf);if(c.nextPrimary){let x=primaryCandidates(c,kind).find(x=>x.id===c.nextPrimary);if(x&&configurationOf(x)===(c.nextConfiguration||configurationOf(x))){if(nf.kind==='air')nf.airCategory=airCategory(x);let requested=Math.max(1,Math.min(20,Math.floor(Number(c.nextPrimaryCount)||1)));let cap=limits(nf)?.[1];let count=cap==null?requested:Math.min(requested,Math.max(0,cap));if(count<requested)alert('Quantité ramenée à '+count+' : effectif maximal autorisé pour cette formation.');for(let i=0;i<count;i++)nf.models.push({id:id(),catalogId:x.id,exp:null,morale:null,options:[],chenilles:false,tractorId:'',escort:'',escortExp:null,escortMorale:null,escortOptions:[],sidecar:''});nf.configuration=configurationOf(x);nf.choice=x.id;}}c.formations.push(nf);editId=nf.id}else if(a==='removeFormation'){let owner=corps(f.corpId);owner.formations=owner.formations.filter(x=>x.id!==f.id)}
 else if(a==='addVolksturm'){if(state.year<1945||corps(f.corpId)?.nation!=='Allemagne'||!['inf','genie'].includes(f.kind))return;let owner=corps(f.corpId),nf=mkFormation('inf',owner.id);initializeFormation(nf);nf.name='Section de Volkstürm — renfort de '+f.name;nf.germanOdbFormation='Détachement de Volkstürm';nf.deHost=f.id;nf.sections=nf.sections.slice(0,1);deApplyProfile(nf);owner.formations.push(nf);editId=nf.id}else if(a==='duplicateFormation'){let owner=corps(f.corpId),nf=cloneIds(f);nf.name=f.name+' (copie)';owner.formations.splice(owner.formations.indexOf(f)+1,0,nf);editId=nf.id}
 else if(a==='duplicateModel'){let m=f.models.find(x=>x.id===el.dataset.m);if(m&&(m.deHeavyEscort?f.models.filter(z=>z.deHeavyEscort).length<3:(m.isFormationSupport||canDuplicateModel(f)))&&canAddInfantrySupport(f,item(m.catalogId))){let cp=cloneIds(m);f.models.splice(f.models.indexOf(m)+1,0,cp)}else if(m)alert('Effectif maximum de formation atteint.')}
 else if(a==='duplicateSection'){let sec=findSection(f,el.dataset.sec);if(sec){let max=['scout','horseScout'].includes(f.kind)?1:4;if(f.sections.length>=max)alert('Nombre maximum de sections atteint.');else if(sec.genie&&!f.engineer&&f.sections.some(x=>x.genie))alert('Une seule section Génie est autorisée.');else{let cp=cloneIds(sec);cp.name=(sec.name||'Section')+' (copie)';f.sections.splice(f.sections.indexOf(sec)+1,0,cp);if(!['scout','horseScout'].includes(f.kind))f.size=({2:'reduite',3:'standard',4:'augmentee'}[f.sections.length]||f.size)}}}
 else if(a==='deleteSection'){const sec=findSection(f,el.dataset.sec);if(sec&&f.sections.includes(sec)&&!['scout','horseScout'].includes(f.kind)){if(f.sections.length<=1)alert('Une formation doit conserver au moins une section.');else{f.sections=f.sections.filter(x=>x.id!==sec.id);f.size=({2:'reduite',3:'standard',4:'augmentee'}[f.sections.length]||f.size);}}}
 else if(a==='duplicateInfUnit'){let sec=findSection(f,el.dataset.sec),list=sec?.units||f.reserveUnits||[];let uu=list.find(x=>x.id===el.dataset.u)||f.hq;if(uu&&list.length<(sec?4:8)){let cp=cloneIds(uu);list.splice(Math.max(0,list.indexOf(uu))+1,0,cp)}}
 else if(a==='removeInfOption'){let uu=findInfUnit(f,el.dataset.u);if(uu)uu.options=(uu.options||[]).filter(k=>k!==el.dataset.value)}
 else if(a==='sectionAddUnit'){let sec=findSection(f,el.dataset.sec);if(sec.units.length<4)sec.units.push({...mkUnit(),type:sec.type})}
 else if(a==='sectionRemoveUnit'){let sec=findSection(f,el.dataset.sec);if(sec.units.length>(f.kind==='horseScout'?2:3))sec.units.pop()}
 else if(a==='reserveAdd'){if(f.reserveUnits.length<8)f.reserveUnits.push({...mkUnit(),type:f.infType})}
 else if(a==='reserveRemove'){if(f.reserveUnits.length>4)f.reserveUnits=f.reserveUnits.filter(u=>u.id!==el.dataset.u)}
 else if(a==='addUnit')f.units.push(mkUnit());else if(a==='removeUnit')f.units=f.units.filter(x=>x.id!==el.dataset.u);
 else if(a==='deAddHeavyEscort'){let x=item(f.deEscortChoice||deHeavyEscortCandidates(f)[0]?.id);if(x&&f.models.filter(m=>m.deHeavyEscort).length<3&&deHeavyEscortCandidates(f).some(t=>t.id===x.id))f.models.push({id:id(),catalogId:x.id,deHeavyEscort:true,options:[],escort:'',sidecar:''});}
 else if(a==='addModel'){let choices=configuredChoices(f,candidates(f)).items.filter(x=>!search||x.name.toLowerCase().includes(search.toLowerCase()));let x=item(choices.some(y=>y.id===f.choice)?f.choice:choices[0]?.id);const mode=recruitMode(f,x);if(x&&mode&&choices.some(y=>y.id===x.id)&&canAddInfantrySupport(f,x)){const support=mode==='support';const req=support?supportRequirement(x,f.kind):[];const pick=req.find(k=>allowedVehicleOption(x,k))||req[0];const opts=req.length?[odbExtra(x,pick)?.value||pick]:[];f.models.push({id:id(),catalogId:x.id,isFormationSupport:support,ukTd:support&&ukTdSupportOk(f,x),exp:null,morale:null,options:opts,chenilles:false,tractorId:'',escort:'',escortExp:null,escortMorale:null,escortOptions:[],sidecar:''})}else if(x)alert('Effectif maximum de la formation atteint, ou mélange de modèles non autorisé par l’OdB.')}
 else if(a==='removeModel')f.models=f.models.filter(x=>x.id!==el.dataset.m);else if(a==='addFortFormation')f.forts.push(f.fortChoice||Object.keys(B.fortifications)[0]);else if(a==='addIndFort')state.independentForts.push(state.fortChoice||Object.keys(B.fortifications)[0]);else if(a==='removeIndFort')state.independentForts.splice(Number(el.dataset.index),1);
 else if(a==='draftReset')draft={kind:'inf',name:'Nouvelle unité',nation:'Allemagne',base:15,exp:'Vétéran',morale:'Vaillant',osc:false,fan:false,options:[],sourceId:''};
 else if(a==='draftSave'){let p=workshopPrice();if(p==null)return alert('Prix invalide');let orig=item(draft.sourceId);let x={...(orig||{}),id:'custom-'+id(),name:draft.name||'Nouvelle unité',nation:draft.nation,kind:orig?.kind||(draft.kind==='gun'?'gun':draft.kind==='air'?'air':draft.kind==='transport'?'transport':draft.kind==='armor'?'armor':'support'),type:orig?.type||draft.kind,subtype:orig?.subtype||draft.kind,armor:orig?.armor||'',weapon:orig?.weapon||'',rarity:orig?.rarity||0,roleKey:orig?.roleKey||'art',armorRole:orig?.armorRole||'other',mounting:orig?.mounting||'tracté',costs:{Early:p,Mid:p,Late:p},custom:true,source:'Bibliothèque personnelle',sourceRow:0};state.custom.push(x);alert('Fiche ajoutée à la bibliothèque personnelle. Son prix est fixe pour les trois périodes jusqu’à modification.')}
 else if(a==='deleteCustom')state.custom=state.custom.filter(x=>x.id!==el.dataset.id);
 else if(a==='save'){localStorage.setItem('iron-tide-v03',JSON.stringify(state));alert('Liste sauvegardée dans ce navigateur.')}
 else if(a==='export')download('Iron_Tide_'+String(state.name||'liste').replace(/[^\p{L}\p{N}_-]+/gu,'_')+'.json',JSON.stringify({version:APP_VERSION,data:DATA_VERSION,state:{...state,schemaVersion:APP_VERSION}},null,2),'application/json');else if(a==='print')window.print();else if(a==='reset'){if(confirm('Effacer la liste en cours ?')){localStorage.removeItem('iron-tide-v03');location.reload()}return}
 render();}
// Migration de toutes les valeurs historiques, y compris dans les sauvegardes et les imports.
function migrateExperience(value){
 if(!value||typeof value!=='object')return value;
 if(Array.isArray(value)){for(const child of value)migrateExperience(child);return value;}
 for(const [key,child] of Object.entries(value)){
  if(['exp','escortExp'].includes(key))value[key]=normalizeExp(child);
  else if(['morale','escortMorale'].includes(key))value[key]=normalizeMorale(child);
  else if(child&&typeof child==='object')migrateExperience(child);
 }
 return value;
}
document.addEventListener('change',e=>{if(e.target.id==='import'){let file=e.target.files?.[0];if(!file)return;file.text().then(t=>{try{let o=JSON.parse(t),s=o.state||o;if(!Array.isArray(s.corps))throw Error('Format incompatible : corps manquants');state=migrateExperience({...state,...s});state.corps.forEach(normalizeGermanCorps);syncPeriodFromYear();const report=migrationReport(state);render();alert('Import terminé : '+report.count+' formation(s). Version source : '+report.version+'. Références à vérifier : '+(report.unknown.join(', ')||'aucune')+'. Consulte le panneau Conformité.')}catch(err){alert('Import impossible : '+err.message)}});return}update(e)});
document.addEventListener('click',click);
try{let saved=localStorage.getItem('iron-tide-v03');if(saved){let s=JSON.parse(saved);if(Array.isArray(s.corps))state=migrateExperience({...state,...s})}}catch(e){console.warn('Sauvegarde illisible',e)}
syncPeriodFromYear();
state.corps.forEach(normalizeGermanCorps);
render();
