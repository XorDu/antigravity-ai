# Antigravity AI — Hybrid Full-Stack Inference Platform

[![CI](https://github.com/XorDu/antigravity-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/XorDu/antigravity-ai/actions/workflows/ci.yml)

Plataforma full-stack de inferencia de modelos de lenguaje en tiempo real que conecta un cliente web en **Next.js** y un **API Gateway en Express** con un **GPU Worker local** a través de un túnel WebSocket autenticado.

---

## ¿Qué hace este sistema?

Permite servir modelos LLM ejecutados en hardware GPU local (sin pagar costos por token en la nube) detrás de una interfaz web moderna, con gestión de API keys, sesiones web, límites de uso mensual y protección automática contra desbordamiento de contexto.

---

## Arquitectura

```mermaid
flowchart TD
    Client["Cliente Web (Next.js + Three.js) / API Consumers"] -->|HTTP / SSE| Gateway["Express API Gateway (Puerto 4000)"]
    Gateway --> DB["SQLite (API Keys, Sesiones, Cuotas y Logs)"]
    Gateway <-->|WebSocket Autenticado (Puerto 3001)| Worker["Local GPU Worker (PowerShell)"]
    Worker -->|HTTP Local| Llama["llama-server / Motor LLM Local (Puerto 8100)"]
```

---

## Estructura del Monorepo

| Directorio | Descripción |
| :--- | :--- |
| [`backend/`](backend/) | API Gateway en Node.js / Express: autenticación de API keys, sesiones web en SQLite, control de cuotas mensuales/RPM y puente WebSocket hacia el worker. |
| [`web/`](web/) | Aplicación frontend en Next.js (TypeScript + Tailwind CSS + Three.js) con chat en streaming y panel de administración de licencias. |
| [`local-worker/`](local-worker/) | Worker local en PowerShell (`worker.ps1`, `codegraph.ps1`) encargado del túnel WebSocket, estimación de tokens, respaldo y truncamiento inteligente de contexto. |
| [`docs/`](docs/) | Documentación técnica de arquitectura, configuración de entorno, optimización 3D y despliegue en VPS. |

---

## Configuración y Ejecución Local

> Seguridad: Nunca hardcodees IPs públicas ni tokens en el código fuente. Configura las credenciales mediante variables de entorno.

### 1. Backend (API Gateway)
```bash
cd backend
npm install
# Configura PORT, WS_PORT y WS_AUTH_TOKEN en backend/.env
npm start
```

### 2. Frontend (Next.js)
```bash
cd web
npm install
# Configura NEXT_PUBLIC_AI_BACKEND_URL y NEXT_PUBLIC_AI_BACKEND_WS en web/.env.local
npm run dev
```

### 3. Local GPU Worker (Windows / PowerShell)
```powershell
$env:VPS_WS_URL = "ws://YOUR_VPS_HOST:3001/worker"
$env:WS_AUTH_TOKEN = "YOUR_STRONG_SHARED_SECRET"
.\local-worker\worker.ps1
```

Consulta la documentación detallada en [`docs/config.md`](docs/config.md), [`docs/vps.md`](docs/vps.md), [`docs/ai.md`](docs/ai.md) y [`docs/web.md`](docs/web.md).
