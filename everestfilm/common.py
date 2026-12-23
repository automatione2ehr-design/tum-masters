import numpy as np
R=6371000*7/6   # curvature, eased by normal refraction
import os
S=os.path.dirname(os.path.abspath(__file__))+'/'
def load(n):return np.load(S+f'data/{n}.npy')
# lat, lon, true height
PEAKS=[('Everest',27.98806,86.92528,8849),('Lhotse',27.96167,86.93306,8516),('Lhotse Shar',27.9586,86.9422,8383),('Nuptse',27.9664,86.8900,7861),('Makalu',27.8897,87.0886,8485),('Changtse',28.0247,86.9142,7583),('Pumori',28.0147,86.8281,7161),('Ama Dablam',27.8612,86.8612,6812),('Baruntse',27.8717,86.9797,7162),('Chomo Lonzo',27.9306,87.1078,7790)]
def fix(z,half,res,verbose=False):
    from pyproj import Transformer
    from scipy.ndimage import map_coordinates
    t=Transformer.from_crs(4326,32645,always_xy=True);n=z.shape[0];y,x=np.mgrid[0:n,0:n];x=(x+.5)*res-half;y=half-(y+.5)*res;z=z.copy();out={}
    for name,la,lo,h in PEAKS:
        e,nn=t.transform(lo,la);e-=492625;nn-=3095886
        if max(abs(e),abs(nn))>half-600:continue
        d=np.hypot(x-e,y-nn);m=d<350;k=np.where(m,z,-1).argmax();px,py=x.flat[k],y.flat[k];gap=h-z.flat[k]
        if verbose:print(name,'at',round(px),round(py),'dem',round(float(z.flat[k])),'true',h)
        d=np.hypot(x-px,y-py);z+=np.clip(gap,0,160)*np.clip(1-d/900,0,1)**1.7
        out[name]=(px,py,h)
    return z,out
