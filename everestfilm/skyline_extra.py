WIND=Vector((math.sin(math.radians(128)),math.cos(math.radians(128)),0));SPEED=38.
top_=Vector((60,100,8849))
DRIFT=[]
def box(name,centre,size,rot,f):
    x,y,z=[v/2 for v in size];m=bpy.data.meshes.new(name)
    m.from_pydata([(a*x,b*y,c*z) for c in(-1,1) for b in(-1,1) for a in(-1,1)],[],[(0,2,3,1),(4,5,7,6),(0,1,5,4),(2,6,7,3),(0,4,6,2),(1,3,7,5)])
    o=bpy.data.objects.new(name,m);o.location=centre;o.rotation_euler=(0,0,rot);scene.collection.objects.link(o);m.materials.append(mat(name,f,True));return o
def moving(n,v,speed):
    """Subtract the wind, so the pattern travels. The number is keyed over the shot."""
    t=n.node('Value');t.node.label='seconds';DRIFT.append(t.node)
    return n.node('CombineXYZ',X=n.sub(n.split(v)[0],n.mul(t,speed)),Y=n.split(v)[1],Z=n.split(v)[2]),t
def plume(n):
    p=n.node('TexCoord','Object');u,v,h=n.split(p);u=n.add(u,1300.)       # metres downwind of the summit
    q,t=moving(n,p,SPEED);k=n.math('DIVIDE',n.math('MAXIMUM',u,0.),2600.)
    roll=n.noise(n.node('CombineXYZ',X=n.mul(n.split(q)[0],.5),Y=v,Z=n.sub(h,n.mul(t,1.5))),1/230,3.,.5)
    # A ragged sheet torn off the lee ridge: a hard upper edge near the summit,
    # hanging lower and fraying as it goes.
    mid=n.add(n.mul(n.math('SINE',n.mul(k,3.0)),60.),n.mul(n.sub(roll,.5),n.mul(k,900.)),-70.,n.mul(k,-60.))
    wide=n.add(70.,n.mul(n.math('POWER',k,.8),210.));flat=n.add(45.,n.mul(k,170.))
    a=n.math('DIVIDE',n.sub(h,mid),wide);b=n.math('DIVIDE',n.add(v,n.mul(n.sub(roll,.5),n.mul(k,-500.))),flat)
    body=n.step(.25,1.,n.math('SQRT',n.add(n.mul(a,a),n.mul(b,b))),1.,0.)
    # Shear: streaks lean back with height, the way wind draws them out.
    lean=n.node('CombineXYZ',X=n.add(n.mul(n.split(q)[0],.17),n.mul(h,-.12)),Y=n.mul(v,.8),Z=h)
    puff=n.node('TexNoise',Vector=lean,Scale=1/75,Detail=9.,Roughness=.66,Distortion=1.1)
    gust=n.noise(n.node('CombineXYZ',X=n.split(q)[0],Y=0.,Z=n.mul(h,.4)),1/260,3.)
    d=n.mul(n.step(.47,.80,n.add(puff,n.mul(n.sub(body,.5),.30))),n.step(0.,.25,body),n.step(.34,.62,gust,.05,1.),n.step(-50.,40.,u),n.math('POWER',n.math('MAXIMUM',n.sub(1.,k),0.),1.2),2.9)
    # Light bounces hundreds of times inside bright snow dust. The glow stands
    # in for the bounces past the first few, which would take far too long.
    return n.node('VolumePrincipled',Color=(.99,.99,1),Density=n.mul(d,.034),Anisotropy=.1,Emission_Color=(1,.60,.40) if SUNSET else (.93,.86,.84),Emission_Strength=n.mul(d,.034*(.13 if SUNSET else .17)))
