FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src
COPY fonts ./fonts
EXPOSE 8787

CMD ["npm", "start"]
