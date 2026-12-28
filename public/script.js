const $ = selector => document.querySelector(selector);
const dialog = $('dialog');
const form = $('form');
const submit = $('button[type=submit]');
let trips = [], destinations = [], ferries = [], passengers = [];
let selected, save, timer, loading = false;
const types = { car:'Легковой автомобиль', truck:'Грузовик', tractor:'Тягач с прицепом' };

const paths = {
  user:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0',
  pin:'M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  plus:'M12 4v16M4 12h16', close:'M5 5l14 14M19 5 5 19',
  list:'M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13',
  ship:'M5 13V6h14v7M9 6V3h6v3M5 18l-3-5 10-3 10 3-3 5M2 21q3 2 5 0t5 0 5 0 5 0M12 10v7',
  edit:'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
  remove:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  move:'M3 7h17l-4-4m5 14H4l4 4',
  cargo:'M12 2l10 5v10l-10 5-10-5V7zM2 7l10 5 10-5M12 12v10M7 5l10 5',
  car:'M3 11l3-7h12l3 7v7H3zM3 11h18M6 15h2m8 0h2M5 18v2m14-2v2'
};
function icon(key, size=19) {
  return `<i><svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg></i>`;
}
document.querySelectorAll('[data-icon]').forEach(el => el.outerHTML = icon(el.dataset.icon));

// Названия приходят от пользователей
function esc(value) {
  return String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
}
async function request(path, method='GET', body) {
  const response = await fetch('/api/' + path, {
    method, headers: {'Content-Type':'application/json'}, body: JSON.stringify(body)
  }).catch(() => { throw Error('Нет связи с сервером. Проверьте запуск Node.js.'); });
  if (response.status === 204) return;
  const data = await response.json();
  if (!response.ok) throw Error(data.error);
  return data;
}
function notify(text) {
  clearTimeout(timer);
  $('#toast').textContent = text;
  timer = setTimeout(() => $('#toast').textContent = '', 3500);
}
function button(action, label, symbol, id='', style='plain') {
  return `<button type="button" class="${style}" data-action="${action}" data-id="${id}" title="${label}" aria-label="${label}">${icon(symbol)}${label==='Удалить'?'':label}</button>`;
}
function meter(label, symbol, used, max, color) {
  const percent = max ? used / max * 100 : 0;
  return `<div class="meter" style="--color:${color}"><div class="line">${icon(symbol)}${label}<b>${used} / ${max}</b></div>
    <div class="track"><div style="width:${percent}%"></div></div></div>`;
}
// Номер для оператора постоянный, UUID остаётся ключом для запросов.
function numberOf(row) {
  return '№ ' + String(row.record_no).padStart(3, '0');
}
function byNumber(a,b) { return a.record_no - b.record_no; }

