"""Run in the game root after record.mjs. Times are picture frames unless explicitly seconds."""
import numpy as np
from scipy import signal as sp, ndimage as ndi
import soundfile as sf
import pyloudnorm as pyln
from pathlib import Path

SR=48000
F=800
tmp=Path('.checks/film')
out=Path('trailer/public/audio')
out.mkdir(exist_ok=True,parents=True)
rng=np.random.default_rng(1402)
pi=np.pi
def db(x): return 10**(x/20)
def frames(s): return round(SR*s)
def tvec(s): return np.arange(frames(s))/SR
def filt(x,hz,k='lowpass',order=2): return sp.sosfilt(sp.butter(order,hz,btype=k,fs=SR,output='sos'),x,axis=0)
def peak(x,h=1): return x/max(1e-8,np.max(abs(x)))*h
def pan(x,p):
    if x.ndim==2: return x
    return np.stack([x*np.sqrt(1-p),x*np.sqrt(1+p)],axis=1)
def clip(bus,source,f,vol=0,p=0,attack=.003,release=.02):
    off=round(f*F)
    if off>=len(bus):return
    a=max(0,-off); b=min(len(source),len(bus)-off)
    if a>=b:return
    y=pan(source[a:b],p)*db(vol)
    for d,buf in [(attack,y),(release,y[::-1])]:
        n=min(len(y),frames(d))
        if n>0:buf[:n]*=np.sin(np.linspace(0,pi*.5,n))[:,None]**2
    bus[max(0,off):off+b]+=y
def gain(bus,points):
    bus*=np.interp(np.arange(len(bus)),[at*F for at,_ in points],[db(g) for _,g in points])[:,None]
def air(t,lo,hi):
    return peak(filt(rng.standard_normal(len(t)),[lo,hi],'bandpass',2))
def tone(t,base,attack=0,decay=20):
    return np.sin(2*pi*(base*t+attack*(1-np.exp(-decay*t))/decay))
def strike(f,g=-9,base=46,width=1):
    # A layered bass drum and brief stone slap. Equal low frequencies in both channels.
    t=tvec(2.9)
    k=(tone(t,base,129,36)+.26*tone(t,1.5*base,109,29))*np.exp(-6.5*t)
    sub=tone(t,base*.717,17,5)*np.exp(-2.05*t)
    slap=(air(t,95,720)*.97+air(t,1100,7200)*.27)*np.exp(-21*t)
    body=np.tanh(k*1.42+sub*.77+slap)
    s=pan(body,0)
    for c in range(2):s[:,c]+=air(t,72,250)*np.exp(-2.3*t)*width*.58
    clip(design,peak(s),f,g,attack=.0015,release=.4)
def swish(f,g=-13,d=.68,end=.44,p=.42,ice=False):
    # Pass across the stereo field at impact.
    t=tvec(d+end); k=t-d
    e=np.exp(np.minimum(k,0)*4.74/d-np.maximum(k,0)*6.3/end)
    h=(air(t,180,1900)*.53+air(t,2000,11000)*(.59 if ice else .28))*e**1.22
    low=air(t,48,310)*e
    wh=np.sin(2*pi*(348 if ice else 159)*(k-.34*k*k))*.085*e**2
    y=pan(h+low*.79+wh,p*np.tanh(k*12))
    clip(design,peak(y),f-d*60,g)
def chime(f,g=-15,root=440,dur=2.78,p=.11):
    t=tvec(dur)
    y=np.zeros((len(t),2))
    for m,v,d in [(1,.93,1.65),(1.006,.22,1.7),(1.493,.44,1.82),(2.004,.24,2.04),(2.979,.2,2.6),(4.23,.18,4.4),(6.11,.08,7.8),(9.02,.08,9.4)]:
        y+=pan(v*tone(t,root*m)*np.exp(-d*t),np.clip(p+rng.uniform(-.28,.28),-.7,.7))
    y+=pan(air(t,1700,7700)*.48*np.exp(-42*t),0)
    clip(design,peak(y),f,g,attack=.002,release=.3)
