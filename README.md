# OpenEtude

**Learn a musical instrument, free, for everyone.**

OpenEtude is a free music tutor that runs in your web browser. It teaches reading sheet music, music theory, listening,
piano, guitar and the instruments of the orchestra: 1,504 lessons, from the first note to preparing an audition, each with
practice and a graded test. As you play, it listens through the microphone (or a USB MIDI keyboard) and tells you how you did.

## Download

There are two apps with the same lessons. **OpenEtude Home** is for you and your family.
**OpenEtude Classroom** is for schools: teachers, classes, weekly goals and the school's own sign-in. Not sure? Take Home. Both are in English.

OpenEtude Home asks whether one person or several will use it. For one person there are no accounts: it simply opens on that
computer, and on your phone or tablet through a private link. With several, each person creates their own account, with a username and a password. Profiles stay on the computer that runs
OpenEtude: you don't sign up with anybody, and no email address is needed.

| Your computer | OpenEtude Home | OpenEtude Classroom |
| --- | --- | --- |
| **Windows** 10 or 11 | [**Download the installer**](https://github.com/vintrox/openetude/releases/download/home/OpenEtude-Home-Windows.exe) | [**Download the installer**](https://github.com/vintrox/openetude/releases/download/classroom/OpenEtude-Classroom-Windows.exe) |
| **Mac** with macOS 12 or newer | [**Download the app**](https://github.com/vintrox/openetude/releases/download/home/OpenEtude-Home-Mac.dmg) | [Download the zip](https://github.com/vintrox/openetude/releases/download/classroom/OpenEtude-Classroom.zip) (needs Python 3.9 or newer) |
| **Linux**, or a school's server | [Download the zip](https://github.com/vintrox/openetude/releases/download/home/OpenEtude-Home.zip) (needs Python 3.9 or newer) | [Download the zip](https://github.com/vintrox/openetude/releases/download/classroom/OpenEtude-Classroom.zip) (Python 3.9 or newer, or Docker) |

Phones, tablets and Chromebooks need no download: they open OpenEtude in their browser, from a computer that runs it. In Home
you switch that on under "Phones, backups and settings": for a tablet beside your instrument, or with **Allow remote
connectivity** for anywhere away from home. That one uses a Cloudflare tunnel to connect to your system (their
[privacy policy](https://www.cloudflare.com/privacypolicy/)). It is off unless you allow it, and the installer asks.

**To update,** run the newer installer, or drag the newer app onto Applications: profiles and progress stay. With a zip,
replace everything **except the `data` folder**, because that is where profiles and progress are.
What's new is in the [change log](CHANGELOG.md).

### The first time you open it

OpenEtude isn't registered with Microsoft or Apple yet, so your computer asks whether you trust it.

- **Windows:** if your browser hesitates to keep the file, choose **Keep**. At "Windows protected your PC", click **More
  info**, then **Run anyway**. Some newer Windows 11 PCs have
  **Smart App Control** switched on. It blocks every program that isn't registered, without exceptions, so OpenEtude can't
  be installed there yet.
- **Mac:** open the download, drag **OpenEtude Home** onto **Applications**, and open it from there. When your Mac says that
  it couldn't verify the app, click **Done**. Then open **System Settings → Privacy & Security**, scroll down to Security, and
  click **Open Anyway** (the button is there for about an hour after you tried). On macOS 12 it is in **System Preferences →
  Security & Privacy → General**.

GitHub builds every download from the source on this page. Before one appears here, the Windows installers are installed
and tried on Windows, and the Mac app on a Mac. [This is how](.github/workflows/release.yml).

## What's in it

<img src=".github/practice.png" width="720" alt="A practice page: the first phrase of Ode to Joy with finger numbers, a keyboard, and buttons to start, listen first, choose the tempo and turn on the microphone">

- **Instruments:** piano, acoustic and electric guitar, violin, viola, cello, double bass, flute, oboe, clarinet, bassoon,
  trumpet, French horn, trombone, tuba, mallet percussion, timpani and snare drum.
- **Reading and theory:** notes and rhythms in treble, bass, alto and tenor clefs, then intervals, scales, keys, chords and
  harmony; ear training; and a course on preparing for an audition or a performance.
- **Practice tools:** a tuner, metronome, recording and playback, a weekly practice goal, "Today's plan", and
  "My music" for writing and keeping your own music.
- **Every piece played for you first:** the note that sounds lights up in the music, and a picture shows how to play it.
- **Lesson videos:** about half of the lessons have a YouTube video that goes with them. A video of a tune has the same notes as
  the lesson.
- **No internet needed** once it is installed, except for the videos. In a browser it can also be installed like an app, on
  Chromebooks, Windows, Mac, Android, iPhone and iPad.
- **In Home:** a placement test, for people who play already.
- **In Classroom:** teachers, classes, weekly goals, choosing which lessons a class uses, and sign-in with the school's
  Google, Microsoft or other accounts (tested with a stand-in so far, not yet with Google or Microsoft themselves).

**How well it hears you** depends on your instrument, the room and the microphone. The listening features (notes, chords,
timing, intonation, tuners) were mostly tested with recorded and computer-made sounds, so begin with the one-minute set-up
check: in the app, under **Input**.

## Your data stays with you

OpenEtude runs on a computer you choose: your own, or your school's. Profiles and progress are saved there, and the makers
of OpenEtude receive nothing. Something leaves that computer only if you play a lesson video (YouTube), allow remote
connectivity in OpenEtude Home (what you do at that address, passwords too, then passes through Cloudflare's tunnel), set
up account emails or, in Classroom, use your school's sign-in service.

## Guides

- **Home:** the [guide](guides/home.md). In the app, **Help** opens it.
- **Classroom:** for the [admin](guides/admin.md) (read this one first: it covers where to run it,
  installing, single sign-on, rosters, backups and the end of the school year), for
  [teachers](guides/teacher.md) and for [students](guides/student.md).

## Something doesn't work?

[Report a problem](https://github.com/vintrox/openetude/issues/new/choose). You need a free GitHub account, and everybody can
read what you write. Every report is read, but not every one gets an answer.

**Found a security hole?** Please [report it privately](https://github.com/vintrox/openetude/security/advisories/new), never in
a public report. Only the maintainer sees it.

Suggestions and changes to the code aren't taken here.

## Run it from the source

To run OpenEtude from this source you need **Python 3.9 or newer** and a current Chrome, Edge or Safari. Click **Code → Download ZIP** (or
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
[CC BY-NC-SA 4.0](LICENSE-CONTENT.txt). The instrument sounds and the music by others keep their own licences;
[LICENSES.md](LICENSES.md) lists what applies to what.

The references for the course material, and the sources of the music, videos, sounds and pictures, are on the
[About page](guides/about.md).
