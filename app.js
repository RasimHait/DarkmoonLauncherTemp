const links = {
    home: 'https://rp-wow.ru',
    start: 'https://rp-wow.ru/pages/start.html',
    tg: 'https://t.me/WoWDMRP',
    yt: 'https://www.youtube.com/channel/UCcEMHZXfMfJCBnxUltEktrg',
    vk: 'https://vk.com/darkmoonrp',
    ds: 'https://discord.com/invite/AD9ADPQk',
};

const playLabels = {
    starting: 'Проверка',
    region: 'Проверка',
    login: 'Авторизуйтесь',
    auth: 'Вход...',
    checking: 'Проверка',
    ready: 'Начать играть',
    playing: 'Запуск...',
};

const regionNames = { europe: 'Европа', russia: 'Россия' };
const $ = id => document.getElementById(id);
const send = message => window.chrome?.webview ? window.chrome.webview.postMessage(message) : demo(message);

const demoText = 'Тестовый текст новости для просмотра вёрстки в браузере. Здесь может быть описание обновления, события или важного объявления для игроков. '.repeat(6);
const demoState = {
    phase: new URLSearchParams(location.search).get('phase') ?? 'ready',
    build: '11.0.2.56513',
    app: '1.0.0',
    status: 'Загрузка аддонов',
    progress: 45,
    overall: 30,
    speed: 5452595,
    region: 'europe',
    syncTrp3: true,
    fiber: true,
    account: 'player@rp-wow.ru',
    accounts: ['player@rp-wow.ru', 'twink@rp-wow.ru', 'very.long.account.name@rp-wow.ru'],
    sessions: ['twink@rp-wow.ru'],
    servers: { auth: true, game: false, ping: 54 },
    online: 42,
    info: { name: 'Darkmoon Roleplay', news: 'Тестовый текст промо-карточки для просмотра вёрстки.' },
    news: [
        { teaser: 'Первая тестовая новость', text: demoText },
        { teaser: 'Вторая тестовая новость', text: demoText.slice(0, 200) },
        { teaser: 'Третья тестовая новость', text: demoText },
    ],
};

function demo(message) {
    const accounts = state.accounts ?? [];
    const actions = {
        ready: () => demoState,
        add: () => ({ phase: 'login' }),
        cancel: () => ({ phase: 'ready' }),
        login: () => ({ phase: 'ready', account: message.email, accounts: [...new Set([...accounts, message.email])] }),
        switch: () => ({ account: message.email }),
        remove: () => {
            const rest = accounts.filter(a => a !== message.email);
            const account = message.email === state.account ? rest[0] : state.account;
            return { accounts: rest, account, phase: account ? 'ready' : 'login' };
        },
        region: () => ({ region: message.value }),
        syncTrp3: () => ({ syncTrp3: message.value }),
        fiber: () => ({ fiber: message.value }),
    };
    const change = actions[message.cmd]?.();
    if (change) render({ ...state, ...change });
}

let state = {};
let news = [];
let newsKey = '';
let newsLoaded;
const newsReady = new Promise(resolve => newsLoaded = resolve);
let regionSent = false;
let newsIndex = 0;
let selectedRegion = 'europe';
let messageIsFatal = false;

