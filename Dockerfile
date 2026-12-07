FROM node:20-alpine
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev
COPY . .
# auth/ = sesi WA, data/ = orders + groups authorized — MESTI persistent volume
# kat Coolify: Volumes -> /app/auth dan /app/data
RUN mkdir -p auth data
USER node
CMD ["node", "index.js"]
