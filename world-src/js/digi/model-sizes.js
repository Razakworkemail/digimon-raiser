// Real-life 1:1 scale heights in meters (1 unit = 1 m)
export const STAGE_HEIGHT = {
  baby1: 0.28, baby2: 0.42, child: 0.85, adult: 2.1,
  perfect: 3.4, ultimate: 5.2, superUltimate: 7.5,
};
const HUMANOID_RX = /ange|devi|lady|knight|gallant|alpha|magna|beelze|crusader|sakuya|rose|lilith|lucemon|mastemon|wizarmon|myotis|vamde/i;
const GIANT_RX = /grey|dra|tyrano|whale|seadra|exam|chaos|omni|omega|imperial|machinedra|mugendra/i;
export function speciesHeight(id, stage) {
  let h = STAGE_HEIGHT[stage] || 1.2;
  if (HUMANOID_RX.test(id)) {
    if (stage === 'perfect') h = 2.3;
    else if (stage === 'ultimate') h = 3.1;
    else if (stage === 'superUltimate') h = 3.8;
  } else if (GIANT_RX.test(id)) {
    if (stage === 'adult') h = 2.9;
    else if (stage === 'perfect') h = 4.6;
    else if (stage === 'ultimate') h = 6.6;
    else if (stage === 'superUltimate') h = 8.5;
  }
  return h;
}

