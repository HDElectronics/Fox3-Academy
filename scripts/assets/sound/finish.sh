#!/bin/bash
# finish.sh: raw/ and raw2/ -> app/*.mp3 (what the app plays), with sounds.json and voice.json
cd "$(dirname "$0")"; F="ffmpeg -v error -y"; W="-ar 48000 -ac 1"
ln_() { echo "loudnorm=I=$1:TP=-1.5:LRA=11"; }
loop() { d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"); a=$(python3 -c "print($d-0.8)"); $F -i "$1" -filter_complex "[0]atrim=0:$a,asetpts=PTS-STARTPTS[a];[0]atrim=$a:$d,asetpts=PTS-STARTPTS[b];[b][a]acrossfade=d=0.75:c1=tri:c2=tri,$(ln_ $3)${4:+,$4}" $W "fin/$2.wav"; }
one() { $F ${5:+-ss $5} -i "$1" -af "${4:+$4,}$(ln_ $3)" $W "fin/$2.wav"; }
loop raw/engine.wav engine -22; loop raw/roar.wav burner -18; loop raw2/s-engine-heavy.wav engine-heavy -20; loop raw2/s-engine-fan.wav engine-fan -21; loop raw2/s-engine-prop.wav engine-prop -21; loop raw2/s-engine-idle.wav engine-idle -23
loop raw2/s-wind.wav wind -24; loop raw2/s-fire.wav fire -22; loop raw2/s-deck.wav deck -24; loop raw2/s-buffet.wav buffet -22
one raw/burner.wav burner-on -17 "atrim=0:1.8,afade=t=out:st=1.1:d=0.7" 1.32; one raw/flyby.wav flyby -17; one raw/launch.wav launch -17; one raw/blast-near.wav blast-near -16; one raw/blast-far.wav blast-far -21 "lowpass=f=1400"; one raw/gun.wav gun -17; one raw/flare.wav flare -20 "highpass=f=60"; one raw/catapult.wav catapult -18
one raw/touchdown2.wav touchdown -18 "atrim=0:1.85,afade=t=out:st=1.4:d=0.45" 1.14
one raw2/s-gun-gau8.wav gun-gau8 -16; one raw2/s-rockets.wav rockets -17; one raw2/s-release.wav release -20; one raw2/s-hit-own.wav hit-own -16; one raw2/s-splash.wav splash -18; one raw2/s-gear.wav gear -22; one raw2/s-trap.wav trap -17; one raw2/s-probe.wav probe -23 "atrim=0:1.2,afade=t=out:st=0.8:d=0.4"
one raw2/s-gun-aaa.wav gun-aaa -20 "asetrate=48000*1.5,aresample=48000"
# single barrel cannon: one shot repeated 24 times a second, then its own tail
$F -t 0.16 -i raw2/s-gun-single.wav -af "afade=t=out:st=0.09:d=0.07" $W fin/shot.wav; python3 - <<'PY'
import subprocess, numpy as np
rd = lambda f: np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-f','f32le','-ar','48000','-ac','1','-'],capture_output=True).stdout,np.float32)
s, t = rd('fin/shot.wav'), rd('raw2/s-gun-single.wav')[int(1.02*48000):]; r = np.random.default_rng(3); n = 22; step = 48000/24; out = np.zeros(int(n*step)+len(t)+10, np.float32)
for i in range(n): a = int(i*step + r.integers(-90, 90)*(i > 0)); a = max(0, a); out[a:a+len(s)] += s*r.uniform(.8, 1)
a = int((n-1)*step); out[a:a+len(t)] += t; out /= np.abs(out).max(); subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar','48000','-ac','1','-i','-','-af','loudnorm=I=-17:TP=-1.5','-ar','48000','fin/gun-single.wav'],input=(out*.9).astype(np.float32).tobytes())
PY
$F -i raw2/s-release.wav -i raw/launch.wav -filter_complex "[0]atrim=0:0.6,volume=1.6[a];[1]adelay=420,volume=0.9[b];[a][b]amix=inputs=2:duration=longest:normalize=0,$(ln_ -17)" $W fin/eject.wav
$F -i raw2/s-sam-launch.wav -i raw/roar.wav -filter_complex "[1]lowpass=f=900,afade=t=in:d=0.6,afade=t=out:st=1.4:d=2.6,volume=0.7[b];[0]volume=1.2[a];[a][b]amix=inputs=2:duration=longest:normalize=0,$(ln_ -19)" $W fin/sam-launch.wav
$F -i raw2/s-crash.wav -i raw/blast-near.wav -i raw2/s-hit-own.wav -filter_complex "[0]volume=1.8[a];[1]lowpass=f=1800,volume=0.7[b];[2]lowpass=f=2600,adelay=180,volume=0.45[c];[a][b][c]amix=inputs=3:duration=longest:normalize=0,$(ln_ -17)" $W fin/crash.wav
$F -ss 0.32 -t 1.95 -i raw2/s-gear.wav -af "asetrate=48000*1.12,aresample=48000,afade=t=in:d=0.15,afade=t=out:st=1.35:d=0.35,$(ln_ -25)" $W fin/flaps.wav
one raw2/s-chaff.wav chaff -22 "atrim=0:1.4" 0.62; $F -ss 0.24 -t 0.22 -i raw2/s-switch.wav -af "volume=31.299999999999997dB,afade=t=out:st=0.12:d=0.1" $W fin/switch.wav
$F -f lavfi -i "sine=f=587:d=0.5" -f lavfi -i "sine=f=880:d=0.7" -filter_complex "[0]afade=t=in:d=0.015,afade=t=out:st=0.06:d=0.44,volume=0.55[a];[1]afade=t=in:d=0.015,afade=t=out:st=0.08:d=0.6,adelay=130,volume=0.45[b];[a][b]amix=inputs=2:duration=longest:normalize=0,lowpass=f=2400" $W fin/done.wav
cp work/click.wav fin/click.wav; $F -f lavfi -i "anoisesrc=c=pink:r=48000:a=0.05:s=7" -af "highpass=f=500,lowpass=f=3200" -t 12 fin/hiss.wav
cp raw/a-mark.mp3 raw2/v-mark-deck.mp3; cp raw/a-abort.mp3 raw2/v-abort-target.mp3; cp raw/a-good.mp3 raw2/v-hits-all.mp3
radio() { k=$(basename $1 .mp3); $F -i $1 $W -af "loudnorm=I=-17:TP=-1.5" fin/c-$k.wav; d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 fin/c-$k.wav); e=$(python3 -c "print($d+0.22)"); ms=$(python3 -c "print(int(($d+0.24)*1000))")
  $F -i fin/c-$k.wav -i fin/hiss.wav -i fin/click.wav -filter_complex "[0]highpass=f=380,highpass=f=380,lowpass=f=2900,lowpass=f=2900,acompressor=threshold=-24dB:ratio=6:attack=3:release=60:makeup=4,volume=1.7,asoftclip=type=tanh,adelay=180[v];[1]atrim=0:$e,volume=0.55[h];[2]asplit[c1][c2];[c2]adelay=$ms[c3];[v][h][c1][c3]amix=inputs=4:duration=longest:normalize=0,loudnorm=I=-18:TP=-2" $W fin/$k.wav; }
export -f radio; export F W; ls raw2/v-*.mp3 | xargs -P 6 -I{} bash -c 'radio {}'
$F -i fin/click.wav -i fin/hiss.wav -i fin/click.wav -filter_complex "[1]atrim=0:0.7,volume=0.8[h];[2]adelay=620[c];[0][h][c]amix=inputs=3:duration=longest:normalize=0,volume=0.6" $W fin/radio.wav
for f in fin/*.wav; do n=$(basename $f .wav); case $n in c-*|shot|click|hiss) continue;; v-*) q=48k; r=24000;; *) q=96k; r=44100;; esac; $F -i $f -ar $r -ac 1 -c:a libmp3lame -b:a $q app/$n.mp3; done
