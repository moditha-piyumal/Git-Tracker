$ErrorActionPreference = 'Stop'
$identity = [System.Security.Principal.WindowsIdentity]::GetCurrent()
$name = 'Git Tracker v2 Daily - ' + $env:USERNAME
$marker = 'Git Tracker v2 daily tracking for ' + $identity.User.Value
$service = New-Object -ComObject Schedule.Service
$service.Connect()
$folder = $service.GetFolder('\')
$task = $null
try {
    $task = $folder.GetTask($name)
} catch {
    if ($_.Exception.HResult -ne -2147024894) { throw }
}
if ($task -and $task.Definition.RegistrationInfo.Description -ne $marker) {
    throw 'An unrelated task uses this name.'
}

if ($task -and $env:GT_MODE -eq 'remove') {
    $actions = $task.Definition.Actions
    if ($actions.Count -eq 1 -and $actions.Item(1).Path -eq $env:GT_EXE -and
        $actions.Item(1).Arguments -eq '--scheduled') {
        $folder.DeleteTask($name, 0)
        $task = $null
    }
}

if ($env:GT_MODE -in 'save', 'install') {
    if ($task -and $env:GT_MODE -eq 'install') {
        $triggers = $task.Definition.Triggers
        if ($triggers.Count -ne 1 -or $triggers.Item(1).Type -ne 2 -or $triggers.Item(1).DaysInterval -ne 1) {
            throw 'Unexpected daily trigger.'
        }
        $env:GT_TIME = $triggers.Item(1).StartBoundary.Substring(11, 5)
        $env:GT_ENABLED = if ($task.Enabled -and $triggers.Item(1).Enabled) { 'yes' } else { 'no' }
    }
    $time = [datetime]::ParseExact($env:GT_TIME, 'HH:mm', [cultureinfo]::InvariantCulture)
    $first = [datetime]::Today.Add($time.TimeOfDay)
    if ($first -le [datetime]::Now) { $first = $first.AddDays(1) }
    if (!(Test-Path -LiteralPath $env:GT_EXE -PathType Leaf) -or ($env:GT_ENTRY -and !(Test-Path -LiteralPath $env:GT_ENTRY -PathType Leaf))) {
        throw 'Tracking executable or entry point missing.'
    }
    $definition = $service.NewTask(0)
    $definition.RegistrationInfo.Description = $marker
    $definition.Principal.UserId = $identity.User.Value
    $definition.Principal.LogonType = 3  # Interactive token
    $definition.Principal.RunLevel = 0  # Standard user
    $options = $definition.Settings
    $options.StartWhenAvailable = $true
    $options.MultipleInstances = 2  # Ignore a duplicate while running
    $options.DisallowStartIfOnBatteries = $false
    $options.StopIfGoingOnBatteries = $false
    $options.WakeToRun = $false
    $options.ExecutionTimeLimit = 'PT1H'
    $options.Enabled = $env:GT_ENABLED -eq 'yes'
    $trigger = $definition.Triggers.Create(2) # Daily calendar trigger
    $trigger.StartBoundary = $first.ToString('yyyy-MM-ddTHH:mm:ss', [cultureinfo]::InvariantCulture)
    $trigger.DaysInterval = 1
    $action = $definition.Actions.Create(0)
    $action.Path = $env:GT_EXE
    if ($env:GT_ENTRY) {
        $action.Arguments = '"' + $env:GT_ENTRY + '"'
        $action.WorkingDirectory = Split-Path -Parent $env:GT_ENTRY
    } else {
        $action.Arguments = '--scheduled'
        $action.WorkingDirectory = Split-Path -Parent $env:GT_EXE
    }
    $flags = if ($task) { 4 } else { 2 } # Update an owned task or create a new one
    $null = $folder.RegisterTaskDefinition($name, $definition, $flags, $identity.User.Value, $null, 3)
    $task = $folder.GetTask($name)
}

if (!$task) {
    @{ enabled = $false; time = '23:00'; registered = $false } | ConvertTo-Json -Compress
} else {
    $definition = $task.Definition
    $trigger = $definition.Triggers.Item(1)
    if ($definition.Triggers.Count -ne 1 -or $trigger.Type -ne 2 -or $trigger.DaysInterval -ne 1) {
        throw 'Unexpected daily trigger.'
    }
    @{
        enabled = [bool]($task.Enabled -and $trigger.Enabled)
        time = $trigger.StartBoundary.Substring(11, 5)
        registered = $true
    } | ConvertTo-Json -Compress
}
