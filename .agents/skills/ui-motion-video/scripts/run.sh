#!/bin/sh
# sh run.sh SCRIPT [argumentos…]   Ejecuta un script de esta carpeta con las herramientas de setup.sh.
# sh run.sh bun add PAQUETE        Usa el mismo Bun.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
PATH=${UI_MOTION_HOME:-$HOME/.local/share/ui-motion-video}/bin:$PATH
export PATH
if ! command -v bun >/dev/null 2>&1; then
  printf 'Falta Bun. Ejecuta antes: sh %s/setup.sh\n' "$here" >&2
  exit 1
fi
name=${1:-}
if [ "$name" = bun ]; then
  shift
  exec bun "$@"
fi
if [ -z "$name" ] || [ ! -f "$here/$name.ts" ]; then
  printf 'Scripts: render-device, render, review, beats, clip, splice, cutout, granea-looks, serve\n' >&2
  exit 1
fi
shift
exec bun "$here/$name.ts" "$@"
