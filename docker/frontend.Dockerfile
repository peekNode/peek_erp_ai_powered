# Dev image for the Next.js frontend.
# Build context: ./peek_erp_system_frontend
FROM node:20-bookworm-slim

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json ./
# npm can crash after a network stall yet still exit 0, so check that the install is usable
RUN npm ci && test -x node_modules/.bin/next

COPY . .

EXPOSE 3000
CMD ["npm", "run", "dev", "--", "--hostname", "0.0.0.0", "--port", "3000"]
