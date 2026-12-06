'use strict';

function loanList(){
  const loans=data.loans??[];
  const total=loans.reduce((amount,loan)=>amount+loan.balance,0);
  const totals=loans.reduce((result,loan)=>{
    const projection=loanMath.summarize(loanMath.schedule(loan),0,loan.balance);
    result.original+=loan.original;
    result.interest+=projection.interest;
    result.payments+=projection.total;
    result.paid=loan.pastPaid==null||result.paid==null?null:result.paid+loan.pastPaid;
    return result;
  },{original:0,interest:0,payments:0,paid:0});
  return `${header('Кредиты','Кредиты и ипотека',btn('Справочники','doc-directory')+btn('Добавить кредит','loan-edit','primary','plus'))}
    <section class="panel"><h2>По всем кредитам</h2><dl class="loan-metrics">
      <div><dt>Первоначально</dt><dd>${money(totals.original)}</dd></div>
      <div><dt>Остаток основного долга</dt><dd>${money(total)}</dd></div>
      <div><dt>Фактически выплачено</dt><dd>${totals.paid==null?'Есть кредиты без полной истории':money(totals.paid)}</dd></div>
      <div><dt>Будущие проценты по графикам</dt><dd>${money(totals.interest)}</dd></div>
      <div><dt>Оставшиеся выплаты по графикам</dt><dd>${money(totals.payments)}</dd></div>
    </dl></section>
    <section class="panel block"><h2>Мои кредиты</h2>${loans.map(loan=>`
      <button class="row" type="button" data-act="loan-open" data-id="${esc(loan.id)}">
        <span class="row-label"><b>${esc(loan.name)}</b><small>${esc(loan.bank)}</small></span>
        <span class="amount">${money(loan.balance)}</span>
      </button>`).join('')||empty('Добавьте первый кредит.')}</section>`;
}

function plannedLoanPayments(){
  const loans=(data.loans??[]).filter(loan=>loan.balance>0).sort((a,b)=>a.nextDate.localeCompare(b.nextDate));
  if(!loans.length)return '';
  return `<section class="panel block"><h2>Ближайшие выплаты по кредитам</h2>
    ${loans.map(loan=>{
      const row=loanMath.schedule(loan)[0];
      return `<div class="row"><span class="row-label"><b>${esc(loan.name)}</b><small>${dateLabel(row.date)}${row.date<today()?' · Просрочено':''}</small></span>
        <div class="buttons"><span class="amount">${money(row.amount)}</span>
        ${btn('Открыть кредит','loan-open','small quiet','',`data-id="${esc(loan.id)}"`)}
        ${btn('Оплатил','loan-pay','small','',`data-id="${esc(loan.id)}"`)}</div></div>`;
    }).join('')}</section>`;
}

function loanForm(loan={}){
  const amount=(key,label,value,required=true)=>field(key,label,value==null?'':value/100,`inputmode="decimal" ${required?'required':''}`);
  const months=(key,label,value)=>field(key,label,value??'', 'type="number" min="1" max="1200" required');
  modal(loan.id?'Изменить кредит':'Добавить кредит',`<form id="loan-form">
    <input type="hidden" name="id" value="${esc(loan.id??'')}">
    ${selectField('state','Состояние',option('new','Новый кредит',loan.state)+option('active','Действующий кредит',loan.state))}
    <div class="frow">${directoryNameField('loanName','name',loan.name,true)}${directoryNameField('bank','bank',loan.bank)}</div>
    <div class="frow">${amount('original','Первоначальная сумма, ₽',loan.original)}${field('issued','Дата оформления',loan.issued??today(),'type="date" required')}</div>
    <div class="frow">${field('rate','Годовая ставка, %',loan.rate,'type="number" min="0" max="100" step="0.001" required')}${selectField('type','Тип платежей',option('annuity','Аннуитетный',loan.type)+option('differential','Дифференцированный',loan.type))}</div>
    <div class="frow">${months('term','Общий срок, мес.',loan.term)}${field('months','Оставшийся срок, мес.',loan.months??'', 'type="number" min="1" max="1200"')}</div>
    <div class="frow">${amount('balance','Остаток основного долга, ₽',loan.balance,false)}${amount('payment','Ежемесячный платёж, ₽',loan.payment,false)}</div>
    <div class="frow">${field('nextDate','Ближайшая дата платежа',loan.nextDate,'type="date" required')}${amount('pastInterest','Уже выплаченные проценты, ₽',loan.pastInterest,false)}</div>
    ${amount('pastPaid','Фактически выплачено, ₽',loan.pastPaid,false)}
    ${field('note','Комментарий',loan.note,'maxlength="250"')}
    ${linkedReminderFields(associatedReminder('loan',loan.id),loan.nextDate??today())}
    ${formButtons('Сохранить кредит')}
  </form>`);
}

