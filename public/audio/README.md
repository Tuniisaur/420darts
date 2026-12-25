# Audio autorizzati

Gli effetti WAV originali sono generati con scripts/generate-audio.mjs e riprodotti dal browser. La voce predefinita usa il sintetizzatore del dispositivo e non è una voce ufficiale PDC.

Per usare registrazioni con i necessari diritti, inserire i file in questa cartella e indicare i percorsi in src/audioPack.json. Le chiavi effects sono bull, 180 e win. Le chiavi voiceEvents sono win, bust e 180. La mappa scores usa il punteggio numerico da 0 a 180. I percorsi devono iniziare con /audio/.

Esempio di voce per 60 punti: "scores": {"60": "/audio/60.mp3"}.
