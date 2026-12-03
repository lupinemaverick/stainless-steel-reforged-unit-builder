const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.join(__dirname,'../src',name),'utf8');
const shared = read('reforged.js');
const catalog = read('attribute_reference.js');
const controls = read('unit_attribute_controls.js');
const builder = read('system_builder.js');
const context = vm.createContext({});
vm.runInContext(
  shared.slice(shared.indexOf('const NATIVE_WEAPON_TAGS'),shared.indexOf('function addFields'))+
  catalog.slice(0,catalog.indexOf('function definitionList'))+
  controls.slice(0,controls.indexOf('let hideForestOverride'))+
  builder.slice(builder.indexOf('const cr02UnitAttributeGroups'),builder.indexOf('const cr02UnitAttributesMarkup'))+
  builder.slice(builder.indexOf('function cr02AutomaticUnitAttributes'),builder.indexOf('function cr02RenderUnitAttributes')),
  context
);
const keys = Array.from(vm.runInContext('cr02UnitAttributeGroups.flatMap(([,keys])=>keys)',context));
assert.ok(keys.includes('hardy') && keys.includes('can_sap') && keys.includes('stakes'));
for (const excluded of ['general_unit','command','mercenary_unit','ap','rend_3','desert_raider']) assert.ok(!keys.includes(excluded),excluded);
const {cr02ToggleUnitAttribute,cr02NativeUnitAttributes,cr02AutomaticUnitAttributes} = context;
const toggled = cr02ToggleUnitAttribute('legacy_mod_token, ap, rend_3, Hardy','hardy',false);
assert.equal(toggled,'legacy_mod_token, ap, rend_3');
assert.equal(cr02ToggleUnitAttribute(toggled,'hardy',true),'legacy_mod_token, ap, rend_3, hardy');
assert.deepEqual(Array.from(cr02NativeUnitAttributes('legacy_mod_token, hardy, area, AP, spear_bonus_14, cleave_3, hook, anti-cavalry_5, forest_ambusher, lock_morale')),['legacy_mod_token','hardy']);
assert.deepEqual(Array.from(cr02AutomaticUnitAttributes({isMercenary:true,category:'infantry',unitClass:'Missile'},{attributes:['free_upkeep_unit','general_unit']})),['free_upkeep_unit','general_unit','mercenary_unit','start_not_skirmishing']);
assert.deepEqual(Array.from(cr02AutomaticUnitAttributes({category:'infantry',unitClass:'Spearman'},{attributes:[]})),['frighten_mounted']);
console.log('CR0.2 unit attribute choices and native export passed');
