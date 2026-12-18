// Keep the static archive available even when the API is unreachable.
(() => {
  const {request,news,url}=window.stackfarm;
  const get=query=>request('/rest/v1/'+query);
  let snapshot;
  function merge(fresh,base){
    const byId=new Map(fresh.map(n=>[n.id,n]));
    const ids=new Set(base.map(n=>n.id));
    // Only new database posts have UUIDs. Preview bundles omit older archive IDs.
    const added=fresh.filter(n=>!ids.has(n.id)&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(n.id));
    return added.concat(base.map(old=>{
      const n=byId.get(old.id);
      if(!n)return old;
      return {...old,...n,meta:old.meta,eventDate:n.eventDate||old.eventDate,
        images:n.images.filter(x=>old.images?.includes(x)||x.startsWith(url+'/storage/v1/object/public/lab-images/'))};
    }));
  }
  window.applyLabUpdates=()=>{
    if(!snapshot) return;
    const {projects,members,posts}=snapshot;
    lab.news=merge(posts,lab.news);
    homeNews=merge(posts,homeNews);
    for(const project of lab.projects){
      const row=projects.find(r=>r.id===project.id);
      if(row){
        project.title=row.name;
        if(typeof row.project_summary==='string') project.description=row.project_summary;
        if(Array.isArray(row.project_images)){
          project.images=row.project_images.filter(x=>typeof x==='string' &&
            (/^assets\/images\/[a-zA-Z0-9_./-]+$/.test(x) ||
             x.startsWith(url+'/storage/v1/object/public/lab-images/projects/'+project.id+'/')));
          project.image=project.images[0] || '';
        }
        if(row.description) project.body=row.description;
      }
      const group=lab.memberProfiles?.[project.id];
      if(!group||!members)continue;
      const rows=members.filter(m=>m.project_id===project.id).sort((a,b)=>a.sort_order-b.sort_order);
      lab.memberProfiles[project.id]=rows.map(m=>{
        const photo=m.photo_url||'';
        return {name:m.name,year:m.grade,email:m.email,
          photo:photo.startsWith('assets/')||photo.startsWith(url+'/storage/v1/object/public/lab-images/')?photo:''};
      });
      project.members=rows.map(m=>m.name);
    }
  };
  Promise.allSettled([get('lab_projects?select=id,name,description,project_summary,project_images').catch(()=>get('lab_projects?select=id,name,description')),get('lab_members?select=*'),get(news+'&archive_static=eq.false')])
    .then(([p,m,n])=>{
      const posts=(n.value||[]).map(r=>({
        id:r.id,title:r.title,description:r.summary||r.content.slice(0,120),
        body:r.content.split('\n'),meta:new Date(r.published_at).toLocaleDateString('zh-CN',{dateStyle:'long',timeZone:'Asia/Shanghai'}),
        eventDate:r.event_date||'',images:Array.isArray(r.images)?r.images.filter(x=>typeof x==='string'&&(x.startsWith(url+'/storage/v1/object/public/lab-images/')||/^assets\/images\/[a-zA-Z0-9_./-]+$/.test(x)||/^https:\/\/[^/]+\.(qpic\.cn|qq\.com|jschina\.com\.cn|gtimg\.cn|qlogo\.cn)\//.test(x))):[]
      }));
      snapshot={projects:p.value||[],members:m.value,posts};
      const route=location.hash.slice(1)||'home';
      if(main.hasAttribute('aria-busy')||navigationAnimation||document.querySelector('dialog[open],input:focus')) return;
      if((posts.length&&(route==='home'||route.startsWith('news')))||
        (['about','research','people'].includes(route)||route.startsWith('project/'))){
        render(route);
        prepareFirstPaint();
      }
    }).catch(console.warn);
})();