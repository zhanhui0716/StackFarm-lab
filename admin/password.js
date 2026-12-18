function passwordPanel(mode,email='',targetId=''){
  const adminReset=mode==='admin';
  const modal=add('dialog',document.body);
  const panel=add('form',modal);
  const title=add('h2',panel,adminReset?'重置密码':'修改密码');
  modal.setAttribute('aria-label',title.textContent);
  const message=add('p',panel,email?'账号 · '+email:'');
  message.setAttribute('role','status');
  function input(text){
    const el=add('input',add('label',panel,text));
    el.type='password';
    el.autocomplete='new-password';
    el.required=true;
    return el;
  }
  const next=input('新密码');
  const repeat=input('确认新密码');
  const submit=add('button',panel,'保存新密码');
  const cancel=add('button',panel,'取消');
  cancel.type='button';
  cancel.onclick=()=>modal.close();
  modal.oncancel=e=>{if(submit.disabled)e.preventDefault()};
  modal.onclose=()=>modal.remove();
  panel.onsubmit=async e=>{
    e.preventDefault();
    if(submit.disabled)return;
    const finish=beginLoading(panel);
    submit.disabled=cancel.disabled=true;
    try{
      if(next.value!==repeat.value)throw Error('两次输入的密码不一致');
      if(adminReset){
        await request('/functions/v1/reset-password',token,'POST',{target:targetId,password:next.value});
        statusLine.textContent=email+' 的密码已重置，请通过私密渠道交付。';
        modal.close();
      }else{
        try {
          await request('/auth/v1/user',token,'PUT',{password:next.value});
        } catch (err) {
          if (!/^new password should be different from the old password[.]?$/i.test(err.message)) throw err;
        }
        await request('/auth/v1/logout?scope=global',token,'POST').catch(()=>{});
        location.reload();
      }
      finish(true);
    }catch(err){
      finish(false);
      message.textContent=err.message;
      submit.disabled=cancel.disabled=false;
    }
  };
  modal.showModal();
}