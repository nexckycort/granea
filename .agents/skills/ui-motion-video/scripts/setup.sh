#!/bin/sh
# sh setup.sh                     Instala solo lo que falta.
# sh setup.sh app|web [carpeta]   Además crea un video listo para editar.
# Linux y macOS. No cambia la configuración de la terminal y solo usa sudo si lo confirmas. Lo descargado queda en
# ~/.local/share/ui-motion-video (o UI_MOTION_HOME) y Chromium en la caché de Playwright.
set -eu

kind=${1:-}
folder=${2:-video}
here=$(cd "$(dirname "$0")" && pwd)
tools=${UI_MOTION_HOME:-$HOME/.local/share/ui-motion-video}
PATH=$tools/bin:$PATH
export PATH

say() { printf '%s\n' "$*"; }
fail() { printf 'Error: %s\n' "$*" >&2; exit 1; }
has() { command -v "$1" >/dev/null 2>&1; }

case $kind in
  '' | app | web) ;;
  *) fail 'usa: sh setup.sh [app|web] [carpeta]' ;;
esac
if [ -n "$kind" ] && [ -e "$folder" ]; then fail "$folder ya existe. Elige otra carpeta."; fi

case $(uname -s) in
  Linux) system=linux ;;
  Darwin) system=darwin ;;
  *) fail 'solo funciona en Linux y macOS.' ;;
esac
case $(uname -m) in
  x86_64 | amd64) arch=x64 ;;
  arm64 | aarch64) arch=arm64 ;;
  *) fail "procesador sin soporte: $(uname -m)" ;;
esac
# Una terminal con Rosetta dice x86_64 en un Mac con chip de Apple.
if [ "$system" = darwin ] && [ "$(sysctl -n hw.optional.arm64 2>/dev/null || true)" = 1 ]; then arch=arm64; fi
if [ "$system" = linux ] && [ -f /etc/alpine-release ]; then fail 'Alpine no es compatible: Chromium necesita glibc.'; fi

temporary=
trap 'if [ -n "$temporary" ]; then rm -rf "$temporary"; fi' EXIT
trap 'exit 1' HUP INT TERM

# download URL SHA256 ARCHIVO
download() {
  if has curl; then
    curl -fL --retry 3 --progress-bar -o "$3" "$1"
  elif has wget; then
    wget -q -O "$3" "$1"
  else
    fail 'hace falta curl o wget para descargar.'
  fi || fail "no se pudo descargar $1"
  if has sha256sum; then sum=$(sha256sum "$3"); else sum=$(shasum -a 256 "$3"); fi
  [ "${sum%% *}" = "$2" ] || fail "la descarga de $1 está dañada."
}

prepare() {
  mkdir -p "$tools/bin"
  [ -n "$temporary" ] || temporary=$(mktemp -d "$tools/descarga.XXXXXX")
}

bun_ready() {
  has bun || return 1
  version=$(bun --version 2>/dev/null) || return 1
  major=${version%%.*}
  rest=${version#*.}
  minor=${rest%%.*}
  [ "$major" -gt 1 ] || { [ "$major" -eq 1 ] && [ "$minor" -ge 5 ]; }
}

install_bun() {
  case $system-$arch in
    linux-x64)
      if grep -q avx2 /proc/cpuinfo; then
        name=linux-x64 sha=ad27ca7de655a39872dbc6827bb41cd1bdc321eeeacb6d84861d28908784f7b6
      else
        name=linux-x64-baseline sha=a0b31e75f53d4793fbdf76a8a3f9a7aba03a00e1857b0829e0f1f566df34973e
      fi ;;
    linux-arm64) name=linux-aarch64 sha=ede5afe3192cab3d7cfcb808735136e214ee831e062695aeabec5c056aed9a28 ;;
    darwin-x64) name=darwin-x64 sha=0e6cc1a5b78e5b49bf6a05ff357fe5e68558db6c69880271d33959039bc7c30d ;;
    darwin-arm64) name=darwin-aarch64 sha=e3d35bfaf0357970b42e86afecd4d7fce02a9be7e3b3434de5de71fec75f2f9e ;;
  esac
  prepare
  say 'Descargando Bun 1.5.0…'
  download "https://registry.npmjs.org/@oven/bun-$name/-/bun-$name-1.5.0.tgz" "$sha" "$temporary/bun.tgz"
  tar -xzf "$temporary/bun.tgz" -C "$temporary"
  chmod +x "$temporary/package/bin/bun"
  mv -f "$temporary/package/bin/bun" "$tools/bin/bun"
}

# Algunas distribuciones traen FFmpeg sin H.264 o anterior a la 5.1, así que se prueba lo que usa la skill.
ffmpeg_ready() {
  has ffmpeg && has ffprobe &&
    ffmpeg -v error -nostdin -f lavfi -i color=s=64x64:d=0.1 -fps_mode passthrough -c:v libx264 -f null - >/dev/null 2>&1
}

