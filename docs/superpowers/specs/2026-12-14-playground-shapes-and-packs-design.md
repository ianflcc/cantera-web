# Playground: formas reales y texturas propias del visitante

Fecha: 2026-12-14 · Estado: implementado (falta desplegar) · Continúa `2026-12-14-playground-viewer-design.md`

## Objetivo
Que el visor 3D se entienda mejor:
1. **Formas reales** para escaleras y losas (hoy son cubos).
2. **"Usar mis texturas":** cada visitante puede cargar su propio resource pack o el `client.jar` de su Minecraft y ver la construcción con esas texturas, sin que cantera.cc distribuya nada de Mojang.

## Decisiones acordadas
- Las texturas de Minecraft **no se incluyen** en el repo ni en el sitio (copyright de Mojang). Solo el pack libre por defecto (Pixel Perfection CE, CC BY-SA 4.0).
- El archivo del visitante se procesa **solo en su navegador**; no se sube a ningún servidor.
- Alcance de formas: **escaleras y losas**. Puertas, trampillas, vallas, muros, antorchas y escaleras de mano siguen como cubos (el aviso bajo el visor lo dice).

## Qué ve el usuario
- Escaleras con sus escalones (orientación, mitad superior/inferior y esquinas internas/externas). Losas de media altura (abajo, arriba) o bloque entero (`double`).
- Bajo el visor, botón **Usar mis texturas** (arrastrar o elegir un `.zip` de resource pack o un `.jar`) y, si hay pack propio activo, **Volver a las texturas por defecto**.
- Texto fijo: "Tu archivo no sale de tu navegador." El crédito de Pixel Perfection CE se muestra solo con el pack por defecto.
- Si el archivo no sirve (no es zip, no trae `assets/minecraft/textures/block/`): mensaje claro y se queda el pack anterior.
- El pack propio se recuerda en el navegador (IndexedDB) para no volver a cargarlo; si no hay almacenamiento disponible, funciona igual en esa sesión.

## Arquitectura
```
runner.py   shell.json: palette = nombre o nombre[estados] solo para escaleras y losas
viewer.js   shapes.js (geometrías)  +  packs.js (atlas desde un pack)  +  escena
```

### Servidor (cambia la interfaz de `shell`)
- Hoy la paleta lleva solo el nombre sin estados. Ahora, **solo para nombres que terminan en `_stairs` o `_slab`**, la entrada de la paleta incluye los estados relevantes en forma canónica y ordenada: `oak_stairs[facing=north,half=bottom,shape=straight]`, `stone_slab[type=top]`. El resto sigue como nombre simple.
- Los valores ausentes se rellenan en el servidor con los por defecto de Minecraft (`facing=north, half=bottom, shape=straight`; `type=bottom`), para que el visor reciba entradas completas y la paleta no se llene de duplicados.
- Estados irrelevantes para la forma (`waterlogged`) se descartan.
- Sigue siendo una `InstancedMesh` por entrada de la paleta; el tope de 20.000 bloques expuestos no cambia (el número de entradas de paleta de una construcción chica sigue siendo pequeño).
- El nombre que ven el agente y los chips es el nombre base: el texto `ladder (5,4,1)` no cambia; para escaleras sigue siendo `oak_stairs (x,y,z)`.

### Navegador
- `shapes.js` (módulo puro, probado con `node --test`): `shapeBoxes(name, states) -> Box[] | null`, con `Box = {min:[x,y,z], max:[x,y,z]}` en coordenadas 0..1 de la celda. `null` significa cubo completo.
  - Losa: `bottom` → y 0..0.5; `top` → y 0.5..1; `double` → cubo.
  - Escalera: base de media altura (arriba si `half=top`) más el nivel alto formado por cuartos de celda. `straight`: la mitad de atrás (lado `facing`). `outer_left/right`: un solo cuarto (atrás y a la izquierda o derecha del `facing`). `inner_left/right`: la mitad de atrás más el cuarto delantero de ese lado. Izquierda/derecha se miran desde el sentido del `facing` (norte → izquierda es oeste). Con `half=top` el nivel alto va abajo.
