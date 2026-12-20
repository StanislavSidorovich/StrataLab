# calc-2.py : independent recomputation for batch 2 (prep topics)
# calc:true ids (21): dm-prep-05-001,002,003,005; 08-001..008; 09-003,004; 10-003,004; 11-003,004; 12-003,004; 13-003
# All 21 covered below. (05-005 is a mode count, 08-007 a min-max check, 08-008 a z-score check.)
import statistics as st, math
import numpy as np
def line(i,w,c,e):
    ok = (abs(c-e)<=0.006) if isinstance(c,(int,float)) and isinstance(e,(int,float)) else (c==e)
    print(f"{i} | {w} | {c} | {e} | {'OK' if ok else 'MISMATCH'}")
# 05-001 conditional mean Premium
prem=[110,130,150]; std=[40,60,50]
line('dm-prep-05-001','Premium mean (key 130)',st.mean(prem),130)
line('dm-prep-05-001','global mean 540/6 (opt 90)',sum(prem+std)/6,90)
line('dm-prep-05-001','390/4 (opt 97.5)',390/4,97.5)
line('dm-prep-05-001','Standard mean (opt 50)',st.mean(std),50)
# 05-002 median
m=[28,14,90,22,16]
line('dm-prep-05-002','median (key 22)',st.median(m),22)
line('dm-prep-05-002','mean (opt 34)',st.mean(m),34)
line('dm-prep-05-002','avg(22,28) (opt 25)',(22+28)/2,25)
# 05-003 mean
s=[12,0,18,8,32]
line('dm-prep-05-003','mean (key 14)',st.mean(s),14)
line('dm-prep-05-003','70/4 (opt 17.5)',70/4,17.5)
line('dm-prep-05-003','70/6 (opt 11.67)',round(70/6,2),11.67)
line('dm-prep-05-003','median (opt 12)',st.median(s),12)
# 05-005 mode (tf, answer False: mode is Silver)
from collections import Counter
c=Counter(['Gold','Silver','Silver','Gold','Silver','Bronze'])
line('dm-prep-05-005','mode == Gold ? (answer False)',c.most_common(1)[0][0]=='Gold',False)
# 08-001 z for Carla
l=[19,12,15,15,14]
line('dm-prep-08-001','mean Logic (key z=0)',st.mean(l),15)
line('dm-prep-08-001','z Carla',(15-st.mean(l))/st.stdev(l),0)
# 08-002
p=[14,18,22,22,24]
line('dm-prep-08-002','z C1 sample sd (key -1.5)',round((14-st.mean(p))/st.stdev(p),4),-1.5)
line('dm-prep-08-002','z C1 pop sd (opt -1.68)',round((14-st.mean(p))/st.pstdev(p),2),-1.68)
line('dm-prep-08-002','-6/16 (opt -0.38)',round(-6/16,2),-0.38)
# 08-003
b=[400,1200,900,2000,650]
line('dm-prep-08-003','minmax A4 (key 1)',(2000-min(b))/(max(b)-min(b)),1)
line('dm-prep-08-003','400/1600 (opt 0.25)',400/1600,0.25)
line('dm-prep-08-003','1600/2000 (opt 0.8)',1600/2000,0.8)
# 08-004
pr=[200,350,800,500,650]
line('dm-prep-08-004','minmax D2 (key 0.25)',(350-200)/(800-200),0.25)
line('dm-prep-08-004','350/800 (opt 0.44)',round(350/800,2),0.44)
line('dm-prep-08-004','150/800 (opt 0.19)',round(150/800,2),0.19)
line('dm-prep-08-004','450/600 (opt 0.75)',450/600,0.75)
# 08-005 robust
def robust(v,x):
    q1,q2,q3=np.percentile(v,[25,50,75]); return (x-q2)/(q3-q1),q1,q2,q3
