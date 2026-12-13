export const roster = {
  vesper: { name: '해골 보병', scale: 1, speed: 1, force: 1, eyes: [0.3, 5, 9] },
  guard: { name: '해골 중갑병', scale: 1.1, speed: 0.79, force: 0.73, eyes: [0.35, 4.7, 8] },
  archer: { name: '해골 궁수', scale: 0.94, speed: 1.12, force: 1.08, eyes: [0.31, 7.6, 4.1] },
  knight: { name: '해골 기사', scale: 1.13, speed: 1.06, force: 0.91, eyes: [0.39, 3.45, 11] },
  king: { name: '해골 군주', scale: 1.49, speed: 0.78, force: 0.64, eyes: [10, 2.38, 0.11] },
  boss: { name: '일식의 기사', scale: 2.85, eyes: [0.24, 5.8, 16] },
};
export const models = Object.keys(roster);
export const roles = models.filter((role) => role !== 'boss');
export const formation = [
  'vesper',
  'archer',
  'knight',
  'vesper',
  'guard',
  'archer',
  'king',
  'knight',
  'vesper',
  'guard',
  'vesper',
  'archer',
];
