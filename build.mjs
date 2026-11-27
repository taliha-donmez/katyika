import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
const page=readFileSync('index.html','utf8'),service=readFileSync('service.mjs','utf8');
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js',service+'\nconst page='+JSON.stringify(page)+";\nexport default {fetch(req,env){return new URL(req.url).pathname==='/api'?handle(req,env.DB):new Response(page,{headers:{'content-type':'text/html;charset=utf-8'}})}}");
