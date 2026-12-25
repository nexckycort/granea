# Transiciones de estado de Granea

Los números siguen el inventario original. Algunos flujos comparten una transición. Los controles independientes conservan su propio estado.

| Nº | Flujo | Transición |
|---:|---|---|
| 1 | [Apertura](../apps/mobile/src/library/library-session.ts) | La carga decide entre proteger el respaldo y guardar una copia inicial. |
| 2 | [Bienvenida](../apps/mobile/src/library/catalog-provider.tsx) | La entrada deriva de la biblioteca. Completar la bienvenida de nuevo conserva la misma instancia. |
| 3 | [Guardado diferido](../apps/mobile/src/library/checkpoints.ts) | La espera termina al guardar o desmontar. Un observador descartado ignora nuevas solicitudes. |
| 4 | [Escritor](../apps/mobile/src/library/persister.ts) | Una escritura en curso conserva el último cambio pendiente y permite reintentar tras un error. |
| 5 | [Sustitución en disco](../apps/mobile/src/library/storage.ts) | Tras recuperar, la primera escritura omite la rotación del respaldo. Solo el éxito la habilita. |
| 6 | [Preservación y limpieza](../apps/mobile/src/library/persister.ts) | El barrido exige la misma instantánea confirmada. Se mantienen los filtros de archivos preservados. |
| 7 | [Miniaturas antiguas](../apps/mobile/src/library/use-library.ts) | Comprobar que la carga sigue activa después de regenerar y antes de aplicar. |
| 8 | [Archivos de foto](../apps/mobile/src/library/library-session.ts) | Registrar archivos por URI, conservar las salidas definitivas y retirar los temporales incluso tras una conversión alternativa. |
| 9 | [Navegación](../apps/mobile/src/library/use-library-browser.ts) | Cambiar pestaña termina la intención anterior. Una herramienta o receta abre Recientes. |
| 10 | [Selección](../apps/mobile/src/library/photo-selection.ts) | Alternar una foto inicia o modifica el lote. Un lote vacío sigue activo. |
| 11 | [Intención de selección](../apps/mobile/src/library/use-library-back.ts) | Explorar, seleccionar para receta y elegir herramienta tienen salidas distintas al volver. |
| 12 | [Acciones de lote](../apps/mobile/src/library/library-home.tsx) | Una sola hoja activa. Cerrar una hoja anterior no cierra la siguiente. |
| 13 | [Adquisición](../apps/mobile/src/import/imports-provider.tsx) | El bloqueo del selector se libera al cancelar, fallar o confirmar. |
| 14 | [Importación](../apps/mobile/src/import/import-flow.tsx) | Confirmación, procesamiento con progreso y resultado con recuento. Cancelar conserva lo ya importado. |
| 15 | [Preferencias de cámara](../apps/mobile/src/camera/analog-camera-screen.tsx) | Cargar preferencias y aplicar cambios locales con prioridad sobre la respuesta de carga. |
| 16 | [Sesión en vivo](../apps/mobile/src/camera/use-camera-session.ts) | Detenida, activa o fallida. Tras error se exige reintento para reactivar. |
| 17 | [Disparo](../apps/mobile/src/camera/use-shutter.ts) | Reposo, cuenta atrás o disparo numerado. Vuelve a reposo cuando los fotogramas están en disco. La generación detiene la serie al suspender, y la cámara conserva lo ya tomado. |
| 18 | [Exposición](../apps/mobile/src/camera/use-camera-session.ts) | Conservar el ISO mientras se ajusta y descartar respuestas de controladores anteriores. |
| 19 | [Captura alternativa y negativo](../apps/mobile/src/camera/analog-camera-screen.tsx) | Distinguir selector abierto e importación de tomas antes de revelar. |
| 20 | [Muestras de cámara](../apps/mobile/src/camera/camera-wheel.tsx) | La muestra puede estar cargando, disponible o fallida. Desmontar invalida la entrega. |
| 21 | [Sesión](../apps/mobile/src/editor/editing-provider.tsx) | Abrir actualiza foto, panel, versión y miniatura de origen conjuntamente. Cambiar de foto descarta el origen. |
| 22 | [Transacción de panel](../apps/mobile/src/editor/editor-state.ts) | Cada panel guarda su base y vuelve a reposo al cambiar, confirmar o cancelar. Cancelar ofrece deshacer hasta la siguiente acción. |
| 23 | [Gesto de edición](../apps/mobile/src/editor/use-panel-history.ts) | Restablecer, deshacer o rehacer termina la agrupación del gesto. |
| 24 | [Historial de foto](../apps/mobile/src/editor/editor-state.ts) | Mover el cursor entre historial y futuro en una sola operación. Reemplazar borra el futuro. |
| 25 | [Portapapeles de edición](../apps/mobile/src/editor/editing-provider.tsx) | El portapapeles vacío pasa a contener una edición al copiar. |
| 26 | [Comparación y zoom](../apps/mobile/src/editor/preview-gestures.tsx) | La espera del toque, la comparación, el arrastre y el pellizco se excluyen. Un toque nuevo detiene el impulso anterior. |
| 27 | [Control del lienzo](../apps/mobile/src/editor/editor.tsx) | Pintar y reproducir comparten un único modo. Comparar se restablece al salir. |
| 28 | [Composición](../apps/mobile/src/composition/composition-panel.tsx) | La guía y los selectores de cámara o galería comparten un modo de origen. |
| 29 | [Máscara de mezcla](../apps/mobile/src/composition/composition-brush.tsx) | Soltar o interrumpir termina el trazo. Ignorar movimientos sin inicio. |
| 30 | [Movimiento](../apps/mobile/src/composition/motion-photo-preview.tsx) | Pausar el reloj al salir del primer plano y reanudar desde el tiempo acumulado. |
| 31 | [Capas](../apps/mobile/src/layers/layer-panel.tsx) | Un arrastre requiere origen. Al soltar, la fila llega a su sitio antes de que la lista cambie de orden. Interrumpirlo la devuelve. |
| 32 | [Controles locales](../apps/mobile/src/components/ui/ui.tsx) | El doble toque distingue ausencia de toque y marca temporal válida. |
| 33 | [Crear preset](../apps/mobile/src/presets/preset-draft-provider.tsx) | Un borrador para nombrar omite la composición y se descarta al guardar o cancelar. |
| 34 | [Catálogo de recetas](../apps/mobile/src/presets/recipe-library.tsx) | Escanear, editar y compartir se excluyen. Compartir conserva la receta. |
| 35 | [Aplicación en editor](../apps/mobile/src/presets/preset-gallery.tsx) | El tipo seleccionado decide si la intensidad modifica una receta o un filtro. |
| 36 | [Importar preset](../apps/mobile/src/presets/use-preset-import.ts) | Selector y lectura comparten bloqueo desde el primer toque hasta finalizar. |
| 37 | [Firma](../apps/mobile/src/signature/signature-ui.tsx) | La tinta calculada solo se aplica a la geometría muestreada. |
| 38 | [Proyecto de collage](../apps/mobile/src/collage/welcome.tsx) | Carga de ejemplos con resolución, fallo y descarte al salir. |
| 39 | [Edición de collage](../apps/mobile/src/collage/collage-screen.tsx) | Cambiar página limpia la celda activa. La cabina conserva su plan. |
| 40 | [Salida de collage](../apps/mobile/src/collage/collage-screen.tsx) | Vista previa y cabina se excluyen. Añadir y guardar se distinguen por operación. |
| 41 | [Preparar exportación](../apps/mobile/src/export/export-queue-provider.tsx) | La cola conserva el orden, elimina duplicados y evita abrir una exportación vacía. |
| 42 | [Trabajo de exportación](../apps/mobile/src/export/export-state.ts) | Reposo, progreso o resultado. Ignorar progreso después de terminar. |
| 43 | [Lote](../apps/mobile/src/export/export-batch.ts) | Comprobar cancelación tras guardar o compartir antes de avanzar el contador. |
| 44 | [GIF](../apps/mobile/src/export/export-motion-gif.ts) | Controlar cancelación entre cuadros y transferir la propiedad del GIF al compartir. |
| 45 | [Rostro por foto](../apps/mobile/src/makeup/use-face-scans.ts) | Identificar la foto en curso y retirar solo la solicitud completada. |
| 46 | [Detector Android](../apps/mobile/src/../modules/granea-face-landmarks/android/src/main/java/cc/evuo/granea/face/GraneaFaceLandmarksModule.kt) | Detector sin iniciar, disponible o cerrado. El cierre espera la inferencia activa. |
| 47 | [Imagen compartida](../apps/mobile/src/lib/image-cache.ts) | Una entrada en carga pasa a imagen o fallo. El último suscriptor libera la entrada. |
| 48 | [Texturas de detalle](../apps/mobile/src/editor/develop-render.tsx) | Una entrada por URI contiene la promesa o las texturas listas. Expulsar solo resultados listos. |
| 49 | [Recursos de render](../apps/mobile/src/render/engine.tsx) | Búfer vacío, en uso o retenido con temporizador. Una liberación antigua no invalida una reutilización. |
| 50 | [Temporales compartidos](../apps/mobile/src/export/temporary-output.ts) | Tras entregar el archivo al sistema, la limpieza inmediata deja de pertenecer al renderizador. |
| 51 | [Vuelo de la foto](../apps/mobile/src/editor/flight.tsx) | En espera, en vuelo, en el editor o de regreso. Despega al conocer su origen y su imagen, o al agotar la espera. Salir invalida el aterrizaje pendiente. |
| 52 | [Hojas](../apps/mobile/src/components/ui/sheet.tsx) | Visible, saliendo o retirada. Una hoja que sale retiene el siguiente modal y puede volver si su dueño no la cierra. |
| 53 | [Fotos de otras aplicaciones](../apps/mobile/src/import/incoming.ts) | Nuevas, consultadas, aplazadas o aceptadas. Solo se importan sin trabajo abierto, y vaciar la cola entrega cada foto una vez. |
| 54 | [Cola de revelado](../apps/mobile/src/camera/develop-queue.ts) | Cada toma espera, se revela o falla, y su carpeta se borra cuando la biblioteca guardada tiene sus fotos o el usuario las ha eliminado. Salir de la app devuelve la toma activa al principio. |
