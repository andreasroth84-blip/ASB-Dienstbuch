/* Optional provider integrations. Public client IDs are configured locally; access tokens remain in memory. */
const cloudCfgKey='asb-cloud-config-v1';
let cloudCfg={};try{cloudCfg=JSON.parse(localStorage.getItem(cloudCfgKey)||'{}')}catch{}
function cloudSave(p){cloudCfg={...cloudCfg,...p};try{localStorage.setItem(cloudCfgKey,JSON.stringify(cloudCfg))}catch{}}
function cloudSecure(){return location.protocol==='https:'||['localhost','127.0.0.1'].includes(location.hostname)}
function cloudText(id,v){$(id).textContent=v}
let installPrompt=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;$('webInstall').hidden=false});
window.addEventListener('appinstalled',()=>{installPrompt=null;$('webInstall').hidden=true;cloudText('webStatus','App installiert.')});
async function webInstall(){if(!installPrompt)return;await installPrompt.prompt();installPrompt=null;$('webInstall').hidden=true}
async function webStart(){
 if(!cloudSecure())return cloudText('webStatus','Für Installation und Online-Verbindung ist HTTPS oder localhost erforderlich.');
 if('serviceWorker'in navigator){try{await navigator.serviceWorker.register('./sw.js');await navigator.serviceWorker.ready;cloudText('webStatus','Web-App erreichbar · Offline-Dateien vorbereitet.')}catch{cloudText('webStatus','Web-App erreichbar · Offline-Cache konnte nicht bestätigt werden.')}}else cloudText('webStatus','Dieser Browser unterstützt keine Service Worker.');
}
const GSCOPE='https://www.googleapis.com/auth/calendar.readonly';
let googleToken='',googleUntil=0,googleCalendars=[],googleSelected=new Set(),googleEvents=[],googleTimer=null,googleBusy=false;
function googleReady(){return googleToken&&Date.now()<googleUntil}
function googlePrepare(){
 let id=$('googleClientId').value.trim();if(!cloudSecure())return cloudText('googleStatus','HTTPS oder localhost erforderlich.');
 if(!/^[A-Za-z0-9._-]+\.apps\.googleusercontent\.com$/.test(id))return cloudText('googleStatus','Bitte gültige Google-Web-Client-ID eingeben.');
 cloudSave({googleClientId:id});
 if(window.google?.accounts?.oauth2){$('googleSignIn').disabled=false;return cloudText('googleStatus','Bereit für Google-Anmeldung.')}
 cloudText('googleStatus','Google-Anmeldedienst wird geladen …');
 let script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;script.onload=()=>{$('googleSignIn').disabled=false;cloudText('googleStatus','Bereit für Google-Anmeldung.')};script.onerror=()=>cloudText('googleStatus','Google-Anmeldedienst konnte nicht geladen werden.');document.head.appendChild(script)
}
function googleSignIn(){
 if(!window.google?.accounts?.oauth2)return;
 const id=$('googleClientId').value.trim();if(id!==cloudCfg.googleClientId)return cloudText('googleStatus','Geänderte Client-ID bitte zunächst vorbereiten.');
 const c=google.accounts.oauth2.initTokenClient({client_id:id,scope:GSCOPE,error_callback:()=>cloudText('googleStatus','Anmeldung abgebrochen oder blockiert.'),callback:async r=>{
  if(r.error||!r.access_token)return cloudText('googleStatus','Keine Google-Freigabe erhalten.');
  googleToken=r.access_token;googleUntil=Date.now()+Math.max(0,Number(r.expires_in||3600)-30)*1000;
  try{await googleList();cloudText('googleStatus','Google verbunden · Kalender nur lesend.')}catch(e){cloudText('googleStatus','Kalenderliste nicht verfügbar: '+e.message)}
 }});c.requestAccessToken({prompt:'consent'})
}
function googleForget(){googleToken='';googleUntil=0;googleEvents=[];googleSelected.clear();clearInterval(googleTimer);googleTimer=null;$('googleAuto').checked=false;$('googleCalendarPanel').hidden=true;cloudText('googleStatus','Verbindung getrennt. Kalenderdaten wurden nicht geändert.')}
async function googleFetch(path,q){
 if(!googleReady())throw Error('Anmeldung abgelaufen. Bitte erneut verbinden.');
 const url=new URL('https://www.googleapis.com/calendar/v3/'+path);for(const [k,v] of Object.entries(q||{}))if(v!==undefined&&v!=='')url.searchParams.set(k,v);
 const res=await fetch(url,{headers:{Authorization:'Bearer '+googleToken},cache:'no-store'});if(!res.ok)throw Error('Google API: HTTP '+res.status);return res.json()
}
async function googleList(){
 let rows=[],pageToken;do{let r=await googleFetch('users/me/calendarList',{maxResults:250,pageToken});rows.push(...(r.items||[]));pageToken=r.nextPageToken}while(pageToken&&rows.length<2000);
 googleCalendars=rows.filter(c=>!c.deleted);const names=['asb rettungsdienst','asb schulung','asb unterricht','sa-rrt','asb wasserrettung','asb bundesbeirat wasserrettung'];
 googleSelected=new Set(googleCalendars.filter(c=>names.includes(String(c.summary).toLowerCase().trim())).map(c=>c.id));
 $('googleCalendarList').innerHTML=googleCalendars.map((c,i)=>'<label class="master-check"><input type="checkbox" '+(googleSelected.has(c.id)?'checked':'')+' onchange="googleSelect('+i+',this.checked)"> '+esc(c.summary||'Kalender')+'</label>').join('');
 $('googleCalendarPanel').hidden=false;if(!$('googleFrom').value)$('googleFrom').value=isoDate(shiftDate(today(),-90));if(!$('googleTo').value)$('googleTo').value=isoDate(shiftDate(today(),90))
}
function googleSelect(i,on){let c=googleCalendars[i];if(c){if(on)googleSelected.add(c.id);else googleSelected.delete(c.id)}}
function googleConvert(e,cal){
 if(e.status==='cancelled'||!e.start||!e.end||/\b(entfall\w*|abgesagt|storniert|deadline|anmeldeschluss)\b/i.test(e.summary||''))return null;
 const allDay=!!e.start.date,uid=e.iCalUID||e.id,original=e.originalStartTime?.dateTime||e.originalStartTime?.date||e.start.dateTime||e.start.date;
 let date,start,endDate,end,minutes=null;
 if(allDay){date=e.start.date;endDate=e.end.date&&e.end.date>date?isoDate(shiftDate(e.end.date,-1)):date;start=end=''}
 else{let a=Date.parse(e.start.dateTime),b=Date.parse(e.end.dateTime);if(!Number.isFinite(a)||!Number.isFinite(b))return null;let x=localDateTime(a,'Europe/Vienna'),y=localDateTime(b,'Europe/Vienna');date=x.date;start=x.time;endDate=y.date;end=y.time;if(b>a&&e.status!=='tentative')minutes=Math.round((b-a)/60000)}
 return {key:'gcal:'+uid+'|'+original,uid,name:e.summary||'(Ohne Titel)',date,endDate,start,end,minutes,allDay,calendar:cal.summary||'',location:e.location||'',description:'',tentative:e.status==='tentative'}
}
async function googleRead(){
 if(googleBusy)return;if(!googleReady())return cloudText('googleReadStatus','Bitte erneut mit Google verbinden.');
 let from=$('googleFrom').value,to=$('googleTo').value;if(!sxDate(from)||!sxDate(to)||from>to||!googleSelected.size)return cloudText('googleReadStatus','Kalender und gültigen Zeitraum auswählen.');
 googleBusy=true;cloudText('googleReadStatus','Kalender werden gelesen …');
 try{
  let next=[];
  for(const cal of googleCalendars.filter(c=>googleSelected.has(c.id))){let pageToken;do{const r=await googleFetch('calendars/'+encodeURIComponent(cal.id)+'/events',{timeMin:isoDate(shiftDate(from,-1))+'T00:00:00Z',timeMax:isoDate(shiftDate(to,2))+'T00:00:00Z',singleEvents:'true',showDeleted:'false',maxResults:2500,pageToken});for(const e of r.items||[]){let c=googleConvert(e,cal);if(c&&c.date>=from&&c.date<=to)next.push(c)}pageToken=r.nextPageToken;if(next.length>15000)throw Error('Zeitraum bitte eingrenzen (15.000 Termine).')}while(pageToken)}
  const seen=new Set();googleEvents=next.filter(e=>{let k=e.uid+'|'+e.date+'|'+e.start+'|'+e.end;if(seen.has(k))return false;seen.add(k);return true}).sort((a,b)=>b.date.localeCompare(a.date)||b.start.localeCompare(a.start));
  $('googlePreview').disabled=!googleEvents.length;cloudText('googleReadStatus',googleEvents.length+' Termine gelesen · '+new Date().toLocaleString('de-AT')+' · nichts als geleistet gespeichert.')
 }catch(e){cloudText('googleReadStatus','Abruf fehlgeschlagen: '+e.message)}finally{googleBusy=false}
}
function googleAutoSet(){clearInterval(googleTimer);googleTimer=null;if($('googleAuto').checked){if(!googleReady()){$('googleAuto').checked=false;return}googleTimer=setInterval(()=>{if(!document.hidden&&googleReady())googleRead()},15*60*1000)}}
function googlePreview(){if(!googleEvents.length)return;if(icsSelected.size&&!confirm('Bisherige Kalender-Auswahl ersetzen? Gespeicherte Tätigkeiten bleiben erhalten.'))return;icsSelected.clear();icsEvents=googleEvents.slice();icsIssues=[];icsText='';show('calImport');$('icsFrom').value=$('googleFrom').value;$('icsTo').value=$('googleTo').value;refreshICS()}
// Microsoft authorization code + PKCE, restricted to delegated app folder.
const MSSCOPE='https://graph.microsoft.com/Files.ReadWrite.AppFolder';
let msToken='',msUntil=0,msFiles=[],msFolder=null;
function msReady(){return msToken&&Date.now()<msUntil}
function msRedirectURI(){return new URL('./index.html',location.href).href.split(/[?#]/)[0]}
function msBase64(a){return btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
async function msSignIn(){
 if(!cloudSecure()||!crypto.subtle)return cloudText('msStatus','HTTPS oder localhost erforderlich.');
 let id=$('msClientId').value.trim(),acct=$('msAccount').value;if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)||!['consumers','organizations','common'].includes(acct))return cloudText('msStatus','Gültige Microsoft-Anwendungs-ID und Kontotyp angeben.');
 cloudSave({msClientId:id,msAccount:acct});let verifier=msBase64(crypto.getRandomValues(new Uint8Array(48))),state=msBase64(crypto.getRandomValues(new Uint8Array(24))),challenge=msBase64(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))),redirect=msRedirectURI();
 try{sessionStorage.setItem('asb-ms-pkce',JSON.stringify({verifier,state,id,acct,redirect,at:Date.now()}))}catch{return cloudText('msStatus','Sitzungsspeicher nicht verfügbar.')}
 let url=new URL('https://login.microsoftonline.com/'+acct+'/oauth2/v2.0/authorize');for(const [k,v] of Object.entries({client_id:id,response_type:'code',redirect_uri:redirect,response_mode:'query',scope:MSSCOPE,state,code_challenge:challenge,code_challenge_method:'S256',prompt:'select_account'}))url.searchParams.set(k,v);
 location.assign(url.href)
}
async function msResume(){
 const u=new URL(location.href),code=u.searchParams.get('code'),error=u.searchParams.get('error');if(!code&&!error)return;
 let tx;try{tx=JSON.parse(sessionStorage.getItem('asb-ms-pkce')||'null');sessionStorage.removeItem('asb-ms-pkce')}catch{}
 history.replaceState(null,'',location.pathname);show('settings');
 if(error||!tx||tx.state!==u.searchParams.get('state')||Date.now()-tx.at>10*60*1000||!['consumers','organizations','common'].includes(tx.acct))return cloudText('msStatus','Anmeldung abgebrochen oder nicht gültig. Bitte neu verbinden.');
 try{let res=await fetch('https://login.microsoftonline.com/'+tx.acct+'/oauth2/v2.0/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:tx.id,grant_type:'authorization_code',code,redirect_uri:tx.redirect,code_verifier:tx.verifier,scope:MSSCOPE}),cache:'no-store'});if(!res.ok)throw Error('Token-Anfrage HTTP '+res.status);let t=await res.json();if(!t.access_token)throw Error('Kein Zugriffstoken.');msToken=t.access_token;msUntil=Date.now()+Math.max(0,Number(t.expires_in||3600)-30)*1000;msFolder=await msAPI('me/drive/special/approot');$('msPanel').hidden=false;cloudText('msStatus','OneDrive verbunden · eigener App-Ordner.');await msList()}catch(e){msForget();cloudText('msStatus','OneDrive-Anmeldung: '+e.message)}
}
function msForget(){msToken='';msUntil=0;msFolder=null;msFiles=[];$('msPanel').hidden=true;cloudText('msStatus','Verbindung getrennt.')}
async function msAPI(path,init={}){
 if(!msReady())throw Error('Anmeldung abgelaufen. Bitte neu verbinden.');
 const url=path.startsWith('https://')?new URL(path):new URL('https://graph.microsoft.com/v1.0/'+path);
 if(url.origin!=='https://graph.microsoft.com')throw Error('Unerwartete API-Adresse.');
 let res=await fetch(url,{...init,headers:{...(init.headers||{}),Authorization:'Bearer '+msToken},cache:'no-store'});if(!res.ok)throw Error('Microsoft Graph: HTTP '+res.status);return res.json()
}
async function msUpload(){
 if(!msFolder||!msReady())return cloudText('msStatus','Bitte verbinden.');
 if(!confirm('Vollständige private Dienstbuch-Sicherung in deinem OneDrive-App-Ordner speichern?'))return;
 const name='ASB-Sicherung-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+Math.random().toString(36).slice(2,8)+'.json';
 try{await msAPI('me/drive/items/'+encodeURIComponent(msFolder.id)+':/'+encodeURIComponent(name)+':/content',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(migrationPayload())});cloudText('msStatus','Sicherung in OneDrive gespeichert.');await msList()}catch(e){cloudText('msStatus','Speichern fehlgeschlagen: '+e.message)}
}
async function msList(){
 if(!msFolder)return;try{let next='me/drive/items/'+encodeURIComponent(msFolder.id)+'/children?$select=id,name,lastModifiedDateTime,size,file',rows=[];while(next&&rows.length<5000){let a=await msAPI(next);rows.push(...(a.value||[]));next=a['@odata.nextLink']}
 msFiles=rows.filter(x=>x.file&&/^ASB-Sicherung-.*\.json$/i.test(x.name)).sort((a,b)=>String(b.lastModifiedDateTime).localeCompare(String(a.lastModifiedDateTime)));
 $('msFiles').innerHTML=msFiles.map((f,i)=>'<article class="data-item"><b>'+esc(f.name)+'</b><p class="data-meta">'+esc(f.lastModifiedDateTime||'')+'</p><button class="secondary" onclick="msRead('+i+',true)">Tätigkeiten abgleichen</button> <button class="secondary" onclick="msRead('+i+',false)">Sicherung herunterladen</button></article>').join('')||'<p class="stat-muted">Keine Sicherungen im App-Ordner.</p>'
 }catch(e){cloudText('msStatus','Sicherungsliste: '+e.message)}
}
async function msRead(i,merge){
 let f=msFiles[i];if(!f)return;try{
 const meta=await msAPI('me/drive/items/'+encodeURIComponent(f.id));const href=meta['@microsoft.graph.downloadUrl'];if(!href||new URL(href).protocol!=='https:')throw Error('Kein sicherer Download-Link.');
 let r=await fetch(href,{cache:'no-store',referrerPolicy:'no-referrer'});if(!r.ok)throw Error('Download HTTP '+r.status);let data=await r.json();if(!sxValidate(data))throw Error('Ungültige Dienstbuch-Datei.');
 if(merge){sxIncoming=data;sxFileName=f.name;show('settings');sxRefresh(0,true);$('sxPreview').scrollIntoView({block:'start',behavior:'smooth'})}else download(JSON.stringify(data),f.name,'application/json')
 }catch(e){cloudText('msStatus','Sicherung konnte nicht geöffnet werden: '+e.message)}
}
$('googleClientId').value=cloudCfg.googleClientId||'';$('msClientId').value=cloudCfg.msClientId||'';$('msAccount').value=cloudCfg.msAccount||'consumers';cloudText('msRedirect','Registrierte SPA-Umleitungsadresse: '+msRedirectURI());webStart();msResume();
