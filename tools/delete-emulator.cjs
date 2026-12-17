const {randomUUID,createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const project='demo-ucd-hackathon';
const root='http://127.0.0.1:19099/identitytoolkit.googleapis.com/v1';
const db='http://127.0.0.1:18080/v1/projects/'+project+'/databases/(default)/documents/';
const call='http://127.0.0.1:15001/'+project+'/europe-west1/deleteParticipant';
const str=stringValue=>({stringValue});
async function req(url,body,token='owner',method='POST',code=200){
 const r=await fetch(url,{method,headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)});
 const result=await r.json();
 assert.equal(r.status,code,JSON.stringify(result.error));return result;
}
async function account(){
 const email=randomUUID()+'@ucd.ie',password=randomUUID();
 const {localId:uid}=await req(root+'/projects/'+project+'/accounts',{email,password,emailVerified:true});
 const {idToken}=await req(root+'/accounts:signInWithPassword?key=fake',{email,password,returnSecureToken:true});
 return {data:{uid,email},idToken,password};
}
(async()=>{
 const admin=await account(), user=await account(), {uid,email}=user.data;
 await req(db+'adminAccess/owner',{fields:{uid:str(admin.data.uid),email:str(admin.data.email)}},'owner','PATCH');
 const paths=['registrations/'+uid,'activity/'+uid,'verificationReminders/'+createHash('sha256').update(uid).digest('hex'),
 ...Array.from({length:12},()=> 'feedback/'+randomUUID().replaceAll('-','').slice(0,20))];
 for(const path of paths) await req(db+path,{fields:{email:str(email),uid:str(uid),screenshots:{arrayValue:{values:[{bytesValue:'YQ=='}]}}}},'owner','PATCH');
 const body={data:user.data};
 await req(call,body,user.idToken,'POST',403);
 await req(call,{data:admin.data},admin.idToken,'POST',403);
 await req(call,{data:{uid,email:admin.data.email}},admin.idToken,'POST',403);
 for(const path of paths) await req(db+path,undefined,'owner','GET');
 await req(call,body,admin.idToken);
 for(const path of paths) await req(db+path,undefined,'owner','GET',404);
 await req(db+'deletedAccounts/'+uid,undefined,'owner','GET');
 await req(root+'/accounts:signInWithPassword?key=fake',{email,password:user.password,returnSecureToken:true},'owner','POST',400);
 const empty=await account();
 await req(call,{data:empty.data},admin.idToken);
 console.log('PASS owner, non-owner, stale email, self, 12 feedback records with screenshots, form, activity, hashed reminder, Auth, no-form user');
})();
