# S3 Browser Benutzerhandbuch

Version 0.0.1-beta.1

> Diese Übersetzung wurde noch nicht von einem Muttersprachler geprüft.

## 1. Einführung

S3 Browser ist eine Desktop-Anwendung zum Durchsuchen und Verwalten von Buckets und Objekten auf **AWS S3** und auf S3-kompatiblen Servern wie **MinIO**. Damit können Sie:

- Verbindungsprofile speichern und sich gleichzeitig mit mehreren Konten verbinden (ein Tab pro Verbindung);
- sich mit einem Zugriffsschlüssel, einer übernommenen Rolle, AWS SSO, MinIO STS, LDAP, OpenID Connect (OIDC) oder einem Clientzertifikat anmelden;
- Buckets, Ordner und Objekte durchsuchen und nach ihnen suchen;
- Buckets erstellen, ansehen, deren Berechtigung ändern und sie löschen;
- die Details eines Objekts ansehen;
- Dateien und Ordner hochladen (per Drag-and-drop oder über einen Dialog) und den Fortschritt in einem Live-Fenster verfolgen;
- Objekte herunterladen und den Download-Verlauf einsehen;
- Objekte und ganze Ordner löschen;
- im **SQL-Modus** mit Datenbanken arbeiten: PostgreSQL, MySQL, MariaDB, SQL Server, SQLite, MongoDB und Redis (siehe [SQL-Modus](#11-sql-modus));
- die Anwendung über GitHub Releases aktuell halten.

Die Oberfläche ist auf Englisch, Vietnamesisch, Japanisch, Vereinfachtem Chinesisch, Traditionellem Chinesisch, Russisch und Deutsch verfügbar.

![Hauptfenster](images/01-main-window.png)

Das Fenster hat drei Bereiche: die **Profilliste** links, die **Tabs** rechts (jeder Tab zeigt die Buckets und Objekte einer Verbindung) und die **Kopfzeile** oben mit dem Schalter **Modus** (**S3** oder **SQL**, siehe [SQL-Modus](#11-sql-modus)), der Schaltfläche **Einstellungen** und, im S3-Modus, der Schaltfläche für den Download-Verlauf.

> Dies ist eine Beta-Version (0.0.1-beta.1). Bitte sichern Sie wichtige Daten, bevor Sie Objekte löschen: Ein Löschen kann nicht rückgängig gemacht werden.

## 2. Installation

Unter Windows gibt es zwei Möglichkeiten, die Anwendung zu erhalten.

- **Installationsprogramm**: Laden Sie `S3Browser-<version>-windows-amd64-installer.exe` von der Seite [GitHub Releases](https://github.com/TranMinhTruyen/s3-browser/releases) herunter, führen Sie die Datei aus und folgen Sie den Schritten. Das **Latest**-Release ist die stabile Version; als **Pre-release** gekennzeichnete Versionen sind Betas. Danach ist die Anwendung über das Startmenü verfügbar. Profile und der Download-Verlauf werden in Ihrem Benutzerprofil gespeichert. Nur die installierte Version kann sich selbst aktualisieren (siehe [Updates](#102-updates)).
- **Portable Version**: Kopieren Sie den portablen Ordner an einen beliebigen Ort (zum Beispiel auf einen USB-Stick) und führen Sie `S3Browser.exe` aus. Sie verwendet die im Ordner `webview2` mitgelieferte WebView2-Laufzeit und speichert ihre Daten im Ordner `data` neben dem Programm, sodass nirgendwo sonst etwas geschrieben wird. Verschieben Sie die Ordner `webview2` und `data` nicht vom Programm weg.

## 3. Mit AWS S3 oder MinIO verbinden

Klicken Sie auf die Schaltfläche **Verbindungsprofil erstellen** (die zweite Schaltfläche über der Profilliste). Das Fenster **Verbindungsprofil** wird geöffnet.

### 3.1 Profilformular

![Formular für das Verbindungsprofil](images/03-connect-modal.png)

| Feld | Beschreibung |
| --- | --- |
| AWS / MinIO | Wählen Sie den Servertyp. Bei MinIO wird **Path style** automatisch aktiviert. Die angebotenen Authentifizierungsmethoden hängen davon ab. |
| Profilname | Der Name, der in der Profilliste und im Tab angezeigt wird. |
| Profilfarbe | Die Farbe des Profils in der Liste. |
| Endpunkt | Die Adresse des Servers, zum Beispiel `https://s3.amazonaws.com` oder `http://localhost:9000`. |
| Region | Die Region Ihres Kontos, zum Beispiel `North Virginia [us-east-1]`. Pflichtfeld, außer bei einigen Methoden, die sie aus der AWS-Konfiguration lesen. |
| Authentifizierungsmethode | Wie sich die Anwendung anmeldet (siehe [Authentifizierungsmethoden](#32-authentifizierungsmethoden)). Die Felder darunter ändern sich je nach Methode. |
| Zugriffsschlüssel | Der Zugriffsschlüssel Ihres Kontos. |
| Geheimer Schlüssel | Der geheime Schlüssel Ihres Kontos. Klicken Sie auf das Augensymbol, um ihn anzuzeigen. |
| Sitzungstoken (optional) | Das Sitzungstoken temporärer Anmeldedaten. |
| CA-Zertifikatsdatei (optional) | Siehe [CA-Zertifikat für MinIO](#33-ca-zertifikat-für-minio). |
| Path style | Spricht Buckets als `endpoint/bucket` statt als `bucket.endpoint` an. Wird von MinIO und den meisten selbst betriebenen Servern benötigt. |
| Geheimnisse speichern | Speichert die Geheimnisse (verschlüsselt) im Profil. Ohne diese Option müssen Sie sie bei jeder Verbindung eingeben. |
| Automatisch verbinden | Verbindet das Profil beim Start der Anwendung. Nur verfügbar, wenn **Geheimnisse speichern** aktiviert ist, und nicht für Methoden, die bei jeder Verbindung eine Eingabe erfordern (zum Beispiel OIDC oder ein MFA-Code). |

Unten stehen zwei Schaltflächen zur Verfügung:

- **Verbindung testen** prüft die Werte, ohne etwas zu speichern. Gespeicherte Geheimnisse werden nie wieder angezeigt, geben Sie sie daher für den Test erneut ein. Eine grüne Meldung zeigt, dass der Test erfolgreich war; eine rote Meldung erklärt das Problem (siehe [Fehlerbehebung](#12-fehlerbehebung)).
- **Profil erstellen** speichert das Profil (wenn Sie das Fenster von einem vorhandenen Profil aus öffnen, heißt die Schaltfläche **Profil aktualisieren**).

> Teilen Sie niemals einen Screenshot, auf dem Ihr geheimer Schlüssel zu sehen ist. Die Schlüsselfelder in diesem Handbuch enthalten nur Platzhalterwerte.

### 3.2 Authentifizierungsmethoden

Wählen Sie die Methode unter **Authentifizierungsmethode**. Die Liste hängt vom Servertyp ab.

![Authentifizierungsmethoden](images/23-auth-types.png)

| Methode | Server | Was einzugeben ist |
| --- | --- | --- |
| Zugriffsschlüssel | AWS, MinIO | Zugriffsschlüssel, geheimer Schlüssel und ein optionales Sitzungstoken. |
| AWS-CLI-Profil | AWS | Ein Profil aus den AWS-CLI-Dateien (`~/.aws`), mit optionalen Pfaden für **AWS-Konfigurationsdatei (optional)** und **AWS-Anmeldedatendatei (optional)** (Standard: `~/.aws/config`, `~/.aws/credentials`). |
| Rolle übernehmen | AWS | **Rollen-ARN**, die Anmeldedaten zum Übernehmen der Rolle (**Zugriffsschlüssel** oder **AWS-CLI-Profil**) und optional **Externe ID (optional)**, **Sitzungsname (optional)**, **Dauer (Sekunden)** und **Seriennummer des MFA-Geräts (optional)**. Der **MFA-Code** wird beim Verbinden abgefragt und nie gespeichert. |
| AWS SSO | AWS | Ein AWS-CLI-Profil, bei dem bereits eine Anmeldung besteht. Führen Sie zuerst `aws sso login --profile <profile>` aus. |
| Standardkette | AWS | Nichts: Es werden die in der Umgebung gefundenen Anmeldedaten verwendet (Umgebungsvariablen, gemeinsame Dateien oder die Instanzrolle). |
| Anonym | AWS, MinIO | Nur die Namen der zu öffnenden öffentlichen Buckets (ein anonymer Benutzer kann keine Buckets auflisten). |
| MinIO STS | MinIO | Zugriffsschlüssel, geheimer Schlüssel und optional **Rollen-ARN (optional)**, **Dauer (Sekunden, optional)** und **Inline-Richtlinie (JSON, optional)**. |
| LDAP | MinIO | **LDAP-Benutzername** und **LDAP-Passwort** und optional **Dauer (Sekunden, optional)** und **Inline-Richtlinie (JSON, optional)**. |
| OIDC | MinIO | **Client-ID**, **Aussteller-URL**, ein optionaler **Scope (optional)** und der **Callback-Port**. |
| Clientzertifikat | MinIO | **Client-Zertifikatsdatei** und **Datei des privaten Schlüssels**; aktivieren Sie bei Bedarf **Der private Schlüssel ist passwortgeschützt**. Der Endpunkt muss `https://` verwenden. |

Die Methoden mit weiteren Feldern sind unten dargestellt (die Werte sind Platzhalter).

![Rolle übernehmen](images/24-auth-assume-role.png)

![MinIO STS](images/25-auth-minio-sts.png)

![LDAP](images/26-auth-ldap.png)

**OIDC.** Kopieren Sie den im Formular angezeigten **Weiterleitungs-URI** (Schaltfläche **Kopieren**) und registrieren Sie ihn bei Ihrem Identitätsanbieter als Weiterleitungs-URI des Clients. Klicken Sie auf **Anmelden**: Ihr Webbrowser öffnet sich und Sie melden sich dort an. Das Formular zeigt **Warten auf die Anmeldung im Browser...** und danach **Angemeldet, gültig bis ...**; **Anmeldung abbrechen** beendet das Warten. Die Anmeldung wird einmal verwendet und nie gespeichert. Wenn sie abläuft, zeigt das Formular **Die Anmeldung ist abgelaufen, bitte erneut anmelden**. Das Browserfenster kann nicht in einem Screenshot gezeigt werden.

![OIDC](images/27-auth-oidc.png)

**Clientzertifikat.** Klicken Sie neben einem Dateifeld auf **Datei wählen...** und wählen Sie die Datei im Dialog Ihres Systems (der Dialog kann nicht in einem Screenshot gezeigt werden); **Datei entfernen** leert das Feld. Die Dateien werden beim Verbinden gelesen, ihr Inhalt wird nicht gespeichert.

![Clientzertifikat](images/28-auth-certificate.png)

Manche Anmeldedaten laufen ab. Kurz davor fordert Sie die Anwendung zur Erneuerung auf: mit einem MFA-Code (Rolle übernehmen), durch erneutes Anmelden (OIDC, SSO) oder indem Sie die Verbindung trennen und erneut herstellen.

### 3.3 CA-Zertifikat für MinIO

Ein MinIO-Server mit einem selbstsignierten oder internen Zertifikat benötigt eine zusätzliche vertrauenswürdige CA. Klicken Sie unter **CA-Zertifikatsdatei (optional)** auf **Datei wählen...** und wählen Sie das CA-Zertifikat (`.pem` oder `.crt`). Lassen Sie das Feld leer, um die Zertifikate Ihres Betriebssystems zu verwenden. Die Datei gilt nur für die Verbindung zu MinIO, nicht für den OIDC-Identitätsanbieter.

## 4. Profile verwalten

Nachdem Sie ein Profil erstellt haben, erscheint es in der Profilliste.

![Profil erstellt](images/04-profile-created.png)

Klicken Sie mit der rechten Maustaste auf ein Profil, um sein Menü zu öffnen.

![Profilmenü](images/05-profile-menu.png)

- **Verbinden**: öffnet die Verbindung. Ein verbundenes Profil zeigt ein grünes Symbol.
- **Trennen**: schließt die Verbindung. Trennen Sie die Verbindung zuerst, bevor Sie ein Profil bearbeiten oder löschen.
- **Bearbeiten**: ändert das Profil (der Fenstertitel lautet wieder **Verbindungsprofil**, die Schaltfläche **Profil aktualisieren**). Sie werden gebeten, die Aktualisierung zu bestätigen.
- **Exportieren**: speichert das Profil in einer JSON-Datei; siehe [4.1 Ein Profil exportieren](#41-ein-profil-exportieren).
- **Löschen**: entfernt das Profil nach Ihrer Bestätigung.

![Ein Profil löschen](images/18-profile-delete-confirm.png)

Ein Profil, bei dem noch ein Upload oder Download läuft, kann nicht gelöscht werden. Warten Sie, bis die Übertragungen beendet sind, oder brechen Sie sie zuerst ab.

Die erste Schaltfläche über der Liste (**Verbinden**) öffnet dasselbe Fenster mit einer Schaltfläche **Verbinden**, um sich einmalig zu verbinden, ohne ein Profil zu speichern; die Schaltfläche **Liste der Verbindungsprofile neu laden** lädt die Liste neu.

### 4.1 Ein Profil exportieren

Der Export kopiert ein Profil in eine Datei, zum Beispiel um es auf einem anderen Computer zu verwenden. Klicken Sie mit der rechten Maustaste auf das Profil und wählen Sie **Exportieren**.

![Exportieren im Profilmenü](images/37-profile-export-menu.png)

Das Fenster **Profil exportieren** öffnet sich.

![Fenster „Profil exportieren“](images/38-profile-export-modal.png)

- Lassen Sie **Geheimnisse einschließen** ausgeschaltet, um das Profil ohne seine Geheimnisse zu exportieren (Secret Key, Sitzungstoken, LDAP-Passwort, Schlüssel-Passphrase). Bevor es weitergeht, warnt die Anwendung Sie, wenn das Profil gespeicherte Geheimnisse hat: „Das Profil [Name] enthält gespeicherte Geheimnisse, die NICHT exportiert werden. Nach dem Import müssen Sie sie erneut eingeben. Ohne Geheimnisse exportieren?“ Bestätigen Sie, um zu exportieren, oder brechen Sie ab, um zurückzukehren. Bearbeiten Sie das Profil nach dem Import und geben Sie die Geheimnisse erneut ein.
- Aktivieren Sie **Geheimnisse einschließen**, um auch die gespeicherten Geheimnisse zu exportieren. Geben Sie ein **Passwort** mit mindestens 8 Zeichen ein und wiederholen Sie es unter **Passwort bestätigen**. Die Geheimnisse werden mit diesem Passwort verschlüsselt (PBKDF2 und AES-GCM): Sie werden nie im Klartext in die Datei geschrieben. Die Option ist deaktiviert („Dieses Profil hat keine gespeicherten Geheimnisse.“), wenn das Profil keine gespeicherten Geheimnisse hat.

Klicken Sie auf **Exportieren**. Ein Windows-Speichern-Dialog öffnet sich mit einem vorgeschlagenen Dateinamen, der aus dem Profilnamen gebildet wird: nur Kleinbuchstaben, Ziffern und Unterstriche, zum Beispiel `minio_demo.json`. Wählen Sie den Speicherort. Sobald die Datei geschrieben ist, erscheint eine Meldung. Wenn Sie den Speichern-Dialog schließen, wird nichts geschrieben und das Fenster **Profil exportieren** bleibt geöffnet.

Die Datei enthält die Verbindungseinstellungen des Profils (Name, Farbe, Anbieter, Endpunkt, Region, Zugriffsschlüssel, Path Style, automatisches Verbinden, Authentifizierungsmethode und ihre Optionen), aber keine internen Daten wie die Profil-ID oder Datumsangaben. Von Zertifikats- und Schlüsseldateien werden nur die Pfade exportiert, nicht die Dateien selbst.

Bewahren Sie Datei und Passwort sicher auf. Das Passwort wird nirgends gespeichert: Wenn Sie es vergessen, kann die Datei nicht importiert werden. Bearbeiten Sie eine Datei mit Geheimnissen nicht von Hand. Wenn darin Anbieter, Endpunkt oder Authentifizierungsmethode geändert werden, schlägt der Import mit „Falsches Passwort oder die Datei ist beschädigt.“ fehl.

### 4.2 Ein Profil importieren

Klicken Sie auf die Schaltfläche **Verbindungsprofil importieren** (über der Profilliste, neben **Verbindungsprofil erstellen**).

![Schaltfläche „Importieren“](images/39-profile-import-button.png)

Ein Windows-Öffnen-Dialog erscheint: Wählen Sie eine von S3Browser exportierte `.json`-Datei (höchstens 1 MiB). Die Anwendung prüft die Datei, bevor sie etwas speichert. Zum Beispiel bedeutet „Die Datei ist keine gültige S3Browser-Profildatei.“, dass die Datei kein von S3Browser exportiertes Profil ist; eine Meldung erscheint auch, wenn die Version der Datei nicht unterstützt wird oder die Datei zu groß ist.

- Eine ohne Geheimnisse exportierte Datei wird sofort importiert.
- Bei einer mit Geheimnissen exportierten Datei öffnet sich das Fenster **Profil importieren**: Geben Sie das beim Export verwendete Passwort ein und klicken Sie auf **Importieren**.

![Fenster „Profil importieren“](images/40-profile-import-password.png)

Ist das Passwort falsch, erscheint die Meldung „Falsches Passwort oder die Datei ist beschädigt.“ und das Fenster bleibt geöffnet, sodass Sie das Passwort erneut eingeben oder auf **Abbrechen** klicken können. Es wird nichts gespeichert, solange das Passwort nicht stimmt.

Das importierte Profil wird als neues Profil zur Liste hinzugefügt:

- Gibt es bereits ein Profil mit demselben Namen, erhält das neue eine Nummer: **Name (2)**, **Name (3)** und so weiter.
- Ein Pfad wird geleert, wenn die Datei auf diesem Computer nicht existiert oder wenn es ein Netzwerk- oder Gerätepfad ist (etwa `\\host\share`, `\\?\` oder `\\.\`), auch wenn dieser Pfad existiert. Das gilt für das CA-Zertifikat, das Zertifikat und den privaten Schlüssel der Methode **Clientzertifikat** sowie die AWS-config- und -credentials-Dateien. Eine Warnung listet diese Felder auf: „Profil [Name] importiert. Diese Dateipfade existieren auf diesem Computer nicht und wurden geleert: {fields}.“ Bearbeiten Sie das Profil und wählen Sie die Dateien erneut aus, bevor Sie sich verbinden.
- Der Import verbindet das Profil nicht, auch wenn in der Datei **Automatisch verbinden** aktiviert ist; das automatische Verbinden gilt ab dem nächsten Start der Anwendung.
- Ein ohne Geheimnisse exportiertes Profil hat keine Geheimnisse: Bearbeiten Sie es und geben Sie sie ein.

Die Windows-Dialoge zum Speichern und Öffnen lassen sich nicht in einem Screenshot zeigen. Das Bild des Fensters **Profil importieren** zeigt das Fenster, geöffnet mit einer Beispieldatei.

## 5. Buckets und Objekte durchsuchen

Jeder Tab arbeitet mit einem Profil. Um ein Profil in einem Tab zu verwenden, wählen Sie es in der Dropdown-Liste oben links im Tab und klicken dann daneben auf **Verbinden** (wenn das Profil noch nicht verbunden ist). Mit der Schaltfläche **+** (**Tab hinzufügen**) öffnen Sie einen weiteren Tab, zum Beispiel für ein zweites Konto. Es können höchstens 100 Tabs geöffnet sein; schließen Sie einen Tab, um einen neuen zu öffnen. Ziehen Sie einen Tab, um die Reihenfolge zu ändern (oder drücken Sie Strg+Umschalt+Links/Rechts); die geöffneten Tabs werden beim nächsten Start der Anwendung wiederhergestellt.

Die Liste der Buckets wird angezeigt:

![Bucket-Liste](images/06-bucket-list.png)

Klicken Sie auf einen Bucket, um seine Objekte zu sehen. Ordner werden zuerst angezeigt; klicken Sie auf einen Ordner, um ihn zu öffnen. Der Pfad über der Liste (zum Beispiel `demo-photos / travel / 2026`) ist anklickbar, und die Pfeilschaltfläche geht eine Ebene zurück (zum übergeordneten Ordner oder von der obersten Ebene eines Buckets zur Bucket-Liste).

![Objekte eines Buckets](images/08-object-list.png)

![In einem Ordner](images/09-object-folder.png)

Große Buckets werden seitenweise geladen; beim Herunterscrollen werden automatisch weitere Objekte geladen. Mit der Schaltfläche **Aktualisieren** (**Objektliste neu laden** oder **Bucket-Liste neu laden**) laden Sie die aktuelle Ansicht neu.

## 6. Suche

Geben Sie im Suchfeld über der Liste einen Text ein und drücken Sie die Eingabetaste (oder klicken Sie auf die Lupe).

- In der Bucket-Liste suchen Sie nach dem **Namen**.
- In einem Bucket suchen Sie nach dem **Schlüssel** (dem Namen der Objekte und Ordner im aktuellen Ordner, die den Text enthalten; die Suche unterscheidet nicht zwischen Groß- und Kleinschreibung und geht nicht in Unterordner).

![Buckets suchen](images/07-bucket-search.png)

![Objekte suchen](images/12-object-search.png)

Wenn die Ergebnisliste mit **Weiter suchen** endet, klicken Sie darauf, um die Suche fortzusetzen. Das **x** im Suchfeld löscht die Suche.

## 7. Objektdetails

Klicken Sie auf eine Datei, um rechts das Fenster **Objektdetails** zu öffnen. Es zeigt Name, Schlüssel, Größe, Datum der letzten Änderung, ETag, Inhaltstyp, Speicherklasse und die Metadaten des Objekts. Die Kopierschaltflächen neben Schlüssel und ETag kopieren den Wert in die Zwischenablage. Wenn die Details nicht geladen werden können, klicken Sie auf **Erneut versuchen**. Schließen Sie das Fenster mit der Schaltfläche **Schließen**.

![Objektdetails](images/10-object-detail.png)

## 8. Buckets verwalten

### 8.1 Richtlinien-Badge und Bucket-Menü

Jeder Bucket in der Liste zeigt ein Badge mit seinem Richtlinientyp: **Privat** (keine Bucket-Richtlinie), **Öffentlich** (jeder kann Objekte lesen und auflisten) oder **Benutzerdefiniert** (eine benutzerdefinierte Richtlinie). Zeigen Sie mit der Maus auf das Badge, um die Bedeutung zu lesen. Ein Bucket, auf den Sie nicht zugreifen können, wird entsprechend markiert.

Öffnen Sie das Menü **Weitere Aktionen** (drei Punkte) am Ende einer Bucket-Zeile:

![Bucket-Menü](images/29-bucket-menu.png)

- **Details**: öffnet die Bucket-Details.
- **Zugriffsberechtigung**: ändert, wer auf den Bucket zugreifen kann.
- **Löschen**: löscht den Bucket.

**Zugriffsberechtigung** und **Löschen** werden ausgeblendet, wenn das Konto sie nicht verwenden darf; bei der Methode **Anonym** wird nur **Details** angeboten.

### 8.2 Bucket-Details

Wählen Sie **Details**, um rechts das Fenster **Bucket-Details** zu öffnen.

![Bucket-Details](images/30-bucket-detail.png)

- **Allgemein**: **Name**, **Erstellungsdatum**, **Region**, **ARN** und **Endpunkt-URL**.
- **Zugriff**: **Richtlinie** (**Privat**, **Öffentlich (nur Lesen)** oder **Benutzerdefiniert**) und **Öffentlichen Zugriff blockieren** (**Ein** oder **Aus**).
- **Konfiguration**: **Versionierung**, **Standardverschlüsselung**, **Objektsperre**, **Tags** und **Objekte im Stammverzeichnis**. Die Zählung der Objekte im Stammverzeichnis endet bei 10.000 und zeigt dann `10,000+`.

Wenn die Details nicht geladen werden können, klicken Sie auf **Erneut versuchen**. Schließen Sie das Fenster mit der Schaltfläche **Schließen**.

### 8.3 Einen Bucket erstellen

Klicken Sie über der Bucket-Liste auf die Schaltfläche **Bucket erstellen**.

![Einen Bucket erstellen](images/31-bucket-create.png)

- **Bucket-Name**: 3–63 Zeichen: Kleinbuchstaben, Ziffern, Punkte und Bindestriche.
- **Berechtigung**: **Privat**, **Öffentlich (nur Lesen)** oder **Benutzerdefiniert** (geben Sie dann die Richtlinie als JSON ein).
- Auf AWS blockieren neue Buckets den öffentlichen Zugriff standardmäßig, daher kann eine öffentliche Richtlinie abgelehnt werden, solange „Öffentlichen Zugriff blockieren“ aktiv ist. Der Bucket wird trotzdem erstellt, und eine Warnung teilt Ihnen mit, dass die Berechtigung nicht angewendet wurde.
- Auf AWS gibt es zusätzlich das Feld **Region**, um die Region des neuen Buckets zu wählen (standardmäßig die Region des Profils); das kann nicht in einem Screenshot gezeigt werden, da dafür ein echtes AWS-Konto nötig ist.

Klicken Sie auf **Erstellen**. Die Bucket-Liste wird aktualisiert.

### 8.4 Die Berechtigung ändern

Wählen Sie im Bucket-Menü **Zugriffsberechtigung**.

![Bucket-Berechtigung](images/32-bucket-policy.png)

| Modus | Bedeutung |
| --- | --- |
| Privat | Keine Bucket-Richtlinie. Nur autorisierte Benutzer können auf diesen Bucket zugreifen. |
| Öffentlich (nur Lesen) | Jeder kann die Objekte dieses Buckets auflisten und lesen. Stellen Sie sicher, dass er keine privaten Daten enthält. |
| Benutzerdefiniert | Die Bucket-Richtlinie als JSON bearbeiten. |

Das Fenster warnt Sie, wenn für den Bucket „Öffentlichen Zugriff blockieren“ aktiv ist (eine öffentliche Richtlinie wird abgelehnt) oder wenn Ihr Konto die Berechtigung nicht ändern darf. Klicken Sie auf **Speichern**.

### 8.5 Einen Bucket löschen

Wählen Sie im Bucket-Menü **Löschen**.

![Einen Bucket löschen](images/33-bucket-delete.png)

- Geben Sie zur Bestätigung den Namen des Buckets ein und klicken Sie dann auf **Löschen**.
- Ein Bucket, der nicht leer ist, wird zuerst geleert: **Alle seine Objekte werden gelöscht** (bei Versionierung auch jede Version und jede Löschmarkierung). Das kann nicht rückgängig gemacht werden.
- Ein Bucket mit Objektsperre, der nicht leer ist, kann nicht gelöscht werden.
- Das Löschen kann nicht abgebrochen werden, und das Fenster lässt sich erst schließen, wenn es beendet ist; bei einem großen Bucket kann das lange dauern. Danach wird nur der aktuelle Tab aktualisiert.

## 9. Objekte übertragen und löschen

### 9.1 Upload

Es gibt zwei Möglichkeiten, in den Ordner (oder Bucket) hochzuladen, den Sie gerade ansehen.

**Drag-and-drop.** Ziehen Sie Dateien und Ordner aus Ihrem Dateimanager auf die Objektliste. Wird ein Ordner abgelegt, werden alle darin enthaltenen Dateien hochgeladen und die Ordnerstruktur bleibt erhalten. Das Ziehen kann nicht in einem Screenshot gezeigt werden.

**Upload-Dialog.** Klicken Sie auf die Schaltfläche **Dateien hochladen** (der Pfeil nach oben über der Liste). Das Fenster **Dateien hochladen** wird geöffnet und zeigt das Ziel (**Hochladen nach: ...**).

![Upload-Dialog](images/13-upload-modal.png)

- Klicken Sie auf **Dateien auswählen** und wählen Sie Dateien im Dialog Ihres Systems, oder ziehen Sie Dateien und Ordner in das Fenster.
- Die Liste zeigt jede Datei mit ihrer Größe. Deaktivieren Sie eine Datei, um sie auszulassen, klicken Sie auf das Papierkorb-Symbol, um sie aus der Liste zu entfernen, oder verwenden Sie **Auswahl entfernen**.
- Wenn Sie den Dialog von der Bucket-Liste aus geöffnet haben, wählen Sie zuerst den Ziel-Bucket.
- Klicken Sie auf **Hochladen**, um zu starten.

![Zum Hochladen bereite Dateien](images/14-upload-modal-files.png)

Damit eine Übertragung überschaubar bleibt, gelten die folgenden Grenzen:

| Grenze | Wert |
| --- | --- |
| Dateien aus einem Ordner pro Upload | 50 |
| Große Dateien (über 10 GiB) aus einem Ordner | 4 |
| Dateien pro Upload | 1000 |
| Gleichzeitige Uploads | 1 (warten Sie, bis der laufende Upload beendet ist) |

Überschreitet ein abgelegter Ordner eine Grenze, können Sie im Fenster **Dateien zum Hochladen auswählen** die hochzuladenden Dateien ankreuzen; Ordner innerhalb der Grenzen werden vollständig hochgeladen. Elemente, die nicht hochgeladen werden können (nicht lesbare Dateien, symbolische Links), werden übersprungen, und Sie erfahren, wie viele es waren.

Das Fenster **Upload läuft** erscheint unten rechts mit dem Fortschritt jeder Datei (Prozentring, **Hochgeladen** und **Verbleibend**). Klicken Sie bei einer Datei auf **Abbrechen** oder oben auf **Alle abbrechen**, um zu stoppen. Das Fenster kann geschlossen und über seine Schaltfläche wieder geöffnet werden.

![Upload-Fortschritt](images/15-upload-progress.png)

Wenn der Upload abgeschlossen ist, klicken Sie auf **Aktualisieren**, um die neuen Objekte zu sehen.

![Das neue Objekt in der Liste](images/16-object-uploaded.png)

### 9.2 Download

- Für ein einzelnes Objekt öffnen Sie das Menü **Weitere Aktionen** (drei Punkte) am Ende seiner Zeile und wählen **Herunterladen**. Ein Dialog fragt, wo die Datei gespeichert werden soll.
- Für mehrere Objekte kreuzen Sie diese an (bis zu 5) und klicken dann in der Symbolleiste auf **Auswahl herunterladen**. Ein Dialog fragt nach dem Zielordner.

Ordner können nicht heruntergeladen werden; sie werden aus der Auswahl ausgelassen.

Das Fenster **Download läuft** zeigt den Fortschritt jeder Datei (**Heruntergeladen** und **Verbleibend**) und hat die Schaltflächen **Abbrechen** und **Alle abbrechen**. Das Bild unten zeigt das Fenster.

![Download-Fortschritt](images/19-download-progress.png)

Klicken Sie oben rechts auf die Uhr-Schaltfläche, um den **Download-Verlauf** zu öffnen: jeder Download mit Größe, Zeit, Status und Zielpfad.

### 9.3 Mehrere Objekte auswählen

Aktivieren Sie die Kontrollkästchen am Zeilenanfang. Die Symbolleiste zeigt dann **Auswahl aufheben**, **Auswahl herunterladen** und **Auswahl löschen**. Zum Herunterladen oder Löschen können Sie höchstens 5 Objekte gleichzeitig auswählen.

![Ausgewählte Objekte](images/11-object-selection.png)

### 9.4 Löschen

Öffnen Sie das Menü **Weitere Aktionen** des Objekts und wählen Sie **Löschen**, oder wählen Sie Objekte aus und klicken Sie auf **Auswahl löschen**. Ein Bestätigungsfenster zeigt, was gelöscht wird; klicken Sie zur Bestätigung auf **Löschen (n)**, wobei n die Anzahl der ausgewählten Elemente ist.

![Löschbestätigung](images/17-delete-confirm.png)

Das Löschen eines **Ordners** entfernt den Ordner **und alles darin**. Die Bestätigung weist darauf hin, und die Aktion kann nicht rückgängig gemacht werden. Wenn einige Objekte nicht gelöscht werden können, nennt die Meldung, wie viele fehlgeschlagen sind und wie viele gelöscht wurden.

## 10. Einstellungen und Updates

### 10.1 Einstellungen

Klicken Sie oben rechts auf die Schaltfläche **Einstellungen** (Zahnrad-Symbol; im S3-Modus links von der Schaltfläche für den Download-Verlauf).

![Einstellungen](images/02-settings.png)

- **Design**: Hell, Dunkel oder Systemvorgabe.
- **Schriftart**: SF Pro (Inter), Nunito, System-UI, Segoe UI, Arial, Roboto, Be Vietnam Pro, Verdana, Meiryo UI, Monospace oder JetBrains Mono.
- **Oberflächengröße**: ein Schieberegler mit Klein, Mittel oder Groß (Standard: Mittel); er skaliert Text und Bedienelemente des gesamten Fensters.
- **Sprache**: English, Tiếng Việt, 日本語, 简体中文, 繁體中文, Русский oder Deutsch. Die gesamte Oberfläche ändert sich, einschließlich der Meldungen.
- **Beim Windows-Start starten**: startet S3Browser, wenn Sie sich bei Windows anmelden. Wird nur in der installierten Windows-Version angezeigt (nicht in der portablen).
- **Updates automatisch suchen und herunterladen** und **Beta-Versionen (Vorabversionen) erhalten**: siehe [Updates](#102-updates). Diese beiden Schalter wirken sofort beim Umschalten, ohne **Übernehmen** oder **Speichern**; nur mit **Speichern** bleiben sie nach einem Neustart der App erhalten.

Jede Änderung wird sofort als Vorschau angezeigt. Wählen Sie dann:

- **Speichern**: behält die Einstellungen, auch nach einem Neustart der App.
- **Übernehmen**: behält die Einstellungen, bis Sie die App schließen, einschließlich der beiden Update-Schalter; der Dialog bleibt geöffnet. „Beim Windows-Start starten“ wird durch Übernehmen sofort in Windows geschrieben; Abbrechen macht das nicht rückgängig.
- **Abbrechen**: macht die Änderungen seit dem letzten Übernehmen oder Speichern rückgängig, einschließlich der beiden Update-Schalter. Der Dialog wird geschlossen.
- **Zurücksetzen**: setzt das Formular auf die Standardwerte zurück (Hell, SF Pro (Inter), Mittel, English, **Beim Windows-Start starten** aus). Die beiden Update-Schalter werden ebenfalls sofort zurückgesetzt, wie bei manuellem Umschalten: **Updates automatisch suchen und herunterladen** an und **Beta-Versionen (Vorabversionen) erhalten** aus. Klicken Sie auf **Speichern**, um die Standardwerte zu behalten; **Abbrechen** macht das Zurücksetzen rückgängig.

Wenn Sie das Fenster mit **X**, der Esc-Taste oder einem Klick außerhalb schließen, während es Änderungen gibt, die weder gespeichert noch übernommen wurden, erscheint die Warnung **Nicht gespeicherte Einstellungen** („Es gibt Einstellungen, die weder gespeichert noch angewendet wurden. Was möchten Sie tun?“): **Zurück** lässt das Fenster mit Ihren Änderungen geöffnet, **Änderungen verwerfen** macht sie rückgängig und schließt das Fenster, **Speichern** speichert sie (schlägt das Speichern fehl, bleibt das Fenster geöffnet). Ohne Änderungen wird das Fenster einfach geschlossen.

Die Einstellungen werden beim Start der App geladen, bevor der Fensterinhalt erscheint.

### 10.2 Updates

Die installierte Version kann sich über GitHub Releases selbst aktualisieren. Dort wird der Abschnitt **Update** des Einstellungsfensters angezeigt; die portable Version aktualisiert sich nicht selbst.

![Abschnitt Update im Einstellungsfenster](images/34-settings-update.png)

- **Updates automatisch suchen und herunterladen**: Wenn aktiviert, sucht die Anwendung nach einer neuen Version und lädt sie im Hintergrund herunter.
- **Beta-Versionen (Vorabversionen) erhalten**: bietet zusätzlich die als Pre-release gekennzeichneten Versionen an.
- **Nach Updates suchen** sucht sofort. Die Zeile unter **Aktuelle Version** nennt das Ergebnis (zum Beispiel **Version ... ist verfügbar.** oder **Sie verwenden die neueste Version.**).
- **Herunterladen** lädt die neue Version herunter, **Jetzt aktualisieren** installiert sie nach dem Download, und **Auf GitHub ansehen** öffnet die Release-Seite.

Wenn eine neue Version verfügbar ist, bietet ein Hinweis oben im Fenster **Herunterladen** an; während des Downloads zeigt er den Fortschritt, und nach Abschluss des Downloads bietet er **Aktualisieren** an. Die heruntergeladene Datei wird vor der Installation geprüft.

![Ein Update wird heruntergeladen](images/35-update-downloading.png)

![Update bereit zur Installation](images/36-update-ready.png)

Ein echtes Update kann nicht in einem Screenshot gezeigt werden: Die Bilder oben zeigen den Hinweis mit Beispielwerten.

## 11. SQL-Modus

Der SQL-Modus verbindet sich mit Datenbanken und lässt Sie diese durchsuchen, Abfragen ausführen, Tabellendaten bearbeiten und Diagramme ansehen. Unterstützt werden **PostgreSQL**, **MySQL**, **MariaDB**, **SQL Server**, **SQLite**, **MongoDB** und **Redis**. Der S3-Modus bleibt unverändert.

![SQL-Modus](images/sql-workspace.png)

Das Fenster zeigt links die **Profilliste** mit dem Objektbaum und rechts die **Tabs**: Jeder SQL-Tab hat eine Symbolleiste, einen Editor und darunter das Ergebnis.

### 11.1 Zwischen S3 und SQL wechseln

Verwenden Sie den Schalter **Modus** in der Kopfzeile neben dem Namen der Anwendung: **S3** oder **SQL**. Die Anwendung startet immer im S3-Modus. Wenn Sie wechseln, behält der andere Modus seine Tabs, Verbindungen und nicht gespeicherten Texte, sodass Sie jederzeit zurückkehren können.

### 11.2 Datenbankprofil erstellen

Klicken Sie auf die Schaltfläche **Datenbankprofil erstellen** (die zweite Schaltfläche über der Profilliste). Das Fenster **Datenbankprofil erstellen** öffnet sich.

![Datenbankprofil erstellen](images/sql-profile-modal.png)

Beginnen Sie mit **Datenbanktyp**; die übrigen Felder richten sich danach. Bei jedem Typ funktionieren **Profilname** und **Profilfarbe** wie im S3-Modus.

| Datenbanktyp | Felder | Standardport | Wenn **Datenbank** leer ist | Benutzername |
| --- | --- | --- | --- | --- |
| PostgreSQL | **Host**, **Port**, **Datenbank**, **Benutzername**, **Passwort (optional)**, **SSL-Modus** | 5432 | `postgres` | erforderlich |
| MySQL | wie PostgreSQL | 3306 | `information_schema` | erforderlich |
| MariaDB | wie PostgreSQL | 3306 | `information_schema` | erforderlich |
| SQL Server | wie PostgreSQL | 1433 | `master` | erforderlich |
| MongoDB | wie PostgreSQL | 27017 | `admin` | **Benutzername (optional)** |
| Redis | wie PostgreSQL | 6379 | `0` | **Benutzername (optional)** |
| SQLite | **Pfad der Datenbankdatei** und **Schreibgeschützt öffnen** | keiner | keine | keiner |

- **Datenbank** ist die Datenbank, bei der sich die Anwendung anmeldet und die sie beim Verbinden öffnet. Bei MongoDB erfolgt die Anmeldung immer über die Datenbank `admin`; **Datenbank** ist die Datenbank, die beim Verbinden geöffnet wird. Bei Redis ist es die Datenbanknummer von 0 bis 65535.
- Wenn Sie den Typ ändern, wechselt der Port auf den Standardport des neuen Typs, es sei denn, Sie haben einen anderen Port eingegeben.
- **Passwort (optional)**: Ein eingegebenes Passwort wird verschlüsselt mit dem Profil gespeichert. Lassen Sie das Feld leer, öffnet sich beim Verbinden das Fenster **Mit Datenbank verbinden**. Braucht der Server kein Passwort, lassen Sie auch das Feld in diesem Fenster leer: Nach einer erfolgreichen Verbindung merkt sich die Anwendung das und verbindet beim nächsten Mal direkt. Wenn Sie ein Profil mit gespeichertem Passwort bearbeiten, lassen Sie das Feld leer, um es beizubehalten.
- **SSL-Modus** (nicht bei SQLite) ist standardmäßig **Bevorzugen**:

| SSL-Modus | Bedeutung |
| --- | --- |
| Deaktivieren | Keine Verschlüsselung. |
| Erlauben | Versucht zuerst ohne Verschlüsselung, dann mit Verschlüsselung. |
| Bevorzugen | Versucht zuerst mit Verschlüsselung, dann ohne. |
| Erforderlich | Nur verschlüsselt; das Zertifikat des Servers wird nicht geprüft. |
| CA prüfen | Verschlüsselt, und das Zertifikat muss von einer vertrauenswürdigen Zertifizierungsstelle (CA) stammen. |
| Vollständig prüfen | Wie **CA prüfen**, und das Zertifikat muss zusätzlich zum Hostnamen passen. |

- Bei **CA prüfen** oder **Vollständig prüfen** erscheint das Feld **CA-Zertifikatsdatei**. Klicken Sie auf das Ordnersymbol (**Datei auswählen**) und wählen Sie Ihr CA-Zertifikat. Lassen Sie es leer, um den Windows-Zertifikatspeicher zu verwenden. MySQL, MariaDB, SQL Server und MongoDB prüfen bei **CA prüfen** auch den Hostnamen.
- **SQLite**: Klicken Sie auf das Ordnersymbol, um die Datenbankdatei auszuwählen, oder geben Sie ihren Pfad ein (zum Beispiel `C:\data\shop.db`). Aktivieren Sie **Schreibgeschützt öffnen**, um jede Änderung abzulehnen, sodass die Datei unberührt bleibt. Solange das Profil verbunden ist, können Sie Dateipfad, Schreibschutz und Datenbanktyp nicht ändern.

Klicken Sie auf **Profil erstellen**. Um ein Profil später zu ändern, trennen Sie die Verbindung, klicken mit der rechten Maustaste darauf und wählen **Bearbeiten** (die Schaltfläche heißt dann **Profil aktualisieren**; Sie müssen bestätigen).

**Verbinden, ohne zuerst ein Profil zu erstellen.** Die erste Schaltfläche über der Liste (**Verbinden**) öffnet das Fenster **Mit Datenbank verbinden**. Es hat dieselben Felder sowie **Passwort speichern** und **Verbindung testen**. **Verbindung testen** prüft die Verbindung, ohne etwas zu speichern. **Verbinden** verbindet und fügt das Profil außerdem der Liste hinzu; das Passwort wird nur gespeichert, wenn **Passwort speichern** angehakt ist.

### 11.3 Verbinden und durchsuchen

- Doppelklicken Sie auf ein Profil oder klicken Sie mit der rechten Maustaste darauf und wählen Sie **Verbinden**. Ein Netzwerkprofil, das ohne Passwort gespeichert wurde, öffnet das Fenster **Mit Datenbank verbinden**, damit Sie das Passwort eingeben können (lassen Sie es leer, wenn der Server keines braucht; nach einer erfolgreichen Verbindung werden Sie nicht erneut gefragt); SQLite-Profile fragen nie danach. Ein verbundenes Profil zeigt ein grünes Steckersymbol, ein getrenntes ein rotes.
- Kontextmenü eines Profils: **Verbinden** oder **Trennen**, **Neu laden** (lädt den Objektbaum und die Vorschläge neu, nur bei verbundenen Profilen), **Bearbeiten** (nur bei getrennten Profilen), **Exportieren** und **Löschen**. Wenn manche Tabellen nicht übernommene Änderungen haben, werden Sie gefragt, bevor das Profil getrennt oder gelöscht wird.
- Der Pfeil auf der Karte eines verbundenen Profils blendet seinen Objektbaum ein oder aus.
- Die vier Schaltflächen über der Liste sind **Verbinden**, **Datenbankprofil erstellen**, **Datenbankprofil importieren** und **Liste der Datenbankprofile neu laden**.

Der Objektbaum hängt von der Datenbank ab:

| Datenbank | Baum |
| --- | --- |
| PostgreSQL, SQL Server | Datenbanken, dann Schemas, jeweils mit **Tabellen**, **Ansichten**, **Indizes** und **Trigger** |
| MySQL, MariaDB | Datenbanken, jeweils mit **Tabellen**, **Ansichten**, **Indizes** und **Trigger** |
| SQLite | das Schema `main` mit **Tabellen**, **Ansichten**, **Indizes** und **Trigger** |
| MongoDB | Datenbanken, jeweils mit **Sammlungen** und **Ansichten** |
| Redis | die nummerierten Datenbanken `db0`, `db1`... (so viele, wie der Server meldet) |

Bei Servern mit mehreren Datenbanken listet der Baum jede Datenbank des Servers auf. Die Datenbank der Anmeldung öffnet sich von selbst; die anderen sind grau. Doppelklicken Sie auf eine graue Datenbank oder klicken Sie mit der rechten Maustaste darauf und wählen Sie **Datenbank öffnen**, um ihre Objekte zu laden. Klicken Sie mit der rechten Maustaste auf eine geöffnete Datenbank und wählen Sie **Datenbank schließen**, um sie zu schließen (Sie werden vorher gefragt, wenn ihre Tabellen nicht übernommene Änderungen haben). Doppelklicken Sie auf eine Tabelle oder Sammlung, um ihre Daten zu öffnen (siehe [Tabellendaten](#118-tabellendaten)). Redis-Schlüssel lassen sich nicht durchsuchen.

#### Datenbankprofile exportieren und importieren

**Exportieren** kopiert ein Datenbankprofil in eine Datei, zum Beispiel um es auf einem anderen Computer zu verwenden. Klicken Sie mit der rechten Maustaste auf das Profil und wählen Sie **Exportieren**.

![Fenster „Profil exportieren“](images/sql-export-profile.png)

- Lassen Sie **Geheimnisse einschließen** aus, um das Profil ohne gespeichertes Passwort zu exportieren. Hat das Profil ein gespeichertes Passwort, bittet die Anwendung zuerst um Bestätigung.
- Aktivieren Sie **Geheimnisse einschließen**, um auch das Passwort zu exportieren. Geben Sie ein **Passwort** mit mindestens 8 Zeichen ein und wiederholen Sie es unter **Passwort bestätigen**; damit wird das gespeicherte Passwort verschlüsselt. Die Option ist deaktiviert („Dieses Profil hat keine gespeicherten Geheimnisse.“), wenn es nichts einzuschließen gibt.

Klicken Sie auf **Exportieren** und wählen Sie den Speicherort der `.json`-Datei. Bewahren Sie Datei und Passwort sicher auf: Ohne das Passwort kann die Datei nicht importiert werden.

Zum Importieren klicken Sie über der Liste auf **Datenbankprofil importieren** und wählen die Datei (höchstens 1 MiB). Eine Datei mit Geheimnissen öffnet das Fenster **Profil importieren**: Geben Sie das beim Export verwendete Passwort ein und klicken Sie auf **Importieren**. Das Profil wird als neues, nicht verbundenes Profil hinzugefügt; ist der Name schon vergeben, wird eine Nummer angehängt, wie in **Name (2)**.

- Eine Datei mit einem S3-Profil wird abgelehnt: „Diese Datei enthält ein S3-Profil. Importieren Sie sie im S3-Modus.“
- Eine andere Art von Datei wird abgelehnt: „Die Datei ist keine gültige S3Browser-Datenbankprofildatei.“
- Ein falsches Passwort ergibt „Falsches Passwort oder die Datei ist beschädigt.“
- Existiert die in der Datei genannte SQLite-Datei oder das CA-Zertifikat auf diesem Computer nicht, wird das Profil trotzdem importiert, und eine Warnung nennt den Eintrag. Bearbeiten Sie das Profil und wählen Sie die Datei erneut.

### 11.4 Abfragen schreiben und ausführen

Klicken Sie auf **+** (**Tab hinzufügen**), um einen SQL-Tab zu öffnen; es können höchstens 100 SQL-Tabs geöffnet sein. Ziehen Sie einen Tab, um die Reihenfolge zu ändern. Die Tabs und ihr Text werden beim nächsten Start der Anwendung wiederhergestellt.

![SQL-Editor](images/sql-editor.png)

Die Symbolleiste eines Tabs enthält von links: **SQL-Datei öffnen (Ctrl+O)**, **Speichern (Ctrl+S)** und **Weitere Speicheroptionen**; die Profilauswahl; bei Netzwerkdatenbanken die Datenbankauswahl (die Datenbank, mit der der Tab arbeitet; Redis zeigt `db0`, `db1`...); **Verbinden**; **SQL ausführen** (und **Ausführung abbrechen**, während eine Abfrage läuft); die Kodierung der Datei (siehe [Abfragedateien](#117-abfragedateien)); und das Feld **Schriftgröße im Editor**.

1. Wählen Sie in der ersten Auswahl ein Profil. Wenn Sie vorher auf einen Knoten des Baums klicken, übernimmt der Tab die Datenbank dieses Knotens. Wählen Sie in der zweiten Auswahl die Datenbank, wenn sie nicht stimmt; sie wird auch im Baum geöffnet.
2. Geben Sie die Abfrage im Editor ein.
3. Klicken Sie auf **Verbinden**, wenn das Profil noch nicht verbunden ist (bei einem ohne Passwort gespeicherten Netzwerkprofil öffnet sich das Fenster **Mit Datenbank verbinden**). Drücken Sie dann **Ctrl+E** oder klicken Sie auf **SQL ausführen**, um den markierten Text auszuführen; ohne Markierung wird der gesamte Text ausgeführt. Solange das Profil nicht verbunden ist, ist **SQL ausführen** deaktiviert, und **Ctrl+E** weist nur darauf hin, zuerst zu verbinden. **Ausführung abbrechen** (die quadratische Schaltfläche) stoppt eine laufende Abfrage; eine Ausführung, die länger als 5 Minuten dauert, wird mit einer Zeitüberschreitungsmeldung beendet.

| Tastenkürzel | Aktion |
| --- | --- |
| Ctrl+E | Die Markierung oder den gesamten Text ausführen |
| Ctrl+Q | Die Markierung oder den gesamten Text formatieren (nur SQL-Datenbanken) |
| Ctrl+F | Suchen und Ersetzen |
| Ctrl+O, Ctrl+S, Ctrl+Shift+S | Öffnen, Speichern, Speichern unter |
| Tab oder Enter | Den markierten Vorschlag übernehmen |
| Esc | Die Vorschlagsliste schließen |
| Ctrl++ (oder Ctrl+=) | Editortext vergrößern |
| Ctrl+- | Editortext verkleinern |
| Ctrl+0 | Editortext auf die Standardgröße zurücksetzen |
| Ctrl+Mausrad | Schriftgröße im Editor ändern |
| Ctrl+Space | Die Vorschlagsliste anzeigen |

**Schriftgröße im Editor.** Wählen Sie im Feld am rechten Ende der Symbolleiste eine Größe oder geben Sie eine Zahl (8–32 px) ein und drücken Sie **Enter**. Die Größe gilt für alle SQL-Tabs und wird gespeichert. Solange Sie sie nicht ändern, folgt sie der Einstellung **Oberflächengröße**: 12, 14 oder 17 px bei Klein, Mittel und Groß.

- **Mehrere Anweisungen.** Die Anweisungen werden nacheinander ausgeführt und stoppen beim ersten Fehler. Anweisungen bei PostgreSQL, MySQL, MariaDB und SQLite enden mit `;` (MySQL und MariaDB verstehen `DELIMITER`). SQL-Server-Batches werden durch eine Zeile getrennt, die nur `GO` enthält. Eine Anweisung, die Daten ändert, wirkt sofort: Der Abfrage-Tab hat keine Schaltfläche Commit.
- **Ergebnis.** Jede Anweisung, die Zeilen zurückgibt, hat einen eigenen Tab **Ergebnis 1**, **Ergebnis 2**..., und der Tab **Meldungen** listet jede Anweisung mit den zurückgegebenen oder betroffenen Zeilen, der Zeit oder dem Fehler auf. Die ersten 10.000 Zeilen werden geladen; weitere Zeilen laden beim Scrollen nach, und **Alle Daten abrufen** lädt alle. **Spalten an Daten anpassen** passt die Spaltenbreiten an. Klicken Sie mit der rechten Maustaste auf eine Markierung, um sie mit **Kopieren** oder **Mit Spaltennamen kopieren** zu kopieren.
- **Vorschläge.** Während Sie tippen, schlägt eine Liste Namen aus der Datenbank des Tabs vor: Schemas und Tabellen und nach `o.` in `from orders o` die Spalten von `orders` mit ihren Typen. Für MongoDB werden Sammlungen, Methoden und Wert-Hilfsfunktionen vorgeschlagen; für Redis die Befehle mit ihrer Syntax. Die Vorschläge werden nach einer Anweisung, die die Struktur der Datenbank ändert, neu geladen.
- **Formatieren** (**Ctrl+Q**) verwendet den Dialekt der Datenbank; bei MongoDB und Redis bewirkt es nichts. Lässt sich der Text nicht formatieren, nennt eine Meldung den Grund.
- **Suchen und Ersetzen.** **Ctrl+F** öffnet das Feld oben rechts im Editor; eine markierte einzelne Zeile wird zum Suchtext. Drücken Sie **Enter** in **Suchen**, um zum nächsten Treffer zu springen; der Zähler zeigt die Nummer des Treffers und die Gesamtzahl. Optionen: **Groß-/Kleinschreibung beachten**, **Nur ganze Wörter**, **Regulären Ausdruck verwenden**. Schaltflächen: **Suchen**, **Ersetzen**, **Alle ersetzen**. Drücken Sie **Esc**, um das Feld zu schließen.

### 11.5 MongoDB-Befehle

In einem Tab eines MongoDB-Profils schreiben Sie Befehle, kein SQL. Ein Befehl ist ein JSON-Dokument oder ein Aufruf im Stil der MongoDB-Shell (mongosh); beides funktioniert im selben Tab. Mehrere Befehle können aufeinander folgen, getrennt durch Leerzeichen, Zeilenumbrüche oder `;`; sie werden der Reihe nach ausgeführt. Ein Syntaxfehler meldet Zeile und Spalte; die Befehle davor werden trotzdem ausgeführt. Alles andere als ein JSON-Dokument oder ein Aufruf, der mit `db.` beginnt (zum Beispiel `use` oder `show dbs`), wird abgelehnt.

```
db.orders.find({ status: "paid" }).sort({ total: -1 }).limit(10)
{"find": "orders", "filter": {"status": "paid"}, "limit": 10}
```

Aufrufe dürfen Schlüssel ohne Anführungszeichen, einfache oder doppelte Anführungszeichen, abschließende Kommas, Kommentare mit `//` und `/* */`, reguläre Ausdrücke wie `/^a/i` und `new` vor einer Hilfsfunktion enthalten. Diese Aufrufe werden unterstützt:

| Aufruf | Argumente |
| --- | --- |
| `db.<collection>.find(filter?, projection?)` | gefolgt von `.sort(doc)`, `.limit(n)`, `.skip(n)`, `.batchSize(n)` und `.projection(doc)`, jeweils höchstens einmal |
| `findOne` | `filter?`, `projection?` |
| `aggregate` | `pipeline`, `options?` |
| `countDocuments` | `filter?` |
| `estimatedDocumentCount` | keine |
| `distinct` | `field`, `filter?` |
| `insertOne` | `document` |
| `insertMany` | `documents` (ein Array) |
| `updateOne`, `updateMany` | `filter`, `update`, `options?` (`upsert`, `arrayFilters`, `collation`, `hint`); `update` muss Operatoren wie `$set` verwenden (oder eine Pipeline sein) |
| `replaceOne` | `filter`, `replacement` (ohne Operatoren), `options?` |
| `deleteOne`, `deleteMany` | `filter` |
| `drop` | keine |
| `db.getCollection("name")` | ersetzt `db.name`; nützlich für ungewöhnliche Namen |
| `db.runCommand(command)` | ein Befehlsdokument |
| `db.getCollectionNames()` | keine |
| `db.createCollection(name, options?)` | |
| `db.dropDatabase()` | keine |

Wert-Hilfsfunktionen: `ObjectId(hex?)`, `ISODate(text?)` oder `Date(text?)` (Text nach RFC 3339 oder `YYYY-MM-DD`), `NumberLong(n)`, `NumberInt(n)`, `NumberDecimal("n")`, `Double(n)` und `UUID("...")`. Andere Methoden werden mit einer Meldung abgelehnt, die die unterstützten auflistet.

- **Zahlen.** In einem Aufruf wird eine ganze Zahl, die in 32 Bit passt, wie in mongosh als Int32 gespeichert; jede andere Zahl ist ein Double. Schreiben Sie `NumberLong(...)` für eine 64-Bit-Ganzzahl (in Anführungszeichen jenseits von 9007199254740991). In einem JSON-Befehl ist eine einfache ganze Zahl Int32, wenn sie in 32 Bit passt, sonst Int64, und eine Zahl mit Dezimalpunkt ist ein Double.
- **JSON-Befehle** verwenden Extended JSON für besondere Werte, zum Beispiel `{"$oid": "..."}`, `{"$date": "..."}` oder `{"$numberLong": "5"}`. Fügen Sie einem Befehl `"$db": "name"` hinzu, um ihn in einer anderen Datenbank als der des Tabs auszuführen.
- **Ergebnis.** Dokumente werden als **Raster**, **Baum** oder **JSON** angezeigt (der Schalter **Ansicht** unten rechts); in den Ergebnissen einer Abfrage sind sie schreibgeschützt. Ein Schreibbefehl zeigt die Anzahl der betroffenen Dokumente. In **Raster** und **Baum** öffnen oder schließen die Schaltflächen **Alle erweitern** und **Alle reduzieren** neben dem Schalter alle Dokumente auf einmal.

### 11.6 Redis-Befehle

In einem Tab eines Redis-Profils schreiben Sie einen Befehl pro Zeile, wie in `redis-cli`: `GET key`, `HGETALL user:1`, `SET greeting "hello world"`. Wörter werden durch Leerzeichen getrennt; setzen Sie Werte mit Leerzeichen in `"..."` oder `'...'`. In doppelten Anführungszeichen werden `\n`, `\t`, `\"`, `\\` und `\xHH` verstanden.

- Der Tab läuft auf der Datenbank, die in der Datenbankauswahl gewählt ist (`db0`, `db1`...). `SELECT n` im Editor ändert sie für die folgenden Befehle.
- Eine Antwort wird als Tabelle angezeigt, ein Ergebnis pro Befehl; der Tab **Meldungen** zeigt die Fehler. Die Befehle werden der Reihe nach ausgeführt und stoppen beim ersten Fehler.
- Befehle, die nie enden, werden abgelehnt: `SUBSCRIBE`, `PSUBSCRIBE`, `SSUBSCRIBE`, `MONITOR`, `SYNC`, `PSYNC` und `CLIENT REPLY OFF` oder `SKIP`.
- Die Vorschläge listen die Befehle des Servers (Redis 7 oder neuer; sonst eine eingebaute Liste) mit ihrer Syntax auf.
- Redis hat keinen Tab für Tabellendaten und kein **Commit**: Schlüssel lassen sich nicht in einer Tabelle durchsuchen oder bearbeiten.

### 11.7 Abfragedateien

Ein Tab kann mit einer Datei verknüpft werden, sodass Sie Ihre Abfragen auf der Festplatte aufbewahren können.

- **Öffnen**: **Ctrl+O** oder die Ordnerschaltfläche öffnet einen Windows-Dialog, in dem Sie mehrere Dateien auswählen können; jede öffnet sich in einem eigenen Tab, und eine bereits geöffnete Datei wird nur ausgewählt. Die Filter sind **Alle Abfragedateien**, **SQL-Dateien**, **MongoDB-Dateien** und **Redis-Dateien**. Eine Datei darf höchstens 10 MB groß sein.
- **Drag-and-drop**: Ziehen Sie Dateien aus Ihrem Dateimanager auf das SQL-Fenster. Andere Dateien als Abfragedateien werden mit einer Meldung übersprungen.
- **Speichern**: **Ctrl+S** oder die Diskettenschaltfläche speichert die Datei des Tabs. Bei einem neuen Text wird zuerst nach einem Namen gefragt. **Speichern unter** (**Ctrl+Shift+S**) befindet sich im Menü neben der Diskettenschaltfläche (**Weitere Speicheroptionen**).
- **Erweiterungen**: SQL-Profile verwenden `.sql`; MongoDB verwendet `.js` und `.mongodb`; Redis verwendet `.redis` und `.txt`. Drag-and-drop und der Öffnen-Dialog akzeptieren alle fünf. **Speichern unter** schlägt je nach Typ des Profils des Tabs `query.sql`, `query.js` oder `query.redis` vor und fügt diese Erweiterung an, wenn Sie einen Namen ohne Erweiterung eingeben.
- Ein mit einer Datei verknüpfter Tab zeigt den Dateinamen (zeigen Sie darauf für den vollständigen Pfad), und ein Punkt nach dem Namen bedeutet nicht gespeicherte Änderungen. Beim Schließen eines solchen Tabs fragt ein Fenster, ob Sie **Speichern** oder **Nicht speichern** möchten.
- Wenn ein anderes Programm die Datei nach dem Öffnen geändert hat, bietet **Speichern** an, sie zu **Überschreiben** oder **Speichern unter**. Wurde die Datei gelöscht oder verschoben, können Sie **Am selben Pfad speichern** oder **Speichern unter** wählen. Beim nächsten Start der Anwendung listet eine Meldung die Dateien auf, die nicht mehr existieren; ihre Tabs behalten den letzten Text.

**Kodierung.** Die Anwendung erkennt die Kodierung einer Datei beim Öffnen; die Schaltfläche neben **SQL ausführen** in der Symbolleiste zeigt sie an (zum Beispiel `UTF-8` oder `UTF-8 with BOM`). Sieht der Text falsch aus, klicken Sie auf die Schaltfläche und wählen **Mit Kodierung erneut öffnen** (UTF-8, UTF-16LE, UTF-16BE, Shift_JIS, EUC-JP, GBK, Big5, windows-1252 oder windows-1258); Sie werden gefragt, bevor nicht gespeicherte Änderungen verworfen werden. **Mit Kodierung speichern** speichert den Text in der gewählten Kodierung. Lässt sich ein Zeichen in dieser Kodierung nicht speichern, bietet eine Meldung an, eine neue Datei in UTF-8 zu speichern. Zeilenenden und BOM einer vorhandenen Datei bleiben erhalten; eine neue Datei verwendet Windows-Zeilenenden.

### 11.8 Tabellendaten

Doppelklicken Sie im Objektbaum auf eine Tabelle oder Sammlung. Ein Tab öffnet sich mit diesen Unter-Tabs: **Daten**, **Spalten**, **Indizes**, **Constraints**, **Fremdschlüssel** und **Quelltext** (eine MongoDB-Sammlung hat nur **Daten**). Nur der Tab **Daten** lässt sich bearbeiten.

![Tabellendaten](images/sql-table-data.png)

Die Symbolleiste des Tabs **Daten** enthält Symbolschaltflächen (zeigen Sie darauf, um den Namen zu sehen): **Neu laden**, **Zeile hinzufügen**, **Zeile löschen**, **Commit**, **Rollback** und **Spalten an Daten anpassen** (nicht bei MongoDB), dann die Zähler **Geänderte Zeilen** und **Geladene Zeilen** sowie **Alle Daten abrufen**. Die ersten 10.000 Zeilen werden auf einmal geladen; weitere laden beim Scrollen nach.

1. **Zelle bearbeiten**: Doppelklicken Sie darauf, drücken Sie **F2** oder beginnen Sie einfach zu tippen. **Enter** übernimmt den Wert, **Esc** bricht ab, **Tab** übernimmt ihn und springt zur nächsten Zelle. **Delete** leert die markierten Zellen; **Ctrl+0** (oder **Auf NULL setzen** im Kontextmenü) setzt sie auf NULL. Bei Spalten mit Datum und Uhrzeit erscheint, solange Sie die Zelle bearbeiten, eine Schaltfläche (**Datum oder Uhrzeit wählen**), die einen Kalender und eine Uhr öffnet.
2. **Zeile hinzufügen**: Klicken Sie auf **Zeile hinzufügen**; eine neue Zeile erscheint oben. Füllen Sie sie auf dieselbe Weise aus.
3. **Zeilen löschen**: Klicken Sie auf die Nummern am Zeilenanfang, um die Zeilen auszuwählen, und klicken Sie dann auf **Zeile löschen** (oder wählen Sie es im Kontextmenü). Die Zeilen werden markiert, noch nicht entfernt; bei markierten Zeilen wird die Schaltfläche zu **Löschen aufheben**. Eine neue Zeile, die nicht übernommen wurde, wird einfach entfernt.
4. Bearbeitete Zellen, neue Zeilen und zu löschende Zeilen sind hervorgehoben, und **Geänderte Zeilen** zählt sie. Noch wird nichts geschrieben.
5. Klicken Sie auf **Commit**, um die Änderungen zu schreiben, oder auf **Rollback**, um alle zu verwerfen. Nach einem **Commit** meldet eine Meldung **N Änderung(en) übernommen.**, und das Raster wird neu geladen. Sollen Zeilen gelöscht werden, werden Sie zuerst um Bestätigung gebeten.

So funktioniert **Commit**:

| Datenbank | Verhalten |
| --- | --- |
| SQLite, PostgreSQL, MySQL, MariaDB, SQL Server | Eine Transaktion pro Tabelle: zuerst Löschungen, dann Aktualisierungen, dann Einfügungen. Schlägt eine Änderung fehl, wird nichts geschrieben, Ihre Änderungen bleiben im Raster, und die Meldung nennt die Zeile. |
| MongoDB Replica Set oder Sharded Cluster | Wie oben, in einer Transaktion. |
| Eigenständiger MongoDB-Server | Ein eigenständiger Server kann nicht zurückrollen: Die Änderungen werden einzeln ausgeführt und stoppen beim ersten Fehler. Die früheren Änderungen sind bereits gespeichert; eine Warnung nennt ihre Anzahl, und die Daten werden neu geladen. Die fehlgeschlagene Änderung und alle danach werden verworfen, Sie müssen sie erneut eingeben. |
| Redis | Nicht verfügbar: Es gibt keine Tabellendaten. |

- Eine Zeile wird über ihren Primärschlüssel gefunden; bei einer Tabelle ohne Primärschlüssel wird die Zeile über alle ihre Werte gesucht, und die Änderung schlägt fehl, wenn nicht genau eine Zeile passt. Ein MongoDB-Dokument wird über `_id` gefunden.
- **Commit** ist deaktiviert, solange noch Zeilen geladen werden, und bei einem schreibgeschützt geöffneten SQLite-Profil (zeigen Sie darauf: „Das Profil ist schreibgeschützt.“).
- **Neu laden** lädt die ersten Zeilen neu; bei nicht übernommenen Änderungen werden Sie gefragt, ob sie verworfen werden sollen. Dasselbe wird beim Schließen des Tabs, beim Trennen eines Profils oder beim Schließen seiner Datenbank gefragt.
- In MongoDB werden die Dokumente als **Raster**, **Baum** oder **JSON** angezeigt (der Schalter **Ansicht**); in **Baum** können Sie außerdem **Feld hinzufügen** und **Feld löschen**. Die Schaltflächen **Alle erweitern** und **Alle reduzieren** neben dem Schalter öffnen oder schließen alle Dokumente in **Raster** und **Baum**.

![MongoDB-Dokumente nach „Alle erweitern“](images/sql-mongo-expanded.png)

### 11.9 ERD

Ein Entity-Relationship-Diagramm (ERD) zeigt die Tabellen eines Schemas und ihre Fremdschlüssel. Es ist für PostgreSQL, MySQL, MariaDB, SQL Server und SQLite verfügbar, nicht für MongoDB oder Redis.

Klicken Sie im Objektbaum mit der rechten Maustaste auf ein Schema (bei SQLite `main`) und wählen Sie **ERD anzeigen**. Klicken Sie bei MySQL und MariaDB mit der rechten Maustaste auf eine geöffnete Datenbank. Das Diagramm öffnet sich in einem eigenen Fenster, sodass Sie es neben dem Hauptfenster behalten können.

![ERD-Fenster](images/sql-erd.png)

- **Tabs.** Jedes Diagramm ist ein Tab mit dem Namen **ERD** und dem Schema; zeigen Sie darauf, um das Profil und die Datenbank zu sehen. Klicken Sie auf **+** (**Tab hinzufügen**) für einen leeren Tab (**Neues Diagramm**) und wählen Sie dann ein Profil, eine Datenbank und bei PostgreSQL und SQL Server ein Schema. Die Auswahlen der Symbolleiste schalten den geöffneten Tab auf ein anderes Diagramm um. Es werden nur Profile aufgeführt, die im Hauptfenster verbunden sind (MongoDB und Redis nicht). Eine noch nicht geöffnete Datenbank wird für Sie geöffnet.
- **Diagramm.** Ziehen Sie den Hintergrund, um zu verschieben, scrollen Sie zum Zoomen, ziehen Sie eine Tabelle, um sie zu platzieren. Die Schaltflächen unten links sind **Verkleinern**, **Vergrößern** und **Ansicht anpassen**. Eine kleine Übersichtskarte unten rechts zeigt das ganze Diagramm. Unter 30 % Zoom zeigt eine Tabelle nur ihren Rahmen und die Kopfzeile; zoomen Sie hinein, um die Spalten zu lesen.
- **Zwei Bereiche.** Der linke Bereich (**Objektliste**) hat das Suchfeld **Tabellen und Fremdschlüssel suchen** und listet die **Tabellen** und **Fremdschlüssel** auf; klicken Sie auf einen Eintrag, um ihn auszuwählen und das Diagramm dorthin zu bewegen. Der rechte Bereich (**Eigenschaften**) zeigt das Schema, die Spalten, die Typen und die Schlüssel der ausgewählten Tabelle oder die Spalten, die referenzierte Tabelle und Spalten, **ON DELETE** und **ON UPDATE** eines Fremdschlüssels. Mit den Schaltflächen der Symbolleiste **Objektliste** und **Eigenschaften** blenden Sie die Bereiche aus oder ein.
- **Aktualisieren** liest das Schema erneut und behält die Position der Tabellen bei.
- Doppelklicken Sie auf eine Tabelle, um ihre Daten im Hauptfenster zu öffnen.
- **Verbindung verloren.** Wird die Verbindung im Hauptfenster geschlossen, bleibt das Diagramm sichtbar mit der Meldung „Die Verbindung ist geschlossen. Öffnen Sie diese Datenbank im Hauptfenster erneut, um zu aktualisieren oder zu bearbeiten.“ **Aktualisieren**, **Neuer Fremdschlüssel** und der Doppelklick sind nicht verfügbar, bis Sie wieder verbunden sind.

**Einen Fremdschlüssel erstellen.**

1. Klicken Sie auf die Schaltfläche **Neuer Fremdschlüssel** (die letzte Schaltfläche der Symbolleiste). Sie ist bei SQLite nicht verfügbar, da SQLite einer bestehenden Tabelle keinen Fremdschlüssel hinzufügen kann.
2. Klicken Sie auf die Spalte, die den Fremdschlüssel enthalten soll, dann auf die Spalte, die er referenziert. Eine Linie folgt dem Zeiger. Spalten lassen sich nur ab 30 % Zoom auswählen; darunter bittet ein Hinweis, hineinzuzoomen. **Esc** bricht den ersten Klick ab, ein zweites **Esc** verlässt den Modus.
3. Prüfen Sie im Fenster **Neuer Fremdschlüssel** das Feld **Name der Einschränkung** (vorgeschlagen als `fk_<table>_<column>`), wählen Sie **ON DELETE** und **ON UPDATE** (standardmäßig **NO ACTION**) und lesen Sie die **SQL-Vorschau**.
4. Klicken Sie auf **Erstellen**. Das Diagramm wird neu geladen und zeigt den neuen Fremdschlüssel. Nimmt die Datenbank den Befehl an, erstellt den Schlüssel aber nicht (zum Beispiel bei einer Tabellen-Engine ohne Fremdschlüssel), weist eine Warnung darauf hin.

Es funktioniert bei PostgreSQL, MySQL, MariaDB und SQL Server, wobei eine Spalte auf eine Spalte zeigt. Die beiden Spalten müssen kompatible Typen haben; andernfalls lehnt die Datenbank ab, und die Meldung erscheint im Fenster.

## 12. Fehlerbehebung

Meldungen erscheinen oben im Fenster. Dies sind die, denen Sie am häufigsten begegnen können.

| Meldung | Ursache und was zu tun ist |
| --- | --- |
| Zugriffsschlüssel oder geheimer Schlüssel ist für diesen Endpunkt ungültig. | Die Schlüssel sind falsch oder gehören zu einem anderen Server. Prüfen Sie sie im Profil und verwenden Sie **Verbindung testen**. |
| Zeitüberschreitung beim Erreichen des Endpunkts. Prüfen Sie die Adresse und ob der Server läuft. | Der Endpunkt ist falsch, der Server ist gestoppt, oder eine Firewall oder das Netzwerk blockiert ihn. Prüfen Sie die Adresse (mit `http://` oder `https://`) und den Port. |
| Der Endpunkt hat die Anfrage abgelehnt. / Fehler beim Verbinden mit dem S3-Bucket. | Der Server hat geantwortet, aber die Verbindung abgelehnt. Prüfen Sie Endpunkt, Region und **Path style** (für MinIO erforderlich). |
| Profil {name} ist nicht verbunden. | Die Verbindung wurde geschlossen. Verbinden Sie das Profil erneut. |
| Fehler beim Abrufen der Bucket-Liste / Fehler beim Abrufen der Objektliste | Das Konto darf möglicherweise keine Buckets oder diesen Bucket auflisten, oder die Verbindung wurde unterbrochen. Prüfen Sie die Berechtigungen der Schlüssel und verbinden Sie sich erneut. |
| Der Zugriff auf den Bucket ist eingeschränkt. | Ihr Konto kann nicht alle Buckets auflisten. Fordern Sie die fehlende Berechtigung an oder öffnen Sie einen Bucket, den Sie verwenden dürfen. |
| Ein anderer Upload läuft, bitte warten Sie, bis er abgeschlossen ist. | Es läuft immer nur ein Upload. Warten Sie darauf oder brechen Sie ihn im Fenster **Upload läuft** ab. |
| Ordner ... enthält mehr als 50 hochzuladende Dateien. / Es können höchstens 1000 Dateien gleichzeitig hochgeladen werden. | Siehe die Grenzen in Abschnitt 9.1. Teilen Sie den Upload auf oder wählen Sie weniger Dateien. |
| Profil [{name}] hat laufende Uploads oder Downloads und kann nicht gelöscht werden. | Warten Sie, bis die Übertragungen beendet sind, oder brechen Sie sie ab, und löschen Sie dann das Profil. |
| Bitte trennen Sie zuerst die Verbindung! | Trennen Sie das Profil (Rechtsklick, **Trennen**), bevor Sie es bearbeiten oder löschen. |
| Es können höchstens 5 Elemente ausgewählt werden! | Wählen Sie höchstens 5 Objekte zum Herunterladen oder Löschen aus. |
| Ziel ... existiert nicht. | Der für einen Download gewählte Ordner ist nicht verfügbar. Wählen Sie einen anderen Speicherort. |

Wenn eine Meldung hier nicht aufgeführt ist, enthält sie den Namen des Vorgangs und den vom Server gemeldeten Grund. Dieser Grund (zum Beispiel `AccessDenied` oder `NoSuchBucket`) ist die Meldung von S3 selbst und sagt Ihnen, was auf der Serverseite zu beheben ist.

Die Screenshots der beiden Verbindungsfehler unten wurden mit **Verbindung testen** erstellt.

![Ungültige Anmeldedaten](images/21-error-invalid-credentials.png)

![Nicht erreichbarer Endpunkt](images/22-error-endpoint.png)
