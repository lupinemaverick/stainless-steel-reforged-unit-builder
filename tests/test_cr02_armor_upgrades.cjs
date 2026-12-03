const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const tables = require('../src/combat_v02_tables.json');
const source = fs.readFileSync(path.join(__dirname,'../src/system_builder.js'),'utf8');
const armorUpgradeSource = source.slice(
  source.indexOf('function cr02ArmorUpgradeChoices('),
  source.indexOf('function cr02UpdateOptions(')
);
const makeNode = () => ({
  dataset:{}, children:[], listeners:{}, textContent:'',
  style:{values:{},setProperty(key,value){this.values[key]=value;}},
  append(...children) { this.children.push(...children); },
  replaceChildren(...children) { this.children=children; },
  querySelectorAll() { return this.children.map(label=>label.children[0]); },
  addEventListener(event,callback) { this.listeners[event]=callback; },
  setChecked(checked) { this.checked=checked; this.listeners.change(); }
});
const options = makeNode(), order = makeNode(), count = makeNode();
const selectors = {
  '[data-armor-upgrade-options]':options, '[data-armor-upgrade-order]':order,
  '[data-armor-upgrade-count]':count
};
const armorLevels = {value:'23, 11, 99'};
const armorModels = {value:'gothic_model, mail_model, custom_model'};
const context = vm.createContext({
  cr02Panel:{querySelector:()=>({querySelector:selector=>selectors[selector]})},
  crField:name=>({armorLevels,armorModels}[name]),
  document:{createElement:makeNode},
  renderCr02:()=>context.cr02RenderArmorUpgrades(tables[77])
});
vm.runInContext(armorUpgradeSource,context);
const getOption = value => options.querySelectorAll().find(option=>option.value===value);

for (const id of [40,48,58,68,77,91,105]) {
  const choices = context.cr02ArmorUpgradeChoices(tables[id]);
  assert.equal(choices.size,28);
  assert.deepEqual(Array.from(choices.get('19')),['Kataphract','Late Lamellar']);
  assert.deepEqual(Array.from(choices.get('22')),['Improved Metallurgy']);
}
context.renderCr02();
assert.deepEqual(options.querySelectorAll().map(node=>node.value),
  [...Array.from({length:28},(_,i)=>String(i)),'99']);
assert.deepEqual(options.style.values,{'--rows-2':15,'--rows-3':10});
assert.equal(armorLevels.value,'23, 11, 99','re-render preserves imported order');
assert.equal(getOption('99').checked,true,'unknown existing level remains selected');
assert.match(order.textContent,/23 · Gothic Plate → 11 · Heavy Mail → 99 · Existing level/);
getOption('99').setChecked(false);
assert.equal(armorLevels.value,'23, 11');
getOption('18').setChecked(true);
assert.equal(armorLevels.value,'23, 11, 18','new levels append rather than reshuffling any model associations');
context.cr02RenderArmorUpgrades(tables[40]);
assert.equal(getOption('18').checked,true);
assert.equal(armorModels.value,'gothic_model, mail_model, custom_model','the existing model field is not modified');
assert.equal(count.textContent,'(3 selected)');
console.log('CR0.2 armour upgrade selection and order passed');
