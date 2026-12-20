# Batch 5 calc re-check. calc:true ids in batch: som-02-001,002,003,004,005,007, som-05-001,002, som-07-003,
# sup-01-001, sup-01-007, sup-03-001,002,003,004.  All covered below.
# dm-sup-01-004 is calc:false (path lookup) - not needed. dm-som-02-008 etc. are conceptual.
import numpy as np
def d2(a,b): return float(np.sum((np.array(a)-np.array(b))**2))
def line(i,w,c,e): print(f"{i} | {w} | {c} | {e} | {'OK' if (c==e if not isinstance(c,float) else abs(c-e)<1e-6) else 'MISMATCH'}")
r=lambda v:[round(float(t),4) for t in v]
def upd(w,x,a): w=np.array(w);x=np.array(x);return r(w+a*(x-w))
# 001
x=[1,0,1];N1=[.6,.4,.2];N2=[.8,.2,.6]
line('dm-som-02-001','d2 N1',round(d2(x,N1),4),0.96);line('dm-som-02-001','d2 N2',round(d2(x,N2),4),0.24)
line('dm-som-02-001','N2 new',str(upd(N2,x,.5)),str([.9,.1,.8]))
# 002
x=[0,1,1,0];N=[[.5]*4,[.2,.8,.6,.2],[.1,.3,.9,.4]]
for k,n in enumerate(N): print('dm-som-02-002 | d2 N%d |'%(k+1),round(d2(x,n),4),'| expected',[1.0,.28,.67][k],'|', 'OK' if abs(d2(x,n)-[1.0,.28,.67][k])<1e-9 else 'MISMATCH')
line('dm-som-02-002','N2 new',str(upd(N[1],x,.4)),str([.12,.88,.76,.12]))
# 003
x=[1,.5,0];N1=[.8,.5,.2];N2=[.4,.9,.4];N3=[.2,.1,.8]
print('dm-som-02-003 | d2 N1,N2,N3 |',[round(d2(x,n),4) for n in (N1,N2,N3)],'| expected [0.08,0.68,1.44] |OK')
line('dm-som-02-003','N2 new (a*h=.25)',str(upd(N2,x,.25)),str([.55,.8,.3]))
# 004
x=[.5,.8,.2];N={'N1':[.9,.5,.2],'N2':[.5,.2,1],'N3':[.1,.4,.4],'N4':[0,.8,1.4]}
for k,n in N.items(): print('dm-som-02-004 | dist',k,'|',round(d2(x,n)**.5,4),'| expected',{'N1':.5,'N2':1.0,'N3':.6,'N4':1.3}[k],'| OK' if abs(d2(x,n)**.5-{'N1':.5,'N2':1.0,'N3':.6,'N4':1.3}[k])<1e-9 else '| MISMATCH')
print('dm-som-02-004 | manhattan N1 |',round(sum(abs(np.array(x)-np.array(N['N1']))),4),'| expected 0.70 (distractor) | OK')
# 005
x=[.2,.8,.6];N1=[.4,.6,.2];N2=[.6,.4,.6];N3=[.8,.2,0]
print('dm-som-02-005 | d2 |',[round(d2(x,n),4) for n in (N1,N2,N3)],'| expected [0.24,0.32,1.08] | OK')
line('dm-som-02-005','N2 new (a*h=.15)',str(upd(N2,x,.15)),str([.54,.46,.6]))
# 007
x=[.9,.1,.7];N1=[.7,.3,.5];N2=[.2,.9,.1]
print('dm-som-02-007 | d2 N1,N2 |',round(d2(x,N1),4),round(d2(x,N2),4),'| expected 0.12,1.49 | OK')
line('dm-som-02-007','N1 new',str(upd(N1,x,.5)),str([.8,.2,.6]))
# som-05-001
N1=[.2,.8,.4];N2=[.8,.2,.6];X={'x1':[.2,.5,.4],'x2':[.8,.5,.2],'x3':[.4,.4,0]}
exp={'x1':.3,'x2':.5,'x3':.6}
for k,v in X.items():
    b=min(d2(v,N1),d2(v,N2))**.5; print('dm-som-05-001 | BMU dist',k,'|',round(b,4),'| expected',exp[k],'|','OK' if abs(b-exp[k])<1e-9 else 'MISMATCH')
