'use strict';
const {createHash} = require('node:crypto');

async function erase({uid,email}, caller, auth, {origin,database,authorization}, reject) {
  if (typeof uid !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid) ||
      uid === caller || typeof email !== 'string' || !/^[^@\s]+@ucd(?:connect)?\.ie$/i.test(email)) throw reject();
  const user = await auth.getUser(uid).catch(error => {
    if (error.code !== 'auth/user-not-found') throw error;
    return null;
  });
  async function request(path,body) {
    const response = await fetch(origin+'/v1/'+database+path,{
      method:body?'POST':'GET',headers:{authorization,'content-type':'application/json'},
      body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000)
    });
    if (!response.ok) throw Error('Participant cleanup failed ('+response.status+')');
    return response.json();
  }
  const form='/registrations/'+uid;
  const current=user ? user.email : (await request(form)).fields?.email?.stringValue;
  if (current !== email || user?.customClaims?.admin) throw reject();
  const commit=writes=>request(':commit',{writes});
  const remove=path=>({delete:database+path});
  // Stop old sessions from writing while cleanup runs. Keep the roster entry for retries.
  await commit([{update:{name:database+'/deletedAccounts/'+uid,fields:{
    expiresAt:{timestampValue:new Date(Date.now()+7200000).toISOString()}
  }}}]);
  for (;;) {
    const page=await request(':runQuery',{structuredQuery:{
      from:[{collectionId:'feedback'}],select:{fields:[{fieldPath:'__name__'}]},
      where:{fieldFilter:{field:{fieldPath:'uid'},op:'EQUAL',value:{stringValue:uid}}},limit:10
    }});
    const writes=page.filter(r=>r.document).map(r=>({delete:r.document.name}));
    if (!writes.length) break;
    await commit(writes);
  }
  const hash=createHash('sha256').update(uid).digest('hex');
  await commit([remove('/activity/'+uid),remove('/verificationReminders/'+hash),
    remove('/verificationReminders/'+uid),remove(form)]);
  if (user) await auth.deleteUser(uid);
}
module.exports={erase};
