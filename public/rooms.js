import { teams, players } from './game.js';

const $ = id => document.getElementById(id);
const validCode = /^\d{6}$/;
const seatsTotal = teams.length;
const teamById = Object.fromEntries(teams.map(team => [team[0],team]));
let googleScript;
function googleIdentity() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  googleScript ??= new Promise((resolve,reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.onload = () => resolve(window.google.accounts.id);
    script.onerror = () => {
      googleScript = null;
      script.remove();
      reject(new Error('The Google sign-in button could not load.'));
    };
    document.head.append(script);
  });
  return googleScript;
}
const phases = {waiting:'Lobby',bidding:'Bidding',result:'Lot closed',paused:'Paused',finished:'Complete'};

async function request(path,data) {
  const response = await fetch(path,data === undefined ? {cache:'no-store'} : {
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)
  });
  if (response.status === 204) return null;
  let payload;
  try { payload = await response.json(); }
  catch { throw new Error('The room service is temporarily unavailable.'); }
  if (!response.ok) throw new Error(payload.error || 'The room service is temporarily unavailable.');
  return payload;
}

export function onlineRooms({onRoom,onPractice,notify,crest}) {
  let account = null;
  let active = null;
  let timer = null;
  let mode = 'create';
  let lookup = null;
  let chosen = null;
  let busy = false;
  const startingUrl = new URL(location.href);
  const passedCode = startingUrl.searchParams.get('room');
  const invite = validCode.test(passedCode ?? '') ? passedCode : null;

  function showStatus(copy='') {
    $('room-status').textContent = copy;
  }

  function replaceRoomUrl(code) {
    const url = new URL(location.href);
    for (const key of ['auth','online','room']) url.searchParams.delete(key);
    if (code) url.searchParams.set('room',code);
    history.replaceState(null,'',url);
  }

  function renderBar() {
    $('room-bar').hidden = !active;
    $('back-practice').hidden = !active;
    if (!active) return;
    const {room,isHost} = active;
    $('room-code-view').textContent = room.code;
    $('room-seats').textContent = Object.keys(room.seats).length + ' / ' + seatsTotal + ' tables seated' + (isHost ? ' · Host' : '');
    $('settings-open').hidden = !isHost || room.status !== 'waiting';
    $('host-action').hidden = !isHost || room.status === 'finished';
    const actions = {waiting:['Start auction','start'],bidding:['Pause','pause'],result:['Pause','pause'],paused:['Resume','resume']};
    const action = actions[room.status];
    if (action) {
      $('host-action').textContent = action[0];
      $('host-action').dataset.command = action[1];
    }
  }

  function apply(snapshot) {
    if (active && active.room.code === snapshot.room.code && active.room.revision > snapshot.room.revision) return;
    const changed = active?.room.code !== snapshot.room.code || active.room.revision !== snapshot.room.revision;
    active = snapshot;
    renderBar();
    onRoom(snapshot,changed);
  }

  function queuePoll(delay) {
    clearTimeout(timer);
    if (active) timer = setTimeout(poll,delay ?? (document.hidden ? 8500 : 1400));
  }

  async function poll() {
    const code = active?.room.code;
    if (!code) return;
    try {
      const snapshot = await request('/api/rooms/' + code);
      if (active?.room.code === code) {
        apply(snapshot);
        $('room-seats').removeAttribute('title');
      }
    } catch {
      if (active?.room.code === code) {
        $('room-seats').textContent = 'Reconnecting…';
        $('room-seats').title = 'The room will retry automatically.';
      }
    }
    if (active?.room.code === code) queuePoll();
  }

  function enter(snapshot) {
    apply(snapshot);
    replaceRoomUrl(snapshot.room.code);
    $('rooms-dialog').close();
    queuePoll();
  }

  function goPractice() {
    clearTimeout(timer);
    active = null;
    replaceRoomUrl(null);
    renderBar();
    onPractice();
    $('rooms-dialog').close();
  }

  function renderPicker() {
    $('create-tab').setAttribute('aria-pressed',mode === 'create');
    $('join-tab').setAttribute('aria-pressed',mode === 'join');
    $('room-lookup').hidden = mode === 'create';
    $('room-team-area').hidden = mode === 'join' && !lookup;
    $('room-enter').textContent = mode === 'create' ? 'Create room' : 'Join room ' + (lookup?.code ?? '');
    $('room-enter').disabled = !chosen || busy;
    const occupied = mode === 'join' ? lookup?.taken ?? [] : [];
    $('room-team-picker').innerHTML = teams.map(team => {
      const taken = occupied.includes(team[0]);
      return '<button type="button" class="team-option" style="--team:'+team[2]+'" data-team="'+team[0]+'" aria-pressed="'+
        (chosen === team[0])+'"'+(taken ? ' disabled title="Table taken"' : '')+'>'+crest(team)+team[1]+'</button>';
    }).join('');
  }

  function setMode(value) {
    mode = value;
    chosen = null;
    lookup = null;
    showStatus();
    renderPicker();
  }

  async function savedRooms() {
    const {rooms} = await request('/api/rooms');
    $('room-history').hidden = !rooms.length;
    $('saved-rooms').replaceChildren(...rooms.map(room => {
      const button = document.createElement('button');
      button.className = 'saved-room';
      button.dataset.code = room.code;
      const label = document.createElement('strong');
      label.textContent = room.code + ' · ' + teamById[room.team][1];
      const phase = document.createElement('span');
      phase.textContent = room.status === 'bidding' ? 'Lot ' + (room.lot + 1) + '/' + players.length : phases[room.status];
      button.append(label,phase);
      return button;
    }));
  }

  async function findRoom(code) {
    if (!validCode.test(code)) return showStatus('Enter a six-digit room code.');
    lookup = null;
    chosen = null;
    showStatus('Finding room…');
    renderPicker();
    try {
      const result = await request('/api/rooms/' + code + '/lookup');
      showStatus();
      if (result.room) return enter(result);
      lookup = result;
      renderPicker();
    } catch (error) { showStatus(error.message); }
  }

  async function open(code=null) {
    if (!$('rooms-dialog').open) $('rooms-dialog').showModal();
    showStatus('Loading rooms…');
    $('room-sign-in').hidden = true;
    $('room-account').hidden = true;
    try {
      const {user,googleReady,storageReady} = await request('/api/me');
      account = user;
      $('room-account').hidden = !account;
      $('room-sign-in').hidden = Boolean(account);
      if (!account) {
        $('google-sign-in').replaceChildren();
        if (!googleReady) {
          showStatus(storageReady === false ? 'Online rooms are awaiting database and Google sign-in configuration.' : 'Google sign-in is awaiting site configuration.');
          return;
        }
        const [google,{clientId,nonce}] = await Promise.all([googleIdentity(),request('/auth/google/start')]);
        google.initialize({client_id:clientId,nonce,ux_mode:'popup',callback:async ({credential}) => {
          try {
            await request('/auth/google/finish',{credential});
            await open(code);
          } catch (error) { showStatus(error.message); }
        }});
        google.renderButton($('google-sign-in'),{theme:'outline',size:'large',text:'continue_with',shape:'rectangular'});
        return showStatus();
      }
      $('account-name').textContent = account.name;
      setMode(code ? 'join' : 'create');
      if (code) $('join-code').value = code;
      await savedRooms();
      if (code) await findRoom(code);
    } catch (error) { showStatus(error.message); }
  }

  async function command(name,data={}) {
    if (!active) return false;
    const code = active.room.code;
    try {
      const snapshot = await request('/api/rooms/' + code + '/' + name,data);
      if (active?.room.code === code) {
        apply(snapshot);
        queuePoll();
      }
      return true;
    } catch (error) {
      notify(error.message);
      queuePoll(0);
      return false;
    }
  }

  $('rooms-open').onclick = () => open();
  $('create-tab').onclick = () => setMode('create');
  $('join-tab').onclick = () => setMode('join');
  $('room-lookup').onsubmit = event => {
    event.preventDefault();
    findRoom($('join-code').value.trim());
  };
  $('room-team-picker').onclick = event => {
    const button = event.target.closest('[data-team]');
    if (!button || button.disabled) return;
    chosen = button.dataset.team;
    for (const option of $('room-team-picker').children) option.setAttribute('aria-pressed',option.dataset.team === chosen);
    $('room-enter').disabled = busy;
  };
  $('room-enter').onclick = async () => {
    if (!chosen || busy) return;
    busy = true;
    $('room-enter').disabled = true;
    showStatus();
    try {
      const path = mode === 'join' ? '/api/rooms/' + lookup.code + '/join' : '/api/rooms';
      enter(await request(path,{team:chosen}));
    } catch (error) { showStatus(error.message); }
    finally { busy = false; $('room-enter').disabled = !chosen; }
  };
  $('saved-rooms').onclick = async event => {
    const button = event.target.closest('[data-code]');
    if (!button) return;
    try { enter(await request('/api/rooms/' + button.dataset.code)); }
    catch (error) { showStatus(error.message); }
  };
  $('account-logout').onclick = async () => {
    try {
      await request('/auth/logout',{});
      if (active) goPractice();
      await open();
    } catch (error) { showStatus(error.message); }
  };
  $('back-practice').onclick = goPractice;
  $('host-action').onclick = event => command(event.currentTarget.dataset.command);
  $('copy-invite').onclick = async () => {
    const url = new URL('/',location.origin);
    url.searchParams.set('room',active.room.code);
    try {
      await navigator.clipboard.writeText(url.href);
      notify('Room invite copied.');
    } catch {
      notify('Share room code ' + active.room.code + '.');
    }
  };
  $('settings-open').onclick = () => {
    const form = $('settings-form');
    for (const [key,value] of Object.entries(active.room.settings)) {
      const control = form.elements.namedItem(key);
      if (control.type === 'checkbox') control.checked = value;
      else control.value = value;
    }
    $('settings-dialog').showModal();
  };
  $('settings-form').onsubmit = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector('button[type=submit]');
    submit.disabled = true;
    const {seconds,purse,squad,mystery,bonus} = form.elements;
    if (await command('settings',{seconds:Number(seconds.value),purse:Number(purse.value),squad:Number(squad.value),mystery:mystery.checked,bonus:bonus.checked})) {
      $('settings-dialog').close();
      notify('Auction settings saved.');
    }
    submit.disabled = false;
  };
  document.addEventListener('visibilitychange',() => { if (!document.hidden && active) queuePoll(0); });

  if (invite || startingUrl.searchParams.has('online')) open(invite);
  return {command,open};
}
