// Runs from the private download folder, so neither the player nor its
// bundled Node runtime locks the installed files during replacement.
using System;
using System.IO;
using System.IO.Compression;
using System.Diagnostics;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using System.Windows.Forms;

static class Apply {
    static readonly string stage=AppDomain.CurrentDomain.BaseDirectory;
    static void Check(bool ok){if(!ok)throw new InvalidDataException("Invalid F2W update");}
    static void Regular(string path){
        Check((File.GetAttributes(path)&FileAttributes.ReparsePoint)==0);
    }
    static string Hash(Stream input){
        using(var sha=SHA256.Create())return "sha256:"+BitConverter.ToString(sha.ComputeHash(input)).Replace("-","").ToLowerInvariant();
    }
    static void Portable(Stream input,string dest,string version){
        var newFiles=new List<string>();
        var replaced=new List<string>();
        var seen=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var unpack=Path.Combine(stage,"extract");
        var backup=Path.Combine(stage,"backup");
        Directory.CreateDirectory(unpack);
        Directory.CreateDirectory(backup);
        Regular(Path.Combine(dest,"engine"));
        Regular(Path.Combine(dest,"engine","lib"));
        using(var zip=new ZipArchive(input,ZipArchiveMode.Read,true)){
            long total=0;
            foreach(var entry in zip.Entries){
                string name=entry.FullName.Replace('\\','/');
                if(name=="F2W/"||name=="F2W/engine/"||name=="F2W/engine/lib/")continue;
                Check(Regex.IsMatch(name,@"\AF2W/(F2W\.exe|F2WUpdater\.exe|node\.exe|(?:NODE-)?LICENSE\.txt|locale\.txt|portable\.flag|Uninstall\.cmd|engine/(desktop\.js|maintenance\.js|freshclam\.conf|package\.json|lib/[a-zA-Z0-9_-]+\.js))\z"));
                string relative=name.Substring(4);
                Check(seen.Add(relative) && (total+=entry.Length)<536870912);
                string file=Path.Combine(unpack,relative);
                Directory.CreateDirectory(Path.GetDirectoryName(file));
                entry.ExtractToFile(file,false);
            }
        }
        foreach(string name in new[]{"F2W.exe","node.exe","F2WUpdater.exe","portable.flag","engine/desktop.js","engine/lib/update.js","engine/package.json"})Check(seen.Contains(name));
        Check(System.Reflection.AssemblyName.GetAssemblyName(Path.Combine(unpack,"F2W.exe")).Version.ToString(3)==version);
        try {
            foreach(string name in seen){
                string current=Path.Combine(dest,name);
                string saved=Path.Combine(backup,name);
                if(File.Exists(current)){
                    Regular(current);
                    Directory.CreateDirectory(Path.GetDirectoryName(saved));
                    File.Copy(current,saved);
                    replaced.Add(name);
                }else newFiles.Add(name);
                File.Copy(Path.Combine(unpack,name),current,true);
            }
        } catch {
            foreach(string name in newFiles)File.Delete(Path.Combine(dest,name));
            foreach(string name in replaced)File.Copy(Path.Combine(backup,name),Path.Combine(dest,name),true);
            throw;
        }
        Directory.Delete(backup,true);
        Directory.Delete(unpack,true);
    }
    static int Main(string[] args){
        bool smoke=args.Length==6 && args[5]=="--smoke";
        try {
            Check(args.Length==5||smoke);
            string dest=Path.GetFullPath(args[0]),version=args[2],kind=args[3];
            Check(Regex.IsMatch(version,@"\A\d{1,5}\.\d{1,5}\.\d{1,5}\z"));
            bool portable=kind=="portable";
            Check(portable||kind=="setup");
            Check(File.Exists(Path.Combine(dest,"portable.flag"))==portable);
            Check(File.Exists(Path.Combine(dest,"F2W.exe")));
            Regular(dest);
            string file=Path.Combine(stage,"F2W-"+version+"-Windows-x64"+(portable?".zip":"-Setup.exe"));
            using(var input=File.Open(file,FileMode.Open,FileAccess.Read,FileShare.Read)){
                Check(Hash(input)==args[4]);input.Position=0;
                foreach(string id in args[1].Split(',')){
                    Process parent;
                    try{parent=Process.GetProcessById(Int32.Parse(id));}catch(ArgumentException){continue;}
                    using(parent)Check(parent.WaitForExit(60000));
                }
                if(portable)Portable(input,dest,version);
                else {
                    string options="/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /DIR=\""+dest+"\"";
                    using(var installer=Process.Start(new ProcessStartInfo(file,options){UseShellExecute=false})){
                        installer.WaitForExit();
                        Check(installer.ExitCode==0);
                    }
                }
            }
            File.Delete(file);
            var app=Path.Combine(dest,"F2W.exe");
            Check(System.Reflection.AssemblyName.GetAssemblyName(app).Version.ToString(3)==version);
            var child=Process.Start(new ProcessStartInfo(app,smoke?"--smoke":"--updated "+new DirectoryInfo(stage).Name){WorkingDirectory=dest,UseShellExecute=false});
            if(smoke)Check(child.WaitForExit(45000)&&child.ExitCode==0);
            return 0;
        }catch(Exception e){
            if(smoke)Console.Error.WriteLine(e);
            else MessageBox.Show("F2W update failed. Please reopen F2W and retry.\n"+e.Message,"F2W");
            return 1;
        }
    }
}
