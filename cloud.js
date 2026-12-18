window.stackfarm = (() => {
  const url = 'https://suzjmoxmgqrkjoabyzrt.supabase.co';
  const apikey = 'sb_publishable_VwCas8U5R7QFr-OXi0COPw_fhixN_VS';
  async function request(path, token, method = 'GET', body) {
    const headers = {apikey};
    if (token) headers.Authorization = 'Bearer ' + token;
    const file = body instanceof Blob;
    if (body) headers['Content-Type'] = file ? body.type : 'application/json';
    if (path.startsWith('/rest/') && method !== 'GET') headers.Prefer = 'return=representation';
    const response = await fetch(url + path, {
      headers, method, body: file ? body : JSON.stringify(body), cache:'no-store'
    });
    const text = await response.text();
    const data = text && JSON.parse(text);
    if (!response.ok) throw Error(data.message || data.msg || data.error_description || '请求失败 ' + response.status);
    if (method === 'PATCH' && !data.length) throw Error('没有修改权限或内容已更新，请重新载入');
    return data;
  }
  const news = 'lab_news?select=id,title,summary,content,images,published_at,event_date&order=published_at.desc';
  return {apikey,url, request, news};
})();