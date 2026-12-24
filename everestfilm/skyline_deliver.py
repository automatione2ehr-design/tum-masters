# Scenes in the finished file: two moving shots, the step that joins each one's frames, and a 360 still.
PRE='sunset' if SUNSET else 'skyline'
scene.name='1 Skyline flight';cy.samples=192;cy.device='GPU';cy.denoiser='OPENIMAGEDENOISE';cy.use_animated_seed=True;r_=scene.render
r_.resolution_percentage=100;r_.use_persistent_data=True;r_.use_overwrite=False;r_.image_settings.file_format='PNG';scene.camera=fly;scene.frame_set(1)
def copy(name,cam):
    bpy.context.window.scene=scene;bpy.ops.scene.new(type='LINK_COPY');s=bpy.context.window.scene;s.name=name;s.camera=cam;bpy.context.window.scene=scene;return s
sweep=copy('3 Skyline sweep',pan);sweep.frame_end=192;sweep.render.use_motion_blur=True;sweep.render.motion_blur_shutter=.5
still=copy('5 360 panorama',allround);still.render.resolution_x,still.render.resolution_y=8192,1138;still.render.filepath='//'+PRE+'-360.png';still.frame_end=1
for sh,nm,label in((scene,PRE+'-flight','2 Make flight MP4'),(sweep,PRE+'-sweep','4 Make sweep MP4')):
    sh.render.filepath=f'//{nm}-frames/';last=sh.frame_end
    mv=bpy.data.scenes.new(label);mv.frame_start,mv.frame_end,mv.render.fps=1,last,FPS
    mv.render.resolution_x,mv.render.resolution_y=1920,1080;mv.view_settings.view_transform='Standard'
    mv.render.image_settings.media_type='VIDEO';mv.render.image_settings.file_format='FFMPEG';mv.render.ffmpeg.format,mv.render.ffmpeg.codec='MPEG4','H264';mv.render.ffmpeg.constant_rate_factor='HIGH'
    mv.render.filepath=f'//{nm}.mp4';mv.render.use_file_extension=False
    st=mv.sequence_editor_create().strips.new_image('frames',f'//{nm}-frames/0001.png',1,1)
    for f in range(2,last+1):st.elements.append(f'{f:04d}.png')
