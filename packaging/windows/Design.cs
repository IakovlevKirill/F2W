using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Input;
using Row=System.Collections.Generic.Dictionary<string,object>;
using System.Runtime.InteropServices;
using Shape=System.Windows.Shapes.Path;

partial class F2W {
    readonly Brush blue=BrushOf("#8FC2FF"), ink=BrushOf("#ECECEF"), muted=BrushOf("#ACACB2"),
        card=BrushOf("#0DFFFFFF"), surface=BrushOf("#21FFFFFF"), rule=BrushOf("#1FFFFFFF");
    static LinearGradientBrush Fade(string a,string b,double angle=45){
        return new LinearGradientBrush((Color)ColorConverter.ConvertFromString(a),(Color)ColorConverter.ConvertFromString(b),angle);
    }
    static readonly Dictionary<string,string> paths=new Dictionary<string,string>{
        {"episodes","M3,5 H4 M9,5 H21 M3,12 H4 M9,12 H21 M3,19 H4 M9,19 H21"},
        {"volume","M2,9 H6 L12,4 V20 L6,15 H2 Z M16,8 Q20,12 16,16 M19,5 Q26,12 19,19"},
        {"mute","M2,9 H6 L12,4 V20 L6,15 H2 Z M16,9 L22,15 M16,15 L22,9"},
        {"full","M3,9 V3 H9 M15,3 H21 V9 M21,15 V21 H15 M9,21 H3 V15"},
        {"Главная","M2,11 L12,2 22,11 M5,9 V21 H10 V15 H14 V21 H19 V9"},
        {"Поиск","M17,10 A7,7 0 1 1 3,10 A7,7 0 1 1 17,10 M15,15 L22,22"},
        {"Медиатека","M3,9 H21 V21 H3 Z M5,6 H19 M7,3 H17"},
        {"Загрузки","M22,12 A10,10 0 1 0 2,12 A10,10 0 1 0 22,12 M12,6 V17 M8,13 L12,17 16,13"},
        {"Настройки","M9,4 L10,1 H14 L15,4 19,3 21,6 19,9 23,10 V14 L19,15 21,18 18,21 15,20 14,23 H10 L9,20 6,21 3,18 5,15 1,14 V10 L5,9 3,6 6,3 Z M16,12 A4,4 0 1 1 8,12 A4,4 0 1 1 16,12"},
        {"Добавить видео","M22,12 A10,10 0 1 0 2,12 A10,10 0 1 0 22,12 M7,12 H17 M12,7 V17"},
        {"Хранилище","M2,14 L6,5 H18 L22,14 V19 H2 Z M2,14 H22 M6,17 H7"},
        {"folder","M2,5 H9 L11,7 H22 V20 H2 Z M2,10 H22"},
        {"film","M2,4 H22 V20 H2 Z M6,4 V20 M18,4 V20 M2,9 H6 M2,15 H6 M18,9 H22 M18,15 H22"},
        {"bin","M3,6 H21 M9,6 V3 H15 V6 M5,6 L6,21 H18 L19,6 M10,10 V17 M14,10 V17"},
        {"next","M9,5 L16,12 9,19"},{"down","M5,9 L12,16 19,9"},{"back","M15,5 L8,12 15,19"},
        {"go","M3,12 H21 M13,4 L21,12 13,20"},{"clear","M6,6 L18,18 M18,6 L6,18"},
        {"play","M6,3 L21,12 6,21 Z"},{"pause","M7,4 V20 M17,4 V20"},{"check","M3,13 L9,19 21,5"}
    };
    new Viewbox Icon(string id,Brush color=null,int size=17){
        var canvas=new Canvas{Width=24,Height=24};
        canvas.Children.Add(new Shape{Data=Geometry.Parse(paths[id]),Stroke=color??muted,StrokeThickness=id=="pause"?4:2,
            StrokeStartLineCap=PenLineCap.Round,StrokeEndLineCap=PenLineCap.Round,StrokeLineJoin=PenLineJoin.Round,Fill=id=="play"?color:null});
        return new Viewbox{Width=size,Height=size,Child=canvas,VerticalAlignment=VerticalAlignment.Center};
    }
    static TextBlock Text(string text,int size=14,Brush color=null,bool bold=false){
        return new TextBlock{Text=text,FontSize=size,Foreground=color??Brushes.WhiteSmoke,FontWeight=bold?FontWeights.Bold:FontWeights.Normal,
            VerticalAlignment=VerticalAlignment.Center,TextWrapping=TextWrapping.Wrap};
    }
    static TextBlock Single(string text,int size,Brush color,bool bold=false){
        var t=Text(text,size,color,bold);t.TextWrapping=TextWrapping.NoWrap;t.TextTrimming=TextTrimming.CharacterEllipsis;return t;
    }
    static T Gap<T>(T c,double l=0,double t=0,double r=0,double b=0) where T:FrameworkElement {
        c.Margin=new Thickness(l,t,r,b);return c;
    }
    static StackPanel Stack(params UIElement[] items){
        var p=new StackPanel{VerticalAlignment=VerticalAlignment.Center};
        foreach(var c in items)if(c!=null)p.Children.Add(c);
        return p;
    }
    static StackPanel Across(params UIElement[] items){var p=Stack(items);p.Orientation=Orientation.Horizontal;return p;}
    static DockPanel Split(UIElement first,UIElement rest,bool right=false){
        var p=new DockPanel();DockPanel.SetDock(first,right?Dock.Right:Dock.Left);p.Children.Add(first);p.Children.Add(rest);return p;
    }
    Border Box(UIElement child,double radius=16,double pad=0,Brush fill=null){
        return new Border{Child=child,Background=fill??card,CornerRadius=new CornerRadius(radius),Padding=new Thickness(pad)};
    }
    Border Rule(){return new Border{Height=1,Background=rule};}
    static void FadeTo(UIElement item,double target,int milliseconds){
        var from=item.Opacity;
        item.Opacity=target;
        if(!SystemParameters.ClientAreaAnimation)return;
        item.BeginAnimation(UIElement.OpacityProperty,new DoubleAnimation(from,target,TimeSpan.FromMilliseconds(milliseconds)){
            EasingFunction=new QuadraticEase{EasingMode=EasingMode.EaseOut},FillBehavior=FillBehavior.Stop
        });
    }
    static void Hover(Button button,double target){
        var tint=button.Template.FindName("tint",button) as Border;
        if(tint!=null)FadeTo(tint,target,140);
    }
    Button Tap(UIElement child,Func<Task> fn,Brush bg=null,double radius=11,string help=null){
        var b=new Button{Content=child,Template=(ControlTemplate)Resources["Button"],Background=bg??Brushes.Transparent,
            Tag=new CornerRadius(radius),Cursor=Cursors.Hand,HorizontalContentAlignment=HorizontalAlignment.Stretch,VerticalAlignment=VerticalAlignment.Center};
        if(help!=null){b.ToolTip=help;System.Windows.Automation.AutomationProperties.SetName(b,help);}
        b.MouseEnter+=(s,e)=>Hover(b,1);
        b.MouseLeave+=(s,e)=>Hover(b,0);
        b.Click+=async (sender,args)=>{b.IsEnabled=false;await Guard(fn);b.IsEnabled=true;};
        return b;
    }
    Button Clickable(UIElement child,Action fn,Brush bg=null,double radius=11,string help=null){
        return Tap(child,()=>{fn();return Task.FromResult(0);},bg,radius,help);
    }
    Button Btn(string label,Func<Task> fn,bool primary=false){
        var b=Tap(Text(label,13,primary?Brushes.Black:ink,true),fn,primary?blue:surface,18);
        b.HorizontalContentAlignment=HorizontalAlignment.Center;b.Padding=new Thickness(16,8,16,9);return b;
    }
    Button ActionBtn(string label,Action fn,bool primary=false){return Btn(label,()=>{fn();return Task.FromResult(0);},primary);}
    TextBox Field(){
        return new TextBox{Template=(ControlTemplate)Resources["Field"],Background=Brushes.Transparent,CaretBrush=ink,
            Foreground=ink,FontSize=14,VerticalContentAlignment=VerticalAlignment.Center,BorderThickness=new Thickness(0)};
    }
    Border Meter(double fraction,Brush color){
        var track=Box(null,4,0,rule);track.Height=7;
        var fill=Box(null,4,0,color);fill.HorizontalAlignment=HorizontalAlignment.Left;
        track.Child=fill;track.SizeChanged+=(s,e)=>fill.Width=track.ActualWidth*Math.Max(0,Math.Min(1,fraction));
        return track;
    }
    void Header(string title,string note=""){
        body.Children.Add(Gap(Split(Text(note,13,muted),Text(title,18,ink,true),true),0,8,0,13));
    }
    void Empty(string symbol,string title,string hint){
        var group=Stack(Icon(symbol,blue,36),Gap(Text(L(title),21,ink,true),0,14,0,6),Text(L(hint),14,muted));
        foreach(FrameworkElement child in group.Children)child.HorizontalAlignment=HorizontalAlignment.Center;
        body.Children.Add(Box(group,19,58));
    }

