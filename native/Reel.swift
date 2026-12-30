import SwiftUI
import AVKit

@main
struct Reel:App {
    @StateObject private var model=Model()
    var body: some Scene {
        Window("F2W",id:"main") {
            Root().environmentObject(model)
                .preferredColorScheme(.dark)
                .disabled(model.maintenance)
                .interactiveDismissDisabled(model.maintenance)
                .frame(minWidth:940,minHeight:650)
                .onAppear {
                    NSApp.setActivationPolicy(.regular)
                    NSApp.activate(ignoringOtherApps:true)
                }
                .onReceive(NotificationCenter.default.publisher(for:NSApplication.willTerminateNotification)) { _ in
                    model.leavePlayer()
                    model.engine.stop()
                }
        }
        .defaultSize(width:1170,height:800)
        .windowStyle(.hiddenTitleBar)
        .commands {
            CommandGroup(replacing:.newItem) {
                Button(L("Добавить видео")+"…"){model.importVideo()}.keyboardShortcut("o")
            }
        }
    }
}

struct Root:View {
    @EnvironmentObject var m:Model
    @FocusState private var focused:Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let nav=[("house.fill","Главная"),("magnifyingglass","Поиск"),("rectangle.stack.fill","Медиатека"),("arrow.down.circle.fill","Загрузки")]
    var body:some View {
        ZStack {
            if let e=m.watching {
                PlayerScreen(entry:e).zIndex(1)
                    .transition(.asymmetric(insertion:.opacity.combined(with:.scale(scale:0.99)),removal:.opacity))
            } else {
                HStack(spacing:0) {
                    sidebar
                    Divider()
                    VStack(spacing:0) {
                        toolbar
                        if !m.notice.isEmpty {
                            HStack{Text(message(m.notice)).foregroundStyle(.orange);Spacer();Button(L("Закрыть")){m.notice=""}}.padding(.horizontal,30).padding(.bottom,10)
                        }
                        ScrollViewReader { reader in
                        ScrollView {
                            VStack(alignment:.leading,spacing:22){
                                switch m.screen {
                                case "Главная": home
                                case "Поиск": results
                                case "Настройки": PreferencesPanel()
                                case "Хранилище": StoragePanel()
                                case "Загрузки":
                                    if m.jobs.contains(where:{$0.status=="paused"}) {
                                        HStack {
                                            Text(L("Очередь на паузе")).foregroundStyle(.orange)
                                            Spacer()
                                            Button(L("Хранилище")){m.navigate("Хранилище")}
                                            Button(L("Возобновить")){m.resumeQueue()}
                                        }
                                    }
                                    collection(m.downloads,"Очередь пуста","Здесь появятся загрузки и результаты проверки.")
                                default: library
                                }
                            }.frame(maxWidth:.infinity,alignment:.leading).padding(.horizontal,30).padding(.bottom,36)
                        }.id(m.screen+String(m.stack.count)+(m.openGroup ?? ""))
                        .onAppear {
                            if m.openGroup != nil,let key=m.returnEpisodeKey {
                                DispatchQueue.main.async {reader.scrollTo(key,anchor:.center)}
                            }
                        }
                        }
                    }.background(LinearGradient(colors:[Color(red:0.105,green:0.111,blue:0.132),Color(red:0.058,green:0.06,blue:0.073)],startPoint:.topLeading,endPoint:.bottomTrailing))
                }
            }
        }.tint(accentInk)
        .animation(reduceMotion ? nil:.easeOut(duration:0.16),value:m.watching != nil)
        .background(Button(""){m.leavePlayer();focused=true}.keyboardShortcut("f").hidden())
        .onReceive(NotificationCenter.default.publisher(for:NSWindow.willCloseNotification)) { event in
            if (event.object as? NSWindow)?.title=="F2W" { m.leavePlayer() }
        }
    }
    var sidebar:some View {
        VStack(alignment:.leading,spacing:6) {
            Button {
                m.navigate("Главная")
                focused=false
            } label:{
                HStack(spacing:10){
                    ArrowLogo().fill(LinearGradient(colors:[Color(red:0.82,green:0.94,blue:1),accentInk,Color(red:0.40,green:0.56,blue:0.96)],startPoint:.topLeading,endPoint:.bottomTrailing)).frame(width:42,height:35)
                    VStack(alignment:.leading,spacing:0){Text("F2W").font(.system(size:24,weight:.heavy)).tracking(-0.6);Text("FREE TO WATCH").font(.system(size:9,weight:.bold)).tracking(1.6).foregroundStyle(secondaryInk)}
                }.padding(.leading,11).padding(.vertical,8).frame(maxWidth:.infinity,alignment:.leading)
            }.buttonStyle(MediaCardStyle(radius:11))
                .accessibilityLabel(L("Главная")).help(L("Главная"))
                .padding(.top,14).padding(.bottom,20)
            ForEach(nav,id:\.1) { entry in
                RailButton(symbol:entry.0,label:L(entry.1),active:m.screen==entry.1,
                           count:entry.1=="Медиатека" ? m.local.count : entry.1=="Загрузки" ? m.downloads.count : 0) {
                    m.navigate(entry.1)
                    focused=entry.1=="Поиск"
                }
            }
            Spacer()
            RailButton(symbol:"gearshape",label:L("Настройки"),active:m.screen=="Настройки",count:0){m.navigate("Настройки")}
            RailButton(symbol:"plus.circle",label:L("Добавить видео"),active:false,count:0){m.importVideo()}
            Divider().padding(.vertical,9)
            StorageLink()
        }.padding(14).frame(width:218).background(Color.black.opacity(0.23)).background(.ultraThinMaterial)
    }
    var toolbar:some View {
        HStack(spacing:12){
            if m.screen=="Поиск" && !m.stack.isEmpty {
                Button { m.stack.removeLast();m.filter="" } label:{Image(systemName:"chevron.left").frame(width:27,height:27)}
                    .disabled(m.loading)
            }
            Text(L(m.screen)).font(.system(size:23,weight:.bold)).tracking(-0.6)
            Spacer()
            HStack(spacing:9) {
                Image(systemName:"magnifyingglass")
                TextField(L("Фильмы, сериалы и аниме"),text:$m.query)
                    .focused($focused).textFieldStyle(.plain).onSubmit{m.search(m.query)}
                if !m.query.isEmpty {
                    Button {m.query="";focused=true} label:{Image(systemName:"xmark.circle.fill")}.buttonStyle(.plain)
                } else {
                    Text("⌘ F").font(.caption)
                }
            }.foregroundStyle(Color.white.opacity(0.78)).padding(.horizontal,15).frame(width:320,height:37)
                .background(.white.opacity(0.07),in:Capsule()).overlay(Capsule().stroke(.white.opacity(focused ? 0.3:0.07)))
            Button{m.search(m.query)}label:{Image(systemName:"arrow.right").font(.system(size:15,weight:.bold)).padding(11).foregroundStyle(.black).background(accentInk,in:Circle())}.buttonStyle(.plain)
        }.padding(.horizontal,30).padding(.vertical,20)
    }
    @ViewBuilder var library:some View {
        if let group=m.openGroup {
            let entries=m.members(group)
            Button {m.openGroup=nil;m.returnEpisodeKey=nil} label:{Label(L("Вся медиатека"),systemImage:"chevron.left")}
            if let first=entries.first {
                HStack(spacing:18) {
                    if let image=cover(first) {Art(source:image).frame(width:96,height:132).clipShape(RoundedRectangle(cornerRadius:12))}
                    VStack(alignment:.leading,spacing:9) {
                        Text(first.groupTitle).font(.title.bold())
                        if first.isOverlord {Text(L("Сезон")+" 2    ·    2018    ·    "+first.voice).foregroundStyle(secondaryInk)}
                        Text(L("Серий на диске")+"  "+String(entries.count)+"    ·    "+fileSize(entries.reduce(0){$0+($1.size ?? 0)}))
                        Button(L("Смотреть с первой серии")){m.play(first,reset:true)}
                    }
                }
            }
            LazyVStack(spacing:10){
                ForEach(entries,id:\.key){e in
                    ResultRow(e:e).id(e.key ?? "")
                }
            }
        } else {
            if m.shelf.isEmpty {collection([],"Пока нет видео","Откройте поиск или добавьте видео с Mac.")}
            ForEach(m.shelf,id:\.key) { e in ShelfRow(e:e) }
        }
    }
    var anime:Bool {m.showAnime && !m.season.isEmpty}
    var featured:Entry? {anime ? m.currentEpisode : m.local.first(where:{$0.key=="ok-7297997474550-1-480"})}
    func featureInfo(_ e:Entry)->String {
        let detail=anime ? e.voice : L("Пилот")+"   ·   59 "+L("мин")
        let part=L("Сезон")+(anime ? " 2":" 1")+"   /   "+L("Серия")
        return part+" "+String(Int(e.episodeNumber))+"     "+detail
    }
    @ViewBuilder var home:some View {
        if let recent=m.resumeEntry { ResumeTile(entry:recent) }
        ZStack(alignment:.bottomLeading) {
            Button {
                if let featured {m.play(featured)}else{m.search("Банши")}
            } label:{
                ZStack {
                    Art(source:anime ? overlordBanner : banner)
                    LinearGradient(colors:[Color.black.opacity(0.88),Color.black.opacity(0.48),.clear],startPoint:.leading,endPoint:.trailing)
                    LinearGradient(colors:[.clear,Color.black.opacity(0.62)],startPoint:.center,endPoint:.bottom)
                }
            }.buttonStyle(MediaCardStyle(radius:22)).accessibilityHidden(true)
            VStack(alignment:.leading,spacing:13){
                Group {
                if featured != nil {
                    Label(L("ДОСТУПНО ОФЛАЙН"),systemImage:"checkmark.circle.fill").font(.system(size:11,weight:.bold)).tracking(1.2).foregroundStyle(accentInk)
                }
                Text(anime ? L("Повелитель")+" II" : L("Банши")).font(.system(size:56,weight:.heavy)).tracking(-2)
                Text(anime ? "2018   ·   "+L("Аниме, фэнтези")+"   ·   "+String(featured?.quality ?? 0)+"p" : "2013   ·   "+L("Криминал, драма")+"   ·   18+").foregroundStyle(Color.white.opacity(0.84))
                }.allowsHitTesting(false)
                if let e=featured {
                    Text(featureInfo(e)).font(.system(size:15,weight:.medium)).allowsHitTesting(false)
                    HStack(spacing:12){
                        Button {m.play(e)} label:{
                            Label((m.position[e.key ?? ""] ?? 0)>1 ? L("Продолжить") : L("Смотреть"),systemImage:"play.fill")
                                .font(.system(size:15,weight:.bold)).padding(.horizontal,22).frame(height:43)
                                .foregroundStyle(Color.black).background(accentInk,in:Capsule())
                        }.buttonStyle(.plain)
                        Button {
                            if anime {m.navigate("Медиатека");m.openGroup=e.groupKey}
                            else {m.search("Банши")}
                        } label:{ Text(anime ? L("Серии")+" · "+String(m.season.count) : L("Найти серии")).fontWeight(.semibold).padding(.horizontal,20).frame(height:43).background(.thinMaterial,in:Capsule()) }.buttonStyle(.plain)
                    }.padding(.top,8)
                } else {Button(L("Найти сериал")){m.search("Банши")}.controlSize(.large)}
            }.padding(30)
            if !m.season.isEmpty {
                HStack(spacing:7) {
                    ForEach([true,false],id:\.self) { value in
                        Button {withAnimation{m.showAnime=value}} label: {
                            Capsule().fill(anime==value ? accentInk : Color.white.opacity(0.45)).frame(width:anime==value ? 29:10,height:7).padding(.vertical,10)
                        }.buttonStyle(.plain).help(value ? L("Повелитель")+" II":L("Банши"))
                    }
                    Button {withAnimation{m.showAnime.toggle()}} label:{
                        Image(systemName:"chevron.right").frame(width:32,height:32).background(.thinMaterial,in:Circle())
                    }.buttonStyle(.plain).padding(.leading,8)
                }.frame(maxWidth:.infinity,alignment:.trailing).padding(24)
            }
        }.frame(height:310).clipShape(RoundedRectangle(cornerRadius:22))
            .overlay(RoundedRectangle(cornerRadius:22).stroke(.white.opacity(0.1)))
        HStack {
            Text(L("Что посмотреть")).font(.system(size:22,weight:.bold)).tracking(-0.6)
            Spacer()
            Button(L("Все подборки  ›")){m.navigate("Поиск")}.buttonStyle(.plain).foregroundStyle(secondaryInk)
        }
        LazyVGrid(columns:Array(repeating:GridItem(.flexible(),spacing:16,alignment:.top),count:5),spacing:20){
            ForEach(picks.prefix(5)){ p in Button {m.search(p.query)} label:{Poster(pick:p).id(m.lang+p.id)}.buttonStyle(MediaCardStyle(radius:13)) }
        }
        if !m.local.isEmpty {
            Text(L("На этом Mac")).font(.title2.bold())
            ForEach(m.shelf,id:\.key){ item in ShelfRow(e:item) }
        }
    }
    @ViewBuilder func collection(_ entries:[Entry],_ empty:String,_ detail:String) -> some View {
        if entries.isEmpty {
            VStack(spacing:14){
                Image(systemName:"film.stack").font(.system(size:38)).foregroundStyle(accentInk)
                Text(L(empty)).font(.title2.bold())
                Text(L(detail)).foregroundStyle(secondaryInk)
            }.frame(maxWidth:.infinity).padding(.vertical,110)
        } else {
            LazyVStack(spacing:10) {
                ForEach(entries.indices,id:\.self){ i in ResultRow(e:entries[i]).id((entries[i].id ?? "")+String(i)) }
            }
        }
    }
    @ViewBuilder var results:some View {
        if m.loading {
            HStack {ProgressView().controlSize(.small);Text(L("Загружаем данные…")).foregroundStyle(secondaryInk)}.padding(.vertical,28)
        } else if let page=m.stack.last, page.op=="titles" {
            TitleList(entries:page.entries)
        } else if let page=m.stack.last, let card=page.card {
            TitleDetail(title:card,seasons:page.entries).id(card.id)
        } else if let page=m.stack.last {
            let entries=page.entries
            let providers=Array(Set(entries.map{$0.provider})).sorted()
            let seasons=Array(Set(entries.compactMap{$0.season})).sorted()
            let qualities=Array(Set(entries.flatMap{$0.variants ?? []}.compactMap{$0.quality})).sorted()
            HStack {
                Text(displayTitle(page.title)).font(.title2.bold()).lineLimit(2)
                Spacer()
                if page.url != nil {Button(L("На сайт ↗")){m.external(page.url)}}
                if !qualities.isEmpty {
                    Menu(L("Скачать все")){ForEach(qualities,id:\.self){q in Button("\(q)p"){m.batch(entries,q)}}}.fixedSize()
                }
            }
            if providers.count>1 || seasons.count>1 {
                Picker(L("Показать"),selection:$m.filter){
                    Text(L("Все")).tag("")
                    if seasons.count>1 { ForEach(seasons,id:\.self){s in Text(L("Сезон")+" "+String(s)).tag(String(s))} }
                    else { ForEach(providers,id:\.self){p in Text(displayTitle(p)).tag(p)} }
                }.fixedSize()
            }
            collection(entries.filter{m.filter.isEmpty || $0.provider==m.filter || $0.season.map(String.init)==m.filter},
                       "Нет доступных вариантов","Попробуйте другое название или источник.")
        } else {
            Text(L("Подборки")).font(.title2.bold())
            LazyVGrid(columns:Array(repeating:GridItem(.flexible(),spacing:16,alignment:.top),count:5),spacing:20){
                ForEach(picks){p in Button{m.search(p.query)} label:{Poster(pick:p).id(m.lang+p.id)}.buttonStyle(MediaCardStyle(radius:13))}
            }
            Button(L("Данные сериалов · TVmaze ↗")){m.external("https://www.tvmaze.com/")}.buttonStyle(.plain).foregroundStyle(secondaryInk)
        }
    }
}

