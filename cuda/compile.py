# Build-time only. Pass the path to the NVIDIA NVRTC DLL.
import ctypes as c, os, pathlib, sys
root=pathlib.Path(__file__).resolve().parent
stem=sys.argv[2] if len(sys.argv)>2 else "network"
if stem=='awake': root=root.parent/'training'
if stem not in ('network','evolution','fast','development','pulse','awake'): raise ValueError('Expected network, evolution, fast, development or pulse')
unit='evolution' if stem in ('fast','development','pulse') else stem
source=(root/(unit+'.cu')).read_bytes()
if stem=='development':
    source+=b'\n'+(root/'development.cu').read_bytes()
if stem=='pulse':
    from pulse_source import pulse_source
    source=pulse_source(source)+b'\n'+(root/'pulse.cu').read_bytes()
dll=pathlib.Path(sys.argv[1]).resolve()
os.environ["PATH"]=str(dll.parent)+os.pathsep+os.environ.get("PATH","")
with os.add_dll_directory(str(dll.parent)):
    lib=c.WinDLL(str(dll))
    p=c.c_void_p()
    def check(code):
        if code: raise RuntimeError(f'NVRTC status {code}')
    check(lib.nvrtcCreateProgram(c.byref(p),source,(stem+'.cu').encode(),0,None,None))
    flags=[b'--gpu-architecture=compute_80',b'--fmad=false']
    if stem in ('fast','development','pulse'): flags.append(b'-DACTIVE_EDGES')
    opts=(c.c_char_p*len(flags))(*flags)
    code=lib.nvrtcCompileProgram(p,len(opts),opts)
    n=c.c_size_t()
    check(lib.nvrtcGetProgramLogSize(p,c.byref(n)))
    buf=c.create_string_buffer(n.value)
    check(lib.nvrtcGetProgramLog(p,buf))
    print(buf.value.decode())
    check(code)
    check(lib.nvrtcGetPTXSize(p,c.byref(n)))
    buf=c.create_string_buffer(n.value)
    check(lib.nvrtcGetPTX(p,buf))
    (root/(stem+'.ptx')).write_bytes(buf.value)
    check(lib.nvrtcDestroyProgram(c.byref(p)))
