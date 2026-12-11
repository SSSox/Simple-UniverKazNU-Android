/* GPA calculator (/my/calculatorgpa/), after univer-polish.js and univer-screens.js. On opening it reads the current
 * attestation by itself (one GET) and shows a short card per course: the name as text, credits, letter and a 0–100 score
 * in one row, the row's share or the reason it is not counted under them. A course without a final mark gets the letter
 * of its current midterm scores, with a note saying so. Empty rows of the site's table stay hidden until «Add a course».
 * The total is always the site's own calculateGPA: values are set on its inputs and an event makes it count. The folded
 * scale and the credits beside the total are univer-screens.js'. Nothing is stored; release() removes what was added and
 * leaves the student's entries (they return with the next apply). */
(function () {
    'use strict';
    if (location.origin !== 'https://univer.kaznu.kz' || window.__univerGpaV1) return;
    var clean = window.__univerDomV1.clean;
    var language = 'ru', style = null, styled = '', added = [], rows = new Map(), kept = new WeakMap(), wired = null, reading = null, own = false, status = null;
    // touched: the student changed something, so an answer that arrives by itself no longer overwrites the rows.
    var touched = false, asked = false;
    function words() {
        return language === 'en' ? {fill:'Refresh from attestation', reading:'Reading the attestation…', score:'0–100', scoreName:'Score', scoreLabel:'Score 0–100 for ', credits:'Credits', grade:'Grade', name:'Course name', add:'Add a course', removeLabel:'Remove the row: ',
            share:'share', noCredits:'Not counted: enter the credits', noGrade:'Not counted: choose a grade or enter a score', siteSkipsF:'The site’s calculator does not count F (0)',
            notListed:' is not in the site’s list: the row is not counted', badScore:'A score is a whole number from 0 to 100', unfinished:'No final grade and no scores yet: choose a grade or enter a score',
            current:function (from) { return 'From the current scores' + (from ? ' (' + from + ')' : '') + ', no final grade yet'; },
            filled:function (n) { return 'From the current attestation: ' + n + (n === 1 ? ' course.' : ' courses.'); },
            byCurrent:function (n) { return ' ' + n + (n === 1 ? ' has' : ' have') + ' no final grade yet: the letter follows the current scores.'; },
            waiting:function (n) { return ' ' + n + (n === 1 ? ' has' : ' have') + ' neither a final grade nor scores: choose a letter or enter a score.'; },
            left:function (n, m) { return ' ' + n + ' did not fit: the calculator has ' + m + ' rows.'; },
            none:'The current attestation lists no courses.', signedOut:'Could not read the attestation: sign in on the site again.', failed:'Could not read the attestation. Try again later.'} :
            language === 'kz' ? {fill:'Аттестациядан жаңарту', reading:'Аттестация оқылып жатыр…', score:'0–100', scoreName:'Ұпай', scoreLabel:'0–100 балл: ', credits:'Кредит', grade:'Баға', name:'Пән атауы', add:'Пән қосу', removeLabel:'Жолды алып тастау: ',
            share:'үлесі', noCredits:'Есептелмейді: кредитті көрсетіңіз', noGrade:'Есептелмейді: бағаны таңдаңыз немесе балл енгізіңіз', siteSkipsF:'Сайт калькуляторы F (0) бағасын есептемейді',
            notListed:' сайт тізімінде жоқ: жол есептелмейді', badScore:'Балл — 0-ден 100-ге дейінгі бүтін сан', unfinished:'Қорытынды баға да, балл да әлі жоқ: бағаны таңдаңыз немесе балл енгізіңіз',
            current:function (from) { return 'Ағымдағы балдар бойынша' + (from ? ' (' + from + ')' : '') + ', қорытынды әлі жоқ'; },
            filled:function (n) { return 'Ағымдағы аттестациядан: ' + n + ' пән.'; },
            byCurrent:function (n) { return ' ' + n + ' пәннің қорытындысы әлі жоқ: әріп ағымдағы балдар бойынша қойылды.'; },
            waiting:function (n) { return ' ' + n + ' пәннің қорытындысы да, балы да жоқ: әріпті таңдаңыз немесе балл енгізіңіз.'; },
            left:function (n, m) { return ' ' + n + ' пән сыймады: калькуляторда ' + m + ' жол бар.'; },
            none:'Ағымдағы аттестацияда пән жоқ.', signedOut:'Аттестация оқылмады: сайтқа қайта кіріңіз.', failed:'Аттестация оқылмады. Кейінірек қайталаңыз.'} :
            {fill:'Обновить из аттестации', reading:'Читаю аттестацию…', score:'0–100', scoreName:'Балл', scoreLabel:'Балл 0–100: ', credits:'Кредиты', grade:'Оценка', name:'Название дисциплины', add:'Добавить дисциплину', removeLabel:'Убрать строку: ',
            share:'вклад', noCredits:'Не считается: укажите кредиты', noGrade:'Не считается: выберите оценку или введите балл', siteSkipsF:'Калькулятор сайта не считает F (0)',
            notListed:' нет в списке сайта: строка не считается', badScore:'Балл — целое число от 0 до 100', unfinished:'Ни итога, ни баллов ещё нет: выберите оценку или введите балл',
            current:function (from) { return 'По текущим баллам' + (from ? ' (' + from + ')' : '') + ', итога ещё нет'; },
            filled:function (n) { return 'Из текущей аттестации: ' + n + ' ' + plural(n, 'дисциплина', 'дисциплины', 'дисциплин') + '.'; },
            byCurrent:function (n) { return ' У ' + n + ' итога ещё нет: буква стоит по текущим баллам.'; },
            waiting:function (n) { return ' У ' + n + ' нет ни итога, ни баллов: выберите букву или введите балл.'; },
            left:function (n, m) { return ' Не поместилось: ' + n + ' (в калькуляторе ' + m + ' строк).'; },
            none:'В текущей аттестации нет дисциплин.', signedOut:'Не удалось прочитать аттестацию: войдите на сайт заново.', failed:'Не удалось прочитать аттестацию. Попробуйте позже.'};
    }
    function plural(n, one, few, many) { var a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; }
    // The site's own reading of a number: "3,67" and "3.67" alike.
    function number(value) {
        var s = String(value == null ? '' : value).replace(/[\s\u00A0]/g, '').trim().replace(',', '.').replace(/[^0-9.\-]/g, '');
        return s === '' ? NaN : Number(s);
    }
    function shown(value) { var s = String(Math.round(value * 100) / 100); return language === 'en' ? s : s.replace('.', ','); }
    function letterKey(text) { return String(text || '').replace(/\s+/g, '').toUpperCase(); }
    function weight(select) { var option = select.options[select.selectedIndex]; return option && option.value !== '' ? number(option.getAttribute('data-gpa') ?? option.value) : NaN; }
    function letterOf(select) { var option = select.options[select.selectedIndex], m = option && /\(([^)]+)\)/.exec(option.textContent); return m ? m[1].trim() : ''; }
    function create(tag, name, text) { var node = document.createElement(tag); node.className = name; if (text != null) node.textContent = text; return node; }
    function write(node, text) { if (node.textContent !== text) node.textContent = text; }
    function flag(node, name, on) { if (node.hasAttribute(name) !== on) { if (on) node.setAttribute(name, ''); else node.removeAttribute(name); } }
    // The calculator's own changes start no adapter pass: it decides by itself which rows show.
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
    // Values are set on the inputs' own properties; this event makes the site's handler count them as typed ones.
    function kick(control) { own = true; try { control.dispatchEvent(new Event('input', {bubbles:true})); control.dispatchEvent(new Event('change', {bubbles:true})); } finally { own = false; } }
    function scoreOf(record) {
        var raw = record.score.value.trim(); if (raw === '') return {empty:true};
        var value = Number(raw);
        if (!/^\d{1,3}$/.test(raw) || value > 100) return {bad:true};
        var scale = record.scale.find(function (s) { return value >= s.lo && value <= s.hi; });
        return scale ? {value:value, scale:scale} : {bad:true};
    }
    // Puts the letter of the row's score into the list, by the page's scale; true when the list changed.
    function fromScore(record) {
        var found = scoreOf(record); record.unfinished = false; record.current = '';
        if (found.empty || found.bad) { record.missing = ''; return false; }
        var index = optionFor(record.select, found.scale.weight);
        record.missing = index < 0 ? found.scale.letter + ' (' + shown(found.scale.weight) + ')' : '';
        var target = index < 0 ? 0 : index;
        if (record.select.selectedIndex === target) return false;
        record.select.selectedIndex = target; return true;
    }
    function filledRow(record) { return record.name.value.trim() !== '' || record.credit.value.trim() !== '' || record.select.selectedIndex > 0 || record.score.value.trim() !== ''; }
    function visible(record) { return record.open || filledRow(record); }
    // Each card: shown or not, the name as text, and the note; the counting rule is the site's (credits > 0, weight > 0).
    function refresh() {
        if (!wired) return;
        var w = words(), keys = Array.from(rows.keys()), spare = false;
        rows.forEach(function (record) {
            var c = number(record.credit.value), g = weight(record.select), found = scoreOf(record), note = '', state = '', on = visible(record), name = record.name.value.trim();
            if (filledRow(record)) {
                if (found.bad) { note = w.badScore; state = 'off'; }
                else if (record.missing) { note = record.missing + w.notListed; state = 'off'; }
                else if (!(c > 0)) { note = w.noCredits; state = 'off'; }
                else if (record.unfinished && record.select.selectedIndex <= 0) { note = w.unfinished; state = 'wait'; }
                else if (!(g >= 0)) { note = w.noGrade; state = 'off'; }
                else if (g === 0) { note = w.siteSkipsF; state = 'off'; }
                else { note = (letterOf(record.select) ? letterOf(record.select) + ' · ' : '') + w.share + ' ' + shown(g) + ' × ' + shown(c) + ' = ' + shown(g * c); state = 'on'; }
            }
            if (!on) spare = true;
            flag(record.row, 'data-univer-gpa-off', !on);
            write(record.note, note);
            if (record.note.dataset.state !== state) record.note.dataset.state = state;
            write(record.hint, record.current ? w.current(record.current === true ? '' : record.current) : '');
            var titled = record.named && name !== '';
            write(record.title, titled ? name : '');
            if (record.title.hidden !== !titled) record.title.hidden = !titled;
            var label = w.removeLabel + (name || (rows.size > 1 ? '#' + (keys.indexOf(record.row) + 1) : ''));
            if (record.remove.getAttribute('aria-label') !== label) record.remove.setAttribute('aria-label', label);
            var scoreLabel = w.scoreLabel + name;
            if (record.score.getAttribute('aria-label') !== scoreLabel) record.score.setAttribute('aria-label', scoreLabel);
        });
        if (wired.add.hidden !== !spare) wired.add.hidden = !spare;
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
            row.current = next ? next.current : ''; row.named = next ? next.named : false; row.open = next ? next.open : false;
        }
        kick(list[0].credit);
        refresh();
        // The focus stays where the removed row was, or moves to the last card left, never to a hidden button.
        var stay = visible(record) ? record : list.filter(visible).pop();
        (stay ? stay.remove : wired.add.hidden ? wired.fill : wired.add).focus({preventScroll:true});
    }
    function addRow() {
        var record = ordered().find(function (r) { return !visible(r); });
        if (!record) return;
        record.open = true; record.named = false;
        refresh();
        record.name.focus();
    }
    function wireRow(row, scale) {
        var record = rows.get(row);
        if (record && record.score.isConnected && record.title.isConnected) { record.scale = scale; return; }
        var cells = row.cells;
        record = {row:row, name:cells[0].querySelector('input[type=text],input:not([type])'), credit:row.querySelector('.credit-input'), select:row.querySelector('.mark-select'), scale:scale, unfinished:false, missing:'', current:'', named:false, open:false};
        if (!record.name) record.name = cells[0].querySelector('input') || create('input', '');
        var extra = create('div', 'univer-app-gpa-extra');
        record.title = create('div', 'univer-app-gpa-name'); record.title.hidden = true;
        record.scoreName = create('span', 'univer-app-gpa-score-name'); record.scoreName.setAttribute('aria-hidden', 'true');
        record.score = create('input', 'univer-app-gpa-score'); record.score.type = 'number'; record.score.min = '0'; record.score.max = '100'; record.score.step = '1'; record.score.inputMode = 'numeric';
        record.note = create('span', 'univer-app-gpa-note'); record.note.setAttribute('aria-live', 'polite');
        record.hint = create('span', 'univer-app-gpa-hint');
        record.remove = create('button', 'univer-app-gpa-remove', '×'); record.remove.type = 'button';
        record.score.addEventListener('input', function () { touched = true; quiet(function () { if (fromScore(record)) kick(record.select); refresh(); }); });
        record.remove.addEventListener('click', function () { touched = true; quiet(function () { removeRow(record); }); });
        // What a release took off the page (a new width re-adapts it) comes back with the row; the score only when
        // the grade was not changed meanwhile in the original layout.
        var before = kept.get(row);
        if (before) {
            kept.delete(row); record.named = before.named; record.open = before.open;
            if (before.index === record.select.selectedIndex) { record.score.value = before.score; record.unfinished = before.unfinished; record.missing = before.missing; record.current = before.current; }
        }
        // The site's own name field gets a hint; release takes it off again.
        record.hinted = !record.name.hasAttribute('placeholder');
        extra.append(record.scoreName, record.score, record.note, record.hint, record.remove); cells[2].appendChild(extra);
        cells[0].insertBefore(record.title, cells[0].firstChild); added.push(extra, record.title);
        rows.set(row, record);
    }
    // The current attestation (GET, no redirect): course, credits, the letter when the course has a final mark, and
    // otherwise the midterm scores set so far.
    function attestation(html) {
        var doc = new DOMParser().parseFromString(html, 'text/html');
        if (doc.querySelector('#login_frm')) return {signedOut:true};
        var kinds = [['name', /дисципл|пән|discipline|course/i], ['credit', /^(кред|credit)/i], ['letter', /^(букв|әріп|letter)/i], ['gpa', /^gpa\b/i], ['exam', /^(па|экз|қб|емт|итог|final|exam)/i], ['first', /\D1$/], ['second', /\D2$/]];
        var result = null;
        doc.querySelectorAll('table').forEach(function (table) {
            if (result || table.querySelector('table')) return;
            var all = Array.from(table.rows), head = all.find(function (r) { return r.cells.length > 2 && Array.from(r.cells).every(function (c) { return c.tagName === 'TH'; }); });
            if (!head) return;
            var at = {}, labels = {};
            Array.from(head.cells).forEach(function (cell, i) { var label = clean(cell), found = kinds.find(function (k) { return at[k[0]] === undefined && k[1].test(label); }); if (found) { at[found[0]] = i; labels[found[0]] = label; } });
            if (at.name === undefined || at.credit === undefined || at.letter === undefined) return;
            result = all.slice(all.indexOf(head) + 1).filter(function (r) { return r.cells.length === head.cells.length; }).map(function (r) {
                var exam = at.exam === undefined ? '' : clean(r.cells[at.exam]).replace(/\*/g, '');
                // A midterm counts once it has a score; one still at 0 is taken as not set.
                var marks = ['first', 'second'].map(function (key) { return at[key] === undefined ? null : {label:labels[key], value:number(clean(r.cells[at[key]]).replace(/\*/g, ''))}; }).filter(function (m) { return m && m.value > 0 && m.value <= 100; });
                var sum = marks.reduce(function (n, m) { return n + m.value; }, 0);
                return {name:clean(r.cells[at.name]), credit:number(clean(r.cells[at.credit])), letter:clean(r.cells[at.letter]), gpa:at.gpa === undefined ? NaN : number(clean(r.cells[at.gpa])), open:at.exam !== undefined && !(number(exam) > 0),
                    score:marks.length ? Math.round(sum / marks.length) : NaN, from:marks.map(function (m) { return m.label + ' ' + shown(m.value); }).join(', ')};
            }).filter(function (c) { return c.name && c.credit > 0; });
        });
        return {courses:result || []};
    }
    // What the app read from the attestation counts as the page's own state: a pull to refresh only keeps the
    // student's own edits (PageScripts.REFRESH_GUARD compares each field with its default), and a reload reads it again.
    function settle(record) {
        [record.name, record.credit].forEach(function (field) { if (field) field.defaultValue = field.value; });
        Array.from(record.select.options).forEach(function (option, i) { option.defaultSelected = i === record.select.selectedIndex; });
    }
    function fill(courses, scale) {
        var list = ordered(), byLetter = new Map(scale.map(function (s) { return [letterKey(s.letter), s.weight]; }));
        list.forEach(function (record, i) {
            var course = courses[i];
            record.name.value = course ? course.name : ''; record.credit.value = course ? String(course.credit) : ''; record.score.value = ''; record.missing = '';
            record.named = !!course; record.open = false; record.unfinished = false; record.current = ''; record.scale = scale;
            var letter = course ? letterKey(course.letter) : '', value = byLetter.has(letter) ? byLetter.get(letter) : course ? course.gpa : NaN;
            // A mid-term F only says the exam is not in yet: the letter follows the scores set so far.
            if (course && course.open && /^FX?$/.test(letter)) {
                record.select.selectedIndex = 0;
                if (isFinite(course.score)) { record.score.value = String(course.score); fromScore(record); record.current = course.from || true; }
                else record.unfinished = true;
                return;
            }
            var index = !course || !isFinite(value) ? 0 : optionFor(record.select, value);
            if (course && index < 0) record.missing = course.letter + (isFinite(value) ? ' (' + shown(value) + ')' : '');
            record.select.selectedIndex = Math.max(0, index);
        });
        list.forEach(settle);
        kick(list[0].credit);
        refresh();
        return {left:Math.max(0, courses.length - list.length), current:list.filter(function (r) { return r.current; }).length, waiting:list.filter(function (r) { return r.unfinished; }).length};
    }
    function say(text, state) { if (status && status.isConnected) { write(status, text); if (status.dataset.state !== state) status.dataset.state = state; } }
    // auto: the page's own first read. It gives way to anything the student did meanwhile.
    async function read(button, scale, auto) {
        if (reading) return;
        var abort = new AbortController(), timer = setTimeout(function () { abort.abort(); }, 15000);
        reading = abort; abort.auto = !!auto;
        quiet(function () { button.setAttribute('aria-busy', 'true'); say(words().reading, ''); });
        var said = '', state = 'error';
        try {
            var response = await fetch('/student/attestation/', {credentials:'same-origin', cache:'no-store', redirect:'error', signal:abort.signal});
            if (!response.ok) throw new Error('HTTP ' + response.status);
            var html = await response.text();
            if (reading !== abort) return;
            var found = attestation(html), w = words();
            if (auto && (touched || Array.from(rows.values()).some(filledRow))) state = '';
            else if (found.signedOut) said = w.signedOut;
            else if (!found.courses.length) said = w.none;
            else if (!rows.size) said = w.failed;
            else quiet(function () {
                var put = fill(found.courses, scale);
                said = w.filled(found.courses.length - put.left) + (put.current ? w.byCurrent(put.current) : '') + (put.waiting ? w.waiting(put.waiting) : '') + (put.left ? w.left(put.left, rows.size) : ''); state = 'done';
            });
        } catch (error) { if (reading !== abort) return; said = words().failed; }
        finally { clearTimeout(timer); if (reading === abort) { reading = null; quiet(function () { button.removeAttribute('aria-busy'); }); } }
        quiet(function () { say(said, state); });
    }
    // Inside the screens' layer (first in <head>): its !important rules outrank the layout's and the polish layer's.
    function css() {
        var P = ':root.univer-mobile #l4', R = P + ' #gpa-table tr.univer-app-card-row', w = words();
        var field = 'box-sizing:border-box; width:100%; max-width:none; min-width:0; min-height:44px; margin:0; border:1px solid var(--u-line-strong); border-radius:10px; background-color:var(--u-surface); color:var(--u-ink); font:var(--u-fs-body)/1.2 var(--u-font);';
        var caption = 'display:block; grid-row:2; align-self:end; margin:0; padding:0; color:var(--u-muted); font:500 var(--u-fs-caption)/1.2 var(--u-font); letter-spacing:0; text-transform:none; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;';
        return ('@layer univer-screens {' +
            // A focused field stops above the total that stays at the bottom of the screen.
            ':root.univer-mobile:has(#gpa-table) { scroll-padding-bottom:96px; }' +
            // «Наверх» would lie on the total: this page is a short list, and the strip keeps the bottom edge to itself.
            ':root.univer-mobile:has(#gpa-table) #univer-app-top { display:none; }' +
            P + ' .univer-app-gpa-tools { display:flex; flex-direction:column; align-items:flex-start; gap:8px; margin:0 0 12px; }' +
            P + ' button.univer-app-gpa-fill, ' + P + ' button.univer-app-gpa-add { display:inline-flex; align-items:center; justify-content:center; box-sizing:border-box; width:auto; min-height:44px; margin:0; padding:0 16px; border:1px solid var(--u-brand-line); border-radius:10px; background:var(--u-surface); background-image:none; color:var(--u-brand); font:500 var(--u-fs-meta)/1.2 var(--u-font); box-shadow:none; }' +
            P + ' button.univer-app-gpa-add { margin:4px 0 0; }' +
            P + ' button.univer-app-gpa-fill[aria-busy=true] { opacity:.7; }' +
            P + ' .univer-app-gpa-status { color:var(--u-muted); font-size:var(--u-fs-meta); line-height:1.4; }' +
            P + ' .univer-app-gpa-status:empty, ' + P + ' .univer-app-gpa-note:empty, ' + P + ' .univer-app-gpa-hint:empty, ' + P + ' .univer-app-gpa-name[hidden], ' + P + ' .univer-app-gpa-add[hidden], ' + P + ' .univer-app-gpa-fill[hidden], ' + P + ' .univer-app-gpa-score[hidden] { display:none; }' +
            P + ' .univer-app-gpa-extra:has(.univer-app-gpa-score[hidden]) .univer-app-gpa-score-name { display:none; }' +
            P + ' .univer-app-gpa-status[data-state=error] { color:var(--u-danger); }' +
            // The polish's «Add a course» opens only its own spare rows; this page has one button for every empty row.
            P + ' #gpa-table~button.up-add { display:none; }' +
            // One card: the name, then credits, grade and score in one row, then the note. The cells hand their label
            // and field to the row's grid.
            R + ' { display:grid; grid-template-columns:minmax(0,.8fr) minmax(0,1.5fr) minmax(0,1fr); gap:4px 8px; align-items:center; padding:12px; }' +
            R + '[data-univer-gpa-off] { display:none; }' +
            R + '>td { display:contents; }' +
            R + '>td:first-child::before { content:none; display:none; }' +
            R + ' .univer-app-gpa-name { grid-column:1 / -1; grid-row:1; min-height:32px; margin:0; padding:5px 44px 0 0; color:var(--u-ink); font:600 var(--u-fs-body)/1.3 var(--u-font); overflow-wrap:anywhere; }' +
            R + ' .univer-app-gpa-name:not([hidden])+input { display:none; }' +
            R + '>td:first-child>input { ' + field + ' grid-column:1 / 3; grid-row:1; padding:0 12px; }' +
            R + '>td:nth-child(2)::before { content:"' + w.credits + '"; ' + caption + ' grid-column:1; }' +
            R + '>td:nth-child(3)::before { content:"' + w.grade + '"; ' + caption + ' grid-column:2; }' +
            R + ' .univer-app-gpa-score-name { ' + caption + ' grid-column:3; }' +
            R + ' input.credit-input { ' + field + ' grid-column:1; grid-row:3; padding:0 10px; font-variant-numeric:tabular-nums; }' +
            R + ' select.mark-select { ' + field + ' grid-column:2; grid-row:3; padding:0 28px 0 10px; font-variant-numeric:tabular-nums; }' +
            R + ' input.univer-app-gpa-score { ' + field + ' grid-column:3; grid-row:3; padding:0 10px; background-image:none; font-variant-numeric:tabular-nums; }' +
            R + ' .univer-app-gpa-extra { display:contents; }' +
            R + ' .univer-app-gpa-note { grid-column:1 / -1; grid-row:4; margin:2px 0 0; color:var(--u-muted); font-size:var(--u-fs-meta); line-height:1.35; font-variant-numeric:tabular-nums; overflow-wrap:anywhere; }' +
            R + ' .univer-app-gpa-note[data-state=on] { color:var(--u-text); }' +
            R + ' .univer-app-gpa-note[data-state=off] { color:var(--u-danger); }' +
            R + ' .univer-app-gpa-hint { grid-column:1 / -1; grid-row:5; color:var(--u-muted); font-size:var(--u-fs-caption); line-height:1.35; overflow-wrap:anywhere; }' +
            R + ' button.univer-app-gpa-remove { grid-column:3; grid-row:1; justify-self:end; align-self:start; box-sizing:border-box; display:inline-flex; align-items:center; justify-content:center; width:44px; min-width:44px; height:44px; min-height:44px; margin:-6px -8px 0 0; padding:0; border:0; border-radius:10px; background:none; color:var(--u-muted); font:400 24px/1 var(--u-font); box-shadow:none; }' +
            '}').replace(/\{([^{}]*)\}/g, function (all, body) { return '{' + body.split(';').map(function (d) { return d.trim() ? d + '!important' : d; }).join(';') + '}'; });
    }
    function apply(lang) {
        language = lang || 'ru';
        if (document.readyState === 'loading' || !/^\/my\/calculatorgpa\/?$/i.test(location.pathname)) return;
        var table = document.getElementById('gpa-table'), result = document.getElementById('resultCell');
        if (!table || !result) return;
        var scale = readScale(), w = words();
        if (!style || !style.isConnected) {
            style = document.createElement('style'); style.id = 'univer-gpa-style'; styled = '';
            // After the screens' sheet when it is there, else first: the first declared layer wins among !important rules.
            var head = document.head || document.documentElement, first = document.getElementById('univer-screens-style');
            head.insertBefore(style, first && first.parentNode === head ? first.nextSibling : head.firstChild);
        }
        // The field captions are part of the sheet, so it follows the language.
        if (styled !== language) { style.textContent = css(); styled = language; }
        siteRows(table).forEach(function (row) { wireRow(row, scale || []); });
        rows.forEach(function (record, row) { if (!row.isConnected) rows.delete(row); });
        if (!wired || wired.table !== table || !wired.tools.isConnected || !wired.add.isConnected) {
            if (wired) { wired.table.removeEventListener('change', wired.changed); wired.table.removeEventListener('input', wired.changed); wired.tools.remove(); wired.add.remove(); }
            var tools = create('div', 'univer-app-gpa-tools'), fillButton = create('button', 'univer-app-gpa-fill', w.fill), addButton = create('button', 'univer-app-gpa-add', w.add);
            fillButton.type = 'button'; addButton.type = 'button'; status = create('span', 'univer-app-gpa-status'); status.setAttribute('role', 'status');
            fillButton.addEventListener('click', function (event) { var list = readScale(); if (event.isTrusted && rows.size && list) read(fillButton, list, false); });
            addButton.addEventListener('click', function () { touched = true; quiet(addRow); });
            tools.append(status, fillButton); table.before(tools); table.after(addButton); added.push(tools, addButton);
            var changed = function (event) {
                var row = event.target.closest && event.target.closest('tr'), record = row && rows.get(row);
                if (!own) touched = true;
                if (record && !own && event.target === record.select) { record.unfinished = false; record.missing = ''; record.current = ''; var found = scoreOf(record); if (found.scale && !(Math.abs(found.scale.weight - weight(record.select)) < 0.005)) record.score.value = ''; }
                setTimeout(function () { quiet(refresh); }, 0);
            };
            table.addEventListener('change', changed); table.addEventListener('input', changed);
            wired = {table:table, tools:tools, fill:fillButton, add:addButton, changed:changed};
        }
        if (wired.fill.hidden !== !scale) wired.fill.hidden = !scale;
        write(wired.fill, w.fill); write(wired.add, w.add);
        rows.forEach(function (record) {
            if (record.score.hidden !== !scale) record.score.hidden = !scale;
            if (record.score.placeholder !== w.score) record.score.placeholder = w.score;
            write(record.scoreName, w.scoreName);
            if (record.hinted && record.name.getAttribute('placeholder') !== w.name) record.name.setAttribute('placeholder', w.name);
        });
        refresh();
        // The first look at the attestation is the page's own; later ones wait for the button.
        if (!asked && scale && rows.size && !reading && !touched && !Array.from(rows.values()).some(filledRow)) { asked = true; read(wired.fill, scale, true); }
    }
    function release() {
        // A first read cut short by a new layout is asked again by the next apply.
        if (reading) { if (reading.auto) asked = false; reading.abort(); reading = null; }
        if (wired) { wired.table.removeEventListener('change', wired.changed); wired.table.removeEventListener('input', wired.changed); wired = null; }
        rows.forEach(function (record, row) {
            if (row.isConnected) kept.set(row, {score:record.score.value, unfinished:record.unfinished, missing:record.missing, current:record.current, named:record.named, open:record.open, index:record.select.selectedIndex});
            row.removeAttribute('data-univer-gpa-off');
            if (record.hinted) record.name.removeAttribute('placeholder');
        });
        added.forEach(function (node) { node.remove(); }); added = [];
        rows.clear(); status = null;
        style?.remove(); style = null; styled = '';
    }
    window.__univerGpaV1 = {apply:apply, release:release};
})();