box('Summit plume',top_+WIND*1300+Vector((0,0,60)),(2700,1500,900),math.atan2(WIND.y,WIND.x),plume)
small=bpy.data.objects.new('Lhotse plume',bpy.data.objects['Summit plume'].data);small.scale=(.5,.5,.42);small.rotation_euler=(0,0,math.atan2(WIND.y,WIND.x));small.location=Vector((740,-2900,8495))+WIND*650+Vector((0,0,28));scene.collection.objects.link(small)
def cloud(name,centre,size,base,top,seed,thick,cover,scale):
    """Patchy cloud between two heights, thinning toward the edge of its box."""
    def f(n):
        p=n.node('TexCoord','Object');q,t=moving(n,p,4.);x,y,z=n.split(p);q=n.node('Mapping',Vector=q,Location=(seed*5000.,seed*900.,0))
        big=n.noise(n.node('Mapping',Vector=q,Scale=(1,1,.5)),1/(scale*4.2),3.,.5);puff=n.node('TexNoise',Vector=q,Scale=1/scale,Detail=8.,Roughness=.60,Distortion=.35)
        h=n.math('DIVIDE',n.add(z,size[2]/2),size[2])                      # 0 at the floor of the box, 1 at its top
        shape=n.sub(n.add(n.mul(big,1.25),n.mul(n.sub(puff,.5),1.0)),n.add(cover,n.mul(n.math('POWER',n.math('MAXIMUM',h,0.),1.5),.42)))
        edge=n.mul(n.step(size[0]*.36,size[0]/2,n.math('ABSOLUTE',x),1.,0.),n.step(size[1]*.36,size[1]/2,n.math('ABSOLUTE',y),1.,0.),n.step(0.,.10,h),n.step(.86,1.,h,1.,0.))
        d=n.mul(n.step(0.,.20,shape),edge,thick)
        return n.node('VolumePrincipled',Color=(.985,.987,1),Density=d,Anisotropy=.15,Emission_Color=(.66,.56,.80) if SUNSET else (.86,.84,.90),Emission_Strength=n.mul(d,.085 if SUNSET else .27))
    box(name,(centre[0],centre[1],(base+top)/2),(size[0],size[1],top-base),0,f)
if 'nocloud' not in opt:
    cloud('Valley mist',(-8500,-13500),(17000,15000,1100),4000,5250,1,.0022,.64,640)
    cloud('Cloud on the Nuptse wall',(-2500,-8200),(15000,5200,1300),5350,6750,2,.0070,.68,430)
    cloud('Cloud sea to the south',(-6000,-31500),(62000,17000,1500),3000,4500,3,.0060,.52,1500)
scene.cycles.volume_bounces=3
if hasattr(scene.cycles,'volume_step_rate'):scene.cycles.volume_step_rate=1.

FPS=24;bpy.context.preferences.edit.keyframe_new_interpolation_type='LINEAR';scene.render.fps=FPS
def camera(name,fov):
    c=bpy.data.cameras.new(name);o=bpy.data.objects.new(name,c);scene.collection.objects.link(o);c.clip_start,c.clip_end=5,250000;c.angle=math.radians(fov);o.rotation_mode='QUATERNION';return o
def shake(t):return Vector((math.sin(1.7*t)+.4*math.sin(4.1*t+1),0,.7*math.sin(2.2*t+.6)+.3*math.sin(5.3*t)))
def key(o,f,at,aim):
    o.location=at;o.rotation_quaternion=(aim-at).to_track_quat('-Z','Y');o.keyframe_insert('location',frame=f);o.keyframe_insert('rotation_quaternion',frame=f)
# 1: four seconds in toward Ama Dablam, with the Everest wall behind.
fly=camera('camera flight',47)
for f in range(0,98):
    t=(f-1)/FPS;key(fly,f,Vector((-13250,-21300,6640))+Vector((70,190,24))*t+shake(t)*.4,Vector((-3500,-4000,6900))+Vector((60,0,8))*t+shake(t)*3)
# 2: eight seconds turning along the skyline, Cho Oyu to Makalu.
pan=camera('camera sweep',44)
for f in range(0,194):
    t=(f-1)/FPS;k=min(1,max(0,t/7.96));k=k*k*(3-2*k)*.6+k*.4;a=math.radians(-9+101*k);at=Vector((-21500,-1500,7250))+Vector((60,8,6))*t
    key(pan,f,at,at+Vector((math.sin(a),math.cos(a),-.035-.015*math.sin(math.pi*k)))*20000+shake(t)*3)
# 3: everything at once.
allround=camera('camera 360',50);allround.location=(-10000,-6500,7500);allround.rotation_mode='XYZ';allround.rotation_euler=(math.pi/2,0,math.radians(-80));pc=allround.data;pc.type='PANO'
owner=pc if hasattr(pc,'panorama_type') else pc.cycles
owner.panorama_type='EQUIRECTANGULAR';owner.latitude_min,owner.latitude_max=math.radians(-24),math.radians(26);owner.longitude_min,owner.longitude_max=-math.pi,math.pi
for v in DRIFT:
    for f in(0,193):v.outputs[0].default_value=20+(f-1)/FPS;v.outputs[0].keyframe_insert('default_value',frame=f)
scene.frame_start,scene.frame_end=1,96;VIEW=opt.get('view','fly');bpy.data.objects.remove(C);scene.camera={'fly':fly,'pan':pan,'all':allround}[VIEW]
scene.frame_set(int(opt.get('frame',1)))