lat=[20,8,40,12,16,20,12]
r,q1,q2,q3=robust(lat,40)
line('dm-prep-08-005','robust R3 (key 3); Q1,med,Q3='+str((q1,q2,q3)),r,3)
line('dm-prep-08-005','24/32 (opt 0.75)',24/32,0.75)
line('dm-prep-08-005','24/20 (opt 1.2)',24/20,1.2)
line('dm-prep-08-005','(40-12)/8 (opt 3.5)',28/8,3.5)
# 08-006
t=[30,10,50,14,22,30,14]
r,q1,q2,q3=robust(t,10)
line('dm-prep-08-006','robust T2 (key -0.75); Q1,med,Q3='+str((q1,q2,q3)),r,-0.75)
line('dm-prep-08-006','-12/40 (opt -0.3)',-12/40,-0.3)
line('dm-prep-08-006','-12/30 (opt -0.4)',-12/30,-0.4)
# 08-007 (tf, answer False)
c=[20,45,70,30,120]
v=(45-min(c))/(max(c)-min(c))
line('dm-prep-08-007','minmax P2 (bank says 0.375 -> False)',v,0.25)
line('dm-prep-08-007','45/120 (the claimed value)',45/120,0.375)
# 08-008 (tf, answer True)
sd=[22,29,31,33,35]
line('dm-prep-08-008','z S5 sample sd (bank True)',(35-st.mean(sd))/st.stdev(sd),1)
# 09-003
x=np.array([-3,6,96])+4
line('dm-prep-09-003','log10(x+4) (key [0,1,2])',list(np.round(np.log10(x),2)),[0.0,1.0,2.0])
line('dm-prep-09-003','log10 w/o shift on 6,96 (opt 0.78,1.98)',[round(math.log10(6),2),round(math.log10(96),2)],[0.78,1.98])
line('dm-prep-09-003','ln (opt 2.30,4.61)',[round(math.log(10),2),round(math.log(100),2)],[2.30,4.61])
line('dm-prep-09-003','sqrt (opt 3.16,10)',[round(math.sqrt(10),2),10.0],[3.16,10.0])
# 09-004
x=np.array([4,25,100])
line('dm-prep-09-004','-1/sqrt(x) (key)',list(np.round(-1/np.sqrt(x),2)),[-0.5,-0.2,-0.1])
line('dm-prep-09-004','-1/x (opt)',list(np.round(-1/x,2)),[-0.25,-0.04,-0.01])
# 10-003
line('dm-prep-10-003','A 1350/9',1350/9,150); line('dm-prep-10-003','B 1120/8',1120/8,140)
line('dm-prep-10-003','1350/6 - 1120/10 (opt 113)',1350/6-1120/10,113)
# 10-004
r=[600/4,500/5,400/6]
line('dm-prep-10-004','mean of ratios (key 105.56)',round(st.mean(r),2),105.56)
line('dm-prep-10-004','aggregate 1500/15 (opt 100)',1500/15,100)
line('dm-prep-10-004','sum of ratios (opt 316.67)',round(sum(r),2),316.67)
# 11-003
line('dm-prep-11-003','columns (key 12)',3+(2-1)+1+(5-1)+(4-1),12)
line('dm-prep-11-003','opt 14',3+1+1+5+4,14); line('dm-prep-11-003','opt 15',3+2+1+5+4,15)
# 11-004
line('dm-prep-11-004','k-1 (key 11)',2+3+4+2,11); line('dm-prep-11-004','full k (14)',2+4+5+3,14)
line('dm-prep-11-004','opt 9/12',(3+4+2)*1,9); line('dm-prep-11-004','opt 12 (4+5+3)',4+5+3,12)
# 12-003
import numpy as np
d=[2,5,6,9,11,14,18,26]; w=(26-2)/4
cnt=[0]*4
for v in d:
    k=min(int((v-2)//w),3); cnt[k]+=1
line('dm-prep-12-003','width / counts (key 6,[3,2,2,1])',(w,cnt),(6.0,[3,2,2,1]))
w2=6.5; cnt=[0]*4
for v in d: cnt[min(int((v-2)//w2),3)]+=1
line('dm-prep-12-003','opt 6.5 counts [3,3,1,1]',cnt,[3,3,1,1])
# 12-004
d=[3,4,5,6,7,8,9,10,12,15,18,63]; w=(63-3)/3; cnt=[0]*3
for v in d: cnt[min(int((v-3)//w),2)]+=1
line('dm-prep-12-004','equal-width counts (mid=0)',cnt,[11,0,1])
line('dm-prep-12-004','equal-frequency per bin',len(d)/3,4)
# 13-003
line('dm-prep-13-003','before (key 48)',(32-1)+(18-1),48); line('dm-prep-13-003','after (key 7)',(5-1)+(4-1),7)
line('dm-prep-13-003','opt 50->9',32+18,50); line('dm-prep-13-003','opt 9',5+4,9)
