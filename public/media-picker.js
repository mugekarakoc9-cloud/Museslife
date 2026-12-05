// Shared agenda media chooser. Search terms stay local until online search is requested.
import {all,fileUrl} from './data.js';
const groups=[
 ['Hayvanlar','🐟 balık fish|🐠 tropikal balık tropical fish|🐡 balon balığı pufferfish|🦈 köpek balığı shark fish|🎣 balık tutma fishing|🐬 yunus dolphin deniz|🐳 balina whale deniz|🐙 ahtapot octopus deniz|🦑 kalamar squid|🦀 yengeç crab|🦞 ıstakoz lobster|🦐 karides shrimp|🪼 denizanası jellyfish|🐚 deniz kabuğu shell|🦭 fok seal|🐢 kaplumbağa turtle|🐱 kedi cat|🐈 kedi cat|🐶 köpek dog|🐕 köpek dog|🐰 tavşan rabbit|🦊 tilki fox|🐻 ayı bear|🐼 panda|🦁 aslan lion|🐯 kaplan tiger|🐴 at horse|🦋 kelebek butterfly|🐝 arı bee|🐦 kuş bird|🦉 baykuş owl|🦜 papağan parrot|🐧 penguen penguin|🦆 ördek duck|🦢 kuğu swan'],
 ['Doğa','🌸 çiçek flower|🌷 lale tulip|🌹 gül rose|🌻 ayçiçeği sunflower|🌼 papatya daisy|🌿 yaprak bitki herb|🍀 yonca clover şans|🌱 filiz plant|🪴 saksı bitki plant|🌳 ağaç tree|🌴 palmiye palm|🍁 sonbahar autumn|🍄 mantar mushroom|🌵 kaktüs cactus|🌊 deniz dalga sea wave|☀️ güneş sun|🌙 ay moon|⭐ yıldız star|✨ parıltı sparkle|☁️ bulut cloud|🌈 gökkuşağı rainbow|❄️ kar snow|☔ yağmur rain|🔥 ateş fire'],
 ['Duygular','😀 mutlu smile happy|😃 neşeli happy|😊 gülümseme smile|🥰 sevgi love|😍 aşk love|😘 öpücük kiss|😂 kahkaha laugh|🤣 gülmek laugh|😇 melek angel|😎 havalı cool|🤔 düşünmek think|🥹 duygusal|😢 üzgün sad|😭 ağlamak cry|😴 uyku sleep|😌 huzur calm|😤 kızgın angry|🤩 heyecan excited|❤️ kalp heart love|💗 pembe kalp heart|💜 mor kalp heart|🤍 beyaz kalp heart|💚 yeşil kalp heart|💙 mavi kalp heart|💛 sarı kalp heart|🫶 sevgi heart|💪 güç strength|👏 alkış clap'],
 ['Spor','🏊‍♀️ yüzme swimming|🏊 yüzme swimming|🤸‍♀️ jimnastik gymnastics|🧘‍♀️ yoga meditation|🏃‍♀️ koşu running|🚶‍♀️ yürüyüş walking|💃 dans dance|🏋️‍♀️ ağırlık fitness|🏹 okçuluk archery|🎯 hedef target|🚴‍♀️ bisiklet cycling|⚽ futbol football|🏀 basketbol basketball|🎾 tenis tennis|🥇 madalya medal|🏆 kupa trophy|🧗‍♀️ tırmanma climbing'],
 ['Yiyecek','☕ kahve coffee|🍵 çay tea|🥛 süt milk|💧 su water|🥗 salata salad|🍎 elma apple|🍓 çilek strawberry|🍌 muz banana|🥑 avokado avocado|🥚 yumurta egg|🥐 kruvasan croissant|🍞 ekmek bread|🧀 peynir cheese|🍫 çikolata chocolate|🍰 pasta cake|🍯 bal honey|🍣 suşi sushi balık fish|🍜 makarna noodle|🍋 limon lemon|🍇 üzüm grape'],
 ['Çalışma','📚 kitap book|📖 okumak reading|✏️ kalem pencil|🖊️ kalem pen|📝 not note|📓 defter notebook|🎧 kulaklık listening|🎤 mikrofon microphone|🗣️ konuşma speaking|💻 bilgisayar computer|📱 telefon phone|💡 fikir idea|🧠 beyin brain|⏰ saat alarm|⌛ zaman time|📅 takvim calendar|✅ tamam done|📌 iğne pin|🎨 resim art|🎵 müzik music|🎬 film movie|🔖 ayraç bookmark|💬 mesaj message'],
 ['Kutlama ve günlük','🎉 kutlama party|🎁 hediye gift|🎂 doğum günü birthday|🎈 balon balloon|💌 mektup letter|🕯️ mum candle|🧸 oyuncak toy|🏠 ev home|🛏️ yatak sleep|🛁 banyo bath|🧹 temizlik cleaning|🛒 alışveriş shopping|🚗 araba car|✈️ uçak travel|🧳 bavul suitcase|💅 tırnak nail|👗 elbise dress|💐 buket bouquet|🪩 disko disco']
];
export const norm=s=>String(s||'').toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu,'').replace(/ı/g,'i').trim();
export const catalog=groups.flatMap(([category,items])=>items.split('|').map(item=>{const [emoji,...terms]=item.split(' ');return {emoji,terms:terms.join(' '),category};}));
export const searchEmoji=(query='',category='')=>catalog.filter(x=>(!category||x.category===category)&&norm(query).split(/\s+/).every(t=>norm(x.emoji+' '+x.terms+' '+x.category).includes(t)));
const aliases={'balık':'fish','kedi':'cat','köpek':'dog','çiçek':'flower','deniz':'sea','yüzme':'swimming','kahve':'coffee','kalp':'heart','yıldız':'star','dans':'dance','kitap':'book','doğum günü':'birthday','yaprak':'leaf','kuş':'bird','mutlu':'happy','tavşan':'rabbit','kelebek':'butterfly','gül':'rose','güneş':'sun','ay':'moon','yağmur':'rain','spor':'sport','yemek':'food','uyku':'sleep','kutlama':'celebration','hayvan':'animal','doğa':'nature','çalışma':'study'};
const translate=q=>Object.entries(aliases).find(([k])=>norm(k)===norm(q))?.[1]||q;
const imageTypes=/^image\/(png|jpeg|gif|webp|avif)$/;
const el=(tag,cls='',txt='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=txt;return n;};
const button=(label,cls,fn)=>{const b=el('button',cls,label);b.type='button';b.onclick=fn;return b;};
const safeUrl=(url,host)=>{try{const u=new URL(url);return u.protocol==='https:'&&u.hostname===host?u.href:'';}catch{return '';}};
const plain=s=>{const d=document.createElement('template');d.innerHTML=String(s||'');return d.content.textContent.trim().slice(0,300);};
async function online(query,kind,signal){
 const q=translate(query).replace(/[:"\\]/g,' ').trim().slice(0,100);
 const params=new URLSearchParams({action:'query',generator:'search',gsrsearch:q+(kind==='gif'?' filemime:"image/gif"':' (sticker OR icon OR illustration) filemime:"image/png"'),gsrnamespace:'6',gsrlimit:'24',prop:'imageinfo',iiprop:'url|mime|size|extmetadata',iiurlwidth:'180',iiextmetadatafilter:'LicenseShortName|Artist',format:'json',origin:'*'});
 const response=await fetch('https://commons.wikimedia.org/w/api.php?'+params,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
 if(!response.ok)throw Error('İnternet araması şu anda kullanılamıyor.');
 const data=await response.json();if(data.error)throw Error('İnternet araması başarısız.');
 return Object.values(data.query?.pages||{}).sort((a,b)=>(a.index||0)-(b.index||0)).flatMap(p=>{
  const i=p.imageinfo?.[0],url=safeUrl(i?.url,'upload.wikimedia.org'),thumb=safeUrl(i?.thumburl,'upload.wikimedia.org')||url,source=safeUrl(i?.descriptionurl,'commons.wikimedia.org'),license=plain(i?.extmetadata?.LicenseShortName?.value),artist=plain(i?.extmetadata?.Artist?.value);
  if(!url||!source||!imageTypes.test(i?.mime||'')||i.size>15*1024*1024||!license)return [];
  return [{url,thumb,source,license,artist,mime:i.mime,title:p.title.replace(/^File:/,'').replace(/\.[^.]+$/,'').replace(/_/g,' ')}];
 });
}
export function mountMedia(form,row){
 const host=form.querySelector('#ml-media'),f=form.elements,upload=f.attachment;
 let tab='all',category='',selection=null,controller=null,ticket=0,debounce;
 const search=el('input');search.type='search';search.placeholder='Balık, kedi, kahve…';search.setAttribute('aria-label','Emoji, sticker ve GIF ara');search.maxLength=100;
 const tabs=el('div','ml-media-tabs'),cats=el('div','ml-media-cats'),preview=el('div','ml-media-preview'),body=el('div','ml-media-results'),status=el('small','ml-media-status');status.setAttribute('aria-live','polite');
 const onlineButton=button('İnternette ara','soft',()=>draw(true));
 const top=el('div','ml-media-search');top.append(search,onlineButton);
 host.append(preview,top,tabs,cats,status,body);
 const label=el('small','','Seçim');preview.append(label);
 const tabsList=[['all','Tümü'],['emoji','Emojiler'],['sticker','Stickerlar'],['gif','GIF’ler'],['mine','Stickerlarım']];
 function choose(value){selection=value;f.emoji.value=value?.emoji||'';upload.value='';showPreview();}
 function showPreview(){
  preview.replaceChildren(el('small','','Seçili medya'));
  const item=selection;
  if(item?.emoji)preview.append(el('span','ml-media-big',item.emoji));
  else if(item?.thumb){const img=el('img');img.src=item.thumb;img.alt=item.title||'Seçili sticker';img.referrerPolicy='no-referrer';preview.append(img);}
  else if(item?.local){preview.append(el('span','','Galeriden seçildi: '+item.local.name));}
  else if(!item&&row.file){const img=el('img');img.alt=row.file.name;fileUrl(row.file.id).then(u=>{if(u&&img.isConnected)img.src=u;}).catch(()=>{});preview.append(img);}
  else if(!item&&f.emoji.value)preview.append(el('span','ml-media-big',f.emoji.value));
  else preview.append(el('small','','Henüz seçim yok'));
  if(item?.license&&safeUrl(item.source,'commons.wikimedia.org')){const a=el('a','',item.license);a.href=item.source;a.target='_blank';a.rel='noopener noreferrer';preview.append(a);}
  if(item||row.file||f.emoji.value)preview.append(button('×','ml-media-clear',()=>choose({clear:true})));
 }
 function heading(text){body.append(el('h3','ml-media-heading',text));}
 function grid(cls=''){const g=el('div','ml-media-grid '+cls);body.append(g);return g;}
 function imageTile(g,item){const b=button('','ml-media-image',()=>choose(item));b.title=item.title;b.setAttribute('aria-label',item.title);const img=el('img');img.alt=item.title;img.loading='lazy';img.referrerPolicy='no-referrer';if(item.thumb)img.src=item.thumb;b.append(img,el('small','',item.title));g.append(b);return img;}
 function personal(q){
  const matches=all().filter(r=>r.file&&imageTypes.test(r.file.mime||'')&&(['pin','asset'].includes(r.type)||/sticker|çıkartma|muses medya/i.test(r.category||''))&&(!q||norm([r.title,r.category,r.file.name,r.mediaQuery].join(' ')).includes(norm(q))));
  const seen=new Set();return matches.filter(r=>!seen.has(r.file.id)&&seen.add(r.file.id));
 }
 async function draw(remote=false){
  const id=++ticket;controller?.abort();controller=null;body.replaceChildren();status.textContent='';const q=search.value.trim();
  tabs.replaceChildren(...tabsList.map(([k,t])=>{const b=button(t,'',()=>{tab=k;category='';draw(k==='gif'||k==='sticker');});b.setAttribute('aria-pressed',String(tab===k));return b;}));
  cats.replaceChildren(...groups.map(([k])=>{const b=button(k,'',()=>{category=category===k?'':k;if(tab==='gif'||tab==='sticker'){search.value=category||'';draw(true);}else{search.value='';draw(tab==='all'&&!!category);}});b.setAttribute('aria-pressed',String(category===k));return b;}));
  if(tab==='all'||tab==='emoji'){
   const found=searchEmoji(q,category);heading('Emojiler');const g=grid('emoji-grid');
   for(const item of found){const b=button(item.emoji,'',()=>choose(item));b.title=item.terms;b.setAttribute('aria-label',item.terms);g.append(b);}
   if(!found.length)g.append(el('small','','Eşleşen emoji bulunamadı.'));
  }
  if(['all','mine','sticker','gif'].includes(tab)){
   const items=personal(q).filter(r=>tab!=='gif'||r.file.mime==='image/gif');heading('Stickerlarım');const g=grid();
   for(const r of items){const item={personal:r.file,title:r.title||r.file.name,query:r.mediaQuery||q,source:r.mediaSource?.url,license:r.mediaSource?.license,artist:r.mediaSource?.artist};const img=imageTile(g,item);fileUrl(r.file.id).then(u=>{if(u){item.thumb=u;if(img.isConnected)img.src=u;}}).catch(()=>{});}
   if(!items.length)g.append(el('small','','Bu aramaya uygun kayıtlı sticker yok. Galeriden ekleyebilirsin.'));
  }
  if(tab==='emoji'||tab==='mine')return;
  if(!remote){status.textContent='Bir kelime yaz veya kategoriyi seç. İnternet sonuçları da aranabilir.';return;}
  const query=q||category||'cat';controller=new AbortController();status.textContent='İnternet sonuçları aranıyor…';
  try{
   const kinds=tab==='gif'?['gif']:tab==='sticker'?['sticker']:['sticker','gif'];
   let count=0;
   for(const k of kinds){const items=await online(query,k,controller.signal);if(id!==ticket||!host.isConnected)return;heading(k==='gif'?'İnternet GIF’leri':'İnternet stickerları');const g=grid();for(const item of items){imageTile(g,{...item,query:q||query});count++;}if(!items.length)g.append(el('small','','Sonuç bulunamadı. Başka bir sözcük dene.'));}
   status.textContent=count?'Wikimedia Commons · Lisans bilgisi seçimle kaydedilir.':'İnternette eşleşme bulunamadı.';
  }catch(e){if(id===ticket&&e.name!=='AbortError')status.textContent=e.message+' Yerel emojiler ve stickerlar kullanılabilir.';}
 }
 search.addEventListener('input',()=>{category='';clearTimeout(debounce);draw();if(search.value.trim()&&['all','gif','sticker'].includes(tab))debounce=setTimeout(()=>{if(host.isConnected)draw(true);},650);});
 search.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();clearTimeout(debounce);draw(true);}});
 upload.addEventListener('change',()=>{if(upload.files[0]){selection={local:upload.files[0],query:search.value.trim()};f.emoji.value='';showPreview();}});
 f.emoji.addEventListener('input',()=>{selection={emoji:f.emoji.value};upload.value='';showPreview();});
 showPreview();draw();
 return {get selection(){return selection;},async selectedFile(){
  const item=selection;if(!item)return null;if(item.local)return item.local;
  if(!item.url&&!item.personal)return null;
  const url=item.url||await fileUrl(item.personal.id);if(!url)throw Error('Sticker dosyası bulunamadı.');
  const res=await fetch(url,item.url?{credentials:'omit',referrerPolicy:'no-referrer'}:{});if(!res.ok)throw Error('Medya indirilemedi.');
  const blob=await res.blob();if(!imageTypes.test(blob.type)||!blob.size||blob.size>15*1024*1024)throw Error('Desteklenmeyen veya çok büyük görsel (en fazla 15 MB).');
  const name=item.personal?.name||item.title+'.'+blob.type.split('/')[1];
  return new File([blob],name,{type:blob.type});
 }};
}
