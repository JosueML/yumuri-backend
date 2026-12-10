# syntax=docker/dockerfile:1

# ---- Etapa 1: compilar ----
FROM node:22-alpine AS build
RUN corepack enable
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
RUN pnpm run build

# ---- Etapa 2: dependencias de producción ----
FROM node:22-alpine AS deps
RUN corepack enable
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --prod

# ---- Etapa 3: imagen final ----
FROM node:22-alpine AS runtime
ENV NODE_ENV=production \
    TZ=America/Havana \
    PORT=3000
# tzdata hace falta para que TZ funcione en Alpine.
RUN apk add --no-cache tzdata
WORKDIR /app

COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
# configuration.ts lo busca en dist/config/ (el build no copia los .yaml).
COPY --chown=node:node src/config/config.yaml ./dist/config/config.yaml

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/main"]
