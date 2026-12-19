<#
DB와 설정 파일을 backups 폴더에 날짜별로 복사한다. 켜 둔 채로 실행해도 된다.
  .\backup.cmd
되돌리는 방법은 사용자 매뉴얼의 '백업과 업데이트'를 본다.
#>
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$values = @{}
foreach ($line in [IO.File]::ReadAllLines((Join-Path $root '.env'))) {
    if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$') { $values[$Matches[1]] = $Matches[2].Trim() }
}
$url = $values['SPRING_DATASOURCE_URL']
if (-not $url) { $url = 'jdbc:mysql://localhost:3306/salesbreeze' }
if ($url -notmatch '^jdbc:mysql://([^:/]+)(?::(\d+))?/([^?]+)') { Write-Host '.env의 SPRING_DATASOURCE_URL을 읽을 수 없습니다.' -ForegroundColor Red; exit 1 }
$dbHost = $Matches[1]; $dbPort = if ($Matches[2]) { $Matches[2] } else { '3306' }; $dbName = $Matches[3]
$user = if ($values['SPRING_DATASOURCE_USERNAME']) { $values['SPRING_DATASOURCE_USERNAME'] } else { 'root' }

$dump = (Get-Command mysqldump -ErrorAction SilentlyContinue).Source
if (-not $dump) {
    $dump = Get-ChildItem "$env:ProgramFiles\MySQL\*\bin\mysqldump.exe" -ErrorAction SilentlyContinue | Select-Object -Last 1 -ExpandProperty FullName
}
if (-not $dump) { Write-Host 'mysqldump를 찾지 못했습니다. MySQL Server의 bin 폴더를 PATH에 넣고 다시 실행하세요.' -ForegroundColor Red; exit 1 }

$folder = Join-Path $root ('backups\' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Force $folder | Out-Null
$file = Join-Path $folder "$dbName.sql"
$env:MYSQL_PWD = $values['SPRING_DATASOURCE_PASSWORD']
& $dump "--host=$dbHost" "--port=$dbPort" "--user=$user" --single-transaction --default-character-set=utf8mb4 --no-tablespaces "--result-file=$file" $dbName
$failed = $LASTEXITCODE -ne 0
$env:MYSQL_PWD = $null
if ($failed) { Write-Host '백업하지 못했습니다. 위 메시지를 확인하세요.' -ForegroundColor Red; exit 1 }
Copy-Item (Join-Path $root '.env') (Join-Path $folder '.env')
Write-Host "백업했습니다: $folder"
Write-Host '고객 정보와 비밀번호가 들어 있으니 안전한 곳에 보관하세요.'
