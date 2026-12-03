/* Combat Reforged 0.2 uses the Combat Reforged Bible's class-specific tables. */
const CR02_QUALITIES = CR02_TABLES[33].map(row => row[0]);
const CR02_GRADES = CR02_TABLES[34].map(row => row[0]);
const CR02_CLASSES = ['Light', 'Heavy', 'Spearman', 'Skirmish', 'Missile'];
const CR02_COLUMNS = {
  infantry: {Light:[36,37,0,38,39,40,41,42,43], Heavy:[36,37,0,38,39,40,41,42,43],
    Spearman:[44,45,0,46,47,48,49,50,51], Skirmish:[55,0,52,56,57,58,59,60,61,53],
    Missile:[65,0,62,66,67,68,69,70,71,63]},
  cavalry: {Light:[72,0,0,76,73,77,78,79,80,0,74,75,81,82],
    Skirmish:[86,0,83,90,87,91,92,93,94,84,88,89,95,96],
    Missile:[100,0,97,104,101,105,106,107,108,98,102,103,109,110]}
};
CR02_COLUMNS.cavalry.Heavy = CR02_COLUMNS.cavalry.Light;
CR02_COLUMNS.cavalry.Spearman = CR02_COLUMNS.cavalry.Light;

function cr02Number(value) {
  return Number(String(value ?? '').trim().replaceAll('−', '-').match(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)/)?.[0] || 0);
}

function cr02Lookup(table, name, column = 0, group = 0) {
  const rows = CR02_TABLES[table] || [];
  const index = rows.findIndex((row,i) => i>=group && row[column] === name);
  return index < 0 ? [] : cr02PresetRow(table,index);
}

function cr02PresetRow(table,index) {
  const row = CR02_TABLES[table][index];
  return typeof cr02EditedRow === 'function' ? cr02EditedRow(table,index,row) : row;
}

const CR02_ARCHETYPE_TABLES = {
  'Royal Retinue':3, 'Martial Nobility':4, 'Religious Order':5, 'Household Soldiers':6,
  'Late Professionals':7, 'Career Soldiers':8, 'Urban Militia':9, 'Rural Militia':10,
  'Warrior Levies':11, 'Emergency Levies':12
};

function cr02Archetype(name) {
  const table = CR02_ARCHETYPE_TABLES[name];
  const rows = CR02_TABLES[table] || [];
  const value = label => cr02Lookup(table,label)[1] || '';
  const modifier = (label,stat) => rows
    .filter(([key,text]) => key.startsWith(label) && text.endsWith(' '+stat))
    .reduce((total,[,text]) => total+cr02Number(text),0);
  const quality = value('Baseline Unit Quality');
  const attributeText = value('Baseline Attributes') || value('Other Attributes');
  return {
    quality:(quality === 'Elite' ? 'Outstanding' : quality || 'Average')+' Quality',
    grade:value('Baseline Equipment Grade') || 'Common Grade',
    drilling:value('Baseline Drilling') || 'Standard Drilling',
    discipline:value('Baseline Discipline').toLowerCase(),
    morale:value('Baseline Morale'),
    attack:modifier('Archetype ','Attack'),
    defense:modifier('Archetype ','Defense Skill'),
    moraleBonus:modifier('Archetype ','Morale'),
    heat:modifier('Archetype ','Heat'),
    recruit:cr02Number(value('Recruit cost')),
    freeUpkeep:/free_upkeep_unit/i.test(attributeText),
    mountedKnight:/knight/i.test(attributeText)
  };
}

function cr02Options(category, unitClass, isPhalanx = false) {
  const [melee,twoHanded,ranged,effects,modifiers,armor,armorMods,shields,shieldMods,rangedMods,charge,chargeMods,mounts,mountRoles] = CR02_COLUMNS[category][unitClass];
  const weapons = [[ranged,'ranged'],[melee,'melee'],[twoHanded,'two-handed'],[charge,'charge']].flatMap(([table,kind]) =>
    (CR02_TABLES[table] || []).map((row, index) => ({id:table+'-'+index, name:row[0], kind, row:cr02PresetRow(table,index)})))
    .filter(w=>!w.name.endsWith(' (phalanx)'));
  if (category==='infantry' && isPhalanx) {
    CR02_TABLES[45].forEach((row,index)=>{
      if (row[0].endsWith(' (phalanx)')) weapons.push({id:'45-'+index,name:row[0],kind:'two-handed',row:cr02PresetRow(45,index)});
    });
  }
  return {weapons,effects,modifiers,armor,armorMods,shields,shieldMods,rangedMods,chargeMods,mounts,mountRoles};
}

