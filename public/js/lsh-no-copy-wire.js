/* 🛡 lsh-no-copy-wire.js — tells js/lsh-no-copy.js who is signed in on LSH HR Mock Calls.
   An applicant signed in to ☎ My phone (/interview: API.me, not HR) gets the protections a trainee gets on the LSH courses,
   with the name they typed in the watermark; HR and the admin (API.isHR()) and the sign-in pages (App.gate) and the
   "Thank you" page (App.finished) are unrestricted. App.render() draws every signed-in page, so this follows it.
   Load it after js/app.js and js/lsh-no-copy.js. */
(function () {
  'use strict';
  if (!window.lshNoCopy || !window.App || !window.API) return;
  let last = '';
  function set(role, name) {
    const key = role + '|' + name;
    if (key === last) return;
    last = key;
    window.lshNoCopy.setUser(role ? { role, name } : null);
  }
  function sync() {
    const me = API.me;
    if (!me || !API.token) return set('', '');
    if (API.isHR()) return set('trainer', '');
    set('trainee', String(me.name || '').trim() || 'Applicant');
  }
  for (const k of ['render', 'gate', 'finished']) {
    const f = App[k]; if (typeof f !== 'function') continue;
    App[k] = function () {
      if (k !== 'render') set('', '');   // a sign-in page or the end of the interview: nobody to protect
      const r = f.apply(this, arguments);
      if (k === 'render') sync();
      return r;
    };
  }
  sync();
})();
