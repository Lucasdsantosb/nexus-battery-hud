using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

internal static class FullscreenWatch
{
    [StructLayout(LayoutKind.Sequential)]
    private struct Rect
    {
        public int Left, Top, Right, Bottom;
        
        public bool ContainsCenterOf(Rect other)
        {
            int x = (other.Left + other.Right) / 2;
            int y = (other.Top + other.Bottom) / 2;
            return x >= Left && x < Right && y >= Top && y < Bottom;
        }

        public bool Covers(Rect other)
        {
            const int tolerance = 2;
            return Left <= other.Left + tolerance && Top <= other.Top + tolerance &&
                Right >= other.Right - tolerance && Bottom >= other.Bottom - tolerance;
        }
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MonitorInfo
    {
        public int Size;
        public Rect Bounds, WorkArea;
        public int Flags;
    }

    private delegate bool EnumWindow(IntPtr window, IntPtr data);
    [DllImport("user32.dll")] private static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern IntPtr MonitorFromWindow(IntPtr window, uint flags);
    [DllImport("user32.dll")] private static extern bool GetMonitorInfo(IntPtr monitor, ref MonitorInfo info);
    [DllImport("user32.dll")] private static extern bool IsWindow(IntPtr window);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] private static extern bool IsZoomed(IntPtr window);
    [DllImport("user32.dll")] private static extern int GetWindowLong(IntPtr window, int index);
    [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr window, out Rect rect);
    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindow callback, IntPtr data);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetClassName(IntPtr window, StringBuilder text, int length);
    [DllImport("shell32.dll")] private static extern int SHQueryUserNotificationState(out int state);
    [DllImport("dwmapi.dll", EntryPoint = "DwmGetWindowAttribute")]
    private static extern int DwmRect(IntPtr window, uint attribute, out Rect rect, int size);
    [DllImport("dwmapi.dll", EntryPoint = "DwmGetWindowAttribute")]
    private static extern int DwmInt(IntPtr window, uint attribute, out int value, int size);

    private static bool UserWindow(IntPtr window, uint ownProcess, out Rect rect)
    {
        rect = new Rect();
        if (window == IntPtr.Zero || !IsWindowVisible(window) || IsIconic(window)) return false;
        uint process;
        GetWindowThreadProcessId(window, out process);
        if (process == ownProcess) return false;
        int cloaked;
        if (DwmInt(window, 14, out cloaked, sizeof(int)) == 0 && cloaked != 0) return false;

        var name = new StringBuilder(64);
        GetClassName(window, name, name.Capacity);
        string windowClass = name.ToString();
        if (windowClass == "Progman" || windowClass == "WorkerW" ||
            windowClass == "Shell_TrayWnd" || windowClass == "Shell_SecondaryTrayWnd") return false;

        return DwmRect(window, 9, out rect, Marshal.SizeOf(typeof(Rect))) == 0 || GetWindowRect(window, out rect);
    }

    private static bool IsFullscreen(IntPtr window, Rect frame, Rect monitor)
    {
        const int GwlStyle = -16;
        const int WsCaption = 0x00C00000;
        bool framedMaximized = IsZoomed(window) && (GetWindowLong(window, GwlStyle) & WsCaption) != 0;
        return !framedMaximized && frame.Covers(monitor);
    }

    private static bool ShouldHide(IntPtr mini, uint ownProcess)
    {
        // Values from QUERY_USER_NOTIFICATION_STATE for absence, exclusive Direct3D and presentation.
        int shell;
        if (SHQueryUserNotificationState(out shell) == 0 && (shell == 1 || shell == 3 || shell == 4)) return true;
        var monitor = new MonitorInfo { Size = Marshal.SizeOf(typeof(MonitorInfo)) };
        if (!GetMonitorInfo(MonitorFromWindow(mini, 2), ref monitor)) return true;

        IntPtr foreground = GetForegroundWindow();
        Rect frame;
        if (UserWindow(foreground, ownProcess, out frame) && frame.ContainsCenterOf(monitor.Bounds))
            return IsFullscreen(foreground, frame, monitor.Bounds);

        // A different monitor can have focus while a fullscreen window stays visible on this monitor.
        bool found = false, fullscreen = false;
        EnumWindows(delegate (IntPtr window, IntPtr data) {
            Rect candidate;
            if (!UserWindow(window, ownProcess, out candidate) || !candidate.ContainsCenterOf(monitor.Bounds))
                return true;
            found = true;
            fullscreen = IsFullscreen(window, candidate, monitor.Bounds);
            return false;
        }, IntPtr.Zero);
        return found ? fullscreen : shell == 2;
    }

    private static int Main(string[] args)
    {
        int pid;
        long handle;
        if (args.Length != 2 || !int.TryParse(args[0], out pid) || !long.TryParse(args[1], out handle)) return 2;
        SetThreadDpiAwarenessContext(new IntPtr(-4));
        var mini = new IntPtr(handle);
        using (var owner = Process.GetProcessById(pid))
        {
            while (!owner.HasExited && IsWindow(mini))
            {
                Console.WriteLine(ShouldHide(mini, (uint)pid) ? "1" : "0");
                Console.Out.Flush();
                Thread.Sleep(180);
            }
        }
        return 0;
    }
}
