const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '../src');
const CR02_TABLES = require('../src/combat_v02_tables.json');
const context = vm.createContext({CR02_TABLES});
vm.runInContext(fs.readFileSync(path.join(root, 'combat_v02.js'), 'utf8'), context);
const {cr02Options, cr02Compute, cr02Correct} = context;

const fields = {
  category: 'cavalry', unitClass: 'Skirmish', quality: 'Average Quality', grade: 'Common Grade',
  drilling: 'Standard Drilling', origin: 'Western Europe', armor: 'Unarmored', shield: 'None',
  mount: 'eastern horse', mountRole: 'HA/Javelin', archetype: 'Career Soldiers',
  recruit: '1000', upkeep: '100', primaryProjectile: 'average_mounted_war_arrow'
};
function compute(unitClass, primary, overrides = {}) {
  const input = {...fields, unitClass, ...overrides};
  input.primary = cr02Options(input.category, unitClass).weapons.find(w => w.name === primary).id;
  return cr02Compute(input);
}
const skirmish = compute('Skirmish', 'War bow');
const missile = compute('Missile', 'War bow', {primaryProjectile:'average_mounted_missile_war_arrow'});
assert.equal(skirmish.primary.attack, 3);
assert.equal(skirmish.primary.range, 80);
assert.equal(skirmish.meleeQuality, 'Inferior Quality');
assert.equal(missile.primary.attack, 2);
assert.equal(missile.primary.range, 140);
assert.equal(missile.meleeQuality, 'Deficient Quality');
assert.equal(missile.primary.projectile, 'average_mounted_missile_war_arrow');
assert.equal(compute('Missile','War bow',{quality:'Deficient Quality'}).meleeQuality,'Deficient Quality');

const foot = compute('Missile','Longbow', {category:'infantry', quality:'Exceptional Quality', grade:'Masterwork Grade'});
assert.equal(foot.primary.attack, 7);
assert.equal(foot.primary.range, 210);
assert.equal(foot.recruit, 1200);
assert.equal(foot.upkeep, 115);
assert.ok(compute('Heavy','Heavy lance',{shield:'Heater'}).errors.length);
assert.ok(compute('Heavy','Braced lance',{mount:'fast pony'}).errors.length);
assert.equal(cr02Correct({attack:1, charge:0, defense:1, delay:-45, heat:0}).attack,4);

for (const category of ['infantry','cavalry']) for (const unitClass of ['Light','Heavy','Spearman','Skirmish','Missile']) {
  const options=cr02Options(category,unitClass);
  assert.ok(options.weapons.length);
  assert.equal(options.weapons.some(w=>w.kind==='ranged'),['Skirmish','Missile'].includes(unitClass));
  for (const weapon of options.weapons) {
    const unit=cr02Compute({...fields,category,unitClass,primary:weapon.id});
    for(const stat of ['attack','charge','defense','delay','heat','range','ammo']) {
      assert.ok(Number.isFinite(unit.primary[stat]), [category,unitClass,weapon.name,stat].join(' / '));
    }
  }
}
console.log('Combat Reforged 0.2 rules passed');
