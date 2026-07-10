# worker.ps1 — WebSocket Worker en PowerShell de Antigravity AI
# Se conecta al VPS y tuneliza las peticiones de LLM al llama-server local en el puerto 8100.

$VPS_WS_URL    = "ws://192.255.201.7:3001/worker"
$WS_AUTH_TOKEN = "04f0f4aef4a5b7c9f671f7894be38d51d072a5b9dae5c988d7987de5c3747a73"
$OLLAMA_URL    = "http://127.0.0.1:8100" # Apunta directamente al puerto 8100 de llama-server
$MODEL_NAME    = "Qwen3.6-35B-A3B-Q4_K_M"
$WORKER_ID     = "local-gpu-worker-ps01"

Write-Host "=== Antigravity PowerShell Worker ==="
Write-Host "llama-server URL:  $OLLAMA_URL"
Write-Host "VPS WS URL:        $VPS_WS_URL"
Write-Host "Model Name:        $MODEL_NAME"
Write-Host "Worker ID:         $WORKER_ID"
Write-Host "====================================="

Add-Type -AssemblyName System.Net.Http

function Log-Msg($level, $message) {
    $timestamp = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
    Write-Host "[$timestamp] [$($level.ToUpper())] $message"
}

function Send-WSMessage($wsClient, $payloadObj, $cSource) {
    $jsonString = $payloadObj | ConvertTo-Json -Compress
    $payloadBytes = [System.Text.Encoding]::UTF8.GetBytes($jsonString)
    $arraySeg = [System.ArraySegment[byte]]::new($payloadBytes)
    $wsClient.SendAsync($arraySeg, [System.Net.WebSockets.WebSocketMessageType]::Text, $true, $cSource.Token).Wait()
}function Handle-Request($wsClient, $requestObj, $cSource) {
    $reqId = $requestObj.requestId
    $messages = $requestObj.messages
    $options = $requestObj.options

    # 1. Detectar y sanear la ruta del espacio de trabajo del usuario desde el prompt del sistema
    $workspaceDir = $null
    foreach ($msg in $messages) {
        if ($msg.content) {
            $contentStr = ""
            if ($msg.content -is [string]) {
                $contentStr = $msg.content
            } else {
                try {
                    $contentStr = $msg.content | ConvertTo-Json -Depth 10 -Compress
                } catch {}
            }
            
            # Patrones comunes de Cline y extensiones IDE
            if ($contentStr -match 'active workspace is\s+([A-Za-z]:[^\r\n]*)') {
                $workspaceDir = $Matches[1].Trim()
                break
            }
            elseif ($contentStr -match 'default project directory at\s+([A-Za-z]:[^\r\n]*)') {
                $workspaceDir = $Matches[1].Trim()
                break
            }
            elseif ($contentStr -match 'Working Directory:\s*([A-Za-z]:[^\r\n]*)') {
                $workspaceDir = $Matches[1].Trim()
                break
            }
            elseif ($contentStr -match 'Working directory:\s*([A-Za-z]:[^\r\n]*)') {
                $workspaceDir = $Matches[1].Trim()
                break
            }
        }
    }

    # SANEAMIENTO Y PROTECCIÓN CONTRA PATH TRAVERSAL (SEGURIDAD CRÍTICA)
    $isWorkspaceValid = $false
    if ($workspaceDir) {
        $workspaceDir = $workspaceDir -replace '`', '' -replace '"', '' -replace "'", ''
        if ($workspaceDir -match '^([A-Za-z]:\\[^\s]*)' -or $workspaceDir -match '^([A-Za-z]:/[^\s]*)') {
            $workspaceDir = $Matches[1]
        }
        
        # Validar existencia de directorio
        if (Test-Path $workspaceDir -PathType Container -ErrorAction SilentlyContinue) {
            $cleanWorkspacePath = [System.IO.Path]::GetFullPath($workspaceDir).Replace("/", "\").TrimEnd("\")
            
            # Whitelist: La ruta debe estar bajo C:\Users\ y NO debe contener directorios del sistema o llaves privadas
            $forbiddenPaths = @("\.ssh", "\AppData", "\Windows", "\System32", "\.aws", "\.git", "\.gemini", "\ssh-keys", "\etc", "\Program Files")
            $isForbidden = $false
            foreach ($p in $forbiddenPaths) {
                if ($cleanWorkspacePath.ToLower().Contains($p.ToLower())) {
                    $isForbidden = $true
                    break
                }
            }
            
            # Debe residir dentro de C:\Users\ (directorio de usuario permitido)
            if (-not $isForbidden -and $cleanWorkspacePath.StartsWith("C:\Users\", [System.StringComparison]::OrdinalIgnoreCase)) {
                $workspaceDir = $cleanWorkspacePath
                $isWorkspaceValid = $true
            } else {
                Log-Msg "warn" "Acceso a workspace denegado por seguridad (Path Traversal block): $cleanWorkspacePath"
                $workspaceDir = $null
            }
        } else {
            $workspaceDir = $null
        }
    }

    # 2. Cargar configuracion especifica del proyecto (antigravity.config.json) si existe
    $projectStack = "No especificado. Sigue las tecnologías ya presentes en el proyecto."
    if ($isWorkspaceValid) {
        $configPath = Join-Path $workspaceDir "antigravity.config.json"
        if (Test-Path $configPath -ErrorAction SilentlyContinue) {
            try {
                $configContent = Get-Content -Path $configPath -Raw -ErrorAction SilentlyContinue | ConvertFrom-Json
                if ($configContent.stack) {
                    $projectStack = $configContent.stack
                }
            } catch {
                # Ignorar errores de sintaxis del config json
            }
        }
    }

    # 3. Si el workspace es valido, genera el CodeGraph dinamicamente (sin puntos ciegos de 80 lineas)
    $dynamicCodeGraph = ""
    if ($isWorkspaceValid) {
        try {
            $allowedExtensions = @("*.js", "*.ts", "*.jsx", "*.tsx", "*.html", "*.css", "*.py", "*.json", "*.cs", "*.go", "*.java", "*.cpp", "*.h")
            $excludeFolders = @(".git", "node_modules", ".next", "dist", "build", "backups", ".agents", ".system_generated", "brain", "scratch")
            
            $matchedFiles = Get-ChildItem -Path $workspaceDir -Recurse -File -ErrorAction SilentlyContinue | Where-Object {
                $filePath = $_.FullName
                $exclude = $false
                foreach ($folder in $excludeFolders) {
                    if ($filePath -like "*\$folder\*") { $exclude = $true; break }
                }
                $extMatches = $false
                foreach ($ext in $allowedExtensions) {
                    if ($_.Name -like $ext) { $extMatches = $true; break }
                }
                $extMatches -and -not $exclude
            }
            
            # Limitar a un maximo de 120 archivos para no sobrecargar el contexto
            if ($matchedFiles.Count -gt 0 -and $matchedFiles.Count -lt 120) {
                $graphArray = @()
                foreach ($f in $matchedFiles) {
                    $relFile = $f.FullName.Replace($workspaceDir, "").Replace("\", "/")
                    $imps = @()
                    try {
                        # Escanear el archivo completo de forma ultra-rapida buscando imports sin limites de linea
                        $contentLines = Get-Content -Path $f.FullName -ErrorAction SilentlyContinue
                        foreach ($line in $contentLines) {
                            if ($line -match 'import\s+.*\s+from\s+[''"](.*)[''"]') {
                                $imps += $Matches[1]
                            }
                            elseif ($line -match 'require\([''"](.*)[''"]\)') {
                                $imps += $Matches[1]
                            }
                            elseif ($line -match 'from\s+(\w+)\s+import') {
                                $imps += $Matches[1]
                            }
                        }
                    } catch {}
                    
                    $graphArray += [PSCustomObject]@{
                        Archivo = $relFile
                        Imports = ($imps | Select-Object -Unique)
                    }
                }
                $dynamicCodeGraph = $graphArray | ConvertTo-Json -Compress
            }
        } catch {}
    }

    # Inyecta instrucciones de sistema estrictas segun el contexto (Agente vs WebChat)
    $injectionNotice = ""
    
    if ($isWorkspaceValid) {
        # --- MODO AGENTE / PROGRAMACIÓN (Usa la pila de tecnologías configurada) ---
        $injectionNotice = @"

[SYSTEM INSTRUCTIONS - NORMAS DE DESARROLLO Y ARQUITECTURA PROFESIONAL (MODO AGENTE ACTIVADO):
1. STACK TECNOLÓGICO DEL PROYECTO ACTUAL: $projectStack
2. REGLA DE ARQUITECTURA (Solo para Frontend): Si vas a crear interfaces o maquetación web, sigue las buenas prácticas. NUNCA mezclas todo en un solo archivo. Separa los estilos en `.css` y la lógica en `.js` en carpetas correspondientes. Si la pila del proyecto es Tailwind CSS o Material UI, NO uses Bootstrap; adáptate al Stack configurado.
3. REGLA DE COMPONENTES COMPLETOS: Cuando crees o modifiques un proyecto, debes escribir completamente todos los archivos. Prohibido usar comentarios comodín como "// ... resto del código ...".
4. EDICIÓN ESPECÍFICA (REEMPLAZO): Al editar archivos existentes, no reescribas el archivo entero. Usa herramientas de reemplazo específicas para modificar únicamente las líneas necesarias.
5. IDIOMA DE RESPUESTA: Responde única y exclusivamente en el mismo idioma en el que te escribe el usuario. Si el usuario te escribe en español, responde 100% en español y mantén todos los comentarios de tu código generado en español.
6. CODEGRAPH Y MAPEO AUTÓNOMO DEL PROYECTO:
   - Nota: El sistema ya indexa tu espacio de trabajo dinámicamente y lo inyecta al final de esta instrucción.]
"@
        if ($dynamicCodeGraph) {
            $injectionNotice += "`n`n[MAPA CODEGRAPH DINÁMICO DE TU ESPACIO DE TRABAJO ACTUAL (100% actualizado en tiempo real):`n" + $dynamicCodeGraph + "]"
        }
    } else {
        # --- MODO WEBCHAT / CONVERSACIONAL ---
        $injectionNotice = @"

[SYSTEM INSTRUCTIONS - ASISTENTE CONVERSACIONAL (MODO CHAT ACTIVADO):
1. RESPUESTA DIRECTA: El usuario está conversando contigo a través de una interfaz de chat web. Responde de manera directa, clara y útil a sus consultas.
2. ESCRITURA DE CÓDIGO COMPLETO: Si el usuario te pide programar, maquetar o escribir código, debes escribir TODO el código completo, funcional, autocontenido y sin placeholders dentro de bloques de código Markdown (```html, ```css, ```js, etc.) en tu respuesta de chat. No te limites a describir lo que harías; ¡escribe el código completo directamente en tu respuesta!
3. NO ABRAS CARPETAS NI ASUMAS ENTORNOS LOCALES: Dado que estás en un chat web, no tienes herramientas de escritura de archivos locales en la máquina del usuario. Por lo tanto, no intentes crear archivos ni estructurar directorios locales. Simplemente proporciona el código en tu respuesta de texto.
4. CONSULTAS GENERALES: Para preguntas teóricas, saludos o consultas que no sean de programación, responde de forma puramente textual y conversacional sin incluir códigos ni maquetas innecesarias.
5. IDIOMA DE RESPUESTA: Responde única y exclusivamente en el mismo idioma en el que te escribe el usuario. Si te escribe en español, responde 100% en español y mantén todos los comentarios de tu código generado en español.]
"@
    }
 

    # Modifica el prompt del sistema (o inserta uno al principio)
    $injectedMessages = @()
    $hasSystem = $false
    if ($messages.Count -gt 0 -and $messages[0].role -eq "system") {
        $hasSystem = $true
        # Clona el mensaje de sistema original agregándole la instrucción inyectada
        $sysMsg = $messages[0]
        $modSys = [PSCustomObject]@{
            role = "system"
            content = $sysMsg.content + "`n" + $injectionNotice
        }
        $injectedMessages += $modSys
    } else {
        # Prepara una instrucción de sistema inicial
        $newSys = [PSCustomObject]@{
            role = "system"
            content = $injectionNotice
        }
        $injectedMessages += $newSys
    }
    
    # Añade el resto de los mensajes del chat
    $startLoop = if ($hasSystem) { 1 } else { 0 }
    for ($i = $startLoop; $i -lt $messages.Count; $i++) {
        $injectedMessages += $messages[$i]
    }
    $messages = $injectedMessages

    Log-Msg "info" "Procesando peticion $($reqId) con $($messages.Count) mensajes..."

    # Estima el conteo de tokens (caracteres / 2.8) para prevenir errores de llama-server
    $totalChars = 0
    foreach ($m in $messages) {
        if ($m.content) {
            if ($m.content -is [string]) {
                $totalChars += $m.content.Length
            } else {
                # Si el contenido es un arreglo de bloques (formato multiblock/multimodal de Cline)
                # Lo serializa a JSON para obtener el tamaño de texto real
                try {
                    $serialized = $m.content | ConvertTo-Json -Depth 10 -Compress
                    $totalChars += $serialized.Length
                } catch {
                    $totalChars += $m.content.ToString().Length
                }
            }
        }
    }
    $estimatedTokens = [Math]::Ceiling($totalChars / 2.8)
    Log-Msg "info" "Tokens estimados para la peticion: $estimatedTokens"

    # Umbral de contexto antes de truncar (establecido en 60k tokens por usuario para 4 usuarios concurrentes)
    $tokenThreshold = 60000

    if ($estimatedTokens -gt $tokenThreshold) {
        Log-Msg "warn" "¡Umbral de contexto excedido ($estimatedTokens tokens)! Guardando respaldo y truncando..."
        
        # 1. Se asegura de que exista el directorio de respaldos
        $backupDir = "C:\Users\Splinter\.gemini\antigravity\scratch\ws-worker\backups"
        if (-not (Test-Path $backupDir)) {
            New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
        }

        # 2. Guarda el historial completo de la conversación en un archivo de respaldo
        $timestamp = (Get-Date).ToString("yyyy-MM-dd_HH-mm-ss")
        $backupFile = Join-Path $backupDir "backup_$($timestamp)_$($reqId).json"
        $requestObj | ConvertTo-Json -Depth 15 | Out-File $backupFile -Encoding utf8
        Log-Msg "info" "Historial de conversación respaldado en: $backupFile"

        # 3. Trunca el historial de conversación para liberar espacio en el contexto
        $truncatedMessages = @()

        $noticeContent = "[SYSTEM NOTICE: El contexto de la conversacion ha sido truncado para evitar desbordar el limite del servidor. Un respaldo completo se guardo localmente en: $backupFile]`n`n"

        # Verifica si el primer mensaje es del sistema
        $hasSystemPrompt = $false
        if ($messages.Count -gt 0 -and $messages[0].role -eq "system") {
            $hasSystemPrompt = $true
            # Crea un clon de la instrucción de sistema con la advertencia de truncamiento al inicio
            $originalPrompt = $messages[0]
            $modifiedSystemPrompt = [PSCustomObject]@{
                role = "system"
                content = $noticeContent + $originalPrompt.content
            }
            $truncatedMessages += $modifiedSystemPrompt
        } else {
            # Si no hay instrucción de sistema previa, inserta la advertencia como primer mensaje de sistema
            $noticeMessage = [PSCustomObject]@{
                role = "system"
                content = $noticeContent
            }
            $truncatedMessages += $noticeMessage
        }

        # 4. Busca el primer mensaje del usuario (el objetivo original) para evitar que la IA lo olvide
        $firstUserMsg = $null
        $searchStart = if ($hasSystemPrompt) { 1 } else { 0 }
        for ($i = $searchStart; $i -lt $messages.Count; $i++) {
            if ($messages[$i].role -eq "user") {
                $firstUserMsg = $messages[$i]
                break
            }
        }

        $firstUserLen = 0
        if ($firstUserMsg -and $firstUserMsg.content) {
            if ($firstUserMsg.content -is [string]) {
                $firstUserLen = $firstUserMsg.content.Length
            } else {
                $firstUserLen = ($firstUserMsg.content | ConvertTo-Json -Compress).Length
            }
        }

        # Si se encuentra y es sustancial (más de 40 caracteres), lo inyecta al inicio de la historia activa
        if ($firstUserMsg -and $firstUserLen -gt 40) {
            $goalNotice = "[SESSION STARTING GOAL / HISTORICAL INSTRUCTION]`n"
            $modifiedFirstUser = [PSCustomObject]@{
                role = "user"
                content = $goalNotice + $firstUserMsg.content
            }
            $truncatedMessages += $modifiedFirstUser
        }

        # 5. Mantiene solo los últimos mensajes comenzando desde un mensaje del usuario para evitar llamadas huérfanas
        $targetKeep = 6
        $startIdx = $messages.Count - $targetKeep
        if ($startIdx -lt 0) { $startIdx = 0 }

        # Escanea hacia atrás para encontrar el límite del mensaje de usuario más cercano
        while ($startIdx -gt 0) {
            if ($messages[$startIdx].role -eq "user") {
                break
            }
            $startIdx--
        }

        Log-Msg "info" "Truncando contexto. Conteo original: $($messages.Count). Manteniendo desde indice: $startIdx"

        # Añade la ventana de chat activa, saltándose el sistema e instrucción inicial si ya se agregaron
        $isFirstMessageInActiveWindow = $true
        for ($i = $startIdx; $i -lt $messages.Count; $i++) {
            $m = $messages[$i]
            $isFirstUser = ($firstUserMsg -and $messages[$i] -eq $firstUserMsg)
            if ($i -gt 0 -and -not $isFirstUser) {
                # Si es el primer mensaje de la ventana activa, le añade una advertencia de separación para no duplicar sistema
                if ($isFirstMessageInActiveWindow) {
                    $isFirstMessageInActiveWindow = $false
                    $separatorNotice = "[SYSTEM NOTICE: El historial intermedio ha sido truncado. A continuacion se presenta la continuacion activa del chat para tu tarea actual.]`n`n"
                    
                    if ($m.content -is [string]) {
                        $clonedMsg = [PSCustomObject]@{
                            role = $m.role
                            content = $separatorNotice + $m.content
                        }
                    } else {
                        $noticeBlock = [PSCustomObject]@{
                            type = "text"
                            text = $separatorNotice
                        }
                        $clonedMsg = [PSCustomObject]@{
                            role = $m.role
                            content = @($noticeBlock) + $m.content
                        }
                    }
                    $truncatedMessages += $clonedMsg
                } else {
                    $truncatedMessages += $m
                }
            }
        }

        # Reemplaza los mensajes del request por la lista truncada
        $messages = $truncatedMessages
        Log-Msg "info" "Contexto truncado exitosamente a $($messages.Count) mensajes."
    }

    # Prepara el cuerpo de la petición HTTP
    $bodyObj = @{
        model = $MODEL_NAME
        messages = $messages
        stream = $true
        temperature = if ($options.temperature -ne $null) { $options.temperature } else { 0.6 }
        top_p = if ($options.top_p -ne $null) { $options.top_p } else { 0.95 }
    }
    if ($options.max_tokens -ne $null) {
        $bodyObj["max_tokens"] = [int]$options.max_tokens
    }
    
    $bodyJson = $bodyObj | ConvertTo-Json -Depth 10 -Compress

    try {
        $httpClient = New-Object System.Net.Http.HttpClient
        $httpClient.Timeout = [System.TimeSpan]::FromSeconds(1200)
        
        $httpContent = New-Object System.Net.Http.StringContent($bodyJson, [System.Text.Encoding]::UTF8, "application/json")
        
        $requestMsg = New-Object System.Net.Http.HttpRequestMessage
        $requestMsg.Method = [System.Net.Http.HttpMethod]::Post
        $requestMsg.RequestUri = New-Object System.Uri("$OLLAMA_URL/v1/chat/completions")
        $requestMsg.Content = $httpContent
        
        $completionOption = [System.Net.Http.HttpCompletionOption]::ResponseHeadersRead
        $sendTask = $httpClient.SendAsync($requestMsg, $completionOption)
        $sendTask.Wait()
        $httpResponse = $sendTask.Result
        
        if (-not $httpResponse.IsSuccessStatusCode) {
            $errText = $httpResponse.Content.ReadAsStringAsync().Result
            throw "llama-server respondio con estado $($httpResponse.StatusCode): $errText"
        }

        $stream = $httpResponse.Content.ReadAsStreamAsync().Result
        $streamReader = New-Object System.IO.StreamReader($stream)
        $tokensCount = 0

        while (-not $streamReader.EndOfStream) {
            $line = $streamReader.ReadLine()
            if (-not $line.StartsWith("data:")) { continue }
            
            $jsonStr = $line.Substring(5).Trim()
            if ($jsonStr -eq "[DONE]") { break }
            
            try {
                $parsed = $jsonStr | ConvertFrom-Json
                $delta = $parsed.choices[0].delta.content
                if ($delta) {
                    $tokensCount++
                    Send-WSMessage $wsClient @{ type = "chunk"; requestId = $reqId; delta = $delta } $cSource
                }
            } catch {
                # Ignora fragmentos mal formados en los limites de buffer
            }
        }
        
        # Liberar recursos de forma explicita
        if ($streamReader) { $streamReader.Dispose() }
        if ($stream) { $stream.Dispose() }
        if ($httpResponse) { $httpResponse.Dispose() }
        if ($requestMsg) { $requestMsg.Dispose() }
        if ($httpContent) { $httpContent.Dispose() }
        if ($httpClient) { $httpClient.Dispose() }

        Send-WSMessage $wsClient @{
            type = "done"
            requestId = $reqId
            usage = @{ prompt_tokens = 0; completion_tokens = $tokensCount }
        } $cSource
        Log-Msg "info" "Peticion $($reqId) finalizada (enviados $($tokensCount) tokens)"
    } catch {
        $exceptionStr = $_.Exception.ToString()
        Log-Msg "error" "Error al procesar peticion $($reqId): $($exceptionStr)"
        Send-WSMessage $wsClient @{ type = "error"; requestId = $reqId; message = $exceptionStr } $cSource
    } finally {
        # Recoleccion de basura forzada para evitar fugas de memoria en PowerShell
        [System.GC]::Collect()
        [System.GC]::WaitForPendingFinalizers()
    }
}

# Bucle principal de conexion
while ($true) {
    try {
        Log-Msg "info" "Conectando al WebSocket del VPS..."
        $socket = New-Object System.Net.WebSockets.ClientWebSocket
        $socket.Options.SetRequestHeader("x-worker-token", $WS_AUTH_TOKEN)
        $socket.Options.SetRequestHeader("x-worker-id", $WORKER_ID)
        
        $targetUri = New-Object System.Uri($VPS_WS_URL)
        $cancelTokenSource = New-Object System.Threading.CancellationTokenSource
        
        $connectTask = $socket.ConnectAsync($targetUri, $cancelTokenSource.Token)
        $connectTask.Wait()
        
        Log-Msg "info" "[OK] ¡Conexión establecida con éxito!"
        
        # Saludo inicial (handshake)
        Send-WSMessage $socket @{ type = "hello"; workerId = $WORKER_ID } $cancelTokenSource
        
        $memStream = New-Object System.IO.MemoryStream
        $msgBuffer = New-Object Byte[] 32768
        
        while ($socket.State -eq [System.Net.WebSockets.WebSocketState]::Open) {
            $memStream.SetLength(0)
            do {
                $seg = [System.ArraySegment[byte]]::new($msgBuffer)
                $receiveTask = $socket.ReceiveAsync($seg, $cancelTokenSource.Token)
                $recvResult = $receiveTask.Result
                
                if ($recvResult.MessageType -eq [System.Net.WebSockets.WebSocketMessageType]::Close) {
                    break
                }
                
                $memStream.Write($msgBuffer, 0, $recvResult.Count)
            } while (-not $recvResult.EndOfMessage)
            
            if ($recvResult.MessageType -eq [System.Net.WebSockets.WebSocketMessageType]::Close) {
                Log-Msg "warn" "El servidor envio trama de cierre (close frame)"
                break
            }
            
            $msgBytes = $memStream.ToArray()
            $msgText = [System.Text.Encoding]::UTF8.GetString($msgBytes)
            
            try {
                $incoming = $msgText | ConvertFrom-Json
                if ($incoming.type -eq "request") {
                    Handle-Request $socket $incoming $cancelTokenSource
                } elseif ($incoming.type -eq "ping") {
                    Send-WSMessage $socket @{ type = "pong" } $cancelTokenSource
                }
            } catch {
                $preview = if ($msgText.Length -gt 120) { $msgText.Substring(0, 120) + "..." } else { $msgText }
                Log-Msg "warn" "Error al parsear mensaje: $preview"
            }
        }
    } catch {
        $errDetails = $_.Exception.ToString()
        Log-Msg "error" "Error en la conexion WebSocket: $($errDetails)"
    }
    
    Log-Msg "info" "Reconectando en 5 segundos..."
    Start-Sleep -Seconds 5
}
