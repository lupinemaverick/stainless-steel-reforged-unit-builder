const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.join(__dirname,'../src',name),'utf8');
const system = read('system_builder.js');
const start = system.indexOf('function cr02WeaponFamily');
const end = system.indexOf('const formationFields',start);
assert.ok(start>=0 && end>start);
const between = (source,from,to) => source.slice(source.indexOf(from),source.indexOf(to,source.indexOf(from)));
const context = vm.createContext({
  CR02_TABLES: require('../src/combat_v02_tables.json'),
  CR02_REFERENCE: require('../src/combat_v02_reference.json'),
  tags: text=>String(text||'').split(',').map(t=>t.trim()).filter(Boolean),
  selectField: (name,label)=>'<label>'+label+'<select name="'+name+'"></select></label>',
  textField: (name,label)=>'<label>'+label+'<input name="'+name+'"></label>',
  cr02Subtypes: []
});
vm.runInContext([
  read('combat_v02_reference.js'),read('combat_v02.js'),
  between(read('weapon_controls.js'),'const ATTRIBUTE_CONTROLS','const ATTRIBUTE_DEFINITIONS'),
  system.slice(start,end),
  between(read('weapon_controls.js'),'function attributeMatch','function syncAttributeControls'),
  between(read('reforged.js'),'const NATIVE_WEAPON_TAGS','function exportableAttrs'),
  "const exportableAttrs = text => text;",
  between(system,'const formationFields','const previewBlock'),
  between(system,'function eduLine','function cr02Pools')
].join('\n'),context);
const {cr02Options,cr02WeaponFamily} = context;

const cases = {
  'Knife':'knife','Rapier':'sword','Light sword, c&t':'sword','Arming sword, c&t':'sword',
  'Arming sword, cut':'sword','Longsword, c&t':'sword','Falchion':'sword',
  'Pollaxe':'polearm','Pike':'long_spear','Axe (melee)':'axe','Axe (two-handed)':'greataxe',
  'Spear (melee)':'spear','Spear (two-handed)':'long_spear','Spear (charge)':'charge',
  'Voulge (phalanx)':'polearm','Billhook (phalanx)':'polearm','Halberd (phalanx)':'polearm',
  'Swordstaff (phalanx)':'polearm','Improvised farm tool':'other','Claymore':'long_sword','Estoc':'long_sword',
  'Couched lance':'charge','Arming sword, cutting':'sword','Horseman’s hammer':'blunt',
  'Javelin':'thrown','War bow':'bow','Arbalest (steel crossbow)':'crossbow','Early cavalry pistol':'firearm'
};
const available = ['infantry','cavalry'].flatMap(category=>['Light','Heavy','Spearman','Skirmish','Missile'].flatMap(unitClass=>
  [false,true].flatMap(phalanx=>cr02Options(category,unitClass,phalanx).weapons)));
for (const [name,family] of Object.entries(cases)) {
  const weapons = available.filter(weapon=>name===weapon.name+' ('+weapon.kind+')' || name===weapon.name);
  assert.ok(weapons.length,name);
  for (const weapon of weapons) assert.equal(cr02WeaponFamily(weapon),family,name);
}
const groups = new Map(vm.runInContext('cr02WeaponFamilies',context));
assert.equal(groups.get('sword'),'Swords (One-handed)');
assert.equal(groups.get('spear'),'Spears (One-handed)');
assert.equal(groups.get('greataxe'),'Greataxes (Two-handed)');
for (const w of available) {
  assert.ok(groups.has(cr02WeaponFamily(w)),w.name);
  if (w.name!=='Improvised farm tool') assert.notEqual(cr02WeaponFamily(w),'other',w.name);
}
const label = (name,kind='melee')=>context.cr02WeaponPresetLabel({kind,name});
assert.equal(label('Light sword, c&t'),'Light sword, Cut & Thrust (melee)');
assert.equal(label('Arming sword, cutting'),'Arming sword, Cut (melee)');
assert.equal(label('Long sword, cut & thrust'),'Longsword, Cut & Thrust (melee)');
assert.equal(label('Spear','charge'),'Spear (charge)');
assert.equal(label('Voulge (phalanx)','two-handed'),'Voulge (phalanx)');

