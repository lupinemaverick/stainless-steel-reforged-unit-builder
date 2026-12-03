/* Start with IDs observed in the RC2.0 base EDU, with the CR0.2 Brawler naming override. */
const CR02_MOUNT_ROLES = {ha:'HA/Javelin', lancer:'Lancer', charger:'Charger', brawler:'Brawler'};
const CR02_PROJECTILE_QUALITIES = ['exceptional','elite','superior','average','militia','peasant_militia','peasant'];

function cr02MountVariants(profile) {
  const base = ({
    'cataphract horse':'cataphract armoured horse',
    'eastern armored horse (ME)':'eastern armoured horse'
  })[profile] || profile.replace('armored','armoured');
  const mounts = CR02_REFERENCE.mounts;
  const names = new Map();
  for (const [sourceId,health] of Object.entries(mounts)) {
    const id = sourceId.replace(/ horse brawler charger$/, ' horse brawler');
    // If the renamed ID already exists, keep that mount's recorded hit points.
    names.set(id, mounts[id] ?? health);
  }
  return [...names].flatMap(([id,health])=>{
    if (id === base) return [{id,health,role:/pony/.test(base)?'All ponies':'None',animation:''}];
    if (!id.startsWith(base+' ')) return [];
    const suffix = id.slice(base.length+1).toLowerCase().split(' ');
    if (!suffix.every(key=>Object.hasOwn(CR02_MOUNT_ROLES,key))) return [];
    return [{id,health,role:CR02_MOUNT_ROLES[suffix.at(-1)],animation:CR02_MOUNT_ROLES[suffix[0]]}];
  });
}

function cr02MountChoice(profile, role, meleeQuality, discipline, retinueRole, unitClass) {
  const choices = cr02MountVariants(profile).filter(variant=>variant.role===role);
  const order = ['Lancer','Charger','Brawler'];
  const index = order.indexOf(role);
  const shift = Number(['Exceptional Quality','Outstanding Quality'].includes(meleeQuality)) + Number(discipline==='impetuous') -
    Number(retinueRole==='general_unit') - Number(['Light','Spearman'].includes(unitClass));
  const animation = index<0 ? role : order[Math.max(0,Math.min(2,index+shift))];
  return choices.find(variant=>variant.animation===animation) || choices[0];
}

function cr02ProjectileChoices(name, quality, category, unitClass) {
  const family = ({
    'Short bow':'arrow', 'War bow':'war_arrow', 'Longbow':'longbow_arrow', 'Composite bow':'composite_arrow',
    'Wooden crossbow':'light_crossbow_bolt', 'Light crossbow':'light_crossbow_bolt', 'Composite crossbow':'crossbow_bolt',
    'Heavy composite crossbow':'heavy_crossbow_bolt', 'Pavise crossbow':'heavy_crossbow_bolt',
    'Steel crossbow':'steel_crossbow_bolt', 'Pavise steel crossbow':'steel_crossbow_bolt', 'Arbalest (steel crossbow)':'steel_crossbow_bolt',
    'Javelin':'javelin','Pilum':'javelin','Handgonne':'hand_gun_bullet','Pavise handgonne':'hand_gun_bullet',
    'Early arquebus':'early_arquebus_bullet','Arquebus':'arquebus_bullet','Late arquebus':'late_arquebus_bullet',
    'Turkish musket':'caliver_bullet','Caliver':'caliver_bullet','Heavy musket':'musket_bullet',
    'Early cavalry pistol':'early_pistol_bullet','Cavalry pistol':'pistol_bullet','Camel gun':'camel_gun_bullet'
  })[name];
  if (!family) return [];
  const rank = CR02_QUALITIES.indexOf(quality);
  const choices = Object.keys(CR02_REFERENCE.projectiles).flatMap(id=>{
    // Prefix matching is exact so arrow cannot accidentally match a composite arrow.
    const tail = id.match(/^(peasant_militia|exceptional|elite|superior|average|militia|peasant)_(mounted_)?(missile_)?(.+)$/);
    if (!tail || tail[4]!==family) return [];
    const score = Math.abs(CR02_PROJECTILE_QUALITIES.indexOf(tail[1])-rank) +
      (Boolean(tail[2])!==(category==='cavalry')?10:0) +
      (/_?arrow$/.test(family) && Boolean(tail[3])!==(unitClass==='Missile')?5:0);
    return [{id,score}];
  });
  return choices.sort((a,b)=>a.score-b.score).map(choice=>choice.id);
}

function cr02CostDefaults(category, unitClass) {
  return CR02_REFERENCE.costs[category+':'+(unitClass==='Spearman'?'spearmen':unitClass.toLowerCase())];
}
