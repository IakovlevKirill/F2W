// Compiled only in CI, next to an isolated copy of the portable app.
using System;
using System.IO;
using System.Reflection;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Collections.Generic;
using Row=System.Collections.Generic.Dictionary<string,object>;

static class PlayerTest {
    const BindingFlags Flags=BindingFlags.Instance|BindingFlags.NonPublic;
    static Type type;
    static Window window;
    static object Call(string method,params object[] args){return type.GetMethod(method,Flags).Invoke(window,args);}
    static object Field(string name){return type.GetField(name,Flags).GetValue(window);}
    static void Check(bool ok,string message){if(!ok)throw new Exception(message);}
    static async Task Exercise(){
        await (Task)Call("Navigate","Медиатека");
        var local=(List<Row>)Field("local");
        Check(local.Count==1,"Expected a single synthetic clip");
        Call("Play",local[0],false,null);
        var video=(MediaElement)Field("video");
        Check(video!=null,"Missing player");
        Call("Mute");Check(video.IsMuted,"Mute");Call("Mute");
        Call("FullScreen");Check(window.WindowStyle==WindowStyle.None,"Full screen");Call("FullScreen");
        Call("PlayerOptions");var options=(Popup)Field("options");
        Check(options.IsOpen,"Playback settings");options.IsOpen=false;
        for(int i=0;i<80&&!(bool)Field("opened");i++)await Task.Delay(100);
        var notice=(TextBlock)Field("notice");
        Console.WriteLine("Player layout, mute, full screen and settings OK");
        Check((bool)Field("opened"),"MediaElement failed to open the clip: "+notice.Text);
        Call("TogglePlayback");Call("Seek",1.0);
        await Task.Delay(250);
        Check(video.Position.TotalSeconds>.5,"Seek");
        Console.WriteLine("WPF MediaOpened and seek OK");
    }
    [STAThread] public static int Main(){
        var app=new Application();
        type=Assembly.LoadFrom(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"F2W.exe")).GetType("F2W");
        window=(Window)Activator.CreateInstance(type,true);
        window.Loaded+=async (sender,args)=>{
            try {await Exercise();window.Close();}
            catch(Exception e){Console.Error.WriteLine(e);Environment.Exit(1);}
        };
        return app.Run(window);
    }
}
