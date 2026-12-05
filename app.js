const fileInput=document.querySelector('#videoFile');
const dropZone=document.querySelector('#dropZone');
const videoPreview=document.querySelector('#videoPreview');
const videoPlayer=document.querySelector('#videoPlayer');
const contextInput=document.querySelector('#context');
const resultSection=document.querySelector('#results');
const resultList=document.querySelector('#resultList');
const toast=document.querySelector('#toast');
const sourceUrl=document.querySelector('#sourceUrl');
const generateBtn=document.querySelector('#generateBtn');
const downloadBtn=document.querySelector('#downloadSourceBtn');
const audioBtn=document.querySelector('#downloadAudioBtn');
let selectedTone='humor';
let currentFile=null;
let objectUrl=null;
let deferredInstall=null;
const toneNames={humor:'Humorístico',ironico:'Irónico',sarcastico:'Sarcástico',serio:'Serio'};
function showToast(message){toast.textContent=message;toast.classList.add('show');clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>toast.classList.remove('show'),3500);}
function formatBytes(bytes){if(bytes<1024*1024)return Math.max(1,Math.round(bytes/1024))+' KB';return (bytes/(1024*1024)).toFixed(1)+' MB';}
function setBusy(button,busy,label){button.disabled=busy;if(busy){button.dataset.originalText=button.textContent;button.textContent=label;}else if(button.dataset.originalText){button.textContent=button.dataset.originalText;delete button.dataset.originalText;}}
function setVideo(file){
  if(!file)return;
  if(!file.type.startsWith('video/')){showToast('Selecciona un archivo de vídeo válido.');return;}
  if(file.size>250*1024*1024){showToast('El archivo supera el límite de 250 MB.');return;}
  if(objectUrl)URL.revokeObjectURL(objectUrl);
  currentFile=file;objectUrl=URL.createObjectURL(file);videoPlayer.src=objectUrl;
  document.querySelector('#fileName').textContent=file.name+' · '+formatBytes(file.size);
  videoPreview.hidden=false;dropZone.hidden=true;showToast('Vídeo listo para analizar con IA.');
}
fileInput.addEventListener('change',()=>setVideo(fileInput.files[0]));
['dragenter','dragover'].forEach(name=>dropZone.addEventListener(name,event=>{event.preventDefault();dropZone.classList.add('dragging');}));
['dragleave','drop'].forEach(name=>dropZone.addEventListener(name,event=>{event.preventDefault();dropZone.classList.remove('dragging');}));
dropZone.addEventListener('drop',event=>setVideo(event.dataTransfer.files[0]));
document.querySelector('#removeVideo').addEventListener('click',()=>{
  videoPlayer.pause();videoPlayer.removeAttribute('src');videoPlayer.load();
  if(objectUrl)URL.revokeObjectURL(objectUrl);
  objectUrl=null;currentFile=null;videoPreview.hidden=true;dropZone.hidden=false;fileInput.value='';
});
contextInput.addEventListener('input',()=>document.querySelector('#charCount').textContent=contextInput.value.length+'/500');
document.querySelectorAll('.tone-card').forEach(button=>button.addEventListener('click',()=>{
  document.querySelectorAll('.tone-card').forEach(item=>item.classList.remove('selected'));
  button.classList.add('selected');selectedTone=button.dataset.tone;
}));
function renderResults(proposals){
  resultList.replaceChildren(...proposals.map(item=>{
    const card=document.createElement('article');card.className='result-card';
    const paragraph=document.createElement('p');paragraph.textContent=item.text;
    const actions=document.createElement('div');actions.className='result-actions';
    const label=document.createElement('span');label.className='result-tone';label.textContent=toneNames[item.tone]||toneNames[selectedTone];
    const copy=document.createElement('button');copy.className='copy-button';copy.type='button';copy.textContent='Copiar texto';
    copy.addEventListener('click',async()=>{
      try{await navigator.clipboard.writeText(item.text);showToast('Texto copiado. ¡A publicar!');}
      catch{const area=document.createElement('textarea');area.value=item.text;document.body.append(area);area.select();document.execCommand('copy');area.remove();showToast('Texto copiado.');}
    });
    actions.append(label,copy);card.append(paragraph,actions);return card;
  }));
  resultSection.hidden=false;resultSection.scrollIntoView({behavior:'smooth',block:'start'});
}
async function responseData(response){
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||'Error del servidor ('+response.status+').');
  return data;
}
async function generate(){
  if(!currentFile&&!sourceUrl.value.trim()){contextInput.focus();showToast('Importa un vídeo o pega un enlace de TikTok/Instagram.');return;}
  const form=new FormData();
  if(currentFile)form.append('video',currentFile,currentFile.name);
  else form.append('sourceUrl',sourceUrl.value.trim());
  form.append('tone',selectedTone);form.append('context',contextInput.value.trim());
  setBusy(generateBtn,true,'Analizando vídeo con Gemini…');
  showToast('Subiendo el vídeo y analizando imagen y audio. Puede tardar un poco.');
  try{
    const data=await responseData(await fetch('/api/analyze',{method:'POST',body:form}));
    if(!Array.isArray(data.proposals)||data.proposals.length!==3)throw new Error('La IA no devolvió tres propuestas.');
    renderResults(data.proposals);showToast('¡Análisis terminado! Tres propuestas listas.');
  }catch(error){showToast(error.message||'No se pudo analizar el vídeo.');}
  finally{setBusy(generateBtn,false);}
}
generateBtn.addEventListener('click',generate);
document.querySelector('#regenerateBtn').addEventListener('click',generate);
downloadBtn.addEventListener('click',async()=>{
  if(!sourceUrl.value.trim()){sourceUrl.focus();showToast('Pega primero el enlace de TikTok o Instagram.');return;}
  setBusy(downloadBtn,true,'Descargando vídeo…');
  try{
    const data=await responseData(await fetch('/api/download-source',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sourceUrl:sourceUrl.value.trim()})}));
    const link=document.createElement('a');link.href=data.url;link.download=data.name||'video.mp4';document.body.append(link);link.click();link.remove();
    showToast('Descarga preparada. Si no comienza, vuelve a tocar el botón.');
  }catch(error){showToast(error.message||'No se pudo descargar el vídeo.');}
  finally{setBusy(downloadBtn,false);}
});
audioBtn.addEventListener('click',async()=>{
  if(!currentFile&&!sourceUrl.value.trim()){showToast('Importa un vídeo o pega un enlace primero.');return;}
  const form=new FormData();
  if(currentFile)form.append('video',currentFile,currentFile.name);
  else form.append('sourceUrl',sourceUrl.value.trim());
  setBusy(audioBtn,true,'Extrayendo audio MP3…');
  try{
    const data=await responseData(await fetch('/api/extract-audio',{method:'POST',body:form}));
    const link=document.createElement('a');link.href=data.url;link.download=data.name||'audio-extraido.mp3';document.body.append(link);link.click();link.remove();
    showToast('¡Audio MP3 preparado para descargar!');
  }catch(error){showToast(error.message||'No se pudo extraer el audio.');}
  finally{setBusy(audioBtn,false);}
});
sourceUrl.addEventListener('change',()=>{
  if(!sourceUrl.value)return;
  try{const url=new URL(sourceUrl.value);if(!['http:','https:'].includes(url.protocol))throw new Error();showToast('Enlace listo. Pulsa descargar o generar ideas.');}
  catch{showToast('Introduce un enlace web válido.');sourceUrl.value='';}
});
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();deferredInstall=event;document.querySelector('#installBtn').hidden=false;});
document.querySelector('#installBtn').addEventListener('click',async()=>{
  if(!deferredInstall)return;deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;document.querySelector('#installBtn').hidden=true;
});
window.addEventListener('appinstalled',()=>showToast('¡Vídeo IA Studio está instalado!'));
