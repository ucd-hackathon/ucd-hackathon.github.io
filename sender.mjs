let loading;
const scope = 'https://www.googleapis.com/auth/gmail.send';
export async function prepareSender(sender) {
  if (!sender?.clientId || !sender?.email) throw Error('Sender not configured');
  if (window.google?.accounts?.oauth2) return;
  if (!loading) {
    loading = new Promise((resolve,reject)=>{
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.onload = () => window.google?.accounts?.oauth2 ? resolve() : reject(Error('Google unavailable'));
      script.onerror = reject;
      document.head.append(script);
    }).catch(error=>{loading=null; throw error;});
  }
  await loading;
}

// This grant is short-lived and stays within the confirmed operation.
export function authorizeSender({clientId,email}) {
  return new Promise((resolve,reject)=>{
    const oauth = window.google.accounts.oauth2;
    const client = oauth.initTokenClient({
      client_id:clientId, scope:'openid email ' + scope, login_hint:email,
      include_granted_scopes:false, error_callback:()=>reject(Error('Cancelled')),
      callback:response=>{
        if (!response.access_token || !oauth.hasGrantedAllScopes(response,scope)) reject(Error('Grant required'));
        else resolve(response.access_token);
      }
    });
    client.requestAccessToken({prompt:''});
  });
}
