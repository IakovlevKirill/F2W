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
using Shape=System.Windows.Shapes.Path;
partial class F2W {
    string Size(double n){
        if(n==0)return new[]{"0 байт","0 bytes","0 octet","0 Bytes","0 字节"}[lang];
        var culture=System.Globalization.CultureInfo.GetCultureInfo(codes[lang]);
        return n>=1e9?(n/1e9).ToString("0.##",culture)+" "+L("ГБ"):(n/1e6).ToString("0.##",culture)+" "+new[]{"МБ","MB","Mo","MB","MB"}[lang];
    }
    Grid Ring(double fraction,bool limited){
        var ring=new Grid{Width=158,Height=158};
        ring.Children.Add(new System.Windows.Shapes.Ellipse{Stroke=BrushOf("#18FFFFFF"),StrokeThickness=14});
        var radians=Math.Min(.99999,fraction)*Math.PI*2;
        if(radians>0){
            var arc=new PathFigure{StartPoint=new Point(79,7)};
            arc.Segments.Add(new ArcSegment(new Point(79+72*Math.Sin(radians),79-72*Math.Cos(radians)),new System.Windows.Size(72,72),0,radians>Math.PI,SweepDirection.Clockwise,true));
            ring.Children.Add(new Shape{Data=new PathGeometry(new[]{arc}),StrokeThickness=14,Stroke=Fade("#648FFF","#8FC2FF",90),
                StrokeStartLineCap=PenLineCap.Round,StrokeEndLineCap=PenLineCap.Round});
        }
        var title=Text(limited?Math.Floor(fraction*100)+"%":"∞",fraction>=1?30:36,ink,true);
        title.HorizontalAlignment=HorizontalAlignment.Center;
        var sub=Text(L("Занято"),13,muted);sub.HorizontalAlignment=HorizontalAlignment.Center;
        ring.Children.Add(Stack(title,sub));return ring;
    }
    DockPanel Stat(string label,string value){
        return Split(Text(value,14,ink,true),Text(L(label),13,muted),true);
    }
    StackPanel StatBlock(string symbol,string label,double value){
        return Stack(Across(Icon(symbol,muted,15),Gap(Text(L(label),13,muted),8)),Gap(Text(Size(value),16,ink,true),0,4));
    }
    void ShowDisk(Row disk){
        var limit=N(disk,"limit");var used=N(disk,"used");
        var value=limit>0?Size(limit):L("Без лимита");
        var details=Stack(Text(L("Занято в F2W"),14,muted,true),Gap(Text(Size(used)+" / "+value,28,ink,true),0,6,0,9),
            Stat("Осталось по лимиту",limit>0?Size(Math.Max(0,limit-used)):"∞"),Gap(Rule(),0,10,0,10),
            Stat("Свободно на диске",Size(N(disk,"free"))+" / "+Size(N(disk,"total"))));
        var stats=new UniformGrid{Columns=3};
        stats.Children.Add(StatBlock("film","Медиатека",N(disk,"library")));
        stats.Children.Add(StatBlock("Загрузки","Временные файлы",N(disk,"temporary")));
        stats.Children.Add(StatBlock("folder","Постеры и базы",N(disk,"service")));
        var summary=Stack(Split(Gap(Ring(limit>0?used/limit:0,limit>0),2,2,34,2),details),Gap(Rule(),0,23,0,21),stats);
        body.Children.Add(Gap(Box(summary,19,25),0,0,0,21));
        var editor=Stack();editor.Visibility=Visibility.Collapsed;
        var field=Field();field.Text=(limit/1e9).ToString("0");field.Background=surface;field.Width=90;field.Padding=new Thickness(9,6,9,6);
        var save=Btn(L("Сохранить"),async ()=>{
            int gb;
            if(Int32.TryParse(field.Text,out gb)&&gb>0&&gb*1e9<used&&!Yes(L("Новые загрузки будут приостановлены. Ваши видео останутся на диске.")))return;
            await Call("setLimit","",field.Text);await Navigate("Хранилище");
        },true);
        editor.Children.Add(Gap(Across(field,Gap(Text(L("ГБ")+"   (0 = ∞)",14,muted),10,0,20),save),20,0,20,10));
        editor.Children.Add(Gap(Text(L("Лимит учитывает видео, временные файлы, постеры и базы антивируса. Место на диске заранее не резервируется."),13,muted),20,0,20,18));
        var toggle=Text(L("Изменить"),14,blue);
        var arrow=Icon("down",blue,16);arrow.RenderTransformOrigin=new Point(.5,.5);
        var head=Split(Across(Text(value,14,muted),Gap(toggle,19,0,8),arrow),Text(L("Лимит F2W"),15,ink,true),true);
        var edit=Clickable(Gap(head,21,17,21,18),()=>{
            bool show=editor.Visibility!=Visibility.Visible;
            editor.Visibility=show?Visibility.Visible:Visibility.Collapsed;toggle.Text=L(show?"Свернуть":"Изменить");
            arrow.RenderTransform=new RotateTransform(show?180:0);
            if(show){field.Focus();field.SelectAll();}
        },null,16);
        body.Children.Add(Gap(Box(Stack(edit,editor)),0,0,0,12));
        Header(L("На этом компьютере"),L("Сначала самые большие"));
    }
    static double Bytes(IEnumerable<Row> items){return items.Sum(r=>N(Saved(r),"bytes"));}
    string VideoInfo(Row r){
        return String.Join("   ·   ",new[]{S(r,"quality")==""?"":S(r,"quality")+"p",L(S(r,"studio")),N(r,"duration")>0?Math.Ceiling(N(r,"duration")/60)+" "+L("мин"):""}.Where(x=>x!=""));
    }
    Button Bin(List<Row> files,string name,string hint){
        return Tap(Gap(Icon("bin",muted,17),11,11,11,11),()=>Remove(files,name),null,10,L(hint));
    }
    void StorageRow(StackPanel parent,List<Row> files,string name,string info,int depth){
        bool fold=files.Count>1||depth==0&&N(Saved(files[0]),"season")>0;
        var children=Stack();children.Visibility=Visibility.Collapsed;
        var arrow=Icon("next",muted,16);arrow.RenderTransformOrigin=new Point(.5,.5);
        if(!fold)arrow.Visibility=Visibility.Hidden;
        var desc=Stack(Single(name,depth==0?17:14,ink,true),info==""?null:Gap(Single(info,13,muted),0,3));
        var left=Across(arrow,depth==0?Gap(Poster(Cover(files[0]),39,54,7),12):null);
        var head=Split(Text(Size(Bytes(files)),depth==0?16:14,blue,true),Split(left,Gap(desc,14,0,10)),true);
        FrameworkElement content=Gap(head,depth==0?16:10,depth==0?12:9,10,depth==0?12:9);
        if(fold)content=Clickable(content,()=>{
            bool show=children.Visibility!=Visibility.Visible;
            if(show&&children.Children.Count==0){
                if(depth==0&&files.Any(x=>N(Saved(x),"season")>0)){
                    foreach(var season in files.GroupBy(x=>N(Saved(x),"season")).OrderBy(x=>x.Key)){
                        StorageRow(children,season.ToList(),L("Сезон")+" "+season.Key,L("Файлы")+"  "+season.Count(),1);
                    }
                } else foreach(var f in files.OrderBy(x=>N(Saved(x),"episode"))){
                    StorageRow(children,new List<Row>{f},S(f,"name"),VideoInfo(f),2);
                }
            }
            children.Visibility=show?Visibility.Visible:Visibility.Collapsed;
            arrow.RenderTransform=new RotateTransform(show?90:0);
        },null,14);
        var row=Split(Gap(Bin(files,name,depth==0?"Удалить тайтл":depth==1?"Удалить сезон":"Удалить серию"),0,0,9),content,true);
        parent.Children.Add(Gap(Box(Stack(row,Gap(children,20,0,0,5)),14,0,depth==0?card:Brushes.Transparent),0,0,0,depth==0?10:0));
    }
    void ShowTitles(List<Row> ready,bool storage){
        if(ready.Count==0){Empty("film","Пока нет видео","Откройте поиск или добавьте видео с компьютера.");return;}
        var titles=ready.GroupBy(r=>S(Saved(r),"group"));
        if(storage)titles=titles.OrderByDescending(t=>Bytes(t));
        foreach(var title in titles){
            var name=L(S(Saved(title.First()),"title"));
            var list=title.OrderBy(r=>N(Saved(r),"season")).ThenBy(r=>N(Saved(r),"episode")).ToList();
            var seasons=list.Select(r=>N(Saved(r),"season")).Distinct().ToList();
            var info=seasons[0]>0?L("Сезон")+" "+String.Join(", ",seasons)+"   ·   "+L("Файлы")+"  "+list.Count:VideoInfo(list[0]);
            if(storage)StorageRow(body,list,name,info,0);
            else {
                var details=Split(Gap(Poster(Cover(list[0]),72,99,10),0,0,18),Stack(Single(name,20,ink,true),
                    Gap(Single(info,14,muted),0,5,0,6),Text(Size(Bytes(list)),13,blue)));
                var open=Clickable(Gap(Split(Gap(Icon(list.Count>1?"next":"play",blue,20),10,0,12),details,true),14,12,14,12),
                    ()=>{if(list.Count==1)Play(list[0]);else ShowSeries(name,list);},card,16);
                body.Children.Add(Gap(open,0,0,0,12));
            }
        }
    }
    void ShowSeries(string name,List<Row> files,string focusKey=null){
        Clear("Медиатека");Back(()=>Navigate("Медиатека"));
        var start=ActionBtn(L("Смотреть с первой серии"),()=>Play(files[0],true),true);
        start.HorizontalAlignment=HorizontalAlignment.Left;
        body.Children.Add(Gap(Split(Gap(Poster(Cover(files[0]),96,132,12),0,0,18),Stack(Text(name,23,ink,true),
            Gap(Text(L("Серий на диске")+"  "+files.Count+"  ·  "+Size(Bytes(files)),14,muted),0,7,0,12),start)),0,0,0,16));
        foreach(var group in files.GroupBy(x=>N(Saved(x),"season"))){
            Header(L("Сезон")+" "+group.Key);
            foreach(var file in group){
                var item=Stack(Single(S(file,"name"),15,ink,true),Gap(Text(VideoInfo(file),13,muted),0,4));
                if(N(file,"duration")>0&&N(prefs,Key(file))>0)item.Children.Add(Gap(Meter(N(prefs,Key(file))/N(file,"duration"),blue),0,8));
                bool last=Key(file)==focusKey;
                var episode=Clickable(Gap(Split(Gap(Icon("play",blue),20,0,5),item,true),18,13,18,13),
                    ()=>Play(file),last?BrushOf("#243F99EF"):card);
                body.Children.Add(Gap(episode,0,0,0,8));
                if(last)episode.Loaded+=(s,e)=>episode.BringIntoView();
            }
        }
    }
}
