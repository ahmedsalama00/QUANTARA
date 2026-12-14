# QUANTARA Optimization Engine — ~60 MB image, no build step, no package install, starts in < 100 ms.
FROM node:22-alpine
WORKDIR /engine
COPY package.json server.js ./
COPY src ./src
ENV NODE_ENV=production PORT=8090 HOST=0.0.0.0
EXPOSE 8090
USER node
HEALTHCHECK --interval=10s --timeout=2s --retries=3 CMD wget -qO- "http://127.0.0.1:${PORT}/health" || exit 1
CMD ["node", "server.js"]
