import {readFileSync} from 'node:fs';
import {createInterface} from 'node:readline/promises';
const prompt = createInterface({input:process.stdin,output:process.stdout});
try {
  const room = (await prompt.question('Öğrencinin oda numarası: ')).trim();
  const admin = readFileSync(new URL('./.env.admin-key',import.meta.url),'utf8').trim();
  const response = await fetch('https://katyika.vercel.app/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'issue',admin,room})});
  const data = await response.json();
  if(!response.ok) throw Error(data.error || 'Kod oluşturulamadı.');
  console.log('Oda '+room+' için tek kişilik kayıt kodu: '+data.code);
} finally { prompt.close(); }
