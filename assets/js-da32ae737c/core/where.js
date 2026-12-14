export function isPublicPlace(loc,win){
const host=String((loc&&loc.hostname)||'').toLowerCase();
const proto=String((loc&&loc.protocol)||'').toLowerCase();
if(/(^|\.)asobi-talk\.com$/.test(host))return true;
if(proto==='kobo:')return true;
if(win&&(win.APP_PLATFORM||typeof win.APP_SHARE_IMAGE==='function'))return true;
return false;
}
