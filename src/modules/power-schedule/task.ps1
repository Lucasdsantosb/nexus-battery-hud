param([ValidateSet('read','schedule','cancel')]$Mode, [long]$Timestamp)
$ErrorActionPreference = 'Stop'
$service = New-Object -ComObject Schedule.Service
$service.Connect()
$root = $service.GetFolder('\')
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$name = "NexusHub_Shutdown_$sid"
$program = [IO.Path]::Combine([Environment]::SystemDirectory, 'shutdown.exe')
$marker = 'NEXUS automatic shutdown v1'

function Get-NexusDeadline {
    try { $task = $root.GetTask($name) }
    catch {
        if ($_.Exception.HResult -eq -2147024894) { return 0 }
        throw
    }
    $spec = $task.Definition
    if ($spec.RegistrationInfo.Description -ne $marker -or $spec.Actions.Count -ne 1 -or
        $spec.Actions.Item(1).Path -ne $program -or $spec.Actions.Item(1).Arguments -ne '/s /t 0' -or
        $spec.Triggers.Count -ne 1 -or $spec.Triggers.Item(1).Type -ne 1) { throw 'TASK_CONFLICT' }
    $deadline = [DateTimeOffset]::Parse($spec.Triggers.Item(1).StartBoundary).ToUnixTimeSeconds()
    if (!$task.Enabled -or !$spec.Triggers.Item(1).Enabled -or $deadline -le [DateTimeOffset]::Now.ToUnixTimeSeconds()) { return 0 }
    return $deadline
}

$current = Get-NexusDeadline
if ($Mode -eq 'cancel' -and $current) {
    if ($current -ne $Timestamp) { throw 'STALE' }
    $root.DeleteTask($name, 0)
} elseif ($Mode -eq 'schedule') {
    $delta = $Timestamp - [DateTimeOffset]::Now.ToUnixTimeSeconds()
    if ($current -or $delta -lt 2 -or $delta -gt 90000) { throw 'INVALID_TIME' }
    $target = [DateTimeOffset]::FromUnixTimeSeconds($Timestamp).LocalDateTime
    $spec = $service.NewTask(0)
    $spec.RegistrationInfo.Description = $marker
    $spec.Principal.UserId = $sid
    $spec.Principal.LogonType = 3
    $spec.Settings.DisallowStartIfOnBatteries = $false
    $spec.Settings.StopIfGoingOnBatteries = $false
    $spec.Settings.StartWhenAvailable = $false
    $spec.Settings.AllowDemandStart = $false
    $spec.Settings.WakeToRun = $true
    $spec.Settings.DeleteExpiredTaskAfter = 'PT1M'
    $trigger = $spec.Triggers.Create(1)
    $trigger.StartBoundary = $target.ToString('yyyy-MM-ddTHH:mm:ss')
    $trigger.EndBoundary = $target.AddMinutes(2).ToString('yyyy-MM-ddTHH:mm:ss')
    $action = $spec.Actions.Create(0)
    $action.Path = $program
    $action.Arguments = '/s /t 0'
    [void]$root.RegisterTaskDefinition($name, $spec, 6, $sid, $null, 3)
}
Get-NexusDeadline
