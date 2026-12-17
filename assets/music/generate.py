"""Night Shift • Original music for SPY.C9N

Run python generate.py to rebuild night-shift.mp3 with NumPy, SciPy and
FFmpeg (libmp3lame). All voices, drums and room reflections are synthesized
here. No sample libraries. The score runs 16 bars in 4/4 at 100 BPM.
"""
from pathlib import Path
import subprocess
import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt


RATE = 48000
BEAT = 60 / 100
FRAMES = round(64 * BEAT * RATE)
rng = np.random.default_rng(911)
mix = np.zeros((FRAMES, 2))
send = np.zeros_like(mix)
tau = 2 * np.pi


def seconds(length):
    return np.arange(round(length * RATE)) / RATE


def pitch(note):
    return 440 * 2 ** ((note - 69) / 12)


def noise(t, lo, hi):
    band = butter(2, (lo, hi), btype='bandpass', fs=RATE, output='sos')
    wave = sosfilt(band, rng.standard_normal(len(t)))
    return wave / wave.std()


def envelope(t, rise, sustain, tail):
    return (1 - np.exp(-t/rise)) * np.exp(-np.maximum(0, t-sustain)/tail)


def add(track, pos, samples):
    # Carry the end of a note, room tail or early pickup across the loop boundary.
    pos %= len(track)
    n = min(len(track) - pos, len(samples))
    track[pos:pos+n] += samples[:n]
    track[:len(samples)-n] += samples[n:]


def play(bar, step, voice, vol, pan=0, room=.1, late=0):
    # Steps are written in eighths, played with 59% swing.
    beat = 4*bar + step//2 + .59*(step % 2)
    pos = round(RATE*(beat*BEAT + late + rng.normal(0, .0024)))
    y = voice * vol * rng.uniform(.95, 1.05)
    y[-144:] *= np.linspace(1, 0, 144)
    stereo = y[:, None] * np.sqrt([.5-.5*pan, .5+.5*pan])
    add(mix, pos, stereo)
    add(send, pos, room*stereo)


def upright(key, length):
    t = seconds(length+.29)
    # Finger attack pulls the low strings slightly sharp.
    phase = tau*pitch(key)*(t + .0009*(1-np.exp(-t/.022)))
    note = np.zeros_like(t)
    for i, amount in enumerate([1, .71, .43, .24, .18, .11, .063, .032], 1):
        note += amount*np.sin(i*phase*(1+.000043*i*i))*np.exp(-t*(1.9+i**1.18))
    woody = np.sin(tau*126*t)*np.exp(-38*t) + .3*noise(t, 530, 2300)*np.exp(-81*t)
    return (note+.19*woody)*envelope(t, .0023, length, .031)


def marimba(key, length):
    t = seconds(length+.48)
    phase = tau*pitch(key)*t
    note = np.sin(phase)*np.exp(-3.9*t) + .37*np.sin(4.01*phase)*np.exp(-14*t)
    note += .123*np.sin(9.69*phase)*np.exp(-39*t)
    note += .21*noise(t, 650, 4000)*np.exp(-130*t)
    return note*envelope(t, .0014, length, .068)


def reed(key, length):
    # Lower-register response to the wooden keys, with a tiny scooped attack.
    t = seconds(length+.26)
    phase = tau*pitch(key)*(t+.0012*np.exp(-t/.027)) + .105*np.sin(32*t)
    voice = sum(v*np.sin((2*i+1)*phase) for i, v in enumerate([1,.42,.16,.072,.025]))
    voice += .038*noise(t, 1200, 2700)
    return voice*envelope(t, .018, length, .033)*np.exp(-.94*t)


def keys(chord, length):
    t = seconds(length+.7)
    sound = np.zeros_like(t)
    for key in chord:
        a = tau*pitch(key)*t + rng.uniform(0, tau)
        cold = .68*np.sin(2*a)*np.exp(-12*t)
        sound += np.sin(a+cold) + .33*np.sin(a*1.003) + .09*np.sin(4*a)*np.exp(-15*t)
    return sound*envelope(t, .006, length, .11)*np.exp(-2.1*t)


