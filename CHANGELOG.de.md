# Änderungsprotokoll

[English](CHANGELOG.md) | [Tiếng Việt](CHANGELOG.vi.md) | [日本語](CHANGELOG.ja.md) | [简体中文](CHANGELOG.zh-CN.md) | [繁體中文](CHANGELOG.zh-TW.md) | [Русский](CHANGELOG.ru.md) | **Deutsch**

Alle wichtigen Änderungen an diesem Projekt werden in dieser Datei dokumentiert.
Das Format basiert auf [Keep a Changelog](https://keepachangelog.com/de/1.1.0/).

## [1.1.0-beta.22] - 2026-12-28

### Hinzugefügt

- **Exportieren** im Kontextmenü eines Datenbankprofils und **Datenbankprofil importieren** über der Liste funktionieren jetzt für alle 7 Datenbanktypen. Ein gespeichertes Passwort wird nur mit **Geheimnisse einschließen** geschrieben, verschlüsselt mit einem von Ihnen gewählten Passwort; S3- und Datenbankprofildateien lassen sich nicht gegenseitig importieren.
- Feld **Schriftgröße im Editor** am rechten Ende der Symbolleiste eines SQL-Tabs (8–32 px), außerdem **Ctrl++**, **Ctrl+-**, **Ctrl+0** und **Ctrl**+Mausrad. Die Größe gilt für alle SQL-Tabs, wird gespeichert und folgt der **Oberflächengröße**, bis Sie sie ändern.
- **Alle erweitern** und **Alle reduzieren** öffnen oder schließen alle MongoDB-Dokumente auf einmal in **Raster** und **Baum**, im Tab **Daten** und in Abfrageergebnissen.
- Die Tabs des ERD-Fensters lassen sich durch Ziehen umordnen.

### Geändert

- Das Hauptfenster nutzt jetzt dasselbe Design wie das ERD-Fenster: gleiche Farben, Ecken und Titelleiste, nach Bedeutung gefärbte Schaltflächen, farbige Symbole für Buckets, Ordner und Baumeinträge sowie eine gemeinsame Tableiste für S3, SQL und ERD, deren Tabs wie Browser-Tabs aussehen und beim Ziehen an ihren Platz gleiten.
- **SQL ausführen** und die Datenbankauswahl sind gesperrt, bis das Profil verbunden ist, und **Ctrl+E** fordert nur dazu auf, zuerst zu verbinden; beide verbinden nicht mehr selbst.
- Das Abbrechen wartet jetzt auf den Server (bis zu 5 Sekunden) und meldet, was wirklich geschehen ist: Die Schaltfläche zeigt **Wird abgebrochen...**, und jede Anweisung eines Skripts erscheint als abgeschlossen, **Abgebrochen** oder **Nicht ausgeführt**. Ein Skript mit Zeitüberschreitung oder verlorener Verbindung behält die Ergebnisse der abgeschlossenen Anweisungen. Wurden die Änderungen eines geschlossenen Tabs doch gespeichert, erscheint eine Meldung.
- Die Symbolleiste im Tab **Daten** verwendet Symbolschaltflächen, und die Schaltfläche für die Dateikodierung eines SQL-Tabs steht neben **SQL ausführen**.
- Ein erneuter Klick in **Baum** auf das einzige ausgewählte MongoDB-Dokument hebt die Auswahl auf.
- Ein Datenbankserver ohne Passwort fragt nur einmal danach: Lassen Sie das Feld leer, danach wird direkt verbunden.
- Die Schaltfläche für den Upload- und Download-Verlauf ist im SQL-Modus ausgeblendet.
- Große `insertMany`-Befehle benötigen beim Einlesen weniger Speicher.

### Behoben

- Der Abbruch einer PostgreSQL-Abfrage konnte verloren gehen, sodass die Abfrage weiterlief und der nächste Befehl wartete.
- Es können jetzt höchstens 100 S3-Tabs geöffnet sein, mit einer Meldung; darüber hinaus ließen sich die Tabs nicht speichern.
- Dateigrößen knapp unter einer Einheitengrenze wurden als `1024.00 KiB` statt `1.00 MiB` angezeigt.
- Eine fehlgeschlagene Verbindung zeigte zwei Meldungen, wenn man zu einem ERD-Tab zurückkehrte.
- Eine OIDC-**Aussteller-URL** mit `\` wurde vom Formular angenommen und schlug erst später fehl.
- **Ctrl+Space** zeigte in einer MongoDB-Abfrage am Anfang eines Befehls und an Stellen, an denen ein Wert erwartet wird, nichts an.
- `db.runCommand({})` und ein `$db` mit falschem Typ melden jetzt Zeile und Spalte des Fehlers.
- Dialogtitel konnten bei manchen Schriften und Sprachen umbrechen und über die Kopfzeile hinausragen.

### Bekannte Probleme

- Antwortet der Server nicht innerhalb von 5 Sekunden, gilt der Abbruch als erfolgt, obwohl die Anweisung Daten geändert haben kann. Beschädigt das die Sitzung (SQL Server, MySQL, MariaDB) und enthielt sie eine Transaktion oder Einstellungen, wird der nächste Lauf nicht ausgeführt und meldet, dass die Verbindung neu geöffnet wurde.
- Die neuen Übersetzungen (Vietnamesisch, Japanisch, vereinfachtes und traditionelles Chinesisch, Russisch, Deutsch) wurden noch nicht von Muttersprachlern geprüft.

## [1.1.0-beta.21] - 2026-12-16

### Hinzugefügt

- Profile für **MySQL**, **MariaDB** und **SQL Server** verbinden sich jetzt wirklich (Host, Port, Anmeldedatenbank, Benutzer, TLS mit optionaler CA-Datei). Baum, Tabellenstruktur und Daten kommen vom Server, und der Baum listet alle Datenbanken (Öffnen per Doppelklick oder **Datenbank öffnen**).
- Profile für **MongoDB** und **Redis** lassen sich anlegen und verbinden (**Benutzername (optional)**). MongoDB zeigt seine Datenbanken mit **Sammlungen** und **Ansichten**, ein Doppelklick auf eine Sammlung öffnet ihren Tab **Daten**. Redis zeigt seine nummerierten Datenbanken (`db0`, `db1`...), und die Datenbankauswahl eines SQL-Tabs führt Befehle in der gewählten Datenbank aus; Redis-Schlüssel lassen sich noch nicht durchsuchen.
- Die Schaltfläche Verbinden in der SQL-Kopfzeile öffnet **Mit Datenbank verbinden** mit **Passwort speichern** und **Verbindung testen**. Ein ohne Passwort gespeichertes Netzwerkprofil öffnet es per Doppelklick, damit Sie zuerst das Passwort eingeben können.
- **Commit** im Tab **Daten** speichert Ihre Änderungen jetzt in SQLite, PostgreSQL, MySQL, MariaDB, SQL Server und MongoDB, pro Tabelle als ein Stapel. SQL-Datenbanken nutzen eine Transaktion und machen beim ersten Fehler alles rückgängig, die Meldung nennt die betroffene Zeile. Eine Bestätigung wird nur verlangt, wenn Zeilen gelöscht werden; bei einem schreibgeschützten SQLite-Profil ist Commit deaktiviert.
- MongoDB-Dokumente im Tab **Daten** und in Abfrageergebnissen lassen sich als **Raster**, **Baum** oder **JSON** anzeigen (**Ansicht**). Im Tab **Daten** können Sie sie bearbeiten (im Baum mit **Feld hinzufügen** und **Feld löschen**) und mit **Commit** speichern; Zahlen behalten ihren Typ (Int32, Int64, Double), große Ganzzahlen bleiben exakt.
- Zellen von Datums-, Zeit- und Datum-Zeit-Spalten zeigen beim Bearbeiten eine Schaltfläche „...“ (**Datum oder Uhrzeit wählen**), die Kalender und Uhr öffnet, auch für den MongoDB-Typ `Date`.
- SQL-Tabs öffnen und speichern jetzt auch `.js`, `.mongodb`, `.redis` und `.txt`, mit den Filtern **Alle Abfragedateien**, **SQL-Dateien**, **MongoDB-Dateien** und **Redis-Dateien**. **Speichern unter** schlägt `query.js` für MongoDB, `query.redis` für Redis und sonst `query.sql` vor; das Ablegen von Dateien akzeptiert dieselben Endungen.
- MongoDB-Abfrage-Tabs akzeptieren die mongosh-Syntax, etwa `db.users.find({ age: { $gt: 18 } }).sort({ age: -1 }).limit(10)`, mit den üblichen Sammlungsmethoden sowie `ObjectId`, `ISODate`, `NumberLong`. Mehrere Befehle laufen nacheinander, ein Syntaxfehler nennt Zeile und Spalte. Befehle, die ein ganzes Dokument unbemerkt ersetzen würden (`updateOne` oder `updateMany` ohne `$`-Operator), werden abgelehnt.
- Die Autovervollständigung in Abfrage-Tabs nutzt die verbundene Datenbank: Tabellen und Spalten mit Typen in SQL, Sammlungen und Methoden in MongoDB, Befehle mit ihrer Syntax in Redis. **Neu laden** im Kontextmenü des Profils lädt sie neu.
- **ERD anzeigen** im Kontextmenü eines Schemas öffnet ein Entity-Relationship-Diagramm in einem eigenen Fenster (PostgreSQL, MySQL, MariaDB, SQL Server, SQLite) mit Tabs, Suche, **Objektliste**, **Eigenschaften**, **Vergrößern**, **Verkleinern** und **Ansicht anpassen**. Unter 30 % Zoom werden Tabellen nur als Rahmen mit Kopfzeile gezeichnet, sodass auch Schemas mit Tausenden Tabellen flüssig bleiben.
- Die ERD-Symbolleiste hat die Auswahlfelder **Profil**, **Datenbank** und **Schema**, die den geöffneten Tab auf ein anderes Diagramm umschalten, und eine Schaltfläche **+** für einen leeren Tab (**Neues Diagramm**). Gelistet werden nur im Hauptfenster verbundene Profile, und eine noch nicht geöffnete Datenbank wird für Sie geöffnet.
- **Neuer Fremdschlüssel** im ERD-Fenster legt einen Fremdschlüssel direkt im Diagramm an: Klicken Sie auf die Spalte, die ihn enthält, dann auf die referenzierte Spalte, legen Sie **Name der Einschränkung**, **ON DELETE** und **ON UPDATE** fest, prüfen Sie die **SQL-Vorschau** und klicken Sie auf **Erstellen**. Für SQLite nicht verfügbar, und Spalten lassen sich nur ab 30 % Zoom wählen.

### Geändert

- Die Standardschrift ist jetzt **SF Pro (Inter)**: SF Pro, wenn installiert, sonst die mit der App gelieferte Schrift Inter (bisher Nunito). Eine bereits in den Einstellungen gewählte Schrift bleibt erhalten.
- SQLite-Dateien werden im WAL-Modus geöffnet, sodass das Speichern in einem Tab nicht mehr auf ein noch ladendes Ergebnis in einem anderen Tab wartet. Solange die Datei geöffnet ist, hält SQLite daneben die Dateien `-wal` und `-shm`.

### Behoben

- SQLite: Ein Tab **Daten** hielt zwischen den Seiten eine Lesetransaktion offen, sodass ein Schreibzugriff aus einem anderen Tab oder Programm mit „database is locked“ scheitern konnte. Sie wird jetzt nach jeder Seite freigegeben.
- Ein Objektbaum, der nicht geladen werden konnte, wurde bei jedem Tab-Wechsel neu geladen (und scheiterte erneut).
- Ein SQLite-Fehler, der eine lange Anweisung zitiert, konnte sie mitten in einem Nicht-ASCII-Zeichen abschneiden.
- **SQL ausführen** führt jetzt wie **Ctrl+E** den markierten Text aus; bisher wurde immer der gesamte Text ausgeführt, auch wenn ein Teil markiert war.
- Beim Verbinden aus einem SQL-Tab (**Verbinden**, **SQL ausführen** oder **Ctrl+E**) mit einem Netzwerkprofil, das ohne Passwort gespeichert ist, öffnet sich jetzt **Mit Datenbank verbinden** und fragt danach, statt es ohne Passwort zu versuchen.
- Die Schaltfläche **+** stoppt bei 100 SQL-Tabs und weist darauf hin. Bisher wurde oberhalb dieser Grenze kein Tab für den nächsten Start gespeichert.

### Bekannte Probleme

- Redis: Es werden nur Datenbanken und Befehle unterstützt; Schlüssel lassen sich nicht in einer Tabelle durchsuchen oder bearbeiten.
- MongoDB-Server, die kein Replica Set sind, können einen **Commit** nicht zurückrollen: Schlägt eine Änderung fehl, sind die vorherigen bereits gespeichert, eine Warnung nennt ihre Anzahl, und die Daten werden neu geladen. Die fehlgeschlagene Änderung und alle danach werden verworfen, Sie müssen sie erneut eingeben.
- Das ERD-Fenster gibt es nicht für MongoDB und Redis, und SQLite kann einer bestehenden Tabelle keinen Fremdschlüssel hinzufügen.
- Die Autovervollständigung lässt PostgreSQL-Tabellen ohne Spalten aus.
- Die neuen Übersetzungen (Vietnamesisch, Japanisch, vereinfachtes und traditionelles Chinesisch, Russisch, Deutsch) wurden noch nicht von Muttersprachlern geprüft.

## [1.1.0-beta.20] - 2026-12-02

### Hinzugefügt

- Der Tab **Daten** einer Tabelle lässt sich jetzt direkt bearbeiten: Zellen ändern (oder **Auf NULL setzen**), **Zeile hinzufügen**, **Zeile löschen** / Zeile wiederherstellen und mit **Rollback** alle ausstehenden Änderungen verwerfen. Geänderte, neue und zu löschende Zeilen werden markiert, ein Zähler zeigt die Anzahl der geänderten Zeilen. Speichern in der Datenbank (**Commit**) wird noch nicht unterstützt, die Schaltfläche ist deaktiviert. Beim Schließen eines Tabellen-Tabs sowie beim Trennen oder Löschen eines Profils mit ungespeicherten Änderungen wird eine Bestätigung angefordert.
- **Spalten an Daten anpassen**, **Kopieren** und **Mit Spaltennamen kopieren** im Datenraster und in den SQL-Ergebnisrastern.
- **Alle Daten abrufen** im Tab Daten liest alle restlichen Zeilen auf einmal; Häkchen entfernen bricht ab. **Geladene Zeilen** zeigt die Anzahl der geladenen Zeilen, **Neu laden** lädt die erste Seite neu (und entfernt das Häkchen bei Alle Daten abrufen).
- **PostgreSQL**-Profile verbinden sich jetzt wirklich: Host, Port, eine optionale Anmeldedatenbank (leer bedeutet `postgres`), Benutzer und TLS-Modus mit optionaler CA-Datei. Objektbaum, Tabellenstruktur und Daten kommen vom Server; die Beispieldaten sind entfernt.
- Der Baum eines PostgreSQL-Profils zeigt alle Datenbanken des Servers (Vorlagen und Datenbanken ohne Verbindungserlaubnis sind ausgeblendet). Doppelklick oder **Datenbank öffnen** öffnet eine Datenbank mit eigener Verbindung und lädt ihre Schemas; **Datenbank schließen** schließt sie wieder. Ein Fehler beim Öffnen einer Datenbank trennt nicht das ganze Profil.
- Die Symbolleiste des SQL-Tabs hat eine Datenbankauswahl. SQL-Tabs und Tabellen-Tabs laufen auf der Datenbank des Tabs, und der Arbeitsbereich merkt sie sich.
- **Öffnen**, **Speichern** und **Speichern unter** für `.sql`-Dateien in SQL-Tabs (**Ctrl+O**, **Ctrl+S**, **Ctrl+Shift+S**). Jede Datei öffnet sich in einem eigenen Tab mit dem Dateinamen; Dateien über 10 MB werden abgelehnt, und bei einer bereits geöffneten Datei wird zu deren Tab gewechselt. Im SQL-Modus lassen sich `.sql`-Dateien auch irgendwo ins Fenster ziehen; andere Dateien werden übersprungen.
- Die Kodierung einer Datei wird erkannt (UTF-8 mit oder ohne BOM, UTF-16, Shift_JIS, EUC-JP, GBK, Big5, windows-1252, windows-1258) und am Tab angezeigt. **Mit Kodierung erneut öffnen** und **Mit Kodierung speichern** ändern sie, die Wahl wird pro Datei gemerkt. Ein Zeichen, das sich in der Kodierung der Datei nicht speichern lässt, geht nie verloren: Die App bietet an, stattdessen eine neue UTF-8-Datei zu speichern.
- Tabs mit ungespeicherten Dateiänderungen sind markiert, beim Schließen wird **Speichern** / **Nicht speichern** / Abbrechen gefragt. Beim Speichern wird geprüft, ob ein anderes Programm die Datei geändert oder gelöscht hat, und vor dem Überschreiben nachgefragt. Geöffnete Dateien bleiben im Arbeitsbereich; existiert eine Datei beim Start nicht mehr, behält ihr Tab den letzten Inhalt.

### Geändert

- Installer und portable Version enthalten zusätzlich `s3b_file.dll`, die native Bibliothek zum Lesen und Schreiben von `.sql`-Dateien.

### Behoben

- Geheime Schlüssel, Datenbankpasswörter und andere an das Backend übergebene Werte wurden in die Konsole und in `app.log` geschrieben. Argumente und Ergebnisse von Aufrufen werden nicht mehr protokolliert.
- Wurden zwei Tabellen gleichzeitig geöffnet, konnte eine davon mit der Meldung „request cancelled“ abgebrochen werden.

### Bekannte Probleme

- Tabellenänderungen können noch nicht gespeichert werden (Commit ist deaktiviert).
- MySQL, MariaDB, SQL Server, MongoDB und Redis sind noch nicht an die Oberfläche angebunden.
- Die neuen Übersetzungen (Vietnamesisch, Japanisch, vereinfachtes und traditionelles Chinesisch, Russisch, Deutsch) wurden noch nicht von Muttersprachlern geprüft.

## [1.1.0-beta.19] - 2026-11-22

### Hinzugefügt

- Der SQL-Modus funktioniert jetzt mit **SQLite**-Dateien: Datenbankprofile (SQLite und PostgreSQL) werden in der App-Datenbank gespeichert und bleiben nach einem Neustart erhalten; bei SQLite wählen Sie die `.db`-Datei über einen Dateidialog aus und können sie auf Wunsch **schreibgeschützt** öffnen. **Verbinden** öffnet die echte Datei (fehlt die Datei oder ist sie keine SQLite-Datenbank, wird ein Fehler angezeigt).
- **Strg+E** und die Schaltfläche SQL ausführen führen das SQL jetzt tatsächlich aus (die Auswahl oder alles): Mehrere durch `;` getrennte Anweisungen laufen nacheinander und stoppen beim ersten Fehler, mit Autocommit. Die Schaltfläche **Ausführung abbrechen** stoppt eine laufende Anweisung. Jede Anweisung erhält einen eigenen Tab **Ergebnis 1, 2…**, und ein Tab **Meldungen** zeigt die Anweisungen, betroffene Zeilen, Zeit und Fehler. Ergebniszeilen werden beim Scrollen seitenweise geladen (10.000 Zeilen pro Seite); eine Anweisung läuft höchstens 5 Minuten.
- Die Profilkarte eines verbundenen Profils enthält einen **Objektbaum** (SQLite: Tabellen, Ansichten, Indizes, Trigger; PostgreSQL: Datenbank, Schema, dann dieselben Gruppen, weiterhin mit Beispieldaten). Ein Klick wählt aus; ein Doppelklick auf eine Tabelle öffnet einen **Tabellenstruktur-Tab** mit den Unter-Tabs Daten, Spalten, Indizes, Constraints, Fremdschlüssel und Quelltext (das Datenraster lädt beim Scrollen weitere Zeilen). **Neu laden** im Kontextmenü des Profils lädt den Baum neu.
- Die Autovervollständigung in den SQL-Tabs eines SQLite-Profils schlägt jetzt die Tabellen- und Ansichtsnamen des Baums vor.

### Geändert

- Das Installationsprogramm und die portable Version enthalten jetzt die native Datenbankbibliothek `s3b_db.dll` neben der App.
- Intern unterstützt die Datenbank-Engine-Bibliothek außerdem MySQL, MariaDB, PostgreSQL, SQL Server, MongoDB und Redis (noch nicht mit der Oberfläche verbunden).

### Bekannte Probleme

- PostgreSQL-Profile können erstellt und gespeichert werden, aber Verbinden, der Objektbaum und die Daten sind weiterhin Beispieldaten.
- Die neuen Übersetzungen des SQL-Modus (Vietnamesisch, Japanisch, vereinfachtes und traditionelles Chinesisch, Russisch, Deutsch) wurden nicht von Muttersprachlern geprüft.
- Nur Windows.

## [1.1.0-beta.18] - 2026-11-16

### Hinzugefügt

- SQL-Modus (Vorschau der Oberfläche): Ein neuer Schalter **S3 / SQL** in der Titelleiste wechselt die gesamte App zwischen dem S3-Browser und einem SQL-Arbeitsbereich mit demselben Layout, derselben Profilliste und denselben Tabs. Beim Wechsel bleibt der Zustand beider Modi erhalten. Es gibt noch kein Datenbank-Backend, daher werden Profile nur im Arbeitsspeicher gehalten (einige Beispielprofile sind enthalten), und Verbinden, Importieren, Exportieren und Ausführen zeigen nur eine Meldung an.
- Datenbankprofile (PostgreSQL und SQLite) lassen sich in einem Dialog erstellen und bearbeiten, der dem S3-Verbindungsdialog ähnelt.
- SQL-Tabs mit Code-Editor: Syntaxhervorhebung, Zeilennummern, Autovervollständigung für SQL-Schlüsselwörter sowie Beispieltabellen und -spalten (Strg+Leertaste); jeder Tab hat ein eigenes Profil. Der Editor folgt dem hellen/dunklen Design und der Schrifteinstellung.
- **Strg+Q** formatiert das SQL (den gesamten Text oder nur die Auswahl). **Strg+F** öffnet ein Feld zum Suchen und Ersetzen mit den Optionen Groß-/Kleinschreibung beachten, Nur ganze Wörter und Regulären Ausdruck verwenden sowie Suchen, Ersetzen und Alle ersetzen. **Strg+E** und die Schaltfläche SQL ausführen zeigen das SQL an, das ausgeführt würde (die Auswahl oder alles).
- Oberflächengröße in den Einstellungen: Wählen Sie per Schieberegler klein, mittel oder groß; die gesamte App, einschließlich der Fenster Downloader und Uploader, wird auf einmal skaliert, und die Auswahl wird mit den übrigen Einstellungen gespeichert.

### Bekannte Probleme

- Die Übersetzungen des SQL-Modus (Vietnamesisch, Japanisch, vereinfachtes und traditionelles Chinesisch, Russisch, Deutsch) wurden nicht von Muttersprachlern geprüft.

## [1.0.1] - 2026-11-10

### Geändert

- Abhängigkeiten aktualisiert, darunter das AWS SDK for Go, die Go-`x`-Pakete, Mantine 9.8 und i18next 27.1.

### Behoben

- Dateigrößen werden jetzt als KiB / MiB / GiB angezeigt, passend zu den Einheiten von 1.024, in denen sie berechnet werden. Die Größengrenze beim Importieren einer Profildatei wird als 1 MiB angezeigt.
- Eine öffentliche, schreibgeschützte Bucket-Richtlinie, deren Anweisungen in anderer Reihenfolge stehen, wird jetzt als „Öffentlich“ statt „Benutzerdefiniert“ angezeigt.
- Die Seitenleiste mit Bucket-Details zeigt die neue Berechtigung direkt nach dem Speichern der Bucket-Richtlinie.
- **Übernehmen** in den Einstellungen übernimmt jetzt auch den Start mit Windows. Abbrechen nach **Übernehmen** macht dies nicht rückgängig.
- Während **Übernehmen** läuft, können die Einstellungen nicht geändert werden, und der Dialog zum Exportieren eines Profils kann während des Exports nicht geschlossen werden.
- Ein Wechsel des Beta-Kanals während einer Update-Prüfung zeigt nicht mehr das Ergebnis des vorherigen Kanals; die Prüfung läuft für den neuen Kanal erneut.
- Das Löschen eines Buckets bricht mit einem Fehler ab, statt endlos zu laufen, wenn der Server eine ungültige Versionsliste liefert, zeigt eine klare Meldung, wenn der Bucket noch nicht leer ist, und zählt gelöschte Objekte nicht mehr doppelt.
- Der Verbindungsdialog lehnt jetzt dieselben OpenID-Connect-Issuer-URLs ab wie das Backend (zum Beispiel `http://127.1`).

## [1.0.1-beta.17] - 2026-11-10

### Behoben

- Dateigrößen werden jetzt als KiB / MiB / GiB angezeigt, passend zu den Einheiten von 1.024, in denen sie berechnet werden. Die Größengrenze beim Importieren einer Profildatei wird als 1 MiB angezeigt.
- Eine öffentliche, schreibgeschützte Bucket-Richtlinie, deren Anweisungen in anderer Reihenfolge stehen, wird jetzt als „Öffentlich“ statt „Benutzerdefiniert“ angezeigt.
- Die Seitenleiste mit Bucket-Details zeigt die neue Berechtigung direkt nach dem Speichern der Bucket-Richtlinie.
- **Übernehmen** in den Einstellungen übernimmt jetzt auch den Start mit Windows. Abbrechen nach **Übernehmen** macht dies nicht rückgängig.
- Während **Übernehmen** läuft, können die Einstellungen nicht geändert werden, und der Dialog zum Exportieren eines Profils kann während des Exports nicht geschlossen werden.
- Ein Wechsel des Beta-Kanals während einer Update-Prüfung zeigt nicht mehr das Ergebnis des vorherigen Kanals; die Prüfung läuft für den neuen Kanal erneut.
- Das Löschen eines Buckets bricht mit einem Fehler ab, statt endlos zu laufen, wenn der Server eine ungültige Versionsliste liefert, zeigt eine klare Meldung, wenn der Bucket noch nicht leer ist, und zählt gelöschte Objekte nicht mehr doppelt.
- Der Verbindungsdialog lehnt jetzt dieselben OpenID-Connect-Issuer-URLs ab wie das Backend (zum Beispiel `http://127.1`).

## [1.0.0] - 2026-11-09

### Hinzugefügt

- Einstellungsdialog (Schaltfläche links von „Download-Verlauf“): Design (hell / dunkel / Systemvorgabe), Schriftart (Nunito, System UI, Segoe UI, Arial, Roboto, Be Vietnam Pro, Verdana, Meiryo UI, Monospace, JetBrains Mono), Sprache und Start mit Windows (nur in der installierten Windows-Version).
- Die Einstellungen werden in `settings.json` neben `data.db` gespeichert und vor dem Erscheinen der Oberfläche geladen, sodass die Sprache jetzt gemerkt wird.
- Änderungen werden sofort in der Vorschau angezeigt. **Übernehmen** behält sie bis zum Beenden der App, **Speichern** schreibt sie in die Datei, **Zurücksetzen** stellt im Formular die Standardwerte wieder her.
- Dunkles Design.
- Die Schriftarten JetBrains Mono, Roboto und Be Vietnam Pro sind enthalten.
- Tabs lassen sich per Drag-and-drop neu anordnen. Beim Beenden merkt sich die App Anzahl, Reihenfolge und Profil der geöffneten Tabs.
- Mehrere Authentifizierungsmethoden pro Verbindungsprofil, auswählbar im Verbindungsdialog:
  - AWS S3: Zugriffsschlüssel (mit optionalem Sitzungstoken), AWS-CLI-Profil, Rolle übernehmen (mit optionaler MFA), AWS SSO, Standardkette und anonymer Zugriff auf die von Ihnen eingegebenen Buckets.
  - MinIO: Zugriffsschlüssel, MinIO STS, LDAP / Active Directory, OpenID Connect (Anmeldung über den System-Browser, Autorisierungscode mit PKCE), TLS-Clientzertifikat (mTLS) und anonymer Zugriff.
  - Optionale CA-Datei für MinIO-Server, deren Zertifikat von einer privaten Zertifizierungsstelle stammt.
  - Temporäre Anmeldeinformationen werden vor dem Ablauf automatisch erneuert, und eine Warnung erscheint, wenn sie während einer Übertragung bald ablaufen.
  - Geheimnisse (einschließlich LDAP-Passwörtern und Schlüssel-Passphrasen) werden verschlüsselt gespeichert. Die OIDC-Anmeldung bleibt nur im Arbeitsspeicher; die App speichert den Token nie.
- Ein Verbindungsprofil in eine JSON-Datei exportieren (Rechtsklick auf das Profil, **Exportieren**) und mit der Schaltfläche **Verbindungsprofil importieren** importieren. Geheimnisse sind optional; wenn sie enthalten sind, werden sie mit einem Passwort verschlüsselt. Beim Import erhält ein doppelter Name eine Nummer, Dateipfade, die auf dem Computer nicht existieren oder Netzwerk-/Gerätepfade sind, werden geleert, und das Profil wird nicht verbunden.
- Bucket erstellen (AWS S3 mit Region, MinIO), optional mit Zugriffsmodus bei der Erstellung.
- Bucket-Berechtigung: privat (keine Bucket-Richtlinie), öffentlich nur Lesen oder eine benutzerdefinierte, als JSON bearbeitete Richtlinie, mit Warnung, wenn „Öffentlichen Zugriff blockieren“ eine öffentliche Richtlinie ablehnen würde.
- Seitenleiste mit Bucket-Details.
- Bucket löschen nach Eingabe seines Namens. Ein nicht leerer Bucket wird zuerst geleert, einschließlich aller Versionen und Löschmarkierungen. Ein nicht leerer Bucket mit Object Lock kann nicht gelöscht werden.
- Bucket-Zeilen zeigen ein Badge mit dem Richtlinientyp (Privat / Öffentlich / Benutzerdefiniert), das verzögert nur für die sichtbaren Zeilen geladen wird.
- Buckets, auf die nicht zugegriffen werden kann oder die für das aktuelle Konto schreibgeschützt sind, werden in der Liste markiert.
- Ergebnisdialog nach dem Löschen mehrerer Objekte mit einer Liste der nicht löschbaren Einträge.
- Update-Prüfung und Installation über GitHub Releases: eine Einstellung zum automatischen Suchen und Herunterladen von Updates, ein Fortschrittsbalken für den Download, SHA-256-Prüfung der heruntergeladenen Datei und eine Bestätigung, bevor die App zum Ausführen des Installers beendet wird. Ein Beta-Schalter ermöglicht den Empfang von Vorabversionen.
- Die Schalter für automatische Updates und Beta-Versionen in den Einstellungen wirken sofort, ohne **Speichern**. Beim Schließen der Einstellungen mit nicht gespeicherten Änderungen fragt die App nach **Zurück**, **Änderungen verwerfen** oder **Speichern**.
- Oberfläche auf Chinesisch (vereinfacht und traditionell), Russisch und Deutsch, zusätzlich zu Englisch, Vietnamesisch und Japanisch (insgesamt 7 Sprachen). Sprachen werden bei Bedarf geladen.
- Dokumentation in allen 7 Sprachen: README, Benutzerhandbuch (mit PDF), Architekturnotizen und dieses Änderungsprotokoll.

### Geändert

- Der EN-/VI-/JA-Umschalter in der Kopfzeile wurde in den Einstellungsdialog verschoben.
- Farben verwenden Design-Variablen, sodass jeder Bildschirm im hellen und im dunklen Design funktioniert. Der Verbindungsstatus eines Profils wird in Hellgrün / Hellrot angezeigt.
- Dialogschaltflächen: „Abbrechen“ steht links, Aktionen rechts (Bestätigen, Hochladen, Verlauf, Einstellungen).
- Der Fensterhintergrund folgt beim Start dem gespeicherten Design.
- Flüssigeres Scrollen in langen Objektlisten und in der Liste der Verbindungsprofile.
- Fortschrittsereignisse beim Hoch- und Herunterladen werden gebündelt, sodass die Oberfläche bei großen Übertragungen reaktionsfähig bleibt.
- Das Wechseln von Sprache oder Schriftart friert die Oberfläche nicht mehr ein, und das Tab-Layout wird nur noch bei Änderungen gespeichert.
- Benachrichtigungen verschwinden nach 10 Sekunden.
- Vor einer Migration wird die Datenbankdatei gesichert.
- Interne Bereinigung von Backend und Frontend (gemeinsame Hilfsfunktionen, Entfernen von totem Code) mit mehr Unit-Tests.

### Entfernt

- Builds für macOS und Linux. S3Browser erscheint jetzt nur noch für Windows 10/11 (x64).

### Bekannte Probleme

- Beim Löschen von Dateien oder Ordnern in einem Bucket mit Versionierung werden nur Löschmarkierungen gesetzt; ältere Versionen bleiben im Bucket. Wird der Bucket selbst gelöscht, werden alle Versionen entfernt.
- Eine öffentliche, schreibgeschützte Bucket-Richtlinie, deren Anweisungen in anderer Reihenfolge stehen (zum Beispiel von einem anderen Tool geschrieben), wird als „Benutzerdefiniert“ angezeigt.
- Pro Upload werden höchstens 50 Dateien je Ordner automatisch ausgewählt (4 große Dateien, insgesamt 1.000 Dateien); im Dateidialog gewählte Dateien zählen als ein Ordner.
- Dateigrößen werden in Einheiten von 1.024 berechnet, aber als KB / MB / GB angezeigt.

## [0.0.1-beta.1] - 2026-10-28

Erste Beta-Version.

### Hinzugefügt

- Verbindungsprofile: erstellen, bearbeiten, löschen, automatisch verbinden, mit verschlüsselten Geheimnissen.
- Verbindung zu AWS S3 und MinIO (Endpunkt, Region, Path style), mehrere Verbindungen gleichzeitig in Tabs.
- Durchsuchen von Buckets, Ordnern und Objekten mit seitenweisen Listen.
- Suche nach Buckets und Objekten mit seitenweisen Ergebnissen.
- Seitenleiste mit Objektdetails.
- Hochladen von Dateien und Ordnern über einen Auswahldialog oder per Drag-and-drop, mit Upload-Limits und Fortschrittsfenster.
- Herunterladen eines oder mehrerer Objekte in parallelen Blöcken, mit Fortschrittsfenster, Abbrechen und einem dauerhaft gespeicherten Download-Verlauf.
- Löschen von Objekten und Ordnern mit einem Bestätigungsschritt.
- Oberfläche auf Englisch, Vietnamesisch und Japanisch.
- Portable Windows-Version, die ihre Daten neben der exe speichert und ein eigenes WebView2 mitliefert.
- Dokumentation: Architekturbeschreibung und ein Benutzerhandbuch (PDF) in drei Sprachen.

### Geändert

- Schnellerer Start: Umfangreiche Dialoge werden bei Bedarf geladen, sodass der beim Start geladene Code etwa 24 % kleiner ist.
- Listen laden 20 statt 10 Einträge pro Seite, was beim Durchsuchen großer Buckets weniger Roundtrips bedeutet.
- Das Auswählen von Objekten zeichnet nicht mehr den gesamten Tab neu.
- Interne Bereinigung von Backend und Frontend (gemeinsame Hilfsfunktionen, Entfernen von totem Code und ungenutzten Abhängigkeiten) mit mehr Unit-Tests.
