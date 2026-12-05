const main = document.querySelector('main');
const escape = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $ = id => document.getElementById(id);
const hero = (name,title,description) => `<section class="hero"><div class="kicker">${name}</div><h1>${title}</h1><p>${description}</p></section>`;
const panel = (title,content) => `<section class="panel"><h2>${title}</h2>${content}</section>`;
const status = '<p id="status" class="status" role="status"></p>';
const stats = pairs => '<div class="stats">'+pairs.map(([name,value])=>`<div class="stat"><small>${name}</small><strong>${value}</strong></div>`).join('')+'</div>';
async function api(path, input) {
  const result = await fetch(path,input===undefined?{}:{ method:'POST', body:input instanceof Blob?input:JSON.stringify(input), headers:{'Content-Type':input instanceof Blob?'application/octet-stream':'application/json'} });
  const data = await result.json();
  if (!result.ok) throw new Error(data.error);
  return data;
}
async function action(button, message, fn) {
  button.disabled=true;
  $('status').classList.remove('error');
  $('status').textContent=message;
  try { $('status').textContent=await fn(); }
  catch(error) { $('status').textContent=error.message; $('status').classList.add('error'); }
  finally { button.disabled=false; }
}
async function riskPage() {
  main.innerHTML=hero('Quality & compliance','Document risk review','Extract signals from inspection records, review model evidence and teach the classifier through corrections.')+
    '<div class="grid">'+panel('Document input',`<p class="sub">Paste a technical document or extract text from a PNG or JPEG before review.</p>
      <label class="control">Document image<input id="file" type="file" accept="image/png,image/jpeg"></label>
      <div class="row"><button id="ocr" class="secondary">Extract image text</button><button id="sample" class="secondary">Load sample scan</button></div>
      <label class="control">Document text<textarea id="doc" maxlength="20000"></textarea></label>
      <div class="row"><button class="primary" id="run">Assess risk</button></div>${status}`)+
    panel('Reviewer work queue','<div id="result"><p class="sub">Assess a document to inspect passage-level predictions and submit corrections.</p></div>')+'</div>';
  $('doc').value=(await api('/api/samples')).risk;
  async function extract(source) { $('doc').value=(await api('/api/risk/ocr',source)).text; return 'OCR complete. Review the text, then assess risk.'; }
  $('ocr').onclick=()=>action($('ocr'),'Extracting text…',async()=>{
    if(!$('file').files[0]) throw new Error('Select a document image first.');
    return extract($('file').files[0]);
  });
  $('sample').onclick=()=>action($('sample'),'Reading sample scan…',async()=>extract(await (await fetch('/risk/sample.png')).blob()));
  async function assess(text) {
    const {rows,revision}=await api('/api/risk',{text});
    $('result').innerHTML=stats([['Passages',rows.length],['High risk',rows.filter(row=>row.label==='high').length],['Model revision',revision]])+
      '<p class="sub">Confidence reflects model probabilities. Review the quoted text and evidence before signing off.</p>'+
      rows.map(({text,label,confidence,evidence},i)=>`<article class="riskrow"><span class="chip ${label}">${label}</span> <span class="evidence">${confidence?Math.round(confidence*100)+'% model confidence':'Unscored'}</span>
        <p>${escape(text)}</p><div class="row"><span class="evidence">${evidence.length?'Evidence · '+evidence.join(', '):'No supporting terms'}</span><select id="label-${i}" aria-label="Reviewer label for passage ${i+1}"><option value="">Choose label</option><option>high</option><option>medium</option><option>low</option></select><button class="secondary" data-save="${i}">Save correction</button></div></article>`).join('');
    document.querySelectorAll('[data-save]').forEach(button=>button.onclick=()=>action(button,'Updating classifier…',async()=>{
      const i=Number(button.dataset.save),label=$('label-'+i).value;
      if(!label) throw new Error('Choose a reviewer label first.');
      await api('/api/risk/feedback',{text:rows[i].text,label});
      await assess(text);
      return 'Correction saved. Predictions recomputed.';
    }));
    return 'Assessment completed.';
  }
  $('run').onclick=()=>action($('run'),'Scoring document passages…',()=>assess($('doc').value));
}
await riskPage();
