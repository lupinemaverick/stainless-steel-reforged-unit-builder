/* System-specific editors keep drafts isolated from the original 0.1 builder. */
const builderSystems = {'cr02':'Combat Reforged 0.2', 'cr01':'Combat Reforged 0.1', 'ss64':'Stainless Steel 6.4'};
const legacyBuilder = document.getElementById('tab-builder');
const legacyEditor = document.getElementById('tab-editor');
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
const textField = (name,label,attrs='type="text"') => '<label>'+label+'<input name="'+name+'" '+attrs+'></label>';
const selectField = (name,label) => '<label>'+label+'<select name="'+name+'"></select></label>';
const sectionMarkup = (title, content) => '<section><h2>'+title+'</h2><div class="body grid">'+content+'</div></section>';
const previewMarkup = '<section><h2>Export Descr Unit</h2><div class="body"><p class="system-status" role="status"></p><pre class="system-output"></pre><button type="button" data-action="copy">Copy EDU</button> <button type="button" data-action="download">Download EDU</button></div></section>';
const crSection = (title,content,section='') =>
  '<section'+(section?' data-section="'+section+'"':'')+'><h2><button type="button" class="cr-section-toggle" aria-expanded="true">'+
  title+'</button></h2><div class="body grid">'+content+'</div></section>';
const identityFields = [
  ['type','Internal type'],['displayName','Display name'],['dictionary','Dictionary tag'],
  ['ownership','Ownership'],['soldierModel','Soldier model'],['officers','Officer model(s)'],['voice','Voice type'],['accent','Accent']
];
const baseCosts = [['turns','Cost turns'],['recruit','Base recruitment cost'],['upkeep','Base upkeep'],
  ['customCost','Custom battle cost'],['weaponCost','Weapon upgrade cost'],['armorCost','Armour upgrade cost']];
// Command, Bodyguard and Mercenary have their own subtype controls. Terrain effects
// are not EDU unit attributes, even though CR0.1 shows them beside its checkboxes.
const cr02UnitAttributeGroups = Object.entries(UNIT_ATTRIBUTE_GROUPS).map(([group,keys])=>
  [group,keys.filter(key=>key!=='general_unit' && Object.hasOwn(UNIT_ATTRIBUTE_DEFINITIONS,key))]).filter(([,keys])=>keys.length);
const cr02UnitAttributesMarkup = '<input name="attributes" type="hidden">'+
  '<div class="full" data-cr02-unit-attributes><strong>Unit attributes</strong>'+
  '<p class="hint">Select any that apply. Attributes supplied by a class, archetype or subtype are shown automatically.</p>'+
  cr02UnitAttributeGroups.map(([group,keys])=>'<fieldset><legend>'+group+'</legend><div class="checks">'+keys.map(token=>
    '<label title="'+UNIT_ATTRIBUTE_DEFINITIONS[token]+'"><input type="checkbox" data-cr02-unit-attribute="'+token+'"> '+token+'</label>'
  ).join('')+'</div></fieldset>').join('')+'</div>';
// CR0.2 browsing groups only. Preset IDs, tables, and weapon kinds stay unchanged.
function cr02WeaponFamily({kind,name}) {
  if (kind==='ranged') {
    if (/javelin|pilum/i.test(name)) return 'thrown';
    if (/crossbow|arbalest/i.test(name)) return 'crossbow';
    if (/bow/i.test(name)) return 'bow';
    return 'firearm';
  }
  if (kind==='charge') return 'charge';
  if (kind==='two-handed') {
    if (/pike|spear/i.test(name)) return 'long_spear';
    if (/poll|halberd|bill|voulge|swordstaff/i.test(name)) return 'polearm';
    if (/sword|estoc|claymore/i.test(name)) return 'long_sword';
    if (/axe/i.test(name)) return 'greataxe';
  }
  if (/knife/i.test(name)) return 'knife';
  if (/sword|falchion|rapier/i.test(name)) return 'sword';
  if (/spear/i.test(name)) return 'spear';
  if (/axe/i.test(name)) return 'axe';
  if (/hammer|mace|mallet|club/i.test(name)) return 'blunt';
  return 'other';
}
const cr02WeaponFamilies = [
  ['knife','Knives & Daggers'], ['sword','Swords (One-handed)'],
  ['spear','Spears (One-handed)'], ['axe','Axes (One-handed)'],
  ['blunt','Maces, Hammers & Clubs'], ['long_sword','Greatswords (Two-handed)'],
  ['greataxe','Greataxes (Two-handed)'], ['long_spear','Spears & Pikes (Two-handed)'],
  ['polearm','Other Polearms'], ['charge','Charge Weapons'],
  ['bow','Bows'], ['crossbow','Crossbows'], ['thrown','Thrown Weapons'],
  ['firearm','Firearms'], ['other','Other Weapons']
];
function cr02WeaponPresetLabel({kind,name}) {
  return name.replace(/, (?:c&t|cut & thrust)$/i, ', Cut & Thrust')
    .replace(/, cut(?:ting)?$/i, ', Cut').replace(/^Long sword,/i, 'Longsword,')+
    (name.endsWith(' (phalanx)')?'':' ('+kind+')');
}
const cr02WeaponExtras = ['Projectile','Effect','Type','Technique','Damage','Sound','Attributes'];
const cr02WeaponInputs = [...CR02_WEAPON_NUMBERS.map(([name])=>name),...cr02WeaponExtras];
const cr02SlotDrafts = {primary:new Map(),secondary:new Map()};
// A bare Batter tag uses the design default; do not prefill the old test magnitude.
const cr02WeaponAttributeControls = ATTRIBUTE_CONTROLS.map(def=>def.key==='batter'?{...def,magnitude:''}:def);
const numberWeaponField = (slot, suffix) => {
  const [, , label, min] = CR02_WEAPON_NUMBERS.find(([id])=>id===suffix);
  return textField(slot+suffix,label,'type="number" step="1"'+(min===0?' min="0"':''));
};
const cr02WeaponAttributeFields = native => cr02WeaponAttributeControls.filter(def=>Boolean(def.native)===native).map(def=>
  '<label><input type="checkbox" data-weapon-attribute="'+def.key+'"> '+def.label+'</label>').join('');
