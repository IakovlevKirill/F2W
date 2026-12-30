import SwiftUI

struct DiskInfo: Decodable, Equatable {
    let path:String
    let total,free,limit,used,library,temporary,service:Int
    var quota:Int {limit/1_000_000_000}
    var remaining:Int {limit==0 ? free:max(0,limit-used)}
    var fraction:Double {min(1,Double(used)/Double(max(1,limit==0 ? used+free:limit)))}
    var limitText:String {limit==0 ? L("Без лимита"):fileSize(limit)}
    var full:Bool {limit>0 && used>=limit}
}

struct StorageLink:View {
    @EnvironmentObject var m:Model
    var body:some View {
        Button{m.navigate("Хранилище")} label:{
            VStack(alignment:.leading,spacing:8) {
                HStack {
                    Label(L("Хранилище"),systemImage:"internaldrive")
                        .foregroundStyle(m.screen=="Хранилище" ? accentInk:.white)
                    Spacer()
                    Image(systemName:"chevron.right").font(.caption).foregroundStyle(secondaryInk)
                }.font(.system(size:13,weight:.medium))
                if let info=m.disk {
                    ProgressView(value:info.fraction).tint(info.full ? .orange:accentInk)
                    Text(fileSize(info.used)+" / "+info.limitText).foregroundStyle(secondaryInk)
                        .font(.caption).monospacedDigit().lineLimit(1).minimumScaleFactor(0.82)
                }
            }.padding(.horizontal,12).padding(.bottom,8).contentShape(Rectangle())
        }.buttonStyle(.plain)
    }
}

