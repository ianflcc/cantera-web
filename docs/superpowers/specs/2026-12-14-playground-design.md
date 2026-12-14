# Playground: construir en Minecraft hablando con un agente

Fecha: 2026-12-14 · Estado: pendiente de revisión

## Objetivo
Una página `/playground` en cantera-web donde el usuario, sin instalar nada, pide una construcción en lenguaje natural ("torre medieval de piedra con techo cónico de madera"), la ajusta conversando ("más alta, agrégale un puente") y descarga el archivo listo para Minecraft.

## Restricciones acordadas
- Host a costo cero.
- El LLM se paga con una API key del dueño del sitio (Claude Sonnet), guardada como secreto del servidor y nunca en el navegador.
- Mismo estilo visual que cantera-web (HTML/CSS/JS planos, sin build).
- El frontend sigue estático en Cloudflare Pages; el backend vive aparte.

## Qué ve el usuario
**Panel izquierdo, chat:** el usuario escribe; el agente responde con una explicación breve y muestra el código cantera-mc generado (colapsable). El contexto de la construcción actual se conserva para seguir editándola.

**Panel derecho, vista previa y descarga:**
- 3 renders (isométrica, frente, arriba) generados por `w.render`.
- Resumen: dimensiones X × Y × Z, total de bloques y materiales principales.
- Botones: descargar `.schem` (WorldEdit), descargar `.litematic` (Litematica), copiar/descargar `.py`.

## Arquitectura
```
Navegador (Cloudflare Pages: playground.html + playground.js)
        │  fetch + CORS
        ▼
Hugging Face Space (Docker, gratis) — FastAPI
   ├─ /chat      → agente (Claude API)
   ├─ sandbox    → subproceso Python con cantera-mc
   └─ /download  → .schem / .litematic / .py
```
Descartado: Cloudflare Workers (no ejecuta wheels nativos) y WASM (demasiado trabajo y riesgo).

### Componentes
1. **Frontend** (`playground.html`, `playground.js`): chat, paneles, descargas. Con nav, sitemap y `_redirects` como el resto del sitio.
2. **API** (FastAPI):
   - `POST /chat` recibe `{session_id, message}` y devuelve `{reply, code, renders[], stats, files}`.
   - `GET /download/{id}.{schem|litematic|py}`.
3. **Agente:** el prompt de sistema es `c.guide()` más las reglas del playground. Bucle: generar código → ejecutar en sandbox → `check()` → renderizar → corregir hasta 2 veces si falla. Cada sesión guarda en memoria el historial y el código actual (TTL ~1 h).
4. **Sandbox:** un subproceso por ejecución con timeout (~20 s), límite de memoria, sin red y sin acceso a archivos fuera de un directorio temporal. Solo se permite `import cantera`.
5. **Límites:** N mensajes por IP al día, tamaño máximo de construcción, limpieza de temporales.

## Riesgos
- **Texturas:** el jar de Mojang no se puede redistribuir. Sin él, el render usa colores planos. Hay que validar cómo se ve antes de la fase 3 y, si hace falta, ajustar la paleta de render.
- **Ejecución de código generado por LLM:** el sandbox es obligatorio y se prueba con código hostil (bucle infinito, `os.system`, lectura de archivos).
- **Cold start y límites de HF Spaces:** el Space gratis se duerme. La UI muestra "despertando servidor" en la primera petición.
- **Costo del LLM:** acotado por el límite diario por IP y un tope de tokens por petición.

## Fases (cada una se prueba sola)
1. **Backend mínimo:** `/chat` con Claude, ejecución en sandbox, salida del `.py`.
2. **Render y exportación:** 3 vistas, stats, `.schem` y `.litematic`.
3. **Frontend:** `/playground` con el estilo del sitio, nav, sitemap y redirects.
4. **Iteración:** contexto de la construcción y autocorrección.
5. **Endurecer y desplegar:** límites, CORS, Dockerfile y Space.
6. **Opcional:** visor 3D interactivo con Three.js.

## Pruebas
- Backend: pytest con el LLM simulado (respuestas fijas) para el flujo completo, más pruebas de sandbox con código hostil.
- Frontend: verificación en navegador (webapp-testing) del chat, los renders y las descargas.
- Humo end-to-end con la API real antes de publicar.
