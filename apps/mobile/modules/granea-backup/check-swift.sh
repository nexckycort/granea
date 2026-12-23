#!/usr/bin/env bash
# Checks the Swift archive code and exchanges backups with the Kotlin code in both directions.
# Needs swiftc, kotlinc, java and python3. Set SWIFTC to "docker" to compile inside the swift:6.0 image.
# This does not compile GraneaBackupModule.swift, which needs the iOS SDK.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
sources=(ios/BackupArchive.swift ios/BackupFiles.swift tests/main.swift)
if [[ ${SWIFTC:-swiftc} == docker ]]; then
  docker run --rm -u "$(id -u):$(id -g)" -v "$PWD:/src:ro" -v "$out:/out" -w /src swift:6.0 \
    swiftc -swift-version 5 -O -static-stdlib -module-cache-path /tmp/cache -o /out/check "${sources[@]}"
else
  "${SWIFTC:-swiftc}" -swift-version 5 -O -o "$out/check" "${sources[@]}"
fi
export TMPDIR=$out
"$out/check"

main=android/src/main/java/cc/evuo/granea/backup
"${KOTLINC:-kotlinc}" -include-runtime -d "$out/check.jar" "$main"/{BackupArchive,BackupFiles}.kt android/src/test/java
kotlin() { java -Xmx64m -cp "$out/check.jar" cc.evuo.granea.backup.BackupCheckKt "$@"; }
mkdir -p "$out/source/granea-photos"
echo '{}' > "$out/source/manifest.json"
head -c 3000000 /dev/urandom > "$out/source/granea-photos/a.jpg"
: > "$out/source/granea-photos/empty"
"$out/check" pack "$out/source" "$out/swift.granea"
kotlin unpack "$out/swift.granea" "$out/from-swift" "$out/source"
kotlin pack "$out/source" "$out/kotlin.granea"
"$out/check" unpack "$out/kotlin.granea" "$out/from-kotlin" "$out/source"
for copy in from-swift from-kotlin; do diff -r "$out/source/granea-photos" "$out/$copy/granea-photos"; done
"$out/check" large "$out/large.granea"
python3 -I - "$out"/{swift,kotlin,large}.granea <<'PY'
import sys, zipfile
for name in sys.argv[1:]:
    with zipfile.ZipFile(name) as archive:
        assert archive.testzip() is None, name
        if 'large' in name:
            assert len(archive.namelist()) == 66006
PY
echo "Swift and Kotlin read each other's backups, and Python reads both"
