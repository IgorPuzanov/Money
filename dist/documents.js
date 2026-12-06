'use strict';

const documentFields={kind:'Тип документа',source:'Источник'};
const directoryFields={...documentFields,bank:'Банк',loanName:'Название кредита',paymentName:'Название платежа'};

function documentOptions(key){
  return data.documentLists?.[key]??[];
}

function documentLabel(record,key){
  return documentOptions(key).find(item=>item.id===record[key])?.name
    ?? record[key+'Label'] ?? (key==='kind'?docTypes[record.kind]:null) ?? '';
}

function documentSelector(record,key){
  const selected=record[key]??'';
  const entries=documentOptions(key).filter(item=>!item.archived||item.id===selected);
  const fallback=documentLabel(record,key);
  const existing=selected&&fallback&&!entries.some(item=>item.id===selected)?option(selected,fallback,selected):'';
  return `${selectField(key,documentFields[key],option('','Без значения',selected)+existing+
    entries.map(item=>option(item.id,item.name,selected)).join(''))}
    <details><summary>+ Добавить</summary>${field(key+'New',documentFields[key],'','maxlength="80"')}</details>`;
}

function documentMetadata(v,record={}){
  const pending=[];
  const result={...record};
  for(const key of Object.keys(documentFields)){
    const name=v[key+'New'].trim().replace(/\s+/g,' ');
    const list=documentOptions(key);
    const picked=list.find(item=>item.id===v[key]);
    if(name){
      const match=list.find(item=>normalizedCategory(item.name)===normalizedCategory(name));
      const item=match?{...match,archived:false}:{id:uid(),name};
      result[key]=item.id;
      result[key+'Label']=item.name;
      if(!match||match.archived)pending.push({key,item});
    }else{
      result[key]=v[key];
      result[key+'Label']=picked?.name??(v[key]&&v[key]===record[key]?documentLabel(record,key):'');
    }
  }
  return {result,pending};
}

function rememberDocumentOptions(pending){
  if(!pending.length)return;
  data.documentLists??={};
  for(const {key,item} of pending){
    data.documentLists[key]??=[];
    replace(data.documentLists[key],item);
  }
  save();
}

function documentMetaFields(record={}){
  return `${documentSelector(record,'kind')}${documentSelector(record,'source')}
    ${field('title','Название',record.title??'','maxlength="100"')}
    ${field('merchant','Магазин или организация',record.merchant??'','maxlength="100"')}
    ${selectField('suggestedCat','Категория расхода',catOptions('out',record.suggestedCat))}
    <div class="frow">${field('date','Дата документа',record.date??today(),'type="date" required min="1900-01-01" max="2200-12-31"')}
    ${field('amount','Сумма, ₽',record.amount?record.amount/100:'','inputmode="decimal" placeholder="Необязательно"')}</div>`;
}

async function editDocument(id){
  try{
    const record=await docs('get',id);
    if(!record)return toast('Документ недоступен.');
    modal('Изменить документ',`<form id="doc-edit-form"><input type="hidden" name="id" value="${esc(id)}">
      ${documentMetaFields(record)}
      ${formButtons('Сохранить сведения')}</form>`);
  }catch{toast('Не удалось открыть документ.');}
}

async function saveDocument(v,form,file){
  const editing=form.getAttribute('id')==='doc-edit-form';
  if(!editing&&!file)return toast('Выберите или сделайте фото.');
  const amount=v.amount.trim()?cents(v.amount):0;
  if(!Number.isSafeInteger(amount)||amount<0)return toast('Укажите сумму или оставьте поле пустым.');
  if(!v.date)return toast('Укажите дату документа.');
  const submitters=[...form.querySelectorAll('button[type=submit]')];
  submitters.forEach(button=>button.disabled=true);
  try{
    const previous=editing?await docs('get',v.id):{id:uid(),filename:file.name,blob:file};
    if(!previous)return toast('Документ недоступен.');
    const {result,pending}=documentMetadata(v,previous);
    const record={...result,title:v.title.trim()||result.kindLabel||'Документ',date:v.date,amount,merchant:v.merchant.trim(),suggestedCat:v.suggestedCat};
    await docs('put',record);
    rememberDocumentOptions(pending);
    pickedFile=undefined;
    clearPreview();
    if(editing){
      render();
      await documentView(record.id);
      toast('Сведения сохранены.');
    }else if(v.after==='operation'){
      operationForm(adjustment(record));
      render();
      toast('Оригинал сохранён в архиве.');
    }else{
      dialog.close();
      go('archive');
      render();
      toast('Документ сохранён.');
    }
  }catch{
    toast('Не удалось сохранить документ. Проверьте доступное место.');
  }finally{
    submitters.forEach(button=>button.disabled=false);
  }
}

