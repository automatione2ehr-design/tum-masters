// Shared play counts, kept by the free Abacus counter service.
// A game page adds one play per visit. The home page shows the counts,
// keeps them fresh and puts the most played games first.
(()=>{
 const api='https://abacus.jasoncameron.dev/',space='arpitkarwasara-games'
 const game=path=>path.split('/')[1]
 const live=/(^|\.)arpitkarwasara\.in$/.test(location.hostname)
 const read=(store,key)=>{try{return store.getItem(key)}catch{return null}}
 const save=(store,key,value)=>{try{store.setItem(key,value)}catch{}}
 // Reloading in the same tab is still the same play.
 const hit=name=>{
  if(!live||read(sessionStorage,'played-'+name))return
  save(sessionStorage,'played-'+name,1)
  fetch(api+'hit/'+space+'/'+name,{keepalive:true,referrerPolicy:'no-referrer'}).catch(()=>{})
 }
 const here=game(location.pathname)
 if(here&&here!=='index.html')return hit(here)

 const list=document.querySelector('main ul'),cards=[...list.children].map(item=>{
  const link=item.querySelector('a'),label=document.createElement('b')
  label.className='plays';label.hidden=true;link.append(label)
  return {item,link,label,name:game(link.pathname),count:null}
 })
 let counts={}
 try{counts=JSON.parse(read(localStorage,'plays'))||{}}catch{}
 const show=()=>{
  for(const card of cards){
   const n=counts[card.name]
   if(!Number.isFinite(n))continue
   card.count=n;card.label.hidden=false
   card.label.textContent=n.toLocaleString('en')+(n===1?' play':' plays')
  }
 }
 // Games with equal counts keep the order they have in the page.
 const sort=()=>{
  const order=[...cards].sort((a,b)=>(b.count??-1)-(a.count??-1))
  if(order.some((card,i)=>list.children[i]!==card.item))list.append(...order.map(card=>card.item))
 }
 let busy=false
 const refresh=async reorder=>{
  if(busy)return
  busy=true
  await Promise.all(cards.map(async({name})=>{
   try{
    const reply=await fetch(api+'get/'+space+'/'+name,{cache:'no-store',referrerPolicy:'no-referrer'})
    if(reply.status===404)counts[name]??=0
    else if(reply.ok){const {value}=await reply.json();if(Number.isFinite(value))counts[name]=value}
   }catch{}
  }))
  busy=false;save(localStorage,'plays',JSON.stringify(counts));show()
  if(reorder)sort()
 }
 // The boxing page has a camera and may only contact this site, so its plays
 // are counted here when its card is opened.
 for(const {link,name} of cards)if(link.dataset.count==='click'){
  link.addEventListener('click',()=>hit(name))
  link.addEventListener('auxclick',e=>{if(e.button===1)hit(name)})
 }
 show();sort();refresh(true)
 // Coming back from a game updates the numbers and the order. While the page
 // stays open only the numbers change, so cards never move under the pointer.
 addEventListener('pageshow',e=>{if(e.persisted)refresh(true)})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh(true)})
 setInterval(()=>{if(!document.hidden)refresh(false)},30000)
})()
