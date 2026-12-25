export const NUMBERS = [20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];

export function missResult() {
  return { score: 0, label: 'FUORI BERSAGLIO', zone: 'miss', number: null, point: null };
}

// Used only when a zero is entered with the button and no location is known.
export function offBoardPoint(index = 0) {
  const angle = [Math.PI * 1.18, Math.PI * .82, 0][index % 3];
  return {x:Math.sin(angle)*.79,y:Math.cos(angle)*.79,z:.012};
}

export function evaluateThrow(remaining, result) {
  const nextScore = remaining - result.score;
  const validFinish = nextScore === 0 && (result.zone === 'double' || result.zone === 'bull');
  const bust = nextScore < 0 || nextScore === 1 || (nextScore === 0 && !validFinish);
  return { nextScore, validFinish, bust };
}

// Radii measured on the 1400px board image, expressed in texture pixels.
export function scoreBoardPoint(x, y, z = 0.012) {
  const radius = Math.hypot(x, y) / 0.708 * 700;
  if (radius > 505) return {...missResult(), point:{x,y,z}};
  const angle = ((Math.atan2(x, y) + Math.PI / 20) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  const number = NUMBERS[Math.floor(angle / (Math.PI * 2 / 20))];
  const point = { x, y, z };
  if (radius <= 21) return { score: 50, label: 'BULLSEYE', zone: 'bull', number: null, point };
  if (radius <= 48) return { score: 25, label: '25', zone: 'outerbull', number: null, point };
  if (radius >= 478) return { score: number * 2, label: `DOPPIO ${number}`, zone: 'double', number, point };
  if (radius >= 290 && radius <= 317) return { score: number * 3, label: `TRIPLO ${number}`, zone: 'triple', number, point };
  return { score: number, label: String(number), zone: 'single', number, point };
}
