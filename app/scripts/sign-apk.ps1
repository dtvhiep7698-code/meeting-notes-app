param([Parameter(Mandatory)][string]$Apk, [Parameter(Mandatory)][string]$DebugKeystore)
$ErrorActionPreference = "Stop"
$folder = Join-Path $HOME ".meeting-notes-signing"
$keystore = Join-Path $folder "release.jks"
$password = Join-Path $folder "password.txt"
$lineage = Join-Path $folder "lineage.bin"
$java = Join-Path $env:JAVA_HOME "bin\java.exe"
$buildTools = Get-ChildItem (Join-Path $env:ANDROID_HOME "build-tools") -Directory | Sort-Object { [version]$_.Name } | Select-Object -Last 1
$apksigner = Join-Path $buildTools.FullName "lib\apksigner.jar"

function Invoke-Step([scriptblock]$Command) {
    & $Command
    if ($LASTEXITCODE -ne 0) { throw "Step failed with exit code ${LASTEXITCODE}: $Command" }
}

if (-not (Test-Path $keystore)) {
    if (Test-Path $lineage) { throw "$keystore is missing. Restore it from your backup, a new key cannot update the installed app." }
    New-Item -ItemType Directory -Force $folder | Out-Null
    Invoke-Step { icacls $folder /inheritance:r /grant:r "${env:USERNAME}:(OI)(CI)F" | Out-Null }
    $bytes = New-Object byte[] 32
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    [IO.File]::WriteAllText($password, [BitConverter]::ToString($bytes).Replace("-", ""))
    Invoke-Step { & (Join-Path $env:JAVA_HOME "bin\keytool.exe") -genkeypair -keystore $keystore -storetype PKCS12 -storepass:file $password -alias release -keyalg RSA -keysize 4096 -validity 10950 -dname "CN=Meeting Notes" }
}
$old = "--ks", $DebugKeystore, "--ks-pass", "pass:android"
$new = "--ks", $keystore, "--ks-pass", "file:$password"
if (-not (Test-Path $lineage)) {
    Invoke-Step { & $java -jar $apksigner rotate --out $lineage --old-signer @old --new-signer @new }
}
Invoke-Step { & $java -jar $apksigner sign --v4-signing-enabled false --lineage $lineage --rotation-min-sdk-version 28 @old --next-signer @new $Apk }
Invoke-Step { & $java -jar $apksigner verify --min-sdk-version 28 --print-certs $Apk }
