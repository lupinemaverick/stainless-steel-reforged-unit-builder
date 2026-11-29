/* System-specific editors keep drafts isolated from the original 0.1 builder. */
const builderSystems = {'cr02':'Combat Reforged 0.2', 'cr01':'Combat Reforged 0.1', 'ss64':'Stainless Steel 6.4'};
const legacyBuilder = document.getElementById('tab-builder');
const legacyTabs = document.querySelector('.tabs');
const legacyEditor = document.getElementById('tab-editor');
const systemSelector = document.createElement('label');
systemSelector.className = 'system-selector';
systemSelector.innerHTML = '<strong>Unit-building system</strong><select id="builder_system"></select>';
document.querySelector('header').after(systemSelector);
const systemSelect = document.getElementById('builder_system');

function setOptions(select, entries) {
  const previous = select.value;
  select.replaceChildren(...entries.map(([value, text]) => new Option(text, value)));
  if (entries.some(([value]) => value === previous)) select.value = previous;
}
setOptions(systemSelect,Object.entries(builderSystems));
systemSelect.value = 'cr01';

const systemPanels = {};
const createSystemPanel = (key, inputs, preview) => {
  const panel = document.createElement('div');
  panel.className = 'layout system-panel';
  panel.innerHTML = '<div class="form-pane">'+inputs+'</div><div class="preview-pane">'+preview+'</div>';
  legacyBuilder.before(panel);
  systemPanels[key] = panel;
  return panel;
};
const textField = (name,label,attrs='') => '<label>'+label+'<input name="'+name+'" '+attrs+'></label>';
const selectField = (name,label) => '<label>'+label+'<select name="'+name+'"></select></label>';
const sectionMarkup = (title, content) => '<section><h2>'+title+'</h2><div class="body grid">'+content+'</div></section>';
const previewMarkup = '<section><h2>Export Descr Unit</h2><div class="body"><p class="system-status" role="status"></p><pre class="system-output"></pre><button type="button" data-action="copy">Copy EDU</button> <button type="button" data-action="download">Download EDU</button></div></section>';
const identityFields = [
  ['type','Unit name'],['dictionary','Dictionary key'],['soldierModel','Soldier model'],['ownership','Ownership'],
  ['voice','Voice type'],['mountId','Mount ID in descr_mount'],['attributes','Unit attributes']
];
const baseCosts = [['recruit','Base recruitment cost'],['upkeep','Base upkeep'],['turns','Recruitment turns'],
  ['weaponCost','Weapon upgrade cost'],['armorCost','Armor upgrade cost'],['customCost','Custom battle cost']];
const slotLabel = slot => slot==='primary'?'Primary':'Secondary';
const weaponDetails = ['primary','secondary'].map(slot =>
  textField(slot+'Technique',slotLabel(slot)+' technique override')+
  textField(slot+'Damage',slotLabel(slot)+' damage type override')+
  textField(slot+'Sound',slotLabel(slot)+' sound override')+
  selectField(slot+'Effect',slotLabel(slot)+' equipment effect')).join('');
const projectileField = slot => textField(slot+'Projectile',(slot==='primary'?'Primary':'Secondary')+' projectile ID','placeholder="Existing descr_projectile ID"');
const cr02Panel = createSystemPanel('cr02',
  sectionMarkup('Unit identity',identityFields.map(([k,label])=>textField(k,label)).join(''))+
  sectionMarkup('Class and quality',selectField('category','Game category')+selectField('unitClass','Game class')+
    selectField('archetype','Unit archetype')+selectField('quality','Unit Quality')+selectField('grade','Equipment Grade')+
    selectField('drilling','Extent of Drilling')+selectField('origin','Geographic Origin'))+
  sectionMarkup('Weapons and protection',selectField('primary','Primary weapon')+selectField('secondary','Secondary weapon')+
    projectileField('primary')+projectileField('secondary')+selectField('armor','Starting armor')+selectField('shield','Shield or offhand')+
    selectField('mount','Mount profile')+selectField('mountRole','Mount category')+
    textField('formation','Formation override','placeholder="Close sides, close front, loose sides, loose front"')+
    '<p class="full hint">Use existing projectile IDs. The weapon attributes shown in the preview are reference data.</p>')+
  '<details><summary>EDU model and weapon settings</summary>'+
    sectionMarkup('EDU settings',weaponDetails+textField('mountHealth','Mount hit points','type="number" value="1" min="1"')+
      textField('mountEffects','Mount effects')+textField('armorSound','Armor sound override')+
      textField('armorLevels','Armor upgrade levels')+textField('armorModels','Armor upgrade models')+
      textField('formationRanks','Formation ranks','type="number" value="4" min="1"')+
      textField('formationTypes','Formation types','value="square"'))+'</details>'+
  sectionMarkup('Costs',baseCosts.map(([k,label])=>textField(k,label,'type="number" min="0" step="1" value="'+(k==='turns'?1:0)+'"')).join('')),
  '<section><h2>Calculated stats</h2><div class="body"><dl class="system-stats"></dl></div></section>'+previewMarkup);
