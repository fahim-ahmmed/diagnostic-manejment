# syntax=docker/dockerfile:1
# মাল্টি-স্টেজ বিল্ড। কনটেক্সট = রিপোজিটরির রুট: docker build -f deploy/Dockerfile .
ARG NODE_VERSION=22

# ---- ১) নির্ভরতা
FROM node:${NODE_VERSION}-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

# ---- ২) বিল্ড (standalone আউটপুট: next.config.mjs এ output: "standalone")
FROM node:${NODE_VERSION}-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# ---- ৩) টুলস (seed/index-sync/ইন্টিগ্রেশন টেস্টের জন্য; প্রোডাকশন রানটাইমে নেই)
FROM node:${NODE_VERSION}-alpine AS tools
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
COPY deploy/scripts ./deploy/scripts
USER node
CMD ["node", "deploy/scripts/sync-indexes.mjs"]

# ---- ৪) রানটাইম (ছোট, non-root)
FROM node:${NODE_VERSION}-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
COPY --from=builder --chown=app:app /app/.next/standalone ./
COPY --from=builder --chown=app:app /app/.next/static ./.next/static
COPY --from=builder --chown=app:app /app/public ./public
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