for (const slot of ['primary','secondary']) {
  const html = vm.runInContext('weaponFields('+JSON.stringify(slot)+')',context);
  const [main,advanced] = html.split('<details class="full" data-weapon-options="'+slot+'">');
  assert.deepEqual([...main.matchAll(/name="([^"]+)"/g)].map(m=>m[1]),[slot+'Category',slot]);
  assert.match(advanced,/<summary>Advanced weapon options<\/summary>/);
  assert.deepEqual([...advanced.matchAll(/name="([^"]+)"/g)].map(m=>m[1]),
    ['Attack','Charge','Projectile','Type','Range','Ammo','Technique','Damage','Sound','Distance','Heat','Delay','Effect','Attributes'].map(suffix=>slot+suffix));
  assert.match(advanced,/data-weapon-attribute="ap"/);
  assert.match(advanced,/data-weapon-attribute="batter"/);
}

const weapons=cr02Options('infantry','Missile').weapons;
const input={
  category:'infantry',unitClass:'Missile',origin:'Western Europe',archetype:'Career Soldiers',
  quality:'Average Quality',grade:'Common Grade',drilling:'Regular Drilling',armor:'Unarmored',shield:'None',
  primary:weapons.find(w=>w.name==='Longbow').id,secondary:weapons.find(w=>w.name==='Knife').id,
  type:'test_unit',dictionary:'test_unit',soldierModel:'test',ownership:'england'
};
const {cr02Compute,cr02Edu,cr02WeaponTags}=context;
const base=cr02Compute(input);
const edited={...input,primaryType:'thrown',primaryAttack:'9',primaryRange:'170',primaryAmmo:'0',primaryHeat:'7',
  primaryDistance:'0',primaryAttributes:'bp, cleave_3',secondaryAttack:'3',secondaryCharge:'5',
  secondaryDelay:'20',secondaryHeat:'9',secondaryDistance:'22',secondaryTechnique:'melee_simple',
  secondaryDamage:'blunt',secondarySound:'mace',secondaryAttributes:'ap, spear_bonus_6, batter, hook_drag'};
const stats=cr02Compute(edited), out=cr02Edu(edited,stats);
assert.deepEqual(Array.from(out.errors),[]);
assert.equal(stats.heat,base.heat-base.primary.heat+7);
assert.match(out.text,/^stat_pri\s+9, 0, .*?, 170, 0, thrown,/m);
assert.match(out.text,/^stat_sec\s+3, 5, no, 0, 0, melee, melee_simple, blunt, mace, 20, 1$/m);
assert.match(out.text,/^stat_pri_attr\s+bp$/m);
assert.match(out.text,/^stat_sec_attr\s+ap, spear_bonus_6$/m);
assert.match(out.text,/^stat_charge_dist\s+0$/m);
assert.doesNotMatch(out.text,/cleave|batter|hook/);
assert.deepEqual(Array.from(out.unit.weapon_design.pri.custom_attributes),['cleave_3']);
assert.deepEqual(Array.from(out.unit.weapon_design.sec.custom_attributes),['batter','hook']);
assert.equal(out.unit.weapon_design.sec.charge_distance,22);
assert.equal(out.unit.weapon_design.sec.heat_modifier,9);
assert.equal(cr02Edu({...edited,primaryType:'melee'},stats).text,'');
assert.equal(cr02Edu({...edited,secondarySound:'bad,token'},stats).text,'');
assert.ok(cr02Compute({...edited,secondaryRange:'10',primaryAmmo:'1.2'}).errors.length>=2);
assert.equal(cr02WeaponTags({descriptor:'ap, mount_effect +4'},'').native.join(','),'ap,spear_bonus_4');
assert.equal(cr02WeaponTags({descriptor:'ap'},'no').native.length,0);
console.log('CR0.2 weapon families, advanced controls and slot exports passed');
