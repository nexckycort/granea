# Laboratorio de Granea

En el editor, toca el matraz junto a Exportar. Abrir el laboratorio aplica los ajustes del panel actual. Si quieres conservar dos tratamientos de una foto, usa **Nueva versión** antes de cambiar el revelado. Las versiones comparten los archivos de origen, pero guardan historiales independientes.

## Revelado y luz

- **Cuarto oscuro** muestra la misma foto con cada cámara y película. Arrastra el divisor en la vista dividida. El nuevo revelado sustituye los ajustes de color y las capas de efectos. Conserva el encuadre, el segundo fotograma, las máscaras, los sellos y el maquillaje. Para revelar un álbum, abre una foto que pertenezca a él y confirma el alcance. El historial se guarda por foto.
- **Análisis de color** muestra histogramas RGB y el porcentaje de recorte. Toca un gris neutro para ajustar el balance de blancos. Elige otra foto de la biblioteca para aproximar su color y ajusta la intensidad. La nivelación busca bordes dominantes cercanos a la horizontal. En una escena ambigua, usa Recorte para enderezar a mano.
- En **Fotos → Lote**, selecciona las imágenes y toca **Luz automática**. Cada foto se analiza por separado. Cancelar antes de terminar descarta los resultados del cálculo.
- **Invertir negativo** añade una capa que se puede desactivar. En negativos de color, ajusta después el balance para compensar el tinte de la película.

## Copias

- **Estudio creativo** combina fotos, texto y pegatinas. Ajusta el formato y los márgenes sin recortar la foto. Al guardar, el resultado se integra en un PNG de hasta 2048 píxeles de lado largo. Las capas de la composición solo son editables mientras el estudio sigue abierto.
- **Retoque con pincel** trabaja sobre la foto sin recortar. Al guardar, la nueva copia conserva el encuadre y los ajustes de color como edición separada.
- **Recorte y fondos** crea una selección inicial a partir de la imagen. Refina los bordes con puntos y pincel antes de guardar la copia transparente o con otro fondo.
- En Maquillaje y Ojos, si se detectan varias caras, elige una miniatura. Cancelar descarta el cambio de persona. Para conservar el primer maquillaje y aplicar otro distinto, confirma el primero y usa **Laboratorio → Retocar otra persona**. Se abre una copia con los ajustes anteriores integrados.
- Si Android o iOS permiten guardar al salir de la aplicación, el panel activo queda en un punto de recuperación. Si el proceso se cierra antes de ese evento, el último ajuste pendiente puede perderse.

## Cámara y biblioteca

En la cámara, **Medio fotograma ×2** captura una pareja y abre Composición. En los rollos de 24 o 36 fotos puedes aplazar el revelado. Para guardar originales o revelados también en la galería del teléfono activa cada opción por separado. Consulta [Accesos a cámara](camera-shortcuts.md).

En **Herramientas → Recuerdos**, elige un mes, favoritas, el mismo mes del año pasado o un rollo. Los meses se calculan con la fecha de incorporación a Granea. Se guarda la página visible, con hasta 12 fotos por hoja de contactos o 6 por historia.

En **Presets**, comparte una tarjeta con código QR desde las opciones del preset. Puedes indicar autor. Los presets que incluyen LUT 3D o exceden la capacidad del QR se comparten como JSON.

## RAW

El selector de archivos revela una copia local y entrega un JPEG al editor. El archivo RAW de origen queda intacto. Android admite DNG sin comprimir dentro de los formatos compatibles con el decodificador. En iOS la compatibilidad depende de los formatos que reconoce el sistema. El máximo es de 64 MP. Los ajustes posteriores se aplican sobre el JPEG revelado.
