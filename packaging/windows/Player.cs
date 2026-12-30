using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Media;
using System.Windows.Input;
using Row=System.Collections.Generic.Dictionary<string,object>;
using Keys=System.Windows.Input.Key;
using System.Windows.Threading;

partial class F2W {
    Row currentVideo;
    bool full,paused,opened,finished,temporaryAudio;
    int trackIndex;
    WindowState previousState;
    Slider timeline,volume;
    Button toggle,sound,skip,previous,forward,settings,episodesButton;
    StackPanel episodeControls;
    Border episodePanel;
    ScrollViewer episodeScroll;
    Popup options;
    TextBlock played,length;
    FrameworkElement playerHead,playerBar;
    DateTime lastMotion;
    readonly DispatcherTimer playbackTimer=new DispatcherTimer {Interval=TimeSpan.FromMilliseconds(400)};
    double duration,persisted;
    string Scope {get{return "skip."+S(currentVideo,"skipScope")+".";}}
    int Interval(int i){
        var k=Scope+i;
        return prefs.ContainsKey(k)?(int)N(prefs,k):i==0?0:90;
    }
    Row Neighbor(string direction){
        var latest=local.FirstOrDefault(x=>Key(x)==playing)??currentVideo;
        return local.FirstOrDefault(x=>Key(x)==S(latest,direction));
    }
    Row NextFile(){return Neighbor("nextKey");}
    Row PreviousFile(){return Neighbor("previousKey");}
    bool IsSeries {get{return currentVideo!=null && currentVideo.ContainsKey("saved") && Saved(currentVideo).ContainsKey("episode");}}
    void UpdateNeighbors(){
        previous.IsEnabled=PreviousFile()!=null;
        forward.IsEnabled=NextFile()!=null;
    }
    List<Row> SeriesFiles(){
        var group=S(Saved(currentVideo),"group");
        return local.Where(r=>r.ContainsKey("saved") && S(Saved(r),"group")==group && Saved(r).ContainsKey("episode"))
            .OrderBy(r=>N(Saved(r),"season")).ThenBy(r=>N(Saved(r),"episode"))
            .ThenBy(r=>S(r,"studio")).ThenByDescending(r=>N(r,"quality")).ToList();
    }
    Button EpisodeControl(string icon,string title,string key,Action action,bool trailing=false){
        var label=Text(L(title),14,ink,true);
        var symbol=Icon(icon,blue,16);
        var content=trailing?Across(label,Gap(symbol,8)):Across(Gap(symbol,0,0,8),label);
        var button=Clickable(content,action,surface,18,L(title)+" ("+key+")");
        button.Padding=new Thickness(15,8,15,8);
        button.HorizontalContentAlignment=HorizontalAlignment.Center;
        return button;
    }
    bool ChoosingEpisode {get{return episodePanel!=null && episodePanel.Visibility==Visibility.Visible;}}
    void CloseEpisodes(){
        if(episodePanel==null)return;
        episodePanel.Visibility=Visibility.Collapsed;
        episodePanel.Child=null;episodeScroll=null;
        lastMotion=DateTime.UtcNow;
    }
    void ToggleEpisodes(){
        if(!IsSeries)return;
        if(ChoosingEpisode){CloseEpisodes();return;}
        var rows=Stack();
        Button selected=null;
        foreach(var season in SeriesFiles().GroupBy(r=>N(Saved(r),"season"))){
            rows.Children.Add(Gap(Text(L("Сезон")+" "+season.Key,13,blue,true),10,10,0,6));
            foreach(var file in season){
                bool current=Key(file)==playing;
                var title=L("Серия")+" "+S(Saved(file),"episode");
                var info=VideoInfo(file);
                var description=Stack(Single(title,15,current?blue:ink,true),Gap(Single(info,12,muted),0,3));
                var seconds=current?video.Position.TotalSeconds:N(prefs,Key(file));
                if(seconds>1 && N(file,"duration")>0)description.Children.Add(Gap(Meter(seconds/N(file,"duration"),blue),0,7));
                var mark=Icon(current?"check":"play",current?blue:muted,15);
                var pick=Clickable(Gap(Split(Gap(mark,16),description,true),12,9,12,9),()=>{
                    CloseEpisodes();
                    if(!current)Play(file);
                },current?BrushOf("#293E9CFF"):Brushes.Transparent,10,title+" · "+info);
                if(current)selected=pick;
                rows.Children.Add(Gap(pick,0,0,0,3));
            }
        }
        var close=Round("clear",CloseEpisodes,L("Закрыть"));
        var header=Split(close,Stack(Text(L("Серии"),18,ink,true),Single(L(S(Saved(currentVideo),"title")),13,muted)),true);
        episodeScroll=new ScrollViewer{Content=rows,VerticalScrollBarVisibility=ScrollBarVisibility.Auto,HorizontalScrollBarVisibility=ScrollBarVisibility.Disabled};
        episodePanel.Child=SplitTop(Gap(header,6,2,3,10),episodeScroll);
        episodePanel.Visibility=Visibility.Visible;
        if(selected!=null)selected.Loaded+=(s,e)=>selected.BringIntoView();
        episodePanel.Opacity=0;FadeTo(episodePanel,1,140);
        playerBar.Visibility=Visibility.Visible;
    }
    static DockPanel SplitTop(UIElement header,UIElement rest){
        var panel=new DockPanel();
        DockPanel.SetDock(header,Dock.Top);
        panel.Children.Add(header);panel.Children.Add(rest);
        return panel;
    }
    Task BackFromVideo(){
        if(!IsSeries)return Navigate("Медиатека");
        var saved=Saved(currentVideo);
        var files=SeriesFiles();
        if(files.Count==0)return Navigate("Медиатека");
        ShowSeries(L(S(saved,"title")),files,playing);
        return Task.FromResult(0);
    }
    static string Clock(double time){return TimeSpan.FromSeconds(Math.Max(0,time)).ToString(@"h\:mm\:ss");}
    double Speed {get{return prefs.ContainsKey("rate")?N(prefs,"rate"):1;}}
    void ContinueTile(){
        var r=local.Where(x=>N(prefs,Key(x))>1).OrderByDescending(x=>N(prefs,"seen."+Key(x))).FirstOrDefault();
        if(r==null)return;
        var pos=N(prefs,Key(r));var total=N(r,"duration");
        var details=Stack(Text(L("Продолжить просмотр"),13,blue,true),Gap(Single(S(r,"name"),16,ink,true),0,3),Single(VideoInfo(r),13,muted));
        var progress=Stack(Text(Clock(pos)+" / "+Clock(total),12,muted),Gap(Meter(pos/Math.Max(1,total),blue),0,8));
        progress.Width=142;
        var row=Split(Gap(Poster(Cover(r),48,65,8),0,0,15),Split(Across(progress,Gap(Icon("play",blue,25),20)),details,true));
        body.Children.Add(Gap(Clickable(Gap(row,14,14,20,14),()=>Play(r),card,16),0,0,0,20));
    }
    void FitPlayer(){
        if(video==null)return;
        var extra=IsSeries?48:0;
        video.Margin=full?new Thickness(0):new Thickness(0,60,0,105+extra);
        if(episodePanel!=null)episodePanel.MaxHeight=Math.Max(180,Math.Min(460,shell.ActualHeight-(full?196:240)));
        video.Height=Math.Max(200,shell.ActualHeight-(full?0:203+extra)-(notice.Visibility==Visibility.Visible?36:0));
    }
    void FullScreen(){
        if(video==null)return;
        if(!full){
            previousState=WindowState;WindowState=WindowState.Normal;WindowStyle=WindowStyle.None;
            WindowState=WindowState.Maximized;full=true;
        }else{
            WindowState=WindowState.Normal;WindowStyle=WindowStyle.SingleBorderWindow;WindowState=previousState;full=false;
        }
        lastMotion=DateTime.UtcNow;
        body.Margin=full?new Thickness(0):new Thickness(30,0,30,36);
        FitPlayer();
    }
    void SaveTime(){
        if(!opened||video==null)return;
        persisted=video.Position.TotalSeconds;
        prefs[playing]=finished||persisted<2||persisted>=duration-3?0:persisted;
        Save();
    }
    async Task ReleaseTrack(){
        try{await Call("releaseAudio");}catch(Exception e){Log(e.Message);}
    }
    void StopVideo(bool keepFull=false){
        if(video==null)return;
        if(full&&!keepFull)FullScreen();
        CloseEpisodes();episodePanel=null;
        if(options!=null)options.IsOpen=false;
        playbackTimer.Stop();SaveTime();video.Stop();video.Close();video=null;opened=false;
        if(temporaryAudio&&!closing){var cleanup=ReleaseTrack();}
        temporaryAudio=false;currentVideo=null;
    }
    void Seek(double time){
        if(!opened)return;
        finished=false;
        video.Position=TimeSpan.FromSeconds(Math.Min(duration,Math.Max(0,time)));
        lastMotion=DateTime.UtcNow;
    }
    void TogglePlayback(){
        if(video==null)return;
        if(paused){if(finished)Seek(0);video.Play();}
        else video.Pause();
        paused=!paused;toggle.Content=Icon(paused?"play":"pause",Brushes.Black,20);
    }
    void Mute(){
        video.IsMuted=!video.IsMuted;
        sound.Content=Icon(video.IsMuted?"mute":"volume",ink,18);
    }
    int SkipAction(){
        double time=video.Position.TotalSeconds,end=Interval(0)+Interval(1),tail=Interval(2);
        if(time>=Interval(0)&&time<end&&end<duration-tail)return 1;
        if(tail>0&&tail<duration/2&&time>=duration-tail&&time<duration-.25)return 2;
        return 0;
    }
    async Task SkipNow(){
        var action=SkipAction();
        if(action==1)Seek(Interval(0)+Interval(1));
        if(action==2){
            finished=true;var next=NextFile();
            if(next!=null)Play(next,true);else await BackFromVideo();
        }
    }
    void Previous(){
        var previousFile=PreviousFile();if(previousFile!=null)Play(previousFile);
    }
    void Next(){
        var next=NextFile();if(next!=null)Play(next);
    }
    async void PlayerKey(object sender,KeyEventArgs e){
        if(video==null||maintenance||Keyboard.Modifiers!=ModifierKeys.None||options!=null&&options.IsOpen)return;
        lastMotion=DateTime.UtcNow;
        if(ChoosingEpisode && (e.Key==Keys.Escape||e.Key==Keys.E)){
            if(!e.IsRepeat)CloseEpisodes();
            e.Handled=true;return;
        }
        switch(e.Key){
            case Keys.E:if(!e.IsRepeat)ToggleEpisodes();break;
            case Keys.F:case Keys.F11:if(!e.IsRepeat)FullScreen();break;
            case Keys.Space:if(!e.IsRepeat)TogglePlayback();break;
            case Keys.M:if(!e.IsRepeat)Mute();break;
            case Keys.P:if(!e.IsRepeat)Previous();break;
            case Keys.N:if(!e.IsRepeat)Next();break;
            case Keys.S:if(!e.IsRepeat)await Guard(SkipNow);break;
            case Keys.Left:Seek(video.Position.TotalSeconds-10);break;
            case Keys.Right:Seek(video.Position.TotalSeconds+10);break;
            case Keys.Up:volume.Value=Math.Min(1,volume.Value+.05);break;
            case Keys.Down:volume.Value=Math.Max(0,volume.Value-.05);break;
            case Keys.Escape:if(full)FullScreen();else await Guard(BackFromVideo);break;
            default:return;
        }
        e.Handled=true;
    }
    void TickPlayback(){
        if(video==null||!opened)return;
        var pos=video.Position.TotalSeconds;
        if(!timeline.IsMouseCaptureWithin)timeline.Value=pos;
        played.Text=Clock(timeline.Value);
        if(Math.Abs(pos-persisted)>=4)SaveTime();
        var action=SkipAction();
        skip.Visibility=action==0?Visibility.Collapsed:Visibility.Visible;
        if(action>0)skip.Content=Text(L(action==1?"Пропустить заставку":"Пропустить титры"),13,Brushes.Black,true);
        UpdateNeighbors();
        bool hide=full&&!ChoosingEpisode&&!paused&&!options.IsOpen&&!playerBar.IsMouseOver&&!playerHead.IsMouseOver&&(DateTime.UtcNow-lastMotion).TotalSeconds>3;
        playerHead.Visibility=playerBar.Visibility=hide?Visibility.Hidden:Visibility.Visible;
    }
    async Task AudioTrack(int index){
        if(!opened||maintenance||index==trackIndex)return;
        options.IsOpen=false;
        var file=currentVideo;double pos=video.Position.TotalSeconds;
        var path=Path.Combine(S(file,"directory"),playing+".mp4");
        maintenance=true;ContentPanel(false);notice.Text=L("Подготовка…");
        SaveTime();opened=false;video.Close();
        try {
            if(index==0){await Call("releaseAudio");temporaryAudio=false;}
            else {
                path=S((await Call("audioCopy",playing,index.ToString())).First(),"name");
                temporaryAudio=true;
            }
            trackIndex=index;
            notice.Text="";
        } catch(Exception e){trackIndex=0;notice.Text=L(e.Message);}
        finally{
            maintenance=false;ContentPanel(true);OpenSource(path,pos);
        }
    }
    void OpenSource(string path,double initial){
        var player=video;
        RoutedEventHandler ready=null;
        ready=(s,e)=>{
            player.MediaOpened-=ready;
            if(player!=video)return;
            opened=true;
            if(player.NaturalDuration.HasTimeSpan)duration=player.NaturalDuration.TimeSpan.TotalSeconds;
            timeline.Maximum=duration;length.Text=Clock(duration);
            player.SpeedRatio=Speed;
            if(initial>1&&initial<duration-3)Seek(initial);
            if(paused)player.Pause();
            lastMotion=DateTime.UtcNow;playbackTimer.Start();
        };
        player.MediaOpened+=ready;
        player.Source=new Uri(path);player.Play();
    }
    Button Round(string icon,Action click,string help){
        var b=Clickable(Icon(icon,ink,18),click,surface,20,help);b.Width=b.Height=38;return b;
    }
    void PlayerOptions(){
        var content=Stack(Text(L("Воспроизведение"),18,ink,true));
        var autoplay=new CheckBox{Template=(ControlTemplate)Resources["Switch"],Content=L("Автопереход к следующей серии"),
            Foreground=ink,IsChecked=S(prefs,"noNext")!="1",FontSize=14};
        autoplay.Click+=(s,e)=>{prefs["noNext"]=autoplay.IsChecked==true?"0":"1";Save();};
        content.Children.Add(Gap(autoplay,0,14,0,12));
        var speeds=new WrapPanel();
        foreach(var rate in new[]{.5,.75,1,1.25,1.5,1.75,2}){
            var rateButton=ActionBtn(rate+"×",()=>{video.SpeedRatio=rate;prefs["rate"]=rate;Save();options.IsOpen=false;},Speed==rate);
            rateButton.Padding=new Thickness(9,7,9,7);speeds.Children.Add(Gap(rateButton,0,0,5,6));
        }
        content.Children.Add(Gap(Text(L("Скорость"),13,muted),0,0,0,7));content.Children.Add(speeds);
        if(currentVideo.ContainsKey("versions")){
            var keys=((System.Collections.IEnumerable)currentVideo["versions"]).Cast<string>().ToList();
            if(keys.Count>1){
                content.Children.Add(Gap(Text(L("Версия на диске"),13,muted),0,7,0,6));
                foreach(var f in local.Where(x=>keys.Contains(Key(x)))){
                    content.Children.Add(Gap(ActionBtn(VideoInfo(f),()=>Play(f,false,video.Position.TotalSeconds),Key(f)==playing),0,0,0,4));
                }
            }
        }
        if(currentVideo.ContainsKey("tracks")){
            var tracks=Rows(currentVideo["tracks"]);
            content.Children.Add(Gap(Text(L("Звук"),13,muted),0,8,0,6));
            for(int i=0;i<tracks.Count;i++){
                int index=i;
                string label=S(tracks[i],"lang")+"   ·   "+S(tracks[i],"title");
                content.Children.Add(tracks.Count==1?(UIElement)Text(label,14,ink):Gap(Btn(label,()=>AudioTrack(index),index==trackIndex),0,0,0,5));
            }
        }
        var labels=new[]{"Начало заставки","Длина заставки","Титры до конца"};
        for(int i=0;i<3;i++){
            int index=i;
            var input=Field();input.Background=surface;input.Text=Interval(i).ToString();input.Width=75;input.Padding=new Thickness(8,5,8,5);
            input.TextChanged+=(s,e)=>{
                int val;
                if(Int32.TryParse(input.Text,out val)&&val>=0&&val<=(index==0?21600:1800)){prefs[Scope+index]=val;input.Foreground=ink;}
                else input.Foreground=Brushes.LightSalmon;
            };
            content.Children.Add(Gap(Split(input,Text(L(labels[i])),true),0,9));
        }
        content.Children.Add(Gap(Text(L("Интервалы в секундах для этого сезона или видео. Ноль отключает пропуск."),12,muted),0,9,0,15));
        content.Children.Add(Text(L("Пробел — пауза · ← → 10 с · ↑ ↓ звук · F экран · M без звука · E серии · P назад · N далее · S пропуск"),13,muted));
        options.Child=Box(new ScrollViewer{Content=content,MaxHeight=Math.Max(320,ActualHeight-175),VerticalScrollBarVisibility=ScrollBarVisibility.Auto},16,18,BrushOf("#27282D"));
        options.IsOpen=true;
    }
    void Play(Row r,bool reset=false,double? at=null){
        var path=Path.Combine(S(r,"directory"),Key(r)+".mp4");
        if(!File.Exists(path)){notice.Text=L("Файл отсутствует на диске");return;}
        Clear("player");playing=Key(r);currentVideo=r;
        paused=finished=opened=false;trackIndex=0;duration=N(r,"duration");
        prefs["seen."+playing]=DateTime.UtcNow.Ticks;Save();
        var player=new MediaElement{LoadedBehavior=MediaState.Manual,UnloadedBehavior=MediaState.Close,Stretch=Stretch.Uniform};
        video=player;
        player.MediaFailed+=(s,e)=>{if(video==player)notice.Text=e.ErrorException.Message;};
        player.MediaEnded+=(s,e)=>{
            if(video!=player)return;
            finished=true;SaveTime();var next=NextFile();
            if(next!=null&&S(prefs,"noNext")!="1")Play(next,true);
            else {paused=true;toggle.Content=Icon("play",Brushes.Black,20);}
        };
        var layer=new Grid{Background=Brushes.Black};
        layer.PreviewMouseLeftButtonDown+=(s,e)=>{
            if(ChoosingEpisode&&!episodePanel.IsMouseOver&&!episodesButton.IsMouseOver){
                CloseEpisodes();e.Handled=true;
            }
        };
        layer.MouseLeftButtonDown+=(s,e)=>{if(e.ClickCount==2&&!ChoosingEpisode)FullScreen();};
        var head=Split(Gap(Btn("‹   "+L("Назад"),BackFromVideo),0,0,18),Single(S(r,"name"),16,ink,true));
        playerHead=Box(Split(Gap(Text(VideoInfo(r),13,muted),12),head,true),0,12,BrushOf("#B0000000"));
        playerHead.VerticalAlignment=VerticalAlignment.Top;
        timeline=new Slider{Template=(ControlTemplate)Resources["Timeline"],Maximum=Math.Max(1,duration),IsMoveToPointEnabled=true};
        timeline.PreviewMouseLeftButtonUp+=(s,e)=>Seek(timeline.Value);
        played=Text("0:00",13,muted);length=Text(Clock(duration),13,muted);
        var seek=Split(Gap(played,0,0,14),Split(Gap(length,14),timeline,true));
        toggle=Clickable(Icon("pause",Brushes.Black,20),TogglePlayback,blue,21);toggle.Width=toggle.Height=42;
        sound=Round("volume",Mute,L("Громкость"));
        volume=new Slider{Template=(ControlTemplate)Resources["Timeline"],Width=98,Maximum=1,Value=prefs.ContainsKey("volume")?N(prefs,"volume"):.8,IsMoveToPointEnabled=true};
        video.Volume=volume.Value;
        volume.ValueChanged+=(s,e)=>{if(video!=player)return;if(video.IsMuted)Mute();video.Volume=volume.Value;prefs["volume"]=volume.Value;};
        previous=EpisodeControl("back","Предыдущая серия","P",Previous);
        forward=EpisodeControl("next","Следующая серия","N",Next,true);
        episodesButton=EpisodeControl("episodes","Серии","E",ToggleEpisodes);
        episodesButton.Background=BrushOf("#353B86D9");
        episodeControls=Across(previous,Gap(episodesButton,10,0,10),forward);
        episodeControls.HorizontalAlignment=HorizontalAlignment.Center;
        episodeControls.Visibility=IsSeries?Visibility.Visible:Visibility.Collapsed;
        UpdateNeighbors();
        settings=Round("Настройки",PlayerOptions,L("Воспроизведение"));
        options=new Popup{PlacementTarget=settings,Placement=PlacementMode.Top,StaysOpen=false,AllowsTransparency=true,Width=420};
        options.Closed+=(s,e)=>Save();
        var actions=Across(toggle,Gap(ActionBtn("−10",()=>Seek(player.Position.TotalSeconds-10)),10),
            Gap(ActionBtn("+10",()=>Seek(player.Position.TotalSeconds+10)),7),Gap(sound,16),Gap(volume,8));
        var controls=Split(Across(settings,Gap(Round("full",FullScreen,L("На весь экран")),10)),actions,true);
        playerBar=Box(Stack(Gap(episodeControls,0,0,0,12),seek,Gap(controls,0,8)),0,14,BrushOf("#C0000000"));
        playerBar.VerticalAlignment=VerticalAlignment.Bottom;
        skip=Btn("",SkipNow,true);skip.Visibility=Visibility.Collapsed;
        skip.HorizontalAlignment=HorizontalAlignment.Right;skip.VerticalAlignment=VerticalAlignment.Bottom;
        var opening=Stack(Single(S(r,"name"),18,ink,true),Gap(Text(L("Открываем видео…"),13,blue),0,6));
        opening.HorizontalAlignment=HorizontalAlignment.Center;opening.IsHitTestVisible=false;
        foreach(FrameworkElement child in opening.Children)child.HorizontalAlignment=HorizontalAlignment.Center;
        player.Opacity=0;
        player.MediaOpened+=(s,e)=>{
            if(video!=player)return;
            FadeTo(player,1,170);FadeTo(opening,0,130);
        };
        player.MediaFailed+=(s,e)=>opening.Visibility=Visibility.Collapsed;
        layer.Children.Add(player);layer.Children.Add(opening);layer.Children.Add(playerHead);layer.Children.Add(playerBar);layer.Children.Add(Gap(skip,0,0,20,IsSeries?167:119));
        episodePanel=Box(null,18,14,BrushOf("#FA20232C"));
        episodePanel.Visibility=Visibility.Collapsed;
        episodePanel.VerticalAlignment=VerticalAlignment.Bottom;
        episodePanel.HorizontalAlignment=HorizontalAlignment.Center;
        episodePanel.Width=400;
        layer.Children.Add(Gap(episodePanel,0,0,0,152));
        layer.Opacity=0;body.Children.Add(layer);FadeTo(layer,1,140);
        FitPlayer();persisted=at??(reset?0:N(prefs,playing));
        OpenSource(path,persisted);
    }
}
