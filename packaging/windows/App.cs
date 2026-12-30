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
    readonly StackPanel menu=new StackPanel(),body=new StackPanel();
    readonly TextBlock notice=new TextBlock {TextWrapping=TextWrapping.Wrap,Foreground=Brushes.LightSalmon};
    readonly TextBox query=new TextBox {FontSize=17,Padding=new Thickness(9)};
    readonly ScrollViewer scroll=new ScrollViewer {VerticalScrollBarVisibility=ScrollBarVisibility.Auto};
    readonly DispatcherTimer timer=new DispatcherTimer {Interval=TimeSpan.FromSeconds(2)};
    readonly Brush blue=BrushOf("#91C5FF"),surface=BrushOf("#272A32");
    bool refreshing,maintenance,closing;
    string page="",playing;
    MediaElement video;
    static Brush BrushOf(string s){return (Brush)new BrushConverter().ConvertFromString(s);}
    string L(string key){return words.ContainsKey(key)?words[key][lang]:key;}
    static string S(Row r,string k){return r!=null && r.ContainsKey(k)?Convert.ToString(r[k]):"";}
    static double N(Row r,string k){return r!=null && r.ContainsKey(k)?Convert.ToDouble(r[k]):0;}
    static List<Row> Rows(object o){return ((System.Collections.IEnumerable)o).Cast<Row>().ToList();}
    static string Size(double n){return n>=1e9?(n/1e9).ToString("0.##")+" GB":(n/1e6).ToString("0.##")+" MB";}
    static string Key(Row j){return S(j,"key");}
    static Row Saved(Row j){return (Row)j["saved"];}
    string Label(Row j){var map=j.ContainsKey("labels")?j["labels"] as Row:null;var name=S(map,codes[lang]);return name==""?L(S(j,"name")):name;}
    void Save(){File.WriteAllText(pref,json.Serialize(prefs),new UTF8Encoding(false));}
    static TextBlock Text(string text,int size=15){return new TextBlock {Text=text,FontSize=size,VerticalAlignment=VerticalAlignment.Center,TextWrapping=TextWrapping.Wrap,Margin=new Thickness(7,8,7,8)};}
    async Task Guard(Func<Task> fn){
        try {notice.Text="";await fn();}
        catch(Exception e){notice.Text=L(e.GetBaseException().Message);}
    }
    Button Btn(string label,Func<Task> fn,bool primary=false){
        var b=new Button {Content=label,Padding=new Thickness(13,10,13,10),Background=primary?blue:surface,Foreground=primary?Brushes.Black:Brushes.White,Margin=new Thickness(3),BorderThickness=new Thickness(0),FontSize=14,HorizontalContentAlignment=HorizontalAlignment.Left};
        b.Click+=async (sender,args)=>{b.IsEnabled=false;await Guard(fn);b.IsEnabled=true;};
        return b;
    }
    Button ActionBtn(string label,Action fn,bool primary=false){return Btn(label,()=>{fn();return Task.FromResult(0);},primary);}
    void Line(string text,params Control[] actions){
        var row=new DockPanel {Margin=new Thickness(0,3,0,3),Background=BrushOf("#1F2229")};
        foreach(var c in actions.Reverse()){DockPanel.SetDock(c,Dock.Right);row.Children.Add(c);}
        row.Children.Add(Text(text));body.Children.Add(row);
    }
    bool Yes(string message){return MessageBox.Show(this,message,"F2W",MessageBoxButton.YesNo,MessageBoxImage.Warning,MessageBoxResult.No)==MessageBoxResult.Yes;}
    void StartEngine(){
        Directory.CreateDirectory(home);
        worker=Process.Start(new ProcessStartInfo(Path.Combine(app,"node.exe"),"\""+Path.Combine(app,"engine","desktop.js")+"\""){
            WorkingDirectory=home,UseShellExecute=false,CreateNoWindow=true,RedirectStandardInput=true,RedirectStandardOutput=true,StandardOutputEncoding=new UTF8Encoding(false)});
    }
    async Task<List<Row>> Call(string op,string id="",string arg=""){
        await bridge.WaitAsync();
        try {
            var bytes=Encoding.UTF8.GetBytes(json.Serialize(new {op,id,arg,seq=++seq})+"\n");
            await worker.StandardInput.BaseStream.WriteAsync(bytes,0,bytes.Length);
            await worker.StandardInput.BaseStream.FlushAsync();
            Log("Request "+op);var line=await worker.StandardOutput.ReadLineAsync();Log("Reply "+op);
            if(line==null)throw new IOException("F2W engine stopped. Check the library drive.");
            var reply=json.DeserializeObject(line) as Row;
            if(reply.ContainsKey("error"))throw new Exception(S(reply,"error"));
            return Rows(reply["result"]);
        } finally {bridge.Release();}
    }
    void StopVideo(){
        if(video==null)return;
        prefs[playing]=video.Position.TotalSeconds;Save();video.Stop();video.Close();video=null;
    }
    void Clear(string key,string heading){
        StopVideo();page=key;generation++;notice.Text="";body.Children.Clear();scroll.ScrollToTop();
        body.Children.Add(Text(heading,25));
        Menu();
    }
    void Menu(){
        menu.Children.Clear();
        var logo=Text("F2W",33);logo.Foreground=blue;logo.FontWeight=FontWeights.Bold;menu.Children.Add(logo);var motto=Text("F R E E   T O   W A T C H",11);motto.Foreground=Brushes.LightGray;motto.Margin=new Thickness(9,0,0,27);menu.Children.Add(motto);
        foreach(var item in new[]{"Медиатека","Поиск","Загрузки","Хранилище","Настройки"}){
            var key=item;
            menu.Children.Add(Btn(L(key),()=>Navigate(key),page==key));
        }
        menu.Children.Add(Btn("+  "+L("Добавить видео"),Import));
    }
    F2W(){
        Title="F2W";Width=1150;Height=780;MinWidth=860;MinHeight=570;
        WindowStartupLocation=WindowStartupLocation.CenterScreen;Background=BrushOf("#13151B");Foreground=Brushes.White;
        foreach(var line in File.ReadAllLines(Path.Combine(app,"locale.txt"))){
            var cols=line.Split('|');if(cols.Length==5)words[cols[0]]=cols;
        }
        if(File.Exists(pref))prefs=json.Deserialize<Row>(File.ReadAllText(pref));
        lang=Math.Max(0,Array.IndexOf(codes,S(prefs,"lang")));
        var shell=new DockPanel {Margin=new Thickness(18)};
        menu.Width=205;menu.Margin=new Thickness(0,0,20,0);
        DockPanel.SetDock(menu,Dock.Left);shell.Children.Add(menu);
        var bar=new DockPanel();var go=Btn("→",Search,true);DockPanel.SetDock(go,Dock.Right);
        bar.Children.Add(go);query.Margin=new Thickness(5);bar.Children.Add(query);
        DockPanel.SetDock(bar,Dock.Top);shell.Children.Add(bar);
        DockPanel.SetDock(notice,Dock.Top);shell.Children.Add(notice);
        scroll.Content=body;shell.Children.Add(scroll);Content=shell;
        query.KeyDown+=async (s,e)=>{if(e.Key==System.Windows.Input.Key.Enter)await Guard(Search);};
        Closing+=(s,e)=>{if(maintenance){e.Cancel=true;return;}closing=true;timer.Stop();StopVideo();worker.StandardInput.Close();};
        timer.Tick+=async (s,e)=>{
            if(page!="Загрузки"||refreshing||maintenance||closing)return;
            refreshing=true;try {await Guard(()=>Navigate("Загрузки"));}finally {refreshing=false;}
        };
        StartEngine();
    }
    async Task Import(){
        var dialog=new Microsoft.Win32.OpenFileDialog {Multiselect=true,Filter="Video|*.mp4;*.mov;*.m4v;*.mkv"};
        if(dialog.ShowDialog(this)!=true)return;
        foreach(var file in dialog.FileNames)await Call("import","",file);
        await Navigate("Загрузки");
    }
    async Task Search(){
        if(String.IsNullOrWhiteSpace(query.Text)){query.Focus();return;}
        await Results("titles",codes[lang],query.Text,query.Text);
    }
    async Task Results(string op,string id,string arg,string heading){
        Clear("Поиск",heading);var g=generation;
        var pending=Text("…");body.Children.Add(pending);
        var rows=await Call(op,id,arg);if(g!=generation)return;
        body.Children.Remove(pending);
        if(op!="titles")body.Children.Add(Btn("←  "+L("Поиск"),Search));
        if(rows.Count==0)body.Children.Add(Text(L("Совпадений нет")));
        foreach(var r in rows){
            var k=S(r,"id");var name=Label(r);
            if(op=="titles")Line(name+"    "+S(r,"year"),Btn(L("Сезоны"),()=>Results("seasons",k,"",name)));
            else if(op=="seasons"){
                var title=heading+"   ·   "+L("Сезон")+" "+name;
                Line(title,Btn(L("Выбор серий"),()=>Results("choices",k,"",title)));
            } else {
                var files=Rows(r["variants"]);var missing=files.Where(f=>S(f,"action")=="download").ToList();
                var label=name+"   ·   "+S(r,"quality")+"p";
                body.Children.Add(Text(label,19));
                if(missing.Count>0)body.Children.Add(Btn(L("Скачать")+"  ·  "+missing.Count,async ()=>{
                    if(!Yes(heading+"\n"+label+"\n"+L("Файлы")+" "+missing.Count))return;
                    foreach(var f in missing)await Call("download",S(f,"id"));
                    await Navigate("Загрузки");
                },true));
                foreach(var f in files){
                    var local=S(f,"action")=="play";
                    Line(L("Серия")+" "+S(f,"number"),Btn(L(local?"Смотреть":"Скачать"),async ()=>{
                        if(local){
                            var file=(await Call("jobs")).FirstOrDefault(x=>Key(x)==Key(f)&&S(x,"status")=="ready");
                            if(file!=null)Play(file);else await Navigate("Загрузки");
                        }else {await Call("download",S(f,"id"));await Navigate("Загрузки");}
                    }));
                }
            }
        }
    }
    void Play(Row r){
        Clear("player",S(r,"name"));playing=Key(r);
        var player=new MediaElement {Height=Math.Max(255,ActualHeight-290),LoadedBehavior=MediaState.Manual,UnloadedBehavior=MediaState.Close};
        video=player;var slider=new Slider {Minimum=0,Maximum=N(r,"duration"),Margin=new Thickness(12)};
        var tick=new DispatcherTimer {Interval=TimeSpan.FromSeconds(1)};
        tick.Tick+=(s,e)=>{if(video!=player){tick.Stop();return;}if(!slider.IsMouseCaptureWithin)slider.Value=player.Position.TotalSeconds;};
        slider.PreviewMouseLeftButtonUp+=(s,e)=>player.Position=TimeSpan.FromSeconds(slider.Value);
        player.MediaFailed+=(s,e)=>notice.Text=e.ErrorException.Message;
        player.MediaOpened+=(s,e)=>{var pos=N(prefs,playing);if(pos>2&&pos<slider.Maximum-4)player.Position=TimeSpan.FromSeconds(pos);tick.Start();};
        player.MediaEnded+=(s,e)=>{player.Stop();};
        player.Source=new Uri(Path.Combine(S(r,"directory"),playing+".mp4"));
        body.Children.Add(player);body.Children.Add(slider);
        Line("",ActionBtn("▶",player.Play),ActionBtn("Ⅱ",player.Pause),Btn(L("Назад"),()=>Navigate("Медиатека")));
        player.Play();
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
        Clear("Хранилище",L("Хранилище"));
        query.Text=lang==0?"Северный ветер":"Northern Wind";
        ShowDisk(new Row{{"limit",30000000000L},{"used",12800000000L},{"total",512000000000L},{"free",187300000000L}},"Хранилище");
        var list=new List<Row>();
        for(int i=1;i<=5;i++){
            var title=lang==0?"Северный ветер":"Northern Wind";
            var size=1300000000L+i*50000000L;
            list.Add(new Row{{"name",title+" · S01E0"+i},{"studio","Studio A"},{"quality",1080},{"size",size},
                {"saved",new Row{{"group","demo"},{"title",title},{"season",1},{"episode",i},{"bytes",size}}}});
        }
        var movie=lang==0?"Тихий океан":"Pacific";
        list.Add(new Row{{"name",movie},{"quality",1080},{"size",5440000000L},
            {"saved",new Row{{"group","movie"},{"title",movie},{"bytes",5440000000L}}}});
        ShowTitles(list,true);
        UpdateLayout();
        var bitmap=new System.Windows.Media.Imaging.RenderTargetBitmap((int)ActualWidth,(int)ActualHeight,96,96,PixelFormats.Pbgra32);
        bitmap.Render(this);
        var encoder=new System.Windows.Media.Imaging.PngBitmapEncoder();
        encoder.Frames.Add(System.Windows.Media.Imaging.BitmapFrame.Create(bitmap));
        using(var file=File.Create(Path.Combine(Path.GetTempPath(),"windows-"+codes[lang]+".png")))encoder.Save(file);
    }
    async Task Navigate(string key){
        Clear(key,L(key));var g=generation;
        if(key=="Поиск"){query.Focus();return;}
        var all=await Call("jobs");if(g!=generation)return;
        var ready=all.Where(r=>S(r,"status")=="ready").ToList();
        if(key=="Загрузки"){
            var queue=all.Except(ready).ToList();
            if(queue.Count==0)body.Children.Add(Text(L("Очередь пуста")));
            if(queue.Any(r=>S(r,"status")=="paused"))body.Children.Add(Btn(L("Возобновить"),async ()=>{await Call("resume");}));
            foreach(var j in queue)Line(S(j,"name")+"\n"+L(S(j,"stage"))+" "+S(j,"progress"),Btn(L("Отменить"),async ()=>{await Call("cancel",Key(j));}));
            return;
        }
        var storage=key=="Хранилище";
        if(storage||key=="Настройки"){
            var disk=(Row)(await Call("storage")).First()["storage"];if(g!=generation)return;
            if(!storage){Settings(disk,all.Any(r=>S(r,"status")!="ready"&&S(r,"status")!="error"));return;}
            ShowDisk(disk,key);
        }
        ShowTitles(ready,storage);
    }
    void ShowDisk(Row disk,string key){
            var lim=N(disk,"limit");
            var meter=new ProgressBar {Maximum=Math.Max(lim,N(disk,"used")),Value=N(disk,"used"),Foreground=blue,Background=surface,BorderThickness=new Thickness(0),Height=6,Margin=new Thickness(5,12,5,12)};
            body.Children.Add(meter);
            Line(L("Занято")+"   "+Size(N(disk,"used"))+" / "+(lim>0?Size(lim):L("Без лимита"))+"    ·    "+L("Свободно")+"   "+Size(N(disk,"free"))+" / "+Size(N(disk,"total")));
            var box=new TextBox {Text=(lim/1e9).ToString(),Width=85,Padding=new Thickness(7)};
            Line(L("Лимит F2W")+" ("+L("ГБ")+", 0 = ∞)",box,Btn(L("Сохранить"),async ()=>{await Call("setLimit","",box.Text);await Navigate(key);}));
    }
    void ShowTitles(List<Row> ready,bool storage){
        if(ready.Count==0)body.Children.Add(Text(L("Пока нет видео")));
        foreach(var title in ready.GroupBy(r=>S(Saved(r),"group")).OrderByDescending(t=>t.Sum(r=>N(r,"size")))){
            var name=L(S(Saved(title.First()),"title"));
            var heading=name+"  ·  "+Size(title.Sum(r=>N(Saved(r),"bytes")));
            if(storage)Line(heading,Btn(L("Удалить тайтл"),()=>Remove(title,name)));else body.Children.Add(Text(heading,20));
            foreach(var season in title.GroupBy(r=>N(Saved(r),"season")).OrderBy(t=>t.Key)){
                if(season.Key>0){
                    var group=L("Сезон")+" "+season.Key;
                    if(storage)Line("   "+group+"  ·  "+Size(season.Sum(r=>N(Saved(r),"bytes"))),Btn(L("Удалить сезон"),()=>Remove(season,name+"  "+group)));
                    else body.Children.Add(Text(group));
                }
                foreach(var item in season.OrderBy(r=>N(Saved(r),"episode"))){
                    var desc=S(item,"name")+"   "+S(item,"studio")+"   "+S(item,"quality")+"p  ·  "+Size(N(Saved(item),"bytes"));
                    Line(desc,storage?Btn(L("Удалить"),()=>Remove(new[]{item},desc)):ActionBtn(L("Смотреть"),()=>Play(item),true));
                }
            }
        }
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
        UpdateSettings();
        var choice=new ComboBox {ItemsSource=new[]{"Русский","English","Français","Deutsch","简体中文"},SelectedIndex=lang,MinWidth=160,Padding=new Thickness(6)};
        choice.SelectionChanged+=async (s,e)=>{lang=choice.SelectedIndex;prefs["lang"]=codes[lang];Save();await Guard(()=>Navigate("Настройки"));};
        Line(L("Язык"),choice);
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
        Line(L("Папка с видео")+"\n"+S(disk,"path"),move);
        Line(L("Нужны FFmpeg и ClamAV. Обновляйте базы перед загрузкой."),setup);
        Line(L("Приложение, его видео и настройки будут удалены безвозвратно. Исходники импорта сохранятся."),remove);
    }
    [STAThread] public static int Main(string[] args){
        smoke=args.Contains("--smoke");Log("Startup");
        bool primary;
        using(var mutex=new Mutex(true,"F2WDesktop",out primary)){
            if(!primary)return 2;
            try {
                var application=new Application();var w=new F2W();Log("Window");
                w.Loaded+=async (s,e)=>{
                    try {
                        await w.Navigate("Медиатека");
                        if(smoke){foreach(var page in new[]{"Настройки","Хранилище","Загрузки"})await w.Navigate(page);w.Screenshot(0);w.Screenshot(1);Log("OK");w.Close();}
                        else {
                            if(!File.Exists(pref)){await w.Navigate("Настройки");w.Save();}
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
