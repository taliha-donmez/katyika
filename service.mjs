const hour = 3600000;
export const floors = 7, machines = 20;
export async function handle(req, db) {
  const now = Date.now();
  const device = req.headers.get('X-Device') || '';
  const reply = (body, status = 200) => Response.json(body, {status, headers:{'Cache-Control':'no-store'}});
  let b = {};
  if (req.method === 'POST') {
    try { b = await req.json(); } catch { return reply({error:'Geçersiz istek.'},400); }
    if (!b || typeof b !== 'object') return reply({error:'Geçersiz istek.'},400);
  }
  const digest = async value => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))), byte => byte.toString(16).padStart(2,'0')).join('');
  await db.prepare('CREATE TABLE IF NOT EXISTS students (invite TEXT PRIMARY KEY, room TEXT NOT NULL, account TEXT UNIQUE)').run();
  await db.prepare('CREATE TABLE IF NOT EXISTS profiles (account TEXT PRIMARY KEY, first_name TEXT NOT NULL, last_name TEXT NOT NULL, room TEXT NOT NULL, identity TEXT UNIQUE NOT NULL)').run();
  const token = req.headers.get('X-Student-Key') || '';
  const key = /^[a-f0-9-]{36}$/.test(token) ? await digest(token) : '';
  if (b.action === 'register') {
    const first = typeof b.first === 'string' ? b.first.trim() : '';
    const last = typeof b.last === 'string' ? b.last.trim() : '';
    const room = typeof b.room === 'string' ? b.room.trim() : '';
    if (!key || !/^[\p{L}][\p{L} '-]{1,49}$/u.test(first) || !/^[\p{L}][\p{L} '-]{1,49}$/u.test(last) || !/^[1-4][1-7](0[1-9]|[1-9][0-9])$/.test(room)) return reply({error:'Ad, soyad veya oda numarası geçersiz.'},400);
    const identity = await digest([first,last,room].map(value => value.toLocaleLowerCase('tr-TR')).join('|'));
    await db.prepare('INSERT OR IGNORE INTO profiles(account,first_name,last_name,room,identity) VALUES (?,?,?,?,?)').bind(key,first,last,room,identity).run();
  }
  let student = key ? (await db.prepare('SELECT room FROM profiles WHERE account=?').bind(key).all()).results[0] : null;
  if (!student && key) student = (await db.prepare('SELECT room FROM students WHERE account=?').bind(key).all()).results[0];
  if (!student) return reply({error:'Kayıt yapılamadı veya giriş anahtarı geçersiz.'},401);
  await db.prepare('CREATE TABLE IF NOT EXISTS bookings (id TEXT PRIMARY KEY, owner TEXT, room TEXT, area TEXT, machine INTEGER, slot INTEGER, state TEXT, finish INTEGER, updated INTEGER, UNIQUE(area,machine,slot))').run();
  if (req.method === 'GET') {
    const area = new URL(req.url).searchParams.get('area');
    const {results} = await db.prepare("SELECT id,room,area,machine,slot,state,finish,updated,owner=? AS mine, NOT EXISTS (SELECT 1 FROM bookings active WHERE active.area=bookings.area AND active.machine=bookings.machine AND active.state IN ('ready','running')) AS empty FROM bookings WHERE (area=? OR owner=?) AND (state IN ('running','ready') OR slot+?>?) ORDER BY slot").bind(key,area,key,hour,now).all();
    return reply({rows:results,floors,machines,now,room:student.room});
  }
  if (b.action === 'register' || b.action === 'login') {
    if (/^[a-f0-9-]{36}$/.test(device)) {
      await db.prepare('UPDATE bookings SET owner=? WHERE owner=? AND room=?').bind(key,device,student.room).run();
    }
    return reply({room:student.room});
  }
  const fail = () => reply({error:'İşlem yapılamadı. Makine durumunu ve seçtiğin saati kontrol et.'},409);
  if (b.action === 'book') {
    b.room = student.room;
    if (b.area?.[0] !== 'ABCD'[Number(student.room[0]) - 1]) return reply({error:'Seçilen blok oda numaranla uyuşmuyor.'},400);
    if (new Date(b.slot + 3*hour).getUTCHours() < 9) return reply({error:"Randevular Türkiye saatiyle 09.00–00.00 arasındadır."},400);
    if (!/^[1-4][1-7](0[1-9]|[1-9][0-9])$/.test(b.room) || !/^[A-D][1-7]$/.test(b.area) || !Number.isInteger(b.machine) || b.machine<1 || b.machine>machines || !Number.isSafeInteger(b.slot) || b.slot%hour || b.slot+hour<=now || b.slot>now+24*hour) return fail();
        const q = await db.prepare(`
      INSERT OR IGNORE INTO bookings
      SELECT ?, ?, ?, ?, ?, ?, 'reserved', 0, ?
      WHERE (
        SELECT COUNT(*) FROM bookings
        WHERE owner = ?
          AND (
            slot = ?
            OR (slot < ? AND state IN ('running', 'ready'))
          )
      ) < 2
    `).bind(
      crypto.randomUUID(), key, b.room, b.area, b.machine, b.slot, now,
      key, b.slot, b.slot
    ).run();
    return q.meta.changes ? reply({ok:true}) : fail();
  }
  let q;
  if(b.action==='cancel') q=db.prepare("DELETE FROM bookings WHERE id=? AND owner=? AND state='reserved'").bind(b.id,key);
  if(b.action==='collect') q=db.prepare("DELETE FROM bookings WHERE id=? AND owner=? AND state='ready'").bind(b.id,key);
if (b.action === 'start') {
    q = db.prepare(`
      UPDATE bookings
      SET state = 'running', finish = ?, updated = ?
      WHERE id = ? AND owner = ? AND state = 'reserved'
        AND slot <= ? AND slot + ? > ?
        AND NOT EXISTS (
          SELECT 1 FROM bookings p
          WHERE p.area = bookings.area
            AND p.machine = bookings.machine
            AND p.state IN ('running', 'ready')
        )
        AND (
          SELECT COUNT(*) FROM bookings p
          WHERE p.owner = bookings.owner
            AND p.state IN ('running', 'ready')
        ) < 2
    `).bind(now + 38 * 60000, now, b.id, key, now, hour, now);
  }
  if(b.action==='sync' && Number.isInteger(b.minutes) && b.minutes>=0 && b.minutes<=180) q=db.prepare("UPDATE bookings SET state=?,finish=?,updated=? WHERE id=? AND owner=? AND state='running'").bind(b.minutes?'running':'ready',now+b.minutes*60000,now,b.id,key);
  if(!q) return fail();
  return (await q.run()).meta.changes ? reply({ok:true}) : fail();
}