const formNode = (panel,name) => panel.querySelector('[name="'+name+'"]');
const crField = name => formNode(cr02Panel,name);
const entries = values => values.map(value=>[value,value]);
const crSet = (name,values) => setOptions(crField(name),entries(values));
crSet('category',['infantry','cavalry']);
crSet('unitClass',CR02_CLASSES);
crSet('archetype',CR02_TABLES[111].map(row=>row[0]));
crSet('quality',CR02_QUALITIES);
crSet('grade',CR02_GRADES);
crSet('drilling',CR02_TABLES[35].map(row=>row[0]));
crSet('origin',CR02_TABLES[31].map(row=>row[0]));
crField('quality').value='Average Quality';
crField('grade').value='Common Grade';
crField('drilling').value='Standard Drilling';
crField('archetype').value='Career Soldiers';

function systemValues(panel) {
  return Object.fromEntries([...panel.querySelectorAll('input[name],select[name]')].map(node=>[node.name,node.value.trim()]));
}
function cr02UpdateOptions() {
  const {category,unitClass} = systemValues(cr02Panel);
  const opts = cr02Options(category,unitClass);
  const weapons = opts.weapons.map(w=>[w.id,w.name+' ('+w.kind+')']);
  setOptions(crField('primary'),weapons);
  setOptions(crField('secondary'),[['','None'],...weapons]);
  crSet('armor',CR02_TABLES[opts.armor].filter(row=>row[6] && /^(Fast|Med|Slow)/.test(row[6])).map(row=>row[0]));
  crSet('shield',['None',...CR02_TABLES[opts.shields].map(row=>row[0])]);
  const mounted = category==='cavalry';
  crSet('mount',(CR02_TABLES[opts.mounts]||[]).map(row=>row[0]));
  crSet('mountRole',['None',...(CR02_TABLES[opts.mountRoles]||[]).map(row=>row[0])]);
  for (const name of ['mount','mountId','mountRole']) crField(name).closest('label').hidden=!mounted;
  for (const slot of ['primary','secondary']) {
    const kind=opts.weapons.find(w=>w.id===crField(slot).value)?.kind;
    crField(slot+'Projectile').closest('label').hidden=kind!=='ranged';
    crField(slot+'Effect').closest('label').hidden=!kind||kind==='ranged';
    crSet(slot+'Effect',['None',...CR02_TABLES[opts.effects].map(r=>r[0]).filter(name=>/heavy weapon|rustic/i.test(name))]);
  }
}

