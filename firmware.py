"""ATmega328P compiler and Wokwi CI capture. All user sketches run only on AVR."""
import base64
import concurrent.futures
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import threading

ROOT = Path(__file__).resolve().parent
ARDUINO = Path(os.getenv('TRACE_ARDUINO', 'D:/ProgramEnv/mind+/Arduino/hardware'))
BIN = Path(os.getenv('AVR_BIN', str(ARDUINO/'tools/avr/bin')))
BOARD = Path(os.getenv('ARDUINO_AVR', str(ROOT/'vendor/arduino-avr')))
CORE = BOARD/'cores/arduino'
CLI = ROOT/'tools/wokwi-cli.exe'
CLOUD_LIMIT = threading.BoundedSemaphore(1)
BUILD_LIMIT = threading.BoundedSemaphore(2)
CORE_LOCK = threading.Lock()
PROBE = "void setup(){ pinMode(2, OUTPUT); digitalWrite(2, HIGH); } void loop(){}"

class LabError(Exception):
    pass

def run(args, cwd, timeout=18, token=None):
    env={k:v for k,v in os.environ.items() if k.upper() in {
        "PATH","SYSTEMROOT","WINDIR","TEMP","TMP","PATHEXT","USERPROFILE","APPDATA",
        "LOCALAPPDATA","HOMEDRIVE","HOMEPATH","PROGRAMFILES","SYSTEMDRIVE",
        "HTTP_PROXY","HTTPS_PROXY","NO_PROXY","ALL_PROXY","COMSPEC"}}
    if token:
        env['WOKWI_CLI_TOKEN']=token
    env['LC_ALL']='C'
    try:
        p=subprocess.run([str(x) for x in args], cwd=cwd, env=env,
                         stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                         timeout=timeout, creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
    except subprocess.TimeoutExpired:
        raise LabError("Wokwi CI 连接超时，请检查网络。" if token else "编译超时。")
    except OSError as e:
        raise LabError(f"无法启动 {Path(args[0]).name}，请检查依赖和路径（{e.errno}）。")
    text=p.stdout.decode('utf-8',errors='replace')
    if p.returncode:
        if token:
            low=text.lower()
            if any(t in low for t in ("token","401","unauthorized","authentication","403")):
                raise LabError("Wokwi 授权失败。请核对 CI Token 或在仪表盘重新生成。")
            if 'quota' in low or 'limit' in low:
                raise LabError("Wokwi 账户的仿真时间或并发配额不足。")
            if 'scenario' in low:
                raise LabError("Wokwi 未能完成按键场景，请检查 CLI 版本和项目设置。")
            raise LabError(f"Wokwi CI 未完成仿真（退出码 {p.returncode}）。请检查网络与账户状态，或切换本机仿真。")
        raise LabError("编译失败\n"+text.replace(str(cwd),'').replace(str(ARDUINO),'Arduino')[-1250:])
    return text

def gcc(source, obj, cwd):
    cpp=source.suffix=='.cpp'
    args=[BIN/('avr-g++.exe' if cpp else 'avr-gcc.exe'),'-Os','-c','-mmcu=atmega328p',
          '-ffunction-sections','-fdata-sections','-DF_CPU=16000000UL','-DARDUINO=10819',
          '-DARDUINO_AVR_UNO','-DARDUINO_ARCH_AVR','-Icore','-Istandard']
    if cpp:
        args.extend(['-std=gnu++11','-fno-exceptions','-fno-threadsafe-statics'])
    elif source.suffix=='.c':
        args.append('-std=gnu11')
    run(args+[source,'-o',obj],cwd)

def core_files(folder):
    if not (BIN/'avr-g++.exe').exists() or not (CORE/'Arduino.h').exists():
        raise LabError("未找到 Arduino AVR 工具链。请检查 AVR_BIN 和 ARDUINO_AVR。")
    sources=[Path('core')/name for name in ['wiring.c','wiring_digital.c','hooks.c','main.cpp']]
    def one(src):
        obj=Path(src.name+'.o')
        gcc(src,obj,folder)
        return (folder/obj).read_bytes()
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        return list(pool.map(one,sources))

_cached_core=None
def compile_sketch(src,folder):
    global _cached_core
    # The client only supplies a single classroom sketch. Forbid file access,
    # assembler, includes, macro expansion, and non-template declarations.
    if not isinstance(src,str) or len(src)>5000:
        raise LabError('程序为空或过长。')
    clean=re.sub(r'/\*[\s\S]*?\*/|//[^\n]*',' ',src)
    words=set(re.findall(r'[a-zA-Z_]\w*',clean))
    allowed=set('const int leds void setup for i pinMode OUTPUT INPUT INPUT_PULLUP loop digitalWrite HIGH LOW delay buttonPin ledPin digitalRead value if else pin'.split())
    if words-allowed or not re.fullmatch(r'[\sa-zA-Z_0-9!=+<,;(){}\[\]]+',clean):
        raise LabError('仅允许实验模板中的 Arduino 语句，不能包含外部文件或自定义指令。')
    if not (CORE/'Arduino.h').is_file():
        raise LabError('标准 Arduino 核心库缺失，请重新安装项目依赖。')
    # The Windows AVR compiler accepts only legacy path encodings.
    shutil.copytree(CORE,folder/'core')
    shutil.copytree(BOARD/'variants/standard',folder/'standard')
    with CORE_LOCK:
        if _cached_core is None:
            _cached_core=core_files(folder)
        cores=_cached_core
    for i,o in enumerate(cores):
        (folder/f'core{i}.o').write_bytes(o)
    (folder/'sketch.cpp').write_text('#include <Arduino.h>\n#line 1 "sketch.ino"\n'+clean+'\n', encoding='utf-8')
    gcc(Path('sketch.cpp'),Path('sketch.o'),folder)
    run([BIN/'avr-gcc.exe','-Os','-mmcu=atmega328p','-Wl,--gc-sections','-o','firmware.elf',
         'sketch.o',*[f'core{i}.o' for i in range(len(cores))],'-lm'],folder)
    for fmt,ext in [('ihex','hex'),('binary','bin')]:
        run([BIN/'avr-objcopy.exe','-O',fmt,'-R','.eeprom','firmware.elf','firmware.'+ext],folder)
    binary=(folder/'firmware.bin').read_bytes()
    if not 0<len(binary)<=32256:
        raise LabError("程序超过 Uno 的容量。")
    return binary

def fixed_net(button):
    parts=[dict(type="wokwi-arduino-uno",id="uno",top=45,left=0,attrs={})]
    wires=[]
    for i,pin in enumerate([5] if button else [2,3,4,5]):
        x=550 if button else 360+72*i
        led,res=f'led{i+1}',f'r{i+1}'
        parts.extend([dict(type='wokwi-led',id=led,top=50,left=x,attrs={'color':'red'}),
                      dict(type='wokwi-resistor',id=res,top=124,left=x,rotate=90,attrs={'value':'220'})])
        wires.extend([[f'uno:{pin}',led+':A',['red','orange','green','blue'][i],[]],
                      [led+':C',res+':1','gray',[]],[res+':2','uno:GND.1','black',[]]])
    if button:
        parts.append(dict(type='wokwi-pushbutton',id='btn',top=88,left=410,attrs={'color':'black'}))
        wires.extend([['uno:2','btn:1.l','green',[]],['btn:2.l','uno:GND.1','black',[]]])
    return dict(version=1,author='循迹',editor='wokwi',parts=parts,connections=wires)

def prepare(folder, button, pins):
    net=fixed_net(button)
    net['parts'].append(dict(type="wokwi-logic-analyzer",id="analyzer",top=300,left=80,attrs={}))
    for i,pin in enumerate(pins):
        net['connections'].append([f'uno:{pin}',f'analyzer:D{i}','purple',[]])
    net['connections'].append(['analyzer:GND','uno:GND.1','black',[]])
    (folder/'diagram.json').write_text(json.dumps(net, ensure_ascii=False,indent=2),encoding='utf-8')
    (folder/'wokwi.toml').write_text('[wokwi]\nversion = 1\nfirmware = "firmware.hex"\nelf = "firmware.elf"\n',encoding='ascii')
    if button:
        (folder/'button.yaml').write_text(
            "name: button-cycle\nversion: 1\nauthor: TraceLab\nsteps:\n"
            "  - delay: 250ms\n  - set-control:\n      part-id: btn\n      name: pressed\n      value: 1\n"
            "  - delay: 500ms\n",encoding='ascii')

def read_vcd(data, pins, times):
    unit=re.search(r'\$timescale\s*(\d+)\s*(fs|ps|ns|us|ms|s)\s*\$end',data,re.I)
    if not unit:
        raise LabError('Wokwi 返回的 VCD 缺少时间单位，不能判定结果。')
    scale=int(unit[1])*{'s':1000,'ms':1,'us':1e-3,'ns':1e-6,'ps':1e-9,'fs':1e-12}[unit[2].lower()]
    symbols={}
    for sym,name in re.findall(r'\$var\s+\w+\s+1\s+(\S+)\s+(\S+)',data):
        if re.fullmatch(r'P\d+',name) and int(name[1:]) in pins:
            symbols[sym]=int(name[1:])
        elif re.fullmatch(r'D[0-7]',name) and int(name[1:])<len(pins):
            symbols[sym]=pins[int(name[1:])]
    if not set(pins).issubset(symbols.values()):
        raise LabError("Wokwi 返回的波形不含完整探针通道，保留上次结果。")
    state={n:None for n in pins}
    samples=[]
    t=0
    for ln in data.splitlines():
        ln=ln.strip()
        if not ln:
            continue
        if ln.startswith('#'):
            t=int(ln[1:])*scale
            while len(samples)<len(times) and times[len(samples)]<t:
                samples.append(state.copy())
        elif ln[0] in '10xXzZ' and ln[1:] in symbols:
            state[symbols[ln[1:]]]=int(ln[0]) if ln[0] in '01' else None
    samples.extend(state.copy() for _ in range(len(times)-len(samples)))
    if not any(v is not None for row in samples for v in row.values()):
        raise LabError("Wokwi 没有采到有效的数字信号。")
    return samples

def simulate(payload,token=''):
    src=payload.get('code')
    button=bool(payload.get('button'))
    mini=bool(payload.get('mini'))
    if payload.get('diagram',fixed_net(button))!=fixed_net(button):
        raise LabError('电路与实验版本不一致，请刷新页面。')
    pins=list(dict.fromkeys([2,3,4,5]+list(payload.get('pins',[]))))
    if len(pins)>8 or not all(type(n) is int and 0<=n<=13 for n in pins):
        raise LabError("探针通道错误。")
    for extra in (6,7,8,9,10,11,12,13):
        if len(pins)<8 and extra not in pins:
            pins.append(extra)
    times=payload.get('times')
    if not (isinstance(times,list) and 0<len(times)<=4 and all(type(t) in (int,float) and 0<t<=20000 for t in times) and times==sorted(times)):
        raise LabError("采样时刻错误。")
    if button and not mini:
        times=[120,420]
    with BUILD_LIMIT, tempfile.TemporaryDirectory(prefix='trace-avr-') as work:
        folder=Path(work)
        binary=compile_sketch(src,folder)
        out={'size':len(binary),'digest':hashlib.sha256(binary).hexdigest()[:12],'pins':pins,'times':times}
        if not token:
            out.update(engine="AVR8js",flash=base64.b64encode(binary).decode('ascii'))
            return out
        if not CLI.is_file():
            raise LabError("缺少 Wokwi CLI，运行 tools/dependencies.py 后重试。")
        prepare(folder,button,pins)
        cmd=[CLI,'--timeout',str(int(times[-1])+60),'--timeout-exit-code','0','--vcd-file','result.vcd','--quiet']
        if button and not mini:
            cmd.extend(['--scenario','button.yaml'])
        with CLOUD_LIMIT:
            run(cmd,folder,timeout=50,token=token)
        vcd=folder/'result.vcd'
        if not vcd.is_file() or not vcd.stat().st_size:
            raise LabError("Wokwi CI 未返回逻辑分析仪数据，请检查账户和仿真连接。")
        samples=read_vcd(vcd.read_text(encoding='ascii',errors='replace'),pins,times)
        if button and not mini and samples[1].get(2)!=0:
            raise LabError("未观察到按键接地，当前云端波形不足以验证按键任务。")
        return dict(**out,engine="Wokwi CI",samples=samples)
