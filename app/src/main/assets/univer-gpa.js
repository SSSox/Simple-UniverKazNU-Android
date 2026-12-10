/* GPA calculator (/my/calculatorgpa/), after univer-polish.js and univer-screens.js: fill the rows from the current
 * attestation, a 0–100 score that picks the letter from the page's own scale, each row's share or the reason it is not
 * counted, and a «Remove» button. The total is always the site's own calculateGPA: values are set on its inputs and an
 * event makes it count. The folded scale and the credits under the total are univer-screens.js'. Nothing is stored;
 * release() removes what was added and leaves the student's entries (a typed score returns with the next apply). */
(function () {
    'use strict';
    if (location.origin !== 'https://univer.kaznu.kz' || window.__univerGpaV1) return;
    var clean = window.__univerDomV1.clean;
    var language = 'ru', style = null, added = [], rows = new Map(), kept = new WeakMap(), wired = null, reading = null, own = false, status = null;
    function words() {
        return language === 'en' ? {fill:'Fill in from attestation', reading:'Reading the attestation…', score:'Score 0–100', scoreLabel:'Score 0–100 for ', remove:'Remove', removeLabel:'Remove the row: ',
            share:'share', noCredits:'Not counted: enter the credits', noGrade:'Not counted: choose a grade or enter a score', siteSkipsF:'The site’s calculator does not count F (0)',
            notListed:' is not in the site’s list: the row is not counted', badScore:'A score is a whole number from 0 to 100', unfinished:'No final grade yet', waiting:function (n) { return ' ' + n + (n === 1 ? ' has' : ' have') + ' no final grade yet: choose a letter or enter a score.'; },
            filled:function (n) { return 'Filled in ' + n + (n === 1 ? ' course' : ' courses') + ' from the current attestation. Change any grade to see what happens.'; },
            left:function (n, m) { return ' ' + n + ' did not fit: the calculator has ' + m + ' rows.'; },
            none:'The current attestation lists no courses.', signedOut:'Could not read the attestation: sign in on the site again.', failed:'Could not read the attestation. Try again later.'} :
            language === 'kz' ? {fill:'Аттестациядан толтыру', reading:'Аттестация оқылып жатыр…', score:'0–100 балл', scoreLabel:'0–100 балл: ', remove:'Алып тастау', removeLabel:'Жолды алып тастау: ',
            share:'үлесі', noCredits:'Есептелмейді: кредитті көрсетіңіз', noGrade:'Есептелмейді: бағаны таңдаңыз немесе балл енгізіңіз', siteSkipsF:'Сайт калькуляторы F (0) бағасын есептемейді',
            notListed:' сайт тізімінде жоқ: жол есептелмейді', badScore:'Балл — 0-ден 100-ге дейінгі бүтін сан', unfinished:'Қорытынды баға әлі жоқ', waiting:function (n) { return ' ' + n + ' пәннің қорытынды бағасы әлі жоқ: әріпті таңдаңыз немесе балл енгізіңіз.'; },
            filled:function (n) { return 'Ағымдағы аттестациядан ' + n + ' пән толтырылды. Не болатынын көру үшін кез келген бағаны өзгертіңіз.'; },
            left:function (n, m) { return ' ' + n + ' пән сыймады: калькуляторда ' + m + ' жол бар.'; },
            none:'Ағымдағы аттестацияда пән жоқ.', signedOut:'Аттестация оқылмады: сайтқа қайта кіріңіз.', failed:'Аттестация оқылмады. Кейінірек қайталаңыз.'} :
            {fill:'Заполнить из аттестации', reading:'Читаю аттестацию…', score:'Балл 0–100', scoreLabel:'Балл 0–100: ', remove:'Убрать', removeLabel:'Убрать строку: ',
            share:'вклад', noCredits:'Не считается: укажите кредиты', noGrade:'Не считается: выберите оценку или введите балл', siteSkipsF:'Калькулятор сайта не считает F (0)',
            notListed:' нет в списке сайта: строка не считается', badScore:'Балл — целое число от 0 до 100', unfinished:'Итоговой оценки ещё нет', waiting:function (n) { return ' Итоговой оценки ещё нет у ' + n + ' ' + plural(n, 'дисциплины', 'дисциплин', 'дисциплин') + ': выберите букву или введите балл.'; },
            filled:function (n) { return 'Заполнено из текущей аттестации: ' + n + ' ' + plural(n, 'дисциплина', 'дисциплины', 'дисциплин') + '. Меняйте любую оценку, чтобы посмотреть, что получится.'; },
            left:function (n, m) { return ' Не поместилось: ' + n + ' (в калькуляторе ' + m + ' строк).'; },
            none:'В текущей аттестации нет дисциплин.', signedOut:'Не удалось прочитать аттестацию: войдите на сайт заново.', failed:'Не удалось прочитать аттестацию. Попробуйте позже.'};
    }
    function plural(n, one, few, many) { var a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; }
    // The site's own reading of a number: "3,67" and "3.67" alike.
    function number(value) {
        var s = String(value == null ? '' : value).replace(/ /g, '').trim().replace(',', '.').replace(/[^0-9.\-]/g, '');
        return s === '' ? NaN : Number(s);
    }
    function shown(value) { var s = String(Math.round(value * 100) / 100); return language === 'en' ? s : s.replace('.', ','); }
    function letterKey(text) { return String(text || '').replace(/\s+/g, '').toUpperCase(); }
    function weight(select) { var option = select.options[select.selectedIndex]; return option && option.value !== '' ? number(option.getAttribute('data-gpa') ?? option.value) : NaN; }
    function letterOf(select) { var option = select.options[select.selectedIndex], m = option && /\(([^)]+)\)/.exec(option.textContent); return m ? m[1].trim() : ''; }
    function create(tag, name, text) { var node = document.createElement(tag); node.className = name; if (text != null) node.textContent = text; return node; }
    function write(node, text) { if (node.textContent !== text) node.textContent = text; }
    // A change made while the student types starts no adapter pass of its own; a fill or a removed row does, so the
    // polish shows or folds the spare rows again.
    function quiet(action) { var mobile = window.__univerMobileV1; if (mobile && mobile.quiet) mobile.quiet(action); else action(); }
    // The letter scale printed beside the calculator: letter, weight and a "lo-hi" score range per row. The phone view
    // hides that table behind its own folded scale; it stays in the page and is read from there.
    function readScale() {
        var found = null;
        document.querySelectorAll('#l4 table').forEach(function (table) {
            if (found || table.id === 'gpa-table' || table.querySelector('table')) return;
            var list = [];
            Array.from(table.rows).forEach(function (row) {
                if (row.cells.length < 3) return;
                var range = /^(\d{1,3})\s*[-–]\s*(\d{1,3})$/.exec(clean(row.cells[2])), value = number(clean(row.cells[1]));
                if (range && isFinite(value)) list.push({letter:clean(row.cells[0]), weight:value, lo:+range[1], hi:+range[2]});
            });
            if (list.length >= 5) found = list;
        });
        return found;
    }
    function siteRows(table) { return Array.from(table.rows).filter(function (row) { return row.querySelector('.credit-input') && row.querySelector('.mark-select') && row.cells.length === 3; }); }
    function optionFor(select, value) { return Array.from(select.options).findIndex(function (o) { return o.value !== '' && Math.abs(number(o.getAttribute('data-gpa') ?? o.value) - value) < 0.005; }); }
    // Values go in through the inputs' own properties and an event, so the site's handler counts them as typed ones.
    function set(control, value) { own = true; try { if (control.tagName === 'SELECT') control.selectedIndex = value; else control.value = value; control.dispatchEvent(new Event('input', {bubbles:true})); control.dispatchEvent(new Event('change', {bubbles:true})); } finally { own = false; } }
    function scoreOf(record) {
        var raw = record.score.value.trim(); if (raw === '') return {empty:true};
        var value = Number(raw);
        if (!/^\d{1,3}$/.test(raw) || value > 100) return {bad:true};
        var scale = record.scale.find(function (s) { return value >= s.lo && value <= s.hi; });
        return scale ? {value:value, scale:scale} : {bad:true};
    }
    function fromScore(record) {
        var found = scoreOf(record); record.unfinished = false;
        if (found.empty || found.bad) { record.missing = ''; return; }
        var index = optionFor(record.select, found.scale.weight);
        record.missing = index < 0 ? found.scale.letter + ' (' + shown(found.scale.weight) + ')' : '';
        var target = index < 0 ? 0 : index;
        if (record.select.selectedIndex !== target) set(record.select, target);
    }
    function filledRow(record) { return record.name.value.trim() !== '' || record.credit.value.trim() !== '' || record.select.selectedIndex > 0 || record.score.value.trim() !== ''; }
    // Each row's note; the counting rule is the site's (credits > 0, weight > 0).
    function refresh() {
        if (!wired) return;
        var w = words(), keys = Array.from(rows.keys());
        rows.forEach(function (record) {
            var c = number(record.credit.value), g = weight(record.select), found = scoreOf(record), note = '', state = '';
            if (filledRow(record)) {
                if (found.bad) { note = w.badScore; state = 'off'; }
                else if (record.missing) { note = record.missing + w.notListed; state = 'off'; }
                else if (!(c > 0)) { note = w.noCredits; state = 'off'; }
                else if (record.unfinished && record.select.selectedIndex <= 0) { note = w.unfinished; state = 'wait'; }
                else if (!(g >= 0)) { note = w.noGrade; state = 'off'; }
                else if (g === 0) { note = w.siteSkipsF; state = 'off'; }
                else { note = (letterOf(record.select) ? letterOf(record.select) + ' · ' : '') + w.share + ' ' + shown(g) + ' × ' + shown(c) + ' = ' + shown(g * c); state = 'on'; }
            }
            write(record.note, note);
            if (record.note.dataset.state !== state) record.note.dataset.state = state;
            if (record.remove.hidden !== !filledRow(record)) record.remove.hidden = !filledRow(record);
            var label = w.removeLabel + (record.name.value.trim() || (rows.size > 1 ? '#' + (keys.indexOf(record.row) + 1) : ''));
            if (record.remove.getAttribute('aria-label') !== label) record.remove.setAttribute('aria-label', label);
            var scoreLabel = w.scoreLabel + (record.name.value.trim() || '');
            if (record.score.getAttribute('aria-label') !== scoreLabel) record.score.setAttribute('aria-label', scoreLabel);
        });
    }
    // «Remove» takes the row's values out and moves the rows below up, so the empty one ends last.
    function ordered() { return wired ? siteRows(wired.table).map(function (row) { return rows.get(row); }).filter(Boolean) : Array.from(rows.values()); }
    function removeRow(record) {
        var list = ordered(), at = list.indexOf(record);
        if (at < 0) return;
        for (var i = at; i < list.length; i++) {
            var next = list[i + 1], row = list[i];
            row.name.value = next ? next.name.value : ''; row.credit.value = next ? next.credit.value : ''; row.score.value = next ? next.score.value : '';
            row.select.selectedIndex = next ? next.select.selectedIndex : 0; row.unfinished = next ? next.unfinished : false; row.missing = next ? next.missing : '';
        }
        set(list[0].credit, list[0].credit.value);
        refresh();
        // The focus stays where the removed row was, or moves to the last row left, never to a hidden button.
        var stay = filledRow(record) ? record : list.filter(filledRow).pop();
        (stay ? stay.remove : list[0].name).focus({preventScroll:true});
    }
    function wireRow(row, scale) {
        var record = rows.get(row);
        if (record && record.score.isConnected) { record.scale = scale; return; }
        var cells = row.cells, w = words();
        record = {row:row, name:cells[0].querySelector('input[type=text],input:not([type])'), credit:row.querySelector('.credit-input'), select:row.querySelector('.mark-select'), scale:scale, unfinished:false, missing:''};
        if (!record.name) record.name = cells[0].querySelector('input') || create('input', '');
        var extra = create('div', 'univer-app-gpa-extra');
        record.score = create('input', 'univer-app-gpa-score'); record.score.type = 'number'; record.score.min = '0'; record.score.max = '100'; record.score.step = '1'; record.score.inputMode = 'numeric'; record.score.placeholder = w.score;
        record.note = create('span', 'univer-app-gpa-note'); record.note.setAttribute('aria-live', 'polite');
        record.remove = create('button', 'univer-app-gpa-remove', w.remove); record.remove.type = 'button'; record.remove.hidden = true;
        record.score.addEventListener('input', function () { quiet(function () { fromScore(record); refresh(); }); });
        record.remove.addEventListener('click', function () { removeRow(record); });
        // What a release took off the page (a new width re-adapts it) comes back with the row, unless the grade was
        // changed meanwhile in the original layout.
        var before = kept.get(row);
        if (before) { kept.delete(row); if (before.index === record.select.selectedIndex) { record.score.value = before.score; record.unfinished = before.unfinished; record.missing = before.missing; } }
        extra.append(record.score, record.note, record.remove); cells[2].appendChild(extra); added.push(extra);
        rows.set(row, record);
    }
    // The current attestation (GET, no redirect): course, credits, and the letter only when the course has a final mark.
    function attestation(html) {
        var doc = new DOMParser().parseFromString(html, 'text/html');
        if (doc.querySelector('#login_frm')) return {signedOut:true};
        var kinds = [['name', /дисципл|пән|discipline|course/i], ['credit', /^(кред|credit)/i], ['letter', /^(букв|әріп|letter)/i], ['gpa', /^gpa\b/i], ['exam', /^(па|экз|қб|емт|итог|final|exam)/i]];
        var result = null;
        doc.querySelectorAll('table').forEach(function (table) {
            if (result || table.querySelector('table')) return;
            var all = Array.from(table.rows), head = all.find(function (r) { return r.cells.length > 2 && Array.from(r.cells).every(function (c) { return c.tagName === 'TH'; }); });
            if (!head) return;
            var at = {}; Array.from(head.cells).forEach(function (cell, i) { var label = clean(cell), found = kinds.find(function (k) { return at[k[0]] === undefined && k[1].test(label); }); if (found) at[found[0]] = i; });
            if (at.name === undefined || at.credit === undefined || at.letter === undefined) return;
            result = all.slice(all.indexOf(head) + 1).filter(function (r) { return r.cells.length === head.cells.length; }).map(function (r) {
                var exam = at.exam === undefined ? '' : clean(r.cells[at.exam]).replace(/\*/g, '');
                return {name:clean(r.cells[at.name]), credit:number(clean(r.cells[at.credit])), letter:clean(r.cells[at.letter]), gpa:at.gpa === undefined ? NaN : number(clean(r.cells[at.gpa])), open:at.exam !== undefined && !(number(exam) > 0)};
            }).filter(function (c) { return c.name && c.credit > 0; });
        });
        return {courses:result || []};
    }
    function fill(courses, scale) {
        var list = ordered(), byLetter = new Map(scale.map(function (s) { return [letterKey(s.letter), s.weight]; }));
        list.forEach(function (record, i) {
            var course = courses[i];
            record.name.value = course ? course.name : ''; record.credit.value = course ? String(course.credit) : ''; record.score.value = ''; record.missing = '';
            var letter = course ? letterKey(course.letter) : '', value = byLetter.has(letter) ? byLetter.get(letter) : course ? course.gpa : NaN;
            // A mid-term F only says the exam is not in yet: the row waits for the student's letter.
            record.unfinished = !!course && course.open && /^FX?$/.test(letter);
            var index = !course || record.unfinished || !isFinite(value) ? 0 : optionFor(record.select, value);
            if (course && index < 0 && !record.unfinished) record.missing = course.letter + (isFinite(value) ? ' (' + shown(value) + ')' : '');
            record.select.selectedIndex = Math.max(0, index);
        });
        set(list[0].credit, list[0].credit.value);
        refresh();
        return {left:Math.max(0, courses.length - list.length), waiting:list.filter(function (r) { return r.unfinished; }).length};
    }
    function say(text, state) { if (status && status.isConnected) { write(status, text); if (status.dataset.state !== state) status.dataset.state = state; } }
    async function read(button, scale) {
        if (reading) return;
        var abort = new AbortController(), timer = setTimeout(function () { abort.abort(); }, 15000);
        reading = abort;
        quiet(function () { button.setAttribute('aria-busy', 'true'); say(words().reading, ''); });
        var said = '', state = 'error';
        try {
            var response = await fetch('/student/attestation/', {credentials:'same-origin', cache:'no-store', redirect:'error', signal:abort.signal});
            if (!response.ok) throw new Error('HTTP ' + response.status);
            var html = await response.text();
            if (reading !== abort) return;
            var found = attestation(html), w = words();
            if (found.signedOut) said = w.signedOut;
            else if (!found.courses.length) said = w.none;
            else if (!rows.size) said = w.failed;
            else { var put = fill(found.courses, scale); said = w.filled(found.courses.length - put.left) + (put.waiting ? w.waiting(put.waiting) : '') + (put.left ? w.left(put.left, rows.size) : ''); state = 'done'; }
        } catch (error) { if (reading !== abort) return; said = words().failed; }
        finally { clearTimeout(timer); if (reading === abort) { reading = null; button.removeAttribute('aria-busy'); } }
        say(said, state);
    }
    // Inside the screens' layer (first in <head>): its !important rules outrank the layout's and the polish layer's.
    function css() {
        var P = ':root.univer-mobile #l4', R = P + ' #gpa-table tr.univer-app-card-row';
        return ('@layer univer-screens {' +
            P + ' .univer-app-gpa-tools { display:flex; flex-direction:column; align-items:flex-start; gap:8px; margin:0 0 12px; }' +
            P + ' button.univer-app-gpa-fill { display:inline-flex; align-items:center; justify-content:center; box-sizing:border-box; width:auto; min-height:44px; margin:0; padding:0 16px; border:1px solid var(--u-brand-line); border-radius:10px; background:var(--u-surface); background-image:none; color:var(--u-brand); font:500 var(--u-fs-meta)/1.2 var(--u-font); box-shadow:none; }' +
            P + ' button.univer-app-gpa-fill[aria-busy=true] { opacity:.7; }' +
            P + ' .univer-app-gpa-status { color:var(--u-muted); font-size:var(--u-fs-meta); line-height:1.4; }' +
            P + ' .univer-app-gpa-status:empty, ' + P + ' .univer-app-gpa-note:empty, ' + P + ' .univer-app-gpa-remove[hidden], ' + P + ' .univer-app-gpa-fill[hidden], ' + P + ' .univer-app-gpa-score[hidden] { display:none; }' +
            P + ' .univer-app-gpa-status[data-state=error] { color:var(--u-danger); }' +
            P + ' .univer-app-gpa-extra { display:flex; flex-wrap:wrap; align-items:center; gap:6px 8px; margin:8px 0 0; }' +
            P + ' input.univer-app-gpa-score { box-sizing:border-box; flex:1 1 112px; width:112px; max-width:none; min-width:0; min-height:44px; margin:0; padding:0 12px; border:1px solid var(--u-line-strong); border-radius:10px; background:var(--u-surface); background-image:none; color:var(--u-ink); font:var(--u-fs-body)/1.2 var(--u-font); }' +
            P + ' .univer-app-gpa-note { order:3; flex:1 1 100%; color:var(--u-muted); font-size:var(--u-fs-meta); line-height:1.35; font-variant-numeric:tabular-nums; overflow-wrap:anywhere; }' +
            P + ' .univer-app-gpa-note[data-state=on] { color:var(--u-text); }' +
            P + ' .univer-app-gpa-note[data-state=off] { color:var(--u-danger); }' +
            P + ' button.univer-app-gpa-remove { box-sizing:border-box; width:auto; min-height:44px; margin:0; padding:0 12px; border:1px solid var(--u-line); border-radius:10px; background:none; color:var(--u-muted); font:500 var(--u-fs-meta)/1.2 var(--u-font); box-shadow:none; }' +
            // Two columns: credits beside the grade, the score under the grade, «Remove» under the credits. The grade
            // cell gives its label, list and extras to the row's grid, so the extras can take the full width.
            '@media (min-width:361px) {' +
            R + '>td:nth-child(2) { grid-column:1; grid-row:2 / span 2; align-self:end; }' +
            R + '>td:nth-child(3) { display:contents; }' +
            R + '>td:nth-child(3)::before { grid-column:2; grid-row:2; align-self:end; margin:0 0 -2px; }' +
            R + '>td:nth-child(3)>select { grid-column:2; grid-row:3; }' +
            R + ' .univer-app-gpa-extra { grid-column:1 / -1; grid-row:4; display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1.3fr); gap:6px 12px; margin:2px 0 0; }' +
            R + ' input.univer-app-gpa-score { grid-column:2; grid-row:1; width:100%; }' +
            R + ' button.univer-app-gpa-remove { grid-column:1; grid-row:1; justify-self:start; }' +
            R + ' .univer-app-gpa-note { grid-column:1 / -1; grid-row:2; }' +
            '}' +
            '}').replace(/\{([^{}]*)\}/g, function (all, body) { return '{' + body.split(';').map(function (d) { return d.trim() ? d + '!important' : d; }).join(';') + '}'; });
    }
    function apply(lang) {
        language = lang || 'ru';
        if (document.readyState === 'loading' || !/^\/my\/calculatorgpa\/?$/i.test(location.pathname)) return;
        var table = document.getElementById('gpa-table'), result = document.getElementById('resultCell');
        if (!table || !result) return;
        var scale = readScale(), w = words();
        if (!style || !style.isConnected) {
            style = document.createElement('style'); style.id = 'univer-gpa-style'; style.textContent = css();
            // After the screens' sheet when it is there, else first: the first declared layer wins among !important rules.
            var head = document.head || document.documentElement, first = document.getElementById('univer-screens-style');
            head.insertBefore(style, first && first.parentNode === head ? first.nextSibling : head.firstChild);
        }
        siteRows(table).forEach(function (row) { wireRow(row, scale || []); });
        rows.forEach(function (record, row) { if (!row.isConnected) rows.delete(row); });
        if (!wired || wired.table !== table || !wired.tools.isConnected) {
            if (wired) { wired.table.removeEventListener('change', wired.changed); wired.table.removeEventListener('input', wired.changed); wired.tools.remove(); }
            var tools = create('div', 'univer-app-gpa-tools'), fillButton = create('button', 'univer-app-gpa-fill', w.fill);
            fillButton.type = 'button'; status = create('span', 'univer-app-gpa-status'); status.setAttribute('role', 'status');
            fillButton.addEventListener('click', function (event) { var list = readScale(); if (event.isTrusted && rows.size && list) read(fillButton, list); });
            tools.append(fillButton, status); table.before(tools); added.push(tools);
            var changed = function (event) {
                var row = event.target.closest && event.target.closest('tr'), record = row && rows.get(row);
                if (record && !own && event.target === record.select) { record.unfinished = false; record.missing = ''; var found = scoreOf(record); if (found.scale && !(Math.abs(found.scale.weight - weight(record.select)) < 0.005)) record.score.value = ''; }
                setTimeout(function () { quiet(refresh); }, 0);
            };
            table.addEventListener('change', changed); table.addEventListener('input', changed);
            wired = {table:table, tools:tools, fill:fillButton, changed:changed};
        }
        if (wired.fill.hidden !== !scale) wired.fill.hidden = !scale;
        write(wired.fill, w.fill);
        rows.forEach(function (record) {
            if (record.score.hidden !== !scale) record.score.hidden = !scale;
            if (record.score.placeholder !== w.score) record.score.placeholder = w.score;
            write(record.remove, w.remove);
        });
        refresh();
    }
    function release() {
        if (reading) { reading.abort(); reading = null; }
        if (wired) { wired.table.removeEventListener('change', wired.changed); wired.table.removeEventListener('input', wired.changed); wired = null; }
        rows.forEach(function (record, row) { if (row.isConnected) kept.set(row, {score:record.score.value, unfinished:record.unfinished, missing:record.missing, index:record.select.selectedIndex}); });
        added.forEach(function (node) { node.remove(); }); added = [];
        rows.clear(); status = null;
        style?.remove(); style = null;
    }
    window.__univerGpaV1 = {apply:apply, release:release};
})();
