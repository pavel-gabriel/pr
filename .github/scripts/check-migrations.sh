#!/usr/bin/env bash
# Gardă pentru migrațiile Supabase, rulată în CI înainte de aplicare.
#
# Două reguli:
#  1. SQL distructiv (drop table/column/schema, truncate, delete from) e
#     refuzat dacă fișierul nu conține marcajul explicit „-- allow-destructive".
#  2. O migrație deja livrată nu se mai modifică — se adaugă una nouă.
#     Excepție: fișierele din baseline (<= BASELINE_VERSION), aplicate manual
#     înainte de automatizare.
set -uo pipefail

MIGRATION_DIR="supabase/migrations"
BASELINE_VERSION="0008"
BASE_REF="${1:-}"

fail=0
note() { printf '%s\n' "$1" >&2; }

if [ ! -d "$MIGRATION_DIR" ]; then
  note "Nu există $MIGRATION_DIR — nimic de verificat."
  exit 0
fi

# Fișierele de verificat: cele schimbate față de BASE_REF, sau toate dacă nu
# avem un punct de comparație (rulare manuală, primul push).
if [ -n "$BASE_REF" ] && git rev-parse --verify --quiet "$BASE_REF" >/dev/null; then
  changed=$(git diff --name-only --diff-filter=AM "$BASE_REF" HEAD -- "$MIGRATION_DIR" || true)
  modified=$(git diff --name-only --diff-filter=M "$BASE_REF" HEAD -- "$MIGRATION_DIR" || true)
else
  note "Fără referință de comparație — verific toate migrațiile."
  changed=$(find "$MIGRATION_DIR" -name '*.sql' | sort)
  modified=""
fi

if [ -z "$changed" ] && [ -z "$modified" ]; then
  note "Nicio migrație schimbată."
  exit 0
fi

# 1. Convenția de numire: NNNN_nume.sql
for file in $changed; do
  [ -f "$file" ] || continue
  base=$(basename "$file")
  if ! printf '%s' "$base" | grep -qE '^[0-9]{4}_[a-z0-9_]+\.sql$'; then
    note "EROARE  $file: numele trebuie să fie NNNN_nume.sql (ex: 0009_feature.sql)."
    fail=1
  fi
done

# 2. SQL distructiv fără marcaj
for file in $changed; do
  [ -f "$file" ] || continue
  if grep -qiE '(drop[[:space:]]+(table|column|schema|database)|truncate[[:space:]]|delete[[:space:]]+from)' "$file"; then
    if grep -q 'allow-destructive' "$file"; then
      note "ATENȚIE $file: SQL distructiv, permis explicit prin marcaj."
    else
      note "EROARE  $file: conține SQL distructiv fără marcajul '-- allow-destructive'."
      note "        Migrațiile trebuie să fie aditive; dacă e intenționat, adaugă marcajul."
      fail=1
    fi
  fi
done

# 3. Migrații livrate, modificate retroactiv
for file in $modified; do
  base=$(basename "$file")
  version="${base%%_*}"
  if [ "$version" \> "$BASELINE_VERSION" ]; then
    note "EROARE  $file: migrație deja livrată, modificată retroactiv."
    note "        Baza de date o are aplicată, deci schimbarea nu s-ar executa."
    note "        Adaugă o migrație nouă în loc."
    fail=1
  else
    note "ATENȚIE $file: fișier din baseline (<= $BASELINE_VERSION), modificare permisă."
  fi
done

if [ "$fail" -eq 0 ]; then
  note "Migrațiile au trecut verificarea."
fi
exit "$fail"