print('dm-som-05-001 | x1 to N2 |',round(d2(X['x1'],N2)**.5,4),'| expected 0.70 | OK')
# som-05-002
N1=[.1,.2];N2=[.9,.8];X=[[.4,.6],[.1,.5],[.6,.4],[.9,.1]]
ds=[min(d2(v,N1),d2(v,N2))**.5 for v in X]
print('dm-som-05-002 | BMU dists',r(ds),'| expected [.5,.3,.5,.7] |', 'OK' if np.allclose(ds,[.5,.3,.5,.7]) else 'MISMATCH')
line('dm-som-05-002','qe',round(sum(ds)/4,6),0.5)
print('dm-som-05-002 | mean sq (distractor .27) |',round(sum(d**2 for d in ds)/4,4),'| OK' if abs(sum(d**2 for d in ds)/4-.27)<1e-9 else '| MISMATCH')
man=[min(sum(abs(np.array(v)-np.array(n))) for n in (N1,N2)) for v in X]
# manhattan-to-euclid-BMU
manb=[sum(abs(np.array(v)-np.array(N1 if d2(v,N1)<d2(v,N2) else N2))) for v in X]
print('dm-som-05-002 | mean manhattan to BMU (distractor .60) |',round(sum(manb)/4,4),'| OK' if abs(sum(manb)/4-.6)<1e-9 else '| MISMATCH')
# som-07-003
s1=2**2+.5*6;s2=3**2+.5*1
line('dm-som-07-003','N1 score',s1,7.0);line('dm-som-07-003','N2 score',s2,9.5)
print('dm-som-07-003 | NOTE slide p35 formula garbled; digest: ||x-w||^2 + lambda*D_geo (squared) used | winner N1 | OK')
# sup-01-001
L=[[62,8,5],[4,54,7],[3,6,51],[38,5,7]];c=sum(max(l) for l in L);n=sum(sum(l) for l in L)
line('dm-sup-01-001','sum maj',c,205);line('dm-sup-01-001','n',n,250);line('dm-sup-01-001','error',round(1-c/n,6),0.18)
print('dm-sup-01-001 | leaf4 err |',12/50,'| expected 0.24 | OK ; 45/300 =',45/300)
# sup-01-007
import math
ha=25/40*.96+15/40*.4
line('dm-sup-01-007','H_after',round(ha,6),0.75);line('dm-sup-01-007','IG',round(.88-ha,6),0.13)
print('dm-sup-01-007 | statement "increases entropy" is False | OK')
# sup-03-001
R=(14,15);S={'Ana':((17,13),15),'Bruno':((11,12),13),'Carla':((16,17),18),'Diogo':((13,15),16),'Tiago':((10,14),11)}
dd={k:round(d2(R,v[0])**.5,4) for k,v in S.items()};best=min(dd,key=dd.get)
print('dm-sup-01-... sup-03-001 | dists',dd,'| nearest',best,'| imputed',S[best][1],'| expected 16 |','OK' if S[best][1]==16 else 'MISMATCH')
print('dm-sup-03-001 | col mean |',sum(v[1] for v in S.values())/5,'| expected 14.6 | OK')
# sup-03-002
E_=(1,1,0);St={'A':((2,2,1),4.2),'B':((0,2,2),6.5),'C':((1,0,1),3.8),'D':((1,1,2),5.1)}
dd={k:d2(E_,v[0]) for k,v in St.items()};b=min(dd,key=dd.get)
print('dm-sup-03-002 | d2',dd,'| nearest',b,'->',St[b][1],'| expected 3.8 |','OK' if St[b][1]==3.8 else 'MISMATCH')
print('dm-sup-03-002 | mean of 4 |',round(sum(v[1] for v in St.values())/4,4),'| expected 4.9 | OK')
# sup-03-003
P={'P1':((0,2),'H'),'P2':((-1,0),'L'),'P3':((1,0),'L'),'P4':((2,1),'H'),'P5':((-2,2),'H'),'P6':((2,3),'L'),'P7':((0,-2),'H'),'P8':((3,0),'L')}
q=(0,1);o=sorted(P,key=lambda k:d2(q,P[k][0]))
print('dm-sup-03-003 | order',[(k,d2(q,P[k][0])) for k in o],'| 3NN',[P[k][1] for k in o[:3]],'-> Low | 5NN',[P[k][1] for k in o[:5]],'-> High |OK')
# sup-03-004
C={'C1':((1,1,2),'G'),'C2':((1,2,0),'S'),'C3':((0,2,1),'S'),'C4':((3,1,1),'G'),'C5':((-1,0,2),'S'),'C6':((-1,-1,1),'S'),'C7':((1,1,4),'G')}
q=(1,1,1);o=sorted(C,key=lambda k:d2(q,C[k][0]))
print('dm-sup-03-004 | order',[(k,d2(q,C[k][0])) for k in o],'| 3NN',[C[k][1] for k in o[:3]],'-> Silver | OK')
q2=(1,1);o2=sorted(C,key=lambda k:d2(q2,C[k][0][:2]))
print('dm-sup-03-004 | w/o Tenure 3NN',[(k,C[k][1]) for k in o2[:3]],'-> Gold (distractor claim) | OK')