def kick():
    t = seconds(.32)
    phase = tau*(51*t + 1.4*(1-np.exp(-t/.019)))
    return (np.sin(phase)+.18*np.sin(2*phase))*np.exp(-16*t)*envelope(t,.0009,.23,.013)


def brush():
    t = seconds(.30)
    wire = .74*noise(t, 1300, 7800)*np.exp(-15*t)
    head = np.sin(tau*184*t)*np.exp(-26*t)
    return (wire+head)*envelope(t, .003, .21, .025)


def shaker(opened):
    t = seconds(.35)
    return noise(t, 5500, 13300)*envelope(t, .002, .003, .074 if opened else .019)


def block(key):
    t = seconds(.13)
    return (np.sin(tau*key*t)+.42*np.sin(tau*1.64*key*t))*envelope(t,.001,.003,.018)


# Harmony, upright pitches (MIDI) and short articulated pickups.
bars = [
    ([53,57,59,64], [38,45,50,49]),    # Dm6/9
    ([53,57,59,64], [38,41,45,46]),
    ([53,58,62,69], [43,50,53,44]),    # Gm9
    ([55,58,61,64], [45,40,43,37]),    # A7b9
    ([53,57,60,64], [38,45,50,47]),    # Dm9
    ([56,60,62,65], [46,41,44,39]),    # Bb9
    ([55,58,62,65], [40,46,50,44]),    # Em7b5
    ([55,58,61,65], [45,40,43,37]),
    ([53,58,62,69], [43,46,50,49]),
    ([52,55,58,62], [36,43,46,40]),    # C9
    ([52,57,60,67], [41,48,45,44]),    # Fmaj9
    ([55,58,61,64], [45,40,43,37]),
    ([53,57,59,64], [38,45,50,48]),
    ([54,57,60,63], [47,42,45,39]),    # B7b9
    ([55,58,62,65], [40,46,50,44]),
    ([55,58,61,64], [45,40,43,37]),
]

# (swung eighth, MIDI key, held seconds) • two short calls, a reed break and a tag
calls = [
    [(1,74,.18),(2,77,.16),(3,80,.14),(4,81,.39),(7,84,.17)],
    [(0,81,.24),(3,77,.16),(4,76,.25)],
    [(1,74,.17),(2,77,.15),(3,81,.16),(4,82,.41),(7,86,.17)],
    [(0,85,.43),(4,76,.14),(5,73,.19)],
    [(1,74,.19),(2,77,.17),(3,80,.14),(4,81,.35),(7,84,.17)],
    [(0,86,.39),(3,84,.18),(4,80,.46),(7,77,.12)],
    [(0,79,.27),(3,77,.11),(4,76,.22),(6,74,.14)],
    [(0,73,.35),(3,76,.21)],
    [(5,82,.16),(6,81,.22)],
    [(5,79,.18),(6,76,.22)],
    [(5,77,.18),(6,81,.22),(7,84,.12)],
    [(4,82,.28),(6,81,.21),(7,80,.14)],
    [(0,81,.28),(3,74,.15),(4,77,.19),(5,80,.14),(6,81,.31)],
    [(1,83,.18),(2,84,.25),(4,81,.24),(7,78,.16)],
    [(0,79,.26),(3,77,.15),(4,76,.36),(7,74,.14)],
    [(0,73,.36),(2,76,.14),(3,79,.16),(4,81,.34)],
]
answers = {
    1:[(5,64,.14),(6,65,.25),(7,64,.12)],
    3:[(6,57,.20),(7,61,.15)],
    7:[(5,61,.13),(6,64,.22),(7,65,.12)],
    8:[(0,67,.45),(2,70,.15),(3,69,.15),(4,67,.2)],
    9:[(0,64,.36),(2,67,.22),(3,66,.14),(4,64,.2)],
    10:[(0,65,.38),(2,69,.22),(3,72,.15),(4,76,.22)],
    11:[(0,73,.41),(2,70,.28)],
    15:[(6,57,.17),(7,61,.15)],
}

