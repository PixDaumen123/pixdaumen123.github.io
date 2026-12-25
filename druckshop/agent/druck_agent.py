#!/usr/bin/env python3
"""Druck-Programm für den Shop.

Läuft auf einem Computer oder Raspberry Pi im selben Netz wie der Drucker, holt
bezahlte Aufträge ab, startet den Druck und meldet Fortschritt und Ende zurück.
Braucht nur Python 3.8 oder neuer, keine weiteren Pakete.

    python druck_agent.py            normal starten
    python druck_agent.py --pruefen  nur Verbindung zu Shop und Drucker testen

Die Einstellungen stehen in config.json im selben Ordner (Werkstatt, Einrichtung,
"Drucker verbinden").
"""
import ftplib, json, os, random, re, socket, ssl, struct, sys, tempfile, threading, time, uuid, zipfile
import urllib.error, urllib.parse, urllib.request

ORDNER = os.path.dirname(os.path.abspath(__file__))
STAND = os.path.join(ORDNER, "stand.json")
FREI, DRUCKT, PAUSE, FERTIG, FEHLER = "frei", "druckt", "pause", "fertig", "fehler"


def sag(*t):
    print(time.strftime("%d.%m. %H:%M:%S"), *t, flush=True)


class DruckerFehler(Exception):
    """Verständliche Meldung für die Werkstatt."""


def http(methode, url, daten=None, kopf=None, zeit=30):
    """Liefert (status, inhalt). Netzfehler werden als OSError gemeldet."""
    r = urllib.request.Request(url, data=daten, method=methode, headers=kopf or {})
    # Drucker im Heimnetz nie über einen Proxy ansprechen
    o = urllib.request.build_opener(urllib.request.ProxyHandler({})) if not url.startswith("https://") else urllib.request.build_opener()
    try:
        with o.open(r, timeout=zeit) as a:
            return a.status, a.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()


def adresse(a):
    a = a.strip().rstrip("/")
    return a if re.match(r"https?://", a) else "http://" + a


def formular(pfad, name, felder):
    """multipart/form-data, die Datei wird von der Platte gelesen."""
    g = "----druck" + uuid.uuid4().hex
    t = b"".join(('--%s\r\nContent-Disposition: form-data; name="%s"\r\n\r\n%s\r\n' % (g, k, v)).encode() for k, v in felder.items())
    with open(pfad, "rb") as f:
        inhalt = f.read()
    t += ('--%s\r\nContent-Disposition: form-data; name="file"; filename="%s"\r\nContent-Type: application/octet-stream\r\n\r\n' % (g, name)).encode()
    return t + inhalt + ("\r\n--%s--\r\n" % g).encode(), {"Content-Type": "multipart/form-data; boundary=" + g}


# ---------------------------------------------------------------- Drucker
# Jeder Treiber kann: stand() -> (zustand, prozent, dateiname) und starten(pfad, name, platz)

class OctoPrint:
    endungen = (".gcode", ".gco", ".g")

    def __init__(self, c):
        self.url, self.kopf = adresse(c["adresse"]), {"X-Api-Key": c["code"]}

    def stand(self):
        s, t = http("GET", self.url + "/api/job", kopf=self.kopf, zeit=10)
        if s in (401, 403):
            raise DruckerFehler("OctoPrint lehnt den API-Schlüssel ab")
        if s != 200:
            raise DruckerFehler("OctoPrint antwortet mit Fehler %d" % s)
        d = json.loads(t)
        z, p = d.get("state") or "", (d.get("progress") or {}).get("completion") or 0
        n = ((d.get("job") or {}).get("file") or {}).get("name") or ""
        if z.startswith(("Printing", "Finishing", "Starting", "Resuming", "Cancelling", "Transferring", "Sending")):
            return DRUCKT, p, n
        if z.startswith(("Paus",)):
            return PAUSE, p, n
        if z.startswith("Operational"):
            return (FERTIG if p >= 99.99 else FREI), p, n
        return FEHLER, p, n

    def starten(self, pfad, name, platz):
        k, h = formular(pfad, name, {"select": "true", "print": "true"})
        s, t = http("POST", self.url + "/api/files/local", k, {**self.kopf, **h}, 300)
        if s != 201:
            raise DruckerFehler("OctoPrint hat die Datei nicht angenommen (Fehler %d)" % s)


