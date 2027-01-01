# Where the sounds in samples/ come from

`make.py` turns free recordings of real instruments into the small files the app plays. The app itself doesn't need this folder.
Credits and terms: `samples/CREDITS.txt` and the About page.

## Making them again
1. Fetch the recordings (about 800 MB) into one folder, with these names inside:

| Folder | What | From |
|---|---|---|
| `salamander/` | `C1.mp3`, `Ds1.mp3`, `Fs1.mp3`, `A1.mp3` … `A7.mp3` | https://tonejs.github.io/audio/salamander/ |
| `vsco/violin`, `bass`, `flute`, `oboe`, `clarinet`, `bassoon`, `bassoon-plain`, `trumpet`, `horn`, `trombone`, `tuba`, `marimba`, `xylo`, `timpani`, `snare` | the folders Strings/Solo Violin/Arco Vib, Strings/Solo Contrabass/SusVib, Woodwinds/Flute/susvib, Oboe/Vib, Clarinet/susLong, Bassoon/vib, Bassoon/sus, Brass/Trumpet/sus, F Horn/sus, Tenor Trombone/sus, Tuba/sus, Percussion/Marimba, Xylo, Timpani and the files Percussion/Snare2-HitSN_…_rr1 | https://github.com/sgossner/VSCO-2-CE |
| `iowa/viola`, `iowa/cello` | the files `….arco….mf….mono.aif` | https://theremin.music.uiowa.edu/MISviola2012.html, https://theremin.music.uiowa.edu/MIScello2012.html |
| `freepats/nylon`, `freepats/eguitar` | SpanishClassicalGuitar-SFZ+FLAC-20190618 and EGuitarFSBS-jazz-SFZ+FLAC-20260807, unpacked | https://freepats.zenvoid.org/ |

