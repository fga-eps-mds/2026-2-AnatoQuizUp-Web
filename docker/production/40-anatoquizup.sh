#!/bin/sh
# Entrypoint do nginx (docker-entrypoint.d): gera as diretivas de real IP e de
# allow/deny antes do nginx subir, a partir de env vars ou, se vazias, de
# arquivos opcionais montados (ro) em /var/run/anatoquizup. Env/arquivo vazios
# = nada a restringir (sem set_real_ip_from, sem allow/deny).
set -eu

STATE_DIR=/var/run/anatoquizup
OUT_DIR=/tmp/anatoquizup
REALIP_CONF="$OUT_DIR/realip.conf"
ACCESS_CONF="$OUT_DIR/access.conf"

mkdir -p "$OUT_DIR"

# $1 = nome da env var, $2 = arquivo em $STATE_DIR, $3 = default
ler_valor() {
  env_val=$(eval "printf '%s' \"\${$1:-}\"")
  if [ -n "$env_val" ]; then
    printf '%s' "$env_val"
    return
  fi
  if [ -r "$STATE_DIR/$2" ]; then
    tr -d '\n\r' < "$STATE_DIR/$2"
    return
  fi
  printf '%s' "$3"
}

cidrs=$(ler_valor TRUSTED_PROXY_CIDRS trusted_proxy_cidrs "")
restrict=$(ler_valor RESTRICT_TO_PROXIES restrict_to_proxies "false")

echo "# gerado por 40-anatoquizup.sh - nao editar manualmente" > "$REALIP_CONF"
echo "# gerado por 40-anatoquizup.sh - nao editar manualmente" > "$ACCESS_CONF"

if [ -z "$cidrs" ]; then
  echo "[anatoquizup] TRUSTED_PROXY_CIDRS vazio - nada a restringir." >&2
else
  old_ifs=$IFS
  IFS=','
  for raw in $cidrs; do
    cidr=$(echo "$raw" | tr -d ' ')
    [ -n "$cidr" ] || continue
    echo "set_real_ip_from $cidr;" >> "$REALIP_CONF"
    if [ "$restrict" = "true" ]; then
      echo "allow $cidr;" >> "$ACCESS_CONF"
    fi
  done
  IFS=$old_ifs

  echo "real_ip_header X-Forwarded-For;" >> "$REALIP_CONF"
  echo "real_ip_recursive on;" >> "$REALIP_CONF"

  if [ "$restrict" = "true" ]; then
    echo "deny all;" >> "$ACCESS_CONF"
    echo "[anatoquizup] RESTRICT_TO_PROXIES=true - acesso direto restrito a: $cidrs" >&2
  fi
fi
