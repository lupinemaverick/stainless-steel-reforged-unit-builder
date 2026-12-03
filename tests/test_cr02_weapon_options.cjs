const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.join(__dirname,'../src',name),'utf8');
const system = read('system_builder.js');
const start = system.indexOf('function cr02WeaponFamily');
const end = system.indexOf('const formationFields',start);
assert.ok(start>=0 && end>start);
const context = vm.createContext({
  CR02_TABLES: require('../src/combat_v02_tables.json'),
  selectField: (name,label)=>'<label>'+label+'<select name="'+name+'"></select></label>',
  textField: (name,label)=>'<label>'+label+'<input name="'+name+'"></label>'
});
vm.runInContext(read('combat_v02.js')+'\n'+system.slice(start,end),context);
const {cr02Options,cr02WeaponFamily} = context;

const cases = {
  'Knife':'knife','Rapier':'sword_thrust','Arming sword, c&t':'sword_thrust',
  'Arming sword, cut':'sword_cut','Pollaxe':'poleaxe','Pike':'pike',
  'Axe (melee)':'axe','Axe (two-handed)':'longaxe',
  'Spear (melee)':'spear','Spear (two-handed)':'fighting_spear','Spear (charge)':'spear',
  'Voulge (phalanx)':'glaive','Billhook (phalanx)':'bill','Halberd (phalanx)':'halberd',
  'Improvised farm tool':'unclassified','Claymore':'greatsword','Estoc':'estoc',
  'Couched lance':'lance','Arming sword, cutting':'sword_cut','Horseman’s hammer':'pick',
  'Javelin':'thrown','War bow':'bow','Arbalest (steel crossbow)':'crossbow','Early cavalry pistol':'firearm'
};
for (const [name,family] of Object.entries(cases)) {
  const types = ['infantry','cavalry'].flatMap(category=>['Heavy','Spearman','Missile'].flatMap(unitClass=>
    cr02Options(category,unitClass,true).weapons));
  const weapons = types.filter(weapon=>name===weapon.name+' ('+weapon.kind+')' || name===weapon.name);
  assert.ok(weapons.length,name);
  for (const weapon of weapons) assert.equal(cr02WeaponFamily(weapon),family,name);
}

for (const slot of ['primary','secondary']) {
  const html = vm.runInContext('weaponFields('+JSON.stringify(slot)+')',context);
  const [main,advanced] = html.split('<details class="full">');
  assert.deepEqual([...main.matchAll(/name="([^"]+)"/g)].map(m=>m[1]),[slot+'Category',slot]);
  assert.match(advanced,/<summary>Advanced weapon options<\/summary>/);
  assert.deepEqual([...advanced.matchAll(/name="([^"]+)"/g)].map(m=>m[1]),
    ['Projectile','Effect','Technique','Damage','Sound'].map(suffix=>slot+suffix));
}
console.log('CR0.2 weapon families and advanced controls passed');
