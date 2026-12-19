<#
SalesBreeze를 이 PC에서 켠다. start.cmd를 두 번 누르거나 이 파일을 실행한다.

  .\start.cmd             켜기. 처음이면 설정 파일을 만들고 설치·빌드까지 한다
  .\start.cmd -Rebuild    새 버전을 받은 뒤 다시 설치·빌드하고 켜기
  .\start.cmd -SkipModels AI 모델 확인·내려받기를 건너뛰기
  .\start.cmd -NoBrowser  브라우저를 열지 않기
#>
param([switch]$Rebuild, [switch]$SkipModels, [switch]$NoBrowser)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = $PSScriptRoot
$envFile = Join-Path $root '.env'
$logDir = Join-Path $root 'logs'
$runDir = Join-Path $root '.run'

function Write-Step($text) { Write-Host "`n== $text" -ForegroundColor Cyan }
function Stop-WithMessage($text) { Write-Host "`n[멈춤] $text" -ForegroundColor Red; exit 1 }

function New-Secret {
    $bytes = New-Object byte[] 48
    $random = [Security.Cryptography.RandomNumberGenerator]::Create()
    $random.GetBytes($bytes)
    $random.Dispose()
    # .env와 주소에서 문제가 없는 글자만 쓴다
    [Convert]::ToBase64String($bytes).Replace('+', '-').Replace('/', '_')
}

# ---------- 설정 파일 ----------
if (-not (Test-Path $envFile)) {
    Write-Step '처음 실행: 설정 파일(.env)을 만듭니다'
    $secure = Read-Host 'MySQL root 비밀번호 (다른 계정을 쓰려면 나중에 .env에서 바꾸세요)' -AsSecureString
    $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
    $lines = foreach ($line in [IO.File]::ReadAllLines((Join-Path $root '.env.example'))) {
        switch -Regex ($line) {
            '^JWT_SECRET=' { 'JWT_SECRET=' + (New-Secret); break }
            '^TOKEN_ENCRYPTION_KEY=' { 'TOKEN_ENCRYPTION_KEY=' + (New-Secret); break }
            '^SPRING_DATASOURCE_PASSWORD=' { 'SPRING_DATASOURCE_PASSWORD=' + $password; break }
            default { $line }
        }
    }
    [IO.File]::WriteAllLines($envFile, $lines, (New-Object Text.UTF8Encoding $false))
    Write-Host '.env를 만들었습니다. 비밀번호와 키가 들어 있으니 다른 사람에게 보내지 마세요.'
}

# .env 값을 이 프로그램들이 쓸 환경변수로 넣는다 (첫 번째 = 뒤는 모두 값)
foreach ($line in [IO.File]::ReadAllLines($envFile)) {
    if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$') {
        # 빈 값은 "설정 안 함"이라 프로그램의 기본값을 쓰게 둔다
        $value = $Matches[2].Trim()
        [Environment]::SetEnvironmentVariable($Matches[1], $(if ($value) { $value } else { $null }), 'Process')
    }
}
$port = if ($env:SERVER_PORT) { $env:SERVER_PORT } else { '8080' }
$aiPort = if ($env:AI_SERVER_PORT) { $env:AI_SERVER_PORT } else { '8000' }
if (-not $env:AI_MODULE_BASE_URL) { $env:AI_MODULE_BASE_URL = "http://localhost:$aiPort" }

# ---------- 이미 켜져 있는지 ----------
foreach ($used in @(@($port, 'SERVER_PORT'), @($aiPort, 'AI_SERVER_PORT'))) {
    if (Get-NetTCPConnection -LocalPort $used[0] -State Listen -ErrorAction SilentlyContinue) {
        Stop-WithMessage "$($used[0])번 포트를 이미 쓰고 있습니다. SalesBreeze가 켜져 있으면 stop.cmd로 끈 뒤 다시 실행하고, 다른 프로그램이면 .env의 $($used[1])를 바꾸세요."
    }
}