struct ShelfRow:View {
    @EnvironmentObject var m:Model
    let e:Entry
    var body:some View {
        if let g=e.groupKey,m.members(g).count>1 {
            Button {m.navigate("Медиатека");m.openGroup=g} label:{
            HStack(spacing:16) {
                if let image=cover(e) {Art(source:image).frame(width:70,height:97).clipShape(RoundedRectangle(cornerRadius:10))}
                VStack(alignment:.leading,spacing:7) {
                    Text(e.groupTitle).font(.title3.bold())
                    Text(e.isOverlord ? L("Сезон")+" 2   ·   "+e.voice : L(e.voice)).foregroundStyle(secondaryInk)
                    Text(verbatim: L("Серий на диске")+"  \(m.members(g).count)  ·  \(e.quality ?? 0)p").foregroundStyle(accentInk)
                }
                Spacer()
                HStack(spacing:6){
                    Text(L("Все серии")).fontWeight(.semibold)
                    Image(systemName:"chevron.right").font(.caption.bold())
                }.foregroundStyle(accentInk).padding(.horizontal,16).frame(height:34).background(.white.opacity(0.08),in:Capsule())
            }.padding(14).background(.white.opacity(0.045),in:RoundedRectangle(cornerRadius:14))
            }.buttonStyle(MediaCardStyle())
        } else {ResultRow(e:e)}
    }
}

