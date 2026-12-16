"""Interactive smoke check for a fresh standalone Windows runner at 100% scaling."""
import ctypes as c
from ctypes import wintypes as wt
from time import sleep, monotonic
import subprocess
import sys
from pathlib import Path

u = c.windll.user32
u.SetProcessDPIAware()
# Enable client area animations on the disposable Windows runner before WebView2 starts.
previous=wt.BOOL()
assert u.SystemParametersInfoW(0x1042,0,c.byref(previous),0)
assert u.SystemParametersInfoW(0x1043,0,1,2)
print("previous animation setting",previous.value)
exe = Path(sys.argv[1]).resolve()
area = wt.RECT()
u.SystemParametersInfoW(48, 0, c.byref(area), 0)
print("work area", area.left, area.top, area.right, area.bottom)

# Sample only the widget's scanline from the composited test desktop.
g=c.windll.gdi32
for fn in [u.GetDC,g.CreateCompatibleDC,g.CreateCompatibleBitmap,g.SelectObject]:
    fn.restype=c.c_void_p
dc=c.c_void_p(u.GetDC(None))
mem=c.c_void_p(g.CreateCompatibleDC(dc))
bmp=c.c_void_p(g.CreateCompatibleBitmap(dc,260,1))
g.SelectObject(mem,bmp)
row=(c.c_ubyte*(260*4))()
def sample(x,y):
    assert g.BitBlt(mem,0,0,260,1,dc,x,y,0x40CC0020)
    assert g.GetBitmapBits(bmp,len(row),row)
    return sum(1 for k in range(0,len(row),4) if row[k+2]>235 and 155<row[k+1] and row[k+2]>row[k]+8)

def surface():
    box = wt.RECT()
    assert u.GetWindowRect(hwnd, c.byref(box))
    return box.left, box.top, box.right-box.left, box.bottom-box.top

g.CreateRectRgn.restype=c.c_void_p
region=c.c_void_p(g.CreateRectRgn(0,0,0,0))
def rect():
    x,y,w,h=surface()
    if u.GetWindowRgn(hwnd,region)>0:
        box=wt.RECT()
        assert g.GetRgnBox(region,c.byref(box))
        return x+box.left,y+box.top,box.right-box.left,box.bottom-box.top
    return x,y,w,h

def launch():
    global process, hwnd
    process = subprocess.Popen([str(exe)], cwd=exe.parent)
    for _ in range(120):
        hwnd = u.FindWindowW(None, "下班了吗？")
        if hwnd and u.IsWindowVisible(hwnd):
            u.SetForegroundWindow(hwnd)
            sleep(7)
            print("launched", rect())
            return
        assert process.poll() is None, process.returncode
        sleep(.25)
    raise AssertionError("No OffCat window")

def move(x,y):
    assert u.SetCursorPos(x,y)
    sleep(.12)

def click(x,y):
    move(x,y)
    u.mouse_event(2,0,0,0,0)
    sleep(.24)
    sleep(.08)
    u.mouse_event(4,0,0,0,0)
    sleep(.6)

def expect(w,h):
    for _ in range(25):
        x,y,a,b = rect()
        if (a,b)==(w,h):
            print("verified",rect())
            return
        sleep(.1)
    raise AssertionError((rect(),w,h))

