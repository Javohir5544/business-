# One image for both services:
#   web    → default CMD (Next.js standalone server)
#   worker → start command `npm run worker`
#   both in one container (free hosts) → start command `node scripts/start-all.mjs`
FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app

COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund

COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npx prisma generate \
 && npm run build \
 && mkdir -p public \
 && cp -r public .next/standalone/ \
 && cp -r .next/static .next/standalone/.next/ \
 && chown -R node:node /app

ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
USER node
EXPOSE 3000
CMD ["node", ".next/standalone/server.js"]
