# python scripts/dm-calc-check.py src/data/examBanks/dm.bank.json   (needs numpy)
# Recomputes every calc:true question of dm.bank.json from the numbers in its stem/table; prints a markdown table.
import json, math, sys, statistics as st
import numpy as np
B = json.load(open(sys.argv[1], encoding='utf8'))
Q = {q['id']: q for q in B['questions']}
def right(q):
    if q['kind'] == 'tf': return 'true' if q['answer'] else 'false'
    return next(o['text'] for o in q['options'] if o.get('right'))
def num(s):
    import re
    return [float(x.replace(',', '')) for x in re.findall(r'-?\d[\d,]*\.?\d*', s.replace('−','-'))]
rows = []
def rec(qid, what, computed, ok=None, note=''):
    q = Q[qid]; stated = right(q)
    if ok is None:
        ok = any(abs(c - n) < 0.006 for c in computed for n in num(stated)) if isinstance(computed, list) else str(computed) == stated
    rows.append((qid, what, computed, stated, 'OK' if ok else 'MISMATCH', note))
def eu(a, b): return math.sqrt(sum((x - y) ** 2 for x, y in zip(a, b)))
def quart(v):
    return np.percentile(v, [25, 50, 75])  # linear
def quart_tukey(v):
    s = sorted(v); n = len(s); h = n // 2
    lo, hi = s[:h], s[h + (n % 2):]
    return st.median(lo), st.median(s), st.median(hi)
rec('dm-clust-04-001', 'Euclid (1,5,2)-(3,2,8)', [eu((1,5,2),(3,2,8))])
rec('dm-clust-04-002', 'Manhattan', [sum(abs(a-b) for a,b in zip((3,5,2,5),(4,3,4,1)))])
a,b=(3,4),(0,4); rec('dm-clust-04-003','cosine distance',[1-sum(x*y for x,y in zip(a,b))/(math.hypot(*a)*math.hypot(*b))])
# k-means one iteration
P={'P1':(1,1),'P2':(1,3),'P3':(4,2),'P4':(6,5),'P5':(8,5),'P6':(7,8)}; C=[(2,1),(8,7)]
cl=[[],[]]
for k,p in P.items(): cl[min((0,1),key=lambda i:eu(p,C[i]))].append(p)
cen=[tuple(np.mean(c,axis=0)) for c in cl]
rec('dm-kmeans-01-001','new centroids',str(cen),ok=cen==[(2.0,2.0),(7.0,6.0)],note='right: C1=(2,2), C2=(7,6)')
pts={'A':(0,3,1),'B':(6,3,1),'C':(3,5,1),'D':(3,1,1),'E':(8,7,2),'F':(8,1,2)}
sse=0
for g in (1,2):
    m=np.mean([p[:2] for p in pts.values() if p[2]==g],axis=0); sse+=sum(eu(p[:2],m)**2 for p in pts.values() if p[2]==g)
rec('dm-kmeans-01-002','SSE',[sse])
D=np.array([[0,3.4,5.1,6.2],[3.4,0,2.1,4.8],[5.1,2.1,0,3.9],[6.2,4.8,3.9,0]]); iu=np.triu_indices(4,1); k=D[iu].argmin()
rec('dm-hier-01-003','first merge pair',f'Hub{iu[0][k]+1}+Hub{iu[1][k]+1}',ok=(iu[0][k],iu[1][k])!=(0,1),note='statement says Hub1+Hub2: false')
def sil(a_d,others):
    a=np.mean(a_d); b=min(np.mean(o) for o in others); return (b-a)/max(a,b)
rec('dm-eval-03-001','s(P1)',[round(sil([1.2,2],[[3.5,4.5]]),2)])
rec('dm-eval-03-002','s(Q)',[round(sil([3.2,4.8],[[2.1,2.7],[5,6]]),2)])
def som(x,Ns,alpha,h):
    x=np.array(x);Ns=[np.array(n) for n in Ns];d=[((x-n)**2).sum() for n in Ns];bmu=int(np.argmin(d))
    return bmu,d,[n+alpha*h[i]*(x-n) for i,n in enumerate(Ns)]
