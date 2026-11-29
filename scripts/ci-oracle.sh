#!/usr/bin/env bash
# The Oracle tests, separate from scripts/ci.sh because they need Docker. They start
# a new, throwaway Oracle Database Free, run the history scripts and check all three
# logins. No secrets are needed: the passwords are random and used only for this run.
#
# The image is Oracle's own Lite image, which Oracle recommends for CI. It needs no
# login, and Oracle's Free Use Terms allow development and testing:
#   https://container-registry.oracle.com/ords/ocr/ba/database/free
#   https://www.oracle.com/downloads/licenses/oracle-free-license.html
# It's pinned by version and digest. Check both pages again before changing it.
set -euo pipefail

cd "$(dirname "$0")/.."

if [ "${CI:-}" != "true" ]; then
  echo "This starts an Oracle container, so it runs only in CI." >&2
  exit 2
fi

IMAGE="container-registry.oracle.com/database/free:23.26.4.0-lite@sha256:0d714311690f0481b49819ff6f35f756441ca165ad3d757c90a8e351fbf567da"
NAME="history-oracle-ci"
PORT=15210

step() { printf '\n== %s\n' "$1"; }
password() { printf 'Ci_%s9z' "$(openssl rand -hex 10)"; }

CI_ORACLE_ADMIN_PASSWORD="$(password)"
HISTORY_OWNER_PASSWORD="$(password)"
HISTORY_JOBS_PASSWORD="$(password)"
HISTORY_READ_PASSWORD="$(password)"
if [ "${GITHUB_ACTIONS:-}" = "true" ]; then
  for value in "$CI_ORACLE_ADMIN_PASSWORD" "$HISTORY_OWNER_PASSWORD" "$HISTORY_JOBS_PASSWORD" "$HISTORY_READ_PASSWORD"; do
    echo "::add-mask::$value"
  done
fi
export CI_ORACLE_ADMIN_PASSWORD HISTORY_OWNER_PASSWORD HISTORY_JOBS_PASSWORD HISTORY_READ_PASSWORD
export HISTORY_DB_CONNECT_STRING="127.0.0.1:${PORT}/FREEPDB1"

cleanup() { docker rm --force --volumes "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT

step "Download the Oracle image"
SECONDS=0
docker pull --quiet "$IMAGE"
echo "Download took ${SECONDS}s"

step "Start Oracle"
SECONDS=0
# Passing the name alone makes Docker read the password from the environment, so
# it isn't in the command. Only this computer can reach the port.
ORACLE_PWD="$CI_ORACLE_ADMIN_PASSWORD" docker run --detach --name "$NAME" \
  --publish "127.0.0.1:${PORT}:1521" --env ORACLE_PWD "$IMAGE" >/dev/null
ready=""
for _ in $(seq 1 150); do
  # Read the whole log, not grep -q, which can fail under pipefail.
  if [ "$(docker logs "$NAME" 2>&1 | grep -c 'DATABASE IS READY TO USE!' || true)" -gt 0 ]; then
    ready=1
    break
  fi
  if [ "$(docker inspect --format '{{.State.Running}}' "$NAME")" != "true" ]; then
    break
  fi
  sleep 2
done
if [ -z "$ready" ]; then
  # Print only error codes, because the log can include passwords.
  echo "Oracle didn't start within five minutes, or it stopped. Error codes:" >&2
  docker logs "$NAME" 2>&1 | grep -oE 'ORA-[0-9]{5}' | sort | uniq -c >&2 || true
  exit 1
fi
echo "Start took ${SECONDS}s"

step "Run the tests"
SECONDS=0
node_modules/.bin/tsx scripts/ci-oracle.ts
echo "Tests took ${SECONDS}s"
