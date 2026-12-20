# Granea — Editor de fotos
Aplicación móvil original de evuo para iOS y Android. Editor 100% local, gratuito, sin cuentas, anuncios ni marcas de agua.

## Ejecutar
Requiere **Node.js 24 LTS** (o una versión de Node compatible con Expo SDK 58), npm y, para compilar nativamente, el entorno Android Studio / Xcode correspondiente.

```bash
npm ci
npx expo start
```

Escanea el QR desde una versión de Expo Go compatible con SDK 58, si está disponible para tu dispositivo. Para una compilación nativa:

```bash
npm run android
# macOS con Xcode:
npm run ios
```

La app no necesita claves, servidor, variables de entorno ni cuenta externa. El acceso a cámara/fotos requiere los permisos normales del sistema. En la pantalla inicial puedes importar tus fotografías o, desde la biblioteca vacía, explorar las fotos de ejemplo.

## Diseño
La implementación toma como referencia las cinco propuestas de **Analog Minimalism** incluidas en `design/`. Color base #111110, acento arena #D6C7B1, tipografía Instrument Serif para la marca e Inter para la interfaz, iconos Lucide. No se usan capturas como componentes: toda la interfaz está construida en React Native.
Se han extraído pequeños recortes fotográficos de los diseños proporcionados para la portada y la biblioteca de ejemplo; son demostrativos, no fotografías de resolución completa.

## Funcionalidades
- Inicio, galería local, álbumes, favoritas, selección múltiple, acciones por lote, importación desde el selector del dispositivo, archivos y cámara.
- Confirmación, progreso, cancelación entre fotografías y resultado de la importación.
- Editor con vista previa Skia, 18 looks originales más imagen neutra e intensidad de filtro.
- Luz: exposición, contraste, altas luces, sombras, blancos y negros.
- Color: temperatura, matiz, intensidad y saturación. HSL de ocho bandas.
- Curvas RGB/R/G/B (cinco puntos ajustables y tres perfiles).
- Claridad, nitidez, desenfoque, grano, desvanecido y viñeta.
- Recorte centrado por relación de aspecto, rotación, inversión horizontal, enderezado y ajuste de perspectiva simplificado.
- Máscaras manuales radial, degradado y pincel circular (un punto ajustable). No hay segmentación automática.
- Alternancia antes/después y comparación dividida con separador desplazable.
- Historial por proyecto, deshacer/rehacer dentro de la edición, restauración.
- Recetas originales y personalizadas, aplicación a una foto o a un lote.
- Exportación JPEG/PNG, tamaño original/2048/1280, calidad JPEG, guardado en galería del sistema y compartir por el sistema. Sin marca de agua.
- Preferencias, información de la foto, gestión de color informativa, configuración de exportación, acerca de y licencia MIT.

## Arquitectura
- Expo SDK 58.1.4 / React Native 0.88.2 / React 19.3.
- `App.tsx`: navegación, importación, biblioteca, recetas, exportación y preferencias.
- `src/Editor.tsx`: herramientas y edición interactiva.
- `src/model.ts`: modelo tipado, looks, parámetros, historial, recetas.
- `src/shader.ts`: shader SkSL compartido y uniformes, lógica de geometría.
- `src/engine.tsx`: render de previsualización y exportación offscreen Skia.
- `src/storage.ts`: archivos originales y previews en el directorio privado de la app; metadata y recetas en AsyncStorage.
- `src/ui.tsx` y `src/theme.ts`: componentes y sistema visual.
- `tests/`: pruebas del modelo y de píxeles reales con CanvasKit.

La edición es no destructiva: los parámetros se guardan por proyecto; se limita la vista previa a un máximo de 1280 px y se vuelve a procesar la imagen de origen al exportar. Los filtros no son LUTs de otras marcas. La exportación sin reducir resolución está limitada a 36 megapíxeles para evitar picos de memoria. No hay un servicio de subida de imágenes, telemetría ni solicitud de login.

## Verificaciones

```bash
npm run typecheck
npm test
npx expo install --check
npx expo export --platform android --platform ios
```

Se verificaron los tipos, la resolución de dependencias Expo y el shader SkSL: la edición neutral conserva los píxeles y los ajustes producen cambios. Las pruebas de CanvasKit verifican la lógica, no equivalen a un test de rendimiento en un teléfono. No se compiló ni instaló un APK/IPA ni se verificaron permisos, cámara, exportación y gestos en hardware real en este entorno.

## Alcance y siguientes pasos
Esta entrega es una primera implementación del sistema visual y un motor fotográfico funcional, no una app lista para publicar. No incluye RAW, TIFF, HEIC de salida, 16-bit, perfiles ICC avanzados, histograma real, metadatos EXIF de exportación, máscaras de IA (sujeto/cielo/fondo), pincel de trazo libre, recorte libre arrastrable ni corrección completa de perspectiva. HEIC de entrada se normaliza a JPEG si el sistema lo puede decodificar. Los formatos y funciones no soportados no se presentan como disponibles. Deben probarse las fotos de alta resolución, consumos de memoria y permisos en Android e iOS antes de lanzar.

La lengua y apariencia disponibles en esta versión son español y modo oscuro; los identificadores de aplicación cc.evuo.granea son propuestas, revisa su disponibilidad antes de distribuir.

## Licencia
MIT para el código de Granea; las dependencias, fuentes y recursos de diseño conservan sus licencias respectivas. Consulta `LICENSE`.
