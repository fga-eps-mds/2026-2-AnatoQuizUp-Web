# Deploy de produção (VM) — Doc#348

1. Copie cada `env/*.env.example` para `env/*.env` e preencha os valores reais
   (sem segredo de exemplo). `cp -n env/*.env.example` + remover o `.example`
   funciona; mantenha as credenciais repetidas (JWT_SECRET_KEY, INTERNAL_TOKEN,
   MINIO_ROOT_USER/PASSWORD) idênticas entre os arquivos que as compartilham —
   os comentários em cada `.env.example` dizem quais.
2. Defina no shell (ou num `.env` lido pelo `docker compose` na raiz de `deploy/`):
   `USER_IMAGE`, `QUIZ_IMAGE`, `BFF_IMAGE`, `WEB_IMAGE`, `MINIO_IMAGE`, `MC_IMAGE`
   (ex.: `minio/minio:latest`, `minio/mc:latest`) e, se quiser trocar os
   defaults, `PUBLIC_URL`/`PUBLIC_ORIGINS`/`LOCAL_WEB_PORT`.
3. Suba os bancos primeiro: `docker compose -f compose.yaml up -d db-user db-quiz minio`.
4. Rode as migrations: `docker compose -f compose.yaml run --rm user-migrate`
   e `docker compose -f compose.yaml run --rm quiz-migrate`.
5. Crie o admin: `docker compose -f compose.yaml run --rm bootstrap-admin`.
6. Popule o catálogo do quiz: `docker compose -f compose.yaml run --rm catalog`.
7. Crie o bucket de imagens (público para leitura): `docker compose -f compose.yaml run --rm storage-init`.
8. Suba o resto: `docker compose -f compose.yaml up -d`.

Acesso direto ao `web` fica restrito a `127.0.0.1:${LOCAL_WEB_PORT:-8080}` —
um proxy reverso (Nginx/Caddy/Traefik etc. já existente na VM) é quem expõe ao
público. Se esse proxy estiver em outro host/rede (não loopback), configure
`deploy/state/trusted_proxy_cidrs` (ou a env `TRUSTED_PROXY_CIDRS` do serviço
`web`) com os CIDRs dele; `deploy/state/restrict_to_proxies` (ou a env
`RESTRICT_TO_PROXIES`) como `true` bloqueia qualquer acesso que não venha de
um desses CIDRs. Vazio em ambos = nada restringido.
