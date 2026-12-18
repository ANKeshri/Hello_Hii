# One image = backend API + Socket.IO + the built React app (served by Express in production,
# exactly like the existing single-server deployment). All 3 backend instances run this image.

# ---- Stage 1: build the React frontend ----
# Needs devDependencies (vite, tailwind), but none of them end up in the final image.
FROM node:24-alpine AS frontend-build
WORKDIR /app/frontend
# copy only the manifests first so `npm ci` is cached until dependencies change
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ---- Stage 2: backend runtime ----
FROM node:24-alpine AS runtime
ENV NODE_ENV=production
# server.js resolves the frontend as <cwd>/../frontend/dist, so keep the repo layout:
#   /app/backend        <- working directory
#   /app/frontend/dist  <- built frontend
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
# production dependencies only (no nodemon)
RUN npm ci --omit=dev && npm cache clean --force
COPY backend/src ./src
COPY --from=frontend-build /app/frontend/dist /app/frontend/dist

# don't run as root inside the container
USER node
EXPOSE 3000
# plain node, not nodemon: no file watching in production.
# Secrets are NOT in the image: docker-compose passes backend/.env in at runtime.
CMD ["node", "src/server.js"]
