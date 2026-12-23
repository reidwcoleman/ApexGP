"""Lime Rock Park, Connecticut: laser-scanned ground (USGS 3DEP) and aerial photographs (USDA NAIP), both public domain.
Game metres: x = east, z = south, from CENTRE. run: geo.py"""
import urllib.request,urllib.parse,os,io,math,time,sys,numpy as np,tifffile
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
R=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); D=R+'/assets-src/trailbrake/geo/'; LAT,LON=41.9275,-73.3830
def utm(lat,lon,z=18):
    a,f,k=6378137.,1/298.257222101,.9996; e=f*(2-f); p=math.radians(lat); l=math.radians(lon-(z*6-183)); n=a/math.sqrt(1-e*math.sin(p)**2); t=math.tan(p)**2; e2=e/(1-e); c=e2*math.cos(p)**2; A=l*math.cos(p)
    M=a*((1-e/4-3*e*e/64-5*e**3/256)*p-(3*e/8+3*e*e/32+45*e**3/1024)*math.sin(2*p)+(15*e*e/256+45*e**3/1024)*math.sin(4*p)-35*e**3/3072*math.sin(6*p))
    return 500000+k*n*(A+(1-t+c)*A**3/6+(5-18*t+t*t+72*c-58*e2)*A**5/120), k*(M+n*math.tan(p)*(A*A/2+(5-t+9*c+4*c*c)*A**4/24+(61-58*t+t*t+600*c-330*e2)*A**6/720))
CX,CY=[round(v) for v in utm(LAT,LON)]
def xz(lat,lon): e,n=utm(lat,lon); return e-CX,CY-n
DEM='https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?'; CT='https://cteco.uconn.edu/ctraster/rest/services/'
IMG=CT+'images/NAIP_2023/ImageServer/exportImage?'; ORT=CT+'images/Ortho_2023/ImageServer/exportImage?'; DSM=CT+'elevation/MaxSurfaceHeight_2023/ImageServer/exportImage?'
def grab(base,x0,y0,x1,y1,w,h,fmt):
    import subprocess
    p=dict(bbox=f'{x0},{y0},{x1},{y1}',bboxSR=26918,imageSR=26918,size=f'{w},{h}',format=fmt,f='image',interpolation='RSP_BilinearInterpolation')
    if fmt=='tiff': p['pixelType']='F32' if base in(DEM,DSM) else 'U8'
    for k in range(7):
        b=subprocess.run(['curl','-s','-f','-m','70',base+urllib.parse.urlencode(p)],capture_output=True).stdout
        if len(b)>2000: return b
        time.sleep(1+k)
    raise RuntimeError(base)
def mosaic(name,base,half,res,tile,fmt):
    if os.path.exists(D+name): return
    n=int(2*half/res); out=np.zeros((n,n),'f4') if fmt=='tiff' else np.zeros((n,n,4 if fmt=='tif4' else 3),'u1')
    f4=fmt=='tif4'
    def f(t):
        i,j=t; w,h=min(tile,n-i),min(tile,n-j); x0,y1=CX-half+i*res,CY+half-j*res; b=grab(base,x0,y1-h*res,x0+w*res,y1,w,h,'tiff' if f4 else fmt); out[j:j+h,i:i+w]=tifffile.imread(io.BytesIO(b)) if fmt!='jpg' else np.asarray(Image.open(io.BytesIO(b)).convert('RGB'))
    with ThreadPoolExecutor(5) as ex: list(ex.map(f,[(i,j) for j in range(0,n,tile) for i in range(0,n,tile)]))
    np.save(D+name,out) if fmt!='jpg' else Image.fromarray(out).save(D+name); print(name,out.shape,out.min(),out.max(),flush=True)
if __name__=='__main__':
    print('centre',CX,CY); J=[('dem1.npy',DEM,1024,1,512,'tiff'),('dem8.npy',DEM,8192,8,512,'tiff'),('dsm1.npy',DSM,1024,1,1024,'tiff'),('dsm8.npy',DSM,8192,8,1024,'tiff'),('naip.npy',IMG,1024,.25,1024,'tif4'),('far.npy',IMG,8192,4,1024,'tif4'),('ortho.png',ORT,768,.125,2048,'jpg'),('win.png',ORT,1024,.5,1024,'jpg')]
    for a in J:
        if len(sys.argv)<2 or a[0] in sys.argv: mosaic(*a)
