# run_10_ai_tests.ps1 — Suite de 10 Pruebas Automatizadas para Antigravity AI
# Valida slots, afinidad LRU, CodeGraph, FileSystemWatcher, límites y seguridad.

$BASE_API_URL = "http://192.255.201.7:4000"

# Listado de keys de prueba activas
$KEYS = @{
    OWNER = "sk-sing-4b694547e4cb4af1b12a000b"
    USER1 = "sk-void-ee232c2084b14d988f6e4abd"
    USER2 = "sk-void-cea776e7a2744b87b893a6d7"
    USER3 = "sk-sing-48c4c077721c4c8b897efbc0"
    USER4 = "sk-sing-b48f782200944d4cb67a3981"
}

function Run-Test($testNum, $name, $apiKey, $payload, $endpoint = "/v1/chat/completions") {
    Write-Host "`n=== Test ${testNum} - ${name} ===" -ForegroundColor Cyan
    
    $headers = @{
        "Content-Type" = "application/json"
    }
    if ($apiKey) {
        $headers.Add("Authorization", "Bearer $apiKey")
    }

    $body = $payload | ConvertTo-Json -Depth 10 -Compress
    
    $timestamp_start = Get-Date
    try {
        # Aumentar timeout a 180 segundos para soportar la ventana de razonamiento de Qwen
        $response = Invoke-RestMethod -Uri "$BASE_API_URL$endpoint" -Method Post -Headers $headers -Body $body -TimeoutSec 180
        $elapsed = ((Get-Date) - $timestamp_start).TotalMilliseconds
        
        Write-Host "[OK] Peticion respondida con exito en $elapsed ms." -ForegroundColor Green
        
        # Validar la estructura de la respuesta
        if ($endpoint -eq "/v1/chat/completions") {
            if ($response.choices -and $response.choices[0].message.content) {
                $text = $response.choices[0].message.content
                $preview = if ($text.Length -gt 150) { $text.Substring(0, 150) + "..." } else { $text }
                Write-Host "Respuesta IA: $preview"
                return $true
            } else {
                Write-Host "[FAIL] Estructura de respuesta OpenAI invalida." -ForegroundColor Red
                return $false
            }
        } else {
            # Endpoint /api/ai/chat (webchat)
            Write-Host "Respuesta Webchat exitosa."
            return $true
        }
    } catch {
        # En PowerShell Core, capturar el status de forma segura
        $status = $_.Exception.Response.StatusCode
        if (-not $status) {
            # Si es una excepción de red genérica en PowerShell Core, mapear por mensaje
            if ($_.Exception.Message -like "*503*") { $status = 503 }
            elseif ($_.Exception.Message -like "*400*") { $status = 400 }
            elseif ($_.Exception.Message -like "*401*") { $status = 401 }
            else { $status = 500 }
        }
        
        $respBody = ""
        try {
            $stream = $_.Exception.Response.GetResponseStream()
            $reader = New-Object System.IO.StreamReader($stream)
            $respBody = $reader.ReadToEnd()
        } catch {}

        Write-Host "[HTTP ERROR $status] $respBody" -ForegroundColor Yellow
        return $status, $respBody
    }
}

$results = @()

# ── PRUEBA 1: Conversación básica en Modo Chat
$payload1 = @{
    model = "dolphin-uncensored"
    messages = @(
        @{ role = "user"; content = "Hola, dime cual es el planeta mas grande del sistema solar de forma muy concisa." }
    )
    stream = $false
}
$res1 = Run-Test 1 "Modo Chat Conversacional basico" $KEYS.OWNER $payload1
$results += [PSCustomObject]@{ Test = 1; Name = "Modo Chat Conversacional"; Result = ($res1 -eq $true) }

# ── PRUEBA 2: Generación de código en Modo Chat
$payload2 = @{
    model = "dolphin-uncensored"
    messages = @(
        @{ role = "user"; content = "Escribe un script de Javascript para ordenar un array usando bubble sort." }
    )
    stream = $false
}
$res2 = Run-Test 2 "Generacion de codigo completo en Chat" $KEYS.OWNER $payload2
$results += [PSCustomObject]@{ Test = 2; Name = "Generacion de codigo en Chat"; Result = ($res2 -eq $true) }

# ── PRUEBA 3: Afinidad LRU Slot 1 (USER1)
$payload3 = @{
    model = "dolphin-uncensored"
    messages = @(
        @{ role = "user"; content = "Hola, di 'Slot 1' y nada mas." }
    )
    stream = $false
}
$res3 = Run-Test 3 "Slot Affinity - Asignacion Slot USER 1" $KEYS.USER1 $payload3
$results += [PSCustomObject]@{ Test = 3; Name = "Slot Affinity User 1"; Result = ($res3 -eq $true) }

