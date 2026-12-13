# syntax=docker/dockerfile:1
# Image cong vao duy nhat: build frontend (Vite) roi Caddy phuc vu file tinh + chuyen /api sang backend + HTTPS tu dong.
#   docker build -t travelplatform-web --build-arg VITE_API_BASE_URL=/ .

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY . .
# "/" = goi API cung ten mien (Caddy chuyen /api sang backend), khong can CORS
ARG VITE_API_BASE_URL=/
ARG VITE_GOOGLE_CLIENT_ID=
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID
RUN npm run build

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
