# Dot-sourced from the PowerShell profile. Does something only inside the web terminal (webterm.py): tells the page
# the current folder (new panes open there), and when a command starts and how it ended, so the theme can answer.
# The marks are OSC 133, the ones Windows Terminal and others read too.
if ($env:WEBTERM) {
  $webtermPrompt = $function:prompt
  $webtermRead = $function:PSConsoleHostReadLine
  function prompt {
    $ok = $?  # first: every line below changes it
    $last = Get-History -Count 1
    if ($last.Id -ne $global:webtermLast) {  # not after an empty line
      $code = if ($ok) { 0 } elseif ($Error[0].InvocationInfo.HistoryId -eq $last.Id) { 1 } else { $LASTEXITCODE }
      [Console]::Write("$([char]27)]133;D;$code$([char]7)")
      $global:webtermLast = $last.Id
    }
    if ($PWD.Provider.Name -eq 'FileSystem') { [Console]::Write("$([char]27)]9;9;$($PWD.ProviderPath)$([char]7)") }
    & $webtermPrompt
  }
  if ($webtermRead) {  # PSReadLine: the line is read, the command starts
    function PSConsoleHostReadLine {
      $line = & $webtermRead
      [Console]::Write("$([char]27)]133;C$([char]7)")
      $line
    }
  }
}
