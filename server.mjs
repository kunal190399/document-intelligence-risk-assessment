import { createServer } from 'node:http';
import { readFile, mkdir, appendFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve, sep } from 'node:path';
import { createRequire } from 'node:module';
import { classify, labels, sampleText } from './risk/engine.mjs';
import { createWorker } from 'tesseract.js';

const require = createRequire(import.meta.url);
const trained = require('@tesseract.js-data/eng');
const data = process.env.ENGINEERING_DATA_DIR ? pathToFileURL(resolve(process.env.ENGINEERING_DATA_DIR)+sep) : new URL('./.data/',import.meta.url);
await mkdir(data,{recursive:true});
const feedbackFile = new URL('feedback.jsonl',data);
let revisionHistory;
try { revisionHistory = (await readFile(feedbackFile,'utf8')).trim().split('\n').filter(Boolean).map(line=>JSON.parse(line)); }
catch (error) { if (error.code !== 'ENOENT') throw error; revisionHistory = []; }
let feedbackWrites = Promise.resolve();

let recognition = Promise.resolve();
function ocr(buffer) {
  const task = recognition.then(async () => {
    const worker = await createWorker('eng',1,{langPath:trained.langPath,cacheMethod:'none'});
    try { return (await worker.recognize(buffer)).data.text; }
    finally { await worker.terminate(); }
  });
  recognition = task.catch(()=>{});
  return task;
}
async function body(request, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) throw new Error('Input exceeds the allowed size.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
const jsonBody = async request => JSON.parse(await body(request,256_000));
const files = new Map([
  ['/', ['shared/index.html','text/html']],
  ['/style.css',['shared/style.css','text/css']], ['/app.js',['shared/app.js','text/javascript']],
  ['/risk/sample.png',['risk/sample.png','image/png']],
]);
const json = (response, data, status=200) => {
  response.writeHead(status,{'content-type':'application/json; charset=utf-8'});
  response.end(JSON.stringify(data));
};
createServer(async (request,response) => {
  const url = new URL(request.url,'http://localhost');
  try {
    const asset = files.get(url.pathname);
    if (request.method==='GET' && asset) {
      const contents = await readFile(new URL(asset[0],import.meta.url));
      response.writeHead(200,{'content-type':asset[1]});
      return response.end(contents);
    }
    const route = request.method+' '+url.pathname;
    if (route==='GET /api/samples') return json(response,{risk:sampleText});
    if (route==='POST /api/risk/ocr') return json(response,{text:await ocr(await body(request,4_000_000))});
    if (route==='POST /api/risk') {
      const {text} = await jsonBody(request);
      if (typeof text!=='string' || !text.trim() || text.length>20000) throw new Error('Enter up to 20,000 characters of document text.');
      return json(response,{rows:classify(text,revisionHistory),revision:revisionHistory.length});
    }
    if (route==='POST /api/risk/feedback') {
      const {text,label} = await jsonBody(request);
      if (typeof text!=='string' || !text.trim() || text.length>20000 || !labels.includes(label)) throw new Error('Invalid reviewer correction.');
      const row = {text,label,at:new Date().toISOString()};
      const update = feedbackWrites.then(async()=>{
        await appendFile(feedbackFile,JSON.stringify(row)+'\n');
        revisionHistory=[...revisionHistory,row];
        return revisionHistory.length;
      });
      feedbackWrites=update.catch(()=>{});
      return json(response,{revision:await update});
    }
    return json(response,{error:'Route not found.'},404);
  } catch (error) { return json(response,{error:error.message},400); }
}).listen(Number(process.env.PORT||4173),'127.0.0.1',()=>console.log('Local server ready'));
