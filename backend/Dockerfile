# Contexto de construcción: raíz del repositorio (compose.yaml)
FROM node:22-alpine AS base
WORKDIR /app

FROM base AS deps
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci

FROM base AS build
WORKDIR /app/backend
ENV DATABASE_URL=mysql://dummy:dummy@localhost:3306/dummy
COPY --from=deps /app/backend/node_modules ./node_modules
COPY backend/tsconfig.json backend/package.json ./
COPY backend/prisma ./prisma
COPY backend/src ./src
RUN npm run build

FROM base AS frontend-build
WORKDIR /app/frontend
ARG VITE_API_URL=""
ARG VITE_PUBLIC_URL=""
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_PUBLIC_URL=$VITE_PUBLIC_URL
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/tsconfig.json frontend/vite.config.ts frontend/index.html ./
COPY frontend/src ./src
RUN npm run build

FROM base AS migrate
ENV NODE_ENV=production
WORKDIR /app/backend
COPY --from=deps /app/backend/node_modules ./node_modules
COPY backend/package.json ./
COPY backend/prisma ./prisma
CMD ["npx", "prisma", "migrate", "deploy"]

FROM base AS runtime
ENV NODE_ENV=production
ENV FRONTEND_DIST_DIR=/app/frontend/dist
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/backend/dist ./dist
COPY --from=build /app/backend/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/backend/node_modules/@prisma/client ./node_modules/@prisma/client
COPY --from=frontend-build /app/frontend/dist /app/frontend/dist
EXPOSE 3000
USER node
CMD ["node", "dist/index.js"]
