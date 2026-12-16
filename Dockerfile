FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json .npmrc ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
ARG NEXT_PUBLIC_MAPS_KEY
ARG NEXT_PUBLIC_GA_ID
ARG NEXT_PUBLIC_META_PIXEL
RUN npm run build && chown -R node:node .next
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["npm","start"]
