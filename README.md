# Daily

Deine persönliche Alltags-App (PWA, iPhone zuerst, läuft auch am Mac), mit vier Tabs:

- **Heute** zeigt nur, was gerade zählt: Schule, Klausuren, Aufgaben, Training, bald fällige Verleihsachen, abends den Tagesabschluss.
- **Alltag** sammelt alle Bereiche: Schule und Klausuren, Aufgaben, Training, Verliehen und geschuldet.
- **Depot** hat Überblick, Positionen und News und ist immer gesperrt (Face ID, Touch ID oder Passwort).
- **Mehr** enthält die Einstellungen.

- Adresse: `https://eric-yeah.github.io/Daily-App/`
- Look: `src/styles/tokens.css`. In [`design/`](design/) liegt der alte Entwurf bis 0.18 (Archiv, wird nicht ausgeliefert). Der Projektbrief liegt nur lokal und ist nicht im Repository.

> **Informationen, keine Anlageberatung.** KI-Zusammenfassungen können Fehler enthalten, bitte das Original prüfen.

## Stand

| Meilenstein | Inhalt | Status |
|---|---|---|
| M1 | Oberfläche mit Beispieldaten, PWA, Deploy | **fertig** |
| M2 | Supabase, Login, Face-ID-Sperre | **fertig** |
| M3 | Depot: Positionen, Gruppen, CSV-Import | **fertig** |
| M4 | Kurse (Yahoo + EODHD, kostenlos) | **fertig** (einmal einrichten, siehe „Kurse“) |
| M5 | News und KI (Claude Haiku 5.5) | **fertig** (KI-Schlüssel trägst du selbst ein) |
| M6 | Briefings vorab + Push | **fertig** |
| M7 | Overload und Study App | **fertig** (Training ohne Plan) |
| M8 | Feinschliff, Passkey-Login | **fertig** (Passkey einmal im Dashboard einschalten, Supabase-Beta) |

**Vorlesen:** Unter „Heute“ liest die Taste „Dein Tag anhören“ Schule, Klausuren und Training vor, also das, was dort gerade steht. Finanzen, Aufgaben und Verliehenes werden nie vorgelesen. Die Stimme kommt von Google Cloud Text-to-Speech über die Edge Function `daily-speech` (nur der Text wird übertragen, nur für den Owner). Der API-Schlüssel liegt als Supabase-Secret `DAILY_GOOGLE_TTS_API_KEY` (in der Google-Cloud-Console auf die Cloud Text-to-Speech API eingeschränkt). Die Function zählt die Zeichen in `daily.ai_usage` (Modell `google-tts`) und stoppt bei 800.000 Zeichen im Monat, unter dem kostenlosen Kontingent von Google. Stimme und Tempo unter Mehr → Vorlesen.

Beispieldaten gibt es nur noch, solange du **keine Positionen** angelegt hast. Dann steht oben „Beispieldaten · keine echten Kurse“; unter **Mehr → Beispieldaten anzeigen** schaltest du sie aus. Sobald Positionen da sind, ist alles echt: Anmeldung, Einstellungen, Aufgaben, Zeile zum Tag, Depot (Positionen, Gruppen, CSV), Kurse, Indizes und US-Markt, Meldungen mit KI-Kurzfassung, Markttermine, Briefings, Push, Training aus Overload und „Dein Tag“ aus der Study App. Das Wetter fehlt noch.

## Lokal starten

