# Bakes each terrain's Blender material to pictures and writes textured .glb files for Unreal.
import json,struct,time
OUT=S+'unreal/Import/';os.makedirs(OUT,exist_ok=True)
NAMES={'Everest, Lhotse, Nuptse':('Everest',8192),'Ama Dablam and Khumbu valley':('AmaDablam',8192),'All peaks within 30 km':('Peaks',8192),'Gokyo':('Gokyo',4096),'Distant ranges':('Distant',4096),'Horizon':('Horizon',4096)}
scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=1;scene.cycles.use_denoising=False
bk=scene.render.bake;bk.use_pass_direct=bk.use_pass_indirect=False;bk.use_pass_color=True;bk.margin=4;bk.use_clear=True
KEEP=[k for k,v in NAMES.items() if v[0]==opt['bake']]
for o in list(bpy.data.objects):
    if o.name not in KEEP:
        d_=o.data;bpy.data.objects.remove(o)
        if isinstance(d_,bpy.types.Mesh):bpy.data.meshes.remove(d_)
import gc
for v_ in('d','z','X','Y','co','rc','b','g','sw','rr','bb','col','keep','nd','sn','ok'):globals().pop(v_,None)
gc.collect()
for name in KEEP:
    short,size=NAMES[name];size=int(opt.get('size',size))
    t0=time.time();o=bpy.data.objects[name];m=o.data;nv=len(m.vertices);co=np.empty(nv*3,'f4');m.vertices.foreach_get('co',co);co=co.reshape(-1,3)
    q=np.empty(len(m.loops),'i4');m.loops.foreach_get('vertex_index',q);lo,hi=co[:,:2].min(0),co[:,:2].max(0);uv=((co[:,:2]-lo)/(hi-lo)).astype('f4')
    m.uv_layers.new(name='flat').data.foreach_set('uv',uv[q].ravel())
    for x in bpy.context.selected_objects:x.select_set(False)
    o.select_set(True);bpy.context.view_layer.objects.active=o;pics=[]
    for kind in('DIFFUSE','NORMAL'):
        # Baked in quarters and stitched: an 8K bake in one go needs more than 14 GB.
        half=size//2;whole=Image.new('RGB',(size,size));p=OUT+short+kind+'.jpg'
        t=m.materials[0].node_tree;n_=t.nodes.new('ShaderNodeTexImage');t.nodes.active=n_;layer=m.uv_layers['flat']
        for i in(0,1):
            for j in(0,1):
                layer.data.foreach_set('uv',(uv[q]*2-np.array([i,j],'f4')).astype('f4').ravel())
                im=bpy.data.images.new(short+kind,half,half,alpha=False);im.colorspace_settings.name='sRGB' if kind=='DIFFUSE' else 'Non-Color';n_.image=im
                bpy.ops.object.bake(type=kind);im.file_format='PNG';im.filepath_raw=OUT+short+'_part.png';im.save();n_.image=None;bpy.data.images.remove(im)
                with Image.open(OUT+short+'_part.png') as part:whole.paste(part.convert('RGB'),(i*half,(1-j)*half))
                print(short,kind,i,j,round(time.time()-t0),'s',flush=True)
        os.remove(OUT+short+'_part.png');whole.save(p,quality=93,subsampling=0);t.nodes.remove(n_);pics.append(open(p,'rb').read())
        print(short,kind,round(time.time()-t0),'s',len(pics[-1])//1000,'kB',flush=True)
    nr=np.empty(nv*3,'f4');m.vertex_normals.foreach_get('vector',nr);nr=nr.reshape(-1,3);nr=np.round(nr*256)/256;nr/=np.linalg.norm(nr,axis=1,keepdims=True)
    f=q.reshape(-1,4);idx=f[:,[0,1,2,0,2,3]].astype('u4').ravel();up=lambda a:np.stack([a[:,0],a[:,2],-a[:,1]],1).astype('<f4')
    pos=up(co);buf=[pos.tobytes(),up(nr).tobytes(),np.stack([uv[:,0],1-uv[:,1]],1).astype('<f4').tobytes(),idx.tobytes()]+pics;views=[];at=0;blob=b''
    parts=[]
    for i,b in enumerate(buf):
        views.append({'buffer':0,'byteOffset':at,'byteLength':len(b),**({'target':34963 if i==3 else 34962} if i<4 else {})});pad=-len(b)%4;parts.append(b+b'\0'*pad);at+=len(b)+pad
    acc=[{'bufferView':0,'componentType':5126,'count':nv,'type':'VEC3','min':pos.min(0).tolist(),'max':pos.max(0).tolist()},{'bufferView':1,'componentType':5126,'count':nv,'type':'VEC3'},{'bufferView':2,'componentType':5126,'count':nv,'type':'VEC2'},{'bufferView':3,'componentType':5125,'count':len(idx),'type':'SCALAR'}]
    js=json.dumps({'asset':{'version':'2.0','generator':'everestfilm','copyright':'Contains modified Copernicus Sentinel data (2024) and Copernicus WorldDEM-30 (c) DLR e.V. 2010-2014, (c) Airbus Defence and Space GmbH 2014-2018'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'name':short,'mesh':0}],
     'meshes':[{'name':short,'primitives':[{'attributes':{'POSITION':0,'NORMAL':1,'TEXCOORD_0':2},'indices':3,'material':0}]}],
     'materials':[{'name':'M_'+short,'pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0,'roughnessFactor':.8},'normalTexture':{'index':1}}],
     'textures':[{'source':0,'sampler':0},{'source':1,'sampler':0}],'samplers':[{'wrapS':33071,'wrapT':33071}],'images':[{'name':'T_'+short+'_Color','bufferView':4,'mimeType':'image/jpeg'},{'name':'T_'+short+'_Normal','bufferView':5,'mimeType':'image/jpeg'}],
     'accessors':acc,'bufferViews':views,'buffers':[{'byteLength':at}]}).encode();js+=b' '*(-len(js)%4)
    with open(OUT+short+'.glb','wb') as w:
        w.write(struct.pack('<5I',0x46546C67,2,28+len(js)+at,len(js),0x4E4F534A)+js+struct.pack('<2I',at,0x004E4942))
        for b in parts:w.write(b)
    print('WROTE',short,nv,'verts',os.path.getsize(OUT+short+'.glb')//10**6,'MB',round(time.time()-t0),'s',flush=True)
