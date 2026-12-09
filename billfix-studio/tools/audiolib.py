# Billfix Studio – Klangbibliothek (Instrumente, Effekte, Hall). init(dur) vor Gebrauch aufrufen.
import numpy as np, wave, os
from scipy.signal import butter, sosfilt, fftconvolve
SR=48000; DUR=50.0; N=int(SR*DUR)
def init(dur,seed=23):
    global DUR,N,rng
    DUR=dur; N=int(SR*dur); rng=np.random.default_rng(seed)
rng=np.random.default_rng(23)
def lp(x,f,o=2): return sosfilt(butter(o,min(f,SR/2.1),'low',fs=SR,output='sos'),x,axis=0)
def hp(x,f,o=2): return sosfilt(butter(o,f,'high',fs=SR,output='sos'),x,axis=0)
def bp(x,a,b,o=2): return sosfilt(butter(o,[a,min(b,SR/2.1)],'band',fs=SR,output='sos'),x,axis=0)
def Z(): return np.zeros((N,2))
def st(x,pan=0.0,w=0.0):
    if x.ndim==2: return x
    l=x*np.sqrt(.5*(1-pan)); r=x*np.sqrt(.5*(1+pan))
    if w: d=int(w*SR); r=np.concatenate([np.zeros(d),r[:-d]]) if d else r
    return np.stack([l,r],1)
def T(t): return t
def add(B,t,x,g=1.0,pan=0.0,w=0.0):
    i=int(round(T(t)*SR))
    if i>=N: return
    s=st(np.asarray(x,float),pan,w); a=max(0,i); s=s[a-i:]; j=min(N,a+len(s)); B[a:j]+=s[:j-a]*g
def ar(n,a,r): t=np.arange(n)/SR; return np.minimum(1,t/max(a,1e-4))*np.exp(-t/r)
def mtof(m): return 440*2**((m-69)/12)
def saw(f,n,det=0.0,ph=0.0):
    t=np.arange(n)/SR; o=np.zeros(n); ff=f*(1+det)
    for k in range(1,40):
        if ff*k>SR/2.3: break
        o+=np.sin(2*np.pi*ff*k*t+ph*k)/k
    return o*.55
def tanh(x,d=1.5): return np.tanh(x*d)/np.tanh(d)
# Hall-Impulsantworten
def ir(dec=2.2,pre=.02,bright=6000):
    n=int(dec*1.4*SR); t=np.arange(n)/SR; e=np.exp(-t*6.9/dec)
    L=lp(rng.standard_normal(n),bright)*e; R=lp(rng.standard_normal(n),bright)*e; p=int(pre*SR)
    L=np.concatenate([np.zeros(p),L]); R=np.concatenate([np.zeros(p),R]); return np.stack([L,R],1)/np.sqrt(n)*6
IR_L=ir(2.8,.03,5000); IR_S=ir(1.1,.015,7000)
def verb(B,irx): return np.stack([fftconvolve(B[:,0],irx[:,0])[:N],fftconvolve(B[:,1],irx[:,1])[:N]],1)
# ---------------- Instrumente
def kick(big=False):
    n=int((.7 if big else .45)*SR); t=np.arange(n)/SR; f=46+ (140 if big else 110)*np.exp(-t*(22 if big else 30))
    b=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*(4.5 if big else 7)); c=hp(rng.standard_normal(n),3000)*np.exp(-t*400)*.25
    return tanh(b*1.2+c,1.8)*.95
def clap():
    n=int(.35*SR); x=rng.standard_normal(n); e=np.zeros(n)
    for o in (0,.009,.018,.027): i=int(o*SR); e[i:]+=np.exp(-np.arange(n-i)/SR*(90 if o<.027 else 16))
    return bp(x*e,1100,6000)*.5
def snare():
    n=int(.25*SR); t=np.arange(n)/SR; return (bp(rng.standard_normal(n),1500,8000)*np.exp(-t*22)*.5+np.sin(2*np.pi*190*t)*np.exp(-t*30)*.4)
