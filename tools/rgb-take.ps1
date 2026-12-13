# Run with PowerShell 7. The worker and model must already be installed.
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidateSet('vesper','guard','knight','king','recoil','archer')]
    [string] $Take,
    [string] $RgbRoot = $env:RGB_MOCAP_HOME,
    [string] $ResultDir,
    [switch] $CheckOnly
)
$ErrorActionPreference = 'Stop'
$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$Take = $Take.ToLowerInvariant()
$manifest = Get-Content -LiteralPath "$project/art/mocap/takes.json" -Raw -Encoding utf8 | ConvertFrom-Json
$range = $manifest.takes.$Take
$localRoot = Join-Path $project '.checks/gemx-home.txt'
if (!$RgbRoot -and (Test-Path -LiteralPath $localRoot)) {
    $RgbRoot = (Get-Content -LiteralPath $localRoot -Raw -Encoding utf8).Trim()
}
if (!$RgbRoot) { throw 'Supply -RgbRoot or set RGB_MOCAP_HOME to the GEM-X installation folder.' }
$base = (Resolve-Path -LiteralPath $RgbRoot).Path
$generation = (Get-Content -LiteralPath "$base/.setup/gemx-runtime.json" -Raw | ConvertFrom-Json).generation
$python = (Resolve-Path -LiteralPath "$base/runtime_gemx/$generation/Scripts/python.exe").Path
$worker = (Resolve-Path -LiteralPath "$base/gemx_worker_boot.py").Path
$inputDir = if ($Take -eq 'archer') { "$project/art/archer/comparison" } else { "$project/art/mocap/$Take" }
$video = (Resolve-Path -LiteralPath "$inputDir/Flow.mp4").Path
if ($CheckOnly) {
    & $python -I -B -X utf8 -c "import numpy,sys; print(sys.version, 'numpy',numpy.__version__)"
    if ($LASTEXITCODE -ne 0) { throw 'GEM-X Python check failed.' }
    Write-Output "$Take $video ($($range.start) to $($range.end)s)"
    return
}
if (!$ResultDir) {
    # A new job each time. The worker consumes and removes request.json.
    $work = Join-Path "$project/.checks/Takes/$Take" ([guid]::NewGuid().ToString('N'))
    [void][IO.Directory]::CreateDirectory($work)
    $request = Join-Path $work 'request.json'
    $job = @{
        version = 1
        root = $work
        video = $video
        start = $range.start
        end = $range.end
        gemx_options = @{ smoothing = 'normal' }
        correct = $false
    }
    [IO.File]::WriteAllText($request, ($job | ConvertTo-Json -Depth 5), [Text.UTF8Encoding]::new($false))
    & $python -I -B -X utf8 -u $worker gemx_reconstruct --request $request
    if ($LASTEXITCODE -ne 0) { throw "Failed GEM-X capture in $work" }
    $results = @(Get-Item -Path "$work/gemx/results/*/soma-world.npy")
    if ($results.Count -ne 1) { throw "Expected one GEM-X result in $work" }
    $ResultDir = $results[0].DirectoryName
}
& $python -I -B -X utf8 "$project/tools/archer-soma.py" $ResultDir $Take
if ($LASTEXITCODE -ne 0) { throw "Could not extract Native77 take from $ResultDir" }
