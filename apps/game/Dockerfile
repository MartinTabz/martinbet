# Build context: repository root.
FROM node:24-alpine AS build
WORKDIR /app
RUN npm i -g pnpm@12.14.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/game/package.json apps/game/
RUN pnpm install --frozen-lockfile --filter @martinbet/game...
COPY packages/shared packages/shared
COPY apps/game apps/game
RUN pnpm --filter @martinbet/game build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/apps/game/dist/index.js ./index.js
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:4000/health || exit 1
CMD ["node", "index.js"]
