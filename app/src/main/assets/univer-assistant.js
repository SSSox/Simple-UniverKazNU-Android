/* The site's AI assistant window (https://aichatbot.kaznu.kz/student?embed=1, a frame of the Univer page). It speaks Kazakh and
   Russian side by side in every label, uses a monospace placeholder and a roomy desktop header. This script runs only in that
   frame: it shows each label in the app language and sets the window in the app's type and touch sizes. It reads nothing the
   student writes, sends nothing and never touches the chat's own requests. */
(function () {
    'use strict';
    var LANG = 'ru';
    if (location.origin !== 'https://aichatbot.kaznu.kz' || !/[?&]embed=1\b/.test(location.search)) return;
    if (window.__univerAssistantV1) return;
    window.__univerAssistantV1 = true;

    var EXACT = {
        'Жаңа диалог': { kk: 'Жаңа диалог', ru: 'Новый диалог', en: 'New chat' },
        'Жаңа диалог / Новый диалог': { kk: 'Жаңа диалог', ru: 'Новый диалог', en: 'New chat' },
        'Жіберу': { kk: 'Жіберу', ru: 'Отправить', en: 'Send' },
        'UNIVER бойынша студент көмекшісі · Помощник студента': { kk: 'UNIVER бойынша студент көмекшісі', ru: 'Помощник студента', en: 'Student assistant' },
        'Жауап дайындалуда': { kk: 'Жауап дайындалуда', ru: 'Готовлю ответ', en: 'Preparing a reply' },
        'Сұрағыңызды жазыңыз / Напишите вопрос...': { kk: 'Сұрағыңызды жазыңыз…', ru: 'Напишите вопрос…', en: 'Ask a question…' },
        '👍 Пайдалы': { kk: '👍 Пайдалы', ru: '👍 Полезно', en: '👍 Helpful' },
        '👎 Көмектеспеді': { kk: '👎 Көмектеспеді', ru: '👎 Не помогло', en: '👎 Did not help' },
        'Рахмет! / Спасибо!': { kk: 'Рахмет!', ru: 'Спасибо!', en: 'Thank you!' },
        'Жіберілмеді / Не отправлено': { kk: 'Жіберілмеді', ru: 'Не отправлено', en: 'Not sent' },
        'Байланыс жоқ / Нет связи': { kk: 'Байланыс жоқ', ru: 'Нет связи', en: 'No connection' },
        'Дереккөздер / Источники': { kk: 'Дереккөздер', ru: 'Источники', en: 'Sources' },
        'Жауап алынбады. / Не удалось сформировать ответ.': { kk: 'Жауап алынбады.', ru: 'Не удалось сформировать ответ.', en: 'No answer could be made.' },
        'Сервер жауап бермеді, қайталап көріңіз. / Сервер не ответил, попробуйте ещё раз.': {
            kk: 'Сервер жауап бермеді, қайталап көріңіз.', ru: 'Сервер не ответил, попробуйте ещё раз.', en: 'The server did not answer, try again.' }
    };
    var WELCOME = {
        kk: 'Сәлеметсіз бе! UNIVER жүйесі бойынша көмектесемін: сабақ кестесі, бағалар, анықтамалар, өтініштер, емтихандар, антиплагиат. Қазақша немесе орысша жаза беріңіз.',
        ru: 'Здравствуйте! Помогу с вопросами по UNIVER: расписание, оценки, справки, заявки, экзамены, антиплагиат. Пишите на казахском или русском.',
        en: 'Hello! I can help with UNIVER: schedule, grades, certificates, requests, exams, anti-plagiarism. Write in Kazakh or Russian.'
    };
    var ERROR_WORD = { kk: 'Қате', ru: 'Ошибка', en: 'Error' };

    function pick(entry) { return entry[LANG] || entry.ru; }

    /* A label in the app language; unknown text comes back unchanged. */
    function say(text) {
        var key = String(text).replace(/\s+/g, ' ').trim();
        if (Object.prototype.hasOwnProperty.call(EXACT, key)) return pick(EXACT[key]);
        var m = /^Қате \/ Ошибка: (.*)$/.exec(key);
        if (m) return ERROR_WORD[LANG] + ': ' + m[1];
        return text;
    }

    function inside(node, selector) {
        var el = node.nodeType === 1 ? node : node.parentElement;
        return !!(el && el.closest && el.closest(selector));
    }

    function text(node) {
        if (inside(node, '#q, textarea, script, style')) return;
        var value = node.nodeValue;
        if (!value || !value.trim()) return;
        /* What the student wrote stays as written; the assistant's own words change only when they are one of its fixed notices. */
        if (inside(node, '.message.user')) return;
        var out = say(value);
        if (out !== value) node.nodeValue = out;
    }

    function welcome(bubble) {
        if (bubble.getAttribute('data-univer-lang') === LANG) return;
        var parts = String(bubble.innerHTML).split('<br><br>');
        bubble.setAttribute('data-univer-lang', LANG);
        if (parts.length !== 2) return;
        if (LANG === 'kk') bubble.innerHTML = parts[0];
        else if (LANG === 'en' && parts[0].indexOf('UNIVER') >= 0) bubble.textContent = WELCOME.en;
        else bubble.innerHTML = parts[1];
    }

    function attributes(el) {
        ['placeholder', 'title', 'aria-label'].forEach(function (name) {
            var value = el.getAttribute(name);
            if (!value) return;
            var out = say(value);
            if (out !== value) el.setAttribute(name, out);
        });
    }

    var scheduled = false;
    function pass() {
        scheduled = false;
        if (!document.body) return;
        var walker = document.createTreeWalker(document.body, 4, null, false), node;
        while ((node = walker.nextNode())) text(node);
        var all = document.querySelectorAll('[placeholder],[title],[aria-label]');
        for (var i = 0; i < all.length; i++) attributes(all[i]);
        var welcomes = document.querySelectorAll('.bubble.welcome');
        for (var j = 0; j < welcomes.length; j++) welcome(welcomes[j]);
        document.documentElement.lang = LANG === 'kk' ? 'kk' : LANG;
    }
    function soon() {
        if (scheduled) return;
        scheduled = true;
        (window.requestAnimationFrame || setTimeout)(pass);
    }

    var CSS = [
        'html.embed, html.embed body, html.embed button, html.embed textarea { font-family: Roboto, "Segoe UI", system-ui, -apple-system, sans-serif !important; }',
        'html.embed body { -webkit-text-size-adjust: 100%; }',
        /* The window already has the app's title bar: the assistant's own bar becomes one quiet line with the new-chat action. */
        'html.embed .hero { background: #fff !important; padding: 8px 16px !important; border-bottom: 1px solid #e4e7ec; min-height: 56px; box-sizing: border-box; display: flex; align-items: center; }',
        'html.embed .hero .brand { width: 100%; align-items: center; gap: 8px; }',
        'html.embed .brand-subtitle { color: #475467 !important; font-size: 13px !important; font-weight: 500 !important; line-height: 1.3; }',
        'html.embed .reset { height: 40px !important; min-width: 40px; padding: 0 14px !important; border: 1px solid #c7d3ef !important; border-radius: 20px !important; background: #fff !important; color: #1f4fd0 !important; font-size: 14px !important; font-weight: 600 !important; }',
        'html.embed .reset:active { background: #eef3ff !important; }',
        'html.embed .chat { padding: 14px 14px 18px !important; background: #f6f8fc; }',
        'html.embed .bubble { font-size: 16px !important; line-height: 1.5; max-width: 94% !important; border-radius: 18px; }',
        'html.embed .message.user .bubble { background: #dfe9ff; }',
        'html.embed .feedback button { min-height: 40px; padding: 0 12px; font-size: 14px; border-radius: 20px; }',
        'html.embed .sources summary { min-height: 40px; display: flex; align-items: center; font-size: 14px; }',
        'html.embed .composer { padding: 10px 12px max(12px, env(safe-area-inset-bottom)) !important; gap: 8px; align-items: flex-end; border-top: 1px solid #e4e7ec; background: #fff; }',
        'html.embed .composer textarea { font-size: 16px !important; line-height: 1.4; min-height: 46px; padding: 11px 16px !important; border-radius: 23px !important; box-sizing: border-box; }',
        'html.embed .composer textarea::placeholder { color: #98a2b3; font-family: inherit; opacity: 1; }',
        'html.embed .send { min-width: 46px; height: 46px !important; padding: 0 18px !important; border-radius: 23px !important; font-size: 15px !important; font-weight: 600 !important; }',
        'html.embed .send:disabled { opacity: .55; }'
    ].join('\n');

    function style() {
        var el = document.createElement('style');
        el.setAttribute('data-univer-assistant', '');
        el.textContent = CSS;
        (document.head || document.documentElement).appendChild(el);
    }

    style();
    document.addEventListener('DOMContentLoaded', function () {
        pass();
        new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true,
            attributeFilter: ['placeholder', 'title', 'aria-label'] });
    });
})();