function eduLine(key,value) {return key.padEnd(20)+' '+value;}
function nativeWeaponAttributes(descriptor) {
  const found = [];
  const lower = (descriptor || '').toLowerCase();
  for (const token of NATIVE_WEAPON_TAGS) {
    if (new RegExp('(?:^|[^a-z0-9_])'+token+'(?:$|[^a-z0-9_])').test(lower)) found.push(token);
  }
  const bonus = lower.match(/mount_effect\s*\+(2|4|6|8|10|12)\b/);
  if (bonus) found.push('spear_bonus_'+bonus[1]);
  if (lower.includes('area attack')) found.push('area');
  return [...new Set(found)].join(', ');
}
function cr02Edu(fields,stats) {
  const {primary,secondary} = stats;
  const errors = [...stats.errors];
  if (!fields.type || !fields.dictionary || !fields.soldierModel || !fields.ownership) errors.push('Enter the unit name, dictionary key, soldier model and ownership.');
  if (fields.category==='cavalry' && !fields.mountId) errors.push('Enter an existing mount ID from descr_mount.');
  if ([primary,secondary].some(w=>w?.kind==='ranged'&&!w.projectile)) errors.push('Enter an existing projectile ID for each ranged weapon.');
  const formation = fields.formation || stats.formation;
  if (!/^\s*\d+(?:\.\d+)?(?:\s*,\s*\d+(?:\.\d+)?){3}\s*$/.test(formation)) errors.push('Enter four formation spacing values.');
  if (errors.length) return {errors,text:''};
  const lines = [];
  const add = (key,value) => {if (value!==null && value!==undefined && value!=='') lines.push(eduLine(key,value));};
  add('type',fields.type); add('dictionary',fields.dictionary); add('category',fields.category);
  add('class',fields.unitClass==='Spearman'?'spearmen':fields.unitClass.toLowerCase());
  add('voice_type',fields.voice);
  add('soldier',[fields.soldierModel,stats.size,0,stats.mass].join(', '));
  add('mount',fields.category==='cavalry'?fields.mountId:null);
  add('mount_effect',fields.category==='cavalry'?fields.mountEffects:null);
  const attrs = tags(fields.attributes);
  if (fields.category==='infantry' && fields.unitClass==='Missile') attrs.push('start_not_skirmishing');
  if (fields.category==='infantry' && fields.unitClass==='Spearman') attrs.push('frighten_mounted');
  add('attributes',[...new Set(attrs)].join(', '));
  add('formation',[formation,fields.formationRanks || 4,fields.formationTypes || 'square'].join(', '));
  add('stat_health',stats.health+', '+(fields.category==='cavalry'?(fields.mountHealth || 1):0));
  for (const [slot,w] of [['pri',primary],['sec',secondary]]) {
    if (!w) continue;
    const desc = (w.descriptor || '').toLowerCase();
    const inputSlot=slot==='pri'?'primary':'secondary';
    const firearm=/arquebus|musket|gun|pistol|caliver/i.test(w.name);
    const ranged=w.kind==='ranged';
    const damage = desc.includes('piercing')||ranged||w.kind==='charge'?'piercing':
      desc.includes('slashing')||/sword|axe|falchion/i.test(w.name)?'slashing':'blunt';
    const weaponType = w.kind==='ranged'?(w.name==='Javelin'?'thrown':'missile'):'melee';
    const technique = ranged?(firearm?'gunpowder':'simple'):'melee_blade';
    const sound = ranged ? (/crossbow|arbalest/i.test(w.name)?'crossbow':/bow/i.test(w.name)?'bow':/javelin|pilum/i.test(w.name)?'spear':'none') :
      (/spear|lance|pike/i.test(w.name)?'spear':/sword|falchion/i.test(w.name)?'sword':/axe/i.test(w.name)?'axe':/mace|hammer|club/i.test(w.name)?'mace':'none');
    add('stat_'+slot,[w.attack,w.charge,w.projectile,w.range,w.ammo,weaponType,fields[inputSlot+'Technique'] || technique,fields[inputSlot+'Damage'] || damage,fields[inputSlot+'Sound'] || sound,w.delay,1].join(', '));
    add('stat_'+slot+'_attr',nativeWeaponAttributes(w.descriptor));
  }
  add('stat_pri_armour',[stats.arm,stats.defense,stats.shield,fields.armorSound || (stats.arm?'metal':'flesh')].join(', '));
  add('stat_heat',stats.heat); add('stat_ground',stats.terrain);
  add('stat_mental',[stats.morale,stats.discipline,stats.training].join(', '));
  add('stat_charge_dist',primary.distance || null);
  add('stat_cost',[fields.turns,stats.recruit,stats.upkeep,fields.weaponCost,fields.armorCost,fields.customCost].join(', '));
  add('ownership',fields.ownership);
  add('armour_ug_levels',fields.armorLevels);
  add('armour_ug_models',fields.armorModels);
  return {errors,text:lines.join('\n')+'\n'};
}
function renderSystemOutput(panel, text, status) {
  panel.querySelector('.system-output').textContent=text;
  panel.querySelector('.system-status').textContent=status;
  for (const button of panel.querySelectorAll('button[data-action]')) button.disabled=!text;
}
function renderCr02() {
  cr02UpdateOptions();
  const fields=systemValues(cr02Panel);
  const s=cr02Compute(fields);
  const preview=cr02Panel.querySelector('.system-stats');
  const weaponStats = w => w ? [w.attack,w.charge,w.delay].join(' / ')+(w.kind==='ranged'?' · '+w.range+' range · '+w.ammo+' ammo':'') : 'None';
  const stats = [['Melee quality',s.meleeQuality],['Primary attack / charge / delay',weaponStats(s.primary)],
    ['Secondary attack / charge / delay',weaponStats(s.secondary)],['Armor / defense skill / shield',[s.arm,s.defense,s.shield].join(' / ')],
    ['Unit size / mass',s.size+' / '+s.mass],['Heat / movement modifier',s.heat+' / '+s.speed],
    ['Morale / discipline / training',[s.morale,s.discipline,s.training].join(' / ')],['Terrain',s.terrain],
    ['Recruitment / upkeep',s.recruit+' / '+s.upkeep],['Primary animation',s.primary?.animation || 'Unspecified'],
    ['Primary weapon reference',s.primary?.descriptor || '—'],['Secondary animation',s.secondary?.animation || '—'],
    ['Secondary weapon reference',s.secondary?.descriptor || '—']];
  preview.replaceChildren(...stats.flatMap(([label,value])=>{
    const term=document.createElement('dt'), item=document.createElement('dd');
    term.textContent=label;item.textContent=value??'—';return [term,item];
  }));
  const out=cr02Edu(fields,s);
  renderSystemOutput(cr02Panel,out.text,out.errors.join(' ') || 'Combat Reforged 0.2 EDU draft');
}