class Moonraker:
    endungen = (".gcode", ".gco", ".g")

    def __init__(self, c):
        self.url, self.kopf = adresse(c["adresse"]), ({"X-Api-Key": c["code"]} if c.get("code") else {})

    def stand(self):
        s, t = http("GET", self.url + "/printer/objects/query?print_stats&virtual_sdcard", kopf=self.kopf, zeit=10)
        if s != 200:
            raise DruckerFehler("Klipper ist nicht bereit (Fehler %d)" % s)
        d = json.loads(t)["result"]["status"]
        p, n = (d.get("virtual_sdcard") or {}).get("progress", 0) * 100, d["print_stats"].get("filename") or ""
        z = {"standby": FREI, "cancelled": FREI, "printing": DRUCKT, "paused": PAUSE, "complete": FERTIG}.get(d["print_stats"]["state"], FEHLER)
        return z, p, n

    def starten(self, pfad, name, platz):
        k, h = formular(pfad, name, {"root": "gcodes", "print": "true"})
        s, t = http("POST", self.url + "/server/files/upload", k, {**self.kopf, **h}, 300)
        if s != 201:
            raise DruckerFehler("Klipper hat die Datei nicht angenommen (Fehler %d)" % s)
        if not json.loads(t).get("print_started"):
            raise DruckerFehler("Klipper hat den Druck nicht gestartet")


class PrusaLink:
    endungen = (".gcode", ".bgcode")

    def __init__(self, c):
        self.url, self.kopf, self.lager = adresse(c["adresse"]), {"X-Api-Key": c["code"]}, None

    def _hol(self, pfad):
        s, t = http("GET", self.url + pfad, kopf=self.kopf, zeit=10)
        if s in (401, 403):
            raise DruckerFehler("PrusaLink lehnt den API-Schlüssel ab")
        if s not in (200, 204):
            raise DruckerFehler("PrusaLink antwortet mit Fehler %d" % s)
        return json.loads(t) if t else {}

    def stand(self):
        d, j = self._hol("/api/v1/status"), self._hol("/api/v1/job")
        f = j.get("file") or {}
        z = {"IDLE": FREI, "READY": FREI, "STOPPED": FREI, "PRINTING": DRUCKT, "BUSY": DRUCKT, "PAUSED": PAUSE, "ATTENTION": PAUSE, "FINISHED": FERTIG}.get(d["printer"]["state"], FEHLER)
        return z, j.get("progress") or 0, f.get("display_name") or f.get("name") or ""

    def starten(self, pfad, name, platz):
        if not self.lager:
            l = [x for x in self._hol("/api/v1/storage").get("storage_list", []) if x.get("available") and not x.get("read_only")]
            if not l:
                raise DruckerFehler("Im Drucker steckt kein USB-Stick")
            self.lager = l[0]["path"].strip("/")
        with open(pfad, "rb") as f:
            s, t = http("PUT", "%s/api/v1/files/%s/%s" % (self.url, self.lager, urllib.parse.quote(name)), f.read(),
                        {**self.kopf, "Content-Type": "text/x.gcode" if name.endswith(".gcode") else "application/octet-stream", "Print-After-Upload": "?1", "Overwrite": "?1"}, 600)
        if s not in (200, 201):
            raise DruckerFehler("PrusaLink hat die Datei nicht angenommen (Fehler %d)" % s)


class FTPS(ftplib.FTP_TLS):
    """FTPS mit Verschlüsselung ab der ersten Sekunde (Port 990), so wie Bambu es erwartet."""

    def connect(self, host="", port=0, timeout=-999, source_address=None):
        self.host, self.port, self.timeout = host, port, timeout
        self.sock = self.context.wrap_socket(socket.create_connection((host, port), timeout))
        self.af, self.file = self.sock.family, self.sock.makefile("r", encoding=self.encoding)
        self.welcome = self.getresp()
        return self.welcome

    def ntransfercmd(self, cmd, rest=None):
        v, n = ftplib.FTP.ntransfercmd(self, cmd, rest)
        return (self.context.wrap_socket(v, session=self.sock.session) if self._prot_p else v), n


