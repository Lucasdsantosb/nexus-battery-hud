# The one-time launcher supplies the requesting account SID and a snapshot of the worker.
$ErrorActionPreference = 'Stop'
$env:PSModulePath = "$PSHOME\Modules"
$folderCreated = $false
try {
    $sid = [Security.Principal.SecurityIdentifier]::new($clientSid).Value
    $scheduler = New-Object -ComObject 'Schedule.Service'
    $scheduler.Connect()
    $root = $scheduler.GetFolder('\')
    $taskName = 'NexusHub_ToggleNetwork'
    $definition = $scheduler.NewTask(0)
    $definition.RegistrationInfo.Description = 'NEXUS - controle local de Ethernet e Wi-Fi'
    $definition.Principal.UserId = 'S-1-5-18'
    $definition.Principal.LogonType = 5
    $definition.Principal.RunLevel = 1
    $definition.Settings.MultipleInstances = 2
    $definition.Settings.AllowDemandStart = $true
    $definition.Settings.DisallowStartIfOnBatteries = $false
    $definition.Settings.StopIfGoingOnBatteries = $false
    $definition.Settings.ExecutionTimeLimit = 'PT1M'

    $base = [Environment]::GetFolderPath('ProgramFiles')
    $folder = [IO.Path]::Combine($base, 'NexusHub.Network-' + [guid]::NewGuid().ToString('N'))
    $acl = [Security.AccessControl.DirectorySecurity]::new()
    $acl.SetSecurityDescriptorSddlForm("O:BAG:BAD:P(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;GRGX;;;$sid)(A;OICI;RC;;;OW)")
    [void][IO.Directory]::CreateDirectory($folder, $acl)
    $folderCreated = $true
    $worker = [IO.Path]::Combine($folder, 'toggle-network.ps1')
    [IO.File]::WriteAllBytes($worker, [Convert]::FromBase64String($worker64))
    $command = [IO.Path]::Combine($folder, 'network-command.json')
    [IO.File]::WriteAllBytes($command, [Text.Encoding]::ASCII.GetBytes('{}'.PadRight(4096)))
    [IO.File]::WriteAllText([IO.Path]::Combine($folder, 'network-response.json'), '{}')
    $fileAcl = [IO.File]::GetAccessControl($command)
    $fileAcl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new(
        [Security.Principal.SecurityIdentifier]::new($sid), 'WriteData,Synchronize', 'Allow'))
    [IO.File]::SetAccessControl($command, $fileAcl)

    $action = $definition.Actions.Create(0)
    $action.Path = "$PSHOME\powershell.exe"
    $action.Arguments = '-NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "' + $worker + '"'
    $action.WorkingDirectory = $folder
    $taskAcl = "O:BAG:BAD:P(A;;FA;;;SY)(A;;FA;;;BA)(A;;GRGX;;;$sid)(A;;RC;;;OW)"
    # TASK_CREATE (2) avoids overwriting another installation with this machine-wide name.
    [void]$root.RegisterTaskDefinition($taskName, $definition, 2, 'S-1-5-18', $null, 5, $taskAcl)
} catch {
    if ($folderCreated) { [IO.Directory]::Delete($folder, $true) }
    if (($_.Exception.HResult -band 65535) -eq 183) { exit 183 }
    exit 1
}
