# Construir desde la raíz del repo: docker build -f apps/api/Dockerfile .
FROM node:22.22-alpine AS build
RUN corepack enable
WORKDIR /repo
COPY . .
# Direct tsc avoids pnpm exec reinstalling the filtered workspace before compilation.
RUN CI=true pnpm install --frozen-lockfile --filter @mundoazul/api... \
  && ./node_modules/.bin/tsc -b packages/shared apps/api \
  && pnpm --filter @mundoazul/api deploy --legacy --prod /out \
  && cp -r apps/api/drizzle /out/drizzle

FROM node:22.22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out .
RUN mkdir -p /app/.cache/voz && chown -R node:node /app/.cache
USER node
EXPOSE 3100
# Aplica migraciones pendientes y arranca.
CMD ["sh", "-c", "node dist/db/migrate.js && node dist/main.js"]
