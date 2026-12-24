import bpy,sys,math,os,numpy as np
S=os.path.dirname(os.path.abspath(__file__))+'/';sys.path.insert(0,S)
from common import *
import nodes;from nodes import Nodes
from mathutils import Vector
from PIL import Image
opt=dict(a.split('=') for a in sys.argv if '=' in a)
SUN_AZ,SUN_EL=float(opt.get('az',238)),float(opt.get('el',9.5))
LEVEL=.075
SUNSET='sunset' in opt
if SUNSET:SUN_AZ,SUN_EL=float(opt.get('az',242)),float(opt.get('el',2.6))
bpy.ops.wm.read_factory_settings(use_empty=True);scene=bpy.context.scene;scene.name='Skyline'
os.makedirs(S+'tex',exist_ok=True)
def picture(name,a,bits=8):
    p=S+f'tex/{name}.png';Image.fromarray((np.clip(a,0,1)*255+.5).astype('u1')).save(p);i=bpy.data.images.load(p);i.colorspace_settings.name='Non-Color';nodes.images[name]=i
def terrain(name,x,y,z,keep):
    if 'bake' in opt and name!={'Everest':'Everest, Lhotse, Nuptse','AmaDablam':'Ama Dablam and Khumbu valley','Peaks':'All peaks within 30 km','Gokyo':'Gokyo','Distant':'Distant ranges','Horizon':'Horizon'}[opt['bake']]:
        o=bpy.data.objects.new(name,bpy.data.meshes.new(name));return o      # baking: load one piece at a time
    H,W=z.shape
    i=np.arange(H*W,dtype='i4').reshape(H,W);q=np.stack([i[1:,:-1],i[1:,1:],i[:-1,1:],i[:-1,:-1]],-1)[keep]
    used=np.zeros(H*W,bool);used[q]=True;new=np.cumsum(used,dtype='i4')-1;q=new[q].ravel()
    X,Y=np.meshgrid(np.round(x),np.round(y));co=np.stack([X,Y,np.round(z*{'All peaks within 30 km':4,'Distant ranges':2,'Horizon':1}.get(name,8))/{'All peaks within 30 km':4,'Distant ranges':2,'Horizon':1}.get(name,8)],-1).reshape(-1,3)[used].astype('f4')
    m=bpy.data.meshes.new(name);m.vertices.add(len(co));m.vertices.foreach_set('co',co.ravel());m.loops.add(len(q));m.loops.foreach_set('vertex_index',q);m.polygons.add(len(q)//4);m.polygons.foreach_set('loop_start',np.arange(0,len(q),4,dtype='i4'));m.update(calc_edges=True);m.shade_smooth()
    o=bpy.data.objects.new(name,m);scene.collection.objects.link(o);print(name,len(co),'verts',flush=True);return o
def mat(name,f,volume=False):
    m=bpy.data.materials.new(name);m.use_nodes=True;n=Nodes(m.node_tree);n.put(n.tree.nodes.new('ShaderNodeOutputMaterial').inputs[1 if volume else 0],f(n));return m

def haze(n,shader):
    """Air between lens and mountain: thicker low down, bluer where thin."""
    if "bake" in opt:return shader                    # Unreal draws its own air
    cam=n.tree.nodes.new('ShaderNodeCameraData').outputs['View Distance'];z=n.split(n.node('NewGeometry'))[2]
    low=n.step(4300.,8600.,z,1.,0.)
    tau=n.mul(cam,n.add(.0000058,n.mul(low,low,.000034)))
    v=n.sub(1.,n.math('EXPONENT',n.mul(tau,-1.)))
    col=n.mix(low,(.78,.44,.46),(.27,.28,.47)) if SUNSET else n.mix(low,(.30,.40,.60),(.42,.43,.55))
    return n.node('MixShader',i0=v,i1=shader,i2=n.node('Emission',Color=col,Strength=.20 if SUNSET else .42))
def mountain(tag,x,y,fine):
    x0,x1,y0,y1=x[0],x[-1],y[-1],y[0];r=(x[1]-x[0])/2
    def f(n):
        p=n.node('NewGeometry');px,py,pz=n.split(p);uv=n.vec(n.math('DIVIDE',n.sub(px,x0-r),x1-x0+2*r),n.math('DIVIDE',n.sub(py,y0-r),y1-y0+2*r))
        up=n.split(n.node('NewGeometry','True Normal'))[2]
        img=n.node('TexImage',settings={'image':nodes.images[tag],'interpolation':'Cubic','extension':'EXTEND'},Vector=uv);sn,tone,warm=n.split(img,True)[:3];sn=n.mul(n.sub(sn,.1),1.25)
        big=n.noise(p,1/210,6.,.6);mid=n.noise(p,1/28,7.,.62);small=n.noise(p,1/3.5,6.,.6)
        dip=n.add(pz,n.mul(py,.19975),n.mul(px,.0727),n.mul(n.math('DIVIDE',n.add(n.mul(px,px),n.mul(py,py)),2*R),1.));s=n.add(dip,n.mul(n.sub(big,.5),150.),n.mul(n.sub(mid,.5),40.))
        streak=n.noise(n.node('Mapping',Vector=p,Scale=(1,1,.12)),1/34,6.,.62)
        # Beds: thin layers seen edge-on across every face.
        beds=n.node('TexNoise',settings={'noise_dimensions':'1D'},W=n.mul(s,1/26),Detail=7.,Roughness=.68)
        # Rock by height in the pile: grey limestone, the Yellow Band, dark schist, pale granite.
        schist=n.mix(beds,(.034,.030,.029),(.120,.103,.090))
        lime=n.mix(beds,(.060,.056,.054),(.185,.172,.160));yellow=n.mix(beds,(.135,.100,.064),(.300,.232,.152));gran=n.mix(beds,(.055,.050,.047),(.215,.196,.178))
        rock=n.mix(n.step(7000.,7500.,n.add(s,n.mul(n.sub(big,.5),500.))),gran,schist)
        rock=n.mix(n.step(8160.,8260.,s),rock,yellow);rock=n.mix(n.step(8390.,8480.,s),rock,lime)
        layer=n.noise(n.node('CombineXYZ',X=n.mul(px,.12),Y=n.mul(py,.12),Z=n.add(s,n.mul(n.sub(mid,.5),60.))),1/330,4.,.5)
        rock=n.mix(n.mul(n.step(.50,.58,layer),.75),rock,(.052,.049,.050));rock=n.mix(n.mul(n.step(.34,.43,layer,1.,0.),.70),rock,(.31,.285,.255))
        rust=n.noise(p,1/480,5.,.6);rock=n.mix(n.mul(n.step(.56,.70,rust),.45),rock,(.21,.125,.075))
        rock=n.mix(n.mul(n.step(.42,.68,streak),.62),rock,n.mix(.5,rock,(.03,.027,.026)))
        # Below the high faces, use the colour the satellite saw: moraine, scree, scrub and forest.
        seen=n.node('Gamma',Color=n.node('TexImage',settings={'image':nodes.images[tag+' colour'],'interpolation':'Cubic','extension':'EXTEND'},Vector=uv),Gamma=2.)
        seen=n.node('HueSaturation',Color=seen,Saturation=1.45,Value=1.05)
        stones=n.node('TexVoronoi',Vector=p,Scale=1/6.5);patchy=n.noise(p,1/70,7.,.65)
        seen=n.mix(1.,seen,n.mix(patchy,(.45,.45,.45),(1.55,1.55,1.55)),'MULTIPLY')
        # Juniper and dwarf rhododendron: dark clumps on gentle ground below about 4,700 m.
        bush=n.mul(n.step(.52,.60,n.noise(p,1/19,4.,.7)),n.step(4350.,4800.,n.add(pz,n.mul(n.sub(big,.5),400.)),1.,0.),n.step(.62,.80,up),.72)
        seen=n.mix(bush,seen,(.030,.036,.018))
        rock=n.mix(n.step(4900.,5900.,n.add(pz,n.mul(n.sub(big,.5),700.))),seen,n.mix(.15,rock,seen))
        rock=n.mix(1.,rock,n.mix(tone,(.6,.6,.6),(1.4,1.4,1.4)),'MULTIPLY')
        # Snow edge, broken up below the size the satellite can see.
        edge=n.add(sn,n.mul(n.sub(mid,.5),.95),n.mul(n.sub(small,.5),.85),n.mul(n.sub(streak,.5),-.45),n.mul(n.sub(up,.55),.35))
        cover=n.step(.47,.55,edge)
        dust=n.mul(n.step(.50,.72,n.add(n.noise(p,1/9,6.,.7),n.mul(n.sub(up,.5),.5))),.5)      # powder caught on ledges
        cover=n.math('MAXIMUM',cover,n.mul(dust,n.step(.05,.5,sn,.35,1.)))
        rb=n.bump(small,1.9,1.,n.bump(stones,1.6,.55,n.bump(mid,10.,1.,n.bump(beds,5.,1.))))
        rs=n.node('BsdfPrincipled',Base_Color=rock,Roughness=.88,Specular_IOR_Level=.25,Normal=rb)
        drift=n.noise(n.node('Mapping',Vector=p,Scale=(1.,.35,1.),Rotation=(0,0,.3)),1/16,6.,.5)
        crust=n.noise(n.node('Mapping',Vector=p,Scale=(1.,1.,.22)),1/45,8.,.66)
        sb=n.bump(small,.45,.8,n.bump(drift,3.0,.8,n.bump(crust,7.,.75)))
        clean=n.mix(n.mul(n.step(.35,.7,big),.5),(.84,.86,.885),(.70,.735,.78))
        ss=n.node('BsdfPrincipled',Base_Color=clean,Roughness=.55,IOR=1.31,Specular_IOR_Level=.35,Normal=sb)
        return haze(n,n.node('MixShader',i0=cover,i1=rs,i2=ss))
    return f
boxes=[]
INNER=[(-7600,4400,-6200,4000),(-17400,-1000,-21300,-7400),(-29000,-12400,-3500,15000)]
for tag in('ring','gokyo','ama','everest'):
    d=np.load(S+tag+'.npz');x,y,z=d['x'],d['y'],d['z'];rc=d['rc'];b=z+(x[None]**2+y[:,None]**2)/(2*R)
    from scipy.ndimage import gaussian_filter as G
    picture(tag,np.stack([np.clip(d['snow']*.8+.1,0,1),np.clip(rc.mean(-1)*0+.5+.5*(rc[...,0]-1)*2,0,1),np.clip(rc[...,2]*.5,0,1)],-1))
    keep=np.ones((len(y)-1,len(x)-1),bool)
    picture(tag+' colour',np.sqrt(d['rgb']))
    if tag=='ring':
        for a_,b_,c_,d_ in INNER:keep&=~((x[None,:-1]>a_+80)&(x[None,1:]<b_-80)&(y[1:,None]>c_+80)&(y[:-1,None]<d_-80))
    terrain({'ring':'All peaks within 30 km','ama':'Ama Dablam and Khumbu valley','gokyo':'Gokyo','everest':'Everest, Lhotse, Nuptse'}[tag],x,y,z,keep).data.materials.append(mat(tag,mountain(tag,x,y,tag=='hero')))
    boxes.append((x[0],x[-1],y[-1],y[0]))
z,_=fix(load('far_dem'),44000,40);k=2;z=z[::k,::k];x=-44000+20+np.arange(z.shape[1])*40*k;y=44000-20-np.arange(z.shape[0])*40*k
X,Y=np.meshgrid(x,y);z=z-(X*X+Y*Y)/(2*R)
g,sw=[load('far_'+b)[::k,::k]/1e4 for b in('B03','B11')];rr,bb=[load('far_'+b)[::k,::k]/1e4 for b in('B04','B02')]
nd=(g-sw)/(g+sw+1e-4);sn=np.clip((nd-.3)/.3,0,1);col=np.stack([rr,g,bb],-1)*.95
picture('far',np.concatenate([np.sqrt(np.clip(col,0,1)),sn[...,None]],-1));nodes.images['far'].alpha_mode='CHANNEL_PACKED'
keep=np.ones((len(y)-1,len(x)-1),bool)
for a,b,c,d in boxes:keep&=~((x[None,:-1]>a+90)&(x[None,1:]<b-90)&(y[1:,None]>c+90)&(y[:-1,None]<d-90))
def distant(n):
    p=n.node('NewGeometry');px,py,_=n.split(p);uv=n.vec(n.math('DIVIDE',n.add(px,44020),88000.),n.math('DIVIDE',n.add(py,43980.),88000.))
    i=n.node('TexImage',settings={'image':nodes.images['far'],'interpolation':'Cubic','extension':'EXTEND'},Vector=uv);c=n.node('Gamma',Color=i,Gamma=2.)
    nz=n.noise(p,1/300,8.,.62);cover=n.step(.35,.65,n.add(i.node.outputs[1],n.mul(n.sub(nz,.5),.9)))
    c=n.mix(1.,n.mix(cover,n.mix(.35,c,(.12,.10,.085)),(.86,.88,.91)),n.mix(nz,(.75,.75,.75),(1.2,1.2,1.2)),'MULTIPLY')
    return haze(n,n.node('BsdfPrincipled',Base_Color=c,Roughness=.9,Specular_IOR_Level=.2,Normal=n.bump(nz,45.,.9)))
terrain('Distant ranges',x,y,z,keep).data.materials.append(mat('far',distant))

# The horizon, 45 to 125 km away: Kangchenjunga, Shishapangma, the Tibetan plateau.
z=load('horizon_dem');z,_=fix(z,125000,250);x=-125000+125+np.arange(z.shape[1])*250.;y=125000-125-np.arange(z.shape[0])*250.;X,Y=np.meshgrid(x,y);ok=z>50;z=z-(X*X+Y*Y)/(2*R)
keep=ok[1:,1:]&ok[:-1,:-1]&ok[1:,:-1]&ok[:-1,1:]&~((x[None,:-1]>-43700)&(x[None,1:]<43700)&(y[1:,None]>-43700)&(y[:-1,None]<43700))
def horizon(n):
    p=n.node('NewGeometry');px,py,pz=n.split(p);alt=n.add(pz,n.mul(n.add(n.mul(px,px),n.mul(py,py)),1/(2*R)));nz=n.noise(p,1/900,9.,.65);up=n.split(n.node('NewGeometry','Normal'))[2]
    dry=n.step(-20000.,30000.,py);ground=n.mix(dry,n.mix(n.step(3300.,4300.,alt),(.035,.05,.022),(.13,.10,.07)),(.21,.165,.12))
    cov=n.step(-250.,250.,n.add(n.sub(alt,n.add(5450.,n.mul(dry,500.))),n.mul(n.sub(nz,.5),1500.),n.mul(n.sub(up,.8),900.)))
    return haze(n,n.node('BsdfPrincipled',Base_Color=n.mix(cov,ground,(.80,.83,.87)),Roughness=.9,Specular_IOR_Level=.2,Normal=n.bump(nz,120.,.9)))
terrain('Horizon',x,y,z,keep).data.materials.append(mat('horizon',horizon))

if 'bake' in opt:
    exec(open(S+'unreal_bake.py').read());sys.exit()

# ---- sun and sky, from measured values at this height ----
A,B=math.radians(SUN_AZ),math.radians(SUN_EL);sund=Vector((math.sin(A)*math.cos(B),math.cos(A)*math.cos(B),math.sin(B)))
w=scene.world=bpy.data.worlds.new('sky');w.use_nodes=True;n=Nodes(w.node_tree);vx,vy,vz=n.split(n.node('TexCoord','Generated'))
sky=n.tree.nodes.new('ShaderNodeTexSky');sky.sky_type='MULTIPLE_SCATTERING';sky.sun_disc=False;sky.altitude=8500;sky.sun_elevation,sky.sun_rotation=B,A
n.put(sky.inputs[0],n.vec(vx,vy,n.math('MAXIMUM',vz,.002)))
pl=n.math('DIVIDE',1.,n.math('MAXIMUM',n.add(vz,.06),.03));cv=n.vec(n.add(n.mul(vx,pl,.30),n.mul(vy,pl,.10)),n.add(n.mul(vy,pl,1.0),n.mul(vx,pl,-.22)))
warp=n.noise(cv,.9,3.);cir=n.noise(n.vec(n.add(n.split(cv)[0],n.mul(warp,.8)),n.add(n.split(cv)[1],n.mul(warp,1.1))),1.7,12.,.60)
veil=n.mul(n.step(.50,.80,cir),n.step(.03,.20,vz),.42)
low=n.step(0.,.22,vz,1.,0.);c=n.mix(1.,sky.outputs[0],n.mix(low,(1,1,1),(1.75,.86,.88) if SUNSET else (1.10,.93,.98)),'MULTIPLY');c=n.mix(veil,c,(8.6,3.1,2.0) if SUNSET else (8.5,6.9,5.9))
n.put(n.tree.nodes.new('ShaderNodeOutputWorld').inputs[0],n.node('Background',Color=c,Strength=LEVEL))
l=bpy.data.lights.new('sun','SUN');l.angle=math.radians(.53);l.energy,l.color=(112*LEVEL,(1,.43,.085)) if SUNSET else (138*LEVEL,(1,.77,.53));L=bpy.data.objects.new('sun',l);L.rotation_euler=sund.to_track_quat('Z','Y').to_euler();scene.collection.objects.link(L)
# ---- camera ----
cam=bpy.data.cameras.new('camera');C=bpy.data.objects.new('camera',cam);scene.collection.objects.link(C);scene.camera=C;cam.clip_start,cam.clip_end=5,250000
C.location=eval(opt.get('cam','(-13000,-20900,6700)'));tgt=Vector(eval(opt.get('to','(-3300,-4000,6950)')));cam.angle=math.radians(float(opt.get('fov',56)));C.rotation_euler=(tgt-C.location).to_track_quat('-Z','Y').to_euler()
exec(open(S+'skyline_extra.py').read()) if os.path.exists(S+'skyline_extra.py') else None
scene.render.engine='CYCLES';cy=scene.cycles;cy.samples=int(opt.get('spp',24));cy.adaptive_threshold=.01;cy.use_denoising=True;cy.max_bounces=6;cy.diffuse_bounces=3;cy.sample_clamp_indirect=8
scene.render.resolution_x,scene.render.resolution_y=(8192,1138) if VIEW=='all' else (1920,1080);scene.render.resolution_percentage=int(opt.get('pct',50))
scene.view_settings.view_transform='AgX';scene.view_settings.look=opt.get('look','AgX - Punchy');scene.view_settings.exposure=float(opt.get('ev',.85 if SUNSET else .58))
if 'crop' in opt:
    rr_=scene.render;rr_.use_border=rr_.use_crop_to_border=True;rr_.border_min_x,rr_.border_min_y,rr_.border_max_x,rr_.border_max_y=eval(opt['crop'])
out=opt.get('out',S+'r1.png');scene.render.filepath=out
if 'save' in opt:
    exec(open(S+'skyline_deliver.py').read())
    if 0:pass
if 'save' in opt:bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=opt['save'],compress=True)
if 'looks' in opt:
    for i,(k,e) in enumerate((('AgX - Medium High Contrast',-.25),('AgX - Punchy',-.1),('AgX - High Contrast',-.1))):
        scene.view_settings.look=k;scene.view_settings.exposure=e;scene.render.filepath=S+f'look{i}.png'
        if i==0:bpy.ops.render.render()
        bpy.data.images['Render Result'].save_render(scene.render.filepath,scene=scene)
elif 'norender' not in opt:bpy.ops.render.render(write_still=True)
