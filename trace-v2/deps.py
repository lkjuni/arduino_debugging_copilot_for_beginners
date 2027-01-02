import base64,hashlib,urllib.request as u,json,io,tarfile,subprocess
from pathlib import Path
root=Path(__file__).resolve().parent
tmp=root.parent/'tmp/trace-v2-deps'
vendor=root/'web/vendor'
def package(name,version,integrity=''):
    d=json.load(u.urlopen('https://registry.npmjs.org/'+name.replace('/','%2f')+'/'+version,timeout=22))
    data=u.urlopen(d['dist']['tarball'],timeout=40).read()
    if 'sha512-'+base64.b64encode(hashlib.sha512(data).digest()).decode()!=(integrity or d['dist']['integrity']):
        raise ValueError(name)
    target=tmp/'node_modules'/name
    with tarfile.open(fileobj=io.BytesIO(data)) as tar:
        for f in tar:
            if not f.isfile() or not f.name.startswith("package/"):continue
            fn=(target/f.name[8:]).resolve()
            if not fn.is_relative_to(target):raise ValueError(f.name)
            fn.parent.mkdir(exist_ok=True,parents=True)
            fn.write_bytes(tar.extractfile(f).read())
    print(name,d['version'],[p.name for p in target.iterdir()][:12],flush=True)
    return target
if __name__=='__main__':
    vendor.mkdir(exist_ok=True,parents=True)
    el=package('@wokwi/elements','1.9.2','sha512-bommouWNrBl6bQqxi8ZT/Keh1MbGpL7bl2pVf4DxbrngXw3G7iejt5XA2990q9i5tidGoxMYJxoP11Ai6xuQdg==')
    (vendor/'elements.js').write_bytes((el/'dist/wokwi-elements.bundle.min.js').read_bytes())
    (vendor/'wokwi-license.txt').write_bytes((el/'LICENSE').read_bytes())
    cm=package('codemirror','5.65.19','sha512-+aFkvqhaAVr1gferNMuN8vkTSrWIFvzlMV9I2KBLCWS2WpZ2+UAkZjlMZmEuT+gcXTi6RrGQCkWq1/bDtGqhIA==')
    for f in ['lib/codemirror.js','lib/codemirror.css','mode/clike/clike.js','mode/javascript/javascript.js','addon/edit/closebrackets.js','addon/edit/matchbrackets.js','addon/selection/active-line.js','addon/comment/comment.js','LICENSE']:
        (vendor/('codemirror-license.txt' if f=='LICENSE' else Path(f).name)).write_bytes((cm/f).read_bytes())