for bar,(chord,bass) in enumerate(bars):
    quiet = 8 <= bar < 11
    fill = bar % 4 == 3
    line = [(0,.43,1),(3,.15,.74),(4,.27,.86),(7,.14,.62)]
    if quiet or bar in [6,14]:
        line = [(0,.44,1),(2,.33,.76),(4,.35,.88),(6,.23,.67)]
    if bar == 15:
        line = line[:3]
    for (step, length, vel),note in zip(line,bass):
        play(bar,step,upright(note,length),.29*vel,room=.05)
    comps = [(1,.15),(4,.2)] if bar % 2 else [(3,.15),(6,.23)]
    if quiet:
        comps = [(0,.58),(5,.2)]
    if fill:
        comps = [(0,.31),(4,.23)]
    for step, length in comps:
        play(bar,step,keys(chord,length),.044,-.26,.23,.011)
    for step,key,length in calls[bar]:
        play(bar,step,marimba(key,length),.29 if step%2==0 else .23,.12,.33)
    for step,key,length in answers.get(bar,[]):
        play(bar,step,reed(key,length),.122,-.13,.27,.009)
    for step in [0,4]:
        play(bar,step,kick(),.23 if step==0 else .17,room=.024)
    for step in [2,6]:
        if bar!=15 or step==2:
            play(bar,step,brush(),.059 if quiet else .083,.085,.21,.013)
    for step in range(6 if fill else 8):
        if not (quiet and step % 2):
            play(bar,step,shaker(step==5),.026 if step%2==0 else .016,.36,.085)
    if fill:
        for step, hz in [(5,785),(6,634),(7,481)]:
            play(bar,step,block(hz),.11 if step>5 else .079,-.39,.33)
    elif bar%2:
        play(bar,5,brush(),.026,-.14,.09)
    if bar in (0,4,8,12):
        play(bar,0,shaker(True),.045,-.34,.35)

# Short reflective room. Modulo delays give a continuous reverb bed at bar 1.
for i,ms in enumerate([29,44,58,81,109,142,186,233,304,391,510,643]):
    reflection = send[:,::-1] if i%2==0 else send
    gains = (1.4,.45) if i%2==0 else (.45,1.4)
    mix += np.roll(reflection,round(ms*RATE/1000),axis=0)*(.37*np.exp(-ms/220))*gains

# Filter with periodic padding, then limit gently with headroom for MP3 overshoot.
mix = sosfiltfilt(butter(2,33,btype='highpass',fs=RATE,output='sos'),
                  np.pad(mix,((RATE,RATE),(0,0)),mode='wrap'),axis=0)[RATE:-RATE]
# Quiet down for the reed interlude and swell back into the final phrase.
bars = np.arange(FRAMES)/(RATE*BEAT*4)
mix *= np.interp(bars,[0,7.5,8,10.5,12,16],[1,1,.80,.80,1.04,1])[:,None]
mix = np.tanh(mix*1.38)
mix *= .805 / np.max(abs(mix))
# Place the cut in the breath before the downbeat. Taper the last few
# milliseconds of the reverb so independent MP3 end frames meet at zero.
mix = np.roll(mix,round(.035*RATE),axis=0)
fade = np.sin(np.linspace(0,np.pi/2,432))[:,None]**2
mix[:len(fade)] *= fade
mix[-len(fade):] *= fade[::-1]
subprocess.run([
    'ffmpeg','-hide_banner','-loglevel','error','-y','-f','f32le','-ar',str(RATE),
    '-ac','2','-i','pipe:0','-c:a','libmp3lame','-b:a','128k','-write_xing','1',
    '-metadata','title=Night Shift','-metadata','album=SPY.C9N',
    str(Path(__file__).with_name('night-shift.mp3'))
],input=mix.astype('<f4').tobytes(),check=True)
