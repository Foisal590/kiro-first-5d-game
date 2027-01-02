#!/usr/bin/env python3
"""Generates every sound in the Godot build: synthesised SFX and music loops (numpy), Bangla
voices with per-line emotion (edge-tts neural voices), ffmpeg post (trim, loudness, megaphone)
and an original election jingle mixed from a dhol/harmonium bed and chanted lines.
Voice QA (duration, internal pauses, speaking rate) goes to godot/assets/voices/qa.json.

Usage:
  UV_CACHE_DIR=/tmp/uvc uv run --with numpy --with edge-tts python scripts/godot/gen-audio.py [sfx] [music] [voices] [jingle]
"""
import asyncio
import json
import math
import os
import re
import subprocess
import sys
import wave

import numpy as np

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
G = os.path.join(ROOT, "godot")
FF = os.environ.get("FFMPEG", os.path.normpath(os.path.join(ROOT, "..", ".tools", "ffmpeg")))
TMP = os.environ.get("TMPDIR", "/tmp")
SR = 22050
rng = np.random.default_rng(4)

# --------------------------------------------------------------------------- helpers


def wav_write(path, x, sr=SR):
    x = np.clip(x, -1, 1)
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes((x * 32767).astype("<i2").tobytes())


def t_(d):
    return np.arange(int(d * SR)) / SR


def env(n, a=0.005, r=0.2):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / max(r, 1e-4))


def lp(x, c):
    """One-pole low-pass, c in Hz."""
    k = math.exp(-2 * math.pi * c / SR)
    y = np.zeros_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc = (1 - k) * x[i] + k * acc
        y[i] = acc
    return y


def hp(x, c):
    return x - lp(x, c)


def noise(d):
    return rng.uniform(-1, 1, int(d * SR))


def tone(f, d, shape="sine"):
    t = t_(d)
    ph = 2 * math.pi * np.cumsum(np.full(len(t), f) if np.isscalar(f) else f) / SR
    if shape == "square":
        return np.sign(np.sin(ph)) * 0.6
    if shape == "saw":
        return 2 * ((ph / (2 * math.pi)) % 1) - 1
    return np.sin(ph)


def norm(x, peak=0.9):
    m = np.max(np.abs(x)) or 1
    return x / m * peak


# --------------------------------------------------------------------------- sfx


