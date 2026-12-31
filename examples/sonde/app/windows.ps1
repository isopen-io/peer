# THE ICON OF SONDE ON WINDOWS: beside the clock, with a menu and a small widget. src/app.mjs starts it, says what to show
# (one JSON object a line) and hears one word at a time: open, explore, quit. It asks nothing of the machine itself.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
$utf8 = New-Object Text.UTF8Encoding $false
$reader = New-Object IO.StreamReader ([Console]::OpenStandardInput()), $utf8
$writer = New-Object IO.StreamWriter ([Console]::OpenStandardOutput()), $utf8; $writer.AutoFlush = $true
function Say($word) { try { $writer.Write("$word`n") } catch { [Windows.Forms.Application]::Exit() } }
$tones = @{ good = [Drawing.Color]::FromArgb(47, 158, 107); warn = [Drawing.Color]::FromArgb(208, 138, 30); bad = [Drawing.Color]::FromArgb(217, 68, 63); calm = [Drawing.Color]::FromArgb(123, 135, 148) }
function Tone($name) { if ($tones.ContainsKey([string]$name)) { $tones[[string]$name] } else { $tones['calm'] } }

# A dial that fills with the first gauge: the icon itself says something.
function New-Dial($part, $tone) {
  $image = New-Object Drawing.Bitmap 32, 32; $g = [Drawing.Graphics]::FromImage($image); $g.SmoothingMode = 'AntiAlias'
  $ground = New-Object Drawing.Pen ([Drawing.Color]::FromArgb(120, 160, 160, 160)), 6; $now = New-Object Drawing.Pen (Tone $tone), 6
  $g.DrawArc($ground, 4, 4, 24, 24, 135, 270); $g.DrawArc($now, 4, 4, 24, 24, 135, [single][Math]::Max(1, 270 * $part))
  $ground.Dispose(); $now.Dispose(); $g.Dispose(); $handle = $image.GetHicon(); $image.Dispose(); $handle
}
Add-Type -Namespace Sonde -Name Icons -MemberDefinition '[DllImport("user32.dll")] public static extern bool DestroyIcon(IntPtr h);'
$script:handle = New-Dial 0 'calm'
$icon = New-Object Windows.Forms.NotifyIcon; $icon.Icon = [Drawing.Icon]::FromHandle($script:handle); $icon.Text = 'Sonde'; $icon.Visible = $true
$menu = New-Object Windows.Forms.ContextMenuStrip; $icon.ContextMenuStrip = $menu
$icon.add_DoubleClick({ Say 'open' })

# --- the widget: a small window above the others ---
$widget = New-Object Windows.Forms.Form
$widget.Text = 'Sonde'; $widget.FormBorderStyle = 'FixedToolWindow'; $widget.TopMost = $true; $widget.ShowInTaskbar = $false; $widget.StartPosition = 'Manual'; $widget.AutoScaleMode = 'Dpi'
$area = [Windows.Forms.Screen]::PrimaryScreen.WorkingArea; $widget.Location = New-Object Drawing.Point ($area.Right - 280), ($area.Top + 40)
$widget.add_FormClosing({ param($s, $e) if ($e.CloseReason -eq 'UserClosing') { $e.Cancel = $true; $widget.Hide() } })
function Show-Widget($s) {
  $widget.SuspendLayout(); foreach ($c in @($widget.Controls)) { $widget.Controls.Remove($c); $c.Dispose() }; $y = 10
  foreach ($g in $s.gauges) {
    $name = New-Object Windows.Forms.Label; $name.Text = $g.name; $name.SetBounds(12, $y, 140, 18); $value = New-Object Windows.Forms.Label; $value.Text = $g.text; $value.TextAlign = 'TopRight'; $value.SetBounds(150, $y, 88, 18); $widget.Controls.AddRange(@($name, $value)); $y += 20
    if ($null -ne $g.part) { $ground = New-Object Windows.Forms.Panel; $ground.BackColor = [Drawing.Color]::Gainsboro; $ground.SetBounds(12, $y, 226, 6); $fill = New-Object Windows.Forms.Panel; $fill.BackColor = Tone $g.tone; $fill.SetBounds(0, 0, [int](226 * $g.part), 6); $ground.Controls.Add($fill); $widget.Controls.Add($ground); $y += 14 }
  }
  $widget.ClientSize = New-Object Drawing.Size 250, ($y + 6); $widget.ResumeLayout()
}

# --- the menu ---
$script:shown = ''
function Add-Line($text, $does) { $i = $menu.Items.Add($(if ($text.Length -gt 80) { $text.Substring(0, 79) + [char]0x2026 } else { $text })); if ($does) { $i.add_Click($does) } else { $i.Enabled = $false } }
function Show-Menu($s) {
  $lines = @($s.gauges | ForEach-Object { "$($_.name): $($_.text)" }); $looks = @($s.looks) + @($(if ($s.more -gt 0) { "and $($s.more) more" })) | Where-Object { $_ }
  $now = ($lines + $looks) -join "`n"; if ($menu.Visible -or ($now -eq $script:shown -and $menu.Items.Count -gt 0)) { return }; $script:shown = $now; $menu.Items.Clear()
  Add-Line 'Open Sonde' { Say 'open' }; Add-Line 'Explore' { Say 'explore' }; Add-Line 'Widget' { if ($widget.Visible) { $widget.Hide() } else { $widget.Show() } }
  foreach ($part in @(, $lines), @(, $looks)) { $all = @($part[0] | Where-Object { $_ }); if ($all.Count -gt 0) { [void]$menu.Items.Add('-'); foreach ($t in $all) { Add-Line $t $null } } }
  [void]$menu.Items.Add('-'); Add-Line 'Quit' { Say 'quit' }
}
Show-Menu ([pscustomobject]@{ gauges = @(); looks = @(); more = 0 })

# What is said is read beside, so that the menu never waits for it.
$script:line = $reader.ReadLineAsync(); $timer = New-Object Windows.Forms.Timer; $timer.Interval = 200
$timer.add_Tick({
  if (-not $script:line.IsCompleted) { return }
  $text = $script:line.Result; if ($null -eq $text) { [Windows.Forms.Application]::Exit(); return }
  $script:line = $reader.ReadLineAsync(); try { $s = $text | ConvertFrom-Json } catch { return }
  $first = @($s.gauges)[0]; if ($first -and $null -ne $first.part) { $old = $script:handle; $script:handle = New-Dial $first.part $first.tone; $icon.Icon = [Drawing.Icon]::FromHandle($script:handle); [void][Sonde.Icons]::DestroyIcon($old) }
  $tip = "$($s.name)$(if ($first) { ": $($first.name) $($first.text)" })"; $icon.Text = $tip.Substring(0, [Math]::Min(63, $tip.Length)); Show-Menu $s; Show-Widget $s; if ($s.widget) { $widget.Show() }
})
$timer.Start()
try { [Windows.Forms.Application]::Run() } finally { $icon.Visible = $false; $icon.Dispose(); $widget.Dispose() }
