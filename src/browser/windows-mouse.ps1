$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)

Add-Type -TypeDefinition @'
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;

public static class KahootMouse {
    [StructLayout(LayoutKind.Sequential)]
    public struct Point { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)]
    struct MouseInput { public int X, Y; public uint Data, Flags, Time; public UIntPtr Extra; }
    [StructLayout(LayoutKind.Sequential)]
    struct KeyInput { public ushort Key, Scan; public uint Flags, Time; public UIntPtr Extra; }
    [StructLayout(LayoutKind.Explicit)]
    struct InputData {
        [FieldOffset(0)] public MouseInput Mouse;
        [FieldOffset(0)] public KeyInput Keyboard;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct Input { public uint Type; public InputData Data; }

    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr window, uint flags);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point point);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out int process);
    [DllImport("user32.dll")] static extern int GetSystemMetrics(int index);
    [DllImport("user32.dll")] static extern bool GetCursorPos(out Point point);
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] static extern uint SendInput(uint count, Input[] input, int size);

    static Point target;
    static IntPtr targetWindow;
    public static void SetDpi() { SetProcessDpiAwarenessContext(new IntPtr(-4)); }

    public static string Move(int x, int y) {
        IntPtr window = GetForegroundWindow();
        int pid;
        GetWindowThreadProcessId(window, out pid);
        if (Process.GetProcessById(pid).ProcessName != "brave") throw new InvalidOperationException();
        Point destination = new Point { X = x, Y = y };
        if (GetAncestor(WindowFromPoint(destination), 2) != window) throw new InvalidOperationException();
        int left = GetSystemMetrics(76), top = GetSystemMetrics(77);
        int width = GetSystemMetrics(78), height = GetSystemMetrics(79);
        if (width <= 0 || height <= 0 || x < left || x >= left + width || y < top || y >= top + height)
            throw new InvalidOperationException();
        Send(new [] { new Input { Data = new InputData { Mouse = new MouseInput {
            X = (int)(((x - left) + 0.5) * 65536 / width),
            Y = (int)(((y - top) + 0.5) * 65536 / height),
            Flags = 0xC001
        } } } });
        for (int attempt = 0; attempt < 8 && GetForegroundWindow() == window; attempt++) {
            Point actual;
            if (GetCursorPos(out actual) && Math.Abs(actual.X - x) <= 1 && Math.Abs(actual.Y - y) <= 1) {
                targetWindow = window;
                target = actual;
                return window.ToInt64().ToString();
            }
            Thread.Sleep(5);
        }
        throw new InvalidOperationException();
    }

    static void Verify(string expected) {
        Point cursor;
        if (targetWindow == IntPtr.Zero || expected != targetWindow.ToInt64().ToString() ||
            GetForegroundWindow() != targetWindow || !GetCursorPos(out cursor) ||
            cursor.X != target.X || cursor.Y != target.Y ||
            GetAncestor(WindowFromPoint(cursor), 2) != targetWindow) throw new InvalidOperationException();
    }
    static void Send(Input[] events) {
        if (SendInput((uint)events.Length, events, Marshal.SizeOf(typeof(Input))) != events.Length)
            throw new InvalidOperationException();
    }
    static Input Mouse(uint flags) {
        return new Input { Data = new InputData { Mouse = new MouseInput { Flags = flags } } };
    }
    static Input Key(ushort key, ushort scan, uint flags) {
        return new Input { Type = 1, Data = new InputData { Keyboard = new KeyInput { Key = key, Scan = scan, Flags = flags } } };
    }
    public static void Click(string expected) {
        Verify(expected);
        Send(new [] { Mouse(2), Mouse(4) });
    }
    public static void Press(string expected, string key) {
        Verify(expected);
        if (key == "ArrowUp") Send(new [] { Key(38, 0, 1), Key(38, 0, 3) });
        else if (key == "SelectAll") Send(new [] { Key(17, 0, 0), Key(65, 0, 0), Key(65, 0, 2), Key(17, 0, 2) });
        else throw new InvalidOperationException();
    }
    public static void Type(string expected, string text) {
        Verify(expected);
        Input[] events = new Input[text.Length * 2];
        for (int i = 0; i < text.Length; i++) {
            events[2 * i] = Key(0, text[i], 4);
            events[2 * i + 1] = Key(0, text[i], 6);
        }
        Send(events);
    }
}
'@
[KahootMouse]::SetDpi()
while ($null -ne ($line = [Console]::ReadLine())) {
    try {
        $action = ConvertFrom-Json -InputObject $line
        $value = $null
        switch ($action.type) {
            'ready' { $value = $true }
            'move' { $value = [KahootMouse]::Move($action.point.x, $action.point.y) }
            'click' { [KahootMouse]::Click($action.window) }
            'key' { [KahootMouse]::Press($action.window, $action.key) }
            'text' { [KahootMouse]::Type($action.window, $action.text) }
            default { throw 'Unknown action' }
        }
        [Console]::WriteLine((ConvertTo-Json -Compress -InputObject @{ok = $true; value = $value}))
    } catch {
        [Console]::WriteLine('{"ok":false}')
    }
}
