'use strict';

const reminderFrequency={once:'Однократно',weekly:'Еженедельно',monthly:'Ежемесячно',yearly:'Ежегодно'};

function linkedReminderFields(item,defaultDue=today()){
  return `<details ${item?'open':''}><summary>Напоминание</summary>
    <label><input type="checkbox" name="remind" ${item&&!item.paused?'checked':''}> Напомнить</label>
    <div class="frow">${field('remindDue','Дата платежа или поступления',item?.due??defaultDue,'type="date"')}
    ${field('remindStart','Дата начала напоминаний',item?.start??defaultDue,'type="date"')}</div>
    <div class="frow">${selectField('remindOffset','Начало напоминаний',
      option('manual','Произвольная дата','manual')+[[0,'В день платежа'],[1,'За 1 день'],[3,'За 3 дня'],[7,'За 7 дней']].map(([value,label])=>option(String(value),label,'manual')).join(''))}
    ${field('remindTime','Время',item?.time??'09:00','type="time"')}</div>
    ${selectField('remindFrequency','Периодичность',Object.entries(reminderFrequency).map(([key,label])=>option(key,label,item?.frequency??'once')).join(''))}
    <label><input type="checkbox" name="remindDaily" ${item?.daily?'checked':''}> Напоминать ежедневно до выполнения</label>
    ${field('remindNote','Комментарий к напоминанию',item?.note??'','maxlength="250"')}
  </details>`;
}

function associatedReminder(kind,id){
  return id?(data.reminders??[]).find(item=>item.linkKind===kind&&item.linkId===id&&!item.completed):null;
}

function linkedReminderValue(v,kind,id,name,amount,type){
  const previous=associatedReminder(kind,id);
  if(!v.remind)return previous?{...previous,paused:true}:null;
  const {remindDue:due,remindTime:time,remindFrequency:frequency}=v;
  if(!due||!v.remindStart||!time||!Object.hasOwn(reminderFrequency,frequency)){
    throw new RangeError('Для напоминания заполните обе даты, время и периодичность.');
  }
  const start=v.remindOffset==='manual'?v.remindStart:dateKey(shiftDay(parseDay(due),-Number(v.remindOffset)));
  if(start>due)throw new RangeError('Начало напоминаний должно быть не позже даты платежа.');
  return {...previous,id:previous?.id??uid(),name,amount,type,due,start,time,frequency,
    anchor:previous?.due===due?previous.anchor:due,note:v.remindNote.trim(),daily:!!v.remindDaily,
    paused:false,linkKind:kind,linkId:id};
}

function applyLinkedReminder(item){
  if(!item)return;
  data.reminders??=[];
  replace(data.reminders,item);
}

function reminderList(){
  return `${header('Напоминания','Ожидаемые поступления и платежи',btn('Добавить напоминание','reminder-edit','primary','plus'))}
    <section class="panel"><p class="sub">Для уведомлений при закрытом приложении добавьте события в календарь устройства.</p>
    <div class="actions block">${btn('Скачать для календаря','export-cal')}${'Notification' in window?btn('Разрешить уведомления','notify'):''}</div>
    ${(data.reminders??[]).filter(item=>!item.completed).sort((a,b)=>a.due.localeCompare(b.due)).map(item=>`
      <div class="row"><span class="row-label"><b>${esc(item.name)}</b><small>${dateLabel(item.due)} · ${esc(item.time)} ·
      ${item.paused?'Приостановлено':item.due<today()?'<span class="exp">Просрочено</span>':reminderFrequency[item.frequency]}</small></span>
      <div class="buttons"><span class="amount">${money(item.amount)}</span>
      ${btn('Изменить','reminder-edit','small','','data-id="'+esc(item.id)+'"')}
      ${btn(item.type==='in'?'Получил':'Оплатил','reminder-complete','small','','data-id="'+esc(item.id)+'"')}</div></div>`).join('')||empty('Активных напоминаний пока нет.')}</section>`;
}

