#!/usr/bin/env bash
set -euo pipefail
cd "${1:?snapshot directory required}"
sha256sum -c SHA256SUMS
age -d -i "${AGE_IDENTITY:?}" public.dump.age | pg_restore --list >/dev/null
echo "Archive readable. Isolated restore drill still required."