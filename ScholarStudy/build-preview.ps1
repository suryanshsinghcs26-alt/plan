$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$css = Get-Content (Join-Path $root "src\styles\main.css") -Raw

# Ordered in strict dependency order
$moduleOrder = @(
  "src\lib\icons.js",
  "src\lib\utils.js",
  "src\lib\storage.js",
  "src\lib\supabase.js",
  "src\lib\habit-sync.js",
  "src\lib\ai.js",
  "src\lib\charts.js",
  "src\lib\router.js",
  "src\components\shell.js",
  "src\pages\auth.js",
  "src\pages\today.js",
  "src\pages\attendance.js",
  "src\pages\attendance-history.js",
  "src\pages\timetable.js",
  "src\pages\tasks.js",
  "src\pages\stats.js",
  "src\pages\coding.js",
  "src\pages\habits.js",
  "src\main.js"
)

$sb = [System.Text.StringBuilder]::new()
[void]$sb.AppendLine("window.__SCHOLAR_PREVIEW_AUTO_DEMO__ = true;")
[void]$sb.AppendLine("(function() {")
[void]$sb.AppendLine("'use strict';")

foreach ($rel in $moduleOrder) {
  $full = Join-Path $root $rel
  $raw = Get-Content $full -Raw
  # Strip ES module import lines (single-line and multi-line)
  $cleaned = [regex]::Replace($raw, "(?ms)^import\s+[\s\S]*?from\s+['""][^'""]+['""];?\s*", "")
  # Strip export keywords on declarations
  $cleaned = [regex]::Replace($cleaned, "(?m)^export\s+(?=(?:async\s+)?(?:function|const|let|class)\b)", "")
  [void]$sb.AppendLine("// === $rel ===")
  [void]$sb.AppendLine($cleaned)
}

[void]$sb.AppendLine("})();")

$indexHtml = Get-Content (Join-Path $root "index.html") -Raw
$previewHtml = $indexHtml.Replace(
  '<link rel="stylesheet" href="/src/styles/main.css" />',
  "<style>`n$css`n</style>"
).Replace(
  '<script type="module" src="/src/main.js"></script>',
  "<script>`n$($sb.ToString())`n</script>"
)

$outPath = Join-Path $root "preview.html"
[System.IO.File]::WriteAllText($outPath, $previewHtml, [System.Text.UTF8Encoding]::new($false))
Write-Host "Built standalone preview at $outPath ($(([System.IO.FileInfo]$outPath).Length) bytes)"
