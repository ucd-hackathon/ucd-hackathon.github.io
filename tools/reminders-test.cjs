// Test the real message builder with a mock Gmail API. No account or network is used.
const assert = require('node:assert/strict');
const {validTargets,deliver} = require('../functions/reminders');
const {gmailSender} = require('../functions/sender');
const first = {uid:'first',email:'participant@ucd.ie'};
const link = 'https://example.invalid/fixture?mode=verifyEmail&oobCode=fixture';
const sender = 'example@gmail.com';
assert(validTargets([first]));
for (const bad of [null, [], [first,first], [{...first,email:'not@ucd.ie.invalid'}],
    [{...first,email:'a@ucd.ie\r\nBcc: other@ucd.ie'}], Array.from({length:11},(_,i)=>({...first,uid:String(i)}))]) {
  assert(!validTargets(bad));
}
const messages=[];
let identity = sender;
global.fetch = async (url,options)=>{
  if (url==='https://openidconnect.googleapis.com/v1/userinfo') {
    return Response.json({email:identity,email_verified:true});
  }
  assert.equal(url,'https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
  const raw = Buffer.from(JSON.parse(options.body).raw,'base64url').toString();
  const [headers,body] = raw.split('\r\n\r\n');
  messages.push({headers,body:Buffer.from(body,'base64').toString()});
  return Response.json({id:'local'});
};
const user = {...first,emailVerified:false,disabled:false,providerData:[{providerId:'password'}]};
(async()=>{
  const send = await gmailSender('test',sender);
  const auth = {getUser:async()=>user,generateEmailVerificationLink:async()=>link};
  const deps = {send,auth,reserve:async()=>true};
  for (const change of [{emailVerified:true},{disabled:true},{email:'changed@ucd.ie'},{providerData:[]}]) {
    const changed = {...auth,getUser:async()=>({...user,...change})};
    assert.equal(await deliver(first,{...deps,auth:changed}),'skipped');
  }
  let reads=0;
  const race = {...auth,getUser:async()=>({...user,emailVerified:++reads>1})};
  assert.equal(await deliver(first,{...deps,auth:race}),'skipped');
  assert.equal(await deliver(first,{...deps,reserve:async()=>false}),'recent');
  assert.equal(await deliver(first,{...deps,send:async()=>{throw Error('mail unavailable');}}),'failed');
  assert.equal(messages.length,0);
  assert.equal(await deliver(first,deps),'sent');
  assert(messages[0].headers.includes('To: '+first.email+'\r\n'));
  assert.equal(messages.length,1);
  assert(!/^(Cc|Bcc):/im.test(messages[0].headers));
  assert(messages[0].body.includes('https://ucd-hackathon.github.io/confirm.html?mode=verifyEmail&oobCode=fixture'));
  assert(messages[0].body.includes('No login is required'));
  identity = 'different@gmail.com';
  await assert.rejects(gmailSender('test',sender));
  console.log('Sender, verification message, changed account, cooldown and failed delivery tests passed');
})();
