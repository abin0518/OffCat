set -eu
cd assets
sha256sum -c ../runtime.sha256
for f in OffCat-Setup-x64.exe OffCat-Portable-x64.zip; do
 cat "$f.head" WebView2.exe "$f.tail" > "$f"
done
sha256sum -c SHA256.txt
