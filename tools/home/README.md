# OpenEtude Home

OpenEtude teaches reading sheet music, music theory, piano, acoustic and electric guitar and the orchestral instruments:
1,504 lessons, each with practice and a graded test. It listens through the microphone (or a USB MIDI keyboard) as you play.

This is the **home edition**, for you and your family. Schools should use **OpenEtude Classroom**, a separate app with its
own guides, school sign-in and rosters. Don't mix the two: each needs its own folder and its own data.

**On Windows and on a Mac there is an easier way than this folder:** the Windows installer and the Mac app from
https://github.com/vintrox/openetude. They bring everything along, Python too. This folder is for Linux and for
everybody who prefers to see what they run.

## Start it

You need **Python 3.9 or newer** (free, from https://www.python.org/downloads/; on Windows, check **"Add python.exe to PATH"**) and
an up-to-date Chrome, Edge, Firefox or Safari.

| Launcher | Who can use it |
|---|---|
| **Start OpenEtude** | this computer |
| **… home network** | phones and tablets on your Wi-Fi too. Each device shows a certificate warning once: continue |
| **… anywhere** | anyone with the link, through a free Cloudflare tunnel. It needs Cloudflare's program `cloudflared`; if it isn't there, the launcher offers to fetch it. The address changes every time. New profiles are made at home (to allow them there, use the control panel) |
| **OpenEtude server panel** (Mac) | all of the above, with a control panel to turn them on and off |

Double-click the one you want: `.command` on a Mac, `(Windows).bat` on Windows. The first time, a Mac may refuse to open
it: click **Done**, then **System Settings → Privacy & Security → Open Anyway**. Leave its window open while OpenEtude is
in use. On Linux, run `python3 server.py 8790` in this folder and open http://localhost:8790.

## Help

The [home guide](editions/home/web/guides/home.html) covers lessons, microphones, phones and tablets, backups
and problems. In the app, **Help** opens it.

## Your data

Profiles and progress are kept in the **data** folder next to these files, with a copy of each of the last 14 days it was
used in `data/backups`. Back it up. To update OpenEtude, replace everything **except** `data`.

Which release you have is shown at the bottom of your profile page (click your name at the top of the app).

The makers of OpenEtude receive nothing. Something leaves your computer only if you play a lesson video (YouTube) or switch on
the address on the internet: then everything, passwords too, passes through Cloudflare.

## License and credits

Free for noncommercial use: [LICENSES.md](LICENSES.md) says what applies to what. The pictures were made for OpenEtude and
the instrument sounds are free recordings of real instruments. How they were made and their licenses are listed in
`photos/CREDITS.txt` and `samples/CREDITS.txt`. Keep those files with any copy you pass on.
