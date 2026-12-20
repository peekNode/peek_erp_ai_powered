# Production build of the Next.js frontend (docker-compose.demo.yml and docker-compose.prod.yml).
# Every page is compiled at build time, so navigation is instant.
# Build context: ./peek_erp_system_frontend
FROM node:20-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# next.config.ts rewrites /api/v1/* to this URL; rewrites are fixed at build time
ARG API_GATEWAY_URL=http://api-gateway:8000
ENV API_GATEWAY_URL=$API_GATEWAY_URL
# Address for live notifications, also fixed at build time. "/" = the address of the app itself
ARG NEXT_PUBLIC_NOTIFICATION_WS_URL=
ENV NEXT_PUBLIC_NOTIFICATION_WS_URL=$NEXT_PUBLIC_NOTIFICATION_WS_URL
# false = no public page, the address opens the login. Fixed at build time
ARG NEXT_PUBLIC_PUBLIC_SITE=true
ENV NEXT_PUBLIC_PUBLIC_SITE=$NEXT_PUBLIC_PUBLIC_SITE
COPY package.json package-lock.json ./
# npm can crash after a network stall yet still exit 0, so check that the install is usable
RUN npm ci && test -x node_modules/.bin/next
COPY . .
RUN npm run build

FROM node:20-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000
# The public page reads the prices from here while it runs
ARG API_GATEWAY_URL=http://api-gateway:8000
ENV API_GATEWAY_URL=$API_GATEWAY_URL
COPY --from=build /app/package.json /app/package-lock.json /app/next.config.ts ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
EXPOSE 3000
CMD ["npm", "run", "start", "--", "--hostname", "0.0.0.0", "--port", "3000"]
