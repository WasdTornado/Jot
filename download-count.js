// 只在点击实际安装包时打开。用同一对象仓库的读写事务，让多个标签页拿到同一份凭据。
const key='jot.website.download.v1';
const counted='counted';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function receipt(win, update) {
  return new Promise((resolve,reject)=>{
    const open=win.indexedDB.open(key,1);
    open.onupgradeneeded=()=>open.result.createObjectStore('download');
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;
      try {
        const tx=db.transaction('download','readwrite');
        const store=tx.objectStore('download');
        const read=store.get('state');
        let value;
        read.onsuccess=()=>{
          value=update(read.result);
          if (value!==read.result) store.put(value,'state');
        };
        // 本地写入成功后才发送。事务失败或存储不可用时放弃统计。
        tx.oncomplete=()=>resolve(value);
        tx.onabort=()=>reject(tx.error);
      } catch (error) { reject(error); }
      finally { db.close(); }
    };
  });
}

export function installDownloadCount(doc, nav, endpoint, send=fetch, transact=receipt) {
  const fields=Array.from(doc.querySelectorAll('[data-download-count]'));
  if (!fields.length || !endpoint || nav.doNotTrack==='1' || nav.globalPrivacyControl===true) return ()=>{};
  const win=doc.defaultView;
  const en=doc.documentElement.lang==='en';
  let total=-1, active=true, nearby=false, posting=false, observer, channel;
  const options={credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store'};

  // 读取和点击回执可能乱序抵达，只接受服务端确认的有效总数。
  async function request(ticket) {
    const post=ticket?{method:'POST',body:JSON.stringify({ticket}),keepalive:true}:{};
    const response=await send(endpoint,{...options,...post});
    if (response.status!==200) return;
    const {count}=await response.json();
    if (!Number.isSafeInteger(count) || count<0 || (ticket && count===0)) return;
    if (active && count>total) {
      total=count;
      const n=count.toLocaleString(en?'en-US':'zh-CN');
      for (const field of fields) {
        // 首屏达到展示门槛后才出现，下载区照常读取去重人数。门槛不参与计数。
        if (field.hasAttribute('data-hero') && count<1213) continue;
        const label=en?'Unique downloaders':'累计下载人数';
        const value=doc.createElement('b');
        value.textContent=n;
        field.replaceChildren((field.hasAttribute('data-inline')?' · ':'')+label+' ',value);
        field.hidden=false;
      }
    }
    if (ticket) {
      // 收到成功回执后删除临时凭据。其他标签页仅收到刷新通知。
      await transact(win,value=>value===ticket?counted:value);
      if (active) channel?.postMessage('refresh');
    }
  }
  function read() {
    if (nearby && active) request().catch(()=>{});
  }

  async function claim() {
    if (posting) return;
    posting=true;
    try {
      const ticket=await transact(win,value=>value===counted || uuid.test(value)?value:win.crypto.randomUUID());
      if (ticket!==counted) await request(ticket);
    } catch {
      // 网络中断时仅在下一次真实点击复用凭据，安装包始终走原链接。
    } finally { posting=false; }
  }
  function click(event) {
    if (event.defaultPrevented || event.button!==(event.type==='auxclick'?1:0)) return;
    const link=event.target?.closest?.('a.download-button[href]');
    if (!link) return;
    const url=new URL(link.href,doc.baseURI);
    if (url.origin!==win.location.origin || !/\/downloads\/(?:[^/]+\/)*Jot-[^/]+\.(?:dmg|msi)$/i.test(url.pathname)) return;
    void claim();
  }
  if (win.IntersectionObserver) {
    const visible=new Set();
    observer=new win.IntersectionObserver(entries=>{
      const was=nearby;
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      nearby=visible.size>0;
      if (!was && nearby) read();
    },{rootMargin:'240px 0px'});
    for (const field of fields) {
      observer.observe(field.closest('#intro,#get,.download-intro') || field.parentElement);
    }
  } else {
    nearby=true;
    read();
  }
  try {
    channel=new win.BroadcastChannel(key);
    channel.onmessage=read;
  } catch { /* 部分隐私模式禁用跨标签页通知。 */ }
  const restore=event=>{if (event.persisted) read();};
  win.addEventListener('pageshow',restore);
  doc.addEventListener('click',click);
  doc.addEventListener('auxclick',click);
  return ()=>{
    active=false;
    channel?.close();
    observer?.disconnect();
    win.removeEventListener('pageshow',restore);
    doc.removeEventListener('click',click);
    doc.removeEventListener('auxclick',click);
  };
}

installDownloadCount(document,navigator,"https://jot-download-count.activejuniper2.chatgpt.site/downloads");
