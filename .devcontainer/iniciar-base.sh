#!/usr/bin/env bash
# Prende PostgreSQL cada vez que arranca el Codespace (la máquina no lo hace sola).
SUDO=""; [ "$(id -u)" -ne 0 ] && SUDO="sudo -n"
if command -v pg_lsclusters >/dev/null 2>&1; then
  $SUDO service postgresql start >/dev/null 2>&1 || true
fi
