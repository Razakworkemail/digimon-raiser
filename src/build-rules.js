
const fs = require("fs");
const S = [
  ["botamon","Botamon","baby1","Free",1,1,null,null,"blob","#3b3b4f"],
  ["koromon","Koromon","baby2","Free",1,44,8,19,"blob","#f4a6c8"],
  ["agumon","Agumon","child","Vaccine",1,76,8,19,"dino","#f2b632"],
  ["betamon","Betamon","child","Virus",1,76,9,20,"amphibian","#7cc36a"],
  ["greymon","Greymon","adult","Vaccine",1,116,8,20,"dino","#e8742c"],
  ["tyrannomon","Tyrannomon","adult","Data",1,76,8,21,"dino","#d8453a"],
  ["devimon","Devimon","adult","Virus",1,108,9,21,"demon","#3a3a55"],
  ["meramon","Meramon","adult","Data",1,76,8,21,"flame","#f0602a"],
  ["airdramon","Airdramon","adult","Vaccine",1,108,8,21,"serpent","#7fb8e6"],
  ["seadramon","Seadramon","adult","Data",1,76,8,22,"serpent","#3d7fd6"],
  ["numemon","Numemon","adult","Virus",1,44,10,20,"slug","#9aa36b"],
  ["metalgreymon","Metal Greymon","perfect","Virus",1,108,8,21,"cyborg","#d9662b"],
  ["mamemon","Mamemon","perfect","Data",1,76,7,19,"round","#c9ccd6"],
  ["monzaemon","Monzaemon","perfect","Vaccine",1,108,9,19,"bear","#f0c33c"],
  ["punimon","Punimon","baby1","Free",2,1,null,null,"blob","#e2564f"],
  ["tsunomon","Tsunomon","baby2","Free",2,36,8,20,"blob","#e8a05a"],
  ["gabumon","Gabumon","child","Data",2,76,8,20,"dino","#f1d36b"],
  ["elecmon","Elecmon","child","Data",2,76,9,20,"quad","#d8453a"],
  ["kabuterimon","Kabuterimon","adult","Vaccine",2,116,8,21,"bug","#3f6fd1"],
  ["garurumon","Garurumon","adult","Vaccine",2,76,8,20,"quad","#dfe6f2"],
  ["angemon","Angemon","adult","Vaccine",2,108,7,20,"angel","#f5f1e6"],
  ["frigimon","Frigimon","adult","Vaccine",2,76,8,21,"bear","#e9f4fb"],
  ["birdramon","Birdramon","adult","Vaccine",2,108,8,21,"bird","#e2602c"],
  ["whamon","Whamon","adult","Vaccine",2,76,8,20,"whale","#4b6fa8"],
  ["vegiemon","Vegiemon","adult","Virus",2,44,10,23,"plant","#6fae4a"],
  ["skullgreymon","Skull Greymon","perfect","Virus",2,108,8,21,"skeleton","#cfcfcf"],
  ["metalmamemon","Metal Mamemon","perfect","Data",2,76,7,19,"round","#8f98a8"],
  ["vademon","Vademon","perfect","Virus",2,108,9,19,"alien","#9a86c9"],
  ["omegamon","Omegamon (DNA example)","ultimate","Vaccine",0,120,7,21,"knight","#f2f2f2"],
];
const species = {};
for (const [id,name,stage,attribute,version,lifespanHours,awakeFrom,awakeTo,shape,color] of S) {
  species[id] = { name, stage, attribute, version, lifespanHours, awakeFrom, awakeTo, sprite: { shape, color } };
}
const evos = [];
const E = (from, to, anyOf, extra = {}) => evos.push(Object.assign({ from, to, anyOf }, extra));

E("botamon","koromon",[{}]);
E("punimon","tsunomon",[{}]);
E("koromon","agumon",[{ careMistakes:[0,3] }]);
E("koromon","betamon",[{ careMistakes:[4,null] }]);
E("tsunomon","gabumon",[{ careMistakes:[0,3] }]);
E("tsunomon","elecmon",[{ careMistakes:[4,null] }]);

