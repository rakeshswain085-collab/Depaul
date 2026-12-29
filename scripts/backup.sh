#!/usr/bin/env bash
# Run in a dedicated backup environment with PGSERVICE and a protected passfile.
set -euo pipefail
umask 077
: "${PGSERVICE:?}" "${BACKUP_DIR:?}" "${AGE_RECIPIENT:?}"
export PGSSLMODE=verify-full
dir=$(mktemp -d "$BACKUP_DIR/$(date -u +%Y%m%dT%H%M%SZ)-XXXXXXXX")
cd "$dir"
pg_dump --format=custom --no-owner --schema=public | age -r "$AGE_RECIPIENT" -o public.dump.age
sha256sum public.dump.age > SHA256SUMS
sha256sum -c SHA256SUMS
if [[ -n "${APPROVED_S3_BUCKET:-}" ]]; then
  for file in public.dump.age SHA256SUMS; do
    aws s3api put-object --bucket "$APPROVED_S3_BUCKET" --key "postgres/${dir##*/}/$file" --body "$file" --if-none-match '*' --checksum-algorithm SHA256 --server-side-encryption aws:kms --ssekms-key-id "${KMS_KEY_ID:?}" --object-lock-mode COMPLIANCE --object-lock-retain-until-date "${RETENTION_UNTIL:?}" >/dev/null
  done
fi
psql -X -v ON_ERROR_STOP=1 -c "insert into erp_log(event,target) values ('backup.created','${dir##*/}')"