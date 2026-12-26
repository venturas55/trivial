# Preparación de despliegue en VPS

Esta guía prepara el despliegue, pero no se ejecuta hasta disponer del VPS,
credenciales y DNS.

## Requisitos

- Ubuntu, Docker Engine y Docker Compose v2.
- DNS `trivial.guardiandelfaro.es` apuntando al VPS.
- Nginx y Certbot instalados en el host.
- `.env` de producción creado a partir de `.env.example`, con secretos reales.

## Configuración

1. Copiar el repositorio a `/opt/apps/trivial`.
2. Crear `/opt/apps/trivial/.env` con:
   - `NODE_ENV=production`.
   - `SESSION_SECRET` aleatorio de al menos 32 caracteres.
   - credenciales MariaDB no predeterminadas.
   - `FRONTEND_URL=https://trivial.guardiandelfaro.es`.
   - `CORS_ORIGIN=https://trivial.guardiandelfaro.es`.
   - Google OAuth habilitado y callback HTTPS.
3. Crear el certificado con Certbot y copiar `infra/nginx/trivial.conf` a
   `/etc/nginx/sites-available/trivial`.
4. Validar Nginx con `nginx -t` y recargarlo.

## Arranque y actualización

```bash
cd /opt/apps/trivial
docker compose -f compose.vps.yaml build
docker compose -f compose.vps.yaml up -d
docker compose -f compose.vps.yaml ps
curl -f https://trivial.guardiandelfaro.es/health
```

Las migraciones se ejecutan como servicio one-shot antes del backend. No usar
`down -v` en producción.

## Backup y rollback

```bash
cd /opt/apps/trivial
DB_NAME=trivial DB_ROOT_PASSWORD='...' \
  BACKUP_DIR=/opt/backups/trivial \
  infra/scripts/backup-mariadb.sh
```

Conservar los backups fuera del volumen Docker y verificar periódicamente su
restauración en una instancia aislada. Para rollback, desplegar el commit
anterior, ejecutar solo migraciones compatibles y comprobar `/health`; nunca
eliminar el volumen automáticamente.