def hat(op=False):
    n=int((.22 if op else .06)*SR); return hp(rng.standard_normal(n),8000,3)*np.exp(-np.arange(n)/SR*(14 if op else 70))*.22
def shaker():
    n=int(.09*SR); t=np.arange(n)/SR; return bp(rng.standard_normal(n),5000,12000)*np.sin(np.pi*t/t[-1])**2*.12
def tom(f0=90):
    n=int(.9*SR); t=np.arange(n)/SR; f=f0*(1+.6*np.exp(-t*12)); return tanh(np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*5)+bp(rng.standard_normal(n),200,2000)*np.exp(-t*25)*.3,1.4)*.8
def piano(m,dur=1.2,vel=1.0):
    n=int(dur*SR); t=np.arange(n)/SR; f=mtof(m); o=np.zeros(n)
    for k,a in zip(range(1,9),(1,.55,.35,.22,.14,.09,.06,.04)):
        fk=f*k*np.sqrt(1+.0004*k*k); o+=a*np.sin(2*np.pi*fk*t)*np.exp(-t*(1.6+k*.9))
    o+=.15*bp(rng.standard_normal(n),1000,5000)*np.exp(-t*80)
    return o*np.minimum(1,t/.003)*.22*vel
def pad(ms,dur,cut=1800,att=.6):
    n=int(dur*SR); t=np.arange(n)/SR; o=np.zeros(n)
    for m in ms:
        for d in (-.007,-.002,.003,.008): o+=saw(mtof(m),n,d,rng.random()*6)
    vib=1+.0*t; o=lp(o,cut,2)
    e=np.minimum(1,t/att)*np.minimum(1,(dur-t)/.5); return o*e*.03
def strings(m,dur=.12):
    n=int(dur*SR); o=saw(mtof(m),n,.003)+saw(mtof(m),n,-.004)+.5*saw(mtof(m+12),n,.002)
    return lp(o,3500)*ar(n,.008,.07)*.16
def bass(m,dur):
    n=int(dur*SR); t=np.arange(n)/SR; f=mtof(m); o=np.sin(2*np.pi*f*t)*.8+lp(saw(f,n),600)*.5
    return tanh(o*np.minimum(1,t/.004)*np.exp(-t*2.5),1.3)*.55
def braam(root=45,dur=3.2):
    n=int(dur*SR); t=np.arange(n)/SR; o=np.zeros(n)
    for m,a in ((root-12,1),(root,1),(root+7,.6),(root+12,.5),(root+19,.25)):
        for d in (-.01,0,.01): o+=a*saw(mtof(m),n,d,rng.random()*6)
    cut=lambda: None
    seg=n//40; out=np.zeros(n)
    for i in range(40):
        a=i*seg; b=n if i==39 else (i+1)*seg; c=400+3200*np.exp(-i/40*4)*min(1,i/2+.2); out[a:b]=lp(o[a:b],c,2)
    sub=np.sin(2*np.pi*mtof(root-24)*t)*1.2
    return tanh((out*.5+sub)*np.minimum(1,t/.02)*np.exp(-t*1.1),2.2)*.75
def impact(dur=3.0,low=1.0):
    n=int(dur*SR); t=np.arange(n)/SR; f=32+70*np.exp(-t*8); sub=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*1.6)*1.3*low
    th=lp(rng.standard_normal(n),220)*np.exp(-t*9)*2.0
    seg=n//30; cr=np.zeros(n); x=rng.standard_normal(n)
    for i in range(30):
        a=i*seg; b=n if i==29 else (i+1)*seg; cr[a:b]=lp(x[a:b],9000*np.exp(-i/30*3)+300)
    cr*=np.exp(-t*2.6)*.5
    metal=sum(np.sin(2*np.pi*fq*t)*np.exp(-t*dk) for fq,dk in ((173,5),(431,7),(1129,9),(2271,12)))*.08
    return tanh(sub+th+cr+metal,1.6)
