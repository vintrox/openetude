<!-- Made from editions/classroom/web/guides/admin.html by tools/guides.js: change that one. -->
For the admin
<h1>OpenEtude Classroom — Admin guide</h1>
<p>How to install OpenEtude for your school, set it up, keep it running and fix the problems people most often hit.</p>
<b>Contents</b>
<ol>
<li><a href="#overview">How it fits together</a></li>
<li><a href="#need">What you need</a></li>
<li><a href="#run">Choosing where it runs</a></li>
<li><a href="#install">Installing and starting it</a></li>
<li><a href="#setup">First-time set-up</a></li>
<li><a href="#panel">The server control panel</a></li>
<li><a href="#sso">Single sign-on</a></li>
<li><a href="#people">Adding teachers and students</a></li>
<li><a href="#manage">The admin page, day to day</a></li>
<li><a href="#backup">Backups, updates and moving</a></li>
<li><a href="#year">End of the school year</a></li>
<li><a href="#security">Security and privacy</a></li>
<li><a href="#trouble">Troubleshooting</a></li>
<li><a href="#about">About OpenEtude and its sources</a></li>
</ol>
<h2 id="overview">1. How it fits together</h2>
<p>OpenEtude is a small web server. It runs on one computer or server that you choose, and teachers and students open it in a web browser. There are three kinds of account:</p>
<table>
<tr><th>Account</th><th>What it can do</th></tr>
<tr><td>Admin (one)</td><td>Sets up the school and how people sign in, adds and removes accounts, moves students between classes and resets passwords (without single sign-on). It <b>cannot</b> open lessons or see anyone's progress.</td></tr>
<tr><td>Teacher</td><td>Has one or more named classes. For each class: an invite link, a weekly practice goal, the lessons students may use, and each student's weekly summary.</td></tr>
<tr><td>Student</td><td>Uses the lessons their teacher has made available, and sees only those.</td></tr>
</table>
<p>The server keeps every rule. Each browser receives only what its signed-in person may see, and every change is checked on the server.</p>
<h2 id="need">2. What you need</h2>
<ul>
<li><b>On Windows:</b> just the installer, <code>OpenEtude-Classroom-Windows.exe</code>. It includes everything, Python too. Needs 64-bit Windows 10 or 11, or Windows Server 2016 or later, and an administrator account.</li>
<li><b>On a Mac, Linux or Docker:</b> the OpenEtude Classroom zip, and <b>Python 3.9 or newer</b>, free from <a href="https://www.python.org/downloads/">python.org</a> (Docker already includes it). Nothing else needs installing.</li>
<li><b>A computer or server that stays on</b> while OpenEtude is in use: a Mac, a Windows PC, a Linux machine or a Docker host.</li>
<li><b>A fixed web address with HTTPS</b> (for example <code>https://music.your-school.org</code>) if people will sign in with school accounts, or use it from home. Browsers only allow the microphone on HTTPS pages.</li>
<li>For single sign-on: someone who can <b>register an app</b> with your Google Workspace or Microsoft 365. That takes about 10 minutes.</li>
</ul>
<h2 id="run">3. Choosing where it runs</h2>
<table>
<tr><th>Way to run it</th><th>Who can use it</th></tr>
<tr><td>Windows installer</td><td>Runs in the background whenever the PC is on, with Start-menu tools. During installation you choose <b>only this computer</b>, or <b>other computers too</b> (through your HTTPS reverse proxy, or the network). <b>Recommended on Windows.</b></td></tr>
<tr><td>Start OpenEtude Classroom</td><td>Only the computer it runs on. Good for trying it out.</td></tr>
<tr><td>… - school network</td><td>Devices on the same network, at <code>https://&lt;that computer&gt;:8791</code>. Each device shows a certificate warning once.</td></tr>
<tr><td>… - anywhere</td><td>Anyone with the link, through a free Cloudflare tunnel. The address <b>changes every time it starts</b>, so it can't be used with single sign-on. Needs <code>cloudflared</code>.</td></tr>
<tr><td>School server (Docker)</td><td>Your own web address behind your HTTPS reverse proxy. <b>Recommended for everyday use</b> and required for single sign-on.</td></tr>
</table>
<h2 id="install">4. Installing and starting it</h2>
<h3>On Windows (the installer)</h3>
<ol>
<li>Run <code>OpenEtude-Classroom-Windows.exe</code> as an administrator. The installer isn't code-signed yet, so Windows may say <b>Windows protected your PC</b>: choose <b>More info</b>, then <b>Run anyway</b>. If <b>Smart App Control</b> blocks it instead, that PC only runs signed programs and can't be told to make an exception: use another PC or a server.</li>
<li>Choose the folder (Program Files is usual), then <b>who will use it</b>: the port (8790 is usual) and either <b>Only this computer</b> or <b>Other computers too</b>. For the second, enter the web address people will use, such as <code>music.your-school.org</code>, and leave <b>Allow the port through Windows Firewall</b> ticked.</li>
<li>The last page shows the <b>set-up code</b>. Write it down, leave <b>Open the server control panel</b> ticked, and carry on with <a href="#setup">first-time set-up</a>.</li>
</ol>
<p>OpenEtude then runs in the background every time the PC starts, without anyone signing in. It runs as the limited <code>LOCAL SERVICE</code> account. Its data folder is <code>C:\ProgramData\OpenEtude Classroom</code>, which only administrators can open.</p>
<table>
<tr><th>Start menu → OpenEtude Classroom</th><th>What it does</th></tr>
<tr><td>OpenEtude Classroom</td><td>Opens it in the browser.</td></tr>
<tr><td>Show the set-up code</td><td>Until the school is set up.</td></tr>
<tr><td>Start / Stop OpenEtude, OpenEtude status</td><td>Controls the background task, and checks it's answering.</td></tr>
<tr><td>OpenEtude server log</td><td>What OpenEtude would print in its window: sign-in problems, errors.</td></tr>
<tr><td>Reset the admin password</td><td>For a lost admin password.</td></tr>
<tr><td>Admin guide, Teacher guide</td><td>These guides.</td></tr>
</table>
<p>These tools ask for administrator rights. <b>Upgrading:</b> run a newer installer; your choices, profiles and settings are kept. <b>Changing the port or who can use it:</b> run the installer again. <b>Uninstalling:</b> Settings → Apps → OpenEtude Classroom. It asks whether to delete the profiles too, and keeps them unless you say yes. For other computers, browsers only allow the microphone on HTTPS pages, so put OpenEtude behind your HTTPS web server (IIS with URL Rewrite, nginx or Caddy), forwarding to <code>http://&lt;this PC&gt;:8790</code>.</p>
<h3>On a computer, from the zip</h3>
<ol>
<li>Unzip the OpenEtude Classroom folder somewhere permanent (not Downloads).</li>
<li>Double-click the launcher for your choice above: <code>.command</code> on a Mac, <code>(Windows).bat</code> on Windows. The first time, a Mac may refuse to open it: choose <b>Done</b>, then <b>System Settings</b> → <b>Privacy &amp; Security</b> → <b>Open Anyway</b>.</li>
<li>A window opens and shows the address, then the browser opens the server control panel, which links to OpenEtude. <b>Leave that window open</b>: closing it stops OpenEtude.</li>
</ol>
<h3>On a school server</h3>
<p>Set your address in <code>docker-compose.yml</code> (<code>MUSIC_TUTOR_HOSTS</code>), then:</p>
<pre>docker compose up -d
docker compose logs openetude      # shows the set-up code the first time</pre>
<p>Put it behind your HTTPS reverse proxy, forwarding to port 8790. OpenEtude answers only to the addresses listed in <code>MUSIC_TUTOR_HOSTS</code>; requests for any other name are refused. Without Docker, put the same settings in <code>settings.json</code> and run <code>python3 manager.py</code>, which starts OpenEtude and its control panel:</p>
<pre>{"classroom": true, "port": 8790, "data": "data", "listen": "0.0.0.0", "hosts": ["music.your-school.org"]}</pre>
<h2 id="setup">5. First-time set-up</h2>
<p>When OpenEtude first starts, its window (or log) shows a <b>set-up code</b> such as <code>3E4F-6301</code>. Open OpenEtude in a browser and choose <b>Set up</b>. Seven short steps follow, and you can go back at any point:</p>
<ol>
<li><b>Start</b>: enter the set-up code.</li>
<li><b>Your school</b>: name, logo and colour. The logo must be a PNG, JPEG or WebP under 600 KB. They appear on the sign-in page and at the top of every page. The colour is used for buttons and links, a little lighter or darker where it would be hard to read (a dark blue is made lighter on a device set to dark), except for somebody who chose a colour theme with colours of its own on their profile page.</li>
<li><b>Admin account</b>: a username and a password of at least 8 characters. The admin always signs in with this password, even if single sign-on stops working. <b>Keep it safe</b>: it can't be reset from the sign-in screen (see <a href="#t-admin">Lost admin password</a>).</li>
<li><b>Sign-in</b>: the web address students will use, and your school's account service (see <a href="#sso">single sign-on</a>), or OpenEtude passwords only. <b>Check the connection</b> confirms that OpenEtude can reach the service. You can also limit sign-in to your school's email domains, and allow OpenEtude passwords alongside single sign-on.</li>
<li><b>Options</b>: a note for the sign-in page, the <b>support email</b> students are offered when they can't sign in, and whether teachers may send invite links.</li>
<li><b>Roster</b> (optional): paste or choose a CSV file of teachers and students (see <a href="#people">Adding people</a>).</li>
<li><b>Finish</b>: check the summary and finish. You arrive on the admin page.</li>
</ol>
<blockquote><b>Tip:</b> Before term starts, sign in once as a test teacher and once as a test student, so you know sign-in works end to end.</blockquote>
<h2 id="panel">6. The server control panel</h2>
<p>OpenEtude comes with a control panel for whoever looks after the server, at <b><code>localhost:8799</code></b> (type it into a browser) on the computer that runs it. The launchers and the Windows installer open it for you; on Windows it's also in the Start menu. Sign in with the <b>admin account</b>. Before set-up, use the set-up code.</p>
<table>
<tr><th>Page</th><th>What you can do</th></tr>
<tr><td>Overview</td><td>Whether OpenEtude is running and answering. <b>Start</b>, <b>Stop</b> and <b>Restart</b>. OpenEtude's CPU and memory and the computer's, each with a chart of the last few minutes, plus disk space, how many teachers, students and classes there are and how many people are signed in, and the server log (<b>Problems only</b> filters it). If OpenEtude stops unexpectedly, the panel starts it again, waiting longer each time if it keeps failing.</td></tr>
<tr><td>Accounts</td><td>Everyone, with search. Change a role or class, reset a password, delete, add a person, or import a roster CSV. These go through the same rules as the admin page in OpenEtude. With single sign-on set up, nobody resets teachers' or students' passwords in OpenEtude, neither the admin nor teachers: their passwords belong to your school's sign-in service.</td></tr>
<tr><td>Web address &amp; HTTPS</td><td>The web address people use (sent to single sign-on and used in invite links), the names OpenEtude answers to, whether other computers may reach it, and the port. Your <b>HTTPS certificate</b>: paste or choose the certificate (PEM, with any intermediate certificates) and its private key. The panel checks they belong together, shows who it's for and when it runs out, and warns 30 days before. Then OpenEtude serves HTTPS itself, with no reverse proxy needed. Here you can also allow opening the panel from other computers, which needs HTTPS.</td></tr>
<tr><td>Backups</td><td><b>Download a backup now</b>: one zip with profiles, progress, settings, the logo, the daily copies and the certificate. <b>Restore</b> from such a zip, roll back to one of the <b>last 14 days</b>, or go back to a restore point. A restore point is made automatically before every restore, roll-back and factory reset; the last ten are kept.</td></tr>
<tr><td>Advanced</td><td>Where the data is, the Python version and ports. <b>Factory reset</b>: deletes every account, all progress and the school and sign-in settings, and returns to set-up with a new code. The web address and certificate are kept, and a restore point is made first.</td></tr>
</table>
<blockquote><b>Tip:</b> Changing the port, the names or who can reach it restarts OpenEtude; people may need to reload the page. Single sign-on registrations must use the web address you set here.</blockquote>
<p>The panel is reachable from the server itself only, unless you allow other computers over HTTPS. Its pages carry a strict security policy, sign-in attempts are slowed down after 8 wrong tries, and a session lasts eight hours. The panel runs OpenEtude itself, so stopping the panel (or the Windows background task) stops OpenEtude too.</p>
<h2 id="sso">7. Single sign-on</h2>
<p>With single sign-on, people press <b>Sign in with Google</b> (or Microsoft) and use their school account. OpenEtude never sees their school password. They're matched to the roster by <b>email address</b>.</p>
<p><b>Try it before you rely on it:</b> this has been tested with a stand-in for these services, not yet with Google or Microsoft themselves. Sign in with one teacher's and one student's account before term starts, and keep a password for the admin.</p>
<p>The set-up page and <b>Sign-in settings</b> show the exact <b>redirect address</b> to register, for example <code>https://music.your-school.org/auth/google/callback</code>. It must match exactly, including <code>https</code> and any port.</p>
<h3>Google Workspace</h3>
<ol>
<li>Google Cloud Console → <b>APIs &amp; Services</b> → <b>OAuth consent screen</b>: set the user type to <b>Internal</b>.</li>
<li><b>Credentials</b> → <b>Create credentials</b> → <b>OAuth client ID</b> → <b>Web application</b>.</li>
<li>Add the redirect address under <b>Authorised redirect URIs</b>.</li>
<li>Copy the client ID and client secret into OpenEtude.</li>
</ol>
<h3>Microsoft 365</h3>
<ol>
<li>Microsoft Entra admin centre → <b>App registrations</b> → <b>New registration</b>.</li>
<li>Supported accounts: <b>this organisation only</b>. Redirect URI: platform <b>Web</b>, with the redirect address.</li>
<li><b>Certificates &amp; secrets</b> → <b>New client secret</b>. Copy its <b>value</b>, not its ID.</li>
<li>Copy the <b>Application (client) ID</b>, the secret and the <b>Directory (tenant) ID</b> into OpenEtude.</li>
</ol>
<b>Use your tenant ID</b>, not “organizations”. With your Directory (tenant) ID, only accounts from your school's Microsoft 365 can sign in. “organizations” accepts any organisation's accounts, so OpenEtude then matches people by their sign-in name (UPN) rather than the email field, which another organisation's administrators could fill in with anything. If your students' sign-in names aren't their email addresses, the tenant ID is the only setting that works.
<h3>Another OpenID Connect service</h3>
<p>Enter the name to show on the button, the issuer address (for example <code>https://login.your-district.org</code>), the client ID and the client secret.</p>
<b>Note:</b> Client secrets usually expire, often after 1 or 2 years. Put a reminder in your calendar to create a new one and paste it into <b>Sign-in settings</b> before it does.
<h2 id="people">8. Adding teachers and students</h2>
<h3>From a roster (CSV)</h3>
<p>Export a spreadsheet as CSV, with a first row naming the columns. Required: <code>name</code>, <code>email</code>, <code>role</code>, <code>teacher</code>. Optional: <code>class</code>, <code>username</code>, <code>password</code>, <code>courses</code>.</p>
<pre>name,email,role,teacher,class,courses
Tess Moreau,tess@your-school.org,teacher,,,
Sam Okafor,sam@your-school.org,student,tess@your-school.org,Grade 5 Violin,reading
Ava Lin,ava@your-school.org,student,tess@your-school.org,Grade 5 Violin,</pre>
<ul>
<li><code>role</code> is <code>student</code> or <code>teacher</code>. Teachers are always added first.</li>
<li><code>teacher</code> is the teacher's email or username. <code>class</code> is the class name: a new name creates the class for that teacher. If it's blank, the student goes in the teacher's first class.</li>
<li><code>courses</code> is optional. Teachers normally choose lessons themselves. If used, list course ids separated by <code>;</code>: reading, ear, theory, perform (preparing for an audition/performance), piano, guitar (acoustic), eguitar (electric guitar), violin, viola, cello, bass, flute, clarinet, oboe, bassoon, trumpet, horn, trombone, tuba, mallets, timpani, percussion.</li>
<li>Give a <code>password</code> only to people who will sign in with an OpenEtude password rather than a school account.</li>
<li>Importing again <b>updates</b> people already listed, matched by email, and adds new ones. Nobody is removed. Rows with problems are listed after the import, with their line numbers.</li>
</ul>
<p>Use <b>Import a roster</b> on the admin page at any time. It has a <b>Download a template</b> link.</p>
<h3>One at a time</h3>
<p><b>Add a teacher</b> on the admin page: first name, username, school email (for single sign-on) and/or a password.</p>
<h3>Invite links</h3>
<p>If invite links are on, each teacher's class has its own link. A student who opens it and signs in joins that class, even if they aren't on the roster. With <b>allowed email domains</b> set, only school accounts can join this way. Turn invite links off under <b>Sign-in settings</b> if you'd rather everyone came from the roster.</p>
<h2 id="manage">9. The admin page, day to day</h2>
<table>
<tr><th>Section</th><th>What it's for</th></tr>
<tr><td>Accounts table</td><td>Everyone, with type, class and creation date. Change <b>Type</b> (learner ↔ teacher) or <b>Class</b> (moves a student, who gets that class's lessons). <b>Reset password</b> works for OpenEtude passwords only, and only when single sign-on isn't set up. With single sign-on, teachers and students show “school account” and their passwords are reset by your school's IT. The admin account can always change its own password. <b>Delete</b> removes a profile and its progress. Use the search box to find someone, and <b>↻ Refresh</b> to see recent changes.</td></tr>
<tr><td>Add a teacher</td><td>Creates a teacher account directly.</td></tr>
<tr><td>Import a roster</td><td>Adds or updates people from CSV.</td></tr>
<tr><td>School settings</td><td>Name, logo, colour, sign-in note and support email.</td></tr>
<tr><td>Sign-in settings</td><td>Web address, sign-in services, client secrets (leave blank to keep the saved one), email domains, OpenEtude passwords on or off, invite links on or off.</td></tr>
<tr><td>Password settings</td><td><b>Attempts:</b> how many wrong passwords may come from one internet address in five minutes (8, unless you change it), and how many new accounts (5). In many schools, a whole class shares one address. Higher numbers then keep a few typing mistakes from locking out everybody else, and let a whole class join at once. They also make it easier to guess passwords, so set them only as high as you need. <b>Complexity:</b> whether a new password needs uppercase and lowercase letters, a number or a symbol (none of them, unless you ask for it). <b>Minimum length:</b> 6 characters, or up to 64. Complexity and length count for new passwords. Passwords that people already have keep working until they're changed.</td></tr>
</table>
<p>Deleting a teacher doesn't delete their students. The students leave the class and get every course again; move them to another teacher's class afterwards.</p>
<h2 id="backup">10. Backups, updates and moving</h2>
<h3>What's in the data folder</h3>
<table>
<tr><td>profiles.json</td><td>Every account.</td></tr>
<tr><td>progress/</td><td>Everybody's progress, a file for each person. It belongs to profiles.json: always copy or move the two together.</td></tr>
<tr><td>backups/</td><td>A dated copy from each of the last 14 days. Each is one file with every account and all progress.</td></tr>
<tr><td>classroom-settings.json</td><td>School and sign-in settings, <b>including client secrets</b>. Protect it like a password.</td></tr>
<tr><td>sessions.json</td><td>Who is currently signed in. Deleting it signs everyone out.</td></tr>
<tr><td>server-config.json</td><td>The control panel's settings: port, web address names, HTTPS.</td></tr>
<tr><td>tls/</td><td>Your HTTPS certificate and its <b>private key</b>, if you added one.</td></tr>
<tr><td>restore-points/</td><td>Full copies made before each restore, roll-back and factory reset.</td></tr>
<tr><td>server.log</td><td>The server log, also shown in the control panel.</td></tr>
<tr><td>school-logo.*</td><td>Your logo.</td></tr>
</table>
<p>The quickest backup is the control panel's <b>Download a backup now</b>. For regular backups, <b>back up the whole data folder</b>, for example with your normal server backups. With the Windows installer it's <code>C:\ProgramData\OpenEtude Classroom</code>; on Docker it's the <code>openetude-data</code> volume.</p>
<h3>Restoring from a backup</h3>
<p>In the control panel: <b>Backups</b> → roll back to a day, or restore a downloaded backup. By hand:</p>
<ol><li>Stop OpenEtude.</li><li>Copy <code>data/backups/profiles-YYYY-MM-DD.json</code> over <code>data/profiles.json</code> (Windows installer: in <code>C:\ProgramData\OpenEtude Classroom</code>).</li><li>Start it again. It gives everybody's progress a file of its own again. Changes made since that day are lost.</li></ol>
<p>If one person's file in <code>progress/</code> is damaged or missing, OpenEtude puts it back from the newest daily copy that has it, and says so in the server log. If none has it, that person can't save until it is put right, and the log says how. Nobody else is affected.</p>
<h3>Updating to a newer version</h3>
<p><b>Windows installer:</b> run the newer installer over the old one. <b>From the zip:</b> stop OpenEtude, replace every file <b>except</b> the <code>data</code> folder and <code>settings.json</code> (if you changed it), then start it again. Accounts and progress are kept either way.</p>
<p><b>Which release you have:</b> the number is at the bottom of the admin page and of teachers' profile pages, on the control panel's Overview, and on Windows under Settings → Apps. Students don't see it, and neither does anyone who hasn't signed in. If the page you downloaded OpenEtude from has a higher number, there is an update. You also need the number to report a problem there.</p>
<h3>Moving to another computer</h3>
<p>Copy the whole folder, including <code>data</code>, to the new machine and start it there. If the web address changes, update it under <b>Sign-in settings</b> and in your sign-in service's redirect addresses.</p>
<h2 id="year">11. End of the school year</h2>
<ul>
<li>Teachers can delete their own students' profiles with <b>Delete all student profiles</b> on each class page, and delete empty classes.</li>
<li>For a fresh start, import next year's roster. Returning students keep their progress, matched by email, and move to the classes named in the new roster.</li>
<li>Check that your client secrets aren't about to expire.</li>
</ul>
<h2 id="security">12. Security and privacy</h2>
<ul>
<li><b>Stored:</b> each person's first name, username, a random ID, school email (if used), lesson grades, practice times, what they miss most, the questions and answers of their last 30 tests and of unfinished ones, music they wrote or brought along, examples they kept with “The app got that wrong” (what was asked and heard, and the microphone's name), and the colours and accessibility settings they chose, if any (high contrast, larger text, easier reading, colours for colour blindness). For students, also which lesson they last practised, when they last saved, and up to ten notes for their teacher about saves that didn't fit the time that had passed or the tests taken (numbers and lesson names only). For OpenEtude passwords, only a salted hash (PBKDF2), never the password itself. No recordings are kept, and nothing of this is sent to the makers of OpenEtude: it stays on the computer that runs your copy. While it runs, the server also knows who is practising at that moment; only their own teacher sees it.</li>
<li><b>What teachers see:</b> when their students are practising, which lesson they're on, what they miss, and their answers in a test as they give them. Students are told so before every test and in their guide. If your school has a privacy notice, check that it covers this. The colours and accessibility settings somebody chose are kept with their progress, but teachers aren't sent them.</li>
<li><b>Checked on the server:</b> students see and save only their own progress; teachers see only their own classes; the admin sees nobody's progress. Sessions use secure cookies (HttpOnly, SameSite, and Secure over HTTPS). Changing your own password signs you out on your other devices.</li>
<li><b>Guessing is slowed down:</b> after 8 wrong passwords or set-up codes from one address in five minutes, that address waits. You can set another number under <b>Password settings</b> on the admin page. After 10 wrong passwords for one account from anywhere, that account waits five minutes too, even with the right password (school-account sign-in isn't affected). Behind your reverse proxy, the visitor's address is taken from the last entry of <code>X-Forwarded-For</code>, the one your proxy adds.</li>
<li><b>In the browser:</b> every page carries a Content-Security-Policy that only lets scripts load from OpenEtude itself (none inline), only frames YouTube's privacy-enhanced player, and stops other sites framing OpenEtude. Names, class names and saved progress are escaped or turned into plain numbers before they're shown. Folders are not listed, and files are served with <code>nosniff</code>.</li>
<li><b>Single sign-on</b> uses OpenID Connect's authorization-code flow with PKCE. Every ID token's <b>signature is checked</b> against the keys your account service publishes (RS256 or ES256, as Google and Microsoft use; the keys are cached for an hour and re-read when the service rotates them). Its issuer, audience, expiry and nonce are checked too, and unsigned tokens are refused. A sign-in only completes in the browser that started it, so a half-finished sign-in link can't be passed to someone else.</li>
<li><b>Not included:</b> two-factor sign-in for OpenEtude passwords (use single sign-on for that), audit logs, or encryption of the data folder. Protect the machine it runs on and its backups.</li>
<li><b>Use HTTPS</b> for anything beyond one computer.</li>
<li><b>Teachers' own video choices:</b> when a teacher replaces a lesson's video, the server asks YouTube's public oEmbed service (<code>www.youtube.com/oembed</code>) whether that video exists and may play inside other sites, and for its title. Only the video's address is sent. If the server can't reach YouTube, the video is saved without a title.</li>
<li>Lesson videos play in the page through YouTube's <b>privacy-enhanced player</b> (youtube-nocookie.com). Nothing is loaded from YouTube until a student presses play; then <a href="https://www.youtube.com/t/terms">YouTube's terms</a> and <a href="https://policies.google.com/privacy">Google's privacy policy</a> apply. If your copy has a web address of its own and is meant mainly for children, YouTube asks you to <a href="https://support.google.com/youtube/answer/171780">declare the address as directed at children</a>, so that no personal advertising is shown.</li>
<li>About one lesson in three comes <b>without a video</b>. Students are not sent to look for one; a teacher can choose one for their class.</li>
<li><b>Chromebooks:</b> managed Chromebooks may need the microphone allowed for OpenEtude's address in your Google Admin console (Devices → Chrome → Settings → Users &amp; browsers → Content → <b>Audio input allowed URLs</b>: add OpenEtude's address).</li>
</ul>
<h2 id="trouble">13. Troubleshooting</h2>
<h3>Starting up</h3>
<table>
<tr><th>Problem</th><th>What to do</th></tr>
<tr><td>“OpenEtude needs Python 3”, or “python is not recognized”</td><td>Install Python 3 from python.org. On Windows, tick <b>Add python.exe to PATH</b>, then open a new window.</td></tr>
<tr><td>Mac: the .command file won't open (“unidentified developer”)</td><td>Choose <b>Done</b>, then <b>System Settings</b> → <b>Privacy &amp; Security</b> → <b>Open Anyway</b>, within about an hour. This is only needed the first time.</td></tr>
<tr><td>“Address already in use” when starting</td><td>Another copy is already running, perhaps in another window, or another program uses the port. Close the other copy, or change <code>"port"</code> in <code>settings.json</code>.</td></tr>
<tr><td>“OpenEtude has not started: settings.json could not be read”</td><td>There's a typing mistake in <code>settings.json</code>, often a missing comma or quotation mark. Correct it and start OpenEtude again. Nothing was changed.</td></tr>
<tr><td>“The data folder … belongs to the home edition”, or a backup “is from the home edition”</td><td>OpenEtude Classroom and OpenEtude Home are separate apps, and their data can't be mixed. Give OpenEtude Classroom a data folder of its own, or choose a backup made by it. Nothing was changed.</td></tr>
<tr><td>Can't find the set-up code</td><td>It's in the window where OpenEtude is running. If it was installed on Windows: Start menu → <b>Show the set-up code</b>. On Docker: <code>docker compose logs openetude</code>. It's shown only until set-up is finished.</td></tr>
<tr><td>The control panel doesn't open</td><td>It only opens on the computer running OpenEtude, at <code>http://localhost:8799</code> (or <code>https://</code> once you've added a certificate). If another program uses port 8799, the server log or window says so. Lost the admin password? See <a href="#t-admin">Lost admin password</a>.</td></tr>
<tr><td>Browsers warn about the certificate</td><td>The certificate must be for the exact web address people use, and include the intermediate certificates (paste them after your certificate). The control panel shows the names it covers and warns if they don't match. A self-signed certificate always warns.</td></tr>
<tr><td>Windows: installed, but the page doesn't open</td><td>Start menu → <b>OpenEtude status</b>. If the task isn't running, choose <b>Start OpenEtude</b>, then check <b>OpenEtude server log</b>: a message such as “address already in use” means another program has that port, so run the installer again and choose another port.</td></tr>
<tr><td>Nobody can reach it</td><td>Is the OpenEtude window still open, or the container running? On a server, check that the proxy forwards to port 8790 and that your address is listed in <code>MUSIC_TUTOR_HOSTS</code> (or <code>"hosts"</code>).</td></tr>
<tr><td>“OpenEtude didn't finish loading”</td><td>A file failed to download, usually on a weak connection. <b>Try again</b> fixes it. If it keeps happening, check the server window for errors.</td></tr>
</table>
<h3>Signing in</h3>
<table>
<tr><th>Problem</th><th>What to do</th></tr>
<tr><td>Student sees “Account not found”</td><td>Their school email isn't on the roster, or is spelled differently. Find them on the admin page (or add them), and check the email matches exactly. If email domains are limited, check theirs is listed.</td></tr>
<tr><td>Google says “redirect_uri_mismatch”; Microsoft says the reply URL doesn't match</td><td>The redirect address registered with the service must match exactly the one shown in <b>Sign-in settings</b>, including <code>https://</code>, the address and the port. Also check that the web address in Sign-in settings is the one people actually use.</td></tr>
<tr><td>“The sign-in service could not be reached”</td><td>The server can't reach Google or Microsoft: check its internet access and firewall. On a Mac using Python from python.org, run <b>Install Certificates.command</b> in the Python folder once. <b>Check the connection</b> in Sign-in settings tests this.</td></tr>
<tr><td>“The sign-in could not be checked”</td><td>The client ID, tenant or issuer doesn't match the service that answered. Re-copy them; for Microsoft, use the Directory (tenant) ID.</td></tr>
<tr><td>Sign-in stopped working for everyone one day</td><td>The client secret has probably expired. Create a new one and paste it into <b>Sign-in settings</b>. The admin can still sign in with its password.</td></tr>
<tr><td>Someone forgot their OpenEtude password</td><td>With single sign-on set up, your school's IT resets it in the school's sign-in service; OpenEtude has no reset then. Without single sign-on, their teacher can reset it on the class page, or you can on the admin page or in the control panel.</td></tr>
<tr><td>“Too many wrong passwords” or “Too many new profiles from here”</td><td>Wait five minutes and try again. If it happens often because a whole class shares one internet address, set higher numbers under <b>Password settings</b> on the admin page.</td></tr>
<tr id="t-admin"><td>Lost admin password</td><td>Stop OpenEtude. On that computer run <code>python3 server.py --reset-admin</code> (Windows installer: Start menu → <b>Reset the admin password</b>; zip on Windows: <code>py server.py --reset-admin</code>; Docker: <code>docker compose exec openetude python server.py --reset-admin</code>, with OpenEtude running) and choose a new one.</td></tr>
</table>
<h3>Using it</h3>
<table>
<tr><th>Problem</th><th>What to do</th></tr>
<tr><td>Teacher's invite link starts with <code>localhost</code></td><td>The teacher has OpenEtude open at the server's own address. They should open it at the school's web address and copy the link again.</td></tr>
<tr><td>A student sees no lessons, or not the ones expected</td><td>The teacher chooses lessons for each class and student on the class page. Students see only lessons open to them: in a course without chosen lessons, the next lesson appears when the previous one is passed.</td></tr>
<tr><td>The microphone doesn't work</td><td>Browsers allow the microphone only on HTTPS pages, or on the computer running OpenEtude itself. The student must also allow microphone access when asked.</td></tr>
<tr><td>A student's progress is missing</td><td>Progress made offline is kept on that device and sent when it reconnects. It then appears on the teacher's page by itself. If something was really lost, restore from <code>data/backups</code>.</td></tr>
<tr><td>Logo rejected</td><td>Use a PNG, JPEG or WebP under 600 KB. SVG isn't accepted, because it can contain scripts.</td></tr>
<tr><td>Videos don't play at school</td><td>Lesson videos play inside OpenEtude using YouTube's privacy-enhanced player. Your web filter must allow <code>www.youtube-nocookie.com</code>, <code>www.youtube.com</code>, <code>*.googlevideo.com</code> and <code>*.ytimg.com</code>. Nothing is loaded from YouTube until a student presses play. Lessons work without the videos.</td></tr>
</table>
<h2 id="about">14. About OpenEtude and its sources</h2>
<p>The <a href="about.md">About page</a> lists the references for the course material, and tells you where the music, videos, sounds and pictures come from. It also explains the <a href="about.md#steps">ten steps</a> that the upper units mention.</p>
<p>OpenEtude Classroom · Admin guide. See also the <a href="teacher.md">teacher guide</a> and the <a href="student.md">student guide</a>.</p>
