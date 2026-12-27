/**
 * Lets the game send its account emails from a Gmail account.
 * Paste all of this into a new project at script.google.com, then Deploy > New deployment > Web app,
 * "Execute as: Me", "Who has access: Anyone". The link it gives goes into MAIL_URL on the server. Keep that link private.
 * It can only ever send the three messages below, whoever calls it. A normal Gmail account may send about 100 a day.
 */
function doPost(e) {
  var m = JSON.parse(e.postData.contents), to = String(m.to), user = String(m.username), code = String(m.code || ''), kind = String(m.kind);
  var ok = /^[^\s@<>,;"]{1,64}@[^\s@<>,;"]{1,190}$/.test(to) && /^[a-z0-9_.]{3,20}$/.test(user) && (kind === 'changed' ? !code : /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code));
  var texts = {
    confirm: ['Confirm your email for Palmera Golf', 'Your code is ' + code + '\n\nType it into the game, on the Account tab, to link this email to the account "' + user + '". It works for 30 minutes.\n\nIf you did not ask for this, ignore this message.'],
    reset: ['Your Palmera Golf password code', 'Your code is ' + code + '\n\nUse it in the game to choose a new password for the account "' + user + '". It works for 30 minutes.\n\nIf you did not ask for this, ignore this message. Your password has not changed. Never give this code to anyone.'],
    changed: ['Your Palmera Golf email was changed', 'The email for the account "' + user + '" was just changed or removed, so this address can no longer reset its password.\n\nIf that was not you, sign in and change your password.']
  };
  if (!ok || !texts.hasOwnProperty(kind)) return answer({ ok: false });
  MailApp.sendEmail({ to: to, subject: texts[kind][0], body: texts[kind][1], name: 'Palmera Golf' });
  return answer({ ok: true });
}
function answer(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
/** Run this once in the editor: Google asks for permission to send, and a test arrives in your own inbox. */
function test() { MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Palmera Golf can send email', 'It works.'); }
