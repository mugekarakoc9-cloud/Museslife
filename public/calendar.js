import {dateKey,week,shift,due,dayStats} from './model.js';
import {esc,btn,ib,pretty} from './ui.js';
const periodName={day:'Gün',week:'Hafta',month:'Ay',year:'Yıl'};
export function modes(value,act='calendar-mode',periods=Object.keys(periodName)){
 return '<div class="tools modes" aria-label="Görünüm">'+periods.map(k=>btn(periodName[k],act,'','chip '+(value===k?'on':''),'data-mode="'+k+'" aria-pressed="'+(value===k)+'"')).join('')+'</div>';
}
export function advancePeriod(day,period,n){
 const d=new Date(day+'T12:00:00');
 if(period==='year'){d.setDate(1);d.setFullYear(d.getFullYear()+n);}
 else if(period==='month'){d.setDate(1);d.setMonth(d.getMonth()+n);}
 else return shift(day,n*(period==='week'?7:1));
 return dateKey(d);
}
export function monthDays(day){const d=new Date(day+'T12:00:00');return new Date(d.getFullYear(),d.getMonth()+1,0).getDate();}
export function overview(day,mode,rows){
 const format=mode==='year'?{year:'numeric'}:mode==='month'?{month:'long',year:'numeric'}:{day:'numeric',month:'long'};
 const bar='<div class="between cal-head"><h2>'+esc(pretty(mode==='week'?week(day)[0]:day,format))+'</h2><div class="tools">'+ib('Geri','period-prev','left')+btn('Bugüne dön','now')+ib('İleri','period-next','right')+'</div></div>';
 if(mode==='year')return bar+'<div class="year-grid">'+Array.from({length:12},(_,i)=>{const k=day.slice(0,4)+'-'+String(i+1).padStart(2,'0')+'-01';const n=rows.filter(r=>r.type==='task'&&r.date?.startsWith(k.slice(0,7))).length;return '<button class="cal-cell" data-act="cal-month" data-day="'+k+'"><b>'+pretty(k,{month:'long'})+'</b><small>'+n+' görev</small></button>';}).join('')+'</div>';
 if(mode==='week')return bar+'<div class="week-cards">'+week(day).map(k=>{const plans=rows.filter(r=>['task','habit'].includes(r.type)&&due(r,k));return '<button class="cal-cell" data-act="cal-day" data-day="'+k+'"><b>'+esc(pretty(k,{weekday:'long',day:'numeric'}))+'</b><small>'+plans.length+' plan</small>'+plans.slice(0,4).map(r=>'<span>'+esc(r.time||'')+' '+esc(r.title)+'</span>').join('')+'</button>';}).join('')+'</div>';
 const first=day.slice(0,8)+'01',offset=(new Date(first+'T12:00:00').getDay()+6)%7;
 return bar+'<div class="month-grid">'+['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'].map(w=>'<small>'+w+'</small>').join('')+'<span></span>'.repeat(offset)+Array.from({length:monthDays(first)},(_,i)=>{const d=shift(first,i),s=dayStats(rows,d);return '<button aria-label="'+esc(pretty(d))+' '+s.planned+' plan" class="cal-cell '+(d===dateKey()?'current':'')+'" data-act="cal-day" data-day="'+d+'"><b>'+(i+1)+'</b><small>'+(s.planned?s.done+'/'+s.planned:'')+'</small></button>';}).join('')+'</div>';
}
