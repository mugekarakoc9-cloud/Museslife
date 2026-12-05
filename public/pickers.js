// Optional visual pickers retain native inputs, validation and form values.
export const wrap=(n,size)=>((n%size)+size)%size;
const pad=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const readDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)?new Date(s+'T12:00:00'):new Date();
const make=(tag,cls='',text='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=text;return e;};
let ctx,active,lastTick=0;
function tick(){
 if(localStorage.getItem('ml-sound')==='off'||performance.now()-lastTick<24)return;
 lastTick=performance.now();
 try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;ctx||=new C();ctx.resume().catch(()=>{});const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime;o.type='triangle';o.frequency.setValueAtTime(1100,t);o.frequency.exponentialRampToValueAtTime(620,t+.025);g.gain.setValueAtTime(.035,t);g.gain.exponentialRampToValueAtTime(.001,t+.035);o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+.04);}catch{}
}
function button(text,cls,fn,label){
 const b=make('button',cls,text);b.type='button';if(label)b.setAttribute('aria-label',label);b.addEventListener('click',fn);return b;
}
function dismiss(restore=false){
 if(!active)return;const a=active;active=null;a.trigger.setAttribute('aria-expanded','false');
 if(a.panel.matches(':popover-open'))a.panel.hidePopover();a.panel.remove();
 if(restore&&a.trigger.isConnected)a.trigger.focus({preventScroll:true});
}
function position(){
 if(!active)return;
 const {panel,trigger}=active;if(!trigger.isConnected){dismiss();return;}
 const r=trigger.getBoundingClientRect(),v=window.visualViewport,w=v?.width||innerWidth,h=v?.height||innerHeight,ox=v?.offsetLeft||0,oy=v?.offsetTop||0;
 panel.style.width=Math.min(320,w-24)+'px';const pw=panel.offsetWidth,ph=panel.offsetHeight;
 panel.style.left=Math.max(ox+12,Math.min(r.right-pw,ox+w-pw-12))+'px';
 panel.style.top=Math.max(oy+12,Math.min(r.bottom+8+ph<=oy+h-12?r.bottom+8:r.top-ph-8,oy+h-ph-12))+'px';
}
function open(input,trigger){
 if(active?.trigger===trigger){dismiss(true);return;}dismiss();
 if(input.disabled||input.readOnly)return;
 const panel=make('div','ml-picker');panel.setAttribute('popover','manual');panel.setAttribute('role','dialog');panel.setAttribute('aria-label',input.type==='time'?'Saat seç':'Tarih seç');panel.tabIndex=-1;
 (input.closest('dialog')||document.body).append(panel);active={input,trigger,panel};trigger.setAttribute('aria-expanded','true');
 const header=make('div','ml-picker-head');header.append(make('strong','',input.type==='time'?'Saat seç':'Tarih seç'),button('×','ml-picker-close',()=>dismiss(true),'Kapat'));panel.append(header);
 const actions=make('div','ml-picker-actions');
 function commit(value){
   if(!input.isConnected){dismiss();return;}const old=input.value;input.value=value;
   if(input.value!==value||(value&& !input.validity.valid)){input.value=old;status.textContent='İzin verilen aralıkta bir değer seç.';return;}
   dismiss(true);if(old!==value){input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));}
 }
 const status=make('small','ml-picker-status');status.setAttribute('aria-live','polite');
 if(input.type==='time'){
   const now=new Date(),parts=input.value.split(':');let hour=input.value?Number(parts[0]):now.getHours(),minute=input.value?Number(parts[1]):now.getMinutes();
   const wheels=make('div','ml-wheels');
   function wheel(label,size,get,set){
     const col=make('div','ml-wheel-col');col.append(make('small','',label));
     const spin=make('div','ml-wheel');spin.tabIndex=0;spin.setAttribute('role','spinbutton');spin.setAttribute('aria-label',label);spin.setAttribute('aria-valuemin','0');spin.setAttribute('aria-valuemax',String(size-1));
     let start=null,dragged=false,suppress=0,delta=0;
     const rows=[];
     for(let offset=-2;offset<=2;offset++){
       const b=button('','ml-wheel-row',()=>{if(performance.now()<suppress)return;if(offset)step(offset);},'');b.tabIndex=-1;rows.push(b);spin.append(b);
     }
     function draw(){spin.setAttribute('aria-valuenow',String(get()));spin.setAttribute('aria-valuetext',pad(get()));rows.forEach((b,i)=>{const n=wrap(get()+i-2,size);b.textContent=pad(n);b.setAttribute('aria-label',label+' '+pad(n));b.classList.toggle('selected',i===2);});}
     function step(n){set(wrap(get()+n,size));draw();tick();}
     spin.addEventListener('wheel',e=>{e.preventDefault();delta+=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?120:1);if(Math.abs(delta)>=24){step(Math.sign(delta));delta=0;}},{passive:false});
     spin.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End'].includes(e.key)){e.preventDefault();step(e.key==='Home'?-get():e.key==='End'?size-1-get():e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:e.key==='PageUp'?-5:5);}});
     spin.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0)return;start=e.clientY;dragged=false;});
     spin.addEventListener('pointermove',e=>{if(start===null)return;const distance=start-e.clientY;if(Math.abs(distance)>=28){if(!dragged){dragged=true;spin.setPointerCapture(e.pointerId);}step(Math.trunc(distance/28));start=e.clientY;}});
     const end=()=>{if(dragged)suppress=performance.now()+350;start=null;dragged=false;};
     spin.addEventListener('pointerup',end);spin.addEventListener('pointercancel',end);spin.addEventListener('pointerleave',()=>{if(!dragged)start=null;});
     col.append(spin);draw();return {col,draw};
   }
   const a=wheel('Saat',24,()=>hour,n=>hour=n),b=wheel('Dakika',60,()=>minute,n=>minute=n);wheels.append(a.col,make('span','ml-wheel-colon',':'),b.col);panel.append(wheels);
   actions.append(button('Şimdi','soft',()=>{const n=new Date();hour=n.getHours();minute=n.getMinutes();a.draw();b.draw();tick();}),button('Tamam','primary',()=>commit(pad(hour)+':'+pad(minute))));
 }else{
   let chosen=input.value||key(new Date()),month=readDate(chosen);month.setDate(1);
   const nav=make('div','ml-date-nav'),label=make('strong'),grid=make('div','ml-date-grid');
   function allowed(k){return (!input.min||k>=input.min)&&(!input.max||k<=input.max);}
   function draw(){
     label.textContent=new Intl.DateTimeFormat('tr-TR',{month:'long',year:'numeric'}).format(month);grid.replaceChildren();
     ['Pt','Sa','Ça','Pe','Cu','Ct','Pa'].forEach(t=>grid.append(make('small','',t)));
     for(let i=0;i<(month.getDay()+6)%7;i++)grid.append(make('span'));
     const total=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
     for(let i=1;i<=total;i++){
       const d=new Date(month.getFullYear(),month.getMonth(),i,12),k=key(d),b=button(String(i),'ml-day',()=>{chosen=k;draw();},new Intl.DateTimeFormat('tr-TR',{dateStyle:'full'}).format(d));
       b.disabled=!allowed(k);b.classList.toggle('selected',chosen===k);b.setAttribute('aria-pressed',String(chosen===k));if(k===key(new Date()))b.classList.add('today');grid.append(b);
     }
   }
   const shift=n=>{month.setMonth(month.getMonth()+n);draw();};
   nav.append(button('‹','ml-picker-close',()=>shift(-1),'Önceki ay'),label,button('›','ml-picker-close',()=>shift(1),'Sonraki ay'));panel.append(nav,grid);draw();
   const today=button('Bugün','soft',()=>{chosen=key(new Date());month=readDate(chosen);month.setDate(1);draw();});today.disabled=!allowed(key(new Date()));actions.append(today,button('Tamam','primary',()=>commit(chosen)));
 }
 if(!input.required)actions.prepend(button('Temizle','ml-picker-clear',()=>commit('')));
 panel.append(status,actions);panel.showPopover();position();panel.focus({preventScroll:true});
}
function enhance(){
 if(active&&(!active.input.isConnected||active.input.closest('dialog')&&!active.input.closest('dialog').open))dismiss();
 if(!HTMLElement.prototype.showPopover)return;
 for(const input of document.querySelectorAll('input[type=time],input[type=date]')){
   if(input.parentElement.classList.contains('ml-picker-field'))continue;
   const field=make('span','ml-picker-field'),trigger=button(input.type==='time'?'◷':'▦','ml-picker-trigger',e=>{e.preventDefault();open(input,trigger);},input.type==='time'?'Saat çarkını aç':'Takvimi aç');
   trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-expanded','false');input.before(field);field.append(input,trigger);
 }
}
if(typeof document!=='undefined'){
 const observer=new MutationObserver(enhance);observer.observe(document.body,{childList:true,subtree:true});
 document.addEventListener('pointerdown',e=>{if(active&&!active.panel.contains(e.target)&&!active.trigger.contains(e.target))dismiss();},true);
 document.addEventListener('keydown',e=>{if(active&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();dismiss(true);}},true);
 document.addEventListener('close',()=>dismiss(),true);window.addEventListener('resize',position);window.addEventListener('scroll',position,true);window.visualViewport?.addEventListener('resize',position);window.visualViewport?.addEventListener('scroll',position);enhance();
}
