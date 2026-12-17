$ErrorActionPreference = 'Stop'
# Run from the project root in a separate PowerShell process.
# Create genuine in-memory Windows task definitions. Never register them.
$scriptText = Get-Content -LiteralPath 'tracker/schedule.ps1' -Raw
$lookup = '$folder = $service.GetFolder(''\'')'
if (!$scriptText.Contains($lookup)) { throw 'Unexpected scheduler script' }
$scriptText = $scriptText.Replace($lookup, '$folder = $fixture')
if ($scriptText -match '\.GetFolder\(') {throw 'Unexpected task access'}
$test = [scriptblock]::Create($scriptText)
$fixture = [pscustomobject]@{Current=$null; Removed=0}
$fixture | Add-Member ScriptMethod GetTask {param($name) return $this.Current}
$fixture | Add-Member ScriptMethod RegisterTaskDefinition {
    param($name,$definition,$flags,$user,$password,$logon)
    if ($flags -ne $(if ($this.Current) {4} else {2})) {throw 'Unexpected registration flags'}
    $this.Current=[pscustomobject]@{Definition=$definition; Enabled=$definition.Settings.Enabled}
}
$fixture | Add-Member ScriptMethod DeleteTask {param($name,$flags) $this.Current=$null; $this.Removed++}
$env:GT_EXE=(Resolve-Path 'dist/win-unpacked/Git Tracker.exe').Path
$env:GT_ENTRY=''
$env:GT_MODE='install'
$env:GT_ENABLED='yes'
$env:GT_TIME='23:00'
$result = & $test | ConvertFrom-Json
$action=$fixture.Current.Definition.Actions.Item(1)
if (!$result.enabled -or $result.time -ne '23:00' -or $action.Path -ne $env:GT_EXE -or $action.Arguments -ne '--scheduled' -or !$fixture.Current.Definition.Settings.StartWhenAvailable) { throw 'Fresh install failed' }
$env:GT_MODE='save'
$env:GT_ENABLED='no'
$env:GT_TIME='20:14'
$env:GT_ENTRY=(Resolve-Path 'tracker/scheduled.js').Path
$null = & $test
$env:GT_MODE='remove'
$null = & $test
if (!$fixture.Current) {throw 'Removed a development task'}
$env:GT_ENTRY=''
$env:GT_MODE='install'
$env:GT_ENABLED='yes'
$env:GT_TIME='23:00'
$result = & $test | ConvertFrom-Json
if ($result.enabled -or $result.time -ne '20:14' -or $fixture.Current.Definition.Actions.Item(1).Arguments -ne '--scheduled') {throw 'Upgrade failed'}
$env:GT_MODE='remove'
$path=$env:GT_EXE
$env:GT_EXE='C:\Other\Git Tracker.exe'
$null = & $test
if (!$fixture.Current) { throw 'Removed a different installation' }
$env:GT_EXE=$path
$null = & $test
$null = & $test
if ($fixture.Current -or $fixture.Removed -ne 1) {throw 'Uninstall failed'}
$fixture.Current=[pscustomobject]@{Definition=@{RegistrationInfo=@{Description='Unrelated'}}}
try { $null = & $test; throw 'Missing ownership check' } catch { if ($_.Exception.Message -ne 'An unrelated task uses this name.') { throw } }
Write-Output 'Fresh install, disabled schedule migration, task ownership and uninstall passed in memory.'