function render(next) {
    if (next.confirmExit) {
        openDialog('exit-dialog');
        return;
    }
    if (next.alert) {
        showMessage('Ошибка', next.alert, false);
        return;
    }
    state = next;

    const busy = state.phase === 'starting' || state.phase === 'checking';
    const updating = busy && state.progress != null;
    $('build').textContent = busy && state.status ? state.status : `BUILD ${state.build ?? 'N/A'}`;
    $('app').textContent = busy && state.speed != null ? formatSpeed(state.speed) : `APP ${state.app ?? 'N/A'}`;

    const play = $('play');
    play.textContent = updating ? 'Обновление' : inGame() ? 'Игра запущена' : canUpdate() ? 'Обновить' : playLabels[state.phase] ?? 'Проверка';
    play.disabled = state.phase !== 'ready' || inGame();
    setFill(play, busy ? state.overall ?? state.progress ?? 0 : 0);
    setFill($('progress'), updating ? state.progress : 0);
    $('progress').classList.toggle('show', updating);

    $('account-name').textContent = state.account ? mask(state.account) : 'Войдите в аккаунт';
    $('login').classList.toggle('show', state.phase === 'login' || state.phase === 'auth');
    $('login-button').disabled = state.phase !== 'login';
    $('login-cancel').classList.toggle('show', state.phase === 'login' && !!state.account);
    renderAccounts();

    $('region-change').textContent = regionNames[state.region] ?? 'Не выбран';
    $('sync-trp3').checked = !!state.syncTrp3;
    $('fiber').checked = !!state.fiber;

    setServer('auth-status', state.servers?.auth);
    setServer('game-status', state.servers?.game);
    const ping = $('ping');
    const ms = state.servers?.ping;
    ping.textContent = state.servers ? (ms == null ? '—' : `${ms} MS`) : 'Проверка...';
    ping.className = 'value' + (ms == null ? (state.servers ? ' bad' : '') : ms < 100 ? ' ok' : ' bad');
    $('online').textContent = state.online === undefined ? 'Проверка...' : state.online ?? '—';
    $('online').className = 'value' + (state.online === undefined ? '' : state.online == null ? ' bad' : ' ok');

    $('info-title').textContent = state.info?.name ?? '';
    $('info-text').textContent = hyphenate(state.info?.news ?? '');

    if (state.news && JSON.stringify(state.news) !== newsKey) {
        newsKey = JSON.stringify(state.news);
        newsLoaded();
        news = state.news;
        newsIndex = Math.min(newsIndex, Math.max(news.length - 1, 0));
        renderNews();
    }

    if (state.phase === 'region' && !regionSent && !$('region-dialog').classList.contains('show')) {
        selectRegion(state.detectedRegion ?? 'europe');
        openDialog('region-dialog');
    }

    if (state.fatal) showMessage('Ошибка', state.fatal, true);
}

function canUpdate() {
    return state.phase === 'ready' && !!state.update;
}

function mask(email) {
    const at = email.lastIndexOf('@');
    const name = at < 0 ? email : email.slice(0, at);
    const shown = name.length > 4 ? name.slice(0, 2) + '****' + name.slice(-1) : name.slice(0, 1) + '****';
    return shown + (at < 0 ? '' : email.slice(at));
}

function inGame(email = state.account) {
    return !!email && (state.sessions ?? []).includes(email);
}

function setFill(el, value) {
    el.classList.toggle('instant', value < (el.fill ?? 0));
    el.style.setProperty('--fill', `${value}%`);
    el.offsetWidth;
    el.classList.remove('instant');
    el.fill = value;
}

