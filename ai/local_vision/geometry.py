"""Bộ phân tích hình học 2D/3D — chép nguyên từ notebook 11_Integrated_Smart_Drawing_AI (mục 4 và 6).

Đầu vào: ảnh PIL nét ĐEN trên nền TRẮNG (giống bảng vẽ Gradio lúc train). Không dùng AI, chỉ OpenCV + SciPy.
- analyze_geometry(image, label): tìm đỉnh / tâm / bán kính cho 7 lớp 2D.
- analyze_3d(image, label): khớp khung dây chiếu trực giao để đoán loại đáy (tam giác / vuông / chữ nhật...) cho khối 3D.
"""
import numpy as np
import cv2
from PIL import Image
from scipy.spatial import cKDTree, ConvexHull
from scipy.optimize import minimize

LABELS_2D = ['triangle', 'circle', 'ellipse', 'square', 'rectangle', 'parallelogram', 'trapezoid']
LABELS_3D = ['prism', 'sphere', 'pyramid', 'cone', 'pyramid_frustum', 'cone_frustum']
POLY = {'prism', 'pyramid', 'pyramid_frustum'}
FRUSTUM = {'pyramid_frustum', 'cone_frustum'}
BASE_SIDES = {'triangle': 3, 'square': 4, 'rectangle': 4, 'pentagon': 5, 'hexagon': 6, 'round': 64}
# Bảng vẽ smart-board chỉ dựng được khối đáy tam giác / tứ giác → chỉ thử 3 loại đáy này (nhanh hơn, không ra đáy lạ).
POLY_BASES = ['triangle', 'square', 'rectangle']
FAST_3D = True
N_SEARCH = 6 if FAST_3D else 16
MAX_FEVAL = 24 if FAST_3D else 40
DEFAULT_BASE_SIDES = 4
SCALE = 2.
STRUCTURE_WEIGHT = .30
COMPLEXITY_WEIGHT = .0008
CONFIRM_MARGIN = .004
SEED = 42

# ---------------------------------------------------------------- 2D (notebook mục 4)
def preprocess_2d(image):
    if not isinstance(image, Image.Image):
        image = Image.fromarray(np.asarray(image))
    rgba = image.convert('RGBA')
    rgb = Image.alpha_composite(Image.new('RGBA', rgba.size, 'white'), rgba).convert('RGB')
    gray = np.array(rgb.convert('L'))
    if gray.min() > 245:
        raise ValueError('Bảng vẽ trống')
    _, binary = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    count, ids, stats, _ = cv2.connectedComponentsWithStats(binary, 8)
    clean = np.zeros_like(binary)
    for i in range(1, count):
        if stats[i, cv2.CC_STAT_AREA] >= 5:
            clean[ids == i] = 255
    clean = cv2.morphologyEx(clean, cv2.MORPH_CLOSE, np.ones((3,3),np.uint8))
    ys, xs = np.where(clean > 0)
    if len(xs) < 15 or min(np.ptp(xs),np.ptp(ys)) < 5:
        raise ValueError('Không đủ nét để phân tích')
    return rgb, clean, np.column_stack([xs,ys]).astype(np.float32)

def order_vertices(p):
    p = np.asarray(p,dtype=float).reshape(-1,2)
    c = p.mean(axis=0)
    p = p[np.argsort(np.arctan2(p[:,1]-c[1],p[:,0]-c[0]))]
    return np.roll(p,-int(np.argmin(p[:,1] + 1e-5*p[:,0])),axis=0)

def polygon_features(p):
    e = np.roll(p,-1,axis=0)-p
    lengths = np.linalg.norm(e,axis=1)
    angles=[]
    for i in range(len(p)):
        a,b=p[i-1]-p[i],p[(i+1)%len(p)]-p[i]
        angles.append(float(np.degrees(np.arccos(np.clip(np.dot(a,b)/(np.linalg.norm(a)*np.linalg.norm(b)), -1,1)))))
    def parallel_error(a,b):
        return float(np.degrees(np.arccos(np.clip(abs(np.dot(a,b))/(np.linalg.norm(a)*np.linalg.norm(b)),0,1))))
    return lengths,angles,([parallel_error(e[0],e[2]),parallel_error(e[1],e[3])] if len(p)==4 else [])

def find_vertices(points,n):
    hull=cv2.convexHull(points.reshape(-1,1,2))
    perimeter=cv2.arcLength(hull,True)
    candidates=[]
    for fraction in np.linspace(.008,.12,100):
        approx=cv2.approxPolyDP(hull,float(fraction*perimeter),True)
        if len(approx)==n:
            candidates.append((abs(fraction-.025),approx))
    if not candidates:
        raise ValueError(f'Không tìm được {n} đỉnh ổn định; cần vẽ lại hoặc chọn nhãn khác')
    return order_vertices(min(candidates,key=lambda x:x[0])[1])