const SS64_FIELDS = {
  type:'Unit name',dictionary:'Dictionary key',category:'Category',class:'Class',voice_type:'Voice type',
  soldier:'Soldier model, count, extras, mass',mount:'Mount',attributes:'Unit attributes',
  formation:'Formation',stat_health:'Health',stat_pri:'Primary weapon stats',stat_pri_attr:'Primary weapon attributes',
  stat_sec:'Secondary weapon stats',stat_sec_attr:'Secondary weapon attributes',stat_pri_armour:'Armor, defense skill, shield, sound',
  stat_sec_armour:'Secondary or mount armor',stat_heat:'Heat',stat_ground:'Terrain modifiers',stat_mental:'Morale, discipline, training',
  stat_charge_dist:'Charge distance',stat_cost:'Costs',armour_ug_levels:'Armor upgrade levels',
  armour_ug_models:'Armor upgrade models',ownership:'Ownership'
};
const ssPanel = createSystemPanel('ss64',
  sectionMarkup('Import an SS6.4 unit', '<label class="full">Load an EDU file<input type="file" id="ss64_file" accept=".txt,text/plain"></label>'+
    '<label class="full">Or paste an EDU block or file<textarea id="ss64_source" rows="5"></textarea></label>'+
    '<div class="full"><button type="button" id="ss64_load">Load pasted EDU</button> <button type="button" id="ss64_blank">Start blank</button></div>'+
    '<label class="full">Unit from file<select id="ss64_unit"></select></label><p class="full hint" id="ss64_import_status" role="status"></p>')+
  sectionMarkup('Stainless Steel 6.4 EDU values',Object.entries(SS64_FIELDS).map(([k,label])=>textField(k,label)).join('')+
    '<p class="full hint">Edit the original values directly or start with a blank unit. Imported EDU fields outside this form are carried through to the export.</p>'),
  previewMarkup);
