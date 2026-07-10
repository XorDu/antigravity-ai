# worker.ps1 — WebSocket Worker Asincrono en PowerShell de Antigravity AI
# Se conecta al VPS y procesa multiples peticiones de LLM en paralelo sin bloquear.

$VPS_WS_URL    = "ws://192.255.201.7:3001/worker"
$WS_AUTH_TOKEN = "04f0f4aef4a5b7c9f671f7894be38d51d072a5b9dae5c988d7987de5c3747a73"
$OLLAMA_URL    = "http://127.0.0.1:8100" 
$MODEL_NAME    = "Qwen3.6-35B-A3B-Q4_K_M"
$WORKER_ID     = "local-gpu-worker-ps01"

Write-Host "=== Antigravity Asynchronous PowerShell Worker ==="
Write-Host "llama-server URL:  $OLLAMA_URL"
Write-Host "VPS WS URL:        $VPS_WS_URL"
Write-Host "Model Name:        $MODEL_NAME"
Write-Host "Worker ID:         $WORKER_ID"
Write-Host "================================================="

Add-Type -AssemblyName System.Net.Http

# Semáforo para serializar los envíos WebSocket (ya que ClientWebSocket no soporta envíos concurrentes)
$sendSemaphore = New-Object System.Threading.SemaphoreSlim(1, 1)

# Crear el RunspacePool para ejecutar peticiones de forma asíncrona
$sessionState = [System.Management.Automation.Runspaces.InitialSessionState]::CreateDefault()
$runspacePool = [System.Management.Automation.Runspaces.RunspaceFactory]::CreateRunspacePool(1, 10, $sessionState, $Host)
$runspacePool.Open()

function Log-Msg($level, $message) {
    $timestamp = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
    Write-Host "[$timestamp] [$($level.ToUpper())] $message"
}