def fit_circle(points):
    # least squares; dùng toàn bộ pixel nét, không chỉ biên ngoài
    x,y=points.astype(float).T
    a=np.column_stack([2*x,2*y,np.ones(len(x))])
    cx,cy,k=np.linalg.lstsq(a,x*x+y*y,rcond=None)[0]
    r=float(np.sqrt(max(0,k+cx*cx+cy*cy)))
    if r<2: raise ValueError('Bán kính quá nhỏ')
    residual=float(np.mean(abs(np.hypot(x-cx,y-cy)-r))/r)
    return [float(cx),float(cy)],r,residual

def fit_ellipse(points):
    (cx,cy),(w,h),angle=cv2.fitEllipse(points.reshape(-1,1,2))
    if h>w: w,h,angle=h,w,angle+90
    a,b=w/2,h/2
    if b<2 or not np.isfinite([cx,cy,a,b,angle]).all(): raise ValueError('Ellipse không hợp lệ')
    angle=angle%180
    t=np.deg2rad(angle); d=points-np.array([cx,cy]); u=d[:,0]*np.cos(t)+d[:,1]*np.sin(t); v=-d[:,0]*np.sin(t)+d[:,1]*np.cos(t)
    residual=float(np.mean(abs(np.sqrt((u/a)**2+(v/b)**2)-1)))
    return [float(cx),float(cy)],float(a),float(b),float(angle),residual

def analyze_geometry(image,label):
    if label not in LABELS_2D: raise ValueError('Nhãn 2D không được hỗ trợ')
    rgb,mask,points=preprocess_2d(image)
    x,y,w,h=cv2.boundingRect(points)
    result={'schema_version':'1.0','label':label,'image_size':[rgb.width,rgb.height], 'coordinate_system':'pixel_x_right_y_down','bbox_xywh':[x,y,w,h],'warnings':[]}
    if label in ['circle','ellipse']:
        ec,a,b,angle,er=fit_ellipse(points)
        result['ellipse_axis_ratio']=b/a
        result['suggested_label']='circle' if b/a>=.88 else 'ellipse'
        if label=='circle':
            center,r,res=fit_circle(points)
            result.update(center=center,radius=r,rotation_deg=None,relative_fit_error=res)
        else:
            result.update(center=ec,semi_major=a,semi_minor=b,rotation_deg=angle,relative_fit_error=er)
        if result['relative_fit_error']>.15: result['warnings'].append('Nét cong không khớp tốt với hình đã chọn')
    else:
        p=find_vertices(points,3 if label=='triangle' else 4)
        lengths,angles,parallel=polygon_features(p)
        edge=p[(int(np.argmax(lengths))+1)%len(p)]-p[int(np.argmax(lengths))]
        angle=float(np.degrees(np.arctan2(edge[1],edge[0]))%180)
        result.update(center=p.mean(axis=0).tolist(),vertices=p.tolist(),side_lengths=lengths.tolist(),interior_angles_deg=angles,opposite_parallel_error_deg=parallel,rotation_deg=angle,rotation_definition='direction_of_longest_edge_mod_180',area_px2=float(cv2.contourArea(p.astype(np.float32))))
        # khoảng cách từ pixel nét tới cạnh gần nhất, chuẩn hóa theo đường chéo bbox
        distances=[]
        for i in range(len(p)):
            a0,b0=p[i],p[(i+1)%len(p)]; d=b0-a0
            t=np.clip((points-a0)@d/np.dot(d,d),0,1)
            distances.append(np.linalg.norm(points-(a0+t[:,None]*d),axis=1))
        result['relative_fit_error']=float(np.min(distances,axis=0).mean()/np.hypot(w,h))
        if result['relative_fit_error']>.06: result['warnings'].append('Nét vẽ lệch đáng kể khỏi các cạnh ước lượng')
        if len(p)==4:
            right=max(abs(np.asarray(angles)-90))<=12
            equal=min(lengths)/max(lengths)>=.85
            pairs=sum(v<=15 for v in parallel)
            result['suggested_label']=('square' if equal else 'rectangle') if right else ('parallelogram' if pairs==2 else ('trapezoid' if pairs==1 else 'quadrilateral_unknown'))
        else: result['suggested_label']='triangle'
    if result['suggested_label']!=label: result['warnings'].append('Gợi ý hình học khác nhãn đã chọn; cần xác nhận')
    return result, rgb, mask


