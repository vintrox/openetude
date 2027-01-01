// Track 3: guitar, in two courses of 15 units each (lessons-expand.js makes three lessons of each unit): acoustic (guitar) and electric (eguitar).
// The strings, the frets and most of the notes are the same on both, so a unit that both courses teach is written once, with E (true for the
// electric guitar) where they differ. The orders are at the end: ACOUSTIC and ELECTRIC. Notes are written string:fret, e.g. "6:3" = string 6, fret 3.
(() => {
function course(track) {
  const E = track === 'eguitar', { q, pick, gn, fig } = C, { meet, compare, tune, steps, table } = TEACH;
  const P = (title, notes, prompt, extra) => C.playG(title, notes, prompt, extra, track), CH = (name, shape, prompt) => C.chordG(name, shape, prompt, track), ST = (title, list, prompt) => C.strumG(title, list, prompt, track);
  const PIC = (key, caption, w) => PHOTOS.photo((E ? 'e:' : '') + key, caption, w), ILL = (name, caption, w) => PHOTOS.illFigs((E ? 'e' : '') + name, caption, w);      // the same picture, with an electric guitar
  const FB = (frets, str) => `<div class="scroll">${R.fretboard({ frets, dots: gn(str).map(n => ({ s: n.s, f: n.f, label: M.pc(n.midi) })) })}</div>`;
  const TAB = str => `<div class="scroll">${R.tab(gn(str), -1, true)}</div>`;
  const chords = list => `<div class="figs">${list.map(([n, s]) => C.box(n, s)).join('')}</div><div class="figs">${list.map(([n]) => PHOTOS.chordPhoto(n, 230, E)).join('')}</div>`;
  const SETUP = E
    ? `<p class="muted">Set-up: tune first with the ${INSTRUMENTS.of(track).icon} Tuner (on the electric guitar page and beside the microphone button). Use a <b>clean</b> sound: no distortion, no echo or other effects. Put this device's microphone about an arm's length from the amp, at the loudness of a talking voice; or connect the guitar with a USB audio interface and choose it under Input options.</p>`
    : `<p class="muted">Set-up: tune first with the ${INSTRUMENTS.of(track).icon} Tuner (on the acoustic guitar page and beside the microphone button; the “Hearing…” readout in the exercises also shows how many cents sharp or flat each string is). Sit with this device's microphone about an arm's length from the guitar.</p>`;
  const U = {}, unit = (key, d) => (U[key] = { ...d, track, warm: d.warm + SETUP, practice: () => [...d.prac(), ...d.pool()], test: () => [...pick(d.pool(), 3), ...d.exam()] });

  // ---------- parts of the first lesson that are the same on both ----------
  const NAMES = { h: 'String numbers and names', body: () => `<p>Strings are numbered from the <b>thinnest (1)</b> to the <b>thickest (6)</b>. From thick to thin the open strings are <b>E A D G B E</b> — “<b>E</b>ddie <b>A</b>te <b>D</b>ynamite, <b>G</b>ood <b>B</b>ye <b>E</b>ddie.”</p>${FB(5, '6:0 5:0 4:0 3:0 2:0 1:0')}<p class="muted">Diagrams here match tab: string 1 (thin, high) is on <i>top</i>, string 6 (thick, low) at the bottom — as if you laid the guitar flat on your lap. Click any spot to hear it.</p>` };
  const TUNING = { h: 'Tuning', body: () => `<p>Turn each tuning peg slowly while picking the string. Tightening raises the pitch. Always tune <i>up</i> to the note: if you are sharp, loosen below it and come back up. A guitar drifts out of tune daily, so tune at the start of every session.</p><p>${E ? 'On most electric guitars the six pegs stand in a row along one side of the headstock; on some, three stand on each side. The app\'s tuner can draw both. If your bridge has a tremolo arm, go through the strings twice: it moves a little with every string you tighten, and the others go flat.' : 'On most acoustic guitars three pegs stand on each side of the headstock. The app\'s tuner shows which peg belongs to which string, and which way to turn it.'}</p>` };
  const PICKING = { h: 'Picking', body: () => `<p>Hold the pick between the pad of your thumb and the side of your index finger with only a small tip showing. Use a small wrist motion, picking <b>down</b> through one string and stopping before the next. No pick? Use the flesh of your thumb.</p><div class="figs">${PIC('gPick', 'Pick grip: held between the pad of the thumb and the side of the index finger, with only the tip showing.')}</div>` };
  const HEAR = { h: 'Hear the six strings', body: () => `${compare([['Thick to thin', 'E2 A2 D3 G3 B3 E4', 'Lowest to highest: E A D G B E. Each string is a clear jump above the last.', 0.8], ['The two Es', 'E2 E4', 'Same letter, two octaves apart. Strings 6 and 1.', 1], ['G to B', 'G3 B3', 'Listen closely: this jump, from string 3 to string 2, is a little smaller than all the others.', 1]])}<p>Now train your ear. Pluck one open string, listen, then <b>hum the same note</b> with your own voice. Do this with each string. Humming helps you remember how each one should sound, so you will notice at once when a string has gone out of tune.</p><p class="muted">It needn't sound good, and nobody is marking it. If a note is too low or too high for you, hum it higher or lower. If you would rather not hum, just listen closely.</p>` };
  const FRET = { h: 'What a fret does', body: () => `<p>Each fret raises the string by one <b>half step</b>, the smallest step in our music. Twelve frets make an octave, and the names begin again.</p>${compare([['One fret at a time', 'E4 F4 F#4 G4', 'String 1: open, fret 1, fret 2, fret 3.', 0.6], ['Open, then fret 12', 'E4 E5', 'The same note, an octave higher.', 1]])}` };
  const BYEAR = { h: 'Tuning by ear', body: () => `<p>A tuner gets you started, but learn to do it without one. If string 6 is right, each of the others can be matched to its neighbor:</p>${table(['Press', 'It should sound the same as'], [['string 6, fret 5', 'string 5 open (A)'], ['string 5, fret 5', 'string 4 open (D)'], ['string 4, fret 5', 'string 3 open (G)'], ['string 3, fret <b>4</b>', 'string 2 open (B)'], ['string 2, fret 5', 'string 1 open (E)']])}<p>Play the two notes together. If they are nearly but not quite the same, you hear a slow wobble, <b>beats</b>: wow… wow… wow. Turn the peg until the wobble slows down and disappears.</p>` };

  if (!E) unit('meet', { title: 'Meet the Acoustic Guitar: Strings & Tuning', goal: 'Name the six strings, hold the guitar well and pick each string cleanly.',
    video: 'acoustic guitar lesson 1 absolute beginner string names how to hold guitar and tune',
    warm: `<p>Sit upright with the guitar's waist on your right thigh (if right-handed), neck angled slightly up. Rest your picking forearm on the body's upper edge. Shake out both hands — tension is the enemy.</p>`,
    learn: [
      { h: 'Parts of the acoustic guitar', body: () => `<div class="scroll">${R.guitarParts()}</div><p>Your <b>fretting hand</b> works on the neck; your <b>picking hand</b> works over the sound hole. The strings shake the bridge, the bridge shakes the wooden top, and the hollow body makes the sound loud enough to fill a room: no plug needed. Pressing a string against a fret shortens it and raises the note.</p><div class="figs">${PIC('gSit', 'Sitting posture: guitar waist on the thigh, body upright against the chest, neck angled slightly upward, both shoulders relaxed, and the fretting-hand thumb behind the neck.', 360)}</div>` },
      { h: 'Steel strings or nylon?', body: () => `<p>There are two families of acoustic guitar. Everything in this course works on both.</p>${table(['', 'Steel strings', 'Nylon strings (classical)'], [['Sound', 'bright and ringing', 'round and soft'], ['Neck', 'narrow: chords fit easily', 'wide: room for fingerpicking'], ['Fingertips', 'sore at first, for a few weeks', 'gentler'], ['Played with', 'a pick or the fingers', 'usually the fingers']])}<p>Never put steel strings on a guitar built for nylon: they pull much harder and can tear the bridge off. Keep any acoustic guitar away from radiators and out of a hot car, because dry heat cracks the wood.</p>` },
      NAMES,
      TUNING,
      PICKING,
      HEAR,
FRET,
BYEAR,
    ],
    aims: ['name and number the six strings', 'hold the guitar and the pick without tension', 'tune with a tuner, and check by ear', 'pick one string cleanly'],
slips: [['call the top string of the diagram the thickest', 'String 1 is the <b>thinnest</b>. High on the page means high in sound.'], ['grip the pick hard', 'Firm enough not to drop it, loose enough to be pulled out.'], ['tune down to a note', 'Go below it and come up, so that the string is held tight.'], ['tune once a week', 'Every time you pick it up.']],
words: [['Fret', 'a metal strip across the neck; also the space behind it'], ['Nut', 'the grooved strip at the end of the fingerboard'], ['Open string', 'a string played without pressing it'], ['Action', 'the height of the strings above the frets']],
recap: ['Thick to thin: E A D G B E, strings 6 to 1.', 'One fret = one half step.', 'Tune every day, coming up to the note.'],
check: () => [q('Which string is number 1?', 'the thinnest, high E', ['the thickest, low E', 'the A string', 'whichever you play first'], 'Numbers run from thin (1) to thick (6).'), EAR.same({ sizes: [1, 2] }), q('To tune string 2 from string 3, you press which fret?', '4', ['5', '3', '7'], 'All the other pairs use fret 5.')],
    prac: () => [
      P('Open strings, low to high', '6:0 5:0 4:0 3:0 2:0 1:0', 'Pick each open string once, thickest first. Watch the cents readout: within ±10 is in tune.'),
      P('Open strings, high to low', '1:0 2:0 3:0 4:0 5:0 6:0', 'Say each string\'s name aloud as you play it.'),
      P('String skipping', '6:0 4:0 5:0 3:0 4:0 2:0 3:0 1:0', 'Teaches your picking hand where the strings are without looking.'),
    ],
    pool: () => [
      q('Which string is number 1?', 'The thinnest, highest string', ['The thickest, lowest string', 'The middle string', 'The one nearest your face'], 'Numbering starts from the thin high E.'),
      q('From thickest to thinnest, the open strings are…', 'E A D G B E', ['E B G D A E', 'A D G B E A', 'E A D G C F'], 'Eddie Ate Dynamite, Good Bye Eddie.'),
      q('Tightening a string makes its pitch…', 'Higher', ['Lower', 'Quieter', 'No different'], 'More tension = higher note.'),
      q('What note is the open 5th string?', 'A', ['D', 'E', 'G'], 'E-<b>A</b>-D-G-B-E.'),
      q('What note is the open 2nd string?', 'B', ['G', 'D', 'E'], 'E-A-D-G-<b>B</b>-E.'),
    ],
    exam: () => [P('Open strings', '6:0 5:0 4:0 3:0 2:0 1:0', 'Play each note shown.'), P('Mixed strings', '1:0 3:0 5:0 2:0 4:0 6:0', 'Play each note shown.')] });

  unit('notes', { title: 'First Fretted Notes & Reading Tab', goal: 'Play notes on strings 1 and 2 and read tablature.',
    video: 'beginner guitar notes on first and second string how to read guitar tab',
    warm: `<p>Pick each open string once. Then press string 1 at fret 1 with your index fingertip, <b>just behind the metal fret</b>, thumb resting behind the neck. Pick. If it buzzes, move closer to the fret or press a little more firmly.</p>`,
    learn: [
      { h: 'Reading tab', body: () => `<p><b>Tablature</b> has six lines, one per string, with the <b>thin string on top</b>. A number tells you which fret to press on that string; <b>0</b> means open. Read left to right.</p>${TAB('1:0 1:1 1:3 2:0 2:1 2:3')}` },
      { h: 'Notes on strings 1 and 2', body: () => `${FB(5, '1:0 1:1 1:3 2:0 2:1 2:3')}<ul><li><b>String 1:</b> open = E, fret 1 = F, fret 3 = G.</li><li><b>String 2:</b> open = B, fret 1 = C, fret 3 = D.</li></ul><p><b>One finger per fret:</b> index (1) plays fret 1, middle (2) fret 2, ring (3) fret 3, pinky (4) fret 4.</p><div class="figs">${fig(R.frettingHand(), 'Guitar finger numbers — the thumb stays behind the neck')}${fig(R.fretboard({ frets: 5, dots: [{ s: 1, f: 1, label: '1' }, { s: 1, f: 2, label: '2' }, { s: 1, f: 3, label: '3' }, { s: 1, f: 4, label: '4' }] }), 'One finger per fret')}</div>${PHOTOS.illFigs('guitar-fretting-fingers', 'Each fingertip lands just behind its fret: index fret 1, middle fret 2, ring fret 3, pinky fret 4. The thumb rests behind the neck.', 460)}` },
      { h: 'Fretting cleanly', body: () => `<ul><li>Fingertip, not the pad; arch the finger so it doesn't touch neighboring strings.</li><li>Right behind the fret needs the least pressure.</li>${E ? '<li>Electric strings are thin and lie low. Press only as hard as the note needs: squeezing pulls it sharp.</li>' : ''}<li>Sore fingertips are normal for the first weeks${E ? '' : ', most of all with steel strings'}. Short daily sessions beat long ones.</li></ul><div class="figs">${PIC('chord:C', 'What good fretting looks like: fingers arched and landing on their tips just behind the frets, so the strings between them ring freely.')}</div>${PHOTOS.illFigs('guitar-fret-placement', 'Press just behind the fret, on the fingertip.')}` },
      { h: 'The same notes on a staff', body: () => `<p>Tab tells you <i>where</i> to put your fingers. Standard notation tells you <i>which note</i> it is and how long it lasts. Learn both together and you can play anything written for any instrument.</p>${meet([['E5', 'string 1, open'], ['F5', 'string 1, fret 1'], ['G5', 'string 1, fret 3'], ['B4', 'string 2, open'], ['C5', 'string 2, fret 1'], ['D5', 'string 2, fret 3']], { shift: -12 })}<p>Guitar music is written an <b>octave higher than it sounds</b>, to keep the notes on the staff. You need do nothing about it; just know it, in case a pianist asks.</p>` },
{ h: 'Hear the notes you have learned', body: () => `${compare([['String 2: B C D', 'B3 C4 D4', 'B to C is one fret, a half step. C to D is two frets, a whole step. Hear the difference?', 0.7], ['String 1: E F G', 'E4 F4 G4', 'The same pattern: one fret, then two.', 0.7], ['All six, climbing', 'B3 C4 D4 E4 F4 G4', 'Smooth across the change of string.', 0.55]])}` },
{ h: 'Rhythm in tab', body: () => `<p>Plain tab leaves out how long notes last. In these lessons the counts are printed underneath, and wider spacing means a longer note. When you use tab from the internet, listen to the song first: the tab will not tell you the rhythm.</p>` },
    ],
    aims: ['read a line of tab', 'play six notes on strings 1 and 2 and name them', 'see the same notes on the staff'],
slips: [['press on top of the fret', 'Just <b>behind</b> it: it takes half the effort and does not buzz.'], ['read tab upside down', 'The top line is the thinnest string.'], ['lift fingers far away after use', 'Let them hover half an inch above the string.']],
words: [['Tablature (tab)', 'six lines for six strings, with fret numbers'], ['Standard notation', 'notes on a five-line staff'], ['Position', 'where the hand sits; first position has the index finger at fret 1']],
recap: ['Number = fret, line = string, top line = thinnest.', 'String 1: E F G. String 2: B C D.', 'One finger to a fret.'],
check: () => [q('What note is string 2, fret 1?', 'C', ['B', 'D', 'F'], 'One half step above B.'), EAR.interval({ set: ['Minor 2nd', 'Major 2nd'] }), q('Which finger plays fret 3 in first position?', 'the ring finger (3)', ['the index finger (1)', 'the middle finger (2)', 'the little finger (4)'], 'One finger to a fret.')],
    prac: () => [
      P('String 1: E – F – G', '1:0 1:1 1:3 1:1 1:0', 'Index on fret 1, ring on fret 3.'),
      P('String 2: B – C – D', '2:0 2:1 2:3 2:1 2:0', 'Same fingers, next string.'),
      P('Six notes climbing', '2:0 2:1 2:3 1:0 1:1 1:3', 'B C D E F G.'),
      P('Ode to Joy', '1:0 1:0 1:1 1:3 1:3 1:1 1:0 2:3 2:1 2:1 2:3 1:0 1:0 2:3 2:3', 'Beethoven\'s theme on two strings.'),
    ],
    pool: () => [
      q('In tab, what does “0” mean?', 'Play the string open', ['Don\'t play that string', 'Mute the string', 'Fret 10'], 'Zero fingers = open string.'),
      q('In tab, the top line is…', 'String 1 (thinnest)', ['String 6 (thickest)', 'The melody', 'The rhythm'], 'Tab is “upside down” compared with how you hold the guitar.'),
      q('What note is string 1, fret 3?', 'G', ['F', 'A', 'D'], 'E (open), F (1), G (3).'),
      q('What note is string 2, fret 1?', 'C', ['B', 'D', 'F'], 'B (open), C (1), D (3).'),
      q('Where should your fingertip press?', 'Just behind the fret', ['On top of the fret', 'Midway between frets', 'Anywhere on the string'], 'Closest to the fret gives the cleanest note.'),
    ],
    exam: () => [P('String 1', '1:0 1:1 1:3', 'Play each note shown.'), P('String 2', '2:3 2:1 2:0', 'Play each note shown.'), P('Melody', '1:0 1:0 1:1 1:3 1:3 1:1 1:0 2:3', 'Play each note shown.')] });

  unit('map', { title: 'Notes Across All Six Strings', goal: 'Play every natural note in open position and a C major scale.',
    video: 'guitar notes in first position all six strings beginner C major scale open position',
    warm: `<p>Play E-F-G on string 1 and B-C-D on string 2 from memory. Today you finish the map of <b>open position</b> — the first three frets.</p>`,
    learn: [
      { h: 'Strings 3 to 6', body: () => `${FB(5, '3:0 3:2 4:0 4:2 4:3 5:0 5:2 5:3 6:0 6:1 6:3')}<ul><li><b>String 3:</b> G (open), A (fret 2).</li><li><b>String 4:</b> D (open), E (2), F (3).</li><li><b>String 5:</b> A (open), B (2), C (3).</li><li><b>String 6:</b> E (open), F (1), G (3).</li></ul><p>Notice strings 6 and 1 are both E, so they share the same pattern.</p>` },
      { h: 'C major scale', body: () => `${TAB('5:3 4:0 4:2 4:3 3:0 3:2 2:0 2:1')}<p>Eight notes, C to C, using three fingers and open strings. Say the names as you play.</p>` },
      { h: 'Alternate picking', body: () => `<p>Start alternating <b>down, up, down, up</b> with the pick. It feels awkward now but it is how every fast passage is played later.</p>` },
      { h: 'All of first position, on the staff', body: () => `${meet([['E3', 'string 6, open'], ['F3', 'string 6, fret 1'], ['G3', 'string 6, fret 3'], ['A3', 'string 5, open'], ['B3', 'string 5, fret 2'], ['C4', 'string 5, fret 3'], ['D4', 'string 4, open'], ['E4', 'string 4, fret 2'], ['F4', 'string 4, fret 3'], ['G4', 'string 3, open'], ['A4', 'string 3, fret 2']], { shift: -12 })}<p>With strings 2 and 1 from the last unit, you can now play every natural note from low E to high G: seventeen notes.</p>` },
{ h: 'Hear the C major scale', body: () => `${compare([['Up to the 7th, and stop', 'C3 D3 E3 F3 G3 A3 B3', 'B hangs in the air. It wants C.', 0.4], ['Home', 'C3 D3 E3 F3 G3 A3 B3 C4', 'Now it is finished.', 0.4], ['The three Es', 'E2 E3 E4', 'Three strings, one letter, two octaves apart from end to end.', 0.8]])}` },
{ h: 'Learning the map', body: () => `${steps(['Say each name aloud as you play. Silent practice teaches the fingers but not the head.', 'Choose one letter, say G, and find it everywhere: string 6 fret 3, string 3 open, string 1 fret 3.', 'A different letter each day. In a week you know them all.'])}` },
    ],
    aims: ['name and play every natural note in first position', 'play the C major scale in time', 'use alternate picking'],
slips: [['play the B string note at fret 2', 'On string 2, C is at fret 1.'], ['use down-strokes only', 'Down on the beat, up on the “and.” It pays off later.'], ['let the thumb creep over the top of the neck', 'Keep it behind, roughly opposite the middle finger.']],
words: [['Natural notes', 'the plain letters, without sharps or flats'], ['Alternate picking', 'strictly down, up, down, up'], ['Scale', 'notes in order']],
recap: ['6: E F G. 5: A B C. 4: D E F. 3: G A. 2: B C D. 1: E F G.', 'Strings 1 and 6 match.', 'Say the names aloud.'],
check: () => [q('Where is C on string 5?', 'fret 3', ['fret 2', 'fret 1', 'open'], 'A open, B fret 2, C fret 3.'), EAR.finished(), q('Which two strings have the same note names at every fret?', '1 and 6', ['1 and 2', '3 and 4', '5 and 6'], 'Both are E strings.')],
    prac: () => [
      P('String 6: E – F – G', '6:0 6:1 6:3 6:1 6:0', 'Thick string; pick firmly.'),
      P('String 5: A – B – C', '5:0 5:2 5:3 5:2 5:0', 'Middle finger on 2, ring on 3.'),
      P('String 4 and 3', '4:0 4:2 4:3 3:0 3:2', 'D E F G A.'),
      P('C major scale, up', '5:3 4:0 4:2 4:3 3:0 3:2 2:0 2:1', 'C D E F G A B C.'),
      P('C major scale, down', '2:1 2:0 3:2 3:0 4:3 4:2 4:0 5:3', 'Alternate your picking.'),
    ],
    pool: () => [
      q('What note is string 5, fret 3?', 'C', ['B', 'D', 'G'], 'A (open), B (2), C (3).'),
      q('What note is string 6, fret 3?', 'G', ['F', 'A', 'C'], 'Same pattern as string 1: E, F, G.'),
      q('What note is string 3, fret 2?', 'A', ['G', 'B', 'E'], 'G (open), A (2).'),
      q('What note is string 4, fret 2?', 'E', ['D', 'F', 'A'], 'D (open), E (2), F (3).'),
      q('Alternate picking means…', 'Down, up, down, up', ['All downstrokes', 'Fingers and pick together', 'Skipping every other string'], 'Twice the notes for the same motion.'),
    ],
    exam: () => [P('Low strings', '6:0 6:1 6:3 5:0 5:2 5:3', 'Play each note shown.'), P('C major scale', '5:3 4:0 4:2 4:3 3:0 3:2 2:0 2:1', 'Play each note shown.')] });

  unit('first', { title: 'Your First Chords: Em, Am and E', goal: 'Fret three chords cleanly and strum in time.',
    video: E ? 'first electric guitar chords E minor A minor E major beginner clean strumming' : 'first guitar chords E minor A minor E major beginner strumming',
    warm: `<p>Play the C major scale up and down once. A chord is several notes at once, so every fingertip has to stand tall enough to let the strings beside it ring.</p>`,
    learn: [
      { h: 'Reading a chord box', body: () => `<p>A chord box is the neck standing upright: the <b>thickest string is on the left</b>, the thick bar at the top is the nut, and each row is a fret. Dots show where fingers go, <b>○</b> = play the string open, <b>×</b> = don't play it.</p>${chords([['Em', '022000'], ['Am', 'x02210'], ['E', '022100']])}<p>The <b>number inside each dot</b> is the fretting-hand finger to use:</p><div class="figs">${fig(R.frettingHand(), '1 index · 2 middle · 3 ring · 4 pinky')}</div>` },
      { h: 'Fingering', body: () => `<ul><li><b>Em</b> — middle on string 5 fret 2, ring on string 4 fret 2. Strum all six.</li><li><b>E</b> — Em plus index on string 3 fret 1.</li><li><b>Am</b> — the E shape moved one string toward the floor: index string 2 fret 1, middle string 4 fret 2, ring string 3 fret 2. Strum from string 5.</li></ul>` },
      { h: 'Strumming and changing', body: () => `<p>Strum down on each beat, counting “1 2 3 4,” with a loose wrist. To change chord, move all fingers <b>together as one shape</b>, and keep the strumming hand going even if the chord isn't ready — rhythm first.</p>${ILL('guitar-strum', 'A loose down-and-up motion from the wrist.')}` },
      { h: 'Hear major and minor', body: () => `${compare([['E, then E minor', 'E2,B2,E3,G#3,B3,E4 E2,B2,E3,G3,B3,E4', 'One finger makes the difference: string 3, fret 1 (G♯) or open (G).', 1.6], ['A minor', 'A2,E3,A3,C4,E4', 'Dark, like E minor, but higher.', 1.6], ['One string at a time', 'E2 B2 E3 G3 B3 E4', 'E minor taken apart. Every string should ring.', 0.35]])}<p>E is <b>major</b>: bright. Em and Am are <b>minor</b>: darker. The note that decides is called the 3rd.</p>` },
{ h: 'When a string buzzes or goes dead', body: () => `${table(['You hear', 'Probably', 'Do this'], [['a dull thud', 'a finger is leaning on that string', 'stand the finger up on its tip'], ['a buzz', 'too far from the fret, or too little pressure', 'slide closer to the fret'], ['a wrong note', 'a finger is one fret or one string out', 'compare with the chord box, finger by finger'], ['a low rumble', 'you strummed a string that is not in the chord', 'start the strum from the right string']])}<p>Always check a new chord one string at a time before you strum it.</p>` },
{ h: 'Changing chords', body: () => `${steps(['Form the first chord. Lift all fingers <b>half an inch</b>, keep the shape, put it back. Ten times.', 'Now lift, change shape in the air, and land on the second chord.', 'Add a slow click: strum on 1, change during 2-3-4, strum on 1.'])}` },
    ],
    aims: ['read a chord box', 'play Em, Am and E with every string ringing', 'change between them without stopping the strum'],
slips: [['place the fingers one after another', 'Aim to land them together, even if slowly.'], ['stop strumming to look for the chord', 'Keep the arm moving. Let the chord catch up.'], ['strum all six strings for Am', 'Leave out string 6.']],
words: [['Chord', 'three or more notes sounding together'], ['Chord box', 'a picture of the neck, standing upright'], ['Root', 'the note a chord is named after'], ['Major, minor', 'the bright and the dark kind of chord']],
recap: ['× do not play, ○ open.', 'Em and E differ by one finger.', 'Rhythm first, chord second.'],
check: () => [EAR.chord(), q('What does × above a string mean?', 'do not play it', ['play it open', 'press it hard', 'play it twice'], '○ is the open string.'), q('A string sounds like a dull thud. Most likely…', 'another finger is touching it', ['it needs a new peg', 'you strummed too softly', 'the guitar is too loud'], 'Arch the finger.')],
    prac: () => [
      CH('Em', '022000'),
      CH('E', '022100'),
      CH('Am', 'x02210'),
      ST('Strum Em', [['Em', '022000']]),
      ST('Strum Am', [['Am', 'x02210']], 'Start the strum from string 5. The app hears the whole chord and names any string that is wrong or muted.'),
      ST('Em → Am → E → Am', [['Em', '022000'], ['Am', 'x02210'], ['E', '022100'], ['Am', 'x02210']], 'One slow strum per chord. Move to the next shape when the chip turns green.'),
      P('Em to Am, bass notes', '6:0 4:2 3:0 5:0 4:2 3:2 6:0 4:2 3:0', 'Pick three notes of Em, three of Am, then Em again, changing shape in time.'),
    ],
    pool: () => [
      q('In a chord box, “×” above a string means…', 'Don\'t play that string', ['Play it open', 'Press at fret 10', 'Play it twice'], '× = skip or mute; ○ = open.'),
      q('How many strings do you strum for an Em chord?', 'All six', ['Five', 'Four', 'Three'], 'Every string belongs to the chord.'),
      q('How do you turn Em into E major?', 'Add the index finger on string 3, fret 1', ['Lift the ring finger', 'Add a finger on string 1, fret 3', 'Move everything up a fret'], 'G becomes G♯ — the major 3rd.'),
      q('When changing chords, what matters most?', 'Keeping the rhythm steady', ['Pressing as hard as possible', 'Looking at the picking hand', 'Stopping until every finger is perfect'], 'Keep strumming; the fingers will catch up.'),
    ],
    exam: () => [CH('Em', '022000', 'Hold the chord and pick each string from lowest to highest.'), CH('Am', 'x02210', 'Hold the chord and pick each string from lowest to highest.'), ST('Strum Em, then Am', [['Em', '022000'], ['Am', 'x02210']], 'Strum each chord once and let it ring.')].map(c => ({ ...c, extra: undefined })) });

  unit('three', { title: 'Open Chords: G, C and D', goal: 'Play the three chords behind thousands of songs, and a full strumming pattern.',
    video: 'G C D chords guitar lesson beginner chord changes strumming pattern',
    warm: `<p>Change Em → Am → E four times, one strum each. Aim for no gap between chords, however slowly you need to go.</p>`,
    learn: [
      { h: 'The shapes', body: () => `${chords([['G', '320003'], ['C', 'x32010'], ['D', 'xx0232']])}<ul><li><b>G</b> — middle on string 6 fret 3, index on string 5 fret 2, ring on string 1 fret 3.</li><li><b>C</b> — ring on string 5 fret 3, middle on string 4 fret 2, index on string 2 fret 1. Strum from string 5.</li><li><b>D</b> — index string 3 fret 2, ring string 2 fret 3, middle string 1 fret 2: a small triangle. Strum from string 4.</li></ul>` },
      { h: 'Faster changes', body: () => `<ul><li><b>One-minute changes:</b> count how many clean switches between two chords you can make in 60 seconds. Write it down; beat it tomorrow.</li><li>Look for <b>anchor</b> or <b>pivot</b> fingers — from C to Am the index and middle fingers don't move at all.</li><li>Lift fingers only a fraction of an inch.</li></ul>` },
      { h: 'The universal strumming pattern', body: () => `<p>Count “1 & 2 & 3 & 4 &” with the hand moving down on numbers and up on “&” <i>constantly</i>. Then only hit the strings on: <b>D · D U · U D U</b> (1, 2, &, &, 4, &). The hand never stops swinging.</p><div class="figs">${fig(R.strum('D.DU.UDU'), 'Bold arrows hit the strings; faint arrows swing past without touching')}</div>` },
      { h: 'Hear what each chord does', body: () => `${compare([['G: home (I)', 'G2,B2,D3,G3,B3,G4', 'At rest.', 1.6], ['C: a step away (IV)', 'C3,E3,G3,C4,E4', 'Open and relaxed.', 1.6], ['D: pulling back (V)', 'D3,A3,D4,F#4', 'F♯ is a half step below G and wants to go there.', 1.6], ['G C D G', 'G2,B2,D3,G3,B3,G4 C3,E3,G3,C4,E4 D3,A3,D4,F#4 G2,B2,D3,G3,B3,G4', 'Home, away, tension, home.', 1.1]])}<p>In the key of G these are chords I, IV and V. Learn to hear “home,” “away” and “coming back,” and you will soon guess the chords of songs before you look them up.</p>` },
{ h: 'Muting the strings you do not want', body: () => `<p>D and C leave out one or two low strings. Two ways to keep them quiet: aim the strum, or let something rest lightly on them.${E ? ' Through an amp a stray string is as loud as the chord, so make this a habit now.' : ''} For C, the tip of the ring finger can just touch string 6. For D, the thumb can.</p>` },
    ],
    aims: ['play G, C and D cleanly', 'change between them inside one beat', 'play the universal strumming pattern'],
slips: [['stop the arm on the missed strokes', 'It keeps swinging and misses the strings on purpose.'], ['grip harder when a change is hard', 'Loosen, slow down, and plan the path of each finger.'], ['strum D from string 6', 'Start at string 4.']],
words: [['Anchor finger', 'a finger that stays put during a change'], ['Pattern', 'which swings of the arm touch the strings'], ['Progression', 'a series of chords']],
recap: ['G C D: I IV V.', 'Down on numbers, up on “&”, never stopping.', 'Look for fingers that need not move.'],
check: () => [EAR.whichChord(), q('Which strings does D use?', '4 to 1', ['6 to 1', '5 to 1', '3 to 1'], 'Strum from string 4.'), q('In the universal pattern, the arm on the silent beats…', 'keeps moving', ['stops', 'taps the guitar', 'changes direction'], 'That is what keeps time.')],
    prac: () => [
      CH('G', '320003'),
      CH('C', 'x32010'),
      CH('D', 'xx0232'),
      ST('Strum G, C and D', [['G', '320003'], ['C', 'x32010'], ['D', 'xx0232']], 'One slow strum each. C starts from string 5, D from string 4.'),
      ST('G → C → D → G', [['G', '320003'], ['C', 'x32010'], ['D', 'xx0232'], ['G', '320003']], 'Change as smoothly as you can; the app waits for each chord.'),
      P('Roots: G – C – D – G', '6:3 5:3 4:0 6:3', 'The lowest note of each chord. Find them without looking.'),
    ],
    pool: () => [
      q('Which strings do you strum for a D chord?', 'The four thinnest (4 to 1)', ['All six', 'Five (5 to 1)', 'Only three'], 'The open 4th string D is the root.'),
      q('Which strings do you strum for a C chord?', 'Five (5 to 1)', ['All six', 'Four (4 to 1)', 'Three'], 'Skip the low E string.'),
      q('In D–DU–UDU, your strumming hand should…', 'Keep moving down-up constantly', ['Stop between strums', 'Only move downward', 'Move only on beat 1'], 'Miss the strings on purpose; don\'t stop the arm.'),
      q('The lowest note of the G chord is on…', 'String 6, fret 3', ['String 5, fret 3', 'String 4, open', 'String 6, open'], 'That G is the root.'),
    ],
    exam: () => [CH('G', '320003', 'Hold the chord and pick each string from lowest to highest.'), CH('C', 'x32010', 'Hold the chord and pick each string from lowest to highest.'), ST('Strum G → C → D', [['G', '320003'], ['C', 'x32010'], ['D', 'xx0232']], 'Strum each chord once and let it ring.')].map(c => ({ ...c, extra: undefined })) });

  unit('prog', { title: 'A, Dm & Playing Progressions', goal: 'Complete the open-chord set and play full chord progressions.',
    video: 'A major D minor chords guitar common chord progressions G D Em C',
    warm: `<p>One-minute changes: G ↔ C for 60 seconds, then C ↔ D. Note your scores.</p>`,
    learn: [
      { h: 'Two more shapes', body: () => `${chords([['A', 'x02220'], ['Dm', 'xx0231']])}<ul><li><b>A</b> — three fingers in a row on fret 2 of strings 4, 3 and 2 (or one flattened finger). Strum from string 5.</li><li><b>Dm</b> — index string 1 fret 1, middle string 3 fret 2, ring string 2 fret 3. Strum from string 4.</li></ul>` },
      { h: 'Chords in a key', body: () => `<p>Songs draw their chords from one key. The I, IV and V chords are major; the vi chord is minor.</p><table class="plain"><tr><th>Key</th><th>I</th><th>IV</th><th>V</th><th>vi</th></tr><tr><td>G</td><td>G</td><td>C</td><td>D</td><td>Em</td></tr><tr><td>C</td><td>C</td><td>F</td><td>G</td><td>Am</td></tr><tr><td>A</td><td>A</td><td>D</td><td>E</td><td>F♯m</td></tr></table>` },
      { h: 'Progressions to loop', body: () => `<ul><li><b>G – D – Em – C</b> (I–V–vi–IV): the “four-chord song.”</li><li><b>A – D – E – A</b> (I–IV–V): rock and roll, blues, country.</li><li><b>Am – Dm – E – Am</b>: a minor-key progression.</li></ul><p>Four strums each, then use the D–DU–UDU pattern.</p>` },
      { h: 'Hear the progressions', body: () => `${compare([['G D Em C', 'G2,B2,D3,G3,B3,G4 D3,A3,D4,F#4 E2,B2,E3,G3,B3,E4 C3,E3,G3,C4,E4', 'I V vi IV. The minor chord, third, changes the mood for a moment.', 1.1], ['A D E A', 'A2,E3,A3,C#4,E4 D3,A3,D4,F#4 E2,B2,E3,G#3,B3,E4 A2,E3,A3,C#4,E4', 'I IV V I: straightforward and strong.', 1.1], ['Am Dm E Am', 'A2,E3,A3,C4,E4 D3,A3,D4,F4 E2,B2,E3,G#3,B3,E4 A2,E3,A3,C4,E4', 'Minor. E is major, and pulls hard back to Am.', 1.1]])}` },
{ h: 'The capo', body: () => `<p>A <b>capo</b> is a clamp that acts as a movable nut. With it at fret 2, your G shape sounds as A, your C shape as D. Use it to fit a song to a singer's voice without learning new shapes.</p>${table(['Capo at fret', 'G shape sounds', 'C shape sounds', 'D shape sounds'], [['1', 'A♭', 'D♭', 'E♭'], ['2', 'A', 'D', 'E'], ['3', 'B♭', 'E♭', 'F'], ['5', 'C', 'F', 'G']])}` },
{ h: 'Playing by number', body: () => `<p>If you know a song as I–V–vi–IV, you can play it in any key by looking at the table above. Musicians often say “it's a one-five-six-four in G.” Practice naming the numbers as you strum.</p>` },
    ],
    aims: ['play A and Dm', 'name the I, IV, V and vi chords in G, C and A', 'loop a progression in time', 'use a capo'],
slips: [['squash three fingers into fret 2 for A', 'Try different fingers, or one flattened finger. Any way that rings is right.'], ['treat every song as a new set of chords', 'Look for the numbers. Most are old friends.']],
words: [['Key', 'the family of notes and chords a song uses'], ['Capo', 'a clamp that raises all the strings'], ['Loop', 'a progression played round and round']],
recap: ['I, IV, V major; vi minor.', 'A capo moves the key, not the shapes.', 'Learn progressions by number.'],
check: () => [EAR.chord(), q('In the key of C, the vi chord is…', 'Am', ['F', 'G', 'Em'], 'Count up six: C D E F G A.'), EAR.whichChord({ set: ['I', 'IV', 'V', 'vi'] })],
    prac: () => [
      CH('A', 'x02220'),
      CH('Dm', 'xx0231'),
      P('Roots: G – D – Em – C', '6:3 4:0 6:0 5:3', 'Bass notes of the four-chord song.'),
      P('Roots: A – D – E – A', '5:0 4:0 6:0 5:0', 'All open strings — the I, IV and V of A.'),
      ST('Strum A and Dm', [['A', 'x02220'], ['Dm', 'xx0231']]),
      ST('The four-chord song: G → D → Em → C', [['G', '320003'], ['D', 'xx0232'], ['Em', '022000'], ['C', 'x32010']], 'One strum per chord, then loop it with the D–DU–UDU pattern on your own.'),
      ST('Rock and roll: A → D → E → A', [['A', 'x02220'], ['D', 'xx0232'], ['E', '022100'], ['A', 'x02220']]),
    ],
    pool: () => [
      q('In the key of G, the I, IV and V chords are…', 'G, C and D', ['G, A and B', 'G, D and E', 'G, Em and C'], 'Built on notes 1, 4 and 5 of the G scale.'),
      q('In the key of A, the I, IV and V chords are…', 'A, D and E', ['A, B and C', 'A, C and G', 'A, E and F'], 'Their roots are the three lowest open strings.'),
      q('The “four-chord song” progression in G is…', 'G – D – Em – C', ['G – C – D – G', 'G – Am – Bm – C', 'G – E – A – D'], 'I – V – vi – IV.'),
      q('The A chord uses fret 2 on which strings?', '4, 3 and 2', ['6, 5 and 4', '3, 2 and 1', '5, 4 and 3'], 'Strings 5 and 1 ring open.'),
    ],
    exam: () => [CH('A', 'x02220', 'Hold the chord and pick each string from lowest to highest.'), CH('Dm', 'xx0231', 'Hold the chord and pick each string from lowest to highest.'), ST('Strum G → D → Em → C', [['G', '320003'], ['D', 'xx0232'], ['Em', '022000'], ['C', 'x32010']], 'Strum each chord once and let it ring.')].map(c => ({ ...c, extra: undefined })) });

  unit('penta', { title: 'The Minor Pentatonic Scale', goal: 'Play the A minor pentatonic “box” and start soloing.',
    video: 'A minor pentatonic scale guitar lesson box 1 beginner lead guitar',
    warm: `<p>Warm up the fretting hand: on string 1, play frets 5-6-7-8 with fingers 1-2-3-4, then the same on each string down to string 6. Slow, with alternate picking.</p>`,
    learn: [
      { h: 'Five notes, one shape', body: () => `<p>The <b>minor pentatonic</b> is the most-used scale in rock, blues and pop solos. In A it has five notes: <b>A C D E G</b>. “Box 1” sits at the 5th fret, two notes per string:</p>${FB(12, '6:5 6:8 5:5 5:7 4:5 4:7 3:5 3:7 2:5 2:8 1:5 1:8')}${TAB('6:5 6:8 5:5 5:7 4:5 4:7 3:5 3:7 2:5 2:8 1:5 1:8')}` },
      { h: 'Fingering', body: () => `<p>Index finger plays everything on fret 5. Ring finger plays fret 7; pinky plays fret 8. Keep the hand in position — fingers move, the hand doesn't.</p><div class="scroll">${R.fretboard({ frets: 12, dots: gn('6:5 6:8 5:5 5:7 4:5 4:7 3:5 3:7 2:5 2:8 1:5 1:8').map(n => ({ s: n.s, f: n.f, label: n.f === 5 ? '1' : n.f === 7 ? '3' : '4' })) })}</div><p class="muted">The same box, labeled with finger numbers instead of note names.</p>` },
      { h: 'From scale to solo', body: () => `<ul><li>The shape is <b>movable</b>: start it at fret 3 for G minor pentatonic, fret 7 for B minor.</li><li>A scale isn't a solo. Play three or four notes, <b>stop</b>, and answer yourself — like speaking in sentences.</li><li>The root notes (A) are at string 6 fret 5, string 4 fret 7 and string 1 fret 5. Phrases that end there sound finished.</li></ul>` },
      { h: 'Hear why it always works', body: () => `${compare([['A minor pentatonic', 'A2 C3 D3 E3 G3 A3 C4 D4 E4 G4 A4', 'No half steps anywhere, so nothing clashes.', 0.24], ['A natural minor, for comparison', 'A2 B2 C3 D3 E3 F3 G3 A3', 'Seven notes: smoother, but B–C and E–F can rub against the chords.', 0.3], ['Ending on the root', 'E4 D4 C4 A3', 'Finished.', 0.45], ['Ending elsewhere', 'E4 D4 C4 D4', 'A question.', 0.45]])}` },
{ h: 'The same notes, a different home', body: () => `<p>Play the same box over a C chord and lean on C instead of A, and it sounds <b>major</b>: C major pentatonic uses the same five notes. That is why the minor box three frets <i>below</i> the key note gives you the major sound: for A major pentatonic, play the box at fret 2.</p>` },
    ],
    aims: ['play box 1 evenly, up and down', 'move it to any key', 'make a short phrase that ends at home'],
slips: [['run up and down the scale as a solo', 'Three or four notes, a pause, an answer.'], ['use the wrong finger on fret 8', 'The little finger. Give it the work and it will get strong.'], ['forget where the roots are', 'Find the three As before you start.']],
words: [['Pentatonic', 'five notes to the octave'], ['Box', 'a scale shape that fits under one hand position'], ['Root', 'the home note of the scale'], ['Lick', 'a short, ready-made phrase']],
recap: ['A C D E G: 1 ♭3 4 5 ♭7.', 'Index at 5, ring at 7, little finger at 8.', 'Move the box, move the key.'],
check: () => [q('Box 1 started at fret 3 gives which key?', 'G minor', ['A minor', 'B minor', 'C minor'], 'The note under the index finger on string 6 is G.'), EAR.finished(), q('How many notes does the box have on each string?', 'two', ['three', 'four', 'one'], 'That is why it is so easy to play.')],
    prac: () => [
      P('Box 1, low half', '6:5 6:8 5:5 5:7 4:5 4:7', 'Index on 5, pinky on 8, ring on 7.'),
      P('Box 1, high half', '3:5 3:7 2:5 2:8 1:5 1:8', 'Same fingers.'),
      P('All the way down', '1:8 1:5 2:8 2:5 3:7 3:5 4:7 4:5 5:7 5:5 6:8 6:5', 'Alternate picking, steady speed.'),
      P('A first lick', '3:7 3:5 4:7 4:5 4:7', 'End on the root A (string 4, fret 7) and let it ring.'),
    ],
    pool: () => [
      q('How many different notes are in a pentatonic scale?', '5', ['7', '6', '8'], 'Penta = five.'),
      q('The notes of A minor pentatonic are…', 'A C D E G', ['A B C D E', 'A C♯ E F♯ G', 'A B D E F'], 'Root, ♭3, 4, 5, ♭7.'),
      q('Box 1 of A minor pentatonic starts at which fret on string 6?', '5', ['3', '7', '12'], 'String 6, fret 5 is A.'),
      q('To play G minor pentatonic, move the same shape to fret…', '3', ['5', '7', '1'], 'String 6, fret 3 is G.'),
      q('What makes a solo sound like music rather than a scale?', 'Short phrases with space between them', ['Never stopping', 'Using every note every time', 'Playing only upward'], 'Leave room to breathe.'),
    ],
    exam: () => [P('Box 1 up', '6:5 6:8 5:5 5:7 4:5 4:7 3:5 3:7', 'Play each note shown.'), P('Top strings down', '1:8 1:5 2:8 2:5 3:7 3:5', 'Play each note shown.')] });

  unit('power', { title: E ? 'Power Chords & Palm Muting' : 'Power Chords, Bass Notes & the Low-String Map', goal: E ? 'Play rock\'s movable two-note chords, mute them at the bridge, and name the notes on strings 6 and 5.' : 'Play movable power chords, join chords with bass runs, and name notes on strings 6 and 5.',
    video: E ? 'electric guitar power chords beginner lesson palm muting' : 'acoustic guitar power chords bass runs between chords G C beginner',
    warm: `<p>${E ? 'Play the C major scale up and down once.' : 'Play the A minor pentatonic box up and down once.'} Then on string 6 alone, slide your index finger to frets 1, 3, 5, 7, 8, 10 and 12, saying the names: F G A B C D E.</p>`,
    learn: [
      { h: 'What a power chord is', body: () => `<p>Just two different notes — the <b>root</b> and the <b>5th</b> — usually with the root doubled an octave up. No 3rd, so it's neither major nor minor. ${E ? 'It is the first chord of rock guitar: easy to hold, easy to move, and the one that stays clear when the amp is turned up.' : 'On an acoustic guitar it sounds dry and strong, good for driving a verse along under a singer.'} Written E5, A5, G5.</p>${chords([['E5', '022xxx'], ['A5', 'x022xx'], ['G5', '355xxx'], ['C5', 'x355xx']])}` },
      { h: 'One shape, anywhere', body: () => `<p>Index finger on the root (string 6 or 5); ring finger two frets higher on the next string; pinky under it on the string after that. Slide the whole shape and the chord takes the name of the note under your index finger.</p>${FB(12, '6:1 6:3 6:5 6:7 6:8 6:10 6:12 5:2 5:3 5:5 5:7 5:8 5:10 5:12')}` },
      { h: 'Palm muting', body: () => `<p>Rest the edge of your picking hand lightly on the strings right where they leave the bridge, and pick with downstrokes. The notes become tight and chunky. Too far forward kills the note entirely.${E ? ' It also keeps a loud guitar tidy: when you are not playing, lay both hands on the strings, or they hum by themselves.' : ''}</p>${ILL('guitar-palm-mute', 'The edge of the palm rests on the strings at the bridge.')}` },
      { h: 'Hear what is missing', body: () => `${compare([['A5, a power chord', 'A2,E3,A3', 'Only root and 5th: solid, neither bright nor dark.', 1.5], ['A major, A minor', 'A2,E3,A3,C#4,E4 A2,E3,A3,C4,E4', 'With a 3rd, the mood appears.', 1.5], ['E5 G5 A5', 'E2,B2,E3 G2,D3,G3 A2,E3,A3', 'The bones of a thousand riffs.', 0.8]])}${E ? '' : '<p>Leaving out the 3rd also leaves room: a singer or a second guitar can decide whether the song is bright or dark.</p>'}` },
...(E ? [{ h: 'Clean and overdriven', body: () => `<p>Turn up the <b>gain</b> (or <b>drive</b>) on an amp and it can no longer follow the string: the tops of the sound are squashed. That is <b>overdrive</b>, and more of it is <b>distortion</b>. It makes notes thicker and longer. It also makes every pair of notes add extra tones of its own. For a root and a 5th those tones fit; with a 3rd they grind.</p>${compare([['A5, clean', 'A2,E3,A3', 'Thin and polite.', 1.8], ['A5, overdriven', 'A2,E3,A3', 'The same three notes: thick, long and still clear.', 1.8, 6], ['A major, clean', 'A2,E3,A3,C#4,E4', 'A sweet, ordinary chord.', 1.8], ['A major, overdriven', 'A2,E3,A3,C#4,E4', 'Now it growls: the C♯ rubs against everything.', 1.8, 6]])}<p>That is why loud guitars play power chords. For the exercises here go back to the <b>clean</b> sound: the app hears single notes far better without distortion, and so will you.</p>` }]
  : [{ h: 'Bass note, then strum', body: () => `<p>Folk and country players split a chord in two: the <b>bass note</b> alone on beats 1 and 3, a light strum of the thin strings on 2 and 4. “Boom-chick, boom-chick”: one guitar sounds like a bass and a guitar.</p>${table(['Chord', 'Beat 1', 'Beat 3'], [['G', 'string 6, fret 3 (G)', 'string 4, open (D)'], ['C', 'string 5, fret 3 (C)', 'string 4, fret 2 (E)'], ['Am', 'string 5, open (A)', 'string 6, open (E)'], ['Em', 'string 6, open (E)', 'string 5, fret 2 (B)']])}<p>The second bass note is the 5th of the chord. For C it is the 3rd, E, because your finger is already there.</p><p>To walk from one chord to the next, fill the gap with a <b>bass run</b>: G A B, and you are at C.</p>${TAB('6:3 5:0 5:2 5:3')}${compare([['G, a run, C', 'G2,B2,D3,G3,B3,G4 G2 A2 B2 C3,E3,G3,C4,E4', 'Three bass notes lead the ear to the new chord.', 0.6]])}` }]),
{ h: 'The low-string map', body: () => `${table(['Fret', '0', '1', '3', '5', '7', '8', '10', '12'], [['String 6', 'E', 'F', 'G', 'A', 'B', 'C', 'D', 'E'], ['String 5', 'A', 'B♭', 'C', 'D', 'E', 'F', 'G', 'A']])}<p>Learn the notes at the fret markers first, 3, 5, 7 and 12, and work out the rest: a sharp is one fret higher, a flat one fret lower.</p>` },
{ h: 'Octaves', body: () => `<p>From any note on string 6, the same note an octave higher is on string 4, <b>two frets up</b>. From string 5, it is on string 3, two frets up. From strings 4 and 3 it is on strings 2 and 1, but <b>three</b> frets up, because string 2 is tuned a little closer to its neighbor than the others. With these two shapes you can find any note anywhere.</p>` },
    ],
    aims: ['play power chords from strings 6 and 5', 'name the notes on those strings', 'control palm muting', ...(E ? [] : ['walk from one chord to the next with a bass run'])],
slips: [['strum all six strings', 'Two or three only. Rest the index finger lightly on the others.'], ['press the palm too far forward', 'Right at the bridge. Move until you hear “chug” and not “thud.”'], ['read E5 as a high E', 'In a chord name, 5 means “root and 5th only.”']],
words: [['Power chord (5)', 'root and 5th, with no 3rd'], ['Palm mute (P.M.)', 'damping the strings at the bridge'], ['Riff', 'a short figure that repeats and drives a song'], ...(E ? [['Gain, drive', 'how hard the amp is pushed; more means dirtier']] : [['Bass run', 'single low notes that walk from one chord to the next']])],
recap: ['Root, 5th, octave: one shape for every key.', 'The index finger names the chord.', 'Mute at the bridge.'],
check: () => [q('What note is string 6, fret 8?', 'C', ['B', 'D', 'A'], 'E F G A B C at 0 1 3 5 7 8.'), EAR.interval({ set: ['Major 3rd', 'Perfect 5th', 'Octave'] }), q('Why is a power chord neither major nor minor?', 'It has no 3rd', ['It is too loud', 'It has no root', 'It has seven notes'], 'The 3rd decides.')],
    prac: () => [
      P('Natural notes on string 6', '6:0 6:1 6:3 6:5 6:7 6:8 6:10 6:12', 'E F G A B C D E. Say each name.'),
      P('Natural notes on string 5', '5:0 5:2 5:3 5:5 5:7 5:8 5:10 5:12', 'A B C D E F G A.'),
      P('E5 and A5', '6:0 5:2 4:2 5:0 4:2 3:2', 'Each power chord picked one string at a time.'),
      ...(E ? [] : [P('Bass run, G to C', '6:3 5:0 5:2 5:3', 'G A B C: a walk from the root of G to the root of C.'), P('And back, C to G', '5:3 5:2 5:0 6:3', 'The same road home.')]),
      P('G5 and C5', '6:3 5:5 4:5 5:3 4:5 3:5', 'The movable shape. Index, ring, pinky.'),
      ST('Strum the power chords', [['E5', '022xxx'], ['A5', 'x022xx'], ['G5', '355xxx'], ['C5', 'x355xx']], 'Hit only the three strings of each shape; rest your index finger lightly across the higher strings to keep them quiet.'),
    ],
    pool: () => [
      q('A power chord contains the root and the…', '5th', ['3rd', '7th', '2nd'], 'No 3rd — neither major nor minor.'),
      q('What note is string 6, fret 5?', 'A', ['G', 'B', 'C'], 'The same pitch as the open 5th string.'),
      q('What note is string 5, fret 3?', 'C', ['B', 'D', 'E'], 'A (open), B (2), C (3).'),
      q('A power chord with its root on string 6, fret 3 is…', 'G5', ['A5', 'F5', 'C5'], 'String 6, fret 3 is G.'),
      ...(E ? [q('Why do loud, distorted guitars prefer power chords?', 'Without the 3rd the sound stays clear', ['They use thicker strings', 'They are always in tune', 'They need no pick'], 'With distortion the 3rd rubs against the other notes.')] : [q('In “boom-chick” playing, beats 1 and 3 are…', 'a single bass note', ['a full strum', 'silent', 'a harmonic'], 'Bass, strum, bass, strum.')]),
      q('For palm muting, the picking hand rests…', 'Lightly on the strings at the bridge', [E ? 'Over the neck pickup' : 'Over the sound hole', 'On the neck', 'On the headstock'], 'Right where the strings leave the bridge.'),
    ],
    exam: () => [P('String 6 notes', '6:1 6:3 6:5 6:8', 'Play each note shown.'), P('G5 power chord', '6:3 5:5 4:5', 'Play each note shown.'), ST('Strum G5 → C5', [['G5', '355xxx'], ['C5', 'x355xx']], 'Strum each power chord once.')] });

  unit('barre', { title: 'Barre Chords', goal: 'Play E-shape and A-shape barre chords anywhere on the neck.',
    video: 'how to play barre chords guitar F chord tips E shape A shape',
    warm: `<p>Play E, Am and A open chords — but fret them with your <b>middle, ring and pinky</b>, leaving the index finger free. That free finger is about to become a movable nut.</p>`,
    learn: [
      { h: 'The E shape', body: () => `<p>Lay the index finger flat across all six strings at fret 1 and form an E chord in front of it: that's <b>F major</b>. Lift the middle finger for F minor. The root is on <b>string 6</b>, so use your string-6 map: fret 3 = G, fret 5 = A, fret 7 = B.</p>${chords([['F', '133211'], ['G (barre)', '355433'], ['Fm', '133111']])}` },
      { h: 'The A shape', body: () => `<p>Barre strings 5–1 and form an A-minor or A-major shape in front. The root is on <b>string 5</b>: fret 1 = B♭, fret 2 = B, fret 3 = C.</p>${chords([['Bm', 'x24432'], ['B♭', 'x13331'], ['Cm', 'x35543']])}` },
      { h: 'Getting it to ring', body: () => `<ul><li>Roll the index finger slightly onto its <b>bony edge</b>, close to the fret.</li><li>Thumb low behind the neck, opposite the index; pull back gently with the arm instead of squeezing.</li><li>Pick one string at a time to find the dead one, then adjust. Expect a few weeks — everyone struggles with these at first.</li><li>${E ? 'Thin, low strings make this easier than on an acoustic guitar. If a barre buzzes, move closer to the fret before you press harder.' : 'Acoustic strings are heavy. If F feels impossible, the strings may simply sit too high: a guitar shop can lower the <b>action</b>.'}</li></ul><div class="figs">${PIC('gBarre1', 'F major barre from the front: the index finger lies flat across all six strings at fret 1 while the other three fingers form an E shape.')}${PIC('gBarre2', 'The same chord seen along the neck: the barre finger sits close to the fret and the other fingers stay arched.')}</div>` },
      { h: 'Hear the shapes move', body: () => `${compare([['E, F, G with one shape', 'E2,B2,E3,G#3,B3,E4 F2,C3,F3,A3,C4,F4 G2,D3,G3,B3,D4,G4', 'The open E chord, then the same shape at fret 1 and fret 3.', 1.1], ['F major, F minor', 'F2,C3,F3,A3,C4,F4 F2,C3,F3,Ab3,C4,F4', 'Lift the middle finger and the light goes out.', 1.4]])}` },
{ h: 'A way in: build it up', body: () => `${steps(['Week 1: barre only strings 1 and 2 at fret 5, where it is easiest.', 'Add strings 3 to 6 one at a time, still at fret 5.', 'Add the E shape in front: that is A major.', 'Move down one fret a day. Fret 1, F, is the hardest place on the neck; leave it until last.'])}<p>The strings your other fingers are pressing do not need the barre. For the E shape the index finger really only has to hold strings 6, 2 and 1.</p>` },
    ],
    aims: ['hold a barre with little effort', 'play E-shape and A-shape chords at any fret', 'name the chord from its root'],
slips: [['squeeze harder and harder', 'Use the weight of the arm, roll the finger to its edge, and move nearer the fret.'], ['start with F at fret 1', 'Learn it at fret 5 and work down.'], ['practice until it hurts', 'Two minutes, rest, two minutes. Stop if the thumb or wrist aches.']],
words: [['Barre', 'one finger pressing several strings'], ['Movable shape', 'a chord with no open strings, so it can go anywhere'], ['E shape, A shape', 'barre chords built from the open E and A chords']],
recap: ['E shape: root on string 6. A shape: root on string 5.', 'Edge of the finger, close to the fret, arm weight.', 'Lift one finger for minor.'],
check: () => [q('The E shape with the barre at fret 5 is…', 'A major', ['F major', 'G major', 'D major'], 'String 6, fret 5 is A.'), EAR.chord(), q('In the E shape, which finger do you lift for minor?', 'the middle finger', ['the index finger', 'the ring finger', 'the little finger'], 'It plays the 3rd.')],
    prac: () => [
      CH('F', '133211'),
      CH('Bm', 'x24432'),
      CH('B♭', 'x13331'),
      CH('G (barre)', '355433'),
      ST('Strum F and Bm', [['F', '133211'], ['Bm', 'x24432']], 'Strum slowly so every string gets its turn. The app names any note that is missing — usually a string under the barre.'),
      ST('F → B♭ → F → G', [['F', '133211'], ['B♭', 'x13331'], ['F', '133211'], ['G', '355433']], 'Slide the shapes; keep the barre finger lightly on the strings as you move.'),
    ],
    pool: () => [
      q('An E-shape barre chord at fret 1 is…', 'F major', ['E major', 'G major', 'F♯ major'], 'E moved up one fret.'),
      q('An E-shape barre chord at fret 3 is…', 'G major', ['A major', 'F major', 'B major'], 'String 6, fret 3 is G.'),
      q('An A-minor-shape barre chord at fret 2 is…', 'B minor', ['A minor', 'C minor', 'B♭ minor'], 'String 5, fret 2 is B.'),
      q('The root of an A-shape barre chord is on…', 'String 5', ['String 6', 'String 4', 'String 1'], 'So you strum from string 5.'),
      q('Which part of the index finger makes the best barre?', 'The slightly rolled, bony edge', ['The very tip', 'The soft pad in the middle', 'The knuckle'], 'The edge is harder and flatter than the pad.'),
    ],
    exam: () => [CH('F', '133211', 'Hold the chord and pick each string from lowest to highest.'), CH('Bm', 'x24432', 'Hold the chord and pick each string from lowest to highest.'), ST('Strum F, then Bm', [['F', '133211'], ['Bm', 'x24432']], 'Strum each chord once and let it ring.')].map(c => ({ ...c, extra: undefined })) });

  unit('major', { title: 'The Major Scale & Position Playing', goal: 'Play movable major-scale patterns across two octaves.',
    video: 'major scale guitar positions two octave G major scale pattern CAGED',
    warm: `<p>Play the open-position C major scale from unit 3. Open strings make it easy, but they also stop you moving it. Today's patterns use no open strings, so they work in every key.</p>`,
    learn: [
      { h: 'The formula', body: () => `<p>A major scale is <b>W W H W W W H</b> — on one string, that is frets 0-2-4-5-7-9-11-12. Try it on string 1 to hear E major.</p>` },
      { h: 'G major, two octaves', body: () => `${FB(5, '6:3 6:5 5:2 5:3 5:5 4:2 4:4 4:5 3:2 3:4 3:5 2:3 2:5 1:2 1:3')}${TAB('6:3 6:5 5:2 5:3 5:5 4:2 4:4 4:5 3:2 3:4 3:5 2:3 2:5 1:2 1:3')}<p>Hand in <b>second position</b>: index covers fret 2, middle 3, ring 4, pinky 5. G major has one sharp, F♯ (string 4 fret 4, string 1 fret 2).</p>` },
      { h: 'Why it matters', body: () => `<ul><li>Shift the whole pattern up two frets and it is A major; up five and it is C major.</li><li>The <b>major pentatonic</b> is this scale minus the 4th and 7th notes.</li><li>The five overlapping patterns that cover the neck are known as the <b>CAGED</b> system, after the open chord shapes they surround. This is the “E-shape” pattern.</li></ul>` },
      { h: 'Hear the scale, then the key', body: () => `${compare([['G major, two octaves', 'G2 A2 B2 C3 D3 E3 F#3 G3 A3 B3 C4 D4 E4 F#4 G4', 'Listen for home on each G.', 0.22], ['One wrong fret', 'G2 A2 B2 C3 D3 E3 F3 G3', 'With F instead of F♯ the top of the scale sags.', 0.3], ['Major pentatonic', 'G2 A2 B2 D3 E3 G3', 'Leave out 4 and 7: country, folk and sweet lead playing.', 0.3]])}` },
{ h: 'Practice it as music', body: () => `${steps(['In <b>thirds</b>: 1-3, 2-4, 3-5, 4-6… Your ear stays awake because the notes skip.', 'In <b>groups of four</b>: 1234, 2345, 3456…', 'Make a tune: use only this position and end on G.'])}${compare([['In thirds', 'G3 B3 A3 C4 B3 D4 C4 E4 D4 F#4 E4 G4', 'Already closer to a melody.', 0.24]])}` },
    ],
    aims: ['play a two-octave major scale in one position', 'move it to any key', 'practice it in patterns, not only up and down'],
slips: [['let the hand slide toward the headstock', 'Index stays at its fret; the others reach.'], ['play it only from bottom to top', 'Start in the middle, go down first, skip notes.'], ['learn the pattern and not the notes', 'Name every G, then every B, then every D.']],
words: [['Position', 'named after the fret under the index finger'], ['CAGED', 'five shapes that link up along the neck'], ['Thirds', 'every other note of the scale, in pairs']],
recap: ['W W H W W W H.', 'One finger per fret, hand still.', 'Move the shape two frets up for A, five for C.'],
check: () => [EAR.finished(), q('Which note of G major is sharp?', 'F♯', ['C♯', 'G♯', 'B♭'], 'The 7th.'), EAR.degree({ set: [1, 3, 5] })],
    prac: () => [
      P('G major, lower octave', '6:3 6:5 5:2 5:3 5:5 4:2 4:4 4:5', 'G A B C D E F♯ G. One finger per fret.'),
      P('G major, upper octave', '4:5 3:2 3:4 3:5 2:3 2:5 1:2 1:3', 'G to G again.'),
      P('Movable C major', '5:3 5:5 4:2 4:3 4:5 3:2 3:4 3:5', 'No open strings: C D E F G A B C.'),
      P('Major scale on one string', '1:0 1:2 1:4 1:5 1:7 1:9 1:11 1:12', 'E major along string 1 — see the W-W-H-W-W-W-H pattern.'),
    ],
    pool: () => [
      q('The major scale pattern is…', 'W W H W W W H', ['W H W W H W W', 'W W W H W W H', 'H W W W H W W'], 'Half steps after notes 3 and 7.'),
      q('Which sharp is in G major?', 'F♯', ['C♯', 'G♯', 'B♭'], 'One sharp.'),
      q('Moving the G major pattern up two frets gives…', 'A major', ['B major', 'G♯ major', 'C major'], 'Two frets = one whole step.'),
      q('In second position, the pinky covers fret…', '5', ['4', '3', '6'], 'Index 2, middle 3, ring 4, pinky 5.'),
      q('On the guitar, a whole step is…', 'Two frets', ['One fret', 'Three frets', 'One string'], 'Each fret is a half step.'),
    ],
    exam: () => [P('G major, lower octave', '6:3 6:5 5:2 5:3 5:5 4:2 4:4 4:5', 'Play each note shown.'), P('G major, upper octave', '4:5 3:2 3:4 3:5 2:3 2:5 1:2 1:3', 'Play each note shown.')] });

  unit('lead', { title: E ? 'Lead Techniques: Bends, Vibrato & the Blues Scale' : 'Hammer-Ons, Slides & the Blues Scale', goal: E ? 'Bend in tune, and use hammer-ons, pull-offs, slides and vibrato.' : 'Join notes with hammer-ons, pull-offs and slides, and bend to the blue note.',
    video: (E ? 'electric' : 'acoustic') + ' guitar lead techniques hammer on pull off slides bends vibrato blues scale lesson',
    warm: `<p>Play A minor pentatonic box 1 up and down twice. The notes are right; these techniques are what make them sing.</p>`,
    learn: [
      { h: 'Legato: hammer-ons and pull-offs', body: () => `<ul><li><b>Hammer-on (h):</b> pick a note, then slam another finger down on a higher fret of the same string without picking. Tab: 5h7.</li><li><b>Pull-off (p):</b> the reverse — pick the higher note and flick that finger off sideways so the lower fretted note sounds. Tab: 7p5.</li></ul>` },
      { h: 'Slides, bends and vibrato', body: () => `<ul><li><b>Slide (/ or \\):</b> pick, keep the pressure on, glide to the new fret.</li><li><b>Bend (b):</b> push the string across the neck to raise its pitch. Use the ring finger backed by the two fingers behind it. ${E ? 'A full bend rises two frets\' worth: bend string 3 fret 7 until it sounds like fret 9.' : 'A full bend rises two frets\' worth. Acoustic strings are heavy, so begin with a <b>half step</b>, one fret\'s worth, on the thinnest string: string 1 fret 10 until it sounds like fret 11. (On most steel-string guitars string 3 is wound and hardly gives. On nylon strings any bend is hard work; a slide does the same job.)'} <i>The cents readout in the exercises shows exactly how far you have bent.</i></li><li><b>Vibrato (~):</b> small, even, repeated bends on a held note.</li></ul>` },
      { h: 'The blues scale', body: () => `<p>Add one note to the minor pentatonic — the ♭5, E♭ in the key of A:</p>${FB(12, '6:5 6:8 5:5 5:6 5:7 4:5 4:7 3:5 3:7 3:8 2:5 2:8 1:5 1:8')}<p>Pass through the blue note; don't sit on it.</p>` },
      { h: 'Hear the target before you bend', body: () => `<p>A bend is only as good as the note it reaches. Always play the target first.</p>${compare(E ? [['Target: fret 9', 'E4', 'String 3, fret 9. Keep this in your ear.', 1], ['Start: fret 7, then the target', 'D4 E4', 'Bend until the second note is <i>exactly</i> the first one you heard.', 0.9], ['Not far enough', 'D4 Eb4', 'A half step short. This is the commonest fault of all.', 0.9]]
  : [['Target: fret 11', 'Eb5', 'String 1, fret 11: the blue note, E♭. Keep it in your ear.', 1], ['Start: fret 10, then the target', 'D5 Eb5', 'Bend until the second note is <i>exactly</i> the first one you heard.', 0.9], ['Not far enough', '74 74.5', 'Half way there: it only sounds out of tune. This is the commonest fault of all.', 0.9]])}${steps([`Play fret ${E ? 9 : 11}, listen,` + ' and hum the same note (or keep it in your head).', `Play fret ${E ? 7 : 10} and bend until the string matches that note.`, 'Hold it steady for two beats before you let it down.'])}` },
{ h: 'The blue note', body: () => `${compare([['Pentatonic', 'A3 C4 D4 E4 G4 A4', 'Clean.', 0.32], ['Blues scale', 'A3 C4 D4 Eb4 E4 G4 A4', 'E♭ adds the grit.', 0.32], ['A classic turn', 'E4 Eb4 D4 C4 A3', 'Sliding through the blue note on the way home.', 0.36]])}` },
    ],
    aims: ['join notes with hammer-ons and pull-offs', 'bend exactly in tune', 'use the blue note as a passing color'],
slips: [['bend without a target', 'Play the goal note first.'], ['let the hammered note come out weak', 'Strike it close to the fret, with the fingertip, fast.'], ['shake the string for vibrato', 'Turn the wrist, slowly and evenly, as if turning a door handle.']],
words: [['Hammer-on, pull-off', 'sounding a note with the fretting hand alone'], ['Bend', 'pushing a string sideways to raise its pitch'], ['Vibrato', 'small, regular waves of pitch'], ['Blue note', 'the ♭5 of the blues scale']],
recap: ['h up, p down, / slide, b bend, ~ vibrato.', 'Hear the target, then bend to it.', 'Pass through E♭.'],
check: () => [EAR.same({ sizes: [1] }), q('A full bend raises a note by…', 'two frets', ['one fret', 'three frets', 'half a fret'], 'A whole step.'), EAR.hilo({ sizes: [1, 2] })],
    prac: () => [
      P('Hammer-on pairs', '3:5 3:7 2:5 2:8 1:5 1:8', 'Pick the first note of each pair and hammer the second. The app should hear both notes.'),
      P('Pull-off pairs', '1:8 1:5 2:8 2:5 3:7 3:5', 'Pick the first of each pair, pull off to the second.'),
      P('A blues scale, lower octave', '6:5 6:8 5:5 5:6 5:7 4:5 4:7', 'A C D E♭ E G A.'),
      P('A blues scale, upper octave', '4:7 3:5 3:7 3:8 2:5 2:8 1:5', 'A C D E♭ E G A.'),
      P('Blues lick', '1:8 1:5 2:8 2:5 3:8 3:7 3:5 4:7', 'Descend through the blue note and land on the root.'),
    ],
    pool: () => [
      q('In a hammer-on, the second note is sounded by…', 'A fretting finger landing hard on the string', ['Picking again', 'The other hand tapping the body', 'Bending the string'], 'Only the first note is picked.'),
      q('A full (whole-step) bend raises the note by the equivalent of…', 'Two frets', ['One fret', 'Three frets', 'An octave'], 'Whole step = two frets.'),
      q('Which note does the blues scale add to the minor pentatonic?', 'The ♭5 (the “blue note”)', ['The major 3rd', 'The 2nd', 'The major 7th'], 'In A: E♭.'),
      q('Vibrato is…', 'Small, repeated, even bends on a held note', ['Fast alternate picking', 'A kind of slide', 'Muting with the palm'], 'It gives a sustained note its voice.'),
      q('In tab, “7p5” means…', 'Pick fret 7, then pull off to fret 5', ['Play frets 7 and 5 together', 'Slide from 7 to 5', 'Palm-mute frets 7 to 5'], 'p = pull-off.'),
    ],
    exam: () => [P('A blues scale', '6:5 6:8 5:5 5:6 5:7 4:5 4:7', 'Play each note shown.'), P('Blues lick', '1:8 1:5 2:8 2:5 3:8 3:7 3:5 4:7', 'Play each note shown.')] });

  // ---------- the blues: both courses teach it, the acoustic one with fingerstyle ----------
  const SEVENTHS = { h: 'Dominant seventh chords', body: () => `${chords([['A7', 'x02020'], ['D7', 'xx0212'], ['E7', '020100']])}<p>Each is its major chord with one note lowered to the ♭7 — the sound of the blues.</p>` };
  const TWELVE = { h: '12-bar blues in A', body: () => `<table class="plain"><tr><td>A7</td><td>A7</td><td>A7</td><td>A7</td></tr><tr><td>D7</td><td>D7</td><td>A7</td><td>A7</td></tr><tr><td>E7</td><td>D7</td><td>A7</td><td>E7</td></tr></table><p>Record yourself strumming twelve measures (or use a backing track), then improvise over it with the <b>A ${E ? 'minor pentatonic box you learned last' : 'blues scale'}</b>${E ? '' : ' and the techniques from unit 11'}. Aim to end phrases on A when the chord is A7.</p>` };
  const HEAR7 = { h: 'Hear the sevenths', body: () => `${compare([['A, then A7', 'A2,E3,A3,C#4,E4 A2,E3,G3,C#4,E4', 'One note slips down from A to G and the chord grows restless.', 1.5], ['A7 – D7 – E7 – A7', 'A2,E3,G3,C#4,E4 D3,A3,C4,F#4 E2,B2,D3,G#3,B3,E4 A2,E3,G3,C#4,E4', 'In the blues every chord has its 7th, even home.', 1.1]])}` };
  const SHUFFLE = { h: 'The shuffle', body: () => `<p>Blues rhythm is <b>swung</b>: each beat divides into a long and a short, as if the middle note of a triplet were missing.</p>${tune('A2/e A2/e A2/e A2/e A2/e A2/e A2/e A2/e', { clef: 'bass', bpm: 92, click: true, label: 'Straight' })}${tune('A2/qt A2/et A2/qt A2/et A2/qt A2/et A2/qt A2/et', { clef: 'bass', bpm: 92, click: true, label: 'Shuffled', say: 'Long, short, long, short: like a heartbeat.' })}` };

  if (!E) unit('finger', { title: 'Fingerstyle, Seventh Chords & the 12-Bar Blues', goal: 'Play a Travis-style pattern and improvise over a blues in A.',
    video: 'travis picking fingerstyle guitar lesson and 12 measure blues in A dominant 7th chords',
    warm: `<p>Put the pick down. Rest the thumb (<b>p</b>) on string 5 and the index (<b>i</b>), middle (<b>m</b>) and ring (<b>a</b>) fingers on strings 3, 2 and 1. Pluck each in turn: p-i-m-a.</p>`,
    learn: [
      { h: 'Travis picking', body: () => `<p>The thumb keeps a steady alternating bass on the beat while the fingers fill in between. Hold a C chord:</p>${TAB('5:3 3:0 4:2 2:1 5:3 3:0 4:2 2:1')}<p>Thumb plays strings 5 and 4 (on the beat); index plays string 3, middle plays string 2. Learn the thumb alone first until it is automatic.</p><div class="figs">${fig(R.pickingHand(), 'Picking-hand letters: p thumb · i index · m middle · a ring')}${PIC('gFinger', 'Fingerstyle hand position: wrist relaxed above the strings, thumb reaching the bass strings ahead of the fingers.')}</div>` },
      SEVENTHS,
      TWELVE,
      HEAR7,
SHUFFLE,
    ],
    aims: ['keep an alternating thumb going under a melody', 'play A7, D7 and E7', 'play a 12-bar blues in A with a shuffle'],
slips: [['think about the fingers first', 'Make the thumb automatic. Then the fingers are easy.'], ['rush the short note of the shuffle', 'It belongs to the <i>next</i> beat; tuck it in just before.'], ['play the whole solo without a breath', 'Two measures on, two measures off.']],
words: [['Travis picking', 'alternating thumb bass with a syncopated melody above'], ['Shuffle', 'long–short eighth notes'], ['Turnaround', 'the last two measures, which lead back to the start']],
recap: ['Thumb on the beat, fingers between.', 'A7 A7 A7 A7, D7 D7 A7 A7, E7 D7 A7 E7.', 'Long–short, long–short.'],
check: () => [EAR.chord({ set: ['Major', 'Dominant 7th'] }), q('Measure 9 of a blues in A is on…', 'E7', ['A7', 'D7', 'Am'], 'V begins the third line.'), EAR.cadence()],
    prac: () => [
      P('Travis pattern on C', '5:3 3:0 4:2 2:1 5:3 3:0 4:2 2:1', 'Thumb, index, thumb, middle. Fingers, no pick.'),
      CH('A7', 'x02020'),
      CH('D7', 'xx0212'),
      CH('E7', '020100'),
      ST('Strum A7, D7 and E7', [['A7', 'x02020'], ['D7', 'xx0212'], ['E7', '020100']]),
      ST('Blues turnaround: A7 → D7 → A7 → E7', [['A7', 'x02020'], ['D7', 'xx0212'], ['A7', 'x02020'], ['E7', '020100']], 'One strum per chord. Then play the full twelve measures on your own.'),
      P('12-bar roots in A', '5:0 5:0 5:0 5:0 4:0 4:0 5:0 5:0 6:0 4:0 5:0 6:0', 'One root per bar: A A A A / D D A A / E D A E.'),
    ],
    pool: () => [
      q('In Travis picking, the thumb…', 'Plays a steady alternating bass on the beat', ['Rests on the body', 'Plays the melody on string 1', 'Strums all the strings'], 'The bass must run on autopilot.'),
      q('In fingerstyle notation, p-i-m-a stands for…', 'Thumb, index, middle, ring', ['Pinky, index, middle, all', 'Pick, index, mute, arpeggio', 'Pluck in major arpeggio'], 'From the Spanish pulgar, índice, medio, anular.'),
      q('A 12-bar blues in A uses…', 'A7, D7 and E7', ['A, B and C', 'Am, Dm and Em', 'A7, C7 and G7'], 'I7, IV7 and V7.'),
      q('Which chord fills measures 5 and 6 of a 12-bar blues in A?', 'D7', ['A7', 'E7', 'B7'], 'The IV chord arrives in measure 5.'),
      q('A dominant 7th chord is a major chord plus the…', '♭7', ['Major 7th', '6th', '9th'], 'A7 = A C♯ E G.'),
    ],
    exam: () => [P('Travis pattern', '5:3 3:0 4:2 2:1 5:3 3:0 4:2 2:1', 'Play each note shown.'), ST('Strum A7 → D7 → E7', [['A7', 'x02020'], ['D7', 'xx0212'], ['E7', '020100']], 'Strum each chord once and let it ring.')].map(c => ({ ...c, extra: undefined })) });

  // ---------- extension units: the advanced topics in more depth ----------
  unit('barre2', { title: 'Barre Chords II: The A Shape, Minors & Sevenths', goal: 'Play any major, minor or seventh chord from two movable shapes.',
    video: 'guitar A shape barre chords minor and seventh barre chords lesson',
    warm: `<p>Play F (the E-shape barre at fret 1), then slide it to fret 3 for G and fret 5 for A. One shape, three chords. Today you add the second shape and the minor and seventh versions of both.</p>`,
    learn: [
      { h: 'The A shape', body: () => `<p>Barre strings 5 to 1 with the index finger and make an <b>A-major shape</b> in front of it with the other three (or a ring-finger mini-barre). The root is on <b>string 5</b>: fret 1 is B♭, fret 2 is B, fret 3 is C.</p>${chords([['B♭', 'x13331'], ['B', 'x24442'], ['C (A shape)', 'x35553']])}` },
      { h: 'Minor and seventh versions', body: () => `<p>Lift one finger from the E shape and the chord changes quality:</p>${chords([['F', '133211'], ['Fm', '133111'], ['F7', '131211']])}<p>The same three exist for the A shape. With two shapes and three qualities you can now play any chord a song asks for.</p>` },
      { h: 'Choosing the nearer shape', body: () => `<p>Play I–IV–V without leaving the neighborhood: <b>F</b> (E shape, fret 1), <b>B♭</b> (A shape, fret 1), <b>C</b> (A shape, fret 3). Good rhythm players pick whichever shape keeps the hand closest.</p><p>Relax the barre between chords; grip only at the moment of the strum.</p>` },
      { h: 'Hear how little has to move', body: () => `${compare([['F, Fm, F7', 'F2,C3,F3,A3,C4,F4 F2,C3,F3,Ab3,C4,F4 F2,C3,Eb3,A3,C4,F4', 'One finger lifted each time: major, minor, dominant 7th.', 1.3], ['F B♭ C F, close together', 'F2,C3,F3,A3,C4,F4 Bb2,F3,Bb3,D4,F4 C3,G3,C4,E4,G4 F2,C3,F3,A3,C4,F4', 'I IV V I in F, without leaving the first few frets.', 1]])}` },
{ h: 'Naming any chord quickly', body: () => `${steps(['Which string is the root on: 6 (E shape) or 5 (A shape)?', 'What note is under the index finger there?', 'Is the 3rd high (major), low (minor), and is there a ♭7?'])}<p>Test yourself: E shape, minor, fret 3? Root G, minor: <b>Gm</b>. A shape, major, fret 5? Root D: <b>D</b>.</p>` },
    ],
    aims: ['play major, minor and 7th versions of both shapes', 'find the nearest shape for the next chord', 'name any barre chord from its fret'],
slips: [['jump up and down the neck', 'Look for the next root on the neighboring string first.'], ['keep squeezing between strums', 'Release on the off-beats: it rests the hand and gives a crisp rhythm.'], ['strum string 6 in the A shape', 'Touch it with the tip of the index finger to keep it quiet.']],
words: [['Voicing', 'one way of laying out the notes of a chord'], ['Root position', 'with the root as the lowest note'], ['Mini-barre', 'one finger pressing two or three strings']],
recap: ['Two shapes, three qualities, twelve frets: every common chord.', 'Nearest root wins.', 'Press only when you strum.'],
check: () => [q('A shape, major, at fret 3 is…', 'C', ['G', 'B♭', 'D'], 'String 5, fret 3.'), EAR.chord({ set: ['Major', 'Minor', 'Dominant 7th'] }), q('E shape, minor, at fret 7 is…', 'Bm', ['Am', 'Em', 'B'], 'String 6, fret 7 is B.')],
    prac: () => [
      CH('B♭', 'x13331'),
      CH('Fm', '133111'),
      CH('F7', '131211'),
      ST('F → B♭ → C → F', [['F', '133211'], ['B♭', 'x13331'], ['C (A shape)', 'x35553'], ['F', '133211']], 'E shape, then the A shape at frets 1 and 3.'),
      ST('Major, minor, seventh', [['F', '133211'], ['Fm', '133111'], ['F7', '131211'], ['Gm', '355333']], 'One finger changes each time. The app names the string that gives it away.'),
    ],
    pool: () => [
      q('The root of an A-shape barre chord is on…', 'String 5', ['String 6', 'String 4', 'String 1'], 'So you strum from string 5.'),
      q('An A-shape barre at fret 3 is…', 'C major', ['B♭ major', 'D major', 'G major'], 'String 5, fret 3 is C.'),
      q('How does F become F minor?', 'Lift the middle finger', ['Lift the index finger', 'Move up one fret', 'Add the little finger'], 'String 3 drops from fret 2 to the barre at fret 1.'),
      q('Which shape and fret give B♭?', 'A shape at fret 1', ['E shape at fret 1', 'A shape at fret 3', 'E shape at fret 3'], 'String 5, fret 1 is B♭.'),
      q('When should the barre be gripped firmly?', 'Only at the moment of the strum', ['All the time', 'Never', 'Only on up-strokes'], 'Relaxing between chords saves the hand.'),
    ],
    exam: () => [CH('B♭', 'x13331', 'Hold the chord and pick each string from lowest to highest.'), ST('Strum F → B♭ → C', [['F', '133211'], ['B♭', 'x13331'], ['C (A shape)', 'x35553']], 'Strum each chord once and let it ring.'), ST('Strum Fm, then F7', [['Fm', '133111'], ['F7', '131211']], 'Strum each chord once and let it ring.')].map(c => ({ ...c, extra: undefined })) });

  unit('lead2', { title: 'Lead Guitar II: Joining the Boxes & Phrasing', goal: 'Move between two pentatonic positions and shape a solo in phrases.',
    video: 'minor pentatonic box 2 connecting pentatonic positions guitar phrasing lesson',
    warm: `<p>Play A minor pentatonic box 1 up and down. Every solo you have played so far lives inside those four frets. The same five notes continue up the neck; today you step into the next position.</p>`,
    learn: [
      { h: 'Box 2', body: () => `${FB(12, '6:8 6:10 5:7 5:10 4:7 4:10 3:7 3:9 2:8 2:10 1:8 1:10')}<p>The same notes — A, C, D, E, G — one position higher. The top of box 1 (frets 7 and 8) is the bottom of box 2, so the two overlap.</p>` },
      { h: 'Moving between them', body: () => `<p>The easiest crossing is on <b>string 3</b>: frets 5, 7 and 9 are all in the scale. Play 5 and 7 in box 1, slide the ring finger from 7 to 9, and your hand has arrived in box 2.</p>${TAB('3:5 3:7 3:9 2:8 2:10 1:8')}` },
      { h: 'Phrasing', body: () => `<ul><li><b>Call and response</b> — play a short idea, leave a gap, answer it. The gap is part of the music.</li><li><b>Target notes</b> — end a phrase on a note of the chord underneath: A over A minor, D over D minor, E over E.</li><li><b>Repeat before you vary</b> — a phrase played twice sounds intended; a new idea every measure sounds lost.</li><li><b>Vibrato and bends</b> turn a held target note into a voice. The app can show you how far a bend has gone in cents.</li></ul>` },
      { h: 'Hear a conversation', body: () => `${compare([['Question', 'A3 C4 D4 E4 D4', 'It stops on D: something is still to come.', 0.4], ['Answer', 'E4 D4 C4 A3', 'It ends on A: said.', 0.4], ['Question, repeated and changed', 'A3 C4 D4 E4 D4 A3 C4 D4 G4 E4', 'The same beginning, a new ending. The listener follows because they recognize it.', 0.36]])}` },
{ h: 'Tension and release', body: () => `<p>Notes of the chord underneath sound settled; the others lean. Start a phrase on a leaning note and end on a settled one.</p>${table(['Over', 'Settled notes in the scale', 'Leaning notes'], [['Am', 'A C E', 'D G'], ['Dm', 'D A', 'C E G'], ['Em', 'E G', 'A C D']])}` },
    ],
    aims: ['join two boxes with a slide', 'end phrases on notes that fit the chord', 'use silence and repetition'],
slips: [['move to a new box just because you can', 'Move when the phrase wants to go higher.'], ['play over the end of every measure', 'Leave a gap and hear what the band is doing.'], ['learn boxes as separate islands', 'Look for the notes they share.']],
words: [['Phrase', 'a musical sentence'], ['Call and response', 'an idea and its answer'], ['Target note', 'the note you are heading for'], ['Position shift', 'moving the whole hand']],
recap: ['Slide from 7 to 9 on string 3.', 'Ask, pause, answer.', 'Aim for a chord note at the end.'],
check: () => [EAR.finished(), EAR.change({ kinds: ['pitch', 'rhythm'] }), q('Over a D minor chord, a good note to finish on is…', 'D', ['G', 'E', 'C'], 'It is the root of the chord.')],
    prac: () => [
      P('Box 2, going up', '6:8 6:10 5:7 5:10 4:7 4:10 3:7 3:9 2:8 2:10 1:8 1:10', 'Index on fret 7 or 8, little finger on 10.'),
      P('Box 2, coming down', '1:10 1:8 2:10 2:8 3:9 3:7 4:10 4:7 5:10 5:7 6:10 6:8', 'Alternate picking.'),
      P('Crossing on string 3', '3:5 3:7 3:9 2:8 2:10 1:8', 'Slide the ring finger from fret 7 to fret 9.'),
      P('Call…', '2:8 2:10 1:8 2:10', 'A short question, ending high.'),
      P('…and response', '2:10 2:8 3:9 3:7 4:7', 'The answer, coming to rest on A (string 4, fret 7).'),
    ],
    pool: () => [
      q('Box 2 of A minor pentatonic begins at which fret on string 6?', '8', ['5', '10', '12'], 'String 6, fret 8 is C — the second note of the scale.'),
      q('Which string is easiest for moving from box 1 to box 2?', 'String 3 (frets 5, 7, 9)', ['String 6', 'String 1', 'String 5'], 'Three scale notes in a row, two frets apart.'),
      q('A good note to end a phrase on over an A minor chord is…', 'A', ['B', 'F', 'G♯'], 'The root of the chord always sounds settled.'),
      q('Call and response means…', 'A phrase, a gap, then an answering phrase', ['Playing as fast as possible', 'Two guitars in unison', 'Repeating one note'], 'It is how speech — and most melody — is shaped.'),
      q('Boxes 1 and 2 share which frets?', '7 and 8', ['5 and 6', '10 and 12', 'None'], 'The top of one is the bottom of the next.'),
    ],
    exam: () => [P('Box 2 up', '6:8 6:10 5:7 5:10 4:7 4:10 3:7 3:9', 'Play each note shown.'), P('Crossing', '3:5 3:7 3:9 2:8 2:10 1:8', 'Play each note shown.'), P('Response phrase', '2:10 2:8 3:9 3:7 4:7', 'Play each note shown.')] });

  if (!E) unit('finger2', { title: 'Fingerstyle II: Arpeggio Patterns', goal: 'Play rolling right-hand patterns across changing chords.',
    video: 'fingerstyle guitar p i m a arpeggio patterns lesson',
    warm: `<p>Rest the thumb on string 5 and fingers i, m and a on strings 3, 2 and 1. Without the left hand, play p-i-m-a slowly eight times, letting each note ring into the next. Evenness matters more than speed.</p>`,
    learn: [
      { h: 'One finger per string', body: () => `<div class="figs">${fig(R.pickingHand(), 'p thumb · i index · m middle · a ring')}</div><p>The thumb (<b>p</b>) plays the bass string of each chord — string 5 for A minor and C, string 6 for G and E minor. <b>i</b>, <b>m</b> and <b>a</b> stay on strings 3, 2 and 1 and never swap.</p>` },
      { h: 'Three patterns', body: () => `<ul><li><b>p-i-m-a</b> — straight up: four even notes.</li><li><b>p-i-m-a-m-i</b> — up and back: six notes, a natural fit for 6/8.</li><li><b>p-i-m-i</b> — a gentle rocking pattern for slow songs.</li></ul>${TAB('5:0 3:2 2:1 1:0 2:1 3:2')}<p class="muted">p-i-m-a-m-i over A minor.</p>` },
      { h: 'Changing chords without stopping', body: () => `<p>The right hand must not hesitate when the left hand moves. Change chord during the last note of the measure, and land the new bass note with the thumb exactly on beat 1 — even if the other fingers arrive a moment late.</p>` },
      { h: 'Hear the three patterns', body: () => `${compare([['p i m a', 'A2 A3 C4 E4 A2 A3 C4 E4', 'Four even notes, climbing.', 0.32], ['p i m a m i', 'A2 A3 C4 E4 C4 A3 A2 A3 C4 E4 C4 A3', 'Six notes: a wave.', 0.27], ['p i m i', 'A2 A3 C4 A3 A2 A3 C4 A3', 'A gentle rocking.', 0.34]])}<p>Every note should be the same loudness except the bass, which may glow a little, and any note that belongs to the tune.</p>` },
{ h: 'Two ways to stroke a string', body: () => `<ul><li><b>Free stroke</b> (tirando): the finger curls up past the next string. Use it for arpeggios, so that neighboring strings go on ringing.</li><li><b>Rest stroke</b> (apoyando): the finger comes to rest against the next string. Fuller and louder: good for bringing out a melody.</li></ul>` },
{ h: 'A drum in the same hand', body: () => `<p>Modern acoustic players add a beat. On 2 and 4, let the picking hand <b>drop onto the strings</b>, fingertips first, so that they click against the frets and go silent. The next pluck starts from there. Bass, click, bass, click: with a rolling pattern in between, one guitar sounds like three players.</p>` },
{ h: 'Color', body: () => `<p>Where you pluck changes the sound more than how hard. Near the bridge it is thin and bright (<i>sul ponticello</i>); over the end of the fingerboard it is round and soft (<i>sul tasto</i>). Touch a string lightly exactly over fret 12 and pluck, and you hear a bell-like <b>harmonic</b>, an octave above the open string.</p>` },
      { h: 'Where to go from here', body: () => `<p>You now have the full toolkit: notes, chords, scales, techniques and form. Progress from here is repertoire — learn complete songs you love, and return to these lessons whenever a song exposes a weak spot.</p>` },
    ],
    aims: ['give each finger its own string', 'roll three arpeggio patterns evenly', 'keep the right hand going through chord changes'],
slips: [['pull the strings away from the guitar', 'Stroke across and slightly into the palm.'], ['bounce the whole hand', 'Keep it still; only the fingers move, from the big knuckle.'], ['let the bass note be late', 'Thumb exactly on beat 1, whatever else happens.']],
words: [['p i m a', 'thumb, index, middle, ring (from the Spanish names)'], ['Free stroke, rest stroke', 'missing, or landing on, the next string'], ['Harmonic', 'a bell-like note from touching a string at a dividing point']],
recap: ['p on the bass strings, i m a on 3 2 1.', 'Free stroke for arpeggios.', 'Bass on the beat; the rest will follow.'],
check: () => [q('Which finger is “a”?', 'the ring finger', ['the thumb', 'the index finger', 'the middle finger'], 'p i m a: thumb, index, middle, ring (anular).'), EAR.chord(), EAR.metre()],
    prac: () => [
      P('p-i-m-a on A minor', '5:0 3:2 2:1 1:0 5:0 3:2 2:1 1:0', 'Thumb, index, middle, ring. Hold the Am shape throughout.'),
      P('p-i-m-a on C', '5:3 3:0 2:1 1:0 5:3 3:0 2:1 1:0', 'Hold C; the thumb is still on string 5.'),
      P('p-i-m-a on G', '6:3 3:0 2:0 1:3 6:3 3:0 2:0 1:3', 'The thumb moves to string 6.'),
      P('p-i-m-a-m-i on E minor', '6:0 3:0 2:0 1:0 2:0 3:0', 'Up and back.'),
      P('Am to C without stopping', '5:0 3:2 2:1 1:0 5:3 3:0 2:1 1:0', 'Change shape on the last note of the first group.'),
    ],
    pool: () => [
      q('Which right-hand finger is “a”?', 'Ring', ['Index', 'Middle', 'Little'], 'p thumb, i index, m middle, a ring.'),
      q('In these patterns the thumb plays…', 'The bass string of the chord', ['String 1', 'Every string', 'Only open strings'], 'String 5 for Am and C, string 6 for G and Em.'),
      q('Which pattern has six notes and suits 6/8?', 'p-i-m-a-m-i', ['p-i-m-a', 'p-i-m-i', 'p-a-p-a'], 'Up and back.'),
      q('For a G chord the thumb plays…', 'String 6', ['String 5', 'String 4', 'String 3'], 'The root G is on string 6, fret 3.'),
      q('When changing chord mid-pattern, what must land on beat 1?', 'The new bass note', ['All four fingers', 'The highest string', 'Nothing — pause first'], 'The thumb keeps the pulse.'),
    ],
    exam: () => [P('p-i-m-a on Am', '5:0 3:2 2:1 1:0', 'Play each note shown.'), P('p-i-m-a on G', '6:3 3:0 2:0 1:3', 'Play each note shown.'), P('p-i-m-a-m-i on C', '5:3 3:0 2:1 1:0 2:1 3:0', 'Play each note shown.')] });
  // ---------- units only the electric course has ----------
  if (E) unit('meet', { title: 'Meet the Electric Guitar: Pickups, Amp & Tuning', goal: 'Plug in safely, find a clean sound, tune, and pick each string cleanly.',
    video: 'electric guitar lesson 1 absolute beginner parts how to plug into an amp and tune',
    warm: `<p>Sit upright with the guitar's waist on your right thigh (if right-handed), or stand with a strap that holds it at the same height. Neck angled slightly up, forearm resting on the body's upper edge. Shake out both hands — tension is the enemy.</p>`,
    learn: [
      { h: 'Parts of the electric guitar', body: () => `<div class="scroll">${R.electricParts()}</div><p>The body is solid wood, so by itself the guitar is very quiet. The <b>pickups</b> do the work: magnets wrapped in wire that feel the steel strings move and turn the movement into an electrical signal. Your <b>fretting hand</b> works on the neck; your <b>picking hand</b> works over the pickups.</p><div class="figs">${PIC('gSit', 'Sitting posture: guitar waist on the thigh, body upright, neck angled slightly upward, both shoulders relaxed, and the fretting-hand thumb behind the neck.', 360)}</div>` },
      { h: 'What the controls do', body: () => `${table(['Control', 'What it does', 'To begin with'], [['Pickup selector', 'chooses the pickup: near the neck the sound is round and warm, near the bridge it is thin and bright', 'the middle or the neck pickup'], ['Volume', 'how much signal leaves the guitar', 'all the way up'], ['Tone', 'turning it down takes away the bright part of the sound', 'all the way up'], ['Tremolo arm (not on every guitar)', 'tips the bridge, so that the pitch dips and comes back', 'leave it alone for now']])}` },
      { h: 'Plugging in, in the right order', body: () => `${steps(['Turn the amp\'s <b>volume</b> (and <b>gain</b>, if it has one) to zero.', 'Plug the cable into the guitar, then into the amp\'s <b>input</b>. (Not into the headphone or speaker socket.)', 'Switch the amp on.', 'Turn the guitar\'s volume up, then raise the amp\'s volume slowly, until it is about as loud as somebody talking.', 'When you finish: amp volume to zero, switch off, and only then pull out the cable.'])}<p>Pulling out a cable while the amp is up makes a loud bang, which is bad for the speaker and worse for your ears. With headphones also start at zero. If your ears ring afterward, it was too loud.</p>` },
      { h: 'A clean sound to learn with', body: () => `<p>Set <b>bass</b>, <b>middle</b> and <b>treble</b> to about half, gain low, and every effect off. A clean sound hides nothing: you hear each buzz, and you can mend it. Distortion covers up mistakes, and it also makes it hard for this app to tell which note you played.</p><p>No amp yet? You can start without one. Sit close to this device in a quiet room, so that the microphone can pick up the strings themselves.</p>` },
      NAMES,
      TUNING,
      PICKING,
      HEAR,
      FRET,
      BYEAR,
    ],
    aims: ['plug in and switch off without a bang', 'find a clean sound', 'name and number the six strings', 'tune with a tuner, and check by ear', 'pick one string cleanly'],
    slips: [['plug in with the amp turned up', 'Volume at zero first, every time.'], ['call the top string of the diagram the thickest', 'String 1 is the <b>thinnest</b>. High on the page means high in sound.'], ['start with the most distorted sound', 'Learn clean, then add dirt.'], ['tune down to a note', 'Go below it and come up, so that the string is held tight.']],
    words: [['Pickup', 'a magnet and a coil of wire that turn the movement of a string into a signal'], ['Amp (amplifier)', 'makes the signal strong enough to drive a speaker, and shapes its sound'], ['Fret', 'a metal strip across the neck; also the space behind it'], ['Open string', 'a string played without pressing it'], ['Action', 'the height of the strings above the frets']],
    recap: ['Amp at zero, plug in, switch on, turn up slowly.', 'Clean sound: gain low, effects off.', 'Thick to thin: E A D G B E, strings 6 to 1.', 'Tune every day, coming up to the note.'],
    check: () => [q('What do you do before you plug in the cable?', 'turn the amp down to zero', ['turn the amp up', 'loosen the strings', 'press the first fret'], 'Otherwise it bangs.'), q('Which string is number 1?', 'the thinnest, high E', ['the thickest, low E', 'the A string', 'whichever you play first'], 'Numbers run from thin (1) to thick (6).'), EAR.same({ sizes: [1, 2] })],
    prac: () => [
      P('Open strings, low to high', '6:0 5:0 4:0 3:0 2:0 1:0', 'Pick each open string once, thickest first. Watch the cents readout: within ±10 is in tune.'),
      P('Open strings, high to low', '1:0 2:0 3:0 4:0 5:0 6:0', 'Say each string\'s name aloud as you play it. Before each new string, rest a finger on the last one to stop it.'),
      P('String skipping', '6:0 4:0 5:0 3:0 4:0 2:0 3:0 1:0', 'Teaches your picking hand where the strings are without looking.'),
    ],
    pool: () => [
      q('What turns the movement of the strings into a signal?', 'The pickups', ['The tuning pegs', 'The frets', 'The strap'], 'Each pickup is a magnet with wire wound around it.'),
      q('Which pickup sounds thin and bright?', 'The one near the bridge', ['The one near the neck', 'They all sound the same', 'The one that is switched off'], 'Near the bridge the string moves little, and the high part of its sound stands out.'),
      q('Before you plug in or unplug, the amp\'s volume should be…', 'At zero', ['At half', 'All the way up', 'Wherever it was'], 'It saves the speaker and your ears.'),
      q('From thickest to thinnest, the open strings are…', 'E A D G B E', ['E B G D A E', 'A D G B E A', 'E A D G C F'], 'Eddie Ate Dynamite, Good Bye Eddie.'),
      q('Tightening a string makes its pitch…', 'Higher', ['Lower', 'Quieter', 'No different'], 'More tension = higher note.'),
      q('What note is the open 5th string?', 'A', ['D', 'E', 'G'], 'E-<b>A</b>-D-G-B-E.'),
    ],
    exam: () => [P('Open strings', '6:0 5:0 4:0 3:0 2:0 1:0', 'Play each note shown.'), P('Mixed strings', '1:0 3:0 5:0 2:0 4:0 6:0', 'Play each note shown.')] });

  if (E) unit('blues', { title: 'The 12-Bar Blues: Shuffle Riff & Seventh Chords', goal: 'Play a 12-bar blues in A with a shuffle riff and seventh chords.',
    video: '12 measure blues shuffle in A electric guitar rhythm lesson beginner',
    warm: `<p>Play the power chords A5 and E5, four slow down-strokes each, palm muted. Today they start to move.</p>`,
    learn: [
      SHUFFLE,
      { h: 'The boogie riff', body: () => `<p>Put your index finger on string 4, fret 2, and play it together with the open string 5: that is A5. Strike it twice, long–short. Now add your ring finger on the same string at <b>fret 4</b> and strike twice more. Take it off again, and so on. The index finger stays where it is.</p>${TAB('5:0 4:2 5:0 4:4 5:0 4:2 5:0 4:4')}<p class="muted">Written one string after the other, so that you can check each note. When it is easy, strike both strings together.</p><p>For the D chord move everything one string thinner (string 4 open, string 3), for E one string thicker (string 6 open, string 5). Three chords, one pattern: a whole blues.</p>` },
      { h: 'Hear the riff', body: () => `<ul class="hears">${[['A', 45, 'The 5th of the chord steps up to the 6th and back.'], ['D', 50, 'The same step, one string over.'], ['E', 40, 'The lowest and heaviest of the three.']].map(([n, m, say]) => `<li>${TEACH.phrase(`The riff on ${n}`, [7, 7, 9, 9, 7, 7, 9, 9].map((up, k) => ({ midi: [m, m + up], at: Math.floor(k / 2) + (k % 2 ? 2 / 3 : 0), len: k % 2 ? 1 / 3 : 2 / 3 })), 100)}<span>${say}</span></li>`).join('')}</ul>` },
      SEVENTHS,
      TWELVE,
      HEAR7,
      { h: 'Keep the other strings quiet', body: () => `<p>Through an amp every string you don't mean to play joins in. Two hands keep order. The <b>index finger</b> that holds the chord lies flat enough to touch the thinner strings without pressing them. Its tip stays clear of the next thicker one: that is the open string you want to hear. The edge of the <b>picking hand</b>, on the strings at the bridge, damps whatever is left. Try it: hold the riff on A and strum all six strings. Two notes should ring; the others may click, but not sing.</p>` },
    ],
    aims: ['play the boogie riff on A, D and E', 'play A7, D7 and E7', 'go around a 12-bar blues in A without losing your place', 'keep the strings you don\'t play silent'],
    slips: [['lift the index finger when the ring finger lands', 'It stays down the whole time; only the ring finger moves.'], ['rush the short note of the shuffle', 'It belongs to the <i>next</i> beat; tuck it in just before.'], ['lose count in measures 5 to 8', 'Say the number of the measure at each beat 1: <b>1</b> 2 3 4, <b>2</b> 2 3 4, <b>3</b> 2 3 4…']],
    words: [['Shuffle', 'long–short eighth notes'], ['Boogie', 'the rocking 5th-to-6th pattern under a blues'], ['Turnaround', 'the last two measures, which lead back to the start'], ['Dominant 7th', 'a major chord with a ♭7 added']],
    recap: ['Index stays at fret 2, ring finger taps fret 4.', 'A7 A7 A7 A7, D7 D7 A7 A7, E7 D7 A7 E7.', 'Long–short, long–short.'],
    check: () => [EAR.chord({ set: ['Major', 'Dominant 7th'] }), q('Measure 9 of a blues in A is on…', 'E7', ['A7', 'D7', 'Am'], 'V begins the third line.'), q('In the riff on A, which finger moves?', 'the ring finger', ['the index finger', 'both', 'the thumb'], 'The index finger holds fret 2.')],
    prac: () => [
      P('The riff on A', '5:0 4:2 5:0 4:4 5:0 4:2 5:0 4:4', 'Index finger down on fret 2 throughout; the ring finger adds fret 4.'),
      P('The riff on D', '4:0 3:2 4:0 3:4 4:0 3:2 4:0 3:4', 'The same, one string thinner.'),
      P('The riff on E', '6:0 5:2 6:0 5:4 6:0 5:2 6:0 5:4', 'The same, one string thicker.'),
      CH('A7', 'x02020'),
      CH('D7', 'xx0212'),
      CH('E7', '020100'),
      ST('Blues turnaround: A7 → D7 → A7 → E7', [['A7', 'x02020'], ['D7', 'xx0212'], ['A7', 'x02020'], ['E7', '020100']], 'One strum per chord. Then play the full twelve measures on your own.'),
      P('12-bar roots in A', '5:0 5:0 5:0 5:0 4:0 4:0 5:0 5:0 6:0 4:0 5:0 6:0', 'One root per bar: A A A A / D D A A / E D A E.'),
    ],
    pool: () => [
      q('A 12-bar blues in A uses…', 'A7, D7 and E7', ['A, B and C', 'Am, Dm and Em', 'A7, C7 and G7'], 'I7, IV7 and V7.'),
      q('Which chord fills measures 5 and 6 of a 12-bar blues in A?', 'D7', ['A7', 'E7', 'B7'], 'The IV chord arrives in measure 5.'),
      q('A dominant 7th chord is a major chord plus the…', '♭7', ['Major 7th', '6th', '9th'], 'A7 = A C♯ E G.'),
      q('In the boogie riff on A, the ring finger plays string 4 at fret…', '4', ['2', '3', '5'], 'E at fret 2, then F♯ at fret 4.'),
      q('A shuffle divides each beat into…', 'A long and a short note', ['Two equal notes', 'Four equal notes', 'A short and a long note'], 'Like a triplet with its middle note missing.'),
    ],
    exam: () => [P('The riff on A', '5:0 4:2 5:0 4:4 5:0 4:2 5:0 4:4', 'Play each note shown.'), P('The riff on E', '6:0 5:2 6:0 5:4', 'Play each note shown.'), ST('Strum A7 → D7 → E7', [['A7', 'x02020'], ['D7', 'xx0212'], ['E7', '020100']], 'Strum each chord once and let it ring.')].map(c => ({ ...c, extra: undefined })) });

  if (E) unit('small', { title: 'Small Chords, Funk Rhythm & Shaping Your Sound', goal: 'Play three-string chords high on the neck, keep a sixteenth-note groove, and choose effects on purpose.',
    video: 'electric guitar triads on top three strings and funk rhythm lesson',
    warm: `<p>Play the E-shape barre chord at fret 5: A major. Now lift everything except the part on strings 3, 2 and 1. Those three notes are still A major, and they are all a band needs from you.</p>`,
    learn: [
      { h: 'Three strings are enough', body: () => `<p>With a bass player and a drummer around, six-string chords get in the way. A chord on the three thinnest strings is light, cuts through, and moves fast. Each shape is the top of a chord you know:</p><div class="figs">${C.box('A (1st inv)', 'xxx655')}${C.box('D', 'xxx775')}${C.box('E (2nd inv)', 'xxx454')}</div>${table(['Shape', 'Comes from', 'Its root is on'], [['6 5 5', 'the E-shape barre', 'string 1'], ['7 7 5', 'the A-shape barre', 'string 3'], ['4 5 4', 'the open D chord', 'string 2']])}<p>All three can be moved to any fret. An <b>inversion</b> is a chord with a note other than its root at the bottom; on three strings you use inversions all the time.</p>` },
      { h: 'I, IV and V in one place', body: () => `<p>A, D and E lie within four frets of each other. The hand hardly travels:</p>${compare([['A D E A, small', 'C#4,E4,A4 D4,F#4,A4 B3,E4,G#4 C#4,E4,A4', 'Close together, with smooth steps from chord to chord.', 1.1], ['A D E A, big', 'A2,E3,A3,C#4,E4 D3,A3,D4,F#4 E2,B2,E3,G#3,B3,E4 A2,E3,A3,C#4,E4', 'The open chords: fuller, but they jump about.', 1.1]])}` },
      { h: 'The sixteenth-note hand', body: () => `<p>In funk the picking hand never stops: down, up, down, up, four strokes to every beat. The <b>fretting hand</b> decides what is heard. Press, and the chord sounds. Relax, with the fingers still touching the strings, and you get a dry “chick.”</p><div class="scroll">${R.strumSeq(C.seq('x/s m/s m/s x/s m/s m/s x/s m/s x/s m/s m/s x/s m/s m/s x/s m/s'))}</div><p>Start with every stroke muted, very slowly, and make them all equally loud. Then let one chord through, then two.</p>` },
      { h: 'From the guitar to the speaker', body: () => `<p>Your sound is a chain, and each link changes it: fingers, pickup, pedals, amp. <b>Effects</b> are the links in the middle. Add them one at a time, and ask what each is for.</p>${table(['Effect', 'What you hear', 'Good for'], [['Overdrive, distortion', 'thicker, longer notes; chords grow rough', 'power chords, solos'], ['Reverb', 'the guitar is in a room, or in a cathedral', 'nearly everything, a little'], ['Delay', 'an echo that repeats what you played', 'slow melodies, solos'], ['Chorus', 'as if two guitars played together', 'clean chords'], ['Wah', 'a pedal sweeps the brightness, like a voice saying its name', 'funk, solos']])}<p>A common order is wah, overdrive, chorus, delay, reverb. For the exercises switch them all off, so that the app can hear you.</p>` },
      { h: 'Hear what drive does', body: () => `${compare([['A lick, clean', 'E4 D4 C4 A3', 'Every note dies away soon.', 0.45], ['The same, overdriven', 'E4 D4 C4 A3', 'The notes hold on and sing.', 0.45, 6], ['A small chord, clean', 'C#4,E4,A4', 'Made for rhythm playing.', 1.6], ['The same, overdriven', 'C#4,E4,A4', 'Rough. For chords use less drive than for solos.', 1.6, 6]])}` },
      { h: 'The tremolo arm', body: () => `<p>If your guitar has one, hold it loosely with the fingers you are not picking with. Play a note, then rock the arm gently: a shimmer on the whole chord, which fingers alone can't do. A dip before a note slides into it. Afterward check your tuning, because the strings don't always come back to where they were.</p>` },
      { h: 'Where to go from here', body: () => `<p>You now have the full toolkit: notes, chords, scales, techniques, form and sound. Progress from here is repertoire. Learn complete songs you love, play with other people as soon as you can, and return to these lessons whenever a song exposes a weak spot.</p>` },
    ],
    aims: ['play A, D and E on the three thinnest strings', 'keep a sixteenth-note hand going while the other hand chooses the sounds', 'say what overdrive, reverb and delay do'],
    slips: [['strum all six strings', 'Aim for strings 3 to 1, and let the fretting hand touch the others.'], ['stop the picking hand for the silent strokes', 'It keeps moving; the fretting hand makes the silence.'], ['switch every effect on', 'One at a time. If you can\'t hear why it is there, take it off.']],
    words: [['Triad', 'a chord of three notes: root, 3rd and 5th'], ['Inversion', 'a chord with another note than its root at the bottom'], ['Effect', 'anything between guitar and speaker that changes the sound'], ['Sustain', 'how long a note goes on sounding']],
    recap: ['6 5 5, 7 7 5, 4 5 4: A, D and E in one place.', 'The picking hand keeps time; the fretting hand decides.', 'Add effects one at a time.'],
    check: () => [q('Which effect repeats what you played?', 'delay', ['reverb', 'overdrive', 'chorus'], 'An echo.'), EAR.chord(), q('In funk rhythm, the silent strokes are made by…', 'relaxing the fretting hand', ['stopping the picking hand', 'turning the volume down', 'lifting the pick'], 'The picking hand never stops.')],
    prac: () => [
      P('A on three strings', '3:6 2:5 1:5 2:5', 'C♯ E A: middle finger on fret 6, index flat across strings 2 and 1.'),
      P('D on three strings', '3:7 2:7 1:5 2:7', 'D F♯ A.'),
      P('E on three strings', '3:4 2:5 1:4 2:5', 'B E G♯: the open D shape, two frets up.'),
      ST('Small chords: A → D → A → E', [['A (1st inv)', 'xxx655'], ['D', 'xxx775'], ['A (1st inv)', 'xxx655'], ['E (2nd inv)', 'xxx454']], 'Strings 3, 2 and 1 only. Keep the other three quiet.'),
      P('From chord to chord', '3:6 2:5 1:5 3:7 2:7 1:5 3:4 2:5 1:4 3:6 2:5 1:5', 'A, D, E and A again, one string at a time.'),
    ],
    pool: () => [
      q('The three-string shape 6 5 5 is…', 'A major', ['D major', 'E major', 'G major'], 'The top of the E-shape barre at fret 5.'),
      q('A chord with another note than its root at the bottom is called…', 'An inversion', ['A power chord', 'A barre', 'A riff'], 'The notes are the same, in another order.'),
      q('In a sixteenth-note groove, how many strokes does the picking hand make in a beat?', 'Four', ['One', 'Two', 'Three'], 'Down, up, down, up.'),
      q('Which effect makes notes thicker and longer?', 'Overdrive', ['Reverb', 'Chorus', 'Delay'], 'The amp or pedal squashes the tops of the sound.'),
      q('After using the tremolo arm you should…', 'Check your tuning', ['Change the strings', 'Turn the amp off', 'Lower the action'], 'The strings may not come back to exactly where they were.'),
    ],
    exam: () => [P('A and D', '3:6 2:5 1:5 3:7 2:7 1:5', 'Play each note shown.'), P('E and A', '3:4 2:5 1:4 3:6 2:5 1:5', 'Play each note shown.'), ST('Strum A → D → E', [['A (1st inv)', 'xxx655'], ['D', 'xxx775'], ['E (2nd inv)', 'xxx454']], 'Strings 3 to 1 only. Strum each chord once.')].map(c => ({ ...c, extra: undefined })) });
  return U;
}
// Which units each course has, and in what order. The electric course meets power chords early and the blues before barre chords.
// Progress is kept by number, so a unit must not move: guitar-8 stays power chords.
const ACOUSTIC = { Beginner: 'meet notes map first', Intermediate: 'three prog penta power barre major lead finger barre2 lead2 finger2' };
const ELECTRIC = { Beginner: 'meet notes map power first', Intermediate: 'three prog penta blues barre lead major barre2 lead2 small' };
const plan = o => Object.entries(o).flatMap(([level, keys]) => keys.split(' ').map(key => ({ key, level }))), nth = (o, key) => plan(o).findIndex(x => x.key === key) + 1;
// These have the same name in both courses, but teach something else on each guitar: amp or sound hole, overdrive or bass runs, big or small bends.
const OWN = ['meet', 'power', 'lead'];
// same: the lesson of the other course that teaches the same thing. Whoever has passed that one need not do this one (see knows in app.js).
for (const [track, own, other, O] of [['guitar', ACOUSTIC, 'eguitar', ELECTRIC], ['eguitar', ELECTRIC, 'guitar', ACOUSTIC]]) {
  const U = course(track);
  plan(own).forEach(({ key, level }, k) => C.add({ ...U[key], id: `${track}-${k + 1}`, key, level, same: !OWN.includes(key) && nth(O, key) ? `${other}-${nth(O, key)}` : undefined }));
}
})();
