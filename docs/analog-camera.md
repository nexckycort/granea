# Cámaras analógicas de Granea

En la biblioteca, abre el menú de importación y elige **Cámaras analógicas**. Las miniaturas procesan una foto de ejemplo local con el mismo shader de capas que usa el editor. Puedes elegir un perfil, guardar favoritos, ajustar exposición y temperatura digitales, y abrir la cámara del sistema o seleccionar una foto. Mantén pulsada una cámara para marcarla como favorita o quitarla. Las favoritas llevan un corazón y pasan al principio la próxima vez que abras la cámara. Al abrir el visor integrado puedes cambiar de perfil mientras ves la cámara, usar el temporizador de disparo, alternar entre cámara frontal y trasera si están disponibles, y activar flash en dispositivos compatibles. Si la cámara frontal no tiene flash propio, la pantalla se pone en blanco con el brillo al máximo mientras se toma la foto. La captura guarda el JPEG original y aplica al negativo la misma semilla, exposición digital, temperatura y perfil del visor.

Cada negativo conserva la fuente importada, el ID del perfil, una semilla derivada del ID de la captura, los ajustes iniciales y el encuadre. La semilla modifica la respuesta tonal y la amplitud del grano. El editor permite cambiar el encuadre y los ajustes sin reemplazar la fuente. El marco de la instantánea es una capa de píxeles ajustable que se puede ocultar antes de exportar. El marco oscuro está disponible en la biblioteca de capas. Las tiras de 35 mm y 120 y la placa 4×5 rodean la foto sin taparla, con su número y su texto. Archivo 72 usa la tira de 35 mm en las capturas nuevas. El visor la muestra sin el texto. Los formatos 65:24 y 24:65 están en el gesto del visor, en los ajustes de la cámara y en el recorte del editor. [Bordes de película](film-frames.md) explica las medidas.

## Ejecutar

Desde la raíz, instala con `pnpm install` y ejecuta `pnpm run check`. El visor requiere recompilar la aplicación nativa tras instalar las dependencias. Para instalar el development build en un entorno con las herramientas nativas de Expo, usa `pnpm --filter @granea/mobile android` o, en macOS con Xcode, `pnpm --filter @granea/mobile ios`. Autoriza el acceso a la cámara cuando el sistema lo pida.

En cada plataforma, importa una foto vertical y una horizontal, captura con la cámara, cierra y vuelve a abrir la app. Comprueba el perfil, la foto original y el encuadre. Abre Capas, ajusta el marco de una instantánea, expórtala y vuelve a exportarla con el marco oculto. Las pruebas automatizadas verifican la reconstrucción del negativo y el procesamiento de capas con CanvasKit.

## Half Frame y doble exposición

Abre una foto capturada o importada y elige **Ajustes → Composición**. Captura o importa la segunda foto. Half Frame coloca ambas imágenes en un díptico 3:2 con separador. Doble exposición permite elegir el modo de mezcla y la opacidad. Selecciona una foto para ajustar encuadre, escala o rotación, o intercambia su orden. Aplica los cambios para guardarlos en el historial. Al exportar se leen ambas fuentes y se aplica el mismo shader que en la vista previa.

Prueba la combinación de dos capturas, dos imports y una captura con un import. Reabre el proyecto, comprueba que ambos encuadres se conservan y exporta a JPEG o PNG.

## Integración todavía pendiente

- Double exposure supports a bounded paint mask. Choose **Paint blend mask**, draw on the preview, and adjust its radius or softness before saving.
- Los lentes ópticos requieren shaders que vuelvan a muestrear la imagen por coordenadas. La exposición y temperatura actuales son ajustes digitales.
- Wiggle y parallax requieren almacenar perspectivas o mapas de profundidad, editar la alineación y conectar un codificador local de animaciones.
## Visor integrado

VisionCamera 5 obtiene los fotogramas de la cámara y Skia aplica los shaders de Granea en un worklet. El visor solicita 640 × 480 a 30 FPS y descarta fotogramas si está ocupado. Pide 60 FPS a las cámaras que los ofrecen y admiten retardo de obturador cero, y vuelve a 30 si la mayoría de los fotogramas tarda más de 15 ms en dibujarse. La resolución negociada depende del dispositivo. La integración de SkiaCamera hace una copia CPU intermedia de la imagen renderizada al cruzar de hilo; el código de Granea no itera ni convierte píxeles en JavaScript. El JPEG se captura por separado con la salida fotográfica nativa y conserva su resolución.

Para verificar en iOS y Android, abre la cámara desde el selector analógico. Cambia de perfil antes de disparar, valida que el visor cambie, prueba los temporizadores de 3 y 10 segundos, cambia a la cámara frontal, cancela un temporizador poniendo la app en segundo plano y prueba flash en un dispositivo compatible. Abre el negativo y compara el resultado con el visor para orientación, espejo y encuadre. Este cotejo y las mediciones de FPS y memoria deben realizarse en dispositivos físicos.

El visor se configura únicamente con salida de fotografía y los fotogramas necesarios para la vista previa. La grabación y exportación de video quedan fuera de esta integración.

## Ajustes desde el visor

Mantén pulsado el visor y desliza hacia arriba o hacia abajo para recorrer los formatos, del más alto al más ancho. Un segundo dedo cancela el cambio y hace zoom. Todos los formatos están también en **Ajustes de cámara**. **Pantalla completa** guarda las proporciones del área que ocupa la cámara en ese teléfono como una relación normal, por ejemplo `9:17.250`, para que el editor y la exportación la traten como cualquier otro recorte.

La fila junto al disparador abre una regla para la exposición digital, el grano y la luz, y alterna el temporizador entre 0, 3 y 10 segundos. Mientras la regla se mueve, `look-draft.ts` limita las reconstrucciones del filtro en vivo y solo guarda el valor cuando se detiene o al disparar. El modo mínimo oculta la rueda, el cuerpo de la cámara y las acciones secundarias.

## Disparo continuo

El disparador queda libre en cuanto los fotogramas están en `granea-rolls/queue.*` con los ajustes de la toma. Una cola única los revela de uno en uno y en orden, aunque se cierre la cámara, y retoma lo pendiente al abrir la app. Mientras tanto la cámara muestra cuántas fotos faltan y después un acceso a la última. Solo se abren por sí mismas las parejas, en Composición, y la copia instantánea, y solo si no se ha vuelto a usar la cámara. Una foto que falla conserva su negativo y se puede reintentar desde el mismo aviso.

**Disparo rápido**, en Ajustes de cámara, está desactivado al instalar y solo aparece en cámaras compatibles. Con flash, o si la cámara falla, se usa el modo normal.

## Android frame compatibility

Granea requires Android 9 (API 28). Android uses native camera buffers by default. Devices whose buffers misbehave can select the unfiltered viewfinder, which applies the selected profile after capture. iOS continues to use native buffers. The original JPEG always comes from the separate still-photo output.
