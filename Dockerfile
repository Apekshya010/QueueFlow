FROM node:22-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY portal/package.json portal/package-lock.json portal/
RUN npm ci --prefix portal

COPY tsconfig.json tsconfig.build.json prisma.config.ts ./
COPY prisma ./prisma
COPY src ./src
ENV DATABASE_URL=postgresql://postgres:postgres@localhost:5432/queueflow
RUN npx prisma generate
RUN npm run build

COPY portal ./portal
RUN npm run build --prefix portal

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm install --no-save --omit=dev prisma@7.10.1

COPY prisma.config.ts ./
COPY prisma ./prisma
COPY samples ./samples
COPY --from=build /app/dist ./dist
COPY --from=build /app/portal/dist ./portal/dist

RUN chown -R node:node /app
USER node
EXPOSE 3000
CMD ["node", "dist/entrypoint.js", "api"]
