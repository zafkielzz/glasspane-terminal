# Dot-sourced from the PowerShell profile. Does something only inside the web terminal (webterm.py): tells the page
# the current folder (new panes open there).
if ($env:WEBTERM) {
  $webtermPrompt = $function:prompt
  function prompt {
    if ($PWD.Provider.Name -eq 'FileSystem') { [Console]::Write("$([char]27)]9;9;$($PWD.ProviderPath)$([char]7)") }
    & $webtermPrompt
  }
}
