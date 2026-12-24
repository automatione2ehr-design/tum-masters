import os
import numpy as np
R=6371000*7/6   # curvature, eased by normal refraction
S=os.path.dirname(os.path.abspath(__file__))+'/'
def load(n):return np.load(S+f'data/{n}.npy')
# lat, lon, true height
PEAKS=[('Everest',27.98806,86.92528,8849),('Lhotse',27.96167,86.93306,8516),('Lhotse Shar',27.9586,86.9422,8383),('Nuptse',27.9664,86.8900,7861),('Makalu',27.8897,87.0886,8485),('Changtse',28.0247,86.9142,7583),('Pumori',28.0147,86.8281,7161),('Ama Dablam',27.8612,86.8612,6812),('Baruntse',27.8717,86.9797,7162),('Chomo Lonzo',27.9306,87.1078,7790),('Cho Oyu',28.0942,86.6608,8188),('Gyachung Kang',28.0981,86.7422,7952),('Thamserku',27.7903,86.7867,6623),('Kangtega',27.7956,86.8181,6782),('Taboche',27.8997,86.7808,6495),('Cholatse',27.9189,86.7661,6440),('Chamlang',27.7753,86.9797,7319),('Lobuche East',27.9594,86.7894,6119),('Island Peak',27.9225,86.9361,6189),('Khumbutse',28.0189,86.8586,6636),('Kangchenjunga',27.7025,88.1467,8586),('Shishapangma',28.3528,85.7797,8027),('Gauri Shankar',27.9547,86.3353,7134)]
def fix(z,half,res,verbose=False):
    from pyproj import Transformer
    from scipy.ndimage import map_coordinates
    t=Transformer.from_crs(4326,32645,always_xy=True);n=z.shape[0];y,x=np.mgrid[0:n,0:n];x=(x+.5)*res-half;y=half-(y+.5)*res;z=z.copy();out={}
    for name,la,lo,h in PEAKS:
        e,nn=t.transform(lo,la);e-=492625;nn-=3095886
        if max(abs(e),abs(nn))>half-600:continue
        d=np.hypot(x-e,y-nn);m=d<max(350,3*res);k=np.where(m,z,-1).argmax();px,py=x.flat[k],y.flat[k];gap=h-z.flat[k];near=np.hypot(x-px,y-py)<max(500,2.5*res)
        if gap<-60 or gap>330 or z[near].max()>z.flat[k]+1:
            if verbose:print(name,'left as surveyed',round(float(z.flat[k])),h)
            out[name]=(px,py,float(z.flat[k]));continue
        if verbose:print(name,'at',round(px),round(py),'dem',round(float(z.flat[k])),'true',h)
        d=np.hypot(x-px,y-py);z+=np.clip(gap,0,160)*np.clip(1-d/900,0,1)**1.7
        out[name]=(px,py,h)
    return z,out
