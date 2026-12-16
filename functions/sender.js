'use strict';
const gmail = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
const userinfo = 'https://openidconnect.googleapis.com/v1/userinfo';

function message(from,to,link) {
  const subject = 'Verify your UCD Hackathon email';
  const lines = [
    'From: UCD Hackathon <' + from + '>', 'To: ' + to, 'Subject: ' + subject,
    'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64', ''
  ];
  const body = [
    'Hello,', '',
    'Please verify your email address for the UCD Smurfit Agentic AI Hackathon using this link:', '',
    link, '',
    'After verifying, log in to finish confirming your registration:',
    'https://ucd-hackathon.github.io/account.html#login', '',
    'If you did not register, you can ignore this message. Please do not share the verification link.', '',
    'UCD Hackathon organisers'
  ].join('\r\n');
  lines.push(Buffer.from(body).toString('base64').match(/.{1,76}/g).join('\r\n'));
  return Buffer.from(lines.join('\r\n')).toString('base64url');
}

async function gmailSender(token,sender) {
  if (typeof token !== 'string' || !token || token.length>4096 ||
      !sender || !/^[\w.+-]+@[\w.-]+$/.test(sender)) throw Error('Missing authorisation');
  const headers = {authorization:'Bearer '+token};
  const identity = await fetch(userinfo,{headers,redirect:'error',signal:AbortSignal.timeout(10000)});
  if (!identity.ok) throw Error('Invalid authorisation');
  const account = await identity.json();
  if (!account.email_verified || account.email.toLowerCase() !== sender.toLowerCase()) throw Error('Wrong sender');
  return async (to,link) => {
    const response = await fetch(gmail,{
      method:'POST', headers:{...headers,'content-type':'application/json'},
      body:JSON.stringify({raw:message(sender,to,link)}),
      redirect:'error', signal:AbortSignal.timeout(12000)
    });
    if (!response.ok || !(await response.json()).id) throw Error('No Gmail confirmation');
  };
}
module.exports = {gmailSender};
