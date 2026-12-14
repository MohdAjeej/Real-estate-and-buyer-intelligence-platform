FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts && mkdir backups && chown node:node backups
COPY database.js manage.js report.js server.js services.js worker.js index.html schema.sql ./
COPY public/ ./public/
USER node
ENV HOST=0.0.0.0 PORT=3000
EXPOSE 3000
CMD ["node","server.js"]