function copyLine(id) {
  return `<div class="uuid"><code>${esc(id)}</code><button type="button" class="plain" data-action="copy" data-id="${esc(id)}">Копировать</button></div>`;
}
function idInfo(id,title,units=false) {
  return `<details class="ident"><summary>${title}</summary>${copyLine(id)}
    ${units ? '<div class="units"></div>' : ''}</details>`;
}
// Запрашиваем длинный список ID только при раскрытии карточки.
document.addEventListener('toggle',async event=>{
  const section=event.target;
  if (!section.open || !section.matches('.ident')) return;
  const list=section.querySelector('.units');
  if (!list) return;
  list.textContent='Загрузка…';
  try {
    const ids=await request('passengers/'+section.querySelector('button').dataset.id+'/units');
    list.innerHTML='<b>Единицы · '+ids.length+'</b>'+ids.map(copyLine).join('');
  } catch(e) {list.textContent=e.message;}
},true);
function render() {
  $('#count').textContent = trips.length;
  $('#list').innerHTML = trips.map(t => `
    <button class="route" data-action="select" data-id="${t.id}" aria-pressed="${selected?.id===t.id}">
      <strong>${esc(t.destination_name)}</strong>
      <span class="meta">${icon('ship',16)}${esc(t.ferry_name)}<small>${numberOf(t)}</small></span>
    </button>`).join('') || `<div class="empty">${icon('ship',30)}<h3>Рейсов пока нет</h3><p>Здесь появятся созданные рейсы</p></div>`;
  const t = selected;
  if (!t) {
    $('#detail').innerHTML = `<div class="empty"><img src="/ferry.svg" alt="">
      <h2>Создайте первый рейс</h2><p>Выберите пункт назначения и паром, чтобы добавить автомобили и грузы.</p>
      ${button('trip','Создать рейс','plus','','primary')}</div>`;
    return;
  }
  $('#detail').innerHTML = `
    <div class="line"><h2>${esc(t.destination_name)}</h2><div class="actions">
      ${button('trip','Изменить','edit',t.id)}${button('deleteTrip','Удалить','remove',t.id,'plain danger')}</div></div>
    <div class="meta">${icon('ship')}Паром «${esc(t.ferry_name)}»</div><code>Рейс ${numberOf(t)}</code>${idInfo(t.id,'ID рейса')}
    <div class="meters">
      ${meter('Машиноместа','car',t.vehicle_used,t.vehicle_capacity,'#087f80')}
      ${meter('Грузовые ячейки','cargo',t.cargo_used,t.cargo_capacity,'#3377cf')}
    </div>
    <div class="line"><h3>Автомобили и грузы · ${passengers.reduce((sum,p)=>sum+p.quantity,0)} шт.</h3>${button('passenger','Добавить','plus','','primary')}</div>
    <div class="items">${passengers.map(p => `
      <div class="item">${icon(p.type==='cargo'?'cargo':'car',22)}
        <div><strong>${esc(p.name)}</strong> <span class="qty">${p.quantity} шт.</span><br><small>${types[p.vehicle_type] || 'Груз'} · ${loadText(p)}</small><code>Запись № ${String(p.position).padStart(3, '0')}</code>${idInfo(p.id,'ID карточки и единиц',true)}</div>
        <div class="actions">${button('passenger','Изменить','edit',p.id)}${button('move','Перенести','move',p.id)}
        ${button('deletePassenger','Удалить','remove',p.id,'plain danger')}</div>
      </div>`).join('') || '<div class="empty"><p>На этом рейсе пока нет автомобилей и грузов.</p></div>'}</div>`;
}

