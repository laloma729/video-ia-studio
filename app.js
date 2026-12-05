const fileInput=document.querySelector('#videoFile');
const dropZone=document.querySelector('#dropZone');
const videoPreview=document.querySelector('#videoPreview');
const videoPlayer=document.querySelector('#videoPlayer');
const contextInput=document.querySelector('#context');
const resultSection=document.querySelector('#results');
const resultList=document.querySelector('#resultList');
const toast=document.querySelector('#toast');
let selectedTone='humor';
let currentFile=null;
let objectUrl=null;
let deferredInstall=null;
let round=0;

const toneNames={humor:'Humorístico',ironico:'Irónico',sarcastico:'Sarcástico',serio:'Serio'};
const hashtags=['#MomentosReales','#ParaTi','#VídeoDelDía','#SinGuion','#BuenHumor','#CosasQuePasan','#DíaPerfecto','#Viral'];
const templates={
 humor:[c=>`POV: ${sentenceCase(c)} y tú intentando mantener la compostura 😂`,c=>`${sentenceCase(c)}. No estaba en mis planes, pero sí en mi carrete. 🤣`,c=>`Un pequeño recordatorio de que la vida no viene con botón de repetir… aunque a veces lo necesitemos 😅 ${sentenceCase(c)}`],
 ironico:[c=>`Todo salió exactamente como estaba previsto. En un universo paralelo, claro. 😏 ${sentenceCase(c)}`,c=>`La planificación: impecable. La ejecución: ${sentenceCase(c)}. ✨`,c=>`Yo: «hoy todo bajo control». También yo: ${sentenceCase(c)} 🙃`],
 sarcastico:[c=>`Y así, queridas personas, es como se conquista el mundo… o se intenta. 🏆 ${sentenceCase(c)}`,c=>`Un espectáculo de precisión y elegancia. Bueno, casi. 👏 ${sentenceCase(c)}`,c=>`La perfección está sobrevalorada, por suerte. 😌 ${sentenceCase(c)}`],
 serio:[c=>`${sentenceCase(c)}. A veces, los momentos más sencillos son los que más merece la pena guardar. ✨`,c=>`Una escena, un instante y una historia que recordar. 🎬 ${sentenceCase(c)}`,c=>`Así se ve un momento auténtico: sin filtros, sin prisa, solo presente. 🤍 ${sentenceCase(c)}`]
};
function sentenceCase(text){const clean=text.trim().replace(/[.!?\s]+$/,'');return clean?clean.charAt(0).toLowerCase()+clean.slice(1):'este momento inesperado';}
function showToast(message){toast.textContent=message;toast.classList.add('show');clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>toast.classList.remove('show'),2300);}
function formatBytes(bytes){if(bytes<1024*1024)return `${Math.max(1,Math.round(bytes/1024))} KB`;return `${(bytes/(1024*1024)).toFixed(1)} MB`;}
function setVideo(file){if(!file)return;if(!file.type.startsWith('video/')){showToast('Selecciona un archivo de vídeo válido.');return}if(file.size>250*1024*1024){showToast('El archivo supera el límite local de 250 MB.');return}if(objectUrl)URL.revokeObjectURL(objectUrl);currentFile=file;objectUrl=URL.createObjectURL(file);videoPlayer.src=objectUrl;document.querySelector('#fileName').textContent=`${file.name} · ${formatBytes(file.size)}`;videoPreview.hidden=false;dropZone.hidden=true;showToast('Vídeo listo. Se queda en tu dispositivo.');}
fileInput.addEventListener('change',()=>setVideo(fileInput.files[0]));
['dragenter','dragover'].forEach(eventName=>dropZone.addEventListener(eventName,event=>{event.preventDefault();dropZone.classList.add('dragging')}));
['dragleave','drop'].forEach(eventName=>dropZone.addEventListener(eventName,event=>{event.preventDefault();dropZone.classList.remove('dragging')}));
dropZone.addEventListener('drop',event=>setVideo(event.dataTransfer.files[0]));
document.querySelector('#removeVideo').addEventListener('click',()=>{videoPlayer.pause();videoPlayer.removeAttribute('src');videoPlayer.load();if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;currentFile=null;videoPreview.hidden=true;dropZone.hidden=false;fileInput.value='';});
contextInput.addEventListener('input',()=>document.querySelector('#charCount').textContent=`${contextInput.value.length}/500`);
document.querySelectorAll('.tone-card').forEach(button=>button.addEventListener('click',()=>{document.querySelectorAll('.tone-card').forEach(item=>item.classList.remove('selected'));button.classList.add('selected');selectedTone=button.dataset.tone;}));
function generate(){const notes=contextInput.value.trim();const sourceName=currentFile?currentFile.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' '):'';const context=notes||sourceName||'este momento inesperado';const base=templates[selectedTone];const offset=round%base.length;const cards=[];for(let i=0;i<3;i++){const text=base[(i+offset)%base.length](context);const tag1=hashtags[(i+round)%hashtags.length];const tag2=hashtags[(i+3+round)%hashtags.length];cards.push({text:`${text}\n\n${tag1} ${tag2} #VideoIAStudio`,tone:toneNames[selectedTone]});}resultList.replaceChildren(...cards.map(item=>{const card=document.createElement('article');card.className='result-card';const paragraph=document.createElement('p');paragraph.textContent=item.text;const actions=document.createElement('div');actions.className='result-actions';const label=document.createElement('span');label.className='result-tone';label.textContent=item.tone;const copy=document.createElement('button');copy.className='copy-button';copy.type='button';copy.textContent='Copiar texto';copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(item.text);showToast('Texto copiado. ¡A publicar!');}catch{const area=document.createElement('textarea');area.value=item.text;document.body.append(area);area.select();document.execCommand('copy');area.remove();showToast('Texto copiado.');}});actions.append(label,copy);card.append(paragraph,actions);return card;}));resultSection.hidden=false;round++;resultSection.scrollIntoView({behavior:'smooth',block:'start'});}
document.querySelector('#generateBtn').addEventListener('click',()=>{if(!contextInput.value.trim()&&!currentFile){contextInput.focus();showToast('Añade una descripción o importa un vídeo para empezar.');return}generate();});
document.querySelector('#regenerateBtn').addEventListener('click',generate);

const sourceUrl=document.querySelector('#sourceUrl');sourceUrl.addEventListener('change',()=>{if(!sourceUrl.value)return;try{const url=new URL(sourceUrl.value);if(!['http:','https:'].includes(url.protocol))throw new Error();showToast('Enlace guardado solo como referencia; no se descarga.');}catch{showToast('Introduce un enlace web válido.');sourceUrl.value='';}});
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();deferredInstall=event;document.querySelector('#installBtn').hidden=false;});
document.querySelector('#installBtn').addEventListener('click',async()=>{if(!deferredInstall)return;deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;document.querySelector('#installBtn').hidden=true;});
window.addEventListener('appinstalled',()=>showToast('¡Vídeo IA Studio está instalado!'));
