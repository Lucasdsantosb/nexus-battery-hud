$ErrorActionPreference = 'Stop'
try {
    $scripts = [IO.Path]::GetFullPath("$PSScriptRoot\..\..\..\scripts")
    $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    $bytes = [IO.File]::ReadAllBytes("$scripts\toggle-network.ps1")
    $worker = [Convert]::ToBase64String($bytes)
    $install = [IO.File]::ReadAllText("$scripts\install-network.ps1")
    $payload = '$clientSid = ''' + $sid + '''' + [Environment]::NewLine +
        '$worker64 = ''' + $worker + '''' + [Environment]::NewLine + $install
    $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($payload))
    $child = Start-Process -FilePath "$PSHOME\powershell.exe" -Verb RunAs -PassThru -Wait -WindowStyle Hidden -WorkingDirectory $PSHOME -ArgumentList @(
        '-NoProfile', '-NonInteractive', '-EncodedCommand', $encoded)
    exit $child.ExitCode
} catch {
    $e = $_.Exception
    while ($e) {
        if ($e.NativeErrorCode -eq 1223 -or ($e.HResult -band 65535) -eq 1223) { exit 1223 }
        $e = $e.InnerException
    }
    exit 1
}
