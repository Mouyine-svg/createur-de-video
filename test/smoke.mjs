// Test de fumée : réalisateur local + validation des réponses Gemini (fetch simulé). Aucun appel réseau.
import assert from 'node:assert/strict';
import { generateDirectorTimeline } from '../director/director.js';
import { CAT } from '../public/shared/poses.js';
const script = 'Stop! Hier sind drei Fehler. Erstens: dein Hook ist zu langsam. Zweitens: du sprichst zu leise. Folge mir!';
const same = (t) => t.shots.every((s, i) => i === 0 || s.pose !== t.shots[i - 1].pose);

delete process.env.GEMINI_API_KEY;
let t = await generateDirectorTimeline({ script, language: 'de' });
assert.equal(t.source, 'local'); assert.ok(same(t)); assert.ok(t.shots.length >= 4);
assert.ok(t.shots.every((s) => CAT.some((p) => p.id === s.pose)));

process.env.GEMINI_API_KEY = 'fake';
const mock = (payload, ok = true, status = 200) => { globalThis.fetch = async (url, init) => {
  assert.ok(!String(url).includes('key='), 'la clé ne doit pas être dans l’URL'); assert.equal(init.headers['x-goog-api-key'], 'fake');
  return { ok, status, text: async () => 'boom', json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }] }) }; }; };
// 1) bonne réponse, avec un geste inconnu et une répétition à corriger
mock({ shots: [{ text: 'Stop!', pose: 'surprise' }, { text: 'Hier sind drei Fehler.', pose: 'surprise' }, { text: 'Erstens: dein Hook ist zu langsam.', pose: 'inconnu' },
  { text: 'Zweitens: du sprichst zu leise.', pose: 'count_2' }, { text: 'Folge mir!', pose: 'point_camera', framing: 'close_up' }] });
t = await generateDirectorTimeline({ script, language: 'de' });
assert.equal(t.source, 'gemini'); assert.ok(same(t)); assert.ok(t.shots.every((s) => CAT.some((p) => p.id === s.pose)));
// 2) texte modifié → secours local
mock({ shots: [{ text: 'Tout autre texte sans rapport avec le script', pose: 'nod' }] });
t = await generateDirectorTimeline({ script, language: 'de' });
assert.equal(t.source, 'local'); assert.match(t.reason, /modifié/);
// 3) erreur HTTP → secours local
mock({}, false, 429); t = await generateDirectorTimeline({ script, language: 'de' });
assert.equal(t.source, 'local'); assert.match(t.reason, /429/);
// 4) poses de couple refusées hors mode couple
mock({ shots: script.split(/(?<=[.!:])\s+/).map((x) => ({ text: x, pose: 'hug' })) });
t = await generateDirectorTimeline({ script, language: 'de', mode: 'm' });
assert.ok(t.shots.every((s) => s.pose !== 'hug'));
console.log('OK : tous les tests passent');
