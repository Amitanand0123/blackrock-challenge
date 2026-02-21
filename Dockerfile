# docker build -t blk-hacking-ind-amit-anand .
# Selected Node.js Alpine image: minimal footprint (~50MB), security-hardened,
# fast startup, ideal for containerized microservices.
FROM node:20-alpine

RUN addgroup -S appgroup && adduser -S appuser -G appgroup

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --production && npm cache clean --force

COPY src/ ./src/
COPY test/ ./test/

RUN chown -R appuser:appgroup /app

USER appuser

EXPOSE 5477

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:5477/blackrock/challenge/v1/health || exit 1

CMD ["node", "src/index.js"]
