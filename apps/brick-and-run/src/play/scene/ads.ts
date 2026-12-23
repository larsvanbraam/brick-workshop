/** What Brickami is trying to sell, two to a billboard: its front, and what is on its back. */

export interface Ad {
  /** In big letters: a line each. */
  title: readonly string[];
  /** Under it, smaller. */
  line: string;
  /** An emoji or two, as large as there is room for. */
  icon?: string;
  ground: string;
  ink: string;
  /** The band at the bottom, and what is written on it. */
  band?: string;
  sender?: string;
}

const [NIGHT, CREAM, SUN, CORAL, TEAL, PINK, WHITE] = [
  '#1d2440', '#fff3d6', '#ffcf33', '#ff6f59', '#0fa3a3', '#ff8fc0', '#ffffff',
]; // prettier-ignore

export const ADS: readonly Ad[] = [
  { title: ['SUE PERGLUE'], line: 'Attorney at law. We stick to our story.', icon: '⚖️', ground: NIGHT, ink: SUN, band: CORAL, sender: 'Hurt? Bent? Chewed on? CALL SUE' },
  { title: ['BEND YOUR', 'KNEES!'], line: 'Dr. Hinge does what evolution would not.', icon: '🦵', ground: TEAL, ink: WHITE, band: NIGHT, sender: 'Results may be physically impossible' },
  { title: ['BIG FOOT', 'SLIPPERS'], line: 'Now with a sole of solid steel. You know why.', icon: '🥿', ground: CREAM, ink: '#8a2b1d', band: '#8a2b1d', sender: 'Walk at night. Without screaming.' },
  { title: ['INVISIBLE', 'PAINT'], line: 'Actual product shown.', ground: WHITE, ink: '#d9dde4', band: '#eef0f4', sender: '' },
  { title: ['CLIP-ON HAIR'], line: 'Bald by breakfast, blond by lunch.', icon: '💇', ground: PINK, ink: '#5b1440', band: '#5b1440', sender: 'Hats also. Never both.' },
  { title: ['FLAT', 'BASEPLATE', 'SOCIETY'], line: 'Do your own research. Mind the edge.', icon: '🌍', ground: '#3d8f4e', ink: WHITE, band: NIGHT, sender: 'Members all around the plate' },
  { title: ['YOUR AD HERE'], line: 'No. A bit to the left. Bit more. Perfect.', icon: '👈', ground: SUN, ink: NIGHT },
  { title: ['THIS IS THE', 'BACK OF IT'], line: 'The good one is on the other side.', icon: '🤷', ground: '#c9b48c', ink: '#4a3a1c' },
  { title: ['DIET BRICK'], line: 'Zero sugar. Zero fat. Still not food.', icon: '🥤', ground: '#d7263d', ink: WHITE, band: WHITE, sender: '0 out of 10 dentists' },
  { title: ['LOST'], line: 'One plate, 1 x 1, see-through. Last seen: carpet.', icon: '🔍', ground: WHITE, ink: NIGHT, band: CORAL, sender: 'REWARD: 1 plate, 1 x 1, see-through' },
  { title: ['UNLEADED', 'WATER'], line: 'Hydrate responsibly.', icon: '💧', ground: '#1b87d6', ink: WHITE, band: NIGHT, sender: 'Now also wet on the inside' },
  { title: ['BIG CHEESE'], line: 'Now with 40% more holes.', icon: '🧀', ground: '#ffb300', ink: '#5a3200', band: '#5a3200', sender: 'Same price. Less cheese.' },
  { title: ['VOTE FLATT'], line: 'For a smooth city. No studs, no surprises.', icon: '🗳️', ground: '#274690', ink: WHITE, band: CORAL, sender: 'Tyler Flatt for mayor. Again. Sorry.' },
  { title: ['SEPARATED?'], line: 'We help you split everything. Even the 2 x 3.', icon: '💔', ground: '#f26a1b', ink: WHITE, band: NIGHT, sender: 'Amicable Orange Tool & Partners' },
  { title: ['CLOUD', 'STORAGE'], line: 'If it rains, that was your holiday photos.', icon: '🌧️', ground: '#9fd3f5', ink: NIGHT, band: WHITE, sender: 'Your files are up there somewhere' },
  { title: ['MISSING', 'STEP 47?'], line: 'So are we. Please send it back.', icon: '📖', ground: CREAM, ink: NIGHT, band: SUN, sender: 'Bureau of Instructions' },
  { title: ['SPEED DATING'], line: 'Two studs apart. One click. No regrets.', icon: '💘', ground: '#b5179e', ink: WHITE, band: PINK, sender: 'Tuesdays, under the Missing Piece' },
  { title: ['TIMESHARE!'], line: 'Loose Fit Tower. Lean into luxury.', icon: '🏚️', ground: '#28536b', ink: CREAM, band: CORAL, sender: 'Bring your own spirit level' },
  { title: ['GYM'], line: 'Come for the arms. They do go up and down.', icon: '💪', ground: '#111111', ink: '#e8ff3a', band: '#e8ff3a', sender: 'Leg day cancelled until further notice' },
  { title: ['MIME SCHOOL'], line: '', icon: '🤐', ground: WHITE, ink: '#111111', band: '#111111', sender: '' },
  { title: ['USED TELEPORTER'], line: 'One owner. Several places.', icon: '🌀', ground: '#3a0ca3', ink: '#9bf6ff', band: '#9bf6ff', sender: 'Head and legs shipped separately' },
  { title: ['EAT AT', 'MACARONI’S'], line: 'The bends are load-bearing.', icon: '🍝', ground: '#2a9d5c', ink: WHITE, band: CORAL, sender: 'Ask for the corner table' },
  { title: ['ASK YOUR', 'DOCTOR'], line: 'Just ask. They get lonely too.', icon: '🩺', ground: '#dff5ea', ink: '#14532d', band: '#14532d', sender: 'Reassembly General' },
  { title: ['DO NOT', 'READ THIS'], line: 'You were driving.', icon: '👀', ground: SUN, ink: '#111111', band: '#d7263d', sender: 'Brickami Road Safety' },
  { title: ['HAUNTED?'], line: 'We check under the baseplate.', icon: '👻', ground: '#20123a', ink: '#c7f9cc', band: '#c7f9cc', sender: 'It was probably the cat. It has no cat.' },
  { title: ['SAND'], line: 'Get it before the tide does.', icon: '🏖️', ground: '#ffe2a8', ink: '#b3541e', band: TEAL, sender: 'Stud Beach. Free. Everywhere. In your car.' },
  { title: ['ESCAPE ROOM'], line: 'It is Level Three of the car park.', icon: '🅿️', ground: '#444b59', ink: SUN, band: SUN, sender: 'Current record: nine days' },
  { title: ['RENT A CROWD'], line: 'Everybody is doing it. For 12 studs an hour.', icon: '🙋', ground: CORAL, ink: WHITE, band: NIGHT, sender: 'As seen behind Tyler Flatt' },
  { title: ['50% OFF'], line: 'We will not say what fell off.', icon: '🏷️', ground: '#ffef5c', ink: '#d7263d', band: '#d7263d', sender: 'Clearance Sale Mile' },
  { title: ['THE FLOOR', 'IS LAVA'], line: 'Insurance for people who were warned.', icon: '🌋', ground: '#7a1f0d', ink: SUN, band: SUN, sender: 'Plate Mutual. No refunds. No shoes.' },
  { title: ['AIR GUITARS'], line: 'New and used. Strings sold separately.', icon: '🎸', ground: '#0b132b', ink: PINK, band: PINK, sender: 'Mike Stand’s Music Shed' },
  { title: ['NOTHING'], line: 'You already have everything. Drive on.', icon: '✨', ground: '#f4f1ea', ink: '#6b6b6b' },
]; // prettier-ignore
