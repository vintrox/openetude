// Pictures of people playing. All of them are illustrations made for this app with a posable 3D model of a person
// (bones, joints and real instrument measurements), so each one shows the technique its lesson describes.
// Two pictures without a person were made with ChatGPT; see BY_CHATGPT. The files live in photos/ (photos/CREDITS.txt).
const PHOTOS = (() => {
  // Each entry: [file name in photos/, alt text]
  const P = {
    pHands: ['piano-hands.jpg', 'Two hands on piano keys, seen from the front and above, fingers curved'],
    pSide: ['piano-side-view.jpg', 'Side view of a person seated on the front half of a bench at an upright piano, back tall, forearms level with the keys'],
    pGirl: ['piano-seated.jpg', 'A player seated at an upright piano, both hands on the keys'],
    gSit: ['guitar-seated.jpg', 'A seated player with an acoustic guitar on the thigh, one hand on the neck and the other over the sound hole'],
    gPick: ['guitar-pick.jpg', 'A hand holding a pick between thumb and index finger over guitar strings'],
    gBarre1: ['guitar-barre-front.jpg', 'F major barre chord seen from the front'],
    gBarre2: ['guitar-barre-neck.jpg', 'F major barre chord seen along the neck'],
    gFinger: ['guitar-fingerstyle.jpg', 'Right hand plucking guitar strings over the sound hole, thumb on a bass string'],
  };
  // Orchestral instruments: one picture of each being played.
  Object.entries({
    violin: 'A violinist playing, the violin on the left collarbone and the bow on the strings',
    viola: 'A viola player, the jaw on the chin rest, the bow on the strings and the left hand on the fingerboard',
    cello: 'A seated cellist, the cello leaning back against the chest with the endpin on the floor',
    bass: 'A player standing with the double bass and drawing the bow',
    flute: 'A flute player: the lip plate under the lower lip and both hands on the keys',
    oboe: 'A seated oboe player, the oboe angled down in front',
    clarinet: 'A seated clarinet player, the clarinet angled down in front',
    bassoon: 'A seated bassoon player, the bassoon angled across the body with the bocal at the mouth',
    trumpet: 'A trumpet player, both hands on the instrument',
    horn: 'A seated French horn player, right hand inside the bell',
    trombone: 'A standing trombonist, the slide pushed out by the right hand',
    tuba: 'A seated tuba player, the tuba on the lap and the bell pointing up',
    percussion: 'A player standing at a snare drum, sticks held low over the head',
    mallets: 'A player at a marimba, a mallet in each hand low over the bars',
    timpani: 'A player standing behind two timpani, a mallet in each hand',
  }).forEach(([id, alt]) => (P['o:' + id] = [`orch-${id}.jpg`, alt]));
  const an = name => (/^[AEF]/.test(name) ? 'an ' : 'a ') + name;      // an Em chord, a Dm chord
  // One picture per chord. The fingers are the ones in the chord's diagram (FING in curriculum-core.js).
  ['Em', 'Am', 'E', 'G', 'C', 'D', 'A', 'Dm', 'F', 'Fm', 'Bm', 'A7', 'D7', 'E7']
    .forEach(name => (P['chord:' + name] = [`chord-${name}.jpg`, `Fretting hand holding ${an(name)} chord on an acoustic guitar`]));

  // The same pictures with an electric guitar, for its own course: 'e:' before the name.
  Object.entries({
    gSit: ['eguitar-seated.jpg', 'A seated player with a blue electric guitar on the thigh, one hand on the neck and the other over the pickups'],
    gPick: ['eguitar-pick.jpg', 'A hand holding a pick between thumb and index finger over the strings of an electric guitar'],
    gBarre1: ['eguitar-barre-front.jpg', 'F major barre chord on an electric guitar, seen from the front'],
    gBarre2: ['eguitar-barre-neck.jpg', 'F major barre chord on an electric guitar, seen along the neck'],
  }).forEach(([key, v]) => (P['e:' + key] = v));
  ['G5', 'Em', 'Am', 'E', 'G', 'C', 'D', 'A', 'Dm', 'F', 'Fm', 'Bm', 'A7', 'D7', 'E7']
    .forEach(name => (P['e:chord:' + name] = [`echord-${name}.jpg`, `Fretting hand holding ${name === 'G5' ? 'a G5 power chord at the 3rd fret' : an(name) + ' chord'} on an electric guitar`]));

  const LICENCE = '<a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener">CC BY-NC-SA 4.0</a>';
  const BY_CHATGPT = ['timpani-strike', 'trombone-positions'];
  const credit = name => `Illustration made for this app with ${BY_CHATGPT.includes(name) ? 'ChatGPT (OpenAI)' : 'a posable 3D model (Blender)'} · ${LICENCE}`;
  // Browsers keep a picture for a day. Raise this number when a picture is replaced under the same file name, so that
  // nobody sees the old picture above the new caption.
  const EDITION = 3;
  const figure = (file, alt, caption, w, from) => `<figure class="photo" style="width:${w}px"><img src="photos/${file}?v=${EDITION}" alt="${alt}" loading="lazy">
      <figcaption>${caption || ''}<span class="credit">${credit(from)}</span></figcaption></figure>`;
  // gallery(['violin', 'Violin'], …) -> small pictures of instruments being played, side by side, with one credit for all
  const gallery = (...list) => `<div class="gallery">${list.map(([id, name]) => `<figure><img src="photos/${P['o:' + id][0]}?v=${EDITION}" alt="${P['o:' + id][1]}" loading="lazy"><figcaption>${name}</figcaption></figure>`).join('')}</div><p class="credit gallerycredit">${credit('').replace('Illustration', 'Illustrations')}</p>`;
  // photo('gSit', 'caption') -> <figure> with the picture, caption and credit
  const photo = (key, caption, w = 300) => (P[key] ? figure(P[key][0], P[key][1], caption, w) : '');
  // Pictures of one technique at a time (see tools/illustrations/LIST.md). Lessons call ill(name) at fixed
  // spots; a spot shows nothing until its picture is listed here as name: alt text (the file is photos/ill-<name>.jpg).
  const ILLUS = {
    'oboe-hold': 'A seated oboe player seen from the right: the oboe angled down and forward from the lips, the left hand on the upper joint, the right hand on the lower joint with the thumb underneath',
    'piano-black-keys': 'A right hand seen from above, slid slightly into the keyboard: index, middle and ring fingers on the three black keys F sharp, G sharp and A sharp, the thumb on E and the little finger on B',
    'timpani-strike': 'Timpani diagram: from above, a dot on the drumhead about a hand-width in from the rim on the player side; from the side, the mallet striking that spot and bouncing back up',
    'bass-hold': 'A standing double bass player: the bass leaning into the left hip, the nut about level with the forehead, the left hand high on the neck with the thumb behind, the right hand plucking near the end of the fingerboard',
    'mallets-grip': 'Xylophone mallets from the player view, palms down: each mallet held between the thumb and index finger, the other fingers loosely around the shaft, the two mallets forming a V over the bars',
    'bassoon-hold': 'A seated bassoon player: the boot by the right hip, the bassoon rising diagonally past the left shoulder, the crook to the lips, left hand above and right hand below',
    'guitar-fretting-fingers': 'Left hand on a guitar neck, one finger per fret on the thinnest string: index in fret 1, middle in fret 2, ring in fret 3 and little finger in fret 4, each just behind its fret',
    'violin-left-hand': 'Left hand on a violin fingerboard, fingertips on the A string: index, middle a whole step higher, ring close beside it, little finger a whole step above that; the thumb on the side of the neck opposite the first finger',
    'guitar-palm-mute': 'Palm muting: the outer edge of the picking hand resting lightly on the strings at the bridge, holding a pick',
    'trumpet-hold': 'Close-up of a right hand on the trumpet: index, middle and ring fingertips on valves 1, 2 and 3, the little finger resting on the hook, the thumb out of sight under the lead pipe',
    'tuba-hold': 'A seated tuba player sitting upright, the tuba resting on the lap with the mouthpiece at the lips, three fingertips of the right hand on the valve caps, the left hand steadying the large tubing',
    'trombone-positions': 'A trombone from the side with the slide closed, and the seven slide positions marked 1 (closed) to 7 (furthest out) along the slide',
    'clarinet-hands': 'A seated clarinet player in profile: the clarinet angled out from the body, left hand on the upper joint, right hand on the lower joint',
    'cello-hold': 'A seated cellist from the front: the cello between the knees with the endpin on the floor, the neck by the left ear, the bow drawn level across the strings',
    'horn-right-hand': 'A close view of a horn from the right-hand side of the player: the bell resting on the right thigh, the right hand reaching over the rim into the bell, the left hand on the valves',
    'flute-embouchure': 'A flute player from the front: the flute level and parallel to the lips, the lip plate just under the lower lip, which covers part of the embouchure hole',
    'snare-grip': 'Matched grip seen from the player: both hands palms down, each stick held between thumb and index finger, the tips forming a V over the center of a snare drum',
    'guitar-strum': 'A right hand holding a pick between thumb and index finger, strumming over the sound hole',
    'eguitar-strum': 'A right hand holding a pick between thumb and index finger, strumming over the pickups of an electric guitar',
    'eguitar-palm-mute': 'Palm muting on an electric guitar: the outer edge of the picking hand resting lightly on the strings at the bridge, holding a pick',
    'violin-hold': 'A violinist from the waist up: the violin on the left collarbone, jaw on the chin rest, scroll pointing out to the left, left hand on the neck, right arm hanging relaxed',
    'violin-bow-hold': 'Right hand holding a violin bow at the frog: thumb bent under the stick at the corner of the frog, index finger on the grip, middle finger opposite the thumb, ring finger over the frog, little finger on top of the stick near the screw',
    'guitar-fret-placement': 'A fingertip pressing a guitar string close behind a fret (marked right), and an inset of the finger pressing mid-way between two frets (marked wrong)',
    'piano-hand-shape': 'Side view of a right hand on the keys: knuckles arched, fingers curved, fingertips on the keys, wrist level',
    'piano-finger-numbers': 'Both hands on a piano keyboard seen from above, each finger numbered: thumbs 1, index 2, middle 3, ring 4, little fingers 5',
  };
  function ill(name, caption, w = 320) {
    const alt = ILLUS[name];
    if (!alt) return '';
    return figure(`ill-${name}.jpg`, alt, caption, w, name);
  }
  const illFigs = (name, caption, w) => { const f = ill(name, caption, w); return f ? `<div class="figs">${f}</div>` : ''; };
  const chordPhoto = (name, w, electric) => photo((electric ? 'e:' : '') + 'chord:' + name, name === 'G5' ? 'G5: index finger at fret 3, ring and little fingers at fret 5. The middle finger is only in the air.' : `${name} chord, with the same fingers as the numbers in the diagram.`, w);
  return { photo, gallery, chordPhoto, ill, illFigs, has: key => !!P[key], hasIll: name => !!ILLUS[name], list: P, illus: ILLUS };
})();
