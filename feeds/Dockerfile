FROM node:24-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js rooms.js ./
ENV NODE_ENV=production
USER node
CMD ["node", "server.js"]
