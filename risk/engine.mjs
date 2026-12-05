export const sampleText = 'INSPECTION REPORT Q-184\nAssembly: coolant manifold\nThe proof pressure test failed at 8 bar.\nA visible leak was observed at the inlet seal.\nThe supplier certificate is missing.\nFinal dimensional inspection passed.';
const anchors = {
  high:['test failed leak crack fracture rejected unsafe exceeded defect rupture','critical failure failed pressure leak'],
  medium:['missing pending review incomplete certificate deviation rework verify','documentation outstanding inspection pending'],
  low:['passed approved compliant nominal accepted within specification','inspection satisfactory conforming verified']
};
export const labels = Object.keys(anchors);
const tokens = text => text.toLowerCase().match(/[a-z]{3,}/g) || [];
export function classify(text, feedback) {
  const learned = Object.fromEntries(labels.map(label=>[label,new Map()]));
  const totals = Object.fromEntries(labels.map(label=>[label,0]));
  const vocabulary = new Set();
  for (const [label, examples] of Object.entries(anchors)) {
    const rows = [...examples,...feedback.filter(row=>row.label===label).map(row=>row.text)];
    for (const example of rows) for (const word of tokens(example)) {
      vocabulary.add(word);
      learned[label].set(word,(learned[label].get(word)||0)+1);
      totals[label]++;
    }
  }
  const scoreLine = line => {
    const words = [...new Set(tokens(line).filter(word=>vocabulary.has(word)))];
    const scores = labels.map(label=>({label, score:words.reduce((sum,word)=>sum+Math.log((1+(learned[label].get(word)||0))/(totals[label]+vocabulary.size)),0)}))
      .sort((a,b)=>b.score-a.score);
    const confidence = 1/scores.reduce((total,row)=>total+Math.exp(row.score-scores[0].score),0);
    const evidence = words.map(word=>({word, weight:Math.log((1+(learned[scores[0].label].get(word)||0))/(totals[scores[0].label]+vocabulary.size))
      - Math.log((1+(learned[scores[1].label].get(word)||0))/(totals[scores[1].label]+vocabulary.size))}))
      .filter(row=>row.weight>0).sort((a,b)=>b.weight-a.weight).map(row=>row.word).slice(0,5);
    return {text:line,label:words.length?scores[0].label:'review',confidence:words.length?confidence:0,evidence};
  };
  return text.split(/\n+|(?<=[.!?])\s+/).map(line=>line.trim()).filter(Boolean).slice(0,100).map(scoreLine);
}