function saveLoan(v){
  const previous=(data.loans??[]).find(item=>item.id===v.id);
  const original=cents(v.original), term=Number(v.term);
  const active=v.state==='active';
  if(active&&(!v.balance.trim()||!v.months))return toast('Укажите остаток и срок действующего кредита.');
  const optional=value=>value.trim()?cents(value):null;
  const loan={...previous,id:previous?.id??uid(),name:v.name.trim(),bank:v.bank.trim(),issued:v.issued,
    original,term,rate:Number(v.rate),type:v.type,state:v.state,months:Number(v.months||term),
    balance:v.balance.trim()?cents(v.balance):original,payment:optional(v.payment),
    nextDate:v.nextDate,anchorDay:Number(v.nextDate.slice(8)),pastPaid:optional(v.pastPaid)??(active?null:0),
    pastInterest:optional(v.pastInterest)??(active?null:0),note:v.note.trim(),principalPerMonth:null,nextInterest:null};
  if(!loan.name||!Number.isSafeInteger(original)||original<=0||loan.balance>original||loan.months>term||
      loan.nextDate<loan.issued||[loan.pastPaid,loan.pastInterest].some(value=>value!=null&&(!Number.isSafeInteger(value)||value<0))){
    return toast('Проверьте название, суммы, даты и сроки кредита.');
  }
  let reminder;
  try{
    const first=loanMath.schedule(loan)[0];
    if(v.remind&&!first)return toast('Кредит уже погашен.');
    reminder=linkedReminderValue(v,'loan',loan.id,loan.name,first?.amount??0,'out');
  }catch(error){return toast(error.message);}
  data.loans??=[];
  replace(data.loans,loan);
  applyLinkedReminder(reminder);
  rememberDirectoryName('bank',loan.bank);
  rememberDirectoryName('loanName',loan.name);
  finish('Кредит сохранён.');
  go('loan/'+loan.id);
}

