import SwiftUI

struct PreferencesPanel:View {
    @EnvironmentObject var m:Model
    @State private var result=""
    var locked:Bool {m.maintenance || m.removing || m.downloads.contains{$0.status != "error"}}
    var folder:String {m.disk?.path ?? dataDir.appendingPathComponent("library").path}

    func ask(_ title:String,_ message:String,_ action:String,destructive:Bool=false)->Bool {
        let a=NSAlert()
        a.messageText=L(title)
        a.informativeText=message
        a.alertStyle=destructive ? .warning:.informational
        a.addButton(withTitle:L("Отменить")).keyEquivalent="\r"
        a.addButton(withTitle:L(action)).hasDestructiveAction=destructive
        return a.runModal() == .alertSecondButtonReturn
    }
    func perform(_ op:String,_ path:String=""){
        guard !locked else{return}
        result=""
        m.notice=""
        m.maintenance=true
        Task {
            do {
                let text=try await m.engine.call(op,"",path).first?.name ?? ""
                result=text.isEmpty ? L("Готово"):L(text)
            } catch {m.notice=op=="prepare" ? L("Настройте проверку файлов в настройках")+" · "+String(error.localizedDescription.prefix(240)):error.localizedDescription}
            m.maintenance=false
            await m.refresh()
            await m.readStorage()
        }
    }
    func move() {
        let picker=NSOpenPanel()
        picker.canChooseFiles=false
        picker.canChooseDirectories=true
        picker.canCreateDirectories=true
        picker.allowsMultipleSelection=false
        guard picker.runModal() == .OK,let url=picker.url else{return}
        let detail=url.appendingPathComponent("F2W Media").path+"\n\n"+L("Будет создана папка F2W Media. После копирования старые копии F2W удалятся.")
        if ask("Перенести медиатеку?",detail,"Перенести"){perform("move",url.path)}
    }
    func script(_ name:String,quit:Bool=false){
        guard let file=Bundle.main.url(forResource:name,withExtension:"command"),
              NSWorkspace.shared.open(file) else {m.notice=L("Не удалось выполнить операцию");return}
        if quit {NSApplication.shared.terminate(nil)}
    }
    func uninstall(){
        if ask("Удалить F2W и данные?",L("Приложение, его видео и настройки будут удалены безвозвратно. Исходники импорта сохранятся.")+"\n\n"+folder,"Удалить",destructive:true){
            script("Uninstall",quit:true)
        }
    }
    func block<C:View>(_ title:String,_ symbol:String,@ViewBuilder _ content:()->C)->some View {
        VStack(alignment:.leading,spacing:14){
            Label(L(title),systemImage:symbol).font(.title3.bold())
            content()
        }.frame(maxWidth:.infinity,alignment:.leading).padding(20)
            .background(.white.opacity(0.055),in:RoundedRectangle(cornerRadius:16))
    }
    var body:some View {
        VStack(alignment:.leading,spacing:16){
            if m.maintenance {
                HStack{ProgressView().controlSize(.small);Text(L("Подготовка…"))}
            } else if locked {Text(L("Сначала завершите или отмените загрузки")).foregroundStyle(.orange)}
            if !result.isEmpty {Text(result).foregroundStyle(accentInk)}
            block("Язык","globe"){
                Picker(L("Язык"),selection:$m.lang){
                    ForEach(languages,id:\.0){lang in Text(lang.1).tag(lang.0)}
                }.labelsHidden().pickerStyle(.segmented)
            }
            block(L("Обновления")+"  ·  F2W "+AppUpdate.installed,"arrow.triangle.2.circlepath"){
                HStack{
                    Toggle(L("Проверять обновления при запуске"),isOn:$m.automaticUpdates).toggleStyle(.switch).controlSize(.small)
                    Spacer()
                    Button(L("Проверить обновления")){m.checkUpdate()}.disabled(m.checkingUpdate || locked)
                }
                if !m.updateStatus.isEmpty {Text(L(m.updateStatus)).foregroundStyle(secondaryInk)}
            }
            block("Сеть","network") {
                Toggle(L("Повторять запросы без прокси при сбое"),isOn:$m.allowDirect).toggleStyle(.switch)
                Text(L("Сначала используется системный прокси. При прямом подключении сайт может увидеть ваш IP.")).foregroundStyle(secondaryInk)
            }
            block("Папка с видео","folder"){
                Text(folder).foregroundStyle(secondaryInk).textSelection(.enabled).fixedSize(horizontal:false,vertical:true)
                HStack{
                    Button(L("Открыть папку")){NSWorkspace.shared.open(URL(fileURLWithPath:folder))}
                    Button(L("Перенести…")){move()}.disabled(locked || m.disk==nil)
                    Spacer()
                    Button(L("Хранилище")){m.navigate("Хранилище")}
                }
            }
            block("Проверка файлов","shield.lefthalf.filled"){
                Text(L("Нужны FFmpeg и ClamAV. Обновляйте базы перед загрузкой.")).foregroundStyle(secondaryInk)
                HStack{
                    Button(L("Установить инструменты…")){script("Setup")}
                    Button(L("Обновить базы")){perform("prepare")}
                }.disabled(locked)
            }
            block("Удалить F2W навсегда…","trash"){
                Text(L("Приложение, его видео и настройки будут удалены безвозвратно. Исходники импорта сохранятся.")).foregroundStyle(secondaryInk)
                Button(L("Удалить F2W навсегда…"),role:.destructive){uninstall()}.foregroundStyle(.red).disabled(locked)
            }
        }.controlSize(.large)
    }
}
