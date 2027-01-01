# OpenEtude Classroom

OpenEtude teaches reading sheet music, music theory, piano, acoustic and electric guitar and the orchestral instruments: 1,504
lessons, each with practice and a graded test. It listens through the microphone (or a USB
MIDI keyboard) as students play.

This classroom copy adds classes and school accounts:

- **Sign-in with the school's accounts** (single sign-on): Google, Microsoft, or any OpenID Connect service, with
  OpenEtude passwords as an option for schools without one.
- **A roster:** the people who may sign in are imported from a CSV file at set-up, or added later. A school account
  not on the roster is turned away. Teachers can also send **invite links** that add a student to their class.
- Each teacher has one or more **named classes** (for example *Grade 5 Violin* and *Theory Club*). For each class
  they set the **weekly practice goal** and choose **which lessons** its students may use, for example sheet music
  only. Students cannot change their own lessons. Teachers see each student's **weekly practice summary**, move
  students between their classes, reset OpenEtude passwords, and **delete** profiles at the end of term.
  They can also replace any lesson's video with one they prefer, for one class or all of theirs.
- One **admin** account manages accounts and sign-in settings and nothing else. It cannot open lessons or see
  anyone's progress.
- **On Windows, use the installer** (`OpenEtude-Classroom-Windows.exe`, from
  https://github.com/vintrox/openetude) instead of this folder: it bundles
  Python, runs OpenEtude in the background from start-up, and adds Start-menu tools and an uninstaller.
- **It is an app of its own,** separate from OpenEtude Home. Each needs its own folder and its own data; OpenEtude
  refuses to open the other edition's data folder or backups.
- **The server enforces all of this.** Each browser receives only what its signed-in person may see, and every
  change is checked on the server.

**Guides:** there is an [admin guide](editions/classroom/web/guides/admin.html) (setting up, managing and troubleshooting),
a [teacher guide](editions/classroom/web/guides/teacher.html) and a [student guide](editions/classroom/web/guides/student.html). They open in any browser and print
cleanly. Inside the app, **Help** opens the guide for the person signed in, and the admin page links to all three.

Everything runs on a computer you choose. Nothing is sent anywhere else, apart from the sign-in service you choose,
the optional internet tunnel described below, and the YouTube videos that lessons link to.

---

## What you need

- **Python 3.9 or newer** (free): https://www.python.org/downloads/. On Windows, tick **"Add python.exe to PATH"** while
  installing.
- A computer that stays on while OpenEtude is in use. Any recent Mac, Windows PC or Linux machine will do.
- Students use any up-to-date browser (Chrome, Edge, Safari, Firefox) on a computer, tablet or phone.

Profiles and progress are kept in the **data** folder next to these files. Back it up. The server also keeps a
dated copy of the profiles file each day for 14 days, in `data/backups`.

## Choose how students reach it

| Launcher | Who can use it | Notes |
|---|---|---|
| **Start OpenEtude Classroom** | this computer only | for trying it out |
| **… - school network** | devices on the same network | each device shows a certificate warning once: continue. |
| **… - anywhere** | anyone with the link, from anywhere | for trying it out, not for everyday use with students: everything passes through Cloudflare, and the web address changes every time it starts. It needs Cloudflare's program `cloudflared`; if it isn't there, the launcher offers to fetch it. |
| **Dockerfile** | your school's own web address | for IT staff; see *On a school server* below. Best for everyday use. |

Double-click the launcher for your computer: `.command` on a Mac, `(Windows).bat` on Windows. Leave its window open
while OpenEtude is in use.

The first time, a Mac may refuse to open a `.command` file: click **Done**, then **System Settings → Privacy & Security → Open Anyway**.

## The server control panel

Every launcher (and the Docker image, and the Windows installer) starts the **server control panel** at
**http://localhost:8799** and opens it in the browser. Sign in with the OpenEtude admin account (before set-up,
with the set-up code). From there you can:

