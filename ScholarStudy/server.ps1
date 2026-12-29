param(
  [int]$Port = 4173,
  [switch]$NoBrowser
)

$Root = [System.IO.Path]::GetFullPath((Split-Path -Parent $MyInvocation.MyCommand.Path))
$Listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)

try {
  $Listener.Start()
} catch {
  Write-Error "Could not start server on 127.0.0.1:$Port. $_"
  exit 1
}

$Url = "http://localhost:$Port/"
Write-Host "ScholarStudy server running at $Url"
Write-Host "Press Ctrl+C to stop."

if (-not $NoBrowser) {
  Start-Process $Url
}

$MimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".mjs"  = "application/javascript; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".svg"  = "image/svg+xml"
  ".png"  = "image/png"
  ".jpg"  = "image/jpeg"
  ".jpeg" = "image/jpeg"
  ".webp" = "image/webp"
  ".ico"  = "image/x-icon"
  ".sql"  = "text/plain; charset=utf-8"
  ".md"   = "text/markdown; charset=utf-8"
}

try {
  while ($true) {
    $Client = $Listener.AcceptTcpClient()
    try {
      $Stream = $Client.GetStream()
      $Reader = [System.IO.StreamReader]::new($Stream, [System.Text.Encoding]::ASCII, $false, 4096, $true)
      $RequestLine = $Reader.ReadLine()
      if ([string]::IsNullOrWhiteSpace($RequestLine)) {
        $Client.Close()
        continue
      }

      while ($true) {
        $HeaderLine = $Reader.ReadLine()
        if ([string]::IsNullOrEmpty($HeaderLine)) { break }
      }

      $Parts = $RequestLine.Split(' ')
      $RawTarget = if ($Parts.Length -ge 2) { $Parts[1] } else { "/" }
      $PathOnly = ($RawTarget -split '\?')[0]
      $RelPath = [System.Uri]::UnescapeDataString($PathOnly.TrimStart('/'))
      if ([string]::IsNullOrWhiteSpace($RelPath)) { $RelPath = "index.html" }

      $Candidate = [System.IO.Path]::GetFullPath((Join-Path $Root ($RelPath -replace '/', '\')))
      $Status = "200 OK"
      $Body = $null
      $ContentType = "text/plain; charset=utf-8"

      if (-not $Candidate.StartsWith($Root, [System.StringComparison]::OrdinalIgnoreCase)) {
        $Status = "403 Forbidden"
        $Body = [System.Text.Encoding]::UTF8.GetBytes("Forbidden")
      } else {
        if (-not (Test-Path $Candidate -PathType Leaf)) {
          $HasExt = [System.IO.Path]::HasExtension($Candidate)
          if (-not $HasExt) {
            $Candidate = Join-Path $Root "index.html"
          } else {
            $Status = "404 Not Found"
            $Body = [System.Text.Encoding]::UTF8.GetBytes("Not Found")
          }
        }
        if ($null -eq $Body) {
          $Ext = [System.IO.Path]::GetExtension($Candidate).ToLowerInvariant()
          $ContentType = if ($MimeTypes[$Ext]) { $MimeTypes[$Ext] } else { "application/octet-stream" }
          $Body = [System.IO.File]::ReadAllBytes($Candidate)
        }
      }

      $Headers = "HTTP/1.1 $Status`r`nContent-Type: $ContentType`r`nContent-Length: $($Body.Length)`r`nCache-Control: no-store`r`nConnection: close`r`n`r`n"
      $HeaderBytes = [System.Text.Encoding]::ASCII.GetBytes($Headers)
      $Stream.Write($HeaderBytes, 0, $HeaderBytes.Length)
      $Stream.Write($Body, 0, $Body.Length)
      $Stream.Flush()
    } catch {
      # Ignore client-aborted connections so the server stays running
    } finally {
      $Client.Close()
    }
  }
} finally {
  $Listener.Stop()
}