- Geometría con textura: cada cara de cada caja recibe UV a partir de su posición dentro de la celda, de modo que un escalón muestra la porción correcta del tile (no el tile estirado). Una geometría por entrada de la paleta.
- `packs.js`: `deriveBlocks(stems) -> {name: [top, side, bottom]}` y `buildAtlas(files) -> {texture, atlas}`.
  - Es el mismo algoritmo de `tools/build_atlas.py` (nombres de archivo → caras, sufijos `_top/_side/_bottom/_end`, alias, teñido de pasto, hojas y agua, primer cuadro de las animadas). Se prueba con un fixture JSON compartido: la salida de `deriveBlocks` para una lista fija de nombres debe coincidir en `node --test` y en `pytest`.
  - Descompresión con `fflate@0.8.2` desde jsdelivr (versión fija), leyendo solo `assets/minecraft/textures/block/*.png`.
  - Si el `.jar` lleva texturas de varias versiones, vale la ruta moderna `textures/block/`; no se soporta `textures/blocks/` (≤1.12).
- `viewer.js`: expone `setPack(files | null)`; `null` vuelve al atlas por defecto. Los bloques sin textura en el pack elegido siguen en color plano.
- `playground.js`/`playground.html`: botón, zona de arrastre, mensajes de error y guardado en IndexedDB.

## Errores y límites
- Archivo mayor de 60 MB: se rechaza con mensaje (el `client.jar` actual ronda 25–30 MB).
- Pack sin tiles reconocibles: error y se conserva el anterior.
- Entrada de paleta con estado desconocido o `shape` inválido: se dibuja como cubo completo del material.
- Servidor antiguo (paleta sin estados): todo sigue como cubos, sin error.
- Sin WebGL o sin `shell`: igual que antes (PNG de respaldo, sin botón de texturas).

## Riesgos
- **Convención de `facing` y de izquierda/derecha en esquinas:** se fija con la lógica documentada arriba y se verifica contra el render isométrico de cantera (`iso.png`) de un conjunto de escaleras en las ocho orientaciones, lado a lado. Si no coincide, se invierte en un solo lugar (`shapes.js`).
- **Memoria al armar el atlas del `.jar`:** se leen solo los PNG de bloques, con un tope de 60 MB.
- **Dos implementaciones del mapeo (Python y JS):** el fixture compartido evita que diverjan.
- **CDN:** si jsdelivr falla, "Usar mis texturas" muestra un error y el resto sigue funcionando.

## Fuera de alcance
Puertas, trampillas, vallas, muros y antorchas con su forma real; modelos de bloques de Mojang (`models/*.json`) y estados de bloque (`blockstates`); texturas de versiones ≤1.12; compartir el pack elegido por enlace; pruebas automáticas de WebGL en CI.

## Fases (cada una se prueba sola)
1. **Estados en el servidor:** `shell.json` con estados completos para escaleras y losas, y su prueba.
2. **Formas:** `shapes.js` con pruebas, geometría con UV y verificación contra `iso.png`.
3. **Pack propio:** `packs.js`, fixture compartido, botón, errores e IndexedDB.
4. **Despliegue y humo:** backend primero, luego Pages; escaleras en las ocho orientaciones y carga de un `.jar` real.

## Pruebas
- Backend (pytest): estados completos y canónicos en la paleta de escaleras y losas, defaults rellenados, `waterlogged` descartado, nombres que no son escalera ni losa sin estados, el tope y `too_large` siguen igual, fixture compartido de `derive_blocks`.
- `node --test`: cajas de losa (`bottom`, `top`, `double`), escalera `straight` en las cuatro orientaciones, esquinas, `half=top`, valores ausentes, fixture compartido de `deriveBlocks`.
- Manual en navegador: ocho orientaciones de escalera frente a `iso.png`, textura correcta en el escalón, carga de un zip y de un `client.jar`, archivo inválido, volver a las texturas por defecto, recarga con pack recordado.
