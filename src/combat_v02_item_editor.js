/* CR0.2-only numeric preset overrides; baseline Bible tables and stable IDs remain intact. */
const CR02_EDITOR_KEY = 'ssr-cr02-item-overrides-v1';
const CR02_EDITOR_GROUPS = [
  [0,'Melee weapons',[[1,'Attack',0],[2,'Charge',0],[3,'Defense Skill',0],[4,'Attack delay',0],[5,'Heat']]],
  [1,'Two-handed weapons',[[1,'Attack',0],[2,'Charge',0],[3,'Defense Skill',0],[4,'Attack delay',0],[5,'Heat']]],
  [2,'Ranged weapons',[[1,'Attack',0],[2,'Range',0],[3,'Heat'],[4,'Ammunition',0]]],
  [10,'Charge weapons',[[1,'Attack',0],[2,'Charge',0],[3,'Attack delay',0],[4,'Heat'],[5,'Charge distance',0]]],
  [5,'Armour presets',[[3,'Armour',0],[4,'Heat'],[7,'Agility bonus']]],
  [7,'Shields and offhand',[[1,'Shield',0],[2,'Defense Skill'],[3,'Heat']]],
  [12,'Mount profiles',[[2,'Speed modifier',0.01,0.01],[3,'Armour'],[4,'Mass',0.01,0.01],[5,'Heat'],[6,'Secondary charge modifier']]]
];
let cr02OverrideData = Object.create(null);

function cr02PresetFieldDefinitions(table) {
  for (const classes of Object.values(CR02_COLUMNS)) {
    for (const columns of Object.values(classes)) {
      const group = CR02_EDITOR_GROUPS.find(([col])=>columns[col]===table);
      if (group && table) return group[2];
    }
  }
  return [];
}
function cr02PresetFields(table,index) {
  const row=CR02_TABLES[table]?.[index];
  // Upgrade-only rows, fixed special armours, and shield-state sentinels aren't stat presets.
  if (!row || (row[1]==='' && /^(?:Average over|Round fractions)/.test(row[0])) ||
      /^(Kataphract|Strapped to back|Improved Metallurgy|Advanced Metallurgy|Greater Armor Thickness)$/.test(row[0])) return [];
  return cr02PresetFieldDefinitions(table).filter(([col]) => {
    if (col===3 && row[0]==='Unarmored') return false;
    return row[col] === '' || /^[+−-]?\d+(?:\.\d+)?(?:\s*\+\d+\s*def|\s+.*)?$/.test(row[col]);
  });
}
function cr02ValidatePresetOverrides(data) {
  if (!data || typeof data!=='object' || Array.isArray(data)) throw Error('Choose a CR0.2 item preset backup.');
  const result=Object.create(null);
  for (const [id, values] of Object.entries(data)) {
    const match=/^([1-9]\d*)-(0|[1-9]\d*)$/.exec(id);
    if (!match || !values || typeof values!=='object' || Array.isArray(values)) throw Error('Invalid preset: '+id);
    const [,table,index]=match.map(Number);
    const fields=cr02PresetFields(table,index);
    if (!fields.length) throw Error('Unknown or fixed preset: '+id);
    const accepted = Object.create(null);
    for (const [column, value] of Object.entries(values)) {
      if (!/^[1-9]\d*$/.test(column)) throw Error('Invalid stat column: '+column);
      const field=fields.find(([col])=>col===Number(column));
      if (!field || typeof value!=='number' || !Number.isFinite(value) || value<(field[2]??-Infinity) ||
          (!field[3] && !Number.isSafeInteger(value))) throw Error('Invalid stat value for '+id);
      accepted[column]=value;
    }
    if (Object.keys(accepted).length) result[id]=accepted;
  }
  return result;
}
function cr02EditedRow(table,index,row) {
  const override=cr02OverrideData[table+'-'+index];
  if (!override) return row;
  const updated=row.slice();
  for (const [column,value] of Object.entries(override)) {
    const suffix=String(row[column]).replace(/^[+−-]?\d+(?:\.\d+)?/,'');
    updated[column]=String(value)+suffix;
  }
  return updated;
}

