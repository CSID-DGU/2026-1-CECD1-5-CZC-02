<# SalesBreeze를 끈다. start.ps1이 켠 프로그램만 끈다. #>
$runDir = Join-Path $PSScriptRoot '.run'
$marks = @{ 'backend-start' = 'salesbreeze.jar'; 'ai-module' = 'app.main' }
foreach ($name in $marks.Keys) {
    $file = Join-Path $runDir "$name.pid"
    if (-not (Test-Path $file)) { continue }
    $id = [int](Get-Content $file -TotalCount 1)
    # PC를 다시 켠 뒤에는 같은 번호를 다른 프로그램이 쓸 수 있으므로 우리 것인지 보고 끈다
    $process = Get-CimInstance Win32_Process -Filter "ProcessId=$id"
    if ($process -and $process.CommandLine -like "*$($marks[$name])*") {
        Get-CimInstance Win32_Process -Filter "ParentProcessId=$id" | Where-Object { $_.CommandLine -like "*$($marks[$name])*" } |
            ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
        Stop-Process -Id $id -Force -ErrorAction SilentlyContinue
        Write-Host "$name 을(를) 껐습니다."
    }
    Remove-Item $file
}
Write-Host 'SalesBreeze가 꺼졌습니다.'
