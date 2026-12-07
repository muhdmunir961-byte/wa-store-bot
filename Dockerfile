FROM node:20-alpine
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev
COPY . .
# auth/ = sesi WA, data/ = orders + groups authorized — MESTI persistent volume
# kat Coolify: Volumes -> /app/auth dan /app/data
RUN mkdir -p auth data
USER node
# Bot WA (index.js) + bridge-server (port 3001, Coolify bridge saja, Muse yang jawab)
# Dua-dua jalan dalam satu container supaya queue kongsi data/ yang sama.
CMD ["sh", "-c", "node bridge-server.js & node index.js"]
