# 모두의올레 AI 응답 테스트 서버 (내 컴퓨터 전용)
# - http://127.0.0.1:8767/ 에서 앱을 열고, 앱의 AI 요청(POST /ai)을 tools/ai-relay/inbox 에 파일로 넘긴다
# - AI 역할(하위 에이전트)이 tools/ai-relay/outbox 에 같은 이름의 답 파일을 쓰면 그 답을 앱에 돌려준다
# - 120초 안에 답이 없으면 504를 돌려주고, 앱은 기본 대화(규칙)로 이어 간다
# 실행: powershell -NoProfile -ExecutionPolicy Bypass -File tools\ai-test-server.ps1
param([int]$Port = 8767, [int]$WaitSec = 120)
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$relay = Join-Path $PSScriptRoot 'ai-relay'
foreach ($d in 'inbox','outbox','done') { New-Item -ItemType Directory -Force (Join-Path $relay $d) | Out-Null }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$types = @{ '.html'='text/html; charset=utf-8'; '.png'='image/png'; '.jpg'='image/jpeg'; '.svg'='image/svg+xml'; '.css'='text/css; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.md'='text/plain; charset=utf-8'; '.json'='application/json; charset=utf-8' }
$l = New-Object System.Net.HttpListener
$l.Prefixes.Add("http://127.0.0.1:$Port/")
$l.Start()
Write-Output "AI test server: http://127.0.0.1:$Port/index.html?ai=local#wc  (relay: $relay)"
$n = 0
function Send-Text($c, [int]$code, [string]$type, [string]$text) {
  $b = $utf8.GetBytes($text); $c.Response.StatusCode = $code; $c.Response.ContentType = $type
  $c.Response.OutputStream.Write($b, 0, $b.Length); $c.Response.Close()
}
while ($l.IsListening) {
  $c = $l.GetContext()
  $path = [Uri]::UnescapeDataString($c.Request.Url.AbsolutePath)
  try {
    if ($path -eq '/ai' -and $c.Request.HttpMethod -eq 'POST') {
      $sr = New-Object System.IO.StreamReader($c.Request.InputStream, $utf8); $body = $sr.ReadToEnd(); $sr.Close()
      $n++; $id = (Get-Date -Format 'HHmmss') + '-' + $n.ToString('000')
      $tmp = Join-Path $relay "inbox\$id.tmp"; [IO.File]::WriteAllText($tmp, $body, $utf8)
      Move-Item $tmp (Join-Path $relay "inbox\$id.json")
      Write-Output "[$id] request -> inbox"
      $out = Join-Path $relay "outbox\$id.json"; $t0 = Get-Date; $reply = $null
      while (((Get-Date) - $t0).TotalSeconds -lt $WaitSec) {
        if (Test-Path $out) { Start-Sleep -Milliseconds 300; $reply = [IO.File]::ReadAllText($out, $utf8); Move-Item $out (Join-Path $relay "done\$id.reply.json") -Force; break }
        Start-Sleep -Milliseconds 300
      }
      if ($reply) { Write-Output "[$id] reply <- outbox"; Send-Text $c 200 'application/json; charset=utf-8' $reply }
      else { Write-Output "[$id] no reply in $WaitSec s"; Send-Text $c 504 'application/json; charset=utf-8' '{"error":"no reply"}' }
      continue
    }
    $p = $path.TrimStart('/'); if ($p -eq '') { $p = 'index.html' }
    $f = [IO.Path]::GetFullPath((Join-Path $root $p))
    if ($f.StartsWith($root) -and (Test-Path $f -PathType Leaf) -and ($f -notmatch '\\(\.git|tools\\ai-relay)\\') -and ($f -notmatch '\\\.env')) {
      $b = [IO.File]::ReadAllBytes($f); $ext = [IO.Path]::GetExtension($f).ToLower()
      if ($types[$ext]) { $c.Response.ContentType = $types[$ext] }
      $c.Response.OutputStream.Write($b, 0, $b.Length); $c.Response.Close()
    } else { Send-Text $c 404 'text/plain; charset=utf-8' 'not found' }
  } catch { try { $c.Response.Abort() } catch {} }
}