function formatSpeed(bytes) {
    return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB/s` : `${Math.round(bytes / 1024)} KB/s`;
}

function setServer(id, value) {
    const el = $(id);
    el.textContent = value == null ? 'Проверка...' : value ? 'Доступен' : 'Недоступен';
    el.className = 'value' + (value == null ? '' : value ? ' ok' : ' bad');
}

function renderAccounts() {
    const emails = [...new Set([state.account, ...(state.accounts ?? [])].filter(Boolean))];
    const rows = emails.map(email => {
        const row = document.createElement('div');
        row.className = 'account-row' + (email === state.account ? ' current' : '');
        const name = document.createElement('button');
        name.textContent = mask(email);
        name.addEventListener('click', () => send({ cmd: 'switch', email }));
        const remove = document.createElement('button');
        remove.className = 'remove';
        remove.title = 'Удалить из лаунчера';
        remove.addEventListener('click', e => {
            e.stopPropagation();
            send({ cmd: 'remove', email });
        });
        row.append(name);
        if (inGame(email)) {
            const tag = document.createElement('span');
            tag.className = 'in-game';
            tag.textContent = 'в игре';
            row.append(tag);
        }
        row.append(remove);
        return row;
    });
    const add = document.createElement('button');
    add.className = 'account-add';
    add.title = 'Добавить аккаунт';
    add.addEventListener('click', () => send({ cmd: 'add' }));
    const list = document.createElement('div');
    list.className = 'account-list';
    list.append(...rows);
    $('account-menu').replaceChildren(add, list);
}

const vowel = '[аеёиоуыэюя]';
const consonant = '[бвгджзклмнпрстфхцчшщ]';
const syllable = new RegExp(`(?<=[а-яё]{2})(?=[а-яё]{2})(?=[а-яё]*${vowel})(?:(?<=[йьъ])|(?<=${vowel})(?=${vowel})|(?<=${consonant}${vowel}|${vowel}${consonant})(?=${consonant}${vowel})|(?<=${vowel}${consonant}{1,2})(?=${consonant}{2}${vowel}))`, 'gi');

function hyphenate(text) {
    return text.replace(syllable, '\u00AD');
}
function renderNews() {
    const item = news[newsIndex];
    $('news-title').textContent = item?.teaser ?? '';
    $('news-text').textContent = hyphenate(item?.text ?? '');
    $('news-text').scrollTop = 0;
    document.querySelectorAll('.news-arrow').forEach(arrow => arrow.hidden = news.length < 2);
    $('news-dots').replaceChildren(...(news.length > 1 ? news : []).map((_, i) => {
        const dot = document.createElement('button');
        dot.classList.toggle('active', i === newsIndex);
        dot.addEventListener('click', () => {
            newsIndex = i;
            renderNews();
        });
        return dot;
    }));
}

function toggleAccounts(open) {
    $('account').classList.toggle('open', open);
    $('fader').classList.toggle('show', open || !!document.querySelector('.dialog.show'));
}

function openDialog(id) {
    document.querySelectorAll('.dialog').forEach(d => d.classList.toggle('show', d.id === id));
    $('fader').classList.add('show');
}

function closeDialogs() {
    document.querySelectorAll('.dialog').forEach(d => d.classList.remove('show'));
    $('fader').classList.remove('show');
}

function showMessage(title, text, fatal) {
    messageIsFatal = fatal;
    $('message-title').textContent = title;
    $('message-text').textContent = text;
    $('message-ok').textContent = fatal ? 'Закрыть' : 'OK';
    openDialog('message-dialog');
}

function selectRegion(region) {
    selectedRegion = region;
    document.querySelectorAll('.choice').forEach(c => c.classList.toggle('selected', c.dataset.region === region));
}

function login() {
    if (state.phase !== 'login') return;
    send({ cmd: 'login', email: $('email').value, password: $('password').value, remember: $('remember').checked });
    $('password').value = '';
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

window.addEventListener('load', () => {
    const fontsReady = Promise.allSettled([...document.fonts].map(font => font.load()));
    Promise.race([Promise.all([newsReady, fontsReady]), delay(2500)]).then(() => send({ cmd: 'loaded' }));
});

document.addEventListener('DOMContentLoaded', () => {

    window.chrome?.webview?.addEventListener('message', e => render(e.data));

    document.querySelectorAll('[data-cmd]').forEach(b => b.addEventListener('click', () => send({ cmd: b.dataset.cmd })));
    document.querySelectorAll('[data-link]').forEach(b => b.addEventListener('click', () => send({ cmd: 'open', url: links[b.dataset.link] })));
    document.querySelectorAll('a[href]').forEach(a => a.addEventListener('click', e => {
        e.preventDefault();
        send({ cmd: 'open', url: a.href });
    }));

    $('play').addEventListener('click', () => {
        if (state.phase === 'ready' && !inGame()) send({ cmd: canUpdate() ? 'update' : 'play' });
    });
    $('login-button').addEventListener('click', login);
    $('password').addEventListener('keydown', e => e.key === 'Enter' && login());
    $('email').addEventListener('keydown', e => e.key === 'Enter' && $('password').focus());


    $('account-toggle').addEventListener('click', e => {
        e.stopPropagation();
        if (state.phase === 'ready') toggleAccounts(!$('account').classList.contains('open'));
    });
    document.addEventListener('click', () => toggleAccounts(false));

    document.querySelectorAll('.news-arrow').forEach(arrow => arrow.addEventListener('click', () => {
        newsIndex = (newsIndex + Number(arrow.dataset.step) + news.length) % news.length;
        renderNews();
    }));
    document.querySelectorAll('.choice').forEach(c => c.addEventListener('click', () => selectRegion(c.dataset.region)));
    $('region-confirm').addEventListener('click', () => {
        closeDialogs();
        if (state.phase === 'region') regionSent = true;
        send({ cmd: 'region', value: selectedRegion });
    });
    $('region-change').addEventListener('click', () => {
        selectRegion(state.region ?? 'europe');
        openDialog('region-dialog');
    });

    $('sync-trp3').addEventListener('change', e => send({ cmd: 'syncTrp3', value: e.target.checked }));
    $('fiber').addEventListener('change', e => send({ cmd: 'fiber', value: e.target.checked }));
    const fiberText = document.querySelector('#fiber-dialog > .text');
    fiberText.textContent = hyphenate(fiberText.textContent);
    $('fiber-info').addEventListener('click', () => openDialog('fiber-dialog'));
    $('fiber-ok').addEventListener('click', closeDialogs);
    $('exit-cancel').addEventListener('click', closeDialogs);
    $('exit-confirm').addEventListener('click', () => send({ cmd: 'exit' }));

    $('message-ok').addEventListener('click', () => {
        if (messageIsFatal) send({ cmd: 'close' });
        else closeDialogs();
    });

    document.addEventListener('keydown', e => e.key === 'Tab' && e.target.tagName !== 'INPUT' && e.preventDefault());
    send({ cmd: 'ready' });
});
