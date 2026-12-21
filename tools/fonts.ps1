# Meridiano: descarga las fuentes de Google (Figtree y Noto Sans SC) y las guarda en C:\Cloudflare\fonts
# para que los visitantes no se conecten a Google. Genera fonts\fonts.css con rutas locales.
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ProgressPreference = 'SilentlyContinue'
$site = 'C:\Cloudflare'
$out  = Join-Path $site 'fonts'
$ua   = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'
$utf8 = New-Object System.Text.UTF8Encoding($false)
if (-not (Test-Path $site)) { throw "No existe $site" }
New-Item -ItemType Directory -Force -Path $out | Out-Null
Get-ChildItem -Path $out -File -ErrorAction SilentlyContinue | Remove-Item -Force

$cssUrl = 'https://fonts.googleapis.com/css2?family=Figtree:wght@300;400;500;600;700;800&family=Noto+Sans+SC:wght@300;400;500;700&display=swap'
$r = Invoke-WebRequest -Uri $cssUrl -UserAgent $ua -UseBasicParsing
$css = $utf8.GetString($r.RawContentStream.ToArray())

$urls = [regex]::Matches($css, 'url\((https://fonts\.gstatic\.com/[^)]+)\)') | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique
if (-not $urls -or $urls.Count -eq 0) { throw 'Google no devolvio fuentes woff2' }
Write-Host ("Descargando {0} archivos de fuente..." -f $urls.Count)

$i = 0
foreach ($u in $urls) {
    $i++
    $leaf = ($u -split '/')[-1]
    if ($leaf -notmatch '\.woff2$') { $leaf = $leaf + '.woff2' }
    $local = ('{0:000}-{1}' -f $i, $leaf)
    Invoke-WebRequest -Uri $u -UserAgent $ua -UseBasicParsing -OutFile (Join-Path $out $local)
    $css = $css.Replace($u, '/fonts/' + $local)
}
[IO.File]::WriteAllText((Join-Path $out 'fonts.css'), $css, $utf8)

# Comprobacion
$bad = Select-String -Path (Join-Path $out 'fonts.css') -Pattern 'gstatic|googleapis' -SimpleMatch
if ($bad) { throw 'Quedan referencias a Google en fonts.css' }
$mb = (Get-ChildItem $out -Filter '*.woff2' | Measure-Object Length -Sum).Sum / 1MB
Write-Host ("OK: {0} fuentes, {1:N1} MB, y fonts\fonts.css" -f (Get-ChildItem $out -Filter '*.woff2').Count, $mb) -ForegroundColor Green
Write-Host 'Ahora arrastra la carpeta C:\Cloudflare a Workers & Pages y pulsa Ctrl+F5.'