class Bambu:
    """Bambu Lab im Heimnetz. Am Drucker müssen LAN-Modus und Entwicklermodus an sein."""
    endungen = (".3mf",)

    def __init__(self, c, mqtt=8883, ftp=990):
        self.host = re.sub(r"^https?://", "", c["adresse"].strip()).strip("/").split(":")[0]
        self.code, self.sn, self.mport, self.fport = c["code"], c["seriennummer"], mqtt, ftp
        # Der Drucker nutzt ein selbst ausgestelltes Zertifikat, geprüft werden kann es nicht.
        self.ctx = ssl.create_default_context(); self.ctx.check_hostname = False; self.ctx.verify_mode = ssl.CERT_NONE
        self.s, self.daten, self.seit, self.sperre = None, {}, 0, threading.Lock()
        threading.Thread(target=self._lauschen, daemon=True).start()

    # --- kleiner MQTT-3.1.1-Client (nur QoS 0) ---
    @staticmethod
    def _paket(typ, inhalt):
        l, k = len(inhalt), b""
        while True:
            b, l = l % 128, l // 128
            k += bytes([b | (128 if l else 0)])
            if not l:
                return bytes([typ]) + k + inhalt

    @staticmethod
    def _text(t):
        t = t.encode(); return struct.pack("!H", len(t)) + t

    def _lies(self, n):
        d = b""
        while len(d) < n:
            x = self.s.recv(n - len(d))
            if not x:
                raise OSError("Verbindung beendet")
            d += x
        return d

    def _empfang(self):
        typ, n, f = self._lies(1)[0], 0, 0
        while True:
            b = self._lies(1)[0]; n |= (b & 127) << f; f += 7
            if not b & 128:
                break
        return typ, self._lies(n)

    def _sende(self, typ, inhalt):
        with self.sperre:
            if not self.s:
                raise DruckerFehler("Keine Verbindung zum Bambu-Drucker")
            self.s.sendall(self._paket(typ, inhalt))

    def _befehl(self, d):
        self._sende(0x30, self._text("device/%s/request" % self.sn) + json.dumps(d).encode())

    def _lauschen(self):
        while True:
            try:
                s = self.ctx.wrap_socket(socket.create_connection((self.host, self.mport), 10))
                s.settimeout(20)
                self.s = s
                self._sende(0x10, self._text("MQTT") + b"\x04\xc2" + struct.pack("!H", 60) + self._text("shop-%06x" % random.randrange(1 << 24)) + self._text("bblp") + self._text(self.code))
                typ, d = self._empfang()
                if typ != 0x20 or d[1]:
                    raise OSError("Zugangscode abgelehnt")
                self._sende(0x82, b"\x00\x01" + self._text("device/%s/report" % self.sn) + b"\x00")
                self._befehl({"pushing": {"sequence_id": "0", "command": "pushall"}})
                while True:
                    try:
                        typ, d = self._empfang()
                    except socket.timeout:
                        self._sende(0xC0, b""); continue
                    if typ & 0xF0 == 0x30:
                        n = struct.unpack("!H", d[:2])[0]
                        try:
                            self.daten.update(json.loads(d[2 + n:]).get("print") or {}); self.seit = time.time()
                        except (ValueError, AttributeError):
                            pass
            except (OSError, struct.error, IndexError) as e:
                self.grund = str(e)
            finally:
                alt, self.s = self.s, None
                if alt:
                    alt.close()
            self.daten = {}
            time.sleep(5)

    def stand(self):
        for _ in range(100):
            if self.s and self.daten.get("gcode_state"):
                break
            time.sleep(0.1)
        else:
            raise DruckerFehler("Bambu-Drucker antwortet nicht (%s)" % getattr(self, "grund", "keine Daten"))
        z = {"IDLE": FREI, "FAILED": FREI, "PREPARE": DRUCKT, "RUNNING": DRUCKT, "SLICING": DRUCKT, "PAUSE": PAUSE, "FINISH": FERTIG}.get(self.daten["gcode_state"], FEHLER)
        return z, self.daten.get("mc_percent") or 0, self.daten.get("subtask_name") or ""

    def starten(self, pfad, name, platz):
        try:
            with zipfile.ZipFile(pfad) as z:
                platten = sorted(n for n in z.namelist() if re.match(r"Metadata/plate_\d+\.gcode$", n))
        except zipfile.BadZipFile:
            platten = []
        if not platten:
            raise DruckerFehler("Die 3MF-Datei ist nicht gesliced. In Bambu Studio „Druckplatte als 3MF exportieren“ wählen")
        try:
            with FTPS(context=self.ctx) as f:
                f.connect(self.host, self.fport, 30); f.login("bblp", self.code); f.prot_p(); f.voidcmd("TYPE I")
                k = f.transfercmd("STOR " + name)
                with open(pfad, "rb") as d:
                    for teil in iter(lambda: d.read(262144), b""):
                        k.sendall(teil)
                try:  # manche Modelle beenden die Verschlüsselung nicht sauber
                    k.settimeout(5); k.unwrap()
                except (OSError, ValueError):
                    pass
                k.close(); f.voidresp()
        except (OSError, ftplib.Error, EOFError) as e:
            raise DruckerFehler("Datei konnte nicht auf den Bambu-Drucker übertragen werden (%s)" % e)
        # Viele Rollen: Platz 1 bis 4 im AMS sind intern 0 bis 3
        ams = bool((self.daten.get("ams") or {}).get("ams"))
        self._befehl({"print": {"sequence_id": "1", "command": "project_file", "param": platten[0], "url": "ftp:///" + name, "file": name, "subtask_name": name,
                                "project_id": "0", "profile_id": "0", "task_id": "0", "subtask_id": "0", "md5": "", "bed_type": "auto", "timelapse": False, "bed_leveling": True,
                                "flow_cali": True, "vibration_cali": True, "layer_inspect": False, "use_ams": ams, "ams_mapping": [platz - 1] if ams else ""}})


