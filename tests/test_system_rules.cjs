const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '../src');
const CR02_TABLES = require('../src/combat_v02_tables.json');
const CR02_REFERENCE = require('../src/combat_v02_reference.json');
const context = vm.createContext({CR02_TABLES,CR02_REFERENCE});
vm.runInContext(fs.readFileSync(path.join(root, 'combat_v02_reference.js'), 'utf8'), context);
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
assert.equal(skirmish.unitQuality, 'Average Quality');
assert.equal(skirmish.meleeQuality, 'Inferior Quality');
assert.equal(missile.primary.attack, 2);
assert.equal(missile.primary.range, 140);
assert.equal(missile.unitQuality, 'Average Quality');
assert.equal(missile.meleeQuality, 'Deficient Quality');
assert.equal(missile.primary.projectile, null); // Reject a synthesized ID missing from the RC2.0 reference.
assert.ok(Object.hasOwn(CR02_REFERENCE.projectiles,compute('Missile','War bow',{primaryProjectile:''}).primary.projectile));
assert.equal(compute('Missile','War bow',{quality:'Deficient Quality'}).meleeQuality,'Deficient Quality');

const foot = compute('Missile','Longbow', {category:'infantry', quality:'Exceptional Quality', grade:'Masterwork Grade'});
assert.equal(foot.primary.attack, 7);
assert.equal(foot.primary.range, 210);
assert.equal(foot.recruit, 1200);
assert.equal(foot.upkeep, 115);
const hybrid = compute('Missile','Longbow',{category:'infantry',isHybrid:true});
const archer = compute('Missile','Longbow',{category:'infantry'});
assert.equal(hybrid.training,'highly_trained');
assert.equal(hybrid.unitQuality,hybrid.meleeQuality);
assert.equal(hybrid.meleeQuality,'Average Quality');
assert.equal(hybrid.primary.ammo,Math.floor(archer.primary.ammo/2));
assert.equal(hybrid.recruit,1330);
const guard = compute('Heavy','Spear',{isGuard:true,discipline:'disciplined'});
const unguarded = compute('Heavy','Spear',{discipline:'disciplined'});
assert.equal(guard.defense,unguarded.defense+2);
assert.equal(guard.morale,unguarded.morale+1);
const mercenary = compute('Heavy','Spear',{isMercenary:true});
assert.equal(mercenary.recruit,1150);
assert.equal(mercenary.upkeep,133);
assert.ok(compute('Heavy','Heavy lance',{shield:'Heater'}).errors.length);
assert.ok(compute('Heavy','Braced lance',{mount:'fast pony'}).errors.length);
assert.equal(cr02Correct({attack:1, charge:0, defense:1, delay:-45, heat:0}).attack,4);

for (const category of ['infantry','cavalry']) for (const unitClass of ['Light','Heavy','Spearman','Skirmish','Missile']) {
  const options=cr02Options(category,unitClass);
  assert.ok(options.weapons.length);
  assert.equal(options.weapons.some(w=>w.kind==='ranged'),['Skirmish','Missile'].includes(unitClass));
  for (const weapon of options.weapons) {
    const unit=cr02Compute({...fields,category,unitClass,primary:weapon.id});
    if (weapon.kind==='ranged'){
      const auto=cr02Compute({...fields,category,unitClass,primary:weapon.id,primaryProjectile:''});
      assert.ok(Object.hasOwn(CR02_REFERENCE.projectiles,auto.primary.projectile),weapon.name);
    }
    for(const stat of ['attack','charge','defense','delay','heat','range','ammo']) {
      assert.ok(Number.isFinite(unit.primary[stat]), [category,unitClass,weapon.name,stat].join(' / '));
    }
  }
}
console.log('Combat Reforged 0.2 rules passed');