def make_sfx():
    out = os.path.join(G, "assets", "audio", "sfx")
    os.makedirs(out, exist_ok=True)
    s = {}
    s["click"] = tone(1250, 0.05) * env(int(0.05 * SR), 0.001, 0.012)
    s["whoosh"] = hp(lp(noise(0.22), 2600), 300) * np.sin(np.linspace(0, math.pi, int(0.22 * SR))) ** 2
    th = tone(np.linspace(110, 48, int(0.2 * SR)), 0.2) * env(int(0.2 * SR), 0.001, 0.06)
    s["punch"] = th + lp(noise(0.2), 1800) * env(int(0.2 * SR), 0.0005, 0.02) * 0.7
    s["shove"] = tone(np.linspace(90, 60, int(0.18 * SR)), 0.18) * env(int(0.18 * SR), 0.002, 0.05) * 0.8 + lp(noise(0.18), 900) * env(int(0.18 * SR), 0.002, 0.06) * 0.5
    s["jump"] = lp(noise(0.12), 1500) * env(int(0.12 * SR), 0.002, 0.03) * 0.4
    br = np.concatenate([lp(noise(0.28), 1200) * np.sin(np.linspace(0, math.pi, int(0.28 * SR))) * 0.5 for _ in range(3)])
    s["pant"] = br
    sq = lp(noise(0.32), 500) * env(int(0.32 * SR), 0.01, 0.1)
    s["squelch"] = sq * (1 + 0.5 * np.sin(t_(0.32) * 2 * math.pi * 14))
    ring = sum(tone(f, 0.55) * a for f, a in ((2230, 1), (3120, 0.6), (4410, 0.35), (5480, 0.2))) * env(int(0.55 * SR), 0.001, 0.16)
    s["bell"] = np.concatenate([ring * 0.5, ring * 0.5])[: int(0.9 * SR)]
    hn = (tone(420, 0.45, "square") + tone(528, 0.45, "square")) * env(int(0.45 * SR), 0.01, 0.6)
    s["horn_cng"] = lp(hn, 2500) * 0.6
    hb = tone(620, 0.16, "square") * env(int(0.16 * SR), 0.005, 1)
    s["horn_bike"] = lp(np.concatenate([hb, np.zeros(int(0.06 * SR)), hb]), 3000) * 0.6
    eng = tone(np.linspace(38, 62, int(0.9 * SR)), 0.9, "saw") * np.minimum(1, t_(0.9) * 4)
    s["engine_start"] = lp(eng, 600) * 0.7
    s["bump"] = tone(np.linspace(70, 40, int(0.25 * SR)), 0.25) * env(int(0.25 * SR), 0.001, 0.08)
    s["splash"] = hp(lp(noise(0.6), 3500), 500) * env(int(0.6 * SR), 0.005, 0.18)
    rum = lp(lp(noise(3.0), 180), 120)
    tt = np.arange(len(rum)) / SR
    rum = rum * np.minimum(1, tt / 0.15) * np.exp(-np.maximum(0, tt - 0.15) / 0.9)
    s["thunder"] = norm(rum) * 0.9
    sweep = 600 + 600 * (0.5 + 0.5 * np.sin(2 * math.pi * 0.8 * t_(2.2)))
    s["siren"] = lp(tone(sweep, 2.2, "square"), 2500) * 0.45
    cr = hp(lp(noise(1.6), 2500), 250) * np.sin(np.linspace(0, math.pi, int(1.6 * SR))) * 0.6
    for _ in range(14):
        st = rng.integers(0, int(1.3 * SR))
        f = rng.uniform(300, 700)
        d = rng.uniform(0.15, 0.3)
        seg = tone(np.linspace(f, f * 1.3, int(d * SR)), d, "saw") * np.sin(np.linspace(0, math.pi, int(d * SR))) * 0.15
        cr[st : st + len(seg)] += lp(seg, 1800)[: len(cr) - st]
    s["cheer"] = cr
    boo = lp(tone(140 + 8 * np.sin(t_(1.0) * 30), 1.0, "saw"), 500) * np.sin(np.linspace(0, math.pi, int(1.0 * SR)))
    s["boo"] = boo * 0.6
    s["like"] = np.concatenate([tone(880, 0.07) * env(int(0.07 * SR), 0.001, 0.05), tone(1320, 0.18) * env(int(0.18 * SR), 0.001, 0.1)]) * 0.6
    s["paper"] = hp(noise(0.25), 2000) * (0.3 + 0.7 * (rng.random(int(0.25 * SR)) > 0.7)) * np.sin(np.linspace(0, math.pi, int(0.25 * SR))) * 0.5
    s["pickup"] = np.concatenate([tone(f, 0.09) * env(int(0.09 * SR), 0.001, 0.08) for f in (660, 880, 1320)]) * 0.6
    s["checkpoint"] = np.concatenate([tone(784, 0.1) * env(int(0.1 * SR), 0.001, 0.08), tone(1175, 0.22) * env(int(0.22 * SR), 0.001, 0.14)]) * 0.6
    s["pour"] = hp(lp(noise(0.7), 2500), 700) * (0.6 + 0.4 * np.sin(t_(0.7) * 2 * math.pi * 7)) * np.sin(np.linspace(0, math.pi, int(0.7 * SR))) * 0.5
    s["dhol_hit"] = dhol(0.5, True) * 0.9
    for k, x in s.items():
        wav_write(os.path.join(out, k + ".wav"), norm(x, 0.85))
    print("sfx", len(s))


def dhol(d=0.35, bass=True):
    n = int(d * SR)
    t = np.arange(n) / SR
    if bass:
        f = 95 * (1 + 0.6 * np.exp(-t / 0.03))
        x = np.sin(2 * math.pi * np.cumsum(f) / SR) * np.exp(-t / 0.18)
    else:
        x = (np.sin(2 * math.pi * 330 * t) * 0.6 + lp(noise(d), 4000)[:n] * 0.6) * np.exp(-t / 0.05)
    return x


# --------------------------------------------------------------------------- music

SCALE = [0, 2, 4, 7, 9, 12, 14, 16]  # folk pentatonic


def note_f(base, step):
    return base * 2 ** (step / 12)


