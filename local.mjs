import {DatabaseSync} from 'node:sqlite';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {handle} from './service.mjs';
const sql=new DatabaseSync(new URL('./local.sqlite',import.meta.url).pathname.replace(/^\/([A-Z]:)/i,'$1'));
const db={prepare(query){const st=sql.prepare(query);let args=[];return {bind(...params){args=params;return this},run(){return {meta:st.run(...args)}},all(){return {results:st.all(...args)}}}}};
createServer(async(req,res)=>{try{if(req.url.startsWith('/api')){let body='';for await(const part of req)body+=part;const response=await handle(new Request('http://localhost'+req.url,{method:req.method,headers:req.headers,body:body||undefined}),db);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text())}else{res.setHeader('content-type','text/html;charset=utf-8');res.end(readFileSync(new URL('./index.html',import.meta.url)))}}catch{res.writeHead(500);res.end('İşlem tamamlanamadı.')}}).listen(3875,'127.0.0.1',()=>console.log('http://127.0.0.1:3875'));
