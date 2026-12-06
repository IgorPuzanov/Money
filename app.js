'use strict';
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app'), dialog = $('#dialog');
const icons = {home:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',ops:'<path d="M5 6h14M5 12h14M5 18h14"/><circle cx="3" cy="6" r=".4"/><circle cx="3" cy="12" r=".4"/><circle cx="3" cy="18" r=".4"/>',cats:'<path d="M3 5h8l2 2h8v12H3z"/>',cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',pay:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/>',docs:'<path d="M5 3h10l4 4v14H5zM14 3v6h5M8 12h8m-8 4h8"/>',plus:'<path d="M12 5v14M5 12h14"/>',camera:'<path d="M3 7h5l2-3h4l2 3h5v13H3z"/><circle cx="12" cy="13" r="4"/>',in:'<path d="M7 7l10 10m-8 0h8V9"/>',out:'<path d="M7 17 17 7m-8 0h8v8"/>',wallet:'<path d="M20 8V5H4v14h16v-4m0-7h-6v7h6z"/>',left:'<path d="m15 5-7 7 7 7"/>',right:'<path d="m9 5 7 7-7 7"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>'};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icons[name] || icons.cats}</svg>`;
const esc = value => String(value ?? '').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const pad = n => String(n).padStart(2,'0');
const dateKey = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parseDay = s => {const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d);};
const today = () => dateKey(new Date());
const monthKey = d => dateKey(d).slice(0,7);
const shiftDay = (d,n) => new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
const dateLabel = (s, options={day:'numeric',month:'short',year:'numeric'}) => new Intl.DateTimeFormat('ru',options).format(parseDay(s));
const months = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
const shortMonths = ['Янв','Фев','Мар','Апр','Май','Июн','Июл','Авг','Сен','Окт','Ноя','Дек'];
const money = n => new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',minimumFractionDigits:n%100 ? 2 : 0,maximumFractionDigits:2}).format(n/100);
const cents = value => Math.round(Number(String(value).trim().replace(/\s/g,'').replace(',','.'))*100);
const uid = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const docTypes = {receipt:'Чек',order:'Скриншот заказа',salary:'Расчётный листок',utility:'Квитанция ЖКУ'};
const navigation = [['home','Обзор','home'],['operations','Операции','ops'],['categories','Категории','cats'],['calendar','Календарь','cal'],['payments','Платежи','pay'],['loans','Кредиты','wallet'],['reminders','Напоминания','pay'],['archive','Документы','docs']];
const key = 'my-wallet-v1';
let data;
try {data=JSON.parse(localStorage.getItem(key));} catch {data=null;}
data=migrateCategoryDefaults(data??{categories:[],tx:[],payments:[],notified:{}});
let mode='month', periodMonth=monthKey(new Date()), year=new Date().getFullYear();
let from=`${periodMonth}-01`, to=today(), calendarMonth=periodMonth, chosenDay=today(), rankMode='out', opFilter='all', archiveFilter='all', categoryYear=year;
let toastTimer, archiveGeneration=0, ocrLoader, previewUrl;
function save(){try {localStorage.setItem(key,JSON.stringify(data));return true;}catch{toast('Браузер не сохранил изменения. Проверьте доступное место и настройки.');return false;}}
function toast(message){const n=$('#toast');n.textContent=message;n.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>n.classList.remove('show'),4200);}
function finish(message){if(!save())return;dialog.close();render();toast(message);}
function route(){const [name,id]=location.hash.slice(1).split('/');return {name:navigation.some(x=>x[0]===name)||name==='category'||name==='loan'?name:'home',id};}
function go(name){location.hash=name;}
const cat = id => data.categories.find(c=>c.id===id);
const match = t => mode==='year' ? t.date.startsWith(String(year)) : mode==='custom' ? t.date>=from && t.date<=to : t.date.startsWith(periodMonth);
const byDate = xs => [...xs].sort((a,b)=>b.date.localeCompare(a.date)||String(b.created||'').localeCompare(String(a.created||'')));
const sum = (xs,type) => xs.filter(t=>t.type===type).reduce((a,t)=>a+t.amount,0);
const shortMoney = n => n>=10000000 ? `${Math.round(n/100000)} тыс.` : n>=100000 ? `${Math.round(n/100000)} тыс.` : money(n);
const btn = (text, action, style='', ico='', extra='') => `<button type="button" class="btn ${style}" data-act="${action}" ${extra}>${ico?icon(ico):''}${text}</button>`;
const empty = text => `<p class="empty">${text}</p>`;
const option = (value,label,selected) => `<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(label)}</option>`;
const active = (label,action,on) => `<button class="pill ${on?'active':''}" type="button" data-act="${action}" aria-pressed="${on}">${label}</button>`;
const formField = (name,label,markup) => `<label class="field"><span>${label}</span>${markup}</label>`;
const textInput = (name,value='',attrs='') => `<input name="${name}" value="${esc(value)}" ${attrs}>`;
const field = (name,label,value='',attrs='') => formField(name,label,textInput(name,value,attrs));
const selectField = (name,label,options) => formField(name,label,`<select name="${name}">${options}</select>`);
const header = (title,subtitle='',actions='',headingControl='') => `<header class="top"><div><div class="date">${dateLabel(today(),{day:'numeric',month:'long',weekday:'long'})}</div><div class="heading-line"><h1>${title}</h1>${headingControl}</div>${subtitle?`<p class="sub">${subtitle}</p>`:''}</div><div class="actions">${actions}</div></header>`;
const addButton = () => btn('Добавить операцию','operation','primary','plus');
function periodBar(){return `<div class="toolbar"><div class="tabs" aria-label="Период">${[['month','Месяц'],['year','Год'],['custom','Период']].map(([id,label])=>active(label,`mode-${id}`,mode===id)).join('')}</div><div class="actions">${mode==='month'?`<input aria-label="Месяц отчёта" id="period-month" type="month" value="${periodMonth}">`:mode==='year'?`<input class="date-input" aria-label="Год отчёта" id="period-year" type="number" min="1900" max="2200" value="${year}">`:`<input aria-label="Начало периода" id="from" type="date" value="${from}"><input aria-label="Конец периода" id="to" type="date" value="${to}">`}</div></div>`;}
function summary(xs){const income=sum(xs,'in'),expense=sum(xs,'out');return `<div class="summary">${[[income-expense,'Итог за период','Доходы за вычетом расходов','wallet','hero'],[income,'Доходы','Поступления за период','in',''],[expense,'Расходы','Траты за период','out','']].map(([n,title,sub,i,cl])=>`<section class="stat ${cl}"><div class="stat-label"><span class="stat-icon ${i}">${icon(i)}</span>${title}</div><strong class="${i==='in'?'inc':i==='out'?'exp':''}">${money(n)}</strong><small>${sub}</small></section>`).join('')}</div>`;}
function chartDays(xs){
  const start=mode==='year'?new Date(year,0,1):parseDay(mode==='custom'?from:periodMonth+'-01');
  const end=mode==='year'?new Date(year,11,31):mode==='custom'?parseDay(to):new Date(start.getFullYear(),start.getMonth()+1,0);
  const totals=new Map();
  for(const tx of xs){
    if(!totals.has(tx.date))totals.set(tx.date,{in:0,out:0});
    totals.get(tx.date)[tx.type]+=tx.amount;
  }
  const days=[];
  let peak=0;
  for(let date=start;date<=end;date=shiftDay(date,1)){
    const key=dateKey(date), amounts=totals.get(key)??{in:0,out:0};
    days.push({key,inc:amounts.in,out:amounts.out});
    peak=Math.max(peak,amounts.in,amounts.out);
  }
  return {days,peak};
}
const chartDate=new Intl.DateTimeFormat('ru',{day:'2-digit',month:'2-digit'});
let longChart=null;
function dayChartBar({key,inc,out},max){
  const label=chartDate.format(parseDay(key));
  const description=esc(dateLabel(key)+': доходы '+money(inc)+', расходы '+money(out));
  return `<button class="chart-day" type="button" data-act="chart-day" data-date="${key}" aria-label="${description}" title="${description}"><span class="barcol"><span class="bar in-fill" style="height:${100*inc/max}%"></span><span class="bar out-fill" style="height:${100*out/max}%"></span></span><span class="chart-day-label" aria-hidden="true">${label}</span></button>`;
}
function updateLongChart(scroller){
  if(!longChart)return;
  const columns=$('.chart-days',scroller);
  const width=3.5*parseFloat(getComputedStyle(document.documentElement).fontSize);
  const start=Math.max(0,Math.floor(scroller.scrollLeft/width)-4);
  const end=Math.min(longChart.days.length,start+Math.ceil(scroller.clientWidth/width)+10);
  if(start===longChart.start&&end===longChart.end)return;
  const focus=columns.contains(document.activeElement)?document.activeElement.dataset.date:null;
  if(focus&&longChart.days.slice(start,end).every(day=>day.key!==focus))scroller.focus({preventScroll:true});
  longChart.start=start;
  longChart.end=end;
  columns.innerHTML=`<span aria-hidden="true" style="flex:0 0 ${start*width}px"></span>`+
    longChart.days.slice(start,end).map(day=>dayChartBar(day,longChart.max)).join('')+
    `<span aria-hidden="true" style="flex:0 0 ${(longChart.days.length-end)*width}px"></span>`;
  if(focus)columns.querySelector(`[data-date="${focus}"]`)?.focus({preventScroll:true});
}
function chart(xs){
  const {days,peak}=chartDays(xs);
  const step=peak?10**Math.floor(Math.log10(peak))/2:100000;
  const max=peak?Math.ceil(peak/step)*step:step;
  longChart=days.length>800?{days,max,start:-1,end:-1}:null;
  const bars=longChart?'':days.map(day=>dayChartBar(day,max)).join('');
  return `<section class="panel"><div class="panel-head"><div><h2>Движение денег</h2><div class="legend"><span><i class="dot in-fill"></i>Доходы</span><span><i class="dot out-fill"></i>Расходы</span></div></div></div><div class="chart-wrap daily-chart"><div class="scale" aria-hidden="true">${[1,.75,.5,.25,0].map(v=>`<span>${shortMoney(Math.round(max*v))}</span>`).join('')}</div><div class="chart-scroll" tabindex="0" role="region" aria-label="График по дням"><div class="chart-days">${bars}</div></div></div></section>`;
}
function showChartDay(date){
  const xs=data.tx.filter(t=>t.date===date);
  const income=sum(xs,'in'),expense=sum(xs,'out');
  modal(dateLabel(date),`<dl class="chart-day-totals"><div><dt>Доходы</dt><dd class="inc">${money(income)}</dd></div><div><dt>Расходы</dt><dd class="exp">${money(expense)}</dd></div><div><dt>Разница</dt><dd>${money(income-expense)}</dd></div></dl>${txRows(xs)}`);
}
function ranking(xs){const all=data.categories.filter(c=>c.type===rankMode).map(c=>({...c,n:xs.filter(t=>t.cat===c.id).reduce((a,t)=>a+t.amount,0)})).filter(c=>c.n).sort((a,b)=>b.n-a.n);return `<section class="panel"><div class="panel-head"><div><h2>По категориям</h2><p class="sub">${rankMode==='out'?'Куда уходят деньги':'Откуда приходят деньги'}</p></div></div><div class="tabs tabs-list">${active('Расходы','rank-out',rankMode==='out')}${active('Доходы','rank-in',rankMode==='in')}</div><div class="rank">${all.map(c=>`<button type="button" class="rank-row" data-act="open-category" data-id="${esc(c.id)}"><span class="rank-label"><span class="rank-name">${esc(c.name)}</span><span>${money(c.n)}</span></span><span class="rank-track" style="display:block"><i class="${rankMode==='out'?'out-fill':'in-fill'}" style="width:${100*c.n/all[0].n}%"></i></span></button>`).join('')||empty('В этом периоде пока нет записей.')}</div></section>`;}
function txRows(xs){return `<div class="rows">${byDate(xs).map(t=>`<button class="row" type="button" data-act="transaction-details" data-id="${esc(t.id)}"><span class="row-main"><span class="stat-icon ${t.type}">${icon(t.type)}</span><span class="row-label"><b>${esc(t.note||cat(t.cat)?.name||'Операция')}</b><small>${esc(cat(t.cat)?.name||'')} · ${dateLabel(t.date)}${t.doc?' · Документ':''}</small></span></span><span class="amount ${t.type==='in'?'inc':'exp'}">${t.type==='in'?'+':'−'}${money(t.amount)}</span></button>`).join('')||empty('Пока нет операций.')}</div>`;}
function home(){const xs=data.tx.filter(match);return `${header('Обзор','Доходы, расходы и регулярные платежи',btn('Фото чека','upload','','camera')+addButton(),`<button class="btn theme-toggle" type="button" data-theme-toggle aria-label="Тёмная тема" aria-pressed="false"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path class="theme-moon" d="M20.8 14.3A9 9 0 0 1 9.7 3.2 9 9 0 1 0 20.8 14.3Z"/><g class="theme-sun"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></g></svg></button>`+noticeButton())}${periodBar()}${summary(xs)}<div class="grid">${chart(xs)}${ranking(xs)}</div><div class="grid block"><section class="panel"><div class="panel-head"><h2>Последние операции</h2>${btn('Все операции','open-operations','small quiet')}</div>${txRows(byDate(xs).slice(0,5))}</section><section class="panel"><div class="panel-head"><h2>Ближайшие платежи</h2>${btn('Все','open-payments','small quiet')}</div>${payRows(occurrences().slice(0,3),true)}</section></div>`;}
function operations(){const xs=data.tx.filter(match).filter(t=>opFilter==='all'||t.type===opFilter);return `${header('Операции','Все поступления и траты за выбранный период',btn('Фото чека','upload','','camera')+addButton())}${periodBar()}<section class="panel"><div class="tabs tabs-list">${[['all','Все'],['in','Доходы'],['out','Расходы']].map(([id,name])=>active(name,`ops-${id}`,opFilter===id)).join('')}</div>${txRows(xs)}</section>`;}
function categories(){
  const xs=data.tx.filter(match);
  return `${header('Категории','Откройте категорию, чтобы посмотреть суммы по месяцам.',btn('Добавить категорию','category-form','primary','plus'))}${periodBar()}<div class="toolbar">${field('category-search','Поиск по категориям','','type="search" autocomplete="off"')}</div>
    ${[['in','Доходы'],['out','Расходы']].map(([type,label])=> `<section class="panel block"><div class="panel-head"><h2>${label}</h2></div>${categoryCards(type,xs)}</section>`).join('')}`;
}
function categoryPage(c){if(!c)return `${header('Категория')} ${empty('Категория недоступна.')}`;const xs=data.tx.filter(t=>t.cat===c.id&&t.date.startsWith(String(categoryYear)));return `${header(esc(c.name),c.type==='in'?'Категория доходов':'Категория расходов',btn('К списку','open-categories')+btn('Изменить','category-form','', '', `data-id="${esc(c.id)}"`)+btn('Добавить запись','operation','primary','plus',`data-cat="${esc(c.id)}"`))}<section class="panel"><div class="panel-head"><div><h2>За ${categoryYear} год: ${money(sum(xs,c.type))}</h2></div><input aria-label="Год категории" id="category-year" type="number" min="1900" max="2200" value="${categoryYear}" style="width:92px"></div><div class="month-list">${months.map((m,i)=>`<button class="month-item" type="button" data-act="category-month" data-id="${esc(c.id)}" data-month="${pad(i+1)}">${m}<b>${money(sum(xs.filter(t=>Number(t.date.slice(5,7))===i+1),c.type))}</b></button>`).join('')}</div></section><section class="panel block"><div class="panel-head"><h2>Записи за год</h2></div>${txRows(xs)}</section>`;}
function calendar(){const first=parseDay(`${calendarMonth}-01`), count=new Date(first.getFullYear(),first.getMonth()+1,0).getDate(), offset=(first.getDay()+6)%7, xs=data.tx;const allDates=Array.from({length:count},(_,i)=>dateKey(shiftDay(first,i)));const planned=occurrences(first,1), extras=calendarNoticeItems(calendarMonth), marked=new Set(extras.map(item=>item.date));return `${header('Календарь','Операции и платежи по дням',btn('Добавить операцию','operation','primary','plus',`data-date="${chosenDay}"`))}<div class="grid"><section class="panel"><div class="panel-head"><h2>${months[first.getMonth()]} ${first.getFullYear()}</h2><div class="buttons">${btn('','cal-prev','small','left','aria-label="Предыдущий месяц"')}${btn('','cal-next','small','right','aria-label="Следующий месяц"')}</div></div><div class="calendar">${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(x=>`<span class="weekday">${x}</span>`).join('')}${'<span></span>'.repeat(offset)}${allDates.map((d,i)=>{const day=xs.filter(t=>t.date===d),inc=sum(day,'in'),exp=sum(day,'out'),due=planned.some(p=>p.date===d);return `<button class="day" type="button" data-act="cal-day" data-date="${d}" aria-pressed="${d===chosenDay}">${i+1}${exp?`<small class="exp">−${money(exp)}</small>`:''}${inc?`<small class="inc">+${money(inc)}</small>`:''}${due?'<small>Платёж</small>':marked.has(d)?'<small>Напоминание</small>':''}</button>`;}).join('')}</div></section><section class="panel"><div class="panel-head"><h2>${dateLabel(chosenDay,{day:'numeric',month:'long'})}</h2></div>${txRows(xs.filter(t=>t.date===chosenDay))}${planned.some(p=>p.date===chosenDay)?`<h3>По плану</h3>${payRows(planned.filter(p=>p.date===chosenDay),true)}`:''}${noticeRows(extras.filter(item=>item.date===chosenDay))}</section></div>`;}
function dueDate(p,reference){const y=reference.getFullYear(),m=reference.getMonth();return dateKey(new Date(y,m,Math.min(p.day,new Date(y,m+1,0).getDate())));}
function scheduledPaymentDate(payment){
  const since=payment.start&&payment.start>today()?payment.start:today();
  const earliest=parseDay(since),plan={day:payment.day??earliest.getDate()};
  const sameMonth=dueDate(plan,earliest);
  if(sameMonth>=since&&!data.tx.some(item=>item.payment===payment.id&&item.occurrence===sameMonth))return sameMonth;
  return dueDate(plan,new Date(earliest.getFullYear(),earliest.getMonth()+1,1));
}
function occurrences(reference=new Date(),count=2){const plans=data.payments, scheduled=[];for(let i=0;i<count;i++){const m=new Date(reference.getFullYear(),reference.getMonth()+i,1);for(const p of plans){const date=dueDate(p,m);if(date>=p.start&&!data.tx.some(t=>t.payment===p.id&&t.occurrence===date))scheduled.push({...p,date});}}return scheduled.sort((a,b)=>a.date.localeCompare(b.date));}
function payRows(xs,brief=false){return `<div class="rows">${xs.map(p=>`<div class="row"><div class="row-main"><span class="stat-icon out">${icon('pay')}</span><span class="row-label"><b>${esc(p.name)}</b><small>${dateLabel(p.date,{day:'numeric',month:'long'})}${p.address?' · '+esc(p.address):''}${p.date<today()?' · Просрочен':''}</small></span></div><div class="buttons"><span class="amount">${money(p.amount)}</span>${brief?'':btn('Оплатил','pay-mark','small','','data-id="'+esc(p.id)+'" data-date="'+p.date+'"')}</div></div>`).join('')||empty('Нет запланированных платежей.')}</div>`;}
function payments(){const plans=data.payments;return `${header('Платежи','Кредиты, квартплата и другие ежемесячные платежи',btn('Справочники','doc-directory')+btn('Добавить платёж','payment-form','primary','plus'))}<div class="grid"><section class="panel"><div class="panel-head"><h2>К оплате</h2></div>${payRows(occurrences())}</section><section class="panel"><div class="panel-head"><h2>Напоминания</h2></div><p class="sub">Приложение показывает напоминания, когда оно открыто. Импортируйте файл .ics в календарь телефона или компьютера, чтобы получать их и при закрытом приложении. После изменения платежа календарную запись надо обновить.</p><div class="actions block">${btn('Скачать для календаря','export-cal')}${'Notification' in window?btn('Разрешить уведомления','notify'):''}</div></section></div><section class="panel block"><h2>Регулярные платежи</h2><div class="rows">${plans.map(p=>`<div class="row"><div class="row-label"><b>${esc(p.name)}</b><small>${p.day}-е число · напомнить за ${p.lead} дн.${p.address?' · '+esc(p.address):''}</small></div><div class="buttons"><span class="amount">${money(p.amount)}</span>${btn('Изменить','payment-form','small','','data-id="'+esc(p.id)+'"')}</div></div>`).join('')||empty('Добавьте кредит, квартплату или другой регулярный платёж.')}</div></section>${plannedLoanPayments()}`;}
let dbPromise;
function db(){return dbPromise ||= new Promise((resolve,reject)=>{const r=indexedDB.open('my-wallet-documents-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('documents',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function docs(action,...args){const database=await db();return new Promise((resolve,reject)=>{const tx=database.transaction('documents',action==='get'||action==='getAll'?'readonly':'readwrite');const req=tx.objectStore('documents')[action](...args);tx.oncomplete=()=>resolve(req.result);tx.onabort=tx.onerror=()=>reject(tx.error);});}
function archive(){if(archiveFilter!=='all'&&!documentOptions('kind').some(item=>item.id===archiveFilter&&!item.archived))archiveFilter='all';return `${header('Документы','Фото чеков, расчётные листки и квитанции ЖКУ',btn('Справочники','doc-directory')+btn('Загрузить документ','upload','primary','camera'))}<section class="panel"><div class="tabs tabs-list">${[['all','Все'],...documentOptions('kind').filter(item=>!item.archived).map(item=>[item.id,item.name])].map(([id,label])=>active(esc(label),`archive-${id}`,archiveFilter===id)).join('')}</div><div id="archive-items" aria-live="polite">${empty('Загрузка документов…')}</div><p class="note">Оригиналы хранятся в этом браузере. Очистка данных сайта удалит и архив.</p></section>`;}
async function fillArchive(){const generation=++archiveGeneration;try{const list=(await docs('getAll')).sort((a,b)=>b.date.localeCompare(a.date));const target=$('#archive-items');if(!target||generation!==archiveGeneration)return;target.innerHTML=`<div class="rows">${list.filter(d=>archiveFilter==='all'||d.kind===archiveFilter).map(d=>`<button type="button" class="row" data-act="document-view" data-id="${esc(d.id)}"><span class="row-main"><span class="stat-icon">${icon('docs')}</span><span class="row-label"><b>${esc(d.title)}</b><small>${esc(documentLabel(d,'kind'))} · ${dateLabel(d.date)}${documentLabel(d,'source')?' · ' + esc(documentLabel(d,'source')):''}${data.tx.some(t=>t.doc===d.id)?' · Привязан к операции':''}</small></span></span>${d.amount?`<span class="amount">${money(d.amount)}</span>`:''}</button>`).join('')||empty('В этом разделе пока нет документов.')}</div>`;}catch{if($('#archive-items'))$('#archive-items').textContent='Архив недоступен в этом браузере.';}}
function render(){const {name,id}=route();$('#nav').innerHTML=navigation.map(([page,label,i])=>`<a href="#${page}" class="navlink" ${page===name||page==='categories'&&name==='category'||page==='loans'&&name==='loan'?'aria-current="page"':''}>${icon(i)}${label}</a>`).join('');const views={home,operations,categories,calendar,payments,archive,loans:loanList,reminders:reminderList,loan:()=>loanDetails((data.loans??[]).find(item=>item.id===id)),category:()=>categoryPage(cat(id))};app.innerHTML=`${views[name]()}`;if(name==='archive')void fillArchive();if(name==='home'&&longChart){const scroller=$('.daily-chart .chart-scroll');updateLongChart(scroller);scroller.addEventListener('scroll',()=>updateLongChart(scroller),{passive:true});}}
function modal(title,html){dialog.innerHTML=`<div class="dialog-title"><h2>${title}</h2><button type="button" class="close" data-act="close" aria-label="Закрыть">×</button></div>${html}`;if(!dialog.open)dialog.showModal();queueMicrotask(()=>dialog.querySelector('input:not([type=hidden]),select,textarea')?.focus());}
function replace(items,obj){const i=items.findIndex(x=>x.id===obj.id);if(i===-1)items.push(obj);else items[i]=obj;}
function formButtons(label,extra=''){return `<div class="form-actions">${extra}${btn('Отмена','close')}<button class="btn primary" type="submit">${label}</button></div>`;}
const catOptions = (type,selected='') => option('','Выберите категорию',selected)+data.categories.filter(c=>c.type===type&&(!c.archived||c.id===selected)).map(c=>option(c.id,c.name,selected)).join('');
function inlineCategory(){
  return `<details><summary>+ Добавить категорию</summary>${field('newCategory','Название новой категории','','maxlength="70"')}</details>`;
}
function formCategory(v,type){
  const name=v.newCategory.trim();
  if(!name)return cat(v.cat)?.type===type?v.cat:null;
  const existing=data.categories.find(item=>item.type===type&&normalizedCategory(item.name)===normalizedCategory(name));
  if(existing)return existing.archived?null:existing.id;
  const id=uid();
  data.categories.push({id,name,type});
  return id;
}
function operationForm(pref={}){const type=pref.type||cat(pref.cat)?.type||'out';modal(pref.id?'Изменить операцию':'Добавить операцию',`<form id="op-form"><input type="hidden" name="reminder" value="${esc(pref.reminder||'')}"><input type="hidden" name="reminderDue" value="${esc(pref.reminderDue||'')}"><input type="hidden" name="id" value="${esc(pref.id||'')}"><input type="hidden" name="payment" value="${esc(pref.payment||'')}"><input type="hidden" name="occurrence" value="${esc(pref.occurrence||'')}"><input type="hidden" name="doc" value="${esc(pref.doc||'')}"><div class="frow">${selectField('type','Тип',option('out','Расход',type)+option('in','Доход',type))}${selectField('cat','Категория',catOptions(type,pref.cat))}</div>${inlineCategory()}<div class="frow">${field('amount','Сумма, ₽',pref.amount?pref.amount/100:'','inputmode="decimal" required placeholder="0,00"')}${field('date','Дата',pref.date||today(),'type="date" required min="1900-01-01" max="2200-12-31"')}</div>${field('note','Описание',pref.note||'','maxlength="160" placeholder="Например, заправка"')}${pref.doc?'<p class="note">Документ будет связан с операцией.</p>':''}${linkedReminderFields(associatedReminder('operation',pref.id),pref.date||today())}${formButtons('Сохранить операцию',pref.id?btn('Удалить','tx-delete','danger','',`data-id="${esc(pref.id)}"`):'')}</form>`);}
function paymentForm(p={}){modal(p.id?'Изменить платёж':'Добавить ежемесячный платёж',`<form id="pay-form"><input type="hidden" name="id" value="${esc(p.id||'')}">${directoryNameField('paymentName','name',p.name,true)}${selectField('cat','Категория',catOptions('out',p.cat))}${inlineCategory()}${field('address','Адрес или получатель',p.address,'maxlength="160" placeholder="Город, улица, дом или название банка"')}<div class="frow">${field('amount','Сумма, ₽',p.amount?p.amount/100:'','required inputmode="decimal"')}${field('firstDue','Ближайшая дата платежа',scheduledPaymentDate(p),'required type="date"')}</div><div class="frow">${field('lead','Напомнить за, дней',p.lead??3,'required type="number" min="0" max="28"')}</div>${linkedReminderFields(associatedReminder('payment',p.id),scheduledPaymentDate(p))}${formButtons('Сохранить платёж',p.id?btn('Удалить','payment-delete','danger','',`data-id="${esc(p.id)}"`):'')}</form>`);}
function uploadForm(){modal('Загрузить документ',`<form id="upload-form"><label class="field drop">Фото или скриншот<input type="file" name="file" accept="image/*" aria-label="Фото или скриншот документа"></label><label class="field">Сделать снимок<input type="file" id="camera-file" accept="image/*" capture="environment" aria-label="Сделать снимок документа"></label><img class="doc-preview hide" id="upload-preview" alt="Предпросмотр документа"><div class="buttons">${btn('Распознать документ','ocr','small','camera')}</div><p id="ocr-status" class="upload-status" aria-live="polite"></p>${documentMetaFields()}<div class="form-actions">${btn('Отмена','close')}<button class="btn" type="submit" name="after" value="archive">Сохранить в архив</button><button class="btn primary" type="submit" name="after" value="operation">Сохранить и учесть</button></div></form>`);}
async function documentView(id){try{const d=await docs('get',id);if(!d)return;clearPreview();previewUrl=URL.createObjectURL(d.blob);const linked=data.tx.find(t=>t.doc===id);modal(esc(d.title),`<p class="doc-meta"><span class="tag">${esc(documentLabel(d,'kind'))}</span> ${dateLabel(d.date)} ${d.amount?money(d.amount):''}${d.merchant?' · '+esc(d.merchant):''}${documentLabel(d,'source')?' · '+esc(documentLabel(d,'source')):''}</p><img class="doc-preview" src="${previewUrl}" alt="Сохранённый документ"><div class="form-actions"><a class="btn" href="${previewUrl}" download="${esc(d.filename)}">Скачать оригинал</a>${linked?btn('К операции','transaction-details','','',`data-id="${esc(linked.id)}"`):btn('Учесть операцию','doc-to-op','primary','plus',`data-id="${esc(d.id)}"`)}${btn('Изменить','doc-edit','','',`data-id="${esc(d.id)}"`)}${btn('Удалить','doc-delete','danger','',`data-id="${esc(d.id)}"`)}</div>`);}catch{toast('Не удалось открыть документ.');}}
function adjustment(d){const c=d.suggestedCat|| (d.kind==='salary'?'salary':d.kind==='utility'?'tyumen':'other-out');return {doc:d.id,type:d.kind==='salary'?'in':'out',cat:c,date:d.date,amount:d.amount,note:d.title};}
function clearPreview(){if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=undefined;}
let pickedFile;
function pickFile(file){if(!file)return;if(!file.type.startsWith('image/'))return toast('Выберите изображение.');if(file.size>30*1024*1024)return toast('Выберите фото размером до 30 МБ.');pickedFile=file;clearPreview();previewUrl=URL.createObjectURL(file);const img=$('#upload-preview');img.src=previewUrl;img.classList.remove('hide');$('#ocr-status').textContent='Фото готово к сохранению или распознаванию.';const button=$('[data-act=ocr]',$('#upload-form'));if(!button.disabled)void recognize(button);}
function parseReceipt(raw){
  const rows=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  let amount, best=0;
  const exclude=/подытог|скидк|ндс|сдач|наличн|внесено|по позициям/i;
  const values=/\d(?:[\d \u00a0]*\d)?[,.]\d{2}|\d(?:[\d \u00a0]*\d)?(?=\s*(?:₽|руб))/gi;
  for(const [index,row] of rows.entries()){
    if(exclude.test(row))continue;
    const score=/к\s+(?:оплате|выплате)/i.test(row)?3:/^\s*(?:итог(?:о)?|total)(?![а-яa-z])/i.test(row)?2:/^\s*всего(?![а-я])/i.test(row)?1:0;
    if(!score||score<=best)continue;
    const next=rows[index+1]??'';
    const standalone=/^\s*[₽=:\s]*\d[\d\s\u00a0]*[,.]\d{2}\s*(?:₽|руб\.?)?\s*$/i.test(next);
    const candidates=row.match(values)??(standalone?next.match(values):null);
    const value=candidates?cents(candidates.at(-1)):NaN;
    if(Number.isSafeInteger(value)&&value>0){amount=value;best=score;}
  }
  const dt=raw.match(/\b(\d{1,2})[.\/-](\d{1,2})[.\/-](20\d{2}|\d{2})\b/);let date;if(dt){const candidate=`${dt[3].length===2?'20'+dt[3]:dt[3]}-${pad(dt[2])}-${pad(dt[1])}`;if(dateKey(parseDay(candidate))===candidate)date=candidate;}
  const title=rows.find(s=>s.length>3&&/[а-яa-z]/i.test(s)&&!/кассовый чек|товарный чек|приход|\bинн\b|^чек\b/i.test(s));return {amount,date,title:title?.slice(0,100)};
}
function loadOcr(){if(window.Tesseract)return Promise.resolve(window.Tesseract);return ocrLoader ||= new Promise((resolve,reject)=>{const js=document.createElement('script');js.src='https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js';js.onload=()=>resolve(window.Tesseract);js.onerror=()=>{ocrLoader=null;js.remove();reject(new Error('OCR load'));};document.head.append(js);});}
async function recognize(button){
  const form=$('#upload-form'),file=pickedFile,status=$('#ocr-status');
  if(!file){status.textContent='Сначала выберите фото.';return;}
  button.disabled=true;
  status.textContent='Читаем QR-код и загружаем распознавание…';
  let worker;
  let value={};
  try{
    const qr=await readReceiptQr(file);
    if(!form.isConnected||file!==pickedFile)return;
    value=qr??{};
    try{
      const ocr=await loadOcr();
      worker=await ocr.createWorker(['rus','eng'],1,{logger:m=>{
        if(m.status==='recognizing text')status.textContent='Распознаём текст: '+Math.round(m.progress*100)+'%';
      }});
      const original=await worker.recognize(file);
      let parsed=parseReceipt(original.data.text);
      if(!parsed.title||(!qr&&(!parsed.amount||!parsed.date))){
        const copy=await receiptCopy(file);
        if(copy){
          const second=parseReceipt((await worker.recognize(copy)).data.text);
          parsed={title:parsed.title??second.title,amount:parsed.amount??second.amount,date:parsed.date??second.date};
        }
      }
      if(!qr&&!parsed.amount&&!parsed.date&&form.isConnected&&file===pickedFile){
        const rotated=await receiptCopy(file,true);
        if(rotated){
          const second=parseReceipt((await worker.recognize(rotated)).data.text);
          parsed={title:second.title??parsed.title,amount:second.amount,date:second.date};
        }
      }
      value={...parsed,...qr};
    }catch{
      if(!qr&&form.isConnected&&file===pickedFile)status.textContent='Распознавание недоступно. Заполните поля вручную.';
      if(!qr)return;
    }
    if(!form.isConnected||file!==pickedFile)return;
    if(value.amount&&!form.elements.amount.value)form.elements.amount.value=value.amount/100;
    if(value.date&&!form.elements.date.dataset.edited)form.elements.date.value=value.date;
    const purchase=receiptPurchase(value.title);
    if(purchase.title&&!form.elements.title.value)form.elements.title.value=purchase.title;
    if(purchase.merchant&&!form.elements.merchant.value)form.elements.merchant.value=purchase.merchant;
    if(purchase.category&&!form.elements.suggestedCat.value)form.elements.suggestedCat.value=purchase.category;
    const missing=[!value.title&&'название',!value.amount&&'сумма',!value.date&&'дата'].filter(Boolean).join(', ');
    status.textContent=missing?'Не распознано: '+missing+'. Заполните эти поля вручную.':'Проверьте распознанные данные.';
  }finally{
    if(worker)await worker.terminate().catch(()=>{});
    button.disabled=false;
    const current=$('#upload-form');
    if(current===form&&pickedFile&&pickedFile!==file)void recognize(button);
  }
}
function transactionDetails(t){if(!t)return;modal(esc(t.note||cat(t.cat)?.name||'Операция'),`<p class="lead amount ${t.type==='in'?'inc':'exp'}">${t.type==='in'?'+':'−'}${money(t.amount)}</p><p class="sub">${esc(cat(t.cat)?.name)} · ${dateLabel(t.date)}</p><div class="form-actions">${t.doc?btn('Открыть документ','document-view','','',`data-id="${esc(t.doc)}"`):''}${btn('Изменить','tx-edit','primary','',`data-id="${esc(t.id)}"`)}</div>`);}
const calendarText = s => String(s).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
function foldCalendar(line){const enc=new TextEncoder();let bytes=0,text='';for(const ch of line){const size=enc.encode(ch).length;if(bytes+size>75){text+='\r\n ';bytes=1;}text+=ch;bytes+=size;}return text;}
function exportCalendar(){const reminders=(data.reminders??[]).filter(item=>!item.completed&&!item.paused);if(!data.payments.length&&!reminders.length)return toast('Сначала добавьте платёж или напоминание.');const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//My Wallet//Payment Reminders//RU','CALSCALE:GREGORIAN'];const now=new Date(),stamp=now.toISOString().replace(/[-:]|\.\d{3}/g,'');for(const p of data.payments){const first=parseDay(p.start>today()?p.start:today());let due=dueDate(p,first);if(due<dateKey(first)||data.tx.some(t=>t.payment===p.id&&t.occurrence===due))due=dueDate(p,new Date(first.getFullYear(),first.getMonth()+1,1));const dto=due.replaceAll('-','');const name=calendarText(`${p.name} · ${money(p.amount)}`);lines.push('BEGIN:VEVENT',`UID:${p.id}@my-wallet.local`,`DTSTAMP:${stamp}`,`DTSTART:${dto}T090000`,`DURATION:PT15M`,`RRULE:FREQ=MONTHLY;BYMONTHDAY=${p.day}${p.day>28?',-1;BYSETPOS=1':''}`,`SUMMARY:${name}`);if(p.address)lines.push(`LOCATION:${calendarText(p.address)}`);lines.push('BEGIN:VALARM',`TRIGGER:${p.lead?'-P'+p.lead+'D':'PT0M'}`,'ACTION:DISPLAY',`DESCRIPTION:${name}`,'END:VALARM','END:VEVENT');}for(const item of reminders)lines.push(...reminderCalendarEvents(item,stamp));lines.push('END:VCALENDAR');const url=URL.createObjectURL(new Blob([lines.map(foldCalendar).join('\r\n')+'\r\n'],{type:'text/calendar;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download='Мой кошелёк — напоминания.ics';link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
let checkingAlerts=false;
async function checkReminders(){
  if(checkingAlerts||!('Notification' in window)||Notification.permission!=='granted')return;
  checkingAlerts=true;
  try{
    const scheduled=scheduledAlerts().map(({item,key})=>({
      key,name:item.name,body:money(item.amount)+' · '+dateLabel(item.due)
    }));
    for(const item of occurrences(new Date(),2)){
      if(associatedReminder('payment',item.id))continue;
      const start=dateKey(shiftDay(parseDay(item.date),-item.lead)),key=item.id+':'+item.date;
      if(today()>=start&&today()<=item.date&&!data.notified[key]){
        scheduled.push({key,name:item.name,body:money(item.amount)+' · до '+dateLabel(item.date)});
      }
    }
    if(!scheduled.length)return;
    const registration=await navigator.serviceWorker?.getRegistration();
    for(const {key,name,body} of scheduled){
      if(data.notified[key])continue;
      try{
        if(registration?.active)await registration.showNotification(name,{body,tag:key,data:{view:'reminders'}});
        else new Notification(name,{body,tag:key});
        data.notified[key]=true;
        save();
      }catch{break;}
    }
  }finally{checkingAlerts=false;}
}
function deleteModal(title,description,action,id){modal(title,`<p>${description}</p><div class="form-actions">${btn('Отмена','close')}${btn('Удалить',action,'danger','',`data-id="${esc(id)}"`)}</div>`);}
document.addEventListener('click',async e=>{const target=e.target.closest('[data-act]');if(!target)return;const a=target.dataset.act,{id,cat:category,date}=target.dataset;
  if(a.startsWith('mode-')){mode=a.slice(5);render();return;}
  if(a.startsWith('rank-')){rankMode=a.slice(5);render();return;}
  if(a.startsWith('ops-')){opFilter=a.slice(4);render();return;}
  if(a.startsWith('archive-')){archiveFilter=a.slice(8);render();return;}
  if(a.startsWith('open-')&&a!=='open-category'){go(a.slice(5));return;}
  switch(a){
    case 'close':dialog.close();break;
    case 'operation':operationForm({cat:category,date});break;
    case 'open-category':categoryYear=mode==='year'?year:Number(periodMonth.slice(0,4));go(`category/${id}`);break;
    case 'category-month':{const c=cat(id),m=target.dataset.month,d=`${categoryYear}-${m}`;modal(esc(`${c.name} · ${months[Number(m)-1]} ${categoryYear}`),txRows(data.tx.filter(t=>t.cat===id&&t.date.startsWith(d)))+`<div class="form-actions">${btn('Добавить запись','operation','primary','plus',`data-cat="${esc(id)}" data-date="${d===monthKey(new Date())?today():d+'-01'}"`)}</div>`);break;}
    case 'category-remove':removeCategoryForm(cat(id));break;
    case 'category-archive':archiveCategory(cat(id));break;
    case 'category-up':moveCategory(cat(id),-1);break;
    case 'category-down':moveCategory(cat(id),1);break;
    case 'category-form':categorySettings(cat(id));break;
    case 'notice-open':openNotices();break;
    case 'notice-loan':dialog.close();go('loan/'+id);break;
    case 'reminder-edit':reminderForm((data.reminders??[]).find(item=>item.id===id));break;
    case 'reminder-delete':removeReminder(id);break;
    case 'reminder-confirm':data.reminders=data.reminders.filter(item=>item.id!==id);finish('Напоминание удалено.');break;
    case 'reminder-skip':{const item=data.reminders.find(value=>value.id===id);if(item){replace(data.reminders,advanceReminder(item));finish('Текущее напоминание пропущено.');}break;}
    case 'reminder-complete':completeReminder((data.reminders??[]).find(item=>item.id===id));break;
    case 'loan-open':go('loan/'+id);break;
    case 'loan-edit':loanForm((data.loans??[]).find(item=>item.id===id));break;
    case 'loan-history':loanHistoryForm((data.loans??[]).find(item=>item.id===id),target.dataset.entry);break;
    case 'loan-pay':loanPaymentForm((data.loans??[]).find(item=>item.id===id));break;
    case 'loan-extra':extraLoanForm((data.loans??[]).find(item=>item.id===id));break;
    case 'chart-day':showChartDay(target.dataset.date);break;
    case 'cal-prev':case 'cal-next':{const d=parseDay(`${calendarMonth}-01`);d.setMonth(d.getMonth()+(a==='cal-prev'?-1:1));calendarMonth=monthKey(d);chosenDay=dateKey(d);render();break;}
    case 'cal-day':chosenDay=date;render();break;
    case 'payment-form':paymentForm(data.payments.find(x=>x.id===id));break;
    case 'pay-mark':{const p=data.payments.find(p=>p.id===id);if(!p){toast('Это пример. Добавьте свой платёж.');break;}operationForm({cat:p.cat,date:date<today()?today():date,amount:p.amount,note:p.name,payment:p.id,occurrence:date});break;}
    case 'export-cal':exportCalendar();break;
    case 'notify':try{const permission=await Notification.requestPermission();if(permission==='granted')checkReminders();toast(permission==='granted'?'Уведомления в открытом приложении включены.':'Разрешение на уведомления не получено.');}catch{toast('Используйте импорт напоминаний в календарь.');}break;
    case 'upload':pickedFile=undefined;clearPreview();uploadForm();break;
    case 'ocr':void recognize(target);break;
    case 'doc-directory':documentDirectory();break;
    case 'doc-directory-up':moveDocumentOption(target.dataset.key,id,-1);break;
    case 'doc-directory-down':moveDocumentOption(target.dataset.key,id,1);break;
    case 'doc-directory-remove':await removeDocumentOption(target.dataset.key,id);break;
    case 'doc-directory-edit':documentOptionForm(target.dataset.key,id);break;
    case 'doc-edit':await editDocument(id);break;
    case 'document-view':void documentView(id);break;
    case 'doc-to-op':try{const d=await docs('get',id);if(d)operationForm(adjustment(d));}catch{toast('Документ недоступен.');}break;
    case 'transaction-details':transactionDetails(data.tx.find(t=>t.id===id));break;
    case 'tx-edit':{const t=data.tx.find(t=>t.id===id);if(t?.loanId)loanHistoryForm((data.loans??[]).find(item=>item.id===t.loanId),t.id);else if(t)operationForm(t);break;}
    case 'tx-delete':deleteModal('Удалить операцию?','Сумма исчезнет из отчётов. Прикреплённый документ останется в архиве.','tx-confirm',id);break;
    case 'tx-confirm':data.tx=data.tx.filter(t=>t.id!==id);if(data.reminders)data.reminders=data.reminders.filter(item=>item.linkKind!=='operation'||item.linkId!==id);finish('Операция удалена.');break;
    case 'payment-delete':deleteModal('Удалить регулярный платёж?','Отмеченные операции останутся в истории. Если вы добавляли платёж во внешний календарь, удалите его и там.','payment-confirm',id);break;
    case 'payment-confirm':data.payments=data.payments.filter(t=>t.id!==id);if(data.reminders)data.reminders=data.reminders.filter(item=>item.linkKind!=='payment'||item.linkId!==id);finish('Платёж удалён.');break;
    case 'doc-delete':deleteModal('Удалить оригинал?','Файл исчезнет из архива. Сумма связанной операции останется в учёте.','doc-confirm',id);break;
    case 'doc-confirm':try{await docs('delete',id);data.tx.forEach(t=>{if(t.doc===id)t.doc='';});finish('Документ удалён.');}catch{toast('Не удалось удалить документ.');}break;
  }
});
document.addEventListener('input',e=>{if(e.target.name==='category-search')filterCategories(e.target);if(e.target.name==='directorySearch')filterDocumentOptions(e.target);if(e.target.name==='date'&&e.target.form?.getAttribute('id')==='upload-form')e.target.dataset.edited='true';});
document.addEventListener('change',e=>{const f=e.target;
  if(f.id==='period-month'&&f.value){periodMonth=f.value;year=Number(f.value.slice(0,4));render();}
  if((f.id==='period-year'||f.id==='category-year')&&f.checkValidity()&&Number(f.value)>=1900){if(f.id==='period-year'){year=Number(f.value);periodMonth=`${year}-${periodMonth.slice(5)}`;}else categoryYear=Number(f.value);render();}
  if((f.id==='from'||f.id==='to')&&f.value){if(f.id==='from'){from=f.value;if(from>to)to=from;}else{to=f.value;if(to<from)from=to;}render();}
  if(f.form&&['remindDue','remindOffset'].includes(f.name)){const {remindDue,remindOffset,remindStart}=f.form.elements;if(remindDue.value&&remindOffset.value!=='manual')remindStart.value=dateKey(shiftDay(parseDay(remindDue.value),-Number(remindOffset.value)));}
  if(f.form?.getAttribute('id')==='reminder-form'&&['due','offset'].includes(f.name)){const {due,offset,start}=f.form.elements;if(due.value&&offset.value!=='manual')start.value=dateKey(shiftDay(parseDay(due.value),-Number(offset.value)));}
  if(f.name==='type'&&f.form?.getAttribute('id')==='op-form')f.form.elements.cat.innerHTML=catOptions(f.value);
  if(f.form?.getAttribute('id')==='upload-form'&&f.type==='file')pickFile(f.files[0]);
});
document.addEventListener('submit',async e=>{const form=e.target;if(!dialog.contains(form))return;e.preventDefault();const v=Object.fromEntries(new FormData(form,e.submitter));const id=v.id||uid();const amount=v.amount?cents(v.amount):0;
  if(form.getAttribute('id')==='reminder-form'){saveReminder(v);return;}
  if(form.getAttribute('id')==='loan-form'){saveLoan(v);return;}
  if(form.getAttribute('id')==='loan-history-form'){updateLoanHistory(v);return;}
  if(form.getAttribute('id')==='loan-pay-form'){recordLoanPayment(v);return;}
  if(form.getAttribute('id')==='loan-extra-form'){if(v.action==='record')recordExtra(v);else calculateExtra(v);return;}
  if(['op-form','pay-form'].includes(form.getAttribute('id'))&&(!Number.isSafeInteger(amount)||amount<=0)){toast('Введите сумму больше нуля.');return;}
  if(form.getAttribute('id')==='op-form'){const existing=data.tx.find(x=>x.id===id);const reminder=v.reminder&&(data.reminders??[]).find(item=>item.id===v.reminder);if(v.reminder&&(!reminder||reminder.completed||reminder.due!==v.reminderDue||v.type!==reminder.type))return toast('Напоминание уже изменилось. Откройте его заново.');if(v.payment&&!existing&&data.tx.some(t=>t.payment===v.payment&&t.occurrence===v.occurrence))return toast('Этот платёж уже отмечен.');let linked;try{linked=linkedReminderValue(v,'operation',id,v.note.trim()||cat(v.cat)?.name||'Операция',amount,v.type);}catch(error){return toast(error.message);}const category=formCategory(v,v.type);if(!category)return toast('Выберите или добавьте категорию операции.');replace(data.tx,{id,cat:category,type:v.type,amount,date:v.date,note:v.note.trim(),payment:v.payment,occurrence:v.occurrence,doc:v.doc,created:existing?.created||new Date().toISOString()});if(reminder)replace(data.reminders,advanceReminder(reminder));applyLinkedReminder(linked);finish('Операция сохранена.');}
  if(form.getAttribute('id')==='cat-form'){saveCategory(v);return;}
  if(form.getAttribute('id')==='category-remove-form'){removeCategory(v);return;}
  if(form.getAttribute('id')==='pay-form'){if(!v.name.trim())return toast('Введите название платежа.');const previous=data.payments.find(item=>item.id===id);const unchanged=previous&&v.firstDue===scheduledPaymentDate(previous);const day=unchanged?previous.day:Number(v.firstDue?.slice(8)),lead=Number(v.lead);if(!Number.isInteger(day)||day<1||day>31||!Number.isInteger(lead)||lead<0||lead>28)return toast('Проверьте число месяца и срок напоминания.');let linked;try{linked=linkedReminderValue(v,'payment',id,v.name.trim(),amount,'out');}catch(error){return toast(error.message);}const category=formCategory(v,'out');if(!category)return toast('Выберите или добавьте категорию расхода.');replace(data.payments,{id,name:v.name.trim(),cat:category,address:v.address.trim(),amount,day,lead,start:unchanged?previous.start:v.firstDue});applyLinkedReminder(linked);rememberDirectoryName('paymentName',v.name);finish('Регулярный платёж сохранён.');checkReminders();}
  if(form.getAttribute('id')==='upload-form'||form.getAttribute('id')==='doc-edit-form'){await saveDocument(v,form,pickedFile);return;}
  if(form.getAttribute('id')==='doc-option-form'){saveDocumentOption(v);return;}
});
dialog.addEventListener('close',()=>{clearPreview();pickedFile=undefined;});
window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0);});
window.addEventListener('storage',e=>{if(e.key===key&&e.newValue){try{data=migrateCategoryDefaults(JSON.parse(e.newValue));render();}catch{}}});
window.addEventListener('resize',()=>{const scroller=$('.daily-chart .chart-scroll');if(scroller)updateLongChart(scroller);});
window.addEventListener('focus',checkReminders);
render();checkReminders();setInterval(checkReminders,60000);