def swell(f,seconds,g=-13,lo=58):
    t=tvec(seconds+.33)
    rise=np.clip(t/seconds,0,1)
    e=rise**2*np.exp(-np.maximum(0,t-seconds)*19)
    a=air(t,60,380)+.28*air(t,500,8400)*rise**3
    x=pan(a*e,0)
    for i in range(2):
        x[:,i]+=(.55*tone(t,lo+i*.5,23,2)+.12*np.sin(2*pi*lo*(t*2+t**2/seconds)))*e
        x[:,i]+=air(t,155,680)*.68*e
    clip(design,peak(x),f-seconds*60,g)
def spark(f,g=-20,count=16):
    for _ in range(count):
        d=rng.exponential(.19);hz=rng.uniform(1730,7300);t=tvec(.17)
        a=(np.sin(2*pi*hz*t)+air(t,5000,14500))*np.exp(-t*rng.uniform(42,114))
        clip(design,peak(a),f+d*60,g-rng.uniform(0,9)-d*10,p=rng.uniform(-.89,.89),attack=.0005)
def room(x):
    t=tvec(2.91)
    ir=np.column_stack([air(t,160,5200),air(t,160,5200)])*np.exp(-t[:,None]*2.6)*(1-np.exp(-t[:,None]*27))
    ir[:1500]=0
    ir/=np.sqrt(np.sum(ir**2,axis=0))
    return sp.oaconvolve(x,ir,axes=0)[:len(x)]
def load_music(track):
    a,r=sf.read('art/music/'+track+'.mp3')
    return sp.resample_poly(a,160,147,axis=0) if r==44100 else a
record=np.fromfile(tmp/'campaign.raw',dtype='<i2').reshape(-1,2)/32768
def game(f,origin,duration,g=-2,att=.016,tail=.046):
    clip(fx,record[origin*F:(origin+duration)*F],f,g,attack=att,release=tail)
def cue(f,track,start,seconds,g,attack=.01,release=.16):
    a=load_music(track)
    clip(music,a[frames(start):frames(start+seconds)],f,g,attack=attack,release=release)
