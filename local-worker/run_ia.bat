@echo off

.\llama-server.exe ^
  --model .\models\lmstudio-community\Qwen3.6-35B-A3B-GGUF\Qwen3.6-35B-A3B-Q4_K_M.gguf ^
  --alias Qwen3.6-35B-A3B-Q4_K_M ^
  --split-mode layer ^
  -ngl all ^
  -t 16 ^
  -tb 32 ^
  --prio 2 ^
  --no-mmap ^
  --mlock ^
  --flash-attn on ^
  --cache-idle-slots ^
  --tensor-split 1,1 ^
  -b 1024 ^
  --host 0.0.0.0 ^
  --port 8100 ^
  --parallel 1 ^
  -c 256000 ^
  --temp 0.60 ^
  --top-k 20 ^
  --top-p 0.95 ^
  --min-p 0.05 ^
  --presence-penalty 0.0 ^
  --repeat-penalty 1.0 ^
  --cache-type-k turbo3_tcq ^
  --cache-type-v turbo3_tcq

pause

REM =====================================================================
REM         GUÍA DE REFERENCIA RÁPIDA (¿Qué hace cada comando?):
REM =====================================================================
REM
REM  [ HARDWARE Y RENDIMIENTO ]
REM  --split-mode none/layer/row  : NONE: GPU PRINCIPAL / LAYER: DRISTRIBUYE EN LAS GPUS / ROW: SIMILAR A LAYERS PERO REQUIERE NVLINK
REM  -ngl          		  : Fuerza la carga máxima de capas posibles en tu VRAM. "ALL / 999"
REM  -t 16 / -tb 16    		  : Asigna 16 hilos físicos de tu Xeon para procesamiento regular y de lotes.
REM  --prio 2         	          : Prioridad Alta en Windows para evitar micro-tirones del sistema.
REM  --flash-attn on/off/auto     : Activación por hardware que acelera drásticamente la atención en contextos largos.
REM  --cache-idle-slots 	  : Sirve para cuando el chat queda en standby se almacena en la ram para cuando se active pasa a la VRAM
REM  --tensor-split 1,1		  : Para dividir la carga entre las GPU
REM  -b 1024  			  : Es para procesar por bloque es decir si esta en 1024 procesara bloques de 1024 de un solo golpe en un C largo
REM
REM  [ RED Y CONTROL ]
REM  --host 0.0.0.0    : Expone el puerto para que puedas usar la IA desde otros equipos en tu red.
REM  --port 8100       : Puerto limpio para la API (así no choca con LM Studio en el 1234).
REM  --parallel 1      : Dedicación exclusiva para 1 chat a máxima velocidad.
REM
REM  [ CONTEXTO Y PERSONALIDAD ]
REM  -c 131072         : Ventana de 128K tokens de memoria para el historial.
REM  --context-shift   : Si el chat se llena, descarta los primeros mensajes fluidamente en vez de dar error.
REM  --temp 0.70       : Balance ideal entre respuestas estructuradas y lenguaje natural.
REM
REM  --top-k 20        : Solo vas a elegir entre las 20 mejores opciones absolutas. Un Top-K bajo (como 20) hace que el modelo sea muy 
REM                      preciso, lógico y directo, evitando que use palabras raras o divague. Usa las 20 palabras mas probables entre muchas
REM
REM  --top-p 0.95      : Funciona con topk Mira la lista de palabras posibles y va sumando sus % de probabilidad de arriba a abajo.
REM                      En cuanto llega al 95%, descarta el 5% restante. Sirve como un escudo de seguridad: elimina las palabras que tengan
REM                      coherencia casi nula en el contexto de la frase para evitar que el modelo responda tonterías.
REM
REM  --min-p 0.0       : Es un filtro más moderno que descarta palabras basándose en qué tan buena es la palabra líder. Al tenerlo en 0.0
REM                      esta apagado. Esto significa que toda la limpieza del vocabulario se la estás dejando exclusivamente al Top-P y al Top-K que configuraste arriba.
REM
REM  --presence-penalty 0.0 : Si subes este valor (por ejemplo a 0.5), el modelo recibe un castigo matemático cada vez que intenta hablar
REM                           de algo que ya mencionó, obligándolo a cambiar de tema o traer conceptos nuevos a la mesa.
REM                           Al dejarlo en 0.0, dejas que el modelo repita temas libremente si la conversación lo requiere de forma natural.
REM
REM  --repeat-penalty 1.0 : Castiga la ia si empieza a repetir la misma palabra exacta o la misma frase una y otra vez.
REM                         El valor 1.0 es neutro (desactivado). Si se vuelve repetitivo en respuestas, subir esto a 1.1 o 1.15 solucionará el problema de inmediato.
REM
REM  -ncmoe 34            : Para seleccionar el numero de expertos por token en modelos MOE
REM  --reasoning on       : Obliga al motor a respetar el bloque de pensamiento nativo (<think>).
REM =====================================================================
REM        PREDICCION DE PALABRAS:
REM =====================================================================
REM --spec-type draft-mtp : Activa la prediccion para divinar palabras o tokens (si esta disponible en el modelo siempre)
REM --spec-draft-n-max 3  : Adivinar un máximo de 3 tokens por adelantado
REM --kv-unified 	  : Unifica los bloques principales con los bloques MTP para evitar fragmentacion y tenga mejor gestion
REM =====================================================================
REM        DICCIONARIO DE COMPRESIONES DE CACHÉ KV DISPONIBLES:
REM =====================================================================
REM "--cache-type-k" y "--cache-type-v" de arriba usando una de estas opciones:
REM
REM  f32 	 PRECISION : 100%
REM  f16 	 PRECISION : 99.99%
REM  q8_0	 PRECISION : 99.5%
REM  q5_0 y q5_1 PRECISION : 97% a 98%
REM  q4_0 y q4_1 PRECISION : 94% a 95%
REM  turbo3_tcq  PRECISION : 97.5% a 98.2%
REM  q2_K        PRECISION : 75% a 80%