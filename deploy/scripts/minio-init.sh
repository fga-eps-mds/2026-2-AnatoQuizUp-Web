#!/bin/sh
# Roda uma vez (servico storage-init, profile "tools"): cria o bucket de
# imagens das questoes e deixa a leitura publica (STORAGE_AUTO_PROVISION=false
# no Quiz-Service em producao, entao isso tem que ser feito aqui).
set -eu

: "${MINIO_ENDPOINT:?Configure MINIO_ENDPOINT}"
: "${MINIO_ROOT_USER:?Configure MINIO_ROOT_USER}"
: "${MINIO_ROOT_PASSWORD:?Configure MINIO_ROOT_PASSWORD}"
: "${MINIO_BUCKET:?Configure MINIO_BUCKET}"

mc alias set anatoquizup "$MINIO_ENDPOINT" "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD"

mc mb --ignore-existing "anatoquizup/$MINIO_BUCKET"
mc anonymous set download "anatoquizup/$MINIO_BUCKET"

echo "[minio-init] bucket $MINIO_BUCKET pronto, leitura publica habilitada."
