# Scenes in the finished file: two shots and, for each, a step that joins its frames.
scene.name='1 Wide shot';scene.camera=C;cy.samples=192;cy.device='GPU';scene.render.resolution_percentage=100
scene.render.resolution_x,scene.render.resolution_y=1920,1080;scene.render.use_persistent_data=True;scene.render.use_overwrite=False
cy.use_animated_seed=True;cy.denoiser='OPENIMAGEDENOISE';scene.frame_set(1)
bpy.context.window.scene=scene;bpy.ops.scene.new(type='LINK_COPY');tallscene=bpy.context.window.scene;bpy.context.window.scene=scene;tallscene.name='3 Vertical shot';tallscene.camera=T;tallscene.render.resolution_x,tallscene.render.resolution_y=1080,1920
for sh,nm,label in((scene,'everest-wide','2 Make wide MP4'),(tallscene,'everest-vertical','4 Make vertical MP4')):
    sh.render.image_settings.file_format='PNG';sh.render.filepath=f'//{nm}-frames/'
    mv=bpy.data.scenes.new(label);mv.frame_start,mv.frame_end,mv.render.fps=1,LAST,FPS
    mv.render.resolution_x,mv.render.resolution_y=sh.render.resolution_x,sh.render.resolution_y;mv.view_settings.view_transform='Standard'
    mv.render.image_settings.media_type='VIDEO';mv.render.image_settings.file_format='FFMPEG';mv.render.ffmpeg.format,mv.render.ffmpeg.codec='MPEG4','H264';mv.render.ffmpeg.constant_rate_factor='HIGH'
    mv.render.filepath=f'//{nm}.mp4';mv.render.use_file_extension=False
    st=mv.sequence_editor_create().strips.new_image('frames',f'//{nm}-frames/0001.png',1,1)
    for f in range(2,LAST+1):st.elements.append(f'{f:04d}.png')
