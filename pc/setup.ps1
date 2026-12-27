$ErrorActionPreference = "Stop"
$installRoot = Join-Path $HOME ".meeting-notes-pc"
$python = Join-Path $installRoot "venv\Scripts\python.exe"
$env:UV_PYTHON_INSTALL_DIR = Join-Path $installRoot "python"
$env:UV_CACHE_DIR = Join-Path $installRoot "cache"
$env:HF_HUB_DISABLE_TELEMETRY = "1"
$voices = Join-Path $installRoot "models\voices"
$whisper = Join-Path $installRoot "models\whisper-turbo"
$voiceModels = "https://huggingface.co/daniel-g-c/scriba-models/resolve/defe86adf9df365e3ebd70943e5608147d40fe8b"
$voiceFiles = @{
    "segmentation.onnx" = "7685bc5f1e4511cba0184c9eb54e47848e871408f6d18fadf9811b9abc8941dd"
    "embedding.onnx" = "de40fb83e3378845941a5dc6ee4a59776ec58649f8c2ebbb7c82131561ac3f4a"
    "plda.npz" = "9b77bcd840692710dd3496f62ecfeed8d8e5f002fd991b785079b244eab7d255"
    "xvec_transform.npz" = "325f1ce8e48f7e55e9c8aa47e05d2766b7c48c4b25b8de8dd751e7a4cc5fbe8f"
}
$certificate = Join-Path $PSScriptRoot "..\app\certs\pc-ca.pem"

function Invoke-Step([scriptblock]$Command) {
    & $Command
    if ($LASTEXITCODE -ne 0) { throw "Step failed with exit code ${LASTEXITCODE}: $Command" }
}

New-Item -ItemType Directory -Force $voices, (Split-Path $certificate) | Out-Null
if (-not (Test-Path $python)) {
    Invoke-Step { uv venv --managed-python --python 3.12 (Join-Path $installRoot "venv") }
}
Invoke-Step { uv pip uninstall --python $python onnxruntime sherpa-onnx sherpa-onnx-core }
Invoke-Step { uv pip install --python $python -r (Join-Path $PSScriptRoot "requirements.txt") --overrides (Join-Path $PSScriptRoot "overrides.txt") }
foreach ($file in $voiceFiles.Keys) {
    $target = Join-Path $voices $file
    if (Test-Path $target) { continue }
    Invoke-Step { curl.exe -fsSL --retry 5 -o "$target.part" "$voiceModels/$file" }
    if ((Get-FileHash "$target.part" -Algorithm SHA256).Hash -ne $voiceFiles[$file]) { throw "$file does not match its checksum" }
    Move-Item "$target.part" $target
}
if (-not (Test-Path (Join-Path $whisper "model.bin"))) {
    Invoke-Step { & $python -I -c "import sys; from huggingface_hub import snapshot_download; snapshot_download('dropbox-dash/faster-whisper-large-v3-turbo', local_dir=sys.argv[1])" $whisper }
}
Push-Location $PSScriptRoot
try {
    Invoke-Step { & $python -m meeting_notes_pc.certificates }
} finally {
    Pop-Location
}
Copy-Item (Join-Path $installRoot "data\ca.pem") $certificate -Force
Write-Host "Ready. Open MeetingNotesPC.vbs to start."
