# Stage 1: Build
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
# npm ci clones ark-infographic from GitHub and runs its prepare (tsup) script
RUN npm ci
COPY tsconfig.json ./
COPY src/ ./src/
RUN npm run build

# Stage 2: Runtime
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist/ ./dist/
COPY assets/ ./assets/
COPY src/data/ ./src/data/

EXPOSE 3000
ENV NODE_ENV=production PORT=3000 HOST=0.0.0.0

CMD ["node", "dist/index.js"]
