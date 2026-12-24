FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
# No install scripts: the only one (audio playback for Node, inside the voice SDK) is not used in a browser.
RUN npm ci --ignore-scripts
COPY . .
ARG API_ORIGIN=http://api:4100
ARG NEXT_PUBLIC_DEMO=off
ENV CRM_STANDALONE=1 NEXT_TELEMETRY_DISABLED=1 API_ORIGIN=$API_ORIGIN NEXT_PUBLIC_DEMO=$NEXT_PUBLIC_DEMO
RUN npm run build

FROM node:24-bookworm-slim
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