E("agumon","greymon",[{ careMistakes:[0,3], training:[32,null] }], { bonus:{ bond:[70,null], stats:{ attack:[30,null] } } });
E("agumon","devimon",[{ careMistakes:[0,3], training:[0,31] }]);
E("agumon","tyrannomon",[{ careMistakes:[4,null], training:[5,15], overfeed:[3,null], sleepDisturbances:[0,4] }], { bonus:{ stats:{ hp:[30,null] } } });
E("agumon","meramon",[{ careMistakes:[4,null], training:[16,null], overfeed:[3,null], sleepDisturbances:[0,6] }], { bonus:{ stats:{ speed:[25,null] } } });
E("agumon","numemon",[
  { careMistakes:[4,null], training:[0,4] },
  { careMistakes:[4,null], overfeed:[0,2] },
  { careMistakes:[4,null], training:[5,15], overfeed:[3,null], sleepDisturbances:[5,null] },
  { careMistakes:[4,null], training:[16,null], overfeed:[3,null], sleepDisturbances:[7,null] },
], { fallback:true });
E("betamon","devimon",[{ careMistakes:[0,3], training:[48,null] }], { bonus:{ bond:[70,null], stats:{ brains:[25,null] } } });
E("betamon","meramon",[{ careMistakes:[0,3], training:[0,47] }]);
E("betamon","airdramon",[{ careMistakes:[4,null], training:[8,31], overfeed:[0,3], sleepDisturbances:[9,null] }], { bonus:{ stats:{ speed:[25,null] } } });
E("betamon","seadramon",[{ careMistakes:[4,null], training:[8,31], overfeed:[4,null], sleepDisturbances:[0,8] }], { bonus:{ stats:{ defence:[25,null] } } });
E("betamon","numemon",[
  { careMistakes:[4,null], training:[0,7] },
  { careMistakes:[4,null], training:[32,null] },
  { careMistakes:[4,null], training:[8,31], overfeed:[3,null], sleepDisturbances:[9,null] },
  { careMistakes:[4,null], training:[8,31], overfeed:[0,3], sleepDisturbances:[0,8] },
], { fallback:true });
E("gabumon","kabuterimon",[{ careMistakes:[0,3], training:[48,null] }], { bonus:{ bond:[70,null], stats:{ defence:[30,null] } } });
E("gabumon","angemon",[{ careMistakes:[0,3], training:[0,47] }]);
E("gabumon","garurumon",[{ careMistakes:[4,null], training:[5,31], overfeed:[3,null], sleepDisturbances:[0,4] }], { bonus:{ stats:{ speed:[30,null] } } });
E("gabumon","frigimon",[{ careMistakes:[4,null], training:[32,null], overfeed:[3,null], sleepDisturbances:[0,6] }], { bonus:{ stats:{ hp:[30,null] } } });
E("gabumon","vegiemon",[
  { careMistakes:[4,null], training:[0,4] },
  { careMistakes:[4,null], overfeed:[0,2] },
  { careMistakes:[4,null], training:[5,31], overfeed:[3,null], sleepDisturbances:[5,null] },
  { careMistakes:[4,null], training:[32,null], overfeed:[3,null], sleepDisturbances:[7,null] },
], { fallback:true });
E("elecmon","angemon",[{ careMistakes:[0,3], training:[48,null] }], { bonus:{ bond:[70,null] } });
E("elecmon","birdramon",[{ careMistakes:[0,3], training:[0,47] }]);
E("elecmon","frigimon",[{ careMistakes:[4,null], training:[8,31], overfeed:[0,5], sleepDisturbances:[5,null] }], { bonus:{ stats:{ defence:[25,null] } } });
E("elecmon","whamon",[{ careMistakes:[4,null], training:[32,null], overfeed:[6,null], sleepDisturbances:[0,4] }], { bonus:{ stats:{ hp:[35,null] } } });
E("elecmon","vegiemon",[
  { careMistakes:[4,null], training:[0,7] },
  { careMistakes:[4,null], training:[8,31], overfeed:[6,null] },
  { careMistakes:[4,null], training:[8,31], sleepDisturbances:[0,4] },
  { careMistakes:[4,null], training:[32,null], overfeed:[0,5] },
  { careMistakes:[4,null], training:[32,null], sleepDisturbances:[5,null] },
], { fallback:true });