# ---------- 필요한 프로그램 ----------
Write-Step '필요한 프로그램 확인'
$java = if ($env:JAVA_HOME -and (Test-Path "$env:JAVA_HOME\bin\java.exe")) { "$env:JAVA_HOME\bin\java.exe" } else { (Get-Command java -ErrorAction SilentlyContinue).Source }
if (-not $java) { Stop-WithMessage 'Java가 없습니다. JDK 17 또는 21을 설치한 뒤 새 창에서 다시 실행하세요.' }
$javaInfo = (cmd /c "`"$java`" -XshowSettings:properties -version 2>&1") -join "`n"
$javaVersion = if ($javaInfo -match 'java\.specification\.version = (\d+)') { [int]$Matches[1] } else { 0 }
$javaHome = if ($javaInfo -match 'java\.home = (.+)') { $Matches[1].Trim() } else { '' }
if ($javaVersion -lt 17) { Stop-WithMessage "Java $javaVersion 은(는) 너무 오래됐습니다. JDK 17 또는 21을 설치하고 JAVA_HOME을 그 폴더로 정하세요." }
Write-Host "Java $javaVersion"

$jar = Join-Path $root 'backend\build\libs\salesbreeze.jar'
$page = Join-Path $root 'frontend\dist\index.html'
$venvPython = Join-Path $root 'ai-module\.venv\Scripts\python.exe'

# ---------- 설치·빌드 (처음 또는 -Rebuild) ----------
if ($Rebuild -or -not (Test-Path $page)) {
    Write-Step '화면 빌드'
    if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) { Stop-WithMessage 'Node.js가 없습니다. Node.js 22 LTS를 설치한 뒤 새 창에서 다시 실행하세요.' }
    Push-Location (Join-Path $root 'frontend')
    try {
        & npm.cmd ci --no-fund --no-audit
        if ($LASTEXITCODE -ne 0) { Stop-WithMessage '화면에 필요한 파일을 내려받지 못했습니다. 인터넷 연결과 위 메시지를 확인하세요.' }
        & npm.cmd run build
        if ($LASTEXITCODE -ne 0) { Stop-WithMessage '화면을 빌드하지 못했습니다. 위 메시지를 확인하세요.' }
    } finally { Pop-Location }
}
if ($Rebuild -or -not (Test-Path $jar)) {
    Write-Step '서버 빌드'
    if ($javaVersion -gt 24) { Stop-WithMessage "Java $javaVersion 로는 빌드할 수 없습니다. JDK 17 또는 21을 설치하고 JAVA_HOME을 그 폴더로 정하세요." }
    if (-not (Test-Path "$javaHome\bin\javac.exe")) { Stop-WithMessage '설치된 Java에 빌드 도구가 없습니다(JRE). JDK 17 또는 21을 설치하고 JAVA_HOME을 그 폴더로 정하세요.' }
    $env:JAVA_HOME = $javaHome
    Push-Location (Join-Path $root 'backend')
    try {
        & .\gradlew.bat bootJar --no-daemon --console=plain -q
        if ($LASTEXITCODE -ne 0) { Stop-WithMessage '서버를 빌드하지 못했습니다. 인터넷 연결과 위 메시지를 확인하세요.' }
    } finally { Pop-Location }
}
if ($Rebuild -or -not (Test-Path $venvPython)) {
    Write-Step 'AI 모듈 설치'
    if (-not (Test-Path $venvPython)) {
        $python = (Get-Command python -ErrorAction SilentlyContinue).Source
        $version = if ($python) { & $python -c "import sys; print(sys.version_info >= (3, 11))" } else { $null }
        if ($version -ne 'True') { Stop-WithMessage 'Python 3.11 이상이 없습니다. python.org에서 설치할 때 "Add python.exe to PATH"를 켜고, 새 창에서 다시 실행하세요.' }
        & $python -m venv (Join-Path $root 'ai-module\.venv')
        if ($LASTEXITCODE -ne 0) { Stop-WithMessage 'Python 가상환경을 만들지 못했습니다. 위 메시지를 확인하세요.' }
    }
    & $venvPython -m pip install --disable-pip-version-check -q -r (Join-Path $root 'ai-module\requirements.txt')
    if ($LASTEXITCODE -ne 0) {
        Stop-WithMessage 'AI 모듈에 필요한 파일을 내려받지 못했습니다. 인터넷 연결을 확인하고 start.cmd -Rebuild 로 다시 실행하세요.'
    }
}

# ---------- AI 모델 (없어도 켜지지만 회의록 정리가 되지 않는다) ----------
$provider = if ($env:LLM_PROVIDER) { $env:LLM_PROVIDER.ToLower() } else { 'ollama' }
if (-not $SkipModels -and $provider -ne 'server' -and $env:AI_ENGINE -ne 'rule') {
    Write-Step 'AI 모델 확인'
    $ollama = if ($env:OLLAMA_BASE_URL) { $env:OLLAMA_BASE_URL.TrimEnd('/') } else { 'http://localhost:11434' }
    $wanted = @(
        $(if ($env:OLLAMA_MODEL) { $env:OLLAMA_MODEL } else { 'qwen2.5:7b' }),
        $(if ($env:OLLAMA_MODEL_MINUTES) { $env:OLLAMA_MODEL_MINUTES } else { 'gemma4:e4b' }),
        $env:OLLAMA_MODEL_RESUME, $env:OLLAMA_MODEL_TASK_TYPE
    ) | Where-Object { $_ } | Select-Object -Unique
    try {
        $installed = @((Invoke-RestMethod "$ollama/api/tags" -TimeoutSec 10).models.name)
        $missing = @($wanted | Where-Object { $installed -notcontains $_ -and $installed -notcontains "${_}:latest" })
        Write-Host "쓰는 모델: $($wanted -join ', ')"
        foreach ($model in $missing) {
            if (Get-Command ollama -ErrorAction SilentlyContinue) {
                Write-Host "$model 모델을 내려받습니다. 크기가 몇 GB라 오래 걸릴 수 있습니다."
                $env:OLLAMA_HOST = $ollama
                & ollama pull $model
                if ($LASTEXITCODE -ne 0) { Write-Warning "$model 모델을 받지 못했습니다. 모델 이름과 인터넷 연결을 확인하세요." }
            } else {
                Write-Warning "$ollama 에 $model 모델이 없습니다. 그 서버에서 'ollama pull $model'을 실행하세요."
            }
        }
    } catch {
        Write-Warning "Ollama($ollama)에 연결하지 못했습니다. Ollama를 켜지 않으면 회의록 정리와 AI 분석이 되지 않습니다."
    }
}