def harmonium(freqs, d):
    t = t_(d)
    x = np.zeros(len(t))
    for f in freqs:
        for h, a in ((1, 1), (2, 0.5), (3, 0.3), (4, 0.18)):
            x += a * np.sin(2 * math.pi * f * h * t + rng.uniform(0, 6)) * (1 + 0.004 * np.sin(2 * math.pi * 5.5 * t))
    e = np.minimum(1, t / 0.05) * np.minimum(1, (d - t) / 0.08)
    return lp(x * e, 2600) * 0.12


def flute(f, d):
    t = t_(d)
    vib = 1 + 0.006 * np.sin(2 * math.pi * 5.2 * t) * np.minimum(1, t / 0.2)
    x = np.sin(2 * math.pi * np.cumsum(np.full(len(t), f) * vib) / SR) + 0.15 * np.sin(4 * math.pi * np.cumsum(np.full(len(t), f) * vib) / SR)
    x += lp(noise(d), 3000)[: len(t)] * 0.05
    e = np.minimum(1, t / 0.06) * np.minimum(1, (d - t) / 0.08)
    return x * e * 0.22


def groove(bpm, bars, pattern, melody=None, base=293.66, chords=None, lead=1.0):
    beat = 60.0 / bpm
    n = int(bars * 4 * beat * SR)
    out = np.zeros(n + SR)
    for bar in range(bars):
        for i, ch in enumerate(pattern):
            at = int((bar * 4 + i * 0.5) * beat * SR)
            if ch == "D":
                h = dhol(0.4, True)
            elif ch == "t":
                h = dhol(0.2, False) * 0.7
            else:
                continue
            out[at : at + len(h)] += h * 0.55
        if chords:
            c = chords[bar % len(chords)]
            for b in (1, 3):
                at = int((bar * 4 + b) * beat * SR)
                h = harmonium([note_f(base / 2, s) for s in c], beat * 0.9)
                out[at : at + len(h)] += h
    if melody:
        pos = 0.0
        for step, dur in melody:
            at = int(pos * beat * SR)
            if step is not None:
                f = flute(note_f(base * 2, SCALE[step % len(SCALE)] + 12 * (step // len(SCALE))), dur * beat * 0.95)
                out[at : at + len(f)] += f * lead
            pos += dur
            if pos >= bars * 4:
                break
    return norm(out[:n], 0.8)


def ogg(x, path, q=3):
    tmp = os.path.join(TMP, "m.wav")
    wav_write(tmp, x)
    subprocess.run([FF, "-y", "-loglevel", "error", "-i", tmp, "-c:a", "libvorbis", "-q:a", str(q), "-ar", str(SR), path], check=True)


def make_music():
    out = os.path.join(G, "assets", "audio", "music")
    os.makedirs(out, exist_ok=True)
    mel = [(4, 1), (3, 0.5), (2, 0.5), (3, 1), (None, 1), (2, 0.5), (1, 0.5), (0, 1), (1, 1), (None, 1),
           (2, 1), (4, 0.5), (5, 0.5), (4, 1.5), (3, 0.5), (2, 1), (None, 1), (1, 1), (2, 0.5), (1, 0.5), (0, 2), (None, 2)]
    chords = [[0, 7, 12], [5, 9, 12], [7, 11, 14], [0, 7, 12]]
    ogg(groove(92, 16, "D.t.Dtt.", mel * 3, chords=chords), os.path.join(out, "explore.ogg"))
    ogg(groove(128, 8, "DtDtDttD", None, chords=[[0, 3, 7], [1, 5, 8]]), os.path.join(out, "tension.ogg"))
    title_mel = [(0, 2), (2, 1), (4, 1), (5, 2), (4, 1), (2, 1), (3, 2), (2, 1), (1, 1), (0, 4)]
    ogg(groove(84, 12, "D...t.D.", title_mel * 2, chords=chords, lead=1.2), os.path.join(out, "title.ogg"))
    print("music ok")


# --------------------------------------------------------------------------- voices

CAST = {
    "rahim": ("bn-BD-PradeepNeural", 12, 0), "sumon": ("bn-BD-PradeepNeural", 20, -4), "mitu": ("bn-BD-NabanitaNeural", 18, 6),
    "kalu": ("bn-IN-BashkarNeural", 8, -10), "oc": ("bn-IN-BashkarNeural", 4, -4), "murobbi": ("bn-BD-PradeepNeural", -2, -10),
    "nani": ("bn-IN-TanishaaNeural", 0, -4), "krishok": ("bn-IN-BashkarNeural", 8, 2), "jele": ("bn-BD-PradeepNeural", 14, 4),
    "contractor": ("bn-IN-BashkarNeural", 16, 6), "dudok": ("bn-BD-PradeepNeural", 4, -2), "bolta": ("bn-IN-BashkarNeural", 22, 12),
    "hashem": ("bn-BD-PradeepNeural", 16, 8), "villager": ("bn-IN-BashkarNeural", 12, 3), "presiding": ("bn-BD-PradeepNeural", 6, -6),
    "narrator": ("bn-BD-NabanitaNeural", 4, -2), "teacher": ("bn-IN-BashkarNeural", 2, -2), "kerani": ("bn-BD-PradeepNeural", 14, 10),
    "boy": ("bn-BD-NabanitaNeural", 20, 18), "woman": ("bn-IN-TanishaaNeural", 12, 3), "elder": ("bn-BD-PradeepNeural", -2, -9),
    "dokandar": ("bn-IN-BashkarNeural", 14, 6),
}
ANGRY = re.compile(r"মনে রাখিস|সাবধান|খবর আছে|চুপ|থাম|ধরা পড়|মাইরা|মারমু|ভাগ এখান|ভুয়া|চোর")
SAD = re.compile(r"দুঃখিত|মাফ|হায়|কষ্ট|কান্না|দুঃখ|বন্যা|ডুব")
HUSH = re.compile(r"চুপচাপ|আস্তে|গোপন|কানে কানে")
FUNNY = re.compile(r"হা হা|হাহা|মজা|বিস্কুট|সেলফি|লাইক|ভাইরাল|চা খান|জিন্দাবাদ")
JINGLE = [
    ("jingle_1", "ভোট দিন, ভোট দিন, চায়ের কাপ মার্কায় ভোট দিন!", "Vote, vote, vote for the tea cup!"),
    ("jingle_2", "রহিম ভাইয়ের চায়ের কাপ, ঘরে ঘরে উন্নয়নের ছাপ!", "Rahim bhai's tea cup, progress stamped on every home!"),
    ("jingle_3", "পাকা রাস্তা, শক্ত সাঁকো, রহিম ভাইয়ের হাতে রাখো!", "Paved roads, a strong bridge, keep them in Rahim bhai's hands!"),
    ("jingle_4", "কাদা রাস্তায় আর না পিছলাই, চায়ের কাপে ভোট চাই!", "No more slipping on muddy roads, we want votes for the tea cup!"),
    ("jingle_5", "ভাই সব, বোন সব, ঠান্ডা মাথা, গরম চা, চায়ের কাপে ভোট দিবা!", "Brothers, sisters, cool heads, hot tea, vote for the tea cup!"),
    ("jingle_6", "নিজামপুরের নয়নমণি, চায়ের কাপে ভোট দিন আপনি!", "The apple of Nijampur's eye, you vote for the tea cup!"),
]


def emotion(speaker, text, group):
    """Returns (rate %, pitch Hz, volume %, tag) deltas from punctuation, wording and group."""
    r = p = v = 0
    tag = "neutral"
    bangs = text.count("!")
    if group in ("memes", "reactions", "crowd"):
        r, p, v, tag = 8, 5, 6, "comic"
    if group in ("miking", "song", "jingle"):
        r, p, v, tag = 10, 3, 10, "miking"
    if bangs and tag == "neutral":
        r, p, v, tag = 5 + 2 * min(bangs, 2), 4, 5, "excited"
    if "?" in text and tag in ("neutral", "excited"):
        p += 3
        tag = "question" if tag == "neutral" else tag
    if ANGRY.search(text) and speaker in ("kalu", "bolta", "oc", "contractor", "sumon") and group not in ("miking", "song", "jingle"):
        r, p, v, tag = r + 2, p - 6, v + 8, "angry"
    if SAD.search(text) and tag != "angry":
        r, p, v, tag = r - 4, p - 4, v - 3, "sad"
    if HUSH.search(text):
        r, v, tag = r - 4, v - 12, "hushed"
    if FUNNY.search(text) and tag in ("neutral", "excited", "question"):
        r, p, tag = r + 4, p + 2, "funny"
    if speaker == "narrator":
        r, p, v, tag = 0, 0, 0, "narration"
    return r, p, v, tag


def clean(text):
    text = re.sub(r"[\U0001F000-\U0001FFFF\u2600-\u27BF]", "", text)
    text = text.replace("…", ", ").replace("...", ", ").replace("—", ", ").replace("“", "").replace("”", "").replace('"', "")
    text = re.sub(r"\s+", " ", text).strip()
    return text


def collect_lines():
    story = json.load(open(os.path.join(G, "data", "story.json")))
    cast = json.load(open(os.path.join(G, "data", "cast.json")))
    mini = json.load(open(os.path.join(G, "data", "minigames.json")))
    out = {}

    def walk(o):
        if isinstance(o, dict):
            if "v" in o and "bn" in o and "s" in o:
                out[o["v"]] = (o["s"], o["bn"], "story")
            for x in o.values():
                walk(x)
        elif isinstance(o, list):
            for x in o:
                walk(x)

    walk(story)
    for group, lst in cast["barks"].items():
        for b in lst:
            out[b["id"]] = (b["who"], b["bn"], group)
    for i, talk in enumerate(mini["rumor_talk"]):
        for j, l in enumerate(talk):
            out[f"rumor_{i}_{j}"] = (l["s"], l["bn"], "story")
    for i, q in enumerate(mini["live_q"]):
        out[f"live_{i}_good"] = ("mitu", q["good"][0], "story")
        out[f"live_{i}_bad"] = ("mitu", q["bad"][0], "story")
    rpath = os.path.join(G, "data", "rounds.json")
    if os.path.exists(rpath):
        for r in json.load(open(rpath))["rounds"]:
            for key in ("local", "reply"):
                for i, l in enumerate(r[key]):
                    out[f"{r['id']}_{key[0]}{i}"] = (l["s"], l["bn"], "story")
            walk(r.get("intro", {}))
    for vid, bn, _en in JINGLE:
        out[vid] = ("sumon" if vid in ("jingle_1", "jingle_5") else "villager", bn, "jingle")
    return out


def ff_dur(path):
    r = subprocess.run([FF.replace("ffmpeg", "ffprobe"), "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path], capture_output=True, text=True)
    try:
        return float(r.stdout.strip())
    except ValueError:
        return 0.0


def pauses(path):
    r = subprocess.run([FF, "-hide_banner", "-i", path, "-af", "silencedetect=noise=-40dB:d=0.2", "-f", "null", "-"], capture_output=True, text=True)
    ds = [float(m) for m in re.findall(r"silence_duration: ([0-9.]+)", r.stderr)]
    return ds


async def tts(sem, vid, speaker, text, group, raw_dir, out_dir, report):
    import edge_tts

    voice, br, bp = CAST.get(speaker, CAST["villager"])
    er, ep, ev, tag = emotion(speaker, text, group)
    rate, pitch, vol = br + er, bp + ep, ev
    raw = os.path.join(raw_dir, vid + ".mp3")
    dst = os.path.join(out_dir, vid + ".mp3")
    async with sem:
        for attempt in range(4):
            try:
                c = edge_tts.Communicate(clean(text), voice, rate=f"{rate:+d}%", pitch=f"{pitch:+d}Hz", volume=f"{vol:+d}%")
                await c.save(raw)
                if os.path.getsize(raw) > 800:
                    break
            except Exception as e:  # network hiccup: retry
                await asyncio.sleep(1.5 * (attempt + 1))
                last = e
        else:
            print("FAIL", vid, last)
            return
    chain = "silenceremove=start_periods=1:start_threshold=-45dB:stop_periods=-1:stop_duration=0.1:stop_threshold=-40dB:stop_silence=0.18"
    if group in ("miking", "song", "jingle"):
        chain += ",highpass=f=320,lowpass=f=3600,volume=2.2,alimiter=limit=0.8,aecho=0.8:0.4:70:0.25"
    chain += ",loudnorm=I=-16:TP=-1.5:LRA=9,apad=pad_dur=0.08"
    subprocess.run([FF, "-y", "-loglevel", "error", "-i", raw, "-af", chain, "-ac", "1", "-ar", "24000", "-c:a", "libmp3lame", "-b:a", "56k", dst], check=True)
    d = ff_dur(dst)
    ps = pauses(dst)
    inner = [x for x in ps[:-1]] if ps else []
    chars = len(re.sub(r"[\s।,!?:;\.\-\(\)]", "", text))
    report[vid] = {"speaker": speaker, "voice": voice, "rate": rate, "pitch": pitch, "vol": vol, "emotion": tag, "dur": round(d, 2),
                   "chars_per_s": round(chars / max(d, 0.1), 1), "long_pauses": [round(x, 2) for x in inner if x > 0.4], "text": text}


async def make_voices(only=None):
    out_dir = os.path.join(G, "assets", "voices")
    raw_dir = os.path.join(TMP, "rawv")
    os.makedirs(out_dir, exist_ok=True)
    os.makedirs(raw_dir, exist_ok=True)
    lines = collect_lines()
    if only:
        lines = {k: v for k, v in lines.items() if k in only}
    report = {}
    sem = asyncio.Semaphore(6)
    await asyncio.gather(*[tts(sem, vid, s, bn, grp, raw_dir, out_dir, report) for vid, (s, bn, grp) in lines.items()])
    qa_path = os.path.join(out_dir, "qa.json")
    old = json.load(open(qa_path)) if os.path.exists(qa_path) and only else {}
    old.update(report)
    json.dump(dict(sorted(old.items())), open(qa_path, "w"), ensure_ascii=False, indent=1)
    flagged = {k: r for k, r in report.items() if r["long_pauses"] or r["chars_per_s"] < 9.5 or r["chars_per_s"] > 24}
    print(f"voices {len(report)}/{len(lines)} flagged {len(flagged)}")
    for k, r in list(flagged.items())[:20]:
        print(" ", k, r["chars_per_s"], r["long_pauses"], r["emotion"])


# --------------------------------------------------------------------------- jingle


def read_mp3(path):
    r = subprocess.run([FF, "-loglevel", "error", "-i", path, "-f", "s16le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True)
    return np.frombuffer(r.stdout, dtype="<i2").astype(np.float32) / 32768.0


def make_jingle():
    """Original campaign jingle: 120 BPM dhol and harmonium bed with chanted lines on the downbeats."""
    bpm = 120
    beat = 60 / bpm
    bars = 20
    chords = [[0, 7, 12], [0, 7, 12], [5, 9, 12], [7, 11, 14]]
    hook = [(4, 0.5), (4, 0.5), (5, 0.5), (4, 0.5), (2, 1), (None, 1), (3, 0.5), (3, 0.5), (4, 0.5), (3, 0.5), (1, 1), (None, 1)]
    bed = groove(bpm, bars, "DtDtD.Dt", hook * 8, chords=chords, lead=0.6) * 0.55
    voices = os.path.join(G, "assets", "voices")
    order = ["jingle_1", "jingle_2", "jingle_3", "jingle_4", "jingle_5", "jingle_6", "song_1", "song_3"]
    pos = 2
    for vid in order:
        p = os.path.join(voices, vid + ".mp3")
        if not os.path.exists(p):
            continue
        x = read_mp3(p)
        at = int(pos * 4 * beat * SR)
        if at + len(x) >= len(bed):
            break
        bed[at : at + len(x)] += x * 0.9
        pos += 2 if len(x) / SR < 4 * beat * 2 - 0.3 else 3
    bed = norm(bed, 0.85)
    ogg(bed, os.path.join(G, "assets", "audio", "music", "campaign.ogg"), 4)
    print("jingle ok", round(len(bed) / SR, 1), "s")


if __name__ == "__main__":
    steps = [a for a in sys.argv[1:] if a in ("sfx", "music", "voices", "jingle")] or ["sfx", "music", "voices", "jingle"]
    only = [a for a in sys.argv[1:] if a not in ("sfx", "music", "voices", "jingle")]
    if "sfx" in steps:
        make_sfx()
    if "music" in steps:
        make_music()
    if "voices" in steps:
        asyncio.run(make_voices(only or None))
    if "jingle" in steps:
        make_jingle()