const P = [["greymon","metalgreymon"],["devimon","metalgreymon"],["airdramon","metalgreymon"],
  ["tyrannomon","mamemon"],["meramon","mamemon"],["seadramon","mamemon"],["numemon","monzaemon"],
  ["kabuterimon","skullgreymon"],["angemon","skullgreymon"],["birdramon","skullgreymon"],
  ["garurumon","metalmamemon"],["frigimon","metalmamemon"],["whamon","metalmamemon"],["vegiemon","vademon"]];
for (const [f,t] of P) E(f, t, [{ battles:[15,null], winScore:[9,null] }], { bonus:{ bond:[80,null] } });

evos.push({
  from: "metalgreymon", to: "omegamon", kind: "dna", example: true,
  partner: { species: ["metalmamemon"], consume: true },
  anyOf: [{ bond:[50,null] }],
  note: "EXAMPLE ONLY: Ver.1/2 have no canonical DNA digivolution. Triggered by the player from the partner slot, not by the timer."
});

const rules = {
  meta: {
    title: "Digimon raiser prototype rules",
    note: "Own data for this prototype, based on the V-Pet Ver.1 and Ver.2 evolution conditions. Ranges are [min, max], inclusive; null means no limit. Times are game hours/minutes.",
  },
  stages: [
    { id:"baby1", name:"Baby I" }, { id:"baby2", name:"Baby II" }, { id:"child", name:"Child" },
    { id:"adult", name:"Adult" }, { id:"perfect", name:"Perfect" }, { id:"ultimate", name:"Ultimate" },
    { id:"superUltimate", name:"Super Ultimate" }
  ],
  eggs: [
    { id:"botamon", version:1, label:"Version 1 egg (Botamon)" },
    { id:"punimon", version:2, label:"Version 2 egg (Punimon)" }
  ],
  species,
  evolutions: evos,
  evolutionRules: {
    pick: "random",
    bondWeighting: true,
    bonusRequiresBase: true,
    resetOnEvolve: ["careMistakes","training","overfeed","sleepDisturbances"],
    carryOver: ["battles","winScore","bond","stats"]
  },
  time: {
    defaultSpeed: 60,
    speeds: [ { label:"1x (real time)", value:1 }, { label:"60x (1 game hr = 1 real min)", value:60 }, { label:"300x", value:300 } ],
    maxCatchUpGameHours: 72,
    startClockHour: 8
  },
  care: {
    maxHearts: 4,
    hungerLossEveryHours: 4,
    strengthLossEveryHours: 6,
    poopEveryHours: 6,
    callWindowMinutes: 60,
    hungerCallFromStage: "baby2",
    meatWeight: 1,
    vitaminWeight: 2,
    vitaminStrength: 1,
    overfeedMinStage: "child",
    trainingStrengthCost: 1,
    trainingWeightLoss: 1,
    trainingSuccessChance: 0.75,
    failedTrainingCountsVersions: [1],
    trainingGains: { hp:{hp:3}, attack:{attack:3}, defence:{defence:3}, speed:{speed:3}, brains:{brains:3} },
    sickFromPoops: 4,
    poopSicknessChancePerHour: 0.25,
    vitaminOverdoseForSickness: 3,
    injuryChanceOnLoss: 0.2,
    minStageForCareMistakes: "baby2"
  },
  bond: {
    start: 30, min: 0, max: 100,
    feedOnTime: 2, praise: 3, play: 3, win: 3,
    careMistake: -6, unfairScold: -5, fairScold: 1, medicine: 1, clean: 1,
    praiseCooldownMinutes: 60
  },
  death: {
    emptyHeartsHours: 6,
    graceHours: 6,
    sickCountLimit: 10,
    injuredHours: 6,
    oldAgeCareMistakes: 5,
    oldAgeGraceHours: 12
  },
  battle: {
    minStage: "child",
    randomness: 0.35,
    weights: { hp:0.25, attack:1, defence:0.6, speed:0.5, brains:0.3 },
    winScoreMin: 0, winScoreMax: 15,
    winStatGain: { attack:1 },
    strengthCost: 1
  },
  startingStats: {
    baby1: { hp:5, attack:2, defence:2, speed:2, brains:2 },
    baby2: { hp:10, attack:5, defence:5, speed:5, brains:5 }
  },
  dna: { enabled: true }
};
fs.writeFileSync("/workspace/digimon-raiser/rules.json", JSON.stringify(rules, null, 2));
console.log(evos.length, Object.keys(species).length);
