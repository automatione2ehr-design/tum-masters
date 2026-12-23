// Reads the hook aloud with Kokoro, an open speech model that runs in the page.
// The weights come from a fixed npm release on jsDelivr. Every file is checked
// against its SHA-256 before use and kept in the browser cache.
const CDN='https://cdn.jsdelivr.net/npm/'
const parts=["a5579cd072fe7b9744888494d19db7ac3b38a1ddf75321891dec17077f62853f",
 "a8b547ebb95c310e4a9f80d933e8f512a987e2f0af9dfee1ab9f2d3a8c53a07f",
 "a13c29cca7ae59d0ee25ec4feba5cd8fe0bbcd5ac13ce6889e1f18d80128da59",
 "7fe410ff7341ef8d2ab09cf2ed53abbfdc65dd803846eb48f90ba60e5fd7485b",
 "31e91976b4dd4c99a789356391eccc5bf78eb02393b8f194e9199807ff683585",
 "897ad16a0b1ad0067852b3f67992b6cb874f96c4944ae688f45253db0d86d9df"].map((hash,i)=>['kokoro-q8-shards@1.0.0/kokoro-q8.part'+i+'.bin',hash])
const engine=['onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.wasm',"4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d"]
const VOCAB={";": 1,":": 2,",": 3,".": 4,"!": 5,"?": 6,"—": 9,"…": 10,'"': 11,"(": 12,")": 13,"“": 14,"”": 15," ": 16,"̃": 17,ʣ: 18,ʥ: 19,ʦ: 20,ʨ: 21,ᵝ: 22,"ꭧ": 23,A: 24,I: 25,O: 31,Q: 33,S: 35,T: 36,W: 39,Y: 41,ᵊ: 42,a: 43,b: 44,c: 45,d: 46,e: 47,f: 48,h: 50,i: 51,j: 52,k: 53,l: 54,m: 55,n: 56,o: 57,p: 58,q: 59,r: 60,s: 61,t: 62,u: 63,v: 64,w: 65,x: 66,y: 67,z: 68,ɑ: 69,ɐ: 70,ɒ: 71,æ: 72,β: 75,ɔ: 76,ɕ: 77,ç: 78,ɖ: 80,ð: 81,ʤ: 82,ə: 83,ɚ: 85,ɛ: 86,ɜ: 87,ɟ: 90,ɡ: 92,ɥ: 99,ɨ: 101,ɪ: 102,ʝ: 103,ɯ: 110,ɰ: 111,ŋ: 112,ɳ: 113,ɲ: 114,ɴ: 115,ø: 116,ɸ: 118,θ: 119,œ: 120,ɹ: 123,ɾ: 125,ɻ: 126,ʁ: 128,ɽ: 129,ʂ: 130,ʃ: 131,ʈ: 132,ʧ: 133,ʊ: 135,ʋ: 136,ʌ: 138,ɣ: 139,ɤ: 140,χ: 142,ʎ: 143,ʒ: 147,ʔ: 148,ˈ: 156,ˌ: 157,ː: 158,ʰ: 162,ʲ: 164,"↓": 169,"→": 171,"↗": 172,"↘": 173,ᵻ: 177,}
const here=file=>new URL('./vendor/'+file,import.meta.url).href
async function checked([path,hash]){
 const store=await window.caches?.open('everest-ski-voice').catch(()=>null)
 const good=async reply=>{const b=await reply.arrayBuffer(),d=new Uint8Array(await crypto.subtle.digest('SHA-256',b));return Array.from(d,v=>v.toString(16).padStart(2,'0')).join('')===hash&&b}
 const kept=await store?.match(CDN+path);if(kept){const b=await good(kept);if(b)return b;await store.delete(CDN+path)}
 const reply=await fetch(CDN+path);if(!reply.ok)throw Error('The voice did not download. Check your connection and try again.')
 const b=await good(reply);if(!b)throw Error('The voice download was damaged. Try again.')
 await store?.put(CDN+path,new Response(b)).catch(()=>{});return b
}
let ready
function load(progress){
 return ready??=(async()=>{
  const [ort,{phonemize}]=await Promise.all([import('./vendor/ort.wasm.min.mjs'),import('./vendor/phonemizer.js')]);let n=0
  const files=await Promise.all([engine,...parts].map(async f=>{const b=await checked(f);progress?.(++n/(parts.length+1));return b}))
  ort.env.wasm.numThreads=1;ort.env.wasm.wasmBinary=files[0];ort.env.wasm.wasmPaths={mjs:here('ort-wasm-simd-threaded.mjs')}
  const model=new Uint8Array(files.slice(1).reduce((s,b)=>s+b.byteLength,0));let at=0;for(const b of files.slice(1)){model.set(new Uint8Array(b),at);at+=b.byteLength}
  return {ort,phonemize,session:await ort.InferenceSession.create(model,{executionProviders:['wasm']})}
 })().catch(e=>{ready=null;throw e})
}
const styles=new Map(),done=new Map()
async function sounds(phonemize,text,british){
 // Capitals would be spelled out letter by letter.
 if(text===text.toUpperCase())text=text.toLowerCase()
 let out=''
 for(const piece of text.split(/([;:,.!?—…]+)/)){
  if(/^[;:,.!?—…]+$/.test(piece))out+=piece[0]+' ';else if(piece.trim())out+=(await phonemize(piece.trim(),british?'en':'en-us')).join(' ')
 }
 out=out.replace(/ʲ/g,'j').replace(/r/g,'ɹ').replace(/x/g,'k').replace(/ɬ/g,'l').trim();return /[.!?]$/.test(out)?out:out+'!'
}
// Returns mono samples at 24 kHz.
export async function speak(text,name,progress){
 const key=name+text;if(done.has(key))return done.get(key)
 const {ort,phonemize,session}=await load(progress)
 if(!styles.has(name)){const r=await fetch(here('voices/'+name+'.bin'));if(!r.ok)throw Error('The voice did not load. Try again.');styles.set(name,new Float32Array(await r.arrayBuffer()))}
 const ids=[...await sounds(phonemize,text,name[0]==='b')].map(c=>VOCAB[c]).filter(Boolean).slice(0,500),at=ids.length*256
 const out=await session.run({input_ids:new ort.Tensor('int64',BigInt64Array.from([0,...ids,0],BigInt),[1,ids.length+2]),style:new ort.Tensor('float32',styles.get(name).slice(at,at+256),[1,256]),speed:new ort.Tensor('float32',[1.05],[1])})
 const voice=trim(Object.values(out)[0].data,24000);done.set(key,voice);return voice
}
// Cut silence from both ends and bring speech to an even level.
export function trim(d,rate){
 let peak=0;for(const v of d)peak=Math.max(peak,Math.abs(v))
 if(peak<.003)throw Error('No voice was heard. Try again.')
 let a=0,b=d.length-1;while(Math.abs(d[a])<peak*.04)a++;while(Math.abs(d[b])<peak*.03)b--
 const out=Float32Array.from(d.subarray(Math.max(0,a-rate*.03|0),Math.min(d.length,b+rate*.12|0)),v=>v*.9/peak);return {data:out,rate,seconds:out.length/rate}
}
// The person's own voice, recorded in the page. Nothing is uploaded.
export async function record(limit=6){
 let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:true,autoGainControl:true}})}catch{throw Error('The microphone is blocked. Allow it in the browser and try again.')}
 const r=new MediaRecorder(stream),chunks=[];r.ondataavailable=e=>chunks.push(e.data)
 const result=new Promise((ok,no)=>{r.onstop=async()=>{stream.getTracks().forEach(t=>t.stop());try{const c=new OfflineAudioContext(1,1,48000),b=await c.decodeAudioData(await new Blob(chunks,{type:r.mimeType}).arrayBuffer());ok(trim(b.getChannelData(0),b.sampleRate))}catch(e){no(e)}}})
 r.start();const stop=()=>{if(r.state!=='inactive')r.stop()};setTimeout(stop,limit*1000);return {stop,result}
}