function cr02Correct(weapon) {
  const rules = CR02_TABLES[125];
  const apply = row => {
    if (!row) return false;
    for (const [key,col] of [['attack',1],['charge',2],['defense',3],['delay',4],['heat',5]]) {
      weapon[key] += cr02Number(row[col]);
    }
    return true;
  };
  apply(rules.find(row => row[0] === weapon.delay + ' delay?'));
  const adjustedDefense = apply(rules.find(row => row[0] === weapon.defense + ' defense?'));
  if (!adjustedDefense) apply(rules.slice(8,11).find(row => row[0] === weapon.attack + ' attack?'));
  apply(rules.slice(12).find(row => row[0] === weapon.attack + ' attack?'));
  weapon.attack = Math.max(1, weapon.attack);
  weapon.delay = Math.max(0, weapon.delay);
  return weapon;
}

const CR02_WEAPON_NUMBERS = [
  ['Attack','attack','Attack'], ['Charge','charge','Charge'],
  ['Range','range','Range',0], ['Ammo','ammo','Ammo',0],
  ['Distance','distance','Charge distance',0], ['Heat','heat','Weapon heat modifier'],
  ['Delay','delay','Attack delay (EDU units)',0]
];

function cr02WeaponOverrides(weapon, fields, slot, errors) {
  if (!weapon) return weapon;
  const result = {...weapon};
  for (const [suffix, key, label, minimum] of CR02_WEAPON_NUMBERS) {
    const value = fields[slot+suffix];
    if (value === undefined || value === '' || value === null) continue;
    const amount = Number(value);
    if (!/^[+-]?\d+$/.test(String(value)) || !Number.isSafeInteger(amount) || amount < (minimum ?? -Infinity)) {
      errors.push('Check '+slot+' weapon '+label.toLowerCase()+'.');
      continue;
    }
    if ((key==='range' || key==='ammo') && weapon.kind!=='ranged' && amount!==0) {
      errors.push('A ranged '+slot+' preset is required for nonzero '+label.toLowerCase()+'.');
      continue;
    }
    result[key] = amount;
  }
  return result;
}

