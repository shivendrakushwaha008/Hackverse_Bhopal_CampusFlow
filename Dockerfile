FROM node:22-slim

WORKDIR /app

# Install backend dependencies (production only)
COPY server/package.json server/package-lock.json ./server/
RUN npm --prefix server ci --omit=dev

# Install frontend dependencies and build static bundle
COPY client/package.json client/package-lock.json ./client/
RUN npm --prefix client ci

COPY client ./client
RUN npm --prefix client run build && rm -rf client/node_modules

# Copy backend source
COPY server ./server

ENV NODE_ENV=production
ENV PORT=5002

EXPOSE 5002

CMD ["node", "server/index.js"]