function documentDirectory(){
  modal('Справочники',field('directorySearch','Поиск','','type="search" autocomplete="off"')+Object.entries(directoryFields).map(([key,label])=>`
    <section class="block"><h3>${label}</h3>${documentOptions(key).map(item=>`
      <div class="row directory-row" data-directory-name="${esc(normalizedCategory(item.name))}"><span>${esc(item.name)}${item.archived?' · В архиве':''}</span>
      <div class="buttons">${btn('↑','doc-directory-up','small quiet','',`data-key="${key}" data-id="${esc(item.id)}" aria-label="Переместить выше"`)}
      ${btn('↓','doc-directory-down','small quiet','',`data-key="${key}" data-id="${esc(item.id)}" aria-label="Переместить ниже"`)}
      ${btn('Изменить','doc-directory-edit','small','','data-key="'+key+'" data-id="'+esc(item.id)+'"')}</div></div>`).join('')||empty('Позиций пока нет.')}
      ${btn('+ Добавить','doc-directory-edit','small','','data-key="'+key+'"')}</section>`).join(''));
}

function documentOptionForm(key,id){
  if(!Object.hasOwn(directoryFields,key))return;
  const item=documentOptions(key).find(entry=>entry.id===id);
  modal(item?'Изменить позицию':'Добавить позицию',`<form id="doc-option-form">
    <input type="hidden" name="key" value="${key}"><input type="hidden" name="id" value="${esc(id??'')}">
    ${field('name',directoryFields[key],item?.name??'','required maxlength="80"')}
    ${item?`<label><input type="checkbox" name="archived" ${item.archived?'checked':''}> Архивировать позицию</label>`:''}
    ${formButtons('Сохранить',item?btn('Удалить','doc-directory-remove','danger','',`data-key="${key}" data-id="${esc(item.id)}"`):'')}</form>`);
}

function filterDocumentOptions(input){
  const query=normalizedCategory(input.value);
  for(const row of dialog.querySelectorAll('[data-directory-name]')){
    row.hidden=!row.dataset.directoryName.includes(query);
  }
}

function moveDocumentOption(key,id,direction){
  if(!Object.hasOwn(directoryFields,key))return;
  const items=documentOptions(key), index=items.findIndex(item=>item.id===id), next=index+direction;
  if(index<0||next<0||next>=items.length)return;
  [items[index],items[next]]=[items[next],items[index]];
  if(save())documentDirectory();
  else [items[index],items[next]]=[items[next],items[index]];
}

async function removeDocumentOption(key,id){
  if(!Object.hasOwn(directoryFields,key))return;
  const list=documentOptions(key),item=list.find(value=>value.id===id);
  if(!item)return;
  try{
    const records=Object.hasOwn(documentFields,key)?await docs('getAll'):[];
    if(records.some(record=>record[key]===id)||(key==='paymentName'?data.payments:data.loans??[]).some(record=>!Object.hasOwn(documentFields,key)&&normalizedCategory(record[key==='bank'?'bank':'name']??'')===normalizedCategory(item.name))){
      replace(list,{...item,archived:true});
      if(save()){documentDirectory();toast('Позиция архивирована. Связанные документы сохранены.');}
    }else{
      data.documentLists[key]=list.filter(value=>value.id!==id);
      if(save())documentDirectory();
      else data.documentLists[key]=list;
    }
  }catch{toast('Архив недоступен. Позиция сохранена.');}
}

