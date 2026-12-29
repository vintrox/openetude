# OpenEtude

**Learn a musical instrument, free, for everyone.**

OpenEtude is a free music tutor that runs in your web browser. It teaches reading sheet music, music theory, listening,
piano, guitar and the instruments of the orchestra: 1,504 lessons, from the first note to preparing an audition, each with
practice and a graded test. As you play, it listens through the microphone (or a USB MIDI keyboard) and tells you how you did.

## Download

There are two apps with the same lessons. **OpenEtude Home** is for you, your family or a few private learners.
**OpenEtude Classroom** is for schools: teachers, classes, weekly goals and the school's own sign-in. Not sure? Take Home.

| Your computer | OpenEtude Home | OpenEtude Classroom |
| --- | --- | --- |
| **Windows** 10 or 11 | [**Download the installer**](https://github.com/vintrox/openetude/releases/download/home/OpenEtude-Home-Windows.exe) | [**Download the installer**](https://github.com/vintrox/openetude/releases/download/classroom/OpenEtude-Classroom-Windows.exe) |
| **Mac** with macOS 12 or newer | [**Download the app**](https://github.com/vintrox/openetude/releases/download/home/OpenEtude-Home-Mac.dmg) | [Download the zip](https://github.com/vintrox/openetude/releases/download/classroom/OpenEtude-Classroom.zip) (needs Python 3) |
| **Linux**, or a school's server | [Download the zip](https://github.com/vintrox/openetude/releases/download/home/OpenEtude-Home.zip) (needs Python 3) | [Download the zip](https://github.com/vintrox/openetude/releases/download/classroom/OpenEtude-Classroom.zip) (Python 3 or Docker) |

Phones, tablets and Chromebooks need no download: they open OpenEtude in their browser, from a computer that runs it. In Home
you switch that on under "Phones, backups and settings".

**To update,** download the newest version and install it over the old one. Profiles and progress stay.
What's new is in the [change log](CHANGELOG.md).

### The first time you open it

OpenEtude isn't registered with Microsoft or Apple yet, so your computer asks whether you trust it.

- **Windows:** if your browser hesitates to keep the file, choose **Keep**. At "Windows protected your PC", click **More
  info**, then **Run anyway**. Some newer Windows 11 PCs have
  **Smart App Control** switched on. It blocks every program that isn't registered, without exceptions, so OpenEtude can't
  be installed there yet.
- **Mac:** open the download, drag **OpenEtude Home** onto **Applications**, and open it from there. When your Mac says that
  it couldn't verify the app, click **Done**. Then open **System Settings → Privacy & Security**, scroll down to Security, and
  click **Open Anyway** (the button is there for about an hour after you tried).

GitHub builds every download from the source on this page, and installs and tries it on Windows and on a Mac before it
appears here. [This is how](.github/workflows/release.yml).

## What's in it

<img src=".github/practice.png" width="720" alt="A practice page: the first phrase of Twinkle, Twinkle, Little Star with finger numbers, a keyboard, and buttons to start, listen first, choose the tempo and turn on the microphone">

- **Instruments:** piano, acoustic and electric guitar, violin, viola, cello, double bass, flute, oboe, clarinet, bassoon,
  trumpet, French horn, trombone, tuba, mallet percussion, timpani and snare drum.
- **Reading and theory:** notes and rhythms in treble, bass, alto and tenor clefs, then intervals, scales, keys, chords and
  harmony; ear training; and a course on performing and auditions.
- **Practice tools:** a tuner, metronome, recording and playback, a weekly practice goal, "Today's plan", and
  "My music" for writing and keeping your own music.
- **Lesson videos:** most lessons have a short YouTube video chosen to go with them.
- **Works offline** once opened, and installs like an app on Chromebooks, Windows, Mac, Android, iPhone and iPad.
- **In Home:** a placement test, for people who play already.
- **In Classroom:** teachers, classes, weekly goals, choosing which lessons a class uses, and sign-in with the school's
  Google, Microsoft or other accounts.

**How well it hears you** depends on your instrument, the room and the microphone. The listening features (notes, chords,
timing, intonation, tuners) were mostly tested with recorded and computer-made sounds, so begin with the one-minute set-up
check: in the app, under **Input**.

## Your data stays with you

OpenEtude runs on a computer you choose: your own, or your school's. Profiles and progress are saved there. Nothing is
sent anywhere else, apart from the YouTube videos lessons link to and, in Classroom, the sign-in service your school chooses.

## Guides

- **Home:** the [guide](editions/home/web/guides/home.html). In the app, **Help** opens it.
- **Classroom:** for the [admin](editions/classroom/web/guides/admin.html) (read this one first: it covers where to run it,
  installing, single sign-on, rosters, backups and the end of the school year), for
  [teachers](editions/classroom/web/guides/teacher.html) and for [students](editions/classroom/web/guides/student.html).

## Something doesn't work?

[Report a problem](https://github.com/vintrox/openetude/issues/new/choose). You need a free GitHub account, and everybody can
read what you write. Every report is read, but not every one gets an answer.

**Found a security hole?** Please [report it privately](https://github.com/vintrox/openetude/security/advisories/new), never in
a public report. Only the maintainer sees it.

Suggestions and changes to the code aren't taken here.

## Run it from the source

To run OpenEtude from this source you need **Python 3** and a current Chrome, Edge or Safari. Click **Code → Download ZIP** (or
`git clone` it), then run `python3 server.py 8790` in the folder and open http://localhost:8790. That is Home; add
`--classroom` for Classroom. The launchers beside it (`.command` for a Mac, `.bat` for Windows) do the same with a double-click.

The two apps are built from the same code; what belongs to only one is in `editions/`. `tools/` has the scripts that make the
downloads. The tests need Node.js and Google Chrome too:

```
node tests/all.js --no-ui     # about 4 minutes
node tests/all.js --quick     # about 8 minutes; also clicks through every tenth lesson
```

## Licence and sources

OpenEtude is free for noncommercial use: learning, teaching, schools, charities and personal use. The software is under the
[PolyForm Noncommercial License 1.0.0](LICENSE); the guides, illustrations and icon under
[CC BY-NC-SA 4.0](LICENSE-CONTENT.txt). The instrument sounds come from other people and keep their own licence;
[LICENSES.md](LICENSES.md) lists what applies to what.

The references for the course material, and the sources of the music, videos, sounds and pictures, are on the
[About page](editions/home/web/guides/about.html).
