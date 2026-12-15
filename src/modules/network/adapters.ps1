param([guid]$AdapterId, [string]$AdapterName64, [ValidateSet('enable','disable')][string]$Operation)
$ErrorActionPreference = 'Stop'
$utf8 = [Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = $utf8
$taskName = 'NexusHub_ToggleNetwork'
$schtasks = [IO.Path]::Combine([Environment]::SystemDirectory, 'schtasks.exe')

function Read-Adapters {
    Get-NetAdapter -Physical | Where-Object { $_.InterfaceType -in 6,71 } | ForEach-Object {
        [pscustomobject]@{
            id = ([guid]$_.InterfaceGuid).ToString()
            name = $_.Name
            enabled = ($_.AdminStatus -eq 'Up')
            connected = ($_.Status -eq 'Up')
        }
    }
}

function Read-Setup {
    $scheduler = New-Object -ComObject 'Schedule.Service'
    $scheduler.Connect()
    try {
        $task = $scheduler.GetFolder('\').GetTask($taskName)
    } catch {
        if (($_.Exception.HResult -band 65535) -eq 2) { return @{ status = 'missing' } }
        if (($_.Exception.HResult -band 65535) -eq 5) { return @{ status = 'unavailable' } }
        throw
    }
    $definition = $task.Definition
    $action = $definition.Actions.Item(1)
    $folder = $action.WorkingDirectory
    $base = [Environment]::GetFolderPath('ProgramFiles')
    $principal = $definition.Principal.UserId
    if ($principal -and $principal -notlike 'S-1-*') {
        try { $principal = [Security.Principal.NTAccount]::new($principal).Translate([Security.Principal.SecurityIdentifier]).Value }
        catch { return @{ status = 'unavailable' } }
    }
    if (!$task.Enabled -or $definition.Actions.Count -ne 1 -or $action.Type -ne 0 -or
        !$folder -or [IO.Path]::GetDirectoryName($folder) -ine $base -or
        [IO.Path]::GetFileName($folder) -notmatch '^NexusHub\.Network-[a-f0-9]{32}$' -or
        $action.Path -ine "$PSHOME\powershell.exe" -or $definition.Principal.RunLevel -ne 1 -or
        $definition.Principal.LogonType -ne 5 -or $principal -ne 'S-1-5-18' -or
        $action.Arguments -ine ('-NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "' + $folder + '\toggle-network.ps1"')) {
        return @{ status = 'unavailable' }
    }
    if (!$Operation) {
        & $schtasks /Query /TN $taskName | Out-Null
        if ($LASTEXITCODE -ne 0) { return @{ status = 'unavailable' } }
    }
    if (![IO.File]::Exists("$folder\toggle-network.ps1") -or
        ![IO.File]::Exists("$folder\network-response.json")) { return @{ status = 'unavailable' } }
    if (!$Operation) {
        try {
            $access = Open-Command $folder
            $access.Dispose()
        } catch { return @{ status = 'unavailable' } }
    }
    return @{ status = 'ready'; folder = $folder; running = ($task.State -in 2,4) }
}

function Open-Command($folder) {
    return [IO.FileStream]::new("$folder\network-command.json", [IO.FileMode]::Open,
        [Security.AccessControl.FileSystemRights]::WriteData, [IO.FileShare]::ReadWrite, 4096, [IO.FileOptions]::None)
}

function Invoke-Toggle($folder, $nic) {
    $rid = [guid]::NewGuid().ToString()
    $request = @{ requestId = $rid; adapterId = $nic.id; adapterName = $nic.name; action = $Operation
        issuedAt = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() }
    $record = $utf8.GetBytes((ConvertTo-Json $request -Compress))
    if ($record.Length -gt 4096) { throw 'INVALID_COMMAND' }
    $buffer = [Text.Encoding]::ASCII.GetBytes(' '.PadRight(4096))
    $record.CopyTo($buffer, 0)
    $stream = Open-Command $folder
    try { $stream.Write($buffer, 0, 4096); $stream.Flush($true) } finally { $stream.Dispose() }
    & $schtasks /Run /TN $taskName | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'TASK_FAILED' }
    $timer = [Diagnostics.Stopwatch]::StartNew()
    # Load the provider while the task is running, before the final status check.
    Import-Module "$PSHOME\Modules\NetAdapter\NetAdapter.psd1"
    while ($timer.Elapsed.TotalSeconds -lt 45) {
        $file = [IO.File]::Open("$folder\network-response.json", 'Open', 'Read', 'ReadWrite,Delete')
        try {
            $reader = [IO.StreamReader]::new($file, $utf8)
            $result = ConvertFrom-Json -InputObject ($reader.ReadToEnd())
        } finally { $file.Dispose() }
        if ($result.requestId -ne $rid) {
            Start-Sleep -Milliseconds 75
            continue
        }
        if (!$result.ok) { throw $result.code }
        return
    }
    throw 'TASK_TIMEOUT'
}

try {
    $setup = Read-Setup
    if ($Operation) {
        if ($setup.status -ne 'ready') { throw 'SETUP_REQUIRED' }
        if ($setup.running) { throw 'TASK_BUSY' }
        # The protected worker checks both GUID and name against live physical adapters.
        if (!$AdapterName64) { throw 'ADAPTER_NOT_FOUND' }
        $nic = @{ id = $AdapterId.ToString(); name = $utf8.GetString([Convert]::FromBase64String($AdapterName64)) }
        Invoke-Toggle $setup.folder $nic
        $timer = [Diagnostics.Stopwatch]::StartNew()
        do {
            $items = @(Read-Adapters)
            $changed = @($items | Where-Object { $_.id -eq $nic.id -and $_.enabled -eq ($Operation -eq 'enable') })
            if ($changed.Count -eq 1) { break }
            Start-Sleep -Milliseconds 250
        } while ($timer.Elapsed.TotalSeconds -lt 8)
        if (!$changed.Count) { throw 'STATE_TIMEOUT' }
    } else {
        $items = @(Read-Adapters)
    }
    ConvertTo-Json -InputObject @{ setup = $setup.status; adapters = $items } -Depth 3 -Compress
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
}
