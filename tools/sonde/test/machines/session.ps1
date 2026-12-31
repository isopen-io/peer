# A SESSION THAT WINDOWS ENDS AS ITS SSH SERVER DOES: all that was started in it ends with it, whatever was detached.
# For prove.mjs: powershell -File session.ps1 <program> <words>
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class Session {
  [StructLayout(LayoutKind.Sequential)] struct Basic { public long A, B; public uint Flags; public UIntPtr Min, Max; public uint Active; public UIntPtr Affinity; public uint Priority, Scheduling; }
  [StructLayout(LayoutKind.Sequential)] struct Counters { public ulong A, B, C, D, E, F; }
  [StructLayout(LayoutKind.Sequential)] struct Limits { public Basic Basic; public Counters Io; public UIntPtr A, B, C, D; }
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr rights, string name);
  [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr job, int what, ref Limits limits, uint size);
  [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
  [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
  // Ends with its last handle, which is this process, and lets out who asks for it.
  public static void Enter() {
    var job = CreateJobObject(IntPtr.Zero, null); var limits = new Limits(); limits.Basic.Flags = 0x2000 | 0x800;
    if (!SetInformationJobObject(job, 9, ref limits, (uint)Marshal.SizeOf(limits)) || !AssignProcessToJobObject(job, GetCurrentProcess())) throw new Exception("no session");
  }
}
'@
[Session]::Enter()
# The input of the program stays open, as a terminal's does.
$start = New-Object Diagnostics.ProcessStartInfo $args[0]
$start.Arguments = ($args[1..($args.Count - 1)] | ForEach-Object { '"' + $_ + '"' }) -join ' '
$start.UseShellExecute = $false
$start.RedirectStandardInput = $true
$run = [Diagnostics.Process]::Start($start)
$run.WaitForExit()
exit $run.ExitCode