const royalBaseline = context.cr02Archetype('Royal Retinue');
assert.deepEqual(
  [royalBaseline.discipline,royalBaseline.quality,royalBaseline.grade,royalBaseline.drilling,royalBaseline.defense,royalBaseline.morale],
  ['disciplined','Exceptional Quality','Masterwork Grade','Extensive Drilling',2,'17']
);
const royal = compute('Light','Knife',{category:'infantry',archetype:'Royal Retinue',quality:'',grade:'',drilling:''});
assert.ok(royal.errors.includes('Royal Retinue requires the Command or Bodyguard subtype.'));
assert.ok(!royal.attributes.includes('command') && !royal.attributes.includes('general_unit'));
assert.equal(royal.meleeQuality,'Exceptional Quality');
assert.equal(royal.discipline,'disciplined');
assert.equal(royal.training,'highly_trained');
assert.equal(royal.baseMorale,17);
assert.ok(royal.attributes.includes('free_upkeep_unit'));
assert.ok(!royal.attributes.includes('knight'));
const sameGear = compute('Light','Knife',{category:'infantry',quality:royalBaseline.quality,grade:royalBaseline.grade,drilling:royalBaseline.drilling});
assert.equal(royal.defense-sameGear.defense,1); // +2 Retinue vs the Career Soldier's +1.
const royalCommand = compute('Light','Knife',{category:'infantry',archetype:'Royal Retinue',isCommand:true});
assert.deepEqual(Array.from(royalCommand.errors),[]);
assert.ok(royalCommand.attributes.includes('command') && !royalCommand.attributes.includes('general_unit'));
const mountedRoyal = compute('Heavy','Spear',{archetype:'Royal Retinue',isBodyguard:true});
assert.equal(mountedRoyal.upkeep,0);
assert.equal(compute('Heavy','Spear',{isBodyguard:true,isMercenary:true,grade:'Masterwork Grade',upkeep:'1234'}).upkeep,0);
assert.deepEqual(Array.from(mountedRoyal.errors),[]);
assert.ok(mountedRoyal.attributes.includes('knight') && mountedRoyal.attributes.includes('general_unit'));
assert.ok(!mountedRoyal.attributes.includes('command'));
const both = compute('Light','Knife',{category:'infantry',archetype:'Royal Retinue',isCommand:true,isBodyguard:true});
assert.ok(both.errors.includes('Select only one of the Command and Bodyguard subtypes.'));
assert.equal(context.cr02Archetype('Religious Order').quality,'Outstanding Quality');
const late = compute('Light','Knife',{category:'infantry',archetype:'Late Professionals',quality:'',grade:'',drilling:''});
assert.equal(late.baseMorale,12);
assert.equal(late.baseline.grade,'High Grade');
assert.equal(late.baseline.heat,-1);
assert.equal(context.cr02Archetype('Career Soldiers').heat,-1);
const levy = compute('Light','Knife',{category:'infantry',archetype:'Emergency Levies',quality:'',grade:'',drilling:''});
assert.equal(levy.recruit,500);
assert.equal(levy.training,'untrained');
assert.equal(levy.meleeQuality,'Inferior Quality');
console.log('Combat Reforged 0.2 archetype defaults passed');

const knight = compute('Heavy','Couched lance',{
  archetype:'Martial Nobility', quality:'', grade:'', drilling:'', armor:'Heavy Mail', shield:'Heater',
  mount:'heavy horse', mountRole:'', recruit:'', upkeep:''
});
assert.equal(knight.mountAsset.id,'heavy horse lancer');
assert.equal(knight.formation,'1.5, 4.4, 2.5, 6');
assert.equal(knight.speed,1.05);
assert.equal(knight.mass,1);
assert.equal(knight.mountMass,5.5);
assert.equal(knight.recruit,1277);
assert.equal(knight.upkeep,660);
const heavyWeapons = cr02Options('cavalry','Heavy').weapons;
const findWeapon = name => heavyWeapons.find(weapon => weapon.name===name).id;
const loadout = {mount:'heavy horse',mountRole:'Lancer',armor:'Heavy Mail',shield:'Heater'};
const lanceOnly = compute('Heavy','Couched lance',loadout);
for (const sidearm of ['Arming sword, cut & thrust','Horseman’s axe']) {
  const pair = compute('Heavy','Couched lance',{...loadout,secondary:findWeapon(sidearm)});
  assert.equal(pair.defenseWeapon,pair.secondary);
  assert.notEqual(pair.secondary.defense,lanceOnly.primary.defense);
  assert.equal(pair.defense,lanceOnly.defense-lanceOnly.primary.defense+pair.secondary.defense);
  assert.deepEqual(pair.primary,lanceOnly.primary);
  assert.equal(pair.shield,lanceOnly.shield);
  assert.equal(pair.arm,lanceOnly.arm);
}
assert.equal(lanceOnly.defenseWeapon,lanceOnly.primary);
const twoChargeWeapons = compute('Heavy','Couched lance',{...loadout,secondary:findWeapon('Couched light lance')});
assert.equal(twoChargeWeapons.defense,lanceOnly.defense);
const swordPrimary = compute('Heavy','Arming sword, cut & thrust',loadout);
assert.equal(compute('Heavy','Arming sword, cut & thrust',{...loadout,secondary:findWeapon('Horseman’s axe')}).defense,swordPrimary.defense);
const skirmishWeapons = cr02Options('cavalry','Skirmish').weapons;
const skirmishCharge = compute('Skirmish','Couched lance',loadout);
const skirmishChargeWithBow = compute('Skirmish','Couched lance',{...loadout,secondary:skirmishWeapons.find(w=>w.name==='War bow').id});
assert.equal(skirmishChargeWithBow.defense,skirmishCharge.defense);


