FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# The server is bundled into one file, so the final image needs no node_modules.
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8787
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-server ./dist-server
USER node
EXPOSE 8787
HEALTHCHECK CMD wget -qO- http://localhost:$PORT/health || exit 1
CMD ["sh", "-c", "node --snapshot-blob dist-server/courses.blob check 2>/dev/null && exec node --snapshot-blob dist-server/courses.blob || exec node dist-server/index.mjs"]