# ---------- 켜기 ----------
New-Item -ItemType Directory -Force $logDir, $runDir | Out-Null

function Start-App($name, $file, $arguments, $folder, $url, $seconds, $mainLog) {
    Write-Step "$name 켜는 중"
    $out = Join-Path $logDir "$name.log"
    $err = Join-Path $logDir "$name.error.log"
    $before = if ($mainLog -and (Test-Path $mainLog)) { @(Get-Content $mainLog).Count } else { 0 }
    $process = Start-Process -FilePath $file -ArgumentList $arguments -WorkingDirectory $folder -WindowStyle Hidden `
        -RedirectStandardOutput $out -RedirectStandardError $err -PassThru
    Set-Content -Path (Join-Path $runDir "$name.pid") -Value $process.Id -Encoding ascii
    $limit = (Get-Date).AddSeconds($seconds)
    while ((Get-Date) -lt $limit -and -not $process.HasExited) {
        try { Invoke-WebRequest $url -UseBasicParsing -TimeoutSec 5 | Out-Null; Write-Host '켜졌습니다.'; return } catch { Start-Sleep -Seconds 2 }
    }
    $lines = foreach ($log in $mainLog, $out, $err) {
        if ($log -and (Test-Path $log)) { Get-Content $log -Encoding UTF8 | Select-Object -Skip $(if ($log -eq $mainLog) { $before } else { 0 }) }
    }
    $text = $lines -join "`n"
    $reason = switch -Regex ($text) {
        'Access denied for user' { 'MySQL 계정이나 비밀번호가 맞지 않습니다. .env의 SPRING_DATASOURCE_USERNAME, SPRING_DATASOURCE_PASSWORD를 확인하세요.'; break }
        'Communications link failure|Connection refused: connect' { 'MySQL에 연결할 수 없습니다. MySQL이 켜져 있는지, .env의 SPRING_DATASOURCE_URL 주소가 맞는지 확인하세요.'; break }
        '((?:JWT_SECRET|TOKEN_ENCRYPTION_KEY) 값이 [^\r\n]+)' { $Matches[1]; break }
    }
    if ($reason) { Write-Host "`n원인: $reason" -ForegroundColor Yellow }
    else { $lines | Where-Object { $_ -and $_ -notmatch '^\s+at |common frames omitted' } | Select-Object -Last 12 | ForEach-Object { Write-Host $_ -ForegroundColor DarkGray } }
    & (Join-Path $root 'stop.ps1') | Out-Null
    Stop-WithMessage "$name 을(를) 켜지 못했습니다. 위 내용과 logs 폴더를 확인하세요. (사용자 매뉴얼의 '문제가 생겼을 때' 참고)"
}

$env:PYTHONUTF8 = '1'
$env:PYTHONUNBUFFERED = '1'
Start-App 'ai-module' $venvPython '-m app.main' (Join-Path $root 'ai-module') "http://127.0.0.1:$aiPort/health" 90 $null

# 서버 기록은 프로그램이 날짜·크기로 나눠 30일 보관한다 (logback-spring.xml)
$backendLog = Join-Path $logDir 'backend.log'
$env:LOGGING_FILE_NAME = $backendLog
$env:LOGGING_LOGBACK_ROLLINGPOLICY_MAX_HISTORY = '30'
$env:SPRING_PROFILES_ACTIVE = 'file-log'
$env:LOGGING_THRESHOLD_CONSOLE = 'ERROR'
Start-App 'backend-start' $java "-Dfile.encoding=UTF-8 -jar `"$jar`"" (Join-Path $root 'backend') "http://127.0.0.1:$port/api/auth/options" 240 $backendLog

Write-Host "`nSalesBreeze가 켜졌습니다." -ForegroundColor Green
Write-Host "  이 PC      : http://localhost:$port"
$address = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway } | Select-Object -First 1
if ($address) { Write-Host "  다른 PC    : http://$($address.IPv4Address.IPAddress):$port  (Windows 방화벽에서 $port 번을 열어야 합니다)" }
Write-Host '  끄기       : stop.cmd'
Write-Host '  이 창은 닫아도 됩니다.'
if (-not $NoBrowser) { Start-Process "http://localhost:$port" }
