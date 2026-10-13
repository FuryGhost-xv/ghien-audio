FROM node:24-bookworm-slim AS dependencies
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --workspaces=false --include=dev --include=optional --no-audit --no-fund

FROM dependencies AS build
COPY . .
RUN npm run build

# Reproducible local built-Worker demo, including D1/R2 emulation.
# Hosted Sites production uses the Worker artifact, rather than this container.
FROM node:24-bookworm-slim AS demo
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/.openai ./.openai
COPY --from=build /app/package.json ./package.json
EXPOSE 8787
CMD ["node", "--import", "./scripts/sites-env.mjs", "./node_modules/wrangler/bin/wrangler.js", "dev", "--config", "dist/server/wrangler.json", "--local", "--persist-to", ".wrangler/state", "--ip", "0.0.0.0", "--port", "8787", "--inspector-port", "0"]