function loanDetails(loan){
  if(!loan)return header('Кредит')+empty('Кредит недоступен.');
  const rows=loanMath.schedule(loan), forecast=loanMath.summarize(rows,0,loan.balance);
  const known=value=>value==null?'Не указано':money(value);
  const facts=[
    ['Первоначальная сумма',money(loan.original)],['Остаток основного долга',money(loan.balance)],
    ['Погашено основного долга',money(loan.original-loan.balance)],['Уже выплачено процентов',known(loan.pastInterest)],
    ['Фактически выплачено',known(loan.pastPaid)],['Погашено основного долга, %',`${Math.round(100*(loan.original-loan.balance)/loan.original)}%`],
  ];
  const projections=[
    ['Ближайший платёж',money(forecast.nextPayment)],['Оставшиеся платежи',forecast.months],
    ['Расчётная дата погашения',!forecast.outstanding&&forecast.endDate?dateLabel(forecast.endDate):'—'],
    ['Будущие проценты',money(forecast.interest)],['Оставшиеся выплаты',money(forecast.total)],
    ['Итоговая переплата',loan.pastInterest==null?'Не указано':money(loan.pastInterest+forecast.interest)],
  ];
  const metrics=items=>`<dl class="loan-metrics">${items.map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
  return `${header(esc(loan.name),esc(loan.bank),btn('Изменить','loan-edit','','',`data-id="${esc(loan.id)}"`)+
    (loan.balance?btn('Внести платёж','loan-pay','','',`data-id="${esc(loan.id)}"`)+btn('Досрочное погашение','loan-extra','primary','',`data-id="${esc(loan.id)}"`):''))}
    <div class="grid"><section class="panel"><h2>По данным кредита</h2>${metrics(facts)}</section>
    <section class="panel"><h2>Прогноз</h2>${metrics(projections)}</section></div>
    <section class="panel block"><h2>График погашения</h2><p class="sub">Предварительный расчёт. Условия банка могут отличаться.</p>
    ${loanCharts(loan,rows,forecast)}
    ${forecast.outstanding?'<p class="sub">Указанного платежа недостаточно для полного погашения в этот срок.</p>':''}
    <div class="chart-scroll block" tabindex="0" role="region" aria-label="График погашения"><table class="loan-table"><thead><tr>
    ${['№','Дата','Платёж','Основной долг','Проценты','Остаток','Статус'].map(label=>`<th scope="col">${label}</th>`).join('')}
    </tr></thead><tbody>${(loan.history??[]).map((row,i)=>`<tr><td>${i+1}</td><td>${dateLabel(row.date)}</td>
    <td>${money(row.amount)}</td><td>${money(row.principal)}</td><td>${money(row.interest)}</td><td>${money(row.balance)}</td><td>Оплачен ${btn('Изменить','loan-history','small quiet','',`data-id="${esc(loan.id)}" data-entry="${esc(row.id)}"`)}</td></tr>`).join('')}${rows.map((row,i)=>`<tr><td>${i+1+(loan.history?.length??0)}</td><td>${dateLabel(row.date)}</td>
    <td>${money(row.amount)}</td><td>${money(row.principal)}</td><td>${money(row.interest)}</td><td>${money(row.balance)}</td><td>По графику</td></tr>`).join('')}</tbody></table></div></section>`;
}

function loanCharts(loan,rows,forecast){
  if(!rows.length)return '';
  const interval=Math.max(1,Math.ceil(rows.length/14));
  const points=[{date:today(),balance:loan.balance},...rows.filter((row,index)=>(index+1)%interval===0||index===rows.length-1)];
  const share=forecast.total?Math.round(100*forecast.interest/forecast.total):0;
  return `<div class="block"><h3>Остаток основного долга</h3>
    <div class="loan-balance-plot" role="list" aria-label="Остаток по датам">${points.map(point=>{
      const title=esc(dateLabel(point.date)+': '+money(point.balance));
      return `<div role="listitem" aria-label="${title}" title="${title}"><span style="height:${100*point.balance/loan.balance}%"></span></div>`;
    }).join('')}</div>
    <h3 class="block">Состав оставшихся выплат</h3>
    <div class="loan-payment-plot" aria-hidden="true"><span style="width:${share}%"></span></div>
    <p class="sub">Основной долг ${money(forecast.total-forecast.interest)} · Проценты ${money(forecast.interest)}</p>
  </div>`;
}

function loanHistoryForm(loan,id){
  const row=loan?.history?.find(item=>item.id===id);
  if(!row)return;
  const transaction=data.tx.find(item=>item.id===id&&item.loanId===loan.id);
  modal('Изменить фактический платёж',`<form id="loan-history-form">
    <input type="hidden" name="id" value="${esc(loan.id)}">
    <input type="hidden" name="entry" value="${esc(id)}">
    <input type="hidden" name="revision" value="${esc(JSON.stringify(row))}">
    <div class="frow">${field('date','Дата оплаты',row.date,'required type="date"')}
    ${selectField('cat','Категория расхода',catOptions('out',transaction?.cat))}</div>${inlineCategory()}
    <div class="frow">${field('principal','Основной долг, ₽',row.principal/100,'required inputmode="decimal"')}
    ${field('interest','Проценты, ₽',row.interest/100,'required inputmode="decimal"')}</div>
    ${formButtons('Сохранить платёж')}</form>`);
}

function updateLoanHistory(v){
  const loan=(data.loans??[]).find(item=>item.id===v.id);
  const index=loan?.history?.findIndex(item=>item.id===v.entry);
  const old=loan?.history?.[index];
  if(!old||v.revision!==JSON.stringify(old))return toast('Платёж уже изменился. Откройте форму повторно.');
  const principal=cents(v.principal),interest=cents(v.interest),amount=principal+interest;
  const delta=old.principal-principal,balance=loan.balance+delta;
  const priorDate=loan.history[index-1]?.date??loan.issued;
  const laterDate=loan.history[index+1]?.date??today();
  if(!v.date||v.date<priorDate||v.date>laterDate||!Number.isSafeInteger(amount)||!Number.isSafeInteger(principal)||
      !Number.isSafeInteger(interest)||principal<=0||interest<0||balance<0||balance>loan.original||
      loan.history.slice(index).some(item=>item.balance+delta<0)){
    return toast('Проверьте дату и суммы. Дата должна быть между соседними платежами.');
  }
  const history=loan.history.map((item,i)=>i<index?item:i===index
    ? {...item,date:v.date,principal,interest,amount,balance:item.balance+delta}
    : {...item,balance:item.balance+delta});
  const updated={...loan,balance,history,nextInterest:null,
    pastPaid:loan.pastPaid==null?null:loan.pastPaid+amount-old.amount,
    pastInterest:loan.pastInterest==null?null:loan.pastInterest+interest-old.interest};
  try{loanMath.schedule(updated);}catch(error){return toast(error.message);}
  const previousCategories=[...data.categories];
  const category=formCategory(v,'out');
  if(!category)return toast('Выберите или добавьте категорию расхода.');
  const tx=data.tx.find(item=>item.id===old.id&&item.loanId===loan.id);
  const transaction={...tx,id:old.id,loanId:loan.id,type:'out',cat:category,date:v.date,amount,note:loan.name,
    created:tx?.created??new Date().toISOString()};
  replace(data.loans,updated);
  replace(data.tx,transaction);
  if(!save()){
    replace(data.loans,loan);
    if(tx)replace(data.tx,tx);else data.tx=data.tx.filter(item=>item.id!==old.id);
    data.categories=previousCategories;
    return;
  }
  dialog.close();
  render();
  toast('Платёж и связанный расход обновлены.');
}

function extraLoanForm(loan){
  if(!loan)return;
  modal('Досрочное погашение',`<form id="loan-extra-form">
    <input type="hidden" name="id" value="${esc(loan.id)}">
    <div class="frow">${field('amount','Сумма досрочного погашения, ₽','','required inputmode="decimal"')}
    ${field('date','Дата',today(),'required type="date"')}</div>
    <p class="sub">Предварительный расчёт с учётом указанной ставки. Комиссии и условия банка могут отличаться.</p>
    ${selectField('strategy','Пересчёт при внесении',option('term','Уменьшить срок','term')+option('payment','Уменьшить платёж','term'))}
    ${selectField('cat','Категория расхода',catOptions('out'))}
    ${inlineCategory()}
    <input type="hidden" name="openingBalance" value="${loan.balance}">
    <input type="hidden" name="occurrence" value="${esc(loan.nextDate)}">
    <div class="form-actions"><button class="btn" type="submit">Рассчитать</button>
    <button class="btn primary" type="submit" name="action" value="record">Внести платёж</button></div>
    <div id="loan-extra-result" aria-live="polite"></div>
  </form>`);
}

function loanPaymentForm(loan,reminderId=''){
  const row=loan&&loanMath.schedule(loan)[0];
  if(!row)return;
  modal('Подтвердить платёж по кредиту',`<form id="loan-pay-form">
    <input type="hidden" name="id" value="${esc(loan.id)}">
    <input type="hidden" name="reminder" value="${esc(reminderId)}">
    <input type="hidden" name="occurrence" value="${esc(loan.nextDate)}">
    <input type="hidden" name="openingBalance" value="${loan.balance}">
    <div class="frow">${field('date','Дата оплаты',today(),'required type="date"')}
    ${selectField('cat','Категория расхода',catOptions('out'))}</div>
    ${inlineCategory()}
    <div class="frow">${field('principal','Основной долг, ₽',row.principal/100,'required inputmode="decimal"')}
    ${field('interest','Проценты, ₽',row.interest/100,'required inputmode="decimal"')}</div>
    ${formButtons('Подтвердить оплату')}
  </form>`);
}

function recordLoanPayment(v){
  const loan=(data.loans??[]).find(item=>item.id===v.id);
  if(!loan||loan.nextDate!==v.occurrence||loan.balance!==Number(v.openingBalance)){
    return toast('График уже изменился. Откройте форму заново.');
  }
  const principal=cents(v.principal), interest=cents(v.interest);
  const amount=principal+interest;
  if(!Number.isSafeInteger(principal)||principal<=0||principal>loan.balance||
      !Number.isSafeInteger(interest)||interest<0||!Number.isSafeInteger(amount)||
      !v.date||v.date<(loan.history?.at(-1)?.date??loan.issued)||v.date>today()){
    return toast('Проверьте дату оплаты и разбивку суммы по данным банка.');
  }
  commitLoanPayment(loan,v,{principal,interest},{
    nextDate:loanMath.dueDate(loan.nextDate,1,loan.anchorDay),months:Math.max(1,loan.months-1),nextInterest:null,
  });
}

function commitLoanPayment(loan,v,{principal,interest},changes){
  const previousCategories=[...data.categories];
  const previousReminders=data.reminders&&[...data.reminders];
  const category=formCategory(v,'out');
  if(!category)return toast('Выберите или добавьте категорию расхода.');
  const id=uid(), balance=loan.balance-principal, amount=principal+interest;
  const entry={id,date:v.date,amount,principal,interest,balance};
  const updated={...loan,...changes,balance,history:[...(loan.history??[]),entry],
    pastPaid:loan.pastPaid==null?null:loan.pastPaid+amount,
    pastInterest:loan.pastInterest==null?null:loan.pastInterest+interest};
  try{loanMath.schedule(updated);}catch(error){
    data.categories=previousCategories;
    return toast(error.message);
  }
  replace(data.loans,updated);
  data.tx.push({id,date:v.date,amount,cat:category,type:'out',note:loan.name,loanId:loan.id,created:new Date().toISOString()});
  const reminder=associatedReminder('loan',loan.id);
  if(reminder&&(!balance||v.reminder===reminder.id||reminder.due===v.occurrence)){
    replace(data.reminders,balance?advanceReminder(reminder):{...reminder,completed:true});
  }
  if(!save()){
    replace(data.loans,loan);
    data.tx.pop();
    data.categories=previousCategories;
    data.reminders=previousReminders;
    return;
  }
  dialog.close();
  render();
  toast('Платёж учтён в расходах.');
}

function recordExtra(v){
  const loan=(data.loans??[]).find(item=>item.id===v.id);
  if(!loan||loan.balance!==Number(v.openingBalance)||loan.nextDate!==v.occurrence){
    return toast('График уже изменился. Откройте форму заново.');
  }
  if(!v.date||v.date>today()||v.date<(loan.history?.at(-1)?.date??loan.issued)||v.date>loan.nextDate){
    return toast('Укажите фактическую дату не позже ближайшего платежа. Сначала внесите предшествующие оплаты.');
  }
  try{
    const principal=cents(v.amount);
    const result=loanMath.simulate(loan,principal,v.date,v.strategy);
    const payment=v.strategy==='term'
      ? loan.payment??loanMath.installment(loan.balance,loan.rate/1200,loan.months,loan.type)
      : loanMath.installment(result.remaining,loan.rate/1200,loan.months,loan.type);
    commitLoanPayment(loan,v,{principal,interest:result.accrued},{
      months:Math.max(1,result.rows.length),payment:payment||null,
      principalPerMonth:v.strategy==='term'?loan.principalPerMonth??Math.ceil(loan.balance/loan.months):Math.ceil(result.remaining/loan.months),
      nextInterest:result.rows[0]?.interest??null,
    });
  }catch(error){toast(error.message);}
}

function calculateExtra(v){
  const loan=(data.loans??[]).find(item=>item.id===v.id);
  if(!loan)return;
  const output=$('#loan-extra-result');
  try{
    const amount=cents(v.amount);
    const term=loanMath.simulate(loan,amount,v.date,'term');
    const reduced=loanMath.simulate(loan,amount,v.date,'payment');
    const date=value=>value?dateLabel(value):'—';
    const values=[
      ['Остаток после взноса',money(loan.balance),money(term.remaining),money(reduced.remaining)],
      ['Ближайший платёж',... [term.before,term.after,reduced.after].map(r=>money(r.nextPayment))],
      ['Платежей осталось',term.before.months,term.after.months,reduced.after.months],
      ['Сокращение срока, мес.','—',term.before.months-term.after.months,term.before.months-reduced.after.months],
      ['Уменьшение платежа','—',money(term.before.nextPayment-term.after.nextPayment),money(term.before.nextPayment-reduced.after.nextPayment)],
      ['Дата погашения',...[term.before,term.after,reduced.after].map(r=>date(r.endDate))],
      ['Будущие проценты',...[term.before,term.after,reduced.after].map(r=>money(r.interest))],
      ['Всего к выплате',...[term.before,term.after,reduced.after].map(r=>money(r.total))],
      ['Экономия на процентах','—',money(term.before.interest-term.after.interest),money(term.before.interest-reduced.after.interest)],
    ];
    output.innerHTML=`<div class="chart-scroll" tabindex="0" role="region" aria-label="Сравнение вариантов"><table class="loan-table"><thead><tr>
      <th>Показатель</th><th>До взноса</th><th>Меньше срок</th><th>Меньше платёж</th></tr></thead>
      <tbody>${values.map(([label,...cells])=>`<tr><th scope="row">${label}</th>${cells.map(cell=>`<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }catch(error){output.textContent=error.message;}
}
