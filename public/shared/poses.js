/* Catalogue des gestes du personnage dessiné (aucune image de référence).
   Partagé entre le navigateur et le serveur : uniquement des données et des fonctions pures.
   Angles en degrés : 0 = vers le bas, + = vers l'avant. aF/aB = [épaule, coude (en plus)]. */
export const D2R = Math.PI / 180;
export const BASE = {
  tor: 0, head: 0, aF: [8, 8], aB: [-6, 8], lF: [3, 3], lB: [-3, 3],
  air: 0, hg: 0, shr: 0, nod: 0, wave: 0, num: 0,
};
export const clone = (o) => JSON.parse(JSON.stringify(o));
export const P = (o) => Object.assign(clone(BASE), o);

const W1 = P({ tor: 3, aF: [-25, 15], aB: [25, 20], lF: [28, 8], lB: [-22, 25] });
const W2 = P({ tor: 3, aF: [25, 20], aB: [-25, 15], lF: [-22, 25], lB: [28, 8] });
const R1 = P({ tor: 14, aF: [55, 95], aB: [-50, 80], lF: [70, 75], lB: [-35, 55], air: 0.05 });
const R2 = P({ tor: 14, aF: [-50, 80], aB: [55, 95], lF: [-35, 55], lB: [70, 75], air: 0.05 });
const KNEEL = P({ tor: 4, head: 18, aF: [10, 20], aB: [4, 20], lF: [0, 90], lB: [-2, 92] });

/* k = mots-clés par langue (sans accents, minuscules). Une clé qui finit par un espace = mot entier.
   weak = indices faibles (pronoms…) qui ne comptent que si rien d'autre n'est trouvé. */
