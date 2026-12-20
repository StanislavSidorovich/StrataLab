# Batch 4 calc audit. calc:true ids (23): clust-04-001,-002,-003,-005; kmeans-01-001,-002; hier-01-003; eval-03-001,-002,-005;
# clust-05-001,-002; clust-06-001,-002; eval-04-001,-002; clust-07-005; clust-08-003; kmeans-02-004; hier-02-004,-005;
# dbscan-02-003; eval-02-003.  All 23 covered below (clust-07-005 and dbscan-02-003 are simple arithmetic/rule lookups).
import math, itertools
from collections import Counter
def r(id,what,comp,exp):
    ok = (abs(comp-exp)<0.006) if isinstance(comp,float) or isinstance(exp,float) else comp==exp
    if isinstance(comp,(tuple,list)) or isinstance(comp,str): ok = comp==exp
    print(f"{id} | {what} | {comp} | {exp} | {'OK' if ok else 'MISMATCH'}")
def ranks(v): s=sorted(v); return [s.index(x)+1 for x in v]
# clust-04-001
P,Q=(1,5,2),(3,2,8)
r('dm-clust-04-001','euclid P,Q',math.dist(P,Q),7.0)
# clust-04-002
S1,S2=(3,5,2,5),(4,3,4,1)
r('dm-clust-04-002','manhattan S1,S2',sum(abs(a-b) for a,b in zip(S1,S2)),9)
# clust-04-003
A,B=(3,4),(0,4)
cs=sum(a*b for a,b in zip(A,B))/(math.hypot(*A)*math.hypot(*B)); r('dm-clust-04-003','cosine dist',1-cs,0.20)
# clust-04-005
w=[0.25,2.0];p=(1,2);q=(5,5)
r('dm-clust-04-005','weighted euclid',math.sqrt(sum(wi*(a-b)**2 for wi,a,b in zip(w,p,q))),4.69)
# kmeans-01-001
pts={'P1':(1,1),'P2':(1,3),'P3':(4,2),'P4':(6,5),'P5':(8,5),'P6':(7,8)};C=[(2,1),(8,7)]
asg={k:min(range(2),key=lambda i:(v[0]-C[i][0])**2+(v[1]-C[i][1])**2) for k,v in pts.items()}
new=[tuple(sum(pts[k][d] for k in pts if asg[k]==i)/sum(1 for k in pts if asg[k]==i) for d in (0,1)) for i in range(2)]
r('dm-kmeans-01-001','updated centroids',new,[(2.0,2.0),(7.0,6.0)])
# kmeans-01-002
cl={'C1':[(0,3),(6,3),(3,5),(3,1)],'C2':[(8,7),(8,1)]};tot=0
for k,v in cl.items():
    c=(sum(x for x,_ in v)/len(v),sum(y for _,y in v)/len(v)); s=sum((x-c[0])**2+(y-c[1])**2 for x,y in v); print('   ',k,c,s); tot+=s
r('dm-kmeans-01-002','total SSE',tot,44.0)
# hier-01-003
D={(1,2):3.4,(1,3):5.1,(1,4):6.2,(2,3):2.1,(2,4):4.8,(3,4):3.9}
m=min(D,key=D.get); r('dm-hier-01-003','first merge pair (stem claims (1,2) -> answer False)',m,(2,3))
# eval-03-001
a=(1.2+2)/2;b=(3.5+4.5)/2;r('dm-eval-03-001','s(P1)',round((b-a)/max(a,b),2),0.60)
print('   distractors',round((b-a)/(a+b),2),round((3.5-a)/3.5,2),round((b-(0+1.2+2)/3)/b,2))
# eval-03-002
a=(3.2+4.8)/2;b=min((2.1+2.7)/2,(5+6)/2);r('dm-eval-03-002','s(Q)',round((b-a)/max(a,b),2),-0.40)
print('   distractors',round((5.5-a)/max(a,5.5),2),round((b-a)/min(a,b),2),round((a-b)/max(a,b),2))
# eval-03-005
a=2.5;b=min(2.0,5.0);r('dm-eval-03-005','s(X)',round((b-a)/max(a,b),2),-0.20)
print('   distractors',round((3.5-a)/3.5,2),round((b-a)/min(a,b),2))
# clust-05-001
X=[1,2,3,4,5];Y=[5,2,3,4,1]
def pear(X,Y):
    mx,my=sum(X)/len(X),sum(Y)/len(Y)
    return sum((x-mx)*(y-my) for x,y in zip(X,Y))/math.sqrt(sum((x-mx)**2 for x in X)*sum((y-my)**2 for y in Y))
r('dm-clust-05-001','pearson',round(pear(X,Y),2),-0.60)
# clust-05-002
r('dm-clust-05-002','pearson (expect 0.00 -> True)',round(pear([-2,-1,0,1,2],[4,1,0,1,4]),2)+0.0,0.0)
# clust-06-001
X=[10,20,35,60,100];Y=[4,12,18,9,30];rx,ry=ranks(X),ranks(Y);d2=sum((a-b)**2 for a,b in zip(rx,ry));n=5
print('   ranks',rx,ry,'sum d2',d2)
r('dm-clust-06-001','spearman',1-6*d2/(n*(n*n-1)),0.70)
# clust-06-002
r('dm-clust-06-002','spearman n=4 d2=4 (expect 0.60 -> True)',1-6*4/(4*15),0.60)
# eval-04-001
nl=-2*-200;r('dm-eval-04-001','BIC,AIC',(nl+12*5,2*12+nl),(460,424))
# eval-04-002
bA=-2*-150+10*6;bB=-2*-140+15*6;r('dm-eval-04-002','BIC A,B (A preferred -> True)',(bA,bB),(360,370)); print('   A<B',bA<bB)
# clust-07-005
r('dm-clust-07-005','churn A,B',(30/200,30/50),(0.15,0.60))
# clust-08-003
r('dm-clust-08-003','u_i4',round(1-(0.42+0.31+0.19),2),0.08)
# kmeans-02-004
R=[('Gold','North','Annual','Mobile'),('Gold','South','Annual','Desktop'),('Silver','North','Annual','Mobile')]
mode=tuple(Counter(col).most_common(1)[0][0] for col in zip(*R))
ham=lambda u,v:sum(x!=y for x,y in zip(u,v))
r('dm-kmeans-02-004','sum hamming to mode',sum(ham(x,mode) for x in R),3)
print('   mode',mode,'pairwise sum',sum(ham(u,v) for u,v in itertools.combinations(R,2)))
# hier-02-004
r('dm-hier-02-004','average linkage',(2+6+4+8)/4,5.0)
# hier-02-005
ess=lambda v:sum((x-sum(v)/len(v))**2 for x in v)
r('dm-hier-02-005','ESS increase',ess([2,4,6,8,10])-ess([2,4,6])-ess([8,10]),30.0)
print('   ESS(A),ESS(B),ESS(AB)',ess([2,4,6]),ess([8,10]),ess([2,4,6,8,10]))
# dbscan-02-003 (rule lookup)
D_=8;r('dm-dbscan-02-003','MinPts=2D for noisy data (slide: minPts=2D)',2*D_,16)
# eval-02-003
c1=[(0,0),(6,8)];c2=[(10,0),(10,6)]
def sse(v,c): return sum((x-c[0])**2+(y-c[1])**2 for x,y in v)
r('dm-eval-02-003','total SSE',sse(c1,(3,4))+sse(c2,(10,3)),68.0)
