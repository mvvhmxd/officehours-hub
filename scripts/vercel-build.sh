#!/usr/bin/env bash
# Vercel build: client bundle, Prisma client, DB migrations, optional one-time seed.
set -euo pipefail
npm run build -w client
npm exec -w server -- prisma generate
# Migrations need a direct (non-pooled) connection on Neon.
export DATABASE_URL="${DATABASE_URL_UNPOOLED:-$DATABASE_URL}"
npm exec -w server -- prisma migrate deploy
if [ "${SEED_ON_BUILD:-}" = "1" ]; then
  npm exec -w server -- tsx prisma/seed.ts
fi
