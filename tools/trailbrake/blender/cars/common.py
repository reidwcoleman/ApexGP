import numpy as np
def arch(z,y,r,y0,ext=0.,p=2.): a=np.radians(np.linspace(-90,90,60)); s,c=np.sin(a),np.cos(a); k=lambda q:np.sign(q)*abs(q)**(2/p); return np.r_[[[z-r-ext,y0]],np.c_[z+(r+ext)*k(s),y+r*k(c)],[[z+r+ext,y0]]]
