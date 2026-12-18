const {url, request, news} = window.stackfarm;
const local = window.labSectionContent;
const form = document.querySelector('form'), nav = document.querySelector('nav');
const statusLine = document.querySelector('p'), heading = document.querySelector('h1');
let token, role, uid, busy = false;
const api = (query, method, body) => request('/rest/v1/' + query,token,method,body);
const loading = document.querySelector('#loading');
let progressTimer;
function beginLoading(parent = document.body) {
  clearInterval(progressTimer);
  parent.append(loading);
  loading.hidden = false;
  const start = performance.now();
  function paint(value) {
    loading.querySelector('output').textContent = (value === 100 ? '' : '预计 ') + value + '%';
    loading.querySelector('progress').value = value;
    loading.querySelector('span').textContent = value === 100 ? '已完成' : '加载中…';
  }
  const update = () => paint(Math.floor(95 - 90 * Math.exp((start - performance.now()) / 1500)));
  update();
  progressTimer = setInterval(update, 120);
  return success => {
    clearInterval(progressTimer);
    if (!success || performance.now() - start < 100) loading.hidden = true;
    else {
      paint(100);
      progressTimer = setTimeout(() => loading.hidden = true, 350);
    }
  };
}
async function run(fn) {
  if (busy) return;
  busy = true;
  const finish = beginLoading();
  statusLine.textContent = '';
  nav.inert = form.inert = true;
  try { await fn(); finish(true); }
  catch(e) {finish(false);statusLine.textContent=e.message;statusLine.scrollIntoView({block:'nearest'});}
  finally {nav.inert = form.inert = busy = false;}
}
function add(tag,parent,text='') {
  const el = document.createElement(tag);
  el.textContent = text;
  parent.append(el);
  return el;
}
function button(parent,text,fn) {
  const b = add('button',parent,text);
  b.type='button';
  b.onclick=()=>{
    if(parent===nav && text!=='修改密码' && !leave())return;
    run(async()=>{
      await fn();
      if(parent===nav && text!=='修改密码'){
        dirty=false;
        for(const src of previews) URL.revokeObjectURL(src);
        previews.clear();
        for(const item of nav.children)item.classList.toggle('active',item===b);
      }
    });
  };
}
function field(label,value='',type='text') {
  const el=add(type==='textarea'?'textarea':'input',add('label',form,label));
  if(type==='textarea') el.rows=9;
  else el.type=type;
  if(type==='file') el.accept='image/jpeg,image/png,image/webp';
  else el.value=value || '';
  return el;
}
function choose(title,items,show,index=0) {
  heading.textContent=title;
  statusLine.textContent='已登录 · '+({admin:'管理员',editor:'宣传负责人',project_leader:'项目负责人'})[role.role];
  form.replaceChildren();
  const menu=add('select',form);
  menu.setAttribute('aria-label',title);
  items.forEach(item=>add('option',menu,item.label));
  menu.selectedIndex=index;
  menu.onchange=()=>run(async()=>{
    if(!leave()){menu.selectedIndex=index;return}
    for(const src of previews) URL.revokeObjectURL(src);
    previews.clear();
    index=menu.selectedIndex;
    dirty=false;
    form.replaceChildren(menu);
    statusLine.textContent='';
    await show(items[menu.selectedIndex]);
  });
  return show(items[index]);
}
async function upload(bucket,path,file) {
  if(file.size>5242880 || !['image/jpeg','image/png','image/webp'].includes(file.type)) throw Error('请选择 5 MB 以内的 JPEG、PNG 或 WebP 图片');
  const key=path+'/'+crypto.randomUUID()+'.'+file.type.split('/')[1];
  await request('/storage/v1/object/'+bucket+'/'+key,token,'POST',file);
  return bucket==='lab-images'?url+'/storage/v1/object/public/lab-images/'+key:key;
}
const projects=()=>local.projects.filter(p=>local.memberProfiles[p.id] && (role.role==='admin'||role.project_id===p.id));
async function editProjects(index=0) {
  const rows=await api('lab_projects?select=*');
  return choose('项目介绍',projects().map(p=>({...p,label:p.title})),p=>{
    const row=rows.find(r=>r.id===p.id);
    if(!row)throw Error('未找到该项目，请刷新后重试');
    const ready='project_images' in row && 'project_summary' in row;
    const name=field('项目名称',row.name);
    const summary=field('项目简介（项目列表和详情页顶部）',row.project_summary ?? p.description,'textarea');
    summary.rows=3;
    summary.disabled=!ready;
    const body=field('项目详情',row.description||p.body,'textarea');
    add('h2',form,'项目图片');
    const images=(row.project_images ?? [p.image]).filter(x=>typeof x==='string' && (/^assets\/images\/[a-zA-Z0-9_./-]+$/.test(x) || x.startsWith(url+'/storage/v1/object/public/lab-images/projects/'+p.id+'/')));
    let cards=[];
    if(ready){
      add('p',form,'第一张为封面，其余图片按顺序展示在正文下方。每张不超过 5 MB。');
      cards=imageEditor(images);
    }else{
      if(p.image)thumb(form,asset(p.image));
      add('p',form,'请管理员在 Supabase 执行 StackFarm-project-media.sql 后刷新，即可编辑简介和图片。');
    }
    button(form,'保存并公开',async()=>{
      if(!name.value.trim()||!body.value.trim()) throw Error('请填写名称和详情');
      const data={name:name.value.trim(),description:body.value.trim()};
      if(ready){
        data.project_summary=summary.value.trim();
        data.project_images=[];
        for(const card of cards){
          card.key ??= await upload('lab-images','projects/'+p.id+'/gallery',card.file);
          data.project_images.push(card.key);
        }
      }
      await api('lab_projects?id=eq.'+p.id,'PATCH',data);
      const selected=form.querySelector('select').selectedIndex;
      resetView();
      await editProjects(selected);
      statusLine.textContent='已保存项目';
    });
  },index);
}
let dirty=false;
const previews=new Set();
function resetView(){
  dirty=false;
  for(const src of previews) URL.revokeObjectURL(src);
  previews.clear();
  form.replaceChildren();
}
function leave(){
  return !dirty || confirm('有未保存的更改，确定放弃吗？');
}
window.addEventListener('beforeunload',e=>{
  if(dirty){e.preventDefault();e.returnValue='';}
});
form.addEventListener('input',e=>{
  if(token && e.target.matches('input:not([type=search]),textarea')) dirty=true;
});
function action(parent,text,fn,cls=''){
  const b=add('button',parent,text);
  b.type='button';
  b.className=cls;
  b.onclick=()=>run(fn);
  return b;
}
function preview(file){
  const src=URL.createObjectURL(file);
  previews.add(src);
  return src;
}
function zoom(src){
  const d=add('dialog',document.body);
  d.className='viewer';
  add('img',d).src=src;
  d.onclick=()=>d.close();
  d.onclose=()=>d.remove();
  d.showModal();
}
function thumb(parent,src){
  const img=add('img',parent);
  img.src=src;
  img.draggable=false;
  img.alt='查看大图';
  img.tabIndex=0;
  img.onclick=()=>zoom(src);
  img.onkeydown=e=>{if(e.key==='Enter') zoom(src)};
  return img;
}
function bar(parent){
  const row=add('div',parent);
  row.className='bar';
  return row;
}
async function members(groupId=projects()[0].id){
  const rows=await api('lab_members?select=*&project_id=eq.'+groupId+'&order=sort_order.asc');
  resetView();
  heading.textContent='成员资料';
  statusLine.textContent='共 '+rows.length+' 人 · 排名第一的成员为组长，调整顺序不会变更后台权限。';
  const menu=add('select',form);
  menu.setAttribute('aria-label','切换项目组');
  for(const p of projects())add('option',menu,p.title).value=p.id;
  menu.value=groupId;
  menu.onchange=()=>run(()=>members(menu.value));
  action(form,'＋ 新增成员',()=>edit({}));
  const ids=rows.map(r=>r.id);
  async function reorder(i,delta){
    const ordered=ids.slice();
    const [id]=ordered.splice(i,1);
    if(delta) ordered.splice(i+delta,0,id);
    else if(!confirm('确定从本组删除 '+rows[i].name+'？此操作立即生效。'))return;
    try{
      await api('rpc/lab_member_order','POST',{team:groupId,expected:ids,ordered});
    }catch(e){
      if(/could not find the function/i.test(e.message))throw Error('请先在 Supabase 运行 StackFarm-member-order.sql');
      throw e;
    }
    await members(groupId);
    statusLine.textContent=delta?'已更新顺序':'已删除成员';
  }
  rows.forEach((m,i)=>{
    const row=bar(form);
    row.classList.add('person');
    if(m.photo_url)thumb(row,asset(m.photo_url));
    const label=add('strong',row,m.name+(i?'':' · 组长'));
    label.className='grow';
    action(row,'上移',()=>reorder(i,-1),'quiet').disabled=!i;
    action(row,'下移',()=>reorder(i,1),'quiet').disabled=i===rows.length-1;
    action(row,'编辑',()=>edit(m));
    action(row,'删除',()=>reorder(i,0),'danger');
  });
  function edit(m){
    resetView();
    action(form,'← 返回名单',()=>leave()&&members(groupId),'quiet');
    add('h2',form,m.id?'编辑成员':'新增成员');
    const name=field('姓名',m.name),grade=field('年级',m.grade);
    const email=field('公开邮箱',m.email,'email');
    let photo=m.photo_url||'';
    const box=add('div',form);
    const file=field('公开照片','','file');
    if(photo)thumb(box,asset(photo));
    file.onchange=()=>{
      if(!file.files.length)return;
      box.replaceChildren();
      thumb(box,preview(file.files[0]));
    };
    action(form,'移除照片',()=>{
      if(!confirm('保存后将不再展示这张照片，继续吗？'))return;
      box.replaceChildren();file.value='';photo='';dirty=true;
    },'quiet');
    action(form,'保存并公开',async()=>{
      if(!name.value.trim()||!form.reportValidity())throw Error('请检查姓名和邮箱');
      if(file.files.length)photo=await upload('lab-images','projects/'+groupId+'/members',file.files[0]);
      const data={name:name.value.trim(),grade:grade.value,email:email.value,photo_url:photo};
      if(m.id)await api('lab_members?id=eq.'+m.id,'PATCH',data);
      else await api('lab_members','POST',{...data,project_id:groupId,sort_order:(rows.at(-1)?.sort_order||0)+1,is_leader:!rows.length});
      dirty=false;
      await members(groupId);
      statusLine.textContent='已保存成员';
    });
  }
}
const asset=s=>s.startsWith('assets/')?'../'+s:s;
const states={draft:'草稿',pending:'待审',published:'已发布'};
const filters={q:'',state:'',page:0};
async function drafts(){
  const admin=role.role==='admin';
  const rows=[];
  for(let offset=0;;offset+=500){
    const page=await api('lab_news?select=id,title,status,event_date,published_at&order=published_at.desc,id.asc&limit=500&offset='+offset+(admin?'':'&status=neq.published'));
    rows.push(...page);
    if(page.length<500)break;
  }
  // Undated imports share a migration timestamp. Prefer real event dates for the list.
  rows.sort((a,b)=>{
    const rank={pending:0,draft:1,published:2};
    const date=r=>r.event_date||(/^[a-f0-9-]{36}$/i.test(r.id)?r.published_at?.slice(0,10):'')||'';
    return rank[a.status]-rank[b.status]||date(b).localeCompare(date(a));
  });
  resetView();
  heading.textContent='动态与审核';
  statusLine.textContent='共 '+rows.length+' 条动态';
  const tools=bar(form);
  const search=add('input',tools);
  search.type='search';search.placeholder='搜索标题或活动日期';search.value=filters.q;
  search.className='grow';
  const state=add('select',tools);
  state.setAttribute('aria-label','按状态筛选');
  add('option',state,'全部状态').value='';
  for(const [key,label] of Object.entries(states))if(admin||key!=='published')add('option',state,label).value=key;
  state.value=filters.state;
  action(tools,'＋ 新建动态',()=>editNews({}));
  const list=add('div',form);
  search.oninput=state.onchange=()=>{
    Object.assign(filters,{q:search.value,state:state.value,page:0});
    draw();
  };
  function draw(){
    list.replaceChildren();
    const results=rows.filter(r=>(!filters.state||filters.state===r.status)&&
      (r.title+' '+(r.event_date||'')).toLowerCase().includes(filters.q.trim().toLowerCase()));
    const pages=Math.max(1,Math.ceil(results.length/12));
    filters.page=Math.min(filters.page,pages-1);
    for(const r of results.slice(filters.page*12,filters.page*12+12)){
      const b=action(list,'',async()=>{
        const [post]=await api(news.split('&')[0]+',status&id=eq.'+encodeURIComponent(r.id));
        if(!post)throw Error('动态已发生变化，请刷新列表');
        await editNews(post);
      },'post');
      add('span',b,states[r.status]).className=r.status;
      add('strong',b,r.title);
      add('small',b,r.event_date||'日期未录入');
    }
    if(!results.length)add('p',list,'没有匹配的动态');
    const pager=bar(list);
    const turn=d=>{filters.page+=d;draw();form.scrollIntoView()};
    action(pager,'上一页',()=>turn(-1),'quiet').disabled=!filters.page;
    add('span',pager,(filters.page+1)+' / '+pages+' · '+results.length+' 条');
    action(pager,'下一页',()=>turn(1),'quiet').disabled=filters.page+1>=pages;
  }
  draw();
}
const archived=key=>typeof key==='string' && (/^assets\/images\/[a-zA-Z0-9_./-]+$/.test(key) || /^https:\/\/[^/]+\.(qpic\.cn|qq\.com|jschina\.com\.cn|gtimg\.cn|qlogo\.cn)\//.test(key));
function imageEditor(images,readonly=false,read){
    const gallery=add('div',form);
    gallery.className='gallery';
    const cards=images.map(key=>({key}));
    let dragging;
    function move(from,to){
      if(from===to||from<0||to<0||to>=cards.length)return;
      cards.splice(to,0,cards.splice(from,1)[0]);
      dirty=true;draw();
    }
    function draw(){
      gallery.replaceChildren();
      cards.forEach((card,i)=>{
        const tile=add('div',gallery);
        const show=src=>{if(tile.isConnected)tile.prepend(thumb(tile,src))};
        if(card.src)show(card.src);
        else if(archived(card.key)||card.key.startsWith(url+'/storage/v1/object/public/lab-images/'))show(asset(card.key));
        else {
          card.loading??=read(card.key).then(blob=>card.src=preview(blob));
          card.loading.then(show).catch(()=>add('span',tile,'无法预览'));
        }
        if(readonly)return;
        tile.draggable=true;
        tile.ondragstart=e=>{dragging=i;e.dataTransfer.setData('text/plain',String(i))};
        tile.ondragend=()=>{dragging=undefined};
        tile.ondragover=e=>e.preventDefault();
        tile.ondrop=e=>{e.preventDefault();if(Number.isInteger(dragging))move(dragging,i);dragging=undefined};
        const controls=bar(tile);
        action(controls,'前移',()=>move(i,i-1),'quiet').disabled=!i;
        action(controls,'后移',()=>move(i,i+1),'quiet').disabled=i===cards.length-1;
        const replace=add('input',tile);
        replace.hidden=true;replace.type='file';replace.accept='image/jpeg,image/png,image/webp';
        replace.onchange=()=>{
          const file=replace.files[0];
          if(file){cards[i]={file,src:preview(file)};dirty=true;draw()}
        };
        const change=add('button',controls,'替换');
        change.type='button';change.className='quiet';change.onclick=()=>replace.click();
        action(controls,'移除',()=>{
          if(confirm('移除这张配图？保存后生效。')){cards.splice(i,1);dirty=true;draw()}
        },'danger');
      });
    }
    draw();
    if(readonly){
      add('p',form,'已提交，等待管理员审核。');
      form.querySelectorAll('input,textarea').forEach(el=>el.readOnly=true);
      return;
    }
    add('p',form,'点击图片放大，拖动或使用前移、后移调整顺序。移除配图会保留原文件。');
    const files=field('追加配图（可多选）','','file');
    files.multiple=true;
    files.onchange=()=>{
      for(const file of files.files)cards.push({file,src:preview(file)});
      files.value='';dirty=true;draw();
    };
    return cards;
}

async function editNews(r){
  const admin=role.role==='admin';
  const readonly=!admin&&r.status==='pending';
  resetView();
  action(form,'← 动态列表',()=>leave()&&drafts(),'quiet');
  add('h2',form,r.id?states[r.status]:'新建动态');
  window.scrollTo(0,0);
    const title=field('标题',r.title), date=field('活动日期',r.event_date,'date');
    const summary=field('摘要',r.summary,'textarea'), body=field('正文',r.content,'textarea');
    summary.rows=3;
    const images=[...(r.images||[])];
    async function read(key){
      if(!/^[a-f0-9-]+\/[a-f0-9-]+\.(jpeg|png|webp)$/.test(key)) throw Error('草稿路径无效');
      const res=await fetch(url+'/storage/v1/object/authenticated/lab-drafts/'+key,{headers:{apikey:window.stackfarm.apikey,Authorization:'Bearer '+token}});
      if(!res.ok) throw Error('无法读取草稿图片');
      return res.blob();
    }
    const cards=imageEditor(images,readonly,read);
    if(readonly)return;
    async function save(status){
      if(!title.value.trim()||!body.value.trim()) throw Error('请填写标题和正文');
      const list=[];
      for(const card of cards){
        if(!card.key)card.key=await upload('lab-drafts',uid,card.file);
        list.push(card.key);
      }
      const publish=status==='published';
      if(publish){
        for(const [i,key] of list.entries()){
          if(!archived(key)&&!key.startsWith(url+'/storage/v1/object/public/lab-images/'))
            list[i]=await upload('lab-images','news',await read(key));
        }
      }
      const data={archive_static:false,title:title.value.trim(),content:body.value,summary:summary.value,event_date:date.value||null,
        images:list,status,published_at:publish?(r.published_at||new Date().toISOString()):null};
      const query=news.split('&')[0]+',status';
      if(r.id) await api(query+'&id=eq.'+encodeURIComponent(r.id)+'&status=eq.'+r.status,'PATCH',data);
      else await api(query,'POST',data);
      dirty=false;await drafts();
      statusLine.textContent='已保存 · '+states[status];
    }
    if(r.status!=='published') button(form,r.status==='pending'?'退回草稿':'保存草稿',()=>save('draft'));
    button(form,admin?'确认公开发布':'提交审核',()=>save(admin?'published':'pending'));
}
form.onsubmit=e=>{
  e.preventDefault();
  if(token) return;
  run(async()=>{
    const session=await request('/auth/v1/token?grant_type=password',null,'POST',
      {email:form.elements[0].value.trim(),password:form.elements[1].value});
    const [mine]=await request('/rest/v1/lab_roles?select=*',session.access_token);
    if(!mine) throw Error('此账号尚未分配角色');
    role=mine;
    token=session.access_token;
    uid=session.user.id;
    form.replaceChildren();
    if(role.role!=='editor'){
      button(nav,'项目介绍',()=>editProjects());
      button(nav,'成员资料',()=>members());
    }
    if(role.role!=='project_leader') button(nav,'动态与审核',drafts);
    if(role.role==='admin') button(nav,'人员权限',()=>manageRoles());
    button(nav,'修改密码',()=>{statusLine.textContent='';passwordPanel('change',session.user.email)});
    button(nav,'退出',async()=>{
      try {await request('/auth/v1/logout?scope=local',token,'POST');}
      finally {location.reload();}
    });
    nav.firstChild.classList.add('active');
    await (role.role==='editor'?drafts():editProjects());
  });
};

async function manageRoles(change={action_name:'list'}) {
  let accounts;
  try {
    accounts = await api('rpc/lab_manage_roles','POST',change);
  } catch (error) {
    if (/could not find the function/i.test(error.message)) throw Error('请先在 Supabase 执行 StackFarm-roles.sql，再重新打开人员权限。');
    throw error;
  }
  heading.textContent='人员权限';
  form.replaceChildren();
  statusLine.textContent=change.action_name==='list'?'请核对负责人邮箱后再授权。':'权限已更新。账号和项目资料均保留。';
  button(form,'刷新名单',()=>manageRoles());
  const available=accounts.filter(a=>!a.assignment);
  if(!available.length) add('p',form,'暂无可分配账号。请在 Supabase → Authentication → Users 创建并确认负责人的邮箱，然后刷新名单。');
  function revoke(user,label){
    button(form,'重置密码',()=>{statusLine.textContent='';passwordPanel('admin',user.mail,user.account)});
    button(form,'撤销权限',async()=>{
      if(!confirm('撤销 '+user.mail+' 的'+label+'权限？')) {
        statusLine.textContent='已取消'; return;
      }
      await manageRoles({action_name:'revoke',target_id:user.account,group_id:user.team});
    });
  }
  function assign(label,project=null,current=null){
    if(!available.length) return;
    const select=add('select',form);
    select.setAttribute('aria-label',label+'新负责人');
    add('option',select,'选择已确认的邮箱').value='';
    for(const user of available) add('option',select,user.mail).value=user.account;
    button(form,current?'更换负责人':'授权',async()=>{
      if(!select.value) throw Error('请先选择邮箱');
      const mail=select.selectedOptions[0].textContent;
      const summary=current?'将'+label+'由 '+current.mail+' 更换为 '+mail+'，原权限同时撤销':'授权 '+mail+' 担任'+label;
      if(!confirm(summary+'？')) {statusLine.textContent='已取消';return;}
      await manageRoles({action_name:project?'leader':'editor',target_id:select.value,
        group_id:project,previous_id:current?.account??null});
    });
  }
  for(const p of projects()){
    const current=accounts.find(a=>a.assignment==='project_leader'&&a.team===p.id);
    add('h3',form,p.title);
    add('p',form,current?.mail||'尚未分配');
    if(current) revoke(current,p.title+'负责人');
    assign(p.title+'负责人',p.id,current);
  }
  add('h3',form,'宣传负责人');
  for(const user of accounts.filter(a=>a.assignment==='editor')){
    add('p',form,user.mail);
    revoke(user,'宣传负责人');
  }
  assign('宣传负责人');
}
