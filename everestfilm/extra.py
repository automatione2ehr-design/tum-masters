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
    return n.node('VolumePrincipled',Color=(.99,.99,1),Density=n.mul(d,.034),Anisotropy=.1,Emission_Color=(.93,.86,.84),Emission_Strength=n.mul(d,.034*.17))
box('Summit plume',top_+WIND*1300+Vector((0,0,60)),(2700,1500,900),math.atan2(WIND.y,WIND.x),plume)
small=bpy.data.objects.new('Lhotse plume',bpy.data.objects['Summit plume'].data);small.scale=(.5,.5,.42);small.rotation_euler=(0,0,math.atan2(WIND.y,WIND.x));small.location=Vector((740,-2900,8495))+WIND*650+Vector((0,0,28));scene.collection.objects.link(small)
def bank(n):
    p=n.node('TexCoord','Object');q,t=moving(n,p,7.);x,y,z=n.split(p)
    big=n.noise(q,1/2300,3.,.5);lump=n.node('TexNoise',Vector=q,Scale=1/640,Detail=7.,Roughness=.58)
    crown=n.add(-350.,n.mul(n.sub(big,.42),2600.),n.mul(n.sub(lump,.5),900.))
    d=n.step(-60.,160.,n.sub(crown,z));edge=n.mul(n.step(5200.,3900.,n.math('ABSOLUTE',x)),n.step(8200.,6500.,n.math('ABSOLUTE',y)))
    return n.node('VolumePrincipled',Color=(.98,.985,1),Density=n.mul(d,edge,.012),Anisotropy=.1,Emission_Color=(.84,.83,.90),Emission_Strength=n.mul(d,edge,.012*.15))
if 'nocloud' not in opt:box('Cloud beyond the South Col',(10800,-4200,6250),(10600,16600,1700),0,bank)
scene.cycles.volume_bounces=3
if hasattr(scene.cycles,'volume_step_rate'):scene.cycles.volume_step_rate=1.

# ---- the flight: 4 seconds, 24 fps ----
FPS,LAST=24,96;bpy.context.preferences.edit.keyframe_new_interpolation_type='LINEAR'
scene.frame_start,scene.frame_end,scene.render.fps=1,LAST,FPS
tall=bpy.data.cameras.new('camera vertical');T=bpy.data.objects.new('camera vertical',tall);scene.collection.objects.link(T);tall.clip_start,tall.clip_end=5,250000
tall.sensor_fit='VERTICAL';tall.angle=math.radians(47)
FLY=Vector((135,-215,42));START=C.location-FLY*2      # metres a second. Slower looks frozen this far from the peaks
for ob,aim0,aim1 in((C,tgt,tgt+Vector((0,-480,14))),(T,Vector((250,-480,8120)),Vector((250,-440,8130)))):
    ob.rotation_mode='QUATERNION'
    for f in range(0,LAST+2):
        t=(f-1)/FPS;shake=Vector((0,math.sin(1.7*t)+.4*math.sin(4.1*t+1),.7*math.sin(2.2*t+.6)+.3*math.sin(5.3*t)))
        ob.location=START+FLY*t+shake*.35;a=aim0.lerp(aim1,t/4)+shake*1.6
        ob.rotation_quaternion=(a-ob.location).to_track_quat('-Z','Y');ob.keyframe_insert('location',frame=f);ob.keyframe_insert('rotation_quaternion',frame=f)
for v in DRIFT:
    for f in(0,LAST+1):v.outputs[0].default_value=20+(f-1)/FPS;v.outputs[0].keyframe_insert('default_value',frame=f)
scene.frame_set(int(opt.get('frame',1)))
if 'tall' in opt:scene.camera=T
