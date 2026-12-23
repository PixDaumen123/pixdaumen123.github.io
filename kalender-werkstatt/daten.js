// Kalenderdaten: Feiertage je Bundesland, religiöse Tage, weitere Tage. Alles wird lokal berechnet.
(function (root) {
  const MONATE = ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
  const LAENDER = { BW:'Baden-Württemberg', BY:'Bayern', BE:'Berlin', BB:'Brandenburg', HB:'Bremen', HH:'Hamburg', HE:'Hessen', MV:'Mecklenburg-Vorpommern', NI:'Niedersachsen', NW:'Nordrhein-Westfalen', RP:'Rheinland-Pfalz', SL:'Saarland', SN:'Sachsen', ST:'Sachsen-Anhalt', SH:'Schleswig-Holstein', TH:'Thüringen' };
  const key = (y, m, d) => y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  const plus = (k, n) => { const t = new Date(k + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const wtag = k => (new Date(k + 'T00:00:00Z').getUTCDay() + 6) % 7; // 0 = Montag
  function ostern(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, g = Math.floor((8 * b + 13) / 25),
      h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7,
      m = Math.floor((a + 11 * h + 22 * l) / 451), q = h + l - 7 * m + 114;
    return key(y, Math.floor(q / 31), q % 31 + 1);
  }
  function osternOrthodox(y) {
    const a = y % 4, b = y % 7, c = y % 19, d = (19 * c + 15) % 30, e = (2 * a + 4 * b - d + 34) % 7, q = d + e + 114;
    return plus(key(y, Math.floor(q / 31), q % 31 + 1), 13);
  }
  const advent1 = y => { let k = key(y, 12, 3); return plus(k, -((wtag(k) + 1) % 7)); };
  const nterSonntag = (y, m, n) => { const k = key(y, m, 1); return plus(k, (6 - wtag(k)) + 7 * (n - 1)); };
  const letzterSonntag = (y, m) => { const k = key(y, m, 31); return plus(k, -((wtag(k) + 1) % 7)); };

  function gesetzlich(y, land) {
    const o = ostern(y), L = s => s.split(' ').includes(land), t = [];
    const add = (k, n) => t.push([k, n]);
    add(key(y,1,1), 'Neujahr');
    if (L('BW BY ST')) add(key(y,1,6), 'Heilige Drei Könige');
    if (L('BE MV')) add(key(y,3,8), 'Frauentag');
    add(plus(o,-2), 'Karfreitag');
    if (L('BB')) add(o, 'Ostersonntag');
    add(plus(o,1), 'Ostermontag');
    add(key(y,5,1), 'Tag der Arbeit');
    add(plus(o,39), 'Christi Himmelfahrt');
    if (L('BB')) add(plus(o,49), 'Pfingstsonntag');
    add(plus(o,50), 'Pfingstmontag');
    if (L('BW BY HE NW RP SL')) add(plus(o,60), 'Fronleichnam');
    if (y === 2028 && L('BE')) add('2028-06-17', '75 Jahre Volksaufstand');
    if (L('SL')) add(key(y,8,15), 'Mariä Himmelfahrt');
    if (L('TH')) add(key(y,9,20), 'Weltkindertag');
    add(key(y,10,3), 'Tag der Deutschen Einheit');
    if (L('BB HB HH MV NI SN ST SH TH')) add(key(y,10,31), 'Reformationstag');
    if (L('BW BY NW RP SL')) add(key(y,11,1), 'Allerheiligen');
    if (L('SN')) add(plus(advent1(y), -11), 'Buß- und Bettag');
    add(key(y,12,25), '1. Weihnachtstag');
    add(key(y,12,26), '2. Weihnachtstag');
    return t;
  }
  function christlich(y) {
    const o = ostern(y), a = advent1(y);
    return [[key(y,1,6),'Heilige Drei Könige'],[plus(o,-46),'Aschermittwoch'],[plus(o,-7),'Palmsonntag'],[plus(o,-3),'Gründonnerstag'],[plus(o,-2),'Karfreitag'],[o,'Ostersonntag'],[plus(o,1),'Ostermontag'],[plus(o,39),'Christi Himmelfahrt'],[plus(o,49),'Pfingstsonntag'],[plus(o,50),'Pfingstmontag'],[plus(o,60),'Fronleichnam'],[key(y,8,15),'Mariä Himmelfahrt'],[key(y,10,31),'Reformationstag'],[key(y,11,1),'Allerheiligen'],[plus(a,-11),'Buß- und Bettag'],[a,'1. Advent'],[plus(a,7),'2. Advent'],[plus(a,14),'3. Advent'],[plus(a,21),'4. Advent'],[key(y,12,24),'Heiligabend'],[key(y,12,25),'1. Weihnachtstag'],[key(y,12,26),'2. Weihnachtstag']];
  }
  function orthodox(y) {
    const o = osternOrthodox(y);
    return [[key(y,1,7),'Orthodoxe Weihnacht'],[plus(o,-2),'Orthodoxer Karfreitag'],[o,'Orthodoxe Ostern'],[plus(o,49),'Orthodoxe Pfingsten']];
  }
  // Berechnete Tabellen (Umm-al-Qura- und jüdischer Kalender)
  const ISLAM = [["2027-01-04","Miradsch-Nacht"],["2027-01-22","Berat-Nacht"],["2027-02-08","Ramadan beginnt"],["2027-03-05","Kadir-Nacht"],["2027-03-09","Ramadanfest"],["2027-03-10","Ramadanfest 2. Tag"],["2027-03-11","Ramadanfest 3. Tag"],["2027-05-16","Opferfest"],["2027-05-17","Opferfest 2. Tag"],["2027-05-18","Opferfest 3. Tag"],["2027-05-19","Opferfest 4. Tag"],["2027-06-06","Islamisches Neujahr"],["2027-06-15","Aschura"],["2027-08-13","Mevlid-Nacht"],["2027-12-02","Regaib-Nacht"],["2027-12-24","Miradsch-Nacht"],["2028-01-11","Berat-Nacht"],["2028-01-28","Ramadan beginnt"],["2028-02-22","Kadir-Nacht"],["2028-02-26","Ramadanfest"],["2028-02-27","Ramadanfest 2. Tag"],["2028-02-28","Ramadanfest 3. Tag"],["2028-05-05","Opferfest"],["2028-05-06","Opferfest 2. Tag"],["2028-05-07","Opferfest 3. Tag"],["2028-05-08","Opferfest 4. Tag"],["2028-05-25","Islamisches Neujahr"],["2028-06-03","Aschura"],["2028-08-02","Mevlid-Nacht"],["2028-11-23","Regaib-Nacht"],["2028-12-13","Miradsch-Nacht"],["2028-12-30","Berat-Nacht"],["2029-01-16","Ramadan beginnt"],["2029-02-10","Kadir-Nacht"],["2029-02-14","Ramadanfest"],["2029-02-15","Ramadanfest 2. Tag"],["2029-02-16","Ramadanfest 3. Tag"],["2029-04-24","Opferfest"],["2029-04-25","Opferfest 2. Tag"],["2029-04-26","Opferfest 3. Tag"],["2029-04-27","Opferfest 4. Tag"],["2029-05-14","Islamisches Neujahr"],["2029-05-23","Aschura"],["2029-07-23","Mevlid-Nacht"],["2029-11-08","Regaib-Nacht"],["2029-12-03","Miradsch-Nacht"],["2029-12-20","Berat-Nacht"],["2030-01-05","Ramadan beginnt"],["2030-01-30","Kadir-Nacht"],["2030-02-04","Ramadanfest"],["2030-02-05","Ramadanfest 2. Tag"],["2030-02-06","Ramadanfest 3. Tag"],["2030-04-13","Opferfest"],["2030-04-14","Opferfest 2. Tag"],["2030-04-15","Opferfest 3. Tag"],["2030-04-16","Opferfest 4. Tag"],["2030-05-04","Islamisches Neujahr"],["2030-05-13","Aschura"],["2030-07-12","Mevlid-Nacht"],["2030-10-31","Regaib-Nacht"],["2030-11-22","Miradsch-Nacht"],["2030-12-10","Berat-Nacht"],["2030-12-26","Ramadan beginnt"]];
  const JUDEN = [["2027-03-23","Purim"],["2027-04-22","Pessach"],["2027-06-11","Schawuot"],["2027-10-02","Rosch ha-Schana"],["2027-10-11","Jom Kippur"],["2027-10-16","Sukkot"],["2027-10-24","Simchat Tora"],["2027-12-25","Chanukka"],["2028-03-12","Purim"],["2028-04-11","Pessach"],["2028-05-31","Schawuot"],["2028-09-21","Rosch ha-Schana"],["2028-09-30","Jom Kippur"],["2028-10-05","Sukkot"],["2028-10-13","Simchat Tora"],["2028-12-13","Chanukka"],["2029-03-01","Purim"],["2029-03-31","Pessach"],["2029-05-20","Schawuot"],["2029-09-10","Rosch ha-Schana"],["2029-09-19","Jom Kippur"],["2029-09-24","Sukkot"],["2029-10-02","Simchat Tora"],["2029-12-02","Chanukka"],["2030-03-19","Purim"],["2030-04-18","Pessach"],["2030-06-07","Schawuot"],["2030-09-28","Rosch ha-Schana"],["2030-10-07","Jom Kippur"],["2030-10-12","Sukkot"],["2030-10-20","Simchat Tora"],["2030-12-21","Chanukka"]];
  function alevitisch(y) { return [[key(y,3,21),'Newroz'],[key(y,5,6),'Hıdırellez']]; }
  function weitere(y) {
    const o = ostern(y);
    return [[key(y,2,14),'Valentinstag'],[plus(o,-48),'Rosenmontag'],[key(y,3,8),'Frauentag'],[letzterSonntag(y,3),'Beginn Sommerzeit'],[o,'Ostersonntag'],[nterSonntag(y,5,2),'Muttertag'],[plus(o,49),'Pfingstsonntag'],[plus(o,39),'Vatertag'],[letzterSonntag(y,10),'Ende Sommerzeit'],[key(y,10,31),'Halloween'],[key(y,12,6),'Nikolaus'],[key(y,12,24),'Heiligabend'],[key(y,12,31),'Silvester']];
  }
  const GRUPPEN = [
    { id:'gesetz', name:'Gesetzliche Feiertage' }, { id:'christ', name:'Christliche Tage' },
    { id:'islam', name:'Islamische Tage' }, { id:'jued', name:'Jüdische Tage' },
    { id:'orth', name:'Orthodoxe Tage' }, { id:'alev', name:'Alevitische Tage' }, { id:'mehr', name:'Weitere Tage' } ];
  function tage(gruppe, y, land, verschieben) {
    switch (gruppe) {
      case 'gesetz': return gesetzlich(y, land);
      case 'christ': return christlich(y);
      case 'orth': return orthodox(y);
      case 'alev': return alevitisch(y);
      case 'mehr': return weitere(y);
      case 'islam': return ISLAM.map(([k, n]) => [plus(k, verschieben || 0), n]).filter(t => +t[0].slice(0, 4) === y);
      case 'jued': return JUDEN.filter(t => +t[0].slice(0, 4) === y);
    }
  }
  function monatsliste(z) { // 12 Monate ab Start
    return Array.from({ length: 12 }, (_, i) => { const m = z.startMonat - 1 + i; return { jahr: z.startJahr + Math.floor(m / 12), monat: m % 12 + 1 }; });
  }
  // Alle Einträge eines Kalenders: { 'JJJJ-MM-TT': [{ text, art }] }
  function eintraege(z) {
    const r = {}, monate = monatsliste(z), erlaubt = new Set(monate.map(m => m.jahr + '-' + String(m.monat).padStart(2, '0')));
    const add = (k, text, art) => {
      if (!erlaubt.has(k.slice(0, 7))) return;
      const l = r[k] = r[k] || [], da = l.find(e => e.text === text);
      if (!da) l.push({ text, art });
    };
    const jahre = [...new Set(monate.map(m => m.jahr))];
    for (const y of jahre) {
      for (const p of z.personen || []) {
        if (!p.name || !p.tag || !p.monat) continue;
        let d = p.tag; const schalt = new Date(Date.UTC(y, 2, 0)).getUTCDate() === 29;
        if (p.monat === 2 && d === 29 && !schalt) d = 28;
        const alter = p.jahr ? y - p.jahr : 0;
        if (p.jahr && alter < 0) continue;
        add(key(y, p.monat, d), alter > 0 ? p.name + ' wird ' + alter : 'Geburtstag von ' + p.name, 'eigen');
      }
      for (const g of GRUPPEN) if (z.gruppen[g.id]) for (const [k, n] of tage(g.id, y, z.land, z.mond))
        if (!(z.aus || []).includes(g.id + ':' + n)) add(k, n, g.id === 'gesetz' ? 'frei' : 'tag');
    }
    for (const t of z.termine || []) if (t.text && t.datum) add(t.datum, t.text, 'eigen');
    return r;
  }
  root.KW = Object.assign(root.KW || {}, { MONATE, LAENDER, GRUPPEN, key, plus, wtag, ostern, osternOrthodox, tage, monatsliste, eintraege });
})(typeof window !== 'undefined' ? window : globalThis);