Voraussetzung: [Node.js](https://nodejs.org/) 24.

```bash
npm install
```

```bash
npm run dev
```

Dann im Browser `http://localhost:5173/Daily-App/` öffnen. Mit `?demo` (`http://localhost:5173/Daily-App/?demo`) läuft die App lokal ohne Anmeldung mit einem leeren Speicher im Browser, praktisch zum Ausprobieren. Den Demo-Modus gibt es nur lokal, nicht in der veröffentlichten App. Im Browser-Entwicklermodus die Breite auf 390 px stellen, so wie im Design.

### Testmodus für die Uhrzeit

Welche Ansicht vorgewählt ist und was die Countdowns anzeigen, hängt von der Uhrzeit ab. Zum Testen kannst du sie festlegen, und zwar als **Berliner Zeit**:

- Morgen: `http://localhost:5173/Daily-App/?now=2026-10-12T07:30`
- Nachmittag (wie im Mockup): `http://localhost:5173/Daily-App/?now=2026-10-12T14:32`
- Abend (wie im Mockup): `http://localhost:5173/Daily-App/?now=2026-10-12T17:45`
- Wochenende: `http://localhost:5173/Daily-App/?now=2026-10-10T12:00`

### Weitere Befehle

| Befehl | Was er macht |
|---|---|
| `npm test` | Tests (Zahlenformat, Zeitlogik, Sperre, Aufgaben, Verliehenes, ISIN, CSV inkl. Mac-Formate, Depot-Berechnung) |
| `npm run test:db` | Datenbank-Tests: Migrationen und Row Level Security in einer Test-Datenbank (nie die echte) |
| `npm run test:e2e` | Browser-Test für Depot-Sperre und Vorlesen: baut die App wie veröffentlicht (mit CSP und Service Worker), prüft bei 390 px, dass das Depot gesperrt ist und vorher keine Finanzdaten lädt, tippt auf „Dein Tag anhören“ und prüft, dass echtes MP3 abspielt (Pause, Weiter, Vor, Zurück). Google und Supabase sind dabei nachgebildet. Braucht einen Playwright-Chromium |
| `npm run check:public` | Prüft, dass nichts Privates im Code steht |
| `npm run build` | Typprüfung + fertige App in `dist/` |
| `npm run preview` | Den Build lokal ansehen (mit Service Worker und CSP) |

## Veröffentlichen (GitHub Pages)

Jeder Push auf `main` baut die App automatisch und veröffentlicht sie (`.github/workflows/deploy.yml`). Vorher laufen `npm run check:public` (keine Schlüssel, E-Mail-Adressen oder Rechnernamen im Code), die Tests, die Datenbank-Tests und eine Prüfung, dass kein Schlüssel im Build steckt.

### Neue Versionen

Gibt es eine neue Version, zeigt Daily unten „Neue Version verfügbar“ mit **Aktualisieren**. Danach erscheint einmal „Neu in Version …“ mit den Neuerungen; alle früheren stehen unter *Mehr → Was ist neu*. Die Texte pflegt man in `src/lib/releaseNotes.ts`, die Versionsnummer in `package.json`.

### Am iPhone installieren

1. In **Safari** `https://eric-yeah.github.io/Daily-App/` öffnen.
2. Teilen-Symbol (Quadrat mit Pfeil) → **Zum Home-Bildschirm** → *Hinzufügen*.
3. Ab jetzt die App über das Symbol starten. Nur so funktionieren später auch Push-Nachrichten (iOS 16.4 oder neuer).

### Am Mac installieren

Daily läuft am Mac in jedem aktuellen Browser. Als eigene App im Dock:

- **Safari** (macOS 14 oder neuer): `https://eric-yeah.github.io/Daily-App/` öffnen → Menü **Ablage → Zum Dock hinzufügen** → *Hinzufügen*.
- **Chrome oder Edge:** Adressleiste → Symbol *Installieren* (oder Menü ⋮ → *Daily installieren*).

Ab einer Fensterbreite von 900 px steht die Navigation links (Seitenleiste), darunter wie am iPhone unten. Am Mac geht Push (macOS 13 oder neuer) und Touch ID für die App-Sperre.

### Gleicher Stand auf iPhone und Mac

Beide Geräte melden sich mit demselben Konto an und lesen dieselben Tabellen in Supabase; Aufgaben, Depot, Einstellungen, Notizen, Meldungen und Briefings sind deshalb überall gleich. Es gibt keinen zweiten Speicher und keine zusätzliche Schnittstelle. Damit ein offenes Fenster nicht veraltet, lädt Daily beim Zurückkehren ins Fenster, wenn die Verbindung zurückkommt und alle 2 Minuten neu (`src/lib/resync.ts`); das sind dieselben gesicherten Abfragen wie sonst.

**Pro Gerät** bleiben mit Absicht: die App-Sperre (Touch ID am Mac, Face ID am iPhone), der Passkey, die Push-Anmeldung und die Anmeldung selbst. Am Mac einmal einrichten: *Mehr → Sicherheit* (Sperre und Passkey) und *Mehr → Benachrichtigungen*. Der letzte Stand liegt auch am Mac nur im Arbeitsspeicher. Zum Absichern: am Mac die Sperre einschalten und bei fremden Rechnern abmelden (*Mehr → Sicherheit → Abmelden*).

## Supabase (ab M2)

Daily nutzt das **Supabase-Projekt der Study App**, aber nur ein eigenes Schema `daily`. An den Tabellen der Study App ändert Daily nichts. Du meldest dich mit deinem Study-App-Konto an.

Weil die Study App Registrierungen für Freunde erlaubt, reicht „angemeldet“ nicht: Nur Konten in der Tabelle `daily.owner` sehen und schreiben Daten in Daily. Das prüft die Datenbank selbst (Row Level Security), nicht nur die App.

### Einmalig einrichten (du klickst)

Alles im Supabase-Dashboard, im **Projekt der Study App**:

1. **Tabellen anlegen:** links *SQL Editor* → *+ New query* → den kompletten Inhalt von [`supabase/migrations/0001_daily_core.sql`](supabase/migrations/0001_daily_core.sql) einfügen → *Run*. Unten muss „Success. No rows returned“ stehen.
2. **Schema freigeben:** *Integrations* → *Data API* → *Settings* → bei *Exposed schemas* `daily` anhaken → *Save*. (`public` und `graphql_public` bleiben drin.)
   - **Wichtig:** Unter *Exposed tables* stehen die `daily.…`-Tabellen orange mit Warnsymbol („custom grants“). Dort **nichts anklicken**: Das würde die bewusst strengen Rechte (kein Zugriff ohne Anmeldung, `daily.owner` nicht beschreibbar) durch Standardrechte ersetzen.
3. **Dich als Besitzer eintragen:** wieder *SQL Editor* → *+ New query* → folgende Zeile einfügen, **deine E-Mail-Adresse** statt `DEINE@EMAIL` eintragen → *Run*:
   ```sql
   insert into daily.owner (user_id) select id from auth.users where email = 'DEINE@EMAIL';
   ```
   Es muss „1 row affected“ (oder „Success“) stehen. Danach die Abfrage links in der Liste löschen (⋯ → *Delete*), damit deine Adresse dort nicht liegen bleibt.
4. Fertig. Die Projekt-Adresse und der öffentliche `anon`-Schlüssel sind schon als Variablen im GitHub-Repository eingetragen.

Neue Migrationen kommen später genauso als nummerierte Dateien in `supabase/migrations/` und werden im SQL Editor ausgeführt. Welche schon gelaufen sind, zeigt `select * from daily.schema_migrations;`.

### Anmelden und Face ID

1. App öffnen → mit E-Mail und Passwort deines Study-App-Kontos anmelden. Du bleibst danach angemeldet.
2. *Mehr* → *Sicherheit* → **Einrichten** → Face ID bestätigen (am Mac Touch ID).
3. Ab jetzt öffnest du damit das **Depot**. Es ist immer gesperrt, lädt seine Daten erst nach dem Entsperren und sperrt sich wieder, wenn Daily länger im Hintergrund war (einstellbar, Standard 5 Minuten). Ohne Face ID geht es mit deinem Passwort.
4. Auf Wunsch *Mehr* → *Sicherheit* → **Ganze App sperren**: Dann fragt Daily schon beim Öffnen. Das Depot fragt trotzdem noch einmal.

**Ehrlicher Hinweis:** Die Face-ID-Sperre ist eine Schutzschicht gegen fremde Hände am entsperrten Handy. Sie läuft auf dem Gerät. Der eigentliche Schutz deiner Daten sind die Anmeldung und die Row Level Security in der Datenbank. Eine echte Anmeldung per Face ID gibt es als Passkey, siehe nächster Abschnitt.

## Passkey-Login (ab M8)

Ein **Passkey** ersetzt das Passwort durch Face ID: Dein iPhone beweist deine Identität, Supabase prüft die Signatur und meldet dich an. Anders als die lokale App-Sperre ist das eine echte Anmeldung. Das Passwort bleibt als Rückfall bestehen.

**Ehrlich:** Supabase bietet Passkeys seit Ende Mai 2026 als **Beta** an, die Schnittstelle kann sich ändern. Fällt etwas aus, funktioniert weiter die Anmeldung mit Passwort.

**Einmalig einschalten (du klickst):**
1. Supabase → Projekt der Study App → *Authentication* → *Passkeys* → einschalten.
2. Dort eintragen: **RP ID** `eric-yeah.github.io` (ohne `https://`), **Origin** `https://eric-yeah.github.io`. Das gilt für das ganze Projekt, an der Study App ändert sich nichts. Die RP ID danach **nie mehr ändern**, sonst werden alle Passkeys ungültig.
3. Die *Site URL* des Projekts nicht anfassen.
4. In Daily anmelden (Passwort) → *Mehr* → *Sicherheit* → **Anmeldung mit Face ID (Passkey) → Hinzufügen** → Face ID bestätigen.
5. Zum Testen abmelden und auf dem Anmeldebildschirm **Mit Face ID anmelden** tippen. Danach prüfen, dass die Anmeldung mit Passwort weiter geht.

Zugriff hat auch mit Passkey nur das Konto in `daily.owner`. Entfernen kannst du Passkeys unter *Mehr → Sicherheit*.

## Offline und Fehler (M8)

- Ohne Internet zeigt Daily oben „Offline · du siehst den letzten Stand“. Einzelne Blöcke, die gerade nicht laden, zeigen ihre letzten Daten mit „Stand: HH:MM · gerade nicht aktuell“.
- Der letzte Stand liegt **nur im Arbeitsspeicher** und wird nicht auf dem Gerät gespeichert, weil alle Apps unter `eric-yeah.github.io` einen gemeinsamen Browserspeicher teilen und Depotwerte dort nicht liegen sollen. Schließt du die App und bist offline, siehst du deshalb Hinweise statt alter Zahlen.
- Beim Wiederkommen des Internets und beim Zurückkehren in die App lädt Daily automatisch neu.
- Diagramme, Prozentwerte und Tabs haben Beschreibungen für Screenreader (VoiceOver); die Tagesansicht lässt sich mit Pfeiltasten umschalten.

## Depot (ab M3)

Im Tab **Depot** legst du Positionen an (Name, ISIN oder WKN, Stückzahl, Einstandskurs je Stück), trägst optional einen **Sparplan** ein (Betrag pro Monat und Tag, nur eine Notiz, nichts wird automatisch gebucht), ordnest sie Gruppen zu und vergibst Themen für die spätere News-Suche. Gespeichert wird nur das, keine Kontonummern und keine Zugangsdaten.

**CSV-Import:** Depot bei deinem Broker als CSV exportieren → *Depot* → *CSV-Import* → Datei wählen. Die App erkennt Trennzeichen, Zeichensatz (UTF-8, ältere Windows-Exporte, Mac Roman aus „CSV (Macintosh)“, UTF-16 aus „Unicode-Text“), Zeilenenden, die Kopfzeile und die Spalten. Am Mac: Numbers → *Ablage → Exportieren → CSV*, Excel → *Sichern unter → CSV*. `.numbers` und `.xlsx` direkt liest Daily nicht. Die Datei kann ins Fenster gezogen werden. Prüfe die Zuordnung und die Vorschau:
- Eine WKN-Spalte wird erkannt; eine Zeile braucht ISIN oder WKN. Mehrere Zeilen mit derselben ISIN/WKN (mehrere Käufe) werden zusammengefasst, der Einstandskurs wird gewichtet gemittelt.
- Schon vorhandene ISINs/WKNs werden aktualisiert (Gruppe und Themen bleiben) oder übersprungen.
- Zeilen ohne gültige ISIN (Prüfziffer) und ohne gültige WKN erscheinen als Fehler und werden nicht übernommen.
- Die Datei selbst wird nur auf dem Gerät gelesen und nicht hochgeladen.

**Themen** schlägt die App nach festen Regeln aus dem Namen vor (z. B. „MSCI World“ → Welt, USA) und zusätzlich per KI (`daily-topics`, siehe unten), im Formular und beim CSV-Import.

## News, Briefings und Push (ab M5/M6)

**So läuft es:** In Supabase laufen zwei Edge Functions nach Zeitplan (pg_cron):
- `daily-news` alle 30 Minuten (6 bis 23 Uhr): holt Meldungen aus festen, öffentlich angebotenen Feeds (tagesschau.de, Handelsblatt, FAZ, SPIEGEL, ZEIT, n-tv, CNBC, MarketWatch, BBC, Guardian, EZB, Fed, Bank of England, Bundesbank) Gespeichert werden nur Titel, Anreißer, Link, Quelle und Zeit, nie der ganze Artikel. Alle Meldungen werden gespeichert; passende werden über die Themen deinen Positionen zugeordnet („betrifft 3 Positionen“). Neue Meldungen fasst Claude Haiku 5.5 kurz zusammen (zuerst die zu deinen Positionen und von Notenbanken, allgemeine Marktmeldungen nur einige pro Lauf, damit das Monatsbudget reicht), in der Sprache der Quelle, mit Wichtigkeit 1 bis 5. Älter als 14 Tage wird gelöscht.
- `daily-briefing` alle 15 Minuten: erstellt Morgen-, Nachmittags- und Abendbriefing zur eingestellten Zeit („Heute wichtig“, „Was bewegt den Markt gerade“, „Treiber des Tages“) und dazu den **Marktüberblick**: ein kompakter KI-Text mit den letzten Indexschlusskursen, den wichtigsten Meldungen und den Terminen, jeder Absatz mit Quellenlinks (Kosten: Morgen und Abend je etwa 0,5 Cent, Mittag etwa 0,2 Cent). Morgens und abends ist der Überblick die **Langfassung** (bis etwa 5 bis 7 Minuten Lesezeit): erst ein Plan mit 6 bis 9 Themen, dann ein kurzer KI-Aufruf pro Thema. An ruhigen Tagen wird er kürzer, es wird nicht aufgefüllt. Alle KI-Aufrufe laufen mit Claude Haiku 5.5 ohne zusätzliches Nachdenken. Eine **Web-Suche** der Anthropic-API (10 $ pro 1.000 Suchen) ist eingebaut, aber abgeschaltet (`WEB_SEARCH_ENABLED` in `daily-briefing`): Reuters, AP, FT, BBC und MarketWatch sperren den Such-Crawler, und im Test brachte sie wenig Neues.
- Der Live-Blog lässt sich mit `LIVE_BLOG_ENABLED` abschalten (`supabase/functions/_shared/liveblog.ts` und `src/lib/features.ts`, beide auf `false` setzen und `daily-news` neu deployen).
- `daily-news` schreibt von 10:30 bis 23 Uhr zusätzlich den **Live-Blog** für Mittag/Nachmittag: bei jedem Abruf bekommt die KI die neu gespeicherten Meldungen und schreibt 0 bis 3 kurze Einträge (Tabelle `liveblog_entries`, Migration `0008_liveblog.sql`, im SQL Editor ausführen). Die Tagesansicht „Mittag/Nachmittag“ zeigt ihn und lädt alle 2 Minuten neu..
- `daily-briefing` erstellt außerdem werktags ab 9:30 Uhr den **Marktstart** (Migration `0013_market_open.sql`, im SQL Editor ausführen, danach `daily-briefing` und `daily-news` neu deployen): Die Function holt dafür die Kurse von DAX, MDAX, Euro Stoxx 50, den US-Futures und einer festen Liste großer deutscher Werte (`OPEN_STOCKS` in `supabase/functions/_shared/marketopen.ts`, bei Indexänderungen dort anpassen), nimmt die größten Gewinner und Verlierer und lässt Claude Haiku 5.5 zwei bis drei Sätze schreiben. Gründe nennt die KI nur, wenn eine Meldung die Firma ausdrücklich nennt. Die Zahlen kommen nie von der KI. Kein Push. Findet sie bis 12 Uhr keinen DAX-Kurs von heute (Feiertag, Anbieter gesperrt), gibt es an dem Tag keine Karte. Kosten: etwa 0,2 Cent pro Tag. Test: `daily-briefing` mit `{"op":"generate","kind":"open"}` aufrufen.
- **Filter in den News:** `daily-news` verwirft beim Abruf klar Fachfremdes (Sport, Promis, Horoskop, Rezepte; `_shared/newsNoise.ts`). Die KI bewertet jede Meldung mit 1 bis 5; die App blendet 1 und 2 standardmäßig aus (Meldungen zu deinem Depot bleiben ab Wertung 2 sichtbar, Notenbanken immer), der Schalter „Auch Unwichtiges“ zeigt alles. Zur Themen-Zuordnung kommen zu den Suchwörtern (`_shared/newsTopics.ts`) die KI-Zuordnung (sie sieht nur die Namen deiner Themen) und die Kurzfassung als Text.
- `daily-news-detail` (nur auf Tipp, mit deiner Anmeldung): der Knopf **„Ausführlich (1 bis 2 Min.)“** unter einer Meldung. Die Function lädt die Artikelseite, liest den Text und lässt Claude Haiku 5.5 ihn in eigenen Worten auf etwa 100 bis 300 Wörter zusammenfassen. Eine **Bezahlschranke wird nicht umgangen**: Meldet die Seite den Artikel als nicht frei (schema.org `isAccessibleForFree`) oder ist nur ein Anreißer lesbar, gibt es keine lange Fassung, und die App sagt das. Kurze Artikel (unter etwa 1.200 Zeichen) bekommen auch keine. Gespeichert wird nur die eigene Zusammenfassung (Tabelle `news_details`, Migration `0011_news_details.sql`, im SQL Editor ausführen), nie der Artikel, und jeder Artikel höchstens einmal. Die App lädt die gespeicherte Zusammenfassung gemeinsam mit den News, sie bleibt also sichtbar (eingeklappt), solange die Meldung in der Liste steht (48 Stunden); gelöscht wird sie zusammen mit der Meldung nach 14 Tagen. Dazu gibt es ein **Fazit** mit höchstens 3 Sätzen (Migration `0012_news_conclusion.sql`): Kernaussage und mögliche Berührung mit den Themen deines Depots. Die KI bekommt dafür nur die Themen deiner Positionen, die im Artikel vorkommen, nie Namen, ISINs oder Beträge; sie beschreibt mögliche Zusammenhänge, sagt aber keinen Kurs voraus und empfiehlt nichts. Kosten: etwa 0,1 Cent pro Artikel, innerhalb des Monatsbudgets.
- `daily-topics` (nur beim Anlegen oder Importieren, mit deiner Anmeldung): schlägt Themen für Positionen vor. Claude Haiku 5.5 bekommt nur die **Namen** der Positionen, nie ISIN, WKN, Stückzahl, Kurs oder Gruppe, und wählt 2 bis 6 Themen, bevorzugt aus den bekannten (`KNOWN_TOPICS` in `_shared/newsTopics.ts`). Es wird nichts gespeichert; die App zeigt die Themen als Vorschläge zum Übernehmen. Kosten: unter 0,1 Cent pro Aufruf, innerhalb des Monatsbudgets. Ohne Schlüssel, ohne Budget oder offline gibt es nur die Vorschläge aus dem Namen.
- **Termine** (Zinsentscheide von Fed und EZB, US-Inflation, US-Arbeitsmarkt) kommen aus den offiziellen Kalendern, siehe `supabase/migrations/0004_…`. Einmal im Jahr mit den neuen Listen ergänzen. Das US-Statistikamt (BLS) sperrt automatische Abrufe, deshalb keine automatische Liste.
- Die geplanten Aufrufe tragen eine geheime Kennung, die in der Datenbank (Supabase Vault) erzeugt wurde und sie nie verlässt. Ohne Kennung antworten die Functions mit „unauthorized“.

**KI-Schlüssel (du trägst ihn selbst ein, nie in den Chat oder Code):**
1. console.anthropic.com → *Settings* → *Workspaces* → am besten einen Workspace „daily“ mit eigenem **Spend Limit** (z. B. 2 $) anlegen → dort unter *API Keys* einen Schlüssel erzeugen.
2. Supabase → Projekt der Study App → *Edge Functions* → *Secrets* (bzw. *Project Settings* → *Edge Functions*) → *Add new secret* → Name `DAILY_ANTHROPIC_API_KEY`, Wert: dein Schlüssel → *Save*.
3. Fertig, beim nächsten Abruf (spätestens nach 30 Minuten) gibt es Kurzfassungen. Ohne Schlüssel laufen Meldungen weiter, nur mit dem Anreißer der Quelle.
4. Unter *Mehr* → *KI-Zusammenfassungen* stellst du die Obergrenze pro Monat ein (Standard 1 $) und siehst den Verbrauch. Ist sie erreicht, stoppt die KI bis zum Monatsende.

**Push am iPhone:** Daily vom Home-Bildschirm öffnen → *Mehr* → *Benachrichtigungen* → **Einschalten** → erlauben → **Test senden**. Uhrzeiten: Morgens 07:00, mittags aus, abends 17:45 (änderbar). Die Texte erinnern nur an deinen Tag („Dein Tag im Überblick“), nie an Depot oder Markt. Zur selben Zeit entsteht im Hintergrund das Marktbriefing fürs Depot.

**Functions neu veröffentlichen** (nach Änderungen in `supabase/functions/`):
```bash
npx supabase functions deploy daily-news daily-briefing daily-news-detail daily-topics daily-speech --project-ref mhyunfeirajnmbrpdojm --no-verify-jwt --use-api
```

**Prüfen, ob der Zeitplan läuft** (SQL Editor):
```sql
select jobname, schedule, active from cron.job where jobname like 'daily-%';
```

## Kurse (ab M4)

**So läuft es:** Die Edge Function `daily-prices` holt zu Handelszeiten alle 30 Minuten die Kurse und legt sie in der Datenbank ab (`price_snapshots` für den Tagesverlauf, `price_daily` für Schlusskurse). Die App liest nur aus der eigenen Datenbank und ruft nie einen Kursanbieter selbst auf.
- **EODHD** (kostenlos, mit deinem Schlüssel, 20 Abrufe pro Tag) ist die **Hauptquelle für die Schlusskurse** der Positionen (Euro-Notierungen an Xetra, Mailand, Paris, Amsterdam). Einmal pro Morgen (08:02 Uhr, Mo bis Fr) ersetzt es die vorläufigen Werte der letzten Tage durch die offiziellen; für eine neue Position holt es das ganze letzte Jahr in einem Abruf. Das reicht für bis zu etwa 10 Positionen. Damit stammen Depotwert, Vortagsänderung und Woche/Monat/Jahr aus der lizenzierten Quelle.
- **Yahoo Finance** (ohne Schlüssel, inoffiziell) liefert die Tageskurven (ca. 15 Minuten verzögert), DAX, Euro Stoxx 50, S&P 500, Nasdaq 100 und die US-Futures sowie den vorläufigen Schlusskurs des Tages. Ohne EODHD-Schlüssel kommen auch die Schlusskurse von Yahoo.
- **Kurssymbol:** Zu jeder Position wird es automatisch über die ISIN gesucht (über die WKN allein findet keine der Quellen etwas, dort trägst du das Symbol selbst ein) und in der Position gespeichert. Mit EODHD-Schlüssel entscheidet EODHD die Börse (Euro-Notierung, Xetra bevorzugt, dann Mailand, Paris, Amsterdam) und das Yahoo-Symbol wird daraus abgeleitet, damit beide Quellen dieselbe Börse meinen. Du kannst das Symbol im Positionsformular auch selbst eintragen.
- Zeiten: Xetra Mo bis Fr von 09:00 bis Handelsende, US-Indizes 15:30 bis 22:00 (Berliner Zeit, Sommer-/Winterzeit passt sich an). Feiertage ohne Handel liefern keine neuen Kurse.
- **Ehrlich:** Yahoo bietet seine Schnittstelle inoffiziell an, die Nutzungsbedingungen erlauben automatische Abrufe nicht ausdrücklich. Sie kann ohne Vorwarnung ausfallen oder sich ändern. Mit EODHD-Schlüssel bleibt dann das Depot mit den letzten Schlusskursen sichtbar; es fehlen die Tageskurve und die Indizes. Ohne Daten zeigt die App „—“ oder „ohne Kurs“. Es wird nie geschätzt oder erfunden. Positionen in anderen Währungen als Euro werden nicht umgerechnet und stehen unter „ohne Kurs“. Ein von dir eingetragener manueller Kurs gilt nur als Wert ohne Tagesänderung.
- MSCI World und MSCI Emerging Markets haben keine kostenlose Indexquelle und fehlen deshalb in der Indexzeile.

**Einmalig einrichten (du klickst):**
1. Supabase → *SQL Editor* → *+ New query* → Inhalt von [`supabase/migrations/0006_prices.sql`](supabase/migrations/0006_prices.sql) einfügen → *Run*. Danach genauso [`supabase/migrations/0007_cron_prices.sql`](supabase/migrations/0007_cron_prices.sql) (der Zeitplan).
2. Function veröffentlichen (im Projektordner im Terminal):
   ```bash
   npx supabase functions deploy daily-prices --project-ref mhyunfeirajnmbrpdojm --no-verify-jwt --use-api
   ```
3. Empfohlen (Hauptquelle der Schlusskurse): auf eodhd.com ein kostenloses Konto anlegen, den API-Schlüssel kopieren und in Supabase → *Edge Functions* → *Secrets* → *Add new secret* als `DAILY_EODHD_API_KEY` eintragen (nie in den Chat oder in Code).
4. Erster Test: Supabase → *Edge Functions* → `daily-prices` → *Test*; oder abwarten, bis der Zeitplan läuft. Danach zeigt `select symbol, count(*) from daily.price_snapshots group by symbol;`, welche Kurse angekommen sind.

**Prüfen, ob der Zeitplan läuft** (SQL Editor):
```sql
select jobname, schedule, active from cron.job where jobname = 'daily-prices';
select status, return_message, start_time from cron.job_run_details order by start_time desc limit 10;
```

**Gut zu wissen:** Der Verlauf füllt sich erst ab dem ersten Lauf. Die Schlusskurse des letzten Jahres holt die Function beim ersten Mal nach, dadurch sind „Woche, Monat, Jahr“ und die Vortagsänderung sofort da. Die Xetra-Feiertage stehen in `src/lib/time.ts` und müssen einmal im Jahr ergänzt werden.

## Schule und Training (ab M7)

- **Training:** Daily liest die Tageszusammenfassungen, die Overload schon an die Study App schickt (Einheiten, Minuten, Art). Daraus: heute trainiert oder nicht, diese und letzte Woche, Streak in Wochen, zuletzt, Wochenleiste. Den Trainingsplan teilt Overload nicht, deshalb steht dort kein „geplant 16:30“. Voraussetzung: In Overload ist „Study App verbinden“ eingerichtet.
- **Schule:** aus der Study App der Stundenplan und die Vertretungen für heute und morgen (Stand: dein letzter Lanis-Abruf in der Study App) und Klausuren der nächsten 60 Tage. Unter „Heute“ stehen Klausuren ab 3 Tagen vorher.
- **Ferien (ab 0.21):** Daily zeigt keine Ferienliste. Es liest die Schulferien für das in der Study App eingestellte Bundesland aus deren Tabelle `public.school_holidays` (Migration der Study App) und blendet damit Unterricht und Schul-Routinen aus. Ohne diese Tabelle läuft alles wie außerhalb der Ferien.
- Daily liest diese Daten nur und ändert nichts an Overload oder der Study App.

## Heute und Alltag (ab 0.19)

Jeder Bereich ist **ein Eintrag** in `src/alltag/areas.tsx`: Symbol mit Farbe, Seite unter *Alltag*, kurze Statuszeile und eine Karte für „Heute“, die selbst entscheidet, ob sie gerade wichtig ist. Ein neuer Bereich (zum Beispiel Packliste, Abos oder Abendcheck) ist ein weiterer Eintrag, „Heute“ und „Alltag“ ändern sich dafür nicht. Die Zeitregeln stehen in `src/lib/relevance.ts`.

**Finanzen bleiben im Depot:** `src/lib/privacy.test.ts` folgt allen Importen von „Heute“, „Alltag“, „Mehr“ und dem Vorlesen und schlägt fehl, sobald dort Finanzdaten ankommen.

## Routinen (ab 0.21)

*Alltag → Wann los* nimmt feste Termine auf, mit Fahrt oder ohne, mit optionalem Ende. „Gehört zur Schule“ lässt wöchentliche Termine in den Ferien ausfallen. Die Planung der Study App liest Name und Zeiten (nie Adressen), damit sie darum herum planen kann.

**Einmalig einrichten:** Supabase → *SQL Editor* → Inhalt von [`supabase/migrations/0018_routines.sql`](supabase/migrations/0018_routines.sql) → *Run*, **bevor** die neue Version veröffentlicht wird.

## Apple Kalender (ab 0.22)

„Wann los“ und der iCloud-Kalender **Events** werden abgeglichen (Edge Function `daily-calendar`), immer wenn die App offen ist: beim Öffnen, beim Zurückkehren, alle paar Minuten und nach jeder Änderung.

- Neue Kalendertermine werden nur vorgeschlagen (unter „Heute“ und „Wann los“): Ort und Start prüfen, dann bestätigen oder ablehnen. Abgelehnte fragt die App nicht noch einmal ab. Routinen aus der App stehen ohne Nachfrage im Kalender.
- Bei bestätigten Terminen gelten spätere Änderungen und Löschungen auf beiden Seiten ohne Nachfrage.
- Vorgeschlagen werden einzelne Termine und wöchentliche oder tägliche Serien mit Uhrzeit. Ausgelassene und verschobene einzelne Tage einer Serie kommen mit.
- Ein Ort im Termin ist das Fahrtziel, Start ist dein üblicher Start.
- Nicht vorgeschlagen (bleiben unverändert im Kalender): ganztägige, mehrtägige, monatliche, jährliche und zweiwöchentliche Termine.
- Haben sich App und Kalender beide geändert, gewinnt der Kalender.
- Verschobene einzelne Tage ändert man im Kalender, nicht in der App.
- „Gehört zur Schule“ kennt der Kalender nicht: Dort bleiben die Termine auch in den Ferien stehen.

**Einmalig einrichten:**

1. Migration [`supabase/migrations/0019_calendar.sql`](supabase/migrations/0019_calendar.sql) im *SQL Editor* ausführen.
2. `npx supabase functions deploy daily-calendar --no-verify-jwt --use-api --project-ref <ref>`
3. Der Kalender „Events“ muss in der Kalender-App unter iCloud liegen.
4. Auf account.apple.com unter *Anmeldung und Sicherheit* ein app-spezifisches Passwort erstellen. Es gilt auch für iCloud-Mail und Kontakte, lässt sich dort aber jederzeit widerrufen.
5. In Supabase unter *Edge Functions → Secrets* `DAILY_ICLOUD_USER` (Apple-ID) und `DAILY_ICLOUD_APP_PASSWORD` eintragen.

## Verliehen und geschuldet (ab 0.18)

Unter *Alltag → Verliehen und geschuldet* hältst du fest, was du verliehen oder geliehen hast: Person, Betrag **oder** Gegenstand, Datum und optional „zurück bis“. Unter „Heute“ steht ein Eintrag nur, wenn er überfällig oder in den nächsten 3 Tagen fällig ist. Ein Tipp auf den Haken markiert einen Eintrag als erledigt, 5 Sekunden lang geht „Rückgängig“, später unter *Erledigte anzeigen*.

**Einmalig einrichten (du klickst):** Supabase → *SQL Editor* → *+ New query* → Inhalt von [`supabase/migrations/0016_loans.sql`](supabase/migrations/0016_loans.sql) einfügen → *Run*. Vorher bleibt die Karte aus und die Seite meldet „gerade nicht verfügbar“.

**Nicht an die KI, nicht vorgelesen:** Die Tabelle `daily.loans` hat dieselbe Row Level Security wie die Aufgaben. Zusätzlich hat die Server-Rolle der Edge Functions (`service_role`) dort keine Rechte, KI und Briefings kommen also nicht an die Daten. Die Karte lädt sie getrennt von den Daten, aus denen der Vorlesetext entsteht; `src/data/loansPrivacy.test.ts` prüft das. Führst du `0001_daily_core.sql` noch einmal aus, danach auch `0016_loans.sql` wiederholen, weil 0001 der Server-Rolle Rechte auf alle Tabellen gibt.

## Wann los (ab 0.20)

Unter *Alltag → Wann los* trägst du Ziele ein: Name, Start, Ziel, „da sein um“, Puffer und entweder Wochentage oder ein einzelnes Datum. Daily rechnet daraus mit der Fahrzeit von Google Maps (mit Verkehr) aus, wann du los musst. „Heute“ zeigt das ab 2 Stunden vor der Abfahrt bis zur Ankunftszeit und fragt dann alle 5 Minuten neu, solange die App offen ist. *Navigation starten* öffnet Google Maps, das kostet nichts und braucht keinen Schlüssel.

**Einmalig einrichten (du klickst):**

1. Supabase → *SQL Editor* → *+ New query* → Inhalt von [`supabase/migrations/0017_trips.sql`](supabase/migrations/0017_trips.sql) einfügen → *Run*.
2. [Google Cloud Console](https://console.cloud.google.com/) → dein Projekt → oben nach **Routes API** suchen → *Aktivieren*.
3. *APIs & Dienste* → *Anmeldedaten* → *Anmeldedaten erstellen* → *API-Schlüssel*. Bei *API-Einschränkungen* nur **Routes API** auswählen und speichern. Nimm einen eigenen Schlüssel, nicht den vom Vorlesen.
4. Supabase → *Edge Functions* → *Secrets* → Name `DAILY_GOOGLE_ROUTES_API_KEY`, als Wert den Schlüssel → *Save*.
5. Function veröffentlichen: `npx supabase functions deploy daily-route --project-ref mhyunfeirajnmbrpdojm --no-verify-jwt --use-api`

**Kosten:** Fahrzeiten mit Verkehr sind bei Google 5.000 Mal im Monat kostenlos. `daily-route` zählt jede Anfrage in `daily.ai_usage` (Modell `google-routes`) und stoppt bei 4.000. Zusätzlich kannst du in der Google Cloud Console bei der Routes API unter *Kontingente* ein Tageslimit setzen.

**Privat:** Die Adressen liegen nur in `daily.trips` (Row Level Security, keine Rechte für `service_role`). An Google gehen Start, Ziel und Uhrzeit, sie werden weder gespeichert noch protokolliert. KI und Vorlesen bekommen nichts davon (`src/data/tripsPrivacy.test.ts`). Google verbietet, Fahrzeiten zu speichern oder vorzulesen, deshalb liegen sie nur kurz im Arbeitsspeicher. Führst du `0001_daily_core.sql` noch einmal aus, danach auch `0017_trips.sql` wiederholen.

## Sicherheit und Datenschutz

- **Repository und Seite sind öffentlich.** Im Code stehen nie Geheimnisse oder persönliche Daten (Namen, E-Mail-Adressen, Schule, Depotwerte). Alles Private liegt ab M2 in Supabase hinter Login und Row Level Security. `npm run check:public` prüft das vor jedem Deploy.
- **Gemeinsame Adresse:** Alle deine Apps liegen unter `eric-yeah.github.io` und teilen sich denselben Browser-Ursprung. Deshalb:
  - nutzen alle Einträge im Browserspeicher das Präfix `daily:`, und der Offline-Cache heißt `daily-…`,
  - gibt es **keine Drittanbieter-Skripte**, die Schriften liegen selbst gehostet in der App,
  - verbietet eine strenge **Content-Security-Policy** alles außer der eigenen Adresse (und ab M2 Supabase); nur Audio darf zusätzlich als `data:`/`blob:` kommen, sonst bleibt das Vorlesen stumm (`src/lib/csp.ts`),
  - werden Texte aus Meldungen nur als Text angezeigt, nie als HTML.
- **Die Adresse ist endgültig.** Face ID/Passkeys (ab M2) sind an `eric-yeah.github.io` gebunden. Ein Umzug würde sie ungültig machen.
- Schlüssel kommen nur in Supabase-Secrets oder in deine lokale `.env` (steht in `.gitignore`). Vorlage: [`.env.example`](.env.example).

## Ordner

```
src/
  main.tsx, app.tsx, router.ts   Einstieg, Tabs (Heute, Alltag, Depot, Mehr)
  styles/                        Design-Tokens (Farben, Radien) und Styles
  lib/                           Zahlenformat, Zeitlogik, Diagramme, Einstellungen, Login, Sperre
  data/                          Datenquelle: Beispieldaten (mock.ts), Aufgaben/Notizen (personal.ts)
  components/                    Karten, Diagramme, Listen nach dem Design
  alltag/areas.tsx               Bereiche für „Heute“ und „Alltag“
  views/today/, views/alltag/    Heute und Alltag
  views/depot/                   Depot: Überblick, Positionen, News (hinter der Sperre)
public/icons/                    App-Icons
supabase/migrations/             Datenbank: Tabellen und Sicherheitsregeln (im SQL Editor ausführen)
supabase/tests/                  Nachbau der Supabase-Rollen für die Datenbank-Tests
scripts/                         check:public, Datenbank-Tests, Icons
.github/workflows/deploy.yml     Prüfungen, Tests, Build und Veröffentlichung
```

## Technik

Vite + Preact + TypeScript, `vite-plugin-pwa` (Service Worker, Manifest), Vitest. Schrift: Figtree über `@fontsource-variable`. Ab M2: Supabase (Schema `daily` im Study-App-Projekt), Edge Functions für Kurse, News, KI und Push.
