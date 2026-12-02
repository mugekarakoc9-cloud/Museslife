import http from 'node:http';
import worker from '../dist/worker.mjs';
http.createServer(async(req,res)=>{try{const r=await worker.fetch(new Request('http://localhost:5199'+req.url),{});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));}catch(e){res.writeHead(500);res.end('Error');}}).listen(5199,'localhost');
