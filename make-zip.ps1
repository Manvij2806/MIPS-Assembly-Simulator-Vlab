$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

$OutZip = Join-Path $PSScriptRoot "mips-vlab.zip"
if (Test-Path $OutZip) {
    Remove-Item $OutZip -Force
}

$Items = @(
    "index.html", "theory.html", "pretest.html", "procedure.html", "simulation.html",
    "posttest.html", "references.html", "contributors.html", "feedback.html",
    "css", "js", "assets", "tests", "docs",
    "README.md", "vercel.json", "make-zip.sh", "make-zip.ps1"
)

$Paths = $Items | ForEach-Object { Join-Path $PSScriptRoot $_ }
Compress-Archive -Path $Paths -DestinationPath $OutZip -Force
Write-Host "Created $OutZip successfully."