let ssBlocks = [];
let ssOriginal = '';
function ss64Import(source) {
  const starts = [...source.matchAll(/^[ \t]*type[ \t]+([^\r\n;]+).*$/gim)];
  ssBlocks = starts.map((m,i)=>({name:m[1].trim(),text:source.slice(m.index,starts[i+1]?.index).trimEnd()}));
  const choices=document.getElementById('ss64_unit');
  setOptions(choices,ssBlocks.length?ssBlocks.map((block,i)=>[String(i),block.name]):[['','No units loaded']]);
  choices.value=ssBlocks.length?'0':'';
  loadSs64Unit();
  document.getElementById('ss64_import_status').textContent=ssBlocks.length?ssBlocks.length+' unit entries loaded.':'No unit entries found. An EDU entry starts with a type line.';
}
function loadSs64Unit() {
  const index=document.getElementById('ss64_unit').value;
  ssOriginal=index===''?'':ssBlocks[Number(index)]?.text || '';
  const values={};
  for (const line of ssOriginal.split(/\r?\n/)) {
    const m=line.match(/^\s*([a-z_]+)\s+([^;]*)/i);
    if (m && !Object.hasOwn(values,m[1].toLowerCase())) values[m[1].toLowerCase()]=m[2].trim();
  }
  for (const key of Object.keys(SS64_FIELDS)) formNode(ssPanel,key).value=values[key]||'';
  renderSs64();
}
function renderSs64() {
  const fields=systemValues(ssPanel), seen=new Set();
  const lines=ssOriginal ? ssOriginal.split(/\r?\n/).flatMap(line=>{
    const m=line.match(/^(\s*([a-z_]+)\s+)([^;]*)(;.*)?$/i);
    const key=m?.[2].toLowerCase();
    if (!m||!Object.hasOwn(fields,key)||seen.has(key)) return [line];
    seen.add(key);
    if (fields[key]===m[3].trim()) return [line];
    return fields[key]?[m[1]+fields[key]+(m[4]?' '+m[4]:'')]:[];
  }):[];
  for (const [key,value] of Object.entries(fields)) if (value&&!seen.has(key)) lines.push(eduLine(key,value));
  const valid=!!fields.type;
  renderSystemOutput(ssPanel,valid?lines.join('\n')+'\n':'',valid?'Stainless Steel 6.4 EDU draft':'Enter a unit name or load an EDU entry.');
}
document.getElementById('ss64_load').addEventListener('click',()=>ss64Import(document.getElementById('ss64_source').value));
document.getElementById('ss64_unit').addEventListener('change',loadSs64Unit);
document.getElementById('ss64_blank').addEventListener('click',()=>{
  document.getElementById('ss64_unit').selectedIndex=-1;
  loadSs64Unit();
  document.getElementById('ss64_import_status').textContent='Blank draft';
});
document.getElementById('ss64_file').addEventListener('change',async event=>{
  const file=event.target.files[0];
  if (!file) return;
  try {
    const bytes=await file.arrayBuffer();
    const data=new Uint8Array(bytes);
    const encoding=data[0]===255&&data[1]===254?'utf-16le':data[0]===254&&data[1]===255?'utf-16be':'utf-8';
    let content;
    try {content=new TextDecoder(encoding,{fatal:true}).decode(bytes);}
    catch {content=new TextDecoder('windows-1252').decode(bytes);}
    ss64Import(content);
  } catch {
    document.getElementById('ss64_import_status').textContent='Could not read that EDU file.';
  }
  event.target.value='';
});
for (const [key,panel] of Object.entries(systemPanels)) {
  panel.addEventListener('input',event=>{
    if (event.target.matches('input[name]')) (key==='cr02'?renderCr02:renderSs64)();
  });
  if (key==='cr02') panel.addEventListener('change',event=>{if (event.target.matches('select[name]')) renderCr02();});
  panel.addEventListener('click',async event=>{
    const action=event.target.dataset.action;
    if (!action) return;
    const output=panel.querySelector('.system-output').textContent;
    if (!output) return;
    if (action==='download') downloadText(output,'export_descr_unit_'+key+'.txt');
    if (action==='copy') {
      const status=panel.querySelector('.system-status');
      try {await navigator.clipboard.writeText(output);status.textContent='EDU copied.';}
      catch {status.textContent='Clipboard unavailable. Use Download EDU.';}
    }
  });
}
function switchBuilderSystem() {
  const system=systemSelect.value;
  const legacy=system==='cr01';
  legacyTabs.hidden=legacyBuilder.hidden=legacyEditor.hidden=!legacy;
  for (const [key,panel] of Object.entries(systemPanels)) panel.hidden=key!==system;
  if (system==='cr02') renderCr02();
  if (system==='ss64') renderSs64();
}
systemSelect.addEventListener('change',switchBuilderSystem);
switchBuilderSystem();
