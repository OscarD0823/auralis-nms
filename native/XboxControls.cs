using System;
using System.Collections.Generic;
using System.Threading;
using Nefarius.ViGEm.Client;
using Nefarius.ViGEm.Client.Targets;
using Nefarius.ViGEm.Client.Targets.Xbox360;

internal static class XboxControls
{
    private static readonly Dictionary<string, Xbox360Button> Buttons = new Dictionary<string, Xbox360Button>(StringComparer.Ordinal)
    {
        { "pad-view", Xbox360Button.Back },
        { "pad-up", Xbox360Button.Up },
        { "pad-down", Xbox360Button.Down },
        { "pad-left", Xbox360Button.Left },
        { "pad-right", Xbox360Button.Right },
        { "pad-a", Xbox360Button.A },
        { "pad-a-hold", Xbox360Button.A },
        { "pad-b", Xbox360Button.B },
        { "pad-x", Xbox360Button.X },
        { "pad-y", Xbox360Button.Y },
        { "pad-lb", Xbox360Button.LeftShoulder },
        { "pad-rb", Xbox360Button.RightShoulder },
    };
    private static readonly Dictionary<string, short> StickDirections = new Dictionary<string, short>(StringComparer.Ordinal)
    {
        { "pad-stick-left", -24000 }, { "pad-stick-right", 24000 },
        { "pad-stick-down", -24000 }, { "pad-stick-up", 24000 },
        { "pad-right-stick-left", -24000 }, { "pad-right-stick-right", 24000 },
        { "pad-right-stick-down", -24000 }, { "pad-right-stick-up", 24000 },
    };
    private static readonly Dictionary<string, int> ButtonDurations = new Dictionary<string, int>(StringComparer.Ordinal)
    {
        { "pad-a", 1550 }, { "pad-a-hold", 3000 }, { "pad-x", 850 },
    };

    internal static int Probe()
    {
        try
        {
            using (new ViGEmClient()) return 0;
        }
        catch (Exception) { return 15; }
    }

    internal static int Run(Func<int> checkForeground)
    {
        try
        {
            using (var client = new ViGEmClient())
            {
                IXbox360Controller controller = client.CreateXbox360Controller();
                controller.Connect();
                try
                {
                    Console.WriteLine(0);
                    string command;
                    while ((command = Console.ReadLine()) != null)
                    {
                        Console.WriteLine(Press(controller, command, checkForeground));
                    }
                    return 0;
                }
                finally { controller.Disconnect(); }
            }
        }
        catch (Exception) { return 15; }
    }

    private static int Press(IXbox360Controller controller, string key, Func<int> checkForeground)
    {
        int stickDuration = 260;
        const string walkPrefix = "pad-walk-";
        const string finePrefix = "pad-fine-";
        if (key.StartsWith(walkPrefix, StringComparison.Ordinal))
        {
            key = "pad-stick-" + key.Substring(walkPrefix.Length);
            stickDuration = 1600;
        }
        else if (key.StartsWith(finePrefix, StringComparison.Ordinal))
        {
            key = "pad-stick-" + key.Substring(finePrefix.Length);
            stickDuration = 65;
        }
        Xbox360Button button;
        short position = 0;
        bool isButton = Buttons.TryGetValue(key, out button);
        if (!isButton && !StickDirections.TryGetValue(key, out position)) return 64;
        int status = checkForeground();
        if (status != 0) return status;
        if (!isButton)
        {
            bool rightStick = key.StartsWith("pad-right-stick-", StringComparison.Ordinal);
            bool horizontal = key.EndsWith("-left", StringComparison.Ordinal) || key.EndsWith("-right", StringComparison.Ordinal);
            Xbox360Axis axis = rightStick
                ? (horizontal ? Xbox360Axis.RightThumbX : Xbox360Axis.RightThumbY)
                : (horizontal ? Xbox360Axis.LeftThumbX : Xbox360Axis.LeftThumbY);
            controller.SetAxisValue(axis, position);
            try { Thread.Sleep(stickDuration); }
            finally { controller.SetAxisValue(axis, 0); }
            return 0;
        }
        controller.SetButtonState(button, true);
        int duration;
        try { Thread.Sleep(ButtonDurations.TryGetValue(key, out duration) ? duration : 145); }
        finally { controller.SetButtonState(button, false); }
        return 0;
    }
}
