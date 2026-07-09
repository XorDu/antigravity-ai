# codegraph.ps1 — Generador de Mapas de Arquitectura y Dependencias (CodeGraph)
# Escanea recursivamente el proyecto, analiza relaciones e imports, y genera un 'codegraph.md' de alta calidad para la IA.

$ErrorActionPreference = "SilentlyContinue"

Write-Host "=========================================================="
Write-Host "          GENERANDO CODEGRAPH DEL PROYECTO"
Write-Host "=========================================================="

$projectRoot = Get-Location
Write-Host "Directorio raiz: $projectRoot"

# 1. Definir exclusiones comunes para ahorrar procesamiento y evitar basura
$excludeDirs = @(".git", "node_modules", ".next", "dist", "build", "backups", ".agents", ".system_generated", "brain", "scratch")
$extensions = @("*.js", "*.ts", "*.jsx", "*.tsx", "*.html", "*.css", "*.py", "*.ps1")

# Obtener todos los archivos que coincidan
$files = Get-ChildItem -Path $projectRoot -Recurse -File | Where-Object {
    $filePath = $_.FullName
    $exclude = $false
    foreach ($dir in $excludeDirs) {
        if ($filePath -like "*\$dir\*") { $exclude = $true; break }
    }
    $extMatches = $false
    foreach ($ext in $extensions) {
        if ($_.Name -like $ext) { $extMatches = $true; break }
    }
    $extMatches -and -not $exclude
}

Write-Host "Archivos encontrados a indexar: $($files.Count)"

$graph = @{}
$apiRoutes = @()
$mermaidRelations = @()

foreach ($file in $files) {
    # Ruta relativa para legibilidad en el markdown
    $relPath = $file.FullName.Replace($projectRoot.Path, "").TrimStart("\").Replace("\", "/")
    
    $imports = @()
    $exports = @()
    
    # Leer contenido del archivo
    $lines = Get-Content -Path $file.FullName
    
    foreach ($line in $lines) {
        # A) Buscar importaciones
        # JS/TS imports
        if ($line -match 'import\s+.*\s+from\s+[''"](.*)[''"]') {
            $imports += $Matches[1]
        }
        # CommonJS require
        elseif ($line -match 'require\([''"](.*)[''"]\)') {
            $imports += $Matches[1]
        }
        # Python imports
        elseif ($line -match 'import\s+(\w+)') {
            $imports += $Matches[1]
        }
        elseif ($line -match 'from\s+(\w+)\s+import') {
            $imports += $Matches[1]
        }

        # B) Buscar definiciones clave (funciones, clases)
        if ($line -match 'function\s+(\w+)\s*\(') {
            $exports += "Función: $($Matches[1])()"
        }
        elseif ($line -match 'class\s+(\w+)') {
            $exports += "Clase: $($Matches[1])"
        }
        elseif ($line -match 'const\s+(\w+)\s*=\s*\([^)]*\)\s*=>') {
            $exports += "Flecha: $($Matches[1])()"
        }

        # C) Buscar rutas Express/API
        if ($line -match '\.(get|post|put|delete|use)\([''"]([^''"]+)[''"]') {
            $method = $Matches[1].ToUpper()
            $routePath = $Matches[2]
            $apiRoutes += [PSCustomObject]@{
                File   = $relPath
                Method = $method
                Route  = $routePath
            }
        }
    }

    $graph[$relPath] = @{
        Imports = ($imports | Select-Object -Unique)
        Exports = ($exports | Select-Object -Unique)
        Type    = $file.Extension.TrimStart(".")
    }

    # Generar relaciones Mermaid
    foreach ($imp in $imports) {
        # Si es un import local (inicia con .)
        if ($imp.StartsWith(".")) {
            $cleanImp = $imp.Replace("../", "").Replace("./", "")
            # Intentar buscar a qué archivo mapea de los indexados
            $matchedFile = $files | Where-Object { $_.Name -like "*$cleanImp*" } | Select-Object -First 1
            if ($matchedFile) {
                $targetRel = $matchedFile.FullName.Replace($projectRoot.Path, "").TrimStart("\").Replace("\", "/")
                $mermaidRelations += "    `"$relPath`" --> `"$targetRel`""
            }
        }
    }
}

# 2. Generar el reporte Markdown (codegraph.md)
$mdPath = Join-Path $projectRoot "codegraph.md"

$mdContent = @"
# 🔬 Mapa de Arquitectura y Dependencias (CodeGraph)
Este archivo proporciona un mapa estructural del proyecto para que la IA (como Cline) comprenda rápidamente la arquitectura, los endpoints y los flujos de importación.

---

## 🗺️ Relaciones de Dependencia (Mermaid)
```mermaid
graph TD
$(if ($mermaidRelations.Count -gt 0) { $mermaidRelations -join "`n" } else { "    subgraph Sin dependencias`n    SinDependencias[Sin relaciones locales detectadas]`n    end" })
```

---

## 🛣️ Mapa de Endpoints y Rutas API
A continuación se detallan las rutas API registradas (Express, etc.):

| Método | Ruta | Archivo de Origen |
| :--- | :--- | :--- |
$(if ($apiRoutes.Count -gt 0) {
    ($apiRoutes | ForEach-Object { "| **$($_.Method)** | `$($_.Route)` | [$($_.File)](file:///$projectRoot/$($_.File)) |" }) -join "`n"
} else {
    "| - | No se detectaron endpoints de API en los archivos | - |"
})

---

## 📂 Inventario y Especificaciones por Archivo
Detalle de importaciones y definiciones exportadas de cada archivo indexado:

"@

foreach ($item in $graph.GetEnumerator()) {
    $file = $item.Key
    $data = $item.Value
    
    $mdContent += "### 📄 [$file](file:///$projectRoot/$file) (`$($data.Type.ToUpper())`)\n"
    
    # Imports
    $mdContent += "* **Importaciones / Dependencias**:\n"
    if ($data.Imports.Count -gt 0) {
        foreach ($imp in $data.Imports) {
            $mdContent += "  - `$imp`\n"
        }
    } else {
        $mdContent += "  - *(Ninguna)*\n"
    }
    
    # Exports
    $mdContent += "* **Definiciones del Código (Funciones/Clases)**:\n"
    if ($data.Exports.Count -gt 0) {
        foreach ($exp in $data.Exports) {
            $mdContent += "  - `$exp`\n"
        }
    } else {
        $mdContent += "  - *(Ninguna)*\n"
    }
    $mdContent += "\n---\n\n"
}

[System.IO.File]::WriteAllText($mdPath, $mdContent, [System.Text.Encoding]::UTF8)

Write-Host "=========================================================="
Write-Host "  ¡CODEGRAPH GENERADO CON ÉXITO!"
Write-Host "  Reporte guardado en: $mdPath"
Write-Host "=========================================================="
