#!/usr/bin/env python3
"""FarmerJack build: bundles src/js/*.js (in file-name order) into src/shell.html. Edit the files in src/, never the built pages.

  python3 build.py [--force]            index.html, the development build (Dev menus, test store)
  python3 build.py --check              does index.html match src?
  python3 build.py --public [--stamp V] play/index.html, the public build as a preview on this site (uses the art of the site root)
  python3 build.py --export DIR [--stamp V] [--app TEXT]  the public build as a complete folder, to host anywhere or put in an app (TEXT = the app's version, shown in Settings)
  python3 build.py --verify             can the public build be made, and is it free of development tools?

The public build is the same source with everything between /*@dev*/ and /*@/dev*/ cut out. It has no switch that brings it back."""
import glob,hashlib,json,os,re,shutil,sys
D=os.path.dirname(os.path.abspath(__file__));SRC=os.path.join(D,'src');OUT=os.path.join(D,'index.html');STAMP=os.path.join(SRC,'.built')
MARK='/*@@GAME_JS@@*/'
DEV_A,DEV_B='/*@dev*/','/*@/dev*/'
# none of these may be left in the public build: dev menus and buttons, the switches that opened them, test globals, the stand-in store and ads, the playtest log
BANNED=['@dev','@/dev','fj.dev','devTaps','devPanel(){','devShop(){','devMill(){','devParts(tab','layoutPlanner(){',"label:'DEV'",'Dev mode','skipTutorial(){',
        '__G','__S=','__F=','__D=','__DEC','__SEA','__PET','__BLD','__Snd','__playlog','PlayLog=','st.dev.','Test store','rewarded ad would','github.io',"'farmerjack.v2'"]
def bundle():
    js='\n'.join(open(f).read() for f in sorted(glob.glob(os.path.join(SRC,'js','*.js'))))
    shell=open(os.path.join(SRC,'shell.html')).read();assert shell.count(MARK)==1
    return shell.replace(MARK,js)
def strip_dev(t):
    out,i=[],0
    while True:
        a=t.find(DEV_A,i);b=t.find(DEV_B,i)
        if a<0 and b<0:return ''.join(out)+t[i:]
        e=t.find(DEV_B,a+1);n=t.find(DEV_A,a+1)
        if a<0 or b<a or e<0 or 0<=n<e:sys.exit('build.py: dev marks do not pair up near: '+t[max(0,(b if a<0 else a)-80):][:200])
        out.append(t[i:a]);i=e+len(DEV_B)
def public():
    t=strip_dev(bundle())
    left=[w for w in BANNED if w in t]
    if left:sys.exit('build.py: the public build still holds '+', '.join(left))
    for want in ('const DEV_BUILD=false;','const TEST_STORE=false;',"const KEY='farmerjack.public';"):
        if t.count(want)!=1:sys.exit('build.py: the public build must have exactly one '+want)
    return t
def once(t,a,b):
    if t.count(a)!=1:sys.exit('build.py: expected one '+a);
    return t.replace(a,b)
def preview(t):
    """The public build at play/ on the development site: art from the site root, its own app name, a Preview line on the welcome screen, kept out of search engines."""
    t=once(t,'<head>\n','<head>\n<base href="../"><meta name="robots" content="noindex">\n')
    t=once(t,'href="sprites/app/manifest.json?v=3"','href="play/manifest.json"')
    t=once(t,'<div id="wFoot">','<div style="position:absolute;z-index:2;left:0;right:0;bottom:2%;text-align:center;font:18px Tiny5,monospace;color:#fff3d6;text-shadow:0 2px 0 #252b1b">Preview</div><div id="wFoot">')
    m=json.load(open(os.path.join(SRC,'..','sprites','app','manifest.json')));m.update(name='Everacre: Cozy Farming (preview)',short_name='Everacre',start_url='./',scope='./')
    for i in m['icons']:i['src']='../sprites/app/'+i['src']
    return t,json.dumps(m,indent=1)+'\n'
def stamped(t,v):return once(t,"const FJ_BUILD='__BUILD__'","const FJ_BUILD='%s'"%v) if v else t
def app_named(t,a):return once(t,"const FJ_APP='',","const FJ_APP='%s',"%a) if a else t
def write(p,t):
    os.makedirs(os.path.dirname(p),exist_ok=True)
    with open(p,'w') as f:f.write(t)
def build_public(v=None):
    t,m=preview(public());P=os.path.join(D,'play')
    write(os.path.join(P,'index.html'),stamped(t,v));write(os.path.join(P,'manifest.json'),m);write(os.path.join(P,'version.json'),json.dumps({'v':v or ''})+'\n')
def export(dst,v=None,a=None):
    if os.path.exists(dst) and os.listdir(dst):sys.exit('build.py: '+dst+' is not empty')
    write(os.path.join(dst,'index.html'),app_named(stamped(public(),v),a));write(os.path.join(dst,'version.json'),json.dumps({'v':v or ''})+'\n')
    for f in ('phaser.min.js','licenses.txt'):shutil.copy(os.path.join(D,f),dst)
    shutil.copytree(os.path.join(D,'sprites'),os.path.join(dst,'sprites'))
def h(t):return hashlib.sha1(t.encode()).hexdigest()
def build(force=False):
    out=bundle()
    if os.path.exists(OUT) and os.path.exists(STAMP) and not force:
        cur=open(OUT).read()
        if h(cur)!=open(STAMP).read().strip() and cur!=out:
            sys.exit('build.py: index.html was edited by hand since the last build. Move the edit into src/ (or run with --force to overwrite).')
    open(OUT,'w').write(out);open(STAMP,'w').write(h(out));return out
def arg(k):
    if k not in sys.argv:return None
    i=sys.argv.index(k)+1
    if i>=len(sys.argv) or sys.argv[i].startswith('--'):sys.exit('build.py: '+k+' needs a value')
    return sys.argv[i]
if __name__=='__main__':
    v=arg('--stamp')
    if v and not re.fullmatch(r'\d{14}',v):sys.exit('build.py: --stamp takes 14 digits, YYYYMMDDHHMMSS')
    a=arg('--app')
    if a and not re.fullmatch(r'[\w.-]+ \(\d+\)',a):sys.exit('build.py: --app takes a version and its number, such as 0.9.0 (527188)')
    if '--check' in sys.argv:
        ok=open(OUT).read()==bundle();print('index.html matches src' if ok else 'index.html DIFFERS from src');sys.exit(0 if ok else 1)
    if '--verify' in sys.argv:preview(public());print('public build ok')
    elif '--public' in sys.argv:build_public(v);print('built play/')
    elif arg('--export'):export(arg('--export'),v,a);print('exported the public build to '+arg('--export'))
    else:build('--force' in sys.argv);print('built index.html')
