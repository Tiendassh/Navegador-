# Guía para subir ClaroWeb a un VPS (Ubuntu / Debian)

Este proyecto incluye todo lo necesario para ejecutarse en producción en un VPS propio con Node.js 22+, Nginx + PM2 o mediante Docker Compose.

## Requisitos previos
- VPS con Ubuntu 22.04 / 24.04 o Debian 12 (1 GB de RAM es suficiente).
- Clave de API de Gemini (`GEMINI_API_KEY`).
- Opcional: un dominio apuntando a la IP pública de tu VPS (`Registro A`) para activar HTTPS automático.

---

## Opción 1: Ubuntu VPS con Node.js 22 + PM2 + Nginx (Recomendada)

### 1. Configurar firewall e instalar dependencias del sistema
```bash
sudo apt update && sudo apt upgrade -y
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable

# Instalar Node.js 22 LTS
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs nginx certbot python3-certbot-nginx

# Instalar PM2 globalmente
sudo npm install -g pm2
```

### 2. Subir el proyecto y configurar `.env`
```bash
mkdir -p /var/www/claroweb
cd /var/www/claroweb
# Sube aquí los archivos del proyecto o clona tu repositorio

npm ci
cp .env.example .env
nano .env
```
Dentro de `.env`, coloca tu clave real y deja el modo producción:
```env
GEMINI_API_KEY="TU_CLAVE_DE_GEMINI"
PORT=3000
NODE_ENV=production
```

### 3. Compilar la interfaz y arrancar con PM2
```bash
npm run build
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```
*(Ejecuta el comando que `pm2 startup` te muestre en pantalla para que la app arranque sola si reinicias el VPS).*

### 4. Configurar Nginx y activar HTTPS
```bash
sudo cp deploy/nginx.conf.example /etc/nginx/sites-available/claroweb
sudo nano /etc/nginx/sites-available/claroweb
# Reemplaza "tu-dominio.com" por tu dominio real (o "_" si usarás solo IP)

sudo ln -s /etc/nginx/sites-available/claroweb /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx

# Si usas dominio propio, activa SSL gratuito:
sudo certbot --nginx -d tu-dominio.com
```

---

## Opción 2: Despliegue rápido con Docker Compose + Caddy

Si ya tienes Docker instalado en tu VPS:

1. Edita `Caddyfile` y cambia `tu-dominio.com` por tu dominio (o `:80` para pruebas por IP).
2. Crea tu `.env` con `GEMINI_API_KEY="TU_CLAVE"`.
3. Levanta ambos servicios:
```bash
docker compose up -d --build
```
Caddy obtendrá y renovará el certificado HTTPS automáticamente.
