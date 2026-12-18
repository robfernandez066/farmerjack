#!/usr/bin/env python3
"""FarmerJack build: bundles src/js/*.js (in file-name order) into src/shell.html -> index.html.
Edit the files in src/, never index.html (it is generated). Usage: python3 build.py [--check]"""
import glob,hashlib,os,sys
D=os.path.dirname(os.path.abspath(__file__));SRC=os.path.join(D,'src');OUT=os.path.join(D,'index.html');STAMP=os.path.join(SRC,'.built')
MARK='/*@@GAME_JS@@*/'
def bundle():
    js='\n'.join(open(f).read() for f in sorted(glob.glob(os.path.join(SRC,'js','*.js'))))
    shell=open(os.path.join(SRC,'shell.html')).read();assert shell.count(MARK)==1
    return shell.replace(MARK,js)
def h(t):return hashlib.sha1(t.encode()).hexdigest()
def build(force=False):
    out=bundle()
    if os.path.exists(OUT) and os.path.exists(STAMP) and not force:
        cur=open(OUT).read()
        if h(cur)!=open(STAMP).read().strip() and cur!=out:
            sys.exit('build.py: index.html was edited by hand since the last build. Move the edit into src/ (or run with --force to overwrite).')
    open(OUT,'w').write(out);open(STAMP,'w').write(h(out));return out
if __name__=='__main__':
    if '--check' in sys.argv:
        ok=open(OUT).read()==bundle();print('index.html matches src' if ok else 'index.html DIFFERS from src');sys.exit(0 if ok else 1)
    build('--force' in sys.argv);print('built index.html')
