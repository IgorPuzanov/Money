'use strict';

const categoryIcons={cats:'Папка',wallet:'Кошелёк',in:'Поступление',out:'Расход',pay:'Платёж',docs:'Документ'};
const categoryColors={blue:'Синий',green:'Зелёный',red:'Красный',purple:'Фиолетовый',gold:'Золотой'};
const normalizedCategory=value=>value.trim().replace(/\s+/g,' ').toLocaleLowerCase('ru');
const legacyCategoryDefaults={
  salary:'Зарплата',rent:'Аренда квартиры · Тюмень','other-in':'Иные доходы',
  loans:'Кредиты',fuel:'Бензин',food:'Питание',sport:'Тренировки',clothes:'Одежда',
  tyumen:'Квартплата · Тюмень',surgut:'Квартплата · Сургут','other-out':'Иные расходы',
};

function migrateCategoryDefaults(ledger){
  if(ledger.categorySchema===1)return ledger;
  const used=new Set([...ledger.tx,...ledger.payments].map(item=>item.cat));
  return {...ledger,categorySchema:1,categories:ledger.categories.filter(item=>
    item.name!==legacyCategoryDefaults[item.id]||item.color||item.icon||item.archived||used.has(item.id)
  )};
}

function categoryMark(category){
  const mark=Object.hasOwn(categoryIcons,category.icon)?category.icon:'cats';
  const color=Object.hasOwn(categoryColors,category.color)?category.color:'blue';
  return `<span class="category-mark category-color-${color}" aria-hidden="true">${icon(mark)}</span>`;
}

function categorySettings(category){
  const type=category?.type??'out';
  const id=esc(category?.id??'');
  const actions=category
    ? btn(category.archived?'Восстановить':'Архивировать','category-archive','quiet','',`data-id="${id}"`)+
      btn('Удалить','category-remove','danger','',`data-id="${id}"`)
    : '';
  modal(category?'Изменить категорию':'Добавить категорию',`<form id="cat-form">
    <input type="hidden" name="id" value="${id}">
    ${field('name','Название',category?.name??'','required maxlength="70"')}
    ${category?`<input type="hidden" name="type" value="${type}">`:selectField('type','Тип',option('out','Расход',type)+option('in','Доход',type))}
    <div class="frow">
      ${selectField('color','Цвет',Object.entries(categoryColors).map(([key,label])=>option(key,label,category?.color??'blue')).join(''))}
      ${selectField('icon','Иконка',Object.entries(categoryIcons).map(([key,label])=>option(key,label,category?.icon??'cats')).join(''))}
    </div>
    ${formButtons('Сохранить категорию',actions)}</form>`);
}

function saveCategory(v){
  const name=v.name.trim().replace(/\s+/g,' ');
  if(!name)return toast('Введите название категории.');
  const old=cat(v.id);
  const type=old?.type??v.type;
  if(!['in','out'].includes(type))return toast('Выберите тип категории.');
  if(data.categories.some(item=>item.id!==v.id&&item.type===type&&normalizedCategory(item.name)===normalizedCategory(name))){
    return toast('Такая категория уже есть.');
  }
  const icon=Object.hasOwn(categoryIcons,v.icon)?v.icon:'cats';
  const color=Object.hasOwn(categoryColors,v.color)?v.color:'blue';
  replace(data.categories,{...old,id:old?.id??uid(),name,type,icon,color});
  finish('Категория сохранена.');
}

function categoryReferences(id){
  return data.tx.some(item=>item.cat===id)||data.payments.some(item=>item.cat===id);
}

