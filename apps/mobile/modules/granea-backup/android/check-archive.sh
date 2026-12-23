#!/usr/bin/env bash
# Checks the backup archive and file operations on the JVM. Needs kotlinc and java, not a device.
# The heap limit proves that a 4 GB archive is never held in memory.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
main=src/main/java/cc/evuo/granea/backup
"${KOTLINC:-kotlinc}" -include-runtime -d "$out/check.jar" "$main"/{BackupArchive,BackupFiles}.kt src/test/java
java -Xmx64m -Djava.io.tmpdir="$out" -cp "$out/check.jar" cc.evuo.granea.backup.BackupCheckKt