function mountCr02ItemEditor() {
  const panel=document.createElement('div');
  panel.id='tab-cr02-editor';
  panel.className='tab-panel';
  panel.hidden=true;
  panel.innerHTML=`
    <h2>Combat Reforged 0.2 Item Editor</h2>
    <p class="hint">Tune base stats on existing CR0.2 items. Changes are shared by classes that use the same table and apply to both weapon slots. Overrides are saved in this browser separately from CR0.1; export an item backup to move them to another browser. New presets and rule-table edits are not supported here.</p>
    <div class="grid editor-form">
      <label>Unit category<select name="editorCategory"><option value="infantry">Infantry</option><option value="cavalry">Cavalry</option></select></label>
      <label>Unit class<select name="editorClass"></select></label>
      <label>Item group<select name="editorGroup"></select></label>
      <label>Preset<select name="editorPreset"></select></label>
    </div>
    <form>
      <div class="grid editor-form cr02-editor-fields"></div>
      <div class="editor-actions">
        <button type="submit">Save item</button>
        <button type="button" class="secondary" data-editor="reset">Restore selected default</button>
        <button type="button" class="ghost" data-editor="export">Export item overrides</button>
        <button type="button" class="ghost" data-editor="choose-file">Import item overrides</button>
        <input type="file" accept=".json,application/json" data-editor="import" hidden>
      </div>
    </form>
    <p class="editor-status" role="status"></p>`;
  document.getElementById('tab-editor').after(panel);
  const get=name=>panel.querySelector('[name="'+name+'"]');
  const category=get('editorCategory'), unitClass=get('editorClass'), group=get('editorGroup'), preset=get('editorPreset');
  const form=panel.querySelector('form'), fieldBox=panel.querySelector('.cr02-editor-fields');
  const status=panel.querySelector('[role="status"]');
  const current=()=>preset.value.split('-').map(Number);
  const setStatus=(message, error=false)=>{status.textContent=message; status.classList.toggle('err',error);};
  try {cr02OverrideData=cr02ValidatePresetOverrides(JSON.parse(localStorage.getItem(CR02_EDITOR_KEY)||'{}'));}
  catch {setStatus('Could not load the saved item overrides. Built-in defaults are active.',true);}
  setOptions(unitClass,CR02_CLASSES.map(name=>[name,name]));
  function updateFields() {
    const [table,index]=current();
    const row=CR02_TABLES[table]?.[index];
    const rules=cr02PresetFields(table,index);
    fieldBox.replaceChildren(...rules.map(([col,label,min,step])=>{
      const wrapper=document.createElement('label'), input=document.createElement('input');
      input.type='number'; input.step=step||1; input.name=String(col);
      if (min!==undefined) input.min=min;
      const baseline=cr02Number(row[col]);
      input.placeholder='Default: '+baseline;
      input.value=cr02OverrideData[preset.value]?.[col]??'';
      wrapper.append(label,input);
      return wrapper;
    }));
    panel.querySelector('[data-editor="reset"]').disabled=!cr02OverrideData[preset.value];
  }
  function updatePresets() {
    const table=Number(group.value);
    setOptions(preset,(CR02_TABLES[table]||[]).flatMap(([name],index)=>cr02PresetFields(table,index).length?
      [[table+'-'+index,name+(cr02OverrideData[table+'-'+index]?' (edited)':'')]]:[]));
    updateFields();
  }
  function updateGroups() {
    const columns=CR02_COLUMNS[category.value][unitClass.value];
    setOptions(group,CR02_EDITOR_GROUPS.filter(([col])=>columns[col]).map(([col,title])=>[String(columns[col]),title]));
    updatePresets();
  }
  function persist(overrides) {
    const validated=cr02ValidatePresetOverrides(overrides);
    localStorage.setItem(CR02_EDITOR_KEY,JSON.stringify(validated));
    cr02OverrideData=validated;
    updatePresets();
  }
  category.addEventListener('change',updateGroups);
  unitClass.addEventListener('change',updateGroups);
  group.addEventListener('change',updatePresets);
  preset.addEventListener('change',updateFields);
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const values=Object.fromEntries([...new FormData(form)].filter(([,value])=>value!=='').map(([col,value])=>[col,Number(value)]));
    try {persist({...cr02OverrideData,[preset.value]:values});setStatus('Saved. This preset now uses these base stats in CR0.2.');}
    catch(error) {setStatus(error.message,true);}
  });
  panel.querySelector('[data-editor="reset"]').addEventListener('click',()=>{
    const replacement={...cr02OverrideData};
    delete replacement[preset.value];
    try {persist(replacement);setStatus('Restored the selected preset to Bible defaults.');}
    catch(error) {setStatus(error.message,true);}
  });
  panel.querySelector('[data-editor="export"]').addEventListener('click',()=>{
    const link=document.createElement('a');
    link.download='cr02-item-overrides.json';
    const url=URL.createObjectURL(new Blob([JSON.stringify({format:CR02_EDITOR_KEY,overrides:cr02OverrideData},null,2)],{type:'application/json'}));
    link.href=url; link.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  const fileInput=panel.querySelector('[data-editor="import"]');
  panel.querySelector('[data-editor="choose-file"]').addEventListener('click',()=>fileInput.click());
  fileInput.addEventListener('change',async()=>{
    try {
      if (!fileInput.files[0]) return;
      const payload=JSON.parse(await fileInput.files[0].text());
      if (payload.format!==CR02_EDITOR_KEY) throw Error('Choose an item override backup exported from CR0.2.');
      const additional=cr02ValidatePresetOverrides(payload.overrides);
      persist({...cr02OverrideData,...additional});
      setStatus('Imported item overrides. Matching presets were updated.');
    } catch(error) {setStatus(error.message,true);}
    finally {fileInput.value='';}
  });
  updateGroups();
  return panel;
}
