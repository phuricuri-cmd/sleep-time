/* SLEEP TIME — no dependencies, no analytics, no server requests. */
(() => {
  'use strict';
  const STORAGE = 'anko.sleep-time.v1';
  const byId = id => document.getElementById(id);
  const defaults = () => ({
    version: 1,
    profile: 'work',
    profiles: {
      work: { wake: '07:30', sleepGoal: 480, latency: 20, winddown: 45, wakeWindow: 15 },
      off: { wake: '09:00', sleepGoal: 510, latency: 20, winddown: 45, wakeWindow: 15 }
    },
    cycleEstimate: 90,
    theme: 'light',
    nights: []
  });
  const timeValid = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  const dateValid = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(v + 'T12:00:00').getTime());
  const validFrom = input => {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Неверный формат файла');
    const fresh = defaults();
    if (input.profile === 'off') fresh.profile = 'off';
    if (input.theme === 'night') fresh.theme = 'night';
    if ([80,90,100].includes(+input.cycleEstimate)) fresh.cycleEstimate = +input.cycleEstimate;
    for (const p of ['work','off']) {
      const x = input.profiles?.[p];
      if (!x || typeof x !== 'object') continue;
      if (timeValid(x.wake)) fresh.profiles[p].wake = x.wake;
      for (const [k,allowed] of Object.entries({sleepGoal:[420,450,480,510,540],latency:[10,15,20,30,45,60],winddown:[15,30,45,60],wakeWindow:[0,15,30]})) {
        if (allowed.includes(+x[k])) fresh.profiles[p][k] = +x[k];
      }
    }
    if (Array.isArray(input.nights)) {
      fresh.nights = input.nights.slice(0,2000).filter(x=> x && dateValid(x.date) && timeValid(x.bed) && timeValid(x.asleep) && timeValid(x.wake) && [1,2,3,4,5].includes(+x.energy)).map(x=>({date:x.date,bed:x.bed,asleep:x.asleep,wake:x.wake,energy:+x.energy,note:typeof x.note==='string'?x.note.slice(0,400):''}));
    }
    return fresh;
  };
  const load = () => {try {let raw=localStorage.getItem(STORAGE);return raw?validFrom(JSON.parse(raw)):defaults();} catch(err){console.warn('Sleep Time: cannot load settings',err);return defaults();}};
  let state = load();
  const save = () => {try {localStorage.setItem(STORAGE, JSON.stringify(state));return true;} catch(err){console.warn('Sleep Time: cannot save',err);toast('Не получилось сохранить данные. Проверь место в браузере.');return false;}};
  const minutes = value => {const [h,m] = value.split(':').map(Number);return h*60+m;};
  const clock = value => {let t=((Math.round(value)%1440)+1440)%1440;return `${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`;};
  const difference = (start,end) => (minutes(end)-minutes(start)+1440)%1440;
  const duration = n => {let h=Math.floor(n/60),m=n%60;return `${h?`${h} ч`:''}${h&&m?' ':''}${m?`${m} мин`:''}`||'0 мин';};
  const profile = () => state.profiles[state.profile];
  const plan = () => {let p=profile(),w=minutes(p.wake);return {...p, wind:w-p.sleepGoal-p.latency-p.winddown,bed:w-p.sleepGoal-p.latency,asleep:w-p.sleepGoal,wakeMinutes:w};};
  let toastTimer;
  function toast(message){const el=byId('toast');el.textContent=message;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{el.hidden=true;},3500);}
  const cleanDate = () => {const now=new Date();return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;};
  const dayName = str => {let d=new Date(str+'T12:00:00');return d.toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'});};
  function renderPlan(){
    const p=plan();
    for(const id of ['wakeTime','sleepGoal','latency','winddown','wakeWindow']) byId(id).value = id==='wakeTime'?p.wake:String(p[id]);
    document.querySelectorAll('[data-profile]').forEach(x=>{x.classList.toggle('active',x.dataset.profile===state.profile);x.setAttribute('aria-pressed',String(x.dataset.profile===state.profile));});
    byId('resultProfile').textContent=state.profile==='work'?'WORK DAY':'DAY OFF';
    byId('resultBed').textContent=clock(p.bed);byId('resultWind').textContent=clock(p.wind);byId('resultAsleep').textContent=clock(p.asleep);
    byId('resultWake').textContent=p.wake;byId('realAlarm').textContent=p.wake;
    byId('resultWindow').textContent=p.wakeWindow?`${clock(p.wakeMinutes-p.wakeWindow)}–${p.wake}`:`ровно ${p.wake}`;
    byId('resultDescription').textContent=`Цель — ${duration(p.sleepGoal)} сна · +${p.latency} мин на засыпание`;
    renderCycles();
  }
  function renderCycles(){
    byId('cycleEstimate').value=String(state.cycleEstimate);
    const wake=minutes(profile().wake),latency=profile().latency;
    for(const [n,prefix] of [[5,'five'],[6,'six']]){
      const d=state.cycleEstimate*n;
      byId(prefix+'Hours').textContent=duration(d);
      byId(prefix+'Bed').textContent=clock(wake-d-latency);
      byId(prefix+'Asleep').textContent=clock(wake-d);
      byId(prefix+'Note').textContent=d<420?'Меньше 7 часов: лучше не сокращать сон ради циклов.':d>540?'Больше 9 часов: проверь, подходит ли тебе такая длительность.':'Укладывается в 7–9 часов, но лёгкая фаза не гарантирована.';
    }
  }
  function setTab(key){
    document.querySelectorAll('.tab').forEach(button=>{
      const active=button.dataset.tab===key;
      button.classList.toggle('active',active);
      if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
    });
    document.querySelectorAll('.pane').forEach(pane=>{const show=pane.id==='tab-'+key;pane.hidden=!show;pane.classList.toggle('active',show);});
  }
  const applyTheme = () => {document.body.classList.toggle('night',state.theme==='night');document.querySelector('meta[name="theme-color"]').content=state.theme==='night'?'#272535':'#eae6d8';};
  for(const tab of document.querySelectorAll('.tab')) tab.addEventListener('click',()=>setTab(tab.dataset.tab));
  for(const btn of document.querySelectorAll('[data-profile]')) btn.addEventListener('click',()=>{state.profile=btn.dataset.profile;save();renderPlan();});
  ['wakeTime','sleepGoal','latency','winddown','wakeWindow'].forEach(id=>byId(id).addEventListener('change',()=>{
    const value=byId(id).value;
    if(id==='wakeTime'){if(!timeValid(value))return;profile().wake=value;}
    else profile()[id]=Number(value);
    save();renderPlan();
  }));
  byId('cycleEstimate').addEventListener('change',e=>{state.cycleEstimate=Number(e.target.value);save();renderCycles();});
  byId('themeButton').addEventListener('click',()=>{state.theme=state.theme==='night'?'light':'night';applyTheme();save();});
  function printablePlan(){const p=plan(),day=state.profile==='work'?'Рабочий день':'Выходной';return `SLEEP TIME · ${day}\nПодготовка: ${clock(p.wind)}\nВ кровать: ${clock(p.bed)}\nЗаснуть примерно: ${clock(p.asleep)}\nСон: ${duration(p.sleepGoal)}\nПодъём: ${p.wake}\nГибкое окно: ${p.wakeWindow?clock(p.wakeMinutes-p.wakeWindow)+'–'+p.wake:'не задано'}\n\nВажно: это план по времени, а не определение фаз сна. Для надёжного подъёма используй системный будильник.`;}
  const dl = (blob,name) => {const a=document.createElement('a');let url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),120000);};
  byId('copyPlan').addEventListener('click',async()=>{try{if(navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(printablePlan());else {let area=document.createElement('textarea');area.value=printablePlan();area.style.position='fixed';area.style.opacity='0';document.body.append(area);area.select();if(!document.execCommand('copy'))throw Error('copy');area.remove();}toast('План скопирован!');}catch(e){toast('Копирование недоступно — сохрани план картинкой.');}});
  const asImage = () => {
    const c=document.createElement('canvas'),s=2;c.width=900*s;c.height=1100*s;const ctx=c.getContext('2d');ctx.scale(s,s);
    const text=(x,y,str,font,color='#272733')=>{ctx.fillStyle=color;ctx.font=font;ctx.fillText(str,x,y);};
    const rect=(x,y,w,h,fill,stroke='#272733',width=3)=>{ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.strokeRect(x,y,w,h);}};
    const p=plan(),name=state.profile==='work'?'РАБОЧИЙ ДЕНЬ':'ВЫХОДНОЙ';
    ctx.fillStyle='#eee9db';ctx.fillRect(0,0,900,1100);rect(34,34,832,1032,'#faf7ed',null);rect(34,34,832,78,'#272733',null);
    text(64,85,'☾  SLEEP TIME', 'bold 33px monospace','#fffaf0');text(64,158,'YOUR PERSONAL SLEEP RITUAL', 'bold 16px monospace','#7762b2');
    text(64,223,'План на ночь', '44px Georgia');rect(64,251,772,55,'#dbeee2');text(92,288,name,'bold 19px monospace');
    rect(64,333,772,270,'#ebe3fc');text(92,385,'В КРОВАТЬ', 'bold 19px monospace');text(89,504,clock(p.bed),'bold 116px monospace');text(92,558,`Цель: ${duration(p.sleepGoal)} сна`, 'bold 21px monospace');
    const rows=[['НАЧАТЬ ПОДГОТОВКУ',clock(p.wind)],['ОЖИДАЕМОЕ ЗАСЫПАНИЕ',clock(p.asleep)],['ПОДЪЁМ',p.wake],['ГИБКОЕ ОКНО',p.wakeWindow?`${clock(p.wakeMinutes-p.wakeWindow)} – ${p.wake}`:'без окна']];
    rows.forEach(([label,value],i)=>{const y=645+i*79;ctx.strokeStyle='#c2b9c9';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(64,y-22);ctx.lineTo(836,y-22);ctx.stroke();text(72,y+5,label,'bold 16px monospace');ctx.font='bold 23px monospace';ctx.fillStyle='#272733';ctx.textAlign='right';ctx.fillText(value,826,y+5);ctx.textAlign='left';});
    rect(64,966,772,63,'#272733',null);text(83,1006,'НЕ ДАТЧИК ФАЗ · БУДИЛЬНИК НА ТЕЛЕФОНЕ', 'bold 17px monospace','#faf7ed');
    return c;
  };
  const getPng = canvas=>new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('PNG failed')),'image/png'));
  byId('pngPlan').addEventListener('click',async()=>{try{dl(await getPng(asImage()),'sleep-time-plan.png');toast('План сохранён в PNG!');}catch(e){toast('Не получилось сохранить PNG.');}});
  byId('sharePlan').addEventListener('click',async()=>{
    try{const blob=await getPng(asImage());const file=new File([blob],'sleep-time-plan.png',{type:'image/png'});
      if(navigator.share && (!navigator.canShare || navigator.canShare({files:[file]}))){await navigator.share({files:[file],title:'Мой план сна'});}
      else{dl(blob,'sleep-time-plan.png');toast('PNG сохранён — отправь его из галереи или файлов.');}
    }catch(e){if(e.name!=='AbortError')toast('Не удалось поделиться. Попробуй кнопку PNG.');}
  });
  function logStats(){
    const nights=state.nights.slice().sort((a,b)=>b.date.localeCompare(a.date));
    byId('nightCount').textContent=String(nights.length);
    const valid=nights.map(n=>difference(n.asleep,n.wake)).filter(x=>x>=1&&x<=960);
    byId('avgSleep').textContent=valid.length?duration(Math.round(valid.reduce((a,b)=>a+b,0)/valid.length)):'—';
    byId('avgEnergy').textContent=nights.length?(nights.reduce((s,n)=>s+n.energy,0)/nights.length).toFixed(1)+' / 5':'—';
    const list=byId('journalList');list.replaceChildren();
    if(!nights.length){const e=document.createElement('div');e.className='empty-state';e.textContent='Пока нет записей. ✦';list.append(e);return;}
    for(const entry of nights){
      const article=document.createElement('article');article.className='night-entry';
      const main=document.createElement('div');main.className='night-main';
      const left=document.createElement('div');const title=document.createElement('strong');title.textContent=dayName(entry.date);const desc=document.createElement('small');desc.textContent=`${entry.asleep}–${entry.wake} · ≈ ${duration(difference(entry.asleep,entry.wake))} сна`;left.append(title,desc);
      const rating=document.createElement('strong');rating.className='night-rating';rating.textContent='✦'.repeat(entry.energy)+'·'.repeat(5-entry.energy);rating.setAttribute('aria-label',`Бодрость ${entry.energy} из 5`);main.append(left,rating);article.append(main);
      if(entry.note){const note=document.createElement('p');note.className='night-note';note.textContent=entry.note;article.append(note);}
      const bottom=document.createElement('div');bottom.className='night-bottom';const small=document.createElement('small');small.textContent=`Легла в ${entry.bed}`;small.style.color='var(--muted)';const remove=document.createElement('button');remove.type='button';remove.className='text-button';remove.textContent='Удалить';remove.addEventListener('click',()=>{if(confirm('Удалить запись за '+dayName(entry.date)+'?')){state.nights=state.nights.filter(n=>n.date!==entry.date);save();logStats();toast('Запись удалена');}});bottom.append(small,remove);article.append(bottom);list.append(article);
    }
  }
  byId('journalForm').addEventListener('submit',e=>{
    e.preventDefault();const date=byId('sleepDate').value,bed=byId('wentToBed').value,asleep=byId('fellAsleep').value,wake=byId('wokeUp').value,energy=+document.querySelector('input[name="energy"]:checked').value,note=byId('nightNote').value.trim().slice(0,400);
    if(!dateValid(date)||![bed,asleep,wake].every(timeValid))return toast('Проверь дату и время');
    const sleepDiff=difference(asleep,wake),fallDiff=difference(bed,asleep);
    if(sleepDiff===0||sleepDiff>960){return toast('Проверь времена сна: длительность должна быть не больше 16 часов');}
    if(fallDiff>300){return toast('Проверь время засыпания: оно не должно быть более чем через 5 часов после того, как легла');}
    const existing=state.nights.some(n=>n.date===date);
    if(existing&&!confirm('Запись на эту дату уже есть. Заменить её?'))return;
    state.nights=state.nights.filter(n=>n.date!==date);state.nights.push({date,bed,asleep,wake,energy,note});
    save();logStats();toast('Ночь записана! ☾');byId('nightNote').value='';
  });
  byId('exportData').addEventListener('click',()=>{dl(new Blob([JSON.stringify(state,null,2)],{type:'application/json;charset=utf-8'}),`sleep-time-backup-${cleanDate()}.json`);toast('Резервная копия скачана');});
  byId('importFile').addEventListener('change',async e=>{
    const f=e.target.files?.[0];if(!f)return;
    if(f.size>1000000){toast('Файл слишком большой');e.target.value='';return;}
    try{const content=JSON.parse(await f.text());if(content.version!==1||!content.profiles||!Array.isArray(content.nights))throw Error('Файл не является резервной копией SLEEP TIME');if(!confirm('Заменить текущие настройки и дневник данными из файла?'))return;state=validFrom(content);save();applyTheme();renderPlan();logStats();setTab('plan');toast('Данные восстановлены!');}
    catch(err){toast('Ошибка импорта: неверный файл');console.warn(err);}
    finally{e.target.value='';}
  });
  byId('resetData').addEventListener('click',()=>{if(!confirm('Полностью удалить все записи сна и настройки? Это нельзя отменить.'))return;state=defaults();save();applyTheme();renderPlan();logStats();setTab('plan');toast('Все данные сброшены');});
  const setJournalDefaults=()=>{byId('sleepDate').value=cleanDate();byId('wentToBed').value=clock(plan().bed);byId('fellAsleep').value=clock(plan().asleep);byId('wokeUp').value=plan().wake;};
  // Installation is available only in a secure context; the static app still opens by file://.
  let deferredPrompt=null;
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();deferredPrompt=event;byId('installButton').hidden=false;byId('installationState').textContent='Нажми «Установить» ниже или открой меню браузера.';});
  byId('installButton').addEventListener('click',async()=>{if(!deferredPrompt){toast('Открой меню Chrome → Установить приложение');return;}const p=deferredPrompt;deferredPrompt=null;byId('installButton').hidden=true;try{await p.prompt();}catch(e){console.warn('Install prompt failed',e);}});
  window.addEventListener('appinstalled',()=>{byId('installButton').hidden=true;byId('installationState').textContent='Установлено! Ищи иконку SLEEP TIME на главном экране.';});
  if(window.matchMedia('(display-mode:standalone)').matches){byId('installationState').textContent='Ты открыла установленное приложение. ✦';}
  else if(location.protocol==='file:'){byId('installationState').textContent='Открыто как локальный HTML. Расчёты и дневник работают, но для установки с иконкой нужна публикация на HTTPS.';}
  const secure = location.protocol==='https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  if(secure && 'serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('Offline cache unavailable',e)));}
  byId('clockLocal').textContent='OFFLINE / NO ACCOUNT';
  applyTheme();renderPlan();logStats();setJournalDefaults();
})();
