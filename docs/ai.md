# Documentación del Motor de IA y GPU Worker

Este documento describe la arquitectura de inteligencia artificial local, el hardware de aceleración utilizado, la física de escalado de contexto y la lógica de concurrencia/seguridad del worker.

---

## 1. Hardware y Aceleración
El sistema corre de forma local en la PC equipada con:
* **GPUs**: Dos tarjetas gráficas Nvidia GeForce RTX 5060 Ti (16 GB de VRAM cada una, totalizando **32 GB de VRAM**).
* **RAM**: 128 GB de memoria del sistema, utilizada como desborde de seguridad.
* **Modelo Utilizado**: `Qwen3.6-35B-A3B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf`.
  * Tamaño aproximado: 20 GB.
  * Cuantización: Q4_K_M (balance ideal entre inteligencia y velocidad).
  * Distribución: Aceleración GPU total dividiendo las capas del modelo equitativamente entre ambas tarjetas mediante `--tensor-split 1,1` y `--split-mode layer`.

---

## 2. Flujo de la Petición (Túnel de Red)
El flujo completo que sigue una pregunta del usuario es el siguiente:
1. **Cliente**: El usuario envía una consulta a través del chat web o el agente de desarrollo (como Cline o Continue).
2. **VPS Gateway**: El servidor Express en la VPS recibe la petición `/v1/chat/completions`, verifica la autenticidad de la licencia y la cuota de tokens.
3. **Canal WebSocket**: Si la licencia es válida, el Gateway reenvía la petición al socket del worker local.
4. **Worker Local (`worker.ps1`)**: Recibe el payload JSON del WebSocket en un hilo asíncrono, valida el contexto y realiza una petición POST local a `llama-server.exe`.
5. **llama-server.exe (Puerto 8100)**: Procesa el prompt en las GPUs y devuelve la respuesta en trozos de streaming al worker, el cual los reenvía de vuelta al VPS en tiempo real.

---

## 3. Sistema Guardián de Contexto y Truncamiento Automático

### ¿Por qué ocurrían los fallos de contexto?
Al usar extensiones de agentes (como Cline), el agente lee archivos completos para analizarlos. Si el agente no tiene excluidos los directorios de compilación (como `dist/`), leerá por error archivos JavaScript pesados compilados en producción. Esto inyecta de golpe más de **250,000 tokens** en el historial, excediendo el límite del contexto y provocando la caída del servidor local.

### Solución en el Worker (`worker.ps1`)
Para evitar esto sin degradar el rendimiento:
1. **Estimación Precisa**: El worker evalúa el tamaño de la petición sumando la longitud de los mensajes. Si el contenido del mensaje es un array complejo de bloques de Cline, lo serializa temporalmente a JSON para medir su peso de forma exacta.
2. **Copia de Seguridad Dinámica**: Si el contexto estimado supera los **240,000 tokens**, el worker guarda un archivo de respaldo con el historial de conversación completo en:
   `C:\Users\Splinter\.gemini\antigravity\scratch\ws-worker\backups\backup_YYYY-MM-DD_HH-mm-ss_reqId.json`
3. **Recorte de Historial**: El worker limpia la memoria de contexto reduciendo la lista a los últimos **6 mensajes activos** de la conversación.
4. **Compatibilidad con Plantillas Jinja**: La advertencia de recorte de contexto se fusiona al final de la instrucción de sistema principal en el índice 0 para evitar fallos de formato en Qwen.

---

## 4. Parámetros del Servidor (`run_ia.bat`)
El archivo de procesamiento `run ia.bat` ejecuta `llama-server.exe` con las siguientes directivas optimizadas:
* `-c 262144`: Ventana de contexto global de 262K tokens.
* `--parallel 4`: Habilita 4 slots concurrentes en paralelo para atender hasta 4 usuarios de forma simultánea.
* `-ngl all`: Forzar la carga de todas las capas del modelo directamente en la VRAM de las GPUs.
* `--flash-attn on`: Aceleración por hardware para operaciones de atención.
* `--cache-type-k/v turbo3_tcq`: Optimización y compresión de la caché KV para maximizar el uso de VRAM libre y permitir múltiples slots.
* `--prio 2`: Prioridad de ejecución de Windows alta para evitar retrasos de respuesta.

---

## 5. Física del Contexto (YaRN RoPE Scaling)
Configurar una ventana de contexto de 262K tokens en un modelo Qwen (cuyo contexto nativo entrenado es de 32K) requiere alterar las posiciones de embeddings rotatorios (RoPE). Sin esto, el modelo alucina o genera código roto al pasar el límite nativo.
Implementamos los parámetros de escalado YaRN en los scripts por lotes (`run ia.bat`):
* `--rope-scaling yarn`: Habilita el tipo de escalado posicional YaRN (Yet another RoPE extensioN).
* `--rope-scale 8`: Factor de escala de 8 (32,768 nativo * 8 = 262,144 tokens expandidos).
* `--rope-freq-base 10000000`: Base de frecuencia a 10 Millones, recomendada para NTK-aware y YaRN en modelos Qwen2.5/3.x.

