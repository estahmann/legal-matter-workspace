#!/usr/bin/env bash
# Project-local PostgreSQL cluster for Legal Workspaces development (LW-003).
#
# Operates ONLY on the dedicated data directory below. It never touches other
# clusters, never kills processes by PID or port, and never prints secrets.
#
# Usage: scripts/db/cluster.sh init|start|stop|status
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ROOT_DIR="$(cd "$APP_DIR/.." && pwd)"
CLUSTER_DIR="${LW_PG_CLUSTER_DIR:-$ROOT_DIR/.local/postgres16}"
DATA_DIR="$CLUSTER_DIR/data"
LOG_FILE="$CLUSTER_DIR/postgres.log"
SECRETS_FILE="$CLUSTER_DIR/secrets.env"
PORT="${LW_DB_PORT:-55432}"
ADMIN_USER="lw_admin"
EXPECTED_MAJOR="16"

die() {
  echo "cluster: $*" >&2
  exit 1
}

require_tools() {
  for tool in initdb pg_ctl postgres openssl lsof; do
    command -v "$tool" >/dev/null 2>&1 || die "required tool '$tool' not found on PATH"
  done
  local version
  version="$(postgres --version | sed -E 's/.* ([0-9]+)\..*/\1/')"
  [[ "$version" == "$EXPECTED_MAJOR" ]] || die "expected PostgreSQL $EXPECTED_MAJOR tools, found major $version"
}

# Our cluster is running only if pg_ctl reports a server for OUR data dir.
cluster_running() {
  [[ -d "$DATA_DIR" ]] && pg_ctl -D "$DATA_DIR" status >/dev/null 2>&1
}

port_in_use() {
  lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1
}

cmd_init() {
  require_tools
  [[ -e "$DATA_DIR" ]] && die "data directory already exists at $DATA_DIR; refusing to re-initialize"
  port_in_use && die "port $PORT is already in use by another process; set LW_DB_PORT or free it (nothing was stopped)"

  mkdir -p "$CLUSTER_DIR"
  chmod 700 "$CLUSTER_DIR"

  if [[ ! -f "$SECRETS_FILE" ]]; then
    umask 077
    {
      echo "# Generated local-only credentials for the Legal Workspaces dev cluster."
      echo "# Never commit, print or reuse these outside this machine."
      echo "LW_DB_ADMIN_PASSWORD=$(openssl rand -hex 24)"
      echo "LW_DB_MIGRATOR_PASSWORD=$(openssl rand -hex 24)"
      echo "LW_DB_APP_PASSWORD=$(openssl rand -hex 24)"
      echo "LW_DB_IDENTITY_PASSWORD=$(openssl rand -hex 24)"
    } >"$SECRETS_FILE"
    chmod 600 "$SECRETS_FILE"
  fi

  PWFILE="$(mktemp "$CLUSTER_DIR/.pwfile.XXXXXX")"
  trap 'rm -f "${PWFILE:-}"' EXIT
  grep '^LW_DB_ADMIN_PASSWORD=' "$SECRETS_FILE" | cut -d= -f2- >"$PWFILE"

  initdb -D "$DATA_DIR" -U "$ADMIN_USER" --pwfile="$PWFILE" \
    --auth=scram-sha-256 --encoding=UTF8 --locale=C >/dev/null
  rm -f "$PWFILE"

  cat >>"$DATA_DIR/postgresql.conf" <<CONF

# --- Legal Workspaces project-local settings ---
listen_addresses = '127.0.0.1'
port = $PORT
unix_socket_directories = ''
password_encryption = 'scram-sha-256'
CONF

  cat >"$DATA_DIR/pg_hba.conf" <<HBA
# Legal Workspaces: loopback TCP only, password (SCRAM) authentication.
# TYPE  DATABASE  USER  ADDRESS        METHOD
host    all       all   127.0.0.1/32   scram-sha-256
HBA

  echo "cluster: initialized PostgreSQL $EXPECTED_MAJOR at $DATA_DIR (port $PORT, loopback only)"
  echo "cluster: credentials stored in $SECRETS_FILE (mode 600, not printed)"
}

cmd_start() {
  require_tools
  [[ -d "$DATA_DIR" ]] || die "no cluster at $DATA_DIR; run 'npm run db:cluster -- init' first"
  if cluster_running; then
    echo "cluster: already running"
    return
  fi
  port_in_use && die "port $PORT is in use by another process; refusing to start (nothing was stopped)"
  pg_ctl -D "$DATA_DIR" -l "$LOG_FILE" -w -t 30 start >/dev/null
  echo "cluster: started on 127.0.0.1:$PORT"
}

cmd_stop() {
  [[ -d "$DATA_DIR" ]] || die "no cluster at $DATA_DIR"
  if ! cluster_running; then
    echo "cluster: not running"
    return
  fi
  pg_ctl -D "$DATA_DIR" -m fast -w stop >/dev/null
  echo "cluster: stopped"
}

cmd_status() {
  if cluster_running; then
    echo "cluster: running on 127.0.0.1:$PORT (data: $DATA_DIR)"
  elif [[ -d "$DATA_DIR" ]]; then
    echo "cluster: initialized but stopped (data: $DATA_DIR)"
    return 3
  else
    echo "cluster: not initialized"
    return 3
  fi
}

case "${1:-}" in
  init) cmd_init ;;
  start) cmd_start ;;
  stop) cmd_stop ;;
  status) cmd_status ;;
  *) die "usage: $0 init|start|stop|status" ;;
esac