function reminderForm(item={}){
  modal(item.id?'Изменить напоминание':'Добавить напоминание',`<form id="reminder-form">
    <input type="hidden" name="id" value="${esc(item.id??'')}">
    ${field('name','Название',item.name,'required maxlength="100"')}
    <div class="frow">${selectField('type','Тип',option('out','Платёж',item.type)+option('in','Поступление',item.type))}
    ${field('amount','Сумма, ₽',item.amount==null?'':item.amount/100,'required inputmode="decimal"')}</div>
    <div class="frow">${field('due','Дата платежа или поступления',item.due??today(),'required type="date"')}
    ${field('start','Дата начала напоминаний',item.start??today(),'required type="date"')}</div>
    ${selectField('offset','Начало напоминаний',option('manual','Произвольная дата','manual')+[[0,'В день платежа'],[1,'За 1 день'],[3,'За 3 дня'],[7,'За 7 дней']].map(([value,label])=>option(String(value),label,'manual')).join(''))}
    <div class="frow">${field('time','Время',item.time??'09:00','required type="time"')}
    ${selectField('frequency','Периодичность',Object.entries(reminderFrequency).map(([id,name])=>option(id,name,item.frequency)).join(''))}</div>
    <label><input type="checkbox" name="daily" ${item.daily?'checked':''}> Напоминать ежедневно до выполнения</label>
    <label><input type="checkbox" name="paused" ${item.paused?'checked':''}> Приостановить</label>
    ${field('note','Комментарий',item.note,'maxlength="250"')}
    ${item.id&&item.frequency!=='once'?selectField('scope','Применить изменения',option('series','К будущей серии','series')+option('event','Только к текущему событию','series')):''}
    ${formButtons('Сохранить',item.id?btn('Удалить','reminder-delete','danger','',`data-id="${esc(item.id)}"`):'')}
  </form>`);
}

function saveReminder(v){
  const name=v.name.trim(), amount=cents(v.amount);
  if(!name||!Number.isSafeInteger(amount)||amount<=0||!v.due||!v.start||!v.time||
      !Object.hasOwn(reminderFrequency,v.frequency))return toast('Проверьте название, сумму и даты.');
  const start=v.offset==='manual'?v.start:dateKey(shiftDay(parseDay(v.due),-Number(v.offset)));
  if(start>v.due)return toast('Начало напоминаний должно быть не позже даты платежа.');
  data.reminders??=[];
  const old=data.reminders.find(item=>item.id===v.id);
  const single=old&&old.frequency!=='once'&&v.scope==='event';
  if(single)replace(data.reminders,advanceReminder(old));
  replace(data.reminders,{...old,id:single?uid():old?.id??uid(),name,amount,type:v.type,due:v.due,start,time:v.time,
    frequency:single?'once':v.frequency,anchor:v.due===old?.due?old.anchor:v.due,daily:!!v.daily,paused:!!v.paused,note:v.note.trim()});
  finish('Напоминание сохранено.');
  checkReminders();
}

function scheduledAlerts(now=new Date()){
  const date=dateKey(now), time=`${pad(now.getHours())}:${pad(now.getMinutes())}`;
  return (data.reminders??[]).filter(item=>!item.completed&&!item.paused&&item.start<=date&&
      (time>=item.time||!item.daily&&item.start<date))
    .map(item=>({item,key:`reminder:${item.id}:${item.due}${item.daily?':'+date:''}`}))
    .filter(({key})=>!data.notified[key]);
}

function reminderCalendarEvents(item,stamp){
  const compact=date=>date.replaceAll('-','');
  const title=calendarText(`${item.name} · ${money(item.amount)}`);
  const recurrence={weekly:'FREQ=WEEKLY',monthly:'FREQ=MONTHLY',yearly:'FREQ=YEARLY'};
  const day=Number(item.anchor.slice(8));
  const endOfMonth=day>28?`;BYMONTHDAY=${day},-1;BYSETPOS=1`:`;BYMONTHDAY=${day}`;
  const annualMonth=Number(item.anchor.slice(5,7));
  const rule=recurrence[item.frequency]+(item.frequency==='monthly'?endOfMonth:
    item.frequency==='yearly'?`;BYMONTH=${annualMonth}${endOfMonth}`:'');
  const lead=Math.max(0,Math.round((parseDay(item.due)-parseDay(item.start))/86400000));
  const time=item.time.replace(':','')+'00';
  const rows=['BEGIN:VEVENT',`UID:reminder-${item.id}@my-wallet.local`,`DTSTAMP:${stamp}`,
    `DTSTART:${compact(item.due)}T${time}`,'DURATION:PT15M',`SUMMARY:${title}`];
  if(item.frequency!=='once')rows.push(`RRULE:${rule}`);
  if(item.note)rows.push(`DESCRIPTION:${calendarText(item.note)}`);
  rows.push('BEGIN:VALARM',`TRIGGER:${lead?'-P'+lead+'D':'PT0M'}`,'ACTION:DISPLAY',`DESCRIPTION:${title}`);
  if(item.daily&&lead)rows.push('DURATION:P1D',`REPEAT:${lead}`);
  rows.push('END:VALARM','END:VEVENT');
  return rows;
}

function advanceReminder(item){
  if(!['weekly','monthly','yearly'].includes(item.frequency))return {...item,completed:true};
  const days=(parseDay(item.due)-parseDay(item.start??item.due))/86400000;
  const count=item.frequency==='yearly'?12:1;
  const due=item.frequency==='weekly'?dateKey(shiftDay(parseDay(item.due),7))
    :loanMath.dueDate(item.due,count,Number((item.anchor??item.due).slice(8)));
  return {...item,due,start:dateKey(shiftDay(parseDay(due),-Math.round(days)))};
}

