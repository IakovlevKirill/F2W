using System;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using Row=System.Collections.Generic.Dictionary<string,object>;

[assembly: System.Reflection.AssemblyVersion("0.8.0.0")]
partial class F2W {
    static readonly string current=typeof(F2W).Assembly.GetName().Version.ToString(3);
    static string platform {get{return portable?"portable":"setup";}}
    bool checking;
    bool AutoUpdate {get{return S(prefs,"disableUpdates")!="1";}}
    void Automatic(bool enabled){prefs["disableUpdates"]=enabled?"0":"1";Save();}
    void UpdateSettings(){
        var auto=new CheckBox {Template=(ControlTemplate)Resources["Switch"],FontSize=14,Cursor=System.Windows.Input.Cursors.Hand,Content=L("Проверять обновления при запуске"),Foreground=Brushes.White,IsChecked=AutoUpdate,VerticalAlignment=VerticalAlignment.Center,Margin=new Thickness(9)};
        auto.Click+=(s,e)=>Automatic(auto.IsChecked==true);
        var row=new WrapPanel();
        row.Children.Add(auto);row.Children.Add(Btn(L("Проверить обновления"),()=>CheckUpdate(false)));
        Block("Обновления","Загрузки",Text("F2W   "+current,14,muted),row);
    }
    async Task<Row> FetchUpdate(Row pending){
        var args="\""+Path.Combine(app,"engine","lib","update.js")+"\" "+platform;
        if(pending!=null)args+=" "+S(pending,"version")+" "+S(pending,"digest");
        var info=new ProcessStartInfo(Path.Combine(app,"node.exe"),args){
            UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,StandardOutputEncoding=new UTF8Encoding(false),WorkingDirectory=home};
        info.EnvironmentVariables["F2W_NETWORK"]=NetworkMode;
        using(var task=Process.Start(info)){
            var line=await task.StandardOutput.ReadToEndAsync();
            await Task.Run(()=>task.WaitForExit());
            if(task.ExitCode!=0)throw new InvalidDataException();
            return json.Deserialize<Row>(line);
        }
    }
    async Task<bool> Idle(){
        if(closing||maintenance||video!=null||refreshing)return false;
        var jobs=await Call("jobs");
        foreach(var job in jobs)if(S(job,"status")!="ready"&&S(job,"status")!="error")return false;
        return !closing && !maintenance && video==null && !refreshing;
    }
    bool AskUpdate(Row next){
        var dialog=new Window {Owner=this,Title="F2W  "+current+"  →  "+S(next,"version"),Width=480,SizeToContent=SizeToContent.Height,WindowStartupLocation=WindowStartupLocation.CenterOwner,ResizeMode=ResizeMode.NoResize,Background=Background,Foreground=Brushes.White};
        var stack=new StackPanel {Margin=new Thickness(18)};
        stack.Children.Add(Text(L("Скачать обновление и перезапустить F2W?"),17));
        var disable=new CheckBox {Template=(ControlTemplate)Resources["Switch"],FontSize=14,Cursor=System.Windows.Input.Cursors.Hand,Foreground=Brushes.White,Content=L("Больше не показывать"),Margin=new Thickness(8,12,8,15),IsChecked=!AutoUpdate};
        stack.Children.Add(disable);
        var actions=new StackPanel {Orientation=Orientation.Horizontal,HorizontalAlignment=HorizontalAlignment.Right};
        actions.Children.Add(Gap(ActionBtn(L("Позже"),()=>dialog.DialogResult=false),0,0,9));
        actions.Children.Add(ActionBtn(L("Обновить")+" · "+Size(N(next,"size")),()=>dialog.DialogResult=true,true));
        stack.Children.Add(actions);dialog.Content=stack;
        var ok=dialog.ShowDialog()==true;
        Automatic(disable.IsChecked!=true);
        return ok;
    }
    async Task CheckUpdate(bool automatic){
        if(checking || (automatic&&!AutoUpdate))return;
        checking=true;
        bool installing=false;
        try {
            if(!automatic)notice.Text=L("Проверяем обновления…");
            var next=await FetchUpdate(null);
            if(closing)return;
            if(!next.ContainsKey("version")){
                if(!automatic)notice.Text=L("Установлена последняя версия");
                return;
            }
            if(automatic){
                while(!closing && AutoUpdate && (!IsActive||!IsEnabled||!await Idle()))await Task.Delay(2500);
                if(closing||!AutoUpdate)return;
            }else if(!await Idle()){notice.Text=L("Сначала завершите или отмените загрузки");return;}
            if(!AskUpdate(next)){notice.Text=L("Обновление доступно в настройках");return;}
            if(!await Idle()){notice.Text=L("Сначала завершите или отмените загрузки");return;}
            installing=true;maintenance=true;ContentPanel(false);
            notice.Text=L("Загружаем и проверяем обновление…");
            var update=await FetchUpdate(next);
            var path=Path.Combine(Path.GetDirectoryName(S(update,"file")),"F2WUpdater.exe");
            File.Copy(Path.Combine(app,"F2WUpdater.exe"),path);
            var args="\""+app.TrimEnd('\\')+"\" "+Process.GetCurrentProcess().Id+","+worker.Id+" "+S(next,"version")+" "+platform+" "+S(next,"digest");
            Process.Start(new ProcessStartInfo(path,args){UseShellExecute=false,WorkingDirectory=Path.GetDirectoryName(path)});
            maintenance=false;
            Close();
        }catch{
            if(installing||!automatic)notice.Text=L(installing?"Не удалось установить обновление. Повторите позже.":"Не удалось проверить обновления. Повторите позже.");
        }finally{
            checking=false;
            if(installing&&!closing){maintenance=false;ContentPanel(true);}
        }
    }
    static async Task CleanupUpdater(string folder){
        if(!System.Text.RegularExpressions.Regex.IsMatch(folder,@"\AF2W-update-[A-Za-z0-9]{6}\z"))return;
        var dir=Path.Combine(Path.GetTempPath(),folder);
        for(int i=0;i<10;i++){
            await Task.Delay(500);
            try {
                if((File.GetAttributes(dir)&FileAttributes.ReparsePoint)!=0)return;
                File.Delete(Path.Combine(dir,"F2WUpdater.exe"));Directory.Delete(dir);return;
            }catch(IOException){}catch(UnauthorizedAccessException){return;}
        }
    }
}