- **start, stop and restart** OpenEtude (it is also restarted automatically if it ever stops unexpectedly), and
  read its log;
- see **CPU, memory and disk** use;
- **manage accounts**: add, import, change roles and classes, reset passwords, delete;
- set the **web address**, port and who can reach it, and install your school's **HTTPS certificate** (PEM);
- **download a backup**, restore one, roll back to any of the last 14 days, or **factory-reset**.

The panel only opens on the computer running OpenEtude, unless you allow other computers (which needs HTTPS).

## First-time setup

1. Start OpenEtude. Its window shows a **set-up code**. On a server, the code is in the log.
2. Open the app and choose **Set up**. It walks through seven short steps:
   1. the code;
   2. **your school**: name, logo (PNG, JPEG or WebP) and colour, shown on the sign-in page and at the top of
      every page;
   3. the **admin** account, which always signs in with its password, even if single sign-on stops working;
   4. **how people sign in**: your school's account service, with a button to check that OpenEtude can reach it
      (see below);
   5. **options**: a note for the sign-in page, the **support email** offered to anyone who cannot sign in, and
      whether teachers may send invite links;
   6. optionally, your **roster** CSV;
   7. a summary to check before finishing.
3. Teachers and students sign in with the button for your school's accounts, or with the username and password on
   the roster. Each teacher's **My classes** page (at the top of the page) lists their classes and creates new ones.
   Each class's page has:
   - its **name**;
   - its **invite link**;
   - its **weekly practice goal**;
   - the **lessons available**, for the whole class or one student: whole courses, or particular lessons within a
     course (for example sheet music lessons 1, 2 and 5). Chosen lessons are all open straight away; in a course
     without chosen lessons, each lesson opens when the one before it is passed. Students only ever see the lessons
     open to them;
   - its **student roster**, with each student's weekly summary, Move to another class, password reset and
     **Delete profile**;
   - **Delete all student profiles** for the end of term, and Delete this class once it is empty.

The admin page has **School settings**, **Import a roster**, **Sign-in settings** and **Add a teacher** for later
changes.

### Single sign-on

Sign-in needs a **fixed web address**, such as `https://music.your-school.org`. A temporary trycloudflare.com
address will not do, because it changes. Your IT administrator registers OpenEtude once with the school's
account service, as a web application, and copies two values into **Sign-in settings**: a client ID and a client
secret. The settings page shows the exact **redirect address** to register, for example
`https://music.your-school.org/auth/google/callback`.

- **Google Workspace:** Google Cloud Console → APIs & Services → Credentials → *Create credentials → OAuth client ID*
  (Web application). Set the OAuth consent screen to *Internal*.
- **Microsoft 365:** Microsoft Entra admin centre → App registrations → *New registration* (Web platform). Add a
  client secret under *Certificates & secrets*. Put your tenant (directory) ID in the settings.
- **Another service:** its issuer address, client ID and client secret.

People are matched to the roster by **email address**. Optionally, list your school's email domains so that no
other accounts are accepted. On a Mac using Python from python.org, run *Install Certificates.command* (in the
Python folder) once, so that OpenEtude can make secure connections to the sign-in service.

### The roster (CSV)

The first row names the columns: `name, email, role, teacher`, and optionally `class, username, password, courses`.

```
name,email,role,teacher,class,courses
Tess Moreau,tess@your-school.org,teacher,,,
Sam Okafor,sam@your-school.org,student,tess@your-school.org,Grade 5 Violin,reading;theory
```

- `class` is the class's name. It is created for that teacher if it is new. If it is blank, the student goes into
  the teacher's first class, or into a new class called "My class".

- `role` is `student` or `teacher`.
- `teacher` is the teacher's email or username.
- `courses` lists course ids separated by `;`. Leave it empty for every course. The ids are: reading, theory, ear,
  perform, piano, guitar (acoustic), eguitar (electric guitar), violin, viola, cello, bass, flute, clarinet, oboe, bassoon, trumpet, horn, trombone, tuba,
  mallets, timpani, percussion.