function directoryNameField(key,name,value='',required=false){
  const listId='names-'+key;
  const entries=documentOptions(key).filter(item=>!item.archived);
  return field(name,directoryFields[key],value,'maxlength="80" list="'+listId+'" '+(required?'required':''))+
    '<datalist id="'+listId+'">'+entries.map(item=>option(item.name,item.name,'')).join('')+'</datalist>';
}
function rememberDirectoryName(key,value){
  const name=value.trim().replace(/\s+/g,' ');
  if(!name||documentOptions(key).some(item=>normalizedCategory(item.name)===normalizedCategory(name)))return;
  data.documentLists??={};
  data.documentLists[key]??=[];
  data.documentLists[key].push({id:uid(),name});
}
function receiptPurchase(title){
  if(!title)return {};
  const stores=[
    [/магнит/i,'Магнит','Покупка в Магните','food'],
    [/пят[её]рочк/i,'Пятёрочка','Покупка в Пятёрочке','food'],
    [/к\s*&\s*б|красное\s+и\s+белое/i,'Красное и Белое','Покупка в К&Б','food'],
    [/(?:азс|газпромнефть|лукойл|роснефть)/i,title,'Заправка на АЗС','fuel'],
  ];
  const match=stores.find(([pattern])=>pattern.test(title));
  if(!match)return {title,merchant:title};
  const [,merchant,name,group]=match;
  const candidates=group==='fuel'?/бензин|топливо|азс|заправк/i:/продукт|питан|супермаркет/i;
  const category=data.categories.find(item=>item.type==='out'&&!item.archived&&candidates.test(item.name));
  return {title:name,merchant,category:category?.id??''};
}

function saveDocumentOption(v){
  if(!Object.hasOwn(documentFields,v.key))return;
  const name=v.name.trim().replace(/\s+/g,' ');
  if(!name)return toast('Введите название.');
  const entries=documentOptions(v.key);
  if(entries.some(item=>item.id!==v.id&&normalizedCategory(item.name)===normalizedCategory(name)))return toast('Такая позиция уже есть.');
  data.documentLists??={};
  data.documentLists[v.key]??=[];
  replace(data.documentLists[v.key],{id:v.id||uid(),name,archived:!!v.archived});
  if(save())documentDirectory();
}

function receiptQr(value){
  try{
    const params=new URLSearchParams(value.includes('?')?value.slice(value.indexOf('?')+1):value);
    if(!params.get('fn')||!params.get('i')||!params.get('fp'))return null;
    const stamp=params.get('t')??'';
    const price=params.get('s')??'';
    if(!/^\d{8}T\d{4}(?:\d{2})?$/.test(stamp)||!/^\d+(?:[.,]\d{2})?$/.test(price))return null;
    const date=stamp.slice(0,4)+'-'+stamp.slice(4,6)+'-'+stamp.slice(6,8);
    const amount=cents(price);
    if(dateKey(parseDay(date))!==date||!Number.isSafeInteger(amount)||amount<=0)return null;
    return {date,amount};
  }catch{return null;}
}

async function readReceiptQr(file){
  if(typeof createImageBitmap!=='function')return null;
  let image;
  try{
    image=await createImageBitmap(file);
    if(typeof BarcodeDetector==='function'){
      try{
        const detector=new BarcodeDetector({formats:['qr_code']});
        const results=await detector.detect(image);
        const result=results.map(item=>receiptQr(item.rawValue)).find(Boolean);
        if(result)return result;
      }catch{/* A browser may expose the API without supporting QR. */}
    }
    const decode=await localQrDecoder();
    const canvas=document.createElement('canvas');
    const scale=Math.min(1,1600/Math.max(image.width,image.height));
    canvas.width=Math.max(1,Math.round(image.width*scale));
    canvas.height=Math.max(1,Math.round(image.height*scale));
    const context=canvas.getContext('2d',{willReadFrequently:true});
    if(!context)return null;
    context.drawImage(image,0,0,canvas.width,canvas.height);
    const {data}=context.getImageData(0,0,canvas.width,canvas.height);
    const result=decode(data,canvas.width,canvas.height);
    return result?receiptQr(result.data):null;
  }catch{return null;}
  finally{image?.close();}
}

