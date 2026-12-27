# Privacy checks on iOS and Android

Use a disposable Spanish QA build with two distinct test images A and B. Keep the device offline. Do not send a report or share a card. Use a debugger in the development build to pause or reject the indicated operation. Run each case again without the fault.

## Replacing a QR card photo

1. Open Presets, Descubrir and Opciones del preset on any preset. Select Compartir con QR, choose A using Cambiar foto and wait for Compartir tarjeta to enable.
2. Choose B. After the picker has returned its preview, pause the second renderComparison before it resolves. The card with A must disappear and Compartir tarjeta must be disabled. Resume and check that the new card shows B before sharing becomes available.
3. Switch back to A and reject renderComparison for A. The error must replace the preview. Changing Autor del preset must not allow sharing the old card. Choose a working photo and confirm recovery.

## Disabling automatic reports

1. Use a development Nexo key and a clean diagnostics directory. Confirm Enviar informes de errores is on in Configuración.
2. Reject the write to error-reports.txt while turning reports off. Allow the empty disabled marker to be created. Kill and reopen the app. Verify that the toggle is off, then enable it and check that it stays on after another restart.
3. Reject both the preference write and marker creation. The switch must turn off immediately and a dialog must warn that the choice may not survive a restart. Restore write access, choose Reintentar, restart and confirm that reports are off.