def riser(dur,top=8000):
    n=int(dur*SR); t=np.arange(n)/SR; k=t/dur; x=rng.standard_normal(n); seg=n//40; out=np.zeros(n)
    for i in range(40):
        a=i*seg; b=n if i==39 else (i+1)*seg; c=200+(i/39)**2.2*top; out[a:b]=bp(x[a:b],c*.6,c*1.4)
    tone=sum(np.sin(2*np.pi*np.cumsum(f0*(1+3*k**2))/SR) for f0 in (110,165,220))*.12
    return (out*.7+tone)*k**2.2
def revswell(dur=1.5):
    x=impact(dur,0)[:,] if False else None
    n=int(dur*SR); t=np.arange(n)/SR; o=lp(rng.standard_normal(n),3000)*np.exp(-t*3)+pad([57,64],dur,2000,.01)[:n]*4
    return o[::-1]*.5
def whoosh(dur=.7):
    n=int(dur*SR); t=np.arange(n)/SR; k=t/dur; e=np.sin(np.pi*k)**1.5; x=rng.standard_normal(n); seg=n//24; o=np.zeros(n)
    for i in range(24):
        a=i*seg;b=n if i==23 else (i+1)*seg; c=350+np.sin(np.pi*i/23)**1.5*4200; o[a:b]=bp(x[a:b],c*.55,c*1.6)
    o=o*e; L=o*np.cos(k*np.pi/2); R=o*np.sin(k*np.pi/2); low=np.sin(2*np.pi*np.cumsum(90+60*np.sin(np.pi*k))/SR)*e*.25
    return np.stack([L+low,R+low],1)*.6
def uiclick(): n=int(.035*SR); t=np.arange(n)/SR; return (bp(rng.standard_normal(n),2500,9000)*np.exp(-t*260)*.5+np.sin(2*np.pi*2400*t)*np.exp(-t*180)*.25)
def pop(f=740): n=int(.12*SR); t=np.arange(n)/SR; fr=f*(1+.6*np.exp(-t*60)); return np.sin(2*np.pi*np.cumsum(fr)/SR)*np.exp(-t*38)*.3
def key(): n=int(.03*SR); t=np.arange(n)/SR; return bp(rng.standard_normal(n),1800,6000)*np.exp(-t*300)*.22
def confirm(): n=int(.5*SR); t=np.arange(n)/SR; o=np.sin(2*np.pi*880*t)*np.exp(-t*12)+np.where(t>.08,np.sin(2*np.pi*1318.5*t)*np.exp(-np.maximum(0,t-.08)*9),0); return o*.12
def notif(): n=int(.7*SR); t=np.arange(n)/SR; o=sum(a*np.sin(2*np.pi*f*t) for f,a in ((1318.5,1),(1975.5,.4)))*np.exp(-t*8); o2=np.where(t>.11,np.sin(2*np.pi*1046.5*t)*np.exp(-np.maximum(0,t-.11)*8),0); return (o+o2)*.10
def bonk(): n=int(.35*SR); t=np.arange(n)/SR; return tanh(np.sin(2*np.pi*np.cumsum(120*(1-.3*t))/SR)*np.exp(-t*12)+np.sin(2*np.pi*127*t)*np.exp(-t*12)*.6,2)*.3
def rustle(dur=.4): n=int(dur*SR); t=np.arange(n)/SR; return bp(rng.standard_normal(n),1500,7000)*(.5+.5*np.sin(2*np.pi*23*t))*np.sin(np.pi*t/dur)*.15
def shimmer(dur=2.5):
    n=int(dur*SR); t=np.arange(n)/SR; return sum(np.sin(2*np.pi*mtof(m)*t+rng.random()*6)*np.exp(-t*1.8)*a for m,a in ((84,.5),(88,.35),(91,.3),(96,.25)))*np.minimum(1,t/.01)*.12