const mountedArmorAgility = [
  [0, ['Partial Plate','Heavy Splint','Kataphract','Late Lamellar','Late Brigandine','Full Plate','Gothic Plate','Renaissance 3Q Plate']],
  [3, ['Unarmored']],
  [2, ['Leather','Gambeson','Leather Lamellar']],
  [1, ['Light Brigandine','Light Lamellar/Scale','Partial Light Mail','Light Mail','Buff Coat','Lamellar/Scale','Partial Heavy Mail','Heavy Mail','Brigandine','Splint, Coat of Plates','Heavy Lamellar/Scale','Heavy Brigandine','Breastplate','Renaissance Half Plate']],
];
for (const unitClass of ['Light','Spearman','Heavy','Skirmish','Missile']) {
  for (const [agility, armors] of mountedArmorAgility) for (const armor of armors) {
    const resolved = compute(unitClass,'Couched lance',{...loadout,armor});
    assert.equal(resolved.armorAgility,agility,`${unitClass} / ${armor}`);
  }
}
const jerusalem = compute('Heavy','Couched lance',{
  ...loadout,archetype:'Martial Nobility',quality:'Outstanding Quality',
  secondary:findWeapon('Arming sword, cutting')
});
assert.equal(jerusalem.defenseWeapon.defense,4);
assert.deepEqual([jerusalem.arm,jerusalem.defense,jerusalem.shield],[5,7,3]);
const kata = compute('Heavy','Couched lance',{
  ...loadout,armor:'Kataphract',archetype:'Martial Nobility',quality:'Outstanding Quality',
  secondary:findWeapon('Arming sword, cutting')
});
assert.equal(kata.defense,5); // Same sidearm and archetype, no Agility or inherent armor Defense Skill.

const invalidMount = compute('Heavy','Couched lance',{mount:'heavy horse',mountRole:'Lancer',mountId:'fake horse'});
assert.equal(invalidMount.mountAsset,undefined);
const brawlerProfiles = new Map([
  ['armored horse','armoured horse brawler'],
  ['barded horse','barded horse brawler'],
  ['early heavy horse','early heavy horse brawler'],
  ['eastern armored horse (ME)','eastern armoured horse brawler'],
  ['heavy horse','heavy horse brawler'],
  ['mamluk armored horse','mamluk armoured horse brawler'],
  ['russian barded horse','russian barded horse brawler']
]);
for (const [profile,id] of brawlerProfiles) {
  const variants = context.cr02MountVariants(profile);
  assert.equal(variants.filter(w=>w.id===id).length,1);
  assert.ok(!variants.some(w=>w.id.endsWith('horse brawler charger')));
  const chosen = context.cr02MountChoice(profile,'Brawler','Average Quality','normal',null,'Heavy');
  assert.equal(chosen.id,id);
  assert.equal(chosen.role,'Brawler');
  assert.equal(chosen.health,CR02_REFERENCE.mounts[id] ?? CR02_REFERENCE.mounts[id+' charger']);
}
const brawler = compute('Heavy','Couched lance',{...loadout,mount:'armored horse',mountRole:'Brawler'});
assert.equal(brawler.mountAsset.id,'armoured horse brawler');
assert.equal(brawler.mountHealth,3);
assert.equal(brawler.mountRole,'Brawler');
assert.equal(context.cr02MountVariants('french armored horse')[0].role,'Lancer');


const variants = weapons => weapons.filter(w=>w.name.endsWith(' (phalanx)'));
for (const unitClass of ['Light','Heavy','Spearman','Skirmish','Missile']) {
  assert.equal(variants(cr02Options('infantry',unitClass).weapons).length,0);
  assert.equal(variants(cr02Options('cavalry',unitClass,true).weapons).length,0);
  const eligible = variants(cr02Options('infantry',unitClass,true).weapons);
  assert.equal(eligible.length,4);
  for (const variant of eligible) {
    const foot = {...fields,category:'infantry',unitClass,primary:variant.id};
    const result = cr02Compute({...foot,isPhalanx:true});
    assert.equal(result.primary.name,variant.name);
    assert.equal(result.formationTypes,'square, phalanx');
    assert.equal(result.training,'highly_trained');
    assert.ok(cr02Compute(foot).errors.length);
    assert.ok(cr02Compute({...foot,category:'cavalry',isPhalanx:true}).errors.length);
  }
}
const fanatic = compute('Light','Knife',{category:'infantry',discipline:'normal',isFanatic:true});
assert.equal(fanatic.discipline,'normal');
assert.ok(compute('Light','Knife',{category:'infantry',isGarrison:true}).attributes.includes('free_upkeep_unit'));
