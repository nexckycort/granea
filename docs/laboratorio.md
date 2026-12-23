# Laboratorio de Granea

En el editor, toca el matraz junto a Exportar. Abrir el laboratorio aplica los ajustes del panel actual. Si quieres conservar dos tratamientos de una foto, usa **Nueva versión** antes de cambiar el revelado. Las versiones comparten los archivos de origen, pero guardan historiales independientes.

## Revelado y luz

- **Cuarto oscuro** muestra la misma foto con cada cámara y película. Arrastra el divisor en la vista dividida. El nuevo revelado sustituye los ajustes de color y las capas de efectos. Conserva el encuadre, el segundo fotograma, las máscaras, los sellos y el maquillaje. Para revelar un álbum, abre una foto que pertenezca a él y confirma el alcance. El historial se guarda por foto.
- **Análisis de color** muestra histogramas RGB y el porcentaje de recorte. Toca un gris neutro para ajustar el balance de blancos. Elige otra foto de la biblioteca para aproximar su color y ajusta la intensidad. La nivelación busca bordes dominantes cercanos a la horizontal. En una escena ambigua, usa Recorte para enderezar a mano.
- En **Fotos → Lote**, selecciona las imágenes y toca **Luz automática**. Cada foto se analiza por separado. Cancelar antes de terminar descarta los resultados del cálculo.
- **Puntos de control** permite ajustar exposición, contraste, saturación y temperatura en hasta seis zonas. Toca la foto para colocar o mover el punto seleccionado y ajusta el radio. Mantén pulsado **Ver original** para comparar. Los puntos pertenecen a la foto y quedan fuera de los presets compartidos.
- **Escáner de negativos** convierte una foto de un negativo en una imagen positiva mediante curvas editables. Incluye un borde de película sin exponer para estimar la máscara de color. Ajusta los canales y el contraste antes de aplicar.
- **Invertir negativo** añade una capa que se puede desactivar. En negativos de color, ajusta después el balance para compensar el tinte de la película.

## Copias

- **Estudio creativo** combina fotos, texto y pegatinas. Ajusta el formato y los márgenes sin recortar la foto. Al guardar, el resultado se integra en un PNG de hasta 2048 píxeles de lado largo. Guarda también el proyecto para reabrir sus capas, cambiar el texto o duplicar la composición. Conserva las fotos originales en el carrete de Granea porque el proyecto las referencia por su identificador.
- **Retoque con pincel** trabaja sobre la foto sin recortar. Al guardar, la nueva copia conserva el encuadre y los ajustes de color como edición separada.
  - En **Cabello**, toca **Seleccionar cabello** para partir de una máscara automática. En Android se intenta primero la detección local de cabello. Sin ese modelo, el editor usa la posición de la cara, el color y la textura. Usa **Añadir** y **Quitar** para corregir bordes antes de elegir el tinte. Si dos cabelleras se tocan, revisa la selección de ambas.
  - En **Borrar**, cubre el objeto completo y deja fondo visible alrededor. El editor busca fragmentos cercanos para reconstruir líneas y patrones. Si falta fondo de referencia, trabaja por partes o usa **Clonar**.
- **Recorte y fondos** crea una selección inicial a partir de la imagen. En Android puedes seleccionar personas, cabello y cielo con modelos incluidos en la aplicación. En iOS se detectan personas con Vision y el cielo se estima a partir del color. Si la detección no es concluyente, revisa la selección antes de guardar. Refina los bordes con puntos y pincel antes de guardar la copia transparente o con otro fondo.
- En **Maquillaje** y **Ojos**, selecciona cada rostro por su miniatura. Puedes volver a una persona y cambiar sus ajustes sin perder el retoque de las demás. **Crear copia PNG** integra todos los ajustes en una imagen nueva si quieres seguir trabajando sobre el resultado.
- El editor programa un punto de recuperación tras una pausa de 400 ms y cada dos segundos durante un ajuste continuo. Si el sistema interrumpe la escritura, el último gesto puede perderse.

## Cámara y biblioteca

En la cámara, **Medio fotograma ×2** captura una pareja y abre Composición. En los rollos de 24 o 36 fotos puedes aplazar el revelado. Para guardar originales o revelados también en la galería del teléfono activa cada opción por separado. Consulta [Accesos a cámara](camera-shortcuts.md).

En **Herramientas → Recuerdos**, elige un mes, favoritas, el mismo mes del año pasado o un rollo. Los meses se calculan con la fecha de captura que guarda cada foto o, si no la tiene, con la de incorporación a Granea. Se guarda la página visible, con hasta 12 fotos por hoja de contactos o 6 por historia.

En **Tu año**, Granea prepara una portada, páginas por mes y un cierre en 9:16 o 3:4. Elige hasta 36 fotos repartidas entre los meses y da prioridad a las favoritas. Toca una foto para cambiarla o quitarla. **Guardar páginas** guarda todo el conjunto en la galería.

En **Presets**, comparte una tarjeta con código QR desde las opciones del preset. Puedes indicar autor. Los presets que incluyen LUT 3D o exceden la capacidad del QR se comparten como JSON.

## RAW

El selector de archivos revela una copia local y entrega un JPEG al editor. El archivo RAW de origen queda intacto. Android admite Canon CR2 de sensor Bayer (excepto sRAW y mRAW) y DNG sin comprimir dentro de los formatos compatibles con el decodificador. En iOS la compatibilidad depende de los formatos que reconoce el sistema. El máximo es de 64 MP. Las nuevas importaciones conservan además una copia local del RAW. Abre **Laboratorio → Revelado RAW** para ajustar exposición, temperatura y tinte desde ese archivo. La vista previa muestra el revelado base. Al guardar, la copia recupera el encuadre y los ajustes del editor y conserva el vínculo al mismo RAW. Las fotos importadas antes de este cambio requieren volver a importar el original.

Para comprobar el revelado CR2 en un equipo de desarrollo, ejecuta `apps/mobile/modules/granea-raw/android/check-cr2.sh /ruta/foto.CR2` con CMake, Ninja, Kotlin y un JDK. El test revela los datos del sensor, cambia la exposición y comprueba que el original siga intacto. En un Android de pruebas, importa el CR2 y ejecuta `scripts/e2e/android-raw.mjs` con el dispositivo vinculado para verificar la reapertura después de reiniciar.