def vib(dur=.38):
    n=int(dur*SR); t=np.arange(n)/SR; e=np.minimum(1,t/.01)*np.minimum(1,(dur-t)/.03)
    m=np.sign(np.sin(2*np.pi*165*t))*.5+np.sin(2*np.pi*165*t)*.5
    rat=bp(rng.standard_normal(n),180,2600)*(0.55+0.45*np.sin(2*np.pi*165*t))
    return lp(m*.5+rat*.9,3000)*e*.5
def softding(): n=int(1.0*SR); t=np.arange(n)/SR; return (np.sin(2*np.pi*1567.98*t)*np.exp(-t*6)+.5*np.sin(2*np.pi*2349.3*t)*np.exp(-t*9))*.06
def tick(): n=int(.012*SR); t=np.arange(n)/SR; return bp(rng.standard_normal(n),3000,9000)*np.exp(-t*600)*.18
def poweroff():
    n=int(1.2*SR); t=np.arange(n)/SR; c=bp(rng.standard_normal(n),800,5000)*np.exp(-t*250)*.6
    hum=np.sin(2*np.pi*np.cumsum(120*np.exp(-t*2.2)+30)/SR)*np.exp(-t*3)*.35
    thump=np.sin(2*np.pi*np.cumsum(70*np.exp(-t*6)+25)/SR)*np.exp(-t*9)*.9
    return tanh(c+hum+thump,1.4)
def chime(): # Billfix-Start-Sound
    o=np.zeros(int(1.6*SR))
    for i,m in enumerate((74,81,86)):
        x=piano(m,1.4,1.0); j=int(i*.09*SR); o[j:j+len(x)]+=x[:len(o)-j]
    return o*1.2
def room(night=True,dur=10.0):
    n=int(dur*SR); t=np.arange(n)/SR; x=lp(rng.standard_normal(n),260 if night else 900)*.05
    sw=lp(rng.standard_normal(n),120)*(0.5+0.5*np.sin(2*np.pi*t/7.0))*.04
    if not night:
        for k in range(int(dur*1.2)):
            t0=rng.uniform(0,dur-.3); j=int(t0*SR); m=int(.08*SR); tt=np.arange(m)/SR; f=rng.uniform(3200,4800)
            x[j:j+m]+=np.sin(2*np.pi*np.cumsum(f*(1+.25*np.sin(2*np.pi*28*tt)))/SR)*np.sin(np.pi*tt/tt[-1])*.012
    e=np.minimum(1,t/.6)*np.minimum(1,(dur-t)/.6); return (x+sw)*e
def printer(dur,lvl=1.0):
    n=int(dur*SR); t=np.arange(n)/SR
    step=np.sign(np.sin(2*np.pi*560*t))*.25+np.sin(2*np.pi*1120*t)*.2+np.sin(2*np.pi*1680*t)*.08
    am=0.6+0.4*np.sin(2*np.pi*8.5*t)*np.sin(2*np.pi*.7*t+1)
    mot=bp(step*am,300,5000)*.35
    hiss=bp(rng.standard_normal(n),2500,9000)*.06*(0.7+0.3*np.sin(2*np.pi*13*t))
    clk=np.zeros(n)
    for k in range(int(dur*18)):
        j=int((k/18+rng.uniform(0,.01))*SR)
        if j<n-200: clk[j:j+200]+=bp(rng.standard_normal(200),1500,7000)*np.exp(-np.arange(200)/SR*900)*.25
    e=np.minimum(1,t/.03)*np.minimum(1,(dur-t)/.03)
    return (mot+hiss+clk)*e*lvl
def stopclick():
    n=int(.5*SR); t=np.arange(n)/SR
    c=bp(rng.standard_normal(n),900,6000)*np.exp(-t*300)*.9
    th=np.sin(2*np.pi*np.cumsum(90*np.exp(-t*8)+30)/SR)*np.exp(-t*10)*.8
    return tanh(c+th,1.3)
def clock(): n=int(.06*SR); t=np.arange(n)/SR; return (bp(rng.standard_normal(n),2000,8000)*np.exp(-t*220)*.35+np.sin(2*np.pi*3100*t)*np.exp(-t*160)*.15)
