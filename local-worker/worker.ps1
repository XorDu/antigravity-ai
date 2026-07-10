# worker.ps1 — WebSocket Advanced Worker Asincrono en PowerShell de Antigravity AI
# Procesa multiples peticiones en paralelo con cache de CodeGraph, FileSystemWatcher resiliente, watchdog de tokens y cola de red BlockingCollection.

$VPS_WS_URL    = "ws://192.255.201.7:3001/worker"
$WS_AUTH_TOKEN = "04f0f4aef4a5b7c9f671f7894be38d51d072a5b9dae5c988d7987de5c3747a73"
$OLLAMA_URL    = "http://127.0.0.1:8100" 
$MODEL_NAME    = "Qwen3.6-35B-A3B-Q4_K_M"
$WORKER_ID     = "local-gpu-worker-ps01"

Write-Host "=== Antigravity Enterprise Asynchronous PowerShell Worker ==="
Write-Host "llama-server URL:  $OLLAMA_URL"
Write-Host "VPS WS URL:        $VPS_WS_URL"
Write-Host "Model Name:        $MODEL_NAME"
Write-Host "Worker ID:         $WORKER_ID"
Write-Host "============================================================"

Add-Type -AssemblyName System.Net.Http

# Cola de red en memoria (BlockingCollection) para evitar cuellos de botella y micro-stuttering (Punto 4)
$global:SendQueue = New-Object 'System.Collections.Concurrent.BlockingCollection[object]'

# Diccionario concurrente thread-safe para almacenar las cachés de los workspaces y evitar CPU Choke (Punto 3)
$global:WorkspaceCaches = New-Object 'System.Collections.Concurrent.ConcurrentDictionary[string, object]'

# Crear el RunspacePool para ejecutar peticiones de forma asíncrona
$sessionState = [System.Management.Automation.Runspaces.InitialSessionState]::CreateDefault()
$runspacePool = [System.Management.Automation.Runspaces.RunspaceFactory]::CreateRunspacePool(1, 10, $sessionState, $Host)
$runspacePool.Open()

function Log-Msg($level, $message) {
    $timestamp = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
    Write-Host "[$timestamp] [$($level.ToUpper())] $message"
}

# ── FUNCIONES DE GESTIÓN DE CACHÉ DE CODEGRAPH CON FILEWATCHER ─────────────────────