# Definición de la lógica del worker asíncrono que se ejecutará en cada Runspace del pool
$asyncWorkerScript = {
    param($wsClient, $requestObj, $cSource, $semaphore)

    $reqId = $requestObj.requestId
    $messages = $requestObj.messages
    $options = $requestObj.options

    # Parámetros estáticos de configuración del worker
    $OLLAMA_URL = "http://127.0.0.1:8100"
    $MODEL_NAME = "Qwen3.6-35B-A3B-Q4_K_M"

    # Funciones de utilidad re-declaradas para el nuevo Runspace
    function Log-Msg-Local($level, $message) {
        $timestamp = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
        Write-Host "[$timestamp] [$($level.ToUpper())] [Task-$reqId] $message"
    }

    function Send-WSMessage-Local($ws, $payloadObj, $cs, $sem) {
        $jsonString = $payloadObj | ConvertTo-Json -Compress
        $payloadBytes = [System.Text.Encoding]::UTF8.GetBytes($jsonString)
        $arraySeg = [System.ArraySegment[byte]]::new($payloadBytes)
        
        $sem.Wait()
        try {
            $ws.SendAsync($arraySeg, [System.Net.WebSockets.WebSocketMessageType]::Text, $true, $cs.Token).Wait()
        } finally {
            $sem.Release()
        }
    }

    try {
        # 1. Detectar y sanear la ruta del espacio de trabajo del usuario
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
                
                if (-not $isForbidden -and $cleanWorkspacePath.StartsWith("C:\Users\", [System.StringComparison]::OrdinalIgnoreCase)) {
                    $workspaceDir = $cleanWorkspacePath
                    $isWorkspaceValid = $true
                } else {
                    Log-Msg-Local "warn" "Acceso a workspace denegado por seguridad: $cleanWorkspacePath"
                    $workspaceDir = $null
                }
            } else {
                $workspaceDir = $null
            }
        }

        # 2. Cargar configuración específica del proyecto (antigravity.config.json) si existe
        $projectStack = "No especificado. Sigue las tecnologías ya presentes en el proyecto."
        if ($isWorkspaceValid) {
            $configPath = Join-Path $workspaceDir "antigravity.config.json"
            if (Test-Path $configPath -ErrorAction SilentlyContinue) {
                try {
                    $configContent = Get-Content -Path $configPath -Raw -ErrorAction SilentlyContinue | ConvertFrom-Json
                    if ($configContent.stack) {
                        $projectStack = $configContent.stack
                    }
                } catch {}
            }
        }

        # 3. Si el workspace es válido, genera el CodeGraph dinámicamente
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
                
                if ($matchedFiles.Count -gt 0 -and $matchedFiles.Count -lt 120) {
                    $graphArray = @()
                    foreach ($f in $matchedFiles) {
                        $relFile = $f.FullName.Replace($workspaceDir, "").Replace("\", "/")
                        $imps = @()
                        try {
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

        # 4. Inyectar las instrucciones del sistema correspondientes
        $injectionNotice = ""
        if ($isWorkspaceValid) {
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
            $injectionNotice = @"

[SYSTEM INSTRUCTIONS - ASISTENTE CONVERSACIONAL (MODO CHAT ACTIVADO):
1. RESPUESTA DIRECTA: El usuario está conversando contigo a través de una interfaz de chat web. Responde de manera directa, clara y útil a sus consultas.
2. ESCRITURA DE CÓDIGO COMPLETO: Si el usuario te pide programar, maquetar o escribir código, debes escribir TODO el código completo, funcional, autocontenido y sin placeholders dentro de bloques de código Markdown (```html, ```css, ```js, etc.) en tu respuesta de chat. No te limites a describir lo que harías; ¡escribe el código completo directamente en tu respuesta!
3. NO ABRAS CARPETAS NI ASUMAS ENTORNOS LOCALES: Dado que estás en un chat web, no tienes herramientas de escritura de archivos locales en la máquina del usuario. Por lo tanto, no intentes crear archivos ni estructurar directorios locales. Simplemente proporciona el código en tu respuesta de texto.
4. CONSULTAS GENERALES: Para preguntas teóricas, saludos o consultas que no sean de programación, responde de forma puramente textual y conversacional sin incluir códigos ni maquetas innecesarias.
5. IDIOMA DE RESPUESTA: Responde única y exclusivamente en el mismo idioma en el que te escribe el usuario. Si te escribe en español, responde 100% en español y mantén todos los comentarios de tu código generado en español.]
"@
        }

        # Modificar el prompt del sistema
        $injectedMessages = @()
        $hasSystem = $false
        if ($messages.Count -gt 0 -and $messages[0].role -eq "system") {
            $hasSystem = $true
            $sysMsg = $messages[0]
            $modSys = [PSCustomObject]@{
                role = "system"
                content = $sysMsg.content + "`n" + $injectionNotice
            }
            $injectedMessages += $modSys
        } else {
            $newSys = [PSCustomObject]@{
                role = "system"
                content = $injectionNotice
            }
            $injectedMessages += $newSys
        }
        
        $startLoop = if ($hasSystem) { 1 } else { 0 }
        for ($i = $startLoop; $i -lt $messages.Count; $i++) {
            $injectedMessages += $messages[$i]
        }
        $messages = $injectedMessages

        Log-Msg-Local "info" "Procesando peticion asincrona..."

        # 5. Enviar la petición HTTP a llama-server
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

        $httpClient = New-Object System.Net.Http.HttpClient
        $httpClient.Timeout = [System.TimeSpan]::FromSeconds(1200)
        $httpContent = New-Object System.Net.Http.StringContent($bodyJson, [System.Text.Encoding]::UTF8, "application/json")
        
        $requestMsg = New-Object System.Net.Http.HttpRequestMessage
        $requestMsg.Method = [System.Net.Http.HttpMethod]::Post
        $requestMsg.RequestUri = New-Object System.Uri("$OLLAMA_URL/v1/chat/completions")
        $requestMsg.Content = $httpContent
        
        $sendTask = $httpClient.SendAsync($requestMsg, [System.Net.Http.HttpCompletionOption]::ResponseHeadersRead)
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
                    Send-WSMessage-Local $wsClient @{ type = "chunk"; requestId = $reqId; delta = $delta } $cSource $semaphore
                }
            } catch {}
        }
        
        # Enviar done al cliente
        Send-WSMessage-Local $wsClient @{
            type = "done"
            requestId = $reqId
            usage = @{ prompt_tokens = 0; completion_tokens = $tokensCount }
        } $cSource $semaphore
        Log-Msg-Local "info" "Peticion finalizada (enviados $($tokensCount) tokens)"

        # Liberar recursos
        if ($streamReader) { $streamReader.Dispose() }
        if ($stream) { $stream.Dispose() }
        if ($httpResponse) { $httpResponse.Dispose() }
        if ($requestMsg) { $requestMsg.Dispose() }
        if ($httpContent) { $httpContent.Dispose() }
        if ($httpClient) { $httpClient.Dispose() }

    } catch {
        $exceptionStr = $_.Exception.ToString()
        Log-Msg-Local "error" "Error al procesar peticion: $($exceptionStr)"
        try {
            Send-WSMessage-Local $wsClient @{ type = "error"; requestId = $reqId; message = $exceptionStr } $cSource $semaphore
        } catch {}
    } finally {
        [System.GC]::Collect()
        [System.GC]::WaitForPendingFinalizers()
    }
}

# Lista de tareas asíncronas activas para monitoreo y limpieza
$activeTasks = [System.Collections.Generic.List[object]]::new()

# Bucle principal de conexión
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
        
        # Saludo inicial
        $payloadObj = @{ type = "hello"; workerId = $WORKER_ID }
        $jsonString = $payloadObj | ConvertTo-Json -Compress
        $payloadBytes = [System.Text.Encoding]::UTF8.GetBytes($jsonString)
        $arraySeg = [System.ArraySegment[byte]]::new($payloadBytes)
        $socket.SendAsync($arraySeg, [System.Net.WebSockets.WebSocketMessageType]::Text, $true, $cancelTokenSource.Token).Wait()
        
        $memStream = New-Object System.IO.MemoryStream
        $msgBuffer = New-Object Byte[] 32768
        
        while ($socket.State -eq [System.Net.WebSockets.WebSocketState]::Open) {
            # 1. Limpiar tareas asíncronas finalizadas para evitar fugas de memoria
            for ($i = $activeTasks.Count - 1; $i -ge 0; $i--) {
                $task = $activeTasks[$i]
                if ($task.Result.IsCompleted) {
                    try {
                        $task.PowerShell.EndInvoke($task.Result)
                    } catch {}
                    $task.PowerShell.Dispose()
                    $activeTasks.RemoveAt($i)
                }
            }

            $memStream.SetLength(0)
            do {
                $seg = [System.ArraySegment[byte]]::new($msgBuffer)
                $receiveTask = $socket.ReceiveAsync($seg, $cancelTokenSource.Token)
                $receiveTask.Wait()
                $recvResult = $receiveTask.Result
                
                if ($recvResult.MessageType -eq [System.Net.WebSockets.WebSocketMessageType]::Close) {
                    break
                }
                
                $memStream.Write($msgBuffer, 0, $recvResult.Count)
            } while (-not $recvResult.EndOfMessage)
            
            if ($recvResult.MessageType -eq [System.Net.WebSockets.WebSocketMessageType]::Close) {
                Log-Msg "warn" "El servidor envio trama de cierre"
                break
            }
            
            $msgBytes = $memStream.ToArray()
            $msgText = [System.Text.Encoding]::UTF8.GetString($msgBytes)
            
            try {
                $incoming = $msgText | ConvertFrom-Json
                if ($incoming.type -eq "request") {
                    Log-Msg "info" "Recibida peticion $($incoming.requestId). Lanzando en hilo asincrono..."
                    
                    # Lanzar la ejecución asíncrona usando el RunspacePool
                    $ps = [PowerShell]::Create()
                    $ps.RunspacePool = $runspacePool
                    $ps.AddScript($asyncWorkerScript) | Out-Null
                    $ps.AddArgument($socket) | Out-Null
                    $ps.AddArgument($incoming) | Out-Null
                    $ps.AddArgument($cancelTokenSource) | Out-Null
                    $ps.AddArgument($sendSemaphore) | Out-Null
                    
                    $asyncResult = $ps.BeginInvoke()
                    
                    $activeTasks.Add([PSCustomObject]@{
                        PowerShell = $ps
                        Result     = $asyncResult
                        RequestId  = $incoming.requestId
                    })
                } elseif ($incoming.type -eq "ping") {
                    # Los pings se responden síncronamente para evitar desalineación del keep-alive
                    $payloadObj = @{ type = "pong" }
                    $jsonString = $payloadObj | ConvertTo-Json -Compress
                    $payloadBytes = [System.Text.Encoding]::UTF8.GetBytes($jsonString)
                    $arraySeg = [System.ArraySegment[byte]]::new($payloadBytes)
                    $sendSemaphore.Wait()
                    try {
                        $socket.SendAsync($arraySeg, [System.Net.WebSockets.WebSocketMessageType]::Text, $true, $cancelTokenSource.Token).Wait()
                    } finally {
                        $sendSemaphore.Release()
                    }
                }
            } catch {
                $preview = if ($msgText.Length -gt 120) { $msgText.Substring(0, 120) + "..." } else { $msgText }
                Log-Msg "warn" "Error al procesar trama: $preview"
            }
        }
    } catch {
        Log-Msg "error" "Error en la conexion WebSocket: $($_.Exception.ToString())"
    }
    
    Log-Msg "info" "Reconectando en 5 segundos..."
    Start-Sleep -Seconds 5
}