// После сохранения запрашиваем актуальные значения загрузки у сервера.
async function refresh(id=selected?.id) {
  loading = true;
  $('#warning').textContent = '';
  try {
    const [ts, ds, fs] = await Promise.all(['trips','destinations','ferries'].map(path => request(path)));
    ts.sort(byNumber);
    const current = ts.find(t => t.id===id) || ts[0];
    const ps = current ? await request('passengers?trip_id='+current.id) : [];
    trips=ts; destinations=ds; ferries=fs; selected=current; // Позиция пересчитывается только среди записей выбранного рейса.
    passengers = ps.sort(byNumber).map((row, index) => ({...row, position: index + 1}));
    render();
  } catch (e) {
    $('#warning').innerHTML = esc(e.message) + button('refresh','Обновить','list');
  } finally { loading=false; }
}
function select(label, key, options, value) {
  return `<label>${label}<select name="${key}" required>${options.map(([id,text]) =>
    `<option value="${id}" ${value===id?'selected':''}>${esc(text)}</option>`).join('')}</select></label>`;
}
const input = (label, value='') => `<label>${label}<input required maxlength="100" name="name" value="${esc(value)}"></label>`;
function modal(title, html, handler, caption='Сохранить') {
  $('#modalTitle').textContent = title;
  $('#fields').innerHTML = html;
  $('#error').textContent = '';
  submit.textContent = caption;
  submit.classList.toggle('danger',caption==='Удалить');
  save=handler;
  dialog.showModal();
  if (caption==='Удалить') $('footer [data-action=cancel]').focus();
  else $('#fields input, #fields select')?.focus();
}
function tripForm(t) {
  modal(t?'Изменить рейс':'Новый рейс',
    (t?`<code>Рейс ${numberOf(t)}</code>`:'') +
    select('Пункт назначения','destination_id',destinations.map(d=>[d.id,d.name]),t?.destination_id) +
    select('Паром','ferry_id',ferries.map(f=>[f.id,`${f.name} · мест: ${f.vehicle_capacity}, ячеек: ${f.cargo_capacity}`]),t?.ferry_id) +
    '<label id="direction" hidden><input type="checkbox" name="confirm"> Изменить пункт назначения для всех автомобилей и грузов этого рейса</label>',
    async data => {
      const row = await request(t?'trips/'+t.id:'trips', t?'PUT':'POST',{
        destination_id:Number(data.destination_id), ferry_id:Number(data.ferry_id),
        confirm_destination_from:data.confirm ? t.destination_id : undefined
      });
      return row.id;
    }, t?'Сохранить':'Создать рейс');
  const {destination_id,confirm}=form.elements;
  destination_id.onchange=()=>{
    const changed=Boolean(t && passengers.length && Number(destination_id.value)!==t.destination_id);
    $('#direction').hidden=!changed;
    confirm.checked=false;
    confirm.required=changed;
  };
  destination_id.onchange();
}
const cost = {car:1, truck:2, tractor:3};
function loadText(p) {
  return p.type === 'cargo' ? 'Ячеек: '+p.quantity : 'Машиномест: '+p.quantity*cost[p.vehicle_type];
}
function numeric(label, key, min, value='') {
  return `<label>${label}<input type="number" name="${key}" required step="1" min="${min}" max="2147483647" value="${value}"></label>`;
}
function ferryForm() {
  modal('Добавить паром', input('Название парома') +
    numeric('Машиноместа','vehicle_capacity',0) + numeric('Грузовые ячейки','cargo_capacity',0),
    async data => {
      await request('ferries','POST',{name:data.name,vehicle_capacity:Number(data.vehicle_capacity),
        cargo_capacity:Number(data.cargo_capacity)});
    },'Добавить');
}
function passengerForm(p) {
  modal(p?'Изменить запись':'Добавить груз или автомобиль',
    (p?`<code>Запись № ${String(p.position).padStart(3, '0')}</code>`:'') + input('Наименование',p?.name) +
    select('Что перевозим?','type',[['cargo','Груз'],['vehicle','Автомобиль']],p?.type) +
    select('Тип автомобиля','vehicle_type',Object.entries(types),p?.vehicle_type) +
    numeric('Количество, шт.','quantity',1,p?.quantity ?? 1) + '<p id="estimate" aria-live="polite"></p>',
    async data => {
      data.quantity=Number(data.quantity);
      if (data.type==='cargo') data.vehicle_type=null;
      await request(p?'passengers/'+p.id:'passengers',p?'PUT':'POST',{...data,trip_id:selected.id,revision:p?.revision});
    });
  const {type,vehicle_type,quantity} = form.elements;
  function estimate() {
    const cargo = type.value==='cargo';
    const unit = cargo ? 1 : cost[vehicle_type.value];
    // При изменении карточки старое количество освобождается.
    const previous = p?.type===type.value ? p.quantity*(cargo ? 1 : cost[p.vehicle_type]) : 0;
    const free = previous + (cargo ? selected.cargo_capacity-selected.cargo_used :
      selected.vehicle_capacity-selected.vehicle_used);
    const need = quantity.valueAsNumber*unit;
    const hint = $('#estimate');
    hint.classList.toggle('over',need>free);
    hint.textContent = quantity.validity.valid ?
      (cargo?'Грузовые ячейки':'Машиноместа') + ' · требуется ' + need + ', доступно ' + free +
      (need>free ? '. Не хватает: '+(need-free)+'.' : '') : 'Введите целое положительное количество.';
  }
  quantity.oninput = vehicle_type.onchange = estimate;
  type.onchange = () => {
    const isCargo = type.value === 'cargo';
    vehicle_type.parentElement.hidden = isCargo;
    vehicle_type.disabled = isCargo;
    estimate();
  };
  type.onchange();
}
function moveForm(p) {
  const targets=trips.filter(t=>t.id!==selected.id && t.destination_id===selected.destination_id);
  if (!targets.length) return notify('Нет другого рейса с тем же пунктом назначения. Перенос невозможен.');
  modal('Перенести на другой рейс',`<p>${esc(p.name)} · ${esc(selected.destination_name)} · в карточке ${p.quantity} шт.</p>` +
    select('Рейс с тем же пунктом назначения','trip_id',targets.map(t=>[t.id,numberOf(t)+' · '+t.ferry_name])) +
    numeric('Количество к переносу, шт.','quantity',1,p.quantity) +
    '<p id="estimate" aria-live="polite"></p>',
    async ({trip_id,quantity})=>{
      await request('passengers/'+p.id+'/move','PATCH',{
        source_id:selected.id,trip_id,quantity:Number(quantity),revision:p.revision
      });
      return trip_id;
    },'Перенести');
  const {trip_id,quantity}=form.elements;
  quantity.max=p.quantity;
  function estimate(){
    const t=targets.find(row=>row.id===trip_id.value);
    const cargo=p.type==='cargo';
    const free=cargo?t.cargo_capacity-t.cargo_used:t.vehicle_capacity-t.vehicle_used;
    const n=quantity.valueAsNumber;
    const needed=n*(cargo?1:cost[p.vehicle_type]);
    const hint=$('#estimate');
    hint.classList.toggle('over', !quantity.validity.valid || needed>free);
    hint.textContent=!quantity.validity.valid ? 'Выберите от 1 до '+p.quantity+' шт.' :
      (cargo?'Ячеек':'Машиномест')+' требуется '+needed+', свободно '+free+'. '+
      (needed>free?'Недостаточно места.':n===p.quantity?'Перенос всей карточки.':
        'На исходном рейсе останется '+(p.quantity-n)+' шт. Переносим последние единицы из списка ID.');
  }
  trip_id.onchange=quantity.oninput=estimate;
  estimate();
}
document.addEventListener('click', event => {
  const control=event.target.closest('[data-action]');
  if (!control || loading || submit.disabled) return;
  const {action,id}=control.dataset;
  const p=passengers.find(row=>row.id===id);
  switch(action) {
    case 'copy':
      navigator.clipboard.writeText(id).then(()=>notify('ID скопирован'))
        .catch(()=>notify('Выделите ID и скопируйте вручную'));
      break;
    case 'cancel': dialog.close(); break;
    case 'refresh': refresh(); break;
    case 'select': refresh(id); break;
    case 'ferry': ferryForm(); break;
    case 'destination':
      modal('Новый пункт назначения',input('Название пункта'),async data=>{
        await request('destinations','POST',data);
      },'Добавить');
      break;
    case 'trip': tripForm(id?selected:null); break;
    case 'passenger': passengerForm(p); break;
    case 'move': moveForm(p); break;
    case 'deleteTrip':
      modal('Удалить рейс?',`Рейс ${numberOf(selected)} в пункт «${esc(selected.destination_name)}» и все его карточки (${passengers.length}) будут удалены. Единиц в составе: ${passengers.reduce((sum,p)=>sum+p.quantity,0)}.`,
        async()=>{await request('trips/'+id,'DELETE');},'Удалить'); break;
    case 'deletePassenger':
      modal('Удалить запись?',`Удалить «${esc(p.name)}» (${p.quantity} шт.) из списка рейса?`,
        async()=>{await request(`passengers/${id}?source_id=${selected.id}&revision=${p.revision}`,'DELETE');},'Удалить'); break;
  }
});
dialog.oncancel = e=>{if(submit.disabled)e.preventDefault();};
form.onsubmit = async e=>{
  e.preventDefault();
  if (submit.disabled) return;
  submit.disabled=true;
  try {
    const id=await save(Object.fromEntries(new FormData(form)));
    dialog.close();
    notify(submit.textContent==='Удалить'?'Запись удалена':'Изменения сохранены');
    await refresh(id);
  } catch(error) {
    $('#error').textContent=error.message;
  } finally { submit.disabled=false; }
};
refresh();
