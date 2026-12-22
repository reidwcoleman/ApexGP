# Builds src/boost/sim/rs/arena.bin, the collision meshes RocketSim loads: panel for panel the way the
# real arena is put together, worked out from where cars and balls touched it in six recorded matches
# (tools/boost/rldump.mjs writes every contact: its point, its slope, its depth). No mesh of the game's is used.
#   python3 tools/boost/arenamesh.py [another file to write]
# arenamesh.json holds what was measured: which way each panel is cut in two (True: from c+1 above to c
# below), which half comes first ("pair:"), the order the panels are listed in (the engine keeps four
# contacts a piece, so the order shows), the corner's columns and the ramps at the goal posts.
# Sixteen pieces: four back halves with half a goal each, the side ramps and side ceilings, the corners
# and their ceilings. RocketSim makes the floor, the ceiling and the side walls itself, as endless planes.
# The drawing is built from sim/shape.ts, whose surfaces are the same to a few hundredths of a unit.
# Check a change with rlcheck.mjs.
import json, os, struct, sys
import numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); DATA=json.load(open(HERE+'/arenamesh.json'))
h=.551784
f=lambda q:3*q*q*(1-q)*(1-h)+q**3
Q=np.array([[f(i/8),f(1-i/8)] for i in range(9)])
EXT=-10.0
def rows(R,ext=True):
    P=R*Q; P=P.copy()
    if ext:
        A,B=P[0],P[1]; P[0]=A+(A-B)*((EXT-A[0])/(A[0]-B[0]))
    return P
class Mesh:
    def __init__(s): s.v=[]; s.k={}; s.t=[]
    def vert(s,p):
        k=tuple(np.round(p,3)); 
        if k not in s.k: s.k[k]=len(s.v); s.v.append(k)
        return s.k[k]
    def tri(s,a,b,c,face):
        a,b,c=map(lambda p:np.asarray(p,float),(a,b,c)); n=np.cross(b-a,c-a)
        if np.linalg.norm(n)<1e-6: return
        i=[s.vert(a),s.vert(b),s.vert(c)]
        if len(set(i))<3: return
        s.t.append(i if n@np.asarray(face,float)>0 else [i[0],i[2],i[1]])
    def sheet(s,V,face,diag):
        pd=D.get('pair:'+str(LAST[0]),{}); pair=lambda r,c: pd.get(f'{r},{c}',False)
        """V[r][c]; diag(r,c) True: the edge runs from V[r][c+1] to V[r+1][c], else V[r][c] to V[r+1][c+1]"""
        for r in range(len(V)-1):
            for c in range(len(V[r])-1):
                a,b,d,e=V[r][c],V[r][c+1],V[r+1][c],V[r+1][c+1]; F=face(r,c) if callable(face) else face
                L=((a,b,d),(b,e,d)) if diag(r,c) else ((a,b,e),(a,e,d))
                for t in (reversed(L) if pair(r,c) else L): s.tri(*t,F)
    def mirror(s,sx,sy):
        m=Mesh()
        for i in s.t:
            p=[np.array(s.v[j])*[sx,sy,1] for j in i]
            q=np.cross(np.array(s.v[i[1]])-s.v[i[0]],np.array(s.v[i[2]])-s.v[i[0]])*[sx,sy,1]
            m.tri(*p,q)
        return m
    def add(s,o):
        for i in o.t:
            j=[s.vert(o.v[k]) for k in i]; s.t.append(j)
D=DATA['diagonals']
LAST=[None]
def bits(name,default):
    LAST[0]=name
    d=D.get(name,{}); return lambda r,c: d.get(f'{r},{c}',default(r,c) if callable(default) else default)
def foot(P,depth=10.0):
    """the last row carried on under the floor (or over the ceiling)"""
    a,b=np.asarray(P[-2],float),np.asarray(P[-1],float); return np.vstack([P,b+(b-a)*(depth/(a[1]-b[1]))])