2. `blender -b --factory-startup -P make.py -- <that folder> <folder for the result>` (Blender's own Python has numpy and reads every sound format). It prints, for each
   instrument, how far notes were moved, how well they are in tune, how loud they are and how soon they stand.
3. Copy the result into `samples/`, raise `TAKE` in `js/audio.js`, and run `node tests/sound.js`.

## Good to know
- The viola's files say 44,100 samples a second, but were made at 96,000: read as they say, their C3 is more than an octave too low.
- Three of the five timpani ring louder a fifth above their note. The script therefore knows the main tone of each drum.
- The overtones of a stiff string lie a little too high and fool a pitch detector: a piano tuned that way ends up 9 cents flat. Pianos and guitars are therefore tuned by their first partial, and the
  piano keeps what its tuner did (low notes a little low, high ones a little high, 12 cents at most).
- VSCO counts octaves from another place: its horn "C3" sounds as C4.
- The app plays every file 2.4 times as loud as it is (`LOUD` in `js/audio.js`), and goes on with the part after the first second while a bowed or blown note is held.

## Which recording became which note
**piano:** 30 ← Fs1.mp3, 33 ← A1.mp3, 36 ← C2.mp3, 39 ← Ds2.mp3, 42 ← Fs2.mp3, 45 ← A2.mp3, 48 ← C3.mp3, 51 ← Ds3.mp3, 54 ← Fs3.mp3, 57 ← A3.mp3, 60 ← C4.mp3, 63 ← Ds4.mp3, 66 ← Fs4.mp3, 69 ← A4.mp3, 72 ← C5.mp3, 75 ← Ds5.mp3, 78 ← Fs5.mp3, 81 ← A5.mp3, 84 ← C6.mp3, 87 ← Ds6.mp3, 90 ← Fs6.mp3, 93 ← A6.mp3, 96 ← C7.mp3, 99 ← Ds7.mp3

**guitar:** 39 ← D#2.flac, 42 ← F2.flac, 45 ← A2.flac, 48 ← C3.flac, 51 ← D3.flac, 54 ← F#3.flac, 57 ← A3.flac, 60 ← C4.flac, 63 ← D#4.flac, 66 ← F#4.flac, 69 ← A4.flac, 72 ← B4.flac, 75 ← C#5.flac, 78 ← F#5.flac, 81 ← A5.flac, 84 ← C6.flac

**eguitar:** 39 ← E2_s1_soft_01.flac, 42 ← F2_s1_soft_01.flac, 45 ← A2_s2_soft_01.flac, 48 ← C3_s2_soft_01.flac, 51 ← D3_s3_soft_01.flac, 54 ← G3_s4_soft_01.flac, 57 ← B3_s5_soft_01.flac, 60 ← B3_s5_soft_01.flac, 63 ← E4_s6_soft_01.flac, 66 ← E4_s6_soft_01.flac, 69 ← C5_s6_soft_01.flac, 72 ← C5_s6_soft_01.flac, 75 ← D5_s6_soft_01.flac, 78 ← F5_s6_01.flac, 81 ← A#5_s6_01.flac, 84 ← C#6_s6_01.flac

**violin:** 54 ← LLVln_ArcoVib_G3_f.wav, 57 ← LLVln_ArcoVib_A3_f.wav, 60 ← LLVln_ArcoVib_C4_f.wav, 63 ← LLVln_ArcoVib_E4_f.wav, 66 ← LLVln_ArcoVib_G4_f.wav, 69 ← LLVln_ArcoVib_A4_f.wav, 72 ← LLVln_ArcoVib_C5_f.wav, 75 ← LLVln_ArcoVib_E5_f.wav, 78 ← LLVln_ArcoVib_G5_f.wav, 81 ← LLVln_ArcoVib_A5_f.wav, 84 ← LLVln_ArcoVib_C6_f.wav, 87 ← LLVln_ArcoVib_E6_f.wav, 90 ← LLVln_ArcoVib_G6_f.wav, 93 ← LLVln_ArcoVib_A6_f.wav, 96 ← LLVln_ArcoVib_C7_f.wav, 99 ← LLVln_ArcoVib_C7_f.wav

**viola:** 48 ← Viola.arco.sulC.mf.C3B3.mono.aif, 51 ← Viola.arco.sulC.mf.C3B3.mono.aif, 54 ← Viola.arco.sulC.mf.C3B3.mono.aif, 57 ← Viola.arco.sulG.mf.G3B3.mono.aif, 60 ← Viola.arco.sulG.mf.C4B4.mono.aif, 63 ← Viola.arco.sulD.mf.D4B4.mono.aif, 66 ← Viola.arco.sulD.mf.D4B4.mono.aif, 69 ← Viola.arco.sulA.mf.A4B4.mono.aif, 72 ← Viola.arco.sulA.mf.C5B5.mono.aif, 75 ← Viola.arco.sulA.mf.C5B5.mono.aif, 78 ← Viola.arco.sulA.mf.C5B5.mono.aif, 81 ← Viola.arco.sulA.mf.C5B5.mono.aif, 84 ← Viola.arco.sulA.mf.C6A6.mono.aif, 87 ← Viola.arco.sulA.mf.C6A6.mono.aif, 90 ← Viola.arco.sulA.mf.C6A6.mono.aif, 93 ← Viola.arco.sulA.mf.C6A6.mono.aif

**cello:** 36 ← Cello.arco.mf.sulC.C2B2.mono.aif, 39 ← Cello.arco.mf.sulC.C2B2.mono.aif, 42 ← Cello.arco.mf.sulC.C2B2.mono.aif, 45 ← Cello.arco.mf.sulG.G2Gb3.mono.aif, 48 ← Cello.arco.mf.sulG.G2Gb3.mono.aif, 51 ← Cello.arco.mf.sulD.D3Db4.mono.aif, 54 ← Cello.arco.mf.sulD.D3Db4.mono.aif, 57 ← Cello.arco.mf.sulA.A3Ab4.mono.aif, 60 ← Cello.arco.mf.sulA.A3Ab4.mono.aif, 63 ← Cello.arco.mf.sulA.A3Ab4.mono.aif, 66 ← Cello.arco.mf.sulA.A3Ab4.mono.aif, 69 ← Cello.arco.mf.sulA.A4A5.mono.aif, 72 ← Cello.arco.mf.sulA.A4A5.mono.aif, 75 ← Cello.arco.mf.sulA.A4A5.mono.aif, 78 ← Cello.arco.mf.sulA.A4A5.mono.aif, 81 ← Cello.arco.mf.sulA.A4A5.mono.aif

**bass:** 27 ← BKCtbss_SusVib_F#0_v3_rr1.wav, 30 ← BKCtbss_SusVib_F#0_v3_rr1.wav, 33 ← BKCtbss_SusVib_A#0_v3_rr1.wav, 36 ← BKCtbss_SusVib_C1_v3_rr1.wav, 39 ← BKCtbss_SusVib_D1_v3_rr1.wav, 42 ← BKCtbss_SusVib_F#1_v3_rr1.wav, 45 ← BKCtbss_SusVib_A1_v3_rr1.wav, 48 ← BKCtbss_SusVib_C#2_v3_rr1.wav, 51 ← BKCtbss_SusVib_E2_v3_rr1.wav, 54 ← BKCtbss_SusVib_E2_v3_rr1.wav, 57 ← BKCtbss_SusVib_G#2_v3_rr1.wav, 60 ← BKCtbss_SusVib_B2_v3_rr1.wav

**flute:** 60 ← LDFlute_susvib_C3_v1_1.wav, 63 ← LDFlute_susvib_E3_v1_1.wav, 66 ← LDFlute_susvib_E3_v1_1.wav, 69 ← LDFlute_susvib_A3_v1_1.wav, 72 ← LDFlute_susvib_C4_v1_1.wav, 75 ← LDFlute_susvib_E4_v1_1.wav, 78 ← LDFlute_susvib_E4_v1_1.wav, 81 ← LDFlute_susvib_A4_v1_1.wav, 84 ← LDFlute_susvib_C5_v1_1.wav, 87 ← LDFlute_susvib_E5_v1_1.wav, 90 ← LDFlute_susvib_E5_v1_1.wav, 93 ← LDFlute_susvib_A5_v1_1.wav, 96 ← LDFlute_susvib_C6_v1_1.wav

**oboe:** 57 ← Oboe_Vib_A#2_v3_Main.wav, 60 ← Oboe_Vib_A#2_v3_Main.wav, 63 ← Oboe_Vib_D3_v3_Main.wav, 66 ← Oboe_Vib_F3_v3_Main.wav, 69 ← Oboe_Vib_A#3_v3_Main.wav, 72 ← Oboe_Vib_A#3_v3_Main.wav, 75 ← Oboe_Vib_D4_v3_Main.wav, 78 ← Oboe_Vib_F4_v3_Main.wav, 81 ← Oboe_Vib_A#4_v3_Main.wav, 84 ← Oboe_Vib_A#4_v3_Main.wav, 87 ← Oboe_Vib_D5_v3_Main.wav, 90 ← Oboe_Vib_F5_v3_Main.wav

**clarinet:** 51 ← DCClar_susLong_D2_v2_rr1_sum.wav, 54 ← DCClar_susLong_F2_v2_rr1_sum.wav, 57 ← DCClar_susLong_A#2_v2_rr1_sum.wav, 60 ← DCClar_susLong_A#2_v2_rr1_sum.wav, 63 ← DCClar_susLong_D3_v2_rr1_sum.wav, 66 ← DCClar_susLong_F3_v2_rr1_sum.wav, 69 ← DCClar_susLong_A#3_v2_rr1_sum.wav, 72 ← DCClar_susLong_A#3_v2_rr1_sum.wav, 75 ← DCClar_susLong_D4_v2_rr1_sum.wav, 78 ← DCClar_susLong_F4_v2_rr1_sum.wav, 81 ← DCClar_susLong_A#4_v2_rr1_sum.wav, 84 ← DCClar_susLong_A#4_v2_rr1_sum.wav, 87 ← DCClar_susLong_D5_v2_rr1_sum.wav, 90 ← DCClar_susLong_F#5_v2_rr1_sum.wav

**bassoon:** 33 ← PSBassoon_A#0_v2_1.wav, 36 ← PSBassoon_C#1_v2_1.wav, 39 ← PSBassoon_C#1_v2_1.wav, 42 ← PSBassoon_F1_v2_1.wav, 45 ← PSBassoon_A1_v2_1.wav, 48 ← PSBassoon_C2_v2_1.wav, 51 ← PSBassoon_C2_v2_1.wav, 54 ← PSBassoon_G2_v2_1.wav, 57 ← PSBassoon_A2_v2_1.wav, 60 ← PSBassoon_C3_v2_1.wav, 63 ← PSBassoon_D#3_v2_1.wav, 66 ← PSBassoon_G3_v2_1.wav, 69 ← PSBassoon_A3_v2_1.wav, 72 ← PSBassoon_C4_v2_1.wav, 75 ← PSBassoon_D#4_v2_1.wav

**trumpet:** 51 ← Sum_SHTrumpet_sus_F2_v3_rr1.wav, 54 ← Sum_SHTrumpet_sus_F2_v3_rr1.wav, 57 ← Sum_SHTrumpet_sus_A2_v3_rr1.wav, 60 ← Sum_SHTrumpet_sus_C3_v3_rr1.wav, 63 ← Sum_SHTrumpet_sus_D#3_v3_rr1.wav, 66 ← Sum_SHTrumpet_sus_G3_v3_rr1.wav, 69 ← Sum_SHTrumpet_sus_A#3_v3_rr1.wav, 72 ← Sum_SHTrumpet_sus_A#3_v3_rr1.wav, 75 ← Sum_SHTrumpet_sus_D4_v3_rr1.wav, 78 ← Sum_SHTrumpet_sus_F4_v3_rr1.wav, 81 ← Sum_SHTrumpet_sus_A4_v3_rr1.wav, 84 ← Sum_SHTrumpet_sus_C5_v3_rr1.wav

**horn:** 39 ← MOHorn_sus_D#1_v2_1.wav, 42 ← MOHorn_sus_G1_v2_1.wav, 45 ← MOHorn_sus_A#1_v2_1.wav, 48 ← MOHorn_sus_A#1_v2_1.wav, 51 ← MOHorn_sus_D2_v2_1.wav, 54 ← MOHorn_sus_F2_v2_1.wav, 57 ← MOHorn_sus_A2_v2_1.wav, 60 ← MOHorn_sus_C3_v2_1.wav, 63 ← MOHorn_sus_C3_v2_1.wav, 66 ← MOHorn_sus_C3_v2_1.wav, 69 ← MOHorn_sus_D4_v1_1.wav, 72 ← MOHorn_sus_D4_v1_1.wav, 75 ← MOHorn_sus_D4_v1_1.wav, 78 ← MOHorn_sus_F4_v1_1.wav

**trombone:** 39 ← tenortbn_sus_D#1_v2_1.wav, 42 ← tenortbn_sus_F1_v2_1.wav, 45 ← tenortbn_sus_A#1_v2_1.wav, 48 ← tenortbn_sus_A#1_v2_1.wav, 51 ← tenortbn_sus_D2_v2_1.wav, 54 ← tenortbn_sus_F2_v2_1.wav, 57 ← tenortbn_sus_C3_v2_1.wav, 60 ← tenortbn_sus_C3_v2_1.wav, 63 ← tenortbn_sus_D#3_v2_1.wav, 66 ← tenortbn_sus_F3_v2_1.wav, 69 ← tenortbn_sus_F3_v2_1.wav, 72 ← tenortbn_sus_F3_v2_1.wav

**tuba:** 30 ← Tuba3_sus_F0_v1_rr1_Mid.wav, 33 ← Tuba3_sus_A#0_v2_rr1_Mid.wav, 36 ← Tuba3_sus_A#0_v2_rr1_Mid.wav, 39 ← Tuba3_sus_D#1_v2_rr1_Mid.wav, 42 ← Tuba3_sus_F1_v2_rr1_Mid.wav, 45 ← Tuba3_sus_A#1_v2_rr1_Mid.wav, 48 ← Tuba3_sus_A#1_v2_rr1_Mid.wav, 51 ← Tuba3_sus_D2_v2_rr1_Mid.wav, 54 ← Tuba3_sus_F2_v2_rr1_Mid.wav, 57 ← Tuba3_sus_A#2_v2_rr1_Mid.wav, 60 ← Tuba3_sus_A#2_v2_rr1_Mid.wav

**mallets:** 48 ← Marimba_hit_Outrigger_C2_loud_01.wav, 51 ← Marimba_hit_Outrigger_C2_loud_01.wav, 54 ← Marimba_hit_Outrigger_G2_loud_01.wav, 57 ← Marimba_hit_Outrigger_B2_loud_01.wav, 60 ← Xylo_Medium_G3_ff_01_far.wav, 63 ← Xylo_Medium_G3_ff_01_far.wav, 66 ← Xylo_Medium_G3_ff_01_far.wav, 69 ← Xylo_Medium_G3_ff_01_far.wav, 72 ← Xylo_Medium_C4_ff_01_far.wav, 75 ← Xylo_Medium_C4_ff_01_far.wav, 78 ← Xylo_Medium_G4_ff_01_far.wav, 81 ← Xylo_Medium_G4_ff_01_far.wav, 84 ← Xylo_Medium_C5_ff_01_far.wav, 87 ← Xylo_Medium_C5_ff_01_far.wav, 90 ← Xylo_Medium_G5_ff_01_far.wav, 93 ← Xylo_Medium_G5_ff_01_far.wav, 96 ← Xylo_Medium_C6_ff_01_far.wav

**timpani:** 39 ← Timpani1_Hit_v3_rr1_Sum.wav, 42 ← Timpani1_Hit_v3_rr2_Sum.wav, 45 ← Timpani2_Hit_v3_rr2_Sum.wav, 48 ← Timpani2_Hit_v3_rr1_Sum.wav, 51 ← Timpani4_Hit_v3_rr2_Sum.wav, 54 ← Timpani5_Hit_v3_rr1_Sum.wav, 57 ← Timpani5_Hit_v3_rr2_Sum.wav

**drum:** 1 ← Snare2-HitSN_v3_rr1_Sum.wav, 2 ← Snare2-HitSN_v5_rr1_Sum.wav, 3 ← Snare2-HitSN_v7_rr1_Sum.wav