# ---------------------------------------------------------------- 3D (notebook mục 6)
def measure(image):
    rgba = image.convert('RGBA')
    white = Image.new('RGBA', rgba.size, 'white')
    gray = np.array(Image.alpha_composite(white, rgba).convert('L'))
    _, ink = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV | cv2.THRESH_OTSU)
    count, cc, stats, _ = cv2.connectedComponentsWithStats(ink)
    keep = [i for i in range(1,count) if stats[i,cv2.CC_STAT_AREA] >= max(4, 0.005*np.count_nonzero(ink))]
    ink = np.isin(cc, keep).astype(np.uint8)*255
    ys,xs = np.where(ink>0)
    if len(xs)<20 or np.ptp(xs)<8 or np.ptp(ys)<8: raise ValueError('Hình trống hoặc quá nhỏ')
    x0,x1,y0,y1 = map(int,[xs.min(),xs.max(),ys.min(),ys.max()])
    w,h = x1-x0+1,y1-y0+1
    def band(a,b):
        widths=[]
        for y in range(y0+int(a*h), min(y1+1,y0+int(b*h)+1)):
            row=np.flatnonzero(ink[y])
            if len(row)>=2: widths.append(float(row[-1]-row[0]+1))
        return float(np.percentile(widths,85)) if len(widths)>=3 else None
    return {'bbox':[x0,y0,w,h], 'center_px':[(x0+x1)/2,(y0+y1)/2], 'image_size':list(image.size), 'top_span_px':band(.03,.28), 'bottom_span_px':band(.72,.97), 'ink_pixels':int(len(xs))}, ink

def features(ink):
    lines=cv2.HoughLinesP(cv2.Canny(ink,50,150),1,np.pi/180,18,minLineLength=15,maxLineGap=9)
    corners=cv2.goodFeaturesToTrack(ink,30,.035,9)
    return dict(line_segments_px=[] if lines is None else lines.reshape(-1,4).tolist(),corner_candidates_px=[] if corners is None else corners.reshape(-1,2).tolist())

BASE_TYPES=BASE_SIDES
def project(v,az,el,roll):
    a,b,c=np.deg2rad([az,el,roll]); x=v[:,0]*np.cos(a)+v[:,2]*np.sin(a); z=-v[:,0]*np.sin(a)+v[:,2]*np.cos(a)
    y=v[:,1]*np.cos(b)-z*np.sin(b); z=v[:,1]*np.sin(b)+z*np.cos(b)
    return np.column_stack((x*np.cos(c)-y*np.sin(c),-x*np.sin(c)-y*np.cos(c))),z

def parameters(label,base,t):
    h,d,r,*_=t
    if label=='sphere': return {'radius':1.0}
    p=dict(height=float(h),radius_bottom=1.,radius_top=float(1 if label=='prism' else r if label in FRUSTUM else 0),radial_segments=BASE_TYPES[base])
    if label in POLY: p.update(width=2.,depth=float(2 if base in ('square','pentagon','hexagon') else d))
    return p

def segments(label,base,t,style):
    p=parameters(label,base,t); az,el,roll=t[3:]
    if label=='sphere':
        a=np.linspace(0,2*np.pi,65); q=np.column_stack((np.cos(a),np.sin(a))); s=np.stack((q[:-1],q[1:]),1)
        if style=='all':
            q,_=project(np.column_stack((np.cos(a),np.zeros_like(a),np.sin(a))),az,el,roll); s=np.concatenate((s,np.stack((q[:-1],q[1:]),1)))
        return s
    h,r,n=p['height'],p['radius_top'],p['radial_segments']
    if base=='triangle': d=p['depth']/2; ring=np.array([[-1,-d],[1,-d],[0,d]])
    elif base in ('square','rectangle'): d=p['depth']/2; ring=np.array([[-1,-d],[1,-d],[1,d],[-1,d]])
    else: a=np.arange(n)*2*np.pi/n; ring=np.column_stack((np.cos(a),np.sin(a)))
    bot=np.column_stack((ring[:,0],np.full(n,-h/2),ring[:,1])); top=np.column_stack((ring[:,0]*r,np.full(n,h/2),ring[:,1]*r)) if r else np.array([[0,h/2,0]])
    v=np.vstack((bot,top)); q,z=project(v,az,el,roll)
    if base=='round':
        hull=ConvexHull(q).vertices; ids=list(zip(hull,np.roll(hull,-1)))
        for off in ([0,n] if r else [0]):
            for i in range(n):
                j=(i+1)%n
                if style=='all' or (off==0 and (z[i]+z[j])/2>z[:n].mean()) or (off==n and el>0): ids.append((off+i,off+j))
    else:
        faces=[list(range(n))]+([list(range(n,2*n))] if r else [])
        for i in range(n):
            j=(i+1)%n; faces.append([i,j,n+j,n+i] if r else [i,j,n])
        ids=set()
        for f in faces:
            a,b,c=v[f[:3]]; normal=np.cross(b-a,c-a)
            if normal@(v[f].mean(0)-v.mean(0))<0: normal=-normal
            _,nz=project(normal[None,:],az,el,roll)
            if style=='all' or nz[0]>1e-8: ids.update(tuple(sorted((i,j))) for i,j in zip(f,f[1:]+f[:1]))
        ids=list(ids)
    return q[np.asarray(ids,dtype=int)]

