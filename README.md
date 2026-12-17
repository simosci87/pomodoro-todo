# Pomodoro + Todo

Una web app statica: pianifichi i todo con un timer di 20 minuti, poi lavori a pomodori con pause di riflessione.

## Uso

Apri `index.html` nel browser. Non servono installazioni né build.

## Come funziona una sessione

1. **Pianificazione** (20 min): scrivi i todo e stima quanti pomodori servono.
2. **Focus** (25 min): lavori su un solo todo.
3. **Riflessione** (5 min, 15 ogni 4 pomodori): segni se il todo è fatto, scrivi una nota, scegli il prossimo.
4. Dopo il numero di pomodori previsto (4) la sessione si chiude con un'ultima riflessione.

Durate e numero di pomodori si cambiano in **Impostazioni**, prima di iniziare i pomodori.

## Dati

Tutto resta nel `localStorage` del browser, separato per indirizzo: i dati creati aprendo il file in locale non compaiono sul sito pubblicato.

## Pubblicazione su Vercel

È un sito statico con `index.html` nella root: preset "Other", nessun comando di build.