install_ffmpeg() {
  case $system-$arch in
    linux-x64) one=bfe8a8fc511530457b528c48d77b5737527b504a3797a9bc4866aeca69c2dffa two=25d9b6ccb05e3d9de9e04e31e2506d8dd7f9f0418981965ac6df12e8d3afd067 ;;
    linux-arm64) one=754a678672298bc68156adff58aa7385a592c2b30b1d0ae8750c45c915c4bac0 two=2ab6aba60ee84412dff9188720703376cb4e7aaf7e0b5e43aa8249f2acae5bf8 ;;
    darwin-x64) one=929b375c1182d956c51f7ac25e0b2b0411fb01f6f407aa15c9758efeb4242106 two=d4da574d6e2e197bd259b47d69cf262df9e312af24ad960444f6d806d3d4c186 ;;
    darwin-arm64) one=8923876afa8db5585022d7860ec7e589af192f441c56793971276d450ed3bbfa two=d986a8ec7b030899fe66a8a288ed809a3543338705a3ce178cfb85869c5d80be ;;
  esac
  prepare
  say 'Descargando FFmpeg…'
  for program in ffmpeg ffprobe; do
    if [ $program = ffmpeg ]; then sha=$one; else sha=$two; fi
    download "https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1/$program-$system-$arch.gz" "$sha" "$temporary/$program.gz"
    gzip -dc "$temporary/$program.gz" >"$temporary/$program"
    chmod +x "$temporary/$program"
    mv -f "$temporary/$program" "$tools/bin/$program"
  done
}

bun_ready || install_bun
bun_ready || fail 'Bun se instaló pero no arranca en este equipo.'
ffmpeg_ready || install_ffmpeg
ffmpeg_ready || fail 'FFmpeg se instaló pero no arranca en este equipo.'
say "Bun     $(bun --version)  $(command -v bun)"
say "FFmpeg  $(ffmpeg -version | sed -n '1s/^ffmpeg version \([^ ]*\).*/\1/p')  $(command -v ffmpeg)"

# Playwright solo sirve de instalador: su versión debe corresponder a la revisión de Chromium que busca browser.ts.
installer=$tools/navegador
get_installer() {
  [ ! -f "$installer/node_modules/playwright-core/cli.js" ] || return 0
  mkdir -p "$installer"
  printf '{"private":true}\n' >"$installer/package.json"
  (cd "$installer" && bun add --silent playwright-core@1.66.1)
}
if ! bun "$here/browser.ts" >/dev/null; then
  get_installer
  bun "$installer/node_modules/playwright-core/cli.js" install chromium --only-shell
fi
check() { bun "$here/check.ts"; }
if ! check; then
  if [ "$system" != linux ] || ! has apt-get; then
    fail 'Chromium no arranca. Si el mensaje anterior nombra una biblioteca (.so), instálala con el gestor de paquetes de tu sistema y repite el setup.'
  fi
  get_installer
  root=
  [ "$(id -u)" = 0 ] || root=sudo
  say 'A Chromium le faltan bibliotecas del sistema. Se instalan con:'
  say "  $root $(command -v bun) $installer/node_modules/playwright-core/cli.js install-deps chromium-headless-shell"
  answer=
  if [ -t 0 ]; then
    printf '¿Instalarlas ahora? Hace falta ser administrador. [s/N] '
    read -r answer || true
  fi
  case $answer in
    s | S | si | sí | Sí | SI) $root "$(command -v bun)" "$installer/node_modules/playwright-core/cli.js" install-deps chromium-headless-shell ;;
    *) fail 'ejecuta ese comando y repite el setup.' ;;
  esac
  check || fail 'Chromium sigue sin arrancar.'
fi

if [ -z "$kind" ]; then
  say 'Todo listo. Crea un video con: sh setup.sh app|web carpeta'
  exit 0
fi

mkdir -p "$folder/media"
cp "$here"/../assets/device/* "$folder/"
cd "$folder"
printf '{"private":true}\n' >package.json
bun add --silent three@0.187.0 @fontsource/instrument-serif@5 @fontsource/inter@5
if [ "$kind" = web ]; then
  mv scene-web.ts scene.ts
else
  rm scene-web.ts dashboard.ts
  # Imágenes de muestra para que el ejemplo funcione antes de poner las propias.
  sample() { ffmpeg -v error -nostdin -f lavfi -i "gradients=s=1600x2000:n=3:c0=$2:c1=$3:c2=$4:x0=0:y0=0:x1=1600:y1=2000" -frames:v 1 -update 1 "media/$1.jpg"; }
  sample before 0x8d8a86 0xb9b5ae 0x6f6d6a
  sample after 0x1f3b73 0xff7a59 0xffd27a
fi
cat >motion <<EOF
#!/bin/sh
# ./motion render-device wide video.mp4   Ejecuta un script de la skill en esta carpeta.
cd "\$(dirname "\$0")" && exec sh "$here/run.sh" "\$@"
EOF
chmod +x motion
say "
Video creado en $(pwd)
  ./motion serve                           verlo en el navegador
  ./motion render-device wide prueba- 1 3  guardar dos fotogramas
  DRAFT=1 ./motion render-device wide borrador.mp4   borrador rápido
  ./motion render-device wide video.mp4    render completo (o reel, vertical)
Edita scene.ts para cambiar los planos."
