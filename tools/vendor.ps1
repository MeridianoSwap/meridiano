# Meridiano: descarga el SDK de Circle (Bridge Kit + adaptador) y Solana web3.js y los guarda en C:\Cloudflare\vendor
# con versiones fijas. La web los cargará desde tu propio dominio en lugar de esm.sh.
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ProgressPreference = 'SilentlyContinue'
$site = 'C:\Cloudflare'
$final = Join-Path $site 'vendor'
$out  = Join-Path $site 'vendor_new'
$base = 'https://esm.sh'
$ua   = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'
$utf8 = New-Object System.Text.UTF8Encoding($false)

if (-not (Test-Path $site)) { throw "No existe $site" }
if (Test-Path $out) { Remove-Item -Recurse -Force $out }
New-Item -ItemType Directory -Force -Path $out | Out-Null

# Versiones: Bridge Kit fijado a 1.15.2 (el de la web); adaptador y Solana: la ultima publicada en npm / la 1.98.0 que ya usaba la web
$adapterVer = (Invoke-RestMethod -Uri 'https://registry.npmjs.org/@circle-fin%2Fadapter-viem-v2/latest' -UserAgent $ua).version
$kitVer = '1.15.2'
$solVer = '1.98.0'
Write-Host "Versiones: bridge-kit $kitVer | adapter-viem-v2 $adapterVer | solana web3.js $solVer"

$script:map   = @{}
$script:queue = New-Object System.Collections.Queue
$script:count = 0

function Add-Module([string]$path, [string]$fixedName) {
    if ($script:map.ContainsKey($path)) { return $script:map[$path] }
    if ($fixedName) { $name = $fixedName } else { $script:count++; $name = 'm' + $script:count.ToString('0000') + '.js' }
    $script:map[$path] = $name
    $script:queue.Enqueue($path)
    return $name
}

$entries = @(
    @{ path = "/@circle-fin/bridge-kit@$kitVer`?target=es2022";        name = 'bridge-kit.js' },
    @{ path = "/@circle-fin/adapter-viem-v2@$adapterVer`?target=es2022"; name = 'adapter-viem-v2.js' },
    @{ path = "/@solana/web3.js@$solVer`?target=es2022";                name = 'solana-web3.js' },
    @{ path = "/@walletconnect/ethereum-provider@2.17.0`?target=es2022"; name = 'walletconnect.js' }
)
foreach ($e in $entries) { [void](Add-Module $e.path $e.name) }

# from "/x", from'/x', import "/x", import("/x"), export * from "/x"
$rx = [regex]'(?<pre>(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*))(?<q>["''])(?<p>/(?!/)[^"'']+)\k<q>'
$ev = [System.Text.RegularExpressions.MatchEvaluator]{
    param($m)
    $loc = Add-Module $m.Groups['p'].Value $null
    return $m.Groups['pre'].Value + $m.Groups['q'].Value + './' + $loc + $m.Groups['q'].Value
}

$total = 0L
while ($script:queue.Count -gt 0) {
    $p = $script:queue.Dequeue()
    $name = $script:map[$p]
    $r = Invoke-WebRequest -Uri ($base + $p) -UserAgent $ua -UseBasicParsing
    $text = $utf8.GetString($r.RawContentStream.ToArray())
    $text = $rx.Replace($text, $ev)
    [IO.File]::WriteAllText((Join-Path $out $name), $text, $utf8)
    $total += $text.Length
    Write-Host ("  {0,-22} {1,9:N0} bytes   <- {2}" -f $name, $text.Length, $p)
}

# Comprobacion: todo lo que se importa en local existe
$missing = @()
foreach ($f in Get-ChildItem -Path $out -Filter '*.js') {
    $t = [IO.File]::ReadAllText($f.FullName, $utf8)
    foreach ($m in [regex]::Matches($t, '["'']\./(m\d{4}\.js)["'']')) {
        if (-not (Test-Path (Join-Path $out $m.Groups[1].Value))) { $missing += $m.Groups[1].Value }
    }
}
if ($missing.Count -gt 0) { throw ("Faltan modulos: " + ($missing -join ', ')) }
foreach ($n in 'bridge-kit.js','adapter-viem-v2.js','solana-web3.js','walletconnect.js') {
    if (-not (Test-Path (Join-Path $out $n))) { throw "Falta $n" }
}

# Registro de versiones y huellas
$lines = @("bridge-kit $kitVer", "adapter-viem-v2 $adapterVer", "solana web3.js $solVer", "walletconnect ethereum-provider 2.17.0", "Generado: $(Get-Date -Format s)", '')
foreach ($f in Get-ChildItem -Path $out -Filter '*.js' | Sort-Object Name) { $lines += ((Get-FileHash $f.FullName -Algorithm SHA256).Hash.ToLower() + '  ' + $f.Name) }
[IO.File]::WriteAllLines((Join-Path $out 'VERSIONS.txt'), $lines, $utf8)

if (Test-Path $final) { Remove-Item -Recurse -Force $final }
Rename-Item -Path $out -NewName 'vendor'
Write-Host ''
Write-Host ("OK: {0} archivos, {1:N1} MB en {2}" -f (Get-ChildItem $final -Filter "*.js").Count, ($total / 1MB), $final) -ForegroundColor Green
Write-Host 'Ahora arrastra la carpeta C:\Cloudflare a Workers & Pages y pulsa Ctrl+F5.'