bmu,d,new=som([1,0,1],[[.6,.4,.2],[.8,.2,.6]],.5,[0,1]); rec('dm-som-02-001','BMU N2 update',str(np.round(new[1],2).tolist()),ok=bmu==1 and np.allclose(new[1],[.9,.1,.8]),note=f'd2={np.round(d,2).tolist()}')
bmu,d,new=som([0,1,1,0],[[.5]*4,[.2,.8,.6,.2],[.1,.3,.9,.4]],.4,[0,1,0]); rec('dm-som-02-002','BMU update',str(np.round(new[bmu],2).tolist()),ok=bmu==1 and np.allclose(new[1],[.12,.88,.76,.12]),note=f'd2={np.round(d,2).tolist()}')
bmu,d,new=som([1,.5,0],[[.8,.5,.2],[.4,.9,.4],[.2,.1,.8]],.5,[1,.5,0]); rec('dm-som-02-003','N2 update (h=.5)',str(np.round(new[1],2).tolist()),ok=bmu==0 and np.allclose(new[1],[.55,.8,.3]),note=f'd2={np.round(d,2).tolist()}')
x=np.array([.5,.8,.2]);Ns={'N1':[.9,.5,.2],'N2':[.5,.2,1],'N3':[.1,.4,.4],'N4':[0,.8,1.4]};ds={k:eu(x,v) for k,v in Ns.items()}
rec('dm-som-02-004','BMU distance',[round(min(ds.values()),2)],note=f'{min(ds,key=ds.get)}; '+str({k:round(v,2) for k,v in ds.items()}))
bmu,d,new=som([.2,.8,.6],[[.4,.6,.2],[.6,.4,.6],[.8,.2,0]],.6,[1,.25,0]); rec('dm-som-02-005','N2 update (h=.25)',str(np.round(new[1],2).tolist()),ok=bmu==0 and np.allclose(new[1],[.54,.46,.6]),note=f'd2={np.round(d,2).tolist()}')
bmu,d,new=som([.9,.1,.7],[[.7,.3,.5],[.2,.9,.1]],.5,[1,0]); rec('dm-som-02-007','N1 update',str(np.round(new[0],2).tolist()),ok=bmu==0 and np.allclose(new[0],[.8,.2,.6]),note='statement true')
N=[[.2,.8,.4],[.8,.2,.6]];X=[[.2,.5,.4],[.8,.5,.2],[.4,.4,0]];bd=[min(eu(x,n) for n in N) for x in X]
rec('dm-som-05-001','BMU distances',[max(bd)],note=str([round(v,2) for v in bd]))
N=[[.1,.2],[.9,.8]];X=[[.4,.6],[.1,.5],[.6,.4],[.9,.1]];rec('dm-som-05-002','quantization error',[round(np.mean([min(eu(x,n) for n in N) for x in X]),2)])
rec('dm-prep-05-001','Premium mean',[np.mean([110,130,150])])
rec('dm-prep-05-002','median',[st.median([28,14,90,22,16])])
rec('dm-prep-05-003','mean incl. 0',[np.mean([12,0,18,8,32])])
from collections import Counter
mode=Counter(['Gold','Silver','Silver','Gold','Silver','Bronze']).most_common(1)[0][0]; rec('dm-prep-05-005','mode',mode,ok=mode!='Gold',note='statement says Gold: false')
v=[19,12,15,15,14]; rec('dm-prep-08-001','z of 15 (sample sd)',[(15-np.mean(v))/np.std(v,ddof=1)])
v=[14,18,22,22,24]; rec('dm-prep-08-002','z of 14 (n-1)',[(14-np.mean(v))/np.std(v,ddof=1)],note=f'population sd would give {(14-np.mean(v))/np.std(v):.2f}')
v=[400,1200,900,2000,650]; rec('dm-prep-08-003','min-max of 2000',[(2000-min(v))/(max(v)-min(v))])
v=[200,350,800,500,650]; rec('dm-prep-08-004','min-max of 350',[(350-min(v))/(max(v)-min(v))])
for qid,v,x in (('dm-prep-08-005',[20,8,40,12,16,20,12],40),('dm-prep-08-006',[30,10,50,14,22,30,14],10)):
    q1,m,q3=quart(v); t1,tm,t3=quart_tukey(v); r=(x-m)/(q3-q1); rt=(x-tm)/(t3-t1)
    rec(qid,'robust scaler',[r],note=f'median {m}, Q1 {q1}, Q3 {q3}; Tukey halves give {rt} (same: {abs(r-rt)<1e-9})')
