// Deploy separately from the existing Data Requests web app.
// No keys, recipient lists or credentials are committed to GitHub.
const OFFICIAL_EMAIL = 'iptbm@cmu.edu.ph';
const SIGNATURE = 'Program Coordinator\nRAISE Region X\nCentral Mindanao University – IPTBM Office\n'+OFFICIAL_EMAIL;
function ownerOK_(){return String(Session.getEffectiveUser().getEmail()).toLowerCase()===OFFICIAL_EMAIL}
function setupAnnouncementSender(){
  if(!ownerOK_())throw Error('Run setup as the authorized IPTBM mailbox.');
  const p=PropertiesService.getScriptProperties();
  if(!p.getProperty('DISTRIBUTION_KEY'))p.setProperty('DISTRIBUTION_KEY',(Utilities.getUuid()+Utilities.getUuid()).replace(/-/g,''));
  MailApp.getRemainingDailyQuota();
}
function output_(value){return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON)}
function fail_(error){return output_({ok:false,error})}
function sameKey_(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==64||b.length!==64)return false;let v=0;for(let i=0;i<64;i++)v|=a.charCodeAt(i)^b.charCodeAt(i);return v===0}
function validAddress_(s){return typeof s==='string'&&s.length<=254&&!s.includes('..')&&/^[A-Za-z0-9.!#$%&'*+/=?^_~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}$/.test(s)}
function doPost(e){
  let d;try{if(!e?.postData?.contents||e.postData.contents.length>30000)return fail_('Invalid request.');d=JSON.parse(e.postData.contents)}catch{return fail_('Invalid request.')}
  if(!d||typeof d!=='object')return fail_('Invalid request.');
  const props=PropertiesService.getScriptProperties();
  if(!sameKey_(d.key,props.getProperty('DISTRIBUTION_KEY')))return fail_('Unauthorized.');
  if(!ownerOK_())return fail_('Official sending account not verified.');
  if(d.action==='check')return output_({ok:true,sender:OFFICIAL_EMAIL});
  if(d.action!=='send'||typeof d.id!=='string'||!/^[0-9a-f-]{36}$/i.test(d.id)||typeof d.title!=='string'||!d.title.trim()||d.title.length>110||/[\r\n]/.test(d.title)||typeof d.text!=='string'||!d.text.trim()||d.text.length>800||!Array.isArray(d.recipients)||d.recipients.length<1||d.recipients.length>50||d.recipients.some(x=>!validAddress_(x)))return fail_('Invalid message or recipients.');
  const recipients=[...new Set(d.recipients.map(x=>x.toLowerCase()))];
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(1000))return fail_('Another distribution is in progress.');
  try{
    const key='DIST_'+d.id;
    const old=props.getProperty(key);
    if(old){const log=JSON.parse(old);return log.state==='complete'?output_({ok:true,accepted:log.accepted,failed:log.failed,replayed:true}):fail_('Previous attempt is unconfirmed. Review the official mailbox before retrying.')}
    const day=Utilities.formatDate(new Date(),'Asia/Manila','yyyy-MM-dd');
    const dayKey='DAY_'+day,used=Number(props.getProperty(dayKey)||0);
    if(!Number.isSafeInteger(used)||used<0||used+recipients.length>100||MailApp.getRemainingDailyQuota()<recipients.length)return fail_('Daily distribution limit or mail quota reached.');
    // Reserve quota and mark in-progress before external side effects. Never automatically resend.
    props.setProperties({[dayKey]:String(used+recipients.length),[key]:JSON.stringify({state:'started',date:new Date().toISOString(),count:recipients.length})});
    let accepted=0,failed=0;
    for(const recipient of recipients){
      try{MailApp.sendEmail({to:recipient,subject:d.title.trim(),body:d.text.trim()+'\n\n'+SIGNATURE,name:'Program Coordinator | CMU-IPTBM',replyTo:OFFICIAL_EMAIL});accepted++}catch{failed++}
    }
    props.setProperty(key,JSON.stringify({state:'complete',date:new Date().toISOString(),accepted,failed}));
    return output_({ok:true,accepted,failed});
  }catch{return fail_('Distribution result unconfirmed. Check the official mailbox before retrying.')}
  finally{lock.releaseLock()}
}