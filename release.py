"""Build the distribution from a tested Windows release and Microsoft's x64 offline runtime."""
from pathlib import Path
from subprocess import run
import shutil, sys, zipfile, hashlib, os
os.chdir(Path(__file__).resolve().parent)
out = Path("release")
out.mkdir(exist_ok=True)
stage = Path("stage")
stage.mkdir(exist_ok=True)
binary = Path(sys.argv[1]) if len(sys.argv)>1 else Path("src-tauri/target/release")
gnu = 'windows-gnu' in str(binary)
compiler = shutil.which("makensis") or r"C:\Program Files (x86)\NSIS\makensis.exe"
files = ["offcat.exe"] + (["WebView2Loader.dll"] if gnu else [])
for name in files:
    shutil.copyfile(binary/name, stage/name)
assert (stage/"WebView2.exe").stat().st_size > 100_000_000
for opts in [["-DPORTABLE"], ["-DGNU"] if gnu else []]:
    args = ["-V2", "-INPUTCHARSET", "UTF8", *opts]
    if os.name == "nt":
        args = [a.replace("-", "/", 1) if a.startswith("-") else a for a in args]
    run([compiler,*args,"package.nsi"],check=True)
installer = "下班了吗_安装版.exe"
os.replace(installer,out/installer)
with zipfile.ZipFile(out/"下班了吗_便携版.zip","w") as archive:
    for name in [*files,"下班了吗.exe","WebView2.exe"]:
        archive.write(stage/name,name,zipfile.ZIP_STORED if name=="WebView2.exe" else zipfile.ZIP_DEFLATED)
    archive.write("README.md","使用说明.txt")
with zipfile.ZipFile(out/"下班了吗_源码.zip","w",zipfile.ZIP_DEFLATED) as archive:
    for name in ["tests/windows.py","src","src-tauri/src","src-tauri/icons","src-tauri/build.rs","src-tauri/Cargo.toml","src-tauri/Cargo.lock","src-tauri/tauri.conf.json","README.md","AGENTS.md",".gitignore","index.html","tsconfig.json","package.json","package-lock.json","package.nsi","release.py","build.ps1"]:
        p=Path(name)
        for f in sorted(p.rglob("*")) if p.is_dir() else [p]:
            if f.is_file():archive.write(f)
with (out/"SHA256.txt").open("w",encoding="utf8") as manifest:
    for f in sorted(out.glob("下班了吗_*")):
        if f.suffix==".zip":
            with zipfile.ZipFile(f) as archive:assert archive.testzip() is None
        with f.open("rb") as stream:print(hashlib.file_digest(stream,"sha256").hexdigest(),f.name,file=manifest)