function removeReminder(id){
  const item=(data.reminders??[]).find(value=>value.id===id);
  if(!item)return;
  modal('Удалить напоминание?',`<div class="form-actions">
    ${btn('Отмена','close')}
    ${item.frequency!=='once'?btn('Только текущее','reminder-skip','','',`data-id="${esc(id)}"`):''}
    ${btn(item.frequency==='once'?'Удалить':'Удалить будущую серию','reminder-confirm','danger','',`data-id="${esc(id)}"`)}
  </div>`);
}

function completeReminder(item){
  if(!item||item.completed)return;
  if(item.linkKind==='loan'){
    loanPaymentForm((data.loans??[]).find(loan=>loan.id===item.linkId),item.id);
    return;
  }
  if(item.linkKind==='payment'){
    const plan=data.payments.find(payment=>payment.id===item.linkId);
    if(!plan)return toast('Платёж недоступен.');
    operationForm({type:'out',amount:item.amount,date:today(),note:item.name,cat:plan.cat,
      payment:plan.id,occurrence:item.due,reminder:item.id,reminderDue:item.due});
    return;
  }
  operationForm({type:item.type,amount:item.amount,date:today(),note:item.name,reminder:item.id,reminderDue:item.due});
}

function noticeItems(){
  const now=today();
  const reminders=(data.reminders??[]).filter(item=>!item.completed&&!item.paused).map(item=>({
    key:`reminder:${item.id}:${item.due}`,id:item.id,name:item.name,date:item.due,
    amount:item.amount,action:'reminder-edit',type:item.type==='in'?'Поступление':'Платёж',
  }));
  const loans=(data.loans??[]).filter(item=>item.balance>0).map(item=>({
    key:`loan:${item.id}:${item.nextDate}`,id:item.id,name:item.name,date:item.nextDate,
    amount:loanMath.schedule(item)[0]?.amount??0,action:'notice-loan',type:'Кредит',
  }));
  const payments=occurrences(new Date(),2).filter(item=>item.date>=now).map(item=>({
    key:`payment:${item.id}:${item.date}`,id:item.id,name:item.name,date:item.date,
    amount:item.amount,action:'payment-form',type:'Регулярный платёж',
  }));
  return [...reminders,...loans,...payments].sort((a,b)=>a.date.localeCompare(b.date));
}

function calendarNoticeItems(month){
  const loans=[];
  for(const loan of data.loans??[]){
    for(const row of loanMath.schedule(loan)){
      if(row.date.startsWith(month))loans.push({
        id:loan.id,name:loan.name,date:row.date,amount:row.amount,action:'notice-loan',type:'Кредит',
      });
    }
  }
  const reminders=[];
  for(const reminder of data.reminders??[]){
    if(reminder.completed||reminder.paused)continue;
    let item=reminder;
    for(let count=0;!item.completed&&item.due.slice(0,7)<=month&&count<20000;count++){
      if(item.due.startsWith(month))reminders.push({
        id:item.id,name:item.name,date:item.due,amount:item.amount,action:'reminder-edit',type:item.type==='in'?'Поступление':'Платёж',
      });
      item=advanceReminder(item);
    }
  }
  return [...loans,...reminders].sort((a,b)=>a.date.localeCompare(b.date));
}

function noticeButton(){
  const unread=noticeItems().filter(item=>!data.seenNotices?.[item.key]).length;
  return `<button class="btn notice-toggle" type="button" data-act="notice-open" aria-label="Уведомления${unread?`, новых: ${unread}`:''}">
    ${icon('pay')}${unread?`<span class="notice-count" aria-hidden="true">${unread}</span>`:''}</button>`;
}

function noticeRows(items){
  return items.map(item=>`<button class="row" type="button" data-act="${item.action}" data-id="${esc(item.id)}">
    <span class="row-label"><b>${esc(item.name)}</b><small>${item.type} · ${dateLabel(item.date)}
    ${item.date<today()?` · <span class="exp">${item.type==='Поступление'?'Не получено в срок':'Просрочено'}</span>`:''}</small></span>
    <span class="amount">${money(item.amount)}</span>
  </button>`).join('');
}

function openNotices(){
  const items=noticeItems();
  modal('Уведомления',noticeRows(items)||empty('Нет предстоящих платежей и поступлений.'));
  data.seenNotices=Object.fromEntries(items.map(item=>[item.key,true]));
  save();
  const button=$('.notice-toggle');
  if(button){
    button.setAttribute('aria-label','Уведомления');
    button.querySelector('.notice-count')?.remove();
  }
}