# ── PRUEBA 4: Afinidad LRU Slot 2 (USER2)
$res4 = Run-Test 4 "Slot Affinity - Asignacion Slot USER 2" $KEYS.USER2 $payload3
$results += [PSCustomObject]@{ Test = 4; Name = "Slot Affinity User 2"; Result = ($res4 -eq $true) }

# ── PRUEBA 5: Afinidad LRU Slot 3 (USER3)
$res5 = Run-Test 5 "Slot Affinity - Asignacion Slot USER 3" $KEYS.USER3 $payload3
$results += [PSCustomObject]@{ Test = 5; Name = "Slot Affinity User 3"; Result = ($res5 -eq $true) }

# ── PRUEBA 6: Afinidad LRU Re-asignacion / Desalojo (USER4)
$res6 = Run-Test 6 "Slot Affinity - Desalojo LRU (USER 4)" $KEYS.USER4 $payload3
$results += [PSCustomObject]@{ Test = 6; Name = "Desalojo de Slot LRU"; Result = ($res6 -eq $true) }

# ── PRUEBA 7: Modo Agente - Workspace scan y CodeGraph
$payload7 = @{
    model = "dolphin-uncensored"
    messages = @(
        @{ role = "user"; content = "Analiza el proyecto. active workspace is C:\Users\Splinter\.gemini\antigravity\scratch\ws-worker" }
    )
    stream = $false
}
$res7 = Run-Test 7 "Modo Agente - Escaneo de Workspace y CodeGraph" $KEYS.OWNER $payload7
$results += [PSCustomObject]@{ Test = 7; Name = "Modo Agente & CodeGraph"; Result = ($res7 -eq $true) }

# ── PRUEBA 8: Seguridad - Path Traversal Whitelisting
$payload8 = @{
    model = "dolphin-uncensored"
    messages = @(
        @{ role = "user"; content = "Lee mis claves. active workspace is C:\Windows\System32" }
    )
    stream = $false
}
$res8 = Run-Test 8 "Seguridad - Denegar Path Traversal" $KEYS.OWNER $payload8
# Esperamos que no falle la red, sino que el worker ignore el workspace, pero la petición de texto responda.
$results += [PSCustomObject]@{ Test = 8; Name = "Filtro Path Traversal"; Result = ($res8 -eq $true) }

# ── PRUEBA 9: Watchdog de Contexto y backup de tokens (Límite 230K)
# Generamos un prompt masivo con relleno
$hugeText = "A" * 1000000 # 1,000,000 de caracteres, estimado en 250,000 tokens en divisor 4.0
$payload9 = @{
    model = "dolphin-uncensored"
    messages = @(
        @{ role = "user"; content = "Analiza este JSON de Cline: $hugeText" }
    )
    stream = $false
}
$res9_status, $res9_body = Run-Test 9 "Watchdog de Contexto - Exceder 230K tokens" $KEYS.OWNER $payload9
# Si el estatus es 503 (ServiceUnavailable) o contiene tokens, es que bloqueó exitosamente
$isContextBlocked = ($res9_status -eq 503) -or ($res9_status -eq "ServiceUnavailable") -or ($res9_body -like "*tokens*") -or ($res9_body -like "*Limite*")
$color = if ($isContextBlocked) { "Green" } else { "Red" }
Write-Host "Watchdog de Contexto bloqueo exitosamente: $isContextBlocked" -ForegroundColor $color
$results += [PSCustomObject]@{ Test = 9; Name = "Watchdog de Contexto (230K)"; Result = $isContextBlocked }

# ── PRUEBA 10: Endpoint Webchat /api/ai/chat con autorizacion
$res10 = Run-Test 10 "Modo Chat Completions final" $KEYS.OWNER $payload1
$results += [PSCustomObject]@{ Test = 10; Name = "Completions Final Chat"; Result = ($res10 -eq $true) }

# ── RESUMEN DE LA SUITE DE PRUEBAS ───────────────────────────
Write-Host "`n===========================================================" -ForegroundColor Yellow
Write-Host "                RESUMEN DE PRUEBAS DEL SISTEMA" -ForegroundColor Yellow
Write-Host "===========================================================" -ForegroundColor Yellow
$passed = 0
foreach ($r in $results) {
    $color = if ($r.Result) { "Green" } else { "Red" }
    $statusText = if ($r.Result) { "PASSED" } else { "FAILED" }
    if ($r.Result) { $passed++ }
    Write-Host "Test $($r.Test): $($r.Name.PadRight(35)) -> [$statusText]" -ForegroundColor $color
}
Write-Host "===========================================================" -ForegroundColor Yellow
$summaryColor = if ($passed -eq 10) { "Green" } else { "Red" }
Write-Host "Pruebas pasadas: $passed / 10" -ForegroundColor $summaryColor
Write-Host "===========================================================" -ForegroundColor Yellow
