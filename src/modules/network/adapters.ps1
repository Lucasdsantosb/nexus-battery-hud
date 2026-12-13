param([Guid] $AdapterId, [ValidateSet('enable','disable')] [string] $Operation)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
try {
    $adapters = @(Get-NetAdapter -Physical)
    if ($Operation) {
        $target = @($adapters | Where-Object { [Guid]$_.InterfaceGuid -eq $AdapterId })
        if ($target.Count -ne 1) { throw 'ADAPTER_NOT_FOUND' }
        if ($Operation -eq 'enable') {
            $target[0] | Enable-NetAdapter -Confirm:$false
        } else {
            $target[0] | Disable-NetAdapter -Confirm:$false
        }
        $adapters = @(Get-NetAdapter -Physical)
    }
    $items = @($adapters | ForEach-Object {
        [pscustomobject]@{
            id = ([Guid]$_.InterfaceGuid).ToString()
            name = $_.Name
            enabled = ($_.AdminStatus -eq 'Up')
            connected = ($_.Status -eq 'Up')
        }
    })
    ConvertTo-Json -InputObject $items -Compress
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
}
