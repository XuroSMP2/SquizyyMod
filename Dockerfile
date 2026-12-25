# Für Railway: baut nur den Discord-Bot, auch ohne "Root Directory".
FROM node:22-alpine
WORKDIR /app
COPY discord-bot/package.json discord-bot/package-lock.json ./
RUN npm ci --omit=dev
COPY discord-bot/ ./
CMD ["node", "index.js"]
