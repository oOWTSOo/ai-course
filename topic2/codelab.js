/* Code Lab: runs the RoboFleet notebook cell by cell in the browser.
   Data = the exact robofleet_raw.csv produced by the notebook (seed 42) + scikit-learn's own split indices. */
{
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const NA=v=>v==null||(typeof v==='number'&&Number.isNaN(v));
const nn=a=>a.filter(v=>!NA(v));
const mean=a=>{a=nn(a);return a.reduce((s,x)=>s+x,0)/a.length};
const sd=(a,dd=0)=>{a=nn(a);const m=mean(a);return Math.sqrt(a.reduce((s,x)=>s+(x-m)**2,0)/(a.length-dd))};
const quant=(a,p)=>{const s=nn(a).sort((x,y)=>x-y),i=(s.length-1)*p,lo=Math.floor(i),hi=Math.ceil(i);return s[lo]+(s[hi]-s[lo])*(i-lo)};
const med=a=>quant(a,.5);
const mode=a=>{const c=new Map();nn(a).forEach(v=>c.set(v,(c.get(v)||0)+1));const mx=Math.max(...c.values());const t=[...c].filter(e=>e[1]===mx).map(e=>e[0]);return t.sort((x,y)=>x<y?-1:x>y?1:0)[0]};
const fx=(v,d)=>NA(v)?'NaN':Number(v).toFixed(d);
const pct=(v,d=1)=>(v*100).toFixed(d)+'%';
const toNum=v=>{if(typeof v==='number')return v;if(v==null)return null;const t=String(v).trim();return /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(t)?Number(t):null};
const pad=(s,n)=>String(s).padEnd(n),lpad=(s,n)=>String(s).padStart(n);
const pyList=a=>'['+a.map(v=>typeof v==='string'?`'${v}'`:v).join(', ')+']';
const py=v=>typeof v==='string'?`"${v}"`:v===true?'True':v===false?'False':v==null?'None':Array.isArray(v)?'['+v.map(py).join(', ')+']':String(v);
const M=v=>`\u0001${v}\u0002`;   // mark a parameter inside code

/* ---------- tiny DataFrame helpers ---------- */
const NUMF=["hours_since_maintenance","payload_kg","ambient_temp_c","humidity_pct","joint_temp_c","motor_current_a","vibration_mm_s","position_error_mm","cycle_time_s","power_kw"];
const NOMF=["robot_type","manufacturer","task_type","shift"],ORDF=["lubrication_status"];
const TARGET="failure_next_24h",LEAK="downtime_minutes_next_24h";
let D=null;
const frame=(cols,c,idx)=>({cols,c,idx,n:idx.length});
const take=(df,pos,cols=df.cols)=>{const c={};cols.forEach(k=>c[k]=pos.map(p=>df.c[k][p]));return frame(cols,c,pos.map(p=>df.idx[p]))};
const copy=df=>{const c={};df.cols.forEach(k=>c[k]=[...df.c[k]]);return frame([...df.cols],c,[...df.idx])};
function colFmt(vals,isFloat){const v=nn(vals);if(!isFloat)return x=>NA(x)?'NaN':String(x);let d=0;v.forEach(x=>{const s=String(x),i=s.indexOf('.');if(i>=0)d=Math.max(d,s.length-i-1)});d=Math.min(Math.max(d,1),6);return x=>NA(x)?'NaN':Number(x).toFixed(d)}
function table(df,opt={}){const cols=opt.cols||df.cols,n=Math.min(df.n,opt.n??df.n),dec=opt.dec;
 const fm={};cols.forEach(k=>{const v=df.c[k].slice(0,n);const isF=v.some(x=>typeof x==='number'&&!Number.isInteger(x))||opt.forceFloat?.includes(k);fm[k]=dec!=null&&v.every(x=>typeof x==='number'||NA(x))&&isF?(x=>fx(x,dec)):colFmt(v,isF)});
 let h=`<div class="dfw"><table class="df"><tr><th></th>${cols.map(k=>`<th>${esc(k)}</th>`).join('')}</tr>`;
 for(let i=0;i<n;i++)h+=`<tr><th>${esc(df.idx[i])}</th>${cols.map(k=>{const v=df.c[k][i];return`<td class="${typeof v==='number'?'r':''}${NA(v)?' na':''}">${esc(fm[k](v))}</td>`}).join('')}</tr>`;
 return h+`</table></div>${opt.note?`<div class="dfn">${opt.note}</div>`:''}`}
function statTable(rows,cols,d){return`<div class="dfw"><table class="df"><tr><th></th>${cols.map(c=>`<th>${esc(c)}</th>`).join('')}</tr>${rows.map(r=>`<tr><th>${esc(r[0])}</th>${r.slice(1).map(v=>`<td class="r">${typeof v==='number'?fx(v,d):esc(v)}</td>`).join('')}</tr>`).join('')}</table></div>`}
const txt=s=>`<pre class="o">${esc(s)}</pre>`;
const series=(pairs,name,dtype='int64',w)=>{w=w||Math.max(...pairs.map(p=>String(p[0]).length))+4;return(name?name+'\n':'')+pairs.map(p=>pad(p[0],w)+p[1]).join('\n')+(name?`\nName: count, dtype: ${dtype}`:`\ndtype: ${dtype}`)};
const vcounts=(arr,dropna=true)=>{const m=new Map();arr.forEach(v=>{if(NA(v)&&dropna)return;const k=NA(v)?'NaN':v;m.set(k,(m.get(k)||0)+1)});return[...m].sort((a,b)=>b[1]-a[1])};

/* ---------- SVG charts (image-like outputs) ---------- */
function histSVG(panels){const W=360*panels.length,H=240;let s=`<svg class="plot" style="max-width:${Math.round(W*1.5)}px" viewBox="0 0 ${W} ${H}">`;
 panels.forEach((p,k)=>{const ox=k*360,v=nn(p.v),lo=Math.min(...v),hi=Math.max(...v),b=p.bins,w=(hi-lo)/b||1,c=Array(b).fill(0);v.forEach(x=>c[Math.min(b-1,Math.floor((x-lo)/w))]++);const mx=Math.max(...c),L=ox+44,R=ox+346,T=30,B=200;
  s+=`<text x="${ox+195}" y="18" text-anchor="middle" class="tt">${esc(p.title)}</text><line x1="${L}" x2="${R}" y1="${B}" y2="${B}" class="ax"/><line x1="${L}" x2="${L}" y1="${T}" y2="${B}" class="ax"/>`;
  c.forEach((n,i)=>{const h=(B-T)*n/mx;s+=`<rect x="${L+(R-L)*i/b}" y="${B-h}" width="${Math.max(.6,(R-L)/b-.6)}" height="${h}" fill="${p.color}"/>`});
  [0,.5,1].forEach(t=>s+=`<text x="${L+(R-L)*t}" y="${B+16}" text-anchor="middle">${fx(lo+(hi-lo)*t,Math.abs(hi-lo)>20?0:1)}</text>`);
  [0,1].forEach(t=>s+=`<text x="${L-4}" y="${B-(B-T)*t+4}" text-anchor="end">${Math.round(mx*t)}</text>`);
  s+=`<text x="${(L+R)/2}" y="${B+34}" text-anchor="middle">${esc(p.xl||'')}</text>`});return s+'</svg>'}
function boxSVG(groups,title,yl,k=1.5){const W=Math.max(360,groups.length*120+80),H=260,L=56,R=W-16,T=30,B=220,all=groups.flatMap(g=>nn(g.v)),lo=Math.min(...all),hi=Math.max(...all),sy=v=>B-(B-T)*(v-lo)/((hi-lo)||1),bw=Math.min(60,(R-L)/groups.length*.5);
 let s=`<svg class="plot" style="max-width:${Math.round(W*1.5)}px" viewBox="0 0 ${W} ${H}"><text x="${W/2}" y="18" text-anchor="middle" class="tt">${esc(title)}</text><line x1="${L}" x2="${L}" y1="${T}" y2="${B}" class="ax"/>`;
 [0,.5,1].forEach(t=>{const v=lo+(hi-lo)*t;s+=`<text x="${L-6}" y="${sy(v)+4}" text-anchor="end">${fx(v,Math.abs(hi-lo)>20?0:2)}</text>`});
 s+=`<text transform="translate(14 ${(T+B)/2}) rotate(-90)" text-anchor="middle">${esc(yl)}</text>`;
 groups.forEach((g,i)=>{const v=nn(g.v),q1=quant(v,.25),q3=quant(v,.75),iq=q3-q1,lf=q1-k*iq,uf=q3+k*iq,inl=v.filter(x=>x>=lf&&x<=uf),cx=L+(R-L)*(i+.5)/groups.length;
  s+=`<line x1="${cx}" x2="${cx}" y1="${sy(Math.min(...inl))}" y2="${sy(Math.max(...inl))}" class="wk"/><rect x="${cx-bw/2}" y="${sy(q3)}" width="${bw}" height="${Math.max(1,sy(q1)-sy(q3))}" class="bx"/><line x1="${cx-bw/2}" x2="${cx+bw/2}" y1="${sy(med(v))}" y2="${sy(med(v))}" class="md"/>`;
  v.filter(x=>x<lf||x>uf).forEach(x=>s+=`<circle cx="${cx}" cy="${sy(x)}" r="3" class="fl"/>`);
  s+=`<text x="${cx}" y="${B+18}" text-anchor="middle">${esc(g.label)}</text>`});return s+'</svg>'}
function barhSVG(pairs,title,xl){const H=34+pairs.length*26,W=520,L=180,R=W-50,mx=Math.max(...pairs.map(p=>p[1]));let s=`<svg class="plot" style="max-width:${Math.round(W*1.4)}px" viewBox="0 0 ${W} ${H+30}"><text x="${W/2}" y="18" text-anchor="middle" class="tt">${esc(title)}</text>`;
 pairs.forEach((p,i)=>{const y=30+i*26,w=(R-L)*p[1]/mx;s+=`<text x="${L-6}" y="${y+15}" text-anchor="end">${esc(p[0])}</text><rect x="${L}" y="${y+2}" width="${w}" height="18" fill="#f28e2b"/><text x="${L+w+5}" y="${y+15}">${fx(p[1],1)}</text>`});
 return s+`<text x="${(L+R)/2}" y="${H+22}" text-anchor="middle">${esc(xl)}</text></svg>`}

/* ---------- learned transforms ---------- */
function fitImputer(df,cols,strategy,fill){return cols.map(k=>strategy==='median'?med(df.c[k]):strategy==='mean'?mean(df.c[k]):strategy==='most_frequent'?mode(df.c[k]):fill)}
function applyImp(df,cols,stat){cols.forEach((k,j)=>df.c[k]=df.c[k].map(v=>NA(v)?stat[j]:v))}
function fitScaler(df,cols,type){return cols.map(k=>{const v=df.c[k];if(type==='StandardScaler'){const s=sd(v);return[mean(v),s||1]}if(type==='MinMaxScaler'){const a=Math.min(...nn(v)),b=Math.max(...nn(v));return[a,(b-a)||1]}const r=quant(v,.75)-quant(v,.25);return[med(v),r||1]})}
function applyScale(df,cols,st){cols.forEach((k,j)=>df.c[k]=df.c[k].map(v=>(v-st[j][0])/st[j][1]))}
function fitOHE(df,cols,drop){return cols.map(k=>{const cats=[...new Set(nn(df.c[k]))].sort();return{k,cats,keep:drop?cats.slice(1):cats}})}
const oheNames=o=>o.flatMap(f=>f.keep.map(c=>`${f.k}_${c}`));
function applyOHE(df,o,hu,when='transform'){const out={};o.forEach((f,j)=>{const bad=df.c[f.k].filter(v=>!f.cats.includes(v));if(bad.length&&hu==='error')throw{py:`ValueError: Found unknown categories ${pyList([...new Set(bad)])} in column ${j} during ${when}`};f.keep.forEach(c=>out[`${f.k}_${c}`]=df.c[f.k].map(v=>v===c?1:0))});return out}
function fitOrd(df,order){const v=nn(df.c.lubrication_status);if(order==='auto')return[...new Set(v)].sort();const bad=[...new Set(v.filter(x=>!order.includes(x)))];if(bad.length)throw{py:`ValueError: Found unknown categories ${pyList(bad)} in column 0 during fit`};return order}
const applyOrd=(df,cats)=>df.c.lubrication_status.map(v=>{const i=cats.indexOf(v);if(i<0)throw{py:`ValueError: Found unknown categories ['${v}'] in column 0 during transform`};return i});

/* Logistic regression: same objective as scikit-learn (L2, C=1, unpenalized intercept), solved with Newton's method */
function logreg(X,y,cw){const n=X.length,d=X[0].length+1,A=X.map(r=>[...r,1]);let n1=y.reduce((s,v)=>s+v,0);const sw=y.map(v=>cw==='balanced'?n/(2*(v?n1:n-n1)):1);let w=new Float64Array(d);
 const loss=w=>{let f=0;for(let j=0;j<d-1;j++)f+=.5*w[j]*w[j];for(let i=0;i<n;i++){let z=0;for(let j=0;j<d;j++)z+=A[i][j]*w[j];f+=sw[i]*((z>0?z+Math.log1p(Math.exp(-z)):Math.log1p(Math.exp(z)))-y[i]*z)}return f};
 let f=loss(w);for(let it=0;it<100;it++){const g=new Float64Array(d),H=Array.from({length:d},()=>new Float64Array(d));for(let j=0;j<d-1;j++){g[j]=w[j];H[j][j]=1}
  for(let i=0;i<n;i++){const a=A[i];let z=0;for(let j=0;j<d;j++)z+=a[j]*w[j];const p=1/(1+Math.exp(-z)),r=sw[i]*(p-y[i]),q=sw[i]*p*(1-p);for(let j=0;j<d;j++){g[j]+=r*a[j];const qa=q*a[j];for(let l=0;l<=j;l++)H[j][l]+=qa*a[l]}}
  if(Math.max(...g.map(Math.abs))<1e-7)break;for(let j=0;j<d;j++){H[j][j]+=1e-10;for(let l=0;l<j;l++)H[l][j]=H[j][l]}
  const L=Array.from({length:d},()=>new Float64Array(d));for(let j=0;j<d;j++){let s=H[j][j];for(let k=0;k<j;k++)s-=L[j][k]**2;L[j][j]=Math.sqrt(Math.max(s,1e-12));for(let i=j+1;i<d;i++){let t=H[i][j];for(let k=0;k<j;k++)t-=L[i][k]*L[j][k];L[i][j]=t/L[j][j]}}
  const zz=new Float64Array(d);for(let i=0;i<d;i++){let s=g[i];for(let k=0;k<i;k++)s-=L[i][k]*zz[k];zz[i]=s/L[i][i]}const st=new Float64Array(d);for(let i=d-1;i>=0;i--){let s=zz[i];for(let k=i+1;k<d;k++)s-=L[k][i]*st[k];st[i]=s/L[i][i]}
  let t=1,nw,nf;for(let ls=0;ls<40;ls++){nw=w.map((v,j)=>v-t*st[j]);nf=loss(nw);if(nf<=f)break;t/=2}if(f-nf<1e-12){w=nw;break}w=nw;f=nf}
 return X2=>X2.map(r=>{let z=w[d-1];for(let j=0;j<d-1;j++)z+=r[j]*w[j];return z>0?1:0})}

/* ---------- parameters ---------- */
const PV={headN:10,tmin:-20,tmax:150,hmax:100,pmax:60,ocol:'vibration_mm_s',k:1.5,ts:0.2,strat:true,order:'GFP',num:'median',cat:'most_frequent',hu:'ignore',drop:'none',scaler:'StandardScaler',nType:'Gantry',nLub:'nan',nHours:2900,nVib:6.5,nHum:true,cw:'balanced'};
const ORD={GFP:['Good','Fair','Poor'],FGP:['Fair','Good','Poor'],PFG:['Poor','Fair','Good']};
const numCode=()=>PV.num==='constant'?`SimpleImputer(strategy=${M('"constant", fill_value=0')})`:`SimpleImputer(strategy=${M(py(PV.num))})`;
const catCode=()=>PV.cat==='constant'?`SimpleImputer(strategy=${M('"constant", fill_value="Unknown"')})`:`SimpleImputer(strategy=${M(py(PV.cat))})`;
const ohCode=()=>`OneHotEncoder(handle_unknown=${M(py(PV.hu))}${PV.drop==='first'?`, ${M('drop="first"')}`:''}, sparse_output=False)`;

/* ---------- the cells ---------- */
const C=[];const cell=o=>C.push(o);
cell({nb:2,step:'Setup',title:'Import the libraries',why:'Load NumPy, pandas, matplotlib and the scikit-learn tools we need. <code>SEED = 42</code> makes every random step repeatable, so everyone in class gets the same numbers.',
 code:()=>`# ---- Core libraries ----
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt

# ---- scikit-learn tools for preprocessing ----
import sklearn
from sklearn.model_selection import train_test_split
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import OneHotEncoder, OrdinalEncoder, StandardScaler, MinMaxScaler
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline

SEED = 42
print("scikit-learn:", sklearn.__version__)   # this notebook needs version 1.2 or newer`,
 run:()=>({out:txt('scikit-learn: 1.x   (your Colab version appears here; anything 1.2 or newer works)'),look:'No data yet: this cell only prepares the tools.'})});
cell({nb:4,step:'Data',title:'Generate the raw factory log',why:'Simulates 1,500 robot-arm snapshots using engineering logic (wear, heat, vibration → failure), then deliberately adds real-world mess: messy labels, units inside numbers, sensor faults, missing values and 45 duplicate rows.',
 code:()=>`def generate_robofleet_data(n_samples=1500, seed=SEED):
    rng = np.random.default_rng(seed)
    ...                                   # full generator: see notebook cell 4
    # (a) messy labels  (b) "12.5 kg" units  (c) "ERR" codes
    # (d) 999.9 °C faults  (e) missing values  (f) 45 duplicate rows
    return df

raw_df = generate_robofleet_data()
raw_df.to_csv("robofleet_raw.csv", index=False)
print("Saved robofleet_raw.csv ->", raw_df.shape[0], "rows x", raw_df.shape[1], "columns")`,
 run:()=>({out:txt(`Saved robofleet_raw.csv -> ${D.n} rows x ${D.cols.length} columns`),look:'1,500 real rows + 45 duplicates = 1,545. This lab uses exactly the file the notebook creates, so your numbers match Colab.'})});
cell({nb:5,step:'Data',title:'Load the CSV and look at the first rows',why:'From here on we act like a data engineer who just received a file. <code>head()</code> is always the first look.',
 params:[{k:'headN',label:'Rows to show',type:'select',opts:[[5,'5'],[10,'10'],[20,'20']]}],
 code:()=>`df = pd.read_csv("robofleet_raw.csv")
df.head(${M(PV.headN)})`,
 run:K=>{K.df=D;return{out:table(D,{n:+PV.headN}),look:'Spot the mess already: <code>payload_kg</code> mixes "kg" text and numbers, and some cells show <b>NaN</b> (missing).'}}});
cell({nb:7,step:'Explore',title:'df.info(): types and missing counts',why:'Shows every column, how many values are present (non-null) and the data type pandas guessed.',code:()=>`df.info()`,
 run:K=>{const df=K.df,dt=k=>D.dtypes[k]==='str'?'object':D.dtypes[k],w=Math.max(...df.cols.map(k=>k.length))+2;let s=`<class 'pandas.core.frame.DataFrame'>\nRangeIndex: ${df.n} entries, 0 to ${df.n-1}\nData columns (total ${df.cols.length} columns):\n #   ${pad('Column',w)}Non-Null Count  Dtype  \n---  ${pad('------',w)}--------------  -----  \n`;
  df.cols.forEach((k,i)=>s+=` ${pad(i,4)}${pad(k,w)}${pad(nn(df.c[k]).length+' non-null',16)}${dt(k)}\n`);const cnt={};df.cols.forEach(k=>cnt[dt(k)]=(cnt[dt(k)]||0)+1);
  s+=`dtypes: ${Object.keys(cnt).sort().map(k=>`${k}(${cnt[k]})`).join(', ')}\nmemory usage: ${((df.n*df.cols.length*8+132)/1024).toFixed(1)}+ KB`;
  return{out:txt(s),look:'<code>payload_kg</code> and <code>motor_current_a</code> should be numbers but are <b>object</b> (text). Columns with fewer than 1,545 non-null values have missing data.'}}});
cell({nb:9,step:'Explore',title:'Why are numeric columns stored as text?',why:'<code>pd.to_numeric(..., errors="coerce")</code> turns anything that is not a number into NaN. Comparing before and after reveals the culprits.',
 code:()=>`payload_as_num = pd.to_numeric(df["payload_kg"], errors="coerce")
print("payload_kg values that are not numbers:")
print(df.loc[payload_as_num.isna() & df["payload_kg"].notna(), "payload_kg"].head(8).tolist())

current_as_num = pd.to_numeric(df["motor_current_a"], errors="coerce")
print("\\nmotor_current_a values that are not numbers:")
print(df.loc[current_as_num.isna() & df["motor_current_a"].notna(), "motor_current_a"].value_counts())`,
 run:K=>{const p=K.df.c.payload_kg.filter(v=>!NA(v)&&toNum(v)==null).slice(0,8),c=vcounts(K.df.c.motor_current_a.filter(v=>!NA(v)&&toNum(v)==null));
  return{out:txt(`payload_kg values that are not numbers:\n${pyList(p)}\n\nmotor_current_a values that are not numbers:\n${series(c,'motor_current_a')}`),look:'Units ("kg") inside the numbers, and logger error codes ("ERR", "--"). "N/A" doesn\'t appear because <code>read_csv</code> already turned it into NaN.'}}});
cell({nb:10,step:'Explore',title:'Are the category labels consistent?',why:'<code>value_counts()</code> counts each distinct label.',code:()=>`print(df["robot_type"].value_counts(dropna=False))`,
 run:K=>({out:txt(series(vcounts(K.df.c.robot_type,false).map(([a,b])=>[`${a}`,b]),'robot_type')),look:'"Cobot", "cobot", "COBOT" and " Cobot " are one robot type, but the computer counts them as different categories.'})});
cell({nb:12,step:'Explore',title:'Summary statistics',why:'<code>describe()</code> gives count, mean, std, min, quartiles and max for every numeric column. Read the <b>min</b> and <b>max</b> first.',code:()=>`df.describe().T.round(2)`,
 run:K=>{const cs=K.df.cols.filter(k=>D.dtypes[k]!=='str');const rows=cs.map(k=>{const v=K.df.c[k];return[k,nn(v).length,mean(v),sd(v,1),Math.min(...nn(v)),quant(v,.25),med(v),quant(v,.75),Math.max(...nn(v))]});
  return{out:statTable(rows,['count','mean','std','min','25%','50%','75%','max'],2),look:'<code>joint_temp_c</code> max 999.9 °C and min −273.15 °C, and <code>humidity_pct</code> above 100 %: sensor faults, not measurements.'}}});
cell({nb:14,step:'Explore',title:'Count missing values and duplicates',why:'How much is missing, where, and how many rows are exact copies?',
 code:()=>`missing = df.isna().sum()
missing = missing[missing > 0].sort_values(ascending=False)
print(missing, "\\n")
print("Exact duplicate rows:", df.duplicated().sum())

(missing / len(df) * 100).plot(kind="barh", color="tab:orange", figsize=(7, 3))
plt.xlabel("% missing"); plt.title("Missing values per column (raw data)")`,
 run:K=>{const df=K.df,m=df.cols.map(k=>[k,df.c[k].filter(NA).length]).filter(p=>p[1]>0).sort((a,b)=>b[1]-a[1]);const seen=new Set();let dup=0;for(let i=0;i<df.n;i++){const key=JSON.stringify(df.cols.map(k=>df.c[k][i]));if(seen.has(key))dup++;else seen.add(key)}
  return{out:txt(series(m,'')+'\n\nExact duplicate rows: '+dup)+barhSVG(m.map(p=>[p[0],p[1]/df.n*100]),'Missing values per column (raw data)','% missing'),look:`Humidity is missing most often (about 9 %). <b>${dup}</b> rows are exact duplicates.`}}});
cell({nb:15,step:'Explore',title:'How balanced is the target?',why:'Count failures vs. non-failures.',code:()=>`print(df["failure_next_24h"].value_counts())
print("\\nFailure rate: {:.1%}".format(df["failure_next_24h"].mean()))`,
 run:K=>{const y=K.df.c[TARGET];return{out:txt(series(vcounts(y),TARGET)+`\n\nFailure rate: ${pct(mean(y))}`),look:'Only about 1 in 7 robots fail: an <b>imbalanced</b> target. Remember this for the split and for Topic 3 metrics.'}}});
cell({nb:20,step:'1 · Clean',title:'Remove duplicate rows',why:'Duplicates count some robots twice and can land in both train and test.',code:()=>`df_clean = df.copy()   # untouched raw data
n_before = len(df_clean)
df_clean = df_clean.drop_duplicates()                  # drop exact repeats
df_clean = df_clean.drop_duplicates(subset="log_id")   # each log_id must be unique
print(f"Removed {n_before - len(df_clean)} duplicate rows -> {len(df_clean)} rows remain")`,
 run:K=>{const df=K.df,seen=new Set(),ids=new Set(),keep=[];for(let i=0;i<df.n;i++){const key=JSON.stringify(df.cols.map(k=>df.c[k][i]));if(seen.has(key))continue;seen.add(key);if(ids.has(df.c.log_id[i]))continue;ids.add(df.c.log_id[i]);keep.push(i)}
  K.dc=take(df,keep);return{out:txt(`Removed ${df.n-keep.length} duplicate rows -> ${keep.length} rows remain`),look:'Back to the 1,500 genuine records.'}}});
cell({nb:22,step:'1 · Clean',title:'Fix data types',why:'Strip the "kg" text, then convert. <code>errors="coerce"</code> turns "ERR" and "--" into NaN, which we fill later.',
 code:()=>`df_clean["payload_kg"] = (df_clean["payload_kg"].astype(str)
                          .str.replace("kg", "", regex=False).str.strip())
df_clean["payload_kg"] = pd.to_numeric(df_clean["payload_kg"], errors="coerce")
df_clean["motor_current_a"] = pd.to_numeric(df_clean["motor_current_a"], errors="coerce")
print(df_clean[["payload_kg", "motor_current_a"]].dtypes)`,
 run:K=>{const d=K.dc;d.c.payload_kg=d.c.payload_kg.map(v=>NA(v)?null:toNum(String(v).replace(/kg/g,'')));d.c.motor_current_a=d.c.motor_current_a.map(toNum);
  return{out:txt('payload_kg         float64\nmotor_current_a    float64\ndtype: object'),look:'Both are real numbers now. Values that could not be read became NaN.'}}});
cell({nb:24,step:'1 · Clean',title:'Standardize category labels',why:'Lower-case, strip spaces, then map to one official spelling (<code>.str.title()</code> would wrongly turn SCARA into "Scara").',
 code:()=>`robot_type_map = {"articulated": "Articulated", "scara": "SCARA", "delta": "Delta", "cobot": "Cobot"}
df_clean["robot_type"] = df_clean["robot_type"].str.strip().str.lower().map(robot_type_map)
print(df_clean["robot_type"].value_counts(dropna=False))`,
 run:K=>{const map={articulated:'Articulated',scara:'SCARA',delta:'Delta',cobot:'Cobot'};K.dc.c.robot_type=K.dc.c.robot_type.map(v=>map[String(v).trim().toLowerCase()]??null);
  return{out:txt(series(vcounts(K.dc.c.robot_type,false),'robot_type')),look:'Exactly 4 categories. The model now sees the real robot types.'}}});
cell({nb:26,step:'1 · Clean',title:'Impossible values → NaN (physical limits)',why:'Engineering knowledge, not statistics, decides what is impossible. Try tightening the limits to see how many real readings you would wrongly throw away.',
 params:[{k:'tmin',label:'joint_temp_c min (°C)',type:'range',min:-40,max:40,step:5},{k:'tmax',label:'joint_temp_c max (°C)',type:'range',min:50,max:200,step:5},{k:'hmax',label:'humidity_pct max (%)',type:'range',min:60,max:120,step:5},{k:'pmax',label:'payload_kg max (kg)',type:'range',min:10,max:80,step:5}],
 code:()=>`valid_ranges = {
    "joint_temp_c": (${M(PV.tmin)}, ${M(PV.tmax)}),    # servo motor alarms trip well below 150 °C
    "humidity_pct": (0, ${M(PV.hmax)}),      # relative humidity is a percentage
    "payload_kg":   (0, ${M(PV.pmax)}),       # no robot in this plant lifts more than 60 kg
}
for col, (low, high) in valid_ranges.items():
    bad = ~df_clean[col].between(low, high) & df_clean[col].notna()
    print(f"{col:15s}: {bad.sum():3d} impossible values -> set to NaN")
    df_clean.loc[bad, col] = np.nan

# (cell 27) histogram before vs. after
`,
 run:K=>{const d=K.dc,raw=[...d.c.joint_temp_c];let s='',bads={};[['joint_temp_c',+PV.tmin,+PV.tmax],['humidity_pct',0,+PV.hmax],['payload_kg',0,+PV.pmax]].forEach(([k,lo,hi])=>{let b=0;d.c[k]=d.c[k].map(v=>{if(!NA(v)&&(v<lo||v>hi)){b++;return null}return v});bads[k]=b;s+=`${pad(k,15)}: ${lpad(b,3)} impossible values -> set to NaN\n`});
  const real=bads.joint_temp_c-22;
  return{out:txt(s.trimEnd())+histSVG([{v:raw,bins:60,color:'#d62728',title:'joint_temp_c - RAW (sensor faults)',xl:'°C'},{v:d.c.joint_temp_c,bins:40,color:'#2ca02c',title:'joint_temp_c - CLEANED',xl:'°C'}]),
   look:real>0?`⚠ The limits are too tight: <b>${real}</b> genuine temperature readings were thrown away along with the 22 sensor faults. Real hot robots carry the failure signal!`:'Only the 22 sensor faults (999.9 and −273.15) were removed. The cleaned histogram finally shows the real temperature distribution.'}}});
cell({nb:29,step:'1 · Clean',title:'Extreme but plausible values: the IQR rule',why:'Flag values outside [Q1 − k·IQR, Q3 + k·IQR], then ask: are the outliers related to failure? Change the column and the multiplier k.',
 params:[{k:'ocol',label:'Column',type:'select',opts:[['vibration_mm_s','vibration_mm_s'],['hours_since_maintenance','hours_since_maintenance'],['joint_temp_c','joint_temp_c'],['payload_kg','payload_kg']]},{k:'k',label:'Multiplier k',type:'range',min:1,max:3,step:.5}],
 code:()=>`col = ${M(py(PV.ocol))}
q1, q3 = df_clean[col].quantile([0.25, 0.75])
iqr = q3 - q1
lower, upper = q1 - ${M(PV.k)} * iqr, q3 + ${M(PV.k)} * iqr
is_outlier = (df_clean[col] < lower) | (df_clean[col] > upper)

print(f"IQR fence for {col}: [{lower:.2f}, {upper:.2f}]")
print(f"Rows flagged as outliers: {is_outlier.sum()}")
print("\\nFailure rate among outliers : {:.1%}".format(df_clean.loc[is_outlier, "failure_next_24h"].mean()))
print("Failure rate among normal   : {:.1%}".format(df_clean.loc[~is_outlier & df_clean[col].notna(), "failure_next_24h"].mean()))
df_clean.boxplot(column=col, by="failure_next_24h")`,
 run:K=>{const d=K.dc,v=d.c[PV.ocol],k=+PV.k,q1=quant(v,.25),q3=quant(v,.75),i=q3-q1,lo=q1-k*i,hi=q3+k*i,o=v.map(x=>!NA(x)&&(x<lo||x>hi)),y=d.c[TARGET];
  const fo=mean(y.filter((_,j)=>o[j])),fn=mean(y.filter((_,j)=>!o[j]&&!NA(v[j]))),no=o.filter(Boolean).length;
  return{out:txt(`IQR fence for ${PV.ocol}: [${fx(lo,2)}, ${fx(hi,2)}]\nRows flagged as outliers: ${no}\n\nFailure rate among outliers : ${no?pct(fo):'nan%'}\nFailure rate among normal   : ${pct(fn)}`)+boxSVG([{label:'0 (OK)',v:v.filter((_,j)=>y[j]===0)},{label:'1 (failed)',v:v.filter((_,j)=>y[j]===1)}],`${PV.ocol} by failure_next_24h`,PV.ocol,k),
   look:no&&fo>fn*2?`Outliers fail <b>${(fo/fn).toFixed(1)}×</b> more often than normal rows. They are a warning signal, so <b>keep them</b>.`:no?'Here the outliers are not strongly linked to failure.':'No outliers at this k. A bigger k means a wider fence.'}}});
cell({nb:31,step:'1 · Clean',title:'Name the target, IDs and the leaky column',why:'<code>downtime_minutes_next_24h</code> is only known <i>after</i> a failure, so it must never be a feature.',
 code:()=>`TARGET   = "failure_next_24h"
LEAK_COL = "downtime_minutes_next_24h"   # future information -> never use as a feature
ID_COLS  = ["log_id", "robot_id"]
df_clean = df_clean.reset_index(drop=True)
print("Clean shape:", df_clean.shape)
print(df_clean.isna().sum()[lambda s: s > 0])`,
 run:K=>{const d=K.dc;d.idx=d.idx.map((_,i)=>i);const m=d.cols.map(k=>[k,d.c[k].filter(NA).length]).filter(p=>p[1]>0);
  return{out:txt(`Clean shape: (${d.n}, ${d.cols.length})\n`+m.map(p=>pad(p[0],26)+p[1]).join('\n')+'\ndtype: int64'),look:'Cleaning <i>created</i> some NaN (the impossible readings). We fill them in STEP 3, after splitting.'}}});
cell({nb:34,step:'2 · Split',title:'Split into train and test sets',why:'Hide part of the data as a final exam. Try turning <b>stratify</b> off and watch the failure rates drift apart.',
 params:[{k:'ts',label:'test_size',type:'select',opts:[[0.1,'0.10'],[0.2,'0.20'],[0.3,'0.30'],[0.4,'0.40']]},{k:'strat',label:'stratify=y',type:'check'}],
 code:()=>`X = df_clean.drop(columns=[TARGET, LEAK_COL] + ID_COLS)
y = df_clean[TARGET]

X_train, X_test, y_train, y_test = train_test_split(
    X, y,
    test_size=${M(Number(PV.ts).toFixed(2))},
    stratify=${M(PV.strat?'y':'None')},
    random_state=SEED,
)
print("X_train:", X_train.shape, "| X_test:", X_test.shape)
print("Failure rate - full : {:.2%}".format(y.mean()))
print("Failure rate - train: {:.2%}".format(y_train.mean()))
print("Failure rate - test : {:.2%}".format(y_test.mean()))`,
 run:K=>{const d=K.dc,fc=d.cols.filter(k=>![TARGET,LEAK,'log_id','robot_id'].includes(k)),sp=D.splits[`${Number(PV.ts)}|${PV.strat?1:0}`];K.X=take(d,d.idx,fc);K.y=d.c[TARGET];
  K.Xtr=take(d,sp.train,fc);K.Xte=take(d,sp.test,fc);K.ytr=sp.train.map(i=>K.y[i]);K.yte=sp.test.map(i=>K.y[i]);K.sp=sp;
  const a=mean(K.y),b=mean(K.ytr),c=mean(K.yte);
  return{out:txt(`X_train: (${K.Xtr.n}, ${fc.length}) | X_test: (${K.Xte.n}, ${fc.length})\nFailure rate - full : ${pct(a,2)}\nFailure rate - train: ${pct(b,2)}\nFailure rate - test : ${pct(c,2)}`),
   look:PV.strat?'With stratify the three failure rates are (almost) identical.':`Without stratify, test has <b>${pct(c,2)}</b> failures vs. <b>${pct(b,2)}</b> in train. Small test sets drift more.`}}});
cell({nb:37,step:'2 · Split',title:'Group the feature columns',why:'Each group gets a different treatment. For the ordinal column we write the order down ourselves: try a wrong order.',
 params:[{k:'order',label:'lubrication_order',type:'select',opts:[['GFP','["Good", "Fair", "Poor"]  (correct)'],['FGP','["Fair", "Good", "Poor"]  (alphabetical)'],['PFG','["Poor", "Fair", "Good"]  (reversed)']]}],
 code:()=>`numeric_features = ["hours_since_maintenance", "payload_kg", "ambient_temp_c", "humidity_pct",
                    "joint_temp_c", "motor_current_a", "vibration_mm_s", "position_error_mm",
                    "cycle_time_s", "power_kw"]
nominal_features = ["robot_type", "manufacturer", "task_type", "shift"]   # no natural order
ordinal_features = ["lubrication_status"]                                 # Good < Fair < Poor
lubrication_order = ${M(py(ORD[PV.order]))}

assert set(numeric_features + nominal_features + ordinal_features) == set(X_train.columns)
print("All", X_train.shape[1], "feature columns are assigned to a group ✔")`,
 run:K=>({out:txt(`All ${K.Xtr.cols.length} feature columns are assigned to a group ✔`),look:PV.order==='GFP'?'10 numeric + 4 nominal + 1 ordinal = 15 features.':PV.order==='FGP'?'⚠ Alphabetical puts Fair (0) before Good (1): the numbers no longer mean "worse grease".':'Reversed (Poor = 0) is still a valid order; the model just learns the opposite sign.'})});
cell({nb:39,step:'3 · Impute',title:'Fill missing values (fit on train only)',why:'The imputer <b>learns</b> one value per column from the training set and uses it to fill both sets. Compare median with mean, and see what a constant does.',
 params:[{k:'num',label:'Numeric strategy',type:'select',opts:[['median','median'],['mean','mean'],['most_frequent','most_frequent'],['constant','constant (0)']]},{k:'cat',label:'Categorical strategy',type:'select',opts:[['most_frequent','most_frequent'],['constant','constant ("Unknown")']]}],
 code:()=>`X_train_m, X_test_m = X_train.copy(), X_test.copy()
categorical_features = nominal_features + ordinal_features

num_imputer = ${numCode()}
cat_imputer = ${catCode()}

num_imputer.fit(X_train_m[numeric_features])       # ★ learn from TRAIN only
cat_imputer.fit(X_train_m[categorical_features])

X_train_m[numeric_features] = num_imputer.transform(X_train_m[numeric_features])
X_test_m[numeric_features]  = num_imputer.transform(X_test_m[numeric_features])
X_train_m[categorical_features] = cat_imputer.transform(X_train_m[categorical_features])
X_test_m[categorical_features]  = cat_imputer.transform(X_test_m[categorical_features])

print("Values learned from the TRAINING set:")
print(pd.Series(num_imputer.statistics_, index=numeric_features).round(2))
print(pd.Series(cat_imputer.statistics_, index=categorical_features))`,
 run:K=>{const a=copy(K.Xtr),b=copy(K.Xte),cf=[...NOMF,...ORDF];const ns=fitImputer(a,NUMF,PV.num,0),cs=fitImputer(a,cf,PV.cat,'Unknown');[a,b].forEach(df=>{applyImp(df,NUMF,ns);applyImp(df,cf,cs)});K.Xtr_m=a;K.Xte_m=b;
  const left=[a,b].map(df=>df.cols.reduce((s,k)=>s+df.c[k].filter(NA).length,0));
  return{out:txt('Values learned from the TRAINING set:\n'+NUMF.map((k,j)=>pad(k,26)+fx(ns[j],2)).join('\n')+'\ndtype: float64\n'+cf.map((k,j)=>pad(k,26)+cs[j]).join('\n')+`\ndtype: object\n\nMissing values left -> train: ${left[0]} | test: ${left[1]}`),
   look:PV.num==='constant'?'⚠ Filling with 0 invents robots at 0 °C and 0 % humidity, values that never happen.':PV.num==='mean'?'Compare with median: <code>hours_since_maintenance</code> and <code>payload_kg</code> are skewed, so their mean is pulled well above the median.':PV.cat==='constant'?'"Unknown" becomes a new category. Watch what it does to the ordinal encoder two cells below!':'Median is robust to the skew and to the extreme (but real) values we kept.'}}});
cell({nb:42,step:'4 · Encode',title:'One-hot encode the nominal features',why:'One 0/1 column per category. <code>handle_unknown</code> decides what happens with a category never seen in training; <code>drop="first"</code> removes one redundant column per feature.',
 params:[{k:'hu',label:'handle_unknown',type:'select',opts:[['ignore','"ignore"'],['error','"error"']]},{k:'drop',label:'drop',type:'select',opts:[['none','None'],['first','"first"']]}],
 code:()=>`ohe = ${ohCode()}
ohe.fit(X_train_m[nominal_features])            # ★ learn categories from TRAIN only
ohe_cols = ohe.get_feature_names_out(nominal_features)
train_ohe = pd.DataFrame(ohe.transform(X_train_m[nominal_features]), columns=ohe_cols, index=X_train_m.index)
test_ohe  = pd.DataFrame(ohe.transform(X_test_m[nominal_features]),  columns=ohe_cols, index=X_test_m.index)
print(f"{len(nominal_features)} nominal columns -> {len(ohe_cols)} one-hot columns:")
print(list(ohe_cols))`,
 run:K=>{const o=fitOHE(K.Xtr_m,NOMF,PV.drop==='first');K.ohe=o;K.tro=applyOHE(K.Xtr_m,o,PV.hu);K.teo=applyOHE(K.Xte_m,o,PV.hu);const nm=oheNames(o);
  return{out:txt(`4 nominal columns -> ${nm.length} one-hot columns:\n${pyList(nm)}`),look:PV.drop==='first'?'One column per feature is gone (e.g. <code>robot_type_Articulated</code>): it is implied when all the others are 0.':(PV.cat==='constant'&&nm.some(n=>n.endsWith('Unknown'))?'"Unknown" got its own one-hot column. ':'')+'The categories are sorted alphabetically and learned from the training set only.'}}});
cell({nb:43,step:'4 · Encode',title:'Ordinal encode lubrication_status',why:'Order matters here, so we pass it explicitly. If the data contains a label that is not in the list, scikit-learn refuses.',
 code:()=>`ord_enc = OrdinalEncoder(categories=[lubrication_order])   # ${ORD[PV.order].map((c,i)=>c+'='+i).join(', ')}
ord_enc.fit(X_train_m[ordinal_features])
train_ord = pd.DataFrame(ord_enc.transform(X_train_m[ordinal_features]), columns=ordinal_features, index=X_train_m.index)
test_ord  = pd.DataFrame(ord_enc.transform(X_test_m[ordinal_features]),  columns=ordinal_features, index=X_test_m.index)
print(pd.DataFrame({"original": X_train_m["lubrication_status"].head(6).values,
                    "encoded":  train_ord["lubrication_status"].head(6).values}))`,
 run:K=>{const cats=fitOrd(K.Xtr_m,ORD[PV.order]);K.oc=cats;K.tro2=applyOrd(K.Xtr_m,cats);K.teo2=applyOrd(K.Xte_m,cats);
  return{out:txt('  original  encoded\n'+K.Xtr_m.c.lubrication_status.slice(0,6).map((v,i)=>`${i}${lpad(v,10)}${lpad(K.tro2[i].toFixed(1),9)}`).join('\n')),look:PV.order==='GFP'?'Good = 0, Fair = 1, Poor = 2. Bigger number = worse grease.':'The mapping follows the order you chose in the "Group the feature columns" cell.'}},
 err:'Your imputer filled the gaps with "Unknown", but <code>lubrication_order</code> only lists Good, Fair and Poor. Switch <b>Categorical strategy</b> back to most_frequent, or add "Unknown" to the order.'});
cell({nb:44,step:'4 · Encode',title:'Peek at the encoded columns',why:'Original labels side by side with their one-hot columns.',code:()=>`pd.concat([X_train_m[["robot_type", "shift"]].head(5),
           train_ohe.filter(like="robot_type").head(5),
           train_ohe.filter(like="shift").head(5)], axis=1)`,
 run:K=>{const n=5,c={},cols=['robot_type','shift',...Object.keys(K.tro).filter(k=>k.startsWith('robot_type_')||k.startsWith('shift_'))];c.robot_type=K.Xtr_m.c.robot_type.slice(0,n);c.shift=K.Xtr_m.c.shift.slice(0,n);cols.slice(2).forEach(k=>c[k]=K.tro[k].slice(0,n).map(v=>v.toFixed(1)));
  return{out:table(frame(cols,c,K.Xtr_m.idx.slice(0,n))),look:'Exactly one 1.0 per feature in each row (or all zeros for the dropped first category).'}}});
cell({nb:48,step:'5 · Scale',title:'Scale the numeric features (fit on train only)',why:'The scaler learns its numbers from the training set. Switch scalers and compare the train and test columns.',
 params:[{k:'scaler',label:'Scaler',type:'select',opts:[['StandardScaler','StandardScaler'],['MinMaxScaler','MinMaxScaler'],['RobustScaler','RobustScaler']]}],
 code:()=>`${PV.scaler==='RobustScaler'?'from sklearn.preprocessing import RobustScaler\n':''}scaler = ${M(PV.scaler+'()')}
scaler.fit(X_train_m[numeric_features])          # ★ learn from TRAIN only
train_num = pd.DataFrame(scaler.transform(X_train_m[numeric_features]), columns=numeric_features, index=X_train_m.index)
test_num  = pd.DataFrame(scaler.transform(X_test_m[numeric_features]),  columns=numeric_features, index=X_test_m.index)

summary = pd.DataFrame({
    "train mean": train_num.mean(), "train std": train_num.std(ddof=0),
    "test mean":  test_num.mean(),  "test std":  test_num.std(ddof=0),
}).round(3)
summary`,
 run:K=>{const st=fitScaler(K.Xtr_m,NUMF,PV.scaler),a=copy(K.Xtr_m),b=copy(K.Xte_m);applyScale(a,NUMF,st);applyScale(b,NUMF,st);K.trn=a;K.ten=b;
  const rows=NUMF.map(k=>[k,mean(a.c[k]),sd(a.c[k]),mean(b.c[k]),sd(b.c[k])]),f3=['hours_since_maintenance','joint_temp_c','position_error_mm'];
  return{out:statTable(rows,['train mean','train std','test mean','test std'],3)+boxSVG(f3.map(k=>({label:k.replace('_since_maintenance','').replace('position_error_mm','pos_err'),v:a.c[k]})),`Training set after ${PV.scaler}`,'scaled value',1.5),
   look:PV.scaler==='StandardScaler'?'Train: mean exactly 0, std exactly 1. Test: close but not exact, and <b>that is correct</b>, because it was scaled with the training numbers.':PV.scaler==='MinMaxScaler'?'Every training column now lies in [0, 1]. Test values can fall slightly outside, because the min and max came from train.':'RobustScaler centres on the median and divides by the IQR, so the skewed columns are barely affected by their extremes.'}}});
cell({nb:52,step:'5 · Scale',title:'Assemble the final feature matrix',why:'Glue the scaled numbers, one-hot columns and ordinal column together.',code:()=>`X_train_manual = pd.concat([train_num, train_ohe, train_ord], axis=1)
X_test_manual  = pd.concat([test_num,  test_ohe,  test_ord],  axis=1)
print("Final training matrix:", X_train_manual.shape)
print("Final test matrix    :", X_test_manual.shape)
print("Any NaN left?        :", X_train_manual.isna().any().any() or X_test_manual.isna().any().any())
X_train_manual.head()`,
 run:K=>{if(!K.tro2||!K.trn)throw new Error('dep');const cols=[...NUMF,...Object.keys(K.tro),'lubrication_status'],c={};NUMF.forEach(k=>c[k]=K.trn.c[k]);Object.keys(K.tro).forEach(k=>c[k]=K.tro[k]);c.lubrication_status=K.tro2;const f=frame(cols,c,K.trn.idx);
  return{out:txt(`Final training matrix: (${K.Xtr.n}, ${cols.length})\nFinal test matrix    : (${K.Xte.n}, ${cols.length})\nAny NaN left?        : False`)+table(f,{n:5,dec:3,forceFloat:cols}),look:'Every value is a number, nothing is missing, and the scales are comparable: ready for a classifier.'}}});
cell({nb:55,step:'Pipeline',title:'Build the Pipeline + ColumnTransformer',why:'Steps 3 to 5 in one object. The marked values come from your choices in the cells above.',
 code:()=>`numeric_pipeline = Pipeline(steps=[
    ("impute", ${numCode()}),
    ("scale",  ${M(PV.scaler+'()')}),
])
nominal_pipeline = Pipeline(steps=[
    ("impute", ${catCode()}),
    ("encode", ${ohCode()}),
])
ordinal_pipeline = Pipeline(steps=[
    ("impute", SimpleImputer(strategy="most_frequent")),
    ("encode", OrdinalEncoder(categories=[lubrication_order])),
])
preprocessor = ColumnTransformer(
    transformers=[
        ("num", numeric_pipeline, numeric_features),
        ("nom", nominal_pipeline, nominal_features),
        ("ord", ordinal_pipeline, ordinal_features),
    ],
    remainder="drop", verbose_feature_names_out=False,
)
preprocessor.set_output(transform="pandas")
preprocessor`,
 run:()=>({out:txt(`ColumnTransformer(transformers=[
  ('num', Pipeline([('impute', SimpleImputer(${PV.num==='constant'?"fill_value=0, strategy='constant'":PV.num==='median'?"strategy='median'":`strategy='${PV.num}'`})),
                    ('scale', ${PV.scaler}())]),  [10 numeric columns]),
  ('nom', Pipeline([('impute', SimpleImputer(${PV.cat==='constant'?"fill_value='Unknown', strategy='constant'":"strategy='most_frequent'"})),
                    ('encode', OneHotEncoder(${PV.drop==='first'?"drop='first', ":''}${PV.hu==='ignore'?"handle_unknown='ignore', ":''}sparse_output=False))]),  [4 nominal columns]),
  ('ord', Pipeline([('impute', SimpleImputer(strategy='most_frequent')),
                    ('encode', OrdinalEncoder(categories=[${pyList(ORD[PV.order])}]))]),  ['lubrication_status'])
], verbose_feature_names_out=False)`),look:'In Colab this cell draws an interactive diagram you can click. Nothing is fitted yet: it is just the recipe.'})});
cell({nb:56,step:'Pipeline',title:'Fit on train, transform both',why:'The golden rule in two lines.',code:()=>`X_train_ready = preprocessor.fit_transform(X_train)   # FIT + transform on TRAIN
X_test_ready  = preprocessor.transform(X_test)        # ONLY transform on TEST
print("Train:", X_train_ready.shape, "| Test:", X_test_ready.shape)
X_train_ready.head()`,
 run:K=>{const a=copy(K.Xtr),b=copy(K.Xte),cf=NOMF;const ns=fitImputer(a,NUMF,PV.num,0),cs=fitImputer(a,cf,PV.cat,'Unknown'),os=fitImputer(a,ORDF,'most_frequent');
  [a,b].forEach(df=>{applyImp(df,NUMF,ns);applyImp(df,cf,cs);applyImp(df,ORDF,os)});const st=fitScaler(a,NUMF,PV.scaler);[a,b].forEach(df=>applyScale(df,NUMF,st));
  const o=fitOHE(a,NOMF,PV.drop==='first'),oc=fitOrd(a,ORD[PV.order]),cols=[...NUMF,...oheNames(o),'lubrication_status'];
  const mk=df=>{const h=applyOHE(df,o,PV.hu),c={};NUMF.forEach(k=>c[k]=df.c[k]);Object.assign(c,h);c.lubrication_status=applyOrd(df,oc);return frame(cols,c,df.idx)};
  K.P={ns,cs,os,st,o,oc,cols,mk};K.A=mk(a);K.B=mk(b);
  return{out:txt(`Train: (${K.A.n}, ${cols.length}) | Test: (${K.B.n}, ${cols.length})`)+table(K.A,{n:5,dec:3,forceFloat:cols}),look:'Same numbers as the manual version, with a fraction of the code and no chance of fitting on the test set by mistake.'}}});
cell({nb:59,step:'Pipeline',title:'Transform a brand-new robot reading',why:'Tomorrow a robot sends one new, messy row. Change its values, including a robot type the factory never had before.',
 params:[{k:'nType',label:'robot_type',type:'select',opts:[['Gantry','"Gantry" (never seen)'],['Cobot','"Cobot"'],['SCARA','"SCARA"']]},{k:'nLub',label:'lubrication_status',type:'select',opts:[['nan','np.nan (missing)'],['Good','"Good"'],['Fair','"Fair"'],['Poor','"Poor"']]},{k:'nHours',label:'hours_since_maintenance',type:'range',min:0,max:6000,step:100},{k:'nVib',label:'vibration_mm_s',type:'range',min:0.5,max:12,step:.5},{k:'nHum',label:'humidity sensor offline (NaN)',type:'check'}],
 code:()=>`new_robot = pd.DataFrame([{
    "robot_type": ${M(py(PV.nType))},
    "manufacturer": "Kinetix", "task_type": "Welding", "shift": "Night",
    "lubrication_status": ${M(PV.nLub==='nan'?'np.nan':py(PV.nLub))},
    "hours_since_maintenance": ${M(PV.nHours)}, "payload_kg": 35.0, "ambient_temp_c": 31.0,
    "humidity_pct": ${M(PV.nHum?'np.nan':'60.0')},
    "joint_temp_c": 68.0, "motor_current_a": 9.1, "vibration_mm_s": ${M(Number(PV.nVib).toFixed(1))},
    "position_error_mm": 0.11, "cycle_time_s": 52.0, "power_kw": 3.4,
}])
new_ready = preprocessor.transform(new_robot)   # transform only, never fit on new data
new_ready.round(2)`,
 run:K=>{const r={robot_type:[PV.nType],manufacturer:['Kinetix'],task_type:['Welding'],shift:['Night'],lubrication_status:[PV.nLub==='nan'?null:PV.nLub],hours_since_maintenance:[+PV.nHours],payload_kg:[35],ambient_temp_c:[31],humidity_pct:[PV.nHum?null:60],joint_temp_c:[68],motor_current_a:[9.1],vibration_mm_s:[+PV.nVib],position_error_mm:[.11],cycle_time_s:[52],power_kw:[3.4]};
  const P=K.P,df=frame(Object.keys(r),r,[0]);applyImp(df,NUMF,P.ns);applyImp(df,NOMF,P.cs);applyImp(df,ORDF,P.os);applyScale(df,NUMF,P.st);const out=P.mk(df);
  return{out:table(out,{dec:2,forceFloat:P.cols}),look:`Missing values were filled with training statistics; ${PV.nType==='Gantry'?'"Gantry" was unknown, so every <code>robot_type_*</code> column is 0 (no crash, thanks to handle_unknown="ignore"). ':''}Vibration z-score <b>${fx(out.c.vibration_mm_s[0],2)}</b>${out.c.vibration_mm_s[0]>2?': this robot looks worn.':'.'}`}},
 err:'With <code>handle_unknown="error"</code> the encoder crashes on "Gantry". In a factory this would stop the monitoring system. Set handle_unknown back to "ignore" in the one-hot cell.'});
cell({nb:62,step:'Leakage',title:'Experiment A: preprocessing leakage',why:'Fit a scaler on all data (wrong) vs. on the training set only (right).',code:()=>`cols = ["hours_since_maintenance", "vibration_mm_s", "joint_temp_c"]
wrong_scaler = StandardScaler().fit(X[cols].fillna(X[cols].median()))              # ❌ sees the test set
right_scaler = StandardScaler().fit(X_train[cols].fillna(X_train[cols].median()))  # ✅ train only
pd.DataFrame({"mean (WRONG: all data)": wrong_scaler.mean_,
              "mean (RIGHT: train only)": right_scaler.mean_}, index=cols).round(2)`,
 run:K=>{const cs=['hours_since_maintenance','vibration_mm_s','joint_temp_c'],fm=(df,k)=>{const m=med(df.c[k]);return mean(df.c[k].map(v=>NA(v)?m:v))};
  return{out:statTable(cs.map(k=>[k,fm(K.X,k),fm(K.Xtr,k)]),['mean (WRONG: all data)','mean (RIGHT: train only)'],2),look:'A small difference, but in the wrong version test-set information has shaped the training process.'}}});
cell({nb:64,step:'Leakage',title:'Experiment B: target leakage (sneak peek at Topic 3)',why:'Train a Logistic Regression with honest features, then again with the "future" downtime column added. Try class_weight too.',
 params:[{k:'cw',label:'class_weight',type:'select',opts:[['balanced','"balanced"'],['none','None']]}],
 code:()=>`from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, recall_score

def evaluate(Xtr, Xte, label):
    clf = LogisticRegression(max_iter=1000, class_weight=${M(PV.cw==='none'?'None':'"balanced"')}, random_state=SEED)
    clf.fit(Xtr, y_train)
    pred = clf.predict(Xte)
    print(f"{label:38s} accuracy = {accuracy_score(y_test, pred):.3f} | "
          f"failures caught (recall) = {recall_score(y_test, pred):.3f}")

evaluate(X_train_ready, X_test_ready, "Honest features")
leak_tr = X_train_ready.assign(downtime=df_clean.loc[X_train.index, LEAK_COL].values)
leak_te = X_test_ready.assign(downtime=df_clean.loc[X_test.index, LEAK_COL].values)
evaluate(leak_tr, leak_te, "With LEAKY 'downtime' column")`,
 run:K=>{const rows=df=>Array.from({length:df.n},(_,i)=>df.cols.map(k=>df.c[k][i]));const A=rows(K.A),B=rows(K.B),lt=K.sp.train.map(i=>K.dc.c[LEAK][i]),le=K.sp.test.map(i=>K.dc.c[LEAK][i]);
  const ev=(a,b,lab)=>{const p=logreg(a,K.ytr,PV.cw)(b),acc=mean(p.map((v,i)=>v===K.yte[i]?1:0)),tp=p.filter((v,i)=>v&&K.yte[i]).length,rc=tp/K.yte.filter(Boolean).length;return{s:`${pad(lab,38)} accuracy = ${acc.toFixed(3)} | failures caught (recall) = ${rc.toFixed(3)}`,acc,rc}};
  const h=ev(A,B,'Honest features'),l=ev(A.map((r,i)=>[...r,lt[i]]),B.map((r,i)=>[...r,le[i]]),"With LEAKY 'downtime' column");
  return{out:txt(h.s+'\n'+l.s),look:`The leaky model looks almost perfect, but it is cheating: nobody knows tomorrow's downtime today. ${PV.cw==='none'?`Without class weights the honest model catches only <b>${pct(h.rc,0)}</b> of failures: accuracy hides the rare class.`:'With class_weight="balanced" the honest model catches most failures, at the cost of some false alarms.'}`}}});

/* ---------- rendering ---------- */
const KW=/\b(def|return|for|in|if|else|import|from|as|and|or|not|lambda|None|True|False)\b/;
function hl(code){return code.split(/(\u0001[^\u0002]*\u0002)/).map(seg=>{if(seg.startsWith('\u0001'))return`<mark>${esc(seg.slice(1,-1))}</mark>`;
 return seg.replace(/("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|(#[^\n]*)|\b(def|return|for|in|if|else|import|from|as|and|or|not|lambda|None|True|False|print)\b|\b(\d+\.?\d*)\b|([^"'#\w]+|\w+)/g,(m,s,c,k,n,o)=>s?`<span class="s">${esc(s)}</span>`:c?`<span class="c">${esc(c)}</span>`:k?`<span class="k">${esc(k)}</span>`:n?`<span class="n">${esc(n)}</span>`:esc(m))}).join('')}
const ctl=p=>{const v=PV[p.k];if(p.type==='select')return`<label class="ctl">${esc(p.label)}<select data-k="${p.k}">${p.opts.map(o=>`<option value="${o[0]}"${String(o[0])===String(v)?' selected':''}>${esc(o[1])}</option>`).join('')}</select></label>`;
 if(p.type==='check')return`<label class="chk"><input type="checkbox" data-k="${p.k}"${v?' checked':''}> ${esc(p.label)}</label>`;
 return`<label class="ctl">${esc(p.label)}: <b data-v="${p.k}">${v}</b><input type="range" data-k="${p.k}" min="${p.min}" max="${p.max}" step="${p.step}" value="${v}"></label>`};
let ran=new Set(),exn=0,ready=false;
function build(){$('#clCells').innerHTML=C.map((c,i)=>`<article class="cell" id="cell${i}"><div class="ch"><span class="exn" id="ex${i}">[ ]</span><b>${esc(c.title)}</b><span class="tag">${esc(c.step)}</span><span class="nbref">notebook cell ${c.nb}</span></div>
 <p class="why">${c.why}</p>${c.params?`<div class="row prm" data-i="${i}">${c.params.map(ctl).join('')}</div>`:''}
 <div class="cw"><button class="run" data-i="${i}" aria-label="Run cell">▶</button><pre class="code"><code id="code${i}"></code></pre></div>
 <div class="out" id="out${i}" hidden></div></article>`).join('');C.forEach((c,i)=>$('#code'+i).innerHTML=hl(c.code()))}
function exec(upto,fresh){const K={};let errAt=-1,res=[];
 for(let j=0;j<=upto;j++){try{res[j]=C[j].run(K)}catch(e){if(e.py){res[j]={err:e.py};if(errAt<0)errAt=j}else if(errAt>=0)res[j]={blocked:errAt};else{console.error(e);res[j]={err:'Error: '+e.message}}}}
 for(let j=0;j<=upto;j++){if(!ran.has(j))continue;const o=$('#out'+j),r=res[j];o.hidden=false;if(fresh.has(j))$('#ex'+j).textContent=`[${++exn}]`;
  o.innerHTML=r.err?`<pre class="o err">---------------------------------------------------------------------------\n${esc(r.err)}</pre>${C[j].err?`<p class="look bad">${C[j].err}</p>`:''}`:r.blocked!=null?`<p class="look bad">This cell needs the result of "${esc(C[r.blocked].title)}", which raised an error above.</p>`:`<div class="otag">Out:</div>${r.out}${r.look?`<p class="look">${r.look}</p>`:''}`;
  if(fresh.has(j)){o.classList.remove('flash');void o.offsetWidth;o.classList.add('flash')}}}
function runCell(i){if(!ready)return;const fresh=new Set();for(let j=0;j<=i;j++)if(!ran.has(j)){ran.add(j);fresh.add(j)}fresh.add(i);exec(Math.max(...ran),fresh)}
function onParam(el){const k=el.dataset.k;PV[k]=el.type==='checkbox'?el.checked:el.type==='range'?+el.value:el.value;const b=$(`[data-v="${k}"]`);if(b)b.textContent=PV[k];
 C.forEach((c,i)=>$('#code'+i).innerHTML=hl(c.code()));const i=+el.closest('.prm').dataset.i;if(ran.size&&ran.has(i)){const fresh=new Set([...ran].filter(j=>j>=i));exec(Math.max(...ran),fresh)}}
document.addEventListener('DOMContentLoaded',()=>{});
async function init(){build();
 $('#clCells').addEventListener('click',e=>{const b=e.target.closest('.run');if(b)runCell(+b.dataset.i)});
 $('#clCells').addEventListener('input',e=>{if(e.target.dataset.k&&e.target.type==='range'){const b=$(`[data-v="${e.target.dataset.k}"]`);if(b)b.textContent=e.target.value}});
 $('#clCells').addEventListener('change',e=>{if(e.target.dataset.k)onParam(e.target)});
 $('#clAll').onclick=()=>runCell(C.length-1);
 $('#clClear').onclick=()=>{ran.clear();exn=0;$$('#clCells .out').forEach(o=>{o.hidden=true;o.innerHTML=''});$$('#clCells .exn').forEach(x=>x.textContent='[ ]')};
 $('#clReset').onclick=()=>{Object.assign(PV,DEF);build();if(ran.size){const f=new Set(ran);exec(Math.max(...ran),f)}};
 try{const r=await fetch('data.json');const j=await r.json();D=frame(j.cols,j.data,j.data[j.cols[0]].map((_,i)=>i));D.dtypes=j.dtypes;D.splits=j.splits;ready=true;$('#clStatus').textContent=`Dataset loaded: ${D.n} rows × ${D.cols.length} columns (the exact file the notebook creates).`;$('#clStatus').className='note good'}
 catch(e){$('#clStatus').textContent='Could not load the dataset. Check your internet connection and reload the page.';$('#clStatus').className='note bad'}}
const DEF={...PV};
init();
}