class Simulation:
    """Tut so, als würde gedruckt. Bekommt vom Shop nur Testbestellungen."""
    endungen = None

    def __init__(self, c):
        self.dauer, self.name, self.ab = float(c.get("dauer", 30)), "", 0

    def stand(self):
        if not self.name:
            return FREI, 0, ""
        p = (time.time() - self.ab) / self.dauer * 100
        return (FERTIG, 100, self.name) if p >= 100 else (DRUCKT, p, self.name)

    def starten(self, pfad, name, platz):
        self.name, self.ab = name, time.time()


TREIBER = {"octoprint": OctoPrint, "moonraker": Moonraker, "prusalink": PrusaLink, "bambu": Bambu, "simulation": Simulation}


# ---------------------------------------------------------------- Ablauf
class Agent:
    def __init__(self, config, drucker=None, stand=STAND):
        self.c, self.typ, self.datei = config, config["drucker"]["typ"], stand
        self.drucker = drucker or TREIBER[self.typ](config["drucker"])
        try:
            with open(stand) as f:
                self.merk = json.load(f)
        except (OSError, ValueError):
            self.merk = {}

    def merken(self, **d):
        self.merk = d
        with open(self.datei + ".neu", "w") as f:
            json.dump(d, f); f.flush(); os.fsync(f.fileno())
        os.replace(self.datei + ".neu", self.datei)

    def shop(self, aktion, **d):
        s, t = http("POST", self.c["shop"], json.dumps({"aktion": aktion, "schluessel": self.c["schluessel"], "treiber": self.typ, **d}).encode(), {"Content-Type": "application/json"})
        a = json.loads(t)
        if s == 401:
            raise SystemExit("Der Shop lehnt den Schlüssel ab. Bitte in der Werkstatt eine neue config.json herunterladen.")
        if s != 200:
            raise OSError(a.get("fehler") or "Shop antwortet mit Fehler %d" % s)
        return a

    def melden(self, a, status, **d):
        """Ende und Fehler müssen ankommen, deshalb wird bis zum Erfolg wiederholt."""
        warten = 5
        while True:
            try:
                return self.shop("agent_melden", id=a["id"], status=status, **d)
            except (OSError, ValueError) as e:
                if status == "druckt":
                    return None
                sag("Shop nicht erreichbar, neuer Versuch in", warten, "s:", e); time.sleep(warten); warten = min(120, warten * 2)

    def dateiname(self, a):
        n = a.get("datei_name") or "modell"
        basis, endung = os.path.splitext(n)
        if n.lower().endswith(".gcode.3mf"):
            basis, endung = n[:-10], ".gcode.3mf"
        return "shop%d-%s%s" % (a["id"], re.sub(r"[^A-Za-z0-9_-]+", "-", basis)[:30].strip("-") or "modell", endung.lower())

    def starten(self, a):
        """Lädt die Datei und startet den Druck. Scheitert es vorher, ist die Platte noch leer."""
        name, pfad = self.dateiname(a), None
        try:
            if self.drucker.endungen and not name.endswith(self.drucker.endungen):
                raise DruckerFehler("Dieser Drucker braucht %s, hinterlegt ist %s" % (" oder ".join(self.drucker.endungen), a.get("datei_name") or "keine Datei"))
            if self.drucker.endungen:
                s, inhalt = http("GET", a["url"], zeit=300)
                if s != 200 or not inhalt:
                    raise DruckerFehler("Druckdatei konnte nicht geladen werden (Fehler %d)" % s)
                fd, pfad = tempfile.mkstemp()
                with os.fdopen(fd, "wb") as f:
                    f.write(inhalt)
        except (DruckerFehler, OSError) as e:
            sag("Start nicht möglich:", e); self.melden(a, "fehler", text=str(e), begonnen=False); return False
        # Ab hier könnte der Drucker anlaufen: erst merken, dann starten
        self.merken(id=a["id"], name=name, zeit=time.time())
        try:
            sag("Starte", a["name"], "in", a["farbe"], "als", name)
            self.drucker.starten(pfad, name, a.get("platz") or 1)
        except DruckerFehler as e:
            sag("Drucker lehnt ab:", e); self.merken(); self.melden(a, "fehler", text=str(e), begonnen=False); return False
        except (OSError, ValueError, ftplib.Error) as e:
            # Unklar, ob der Start noch ankam. Das klärt die Beobachtung.
            sag("Verbindung beim Start gestört:", e)
        finally:
            if pfad:
                os.unlink(pfad)
        return True

    def begleiten(self, a, takt):
        """Beobachtet den Druck bis zum Ende."""
        name, gesehen, weg, zuletzt = self.merk["name"], False, None, 0
        frist = 300
        while True:
            try:
                z, p, n = self.drucker.stand(); weg = None
            except (DruckerFehler, OSError, ValueError, KeyError) as e:
                if weg is None:
                    weg = time.time(); sag("Drucker nicht erreichbar:", e)
                self.melden(a, "druckt", fortschritt=self.merk.get("p", 0), zustand="nicht erreichbar"); time.sleep(takt * 3); continue
            # Manche Drucker kürzen oder ergänzen den Dateinamen
            meins = bool(n) and (n.startswith("shop%d-" % a["id"]) or n == name)
            if meins and z in (DRUCKT, PAUSE):
                gesehen = True; self.merk["p"] = p
                if time.time() - zuletzt >= takt * 2:
                    self.melden(a, "druckt", fortschritt=p, zustand=z); zuletzt = time.time()
            elif meins and z == FERTIG:
                sag("Fertig:", a["name"]); self.merken(); self.melden(a, "gedruckt", zustand=z); return
            elif gesehen or time.time() - self.merk.get("zeit", 0) > frist:
                t = "Der Druck wurde am Drucker abgebrochen." if gesehen else "Der Drucker hat den Druck nicht begonnen oder sein Stand ist unklar. Bitte Platte prüfen."
                sag(t); self.merken(); self.melden(a, "fehler", text=t, begonnen=True, zustand=z); return
            time.sleep(takt)

    def runde(self, takt):
        try:
            z, _, _ = self.drucker.stand(); meldung = ""
        except (DruckerFehler, OSError, ValueError, KeyError) as e:
            z, meldung = "nicht erreichbar", str(e)
        a = self.shop("agent_abholen", zustand=z, meldung=meldung, bereit=z in (FREI, FERTIG))["auftrag"]
        if not a:
            return
        if self.merk.get("id") == a["id"]:
            sag("Nehme laufenden Auftrag wieder auf:", a["name"])
        elif z not in (FREI, FERTIG):
            return  # noch nicht gestartet, Drucker ist gerade nicht bereit
        elif not self.starten(a):
            return
        self.begleiten(a, takt)

    def lauf(self, takt=10):
        sag("Bereit, Drucker:", self.typ)
        while True:
            try:
                self.runde(takt)
            except (OSError, ValueError) as e:
                sag("Keine Verbindung zum Shop:", e)
            time.sleep(takt * 2)


def main():
    try:
        with open(os.path.join(ORDNER, "config.json"), encoding="utf-8") as f:
            c = json.load(f)
        a = Agent(c)
    except (OSError, ValueError, KeyError) as e:
        raise SystemExit("config.json fehlt oder ist unvollständig (%s). Sie kommt aus der Werkstatt, Einrichtung, Drucker verbinden." % e)
    if "--pruefen" in sys.argv:
        try:
            print("Drucker: %s, %d %%, %s" % a.drucker.stand())
        except (DruckerFehler, OSError) as e:
            print("Drucker nicht erreichbar:", e)
        try:
            a.shop("agent_abholen", zustand="pruefung", bereit=False); print("Shop: verbunden")
        except (OSError, ValueError) as e:
            print("Shop nicht erreichbar:", e)
        return
    try:
        a.lauf()
    except KeyboardInterrupt:
        sag("Beendet. Ein laufender Druck läuft am Drucker weiter und wird beim nächsten Start wieder aufgenommen.")


if __name__ == "__main__":
    main()
