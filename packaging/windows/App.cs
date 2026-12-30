using System;
using System.IO;
using System.Text;
using System.Diagnostics;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Threading;
using System.Web.Script.Serialization;
using Row=System.Collections.Generic.Dictionary<string,object>;
using Forms=System.Windows.Forms;

partial class F2W:Window {
    static bool smoke;
    static void Log(string message){if(smoke)File.AppendAllText(Path.Combine(Path.GetTempPath(),"f2w-smoke.log"),message+Environment.NewLine);}
    static readonly string app=AppDomain.CurrentDomain.BaseDirectory;
    static readonly bool portable=File.Exists(Path.Combine(app,"portable.flag"));
    static readonly string home=portable?Path.Combine(app,"F2W Data"):Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"F2W");
    static readonly string pref=Path.Combine(home,"preferences.json");
    static readonly JavaScriptSerializer json=new JavaScriptSerializer {MaxJsonLength=32000000};
    readonly Dictionary<string,string[]> words=new Dictionary<string,string[]>();
    readonly string[] codes={"ru","en","fr","de","zh"};
    int lang=0, generation=0, seq=0;
    Row prefs=new Row();
    Process worker;
    readonly SemaphoreSlim bridge=new SemaphoreSlim(1);
    readonly StackPanel body=new StackPanel();
    readonly TextBlock notice=new TextBlock {TextWrapping=TextWrapping.Wrap,Foreground=Brushes.LightSalmon};
    readonly ScrollViewer scroll=new ScrollViewer {VerticalScrollBarVisibility=ScrollBarVisibility.Auto};
    readonly DispatcherTimer timer=new DispatcherTimer {Interval=TimeSpan.FromSeconds(2)};
    bool refreshing,maintenance,closing;
    string page="",playing;
    MediaElement video;
    static Brush BrushOf(string s){return (Brush)new BrushConverter().ConvertFromString(s);}
    string L(string key){return words.ContainsKey(key)?words[key][lang]:key;}
    static string S(Row r,string k){return r!=null && r.ContainsKey(k)?Convert.ToString(r[k]):"";}
    static double N(Row r,string k){return r!=null && r.ContainsKey(k)?Convert.ToDouble(r[k]):0;}
    static List<Row> Rows(object o){return ((System.Collections.IEnumerable)o).Cast<Row>().ToList();}
    static string Key(Row j){return S(j,"key");}
    static Row Saved(Row j){return (Row)j["saved"];}
    string Label(Row j){var map=j.ContainsKey("labels")?j["labels"] as Row:null;var name=S(map,codes[lang]);return name==""?L(S(j,"name")):name;}
    void Save(){File.WriteAllText(pref,json.Serialize(prefs),new UTF8Encoding(false));}
    async Task Guard(Func<Task> fn){
        try {notice.Text="";await fn();}
        catch(Exception e){notice.Text=L(e.GetBaseException().Message);}
    }
    bool Yes(string message){return MessageBox.Show(this,message,"F2W",MessageBoxButton.YesNo,MessageBoxImage.Warning,MessageBoxResult.No)==MessageBoxResult.Yes;}
    string NetworkMode {get{return S(prefs,"proxyOnly")=="1"?"system":"auto";}}
    // Use the current user's Internet Options, including exclusions and PAC.
    static int ProxyFor(string origin){
        try {
            var url=new Uri(origin);
            if(url.Scheme!="https")return 1;
            var address=System.Net.WebRequest.GetSystemWebProxy().GetProxy(url);
            if(address==null||address==url)return 0;
            if(address.UserInfo!="")return 1;
            var data=Encoding.UTF8.GetBytes(address.AbsoluteUri);
            using(var output=Console.OpenStandardOutput())output.Write(data,0,data.Length);
            return 0;
        }catch{return 1;}
    }
    void StartEngine(){
        Directory.CreateDirectory(home);
        var launch=new ProcessStartInfo(Path.Combine(app,"node.exe"),"\""+Path.Combine(app,"engine","desktop.js")+"\""){
            WorkingDirectory=home,UseShellExecute=false,CreateNoWindow=true,RedirectStandardInput=true,RedirectStandardOutput=true,StandardOutputEncoding=new UTF8Encoding(false)};
        launch.EnvironmentVariables["F2W_NETWORK"]=NetworkMode;
        worker=Process.Start(launch);
    }
    readonly Dictionary<int,TaskCompletionSource<List<Row>>> pending=new Dictionary<int,TaskCompletionSource<List<Row>>>();
    bool stopped;
    async void ReadReplies(){
        try{
            while(true){
                var line=await worker.StandardOutput.ReadLineAsync();
                if(line==null)break;
                var reply=json.DeserializeObject(line) as Row;
                int id=(int)N(reply,"seq");
                TaskCompletionSource<List<Row>> result;
                if(!pending.TryGetValue(id,out result))continue;
                if(reply.ContainsKey("error"))result.TrySetException(new Exception(S(reply,"error")));
                else result.TrySetResult(Rows(reply["result"]));
            }
        }catch(Exception e){Log(e.Message);}
        finally{
            stopped=true;
            foreach(var reply in pending.Values.ToArray())reply.TrySetException(new IOException("F2W engine stopped"));
        }
    }
    // Serialize writes only. A slow poster should never block navigation or cancellation.
    async Task<List<Row>> Call(string op,string id="",string arg=""){
        if(stopped)throw new IOException("F2W engine stopped");
        int token=++seq;
        var response=new TaskCompletionSource<List<Row>>();
        pending[token]=response;
        try{
            await bridge.WaitAsync();
            try{
                var bytes=Encoding.UTF8.GetBytes(json.Serialize(new {op,id,arg,seq=token})+"\n");
                await worker.StandardInput.BaseStream.WriteAsync(bytes,0,bytes.Length);
                await worker.StandardInput.BaseStream.FlushAsync();
            }finally{bridge.Release();}
            return await response.Task;
        }finally{pending.Remove(token);}
    }
    void StopVideo(){
        if(video==null)return;
        prefs[playing]=video.Position.TotalSeconds;Save();video.Stop();video.Close();video=null;
    }
    void Clear(string key){
        StopVideo();page=key;generation++;notice.Text="";body.Children.Clear();prefix.Children.Clear();scroll.ScrollToTop();
        side.Visibility=toolbar.Visibility=key=="player"?Visibility.Collapsed:Visibility.Visible;
        shell.Background=key=="player"?(Brush)Brushes.Black:Fade("#1B1C22","#0F0F13");
        Menu();
    }
    F2W(){
        Title="F2W";Width=1170;Height=800;MinWidth=940;MinHeight=650;
        WindowStartupLocation=WindowStartupLocation.CenterScreen;Background=BrushOf("#13151B");Foreground=Brushes.White;
        foreach(var line in File.ReadAllLines(Path.Combine(app,"locale.txt"))){
            var cols=line.Split('|');if(cols.Length==5)words[cols[0]]=cols;
        }
        if(File.Exists(pref))prefs=json.Deserialize<Row>(File.ReadAllText(pref));
        lang=Math.Max(0,Array.IndexOf(codes,S(prefs,"lang")));
        LayoutShell();
        Closing+=(s,e)=>{if(maintenance){e.Cancel=true;return;}closing=true;timer.Stop();StopVideo();worker.StandardInput.Close();};
        timer.Tick+=async (s,e)=>{
            if(page!="Загрузки"||downloadCount==0||refreshing||maintenance||closing)return;
            refreshing=true;try {await Guard(()=>RefreshQueue(generation));}finally {refreshing=false;}
        };
        StartEngine();
        Loaded+=(s,e)=>ReadReplies();
    }
    async Task Import(){
        var dialog=new Microsoft.Win32.OpenFileDialog {Multiselect=true,Filter="Video|*.mp4;*.mov;*.m4v;*.mkv"};
        if(dialog.ShowDialog(this)!=true)return;
        foreach(var file in dialog.FileNames)await Call("import","",file);
        await Navigate("Загрузки");
    }
    void Play(Row r,bool reset=false){
        Clear("player");playing=Key(r);
        var player=new MediaElement {Height=Math.Max(255,ActualHeight-208),LoadedBehavior=MediaState.Manual,UnloadedBehavior=MediaState.Close};
        video=player;var slider=new Slider {Template=(ControlTemplate)Resources["Timeline"],Minimum=0,Maximum=N(r,"duration"),Margin=new Thickness(12),IsMoveToPointEnabled=true};
        var elapsed=Text("0:00",13,muted);var length=Text("",13,muted);
        var tick=new DispatcherTimer {Interval=TimeSpan.FromSeconds(1)};
        tick.Tick+=(s,e)=>{if(video!=player){tick.Stop();return;}if(!slider.IsMouseCaptureWithin)slider.Value=player.Position.TotalSeconds;
            elapsed.Text=player.Position.ToString(@"h\:mm\:ss");};
        slider.PreviewMouseLeftButtonUp+=(s,e)=>player.Position=TimeSpan.FromSeconds(slider.Value);
        player.MediaFailed+=(s,e)=>notice.Text=e.ErrorException.Message;
        player.MediaOpened+=(s,e)=>{
            if(video!=player)return;
            if(player.NaturalDuration.HasTimeSpan)slider.Maximum=player.NaturalDuration.TimeSpan.TotalSeconds;
            length.Text=TimeSpan.FromSeconds(slider.Maximum).ToString(@"h\:mm\:ss");
            var pos=N(prefs,playing);if(!reset&&pos>2&&pos<slider.Maximum-4)player.Position=TimeSpan.FromSeconds(pos);tick.Start();
        };
        var next=local.Where(x=>S(Saved(x),"group")==S(Saved(r),"group")&&N(Saved(x),"season")==N(Saved(r),"season")&&N(Saved(x),"episode")>N(Saved(r),"episode"))
            .OrderBy(x=>N(Saved(x),"episode")).FirstOrDefault();
        player.MediaEnded+=(s,e)=>{player.Stop();if(next!=null&&video==player)Play(next,true);};
        var head=Split(Gap(Btn("‹   "+L("Назад"),()=>Navigate("Медиатека")),0,0,18),Single(S(r,"name"),16,ink,true));
        body.Children.Add(Gap(next==null?head:Split(ActionBtn(L("Следующая")+"   ›",()=>Play(next)),head,true),0,17,0,14));
        body.Children.Add(player);body.Children.Add(Split(elapsed,Split(length,slider,true)));
        var controls=Across(Clickable(Gap(Icon("play",Brushes.Black),12,12,12,12),player.Play,blue,21),
            Gap(Clickable(Gap(Icon("pause",ink),12,12,12,12),player.Pause,surface,21),10));
        controls.HorizontalAlignment=HorizontalAlignment.Center;body.Children.Add(controls);
        player.Source=new Uri(Path.Combine(S(r,"directory"),playing+".mp4"));player.Play();
    }
    async Task Remove(IEnumerable<Row> items,string name){
        var files=items.ToList();
        if(!Yes(name+"\n"+L("Файлы")+" "+files.Count+" · "+Size(files.Sum(r=>N(Saved(r),"bytes")))+"\n"+L("Файлы F2W и прогресс просмотра будут удалены безвозвратно.")))return;
        await Call("remove","",json.Serialize(files.Select(r=>new {key=Key(r),revision=S(Saved(r),"revision")}).ToArray()));
        foreach(var item in files)prefs.Remove(Key(item));Save();
        await Navigate("Хранилище");
    }
    void Screenshot(int language){
        lang=language;
        libraryCount=6;downloadCount=0;
        diskInfo=new Row{{"limit",30000000000L},{"used",12800000000L},{"total",512000000000L},{"free",187300000000L},{"library",12690000000L},{"service",110000000}};
        Clear("Хранилище");
        query.Text=lang==0?"Северный ветер":"Northern Wind";
        ShowDisk(diskInfo);
        var list=new List<Row>();
        for(int i=1;i<=5;i++){
            var title=lang==0?"Северный ветер":"Northern Wind";
            var size=1300000000L+i*50000000L;
            list.Add(new Row{{"name",title+" · S01E0"+i},{"studio","Studio A"},{"quality",1080},{"size",size},
                {"saved",new Row{{"group","demo"},{"title",title},{"season",1},{"episode",i},{"bytes",size}}}});
        }
        var movie=lang==0?"Тихий океан":"Pacific";
        list.Add(new Row{{"name",movie},{"studio","Studio A"},{"quality",1080},{"size",5440000000L},
            {"saved",new Row{{"group","movie"},{"title",movie},{"bytes",5440000000L}}}});
        ShowTitles(list,true);
        Render("windows-"+codes[lang]);
        Clear("Медиатека");ShowTitles(list,false);Render("library-"+codes[lang]);
        Clear("Настройки");Settings(new Row{{"path",@"C:\F2W Media\library"}},false);Render("settings-"+codes[lang]);
        var variant=new Row{{"number",1},{"action","download"}};
        var studio=new Row{{"name","Studio A"},{"quality",1080},{"variants",new[]{variant}}};
        ShowResults("choices","Demo",new List<Row>{studio},null);
        var timeline=new Slider{Template=(ControlTemplate)Resources["Timeline"],Maximum=100,Value=42};
        body.Children.Add(timeline);UpdateLayout();
        if(timeline.Template.FindName("PART_Track",timeline)==null)throw new Exception("Missing timeline");
    }
    async Task HomePreview(){
        // Render only the built-in recommendations. Do not include profile data.
        lang=0;libraryCount=downloadCount=0;local.Clear();diskInfo=null;query.Clear();
        Clear("Главная");preview=true;HomePage();
        await Task.WhenAll(previewTasks);
        Render("home-ru");preview=false;previewTasks.Clear();
    }
    void Render(string name){
        UpdateLayout();
        var bitmap=new System.Windows.Media.Imaging.RenderTargetBitmap((int)shell.ActualWidth,(int)shell.ActualHeight,96,96,PixelFormats.Pbgra32);
        bitmap.Render(shell);
        var encoder=new System.Windows.Media.Imaging.PngBitmapEncoder();
        encoder.Frames.Add(System.Windows.Media.Imaging.BitmapFrame.Create(bitmap));
        using(var file=File.Create(Path.Combine(Path.GetTempPath(),name+".png")))encoder.Save(file);
    }
    async Task Navigate(string key){
        Clear(key);var g=generation;
        if(key=="Поиск"){query.Focus();Header(L("Подборки"));Picks(true);return;}
        var all=await Call("jobs");if(g!=generation)return;
        local=all.Where(r=>S(r,"status")=="ready").ToList();
        libraryCount=local.Count;downloadCount=all.Count-local.Count;
        var storage=key=="Хранилище";
        if(key=="Главная")HomePage();
        else if(key=="Загрузки")Queue(all);
        else if(key=="Медиатека")ShowTitles(local,false);
        Menu();
        var disk=(Row)(await Call("storage")).First()["storage"];if(g!=generation)return;
        diskInfo=disk;Menu();
        if(storage){ShowDisk(disk);ShowTitles(local,true);}
        if(key=="Настройки")Settings(disk,all.Any(r=>S(r,"status")!="ready"&&S(r,"status")!="error"));
    }
    async Task RefreshQueue(int g){
        var all=await Call("jobs");if(g!=generation||closing)return;
        local=all.Where(r=>S(r,"status")=="ready").ToList();
        libraryCount=local.Count;downloadCount=all.Count-local.Count;
        var disk=(Row)(await Call("storage")).First()["storage"];if(g!=generation||closing)return;
        diskInfo=disk;Menu();Queue(all);
    }
    void Queue(List<Row> all){
        body.Children.Clear();
        var queue=all.Where(x=>S(x,"status")!="ready").ToList();
        if(queue.Count==0)Empty("Загрузки","Очередь пуста","Здесь появятся загрузки и результаты проверки.");
        if(queue.Any(r=>S(r,"status")=="paused"))
            body.Children.Add(Gap(Split(Btn(L("Возобновить"),async ()=>{await Call("resume");}),Text(L("Очередь на паузе"),14,Brushes.Orange),true),0,0,0,14));
        foreach(var j in queue){
            string status=L(S(j,"stage"))+(S(j,"progress")!=""?"   ·   "+S(j,"progress")+"%":"");
            var details=Stack(Single(S(j,"name"),16,ink,true),Gap(Text(status,13,S(j,"status")=="error"?Brushes.LightSalmon:muted),0,5,0,10),Meter(N(j,"progress")/100,blue));
            var cancel=Btn(L("Отменить"),async ()=>{await Call("cancel",Key(j));});
            body.Children.Add(Gap(Box(Split(Gap(Poster(Cover(j),47,66,8),0,0,16),Split(Gap(cancel,25),details,true)),16,16),0,0,0,12));
        }
    }
    void Block(string title,string icon,params UIElement[] elements){
        var content=Stack(Across(Icon(icon,blue,18),Gap(Text(L(title),17,ink,true),10)));
        foreach(var element in elements)if(element!=null)content.Children.Add(Gap((FrameworkElement)element,0,12));
        body.Children.Add(Gap(Box(content,16,19),0,0,0,15));
    }
    async Task Maintain(string op,string arg){
        maintenance=true;ContentPanel(false);notice.Text=L("Подготовка…");
        try {
            var result=await Call(op,"",arg);
            await Navigate("Настройки");
            notice.Text=S(result[0],"name")==""?L("Готово"):L(S(result[0],"name"));
        }finally {maintenance=false;ContentPanel(true);}
    }
    void ContentPanel(bool enabled){((DockPanel)Content).IsEnabled=enabled;}
    void Settings(Row disk,bool busy){
        var languages=new System.Windows.Controls.Primitives.UniformGrid{Rows=1};
        var labels=new[]{"Русский","English","Français","Deutsch","简体中文"};
        for(int i=0;i<labels.Length;i++){
            int index=i;
            var b=Btn(labels[i],async ()=>{lang=index;prefs["lang"]=codes[lang];Save();await Navigate("Настройки");},i==lang);
            b.Tag=new CornerRadius(8);b.Padding=new Thickness(4,6,4,7);if(index!=lang)b.Background=Brushes.Transparent;
            languages.Children.Add(b);
        }
        Block("Язык","Настройки",Box(languages,10,3,card));
        UpdateSettings();
        var network=new CheckBox {Template=(ControlTemplate)Resources["Switch"],Cursor=System.Windows.Input.Cursors.Hand,
            FontSize=14,Content=L("Повторять запросы без прокси при сбое"),Foreground=ink,IsChecked=NetworkMode=="auto"};
        network.Click+=async (sender,args)=>await Guard(async ()=>{
            var next=network.IsChecked==true?"auto":"system";
            try{await Call("network","",next);prefs["proxyOnly"]=next=="system"?"1":"0";Save();}
            finally{network.IsChecked=NetworkMode=="auto";}
        });
        Block("Сеть","go",network,Text(L("Сначала используется системный прокси. При прямом подключении сайт может увидеть ваш IP."),13,muted));
        if(busy)body.Children.Add(Text(L("Сначала завершите или отмените загрузки")));
        var move=Btn(L("Перенести…"),async ()=>{
            using(var folder=new Forms.FolderBrowserDialog()){
                if(folder.ShowDialog()==Forms.DialogResult.OK && Yes(folder.SelectedPath+"\n"+L("Будет создана папка F2W Media. После копирования старые копии F2W удалятся.")))await Maintain("move",folder.SelectedPath);
            }
        });
        var setup=Btn(L("Настроить проверку"),async ()=>{if(Yes(L("Загрузить FFmpeg, ClamAV и антивирусные базы?")))await Maintain("prepare","");},true);
        var remove=ActionBtn(L("Удалить F2W навсегда…"),()=>{
            if(!Yes(L("Удалить F2W и данные?")+"\n"+L("Приложение, его видео и настройки будут удалены безвозвратно. Исходники импорта сохранятся.")))return;
            Process.Start(Path.Combine(app,portable?"Uninstall.cmd":"unins000.exe"));Close();
        });
        move.IsEnabled=setup.IsEnabled=remove.IsEnabled=!busy;
        var open=ActionBtn(L("Открыть папку"),()=>Process.Start(new ProcessStartInfo(S(disk,"path")){UseShellExecute=true}));
        var links=new WrapPanel();
        links.Children.Add(open);links.Children.Add(Gap(move,9));links.Children.Add(Gap(Btn(L("Хранилище"),()=>Navigate("Хранилище")),9));
        Block("Папка с видео","folder",Text(S(disk,"path"),14,muted),links);
        setup.HorizontalAlignment=HorizontalAlignment.Left;
        Block("Проверка файлов","check",Text(L("Нужны FFmpeg и ClamAV. Обновляйте базы перед загрузкой."),14,muted),setup);
        remove.HorizontalAlignment=HorizontalAlignment.Left;remove.Background=BrushOf("#55B13440");
        Block("F2W   "+current,"bin",Text(L("Приложение, его видео и настройки будут удалены безвозвратно. Исходники импорта сохранятся."),14,muted),remove);
    }
    [STAThread] public static int Main(string[] args){
        if(args.Length==2&&args[0]=="--system-proxy")return ProxyFor(args[1]);
        smoke=args.Contains("--smoke");Log("Startup");
        bool primary;
        using(var mutex=new Mutex(true,"F2WDesktop",out primary)){
            if(!primary)return 2;
            try {
                var application=new Application();var w=new F2W();Log("Window");
                w.Loaded+=async (s,e)=>{
                    try {
                        bool first=!File.Exists(pref);
                        await w.Navigate(first&&!smoke?"Настройки":"Главная");
                        if(smoke){foreach(var page in new[]{"Поиск","Медиатека","Настройки","Хранилище","Загрузки"})await w.Navigate(page);w.Screenshot(0);w.Screenshot(1);if(args.Contains("--preview"))await w.HomePreview();Log("OK");w.Close();}
                        else {
                            if(first)w.Save();
                            w.timer.Start();
                            if(args.Length==2&&args[0]=="--updated")await CleanupUpdater(args[1]);
                            else await w.CheckUpdate(true);
                        }
                    }catch(Exception err){if(smoke){Log(err.ToString());Environment.Exit(3);}w.notice.Text=err.Message;}
                };
                return application.Run(w);
            }catch(Exception err){if(!smoke)MessageBox.Show(err.Message,"F2W");else Log(err.ToString());return 1;}
        }
    }
}
