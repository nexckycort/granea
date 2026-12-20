# Cámaras analógicas de Granea

En la biblioteca, abre el menú de importación y elige **Cámaras analógicas**. Las miniaturas procesan una foto de ejemplo local con el mismo shader de capas que usa el editor. Puedes elegir un perfil, guardar favoritos, ajustar exposición y temperatura digitales, y abrir la cámara del sistema o seleccionar una foto. El temporizador cuenta antes de abrir la cámara del sistema. El disparador y el flash dependen de la aplicación de cámara del dispositivo.

Cada negativo conserva la fuente importada, el ID del perfil, una semilla derivada del ID de la captura, los ajustes iniciales y el encuadre. La semilla modifica la respuesta tonal y la amplitud del grano. El editor permite cambiar el encuadre y los ajustes sin reemplazar la fuente. El marco de la instantánea es una capa de píxeles ajustable que se puede ocultar antes de exportar. El marco oscuro está disponible en la biblioteca de capas.

## Ejecutar

Desde la raíz, instala con `pnpm install` y ejecuta `pnpm run check`. Para instalar el development build en un entorno con las herramientas nativas de Expo, usa `pnpm --filter @granea/mobile android` o, en macOS con Xcode, `pnpm --filter @granea/mobile ios`. Autoriza el acceso a la cámara cuando el sistema lo pida.

En cada plataforma, importa una foto vertical y una horizontal, captura con la cámara, cierra y vuelve a abrir la app. Comprueba el perfil, la foto original y el encuadre. Abre Capas, ajusta el marco de una instantánea, expórtala y vuelve a exportarla con el marco oculto. Las pruebas automatizadas verifican la reconstrucción del negativo y el procesamiento de capas con CanvasKit.

## Half Frame y doble exposición

Abre una foto capturada o importada y elige **Ajustes → Composición**. Captura o importa la segunda foto. Half Frame coloca ambas imágenes en un díptico 3:2 con separador. Doble exposición permite elegir el modo de mezcla y la opacidad. Selecciona una foto para ajustar encuadre, escala o rotación, o intercambia su orden. Aplica los cambios para guardarlos en el historial. Al exportar se leen ambas fuentes y se aplica el mismo shader que en la vista previa.

Prueba la combinación de dos capturas, dos imports y una captura con un import. Reabre el proyecto, comprueba que ambos encuadres se conservan y exporta a JPEG o PNG.

## Integración todavía pendiente

- La doble exposición aún no tiene máscara manual.
- Fecha, texto y marcos específicos por formato requieren composición tipográfica y geométrica en el pipeline de exportación.
- Los lentes ópticos requieren shaders que vuelvan a muestrear la imagen por coordenadas. La exposición y temperatura actuales son ajustes digitales.
- Wiggle y parallax requieren almacenar perspectivas o mapas de profundidad, editar la alineación y conectar un codificador local de animaciones.
- El selector usa Expo ImagePicker en iOS y Android. Esta integración no expone frames de la cámara al shader. Para un preview en vivo es necesario conectar un stream de cámara nativo al motor y verificarlo en ambos sistemas.
- El video retro requiere decodificación, render y codificación nativos. El proyecto actual solo carga y exporta imágenes fijas. En iOS y Android falta implementar un flujo multimedia que conserve orientación, marcas de tiempo y audio. No se han medido memoria ni tiempos de exportación de video.
