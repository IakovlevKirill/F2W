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
    static void Stage(string name){Console.WriteLine(DateTime.UtcNow.ToString("O")+" "+name);}
    static Button SidebarButtonAt(double x,double y){
        var rail=(DockPanel)Field("rail");
        var hit=rail.InputHitTest(new Point(x,y)) as DependencyObject;
        while(hit!=null && !(hit is Button))hit=System.Windows.Media.VisualTreeHelper.GetParent(hit);
        return hit as Button;
    }
    static async Task Exercise(){
        // F2W.exe --smoke has already opened the populated library. Exercise the
        // controls separately with the same verified file and its actual tracks.
        var directory=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"F2W Data",".data","library");
        var json=File.ReadAllText(Path.Combine(directory,"sample.json"));
        var row=(Row)new System.Web.Script.Serialization.JavaScriptSerializer().DeserializeObject(json);
        row["name"]=row["title"];row["directory"]=directory;
        var local=(List<Row>)Field("local");
        row["saved"]=new Row{{"group","qa"},{"title","QA"},{"episode",1},{"season",1}};
        row["nextKey"]="sample2";local.Add(row);
        var second=new Row(row);
        second.Remove("nextKey");second["previousKey"]="sample";second["key"]="sample2";
        second["saved"]=new Row{{"group","qa"},{"title","QA"},{"episode",2},{"season",1}};
        File.Copy(Path.Combine(directory,"sample.mp4"),Path.Combine(directory,"sample2.mp4"));
        local.Add(second);
        var fourth=new Row(second);
        fourth["key"]="sample4";fourth.Remove("previousKey");
        fourth["saved"]=new Row{{"group","qa"},{"title","QA"},{"episode",4},{"season",1}};
        File.Copy(Path.Combine(directory,"sample.mp4"),Path.Combine(directory,"sample4.mp4"));
        var other=new Row(second);
        other["key"]="other";other["saved"]=new Row{{"group","other"},{"episode",3},{"season",1}};
        local.Insert(0,fourth);local.Add(other);
        await Task.Delay(150);
        Stage("Play");Call("Play",row,false,null);
        var video=(MediaElement)Field("video");
        Check(video!=null,"Missing player");
        await Task.Delay(150);
        Stage("Volume");Call("Mute");Check(video.IsMuted,"Mute");Call("Mute");
        Stage("Full screen");Call("FullScreen");Check(window.WindowStyle==WindowStyle.None,"Full screen");Call("FullScreen");
        await Task.Delay(150);
        Stage("Settings");Call("PlayerOptions");var options=(Popup)Field("options");
        Check(options.IsOpen,"Playback settings");options.IsOpen=false;
        for(int i=0;i<80&&!(bool)Field("opened");i++)await Task.Delay(100);
        var notice=(TextBlock)Field("notice");
        Console.WriteLine("Player layout, mute, full screen and settings OK");
        Check((bool)Field("opened"),"MediaElement failed to open the clip: "+notice.Text);
        Call("TogglePlayback");Call("Seek",1.0);
        await Task.Delay(250);
        Check(video.Position.TotalSeconds>.5,"Seek");
        Console.WriteLine("WPF MediaOpened and seek OK");
        Check(!((Button)Field("previous")).IsEnabled && ((Button)Field("forward")).IsEnabled,"First");
        Call("Next");Check((string)Field("playing")=="sample2","Next");
        Check(((Button)Field("previous")).IsEnabled && !((Button)Field("forward")).IsEnabled,"Last");
        Call("Previous");Check((string)Field("playing")=="sample","Previous");
        Call("FullScreen");
        ((Button)Field("episodesButton")).RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
        await Task.Delay(200);
        var scroll=(ScrollViewer)Field("episodeScroll");
        var rows=(StackPanel)scroll.Content;
        Check(rows.Children.Count==4 && scroll.ActualHeight>0,"Only this series, including gap");
        ((Button)rows.Children[1]).RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
        Check((string)Field("playing")=="sample" && Field("episodeScroll")==null,"Current episode");
        Call("ToggleEpisodes");
        rows=(StackPanel)((ScrollViewer)Field("episodeScroll")).Content;
        ((Button)rows.Children[3]).RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
        Check((string)Field("playing")=="sample4" && Field("episodeScroll")==null,"Jump to fourth");
        Check(window.WindowStyle==WindowStyle.None && (bool)Field("full"),"Still full screen");
        Console.WriteLine("Episode list, title filter and full screen jump 1 -> 4 OK");
        await (Task)Call("BackFromVideo");
        Check((string)Field("page")=="Медиатека" && Field("video")==null,"Return");
        Console.WriteLine("Previous, next, boundaries and return to episodes OK");
        window.UpdateLayout();
        var brand=SidebarButtonAt(30,36);
        Check(brand!=null && brand==SidebarButtonAt(80,32) && brand==SidebarButtonAt(175,36),"Sidebar logo hit area");
        brand.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
        for(int i=0;i<100 && !brand.IsEnabled;i++)await Task.Delay(50);
        Check(brand.IsEnabled && (string)Field("page")=="Главная" && notice.Text=="","Sidebar logo navigation");
        Console.WriteLine("Sidebar logo returns to Home OK");
    }
    [STAThread] public static int Main(){
        var log=new StreamWriter(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"player.log")){AutoFlush=true};
        Console.SetOut(log);Console.SetError(log);
        Task.Delay(30000).ContinueWith(t=>{Console.Error.WriteLine("Player timed out");Environment.Exit(1);});
        try{return Run();}catch(Exception e){Console.Error.WriteLine(e);return 1;}
    }
    static int Run(){
        Stage("Start");
        var app=new Application();
        app.DispatcherUnhandledException+=(s,e)=>{Console.Error.WriteLine(e.Exception);Environment.Exit(1);};
        type=Assembly.LoadFrom(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"F2W.exe")).GetType("F2W");
        Stage("Create window");window=(Window)Activator.CreateInstance(type,true);
        window.Loaded+=async (sender,args)=>{
            try {await Exercise();Stage("Closing");app.Shutdown();}
            catch(Exception e){Console.Error.WriteLine(e);Environment.Exit(1);}
        };
        return app.Run(window);
    }
}
