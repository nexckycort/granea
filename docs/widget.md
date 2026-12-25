# Widget de últimas fotos

Muestra en la pantalla de inicio las 12 fotos más recientes de Granea, una tras otra y con su edición aplicada. Las ordena la fecha en que entraron en Granea (`Photo.created`). Las fotos de ejemplo no cuentan. Al tocar una foto se abre en el editor. Si hay una edición, una exportación o una importación en curso, Granea se queda donde está y avisa.

| Plataforma | Estado |
| --- | --- |
| Android | Incluido en todas las compilaciones |
| iOS | Escrito, sin compilar ni probar. Solo se incluye con `GRANEA_IOS_WIDGET=1` |

## Cómo funciona

1. `useLibrary` avisa a `src/widget/widget-sync.ts` después de cada guardado correcto de la biblioteca, incluida la restauración de una copia de seguridad.
2. Cuando la biblioteca lleva 1,5 segundos sin cambios, o 5 segundos si hay una edición abierta, se renderizan las copias que faltan. Las fotos eliminadas salen del widget sin esperar.
3. Cada copia es un JPEG de hasta 1024 px hecho con el motor de exportación a partir de la vista previa. Nunca se abre el original. El nombre del archivo depende de la foto y de su edición, así que solo se repite lo que cambió.
4. El módulo nativo mueve las copias a su carpeta, sustituye el manifiesto de forma atómica y borra lo que ya no se usa.

Las copias se pueden volver a crear, por eso están fuera de la carpeta de documentos: no entran en las copias de seguridad de Granea y la limpieza de archivos huérfanos no las ve. En Android viven en `noBackupFilesDir/granea-widget`. En iOS, en el App Group, excluidas de iCloud.

### Privacidad

Quien vea la pantalla de inicio verá las fotos. Granea no escribe nada hasta que hay un widget puesto. En Android los archivos se borran al quitar el último widget. iOS no avisa a la app, así que se borran la siguiente vez que se abre Granea.

### Rotación

- **Android:** un `AdapterViewFlipper` cambia de foto cada 10 segundos. Lo mueve el launcher, solo mientras la pantalla de inicio está visible. No hay alarmas ni tareas periódicas.
- **iOS:** una línea de tiempo con un cambio cada 15 minutos.

### Límites

- Granea renderiza solo en primer plano. Si sales justo después de editar, el widget muestra la versión anterior hasta que vuelvas. Lo mismo ocurre si pones el widget con la app cerrada: invita a abrir Granea.
- Android rechaza un widget cuyas imágenes ocupen más de 1,5 pantallas. El servicio recorta cada foto al tamaño del widget y reparte ese límite.

## Activar el widget en iOS

El widget es una extensión, con identificador, App Group y perfil de firma propios. El workflow de publicación usa `eas build --non-interactive`, que no puede crearlos. Sin `GRANEA_IOS_WIDGET=1` el proyecto de iOS no cambia: ni la extensión ni el módulo se enlazan, y JavaScript no encuentra el módulo y no hace nada.

Quien administre el equipo de Apple debe hacer esto una vez:

1. En [Certificates, Identifiers & Profiles](https://developer.apple.com/account/resources/identifiers/list), registra el App Group `group.cc.evuo.granea`.
2. Registra el App ID `cc.evuo.granea.widget` con la capacidad App Groups y asígnale ese grupo.
3. Añade App Groups a `cc.evuo.granea` con el mismo grupo. Esto invalida su perfil de App Store actual, así que no publiques otra versión de iOS hasta terminar el paso 6.
4. En un Mac, desde `apps/mobile`, comprueba que compila en un simulador:

   ```sh
   GRANEA_IOS_WIDGET=1 pnpm exec expo prebuild --platform ios --clean
   GRANEA_IOS_WIDGET=1 pnpm exec expo run:ios
   ```

5. En una rama, añade la variable al perfil `production` de `eas.json`, para que valga en todos los comandos de EAS y en CI:

   ```json
   "production": { "env": { "GRANEA_IOS_WIDGET": "1" } }
   ```

6. Ejecuta `eas build --profile production --platform ios` de forma interactiva e inicia sesión en Apple. EAS lee la extensión de `extra.eas.build.experimental.ios.appExtensions`, crea su perfil y renueva el de la app.
7. Revisa los dos targets, `Granea` y `GraneaWidgetExtension`, con `eas credentials --platform ios`.
8. Instala la compilación desde TestFlight y haz la verificación de abajo. Después fusiona la rama. CI usará las credenciales guardadas.

Para retirarlo, quita la variable de `eas.json`.

[Extensiones en EAS Build](https://docs.expo.dev/build-reference/app-extensions/)

## Verificación en dispositivo

1. Sin widget, importa una foto y comprueba que no existe la carpeta `granea-widget`.
2. Añade el widget en tamaño pequeño, mediano y grande. En Android también desde Configuración, Preferencias.
3. Edita la foto más reciente, espera unos segundos y vuelve a la pantalla de inicio.
4. Elimina una foto que esté en el widget y comprueba que desaparece.
5. Toca una foto con Granea cerrada, en segundo plano y con una edición abierta.
6. Restaura una copia de seguridad.
7. Cambia el idioma en Preferencias y lee el widget con TalkBack o VoiceOver.
8. Quita el último widget y comprueba que la carpeta desaparece.
