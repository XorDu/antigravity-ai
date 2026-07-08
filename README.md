# Antigravity AI - Full Stack Platform

Plataforma integrada de procesamiento e inferencia de IA en tiempo real (Next.js Frontend, Express API Gateway, SQLite DB, Local GPU WebSocket Worker).

---

## 💻 Arquitectura del Ecosistema

El sistema está diseñado en una topología híbrida para permitir que las operaciones de inferencia pesadas (que requieren hardware dedicado de alto rendimiento) se ejecuten localmente en tus tarjetas gráficas, mientras que la interfaz pública y el control de accesos se sirven globalmente a través de la nube (VPS).

```text
  [ CLIENTES WEB / CLINE ]
             │ (HTTP / SSE / WS)
             ▼
     [ VPS GATEWAY ]
     ├── Web Server (Next.js - Puerto 8080)
     ├── API Gateway (Express - Puerto 4000)
     └── SQLite DB (Sesiones y Licencias)
             │
             │ (Túnel WebSocket Seguro - Puerto 3001)
             ▼
     [ LOCAL WORKER (PowerShell) ]
             │ (Petición HTTP Local)
             ▼
     [ llama-server.exe (Puerto 8100) ]
     └── Dual GPUs Nvidia RTX 5060 Ti (32 GB VRAM)
```

---

## 📂 Estructura del Proyecto

Este repositorio está organizado como un **Monorepo** que agrupa todos los componentes del sistema:

* **[`backend/`](file:///C:/Users/Splinter/.gemini/antigravity/scratch/antigravity-ai/backend)**: Servidor Express API Gateway que maneja la autenticación de usuarios, la base de datos de licencias SQLite y la cola de conexiones WebSocket.
* **[`web/`](file:///C:/Users/Splinter/.gemini/antigravity/scratch/antigravity-ai/web)**: Frontend en React / Next.js con interfaz de usuario futurista animada en Three.js, chat en tiempo real y panel de administración de licencias.
* **[`local-worker/`](file:///C:/Users/Splinter/.gemini/antigravity/scratch/antigravity-ai/local-worker)**: GPU Worker escrito en PowerShell (`worker.ps1`) para correr localmente en la máquina de inferencia, encargándose del túnel WebSocket, la estimación del tamaño de peticiones y el sistema guardián de desbordamiento de contexto (backups + truncamiento).
* **[`docs/`](file:///C:/Users/Splinter/.gemini/antigravity/scratch/antigravity-ai/docs)**: Documentación técnica detallada del proyecto:
  * [`web.md`](file:///C:/Users/Splinter/.gemini/antigravity/scratch/antigravity-ai/docs/web.md): Documentación del Frontend y optimización de renderizado 3D.
  * [`ai.md`](file:///C:/Users/Splinter/.gemini/antigravity/scratch/antigravity-ai/docs/ai.md): Aceleración local de GPUs, estimación de tokens y truncamiento de contexto.
  * [`vps.md`](file:///C:/Users/Splinter/.gemini/antigravity/scratch/antigravity-ai/docs/vps.md): Estructura de base de datos SQLite, servidores del VPS y servicios systemd/pm2.
  * [`config.md`](file:///C:/Users/Splinter/.gemini/antigravity/scratch/antigravity-ai/docs/config.md): Guía de puertos de red y variables de entorno del sistema.
  * [`montaje.md`](file:///C:/Users/Splinter/.gemini/antigravity/scratch/antigravity-ai/docs/montaje.md): Guía detallada paso a paso para montar todo el sistema desde cero.

---

## 🚀 Guía de Inicio Rápido

Para poner en marcha el sistema:
1. **Monta el Servidor VPS**: Sigue las instrucciones detalladas en [`docs/montaje.md`](file:///C:/Users/Splinter/.gemini/antigravity/scratch/antigravity-ai/docs/montaje.md) para instalar y arrancar el backend API y el frontend de producción en Next.js.
2. **Inicia el Motor de IA Local**: Ejecuta [`local-worker/run_ia.bat`](file:///C:/Users/Splinter/.gemini/antigravity/scratch/antigravity-ai/local-worker/run_ia.bat) en la máquina equipada con las tarjetas gráficas para inicializar el servidor de inferencia.
3. **Arranca el Worker**: Ejecuta [`local-worker/2-start-worker.bat`](file:///C:/Users/Splinter/.gemini/antigravity/scratch/antigravity-ai/local-worker/2-start-worker.bat) para abrir el túnel seguro con el VPS.
4. **Accede a la Interfaz**: Entra a la web en el puerto `8080` de tu VPS para chatear o administrar tus licencias activas.
