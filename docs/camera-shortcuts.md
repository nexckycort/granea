# Abrir la cámara de Granea desde el bloqueo

El acceso abre la cámara normal con el permiso habitual. No toma fotos automáticamente. Conserva el bloqueo del dispositivo y acepta el desbloqueo del sistema antes de usar Granea.

## Android

En una compilación que incluya el nuevo servicio, despliega los ajustes rápidos, toca Editar y arrastra **Granea** (icono de cámara) a los controles visibles. Tócalo desde el panel para abrir la cámara. Si el fabricante restringe el panel mientras el teléfono está bloqueado, desbloquéalo primero. No hace falta reducir la seguridad del teléfono.

[Guía de ajustes rápidos de Android](https://developer.android.com/develop/ui/views/quicksettings-tiles)

## iPhone

1. En Atajos, crea un atajo llamado **Cámara Granea** con la acción URL y el valor `granea://camera`. Añade **Abrir URLs** usando el resultado anterior. Ejecútalo una vez con el teléfono desbloqueado para confirmar el acceso.
2. Si el sistema ofrece el ajuste **Permitir ejecución al bloquear** en los detalles del atajo, desactívalo.
3. En iOS 18 o posterior, mantén pulsada la pantalla de bloqueo y elige Personalizar y Pantalla bloqueada. Sustituye un control por **Atajo** y selecciona **Cámara Granea**. Si el control no aparece, añade el widget de Atajos donde esté disponible.

La configuración es manual. No se sustituye la cámara del sistema ni se permite capturar con el teléfono bloqueado.

[Personalizar la pantalla bloqueada de iPhone](https://support.apple.com/guide/iphone/create-a-custom-lock-screen-iph4d0e6c351/ios)

## Verificación en dispositivo

Con Granea cerrada y después con la app en segundo plano, pulsa el control con el teléfono bloqueado y cancela el desbloqueo. Comprueba que no aparece la cámara ni el carrete. Repite aceptando el desbloqueo y comprueba que abre la cámara o solicita el permiso. Repite desde el teléfono ya desbloqueado. En Android comprueba tanto API 33 como API 34 o posterior.
