# Documentación de la Arquitectura del VPS

El servidor VPS centraliza el acceso público de los usuarios, valida las licencias, administra las sesiones web y canaliza las peticiones de inferencia hacia la máquina de aceleración local.

---

## 1. Servidor Web y Proxy Reverso (Nginx)
El servidor VPS utiliza Nginx para la gestión y enrutamiento del tráfico:
* **Enrutamiento Web**: Redirecciona las peticiones HTTP/HTTPS públicas hacia el servidor web Next.js en el puerto `8080`.
* **Configuración del API Gateway**: El tráfico de la API en el puerto `4000` y las llamadas WebSocket del túnel en el puerto `3001` son canalizadas directamente con soporte para conexiones de larga duración.
* **Directivas de Optimización**: Nginx cuenta con la directiva `proxy_buffering off` y cabeceras `X-Accel-Buffering: no` para permitir la transmisión en tiempo real (streaming SSE) de las respuestas de la IA sin almacenamiento intermedio.

---

## 2. Base de Datos SQLite (`src/db.js`)
El almacenamiento de sesiones y licencias se gestiona localmente en el VPS mediante **SQLite** (`better-sqlite3`):
* **WAL Mode (Write-Ahead Logging)**: Configurado con `PRAGMA journal_mode = WAL` para permitir lecturas y escrituras simultáneas y concurrentes de múltiples usuarios sin bloquear la base de datos.

### Esquema de Tablas
1. **`api_keys`**: Almacena las licencias creadas.
   * `id`, `key` (valor de la key), `plan` (`pulse`/`void`/`singularity`), `label` (dueño), `tokens_used`, `tokens_month`, `monthly_limit`, `rpm_limit`, `active`, `last_ip` (último acceso IP registrado).
2. **`usage_logs`**: Logs históricos de peticiones.
   * `id`, `key_id`, `endpoint`, `tokens_in`, `tokens_out`, `created_at`.
3. **`web_sessions`**: Registro de logins activos en el frontend.
   * `token`, `api_key_id`, `expires_at`, `last_ip` (IP del cliente).

---

## 3. Administración de Procesos en el Servidor
Los servicios se ejecutan de manera aislada y controlada en el VPS:

### A. Express API Gateway (`systemd`)
El backend API en NodeJS se administra a nivel de sistema operativo como un servicio de systemd (`antigravity-ai.service`):
```text
Ruta de servicio: /etc/systemd/system/antigravity-ai.service
```
Comandos de mantenimiento:
* Iniciar: `systemctl start antigravity-ai`
* Detener: `systemctl stop antigravity-ai`
* Reiniciar: `systemctl restart antigravity-ai`
* Ver logs: `journalctl -u antigravity-ai -n 50 --no-pager`

### B. Next.js Web Frontend (`PM2`)
El frontend Next.js en producción corre mediante el gestor de procesos PM2 bajo el nombre de proceso `antigravity`:
* Iniciar: `pm2 start npm --name "antigravity" -- run start`
* Reiniciar: `pm2 restart antigravity`
* Estado de PM2: `pm2 list`
* Logs en tiempo real: `pm2 logs antigravity`

---

## 4. Registro y Tracking de Direcciones IP
Cada vez que un cliente realiza una consulta en el chat o valida su licencia:
1. El backend detecta la IP real del cliente usando las cabeceras `x-forwarded-for` (inyectada por el proxy reverso) o el socket de conexión directa.
2. La dirección IP detectada se almacena en tiempo real en la columna `last_ip` de la sesión web y de la clave API correspondiente en la base de datos SQLite.
3. El panel administrativo consulta estas direcciones para permitir el monitoreo de uso compartido y auditoría de accesos.
