# MB Automation Studio

Colle un script : un personnage dessiné (silhouette blanche + projecteur) le joue, avec un geste différent à chaque phrase
(surprise, mains ouvertes, doigt levé, compter 1-2-3, pointer vers toi, hausser les épaules…) et des petits mouvements continus.
Aucune image de référence : le personnage est dessiné par le code. Export de la vidéo verticale 9:16 directement dans le navigateur.

## Lancer

```bash
npm install
cp .env.example .env     # puis remplis les clés (facultatif)
npm start                # http://localhost:3000
npm test                 # vérifie le réalisateur (sans réseau)
```

## Clés (toutes facultatives)

| Variable | Rôle |
|---|---|
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Gemini choisit les gestes selon le sens. Sans clé ou en cas d'erreur : choix par mots-clés (DE/FR/EN), l'appli marche quand même. |
| `OPENAI_API_KEY`, `OPENAI_TTS_MODEL` | Voix MP3 enregistrée dans la vidéo. |
| `PORT`, `RATE_MAX` | Port (3000) et nombre de générations par 15 min et par IP (40). |

## Voix : ce qui est possible

- **Voix du navigateur** : aperçu avec voix, mais le navigateur ne permet pas de l'enregistrer → la vidéo exportée est muette (tu ajoutes ta voix dans TikTok/CapCut).
- **Voix MP3 (OpenAI)** : la voix est incluse dans la vidéo, et la durée de chaque plan suit la voix.
- **Sans voix** : vidéo muette, durée selon la vitesse de lecture réglée.

## Structure

- `server.mjs` : API `/api/director` (script → plans + gestes), `/api/config`.
- `director/` : réalisateur (Gemini + secours), voix OpenAI.
- `public/shared/poses.js` : catalogue des gestes et mots-clés. Pour ajouter un geste, ajoute une entrée dans `CAT`.
- `public/figure.js` : dessin du personnage. `public/studio.js` : interface, lecture, export.