def normalize(s):
    lo=s.min(axis=(0,1)); hi=s.max(axis=(0,1)); return (s-(lo+hi)/2)/max(max(hi-lo),1e-9)
def sample(s):
    a=s[:,0]; delta=s[:,1]-a; return (a[:,None,:]+delta[:,None,:]*np.linspace(0,1,8)[None,:,None]).reshape(-1,2)
def target(ink):
    y,x=np.where(ink>0); p=np.column_stack((x,y)).astype(float); lo=p.min(0); hi=p.max(0); p=(p-(lo+hi)/2)/max(hi-lo)
    return p[np.linspace(0,len(p)-1,min(700,len(p)),dtype=int)]
def score(s,p,tree):
    q=sample(normalize(s)); return float((np.minimum(tree.query(q)[0],.2).mean()+np.minimum(cKDTree(q).query(p)[0],.2).mean())/2)


def structure_features(obs):
    x,y,w,h=obs['bbox']; center=np.array([x+(w-1)/2,y+(h-1)/2]); scale=max(w-1,h-1)
    corners=np.asarray(obs['corner_candidates_px'],float).reshape(-1,2)
    lines=np.asarray(obs['line_segments_px'],float).reshape(-1,2,2)
    return (corners-center)/scale,(lines-center)/scale

def structure_loss(s,corners,lines):
    # Compare observed features to candidate, not the total counts (hidden vertices).
    s=normalize(s); v=np.unique(np.round(s.reshape(-1,2),5),axis=0)
    cl=float(np.minimum(cKDTree(v).query(corners)[0],.15).mean()) if len(corners) else 0.
    el=0.
    if len(lines):
        delta=s[:,1]-s[:,0]; lengths=np.linalg.norm(delta,axis=1); good=lengths>1e-7
        s=s[good]; delta=delta[good]; lengths=lengths[good]
        if len(s):
            u=delta/lengths[:,None]; d=lines[:,1]-lines[:,0]; lens=np.linalg.norm(d,axis=1); ok=lens>1e-7
            if ok.any():
                lines=lines[ok]; d=d[ok]/lens[ok,None]; lens=lens[ok]
                mid=lines.mean(1); diff=mid[:,None,:]-s[None,:,0,:]
                t=np.clip(np.sum(diff*u[None,:,:],axis=2),0,lengths[None,:]); dist=np.linalg.norm(diff-t[:,:,None]*u[None,:,:],axis=2)
                ang=1-np.abs(d@u.T)
                el=float(np.average(np.minimum((dist+.06*ang).min(1),.15),weights=lens))
    return cl,el

def analyze_v1(image, label):
    if label not in LABELS_3D: raise ValueError('Nhãn không hỗ trợ')
    obs, ink = measure(image)
    x,y,w,h = obs['bbox']
    warnings = ['Single view: depth and camera pose are not uniquely determined']
    source = {}
    if label == 'sphere':
        p = {'radius':SCALE/2}
        source = {'radius':'normalized projected width'}
        if min(w,h)/max(w,h)<.8: warnings.append('Sphere silhouette is not close to circular')
    else:
        raw_height = SCALE*h/w - .30
        height = float(np.clip(raw_height,.35,5.0))
        if height != raw_height: warnings.append('Height ratio clipped')
        p = {'height':height,'radius_bottom':SCALE/2,'radius_top':0.0,'radial_segments':DEFAULT_BASE_SIDES if label in ['prism','pyramid','pyramid_frustum'] else 64}
        source = {'height':'bbox aspect ratio minus assumed projection depth','radius_bottom':'normalized projected width','radius_top':'shape constraint','radial_segments':'default'}
        if label=='prism': p['radius_top']=p['radius_bottom']
        if label in ['pyramid_frustum','cone_frustum']:
            a,b=obs['top_span_px'],obs['bottom_span_px']
            ratio=a/b if a is not None and b is not None and b>0 else None
            if ratio is None or not .12<=ratio<=.95:
                p['radius_top']=.5*p['radius_bottom']; source['radius_top']='default ratio 0.5'; warnings.append('Top/base span ambiguous; default ratio used')
            else:
                p['radius_top']=float(np.clip(ratio,.2,.9))*p['radius_bottom']; source['radius_top']='projected horizontal band ratio (heuristic)'
                if not .2<=ratio<=.9: warnings.append('Top radius ratio clipped')
        if label in ['prism','pyramid','pyramid_frustum']: warnings.append('Regular square base assumed; editable in viewer')
    result={'schema_version':'1.0','dimension':'3d','label':label,'parameters':p,'parameter_sources':source,'observations':obs,'units':'relative_model_units','axis_convention':'Y up; base in XZ; object centered','position':[0,0,0],'rotation':[0,0,0],'scale':[1,1,1],'material':{'color':'#4A90E2','wireframe':False},'warnings':warnings}
    return result, ink

