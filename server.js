const express = require('express');
const multer = require('multer');
const { spawn } = require('node:child_process');
const { createReadStream } = require('node:fs');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const app = express();
const PORT = process.env.PORT || 10000;
const ROOT = __dirname;
const TMP_ROOT = path.join(os.tmpdir(), 'video-ia-studio');
const MAX_VIDEO_BYTES = 250 * 1024 * 1024;
const DOWNLOAD_TTL = 60 * 60 * 1000;
const downloads = new Map();

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use((req, res, next) => { if (['/server.js', '/package.json', '/Dockerfile', '/.dockerignore'].includes(req.path)) return res.sendStatus(404); next(); });
app.use(express.static(ROOT, { extensions: ['html'] }));
const upload = multer({
  dest: TMP_ROOT,
  limits: { fileSize: MAX_VIDEO_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => file.mimetype && file.mimetype.startsWith('video/')
    ? cb(null, true) : cb(new Error('Selecciona un archivo de vídeo válido.'))
});

function unlink(file) { return file ? fs.unlink(file).catch(() => {}) : Promise.resolve(); }
function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', chunk => { stderr += chunk.toString(); if (stderr.length > 10000) stderr = stderr.slice(-10000); });
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve() : reject(new Error(stderr || command + ' terminó con código ' + code)));
  });
}
function validateSource(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('Introduce un enlace válido de TikTok o Instagram.'); }
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const allowed = host === 'tiktok.com' || host.endsWith('.tiktok.com') || host === 'instagram.com' || host.endsWith('.instagram.com');
  if (!['http:', 'https:'].includes(url.protocol) || !allowed) throw new Error('Solo se admiten enlaces web de TikTok e Instagram.');
  return url.toString();
}
async function downloadPlatform(source, dir) {
  const output = path.join(dir, 'video.%(ext)s');
  await run('yt-dlp', ['--no-playlist', '--no-warnings', '--no-progress', '--restrict-filenames',
    '--max-filesize', String(MAX_VIDEO_BYTES), '-f', 'bv*+ba/b', '--merge-output-format', 'mp4', '-o', output, validateSource(source)]);
  const names = await fs.readdir(dir);
  const candidates = names.filter(name => /\.(mp4|mov|webm|mkv|m4v)$/i.test(name));
  if (!candidates.length) throw new Error('No se pudo obtener el vídeo. Puede ser privado, requerir acceso o tener la descarga bloqueada por la plataforma.');
  const file = path.join(dir, candidates[0]);
  const stat = await fs.stat(file);
  if (!stat.size || stat.size > MAX_VIDEO_BYTES) throw new Error('El vídeo está vacío o supera el límite de 250 MB.');
  return file;
}
async function gemini(pathname, init) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('Falta configurar GEMINI_API_KEY en Render.');
  const separator = pathname.includes('?') ? '&' : '?';
  const response = await fetch('https://generativelanguage.googleapis.com' + pathname + separator + 'key=' + encodeURIComponent(key), init || {});
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error && data.error.message ? data.error.message : 'Gemini respondió con HTTP ' + response.status + '.');
  return data;
}
async function uploadGemini(file, mime) {
  const stat = await fs.stat(file);
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('Falta configurar GEMINI_API_KEY en Render.');
  const start = await fetch('https://generativelanguage.googleapis.com/upload/v1beta/files?key=' + encodeURIComponent(key), {
    method: 'POST',
    headers: {
      'X-Goog-Upload-Protocol': 'resumable',
      'X-Goog-Upload-Command': 'start',
      'X-Goog-Upload-Header-Content-Length': String(stat.size),
      'X-Goog-Upload-Header-Content-Type': mime,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ file: { display_name: path.basename(file) } })
  });
  if (!start.ok) throw new Error('No se pudo iniciar la carga del vídeo a Gemini (HTTP ' + start.status + ').');
  const uploadUrl = start.headers.get('x-goog-upload-url');
  if (!uploadUrl) throw new Error('Gemini no devolvió la URL de carga.');
  const finish = await fetch(uploadUrl, {
    method: 'POST',
    headers: { 'Content-Length': String(stat.size), 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize' },
    body: createReadStream(file),
    duplex: 'half'
  });
  const result = await finish.json().catch(() => ({}));
  if (!finish.ok || !result.file || !result.file.name || !result.file.uri) {
    throw new Error(result.error && result.error.message ? result.error.message : 'Falló la carga del vídeo a Gemini.');
  }
  return result.file;
}
async function waitGemini(name) {
  const deadline = Date.now() + 180000;
  while (Date.now() < deadline) {
    const file = await gemini('/v1beta/' + name);
    if (file.state === 'ACTIVE') return file;
    if (file.state === 'FAILED') throw new Error('Gemini no pudo procesar el vídeo.');
    await new Promise(resolve => setTimeout(resolve, 3000));
  }
  throw new Error('El análisis está tardando demasiado. Inténtalo de nuevo.');
}
async function analyze(file, tone, context) {
  const tones = {
    humor: 'Humorístico: divertido, natural, ingenioso y amable.',
    ironico: 'Irónico: observaciones inteligentes con un giro sutil.',
    sarcastico: 'Sarcástico: mordaz y pícaro, sin insultos ni crueldad.',
    serio: 'Serio: evocador, claro y respetuoso.'
  };
  if (!tones[tone]) throw new Error('Selecciona un tono válido.');
  let uploaded;
  try {
    const ext = path.extname(file).toLowerCase();
    const mime = ({ '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.m4v': 'video/x-m4v', '.mkv': 'video/x-matroska' })[ext] || 'video/mp4';
    uploaded = await uploadGemini(file, mime);
    const ready = await waitGemini(uploaded.name);
    const prompt = 'Mira y escucha el vídeo adjunto completo. Analiza lo que sucede visualmente y el audio real si lo hay: acciones, objetos, ambiente, expresiones, sucesos y sonidos. No inventes detalles que no puedas confirmar ni identifiques a personas. Contexto del usuario: ' + (context || 'Ninguno') + '. Tono solicitado: ' + tones[tone] + ' Devuelve exactamente tres comentarios o descripciones originales en español, distintos entre sí, con emojis y 2-4 hashtags relevantes. Devuelve únicamente JSON válido con la estructura {"proposals":[{"text":"..."},{"text":"..."},{"text":"..."}]}.';
    const result = await gemini('/v1beta/models/gemini-3.5-flash-lite:generateContent', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ fileData: { mimeType: ready.mimeType || mime, fileUri: ready.uri } }, { text: prompt }] }],
        generationConfig: { temperature: 0.85, responseMimeType: 'application/json' }
      })
    });
    const output = (result.candidates && result.candidates[0] && result.candidates[0].content && result.candidates[0].content.parts || []).map(p => p.text || '').join('\n').trim();
    let parsed;
    try { parsed = JSON.parse(output); } catch { throw new Error('La respuesta de Gemini no tenía el formato esperado.'); }
    if (!Array.isArray(parsed.proposals) || parsed.proposals.length !== 3 || parsed.proposals.some(p => !p || typeof p.text !== 'string' || !p.text.trim())) {
      throw new Error('Gemini no devolvió exactamente tres propuestas.');
    }
    return parsed.proposals.map(p => ({ text: p.text.trim(), tone: tone }));
  } finally {
    if (uploaded && uploaded.name) await gemini('/v1beta/' + uploaded.name, { method: 'DELETE' }).catch(() => {});
  }
}
function rememberDownload(file, name, dir) {
  const id = crypto.randomUUID();
  downloads.set(id, { file, name: name || 'video.mp4', dir: dir || null, created: Date.now() });
  return { id: id, url: '/api/download/' + id, name: name || 'video.mp4' };
}
app.get('/health', (_req, res) => res.json({ ok: true, service: 'video-ia-studio', aiConfigured: Boolean(process.env.GEMINI_API_KEY) }));
app.post('/api/download-source', async (req, res, next) => {
  let dir;
  try {
    dir = await fs.mkdtemp(path.join(TMP_ROOT, 'download-'));
    const file = await downloadPlatform(req.body && req.body.sourceUrl, dir);
    const result = rememberDownload(file, 'video-descargado.mp4', dir);
    res.json(result);
  } catch (error) {
    if (dir) await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    next(error);
  }
});
app.post('/api/extract-audio', upload.single('video'), async (req, res, next) => {
  let dir = null;
  try {
    dir = await fs.mkdtemp(path.join(TMP_ROOT, 'audio-'));
    let input = req.file && req.file.path;
    if (!input && req.body && req.body.sourceUrl) input = await downloadPlatform(req.body.sourceUrl, dir);
    if (!input) throw new Error('Selecciona un vídeo o pega un enlace de TikTok/Instagram.');
    const output = path.join(dir, 'audio.mp3');
    await run('ffmpeg', ['-nostdin', '-y', '-i', input, '-vn', '-codec:a', 'libmp3lame', '-q:a', '2', '-map_metadata', '-1', output]);
    const stat = await fs.stat(output);
    if (!stat.size) throw new Error('El vídeo no contiene una pista de audio que se pueda extraer.');
    if (req.file) await unlink(req.file.path);
    const result = rememberDownload(output, 'audio-extraido.mp3', dir);
    dir = null;
    res.json(result);
  } catch (error) {
    if (req.file && req.file.path) await unlink(req.file.path);
    if (dir) await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    next(error);
  }
});
app.post('/api/analyze', upload.single('video'), async (req, res, next) => {
  let dir = null;
  let file = req.file && req.file.path;
  try {
    if (!file && req.body && req.body.sourceUrl) {
      dir = await fs.mkdtemp(path.join(TMP_ROOT, 'analysis-'));
      file = await downloadPlatform(req.body.sourceUrl, dir);
    }
    if (!file) throw new Error('Importa un vídeo o pega un enlace de TikTok/Instagram.');
    const proposals = await analyze(file, req.body && req.body.tone || 'humor', req.body && req.body.context || '');
    res.json({ ok: true, proposals: proposals });
  } catch (error) { next(error); }
  finally {
    if (req.file && req.file.path) await unlink(req.file.path);
    if (dir) await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
});
app.get('/api/download/:id', async (req, res) => {
  const item = downloads.get(req.params.id);
  if (!item || Date.now() - item.created > DOWNLOAD_TTL) {
    if (item) { downloads.delete(req.params.id); await fs.rm(item.dir || path.dirname(item.file), { recursive: true, force: true }).catch(() => {}); }
    return res.status(404).json({ error: 'El enlace de descarga ha caducado. Vuelve a descargarlo.' });
  }
  downloads.delete(req.params.id);
  res.download(item.file, item.name, async () => {
    await fs.rm(item.dir || path.dirname(item.file), { recursive: true, force: true }).catch(() => {});
  });
});
setInterval(async () => {
  for (const [id, item] of downloads) if (Date.now() - item.created > DOWNLOAD_TTL) {
    downloads.delete(id);
    await fs.rm(item.dir || path.dirname(item.file), { recursive: true, force: true }).catch(() => {});
  }
}, 600000).unref();
app.use((error, _req, res, _next) => {
  console.error(error);
  const status = error instanceof multer.MulterError ? 413 : 400;
  res.status(status).json({ error: error.message || 'Error inesperado del servidor.' });
});
(async () => {
  await fs.mkdir(TMP_ROOT, { recursive: true });
  app.listen(PORT, '0.0.0.0', () => console.log('Vídeo IA Studio escuchando en el puerto ' + PORT));
})();
