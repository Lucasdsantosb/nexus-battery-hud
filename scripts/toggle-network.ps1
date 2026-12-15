# Fixed, on-demand Task Scheduler entry point. All files are in the protected install directory.
$ErrorActionPreference = 'Stop'
$env:PSModulePath = "$PSHOME\Modules"
$utf8 = [Text.UTF8Encoding]::new($false, $true)
$response = [IO.Path]::Combine($PSScriptRoot, 'network-response.json')
$requestId = $null
try {
    $command = [IO.Path]::Combine($PSScriptRoot, 'network-command.json')
    $stream = [IO.File]::Open($command, 'Open', 'Read', 'Read')
    try {
        if ($stream.Length -ne 4096) { throw 'INVALID_COMMAND' }
        $reader = [IO.BinaryReader]::new($stream)
        $bytes = $reader.ReadBytes(4096)
    } finally { $stream.Dispose() }
    $request = ConvertFrom-Json -InputObject ($utf8.GetString($bytes))
    $requestId = ([guid]::ParseExact($request.requestId, 'D')).ToString()
    $previous = ConvertFrom-Json -InputObject ([IO.File]::ReadAllText($response))
    if ($previous.requestId -eq $requestId) { exit 0 }

    $code = 'INVALID_COMMAND'
    $age = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() - [long]$request.issuedAt
    if ($age -lt -5 -or $age -gt 40 -or $request.action -cnotin @('enable','disable') -or
        $request.adapterName -isnot [string] -or $request.adapterName.Length -gt 256) { throw $code }
    $guid = [guid]::ParseExact($request.adapterId, 'D')
    Import-Module "$PSHOME\Modules\NetAdapter\NetAdapter.psd1"
    $code = 'ADAPTER_NOT_FOUND'
    $matchesById = @(Get-NetAdapter -Physical | Where-Object {
        $_.InterfaceType -in 6,71 -and [guid]$_.InterfaceGuid -eq $guid -and $_.Name -ceq $request.adapterName
    })
    if ($matchesById.Count -ne 1) { throw $code }
    $nic = $matchesById[0]
    $enable = $request.action -ceq 'enable'
    $code = 'ADAPTER_FAILED'
    if (($nic.AdminStatus -eq 'Up') -ne $enable) {
        if ($enable) { Enable-NetAdapter -InputObject $nic -Confirm:$false }
        else { Disable-NetAdapter -InputObject $nic -Confirm:$false }
    }
    $result = @{ requestId = $requestId; ok = $true }
} catch {
    if (!$requestId) { exit 1 }
    $result = @{ requestId = $requestId; ok = $false; code = $code }
}
# Atomic publication so readers cannot observe a partial response.
$temp = [IO.Path]::Combine($PSScriptRoot, 'network-response.tmp')
[IO.File]::WriteAllText($temp, (ConvertTo-Json $result -Compress), $utf8)
[IO.File]::Replace($temp, $response, [System.Management.Automation.Language.NullString]::Value)
