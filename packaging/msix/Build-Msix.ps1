# Run on Windows with the Windows SDK. Pass the three exact Partner Center
# identity values for submissions. The defaults build a CI-only identity.
[CmdletBinding()]
param(
    [string] $Executable = "$PSScriptRoot/../../src-tauri/target/release/lanepin.exe",
    [string] $OutputPath = "$PSScriptRoot/../../src-tauri/target/msix/LanePin_0.4.1.0_x64.msix",
    [string] $IdentityName = "LanePin.CI",
    [string] $Publisher = "CN=LanePin CI",
    [string] $PublisherDisplayName = "LanePin CI",
    [string] $MakeAppx
)

$ErrorActionPreference = "Stop"
$exePath = (Resolve-Path -LiteralPath $Executable).Path
$outputFile = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputPath)
if (-not $MakeAppx) {
    $sdkBin = Join-Path ${env:ProgramFiles(x86)} "Windows Kits/10/bin"
    $sdk = Get-ChildItem -LiteralPath $sdkBin -Directory |
        Where-Object { $_.Name -as [version] -and (Test-Path -LiteralPath (Join-Path $_.FullName "x64/makeappx.exe")) } |
        Sort-Object { [version] $_.Name } -Descending |
        Select-Object -First 1
    if (-not $sdk) {
        throw "Windows SDK makeappx.exe could not be found. Pass -MakeAppx to use a custom SDK path."
    }
    $MakeAppx = Join-Path $sdk.FullName "x64/makeappx.exe"
}

$stage = [System.IO.Directory]::CreateDirectory(
    (Join-Path ([System.IO.Path]::GetTempPath()) "lanepin-msix-$([guid]::NewGuid())")
)
try {
    $assets = $stage.CreateSubdirectory("Assets")
    Copy-Item -LiteralPath $exePath -Destination (Join-Path $stage.FullName "lanepin.exe")

    $manifest = [xml] (Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot "AppxManifest.xml"))
    $manifest.Package.Identity.SetAttribute("Name", $IdentityName)
    $manifest.Package.Identity.SetAttribute("Publisher", $Publisher)
    $manifest.Package.Properties.PublisherDisplayName = $PublisherDisplayName
    $manifest.Save((Join-Path $stage.FullName "AppxManifest.xml"))

    Add-Type -AssemblyName System.Drawing
    $source = [System.Drawing.Image]::FromFile((Resolve-Path -LiteralPath "$PSScriptRoot/../../src-tauri/icons/128x128@2x.png").Path)
    try {
        $logos = @{ "Square44x44Logo.png" = 44; "Square150x150Logo.png" = 150; "StoreLogo.png" = 50 }
        foreach ($logo in $logos.GetEnumerator()) {
            $bitmap = [System.Drawing.Bitmap]::new($logo.Value, $logo.Value)
            try {
                $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
                try {
                    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
                    $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
                    $graphics.DrawImage($source, 0, 0, $logo.Value, $logo.Value)
                } finally {
                    $graphics.Dispose()
                }
                $bitmap.Save((Join-Path $assets.FullName $logo.Key), [System.Drawing.Imaging.ImageFormat]::Png)
            } finally {
                $bitmap.Dispose()
            }
        }
    } finally {
        $source.Dispose()
    }

    [System.IO.Directory]::CreateDirectory([System.IO.Path]::GetDirectoryName($outputFile)) | Out-Null
    & $MakeAppx pack /d $stage.FullName /p $outputFile /h SHA256 /o
    if ($LASTEXITCODE -ne 0) {
        throw "MakeAppx failed with exit code $LASTEXITCODE."
    }
    Get-FileHash -LiteralPath $outputFile -Algorithm SHA256
} finally {
    $stage.Delete($true)
}
