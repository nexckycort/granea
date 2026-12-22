# Abrir la cámara de Granea desde el bloqueo

En Android, con el teléfono bloqueado, el acceso abre la cámara segura del sistema. En iPhone hay que desbloquear antes de usar la cámara. En ambos, la cámara, el carrete y el editor de Granea requieren desbloquear el dispositivo. El acceso no toma fotos automáticamente.

## Android

En una compilación que incluya el servicio, despliega los ajustes rápidos, toca Editar y arrastra **Granea** (icono de cámara) a los controles visibles.

| Estado del teléfono | Al tocar el control |
| --- | --- |
| Desbloqueado | Abre la cámara de Granea |
| Bloqueado con PIN, patrón, contraseña o biometría | Abre la cámara preinstalada en modo seguro, sin desbloquear |
| Bloqueado sin método seguro (solo deslizar) | Retira la pantalla de bloqueo y abre la cámara de Granea |
| Bloqueado y sin cámara segura preinstalada | Pide desbloquear y abre la cámara de Granea |

El modo seguro usa `MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA_SECURE`. La cámara del sistema decide qué fotos muestra y pide autenticación para salir a otras partes del teléfono.

Limitaciones:

- Las fotos hechas con el teléfono bloqueado las guarda la cámara del sistema, sin los carretes de Granea. No entran solas en la biblioteca: desbloquea el teléfono e impórtalas desde Granea.
- Las primeras versiones de Android 14 (hasta QPR1) piden desbloquear antes de abrir cualquier actividad desde un control. También lo pide Android 14 QPR2 o posterior si la cámara no declara en su manifiesto que puede mostrarse sobre el bloqueo.
- El fabricante o los ajustes del teléfono pueden impedir usar el panel durante el bloqueo. Tras reiniciar, el control no está disponible hasta el primer desbloqueo.

[Cámara segura en Android](https://developer.android.com/reference/android/provider/MediaStore#INTENT_ACTION_STILL_IMAGE_CAMERA_SECURE)

[Guía de ajustes rápidos de Android](https://developer.android.com/develop/ui/views/quicksettings-tiles)

## iPhone

1. En Atajos, crea un atajo llamado **Cámara Granea** con la acción URL y el valor `granea://camera`. Añade **Abrir URLs** usando el resultado anterior. Ejecútalo una vez con el teléfono desbloqueado para confirmar el acceso.
2. Si el sistema ofrece el ajuste **Permitir ejecución al bloquear** en los detalles del atajo, desactívalo.
3. En iOS 18 o posterior, mantén pulsada la pantalla de bloqueo y elige Personalizar y Pantalla bloqueada. Sustituye un control por **Atajo** y selecciona **Cámara Granea**. Si el control no aparece, añade el widget de Atajos donde esté disponible.

La configuración es manual. Granea no captura con el iPhone bloqueado. Para una foto sin desbloquear, usa la cámara del sistema e impórtala después.

### Por qué no hay captura con el iPhone bloqueado

iOS 18 lo permite mediante `LockedCameraCapture`, pero la app actual no lo incluye. Haría falta:

- Una extensión de captura y otra de widgets con un control, ambas en Swift y con su propio identificador. La extensión de captura necesita su propia interfaz de cámara y no puede acceder a la red ni al contenedor compartido del App Group.
- Credenciales de firma para cada extensión. El workflow de publicación usa `eas build --non-interactive` y el repositorio solo declara la app principal. Hay que crear esas credenciales antes de añadir las extensiones para no arriesgar la compilación de iOS.
- Código en la app que importe las capturas de la sesión con `LockedCameraCaptureManager`. El sistema pide autenticación antes de pasar de la extensión a la app.

[LockedCameraCapture](https://developer.apple.com/documentation/lockedcameracapture/creating-a-camera-experience-for-the-lock-screen) · [Extensiones en EAS Build](https://docs.expo.dev/build-reference/app-extensions/)

[Personalizar la pantalla bloqueada de iPhone](https://support.apple.com/guide/iphone/create-a-custom-lock-screen-iph4d0e6c351/ios)

## Verificación en dispositivo

Prueba con Granea cerrada y después en segundo plano.

En Android, con bloqueo seguro:

1. Bloquea el teléfono y toca el control. Comprueba que aparece la cámara del sistema y que permite hacer una foto.
2. Desde esa cámara, intenta abrir la galería completa u otra app. Comprueba que pide autenticación.
3. Cancela la autenticación y comprueba que no aparecen la cámara, el carrete ni el editor de Granea.
4. Desbloquea, toca el control y comprueba que abre la cámara de Granea o solicita el permiso.

Repite en API 33, API 34 y API 35 o posterior. En API 34 anota la revisión, porque QPR1 y anteriores piden desbloquear en el paso 1.

En iPhone, pulsa el control con el teléfono bloqueado y cancela el desbloqueo. Comprueba que no aparece Granea. Repite aceptando el desbloqueo y también con el teléfono ya desbloqueado.
