const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const CR02_TABLES = require('../src/combat_v02_tables.json');
const CR02_REFERENCE = require('../src/combat_v02_reference.json');
const scope=vm.createContext({CR02_TABLES,CR02_REFERENCE});
for(const file of ['combat_v02_reference.js','combat_v02.js','combat_v02_item_editor.js']) {
  vm.runInContext(fs.readFileSync(new URL('../src/'+file,'file://'+__filename),'utf8'),scope);
}

const fields = {category:'cavalry',unitClass:'Heavy',archetype:'Martial Nobility',
  primary:scope.cr02Options('cavalry','Heavy').weapons.find(w=>w.name==='Couched lance').id,
  secondary:scope.cr02Options('cavalry','Heavy').weapons.find(w=>w.name==='Arming sword, cutting').id,
  quality:'Outstanding Quality',grade:'Common Grade',armor:'Heavy Mail',shield:'Heater',
  mount:'heavy horse',mountRole:'Lancer',origin:'Western Europe'};
const id=(table,name)=>table+'-'+CR02_TABLES[table].findIndex(row=>row[0]===name);
const setOverrides=data=>{scope.data=data;vm.runInContext('cr02OverrideData=cr02ValidatePresetOverrides(data)',scope);};
const base=scope.cr02Compute(fields);
assert.equal(base.defense,7);
assert.equal(base.shield,3);
const armorId=id(77,'Heavy Mail'), shieldId=id(79,'Heater'), mountId=id(81,'heavy horse');
const baseArmor=CR02_TABLES[77][Number(armorId.split('-')[1])].slice();
setOverrides({
  [fields.primary]:{2:50},
  [armorId]:{3:12,7:3},
  [shieldId]:{1:9},
  [mountId]:{4:9}
});
const tuned=scope.cr02Compute(fields);
assert.equal(tuned.primary.charge,base.primary.charge+37);
assert.equal(tuned.defense,base.defense+2); // Preserve the inherent +1def suffix.
assert.equal(tuned.arm,base.arm+4);
assert.equal(tuned.shield,9);
assert.equal(tuned.mountMass,base.mountMass+4);
assert.deepEqual(CR02_TABLES[77][Number(armorId.split('-')[1])],baseArmor);
assert.throws(()=>setOverrides({[id(77,'Kataphract')]:{7:8}}),/fixed preset/);
assert.throws(()=>setOverrides({[fields.primary]:{2:-5}}),/stat value/);
assert.throws(()=>setOverrides({[shieldId]:{1:'9'}}),/stat value/);
setOverrides({});
assert.deepEqual(scope.cr02Compute(fields),base);
console.log('CR0.2 item overrides affect the calculator without changing built-ins');