function cr02Compute(fields) {
  const {category, unitClass, origin} = fields;
  const baseline = cr02Archetype(fields.archetype);
  const retinue = fields.archetype==='Royal Retinue';
  const commandAttribute = fields.isBodyguard ? 'general_unit' : fields.isCommand ? 'command' : '';
  const quality = fields.quality || baseline.quality, grade = fields.grade || baseline.grade;
  const drilling = fields.drilling || baseline.drilling;
  const mounted = category === 'cavalry';
  const phalanx = fields.isPhalanx && category==='infantry';
  const options = cr02Options(category, unitClass, phalanx);
  const primaryChoice = options.weapons.find(item=>item.id===fields.primary);
  const hybrid = fields.isHybrid && primaryChoice?.kind==='ranged' && !/javelin|pilum/i.test(primaryChoice.name);
  const guard = fields.isGuard && !retinue;
  const subtypeAttack = Number(Boolean(fields.isAggressive)) + (fields.isReckless?2:0) - Number(Boolean(guard));
  const subtypeDefense = (guard?2:0) - Number(Boolean(fields.isAggressive)) - (fields.isReckless?2:0);
  const downgrade = unitClass === 'Missile' ? 2 : unitClass === 'Skirmish' ? 1 : 0;
  const meleeQuality = CR02_QUALITIES[Math.min(CR02_QUALITIES.length - 1, CR02_QUALITIES.indexOf(quality) + (hybrid?0:downgrade))];
  const armor = cr02Lookup(options.armor, fields.armor);
  const shield = cr02Lookup(options.shields, fields.shield);
  const mount = cr02Lookup(options.mounts, fields.mount);
  const pony = /pony/.test(mount[0] || '');
  const mountVariants = mounted ? cr02MountVariants(fields.mount || '') : [];
  const preferredRole = pony ? 'All ponies' : fields.mountRole || mountVariants.find(variant=>variant.id===fields.mountId)?.role ||
    (primaryChoice?.kind==='ranged'?'HA/Javelin':primaryChoice?.kind==='charge'?'Lancer':'Charger');
  const mountRole = mountVariants.some(variant=>variant.role===preferredRole) ? preferredRole : mountVariants[0]?.role;
  const disciplineGuide = cr02Lookup(122,quality.replace(' Quality',''),0,fields.archetype==='Late Professionals'?0:7)[downgrade+1];
  const baseDiscipline = (fields.discipline ?? baseline.discipline) || (disciplineGuide || 'Normal').toLowerCase();
  const discipline = fields.isImpetuous ? 'impetuous' : (guard ? 'disciplined' : baseDiscipline);
  const derivedMount = mounted ? cr02MountChoice(fields.mount || '',mountRole,meleeQuality,discipline,
    commandAttribute,unitClass) : null;
  const mountAsset = fields.mountId ? mountVariants.find(variant=>variant.id===fields.mountId&&variant.role===mountRole) : derivedMount;
  const role = cr02Lookup(options.mountRoles,mountRole);
  const geographic = cr02Lookup(31,origin || 'Western Europe');
  const drillingRow = cr02Lookup(35,drilling);
  const training = hybrid || phalanx ? 'highly_trained' : drillingRow[1];
  const cost = cr02Lookup(34,grade);
  const budget = cr02CostDefaults(category,unitClass);
  const n = cr02Number;
  const input = (key,fallback) => fields[key]===undefined || fields[key]==='' ? fallback : n(fields[key]);
  const errors = [];
  if (fields.isPhalanx && !phalanx) errors.push('Phalanx is available to infantry only.');
  if (fields.isEngineer) errors.push('Engineer requires a siege unit.');
  if ([fields.primary,fields.secondary].some(id=>id && !options.weapons.some(w=>w.id===id))) {
    errors.push('Select weapons available to the current unit class and subtypes.');
  }
  if (fields.isCommand && fields.isBodyguard) errors.push('Select only one of the Command and Bodyguard subtypes.');
  else if (retinue && !commandAttribute) errors.push('Royal Retinue requires the Command or Bodyguard subtype.');
  const resolveWeapon = (id, projectile, effectName) => {
    const selected = options.weapons.find(item => item.id === id);
    if (!selected) return null;
    const {name, kind, row} = selected;
    if (kind === 'ranged') {
      const descriptor = row[5];
      const col = /Composite Bow Type/i.test(descriptor) ? 2 : /Simple Bow Type/i.test(descriptor) ? 1 :
        /javelin|pilum/i.test(name) ? 3 : /crossbow|arbalest/i.test(name) ? 4 : 5;
      const [range, attack] = (cr02Lookup(options.rangedMods, grade, 7)[col + 7] || '').split('/');
      const choices = cr02ProjectileChoices(name,quality,category,unitClass);
      const projectileId = projectile || choices[0];
      return {name, kind, attack:n(row[1])+baseline.attack+subtypeAttack+n(cr02Lookup(options.rangedMods, quality)[col])+n(attack),
        charge:0, defense:0, range:Math.max(0,n(row[2])+n(range)), ammo:hybrid&&!/javelin|pilum/i.test(name)?Math.floor(n(row[4])/2):n(row[4]), heat:n(row[3]), delay:0,
        projectile:choices.includes(projectileId)?projectileId:null, descriptor, animation:mounted ? row[6] : row[armor[6]?.startsWith('Slow')?6:armor[6]?.startsWith('Med')?7:8]};
    }
    const chargeWeapon = kind === 'charge';
    const group = !mounted && /spear|pike/i.test(name) ? 7 : 0;
    const modTable = chargeWeapon ? options.chargeMods : options.modifiers;
    const q = cr02Lookup(modTable, meleeQuality, 0, group);
    const g = cr02Lookup(modTable, grade, 6, group);
    const hasShield = !!shield.length && !/strapped to back/i.test(shield[0]);
    const gripCompatible = kind !== 'two-handed' && !/heavy lance/i.test(name);
    const effect = cr02Lookup(options.effects, chargeWeapon ? 'Mounted Charge w/ no shield' : '1H Melee w/ no shield');
    const unshielded = (!hasShield || !gripCompatible) && kind !== 'two-handed' && name !== 'Knife';
    const offhandDelay = gripCompatible ? n(shield[4]?.match(/Attack delay\s+([+-][\d.]+)/i)?.[1]) : 0;
    const heavyShield = /large round|kite/i.test(shield[0] || '');
    const halved = /defense halved/i.test(row[6] || '');
    const result = {
      name, kind, range:0, ammo:0, projectile:'no',
      attack:n(row[1])+n(q[1])+n(g[7])+baseline.attack+subtypeAttack+(unshielded?n(effect[1]):0)+(chargeWeapon?(heavyShield?-1:0):n(role[2])),
      charge:n(row[2])+n(g[8])+(mounted?n(q[2]):0)+(chargeWeapon?n(role[3]):0)+
        (mounted && (!chargeWeapon || /^(Spear|Non-couched)/i.test(name)) ? n(mount[6]) : 0),
      defense:Math.floor(((chargeWeapon?0:n(row[3]))+(!mounted?n(q[2]):0))/(halved?2:1)),
      delay:n(row[chargeWeapon?3:4])+n(q[3])+n(g[9])+offhandDelay+(unshielded?n(effect[4]):0),
      heat:n(row[chargeWeapon?4:5])+n(q[4])+n(g[10]),
      distance:chargeWeapon?n(row[5]):mounted?20:0, descriptor:row[6],
      animation:mounted?row[7]:row[armor[6]?.startsWith('Slow')?7:armor[6]?.startsWith('Med')?8:9]
    };
    const presetEffect = cr02Lookup(options.effects,effectName);
    for (const [stat,col] of [['attack',1],['charge',2],['defense',3],['delay',4],['heat',5]]) result[stat] += n(presetEffect[col]);
    if (chargeWeapon && pony && name !== 'Spear') errors.push('Ponies can charge with a spear only.');
    if (pony && /sword/i.test(name) && !/light sword/i.test(name)) errors.push('Ponies are limited to light swords.');
    if (/braced lance/i.test(name) && !/^(Full Plate|Gothic Plate)$/.test(armor[0] || '')) errors.push('Braced lances require starting Full Plate or Gothic Plate.');
    if (/heavy lance/i.test(name) && hasShield) errors.push('Heavy lances require an unshielded loadout.');
    return cr02Correct(result);
  };
  const weaponDefaults = {
    primary:resolveWeapon(fields.primary, fields.primaryProjectile, fields.primaryEffect),
    secondary:resolveWeapon(fields.secondary, fields.secondaryProjectile, fields.secondaryEffect)
  };
  const primary = cr02WeaponOverrides(weaponDefaults.primary, fields, 'primary', errors);
  const secondary = cr02WeaponOverrides(weaponDefaults.secondary, fields, 'secondary', errors);
  // A charge weapon stays primary for the attack; its melee sidearm governs Defense Skill.
  const defenseWeapon = primary?.kind === 'charge' && secondary?.kind === 'melee' ? secondary : primary;
  const effectiveShield = primary?.kind === 'two-handed' && !/strapped to back/i.test(shield[0] || '') ? [] : shield;
  const aq = cr02Lookup(options.armorMods, quality);
  const ag = cr02Lookup(options.armorMods, grade, 5);
  // Unarmored units have no physical armor to improve. Agility remains applicable.
  const riderArmor = n(armor[1]) ? Math.max(0,n(armor[3])+n(aq[1])+n(ag[6])) : 0;
  const arm = (mounted ? Math.round(0.67*riderArmor+n(mount[3])) : riderArmor) + (/Armor \+1/i.test(effectiveShield[4] || '')?1:0);
  const armorAgility = n(armor[7]);
  const defense = Math.max(0,baseline.defense+subtypeDefense+armorAgility+n(armor[3]?.match(/\+(\d+)\s*def/)?.[1])+n(aq[3])+n(ag[8])+n(defenseWeapon?.defense)+n(effectiveShield[2])+n(role[4]));
  const shieldValue = n(effectiveShield[1]);
  const shieldDefense = shieldValue ? Math.max(0,shieldValue+n(cr02Lookup(options.shieldMods, grade)[1])) : 0;
  const heat = baseline.heat+n(geographic[1])+n(armor[4])+n(aq[2])+n(ag[7])+n(effectiveShield[3])+n(mount[5])+n(role[7])+n(primary?.heat);
  const terrainCol = (mounted?5:2) + (/^Heavy/.test((mounted?mount[7]:armor[8])||'')?2:/^Med/.test((mounted?mount[7]:armor[8])||'')?1:0);
  const sizeColumn = mounted?1:unitClass==='Spearman'?(/pike/i.test(primary?.name || '')?4:3):unitClass==='Skirmish'?5:unitClass==='Missile'?6:2;
  const massBase = CR02_TABLES[113][Math.min(5,n(armor[9]))];
  const massModifier = name => n(cr02Lookup(114,name)[1]);
  const massMultiplier = primary?.kind === 'two-handed' ?
    (/spear|pike|halberd|billhook|voulge|swordstaff|poll/i.test(primary.name) ? 1.5 : 1.25) : 1;
  // RC2 cavalry EDU uses a rider mass of 1; horse mass belongs to descr_mount.
  const mass = mounted ? 1 : Math.max(0.1,n(massBase?.[1]) + massModifier(quality.replace(' Quality','')) +
    massModifier(unitClass+' game class') + massModifier((effectiveShield[0]||'')+' shield')) * massMultiplier;
  const mountMass = mounted ? n(mount[4])+n(role[6]) : null;
  const archetypeMorale = { 'Martial Nobility':'Feudal', 'Religious Order':'Religious Order', 'Urban Militia':'Urban Militia',
    'Rural Militia':'Rural Militia', 'Warrior Levies':'Warrior Levies', 'Emergency Levies':'Emergency Levies' };
  const moraleInput = fields.moraleBaseline ?? baseline.morale;
  const hasMoraleBaseline = moraleInput !== '';
  const baseMorale = hasMoraleBaseline ? n(moraleInput) : n(cr02Lookup(120,quality.replace(' Quality',''))[1]);
  // A fixed archetype starting morale already represents its archetype contribution.
  const archetypeMoraleBonus = hasMoraleBaseline ? 0 : baseline.moraleBonus || n(cr02Lookup(121,archetypeMorale[fields.archetype])[1]);
  const morale = Math.max(1,baseMorale+archetypeMoraleBonus+n(role[8])+
    n(cr02Lookup(121,unitClass+' game class')[1])+n(cr02Lookup(121,training+' Training')[1])+
    (guard && baseDiscipline==='disciplined'?1:0)+(fields.isReckless?1:0)+
    (fields.isFanatic && discipline==='disciplined'?n(cr02Lookup(121,'Fanatic subtype')[1]):0));
  const attributes = [];
  if (baseline.freeUpkeep || fields.isGarrison) attributes.push('free_upkeep_unit');
  if (baseline.mountedKnight && mounted) attributes.push('knight');
  if (commandAttribute) attributes.push(commandAttribute);
  const health = cr02Lookup(112,(mounted?'Cavalry':'Infantry')+' ('+unitClass+') class');
  const formationTable = mounted?119:116;
  const formationColumn = unitClass==='Spearman'?2:/crossbow|arbalest/i.test(primary?.name||'')?3:/javelin|pilum/i.test(primary?.name||'')?4:downgrade===1?5:downgrade===2?6:1;
  const formationRow = mounted ? cr02Lookup(formationTable, /javelin/i.test(primary?.name||'')?'Javelin':unitClass==='Heavy'?'Western Charge Heavy Cavalry':'Other') :
    cr02Lookup(formationTable,quality.replace(' Quality',''));
  const selectedFormation = formationRow[mounted?1:formationColumn] || '';
  const rawFormation = selectedFormation.includes(',') ? selectedFormation :
    (cr02Lookup(116,'Average')[formationColumn] || '');
  const drillingDelta = n(drillingRow[2]);
  const formation = rawFormation.includes(',') ? rawFormation.split(',').map(s=>+(n(s)+drillingDelta).toFixed(2)).join(', ') : '';
  const baseSpeed = mounted ? n(mount[2])+n(role[5]) : n(CR02_TABLES[115].find(r=>r[0]===armor[6])?.[2]);
  const speed = +(baseSpeed+n(effectiveShield[4]?.match(/mov_speed_mod\s+([+-][\d.]+)/)?.[1])).toFixed(2);
  return {primary,secondary,weaponDefaults,defenseWeapon,armorAgility,unitQuality:quality,meleeQuality,arm,defense,baseline,baseMorale,attributes,shield:shieldDefense,heat,terrain:geographic[terrainCol],speed,
    morale,discipline,training,formation,formationTypes:phalanx?'square, phalanx':'square',health:n(health[1]),mountAsset,mountRole,mountMass,budget,commandAttribute,
    mountHealth:mounted?input('mountHealth',mountAsset?.health):null,
    turns:input('turns',budget.turns),weaponCost:input('weaponCost',budget.weaponCost),armorCost:input('armorCost',budget.armorCost),customCost:input('customCost',budget.customCost),
    autoResolve:Math.max(0,n(health[2])-(CR02_QUALITIES.indexOf(quality)>=4?1:0)),
    size:n(cr02Lookup(111,fields.archetype)[sizeColumn]),mass:+mass.toFixed(4),mount:fields.mount,
    recruit:Math.round(input('recruit',budget.recruit)*(1+baseline.recruit/100)*(1+n(cost[1])/100)*(hybrid?1.33:1)*(fields.isMercenary?1.15:1)),
    upkeep:fields.isBodyguard ? 0 : Math.round(input('upkeep',budget.upkeep)*(1+n(cost[2])/100)*(fields.isMercenary?1.33:1)),errors};
}