def side_ramp():
    P=foot(rows(256)); Y=[0,512,1024,1536,2048,2560,3072,3840]
    # True = from the top at c+1 to the bottom at c ("lo-hi")
    V=[[(4096-u,y,z) for y in Y] for u,z in P]; m=Mesh(); m.sheet(V,(-1,0,1),bits('sideR',False)); return m
def side_top():
    P=rows(512); P=foot(P) if D.get('topfoot',1) else P; V=[[(4096-u,y,2048-z) for y in (0,3840)] for u,z in P]; m=Mesh(); m.sheet(V,(-1,0,-1),bits('sideT',True)); return m
def corner_columns():
    """each column: the wall's foot (x,y), the way in, the ramp's radius: a hidden end, the joint, the diagonal wall, the joint, a hidden end"""
    return [(np.array(c[0]),np.array(c[1]),c[2]) for c in DATA['corner']]
def corner():
    C=corner_columns(); m=Mesh()
    R=[[(p[0]-w[0]*r*u,p[1]-w[1]*r*u,r*z) for p,w,r in C] for u,z in Q]
    R[7][0]=(3891.555,3378.28,5.206); R[8][0]=(3840.09,3381.6,0)   # (the hidden end's foot is not quite on the curve)
    R.append([tuple(np.array(R[8][c])+(np.array(R[8][c])-R[7][c])*(10/R[7][c][2])) for c in range(len(C))])
    m.sheet(R,(-1,-1,1.2),bits('cornerR',False))
    W=[R[0]]+[[(p[0],p[1],z) for p in R[0]] for z in (512,768,1024,1280,1536)]
    m.sheet(W,(-1,-1,0),bits('cornerW',lambda r,c:c<10))
    return m
def corner_top():
    C=corner_columns(); m=Mesh(); P=foot(512*Q) if D.get('topfoot',1) else 512*Q
    m.sheet([[(p[0]-w[0]*u,p[1]-w[1]*u,2048-z) for p,w,r in C] for u,z in P],(-1,-1,-1),bits('cornerT',lambda r,c:c>=10)); return m
sm=lambda t:(lambda q:q*q*(3-2*q))(min(1,max(0,t)))
backR=lambda x:96+64*sm((x-960)/384)
W0=(903.975,5119.94)   # where the frame, the wall and the ramp meet by the post
XM=[0,256,512,800]
def arc_in():
    return np.array([[896-96*q0,640-96*q1] for q0,q1 in Q])      # up the post's top corner: (896,544) .. (800,640)
def arc_out():
    p=np.vstack([[896,96],arc_in(),[0,640]]); o=[]
    for i in range(1,len(p)-1):
        d0,d1=p[i]-p[i-1],p[i+1]-p[i]; n0=np.array([d0[1],-d0[0]])/np.hypot(*d0); n1=np.array([d1[1],-d1[0]])/np.hypot(*d1); m=n0+n1; o.append(p[i]+8*m*2/(m@m))
    return np.array(o)