export const CAT = [
  /* ---------- Gestes de présentateur (pour parler face caméra) ---------- */
  { id: 'stand', name: 'Debout', desc: 'position neutre, écoute, phrase de transition', k: {} , frames: [P({ tor: -1, head: -3 })] },
  { id: 'talk', name: 'Parler (gestes variés)', desc: 'explique en bougeant les mains, plusieurs petits gestes enchaînés', k: {}, cyc: 1, fd: 0.9,
    frames: [P({ tor: 2, aF: [55, 60], aB: [40, 70] }), P({ tor: 1, head: -3, aF: [80, 35], aB: [-8, 12] }), P({ tor: 3, head: 3, aF: [30, 95], aB: [48, 65] })] },
  { id: 'hands_open', name: 'Mains ouvertes', desc: 'explique, présente, donne une raison', frames: [P({ tor: 2, aF: [55, 60], aB: [40, 70] })],
    k: { fr: ['explique', 'voici', 'voila', 'simple', 'facile', 'laisse moi', 'comprendre', 'raison', 'pourquoi', 'parce que'],
         de: ['hier sind', 'hier ist', 'lass mich', 'erklar', 'einfach', 'grund', 'warum', 'weil ', 'verstehen'],
         en: ['here is', 'here are', 'let me', 'explain', 'simple', 'reason', 'why ', 'because', 'understand'] } },
  { id: 'point_camera', name: 'Pointer vers le spectateur', desc: "s'adresse directement au spectateur, appel à l'action",
    frames: [P({ tor: 3, head: -2, aF: [100, 5], aB: [-6, 8] })],
    k: { fr: ['regarde', 'ecoute', 'abonne', 'suis moi', 'clique', 'lien en bio', 'commente', 'partage', 'a toi', 'retiens'],
         de: ['schau', 'hor zu', 'horen sie', 'folge', 'klick', 'link in', 'kommentier', 'teil ', 'du musst'],
         en: ['look', 'listen', 'follow', 'click', 'link in', 'comment', 'subscribe', 'share', 'you need'] },
    weak: { fr: ['toi ', 'tu ', 'vous '], de: ['du ', 'dir ', 'dich ', 'ihr ', 'euch '], en: ['you ', 'your '] } },
  { id: 'point_up', name: 'Doigt levé', desc: 'insiste : important, attention, astuce, à retenir', frames: [P({ tor: -3, head: -18, aF: [165, 5], aB: [-6, 8] })],
    k: { fr: ['important', 'attention', 'astuce', 'conseil', 'secret', 'erreur', 'le plus'],
         de: ['wichtig', 'achtung', 'tipp', 'trick', 'geheimnis', 'fehler', 'merke'],
         en: ['important', 'attention', 'careful', 'tip', 'trick', 'secret', 'mistake', 'remember'] } },
  { id: 'point_down', name: 'Pointer vers le bas', desc: 'montre « ici » ou « en dessous »', frames: [P({ tor: 4, head: 10, aF: [42, 0], aB: [-6, 8] })],
    k: { fr: ['ici', 'en bas', 'ci dessous', 'sous la video', 'juste en dessous'], de: ['hier ', 'unten', 'unter dem', 'darunter'], en: ['here ', 'below', 'down below', 'underneath'] } },
  { id: 'count_1', name: 'Compter : 1', desc: 'première étape / premier point (affiche 1)', frames: [P({ tor: 2, aF: [38, 135], aB: [-5, 10], num: 1 })],
    k: { fr: ['premier', 'premiere', 'premierement', 'etape 1', 'numero 1', 'numero un', 'point 1', '1 '],
         de: ['erstens', 'erste ', 'erster', 'zuerst', 'schritt 1', 'nummer 1', 'punkt 1', '1 '],
         en: ['first', 'firstly', 'step 1', 'number one', 'number 1', 'point 1', '1 '] } },
  { id: 'count_2', name: 'Compter : 2', desc: 'deuxième étape / deuxième point (affiche 2)', frames: [P({ tor: 2, aF: [38, 135], aB: [-5, 10], num: 2 })],
    k: { fr: ['deuxieme', 'deuxiemement', 'second', 'etape 2', 'numero 2', 'point 2', '2 '],
         de: ['zweitens', 'zweite', 'zweiter', 'schritt 2', 'nummer 2', 'punkt 2', '2 '],
         en: ['second', 'secondly', 'step 2', 'number two', 'number 2', 'point 2', '2 '] } },
  { id: 'count_3', name: 'Compter : 3', desc: 'troisième étape / troisième point (affiche 3)', frames: [P({ tor: 2, aF: [38, 135], aB: [-5, 10], num: 3 })],
    k: { fr: ['troisieme', 'troisiemement', 'etape 3', 'numero 3', 'point 3', '3 '],
         de: ['drittens', 'dritte', 'dritter', 'schritt 3', 'nummer 3', 'punkt 3', '3 '],
         en: ['third', 'thirdly', 'step 3', 'number three', 'number 3', 'point 3', '3 '] } },
  { id: 'shrug', name: 'Hausser les épaules', desc: "doute, ignorance, « peut-être », « tant pis »", frames: [P({ tor: -3, head: 13, aF: [32, 78], aB: [26, 76], shr: 1.8 })],
    k: { fr: ['peut etre', 'sais pas', 'aucune idee', 'bof', 'tant pis', 'je ne sais', 'qui sait'],
         de: ['vielleicht', 'keine ahnung', 'egal', 'weiss nicht', 'wer weiss', 'naja'],
         en: ['maybe', 'perhaps', 'no idea', 'whatever', 'who knows', 'dunno', 'not sure'] } },
  { id: 'nod', name: 'Hocher la tête', desc: 'approuve, confirme, « exactement », « oui »', frames: [P({ tor: 1, head: 2, aF: [30, 45], aB: [20, 50], nod: 1 })],
    k: { fr: ['oui ', 'exactement', 'd accord', 'tout a fait', 'bien sur', 'c est vrai', 'pareil'],
         de: ['ja ', 'genau', 'richtig', 'stimmt', 'klar ', 'absolut', 'naturlich'],
         en: ['yes', 'exactly', 'right ', 'correct', 'agree', 'true ', 'of course'] } },
  { id: 'surprise', name: 'Surprise', desc: 'choc, révélation, chiffre étonnant, accroche', frames: [P({ tor: -9, head: -14, aF: [62, 140], aB: [55, 140], air: 0.02 })],
    k: { fr: ['incroyable', 'choc', 'wow', 'impossible', 'serieux', 'folie', 'fou ', 'stop', 'arrete', 'jamais', 'personne ne'],
         de: ['unglaublich', 'krass', 'wahnsinn', 'schock', 'wirklich', 'stopp', 'stop ', 'niemals', 'niemand'],
         en: ['unbelievable', 'crazy', 'insane', 'shocking', 'really', 'stop', 'never', 'nobody'], all: ['wow', 'omg'] } },
  { id: 'wave', name: 'Saluer', desc: "dit bonjour / au revoir de la main", frames: [P({ tor: -1, head: -5, aF: [128, 38], aB: [-6, 8], wave: 1 })],
    k: { fr: ['salut', 'bonjour', 'coucou', 'bienvenue', 'au revoir', 'a bientot', 'bonsoir'], de: ['hallo', 'servus', 'willkommen', 'tschuss', 'bis bald', 'moin'], en: ['hello', 'hi ', 'hey', 'welcome', 'goodbye', 'bye', 'see you'] } },
  { id: 'think', name: 'Réfléchir', desc: 'se pose une question, doute, imagine', frames: [P({ tor: 5, head: 15, aF: [38, 135], aB: [12, 80] })],
    k: { fr: ['pense', 'reflechi', 'doute', 'question', 'hesit', 'imagine', 'probleme', 'et si '], de: ['denk', 'uberleg', 'zweifel', 'frage', 'stell dir vor', 'problem', 'was wenn'], en: ['think', 'wonder', 'doubt', 'question', 'imagine', 'problem', 'what if'] } },
  { id: 'cross', name: 'Bras croisés', desc: 'attend, patient, reste ferme', frames: [P({ tor: -2, head: 5, aF: [22, 72], aB: [18, 78] })],
    k: { fr: ['bras croises', 'croise les bras', 'attend', 'patient'], de: ['verschrankt', 'warte', 'geduld'], en: ['arms crossed', 'wait', 'patient'] } },

  /* ---------- Poses narratives (motivation, histoires) ---------- */
  { id: 'walk', name: 'Marcher', desc: 'avance, progresse', frames: [W1, W2, W1, W2], cyc: 1, fd: 0.42, sp: 0.8,
    k: { fr: ['march', 'avanc', 'balad', 'chemin'], de: ['gehen', 'geht ', 'lauft', 'weg ', 'spazier', 'voran'], en: ['walk', 'move forward', 'path', 'journey'] },
    couple: [{ m: W1, f: W1, dx: 0.46, ik: 'hold', sp: 0.8 }, { m: W2, f: W2, dx: 0.46, ik: 'hold', sp: 0.8 }, { m: W1, f: W1, dx: 0.46, ik: 'hold', sp: 0.8 }, { m: W2, f: W2, dx: 0.46, ik: 'hold', sp: 0.8 }] },
  { id: 'run', name: 'Courir', desc: 'court, sprinte, urgence', frames: [R1, R2, R1, R2], cyc: 1, fd: 0.22, sp: 2.2, cdx: 0.85,
    k: { fr: ['courir', 'court ', 'courent', 'course', 'sprint', 'vite'], de: ['rennen', 'rennt', 'lauf', 'sprint', 'schnell'], en: ['run', 'sprint', 'race', 'hurry', 'fast'] } },
  { id: 'sit', name: "S'asseoir", desc: 'assis sur un banc', frames: [P({ tor: 2, head: 6, aF: [25, 65], aB: [15, 60], lF: [88, 88], lB: [84, 86] })], prop: 1, cdx: 0.36,
    k: { fr: ['assis', 'assoi', 'banc'], de: ['sitz', 'setz', 'bank'], en: ['sit', 'seated', 'bench'] } },
  { id: 'sad', name: 'Triste', desc: 'tête baissée, découragé', frames: [P({ tor: 10, head: 32, aF: [6, 10], aB: [-4, 8] })],
    k: { fr: ['triste', 'tete baissee', 'baisse la tete', 'decourag', 'abattu', 'honte', 'deprim', 'seul '], de: ['traurig', 'entmutig', 'scham', 'einsam', 'allein'], en: ['sad', 'discourag', 'ashamed', 'lonely', 'alone', 'hopeless'] } },
  { id: 'cry', name: 'Pleurer', desc: 'visage dans les mains', frames: [P({ tor: 12, head: 26, aF: [32, 145], aB: [28, 140] })],
    k: { fr: ['pleur', 'larme', 'desespoir', 'sanglot'], de: ['wein', 'trane', 'verzweif'], en: ['cry', 'tears', 'despair'] } },
  { id: 'kneel', name: 'À genoux', desc: 'à genoux', frames: [KNEEL], cdx: 0.6,
    k: { fr: ['genou', 'agenouill'], de: ['knie'], en: ['kneel', 'knees'] } },
  { id: 'pray', name: 'Prier', desc: 'prie', frames: [P({ tor: 3, head: 14, aF: [25, 115], aB: [22, 110], lF: [0, 90], lB: [-2, 92] })], cdx: 0.6,
    k: { fr: ['prie', 'prier', 'priere'], de: ['beten', 'gebet'], en: ['pray', 'prayer'] } },
  { id: 'fall', name: 'Tomber', desc: 'tombe, chute', frames: [P({ tor: -32, head: -12, aF: [-120, 12], aB: [-100, 12], lF: [22, 42], lB: [8, 48] })], cdx: 0.75,
    k: { fr: ['tomb', 'chute'], de: ['fall', 'sturz', 'scheiter'], en: ['fall', 'fail', 'stumble'] } },
  { id: 'collapse', name: "S'effondrer", desc: 'à terre, craque', frames: [P({ tor: 70, head: 22, aF: [8, 0], aB: [4, 0], lF: [0, 90], lB: [-2, 92] })], cdx: 0.8,
    k: { fr: ['effondr', 'a terre', 'au sol', 'par terre', 'craque', 'echec'], de: ['zusammenbr', 'am boden', 'versagt', 'niederlage'], en: ['collapse', 'on the ground', 'breakdown', 'defeat'] } },
  { id: 'getup', name: 'Se relever', desc: 'se relève, rebondit', frames: [P({ tor: 40, head: 0, aF: [40, 12], aB: [30, 12], lF: [60, 70], lB: [8, 92] })], cdx: 0.75,
    k: { fr: ['releve', 'redress', 'rebond', 'se lev'], de: ['aufsteh', 'aufstehen', 'wieder auf', 'comeback'], en: ['get up', 'rise', 'bounce back', 'comeback'] } },
  { id: 'victory', name: 'Victoire', desc: 'bras levés, triomphe', frames: [P({ tor: -4, head: -18, aF: [150, 12], aB: [-150, 12], lF: [14, 10], lB: [-14, 10] })],
    k: { fr: ['victoire', 'triomph', 'leve les bras', 'bras leves', 'reussi', 'gagne', 'champion', 'succes', 'celebr', 'resultat'], de: ['sieg', 'erfolg', 'geschafft', 'gewonn', 'champion', 'feier'], en: ['victory', 'success', 'win ', 'won ', 'champion', 'celebrate', 'achieved'] } },
  { id: 'sky', name: 'Regarder le ciel', desc: 'regarde en haut, espoir', frames: [P({ tor: -6, head: -38, aF: [20, 8], aB: [-18, 8] })],
    k: { fr: ['ciel', 'regarde en haut', 'vers le haut', 'espoir', 'horizon', 'lumiere', 'soleil', 'avenir', 'reve'], de: ['himmel', 'hoffnung', 'horizont', 'licht', 'sonne', 'zukunft', 'traum'], en: ['sky', 'hope', 'horizon', 'light', 'sun', 'future', 'dream'] } },
  { id: 'open', name: 'Bras ouverts', desc: 'bras grands ouverts, liberté, accueil', frames: [P({ tor: -3, head: -14, aF: [95, 0], aB: [-95, 0] })], cdx: 0.98,
    k: { fr: ['ouvre les bras', 'bras ouverts', 'liberte', 'libere', 'accept'], de: ['offene arme', 'freiheit', 'befrei', 'akzeptier'], en: ['open arms', 'freedom', 'free ', 'accept'] } },
  { id: 'fist', name: 'Poing levé', desc: 'détermination, force, combat', frames: [P({ tor: 2, head: -8, aF: [145, 35], aB: [-5, 10], lF: [10, 5], lB: [-10, 5] })],
    k: { fr: ['poing', 'determin', 'combatt', 'se bat', 'lutte', 'force', 'courage', 'motiv', 'discipline', 'travail', 'objectif'], de: ['faust', 'kampf', 'stark', 'kraft', 'mut ', 'motivation', 'disziplin', 'durchhalt', 'ziel', 'arbeit'], en: ['fist', 'fight', 'strong', 'strength', 'courage', 'motivat', 'discipline', 'goal', 'hustle', 'work hard'] } },
  { id: 'push', name: 'Avancer contre le vent', desc: 'pousse, affronte', frames: [P({ tor: 22, head: -6, aF: [105, 5], aB: [95, 5], lF: [38, 12], lB: [-28, 5] })], sp: 0.5, cdx: 0.8,
    k: { fr: ['pouss', 'contre le vent', 'affront', 'obstacle'], de: ['schieb', 'gegen den wind', 'hindernis', 'stellen sich'], en: ['push', 'against the wind', 'obstacle', 'face '] } },
  { id: 'jump', name: 'Sauter', desc: 'saute de joie', frames: [P({ tor: -4, head: -8, aF: [155, 15], aB: [-155, 15], lF: [25, 55], lB: [-15, 60], air: 0.16 })], cdx: 0.65,
    k: { fr: ['saut', 'bondi'], de: ['sprung', 'spring', 'hupf'], en: ['jump', 'leap'] } },
  { id: 'lie', name: 'Allongé', desc: 'allongé, repos', frames: [P({ tor: -90, head: 0, aF: [85, 3], aB: [80, 3], lF: [88, 2], lB: [86, 2] })], solo: 1,
    k: { fr: ['allonge', 'couche', 'dort', 'repos', 'sommeil'], de: ['liegt', 'schlaf', 'ruhe', 'erholung'], en: ['lie down', 'sleep', 'rest '] } },
  { id: 'meditate', name: 'Méditer', desc: 'médite, calme', frames: [P({ tor: 0, head: 4, aF: [28, 62], aB: [22, 58], lF: [100, 170], lB: [95, 168] })], cdx: 0.6,
    k: { fr: ['medit', 'lotus', 'zen', 'calme', 'paix', 'respire'], de: ['meditier', 'ruhig', 'frieden', 'atme'], en: ['meditat', 'calm', 'peace', 'breathe'] } },
  { id: 'reach', name: 'Tendre la main', desc: 'tend la main', frames: [P({ tor: 6, head: -4, aF: [110, 5], aB: [-6, 8] })],
    k: { fr: ['tend la main', 'tendre la main', 'main tendue', 'aide'], de: ['hand reichen', 'reicht die hand', 'hilfe'], en: ['reach out', 'hand out', 'help '] },
    couple: [{ m: P({ tor: 6, head: -4, aF: [110, 5] }), f: P({ tor: 6, head: -4, aF: [110, 5] }), dm: 1, df: -1, dx: 0.6, ik: 'reach' }] },

  /* ---------- Poses de couple (uniquement en mode Couple) ---------- */
  { id: 'hold', name: 'Main dans la main', only: 'c', desc: 'se tiennent la main', cyc: 1, fd: 0.42, sp: 0.8, frames: [W1, W2],
    k: { fr: ['main dans la main', 'tiennent la main', 'tenir la main', 'se tienn'], de: ['hand in hand', 'halten hande'], en: ['hand in hand', 'holding hands'] },
    couple: [{ m: W1, f: W1, dx: 0.46, ik: 'hold', sp: 0.8 }, { m: W2, f: W2, dx: 0.46, ik: 'hold', sp: 0.8 }, { m: W1, f: W1, dx: 0.46, ik: 'hold', sp: 0.8 }, { m: W2, f: W2, dx: 0.46, ik: 'hold', sp: 0.8 }] },
  { id: 'hug', name: 'Câlin', only: 'c', desc: 'se prennent dans les bras', frames: [P({ tor: 6, head: 12 })],
    k: { fr: ['enlac', 'calin', 'serre dans les bras', 'embrass', 'etreinte', 'retrouvaille', 'reconcil'], de: ['umarm', 'kuss', 'versohn', 'wiedersehen'], en: ['hug', 'embrace', 'reunion', 'reconcil'] },
    couple: [{ m: P({ tor: 6, head: 12 }), f: P({ tor: 6, head: 12 }), dm: 1, df: -1, dx: 0.22, ik: 'hug' }] },
  { id: 'face', name: 'Face à face', only: 'c', desc: 'se regardent', frames: [P({ tor: -1, head: -4 })],
    k: { fr: ['face a face', 'se regardent', 'se fait face', 'se font face', 'se regarder'], de: ['gegenuber', 'sehen sich an'], en: ['face to face', 'look at each other'] },
    couple: [{ m: P({ tor: -1, head: -4 }), f: P({ tor: -1, head: -4 }), dm: 1, df: -1, dx: 0.6 }] },
  { id: 'back', name: 'Dos à dos', only: 'c', desc: 'se tournent le dos, dispute', frames: [P({ tor: 4, head: 14, aF: [20, 85], aB: [14, 88] })],
    k: { fr: ['dos a dos', 'se tournent le dos', 'tourne le dos', 'dispute'], de: ['rucken an rucken', 'streit', 'kehrt den rucken'], en: ['back to back', 'argument', 'turn their back'] },
    couple: [{ m: P({ tor: 4, head: 14, aF: [20, 85], aB: [14, 88] }), f: P({ tor: 4, head: 14, aF: [20, 85], aB: [14, 88] }), dm: -1, df: 1, dx: 0.17 }] },
  { id: 'apart', name: "S'éloigner", only: 'c', desc: "s'éloignent, rupture", cyc: 1, fd: 0.42, frames: [W1, W2],
    k: { fr: ['eloign', 'separ', 'quitte', 'partent', 'adieu', 'rupture'], de: ['entfern', 'trenn', 'verlass', 'abschied'], en: ['drift apart', 'separat', 'leave', 'breakup', 'farewell'] },
    couple: [{ m: W1, f: W1, dm: -1, df: 1, dx: 0.6 }, { m: W2, f: W2, dm: -1, df: 1, dx: 0.75 }, { m: W1, f: W1, dm: -1, df: 1, dx: 0.9 }, { m: W2, f: W2, dm: -1, df: 1, dx: 1.05 }] },
  { id: 'comfort', name: 'Consoler', only: 'c', desc: "l'un console l'autre", frames: [P({ tor: 4, head: 10 })],
    k: { fr: ['console', 'reconfort', 'soutien', 'soutient', 'epaule', 'accompagn'], de: ['trost', 'unterstutz', 'schulter', 'begleit'], en: ['comfort', 'support', 'shoulder', 'console'] },
    couple: [{ m: P({ tor: 4, head: 10 }), f: P({ tor: 10, head: 32, aF: [6, 10], aB: [-4, 8] }), dm: 1, df: 1, dx: 0.3, ik: 'comfort' }] },
];

export const BYID = Object.fromEntries(CAT.map((p) => [p.id, p]));
export const PRESENTER_IDS = ['stand', 'talk', 'hands_open', 'point_camera', 'point_up', 'point_down', 'count_1', 'count_2', 'count_3', 'shrug', 'nod', 'surprise', 'wave', 'think', 'cross'];
export const FRAMINGS = ['close_up', 'medium_close_up', 'medium_shot'];
export const EMOTIONS = ['neutral', 'urgent', 'curious', 'confident', 'surprised', 'empathetic'];
export const MODES = ['m', 'f', 'c'];

/* Poses autorisées selon le personnage choisi : H / F (solo) ou couple. */
export function allowedPoses(mode, extra = []) {
  return [...CAT, ...extra].filter((p) => (p.only ? p.only === mode : true) && !(p.solo && mode === 'c'));
}
