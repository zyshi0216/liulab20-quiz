'use strict';
const byId = id => document.getElementById(id);
const view = new URLSearchParams(location.search).get('view');
const config = window.QUIZ_CONFIG;
const letters = ['A', 'B', 'C', 'D'];
let player, name, token, current, busy = false;

async function request(op, payload = {}) {
  if (!config?.url || config.url.includes('YOUR_PROJECT')) {
    throw new Error('网站尚未连接 Supabase，请检查 config.js');
  }
  const response = await fetch(config.url.replace(/\/$/, '') + '/rest/v1/rpc/quiz_action', {
    method: 'POST',
    headers: { apikey: config.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ op, data: { player, token, ...payload } }),
    signal: AbortSignal.timeout(6500)
  });
  if (!response.ok) throw new Error('无法连接答题服务，请检查网络和部署配置');
  const data = await response.json();
  if (data.error) throw new Error(data.error);
  return data;
}

function render(data) {
  if (current?.round !== data.round) byId('answer').value = '';
  current = data;
  const state = data.opened ? '正在收答' : '等待开题';
  if (view === 'guest') {
    byId('guestState').textContent = `第 ${data.question} 题 · ${data.submitted ? '已提交' : state}`;
    for (const input of byId('guest').querySelectorAll('button, input')) {
      input.disabled = !data.opened || data.submitted;
    }
    return;
  }
  byId('adminState').textContent = `第 ${data.question} 题 · ${state} · 已答 ${data.count} 人`;
  byId('first').replaceChildren(...letters.map(letter => {
    const tile = document.createElement('div');
    tile.textContent = `${letter} · ${data.first[letter] ?? '—'}`;
    return tile;
  }));
  byId('texts').replaceChildren(...data.texts.map(({ name, answer }) => {
    const item = document.createElement('li');
    item.textContent = `${name} · ${answer}`;
    return item;
  }));
}

let pending = Promise.resolve();
function run(task, background = false) {
  if (background && busy) return;
  busy = true;
  const scheduled = pending.then(async () => {
  try {
    await task();
    byId('status').textContent = '';
  } catch (error) {
    byId('status').textContent = error.message;
  }
  });
  pending = scheduled;
  scheduled.finally(() => {
    if (pending === scheduled) busy = false;
  });
}

function monitor() {
  setInterval(() => run(async () => {
    if (view === 'admin' && token) render(await request('admin'));
    if (view === 'guest' && name) render(await request('state'));
  }, true), view === 'admin' ? 850 : 1400);
}

function submit(choice) {
  if (!current?.opened || current.submitted) return;
  const round = current.round;
  const answer = byId('answer').value;
  run(async () => render(await request('submit', {
    name, choice, round, answer
  })));
}

if (!['guest', 'admin'].includes(view)) {
  byId('home').hidden = false;
} else {
  byId('login').hidden = false;
  byId('loginLabel').textContent = view === 'admin' ? '管理员密码' : '姓名或桌号';
  const identity = byId('identity');
  if (view === 'admin') {
    identity.type = 'password';
    identity.maxLength = 72;
    const guestLink = new URL('?view=guest', location.href);
    byId('joinLink').href = guestLink;
    byId('joinLink').textContent = guestLink.href;
  } else {
    player = localStorage.getItem('liulab-player') || crypto.randomUUID();
    localStorage.setItem('liulab-player', player);
    identity.value = localStorage.getItem('liulab-name') || '';
  }
  byId('loginForm').onsubmit = event => {
    event.preventDefault();
    const value = identity.value.trim();
    if (!value) return;
    run(async () => {
      if (view === 'admin') {
        token = (await request('login', { password: value })).token;
        render(await request('admin'));
        identity.value = '';
      } else {
        render(await request('state'));
        name = value;
        localStorage.setItem('liulab-name', name);
      }
      byId('login').hidden = true;
      byId(view).hidden = false;
      monitor();
    });
  };
}

byId('choices').onclick = event => {
  if (event.target.matches('button')) submit(event.target.textContent);
};
byId('answerForm').onsubmit = event => {
  event.preventDefault();
  if (byId('answer').value.trim()) submit('文字');
};
byId('controls').onclick = event => {
  const op = event.target.dataset.op;
  if (!op) return;
  if (op === 'reset' && !confirm('清空所有已记录的答案，并关闭当前题？')) return;
  run(async () => render(await request(op)));
};
