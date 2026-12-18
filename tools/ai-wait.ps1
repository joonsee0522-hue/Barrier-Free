# AI 역할(하위 에이전트)이 쓰는 도구: 다음 요청을 기다렸다가 대화와 조건만 짧게 보여 준다
# 출력: 요청 번호(id), messages, state (JSON 한 줄씩). 기다려도 없으면 IDLE, tools/ai-relay/stop 파일이 있으면 STOP
# 실행: powershell -NoProfile -ExecutionPolicy Bypass -File tools\ai-wait.ps1 [-Sec 540]
param([int]$Sec = 540)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$relay = Join-Path $PSScriptRoot 'ai-relay'
$t0 = Get-Date
while (((Get-Date) - $t0).TotalSeconds -lt $Sec) {
  if (Test-Path (Join-Path $relay 'stop')) { Write-Output 'STOP'; exit }
  $f = Get-ChildItem (Join-Path $relay 'inbox') -Filter *.json -ErrorAction SilentlyContinue | Sort-Object Name | Select-Object -First 1
  if ($f) {
    Start-Sleep -Milliseconds 100
    $j = [IO.File]::ReadAllText($f.FullName, (New-Object System.Text.UTF8Encoding($false))) | ConvertFrom-Json
    Move-Item $f.FullName (Join-Path $relay ('done\' + $f.Name)) -Force
    Write-Output ('id: ' + $f.BaseName)
    Write-Output ('messages: ' + (ConvertTo-Json @($j.messages) -Compress -Depth 5))
    Write-Output ('state: ' + (ConvertTo-Json $j.state -Compress))
    Write-Output ('reply_to: ' + (Join-Path $relay ('outbox\' + $f.Name)))
    exit
  }
  Start-Sleep -Milliseconds 500
}
Write-Output 'IDLE'
