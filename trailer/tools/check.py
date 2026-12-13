"""Check master timing, PCM alignment and intact gameplay samples. Run at the game root."""
import json, os, subprocess, sys
from pathlib import Path

import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from scipy import signal

ffmpeg = os.getenv('FFMPEG', 'ffmpeg')
probe = os.getenv('FFPROBE', 'ffprobe')
def decode(src,*opts):
    return subprocess.check_output([ffmpeg,'-hide_banner','-loglevel','error','-xerror','-threads','4','-i',str(src),*opts,'-'])
def video(src,portrait):
    shape = (144,81) if portrait else (81,144)
    frames = decode(src,'-an','-vf',f'scale={shape[1]}:{shape[0]}:flags=area','-pix_fmt','gray','-f','rawvideo')
    return np.frombuffer(frames, np.uint8).reshape((-1,*shape)).astype(np.float32)
def longest(indices):
    return max((len(group) for group in np.split(indices,np.where(np.diff(indices)!=1)[0]+1)),default=0)
def verify(short):
    name='short' if short else 'main'
    expected=900 if short else 3000
    file=Path('preview')/('Sun-Knight-Short.mp4' if short else 'Sun-Knight-Trailer.mp4')
    meta = json.loads(subprocess.check_output([probe,'-v','error','-of','json','-show_streams',str(file)]))
    vid=next(s for s in meta['streams'] if s['codec_type']=='video')
    aud=next(s for s in meta['streams'] if s['codec_type']=='audio')
    print(file, vid['width'],vid['height'],vid['avg_frame_rate'],vid.get('color_space'),vid['pix_fmt'],vid['duration'],aud['duration'], aud['sample_rate'],aud['channels'])
    assert [vid['width'],vid['height']]==([1080,1920] if short else [1920,1080])
    assert vid['avg_frame_rate']=='60/1' and vid['codec_name']=='h264' and vid['pix_fmt']=='yuv420p'
    assert aud['sample_rate']=='48000' and aud['channels']==2 and aud['codec_name']=='aac'
    assert abs(float(aud['duration'])-expected/60)<.04
    raw=video(file,short)
    assert len(raw)==expected
    delta=np.abs(np.diff(raw,axis=0)).mean((1,2))
    avg=raw.mean((1,2))
    dark=np.where(avg[:expected-40]<3)[0]
    still=np.where(delta[:expected-40]<.036)[0]
    print('  long freeze (frames)',longest(still),'dark frames outside end fade',dark[:15],'min luma',round(float(avg[:-40].min()),2))
    print('  low motion ranges',[(int(x[0]),int(x[-1])) for x in np.split(still,np.where(np.diff(still)!=1)[0]+1) if len(x)>=3])
    print('  low light ranges',[(int(x[0]),int(x[-1])) for x in np.split(np.where(avg[:-34]<9)[0],np.where(np.diff(np.where(avg[:-34]<9)[0])!=1)[0]+1) if len(x)>0])
    valid = longest(still)<12 and longest(dark)<2
    samples=([('v-guard',187,57,156),('v-crescent',431,36,153)] if short else
             [('counter',698,27,152),('guard',890,12,216),('crescent',1806,48,198),('fissure',2004,27,168),('blackout',2172,22,96),('stars',2342,54,176)])
    for shot,on,trim,duration in samples:
        org=video('trailer/public/film/'+shot+'.mp4',short)
        # Exclude cut effects. In-game renders and the final master should remain correlated.
        in_master=raw[on+19:on+duration-19]
        corrs=[np.corrcoef(in_master.ravel(),org[trim+19+d:trim+duration-19+d].ravel())[0,1] for d in range(-3,4)]
        print(f'  {shot} best match {int(np.argmax(corrs))-3:+d} frames  r {max(corrs):.5f}')
        assert max(corrs)>.975 and abs(int(np.argmax(corrs))-3)<=1
    audio=np.frombuffer(decode(file,'-vn','-ac','2','-ar','48000','-f','f32le'),dtype='<f4').reshape(-1,2)
    stems=[sf.read(f'trailer/public/audio/{name}-{s}.wav',dtype='float32')[0] for s in ['game','music','design']]
    ref=sum(stems)
    assert len(ref)==800*expected and abs(len(audio)-len(ref))<2000
    score=signal.correlate(audio.mean(axis=1),ref.mean(axis=1),mode='full',method='fft')
    lag=int(np.argmax(score))-len(ref)+1
    dur=min(len(audio)-max(lag,0),len(ref)+min(0,lag))
    similarity=np.corrcoef(audio[max(lag,0):max(lag,0)+dur].ravel(),ref[max(-lag,0):max(-lag,0)+dur].ravel())[0,1]
    loudness=pyln.Meter(48000).integrated_loudness(audio)
    peak=20*np.log10(max(abs(signal.resample_poly(c,4,1,axis=0)).max() for c in np.array_split(audio,12)))
    print('  audio delay samples',lag,'r',round(float(similarity),5),'LUFS',round(loudness,2),'peak dBTP',round(float(peak),2))
    assert abs(lag)<800 and similarity>.975 and peak<-.55 and -16<loudness<-12.5
    assert valid, 'Review unexpected frame hold or dark gap'
    print('  PASS')
if __name__=='__main__':
    if '--short' not in sys.argv: verify(False)
    if '--main' not in sys.argv: verify(True)
