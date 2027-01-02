FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY web web
COPY public public
COPY scripts/coverage.mjs scripts/coverage.mjs
COPY scripts/offline.mjs scripts/offline.mjs
COPY index.html tsconfig.json ./
RUN npm run build
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
ARG WAREHOUSE=0
RUN if [ "$WAREHOUSE" = "1" ]; then pip install --no-cache-dir "psycopg[binary]==3.2.12" redis==6.4.0; fi
RUN pip install --no-cache-dir -r requirements.txt
COPY --from=build /app/dist dist
COPY main.py .
COPY api api
COPY mosaic mosaic
USER 65534:65534
EXPOSE 8000
CMD ["python","-m","uvicorn","main:app","--host","0.0.0.0","--port","8000"]
