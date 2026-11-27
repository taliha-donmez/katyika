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
  if (b.action === 'issue') {
    if (typeof b.admin !== 'string' || await digest(b.admin) !== '662c0253ca80108fb3a8536f770d7f0635b5bd025e6124f797f40aca1e9f5348') return reply({error:'Yönetici yetkisi gerekli.'},403);
    if (!/^[1-4][1-7](0[1-9]|[1-9][0-9])$/.test(b.room)) return reply({error:'Oda numarası geçersiz.'},400);
    const code = crypto.randomUUID();
    await db.prepare('INSERT INTO students(invite, room) VALUES (?,?)').bind(await digest(code),b.room).run();
    return reply({code,room:b.room});
  }
  const token = req.headers.get('X-Student-Key') || '';
  const key = /^[a-f0-9-]{36}$/.test(token) ? await digest(token) : '';
  if (b.action === 'register' && key && typeof b.code === 'string') {
    await db.prepare('UPDATE OR IGNORE students SET account=? WHERE invite=? AND account IS NULL').bind(key,await digest(b.code.trim().toLowerCase())).run();
  }
  const student = key ? (await db.prepare('SELECT room FROM students WHERE account=?').bind(key).all()).results[0] : null;
  if (!student) return reply({error:'Geçerli bir kayıt kodu veya kişisel giriş anahtarı gerekli.'},401);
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



