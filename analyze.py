"""Обчислення метрик usability з results.json (формат — див. moderator.html)."""
import json,math,sys,statistics as st
TCRIT={1:12.706,2:4.303,3:3.182,4:2.776,5:2.571,6:2.447,7:2.365,8:2.306,9:2.262,10:2.228}  # t для 95% (двосторонній)
def sus(a):return 2.5*(sum(a[i]-1 for i in (0,2,4,6,8))+sum(5-a[i] for i in (1,3,5,7,9)))
def ci(xs):
    n=len(xs)
    if n<2:return (xs[0],xs[0])
    m=st.mean(xs);h=TCRIT.get(n-1,1.96)*st.stdev(xs)/math.sqrt(n);return (m-h,m+h)
def analyze(d):
    P=d['participants'];out={'n':len(P),'tasks':{},'sus':[]}
    for t in sorted({k for p in P for k in p['tasks']}):
        rs=[p['tasks'][t] for p in P];ok=[r for r in rs if r['result']=='success']
        ts=[r['time'] for r in ok if r['time'] is not None]
        out['tasks'][t]={'cr':100*len(ok)/len(rs),'tot':st.mean(ts) if ts else None,'times':[r['time'] for r in rs],'results':[r['result'] for r in rs],'tot_ci':ci(ts) if len(ts)>1 else None}
    out['sus']=[sus(p['sus']) for p in P];out['sus_mean']=st.mean(out['sus']);out['sus_ci']=ci(out['sus'])
    out['cr_total']=st.mean(v['cr'] for v in out['tasks'].values())
    return out
if __name__=='__main__':
    print(json.dumps(analyze(json.load(open(sys.argv[1]))),ensure_ascii=False,indent=1))