def analyze_3d(image,label,base_override=None):
    obs,ink=measure(image); obs.update(features(ink)); old,_=analyze_v1(image,label)
    p=target(ink); tree=cKDTree(p); corners,lines=structure_features(obs)
    bases=POLY_BASES if label in POLY else ['round']; base1='square' if label in POLY else 'round'
    if base_override is not None and base_override not in bases: raise ValueError('Invalid base override')
    t1=[old['parameters'].get('height',2)*(np.sqrt(2) if label in POLY else 1),2,old['parameters'].get('radius_top',.5),35,25,0]
    bounds=[(.35,5),(.4,3.5),(.15,.95),(-180,180),(-65,65),(-45,45)]
    def record(base,style,t):
        s=segments(label,base,t,style); pe=score(s,p,tree)
        cl,el=structure_loss(s,corners,lines) if label in POLY else (0.,0.)
        penalty=COMPLEXITY_WEIGHT*(BASE_TYPES[base]-3) if label in POLY else 0.
        loss=pe+STRUCTURE_WEIGHT*(cl+el)/2+penalty
        return dict(base_type=base,base_sides=BASE_TYPES[base] if label in POLY else None,parameters=parameters(label,base,t),camera=dict(projection='orthographic',azimuth_deg=float(t[3]),elevation_deg=float(t[4]),roll_deg=float(t[5])),edge_style=style,projection_error=pe,vertex_loss=cl,edge_loss=el,complexity_penalty=penalty,ranking_loss=loss,fit_vector=list(map(float,t)))
    def cost(base,style,t):
        try: return record(base,style,t)['ranking_loss']
        except (ValueError,RuntimeError): return 1.
    baseline=min([record(base1,s,t1) for s in ['all','visible']],key=lambda x:x['projection_error'])
    candidates=[]
    for base in bases:
        trial=[]
        for style in ['all','visible']:
            rng=np.random.default_rng(SEED)
            ts=[np.array([np.clip(t1[i],*b) for i,b in enumerate(bounds)])]+[np.array([rng.uniform(*b) for b in bounds]) for _ in range(N_SEARCH)]
            best=min(ts,key=lambda t:cost(base,style,t)); trial.append(record(base,style,best))
            opt=minimize(lambda t:cost(base,style,t),best,method='Powell',bounds=bounds,options=dict(maxiter=2,maxfev=MAX_FEVAL,xtol=.04,ftol=.003))
            trial.append(record(base,style,np.clip(opt.x,[b[0] for b in bounds],[b[1] for b in bounds])))
        if base==base1: trial.append(baseline)
        candidates.append(min(trial,key=lambda x:x['ranking_loss']))
    candidates.sort(key=lambda x:x['ranking_loss']); auto=candidates[0]; best=next((c for c in candidates if c['base_type']==base_override),auto)
    distinct=[c for c in candidates if c['base_sides']!=auto['base_sides']]
    margin=distinct[0]['ranking_loss']-auto['ranking_loss'] if distinct else None
    warnings=['Single view: confirm base, depth and camera manually.']
    if margin is not None and margin<CONFIRM_MARGIN: warnings.append('Ambiguous base side count')
    return {**old,**best,'schema_version':'3.0','observations':obs,'warnings':warnings,'parameter_sources':{k:'projection fit / normalized model assumption' for k in best['parameters']},'candidates':candidates,'projection_error_v1':baseline['projection_error'],'projection_error_v3':best['projection_error'],'auto_base_type':auto['base_type'],'auto_base_sides':auto['base_sides'],'structure_margin':margin,'requires_user_confirmation':label in POLY and base_override is None,'user_confirmed':base_override is not None},ink
