// Tests de non-régression — exécuter : node tests/run_tests.js
// Charge data.js + app.js (sans le DOM) dans un contexte isolé.
const fs=require('fs'),vm=require('vm'),path=require('path');
const dir=path.join(__dirname,'..');
const source=fs.readFileSync(path.join(dir,'app.js'),'utf8').split("document.addEventListener('change'")[0];
const env={document:{getElementById:()=>null},console,Math,Set,Map,JSON,alert:()=>{},confirm:()=>true};
env.window=env;vm.createContext(env);
vm.runInContext(fs.readFileSync(path.join(dir,'data.js'),'utf8'),env);
vm.runInContext(source,env);
let failed=0;
function test(name,expr){let ok=false;try{ok=!!vm.runInContext(expr,env)}catch(e){console.log('   ',e.message)}console.log((ok?'OK   ':'FAIL ')+name);if(!ok)failed++}
const setup=(nation,group,year,front,corpsType,pz=true)=>`(()=>{state.year=${year};syncPeriodFromYear();state.front='${front}';let c=state.corps[0];c.nation='${nation}';c.group='${group}';c.armyCorps='${corpsType||'infanterie'}';c.germanPanzergrenadier=${pz};c.formations=[];refreshIndexes();return c})()`;

test('V3.63 : 2 types de corps allemands',"DE_CORPS_TYPES.length===2 && !DE_CORPS_TYPES.some(x=>/detache|pzgrenadier/.test(x[0]))");
test('Période déduite de l’année',"periodForYear(1941)==='Early'&&periodForYear(1943)==='Mid'&&periodForYear(1944)==='Late'");
test('4 nations dans le catalogue',"['Allemagne','URSS','Commonwealth','Pologne'].every(n=>DB.some(x=>x.nation===n))");
test('Schürzen bloquées avant 1943',"(()=>{state.year=1942;return !allowedVehicleOption(DB.find(x=>x.nation==='Allemagne'&&x.kind==='armor'&&x.armorRole==='medium'),'Schürzen')})()");
test('Schürzen possibles en 1943',"(()=>{state.year=1943;return allowedVehicleOption(DB.find(x=>x.nation==='Allemagne'&&x.kind==='armor'&&x.armorRole==='medium'),'Schürzen')})()");
test('Blindage additionnel facturé par zone (V3.60)',"(()=>{state.year=1944;let x=DB.find(x=>x.nation==='Allemagne'&&/Panzer IV Ausf. F1/.test(x.name));return armorExtraPrice({armorExtra:'Blindage improvisé',armorZones:['caisse-frontale','caisse-laterale','tourelle']},x)===15})()");
test('Ancienne sauvegarde armorHull/armorTurret lisible',"(()=>{let x=DB.find(x=>x.nation==='Allemagne'&&/Panzer IV Ausf. F1/.test(x.name));return armorExtraPrice({armorExtra:'Schürzen',armorHull:true,armorTurret:true},x)===10})()");
test('Choix d’infanterie allemande filtré',"(()=>{let c={nation:'Allemagne',germanPanzergrenadier:true};return germanInfantryAllowed(c,{kind:'inf',name:'Compagnie de Panzergrenadiers'})&&!germanInfantryAllowed(c,{kind:'inf',name:'Compagnie de Grenadiers'})})()");
test('Panzer II proposé comme unité principale de chars légers (1940)',`(()=>{let c=${setup('Allemagne','standard',1940,'OUEST')};return primaryCandidates(c,'light').some(x=>/Panzer II Ausf. A/.test(x.name))})()`);
// Correctif demandé : chars légers soviétiques
test('URSS 1942 : T-60 / T-70 dans les chars légers (corps d’infanterie)',`(()=>{let c=${setup('URSS','patriotic',1942,'EST','infanterie')};let n=primaryCandidates(c,'light').map(x=>x.name);return n.includes('T-70')&&n.includes('T-60 1942')})()`);
test('URSS 1941 : BT-7 uniquement en corps blindé',`(()=>{let c=${setup('URSS','patriotic',1941,'EST','infanterie')};let inf=primaryCandidates(c,'light').some(x=>/^BT-7 mod/.test(x.name));c.armyCorps='blinde';refreshIndexes();let arm=primaryCandidates(c,'light').some(x=>/^BT-7 mod/.test(x.name));return !inf&&arm})()`);
test('URSS : les chars légers ne sont plus classés « appui feu »',"DB.filter(x=>x.nation==='URSS'&&x.source==='Char léger').every(x=>x.formations[0]==='light'&&!x.formations.includes('art'))");
test('URSS : T-37A aussi en reconnaissance blindée',`(()=>{let c=${setup('URSS','patriotic',1941,'EST','infanterie')};return primaryCandidates(c,'recon').some(x=>x.name==='T-37A')})()`);
test('URSS : SU-76 multi-rôle (appui feu + canon d’assaut)',"(()=>{let x=DB.find(x=>x.nation==='URSS'&&x.name==='SU-76');return x&&x.formations.includes('art')&&x.formations.includes('assault')})()");
test('URSS : Armée patriotique, pas de T-70 pour le NKVD hors détachement',`(()=>{let c=${setup('URSS','nkvd',1943,'EST','infanterie')};return !primaryCandidates(c,'light').some(x=>x.name==='T-70')})()`);
test('Commonwealth 1944 OUEST : Cromwell en division blindée',`(()=>{let c=${setup('Commonwealth','britanniques',1944,'OUEST','blinde')};return primaryCandidates(c,'medium').some(x=>x.name==='Cromwell')})()`);
test('Commonwealth : groupes Canadiens filtrés',`(()=>{let c=${setup('Commonwealth','canadiens',1944,'OUEST','blinde')};let n=primaryCandidates(c,'medium').map(x=>x.name);return n.includes('Grizzly I *')&&!n.includes('Cromwell')})()`);
test('Commonwealth : front Asie',`(()=>{let c=${setup('Commonwealth','asie',1944,'ASIE','blinde')};return primaryCandidates(c,'light').some(x=>/Stuart/.test(x.name))})()`);
test('Pologne 1939 : 7TP en brigade blindée',`(()=>{let c=${setup('Pologne','wp1939',1939,'EST','blinde')};return primaryCandidates(c,'light').some(x=>/7TP/.test(x.name))})()`);
test('Support de formation chars moyens disponible',`(()=>{let c=${setup('Allemagne','standard',1944,'EST')};let f=mkFormation('medium',c.id);return candidates(f).some(x=>canSupport(f,x)&&recruitMode(f,x)==='support')})()`);
test('Reconnaissance motorisée : aucun support',"(()=>{let f=mkFormation('reconMotor',state.corps[0].id);return !DB.some(x=>isSupportModel(f,x))})()");
test('Support conditionnel : camion = support de chars lourds avec option',"(()=>{let x=DB.find(x=>x.nation==='Allemagne'&&x.name==='Opel Blitz');return hasFormationSupport(x,'heavy')&&supportRequirement(x,'heavy').length===2&&!hasFormationSupport(x,'medium')})()");
test('Support génie réservé au génie',"(()=>{let x=DB.find(x=>(x.supportRules||[]).some(r=>r.kind==='genie'));return x&&hasFormationSupport(x,'genie')&&!hasFormationSupport(x,'inf')})()");
test('Un support ne compte pas dans l’effectif principal',"(()=>{let f=mkFormation('medium',state.corps[0].id);f.models=[{catalogId:'fake',isFormationSupport:true},{catalogId:'fake2'}];return deMainModels(f).length===1})()");
test('Mélange de châssis interdit',"(()=>{let c=state.corps[0];c.nation='Allemagne';c.group='standard';state.year=1942;syncPeriodFromYear();let f=mkFormation('medium',c.id);let p=DB.find(x=>x.nation==='Allemagne'&&/Panzer III Ausf/.test(x.name));let q=DB.find(x=>x.nation==='Allemagne'&&/Panzer IV Ausf/.test(x.name));f.models=[{catalogId:p.id}];return !deMixAllowed(f,q)})()");
test('Tracteurs : canon lourd refusé au tracteur léger',"(()=>{let c=state.corps[0];c.nation='Allemagne';c.group='standard';state.year=1943;state.front='EST';syncPeriodFromYear();let g=DB.find(x=>x.name==='15 cm sFH 18');let ts=tractorChoices(g,c);return ts.length>0&&ts.every(t=>t.tractorClass==='lourd')})()");
test('Tracteurs soviétiques compatibles (classe estimée)',"(()=>{let c=state.corps[0];c.nation='URSS';c.group='patriotic';c.armyCorps='infanterie';state.year=1943;state.front='EST';syncPeriodFromYear();let g=DB.find(x=>x.nation==='URSS'&&x.name==='ZiS-3 76mm');return tractorChoices(g,c).length>0})()");
test('Budget V3.60 : Reco 5 pts, Plateforme de réparation 12 pts',"B.vehicleOptions.Reco===5&&optionCost({kind:'transport'},'Plateforme de réparation')===12");
test('Panzerschreck AC 8 : 5 + 30 = 35 pts',"supportPrice('Panzerschreck')===35&&supportPrice('MMG')===15");
test('PIAT AC 7 = 30 pts ; Bazooka AC 6 en 1943 puis AC 7',"(()=>{state.year=1943;const a=supportPrice('Bazooka');state.year=1944;return supportPrice('PIAT')===30&&a===25&&supportPrice('Bazooka')===30})()");
test('Transport de munitions : 5 pts',"optionCost({kind:'transport'},'Transport de munitions')===5");
test('Allemagne Grenadier : Sd.Kfz. 250 et Panzer II réservés aux Panzergrenadiers',`(()=>{let c=${setup('Allemagne','standard',1942,'EST','infanterie',false)};let t=all().filter(x=>available(x,c)).map(x=>x.name);return !t.includes('Sd.Kfz. 250')&&!primaryCandidates(c,'light').some(x=>/^Panzer II/.test(x.name))})()`);
test('Allemagne Panzergrenadier : Sd.Kfz. 250 disponibles',`(()=>{let c=${setup('Allemagne','standard',1942,'EST','infanterie',true)};return all().some(x=>available(x,c)&&/^Sd\.Kfz\. 250/.test(x.name))})()`);
test('Allemagne Grenadier : canons antichar « Grenadier, Pzgrenadier » disponibles',`(()=>{let c=${setup('Allemagne','standard',1942,'EST','infanterie',false)};return primaryCandidates(c,'at').some(x=>/Pak 40/.test(x.name))})()`);
test('Aviation allemande : 91 appareils budgétés',"DB.filter(x=>x.nation==='Allemagne'&&x.kind==='air').length===91");
test('Aviation allemande : Bf 109 E-1 = 10 + 6D6 (18) + AC2 (10) + Duelliste (5) = 43, Early ×1,2 = 52',"(()=>{let x=DB.find(x=>x.name==='Bf 109 E-1');return x.baseCost===43&&x.costs.Early===52&&x.costs.Mid===43})()");
test('Aviation allemande : Me 262 en Late, Ju 87 G en catégorie Attaque',`(()=>{let c=${setup('Allemagne','luftwaffe',1945,'OUEST','infanterie',true)};let a=primaryCandidates(c,'air');return a.some(x=>/Me 262/.test(x.name))&&airCategory(DB.find(x=>x.name==='Ju 87 G'))==='Attaque'})()`);
test('Identifiants historiques conservés',"!!item('de-blindés-4')&&!!item('v351-de-char-l-ger-2')");
console.log(failed?failed+' échec(s)':'Tous les tests passent');
process.exit(failed?1:0);