const cr02WeaponMagnitudeFields = cr02WeaponAttributeControls.filter(def=>def.magnitude!==undefined).map(def=>
  '<label hidden>'+def.label+' · X'+(def.key==='spear_bonus'?
    '<select data-weapon-magnitude="'+def.key+'">'+[2,4,6,8,10,12].map(n=>
      '<option'+(n===def.magnitude?' selected':'')+'>'+n+'</option>').join('')+'</select>':
    '<input type="number" min="0" step="1" data-weapon-magnitude="'+def.key+'" value="'+def.magnitude+'">')+'</label>').join('');
const weaponFields = slot => selectField(slot+'Category','Weapon Category')+selectField(slot,'Weapon Preset')+
  '<details class="full" data-weapon-options="'+slot+'"><summary>Advanced weapon options</summary>'+
  '<p class="hint">Blank fields use the calculated preset values shown. Overrides affect only this weapon slot.</p>'+
  '<fieldset class="grid" data-weapon-fields>'+
    numberWeaponField(slot,'Attack')+numberWeaponField(slot,'Charge')+
    selectField(slot+'Projectile','Missile type')+selectField(slot+'Type','Weapon type')+
    numberWeaponField(slot,'Range')+numberWeaponField(slot,'Ammo')+
    textField(slot+'Technique','Tech')+textField(slot+'Damage','Damage type')+textField(slot+'Sound','Sound')+
    numberWeaponField(slot,'Distance')+numberWeaponField(slot,'Heat')+numberWeaponField(slot,'Delay')+
    selectField(slot+'Effect','Equipment effect')+
    '<p class="full hint">'+(slot==='primary'?
      'The primary weapon supplies the unit-wide charge distance and weapon heat in the EDU.':
      'Secondary charge distance and weapon heat are recorded in JSON. The EDU uses one unit-wide value for each, derived from the primary weapon.')+'</p>'+
    '<input type="hidden" name="'+slot+'Attributes">'+
    '<fieldset class="full"><legend>Weapon attributes</legend><p class="hint">Checked native attributes are exported to the EDU.</p>'+
      '<div class="checks">'+cr02WeaponAttributeFields(true)+'</div>'+
      '<p class="hint">Custom proposals are saved in JSON only. No game behavior is implemented here.</p>'+
      '<div class="checks">'+cr02WeaponAttributeFields(false)+'</div>'+
      '<div class="grid" data-weapon-magnitudes>'+cr02WeaponMagnitudeFields+'</div></fieldset>'+
    '<div class="full"><button type="button" class="secondary" data-reset-weapon="'+slot+'">Reset slot overrides</button></div>'+
  '</fieldset></details>';
const formationFields = [
  ['formationCloseSides','Close s2s'],['formationCloseFront','Close f2b'],
  ['formationLooseSides','Loose s2s'],['formationLooseFront','Loose f2b']
];
const previewBlock = (title,content) => '<div class="preview-block"><h3>'+title+'</h3>'+content+'</div>';
const poolFields = [
  ['experience','Pool experience',1],['cost','Pool cost',1],
  ['replenish_min','Minimum replenishment',0.01],['replenish_max','Maximum replenishment',0.01],
  ['maximum','Maximum availability',1],['initial','Initial availability',1]
];
const cr02Subtypes = [['isAggressive','Aggressive'],['isBodyguard','Bodyguard'],['isCommand','Command'],
  ['isEngineer','Engineer'],['isFanatic','Fanatic'],['isGarrison','Garrison'],['isGuard','Guard'],
  ['isHybrid','Hybrid'],['isImpetuous','Impetuous'],['isMercenary','Mercenary'],['isMounted','Mounted'],
  ['isPhalanx','Phalanx'],['isReckless','Reckless']];
const cr02Panel = createSystemPanel('cr02',
  crSection('Identity',identityFields.map(([key,label])=>textField(key,label)).join('')+
    '<div class="full checks">'+[0,1,2].map(era=>'<label><input name="era'+era+'" type="checkbox"> Era '+era+'</label>').join('')+'</div>')+
  crSection('Archetype, Quality &amp; Subtypes',selectField('archetype','Unit Archetype')+
    selectField('quality','Quality')+selectField('grade','Equipment Grade')+
    selectField('category','EDU category')+selectField('unitClass','EDU class (role)')+
    '<div class="full">Unit Subtypes<div class="checks">'+cr02Subtypes.map(([key,label])=>
      '<label><input name="'+key+'" type="checkbox"> '+label+'</label>').join('')+'</div>'+
      '<span class="hint" data-retinue-requirement hidden>Royal Retinue requires either Command or Bodyguard.</span>'+
      '<span class="hint">Phalanx unlocks polearm variants for infantry. Engineer requires siege units. Campaign Mounted is recorded in JSON.</span></div>'+
    selectField('origin','Geographic origin')+selectField('drilling','Extent of Drilling')+
    selectField('discipline','Baseline discipline')+textField('moraleBaseline','Baseline morale','type="number" min="0" placeholder="Use Unit Quality"')+
    '<div class="full"><p class="hint" data-archetype-bonuses></p><button type="button" class="secondary" data-action="archetype-defaults">Reset archetype defaults</button></div>')+
  crSection('Mercenary Recruitment Pools',
    '<fieldset class="full cr-mercenary-type"><legend>Mercenary type</legend><div class="checks">'+
      '<label><input name="mercenaryType" type="radio" value="common" checked> Common</label>'+
      '<label><input name="mercenaryType" type="radio" value="renowned"> Renowned</label></div></fieldset>'+
    '<p class="full hint">Optional campaign data. Enter the settings for the existing pools where this unit will appear.</p>'+
    textField('poolIds','Pool IDs (comma-separated)')+
    poolFields.map(([key,label,step])=>textField('pool_'+key,label,'type="number" min="0" step="'+step+'"')).join(''),'mercenary')+
  crSection('Primary Weapon',weaponFields('primary'))+
  crSection('Secondary Weapon',weaponFields('secondary'))+
  crSection('Armour &amp; Shield',selectField('armor','Armour preset')+selectField('shield','Shield / offhand equipment')+
    textField('armorSound','Armour sound override')+textField('armorModels','Armour upgrade models')+
    '<input type="hidden" name="armorLevels"><details class="full" data-armor-upgrades>'+
      '<summary>Armour upgrade levels <span data-armor-upgrade-count></span></summary>'+
      '<p class="hint">Select any number of levels. Enter the models above in the selected order shown below.</p>'+
      '<p class="hint" data-armor-upgrade-order aria-live="polite"></p>'+
      '<div class="checks" data-armor-upgrade-options role="group" aria-label="Armour upgrade levels"></div></details>')+
  crSection('Mount (Horse Type · Breed · Barding)',selectField('mount','Mount profile')+selectField('mountRole','Mount category')+
    selectField('mountId','Mount name (EDU)')+textField('mountHealth','Mount hit points','type="number" min="1"')+
    textField('mountEffects','Mount effects'),'mount')+
  crSection('Formation',formationFields.map(([key,label])=>textField(key,label,'type="number" min="0.01" step="0.01"')).join('')+
    textField('formationRanks','Ranks','type="number" min="1"')+textField('formationTypes','Formation types'))+
  crSection('Attributes &amp; Costs',
    baseCosts.map(([key,label])=>textField(key,label,'type="number" min="0" step="1"')).join('')+
    '<p class="full hint" data-bodyguard-upkeep hidden>Bodyguard sets exported upkeep to 0.</p>'+cr02UnitAttributesMarkup)+
  crSection('Combat &amp; Terrain Reference','<dl class="full cr-reference"></dl>')+
  crSection('Art Direction Commentary · optional',
    '<label class="full checks"><input name="artEnabled" type="checkbox"> Append art direction commentary to the EDU block</label>'+
    '<fieldset class="grid full cr-art-fields">'+selectField('artUniformity','Equipment uniformity')+
    selectField('artLivery','Livery tendency')+selectField('artVariation','Equipment variation')+
    '<label class="full">Modeling notes<textarea name="artNotes" rows="2"></textarea></label></fieldset>')+
  '<div class="toolbar"><button type="button" data-action="recalculate">Recalculate</button>'+
    '<button type="button" class="ghost" data-action="export-json">Export JSON</button></div>',
  previewBlock('Live stats summary','<div class="stats-summary"></div>')+
  '<div class="toolbar"><button type="button" data-action="copy">Copy EDU block</button>'+
    '<button type="button" class="secondary" data-action="copy-csv">Copy CSV row</button>'+
    '<button type="button" class="ghost" data-action="copy-header">Copy CSV header</button>'+
    '<button type="button" class="ghost" data-action="download">Download EDU</button></div>'+
  previewBlock('EDU text block','<p class="system-status" role="status"></p><pre class="system-output"></pre>')+
  previewBlock('CSV row (SS6.4 column order)','<pre class="cr-csv"></pre>')+
  previewBlock('Derivation log','<pre class="cr-log"></pre>')+
  '<div data-pool-preview hidden>'+previewBlock('descr_mercenaries.txt · pool merge snippets',
    '<pre class="cr-pool-output"></pre><button type="button" data-action="download-pools">Download pool snippets</button>')+'</div>');