def back_half():
    m=Mesh(); X=[904,960,1024,1088,1152,1216,1280,1344,1536,1792,2048,2304,2688]
    PQ=lambda x:foot(backR(x)*Q)
    V=[[(x,5120-PQ(x)[k][0],PQ(x)[k][1]) for x in X] for k in range(10)]
    V[0][0]=(W0[0],W0[1],96)
    m.sheet(V,(0,-1,1),bits('backR',True))
    N=(0,-1,0); g=lambda x,z:(x,5120,z); w0=(W0[0],W0[1],96)
    fan=g(960,512); ao=arc_out()
    m.tri(w0,g(960,96),fan,N); m.tri(w0,g(*ao[0]),fan,N)
    B=X[1:7]
    for a,b in zip(B,B[1:]): m.tri(g(a,backR(a)),g(b,backR(b)),fan,N)
    m.tri(g(1280,backR(1280)),g(1344,512),fan,N); m.tri(g(1280,backR(1280)),g(1344,160),g(1344,512),N)
    G=lambda zs,xs,name,dflt:m.sheet([[g(x,z) for x in xs] for z in zs],N,bits(name,dflt))
    G((160,512),[1344,1536,1792,2048,2304,2688],'backW0',False)
    G((512,768),[1344,1536,1792,2048,2304,2688],'backW1',False)
    G((512,768),[960,1344],'backW1a',False)
    G((648,768),[0,256,512],'overW',False)
    m.tri(g(512,648),g(512,768),g(768,768),N); m.tri(g(512,648),g(ao[-1][0],648),g(768,768),N)
    far=g(960,768)
    for i in range(8): m.tri(g(*ao[i]),g(*ao[i+1]),far,N)
    m.tri(g(*ao[0]),fan,far,N); m.tri(g(ao[-1][0],648),g(768,768),far,N)
    G((768,1024,1280,1536),[0,256,512,768,1024,1280,1792,2048,2304,2688],'backW2',False)
    P=foot(512*Q) if D.get('topfoot',1) else 512*Q
    m.sheet([[(x,5120-u,2048-z) for x in (0,256,512,768,1024,1280,1536,1792,2048,2304,2688)] for u,z in P],(0,-1,-1),bits('backT',lambda r,c:c>=3))
    # the frame round the mouth: a flat bevel between the wall and the goal's inside
    ai=arc_in(); I=lambda p:(p[0],5128,p[1])
    F=(-1,-1,0); po=[w0]+[g(*p) for p in ao]; pi=[(896,5128,96)]+[I(p) for p in ai]
    for i in range(9): 
        mid=np.array([-(po[i][0]-pi[i][0]+po[i+1][0]-pi[i+1][0]),-16,-(po[i][2]-pi[i][2]+po[i+1][2]-pi[i+1][2])],float)
        if bits('frame',False)(0,i): m.tri(po[i],pi[i],po[i+1],mid); m.tri(pi[i],pi[i+1],po[i+1],mid)
        else: m.tri(po[i],pi[i],pi[i+1],mid); m.tri(po[i],pi[i+1],po[i+1],mid)
    ox=[0,256,512,ao[-1][0]]
    m.sheet([[(x,5120,648) for x in ox],[(x,5128,640) for x in XM]],(0,-1,-1),bits('frameT',False))
    return m
def goal():
    m=Mesh(); v=np.array(DATA['post']['v']).reshape(-1,3); t=np.array(DATA['post']['t']).reshape(-1,3)
    for a,b,c in t:
        if min(v[a][0],v[b][0],v[c][0])>0:
            q=[np.array(v[i]) for i in (a,b,c)]
            for p in q:
                if abs(p[2]-96)<1e-3 and abs(p[0]-904)<1e-3: p[:]=(W0[0],W0[1],96)
            m.tri(*q,np.cross(v[b]-v[a],v[c]-v[a]))
    # under the floor
    q8=Q; cur=[]
    for k,u in ((8,96),(9,96+99.0)):
        r=8+u; cur.append([(904-r*(1-Q[8-jj][0]),5128-r*(1-Q[jj][0]),0 if k==8 else -10) for jj in range(9)])
    m.sheet(cur,(-1,-1,2),bits('postF',False))
    # inside: the profile from the floor round the back to the roof, its columns, its rounded edge, its side
    R_IN=240; pf=[(5128,0),(5354.67,0)]+[(6000-R_IN*Q[k][0],16+R_IN*Q[k][1]) for k in range(8,-1,-1)]+[(6000-R_IN*Q[k][0],496-R_IN*Q[k][1]) for k in range(1,7)]+[(5344,640),(5128,640)]
    pf=np.array(pf,float); nr=lambda i:(lambda d:np.array([-d[1],d[0]])/np.hypot(*d))(pf[i+1]-pf[i]); M=[]
    for i in range(len(pf)):
        if i==0: M.append(np.array([0,1.])); continue
        if i==len(pf)-1: M.append(np.array([0,-1.])); continue
        x=nr(i-1)+nr(i); M.append(x/np.linalg.norm(x) if i==len(pf)-2 else x*2/(x@x))
    mid=np.array([400,5560,300.])
    def edge(i,k): off=96*Q[8-k][1]; return (896-96*Q[8-k][0],pf[i][0]+M[i][0]*off,pf[i][1]+M[i][1]*off)
    S=[[(x,pf[i][0],pf[i][1]) for x in XM[:-1]]+[edge(i,k) for k in range(9)] for i in range(len(pf))]
    fc=lambda r,c:mid-np.array(S[r][c])
    flatfloor=[r for r in range(1,len(S))]
    m.sheet([S[r] for r in flatfloor],lambda r,c:mid-(np.array(S[r+1][c])+np.array(S[r+2][c+1]))/2,bits('goalIn',False))
    m.sheet([S[0][3:],S[1][3:]],lambda r,c:mid-(np.array(S[0][3+c])+np.array(S[1][4+c]))/2,bits('goalE0',False))
    ring=[S[i][-1] for i in range(len(pf))]; c=(896,5560,290)
    for i in range(len(ring)): m.tri(c,ring[i],ring[(i+1)%len(ring)],(-1,0,0))
    return m
