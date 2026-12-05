# Vídeo IA Studio

Aplicación web progresiva (PWA) en español para importar un vídeo propio o autorizado y generar propuestas de descripciones y comentarios en tono humorístico, irónico, sarcástico o serio.

## Ejecutar

Sirve los archivos con cualquier servidor estático local. Por ejemplo:

```bash
python -m http.server 8000
```

Abre `http://localhost:8000`. El service worker y la instalación PWA necesitan un contexto seguro (HTTPS o localhost).

## Funciones

- Diseño adaptable a móvil Android y ordenador.
- Vista previa local de vídeos seleccionados o arrastrados (máximo 250 MB).
- Generación de tres textos y hashtags por tono, con botón de copia.
- PWA instalable y shell de la aplicación disponible sin conexión tras la primera carga.
- Sin dependencias ni servicios externos para la funcionalidad principal.

## Límites importantes

Esta versión no descarga contenido de TikTok ni Instagram y no realiza análisis visual automático ni llamadas a un modelo de IA. Las propuestas se crean en el navegador usando el texto de contexto y, si no se añade contexto, el nombre del archivo. El vídeo no se sube. Los enlaces son solo de referencia. Para vídeos de plataformas, importa el archivo únicamente si la descarga está permitida por sus condiciones, los derechos aplicables y el titular del contenido. Una futura integración de IA real debe usar un proveedor autorizado, informar al usuario y proteger las credenciales en un backend; no se deben incluir claves secretas en el código del navegador.

## Privacidad

El vídeo se reproduce desde una URL temporal local y no se carga a ningún servidor. La aplicación no tiene backend ni analítica.