const formNode = (panel,name) => panel.querySelector('[name="'+name+'"]');
const crField = name => formNode(cr02Panel,name);
const entries = values => values.map(value=>[value,value]);
const crSet = (name,values) => setOptions(crField(name),entries(values));
crSet('category',['infantry','cavalry']);
crSet('unitClass',CR02_CLASSES);
crSet('archetype',Object.keys(CR02_ARCHETYPE_TABLES));
crSet('quality',CR02_QUALITIES);
crSet('grade',CR02_GRADES);
crSet('drilling',CR02_TABLES[35].map(row=>row[0]));
crSet('origin',CR02_TABLES[31].map(row=>row[0]).filter(Boolean));
crSet('artUniformity',['','low','medium','high']);
crSet('artLivery',['','none','possible','likely']);
crSet('artVariation',['','low','medium','high']);
setOptions(crField('discipline'),[['','Use discipline guide'],...entries(['disciplined','normal','low','impetuous'])]);
crField('archetype').value='Career Soldiers';
applyCr02Archetype();

function applyCr02Archetype() {
  const baseline = cr02Archetype(crField('archetype').value);
  for (const name of ['quality','grade','drilling','discipline']) crField(name).value=baseline[name];
  crField('moraleBaseline').value=baseline.morale;
}

function systemValues(panel) {
  const inputs = panel.querySelectorAll('input[name]:not([type=radio]),input[type=radio][name]:checked,select[name],textarea[name]');
  return Object.fromEntries([...inputs].map(node=>[node.name,node.type==='checkbox'?node.checked:node.value.trim()]));
}
function cr02ArmorUpgradeChoices(rows) {
  const namesByLevel = new Map();
  for (const [name, level] of rows) {
    if (!/^\d+$/.test(level)) continue;
    if (!namesByLevel.has(level)) namesByLevel.set(level, []);
    namesByLevel.get(level).push(name);
  }
  return namesByLevel;
}
function cr02SelectedArmorUpgrades(value) {
  return value.split(',').map(level=>level.trim()).filter(Boolean);
}
function cr02RenderArmorUpgrades(rows) {
  const details = cr02Panel.querySelector('[data-armor-upgrades]');
  const input = crField('armorLevels');
  const selected = cr02SelectedArmorUpgrades(input.value);
  const choices = cr02ArmorUpgradeChoices(rows);
  // Preserve levels in existing draft data even if they are absent from this rules table.
  for (const level of selected) if (!choices.has(level)) choices.set(level,['Existing level']);
  const labelFor = level => level + ' · ' + choices.get(level).join(' / ');
  const options = details.querySelector('[data-armor-upgrade-options]');
  // Order the controls, not the selected levels that are paired with the model list.
  const ordered = [...choices.keys()].sort((a,b)=>{
    const left = /^\d+$/.test(a) ? Number(a) : Infinity;
    const right = /^\d+$/.test(b) ? Number(b) : Infinity;
    return left===right ? 0 : left-right;
  });
  const choicesKey = JSON.stringify(ordered.map(level=>[level,choices.get(level)]));
  if (options.dataset.choices !== choicesKey) {
    options.dataset.choices = choicesKey;
    for (const columns of [2,3]) options.style.setProperty('--rows-'+columns,Math.max(1,Math.ceil(ordered.length/columns)));
    options.replaceChildren(...ordered.map(level=>{
      const label = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.value = level;
      checkbox.addEventListener('change',()=>{
        const previous = cr02SelectedArmorUpgrades(input.value);
        input.value=(checkbox.checked ? [...previous,level] : previous.filter(value=>value!==level)).join(', ');
        renderCr02();
      });
      label.append(checkbox,' '+labelFor(level));
      return label;
    }));
  }
  for (const checkbox of options.querySelectorAll('input')) checkbox.checked=selected.includes(checkbox.value);
  details.querySelector('[data-armor-upgrade-count]').textContent=selected.length ? '('+selected.length+' selected)' : '';
  details.querySelector('[data-armor-upgrade-order]').textContent=selected.length ?
    'Export order: '+selected.map(labelFor).join(' → ') : 'No upgrade levels selected.';
}
function cr02UpdateOptions() {
  const {category,unitClass,isPhalanx} = systemValues(cr02Panel);
  const opts = cr02Options(category,unitClass,isPhalanx);
  const weaponFamilies = new Map(opts.weapons.map(w=>[w.id,cr02WeaponFamily(w)]));
  const availableFamilies = new Set(weaponFamilies.values());
  for (const slot of ['primary','secondary']) {
    const categorySelect = crField(slot+'Category');
    const secondary = slot==='secondary';
    setOptions(categorySelect,[['','All available'],...(secondary?[['none','None']]:[]),
      ...cr02WeaponFamilies.filter(([key])=>availableFamilies.has(key))]);
    const family = categorySelect.value;
    const weapons = opts.weapons.filter(w=>!family || weaponFamilies.get(w.id)===family)
      .map(w=>[w.id,cr02WeaponPresetLabel(w)]);
    setOptions(crField(slot),secondary && (!family || family==='none')?[['','None'],...weapons]:weapons);
  }
  crSet('armor',CR02_TABLES[opts.armor].filter(row=>row[6] && /^(Fast|Med|Slow)/.test(row[6])).map(row=>row[0]));
  cr02RenderArmorUpgrades(CR02_TABLES[opts.armor]);
  crSet('shield',['None',...CR02_TABLES[opts.shields].map(row=>row[0])]);
  const mounted = category==='cavalry';
  const mountProfiles = (CR02_TABLES[opts.mounts]||[]).map(row=>row[0]).filter(profile=>cr02MountVariants(profile).length);
  crSet('mount',mountProfiles);
  if (mounted && (!crField('mount').dataset.initialized || !crField('mount').value)) {
    crField('mount').value=mountProfiles.includes('heavy horse')?'heavy horse':mountProfiles[0];
    crField('mount').dataset.initialized='true';
  }
  const variants = mounted ? cr02MountVariants(crField('mount').value) : [];
  setOptions(crField('mountRole'),[['','Automatic'],...entries([...new Set(variants.map(variant=>variant.role))])]);
  const selectedRole = crField('mountRole').value;
  const choices = variants.filter(variant=>!selectedRole || variant.role===selectedRole);
  setOptions(crField('mountId'),[['','Automatic'],...entries(choices.map(variant=>variant.id))]);
  cr02Panel.querySelector('[data-section="mount"]').hidden=!mounted;
  cr02Panel.querySelector('[data-section="mercenary"]').hidden=!crField('isMercenary').checked;
  const retinue = crField('archetype').value==='Royal Retinue';
  cr02Panel.querySelector('[data-retinue-requirement]').hidden=!retinue;
  const primary = opts.weapons.find(w=>w.id===crField('primary').value);
  for (const [key,eligible] of [['isGuard',!retinue],['isMounted',!mounted],['isEngineer',false],
    ['isHybrid',primary?.kind==='ranged' && !/javelin|pilum/i.test(primary.name)],
    ['isPhalanx',category==='infantry']]) {
    const input=crField(key);
    input.disabled=!eligible;
    if (!eligible) input.checked=false;
  }
  for (const slot of ['primary','secondary']) {
    const selected=opts.weapons.find(w=>w.id===crField(slot).value);
    const kind=selected?.kind;
    const box=cr02Panel.querySelector('[data-weapon-options="'+slot+'"]');
    const preset=selected?.id || '';
    const previous=box.dataset.preset;
    if (previous && previous!==preset) cr02SlotDrafts[slot].set(previous,
      Object.fromEntries(cr02WeaponInputs.map(key=>[key,crField(slot+key).value])));
    const projectiles = kind==='ranged' ? cr02ProjectileChoices(selected.name,crField('quality').value,category,unitClass) : [];
    setOptions(crField(slot+'Projectile'),[['',kind==='ranged'?(projectiles[0]?'Automatic · '+projectiles[0]:'Automatic'):'None'],...entries(projectiles)]);
    const types=kind==='ranged'?['missile','thrown']:['melee'];
    setOptions(crField(slot+'Type'),[['','Automatic'],...entries(types)]);
    crField(slot+'Effect').closest('label').hidden=!kind||kind==='ranged';
    crSet(slot+'Effect',['None',...CR02_TABLES[opts.effects].map(r=>r[0]).filter(name=>/heavy weapon|rustic/i.test(name))]);
    if (previous!==preset) {
      const draft=cr02SlotDrafts[slot].get(preset) || {};
      for (const key of cr02WeaponInputs) {
        const input=crField(slot+key), value=draft[key] ?? '';
        if (input.tagName!=='SELECT' || [...input.options].some(option=>option.value===value)) input.value=value;
        else input.selectedIndex=0;
      }
      box.dataset.preset=preset;
    }
    box.querySelector('[data-weapon-fields]').disabled=!kind;
    for (const key of ['Projectile','Range','Ammo']) crField(slot+key).disabled=kind!=='ranged';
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

function cr02WeaponDefaultsForEdu(weapon) {
  const desc=(weapon.descriptor || '').toLowerCase();
  if (weapon.kind==='ranged') return CR02_REFERENCE.projectiles[weapon.projectile] || [];
  return ['melee','melee_blade',desc.includes('piercing')||weapon.kind==='charge'?'piercing':
    desc.includes('slashing')||/sword|axe|falchion/i.test(weapon.name)?'slashing':'blunt',
    /spear|lance|pike/i.test(weapon.name)?'spear':/sword|falchion/i.test(weapon.name)?'sword':
      /axe/i.test(weapon.name)?'axe':/mace|hammer|club|mallet/i.test(weapon.name)?'mace':'none'];
}

function cr02WeaponTags(weapon, override) {
  const picked = override ? tags(override.toLowerCase()) : tags(nativeWeaponAttributes(weapon?.descriptor));
  const native = [...new Set(picked.filter(tag=>NATIVE_WEAPON_TAGS.has(tag)))];
  const design = [...new Set(picked.filter(tag=>cr02WeaponAttributeControls.some(def=>!def.native&&attributeMatch(def,tag)))
    .map(tag=>tag==='hook_drag'?'hook':tag))];
  return {native,design};
}

function cr02RenderWeaponInputs(slot, stats) {
  const box=cr02Panel.querySelector('[data-weapon-options="'+slot+'"]');
  const defaults=stats.weaponDefaults[slot];
  const defaultNumber=(key)=>key==='distance'?(defaults?.distance || (defaults?30:null)):defaults?.[key];
  for (const [suffix,key] of CR02_WEAPON_NUMBERS) crField(slot+suffix).placeholder=defaultNumber(key) ?? '';
  const [type,technique,damage,sound]=defaults?cr02WeaponDefaultsForEdu(defaults):[];
  for (const [suffix,value] of [['Technique',technique],['Damage',damage],['Sound',sound]]) {
    crField(slot+suffix).placeholder=value ?? '';
  }
  crField(slot+'Type').options[0].textContent=type?'Automatic · '+type:'Automatic';
  const {native,design}=cr02WeaponTags(defaults,crField(slot+'Attributes').value);
  const chosen=[...native,...design.map(tag=>tag==='hook'?'hook_drag':tag)];
  for (const def of cr02WeaponAttributeControls) {
    const match=chosen.find(tag=>attributeMatch(def,tag));
    box.querySelector('[data-weapon-attribute="'+def.key+'"]').checked=Boolean(match);
    if (def.magnitude===undefined) continue;
    const control=box.querySelector('[data-weapon-magnitude="'+def.key+'"]');
    control.closest('label').hidden=!match;
    const value=match?.match(/_(\d+)$/)?.[1] ?? def.magnitude;
    if (control!==document.activeElement || !match) control.value=value;
  }
}

function cr02ReadWeaponToggles(box) {
  const selected=[];
  for (const def of cr02WeaponAttributeControls) {
    if (!box.querySelector('[data-weapon-attribute="'+def.key+'"]').checked) continue;
    const input=box.querySelector('[data-weapon-magnitude="'+def.key+'"]');
    const n=input?.value;
    const value=n!==undefined && /^\d+$/.test(n) && Number.isSafeInteger(Number(n)) ? Number(n) : def.magnitude;
    selected.push(value===undefined || value==='' ? def.key : def.key+'_'+value);
  }
  crField(box.dataset.weaponOptions+'Attributes').value=selected.join(', ') || 'no';
}
function cr02AutomaticUnitAttributes(fields, stats) {
  const attrs = [...stats.attributes];
  if (fields.isMercenary) attrs.push('mercenary_unit');
  if (fields.category==='infantry' && fields.unitClass==='Missile') attrs.push('start_not_skirmishing');
  if (fields.category==='infantry' && fields.unitClass==='Spearman') attrs.push('frighten_mounted');
  return attrs;
}
function cr02NativeUnitAttributes(text) {
  return tags(exportableAttrs(text,false)).filter(token=>{
    const key=token.toLowerCase();
    return !NATIVE_WEAPON_TAGS.has(key) && !/^spear_bonus_\d+$/.test(key) &&
      !Object.hasOwn(TERRAIN_DEFINITIONS,key) && key!=='hook' && !/^anti[-_]/.test(key) &&
      !/^(lock_morale|campaign_movement_horse_flag|engineer_flag|garrison_flag|bloc_flag|raider_flag)$/i.test(token);
  });
}
function cr02ToggleUnitAttribute(text, token, enabled) {
  const selected=tags(text).filter(existing=>existing.toLowerCase()!==token);
  if (enabled) selected.push(token);
  return selected.join(', ');
}
function cr02RenderUnitAttributes(fields, stats) {
  const chosen=new Set(tags(fields.attributes).map(token=>token.toLowerCase()));
  const automatic=new Set(cr02AutomaticUnitAttributes(fields,stats));
  for (const node of cr02Panel.querySelectorAll('[data-cr02-unit-attribute]')) {
    const token=node.dataset.cr02UnitAttribute;
    node.checked=chosen.has(token) || automatic.has(token);
    node.disabled=automatic.has(token) && !chosen.has(token);
    node.closest('label').title=(node.disabled?'Provided automatically. ':'')+UNIT_ATTRIBUTE_DEFINITIONS[token];
  }
}
function cr02Edu(fields,stats) {
  const {primary,secondary} = stats;
  const errors = [...stats.errors];
  if (!fields.type || !fields.dictionary || !fields.soldierModel || !fields.ownership) errors.push('Enter the unit name, dictionary key, soldier model and ownership.');
  if (!primary) errors.push('Select a primary weapon.');
  if (fields.category==='cavalry' && !stats.mountAsset) errors.push('Choose a mount variant compatible with the selected mount profile and role.');
  if (fields.category==='cavalry' && (!Number.isInteger(stats.mountHealth) || stats.mountHealth<1)) errors.push('Mount hit points must be a positive integer.');
  if ([primary,secondary].some(w=>w?.kind==='ranged'&&!w.projectile)) errors.push('No compatible projectile is selected. Choose a projectile from the weapon’s registered IDs.');
  for (const [slot,weapon] of [['primary',primary],['secondary',secondary]]) {
    if (!weapon) continue;
    const type=fields[slot+'Type'];
    if (type && !(weapon.kind==='ranged'?['missile','thrown']:['melee']).includes(type)) {
      errors.push('Choose a weapon type compatible with the '+slot+' preset.');
    }
    if (['Technique','Damage','Sound'].some(key=>fields[slot+key] && !/^[a-z0-9_-]+$/i.test(fields[slot+key]))) {
      errors.push('Enter a single EDU token for each '+slot+' weapon tech, damage type or sound override.');
    }
  }
  const formationDefaults = (stats.formation || '').split(/,\s*/);
  const formation = formationFields.map(([key],i)=>fields[key] || formationDefaults[i] || '').join(', ');
  if (formation.split(',').some(value=>!Number.isFinite(Number(value)) || Number(value)<=0)) errors.push('Formation spacing must contain four positive values.');
  const formationTypes = tags(fields.formationTypes || stats.formationTypes);
  if (fields.isPhalanx && fields.category==='infantry' && !formationTypes.includes('phalanx')) formationTypes.push('phalanx');
  if (fields.category!=='infantry' && formationTypes.includes('phalanx')) errors.push('Phalanx formation is available to infantry only.');
  if (errors.length) return {errors,text:'',unit:null};
  const lines = [];
  const unit = {display_name:fields.displayName,soldier_model:fields.soldierModel,soldier_count:stats.size,
    soldier_extras:0,soldier_mass:stats.mass,move_speed_mod:stats.speed,health_man:stats.health,
    health_mount:stats.mountHealth,quality:fields.quality,category_comment:fields.archetype};
  const add = (key,value) => {if (value!==null && value!==undefined && value!=='') lines.push(eduLine(key,value));};
  add('type',fields.type); add('dictionary',fields.dictionary); add('category',fields.category);
  add('class',fields.unitClass==='Spearman'?'spearmen':fields.unitClass.toLowerCase());
  unit.voice_type=fields.voice || (stats.commandAttribute==='general_unit'?'General':fields.unitClass==='Heavy'?'Heavy':'Light');
  add('voice_type',unit.voice_type); add('accent',fields.accent);
  for (const key of ['type','dictionary','category','accent','ownership']) unit[key]=fields[key];
  unit.class=fields.unitClass==='Spearman'?'spearmen':fields.unitClass.toLowerCase();
  unit.mount=stats.mountAsset?.id;
  unit.mount_effect=unit.mount?(fields.mountEffects || 'elephant -4, camel -4'):null;
  unit.officers=fields.officers;
  add('soldier',[fields.soldierModel,stats.size,0,stats.mass].join(', '));
  for (const officer of tags(fields.officers)) add('officer',officer);
  add('mount',unit.mount);
  add('mount_effect',unit.mount_effect);
  const manuallyChosen=cr02NativeUnitAttributes(fields.attributes);
  const attrs = [...manuallyChosen,...cr02AutomaticUnitAttributes(fields,stats)];
  if (fields.isMercenary) unit.mercenary_type=fields.mercenaryType;
  // Retain old, explicitly entered values in JSON even when they cannot enter the native EDU.
  if (tags(fields.attributes).length!==manuallyChosen.length) unit.legacy_unit_attributes=tags(fields.attributes);
  unit.attributes=[...new Set(attrs)].join(', ');
  add('attributes',unit.attributes);
  add('move_speed_mod',stats.speed);
  add('formation',[formation,fields.formationRanks || (unit.mount?2:4),formationTypes.join(', ')].join(', '));
  const spacingKeys = ['formation_close_s2s','formation_close_f2b','formation_loose_s2s','formation_loose_f2b'];
  formation.split(/,\s*/).forEach((value,i)=>{unit[spacingKeys[i]]=value;});
  unit.formation_ranks=fields.formationRanks || (unit.mount?2:4);
  unit.formation_types=formationTypes.join(', ');
  add('stat_health',unit.mount?[stats.health,stats.mountHealth].join(', '):stats.health);
  unit.weapon_design={};
  for (const [slot,w] of [['pri',primary],['sec',secondary]]) {
    if (!w) continue;
    const inputSlot=slot==='pri'?'primary':'secondary';
    const [weaponType,technique,damage,sound,effect] = cr02WeaponDefaultsForEdu(w);
    const values=[w.attack,w.charge,w.projectile,w.range,w.ammo,fields[inputSlot+'Type'] || weaponType,fields[inputSlot+'Technique'] || technique,
      fields[inputSlot+'Damage'] || damage,fields[inputSlot+'Sound'] || sound,w.delay,1];
    ['attack','charge','missile','range','ammo','weapon_type','tech','damage','sound','delay','skel'].forEach((name,i)=>{
      unit[slot+'_'+name]=values[i];
    });
    const {native,design}=cr02WeaponTags(w,fields[inputSlot+'Attributes']);
    unit[slot+'_attr']=native.join(', ');
    unit.weapon_design[slot]={charge_distance:fields[inputSlot+'Distance']?w.distance:w.distance || 30,
      heat_modifier:w.heat,custom_attributes:design};
    unit[slot+'_effect']=effect;
    if (effect) values.splice(-2,0,effect);
    add('stat_'+slot,values.join(', '));
    add('stat_'+slot+'_attr',unit[slot+'_attr'] || 'no');
  }
  add('stat_pri_armour',[stats.arm,stats.defense,stats.shield,fields.armorSound || (stats.arm?'metal':'flesh')].join(', '));
  if (unit.mount) {
    Object.assign(unit,{sec_armour:0,sec_def_skill:0,sec_armour_sound:'flesh',mount_mass:stats.mountMass});
    add('stat_sec_armour','0, 0, flesh');
  }
  add('stat_heat',stats.heat); add('stat_ground',stats.terrain);
  add('stat_mental',[stats.morale,stats.discipline,stats.training,...(fields.isFanatic?['lock_morale']:[])].join(', '));
  unit.lock_morale=Boolean(fields.isFanatic);
  unit.subtypes=cr02Subtypes.filter(([key])=>fields[key]).map(([,name])=>name);
  unit.charge_dist=unit.weapon_design.pri.charge_distance;
  unit.fire_delay=0;
  unit.food='60, 300';
  unit.stat_stl=Math.max(1,Math.floor(stats.size/4));
  add('stat_charge_dist',unit.charge_dist);
  add('stat_fire_delay',unit.fire_delay);
  add('stat_food',unit.food);
  add('stat_cost',[stats.turns,stats.recruit,stats.upkeep,stats.weaponCost,stats.armorCost,stats.customCost].join(', '));
  add('stat_stl',unit.stat_stl);
  add('ownership',fields.ownership);
  add('armour_ug_levels',fields.armorLevels);
  add('armour_ug_models',fields.armorModels);
  for (const era of [0,1,2]) if (fields['era'+era]) {
    add('era '+era,fields.ownership);
    unit['era_'+era]='yes';
  }
  Object.assign(unit,{armour:stats.arm,def_skill:stats.defense,shield:stats.shield,
    armour_sound:fields.armorSound || (stats.arm?'metal':'flesh'),heat:stats.heat,morale:stats.morale,
    discipline:stats.discipline,training:stats.training,
    cost_turns:stats.turns,cost_construct:stats.recruit,cost_upkeep:stats.upkeep,cost_weapon_upg:stats.weaponCost,
    cost_armour_upg:stats.armorCost,cost_custom:stats.customCost,armour_ug_levels:fields.armorLevels,armour_ug_models:fields.armorModels});
  (stats.terrain || '').split(/,\s*/).forEach((value,i)=>{unit[['scrub','sand','forest','snow'][i]]=value;});
  if (fields.artEnabled) {
    const art = [['Equipment uniformity',fields.artUniformity],['Livery tendency',fields.artLivery],
      ['Equipment variation',fields.artVariation],['Modeling notes',fields.artNotes]].filter(([,value])=>value);
    if (art.length) {
      unit.art_direction = Object.fromEntries(art);
      lines.push('', '; Art direction commentary');
      for (const [label,value] of art) {
        const [first,...rest] = value.split(/\r?\n/);
        lines.push('; '+label+': '+first,...rest.map(line=>'; '+line));
      }
    }
  }
  return {errors,text:lines.join('\n')+'\n',unit};
}

function cr02Pools(fields, stats, validUnit) {
  if (!fields.isMercenary) return {text:'',ready:false};
  const poolIds = [...new Set(tags(fields.poolIds))];
  const values = Object.fromEntries(poolFields.map(([key])=>[key,fields['pool_'+key]]));
  if (values.cost==='') values.cost=stats.recruit;
  const incomplete = !poolIds.length || Object.values(values).some(value=>value==='');
  if (!validUnit || incomplete) return {text:'Complete the EDU and pool settings to generate merge snippets.',ready:false};
  const valid = poolFields.every(([key,,step])=>Number.isFinite(Number(values[key])) && Number(values[key])>=0 &&
    (step!==1 || Number.isInteger(Number(values[key]))));
  if (!valid || Number(values.replenish_min)>Number(values.replenish_max) || Number(values.initial)>Number(values.maximum) ||
      /[\r\n;]/.test(fields.type) || poolIds.some(id=>/[\r\n;]/.test(id))) {
    return {text:'Check the pool names, nonnegative values, replenishment range and availability limits.',ready:false};
  }
  const {experience,cost,replenish_min,replenish_max,maximum,initial}=values;
  return {text:poolIds.map(id=>'pool '+id+'\n  unit '+fields.type+' exp '+experience+' cost '+cost+
    ' replenish '+replenish_min+' - '+replenish_max+' max '+maximum+' initial '+initial).join('\n\n'),ready:true};
}
function renderSystemOutput(panel, text, status) {
  panel.querySelector('.system-output').textContent=text;
  panel.querySelector('.system-status').textContent=status;
  for (const button of panel.querySelectorAll('[data-action=copy], [data-action=download], [data-action=copy-csv], [data-action=export-json]')) button.disabled=!text;
}
function renderCr02() {
  cr02UpdateOptions();
  const fields=systemValues(cr02Panel);
  const s=cr02Compute(fields);
  for (const slot of ['primary','secondary']) cr02RenderWeaponInputs(slot,s);
  cr02RenderUnitAttributes(fields,s);
  const preview=cr02Panel.querySelector('.stats-summary');
  const signed = value => (value>=0?'+':'')+value;
  const rangedClass = ['Skirmish','Missile'].includes(fields.unitClass);
  const compactQuality = value => value?.split(' ',1)[0];
  const qualityStats = rangedClass
    ? [['Ranged Quality',compactQuality(s.unitQuality)],['Melee Quality',compactQuality(s.meleeQuality)]]
    : [['Unit Quality',compactQuality(s.unitQuality)]];
  const stats = [['Morale',s.morale],['Discipline',s.discipline],['Training',s.training],
    ['Pri Attack',s.primary?.attack],['Pri Charge',s.primary?.charge],['Atk Delay',s.primary?.delay],
    ['Armour', [s.arm,s.defense,s.shield].join(' / ')],['Heat',s.heat],['Men',s.size],['Upkeep',s.upkeep],
    ['Construct',s.recruit],...qualityStats];
  preview.replaceChildren(...stats.map(([label,value])=>{
    const card=document.createElement('div');
    card.className='stat-card';
    for (const [className,text] of [['k',label],['v',value]]) {
      const part=document.createElement('div');
      part.className=className;
      part.textContent=text??'—';
      card.append(part);
    }
    return card;
  }));
  const modifiers = [[s.baseline.attack,'Attack'],[s.baseline.defense,'Defense Skill'],[s.baseline.heat,'Heat'],
    [s.baseline.recruit,'percent recruitment cost'],[s.baseline.moraleBonus,'Morale']]
    .filter(([value])=>value).map(([value,label])=>signed(value)+' '+label);
  cr02Panel.querySelector('[data-archetype-bonuses]').textContent=modifiers.length?'Archetype modifiers · '+modifiers.join(' · '):'';
  for (const [i,[key]] of formationFields.entries()) crField(key).placeholder=s.formation.split(/,\s*/)[i] || '';
  crField('formationRanks').placeholder=fields.category==='cavalry'?'2':'4';
  crField('formationTypes').placeholder=s.formationTypes;
  crField('mountHealth').placeholder=s.mountAsset?.health??'';
  crField('mountEffects').placeholder='elephant -4, camel -4';
  for (const [key] of baseCosts) crField(key).placeholder=s.budget[key];
  crField('upkeep').disabled=fields.isBodyguard;
  cr02Panel.querySelector('[data-bodyguard-upkeep]').hidden=!fields.isBodyguard;
  crField('pool_cost').placeholder=s.recruit;
  cr02Panel.querySelector('.cr-art-fields').disabled=!fields.artEnabled;
  const terrain = s.terrain?.split(/,\s*/) || [];
  const reference = [['Geographic origin',fields.origin],['Scrub',terrain[0]],['Sand',terrain[1]],
    ['Forest',terrain[2]],['Snow',terrain[3]],['Heat',s.heat],['Movement modifier',s.speed],
    ['Primary animation',s.primary?.animation],['Secondary animation',s.secondary?.animation]];
  cr02Panel.querySelector('.cr-reference').replaceChildren(...reference.filter(([,value])=>value!==undefined).flatMap(([label,value])=>{
    const term=document.createElement('dt'); term.textContent=label;
    const detail=document.createElement('dd'); detail.textContent=value;
    return [term,detail];
  }));
  if (s.mountAsset) {
    crField('mountId').options[0].text='Automatic · '+s.mountAsset.id;
    crField('mountRole').options[0].text='Automatic · '+s.mountRole;
  }
  const out=cr02Edu(fields,s);
  const pools=cr02Pools(fields,s,Boolean(out.unit));
  const poolPreview=cr02Panel.querySelector('[data-pool-preview]');
  poolPreview.hidden=!fields.isMercenary;
  poolPreview.querySelector('.cr-pool-output').textContent=pools.text;
  poolPreview.querySelector('button').disabled=!pools.ready;
  if (out.unit && pools.ready) out.unit.mercenary_pool_snippets=pools.text;
  cr02Panel.querySelector('.cr-csv').textContent=out.unit?toCsv(out.unit):'';
  cr02Panel.querySelector('.cr-log').textContent=[
    fields.archetype+' · '+fields.quality+' · '+fields.grade+' · '+fields.drilling,
    'Baseline morale '+s.baseMorale+' → '+s.morale+' after modifiers',
    'Archetype modifiers · '+(modifiers.join(' · ') || 'none'),
    'Effective melee quality · '+s.meleeQuality,
    ...(s.defenseWeapon && s.defenseWeapon===s.secondary?['Defense Skill weapon · '+s.defenseWeapon.name+' (secondary melee)']:[]),
    ...(fields.category==='cavalry'?['Armor Agility · '+fields.armor+' · '+(s.armorAgility>0?'+':'')+s.armorAgility+' Defense Skill']:[]),
    'Starting cost preset · RC2.0 '+s.budget.source,
    ...(s.mountAsset?['Mount · '+s.mountAsset.id+'  |  Rider mass '+s.mass+'  |  Mount mass '+s.mountMass]:[]),
    'Movement modifier · '+s.speed+'  |  Terrain · '+(s.terrain || 'unspecified'),
    ...[s.primary,s.secondary].filter(Boolean).map(w=>w.name+' · '+(w.animation || 'animation unspecified')+
      (w.kind==='ranged'?' · '+w.range+' range · '+w.ammo+' ammo':'')+(w.descriptor?' · '+w.descriptor:''))
  ].join('\n');
  renderSystemOutput(cr02Panel,out.text,out.errors.join(' ') || 'Combat Reforged 0.2 EDU draft');
  return out;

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
    const {name,checked} = event.target;
    if (key==='cr02' && checked && (name==='isCommand' || name==='isBodyguard')) {
      crField(name==='isCommand'?'isBodyguard':'isCommand').checked=false;
    }
    if (event.target.matches('input[name],textarea[name]')) (key==='cr02'?renderCr02:renderSs64)();
  });
  if (key==='cr02') panel.addEventListener('change',event=>{
    if (event.target.matches('[data-weapon-attribute],[data-weapon-magnitude]')) {
      cr02ReadWeaponToggles(event.target.closest('[data-weapon-options]'));
      renderCr02();
      return;
    }
    const token=event.target.dataset.cr02UnitAttribute;
    if (token) {
      const attrs=crField('attributes');
      attrs.value=cr02ToggleUnitAttribute(attrs.value,token,event.target.checked);
      renderCr02();
      return;
    }
    if (!event.target.matches('select[name]')) return;
    if (event.target.name==='archetype') applyCr02Archetype();
    renderCr02();
  });
  panel.addEventListener('click',async event=>{
    const resetWeapon=event.target.closest('[data-reset-weapon]');
    if (key==='cr02' && resetWeapon) {
      const slot=resetWeapon.dataset.resetWeapon;
      for (const key of cr02WeaponInputs) {
        const input=crField(slot+key);
        if (input.tagName==='SELECT') input.selectedIndex=0;
        else input.value='';
      }
      renderCr02();
      return;
    }
    const toggle=event.target.closest('.cr-section-toggle');
    if (toggle) {
      const collapsed=toggle.closest('section').classList.toggle('collapsed');
      toggle.setAttribute('aria-expanded',String(!collapsed));
      return;
    }
    const action=event.target.dataset.action;
    if (!action) return;
    if (action==='archetype-defaults' || action==='recalculate') {
      if (action==='archetype-defaults') applyCr02Archetype();
      renderCr02();
      return;
    }
    if (action==='export-json') {
      const {unit}=renderCr02();
      if (unit) downloadText(JSON.stringify(unit,null,2),'combat_reforged_02_unit.json','application/json');
      return;
    }
    if (action==='download-pools') {
      downloadText(panel.querySelector('.cr-pool-output').textContent,'descr_mercenaries_snippets.txt');
      return;
    }
    const output = action==='copy-header' ? SS64_HEADERS.join(',') :
      panel.querySelector(action==='copy-csv'?'.cr-csv':'.system-output').textContent;
    if (!output) return;
    if (action==='download') downloadText(output,'export_descr_unit_'+key+'.txt');
    else {
      const status=panel.querySelector('.system-status');
      try {await navigator.clipboard.writeText(output);status.textContent=action==='copy'?'EDU copied.':'CSV copied.';}
      catch {status.textContent='Clipboard unavailable.';}
    }
  });
}
const cr02Editor = mountCr02ItemEditor();
let builderView = 'builder';
function showBuilderTab(name) {
  builderView = name === 'editor' ? 'editor' : 'builder';
  switchBuilderSystem();
}
function switchBuilderSystem() {
  const system=systemSelect.value;
  const legacy=system==='cr01';
  const hasEditor=legacy || system==='cr02';
  const editing=hasEditor && builderView==='editor';
  for (const [id,active] of [['btn-tab-builder',!editing],['btn-tab-editor',editing]]) {
    const button=document.getElementById(id);
    button.hidden=!hasEditor;
    button.classList.toggle('active',active);
    button.setAttribute('aria-pressed',String(active));
  }
  for (const [panel,active] of [[legacyBuilder,legacy&&!editing],[legacyEditor,legacy&&editing],[cr02Editor,system==='cr02'&&editing]]) {
    panel.hidden=!active;
    panel.classList.toggle('active',active);
  }
  for (const [key,panel] of Object.entries(systemPanels)) panel.hidden=key!==system || editing;
  if (legacy && editing) editorSelectCat(editorCat);
  if (legacy && !editing) {
    populateWeaponSelects();
    populateArmourPresets();
    recalc();
  }
  if (system==='cr02' && !editing) renderCr02();
  if (system==='ss64') renderSs64();
}
systemSelect.addEventListener('change',switchBuilderSystem);
switchBuilderSystem();