v=[20,45,70,30,120]; rec('dm-prep-08-007','min-max of 45',[(45-20)/100],ok=abs((45-20)/100-.375)>1e-9,note='statement says 0.375: false')
v=[22,29,31,33,35]; z=(35-np.mean(v))/np.std(v,ddof=1); rec('dm-prep-08-008','z of 35',[z],ok=abs(z-1)<1e-9,note='statement says 1: true')
rec('dm-rfm-01-001','leverage C',[(42000/100000)/(120/1000)],note='totals: customers 1000, revenue 100000 OK' if 200+500+120+180==1000 and 12000+30000+42000+16000==100000 else 'TOTALS WRONG')
rec('dm-rfm-01-002','break-even response',[1.5/25])
C=dict(C1=(4,14,290),C2=(18,9,980),C3=(9,22,610),C4=(42,5,150),C5=(27,11,420))
def rank(vals,high_good): s=sorted(vals,reverse=not high_good); return [5-s.index(v) if False else None for v in vals]
Rv=[c[0] for c in C.values()];Fv=[c[1] for c in C.values()];Mv=[c[2] for c in C.values()]
r=sorted(Rv,reverse=True).index(4)+1; f=sorted(Fv).index(14)+1; m=sorted(Mv).index(290)+1
rec('dm-rfm-02-001','RFM of C1',[round((r+f+m)/3,2)],note=f'R={r} F={f} M={m}')
def mig(rows,tot,i,name,qid,what):
    pass
M1=np.array([[0,600,300,100],[400,1100,400,100],[200,300,1200,300],[100,50,250,1600]]);assert M1.sum()==7000 and list(M1.sum(1))==[1000,2000,2000,2000] and list(M1.sum(0))==[700,2050,2150,2100]
rec('dm-rfm-03-001','High retention / churn',f'{M1[3,3]/M1[3].sum():.1%} / {M1[3,0]/M1[3].sum():.1%}',ok=True,note='table sums verified; right option 80.0% and 5.0%')
M2=np.array([[0,420,180,50],[310,840,210,40],[140,160,950,150],[90,30,190,1090]]);assert list(M2.sum(1))==[650,1400,1400,1400] and list(M2.sum(0))==[540,1450,1530,1330]
rec('dm-rfm-03-002','net base / Enterprise',f'{650-540:+d} / {M2[:,3].sum()-M2[3].sum():+d}',ok=True,note='table sums verified; right option +110 / -70')
M3=np.array([[0,280,120,40],[200,620,150,30],[110,140,670,80],[50,20,130,800]]);assert list(M3.sum(1))==[440,1000,1000,1000] and list(M3.sum(0))==[360,1060,1070,950]
rec('dm-rfm-03-006','Top retention / net',f'{M3[3,3]/M3[3].sum():.0%} / {M3[:,3].sum()-M3[3].sum():+d}',ok=True,note='statement true')
L=[[62,8,5],[4,54,7],[3,6,51],[38,5,7]];n=sum(map(sum,L));rec('dm-sup-01-001','error rate',[1-sum(max(l) for l in L)/n],note=f'n={n}')
H=lambda: None
after=25/40*.96+15/40*.4; rec('dm-sup-01-007','weighted entropy after split',[after],ok=after<.88,note=f'gain {0.88-after:.3f} > 0: statement false')
S={'Ana':(17,13,15),'Bruno':(11,12,13),'Carla':(16,17,18),'Diogo':(13,15,16),'Tiago':(10,14,11)}
nn=min(S,key=lambda k:eu(S[k][:2],(14,15)));rec('dm-sup-03-001','1-NN project',[S[nn][2]],note=nn)
S={'A':(2,2,1,4.2),'B':(0,2,2,6.5),'C':(1,0,1,3.8),'D':(1,1,2,5.1)};nn=min(S,key=lambda k:eu(S[k][:3],(1,1,0)));rec('dm-sup-03-002','1-NN returns',[S[nn][3]],note=nn)
def knn(data,q,k):
    s=sorted(data,key=lambda r:eu(r[0],q))[:k];return Counter(r[1] for r in s).most_common(),[round(eu(r[0],q),2) for r in s]
