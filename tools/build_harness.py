"""Build test.html: the page plus an in-memory mock of window.claude (db with subcollections, user, assets); ?as=<user id> picks the test user."""
import os
here = os.path.dirname(os.path.abspath(__file__))
page = open(os.path.join(here, "..", "ppvc-board.html"), encoding="utf-8").read()
data = open(os.path.join(here, "seed", "_all.json"), encoding="utf-8").read().replace("<", "\\u003c")
shim = """<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body><script>
(function(){
const DATA=%s;
const store=new Map();
function col(p){if(!store.has(p))store.set(p,new Map());return store.get(p);}
Object.entries(DATA.projects).forEach(([id,d])=>col('projects').set(id,d));
Object.entries(DATA.modules).forEach(([id,d])=>col('modules').set(id,d));
const L=new Map();
const meta={fromCache:false,hasPendingWrites:false};
function snapOf(p,q){let docs=[...col(p)].map(([id,d])=>({id,exists:true,data:()=>d,metadata:meta}));
  if(q&&q.ob){const f=q.ob[0],dir=q.ob[1]==='desc'?-1:1;docs.sort((a,b)=>((a.data()[f]>b.data()[f])?1:-1)*dir);}
  if(q&&q.lim)docs=docs.slice(0,q.lim);
  return {docs,size:docs.length,empty:!docs.length,docChanges:()=>[],metadata:meta};}
function emit(p){(L.get(p)||[]).forEach(l=>setTimeout(()=>l.fn(snapOf(p,l.q)),40));}
const lag=()=>new Promise(r=>setTimeout(r,120));
function ref(path){const s=path.split('/');const id=s.pop();const p=s.join('/');return {id,path,
  async get(){const d=col(p).get(id);return {id,exists:!!d,data:()=>d,metadata:meta};},
  async set(d){await lag();col(p).set(id,JSON.parse(JSON.stringify(d)));emit(p);},
  async update(d){await lag();const cur=col(p).get(id);if(!cur)throw {code:'invalid_argument',message:'missing'};
    const n=JSON.parse(JSON.stringify(cur));const mg=(t,src)=>{for(const k in src){const v=src[k];if(v&&typeof v==='object'&&!Array.isArray(v)&&t[k]&&typeof t[k]==='object'&&!Array.isArray(t[k]))mg(t[k],v);else t[k]=JSON.parse(JSON.stringify(v===undefined?null:v));}};mg(n,d);col(p).set(id,n);emit(p);},
  async delete(){await lag();col(p).delete(id);emit(p);},
  collection(c){return colRef(path+'/'+c);}};}
function query(p,q){return {where(){return query(p,q);},orderBy(f,dir){return query(p,Object.assign({},q,{ob:[f,dir]}));},limit(n){return query(p,Object.assign({},q,{lim:n}));},
  async get(){return snapOf(p,q);},
  onSnapshot(fn){const l={fn,q};if(!L.has(p))L.set(p,[]);L.get(p).push(l);setTimeout(()=>fn(snapOf(p,q)),60);return ()=>{const a=L.get(p);const i=a.indexOf(l);if(i>=0)a.splice(i,1);};}};}
function colRef(p){return Object.assign(query(p,{}),{path:p,doc(id){return ref(p+'/'+(id||('x'+Math.random().toString(36).slice(2,10))));},async add(d){const r=this.doc();await r.set(d);return r;}});}
const db={collection:colRef,doc:ref};
/* test users: open test.html?as=u_mgr (or u_eng, u_bim, u_new); default u_test is the artifact owner */
const USERS={u_test:'Doan Trong',u_mgr:'Quản lý Minh',u_eng:'Kỹ sư Lan',u_bim:'BIM Huy',u_new:'Người mới',u_req:'Kỹ sư Tâm'};
const AS=(new URLSearchParams(location.search).get('as'))||'u_test';
const t0=Date.now()-3*864e5;
Object.values(DATA.projects).forEach(p=>{p.members={u_mgr:{role:'manager',name:USERS.u_mgr,t:t0},u_eng:{role:'engineer',name:USERS.u_eng,t:t0},u_bim:{role:'designer',name:USERS.u_bim,t:t0},
  u_req:{role:'pending',want:'engineer',name:USERS.u_req,t:t0+864e5}};});
const user={me:async()=>({id:AS,name:USERS[AS]||AS,avatarUrl:'',email:null,isOwner:AS==='u_test',canEdit:AS==='u_test',color:'#888'}),id:async()=>AS,can:async()=>true,
  profiles:async ids=>Object.fromEntries([].concat(ids).map(i=>[i,{id:i,name:USERS[i]||'',avatarUrl:''}]))};
window.__store=store;
const assets={upload:async(b)=>{await lag();const id=[...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,'0')).join('');return {id,url:'/_blob/'+id,sizeBytes:b.size,contentType:'application/pdf'};},delete:async()=>({deleted:true}),list:async()=>({assets:[],usage:{}})};
/* downloads: keeps the last saved file in window.__lastDownload ({filename, text}); window.__dlReject = {code} makes the next save reject */
const downloads={save:async({filename,data})=>{await lag();if(window.__dlReject){const e=window.__dlReject;window.__dlReject=null;throw e;}
  const blob=typeof data==='string'?new Blob([data]):data,bytes=new Uint8Array(await blob.arrayBuffer());
  window.__lastDownload={filename,bytes,text:new TextDecoder('utf-8',{ignoreBOM:true}).decode(bytes),type:blob.type||''};return {saved:true};}};
window.claude={use:async n=>n==='db'?db:n==='user'?user:n==='assets'?assets:n==='downloads'?downloads:null};
})();
</script>
""" % data
open(os.path.join(here, "test.html"), "w", encoding="utf-8").write(shim + page + "</body></html>")
print("ok")
