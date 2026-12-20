const B=BABYLON,V=B.Vector3, vec=(...a)=>new V(...a)
export const width=z=>.18+14*Math.sin(Math.min(Math.max(z,0),56)*Math.PI/112)
export function build(scene,mat){
 let seed=1912
 const rand=()=> (seed=seed*16807%2147483647)/2147483647
 const data=new B.VertexData(),p=[],n=[],c=[],ix=[],cells=new Map()
 // Static triangle grid for the diver's swept path (0.08 m maximum substep).
 function triangle(a,b,d){
  const lo=V.Minimize(a,V.Minimize(b,d)),hi=V.Maximize(a,V.Maximize(b,d)),t=[a,b,d]
  for(let x=Math.floor(lo.x-0.4);x<=hi.x+.4;x++)
   for(let y=Math.floor(lo.y-.4);y<=hi.y+.4;y++)
    for(let z=Math.floor(lo.z-.4);z<=hi.z+.4;z++){
     const key=x*100000+y*1000+z
     if(!cells.has(key))cells.set(key,[])
     cells.get(key).push(t)
    }
 }
 function face(a,b,d,e,k,solid=false){
  // Rake the stem and lift the sheer toward the prow.
  function shape(v){
   if(v.z<0||v.z>24||Math.abs(v.x)>width(v.z)+2||v.y< -1)return v
   const f=(1-v.z/24)**2
   return vec(v.x,v.y+f*1.65*Math.max(0,v.y/18),v.z-f*v.y*.17)
  }
  a=shape(a);b=shape(b);d=shape(d);e=shape(e)
  const normal=V.Cross(b.subtract(a),d.subtract(a)).normalize(),i=p.length/3
  for(const v of [a,b,d,e]){
   p.push(v.x,v.y,v.z);n.push(...normal.asArray());c.push(k,0,0,1)
  }
  ix.push(i,i+1,i+2,i,i+2,i+3)
  if(solid){triangle(a,b,d);triangle(a,d,e)}
 }
 function box(x,y,z,w,h,l,k=1,solid=true,angle=0){
  const v=[]
  for(let j=0;j<8;j++){
   let a=(j&1?w:-w)/2,b=(j&4?l:-l)/2
   v.push(vec(x+a*Math.cos(angle)+b*Math.sin(angle),y+(j&2?h:-h)/2,z+b*Math.cos(angle)-a*Math.sin(angle)))
  }
  for(let s of ['0132','4576','0462','1573','0154','2376'])face(...[...s].map(i=>v[i]),k,solid)
 }
 function rod(a,b,r,k=1,end=r,solid=false,count=7){
  const dir=b.subtract(a).normalize(),u=V.Cross(dir,Math.abs(dir.y)>.9?V.Right():V.Up()).normalize(),v=V.Cross(dir,u)
  let A,C
  for(let i=0;i<=count;i++){
   const t=2*Math.PI*i/count,o=u.scale(Math.cos(t)).add(v.scale(Math.sin(t))),D=a.add(o.scale(r)),E=b.add(o.scale(end))
   if(i)face(A,C,E,D,k,solid)
   A=D;C=E
  }
 }
 function ring(o,u,v,r,t,k=2){
  let last
  for(let i=0;i<=20;i++){
   let a=i*Math.PI/10,q=o.add(u.scale(r*Math.cos(a))).add(v.scale(r*Math.sin(a)))
   if(i)rod(last,q,t,k,t,false,5)
   last=q
  }
 }
 function drip(o,h){
  const b=o.add(vec(rand()*.12-.06,-h,rand()*.08)),m=V.Lerp(o,b,.4)
  rod(o,m,.04+rand()*.1,3,.045,false,4);rod(m,b,.05,3,.005,false,4)
 }
 rod(vec(0,-1,0),vec(0,18,0),.23,2,.24,true)
 for(let j=0;j<45;j++)drip(vec(rand()*.35-.18,18,rand()*.5-.25),rand()*4)
 // Forecastle plates, hawse pipes, rail stanchions and exposed shell frames
 for(const s of [-1,1]){
  const side=(z,y,offset=0)=>vec(s*(width(z)+offset),y,z)
  for(let z=0;z<104;z+=2){
   const top=z<38?18:15
   const panel=(a,b,k=1)=>face(side(z,a),side(z+2,a),side(z+2,b),side(z,b),k,true)
   if(z>=28&&z<34){panel(-1,7);panel(12,top)}
   else panel(-1,top)
   for(let y of [3,7,12,top-.35,top])rod(side(z,y),side(z+2,y),.077,2)
   if(z<28||z>=34)rod(side(z,0),side(z,top),.045)
   if(z%4===0&&z!==28&&z!==32){
    for(let y of [5.4,13.55]){
     const tangent=side(z+2,y).subtract(side(z,y)).normalize(),o=side(z,y,.05)
     if(z<8||z===8&&y>10)continue
     ring(o,tangent,V.Up(),.32,.062)
     rod(o,o.add(vec(s*.018,0,0)),.3,0,0,false,18)
     drip(o.add(vec(0,-.3,0)),rand()*1.5)
    }
   }
   if(z<38||z>42&&z<98){
    const h=z>13&&z<24?.12:1.12
    rod(side(z,top),side(z,top+h),.052)
    for(let j=1;j<=3;j++)rod(side(z,top+h*j/3),side(z+2,top+h*j/3+rand()*.08),.035)
   }
   for(let i=0;i<23;i++)drip(side(z+rand()*2,i<16?top:12,.13),.14+rand()**3*3.1)
   if(z<28||z>34)for(let y of [5.4,9.4,13.55]){
    if(z<10||z%4===0&&y!==9.4)continue
    const o=side(z,y,.065),u=side(z+2,y).subtract(side(z,y)).normalize()
    ring(o,u,V.Up(),.26,.05);rod(o,o.add(vec(s*.025,0,0)),.25,0,0,false,14)
   }
   // Open vertical cargo access and stairwell
   for(let y of [7,12,15,18,21,24,27]){
    if(y>top&&(z<50||z>=100)||y===15&&z<38)continue
    const gap=(z>=28&&z<34&&y>=12)?3:(z>=64&&z<72&&y>=12)?(y===12?2:4):0
    face(vec(s*gap,y,z),side(z,y),side(z+2,y),vec(s*gap,y,z+2),y>=18?4:1,true)
   }
  }
  for(let i=0;i<45;i++){
   const z=28+rand()*6
   drip(side(z,12,.08),rand()*1.7)
   rod(side(z,7),side(z,7+rand(),rand()*.65),.14,2,0)
  }
  const a=side(6,15,.24),u=side(8,15).subtract(side(4,15)).normalize()
  ring(a,u,V.Up(),1.04,.23)
  rod(a,a.add(vec(.05*s,0,0)),1,0,0,false,20)
  const b=a.add(vec(s*.45,-2.7,-.4))
  rod(a,b,.22,2)
  for(let i of [-1,1]){
   const f=b.add(u.scale(i*1.25)).add(vec(0,.48,0))
   rod(b,f,.27,2,.19);rod(f,f.add(vec(0,.93,0)),.38,2,.02)
  }
  // Deck machinery and stud-link chain
  for(let z of [11,17,24,36,43,47]){
   const x=s*width(z)*.65,y=z<38?18:15
   box(x,y+.16,z,1.65,.32,1.95)
   for(let j of [-.48,.48]){
    rod(vec(x,y,z+j),vec(x,y+1.2,z+j),.32,2,.32,true,12)
    rod(vec(x,y+1.2,z+j),vec(x,y+1.34,z+j),.43,1,0,false,14)
   }
  }
  for(let i=0;i<37;i++)ring(vec(s*(1.2+i*.05),18.17,6+i*.34),V.Forward(),i%2?V.Up():V.Right(),.213,.055)
  for(let z=4;z<102;z+=4){
   if(z>=28&&z<=34)continue
   box(s*(width(z)-.52),9.5,z,.24,5,.24)
  }
  // Lower passage with open cabin doors
  for(let z=40;z<100;z+=6){
   box(s*3,9.5,z+2, .22,5,4,4)
   box(s*8.5,9.5,z,11,5,.18,4)
   for(let y of [7.5,9]){
    box(s*6,y,z+1.15,3,.25,1.6,4)
    box(s*6,y+.2,z+1.15,2.8,.22,1.5,5,false)
   }
   box(s*10,8,z+4,1.7,2,.72,4)
   for(let j=0;j<4;j++)box(s*10,7.35+j*.45,z+3.6,1.55,.39,.09,2,false)
  }
  for(let z=50;z<100;z+=3){
   box(s*13.6,21,z,.45,12,.45,5)
   for(let y=15;y<27;y+=3){
    box(s*13.6,y+.55,z+1.5,.35,1.1,3,5)
    box(s*13.6,y+2.75,z+1.5,.35,.5,3,5)
    drip(vec(s*13.9,y+2.5,z+1),rand())
   }
  }
  for(let x=0;x<14;x+=2){
   box(s*x,21,50,.22,12,.4,5)
   for(let y=15;y<27;y+=3){
    box(s*(x+1),y+.52,50,2,1.04,.35,5)
    box(s*(x+1),y+2.75,50,2,.5,.35,5)
    for(let j=0;j<5;j++)drip(vec(s*(x+rand()*2),y+2.5,49.8),rand()*2)
   }
  }
  // Empty grand staircase shaft with broken balustrade and radial dome ribs
  for(let y=15;y<=27;y+=3){
   for(let i=0;i<16;i++){
    if(i>5&&i<12)continue
    rod(vec(s*4,y,64+i/2),vec(s*4,y+1,64+i/2),.05,2)
    rod(vec(s*4,y+1,64+i/2),vec(s*4,y+1,64.5+i/2),.075,4)
   }
   for(let z=54;z<98;z+=6){
    box(s*7,y-1.5,z,.37,3,.37,5)
    box(s*7,y-.23,z,.85,.46,.85,2)
   }
  }
  for(let i=0;i<8;i++){
   const z=64+i
   rod(vec(4*s,27,z),vec(s*rand()*3,27+rand()*1.8,z),.07)
  }
  for(let z=54;z<94;z+=6){
   // dining tables, plates and overturned seats
   for(let x of [5,10]){
    rod(vec(s*x,15,z+2),vec(s*x,16,z+2),.13,2)
    box(s*x,16,z+2,2.2,.14,2.5,4)
    for(let i of [-1,1]){
     ring(vec(s*x,16.1,z+2+i*.75),V.Right(),V.Forward(),.21,.028,5)
     box(s*(x+1.45),15.53,z+2+i*.65,.65,.12,.65,4)
     box(s*(x+1.76),15.74,z+2+i*.65,.08,1.48,.65,4)
    }
   }
  }
 }
 // Collapsed bridge wings, lifeboat davits and vent coamings
 for(const side of [-1,1]){
  box(11*side,27.25,51,9,.45,4,2)
  for(let i=0;i<16;i++){
   const a=vec(side*(6+i*.6),27,49)
   rod(a,a.add(vec(rand(),rand()*2,rand())),.066,2)
   drip(a,rand()*3.5)
  }
  for(let z=55;z<95;z+=6){
   const foot=vec(side*12,27,z),elbow=foot.add(vec(side*1.2,rand()*3+.6,.4))
   rod(foot,elbow,.18,2,.11);rod(elbow,elbow.add(vec(side*1.4,.3,.4)),.11,2,.07)
   box(side*11,27.23,z,2,.46,2)
  }
 }
 for(let z of [59,84]){
  rod(vec(0,27,z),vec(0,28,z),3.3,2,3.3,true,24)
  rod(vec(0,27.1,z),vec(0,27.2,z),3.3,0,0,false,24)
  for(let i=0;i<28;i++){
   const a=vec(3.3*Math.cos(i),28,z+3.3*Math.sin(i))
   rod(a,a.add(vec(rand(),rand(),rand())),.1,2,.01)
  }
 }
 box(0,16.5,38,24,3,.18)
 box(0,9.5,14,10,5,.35)
 for(let z=16;z<40;z+=4){
  box(0,11.8,z,2*width(z),.4,.28)
  for(let i=0;i<24;i++)drip(vec((rand()-.5)*width(z)*2,11.7,z),rand())
 }
 for(let i=0;i<36;i++)box((rand()-.5)*11,7.55,17+rand()*9,1.45,1.1,1.43,4,true,rand())
 rod(vec(0,18,24),vec(-4,27.5,60),.64,2,.37,true,16)
 for(let i=0;i<170;i++)drip(vec(-i/43,18+i*.055,24+i*.21),rand())
 // Service pipes and snapped conduits over the accommodation passage.
 for(const x of [-2.4,-2.1,2.3]){
  for(let z=40;z<100;z+=3){
   const a=vec(x,11.6,z)
   rod(a,vec(x,11.6,z+3),.11,2)
   rod(a,vec(x,11.6,z+.15),.15,1)
   rod(a,vec(x,12,z),.06)
   drip(a,rand()*.95)
  }
 }
 for(let z=40;z<99;z+=6){
  for(const s of [-1,1]){
   for(let y of [7.3,7.6,10.8]){
    box(s*2.86,y,z+2,.12,.13,4,2,false)
   }
   box(s*2.86,9.3,z+.2,.16,4.6,.19,2,false)
   box(s*2.86,9.3,z+3.85,.16,4.6,.19,2,false)
   box(s*2.92,11.36,z+5,.23,1.28,2,4)
   for(let j=0;j<9;j++)drip(vec(s*2.8,10.75,z+4+rand()*2),rand())
   for(let i=0;i<4;i++){
    const a=vec(s*(2+rand()*10),18,z+rand()*4)
    if(z>=50&&(z<62||z>72))drip(a,rand()*1.5)
   }
  }
  if(z<63||z>72){
   let prev=vec(-2.25,11.6,z)
   const sag=.5+rand()*1.25
   for(let j=1;j<=16;j++){
    const next=vec(-2.25+j*4.5/16,11.6-sag*Math.sin(j*Math.PI/16),z+j*.074)
    rod(prev,next,.029,2);prev=next
   }
   box(0,11.84,z,5.9,.32,.26,2)
   for(let j=0;j<15;j++)drip(vec(rand()*5-2.5,11.7,z),rand())
  }
 }
 for(let i=0;i<230;i++){
  const x=rand()*27-13.5,y=[7,12,15,18,21,24,27][i%7],z=y<=15?103.8:99.8
  rod(vec(x,y,z),vec(x+rand()*6-3,y+rand()*6-3,z+rand()*12),rand()*.6,1,.05,true,4)
 }
 const bed=(x,z)=>vec(x,-.95+.38*Math.sin(x*.35+z*.21)+.3*Math.cos(z*.44)+rand()*.12,z)
 for(let x=-96;x<96;x+=3)for(let z=-87;z<186;z+=3)
  face(bed(x,z),bed(x+3,z),bed(x+3,z+3),bed(x,z+3),6)
 for(let i=0;i<1100;i++){
  let x=rand()*100-50,z=rand()*155-30
  box(x,-.76,z,rand()*1.4,rand()*1.6,rand()*3,rand()<.6?6:1,false,rand()*6)
 }
 data.positions=p;data.normals=n;data.colors=c;data.indices=ix
 const mesh=new B.Mesh('Atlantic',scene)
 data.applyToMesh(mesh);mesh.material=mat;mesh.isPickable=false;mesh.freezeWorldMatrix()
 const closest=V.Zero()
 // Traverse the same solid triangles for weapon and sight occlusion.
 function trace(origin,direction,range){
  const ray=new B.Ray(origin,direction,range)
  let prev,nearest=range
  for(let d=0;d<=nearest+.25;d+=.25){
   const q=origin.add(direction.scale(d))
   const key=Math.floor(q.x)*100000+Math.floor(q.y)*1000+Math.floor(q.z)
   if(key===prev)continue
   prev=key
   const list=cells.get(key)
   if(list)for(const t of list){
    const hit=ray.intersectsTriangle(...t)
    if(hit&&hit.distance>0&&hit.distance<nearest)nearest=hit.distance
   }
  }
  return nearest
 }
 return Object.assign((pos,velocity)=>{
  const list=cells.get(Math.floor(pos.x)*100000+Math.floor(pos.y)*1000+Math.floor(pos.z))
  if(!list)return
  for(const [a,b,c] of list){
   const d=V.ProjectOnTriangleToRef(pos,a,b,c,closest)
   if(d<.36){
    const normal=pos.subtract(closest).normalize()
    pos.addInPlace(normal.scale(.36-d))
    velocity.subtractInPlace(normal.scale(Math.min(0,V.Dot(normal,velocity))))
   }
  }
 },{trace})
}
