# Documentación del Motor de IA y GPU Worker

Este documento describe la arquitectura de inteligencia artificial local, el hardware de aceleración utilizado y la lógica de gestión de contexto para evitar desbordamientos de memoria.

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
4. **Worker Local (`worker.ps1`)**: Recibe el payload JSON del WebSocket, valida/limita el contexto y realiza una petición POST local a `llama-server.exe`.
5. **llama-server.exe (Puerto 8100)**: Procesa el prompt en las GPUs y devuelve la respuesta en trozos de streaming al worker, el cual los reenvía de vuelta al VPS en tiempo real.

---

## 3. Sistema Guardián de Contexto y Truncamiento Automático

### ¿Por qué ocurrían los fallos de contexto?
Al usar extensiones de agentes (como Cline), el agente lee archivos completos para analizarlos. Si el agente no tiene excluidos los directorios de compilación (como `dist/`), leerá por error archivos JavaScript pesados compilados en producción (ej. bundles de 1 MB o más). Esto inyecta de golpe más de **250,000 tokens** en el historial. Como los agentes envían todo el historial en cada mensaje, la petición excede rápidamente el límite de contexto (`256,000 tokens`), provocando la caída del servidor local.

### Solución en el Worker (`worker.ps1`)
Para evitar esto sin degradar el rendimiento ni obligar al usuario a reiniciar el chat manualmente, se implementó un sistema de protección automatizado:

1. **Estimación Precisa**: El worker evalúa el tamaño de la petición sumando la longitud de los mensajes. Si el contenido del mensaje es un array complejo de bloques de Cline, lo serializa temporalmente a JSON para medir su peso de forma exacta.
2. **Copia de Seguridad Dinámica**: Si el contexto estimado supera los **240,000 tokens**, el worker guarda un archivo de respaldo con el historial de conversación completo en:
   `C:\Users\Splinter\.gemini\antigravity\scratch\ws-worker\backups\backup_YYYY-MM-DD_HH-mm-ss_reqId.json`
3. **Recorte de Historial**: El worker limpia la memoria de contexto reduciendo la lista a los últimos **6 mensajes activos** de la conversación.
4. **Compatibilidad con Plantillas Jinja**: Para evitar que el motor de Qwen falle por tener mensajes del sistema en el medio de la conversación (`System message must be at the beginning`), la advertencia de recorte de contexto se fusiona directamente al final de la instrucción de sistema principal en el índice 0 del array de mensajes.

---

## 4. Parámetros del Servidor (`run_ia.bat`)
El archivo de procesamiento `run ia.bat` ejecuta `llama-server.exe` con las siguientes directivas optimizadas:
* `-c 256000`: Ventana de contexto amplia de 256K tokens.
* `-ngl all`: Forzar la carga de todas las capas del modelo directamente en la VRAM de las GPUs.
* `--flash-attn on`: Aceleración por hardware para operaciones de atención.
* `--cache-type-k/v turbo3_tcq`: Optimización y compresión de la caché KV para maximizar el uso de VRAM libre.
* `--prio 2`: Prioridad de ejecución de Windows alta para evitar retrasos de respuesta.
