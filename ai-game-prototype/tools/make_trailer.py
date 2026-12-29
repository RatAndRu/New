"""Assemble the trailer: captured gameplay frames + looping theme + NPC voice-over.

Inputs : trailer/frames/*.jpg, trailer/frames/timeline.json, assets/music/theme.wav, assets/voice/*.wav
Output : trailer/lighthouse_keeper_trailer.mp4
ffmpeg comes from the imageio-ffmpeg wheel (no system ffmpeg needed).
"""
import json
import os
import subprocess
import numpy as np
import soundfile as sf
import imageio_ffmpeg

ROOT = os.path.join(os.path.dirname(__file__), "..")
FR = os.path.join(ROOT, "trailer", "frames")
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
SR = 44100

tl = json.load(open(os.path.join(FR, "timeline.json")))
frames = tl["frames"]
cues = tl["cues"]
total = tl["totalSeconds"] + 0.6  # small tail

# ---- 1. video via concat demuxer with real capture durations ----
concat = os.path.join(FR, "concat.txt")
with open(concat, "w") as f:
    for i, fr in enumerate(frames):
        nxt = frames[i + 1]["t"] if i + 1 < len(frames) else total
        dur = max(0.04, nxt - fr["t"])
        f.write(f"file '{fr['file']}'\nduration {dur:.3f}\n")
    f.write(f"file '{frames[-1]['file']}'\n")
video_only = os.path.join(ROOT, "trailer", "_video.mp4")
subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", concat,
                "-vf", "fps=25,format=yuv420p", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
                "-pix_fmt", "yuv420p", video_only], check=True, cwd=FR)

# ---- 2. audio bed: looping theme + voice cues at captured times ----
n = int(total * SR)
theme, tsr = sf.read(os.path.join(ROOT, "assets", "music", "theme.wav"))
theme = theme.astype(np.float32)
bed = np.zeros(n, dtype=np.float32)
pos = 0
while pos < n:
    k = min(len(theme), n - pos)
    bed[pos:pos + k] += theme[:k] * 0.22
    pos += len(theme)
# fade out last 1.5 s
fade = int(1.5 * SR)
bed[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)

def mix_voice(path, t, gain=0.9):
    v, vsr = sf.read(path)
    v = v.astype(np.float32)
    i = int(t * SR)
    j = min(n, i + len(v))
    bed[i:j] += gain * v[: j - i]

victory_start = next((fr["t"] for fr in frames if fr["tag"] == "victory"), total - 3)
# voice cues are the NPC line ids; victory line is npc_04
mix_voice(os.path.join(ROOT, "assets", "voice", "npc_01.wav"), cues["npc_01"])
if "npc_02" in cues:
    mix_voice(os.path.join(ROOT, "assets", "voice", "npc_02.wav"), cues["npc_02"])
mix_voice(os.path.join(ROOT, "assets", "voice", "npc_04.wav"), victory_start + 0.3)
bed = np.clip(bed, -0.95, 0.95)
audio_path = os.path.join(ROOT, "trailer", "_mix.wav")
sf.write(audio_path, bed, SR, subtype="PCM_16")

# ---- 3. mux ----
out = os.path.join(ROOT, "trailer", "lighthouse_keeper_trailer.mp4")
subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", video_only, "-i", audio_path,
                "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest", out], check=True)
for tmp in (video_only, audio_path):
    os.remove(tmp)
print("wrote", os.path.relpath(out, ROOT), f"{total:.1f}s", f"{os.path.getsize(out)/1e6:.2f} MB")