- Give a `password` to anyone who will sign in with an OpenEtude password rather than a school account.
- Importing again updates the people already listed.

## On a school server

The app is a small Python web server with no other dependencies. To run it at your own web address, for example
`https://music.your-school.org`:

```bash
docker build -t openetude-classroom .
docker run -d --name openetude -p 8790:8790 -p 127.0.0.1:8799:8799 -v openetude-data:/app/data \
           -e MUSIC_TUTOR_HOSTS=music.your-school.org openetude-classroom
```

Or edit the address in `docker-compose.yml` and run `docker compose up -d`.

- **Put it behind your HTTPS reverse proxy.** Browsers only allow the microphone on https pages.
- `MUSIC_TUTOR_HOSTS` lists the web addresses it answers to, comma-separated. Requests addressed to any other name
  are refused.
- The control panel is at http://localhost:8799 on the Docker host only.
- Without Docker, set the same things in `settings.json`, then run `python3 manager.py` (the control panel, which
  runs OpenEtude):

  ```json
  {"classroom": true, "port": 8790, "data": "data", "listen": "0.0.0.0", "hosts": ["music.your-school.org"]}
  ```

- Back up the whole `data` volume or folder. It holds the accounts (`profiles.json`), everybody's progress (`progress/`, a file
  for each person) and a daily copy of both in one file (`backups/`).

## Security and privacy — please read

OpenEtude was written as a practice tool, not as a school information system. What it does and does not do:

- **Stored data:** each person's first name, username, and school email (if used), and their progress: lesson grades,
  practice times, what they miss, the questions and answers of their last 30 tests, music they wrote, and the colours and
  accessibility settings they chose. For people who use an OpenEtude password, it also stores a salted PBKDF2 hash of
  that password. It holds no recordings, and never stores or sees school-account passwords. The full list, for your
  privacy notice, is in the admin guide under *Security and privacy*. The makers of OpenEtude receive none of it.
- **Server-side checks.** Sessions are HttpOnly, SameSite cookies.
  - Students receive and save only their own progress.
  - Teachers see and manage only their own students.
  - The admin manages accounts and sees nobody's progress.
  - Password hashes are never sent to a browser.
  - Repeated wrong *OpenEtude* passwords (the admin's, or for schools using passwords) are slowed down. School
    accounts are protected by the school's own sign-in service.
  - The single sign-on reply's issuer, audience, expiry and one-time value are checked, and the PKCE code verifier
    is used.
- **What it does not have:** two-factor sign-in for OpenEtude passwords (use single sign-on for that), audit logs,
  or encryption of the data folder. Protect the computer or server it runs on, and its backups.
- **Use HTTPS** for anything beyond one computer. The *anywhere* launcher and a school server behind HTTPS provide
  it; the *school network* launcher uses a self-made certificate.
- **Videos:** about two lessons in three have a YouTube video, which plays in the page through YouTube's
  privacy-enhanced player. YouTube's own terms apply.

The code has been tested with a simulated sign-in service, not yet with Google or Microsoft themselves. Try a
teacher account and a student account before term starts.

## Recovering the admin account

On the computer (or in the container) running OpenEtude, stop it, then run:

```bash
python3 server.py --reset-admin
```

(`py server.py --reset-admin` on Windows; in Docker, `docker exec -it openetude python server.py 8799 --reset-admin`.)
It asks for a new admin password. Nobody else is affected.

## Updating to a newer copy

Replace every file **except** the `data` folder (and `settings.json`, if you changed it). Profiles and progress are
kept.

Which release you are running is shown at the bottom of the admin page, on the control panel's Overview, and in the window
OpenEtude runs in. If the page you downloaded it from has a higher number, there is an update. You also need the number to
report a problem there.

## Credits

The pictures were made for OpenEtude and the instrument sounds are free recordings of real instruments. How they were made
and their licences are listed in `photos/CREDITS.txt` and `samples/CREDITS.txt`. Keep those files with any copy you pass on.