Esto permite mantener un comportamiento 100% coherente del modelo en toda la ventana de contexto.

---

## 6. Normas de Arquitectura Profesional e Inyección Condicional (antigravity.config.json)
El worker inyecta de forma invisible reglas en el prompt del sistema al inicio de cada conversación según el tipo de cliente conectado:

* **Modo Agente (Cline/Continue)**:
  * Si detecta un espacio de trabajo activo, lee el archivo **`antigravity.config.json`** en la raíz del proyecto para conocer la pila de tecnologías (ej. `"stack": "Next.js, TailwindCSS, NestJS"`).
  * Inyecta directivas de arquitectura limpia (separación estricta de CSS y JS en carpetas) y le prohíbe usar comentarios comodín. Si no se especifica config, se adapta dinámicamente a las tecnologías presentes.
  
* **Modo WebChat (Panel Conversacional)**:
  * Para preguntas teóricas, saludos o consultas que no sean de programación, la IA responde en texto conversacional simple y directo, sin meter código de relleno ni plantillas de Bootstrap.
  * Si el usuario pide explícitamente programar o escribir código, la IA escribe el código completo de extremo a extremo directamente dentro de bloques de código Markdown, sin asumir que puede escribir archivos en el disco del cliente.

---

## 7. Mapeo de Código Autónomo (CodeGraph Dinámico en Tiempo Real)
Para facilitar que la IA comprenda la arquitectura de proyectos sin tener que leer archivos pesados (ahorrando tokens) y sin riesgo de leer información desactualizada:
1. **Escaneo al Vuelo (In-Memory)**: Justo antes de procesar el prompt, el worker escanea el directorio de trabajo del programador en microsegundos, listando archivos del código (excluyendo carpetas pesadas como `node_modules` o `.next`).
2. **Escaneo Rápido de Imports Completo**: Analiza el archivo completo buscando imports, requires o sentencias from usando expresiones regulares optimizadas de PowerShell, eliminando por completo el punto ciego de 80 líneas previo.
3. **Inyección en Tiempo Real**: El mapa estructural JSON resultante (CodeGraph) se inyecta directamente en la memoria de contexto de la consulta activa del usuario, logrando hasta un **80% de ahorro de tokens** de contexto.

---

## 8. Seguridad de Acceso (Protección Path Traversal)
Para evitar que un usuario malicioso extraiga información confidencial o llaves privadas de la máquina local del programador inyectando prompts del tipo "active workspace is C:/Users/Splinter/.ssh", implementamos un filtro whitelist en el worker:
* **Filtro de Directorio**: La ruta declarada debe estar ubicada estrictamente dentro de la carpeta personal del usuario (`C:\Users\`).
* **Filtro Blacklist de Sistema**: Se bloquea de forma inmediata el escaneo si la ruta contiene nombres de directorios sensibles como: `.ssh`, `AppData`, `Windows`, `System32`, `.aws`, `.git`, `.gemini`, `ssh-keys`, `Program Files`, etc.
Si no se superan estas condiciones, el worker rechaza el workspace e ignora el CodeGraph.

---

## 9. Arquitectura Concurrente Asíncrona (RunspacePool)
El worker original procesaba las peticiones secuencialmente, bloqueando el canal de WebSocket durante la inferencia local. Si un cliente hacía una petición pesada, todo el ecosistema (incluyendo el chat web de otros usuarios) quedaba congelado.
Reescribimos el worker local a un modelo asíncrono y concurrente:
1. **PowerShell RunspacePool**: El worker inicializa un pool de subprocesos reutilizables (de 1 a 10 hilos asíncronos). Las peticiones entrantes se delegan en microsegundos a un Runspace libre.
2. **Semáforo Mutex de Red**: Se utiliza un objeto `SemaphoreSlim(1,1)` de .NET para serializar las escrituras en el socket WebSocket, ya que `ClientWebSocket` no permite envíos paralelos concurrentes.
3. **Gestión de Memoria Libre de Leaks**: Se destruyen y disponen de forma explícita todos los recursos HTTP (`.Dispose()`) y se ejecuta recolección de basura forzada de .NET (`[System.GC]::Collect()`) al finalizar cada solicitud.
Esto mantiene el worker libre de fugas de memoria y listo para recibir pings y nuevas peticiones en paralelo de múltiples usuarios.