def reorder(m,perm,tri):
    """perm: signed axes, most important first; panels by their middles, a panel's two halves together"""
    X=np.array(m.v)[np.array(m.t)]; c=((X.max(1)+X.min(1))/2).round(1)
    o=np.lexsort([np.arange(len(X))*tri]+[c[:,abs(a)-1]*np.sign(a) for a in reversed(perm)]); m.t=[m.t[i] for i in o]; return m
def pieces():
    out={}; S=(-1,1); bh,go=back_half(),goal()
    def put(g,n,*ms):
        m=Mesh(); [m.add(k) for k in ms]; q=DATA['order'].get(g); out[n]=reorder(m,q[:3],q[3]) if q else m
    half=Mesh(); half.add(bh); half.add(go)
    for y in S:
        for x in S: out[f'back{x:+d}{y:+d}']=half.mirror(x,y)
    for g,src in (('sideR',side_ramp()),('sideT',side_top())):
        for x in S: put(g,f'{g}{x:+d}',src.mirror(x,1),src.mirror(x,-1))
    for g,src in (('corner',corner()),('cornerT',corner_top())):
        for x in S:
            for y in S: out[f'{g}{x:+d}{y:+d}']=src.mirror(x,y)
    for n,m in out.items():
        g=n[:-4] if n[:4] in('back','corn') else None
        if g and DATA['order'].get(g): q=DATA['order'][g]; reorder(m,q[:3],q[3])
    return [(n,out[n]) for n in ['back-1-1','back+1-1','back-1+1','back+1+1','sideR-1','sideT-1','sideR+1','sideT+1']+[f'{g}{x:+d}{y:+d}' for x in S for y in S for g in('corner','cornerT')]]
def write(path,ps):
    """[int32 bytes][cmf: triangles, corners, the triangles, the corners in bullet units (uu / 50)] each"""
    b=b''
    for n,m in ps:
        v=(np.array(m.v)/50).astype('<f4'); t=np.array(m.t,'<i4'); d=struct.pack('<ii',len(t),len(v))+t.tobytes()+v.tobytes(); b+=struct.pack('<i',len(d))+d
    open(path,'wb').write(b); return len(b)
if __name__=='__main__':
    ps=pieces(); out=sys.argv[1] if len(sys.argv)>1 else HERE+'/../../src/boost/sim/rs/arena.bin'; n=write(out,ps); print(f"{len(ps)} pieces, {sum(len(m.t) for _,m in ps)} triangles, {n/1024:.0f} KB")
