# Build from the repository root: docker build -f client/Dockerfile .
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci --workspace=client --include-workspace-root=false
COPY client client
RUN npm run build -w client

FROM nginx:1.29-alpine
# Where nginx finds the API. Override it when the API lives somewhere else.
ENV API_URL=http://api:4000 NGINX_ENVSUBST_FILTER=API_URL
COPY client/docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY client/docker/headers.conf /etc/nginx/headers.conf
COPY --from=build /app/client/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=10s --timeout=3s CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