let qrLoader;
function localQrDecoder(){
  if(window.jsQR)return Promise.resolve(window.jsQR);
  return qrLoader??=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='vendor/jsQR-1.4.0.js';
    script.onload=()=>window.jsQR?resolve(window.jsQR):reject(new Error('QR decoder unavailable'));
    script.onerror=()=>{
      qrLoader=null;
      script.remove();
      reject(new Error('QR decoder unavailable'));
    };
    document.head.append(script);
  });
}

async function receiptCopy(file,rotate=false){
  if(typeof createImageBitmap!=='function')return null;
  let image;
  try{
    image=await createImageBitmap(file,{imageOrientation:'from-image'});
    const scale=Math.min(1,2200/Math.max(image.width,image.height));
    const canvas=document.createElement('canvas');
    const width=Math.max(1,Math.round(image.width*scale));
    const height=Math.max(1,Math.round(image.height*scale));
    canvas.width=rotate?height:width;
    canvas.height=rotate?width:height;
    const context=canvas.getContext('2d');
    if(!context)return null;
    context.fillStyle='white';
    context.fillRect(0,0,canvas.width,canvas.height);
    context.filter='grayscale(1) contrast(1.55)';
    if(rotate){context.translate(height,0);context.rotate(Math.PI/2);}
    context.drawImage(image,0,0,width,height);
    context.resetTransform();
    const prepared=straightenReceipt(canvas,context)??canvas;
    return await new Promise(resolve=>prepared.toBlob(resolve,'image/png'));
  }catch{return null;}
  finally{image?.close();}
}

function straightenReceipt(canvas,context){
  const {width,height}=canvas;
  if(width<100||height<100)return null;
  const pixels=context.getImageData(0,0,width,height).data;
  const stride=Math.max(2,Math.round(width/250));
  const bright=(x,y)=>pixels[(y*width+x)*4]>200;
  const samples=[];
  for(let y=Math.round(height*.05);y<height*.95;y+=Math.max(4,Math.round(height/75))){
    let first=-1,last=-1;
    for(let x=0;x<width;x+=stride){
      if(bright(x,y)&&x+stride<width&&bright(x+stride,y)){
        if(first<0)first=x;
        last=x+stride;
      }
    }
    if(first>stride&&last<width-stride&&last-first>=width*.3&&last-first<=width*.96){
      samples.push({y,left:first,right:last});
    }
  }
  if(samples.length<12)return null;
  const first=samples[1],last=samples.at(-2);
  if(last.y-first.y<height*.45)return null;
  const topWidth=first.right-first.left,bottomWidth=last.right-last.left;
  if(Math.min(topWidth,bottomWidth)/Math.max(topWidth,bottomWidth)<.6)return null;
  const spread=samples.filter(row=>{
    const portion=(row.y-first.y)/(last.y-first.y);
    const close=(a,b,c)=>Math.abs(a+(b-a)*portion-c)<width*.12;
    return close(first.left,last.left,row.left)&&close(first.right,last.right,row.right);
  }).length;
  if(spread/samples.length<.8)return null;
  const output=document.createElement('canvas');
  output.width=Math.min(width,Math.ceil(Math.max(topWidth,bottomWidth)*1.08));
  output.height=height;
  const target=output.getContext('2d');
  if(!target)return null;
  target.fillStyle='white';
  target.fillRect(0,0,output.width,height);
  for(let y=0;y<height;y++){
    const portion=(y-first.y)/(last.y-first.y);
    const interpolate=(a,b)=>Math.round(a+(b-a)*portion);
    const left=Math.max(0,interpolate(first.left,last.left)-stride*3);
    const right=Math.min(width,interpolate(first.right,last.right)+stride*3);
    if(right<=left)return null;
    target.drawImage(canvas,left,y,right-left,1,0,y,output.width,1);
  }
  return output;
}
