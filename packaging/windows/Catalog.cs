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
using System.Windows.Media.Imaging;
using System.Security.Cryptography;
partial class F2W {
    const string tv="https://static.tvmaze.com/uploads/images/";
    const string anime="https://anilibria.top/storage/releases/posters/";
    const string banner=tv+"original_untouched/225/563237.jpg";
    const string overlordBanner=tv+"original_untouched/228/570210.jpg";
    static readonly string[][] picks={
        new[]{"Фрирен","2023",anime+"9542/PaDTDJMU3ybqwWr5BRXydhSM8qbwIhBd.jpg"},
        new[]{"Во все тяжкие","2008",tv+"medium_portrait/501/1253519.jpg"},
        new[]{"Настоящий детектив","2014",tv+"medium_portrait/490/1226764.jpg"},
        new[]{"Семья шпиона","2022",anime+"9161/cd7NdGwnpqSltVbZQZ9PEbWYVG98JSvj.jpg"},
        new[]{"Одни из нас","2023",tv+"medium_portrait/563/1409008.jpg"},
        new[]{"Чёрное зеркало","2011",tv+"medium_portrait/564/1411764.jpg"},
        new[]{"Игра престолов","2011",tv+"medium_portrait/498/1245274.jpg"},
        new[]{"Ван-Пис","1999",anime+"10290/9hzZgHAJRHkGWLE8zXC0vORihiaOkZe9.jpg"},
        new[]{"Банши","2013",tv+"medium_portrait/504/1260183.jpg"}
    };
    static string Cover(Row r){
        if(S(r,"poster")!="")return S(r,"poster");
        if(S(r,"name").StartsWith("Повелитель"))return "https://smotret-anime.online/posters/16282.5648185934.jpg";
        foreach(var p in picks)if(S(r,"name").StartsWith(p[0]))return p[2];
        return "";
    }
    readonly System.Threading.SemaphoreSlim slots=new System.Threading.SemaphoreSlim(4);
    async Task LoadArt(Border frame,string source,int width,int g){
        Uri url;
        if(!Uri.TryCreate(source,UriKind.Absolute,out url)||url.Scheme!="https"||!url.IsDefaultPort||url.UserInfo!=""||
            !new[]{"static.tvmaze.com","anilibria.top","smotret-anime.online"}.Contains(url.Host))return;
        await slots.WaitAsync();
        try{
            if(closing||generation!=g)return;
            string key;
            using(var sha=SHA256.Create())key=BitConverter.ToString(sha.ComputeHash(System.Text.Encoding.UTF8.GetBytes(source))).Replace("-","").ToLowerInvariant();
            string path=Path.Combine(home,".data","art",key);
            bool cached=File.Exists(path);
            byte[] data=cached?await Task.Run(()=>File.ReadAllBytes(path)):Convert.FromBase64String(S((await Call("poster","",source)).First(),"name"));
            if(closing||generation!=g||data.Length>8000000)return;
            var image=await Task.Run(()=>{
                using(var stream=new MemoryStream(data)){
                    var pic=new BitmapImage();pic.BeginInit();pic.CacheOption=BitmapCacheOption.OnLoad;
                    pic.DecodePixelWidth=width;pic.StreamSource=stream;pic.EndInit();pic.Freeze();return pic;
                }
            });
            if(closing||generation!=g)return;
            frame.Background=new ImageBrush(image){Stretch=Stretch.UniformToFill};frame.Child=null;
            if(!cached&&!maintenance&&!smoke)await Call("art",key,Convert.ToBase64String(data));
        }catch(Exception e){Log("Poster unavailable: "+e.Message);}
        finally{slots.Release();}
    }
    readonly List<Task> previewTasks=new List<Task>();
    bool preview;
    Border Poster(string source,double width,double height,int radius){
        var frame=Box(Icon("film",muted,width<60?15:30),radius,0,Fade("#353538","#19191B"));
        frame.Width=width;frame.Height=height;
        if(preview)previewTasks.Add(LoadArt(frame,source,height>280?1600:360,generation));
        else if(!String.IsNullOrEmpty(source)&&!smoke){
            frame.Loaded+=async (s,e)=>{if(frame.Child!=null)await LoadArt(frame,source,height>280?1600:360,generation);};
        }
        return frame;
    }
    async Task Find(string name){query.Text=name;await Search();}
    void Back(Func<Task> fn){prefix.Children.Add(Gap(Tap(Gap(Icon("back",ink),8,8,8,8),fn,card,11,L("Назад")),0,0,12));}
    void Posters(IEnumerable<Row> items,Func<Row,Task> select){
        var grid=new UniformGrid{Columns=5,VerticalAlignment=VerticalAlignment.Top};
        foreach(var r in items){
            var pic=Poster(Cover(r),Double.NaN,200,13);
            pic.SizeChanged+=(s,e)=>{if(e.WidthChanged)pic.Height=Math.Round(pic.ActualWidth/.706);};
            var label=Label(r);
            var view=Stack(pic,Gap(Single(label,14,ink,true),1,6),Gap(Single(S(r,"year"),12,muted),1,2));
            var btn=Tap(view,()=>select(r),null,13);btn.ToolTip=label;
            grid.Children.Add(Gap(btn,8,0,8,18));
        }
        body.Children.Add(Gap(grid,-8,0,-8));
    }
    void Picks(bool all){
        var rows=picks.Take(all?9:5).Select(p=>new Row{{"name",p[0]},{"year",p[1]},{"poster",p[2]}});
        Posters(rows,r=>Find(Label(r)));
    }
    List<Row> local=new List<Row>();
    void HomePage(bool alternate=false){
        var series=local.Where(r=>S(r,"name").StartsWith("Повелитель")||S(r,"catalogTitle").StartsWith("Overlord")).OrderBy(r=>N(Saved(r),"season")).ThenBy(r=>N(Saved(r),"episode")).ToList();
        bool useAnime=series.Count>0&&!alternate;
        var feature=useAnime?series.OrderByDescending(r=>N(prefs,"seen."+Key(r))).First():local.FirstOrDefault(r=>Key(r)=="ok-7297997474550-1-480"||S(r,"name").StartsWith("Банши"));
        ContinueTile();
        var hero=new Grid{Height=310};
        var art=Poster(useAnime?overlordBanner:banner,Double.NaN,310,22);
        if(art.Child!=null)art.Child.Opacity=0;
        hero.Children.Add(art);hero.Children.Add(Box(null,22,0,Fade("#EE000000","#00000000",0)));
        hero.Children.Add(Box(null,22,0,Fade("#00000000","#98000000",90)));
        string title=useAnime?L("Повелитель"):L("Банши");
        string info=useAnime?L("Аниме, фэнтези")+"   ·   "+VideoInfo(feature):"2013   ·   "+L("Криминал, драма")+"   ·   18+";
        var content=Stack(feature==null?null:Across(Icon("check",blue,15),Gap(Text(L("ДОСТУПНО ОФЛАЙН"),12,blue,true),7)),
            Single(title,52,ink,true),Gap(Text(info,15,ink),0,3,0,12));
        var buttons=Across();
        if(feature!=null){
            var heroPlay=Clickable(new Grid(),()=>Play(feature),Brushes.Transparent,22,L("Смотреть"));
            heroPlay.VerticalAlignment=VerticalAlignment.Stretch;
            hero.Children.Add(heroPlay);
        }
        if(feature!=null){
            content.Children.Add(Gap(Text(S(feature,"name"),15),0,0,0,14));
            var play=Clickable(Across(Icon("play",Brushes.Black,18),Gap(Text(L(N(prefs,Key(feature))>1?"Продолжить":"Смотреть"),15,Brushes.Black,true),9)),()=>Play(feature),blue,22);
            play.Padding=new Thickness(22,0,22,0);play.Height=43;
            buttons.Children.Add(Gap(play,0,0,12));
        }
        foreach(UIElement label in content.Children)label.IsHitTestVisible=false;
        var find=useAnime?ActionBtn(L("Серии")+"  ·  "+series.Count,()=>ShowSeries(title,series)):
            Btn(L(feature==null?"Найти сериал":"Найти серии"),()=>Find(title),feature==null);
        find.Height=43;find.Tag=new CornerRadius(22);buttons.Children.Add(find);content.Children.Add(buttons);
        content.VerticalAlignment=VerticalAlignment.Bottom;hero.Children.Add(Gap(content,30,15,80,30));
        if(series.Count>0){
            var next=Clickable(Gap(Icon("next",ink),10,10,10,10),()=>{body.Children.Clear();HomePage(!alternate);},surface,20);
            next.HorizontalAlignment=HorizontalAlignment.Right;next.VerticalAlignment=VerticalAlignment.Bottom;hero.Children.Add(Gap(next,0,0,24,24));
        }
        body.Children.Add(hero);
        var more=Tap(Gap(Text(L("Все подборки  ›"),14,muted),8,6,8,6),()=>Navigate("Поиск"));
        body.Children.Add(Gap(Split(more,Text(L("Что посмотреть"),22,ink,true),true),0,19,0,18));
        Picks(false);
        if(local.Count>0){Header(L("На этом компьютере"));ShowTitles(local,false);}
    }
    async Task Search(){
        if(String.IsNullOrWhiteSpace(query.Text)){query.Focus();return;}
        string q=query.Text.Trim();
        await Results("titles",codes[lang],q,q,null);
    }
    async Task Results(string op,string id,string arg,string heading,Action back){
        Clear("Поиск");var g=generation;
        if(back!=null)Back(()=>{back();return Task.FromResult(0);});
        var pending=Text(L("Подбираем варианты…"),16,muted);body.Children.Add(pending);
        List<Row> rows;
        try{rows=await Call(op,id,arg);}finally{body.Children.Remove(pending);}
        if(g==generation)ShowResults(op,heading,rows,back);
    }
    void ShowResults(string op,string heading,List<Row> rows,Action back){
        Clear("Поиск");
        if(back!=null)Back(()=>{back();return Task.FromResult(0);});
        Action restore=()=>ShowResults(op,heading,rows,back);
        Header(heading);
        if(rows.Count==0){Empty("Поиск",op=="titles"?"Совпадений нет":"Нет доступных вариантов","Попробуйте другое название или источник.");return;}
        if(op=="titles"){
            Posters(rows,r=>Results("seasons",S(r,"id"),"",Label(r),restore));return;
        }
        if(op=="seasons"){
            foreach(var r in rows){
                string season=L("Сезон")+" "+Label(r);
                var meta=String.Join("   ·   ",new[]{S(r,"year"),N(r,"count")>0?L("Серии")+"  "+S(r,"count"):""}.Where(x=>x!=""));
                var desc=Stack(Text(season,17,ink,true),Text(meta,13,muted));
                var row=Split(Gap(Poster(Cover(r),48,66,8),0,0,14),Split(Icon("next",blue),desc,true));
                body.Children.Add(Gap(Tap(Gap(row,15,12,22,12),()=>Results("choices",S(r,"id"),"",heading+"   ·   "+season,restore),card,15),0,0,0,10));
            }
        }else Choices(rows,rows[0],heading);
    }
    void Choices(List<Row> rows,Row selected,string heading){
        while(body.Children.Count>1)body.Children.RemoveAt(1);
        var voices=new WrapPanel();var quality=new WrapPanel();
        foreach(var choice in rows.GroupBy(r=>S(r,"name")).Select(group=>group.First())){
            voices.Children.Add(Gap(ActionBtn(Label(choice),()=>Choices(rows,choice,heading),Label(choice)==Label(selected)),0,0,7,6));
        }
        foreach(var item in rows.Where(r=>S(r,"name")==S(selected,"name"))){
            quality.Children.Add(Gap(ActionBtn(S(item,"quality")+"p",()=>Choices(rows,item,heading),item==selected),0,0,7,6));
        }
        var files=Rows(selected["variants"]);var missing=files.Where(f=>S(f,"action")=="download").ToList();
        var panel=Stack(Gap(Text(L("Озвучка"),14,muted,true),0,0,0,8),voices,Gap(Text(L("Качество"),14,muted,true),0,8,0,8),quality);
        if(files.Count<N(selected,"count"))panel.Children.Add(Text(L("Доступна только часть сезона"),13,Brushes.LightSalmon));
        if(missing.Count>0){
            var get=Btn(L("Скачать серии")+"   ·   "+missing.Count,async ()=>{
                if(!Yes(heading+"\n"+Label(selected)+" · "+S(selected,"quality")+"p\n"+L("Файлы")+" "+missing.Count))return;
                foreach(var f in missing)await Call("download",S(f,"id"));
                await Navigate("Загрузки");
            },true);
            panel.Children.Add(Gap(Split(get,Text(L("Автовыбор источника"),14,muted),true),0,14));
        }
        body.Children.Add(Gap(Box(panel,16,20),0,0,0,14));
        foreach(var f in files){
            var ready=S(f,"action")=="play";
            var queued=ready&&!local.Any(x=>Key(x)==Key(f));
            var btn=Btn(L(queued?"Загрузки":ready?"Смотреть":"Скачать"),async ()=>{
                if(ready){
                    var file=(await Call("jobs")).FirstOrDefault(x=>Key(x)==Key(f)&&S(x,"status")=="ready");
                    if(file!=null){Play(file);return;}
                }else await Call("download",S(f,"id"));
                await Navigate("Загрузки");
            });
            var title=Gap(Text(L("Серия")+" "+S(f,"number"),15,ink,true),10);
            if(ready){
                btn.Content=Split(Gap(Text(L(queued?"Загрузки":"Смотреть"),13,blue,true),16),title,true);
                btn.HorizontalContentAlignment=HorizontalAlignment.Stretch;btn.Background=card;
                btn.Padding=new Thickness(9,15,20,15);
                body.Children.Add(Gap(btn,0,0,0,7));
            }else body.Children.Add(Gap(Box(Split(btn,title,true),12,9),0,0,0,7));
        }
    }
}
