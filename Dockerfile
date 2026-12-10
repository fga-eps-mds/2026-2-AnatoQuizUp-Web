FROM node:24-alpine AS build

WORKDIR /app

ARG VITE_API_URL=/api/v1
ARG VITE_USE_MOCKS=false

ENV VITE_API_URL=$VITE_API_URL
ENV VITE_USE_MOCKS=$VITE_USE_MOCKS

COPY package.json package-lock.json ./

RUN npm ci

COPY . .

RUN npm run build

FROM nginx:1.28-alpine AS production
COPY --from=build /app/dist /usr/share/nginx/html
COPY docker/production/nginx.conf /etc/nginx/nginx.conf
COPY docker/production/40-anatoquizup.sh /docker-entrypoint.d/40-anatoquizup.sh
RUN chmod +x /docker-entrypoint.d/40-anatoquizup.sh
USER nginx
EXPOSE 8080

# Preserve the default Railway/preview target. Production builds select --target production.
FROM build AS runner
EXPOSE 8080

CMD ["sh", "-c", "npm run preview -- --host 0.0.0.0 --port ${PORT:-8080}"]
