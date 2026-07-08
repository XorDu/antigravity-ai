# Configuración del Sistema y Puertos

Este documento resume las variables de entorno, configuraciones y el mapeo de puertos de red necesarios para el funcionamiento de todo el ecosistema de Antigravity AI.

---

## 1. Mapeo de Puertos
La arquitectura del sistema requiere la apertura y comunicación de los siguientes puertos de red:

| Puerto | Dirección | Protocolo | Servicio | Descripción |
|---|---|---|---|---|
| **8080** | VPS Public | TCP | Next.js Web | Servidor web que sirve el frontend y la interfaz de usuario. |
| **4000** | VPS Public | TCP | Express API | Servidor Express que actúa como API Gateway compatible con OpenAI. |
| **3001** | VPS Public | TCP (WS) | WebSocket Tunnel | Puerto de escucha del servidor WebSocket del VPS para el worker de GPU. |
| **8100** | Localhost | TCP | llama-server | Puerto local en la máquina de GPUs donde corre el motor de inferencia local. |

---

## 2. Variables de Entorno del VPS

### A. Backend Express (`/var/www/ai-backend/.env`)
Ubicado en la carpeta del backend del VPS, define las credenciales y puertos del servidor de API:
```ini
# Puerto del Servidor Express
PORT=4000

# Puerto del Servidor WebSocket para el Túnel del Worker
WS_WORKER_PORT=3001

# Token de seguridad compartido para que el Worker de GPUs pueda conectarse
WS_AUTH_TOKEN=04f0f4aef4a5b7c9f671f7894be38d51d072a5b9dae5c988d7987de5c3747a73

# Clave de seguridad del Administrador para realizar consultas al panel (/admin)
ADMIN_KEY=f43e6661b7b61533b3886b972e1be5e8ac5a0574aa2a79d064722e1a786d924f

# Tiempo de expiración de las sesiones web en segundos (por defecto 24 horas)
SESSION_EXPIRES_IN=86400

# Ruta absoluta al archivo de la Base de Datos SQLite
DB_PATH=/var/www/ai-backend/data/antigravity.db
```

### B. Frontend Next.js (`/var/www/antigravity/.env.local`)
Define las variables del lado del cliente que se inyectan durante el proceso de compilación (`build`) del frontend en el VPS:
```ini
# URL pública de la API de Inferencia (puerto 4000 del VPS)
NEXT_PUBLIC_AI_BACKEND_URL=http://192.255.201.7:4000

# URL pública de la conexión de WebSocket para monitorear el estado del worker
NEXT_PUBLIC_AI_BACKEND_WS=ws://192.255.201.7:3001
```

---

## 3. Configuración Local del Worker (`worker.ps1`)
El script del worker local en tu PC con GPUs contiene las variables estáticas en la cabecera del archivo:
* `$VPS_WS_URL = "ws://192.255.201.7:3001/worker"`: Enlace directo al túnel del VPS.
* `$WS_AUTH_TOKEN = "04f0f4..."`: Clave de enlace compartida con el VPS.
* `$OLLAMA_URL = "http://127.0.0.1:8100"`: Dirección de llamada local de `llama-server`.
* `$MODEL_NAME = "Qwen3.6-35B-A3B-Q4_K_M"`: Nombre del modelo para las cabeceras de respuesta.
* `$WORKER_ID = "local-gpu-worker-ps01"`: Nombre único identificador del worker.
