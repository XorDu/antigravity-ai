# worker.ps1 — Antigravity AI PowerShell WebSocket Worker
# Connects to the VPS and tunnels LLM requests to the local llama-server running on port 8100.

$VPS_WS_URL    = "ws://192.255.201.7:3001/worker"
$WS_AUTH_TOKEN = "04f0f4aef4a5b7c9f671f7894be38d51d072a5b9dae5c988d7987de5c3747a73"
$OLLAMA_URL    = "http://127.0.0.1:8100" # Pointing directly to llama-server port 8100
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
}

function Handle-Request($wsClient, $requestObj, $cSource) {
    $reqId = $requestObj.requestId
    $messages = $requestObj.messages
    $options = $requestObj.options

    Log-Msg "info" "Processing request $($reqId) with $($messages.Count) messages..."

    # Estimate token count (chars / 3.8) to prevent llama-server BadRequest
    $totalChars = 0
    foreach ($m in $messages) {
        if ($m.content) {
            if ($m.content -is [string]) {
                $totalChars += $m.content.Length
            } else {
                # content is an array of blocks (Cline multimodal/multiblock format)
                # Serialize to get accurate text size
                try {
                    $serialized = $m.content | ConvertTo-Json -Depth 10 -Compress
                    $totalChars += $serialized.Length
                } catch {
                    $totalChars += $m.content.ToString().Length
                }
            }
        }
    }
    $estimatedTokens = [Math]::Ceiling($totalChars / 3.8)
    Log-Msg "info" "Estimated tokens for request: $estimatedTokens"

    # Context threshold before truncation (exceeding ~240k tokens)
    $tokenThreshold = 240000

    if ($estimatedTokens -gt $tokenThreshold) {
        Log-Msg "warn" "Context threshold exceeded ($estimatedTokens tokens)! Saving backup and truncating history..."
        
        # 1. Ensure backup directory exists
        $backupDir = "C:\Users\Splinter\.gemini\antigravity\scratch\ws-worker\backups"
        if (-not (Test-Path $backupDir)) {
            New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
        }

        # 2. Save full conversation history to backup file
        $timestamp = (Get-Date).ToString("yyyy-MM-dd_HH-mm-ss")
        $backupFile = Join-Path $backupDir "backup_$($timestamp)_$($reqId).json"
        $requestObj | ConvertTo-Json -Depth 15 | Out-File $backupFile -Encoding utf8
        Log-Msg "info" "Full conversation history backed up to: $backupFile"

        # 3. Truncate conversation history
        $truncatedMessages = @()

        # 3. Truncate conversation history
        $truncatedMessages = @()

        $noticeContent = "[SYSTEM NOTICE: Context window filled. The oldest messages in this conversation have been truncated to prevent llama-server context limit crash. A complete backup of the history has been saved locally at: $backupFile]`n`n"

        # Check if the first message is system
        $hasSystemPrompt = $false
        if ($messages.Count -gt 0 -and $messages[0].role -eq "system") {
            $hasSystemPrompt = $true
            # Create a clone of the system prompt with the notice prepended
            $originalPrompt = $messages[0]
            $modifiedSystemPrompt = [PSCustomObject]@{
                role = "system"
                content = $noticeContent + $originalPrompt.content
            }
            $truncatedMessages += $modifiedSystemPrompt
        } else {
            # No system prompt, so insert the notice as the first system message
            $noticeMessage = [PSCustomObject]@{
                role = "system"
                content = $noticeContent
            }
            $truncatedMessages += $noticeMessage
        }

        # Keep only the last 6 messages of the active chat to clear the context budget
        $keepLastN = 6
        $startIdx = $messages.Count - $keepLastN
        if ($startIdx -lt 0) { $startIdx = 0 }

        for ($i = $startIdx; $i -lt $messages.Count; $i++) {
            $m = $messages[$i]
            # Avoid repeating the system prompt if it fell into the keep window
            if ($i -gt 0 -or -not $hasSystemPrompt) {
                $truncatedMessages += $m
            }
        }

        # Replace messages with the truncated list
        $messages = $truncatedMessages
        Log-Msg "info" "Context successfully truncated to $($messages.Count) messages."
    }

    # Prepare request body
    $bodyObj = @{
        model = $MODEL_NAME
        messages = $messages
        stream = $true
        temperature = if ($options.temperature) { $options.temperature } else { 0.6 }
        top_p = if ($options.top_p) { $options.top_p } else { 0.95 }
    }
    
    $bodyJson = $bodyObj | ConvertTo-Json -Depth 10 -Compress

    try {
        $httpClient = New-Object System.Net.Http.HttpClient
        $httpClient.Timeout = [System.TimeSpan]::FromSeconds(300)
        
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
            throw "llama-server responded with status $($httpResponse.StatusCode): $errText"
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
                # Ignore parsing issues for partial chunks
            }
        }
        
        Send-WSMessage $wsClient @{
            type = "done"
            requestId = $reqId
            usage = @{ prompt_tokens = 0; completion_tokens = $tokensCount }
        } $cSource
        Log-Msg "info" "Finished request $($reqId) (sent $($tokensCount) tokens)"
    } catch {
        $exceptionStr = $_.Exception.ToString()
        Log-Msg "error" "Failed to process request $($reqId): $($exceptionStr)"
        Send-WSMessage $wsClient @{ type = "error"; requestId = $reqId; message = $exceptionStr } $cSource
    }
}

# Main connection loop
while ($true) {
    try {
        Log-Msg "info" "Connecting to VPS WebSocket..."
        $socket = New-Object System.Net.WebSockets.ClientWebSocket
        $socket.Options.SetRequestHeader("x-worker-token", $WS_AUTH_TOKEN)
        $socket.Options.SetRequestHeader("x-worker-id", $WORKER_ID)
        
        $targetUri = New-Object System.Uri($VPS_WS_URL)
        $cancelTokenSource = New-Object System.Threading.CancellationTokenSource
        
        $connectTask = $socket.ConnectAsync($targetUri, $cancelTokenSource.Token)
        $connectTask.Wait()
        
        Log-Msg "info" "[OK] Connection established!"
        
        # Hello handshake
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
                Log-Msg "warn" "Server sent close frame"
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
                Log-Msg "warn" "Failed to parse message: $preview"
            }
        }
    } catch {
        $errDetails = $_.Exception.ToString()
        Log-Msg "error" "WebSocket connection error: $($errDetails)"
    }
    
    Log-Msg "info" "Reconnecting in 5 seconds..."
    Start-Sleep -Seconds 5
}
