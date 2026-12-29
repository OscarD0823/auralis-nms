using System;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

internal static class GameControls
{
    private const uint KeyboardInput = 1;
    private const uint KeyUp = 2;
    private const int Restore = 9;
    private static readonly int[] Modifiers = { 0x10, 0x11, 0x12, 0x5B, 0x5C };

    [StructLayout(LayoutKind.Sequential)]
    private struct Input
    {
        public uint Type;
        public InputData Data;
    }

    [StructLayout(LayoutKind.Explicit)]
    private struct InputData
    {
        [FieldOffset(0)] public KeyboardData Keyboard;
        [FieldOffset(0)] public MouseData Mouse;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct KeyboardData
    {
        public ushort VirtualKey;
        public ushort Scan;
        public uint Flags;
        public uint Time;
        public UIntPtr ExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MouseData
    {
        public int X;
        public int Y;
        public uint Data;
        public uint Flags;
        public uint Time;
        public UIntPtr ExtraInfo;
    }

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr window);

    [DllImport("user32.dll")]
    private static extern bool IsIconic(IntPtr window);

    [DllImport("user32.dll")]
    private static extern bool ShowWindowAsync(IntPtr window, int command);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);

    [DllImport("user32.dll")]
    private static extern short GetAsyncKeyState(int key);

    [DllImport("user32.dll")]
    private static extern uint MapVirtualKey(uint code, uint mapType);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern uint SendInput(uint count, Input[] inputs, int size);

    private static int Main(string[] args)
    {
        if (args.Length != 2) return 64;
        string executable = args[0];
        string key = args[1];
        uint virtualKey = ReadKey(key);
        if (key != "probe" && key != "focus" && key != "probe-pad" && key != "probe-foreground" && key != "pad-session" && virtualKey == 0) return 64;
        if (!Path.IsPathRooted(executable) || !File.Exists(executable) ||
            !String.Equals(Path.GetFileName(executable), "NMS.exe", StringComparison.OrdinalIgnoreCase) ||
            !String.Equals(Path.GetFileName(Path.GetDirectoryName(executable)), "Binaries", StringComparison.OrdinalIgnoreCase)) return 64;
        if (key == "probe-pad") return XboxControls.Probe();
        if (key == "probe-foreground") return VerifiedGameInForeground(executable);
        if (key == "pad-session") return XboxControls.Run(() => VerifiedGameInForeground(executable));
        IntPtr target;
        uint targetProcess;
        int found = FindGame(executable, out target, out targetProcess);
        if (found != 0) return found;
        if (key == "probe") return 0;

        uint ownerBeforeFocus;
        if (GetWindowThreadProcessId(target, out ownerBeforeFocus) == 0 || ownerBeforeFocus != targetProcess) return 10;
        if (IsIconic(target)) ShowWindowAsync(target, Restore);
        if (GetForegroundWindow() != target)
        {
            SetForegroundWindow(target);
            for (int attempt = 0; attempt < 15 && GetForegroundWindow() != target; attempt++) Thread.Sleep(25);
            if (GetForegroundWindow() != target) return 11;
            Thread.Sleep(220);
        }
        if (!IsForeground(target, targetProcess)) return 11;
        if (key == "focus") return 0;
        foreach (int modifier in Modifiers)
        {
            if ((GetAsyncKeyState(modifier) & 0x8000) != 0) return 13;
        }

        ushort scan = (ushort)MapVirtualKey(virtualKey, 0);
        if (!IsForeground(target, targetProcess)) return 11;
        if (scan == 0 || !SendKey((ushort)virtualKey, scan, 0)) return 12;
        bool released = false;
        try
        {
            Thread.Sleep(150);
        }
        finally
        {
            released = SendKey((ushort)virtualKey, scan, KeyUp);
            if (!released) released = SendKey((ushort)virtualKey, scan, KeyUp);
        }
        return released ? 0 : 12;
    }

    private static int FindGame(string executable, out IntPtr target, out uint targetProcess)
    {
        target = IntPtr.Zero;
        targetProcess = 0;
        foreach (Process process in Process.GetProcessesByName("NMS"))
        {
            using (process)
            {
                try
                {
                    if (!String.Equals(process.MainModule.FileName, executable, StringComparison.OrdinalIgnoreCase)) continue;
                    IntPtr window = process.MainWindowHandle;
                    uint owner;
                    if (window == IntPtr.Zero || GetWindowThreadProcessId(window, out owner) == 0 || owner != (uint)process.Id) continue;
                    if (target != IntPtr.Zero) return 14;
                    target = window;
                    targetProcess = owner;
                }
                catch (InvalidOperationException) { }
                catch (Win32Exception) { }
            }
        }
        return target == IntPtr.Zero ? 10 : 0;
    }

    private static int VerifiedGameInForeground(string executable)
    {
        IntPtr target;
        uint process;
        int found = FindGame(executable, out target, out process);
        if (found != 0) return found;
        return IsForeground(target, process) ? 0 : 11;
    }

    private static bool IsForeground(IntPtr window, uint process)
    {
        uint owner;
        return GetForegroundWindow() == window && GetWindowThreadProcessId(window, out owner) != 0 && owner == process;
    }

    private static uint ReadKey(string key)
    {
        if (key == "X") return 0x58;
        if (key == "TAB") return 0x09;
        if (key.Length == 1 && key[0] >= '0' && key[0] <= '9') return key[0];
        return 0;
    }

    private static bool SendKey(ushort key, ushort scan, uint flags)
    {
        var input = new Input { Type = KeyboardInput };
        input.Data.Keyboard = new KeyboardData { VirtualKey = key, Scan = scan, Flags = flags };
        return SendInput(1, new[] { input }, Marshal.SizeOf(typeof(Input))) == 1;
    }
}