struct ResultRow:View {
    let e:Entry
    @EnvironmentObject var m:Model
    var cta:String {
        if e.action=="variants", let variants=e.variants,
           variants.contains(where:{v in m.local.contains(where:{$0.key==v.key})}) {return "Варианты"}
        if let key=e.key,m.local.contains(where:{$0.key==key}) {return "Смотреть"}
        switch e.action {
        case "play":return "Смотреть"
        case "download":return "Скачать"
        case "episodes","Anime365","boom":return "Серии"
        case "guide":return "Сезоны"
        case "findEpisode":return "Найти серию"
        case "AnimeGO","voices":return "Озвучки"
        case "link":return "На сайт ↗"
        case "cancel":return e.status=="error" ? "Скрыть":"Отменить"
        case "files":return "Файлы"
        default:return "Качество"
        }
    }
    var opensRow:Bool {
        if cta=="Смотреть" {return true}
        return !["notice","download","cancel","link"].contains(e.action)
    }
    var actionLabel:some View {
        Text(L(cta)).font(.system(size:13,weight:.semibold)).fixedSize()
            .padding(.horizontal,16).frame(height:34).background(.white.opacity(0.08),in:Capsule())
            .foregroundStyle(cta=="Смотреть" ? accentInk:Color.white).contentShape(Capsule())
    }
    var body:some View {
        if opensRow {
            Button {m.action(e)} label:{row}.buttonStyle(MediaCardStyle())
        }else{row}
    }
    var row:some View {
        HStack(spacing:16) {
            if let image=cover(e) {Art(source:image).frame(width:53,height:74).clipShape(RoundedRectangle(cornerRadius:8))}
            else {Image(systemName:e.action=="play" ? "play.rectangle.fill":"film").frame(width:36).font(.title3).foregroundStyle(secondaryInk)}
            VStack(alignment:.leading,spacing:6) {
                Text(displayTitle(e.name)).font(.system(size:15,weight:.semibold)).lineLimit(2)
                if let f=e.filename,e.action=="play" {Text(f).lineLimit(1).font(.caption).foregroundStyle(secondaryInk)}
                Text(e.info).foregroundStyle(secondaryInk).lineLimit(2)
                if let stage=e.stage, e.status != "ready" {
                    Text(message(stage)+(stage=="Загрузка" ? " · \(e.progress ?? 0)%" : "")).foregroundStyle(e.status=="error" || e.status=="paused" ? .orange:accentInk)
                    if stage=="Загрузка"{ProgressView(value:Double(e.progress ?? 0),total:100)}
                } else if let key=e.key,let t=m.position[key], t>0,let d=e.duration {
                    ProgressView(value:min(t,d),total:d).frame(maxWidth:210)
                }
            }
            Spacer()
            if opensRow {actionLabel}
            else if e.action != "notice" {
                Button {m.action(e)} label:{actionLabel}.buttonStyle(.plain)
            }
        }.padding(14).background(e.key != nil && e.key==m.returnEpisodeKey ? accentInk.opacity(0.13):Color.white.opacity(0.045),in:RoundedRectangle(cornerRadius:14))
    }
}
