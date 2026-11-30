FROM node:24-bookworm-slim
ARG API_ORIGIN=http://127.0.0.1:4310
ENV API_ORIGIN=$API_ORIGIN
WORKDIR /app
RUN apt-get update && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
COPY package.json ./
COPY prisma ./prisma
RUN npm install && npx prisma generate
COPY . .
RUN npm run build && npm run bundle
CMD ["npm","start"]