function removeCategoryForm(category){
  if(!category)return;
  const id=esc(category.id);
  const alternatives=data.categories.filter(item=>item.id!==category.id&&item.type===category.type&&!item.archived);
  modal('Удалить категорию?',`<form id="category-remove-form"><input type="hidden" name="id" value="${id}">
    ${categoryReferences(category.id)?`<p>Категория связана с записями. Перенесите их в другую категорию или архивируйте текущую.</p>
      ${alternatives.length?selectField('replacement','Перенести записи в',alternatives.map(item=>option(item.id,item.name,'')).join('')):''}
      ${formButtons(alternatives.length?'Перенести и удалить':'Архивировать',alternatives.length?btn('Архивировать','category-archive','quiet','',`data-id="${id}"`):'')}`
      :formButtons('Удалить категорию')}
  </form>`);
}

function archiveCategory(category){
  if(!category)return;
  replace(data.categories,{...category,archived:!category.archived});
  finish(category.archived?'Категория восстановлена.':'Категория архивирована.');
}

function removeCategory(v){
  const category=cat(v.id);
  if(!category)return;
  const changed=[];
  if(categoryReferences(category.id)){
    if(!v.replacement){if(!category.archived)archiveCategory(category);else dialog.close();return;}
    const replacement=cat(v.replacement);
    if(!replacement||replacement.archived||replacement.id===category.id||replacement.type!==category.type){
      return toast('Выберите другую действующую категорию.');
    }
    for(const collection of [data.tx,data.payments]){
      for(const item of collection)if(item.cat===category.id){
        changed.push(item);
        item.cat=replacement.id;
      }
    }
  }
  const previous=data.categories;
  data.categories=previous.filter(item=>item.id!==category.id);
  if(!save()){
    for(const item of changed)item.cat=category.id;
    data.categories=previous;
    return;
  }
  dialog.close();
  go('categories');
  render();
  toast('Категория удалена.');
}

function moveCategory(category,direction){
  if(!category)return;
  const group=data.categories.filter(item=>item.type===category.type&&!!item.archived===!!category.archived);
  const neighbor=group[group.indexOf(category)+direction];
  if(!neighbor)return;
  const from=data.categories.indexOf(category),to=data.categories.indexOf(neighbor);
  [data.categories[from],data.categories[to]]=[data.categories[to],data.categories[from]];
  if(save())render();
  else [data.categories[from],data.categories[to]]=[data.categories[to],data.categories[from]];
}

function categoryCards(type,xs){
  const totals=new Map();
  for(const tx of xs)totals.set(tx.cat,(totals.get(tx.cat)??0)+tx.amount);
  const all=data.categories.filter(item=>item.type===type);
  const cards=items=>items.map((item,index)=>{
    const id=esc(item.id), name=esc(item.name);
    return `<article class="category-card card-btn" data-category-name="${esc(normalizedCategory(item.name))}">
      <button type="button" class="category-card-open" data-act="open-category" data-id="${id}">
        ${categoryMark(item)}<span>${name}</span><strong class="${type==='in'?'inc':'exp'}">${money(totals.get(item.id)??0)}</strong>
      </button>
      <div class="buttons">
        ${index?btn('↑','category-up','small quiet','',`data-id="${id}" aria-label="Переместить выше: ${name}"`):''}
        ${index<items.length-1?btn('↓','category-down','small quiet','',`data-id="${id}" aria-label="Переместить ниже: ${name}"`):''}
        ${btn('Изменить','category-form','small quiet','',`data-id="${id}" aria-label="Изменить: ${name}"`)}
      </div></article>`;
  }).join('');
  const active=all.filter(item=>!item.archived);
  const archived=all.filter(item=>item.archived);
  return `<div class="cards">${cards(active)}</div>${active.length?'':empty('Действующих категорий пока нет.')}
    ${archived.length?`<details class="block category-archive"><summary>Архив</summary><div class="cards block">${cards(archived)}</div></details>`:''}`;
}

function filterCategories(input){
  const query=normalizedCategory(input.value);
  for(const card of document.querySelectorAll('[data-category-name]')){
    card.hidden=!card.dataset.categoryName.includes(query);
    if(query&&!card.hidden&&card.closest('.category-archive'))card.closest('.category-archive').open=true;
  }
}