def drag(x,y,dx=55,dy=28,fast=False):
    sleep(.6)
    a,b,_,_=rect()
    print("drag from",rect(),"to",x,y)
    move(a+dx,b+dy)
    u.mouse_event(2,0,0,0,0)
    sleep(.24)
    try:
        move(a+dx+1,b+dy+1)
        for i in ([6,12] if fast else range(1,13)):
            move(a+dx+(x-a)*i//12,b+dy+(y-b)*i//12)
            print("drag position",rect())
    finally:
        u.mouse_event(4,0,0,0,0)
    sleep(.7)

launch()
try:
    x,y,w,h=rect()
    click(x+w-132,y+28)
    if rect()[2:]==(w,h): click(x+w-132,y+28)
    expect(260,86)
    print("compact mode")
    drag(215,180,30,32,True)
    expect(260,86)
    assert abs(rect()[0]-215)<5
    x,y,_,_=rect()
    click(x+205,y+39)
    expect(w,h)
    print("full mode")
    cx,cy=(area.right-w)//2,(area.bottom-h)//2
    # drag() targets the window origin. The pointer grabs the header at (55,28).
    drag(cx,cy)
    expect(w,h)
    assert abs(rect()[0]-cx)<12
    drag(0,cy)
    expect(w,h)
    sw,sh=u.GetSystemMetrics(0),u.GetSystemMetrics(1)
    drag(cx,cy,160,140,True)
    assert abs(rect()[0]-cx)<5
    for px,py in [(1,240),(sw-2,240),(410,1),(410,sh-2),(410,area.bottom-1)]:
        if py==sh-1:continue
        drag(px-55,py-28,fast=True)
        expect(w,h)
        assert abs(rect()[0]-min(max(px-55,area.left),area.right-w))<5
        print("interior verified",px,py)
    for edge,x,y in [('left',-55,cy),('right',sw-1-55,cy),('top',cx,-28),('bottom',cx,sh-1-28)]:
        drag(x,y)
        size=(74,68)
        expect(*size)
        a,b,i,j=rect()
        assert dict(left=a,right=area.right-a-i,top=b,bottom=area.bottom-b-j)[edge]==0
        # Release can land on the tab. Leave before checking a fresh hover.
        move(area.right//2,area.bottom//2)
        sleep(.3)
        # Sample the transition: no intermediate move of the old tab inward.
        sx=area.right-260 if edge=="right" else a
        sy=b+33
        frozen=surface()
        assert frozen[2:]==(260,86)
        trace=[sample(sx,sy)]
        assert u.SetCursorPos(a+i//2,b+j//2)
        start=monotonic()
        while monotonic()-start < .53:
            assert surface()==frozen
            trace.append(sample(sx,sy))
            px,py,pw,ph=rect()
            assert (pw,ph) in (size,(260,86))
            assert dict(left=px-area.left,right=area.right-px-pw,
                        top=py-area.top,bottom=area.bottom-py-ph)[edge]==0
            sleep(.005)
        print("scan",edge,trace)
        expect(260,86)
        sleep(.35)
        a,b,_,_=rect()
        print("hover",edge)
        if edge!='bottom':
            click(a+205,b+39)
            expect(w,h)
        else:
            move(a+205,b+39)
        if edge=='left':
            drag(cx,cy)
            move(8,8)
            sleep(2)
            expect(w,h)
            assert abs(rect()[0]-cx)<12
        if edge=='bottom':
            u.mouse_event(2,0,0,0,0)
            sleep(.24)
            try:
                move(8,8)
                sleep(2)
                assert rect()[2:]==(260,86)
            finally:
                u.mouse_event(4,0,0,0,0)
            stamp=monotonic()
            expect(*size)
            print("fold delay",monotonic()-stamp)
            assert monotonic()-stamp<.9
    sleep(1)
    saved=rect()
    process.terminate()
    process.wait()
    sleep(2)
    launch()
    assert rect()==saved
    print("restart verified")
    a,b,i,j=rect()
    move(a+i//2,b+j//2)
    expect(260,86)
    sleep(.6)
    x,y,_,_=rect()
    click(x+231,y+41)
    assert not u.IsWindowVisible(hwnd) and process.poll() is None
    move(12,12)
    # A second launch invokes the same native show handler as a tray click.
    subprocess.run([str(exe)], cwd=exe.parent, timeout=15, check=True)
    sleep(1)
    assert u.IsWindowVisible(hwnd)
    expect(260,86)
    move(x+95,y+42)
    move(12,12)
    expect(74,68)
    print("hide, restore and re-arm verified")
finally:
    if process.poll() is None:
        process.terminate()
    u.SystemParametersInfoW(0x1043,0,previous.value,2)
