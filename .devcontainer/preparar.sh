#!/usr/bin/env bash
# Se ejecuta una sola vez, al crear el Codespace: instala PostgreSQL, arma backend/.env
# y corre la instalación completa (dependencias, base, migraciones y datos de prueba).
set -euo pipefail
cd "$(dirname "$0")/.."
# -n: sudo nunca pide contraseña (si no puede, falla en vez de quedarse esperando)
SUDO=""; [ "$(id -u)" -ne 0 ] && SUDO="sudo -n"

echo "=== PostgreSQL ==="
if ! command -v pg_lsclusters >/dev/null 2>&1; then
  $SUDO apt-get update -y
  $SUDO env DEBIAN_FRONTEND=noninteractive apt-get install -y postgresql
fi
$SUDO service postgresql start
# Usuario y contraseña "postgres", los mismos de backend/.env.example
for _ in $(seq 1 30); do
  # "sudo -u postgres" pide contraseña en Codespaces; "su" desde root no
  if $SUDO su postgres -c "psql -c \"ALTER USER postgres WITH PASSWORD 'postgres';\"" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

echo "=== backend/.env ==="
if [ ! -f backend/.env ]; then
  cp backend/.env.example backend/.env
  echo "Se creó backend/.env a partir de .env.example"
fi
# En Codespaces, los enlaces de los correos apuntan a la dirección pública del puerto 4200
if [ -n "${CODESPACE_NAME:-}" ] && [ -n "${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-}" ]; then
  url="https://${CODESPACE_NAME}-4200.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}"
  sed -i "s#^FRONTEND_URL=.*#FRONTEND_URL=\"${url}\"#" backend/.env
  sed -i "s#^CORS_ORIGENES=.*#CORS_ORIGENES=\"http://localhost:4200,${url}\"#" backend/.env
  echo "Dirección del sistema: ${url}"
fi

npm run setup

echo
echo "Todo listo. Para levantar el sistema: npm run dev"
