# Vídeo IA Studio

Aplicación PWA en español con backend Docker para Render. Conserva la interfaz original y conecta la importación de vídeos, la descarga de enlaces compatibles y el análisis audiovisual con Gemini 2.5 Flash.

## Funciones reales

- Importación de vídeos locales de hasta 250 MB.
- Descarga de vídeos públicos/compatibles de TikTok e Instagram mediante yt-dlp, cuando la plataforma permita obtenerlos sin autenticación adicional.
- Descarga MP4 al dispositivo mediante un enlace temporal de un solo uso.
- Subida temporal del vídeo a Gemini Files API y análisis visual y de audio con `gemini-2.5-flash`.
- Tres propuestas en español para los tonos humorístico, irónico, sarcástico y serio.
- Eliminación del archivo remoto de Gemini al terminar y limpieza de los archivos temporales del servidor.
- PWA adaptable a móvil y escritorio.

## Despliegue en Render

El servicio debe ser un **Web Service con runtime Docker**, no un Static Site. El Dockerfile instala Node.js, Python, yt-dlp y ffmpeg.

1. Abre el servicio en Render: https://dashboard.render.com/web/srv-dc9mlf17lnhs73938img
2. En **Environment**, añade la variable `GEMINI_API_KEY` con tu clave de Google AI Studio. No la pongas en GitHub ni en el frontend.
3. Guarda los cambios y espera al nuevo deploy. Comprueba `https://video-ia-studio-app.onrender.com/health`; debe responder `ok: true` y `aiConfigured: true`.

## Desarrollo local

Requisitos: Node.js 20+, Python 3, yt-dlp y ffmpeg.

```bash
npm install
# configura GEMINI_API_KEY en el entorno
npm start
```

## Límites y uso responsable

La descarga depende de que TikTok o Instagram permitan acceder al vídeo. Los vídeos privados, restringidos, con inicio de sesión obligatorio o bloqueados por la plataforma pueden fallar. yt-dlp obtiene la mejor fuente disponible; no garantiza quitar marcas de agua. Respeta las condiciones de cada plataforma, los derechos de autor y la privacidad de las personas. Utiliza únicamente contenido propio o para el que tengas autorización.

El alojamiento gratuito de Render puede suspenderse por inactividad, y los archivos temporales no son almacenamiento permanente. Los vídeos se limitan a 250 MB para proteger la memoria y el tiempo de ejecución. La clave Gemini debe mantenerse como secreto en Render.
