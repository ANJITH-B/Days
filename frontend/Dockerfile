# The frontend builds to static files: a pre-rendered home page plus a SPA
# fallback page for every other path. Any static host works; this serves them
# with nginx. VITE_ variables are fixed at build time, so pass them as build args.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_KEY
ARG VITE_GOOGLE_CLIENT_ID
ARG VITE_API_URL
RUN npm run build

FROM nginx:1.29-alpine
COPY --from=build /app/build/client /usr/share/nginx/html
RUN printf '%s\n' \
  'server {' \
  '  listen 80;' \
  '  root /usr/share/nginx/html;' \
  '  location /assets/ { add_header Cache-Control "public, max-age=31536000, immutable"; }' \
  '  location = / { try_files /index.html =404; }' \
  '  location / { try_files $uri /__spa-fallback.html; }' \
  '}' > /etc/nginx/conf.d/default.conf