struct StoragePanel:View {
    @EnvironmentObject var m:Model
    @State private var configure=false
    @State private var draft=""
    @State private var editing=false
    @State private var saving=false
    @State private var unlimited=false
    @State private var saved=false
    var paused:Bool {m.jobs.contains{$0.status=="paused"}}
    var processing:Bool {m.jobs.contains{$0.status=="active"}}
    var value:Int? {
        if unlimited {return 0}
        guard let n=Int(draft), n>0,n<=100000 else{return nil}
        return n
    }
    func reset(_ info:DiskInfo){
        draft=String(info.limit==0 ? 30:info.quota)
        unlimited=info.limit==0
        editing=false
    }
    func apply(){
        guard let n=value else{return}
        saving=true
        Task {
            do {
                _=try await m.engine.call("setLimit","",String(n))
                m.notice=""
                await m.readStorage()
                if let info=m.disk {reset(info)}
                saved=true
            } catch {m.notice=error.localizedDescription}
            saving=false
        }
    }
    var body:some View {
        if let info=m.disk {
            VStack(alignment:.leading,spacing:22){
                HStack(spacing:32){
                    ZStack {
                        Circle().stroke(.white.opacity(0.09),lineWidth:14)
                        Circle().trim(from:0,to:info.fraction)
                            .stroke(LinearGradient(colors:info.full ? [.orange,.red]:[accentInk,Color(red:0.36,green:0.51,blue:0.98)],startPoint:.topLeading,endPoint:.bottomTrailing),
                                    style:StrokeStyle(lineWidth:14,lineCap:.round)).rotationEffect(.degrees(-90))
                        VStack(spacing:4) {
                            Text(info.limit>0 ? String(Int(info.fraction*100))+"%" : "F2W").font(.system(size:36,weight:.bold)).monospacedDigit()
                            Text(L("Занято")).foregroundStyle(secondaryInk)
                        }
                    }.frame(width:145,height:145).padding(10)
                    VStack(alignment:.leading,spacing:12) {
                        Text(L("Занято в F2W")).font(.headline).foregroundStyle(secondaryInk)
                        Text(fileSize(info.used)+" / "+info.limitText)
                            .font(.system(size:28,weight:.bold)).monospacedDigit().minimumScaleFactor(0.65).lineLimit(1)
                        if info.limit>0 {keyValue("Осталось по лимиту",fileSize(info.remaining))}
                        Divider()
                        keyValue("Свободно на Mac",fileSize(info.free)+" / "+fileSize(info.total))
                    }
                }
                Divider()
                HStack(spacing:22){
                    amount("Медиатека",info.library,"film")
                    amount("Временные файлы",info.temporary,"arrow.down.circle")
                    amount("Постеры и базы",info.service,"folder")
                }
            }.padding(25).background(.white.opacity(0.05),in:RoundedRectangle(cornerRadius:20))
            .onAppear{reset(info)}
            .onChange(of:info.limit){_,_ in if !editing {reset(info)}}
            VStack(alignment:.leading,spacing:15) {
                Button {
                    withAnimation(.easeOut(duration:0.16)){configure.toggle()}
                } label:{
                    HStack {
                        Text(L("Лимит F2W")).font(.title3.bold())
                        Spacer()
                        Text(info.limitText).foregroundStyle(secondaryInk)
                        Text(L(configure ? "Свернуть":"Изменить")).foregroundStyle(accentInk).padding(.leading,12)
                        Image(systemName:configure ? "chevron.up":"chevron.down").foregroundStyle(accentInk)
                    }.frame(height:34).contentShape(Rectangle())
                }.buttonStyle(.plain)
                if configure {
                    HStack {
                        Spacer()
                        Toggle(L("Без лимита"),isOn:$unlimited).toggleStyle(.switch).controlSize(.small)
                            .onChange(of:unlimited){_,_ in editing=true;saved=false}
                    }
                    HStack(spacing:12){
                        TextField("30",text:$draft).frame(width:82).controlSize(.large).multilineTextAlignment(.center)
                            .disabled(unlimited).onChange(of:draft){_,_ in editing=true;saved=false}
                        Text(L("ГБ")).foregroundStyle(secondaryInk)
                        ForEach([20,30,50,100],id:\.self){ n in
                            Button(String(n)){draft=String(n);unlimited=false}
                                .buttonStyle(.bordered).tint(value==n ? accentInk:.secondary)
                        }
                        Spacer()
                        Button(saved ? L("Сохранено"):L("Сохранить")){apply()}.buttonStyle(.borderedProminent)
                            .controlSize(.large).disabled(value==nil || value==info.quota || saving || processing)
                    }
                    if value==nil {
                        Text(L("Некорректный лимит")).foregroundStyle(.orange)
                    } else if let n=value,n>0,info.used>=n*1_000_000_000 {
                        Text(L("Новые загрузки будут приостановлены. Ваши видео останутся на диске.")).foregroundStyle(.orange)
                    } else if processing {
                        Text(L("Дождитесь окончания обработки")).foregroundStyle(secondaryInk)
                    }
                    Text(L("Лимит учитывает видео, временные файлы, постеры и базы антивируса. Место на диске заранее не резервируется."))
                        .foregroundStyle(secondaryInk).fixedSize(horizontal:false,vertical:true)
                }
            }.padding(.horizontal,22).padding(.vertical,12).background(.white.opacity(0.045),in:RoundedRectangle(cornerRadius:18))
            if paused {
                HStack {
                    Text(L("Очередь на паузе")).foregroundStyle(.orange)
                    Spacer()
                    Button(L("Возобновить")){m.resumeQueue()}.disabled(info.full)
                }
            }
            SavedLibrary()
        } else {
            ProgressView().frame(maxWidth:.infinity)
        }
    }
    func amount(_ name:String,_ bytes:Int,_ symbol:String)->some View {
        VStack(alignment:.leading,spacing:7){
            Label(L(name),systemImage:symbol).foregroundStyle(secondaryInk).lineLimit(1).minimumScaleFactor(0.75)
            Text(fileSize(bytes)).font(.title3.weight(.semibold)).monospacedDigit()
        }.frame(maxWidth:.infinity,alignment:.leading)
    }
    func keyValue(_ name:String,_ amount:String)->some View {
        HStack{
            Text(L(name)).foregroundStyle(secondaryInk)
            Spacer()
            Text(amount).monospacedDigit().fontWeight(.medium)
        }.lineLimit(1).minimumScaleFactor(0.78)
    }
}