function Update-CachedFile-Local($workspacePath, $filePath) {
    $excludeFolders = @("\.git\", "\node_modules\", "\.next\", "\dist\", "\build\", "\backups\", "\.agents\", "\.system_generated\", "\brain\", "\scratch\")
    foreach ($folder in $excludeFolders) {
        if ($filePath.ToLower().Contains($folder.ToLower())) { return }
    }
    
    $allowedExtensions = @(".js", ".ts", ".jsx", ".tsx", ".html", ".css", ".py", ".json", ".cs", ".go", ".java", ".cpp", ".h")
    $ext = [System.IO.Path]::GetExtension($filePath)
    if ($allowedExtensions -notcontains $ext.ToLower()) { return }

    $cache = $global:WorkspaceCaches[$workspacePath]
    if ($cache) {
        $relFile = $filePath.Replace($workspacePath, "").Replace("\", "/")
        $imps = @()
        try {
            $contentLines = Get-Content -Path $filePath -ErrorAction SilentlyContinue
            if ($contentLines) {
                foreach ($line in $contentLines) {
                    if ($line -match 'import\s+.*\s+from\s+[''"](.*)[''"]') { $imps += $Matches[1] }
                    elseif ($line -match 'require\([''"](.*)[''"]\)') { $imps += $Matches[1] }
                    elseif ($line -match 'from\s+(\w+)\s+import') { $imps += $Matches[1] }
                }
            }
        } catch {}
        
        $uniqueImps = $imps | Select-Object -Unique
        $cache.Files[$relFile] = $uniqueImps
    }
}

function Remove-CachedFile-Local($workspacePath, $filePath) {
    $cache = $global:WorkspaceCaches[$workspacePath]
    if ($cache) {
        $relFile = $filePath.Replace($workspacePath, "").Replace("\", "/")
        $removedVal = $null
        $cache.Files.TryRemove($relFile, [ref]$removedVal) | Out-Null
    }
}

function Scan-Workspace-Local($workspacePath) {
    $timestamp_start = Get-Date
    $allowedExtensions = @(".js", ".ts", ".jsx", ".tsx", ".html", ".css", ".py", ".json", ".cs", ".go", ".java", ".cpp", ".h")
    $excludeFolders = @(".git", "node_modules", ".next", "dist", "build", "backups", ".agents", ".system_generated", "brain", "scratch")
    
    $files = Get-ChildItem -Path $workspacePath -Recurse -File -ErrorAction SilentlyContinue
    $count = 0
    foreach ($f in $files) {
        $filePath = $f.FullName
        $ext = $f.Extension
        
        if ($allowedExtensions -contains $ext.ToLower()) {
            $exclude = $false
            foreach ($folder in $excludeFolders) {
                if ($filePath -like "*\$folder\*") { $exclude = $true; break }
            }
            if (-not $exclude) {
                Update-CachedFile-Local $workspacePath $filePath
                $count++
            }
        }
    }
    $elapsed = ((Get-Date) - $timestamp_start).TotalMilliseconds
    Log-Msg "info" "Escaneo de cache finalizado en $elapsed ms. Total indexados: $count archivos ($workspacePath)"
}

# Exportar las funciones para el RunspacePool y handlers del FileSystemWatcher
$global:UpdateCachedFile = Get-Item function:Update-CachedFile-Local
$global:RemoveCachedFile = Get-Item function:Remove-CachedFile-Local
$global:ScanWorkspace = Get-Item function:Scan-Workspace-Local

# Hilo Consumidor de Cola de Envío WebSocket (Producer-Consumer Loop - Punto 4)
# Desempaqueta los parámetros pasados en el HashTable para evitar el bug de ParameterizedThreadStart
$sendThreadLoop = {
    param($stateObj)
    $wsClient = $stateObj.Socket
    $cSource  = $stateObj.CSource
    try {
        while (-not $global:SendQueue.IsCompleted) {
            $msgObj = $global:SendQueue.Take() # Bloqueo seguro lock-free hasta que haya un elemento
            
            $jsonString = $msgObj | ConvertTo-Json -Compress
            $payloadBytes = [System.Text.Encoding]::UTF8.GetBytes($jsonString)
            $arraySeg = [System.ArraySegment[byte]]::new($payloadBytes)
            
            if ($wsClient.State -eq [System.Net.WebSockets.WebSocketState]::Open) {
                $wsClient.SendAsync($arraySeg, [System.Net.WebSockets.WebSocketMessageType]::Text, $true, $cSource.Token).Wait()
            }
        }
    } catch {
        # Si ocurre un descarte durante el cierre o desconexión, salir limpiamente
    }
}

# Lógica principal del worker para procesar peticiones
$asyncWorkerScript = {
    param($requestObj)

    $reqId = $requestObj.requestId
    $messages = $requestObj.messages
    $options = $requestObj.options

    $OLLAMA_URL = "http://127.0.0.1:8100"
    $MODEL_NAME = "Qwen3.6-35B-A3B-Q4_K_M"

    function Log-Msg-Local($level, $message) {
        $timestamp = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
        Write-Host "[$timestamp] [$($level.ToUpper())] [Task-$reqId] $message"
    }

    try {
        # 1. Estimar tokens reales con factor optimizado para código (Punto 3 - VRAM Optimization)
        $estimatedTokens = 0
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
                
                # Divisor optimizado para código de Qwen: 3.2 caracteres por token (Punto 3)
                $isCode = $contentStr.Contains("{") -or $contentStr.Contains("}") -or $contentStr.Contains("import ") -or $contentStr.Contains("const ")
                $divisor = if ($isCode) { 3.2 } else { 4.0 }
                $estimatedTokens += [Math]::Ceiling($contentStr.Length / $divisor)
            }
        }

        # Límite máximo de watchdog subido a 230K (Punto 3 - Aprovechar el 23% de VRAM fantasma)
        if ($estimatedTokens -gt 230000) {
            try {
                $backupDir = "C:\Users\Splinter\.gemini\antigravity\scratch\ws-worker\backups"
                if (-not (Test-Path $backupDir)) { New-Item -ItemType Directory -Path $backupDir | Out-Null }
                $timestamp = (Get-Date).ToString("yyyy-MM-dd_HH-mm-ss")
                $backupPath = Join-Path $backupDir "backup_$($timestamp)_$($reqId).json"
                $messages | ConvertTo-Json -Depth 10 -Compress | Out-File -FilePath $backupPath -Encoding utf8
                Log-Msg-Local "info" "Backup de contexto lleno guardado en: $backupPath"
            } catch {
                Log-Msg-Local "warn" "No se pudo guardar backup de contexto: $_"
            }

            # Enviar mensaje de error de límite al canal de salida
            $errorMsg = "Límite de tokens excedido. El contexto de la conversación ($estimatedTokens tokens) ha superado el límite seguro de inferencia de 230,000 tokens. Por favor, reinicia el chat de Cline o limpia el historial de conversación para empezar de nuevo con el contexto libre."
            Log-Msg-Local "warn" "Rechazada peticion por exceso de contexto: $estimatedTokens tokens."
            
            $global:SendQueue.Add(@{
                type = "error"
                requestId = $reqId
                message = $errorMsg
            })
            return
        }

        # 2. Saneamiento del Workspace (Protección Path Traversal)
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

        # Saneamiento riguroso de Path Traversal
        $isWorkspaceValid = $false
        if ($workspaceDir) {
            $workspaceDir = $workspaceDir -replace '`', '' -replace '"', '' -replace "'", ''
            if ($workspaceDir -match '^([A-Za-z]:\\[^\s]*)' -or $workspaceDir -match '^([A-Za-z]:/[^\s]*)') {
                $workspaceDir = $Matches[1]
            }
            
            if (Test-Path $workspaceDir -PathType Container -ErrorAction SilentlyContinue) {
                $cleanWorkspacePath = [System.IO.Path]::GetFullPath($workspaceDir).Replace("/", "\").TrimEnd("\")
                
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

        # 3. Cargar stack de configuración de proyecto si existe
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

        # 4. Obtener CodeGraph desde la Caché con FileSystemWatcher resiliente (Punto 1 y 3)
        $dynamicCodeGraph = ""
        if ($isWorkspaceValid) {
            $cache = $global:WorkspaceCaches[$workspaceDir]
            if (-not $cache) {
                # Inicializar la caché
                $newCache = @{
                    Files = New-Object 'System.Collections.Concurrent.ConcurrentDictionary[string, object]'
                    Watcher = $null
                }
                $global:WorkspaceCaches.TryAdd($workspaceDir, $newCache) | Out-Null
                $cache = $global:WorkspaceCaches[$workspaceDir]
                
                # Ejecutar escaneo inicial completo
                Log-Msg-Local "info" "Generando cache inicial de CodeGraph..."
                $global:ScanWorkspace.Invoke($workspaceDir)

                # Inicializar FileSystemWatcher con protección contra desbordamiento (Punto 1)
                try {
                    $watcher = New-Object System.IO.FileSystemWatcher
                    $watcher.Path = $workspaceDir
                    $watcher.Filter = "*.*"
                    $watcher.IncludeSubdirectories = $true
                    
                    # 64 KB de búfer de eventos (máximo recomendado para evitar desbordamiento) (Punto 1)
                    $watcher.InternalBufferSize = 65536
                    $watcher.EnableRaisingEvents = $true

                    # Eventos del watcher
                    $onChanged = {
                        param($sender, $e)
                        $global:UpdateCachedFile.Invoke($workspaceDir, $e.FullPath)
                    }
                    $onDeleted = {
                        param($sender, $e)
                        $global:RemoveCachedFile.Invoke($workspaceDir, $e.FullPath)
                    }
                    $onRenamed = {
                        param($sender, $e)
                        $global:RemoveCachedFile.Invoke($workspaceDir, $e.OldFullPath)
                        $global:UpdateCachedFile.Invoke($workspaceDir, $e.FullPath)
                    }
                    
                    # Manejador de error por desbordamiento de búfer (Punto 1)
                    $onError = {
                        param($sender, $e)
                        Log-Msg "error" "¡FileSystemWatcher desbordado en $workspaceDir! Reconstruyendo cache..."
                        $cache.Files.Clear()
                        
                        # Apagar y encender watcher
                        $watcher.EnableRaisingEvents = $false
                        $watcher.EnableRaisingEvents = $true
                        
                        # Lanzar escaneo asincrónico para restablecer la caché
                        $null = [System.Threading.ThreadPool]::QueueUserWorkItem({
                            $global:ScanWorkspace.Invoke($workspaceDir)
                        })
                    }

                    $watcher.add_Changed($onChanged)
                    $watcher.add_Created($onChanged)
                    $watcher.add_Deleted($onDeleted)
                    $watcher.add_Renamed($onRenamed)
                    $watcher.add_Error($onError)

                    $cache.Watcher = $watcher
                    Log-Msg-Local "info" "FileSystemWatcher activo (64KB Buffer, Error Handlers registrados)."
                } catch {
                    Log-Msg-Local "warn" "No se pudo iniciar FileSystemWatcher: $_"
                }
            }

            # Obtener el mapa de imports de inmediato desde RAM en 0.1ms (Mitiga CPU Choke)
            if ($cache.Files.Count -gt 0) {
                $graphArray = @()
                foreach ($key in $cache.Files.Keys) {
                    $graphArray += [PSCustomObject]@{
                        Archivo = $key
                        Imports = $cache.Files[$key]
                    }
                }
                $dynamicCodeGraph = $graphArray | ConvertTo-Json -Compress
            }
        }

        # 5. Inyectar normas de sistema según el contexto del cliente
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

        # Modificar prompt de sistema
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

        # 6. Realizar petición HTTP a llama-server con Slot Affinity (Punto 4)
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

        # Mapear afinidad al slot físico de la GPU
        if ($options.slot_id -ne $null) {
            $bodyObj["slot_id"] = [int]$options.slot_id
            Log-Msg-Local "info" "Afinando petición a slot_id: $($options.slot_id)"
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
                    # Agregar el fragmento instantáneamente a la cola sin bloquear (Punto 4)
                    $global:SendQueue.Add(@{ type = "chunk"; requestId = $reqId; delta = $delta })
                }
            } catch {}
        }
        
        # Agregar evento de finalización a la cola
        $global:SendQueue.Add(@{
            type = "done"
            requestId = $reqId
            usage = @{ prompt_tokens = $estimatedTokens; completion_tokens = $tokensCount }
        })
        Log-Msg-Local "info" "Inferencia completada. Tokens generados: $tokensCount"

        # Liberar recursos HTTP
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
            $global:SendQueue.Add(@{ type = "error"; requestId = $reqId; message = $exceptionStr })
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
        
        # Saludo inicial directo
        $payloadObj = @{ type = "hello"; workerId = $WORKER_ID }
        $jsonString = $payloadObj | ConvertTo-Json -Compress
        $payloadBytes = [System.Text.Encoding]::UTF8.GetBytes($jsonString)
        $arraySeg = [System.ArraySegment[byte]]::new($payloadBytes)
        $socket.SendAsync($arraySeg, [System.Net.WebSockets.WebSocketMessageType]::Text, $true, $cancelTokenSource.Token).Wait()
        
        # Reiniciar la cola de envíos al establecer conexión
        $global:SendQueue = New-Object 'System.Collections.Concurrent.BlockingCollection[object]'
        
        # Lanzar el hilo consumidor dedicado para envíos por el WebSocket (Punto 4)
        $sendThread = [System.Threading.Thread]::new([System.Threading.ParameterizedThreadStart]$sendThreadLoop)
        # Pasar los parámetros necesarios encapsulados en un HashTable
        $sendThread.Start(@{ Socket = $socket; CSource = $cancelTokenSource })
        Log-Msg "info" "Hilo dedicado de envios WebSocket inicializado (BlockingCollection activa)."

        $memStream = New-Object System.IO.MemoryStream
        $msgBuffer = New-Object Byte[] 32768
        
        while ($socket.State -eq [System.Net.WebSockets.WebSocketState]::Open) {
            # Limpiar tareas asíncronas finalizadas para evitar fugas de memoria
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
                    Log-Msg "info" "Recibida peticion $($incoming.requestId). Lanzando en RunspacePool..."
                    
                    # Lanzar ejecución en el pool sin bloquear WebSocket
                    $ps = [PowerShell]::Create()
                    $ps.RunspacePool = $runspacePool
                    $ps.AddScript($asyncWorkerScript) | Out-Null
                    $ps.AddArgument($incoming) | Out-Null
                    
                    $asyncResult = $ps.BeginInvoke()
                    
                    $activeTasks.Add([PSCustomObject]@{
                        PowerShell = $ps
                        Result     = $asyncResult
                        RequestId  = $incoming.requestId
                    })
                } elseif ($incoming.type -eq "ping") {
                    # Pings de red encolados instantáneamente en la BlockingCollection
                    $global:SendQueue.Add(@{ type = "pong" })
                }
            } catch {
                $preview = if ($msgText.Length -gt 120) { $msgText.Substring(0, 120) + "..." } else { $msgText }
                Log-Msg "warn" "Error al procesar trama: $preview"
            }
        }
        
        # Cerrar el hilo de envío dedicadamente
        $global:SendQueue.CompleteAdding()
        if ($sendThread.IsAlive) { $sendThread.Join(2000) }
    } catch {
        Log-Msg "error" "Error en la conexion WebSocket: $($_.Exception.ToString())"
    }
    
    Log-Msg "info" "Reconectando en 5 segundos..."
    Start-Sleep -Seconds 5
}