    Row diskInfo;
    int libraryCount,downloadCount;
    readonly DockPanel rail=new DockPanel(), shell=new DockPanel();
    readonly TextBlock caption=Text("",23,null,true), placeholder=Text("",13,BrushOf("#98FFFFFF"));
    readonly StackPanel prefix=new StackPanel{Orientation=Orientation.Horizontal};
    TextBox query;
    Border side;
    DockPanel toolbar;
    Button goButton;
    void Menu(){
        rail.Children.Clear();caption.Text=L(page);placeholder.Text=L("Фильмы, сериалы и аниме");
        query.ToolTip=placeholder.Text;goButton.ToolTip=L("Поиск");
        var mark=new Shape{Data=Geometry.Parse("M0,99.5 L28.5,10.5 74.8,10.5 76.5,0 100,21.3 70.1,43 72,32 47,32 42,47.3 66.3,47.3 59.7,67.8 35.3,67.8 25,99.5 Z"),
            Fill=Fade("#D1F0FF","#668FF5"),Stretch=Stretch.Fill,Width=42,Height=35};
        var brand=Across(mark,Gap(Stack(Text("F2W",24,ink,true),Text("F R E E   T O   W A T C H",9,muted,true)),10));
        var homeButton=Tap(brand,()=>Navigate("Главная"),help:L("Главная"));
        homeButton.Padding=new Thickness(11,8,0,8);
        var top=Stack(Gap(homeButton,0,11,0,19));
        var bottom=Stack();
        foreach(var k in new[]{"Главная","Поиск","Медиатека","Загрузки","Настройки","Добавить видео"}){
            var active=page==k;
            var count=k=="Медиатека"?libraryCount:k=="Загрузки"?downloadCount:0;
            var title=Single(L(k),14,ink);title.FontWeight=FontWeights.SemiBold;
            var label=Split(Text(count>0?count.ToString():"",11,muted),title,true);
            var b=Tap(Split(Gap(Icon(k,active?blue:muted,18),0,0,12),label),()=>k=="Добавить видео"?Import():Navigate(k),active?BrushOf("#19FFFFFF"):null);
            b.Height=41;b.Padding=new Thickness(13,0,13,0);
            (k=="Настройки"||k=="Добавить видео"?bottom:top).Children.Add(Gap(b,0,0,0,6));
        }
        bottom.Children.Add(Gap(Rule(),0,7,0,4));
        var usage=Stack(Split(Icon("next",muted,13),Across(Icon("Хранилище",blue),Gap(Text(L("Хранилище"),14,page=="Хранилище"?blue:ink),9)),true));
        if(diskInfo!=null){
            var total=N(diskInfo,"limit");var used=N(diskInfo,"used");
            usage.Children.Add(Gap(Meter(total>0?used/total:0,muted),0,13,0,12));
            usage.Children.Add(Text(Size(used)+" / "+(total>0?Size(total):L("Без лимита")),11,muted));
        }
        bottom.Children.Add(Tap(Gap(usage,12,10,12,7),()=>Navigate("Хранилище")));
        DockPanel.SetDock(bottom,Dock.Bottom);rail.Children.Add(bottom);
        top.VerticalAlignment=VerticalAlignment.Top;rail.Children.Add(top);
    }
    DockPanel Toolbar(){
        query=Field();query.MaxLength=100;
        var hint=Text("Ctrl F",11,muted);
        var clear=Clickable(Icon("clear",ink,15),()=>{query.Clear();query.Focus();},surface,10);
        clear.Width=clear.Height=19;clear.Visibility=Visibility.Collapsed;
        var end=new Grid();end.Children.Add(hint);end.Children.Add(clear);
        var input=new Grid();input.Children.Add(placeholder);input.Children.Add(query);
        var field=Box(Split(Gap(Icon("Поиск",muted,16),15,0,9),Split(Gap(end,6,0,14),input,true)),20,0,BrushOf("#10FFFFFF"));
        field.Height=38;field.Width=320;field.BorderBrush=rule;field.BorderThickness=new Thickness(1);
        field.MouseLeftButtonDown+=(s,e)=>query.Focus();
        query.GotFocus+=(s,e)=>field.BorderBrush=muted;query.LostFocus+=(s,e)=>field.BorderBrush=rule;
        query.TextChanged+=(s,e)=>{
            placeholder.Visibility=hint.Visibility=query.Text.Length==0?Visibility.Visible:Visibility.Collapsed;
            clear.Visibility=query.Text.Length==0?Visibility.Collapsed:Visibility.Visible;
        };
        query.KeyDown+=async (s,e)=>{if(e.Key==System.Windows.Input.Key.Enter)await Guard(Search);};
        goButton=Tap(Icon("go",Brushes.Black,19),Search,blue,20);goButton.Height=goButton.Width=38;
        return Gap(Split(Across(field,Gap(goButton,12)),Split(prefix,caption),true),30,20,30,20);
    }
    [DllImport("dwmapi.dll")]
    static extern int DwmSetWindowAttribute(IntPtr handle,int attribute,ref int value,int size);
    void LayoutShell(){
        using(var stream=typeof(F2W).Assembly.GetManifestResourceStream("Theme.xaml"))
            Resources=(ResourceDictionary)System.Windows.Markup.XamlReader.Load(stream);
        SourceInitialized+=(s,e)=>{
            var handle=new System.Windows.Interop.WindowInteropHelper(this).Handle;
            int dark=1;if(DwmSetWindowAttribute(handle,20,ref dark,4)!=0)DwmSetWindowAttribute(handle,19,ref dark,4);
        };
        UseLayoutRounding=true;FontFamily=new FontFamily("Segoe UI");
        shell.Background=Fade("#1B1C22","#0F0F13");
        side=Box(rail,0,14,BrushOf("#161617"));side.Width=218;side.BorderBrush=BrushOf("#444449");side.BorderThickness=new Thickness(0,0,1,0);
        DockPanel.SetDock(side,Dock.Left);shell.Children.Add(side);
        toolbar=Toolbar();DockPanel.SetDock(toolbar,Dock.Top);shell.Children.Add(toolbar);
        DockPanel.SetDock(notice,Dock.Top);shell.Children.Add(Gap(notice,30,0,30,0));
        notice.Cursor=Cursors.Hand;notice.Padding=new Thickness(0,0,0,10);
        notice.MouseLeftButtonUp+=(s,e)=>{if(!maintenance)notice.Text="";};
        var empty=new System.Windows.Data.Binding("Text"){Source=notice,Converter=new NoticeVisibility()};
        notice.SetBinding(VisibilityProperty,empty);
        scroll.Content=Gap(body,30,0,30,36);shell.Children.Add(scroll);Content=shell;
        PreviewKeyDown+=async (s,e)=>{
            if(maintenance)return;
            if(Keyboard.Modifiers!=ModifierKeys.Control)return;
            if(e.Key==System.Windows.Input.Key.F){if(video!=null)await Guard(()=>Navigate("Поиск"));query.Focus();query.SelectAll();e.Handled=true;}
            if(e.Key==System.Windows.Input.Key.O){e.Handled=true;await Guard(Import);}
        };
    }
    class NoticeVisibility:System.Windows.Data.IValueConverter{
        public object Convert(object v,Type t,object p,System.Globalization.CultureInfo c){return String.IsNullOrEmpty(v as string)?Visibility.Collapsed:Visibility.Visible;}
        public object ConvertBack(object v,Type t,object p,System.Globalization.CultureInfo c){throw new NotSupportedException();}
    }
}
