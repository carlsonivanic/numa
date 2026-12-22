// The "n" on a 24x24 grid (ink spans 3..21): two equal stems and one arch. All three are filled shapes.
// Also read by scripts/icons.mjs.
export const MARK_LEFT = 'M3 5.5A2.5 2.5 0 0 1 8 5.5V18.5A2.5 2.5 0 0 1 3 18.5Z'
// The arch springs out of the left stem, the way the shoulder of a lowercase n does.
export const MARK_ARCH =
  'M7.9 6.4C9.3 4.3 11.5 3 14.1 3C18.3 3 21 5.9 21 10.3V12H16V11C16 9 14.8 7.8 13 7.8C10.2 7.8 8 9.9 8 13Z'
// Right stem: flat where it meets the arch, round at the foot.
export const MARK_RIGHT = 'M16 12H21V18.5A2.5 2.5 0 0 1 16 18.5Z'
