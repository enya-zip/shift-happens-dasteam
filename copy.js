export const ROLES = [
  { name: "Elektro", person: "Mia", title: "Elektrikerin", asset: "elektro", icon: "ϟ", number: "01" },
  { name: "Holz", person: "Luca", title: "Schreiner", asset: "holz", icon: "⌑", number: "02" },
  { name: "Logistik", person: "Nora", title: "Logistikerin", asset: "logistik", icon: "▣", number: "03" },
  { name: "Produktion", person: "Amir", title: "Produktionsprofi", asset: "produktion", icon: "⚙", number: "04" },
];
export const SITES = ["Baustelle", "Werkstatt", "Logistikzentrum"];
export const LEVELS = [
  { name: "Frühschicht", note: "Erst mal reinkommen.", goal: 8 },
  { name: "Es läuft", note: "Vier Profis. Ein guter Plan.", goal: 12 },
  { name: "Auftragsspitze", note: "Jetzt kommt Bewegung rein.", goal: 15 },
  { name: "Alles gleichzeitig", note: "Prioritäten retten die Schicht.", goal: 18 },
  { name: "Unter Hochdruck", note: "Behalte den Engpass im Blick.", goal: 21 },
  { name: "Die perfekte Schicht", note: "Dein Team. Dein Meisterstück.", goal: 24 },
];
export const COPY = {
  connecting: "Deine Schicht wird vorbereitet …", connected: "Bereit für deine Schicht",
  reconnecting: "Verbindung wird wiederhergestellt …", offline: "Kurz offline. Wir verbinden dich wieder.",
  start: "Schicht starten", resume: "Weiter geht’s", pause: "Pause", ready: "Bereit",
  available: "Frei", working: "Im Einsatz", needs: "Gesucht", queued: "wartet",
  quiet: "Gerade alles im Griff.", dispatch: "Unterwegs. Dein Team packt an.",
  backup: "Verstärkung ist da!", complete: "Auftrag erledigt!", miss: "Auftrag verpasst. Den nächsten holen wir.",
  rush: "Auftragsspitze! Jetzt zählt dein Plan.",
  selected: role => role + " gewählt. Tippe auf einen passenden Auftrag.",
  needed: role => "Hier wird " + role + " gebraucht.",
  busy: "Diese Fachkraft ist gerade im Einsatz.",
  noWorker: "Die passende Fachkraft ist noch im Einsatz. Andere Aufträge zuerst?",
  jobs: "Aufträge", score: "Punkte", time: "Restzeit", streak: "Teamwork", free: "Frei",
  backupReady: "1× pro Schicht", backupUsed: "Verstärkung eingesetzt", backupNone: "Alle Aufträge sind bereits besetzt.",
  won: "SCHICHT GERETTET.", lost: "FAST GESCHAFFT.",
  wonNote: "Die richtigen Menschen. Am richtigen Ort.", lostNote: "Eine neue Runde. Ein besserer Plan.",
  next: "Nächste Schicht", retry: "Noch eine Runde", final: "Alle sechs Schichten geschafft!",
  shared: "Link kopiert. Fordere dein Team heraus.", shareFail: "Teile den Link aus der Adresszeile.",
  shareText: score => "Ich habe bei SHIFT HAPPENS " + score + " Punkte geholt. Rettet ihr die Schicht?",
  paused: "KURZ DURCHATMEN.", pausedNote: "Dein Team wartet auf dich. Die Zeit steht.",
  spectator: "Du schaust gerade zu. Starte deine eigene Schicht über den Hauptlink.",
  errors: {
    "wrong-role": "Das passt noch nicht. Wähle die gesuchte Berufsrolle.",
    "worker-busy": "Diese Fachkraft ist gerade im Einsatz.",
    "job-busy": "Dieser Auftrag ist schon besetzt.",
    "backup-used": "Deine Verstärkung ist für diese Schicht bereits eingesetzt.",
    "no-waiting": "Alle Aufträge sind bereits besetzt.",
    "not-found": "Der Auftrag hat sich geändert. Wähle den nächsten.",
    "not-running": "Starte die Schicht, um loszulegen.",
    "spectator": "Diese Schicht gehört bereits jemandem.",
  },
  unknownError: "Das hat gerade nicht geklappt. Versuch es nochmals.",
};


Object.assign(COPY, { soundOff: 'Sound ausschalten', soundOn: 'Sound einschalten', introHint: 'Orange markierten Auftrag antippen. Die passende Crew übernimmt.', teamArrived: 'DAS TEAM IST DA!', rushLabel: 'AUFTRAGSSPITZE!', teamworkLabel: 'TEAMWORK!', secondsUnit: ' Sekunden', starsUnit: ' Sterne', bufferUnit: ' Aufträge Puffer' });

export const ASSETS = {
  "world": "./assets/world.webp",
  "elektro": "./assets/elektro.webp",
  "holz": "./assets/holz.webp",
  "logistik": "./assets/logistik.webp",
  "produktion": "./assets/produktion.webp",
  "hero": "./assets/hero.webp",
  "music": "./assets/music.mp3",
  "dispatch": "./assets/dispatch.mp3",
  "complete": "./assets/complete.mp3",
  "backup": "./assets/backup.mp3"
};