def score(short):
    if short:
        # 93.49: final orchestral stab. Leave the original concert-hall tail.
        cue(0,'eclipse',81.76,15,-9.5,.028,.65)
        game(61,392,126,-1)
        game(187,940,156,-2)
        game(343,1503,88,-1)
        game(431,1762,153,-1.4)
        game(584,3802,114,-1)
        for f in [0,61,101,245,343,431,516,657,704]:strike(f,-10 if f in [0,343,704] else -14)
        for f in [59,102,185,245,342,425,512,583,650,701]:swish(f,-14,.39,.26)
        chime(3,-18,659);chime(344,-17,147);swell(704,1.2,-14);chime(706,-16,294);spark(704,-25,30)
        gain(music,[(0,1),(318,0),(353,-4),(418,-2),(440,0),(651,0),(680,-4),(704,2),(820,0),(900,-9)])
        return
    cue(0,'vigil',0,7.23,6,.003,.37)
    cue(402,'procession',15.01,12.43,-5,.38,.65)
    cue(1131,'vigil',6.88,4.82,6,.25,1.3)
    cue(1321,'eclipse',0,3.03,-6.7,.06,.52)
    cue(1440,'cinders',97.85-(2693-1440)/60,26,-7.1,.67,.4)
    gain(music,[(0,0),(198,.2),(410,-.6),(442,1),(536,0),(566,-1.35),(835,0),(1120,1.5),
                (1159,0),(1324,0),(1466,-1),(1500,1),(1752,1),(1806,0),(2200,-.5),(2360,-1.15),
                (2505,-.35),(2600,0),(2634,-2.9),(2666,-6),(2688,-1),(2694,2),(2780,1),(3000,-1)])
    game(267,45,159,4)
    game(504,394,124,-1)
    game(660,532,46,-.4)
    game(698,493,192,-1.6)
    game(890,842,268,-1.6)
    game(1492,1346,128,1.5)
    game(1620,1489,186,.8)
    game(1806,1760,198,-1.9)
    game(2004,3059,168,-1.6)
    game(2172,3296,170,-2.2)
    game(2342,3626,290,-1.4)
    # Atmosphere, metal, cut accents, particles and a final reverse intake.
    t=tvec(50)
    wind=np.column_stack([air(t,36,218),air(t,37,229)])+.18*pan(air(t,700,2470),0)
    gain(wind,[(0,-22),(123,-25),(205,-19),(247,-23),(389,-25),(426,-45),(1090,-43),(1160,-20),
               (1310,-21),(1480,-25),(1700,-34),(2550,-44),(2650,-19),(2693,-32),(2840,-24),(3000,-60)])
    clip(design,wind,0,attack=.08,release=.85)
    for f,g,r in [(3,-12,43),(126,-12,45),(214,-9,45),(426,-10,49),(542,-13,50),(701,-14,48),
                  (850,-10,49),(958,-15,44),(1118,-9,45),(1324,-9,41),(1492,-11,45),(1627,-9,40),
                  (1806,-11,45),(1893,-11,49),(2097,-12,42),(2172,-11,44),(2290,-9,42),(2342,-13,41),
                  (2534,-10,49),(2591,-12,44),(2632,-13,45),(2693,-7,43)]:strike(f,g,r)
    for i,f in enumerate([7,123,210,265,420,502,627,687,848,887,1105,1151,1320,1487,1619,1798,2001,2168,
                          2264,2338,2515,2590,2631,2691,2748]):
        swish(f,-12 if f in [123,210,1320,2691] else -16,.39 if f in [627,687,887,1105,2264,2590] else .79,.48,(-1)**i*.62,f in [123,687,1105,1320,1487,2264,2338])
    for f,s in [(126,1.6),(426,1.9),(850,.75),(1118,1.41),(1324,1.02),(1492,1.3),(1806,1.62),
                (2290,1.32),(2534,1.2),(2693,1.04)]:swell(f,s,-13.4)
    for f,r,g in [(10,659,-22),(127,185,-20),(287,587,-25),(429,220,-21),(1118,880,-21),(1323,147,-18),
                  (1625,123,-22),(1893,660,-24),(2535,587,-21),(2694,294,-15),(2765,880,-23)]:chime(f,g,r)
    for f in [5,129,216,419,543,692,851,1119,1496,1798,1892,2291,2535,2595,2695,2751]:spark(f,-27,19 if f!=2695 else 56)

for short in (False,True):
    name='short' if short else 'main'
    music,fx,design=[np.zeros(((900 if short else 3000)*F,2)) for _ in range(3)]
    score(short)
    design+=.22*room(design)
    music+=.044*room(music)
    meter=pyln.Meter(SR)
    # Shared lookahead gain preserves stem balance. Leave headroom for AAC intersample peaks.
    stems=[filt(x,26,'highpass') for x in (music,fx,design)]
    for x in stems:
        n=frames(.52)
        x[-n:]*=np.sin(np.linspace(pi/2,0,n))[:,None]**2
    mix=sum(stems)
    loud=meter.integrated_loudness(mix)
    boost=db(-14.0-loud)
    for _ in range(3):
        env=ndi.maximum_filter1d(np.max(np.abs(mix),axis=1),size=960)
        target=np.minimum(1,db(-1.95)/np.maximum(1e-7,env*boost))
        limited=ndi.minimum_filter1d(target,1440,origin=480)
        adjust=ndi.uniform_filter1d(limited,720)[:,None]*boost
        loud=meter.integrated_loudness(mix*adjust)
        if abs(loud+14)<.04:break
        boost*=db(-14-loud)
    for layer,x in zip(('music','game','design'),stems):
        sf.write(out/(name+'-'+layer+'.wav'),x*adjust,SR,subtype='PCM_24')
    sf.write(tmp/(name+'-master.wav'),mix*adjust,SR,subtype='PCM_24')
    print(name, 'LUFS, peak, max cut dB',round(loud,2),round(20*np.log10(np.max(abs(mix*adjust))),2),round(20*np.log10(limited.min()),2))
