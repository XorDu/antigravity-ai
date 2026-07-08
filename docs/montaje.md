# Guía de Montaje Paso a Paso

Esta guía explica detalladamente cómo montar todo el sistema Antigravity AI desde cero en un nuevo servidor VPS y en una máquina local con GPUs.

---

## 1. Requisitos Previos

### En el Servidor VPS:
* Un servidor VPS con **Ubuntu 20.04 LTS / 22.04 LTS** con acceso root SSH.
* **NodeJS v20+** instalado y configurado.
* **Nginx** instalado.
* **PM2** instalado globalmente (`npm install -g pm2`).

### En la PC Local con GPUs:
* Sistema operativo **Windows 10/11** con soporte CUDA habilitado.
* Tarjetas gráficas Nvidia (ej. dos RTX 5060 Ti con controladores actualizados).
* **Git** instalado.
* **PowerShell 5.1+**.
* Binario ejecutable de **`llama-server.exe`** (compilado con soporte CUDA).

---

## 2. Paso 1: Configuración en el Servidor VPS

### A. Clonación y Estructura
Crea los directorios del proyecto en el VPS:
```bash
mkdir -p /var/www/antigravity
mkdir -p /var/www/ai-backend
```

* **Frontend Web**: Copia los contenidos de la carpeta `web/` de este repositorio a `/var/www/antigravity`.
* **Backend API**: Copia los contenidos de la carpeta `backend/` de este repositorio a `/var/www/ai-backend`.

### B. Inicialización del Backend API
1. Entra a la carpeta del backend e instala dependencias:
   ```bash
   cd /var/www/ai-backend
   npm install --production
   ```
2. Crea el archivo de variables de entorno `.env` en la raíz de `/var/www/ai-backend` (copia la plantilla de `docs/config.md`).
3. Inicializa la base de datos SQLite:
   ```bash
   npm run db:init
   ```
4. Configura el daemon de Systemd para arrancar el backend automáticamente:
   * Crea el archivo `/etc/systemd/system/antigravity-ai.service`:
     ```ini
     [Unit]
     Description=Antigravity AI Backend Gateway
     After=network.target

     [Service]
     Type=simple
     User=root
     WorkingDirectory=/var/www/ai-backend
     ExecStart=/usr/bin/node src/index.js
     Restart=on-failure
     Environment=NODE_ENV=production

     [Install]
     WantedBy=multi-user.target
     ```
   * Habilita y arranca el servicio:
     ```bash
     systemctl daemon-reload
     systemctl enable readiness antigravity-ai
     systemctl start antigravity-ai
     ```

### C. Inicialización del Frontend Web
1. Entra a la carpeta del frontend e instala dependencias:
   ```bash
   cd /var/www/antigravity
   npm install
   ```
2. Crea el archivo `.env.local` con las variables de producción (detalladas en `docs/config.md`).
3. Realiza la compilación de Next.js:
   ```bash
   npm run build
   ```
4. Registra e inicia el frontend en PM2 para producción:
   ```bash
   pm2 start npm --name "antigravity" -- run start -- -p 8080
   pm2 save
   pm2 startup
   ```

---

## 3. Paso 2: Configuración en la PC Local con GPUs

### A. Estructura y descarga del Modelo
1. Descarga y extrae los binarios de `llama.cpp` con soporte CUDA en una carpeta (por ejemplo en `D:\beellama`).
2. Crea la carpeta de modelos: `D:\beellama\models`.
3. Descarga el modelo `Qwen3.6-35B-A3B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf` de Hugging Face y guárdalo en la carpeta de modelos.

### B. Configuración de Scripts de Ejecución
Copia los scripts de la carpeta `local-worker/` de este monorepo a tu PC:
* Coloca `run_ia.bat` en la carpeta `D:\beellama\`.
* Coloca `worker.ps1` y `2-start-worker.bat` en una carpeta local dedicada (por ejemplo, `C:\Users\Splinter\ws-worker\`).

### C. Ejecución del Sistema
1. **Paso 1**: Haz doble click sobre el archivo `run_ia.bat`. Esto abrirá una consola levantando el servidor local de IA en `http://127.0.0.1:8100` cargándolo completamente en tus dos tarjetas gráficas usando CUDA.
2. **Paso 2**: Haz doble click sobre el archivo `2-start-worker.bat`. Esto iniciará la consola de PowerShell del worker, la cual se conectará al VPS mediante el WebSocket de forma segura y comenzará a retransmitir las peticiones del chat y de Cline.

---

## 4. Paso 3: Validación del Sistema Completo
Una vez que el backend del VPS, el frontend de Next.js, el servidor de IA local y el Worker de PowerShell estén corriendo:
1. Abre tu navegador y accede a `http://192.255.201.7:8080/en/admin`.
2. Introduce tu contraseña maestra de administrador para validar que tienes acceso a las licencias.
3. Genera una licencia de prueba (V1) e inicia sesión con ella en la página de chat `http://192.255.201.7:8080/en/chat`.
4. Envía un mensaje y comprueba que la IA te responde en streaming en tiempo real y que el worker muestra los logs del proceso de inferencia.
