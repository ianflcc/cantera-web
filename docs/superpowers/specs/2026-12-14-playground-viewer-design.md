# Playground: visor 3D con Three.js y bloques señalables

Fecha: 2026-12-14 · Estado: pendiente de revisión · Continúa `2026-12-14-playground-design.md` (fase 6)

## Objetivo
Reemplazar los 3 renders PNG del playground por un visor 3D interactivo en el navegador. La persona gira la construcción, hace zoom y **señala bloques** para decirle al agente qué corregir. El agente sigue recibiendo solo texto.

## Decisiones acordadas
- El visor dibuja en el navegador; el servidor sigue ejecutando cantera (script, `.schem`, `.litematic`).
- Interacción: girar, zoom y señalar bloques (hasta 5). No hay edición de bloques a mano.
- Se conserva **un solo PNG isométrico** como respaldo (sin WebGL, o para compartir). Se eliminan `side.png` y `top.png`.
- Costo cero: el plan Free de Render tiene 512 MB de RAM y un modelo gratis; el cambio debe gastar menos servidor, no más.

## Qué ve el usuario
- Panel derecho: canvas 3D en lugar de las pestañas de imágenes. Cámara encuadrada sobre la construcción, cuadrícula de suelo, órbita con arrastre, zoom con rueda o pellizco.
- Clic (o toque) en un bloque: se resalta y aparece como chip sobre el campo de texto, por ejemplo `ladder (5,4,1)`. Máximo 5 chips; clic en un chip lo quita; clic en el vacío no hace nada.
- Al enviar, el mensaje lleva una línea extra: `Bloques señalados: ladder (5,4,1), torch (5,14,5)`. Los chips se limpian al recibir la respuesta.
- Aviso fijo bajo el visor: las escaleras, losas y puertas se muestran como cubos de color.
- Sin WebGL: se muestra el PNG de respaldo y los chips no están disponibles.

## Arquitectura
```
runner.py ──► shell.json (paleta + bloques expuestos)   iso.png (respaldo)
main.py   ──► /chat devuelve "shell" dentro del JSON + renders.iso
viewer.js ──► Three.js: InstancedMesh por tipo de bloque, OrbitControls, Raycaster
playground.js ──► chips de selección, texto "Bloques señalados: …"
```

### Servidor
- `runner.py` obtiene la cáscara con `w.exposed()` (los bloques que tocan aire) y la escribe en `shell.json`:
  `{"palette": ["stone_bricks", …], "blocks": [[x,y,z,i], …], "total": N, "truncated": false}`.
  Las coordenadas son las del mundo, las mismas que ve el agente en el script y en `check()`.
- Tope de **60.000** bloques en `blocks`. Si la cáscara es mayor, se toma un muestreo uniforme determinista, `truncated` es `true` y `total` guarda el número real.
- Solo se renderiza `iso.png`. Se quitan `side` y `top` de `VIEWS`, de `FILE_NAMES` y de la lista de archivos servidos.
- `BuildResult` gana el campo `shell: dict`. `/chat` lo devuelve como `"shell"`; `renders` queda `{"iso": url}` para no romper al frontend durante el despliegue en dos pasos.
- `GZipMiddleware` en la API (la cáscara de 60.000 bloques pesa cerca de 1 MB en JSON y baja bastante comprimida).
- Los nombres de la paleta no llevan `minecraft:` ni estados (`spruce_stairs`, no `spruce_stairs[facing=north]`), igual que `materials`.

### Navegador
- `viewer.js` (módulo ES, sin build): Three.js `0.160.0` y `OrbitControls` desde jsdelivr con import map y versión fija. Exporta `createViewer(canvas, onPick)` con `load(shell)`, `setSelection(blocks)` y `dispose()`.
- Un `InstancedMesh` por entrada de la paleta. El color sale de una tabla de nombre a color (palabras clave: `stone`, `planks`, `log`, `wool`, `glass`, `water`…) con respaldo por hash del nombre. Los colores son aproximados, no texturas.
- Selección: `Raycaster` sobre los `InstancedMesh`; el `instanceId` se traduce a `[x,y,z,i]`. El bloque elegido se marca con un contorno (`EdgesGeometry`) en el color de acento del sitio.
- La cámara se encuadra con el cuadro delimitador de la cáscara en cada carga nueva; si es una edición de la misma sesión conserva el ángulo.
- `playground.js` crea el visor al primer resultado, mantiene la lista de chips y compone el texto de bloques señalados. Si `WebGLRenderingContext` falla, usa el PNG.

## Errores y límites
- Cáscara truncada: aviso visible "mostrando una muestra de N de M bloques"; los chips funcionan solo sobre los bloques dibujados.
- Si falta `shell` en la respuesta (servidor antiguo), el frontend muestra el PNG.
- El texto de bloques señalados cuenta para el límite de 2.000 caracteres del mensaje; con 5 chips son menos de 150.

## Riesgos
- **Rendimiento:** 60.000 instancias deben moverse fluidas en un portátil modesto y aceptables en teléfono. Se mide al implementar; si no, se baja el tope.
- **Colores:** una tabla de palabras clave no cubre todos los bloques; el respaldo por hash es legible pero arbitrario.
- **CDN:** si jsdelivr falla, el visor no carga y se cae al PNG.
- **Orden de despliegue:** Render y Cloudflare Pages se despliegan por separado. El backend se publica primero y mantiene `renders.iso`; el frontend tolera la ausencia de `side` y `top`.

## Fuera de alcance
Formas reales de escaleras, losas y puertas; texturas de Mojang; editar o borrar bloques; compartir el modelo por enlace; pruebas automáticas de WebGL en CI.

## Fases (cada una se prueba sola)
1. **Cáscara en el servidor:** `shell.json`, tope, un solo PNG, gzip, campo en `/chat`.
2. **Visor de solo lectura:** `viewer.js` con órbita, zoom, colores y respaldo sin WebGL.
3. **Señalar bloques:** raycasting, chips y texto extra en el mensaje.
4. **Despliegue y humo:** Render primero, luego Pages; prueba con una construcción chica y una grande.

## Pruebas
- Backend (pytest): cáscara correcta de una construcción conocida, cobertura de coordenadas del mundo, tope y `truncated`, paleta sin estados, `/chat` incluye `shell`, solo `iso.png` existe, gzip activo.
- Navegador (verificación manual con el agente simulado y con el modelo real): carga, giro, zoom, un clic y cinco chips, sexto clic ignorado, mensaje con "Bloques señalados", edición que conserva la cámara, aviso de truncado, respaldo PNG sin WebGL.
