(() => {
  'use strict';
  const themes = {
    pine: {title:'Хвоя', tile:'#214b3c', mark:'#b9edce', chips:['#18372e','#b9e7c9','#bbb2e8']},
    ink: {title:'Чернила', tile:'#2e4474', mark:'#d4eee8', chips:['#25375f','#8ed0c7','#e5a995']},
    night: {title:'Ночь', tile:'#46517a', mark:'#b9edda', chips:['#303b65','#91dbc4','#c7a9ed']}
  };
  const logos = {
    wallet: {title:'Кошелёк', shape:'<path d="M49 25v-3a5 5 0 0 0-5-5H20a5 5 0 0 0-5 5v21a5 5 0 0 0 5 5h24a5 5 0 0 0 5-5v-4m0 0h-9a7 7 0 0 1 0-14h9zM23 40v-5m6 5V29"/><circle cx="42" cy="32" r="1.4"/>'},
    bars: {title:'Столбики', shape:'<path d="M15 44h34M21 36v8m11-16v16m11-25v25" stroke-width="5"/><circle cx="21" cy="25" r="2.5" stroke="none" fill="currentColor"/>'},
    monogram: {title:'Монограмма', shape:'<path d="M13 44V20l9 12 9-12v24m9-24v24m0-12 12-12M40 32l12 12" stroke-width="3.7"/>'}
  };
  const key = 'my-wallet-appearance-v1';
  const defaults = {theme:'pine',logo:'wallet'};
  const dialog = document.getElementById('appearance');
  const openButton = document.getElementById('appearance-open');
  let current = {...defaults};

  function decode(raw) {
    try {
      const saved = JSON.parse(raw);
      return {theme:Object.hasOwn(themes,saved?.theme)?saved.theme:defaults.theme,logo:Object.hasOwn(logos,saved?.logo)?saved.logo:defaults.logo};
    } catch { return {...defaults}; }
  }
  try {current=decode(localStorage.getItem(key));} catch {}

  function logoUrl(logo) {
    const theme=themes[current.theme];
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="17" fill="${theme.tile}"/><g color="${theme.mark}" fill="none" stroke="${theme.mark}" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round">${logos[logo].shape}</g></svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }
  function paint() {
    document.documentElement.dataset.theme=current.theme;
    const image=logoUrl(current.logo);
    document.querySelector('.brand img').src=image;
    document.querySelector('link[rel=icon]').href=image;
    document.querySelector('meta[name=theme-color]').content=themes[current.theme].chips[0];
    if(!dialog.open)return;
    dialog.querySelector('.style-brand img').src=image;
    for(const choice of dialog.querySelectorAll('[data-style-theme]'))choice.setAttribute('aria-pressed',String(choice.dataset.styleTheme===current.theme));
    for(const choice of dialog.querySelectorAll('[data-style-logo]')){
      choice.setAttribute('aria-pressed',String(choice.dataset.styleLogo===current.logo));
      choice.querySelector('img').src=logoUrl(choice.dataset.styleLogo);
    }
  }
  function update(next) {
    current=next;
    try {localStorage.setItem(key,JSON.stringify(current));} catch {}
    paint();
  }
  function open() {
    dialog.innerHTML=`<div class="dialog-title"><h2 id="appearance-title">Оформление</h2><button class="close" type="button" data-style-close aria-label="Закрыть оформление">×</button></div>
      <p class="style-intro">Подберите цвета и знак. Выбор сразу появляется в приложении и сохраняется в этом браузере.</p>
      <div class="style-preview" aria-label="Предпросмотр оформления"><div class="style-brand"><img alt="" src="${logoUrl(current.logo)}">Мой кошелёк</div><div class="style-balance"><div><i></i>Доходы</div><div><i></i>Расходы</div></div></div>
      <fieldset class="style-group"><legend>Цветовая тема</legend><div class="style-choices">${Object.entries(themes).map(([id,t])=>`<button type="button" class="style-choice" data-style-theme="${id}"><span class="style-swatches" aria-hidden="true">${t.chips.map(color=>`<i style="--chip:${color}"></i>`).join('')}</span>${t.title}</button>`).join('')}</div></fieldset>
      <fieldset class="style-group"><legend>Логотип</legend><div class="style-choices">${Object.entries(logos).map(([id,l])=>`<button type="button" class="style-choice" data-style-logo="${id}"><img alt="" src="${logoUrl(id)}">${l.title}</button>`).join('')}</div></fieldset>
      <div class="style-footer"><button type="button" class="btn quiet" data-style-reset>Вернуть исходное</button><button type="button" class="btn primary" data-style-close>Готово</button></div>`;
    dialog.showModal();
    paint();
  }
  openButton.setAttribute('aria-label','Оформление');
  openButton.addEventListener('click',open);
  dialog.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button.hasAttribute('data-style-close'))dialog.close();
    else if(button.hasAttribute('data-style-reset'))update({...defaults});
    else if(button.dataset.styleTheme)update({...current,theme:button.dataset.styleTheme});
    else if(button.dataset.styleLogo)update({...current,logo:button.dataset.styleLogo});
  });
  window.addEventListener('storage',event=>{if(event.key===key){current=decode(event.newValue);paint();}});
  paint();
})();
