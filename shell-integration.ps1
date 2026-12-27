# Dot-sourced from the PowerShell profile. Does something only inside the web terminal (webterm.py): tells the page
# the current folder (new panes open there) and to play the start animation when claude starts.
if ($env:WEBTERM) {
  $webtermPrompt = $function:prompt
  function prompt {
    if ($PWD.Provider.Name -eq 'FileSystem') { [Console]::Write("$([char]27)]9;9;$($PWD.ProviderPath)$([char]7)") }
    & $webtermPrompt
  }

  function claude {
    $exe = Get-Command claude -CommandType Application | Select-Object -First 1
    if ($MyInvocation.ExpectingInput) { $input | & $exe @args; return }
    # only for the interactive program, not for -p, mcp, update, ...
    if ($args.Count -eq 0 -or $args[0] -cin '-c', '--continue', '-r', '--resume') {
      [Console]::Write("$([char]27)]7771;intro$([char]7)")
    }
    & $exe @args
  }
}