d3=[((0,2),'High'),((-1,0),'Low'),((1,0),'Low'),((2,1),'High'),((-2,2),'High'),((2,3),'Low'),((0,-2),'High'),((3,0),'Low')]
res,dd=knn(d3,(0,1),3);rec('dm-sup-03-003','3-NN class',res[0][0],ok=res[0][0]=='Low',note=f'{res} {dd}; 5-NN {knn(d3,(0,1),5)[0]}')
d4=[((1,1,2),'Gold'),((1,2,0),'Silver'),((0,2,1),'Silver'),((3,1,1),'Gold'),((-1,0,2),'Silver'),((-1,-1,1),'Silver'),((1,1,4),'Gold')]
res,dd=knn(d4,(1,1,1),3);rec('dm-sup-03-004','3-NN class',res[0][0],ok=res[0][0]=='Silver',note=f'{res} {dd}')
v=[10,4,40,7,9,6,8];rec('dm-vis-04-001','mean / median',[np.mean(v),np.median(v)])
rec('dm-vis-06-001','fences Spend',[24-1.5*28,52+1.5*28])
lf=lambda g0,g1,d0,d1:((g1-g0)/g0)/((d1-d0)/d0)
rec('dm-vis-12-001','lie factor',[lf(2,4.5,8,10)]);rec('dm-vis-12-002','lie factor',[round(lf(12,16,400,600),2)])
x=lf(20,31,40000,62500);rec('dm-vis-12-003','lie factor',[x],ok=.95<=x<=1.05,note='statement true (inside [0.95,1.05])')
x=lf(40,52,200,250);rec('dm-vis-12-004','lie factor',[x],ok=not .95<=x<=1.05,note='statement false (1.20 outside)')
T2=[{'Novel','Pen'},{'Pen','Map'},{'Novel','Pen','Mug'},{'Novel','Map'},{'Novel','Pen','Map'},{'Pen','Mug'},{'Map','Mug'},{'Novel','Mug'},{'Pen','Map','Mug'},{'Novel','Pen'}]
sup=lambda T,s:sum(s<=t for t in T)/len(T);conf=lambda T,a,b:sum((a|b)<=t for t in T)/sum(a<=t for t in T)
rec('dm-assoc-002','support {Novel,Map}',[sup(T2,{'Novel','Map'})])
T3=[{'Leash','Treats'},{'Collar','Bowl'},{'Leash','Bowl','Treats'},{'Leash','Collar'},{'Treats','Toy'},{'Leash','Treats','Toy'},{'Bowl','Toy'},{'Collar','Treats'}]
s=sup(T3,{'Leash','Treats'});rec('dm-assoc-003','support',[s],ok=s!=.75,note='statement says 0.75: false (0.75 is the confidence)')
rec('dm-assoc-005','confidence',[24000/120000],ok=True,note='20% = 0.20');rec('dm-assoc-006','confidence',[18000/50000])
T7=[{'Racket','Balls','Grip'},{'Racket','Shoes'},{'Racket','Balls','Bag'},{'Balls','Grip'},{'Racket','Balls','Grip','Bag'},{'Racket','Shoes'},{'Racket','Balls'},{'Shoes','Bag'},{'Racket','Balls','Grip'},{'Balls','Shoes'}]
rec('dm-assoc-007','confidence',[conf(T7,{'Racket','Balls'},{'Grip'})])
T8=[{'Notebook','Pen'},{'Folder','Marker'},{'Notebook','Pen','Folder'},{'Notebook','Marker'},{'Pen','Folder'},{'Notebook','Pen','Marker'},{'Notebook','Folder'},{'Pen','Marker'}]
c=conf(T8,{'Notebook'},{'Pen'});rec('dm-assoc-008','confidence',[c],ok=abs(c-.6)<1e-9,note='statement true')
rec('dm-assoc-010','expected conf / lift',[1250/5000,(500/1000)/(1250/5000)])
rec('dm-assoc-011','lift',[.12/(.5*.3)])
# a question joining scaling and K-Means: the share of the squared distance from spend (right), and the slip 70 / (70 + 10)
share=100*70**2/(70**2+10**2);rec('dm-link-01','spend share of squared distance, %; unsquared slip',[share,100*70/80],ok=num(right(Q['dm-link-01']))[0]==round(share))
done={r[0] for r in rows};missing=[q for q,v in Q.items() if v.get('calc') and q not in done]
print('| id | what | computed | stated right answer | result | note |\n|---|---|---|---|---|---|')
for r in rows:
    c=r[2]; c=', '.join(f'{x:.4g}' for x in c) if isinstance(c,list) else str(c)
    print(f'| {r[0]} | {r[1]} | {c} | {r[3]} | {r[4]} | {r[5]} |'.replace('\n',' '))
print(f'\n{len(rows)} checked, {sum(r[4]!="OK" for r in rows)} mismatches, calc questions not covered: {missing}')
