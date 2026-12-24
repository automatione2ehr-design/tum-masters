import rasterio,numpy as np,os,sys,urllib.request
from rasterio.merge import merge
from rasterio.warp import reproject,Resampling
from rasterio.windows import from_bounds
from rasterio.transform import from_origin
from concurrent.futures import ThreadPoolExecutor
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif')
X,Y=492625.,3095886.
def grid(half,res):
    n=int(2*half/res);return from_origin(X-half,Y+half,res,res),n
def band(job):
    name,b,half,res=job;T,n=grid(half,res);out=np.zeros((n,n),'f4')
    for sq in('VL','VM','WL','WM'):
        u=f'/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/45/R/{sq}/2024/11/S2A_45R{sq}_20241117_0_L2A/{b}.tif'
        try:
            with rasterio.open(u) as f:
                B=f.bounds;x0,x1=max(X-half,B.left),min(X+half,B.right);y0,y1=max(Y-half,B.bottom),min(Y+half,B.top)
                if x1<=x0 or y1<=y0:continue
                w=from_bounds(x0,y0,x1,y1,f.transform);h_,w_=round((y1-y0)/res),round((x1-x0)/res)
                a=f.read(1,window=w,out_shape=(h_,w_),resampling=Resampling.average if res>f.res[0] else Resampling.cubic).astype('f4')
                r,c=round((Y+half-y1)/res),round((x0-X+half)/res);v=out[r:r+h_,c:c+w_];v[(v==0)&(a[:v.shape[0],:v.shape[1]]>0)]=a[:v.shape[0],:v.shape[1]][(v==0)&(a[:v.shape[0],:v.shape[1]]>0)]
        except Exception as e:print(sq,b,str(e)[:90])
    np.save(f'data/{name}_{b}.npy',out);print(name,b,out.shape,'empty',round(float((out==0).mean()),3),'pct',np.percentile(out[out>0],[2,50,98]).round())
def dem(name,half,res):
    T,n=grid(half,res);out=np.zeros((n,n),'f4')
    src=[rasterio.open(f'data/{t}.tif') for t in('N27_00_E086','N27_00_E087','N28_00_E086','N28_00_E087')]
    a,t=merge(src);reproject(a[0],out,src_transform=t,src_crs='EPSG:4326',dst_transform=T,dst_crs='EPSG:32645',resampling=Resampling.cubic)
    np.save(f'data/{name}_dem.npy',out);i=np.unravel_index(out.argmax(),out.shape);print(name,out.shape,'max',out.max(),'at',(i[1]+.5)*res-half,half-(i[0]+.5)*res)
def tile(t):
    n=f'Copernicus_DSM_COG_10_{t}_00_DEM';p=f'data/{t}.tif'
    if not os.path.exists(p):urllib.request.urlretrieve(f'https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif',p)
def horizon():
    T,n=grid(125000,250);out=np.zeros((n,n),'f4')
    for t in sorted(os.listdir('data')):
        if t.endswith('.tif'):
            with rasterio.open('data/'+t) as f:
                a=np.zeros((n,n),'f4');reproject(rasterio.band(f,1),a,dst_transform=T,dst_crs='EPSG:32645',resampling=Resampling.average,dst_nodata=0);out=np.maximum(out,a)
    np.save('data/horizon_dem.npy',out)
if __name__=='__main__':
    os.makedirs('data',exist_ok=True)
    with ThreadPoolExecutor(8) as p:
        list(p.map(tile,('N27_00_E086','N27_00_E087','N28_00_E086','N28_00_E087','N27_00_E085','N28_00_E085','N27_00_E088','N28_00_E088')))
        horizon()
        sizes=(('hero',10000,10),('mid',22000,20),('ring',34000,20),('khumbu',21500,10),('far',44000,40))
        for s in sizes:dem(*s)
        list(p.map(band,[(n,b,h,r) for n,h,r in sizes for b in('B02','B03','B04','B11')]))
