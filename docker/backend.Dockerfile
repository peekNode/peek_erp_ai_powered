# Dev image for the backend monorepo (npm workspaces: apps/* + packages/*).
# Build context: ./peek_erp_system_backend
FROM node:20-bookworm-slim

WORKDIR /app

# Chromium + fonts for PDF report generation (puppeteer in core-business)
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates chromium fonts-liberation \
  && rm -rf /var/lib/apt/lists/*
ENV PUPPETEER_SKIP_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

# Skip husky's git-hook install inside the container
ENV HUSKY=0

COPY package.json package-lock.json ./
COPY apps ./apps
COPY packages ./packages
COPY scripts ./scripts
COPY jest.config.js jest.setup.js ./

# npm can crash after a network stall yet still exit 0, so check that the install is usable
RUN npm ci && test -x node_modules/.bin/nodemon

# Service is chosen by the compose `command`
CMD ["node", "-e", "console.log('Set a command in docker-compose.yml')"]
