/* Study and record pages of the phone (Android only), after univer-screens.js: tests by what comes next, the academic
 * calendar as a timeline, debts and GPA raising as cards that can be chosen by a tap, the study plan by semester, the
 * student's record, the services and the requests. The site's nodes, values and handlers stay: a page is either read into
 * a view that stands before its hidden source, or its own rows are restyled in place (forms). release() puts everything
 * back. The sheet joins univer-screens.js' cascade layer, first in <head>, so its !important rules outrank the layout's. */
(function () {
    'use strict';
    if (location.origin !== 'https://univer.kaznu.kz' || window.__univerPagesV1) return;
    var dom = window.__univerDomV1, clean = dom.clean, el = dom.el, setText = dom.setText, ownRows = dom.ownRows;
    // Without layers and :has() the hidden sources would stand beside the views that replace them.
    var capable = !!(window.CSS && CSS.supports && CSS.supports('selector(:has(a))') && window.CSSLayerBlockRule);
    var language = 'ru', style = null, page = '', views = {}, seen = {}, open = {};
    var classes = new Map(), labels = new Map(), added = [], heard = [], attributes = [], wrapped = [], blanks = [];

    function plural(n, one, few, many) {
        var v = Math.abs(Math.round(n)) % 100, d = v % 10;
        return v > 10 && v < 20 ? many : d === 1 ? one : d > 1 && d < 5 ? few : many;
    }
    var WORDS = {
        ru: {
            months:['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'],
            short:['янв','фев','мар','апр','мая','июн','июл','авг','сен','окт','ноя','дек'],
            weekdays:['воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'],
            today:'Сегодня', tomorrow:'Завтра', inDays:function (n) { return 'Через ' + n + ' ' + plural(n, 'день', 'дня', 'дней'); },
            daysLeft:function (n) { return n === 0 ? 'последний день' : 'ещё ' + n + ' ' + plural(n, 'день', 'дня', 'дней'); },
            weeks:function (n) { return n + ' ' + plural(n, 'неделя', 'недели', 'недель'); },
            until:function (date) { return 'до ' + date; }, from:function (date) { return 'с ' + date; },
            testsNow:'Идут сейчас', testsNext:'Предстоящие', testsDone:'Завершённые', running:'Идёт сейчас', done:'Завершён',
            openTest:'Открыть тест', open:'Открыть', noNext:'Предстоящих тестов нет', noNextNote:'Когда преподаватель назначит тест, он появится здесь.',
            noTests:'Тестов в этом семестре нет', practice:'Пробный', proctor:'с проктором',
            now:'Сейчас', next:'Дальше', break_:'Сейчас занятий и сессии по календарю нет', semester:function (n) { return n + ' семестр'; },
            semestersLater:function (a, b) { return (a === b ? a + ' семестр' : a + '–' + b + ' семестры') + ': даты ещё не опубликованы'; }, program:'О программе',
            credits:'Кредиты', yearTerm:'Курс (сем.)', cost:'Стоимость', exam:'Экзамен', total:'Итог', grade:'Оценка', choose:'Выбрать: ',
            tenge:function (n) { return n + ' ₸'; }, yearCost:'Год обучения стоит ',
            nCredits:function (n) { return n + ' ' + (n % 1 ? 'кредита' : plural(n, 'кредит', 'кредита', 'кредитов')); }, nCourses:function (n) { return n + ' ' + plural(n, 'дисциплина', 'дисциплины', 'дисциплин'); },
            nSemesters:function (n) { return n + ' ' + plural(n, 'семестр', 'семестра', 'семестров'); },
            chooseHow:'Выберите дисциплину, проверьте кредиты и стоимость, затем отправьте заявку.', earned:function (n, all) { return 'освоено ' + n + ' из ' + all + ' кредитов'; },
            otherSyllabi:function (n) { return 'Другие силлабусы · ' + n; }, hideSyllabi:'Скрыть другие силлабусы',
            term:function (kind, years) { return ['Осенний', 'Весенний', 'Летний'][kind] + ' семестр ' + years; }, week:function (n, dates) { return n + ' неделя · ' + dates; },
            classesOver:function (date) { return 'Занятия закончились ' + date; }, classesOverNote:'Ниже расписание прошедших недель. Консультации и экзамены на отдельной странице.', toExams:'Расписание экзаменов',
            blankFields:'Не заполнено: ', blankParts:'Без данных: ', editData:'Изменить личные данные', yearOf:function (n) { return n + ' курс'; },
            apply:'Подать заявку: ', myRequests:function (n) { return 'Мои заявки · ' + n; }, noRequests:'Заявок пока нет', noRequestsNote:'Выберите услугу, и заявка появится здесь.', toServices:'Выбрать услугу',
            download:'Скачать: ', created:'Подана ', progress:'Ход заявки', filled:'Данные заявки', waiting:'Ещё не выполнено',
            wifi:'Wi-Fi и печать', noPractice:'Практики в этом семестре нет', open:'Открыть', help:'Инструкция', noContracts:function (year) { return 'За ' + year + ' учебный год договоров нет'; }, noContractsYear:'Договоров за этот год нет', otherYears:'Соседние годы открываются кнопками выше.',
            group:'Группа', period:'Период', lead:'Руководитель', place:'Организация', lang:'Язык', request:'Заявка', signed:'Подписан', unsigned:'Не подписан', needed:'Обязательный', optional:'Необязательный',
            advisorFiles:'Файлы эдвайзера', noAdvisorFiles:'Эдвайзер ещё ничего не выложил', noAdvisorFilesNote:'Файлы от эдвайзера появятся здесь.', surveys:'Анкеты', noSurveys:'Сейчас анкет нет', noSurveysNote:'Когда университет откроет опрос, он появится здесь.',
            noInbox:'Входящих сообщений нет', noOutbox:'Вы ещё ничего не отправляли', writeTo:'Кому написать', chooseFirst:'Сначала выберите категорию выше', messageText:'Текст сообщения',
            lectures:'лекции', seminars:'семинары', labs:'лабораторные', stateExam:'Госэкзамен', byChoice:'По выбору', current:'Сейчас'
        },
        kz: {
            months:['қаңтар','ақпан','наурыз','сәуір','мамыр','маусым','шілде','тамыз','қыркүйек','қазан','қараша','желтоқсан'],
            short:['қаң','ақп','нау','сәу','мам','мау','шіл','там','қыр','қаз','қар','жел'],
            weekdays:['жексенбі','дүйсенбі','сейсенбі','сәрсенбі','бейсенбі','жұма','сенбі'],
            today:'Бүгін', tomorrow:'Ертең', inDays:function (n) { return n + ' күннен кейін'; },
            daysLeft:function (n) { return n === 0 ? 'соңғы күн' : 'тағы ' + n + ' күн'; },
            weeks:function (n) { return n + ' апта'; },
            until:function (date) { return date + ' дейін'; }, from:function (date) { return date + ' бастап'; },
            testsNow:'Қазір өтіп жатыр', testsNext:'Алдағы тесттер', testsDone:'Аяқталғандар', running:'Қазір өтіп жатыр', done:'Аяқталды',
            openTest:'Тестті ашу', open:'Ашу', noNext:'Алдағы тест жоқ', noNextNote:'Оқытушы тест тағайындағанда, ол осында шығады.',
            noTests:'Бұл семестрде тест жоқ', practice:'Сынақ тесті', proctor:'проктормен',
            now:'Қазір', next:'Келесі', break_:'Күнтізбе бойынша қазір сабақ та, сессия да жоқ', semester:function (n) { return n + '-семестр'; },
            semestersLater:function (a, b) { return (a === b ? a + '-семестр' : a + '–' + b + '-семестрлер') + ': күндері әлі жарияланбаған'; }, program:'Бағдарлама туралы',
            credits:'Кредит', yearTerm:'Курс (сем.)', cost:'Құны', exam:'Емтихан', total:'Жиыны', grade:'Баға', choose:'Таңдау: ',
            tenge:function (n) { return n + ' ₸'; }, yearCost:'Оқу жылының құны: ',
            nCredits:function (n) { return n + ' кредит'; }, nCourses:function (n) { return n + ' пән'; },
            nSemesters:function (n) { return n + ' семестр'; },
            chooseHow:'Пәнді таңдап, кредит саны мен құнын тексеріңіз, содан кейін өтінім жіберіңіз.', earned:function (n, all) { return all + ' кредиттің ' + n + '-і игерілді'; },
            otherSyllabi:function (n) { return 'Басқа силлабустар · ' + n; }, hideSyllabi:'Басқа силлабустарды жасыру',
            term:function (kind, years) { return years + ' ' + ['күзгі', 'көктемгі', 'жазғы'][kind] + ' семестр'; }, week:function (n, dates) { return n + '-апта · ' + dates; },
            classesOver:function (date) { return 'Сабақтар ' + date + ' аяқталды'; }, classesOverNote:'Төменде өткен апталардың кестесі. Кеңестер мен емтихандар бөлек бетте.', toExams:'Емтихан кестесі',
            blankFields:'Толтырылмаған: ', blankParts:'Дерек жоқ: ', editData:'Жеке деректерді өзгерту', yearOf:function (n) { return n + '-курс'; },
            apply:'Өтінім беру: ', myRequests:function (n) { return 'Менің өтінімдерім · ' + n; }, noRequests:'Өтінімдер әлі жоқ', noRequestsNote:'Қызметті таңдаңыз, өтінім осында шығады.', toServices:'Қызметті таңдау',
            download:'Жүктеп алу: ', created:'Берілген күні: ', progress:'Өтінім барысы', filled:'Өтінім деректері', waiting:'Әлі орындалмаған',
            wifi:'Wi-Fi және басып шығару', noPractice:'Бұл семестрде практика жоқ', open:'Ашу', help:'Нұсқаулық', noContracts:function (year) { return year + ' оқу жылында келісімшарт жоқ'; }, noContractsYear:'Бұл жылы келісімшарт жоқ', otherYears:'Көрші жылдар жоғарыдағы батырмалармен ашылады.',
            group:'Топ', period:'Кезеңі', lead:'Жетекші', place:'Ұйым', lang:'Тіл', request:'Өтінім', signed:'Қол қойылған', unsigned:'Қол қойылмаған', needed:'Міндетті', optional:'Міндетті емес',
            advisorFiles:'Эдвайзер файлдары', noAdvisorFiles:'Эдвайзер әлі ештеңе жүктемеген', noAdvisorFilesNote:'Эдвайзердің файлдары осында шығады.', surveys:'Сауалнамалар', noSurveys:'Қазір сауалнама жоқ', noSurveysNote:'Университет сауалнама ашқанда, ол осында шығады.',
            noInbox:'Кіріс хабарлама жоқ', noOutbox:'Сіз әлі ештеңе жібермедіңіз', writeTo:'Кімге жазу', chooseFirst:'Алдымен жоғарыдан санатты таңдаңыз', messageText:'Хабарлама мәтіні',
            lectures:'дәріс', seminars:'семинар', labs:'зертханалық', stateExam:'Мемлекеттік емтихан', byChoice:'Таңдау бойынша', current:'Қазір'
        },
        en: {
            months:['January','February','March','April','May','June','July','August','September','October','November','December'],
            short:['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],
            weekdays:['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],
            today:'Today', tomorrow:'Tomorrow', inDays:function (n) { return 'In ' + n + (n === 1 ? ' day' : ' days'); },
            daysLeft:function (n) { return n === 0 ? 'last day' : n + (n === 1 ? ' day left' : ' days left'); },
            weeks:function (n) { return n + (n === 1 ? ' week' : ' weeks'); },
            until:function (date) { return 'until ' + date; }, from:function (date) { return 'from ' + date; },
            testsNow:'Open now', testsNext:'Coming up', testsDone:'Finished', running:'Open now', done:'Finished',
            openTest:'Open the test', open:'Open', noNext:'No tests ahead', noNextNote:'A test appears here once a teacher sets it.',
            noTests:'No tests this semester', practice:'Practice', proctor:'proctored',
            now:'Now', next:'Next', break_:'No classes or exams in the calendar right now', semester:function (n) { return 'Semester ' + n; },
            semestersLater:function (a, b) { return (a === b ? 'Semester ' + a : 'Semesters ' + a + '–' + b) + ': dates are not published yet'; }, program:'About the programme',
            credits:'Credits', yearTerm:'Year (sem.)', cost:'Cost', exam:'Exam', total:'Total', grade:'Grade', choose:'Choose: ',
            tenge:function (n) { return n + ' ₸'; }, yearCost:'A year of study costs ',
            nCredits:function (n) { return n + (n === 1 ? ' credit' : ' credits'); }, nCourses:function (n) { return n + (n === 1 ? ' course' : ' courses'); },
            nSemesters:function (n) { return n + (n === 1 ? ' semester' : ' semesters'); },
            chooseHow:'Choose a course, check its credits and price, then send the application.', earned:function (n, all) { return n + ' of ' + all + ' credits earned'; },
            otherSyllabi:function (n) { return 'Other syllabi · ' + n; }, hideSyllabi:'Hide other syllabi',
            term:function (kind, years) { return ['Autumn', 'Spring', 'Summer'][kind] + ' semester ' + years; }, week:function (n, dates) { return 'Week ' + n + ' · ' + dates; },
            classesOver:function (date) { return 'Classes ended on ' + date; }, classesOverNote:'Past weeks are below. Consultations and exams have their own page.', toExams:'Exam timetable',
            blankFields:'Not filled in: ', blankParts:'No data: ', editData:'Edit personal data', yearOf:function (n) { return 'Year ' + n; },
            apply:'Apply: ', myRequests:function (n) { return 'My requests · ' + n; }, noRequests:'No requests yet', noRequestsNote:'Choose a service and the request appears here.', toServices:'Choose a service',
            download:'Download: ', created:'Sent on ', progress:'Progress', filled:'Request details', waiting:'Not done yet',
            wifi:'Wi-Fi and printing', noPractice:'No practice this semester', open:'Open', help:'Instructions', noContracts:function (year) { return 'No contracts for ' + year; }, noContractsYear:'No contracts for this year', otherYears:'The buttons above open other years.',
            group:'Group', period:'Period', lead:'Supervisor', place:'Organization', lang:'Language', request:'Request', signed:'Signed', unsigned:'Not signed', needed:'Required', optional:'Optional',
            advisorFiles:'Advisor files', noAdvisorFiles:'Your advisor has not shared anything yet', noAdvisorFilesNote:'Files from your advisor will appear here.', surveys:'Surveys', noSurveys:'No surveys right now', noSurveysNote:'When the university opens a survey, it appears here.',
            noInbox:'No incoming messages', noOutbox:'You have not sent anything yet', writeTo:'Who to write to', chooseFirst:'Choose a category above first', messageText:'Message text',
            lectures:'lectures', seminars:'seminars', labs:'labs', stateExam:'State exam', byChoice:'Elective', current:'Now'
        }
    };
    function words() { return WORDS[language] || WORDS.ru; }

    // Every change goes through these helpers, so release() undoes exactly what was done.
    function mark(node, name) {
        if (!node || node.classList.contains(name)) return;
        node.classList.add(name);
        var set = classes.get(node); if (!set) classes.set(node, set = new Set()); set.add(name);
    }
    function unmark(node, name) {
        var set = classes.get(node); if (!set || !set.delete(name)) return;
        node.classList.remove(name); if (!node.getAttribute('class')) node.removeAttribute('class');
        if (!set.size) classes.delete(node);
    }
    // The words the sheet draws at one of the site's own cells (a caption, a shorter reading of its text).
    function label(node, value, reading) {
        if (!node) return;
        var write = function (name, text) { if (text === undefined ? node.hasAttribute(name) : node.getAttribute(name) !== text) { if (text === undefined) node.removeAttribute(name); else node.setAttribute(name, text); } };
        labels.set(node, true); write('data-univer-pg', value); write('data-univer-pg-value', reading);
    }
    // An attribute of the site's own node, given back as it was.
    function assign(node, name, value) {
        if (!node || node.getAttribute(name) === value) return;
        if (!attributes.some(function (a) { return a[0] === node && a[1] === name; })) attributes.push([node, name, node.getAttribute(name)]);
        node.setAttribute(name, value);
    }
    // The site's field holds a line break and spaces, which hide its caption and put the caret in the middle. Once per field.
    function blank(area) {
        if (!area || blanks.some(function (b) { return b[0] === area; })) return;
        blanks.push([area, area.value]); if (area.value && !area.value.trim()) area.value = '';
    }
    function restore(entry) { if (entry[2] === null) entry[0].removeAttribute(entry[1]); else entry[0].setAttribute(entry[1], entry[2]); }
    function create(tag, name, text) { var node = el(tag, name, text); added.push(node); return node; }
    function drop(node) {
        if (!node) return; ui()?.stop(node); node.remove(); var i = added.indexOf(node); if (i >= 0) added.splice(i, 1);
        heard = heard.filter(function (l) { if (!node.contains(l[0])) return true; l[0].removeEventListener(l[1], l[2]); return false; });
    }
    // Loose nodes of the site that need a box of their own; they go back where they stood.
    function wrap(nodes, tag, name) {
        var box = el(tag, name); nodes[0].before(box); nodes.forEach(function (node) { box.appendChild(node); }); wrapped.push(box); return box;
    }
    function unwrap(box) { while (box.firstChild) box.before(box.firstChild); box.remove(); }
    function listen(node, type, handler) { node.addEventListener(type, handler); heard.push([node, type, handler]); }
    function quiet(action) { var mobile = window.__univerMobileV1; if (mobile && mobile.quiet) mobile.quiet(action); else action(); }
    function ui() { return window.__univerMotionUI; }
    // Only a real pointer tap animates; scripted and keyboard clicks change state at once.
    function moving(event) { return !!event && event.detail > 0; }
    // A view's first appearance in this document gets a short staggered entrance; rebuilds after AJAX updates do not.
    function enter(name, nodes) {
        if (seen[name]) return; seen[name] = true;
        nodes.slice(0, 8).forEach(function (node, i) { ui()?.reveal(node, 'tile', i * 40); });
    }
    function forget(name) {
        var view = views[name]; if (!view) return;
        drop(view.node); view.sources.forEach(function (source) { unmark(source, 'univer-pg-source'); });
        delete views[name];
    }
    // A view stands in for its sources. It is built again only when what it shows, or the nodes it hides, changed.
    function view(name, signature, sources, place, build) {
        var old = views[name], key = language + '|' + signature;
        if (old && old.key === key && old.node.isConnected && old.sources.length === sources.length &&
            sources.every(function (source, i) { return old.sources[i] === source && source.classList.contains('univer-pg-source'); })) return old.node;
        forget(name);
        var node = create('div', 'univer-pg-view univer-pg-' + name);
        build(node); place(node);
        sources.forEach(function (source) { mark(source, 'univer-pg-source'); });
        views[name] = {node:node, key:key, sources:sources};
        enter(name, Array.from(node.children));
        return node;
    }
    // The table with the scroll box the layout may have put it in, when the box holds nothing else.
    function holderOf(table) {
        var box = table.parentElement;
        return box && box.matches('.univer-app-table-scroll') && box.children.length === 1 ? box : table;
    }
    // A cell's words without the marks other modules added to it.
    function plain(node) {
        return clean(Array.from(node.childNodes).filter(function (n) { return !(n.nodeType === 1 && /(^|\s)(up-|univer-)/.test(n.className || '')); })
            .map(function (n) { return n.nodeName === 'BR' ? ' ' : n.textContent; }).join(' '));
    }
    function emptyState(title, note, tone) {
        var box = el('div', 'univer-pg-empty'); box.dataset.tone = tone || 'quiet'; box.setAttribute('role', 'status');
        var icon = el('span', 'univer-pg-empty-icon'); icon.setAttribute('aria-hidden', 'true');
        var text = el('div', 'univer-pg-empty-text'); text.appendChild(el('h3', 'univer-pg-empty-title', title));
        if (note) text.appendChild(el('p', 'univer-pg-empty-note', note));
        box.append(icon, text); return box;
    }
    // A heading that opens and closes what stands under it. The choice lives as long as the document.
    function fold(key, title, note, body, opened) {
        var box = el('section', 'univer-pg-fold'), button = el('button', 'univer-pg-fold-head'), closing = null;
        button.type = 'button';
        var text = el('span', 'univer-pg-fold-title', title); button.appendChild(text);
        if (note) button.appendChild(el('span', 'univer-pg-fold-note', note));
        var shown = key in open ? open[key] : !!opened;
        body.classList.add('univer-pg-fold-body'); body.hidden = !shown; button.setAttribute('aria-expanded', String(shown));
        listen(button, 'click', function (event) {
            var show = body.hidden || !!closing, motion = ui();
            open[key] = show;
            quiet(function () {
                button.setAttribute('aria-expanded', String(show));
                if (show) {
                    var before = body.hidden ? 0 : body.getBoundingClientRect().height;
                    closing = null; motion?.stop(body); body.hidden = false;
                    if (moving(event)) motion?.resize(body, before);
                } else if (moving(event) && motion?.collapse) {
                    var run = closing = {};
                    motion.collapse(body, function () { if (closing !== run) return; closing = null; quiet(function () { body.hidden = true; }); });
                } else { closing = null; body.hidden = true; }
            });
        });
        box.append(button, body); return box;
    }

    // The site prints "14.12.2026 13:30"; its English pages print "14/12/2026 13:30" on one visit and "12/14/2026 1:30:00 PM"
    // on another. The month leads in the form that says AM or PM, and where the second number is no month. A date no
    // calendar has is left out.
    var STAMP = /(?<!\d)(?:(\d{2})\.(\d{2})|(\d{1,2})\/(\d{1,2}))[./](\d{4})(?!\d)(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*([AP])M(?![A-Za-z]))?)?/gi;
    function moments(text) {
        var found = Array.from((text || '').matchAll(STAMP)), american = found.some(function (m) { return m[3] && (m[8] || +m[4] > 12); });
        return found.map(function (m) {
            var day = +(m[1] || m[american ? 4 : 3]), month = +(m[2] || m[american ? 3 : 4]), hour = +(m[6] || 0);
            if (m[8]) hour = hour % 12 + (/p/i.test(m[8]) ? 12 : 0);
            var date = new Date(+m[5], month - 1, day, hour, +(m[7] || 0)); return date.getMonth() === month - 1 && date.getDate() === day ? date : null;
        }).filter(Boolean);
    }
    function when(text) { return moments(text)[0] || null; }
    function hhmm(date) { return String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0'); }
    function midnight(date) { var d = new Date(date); d.setHours(0, 0, 0, 0); return d; }
    function dayDistance(date) { return Math.round((midnight(date) - midnight(new Date())) / 86400000); }
    function sameDay(a, b) { return midnight(a).getTime() === midnight(b).getTime(); }
    function dayName(date) { return language === 'en' ? words().months[date.getMonth()] + ' ' + date.getDate() : date.getDate() + ' ' + words().months[date.getMonth()]; }
    function dayShort(date) { return language === 'en' ? words().short[date.getMonth()] + ' ' + date.getDate() : date.getDate() + ' ' + words().short[date.getMonth()]; }
    function relative(n) { var w = words(); return n <= 0 ? w.today : n === 1 ? w.tomorrow : w.inDays(n); }
    // "24 – 30 авг", "1 сен – 31 дек".
    function span(from, to) {
        if (sameDay(from, to)) return dayShort(from);
        if (from.getMonth() === to.getMonth() && from.getFullYear() === to.getFullYear())
            return language === 'en' ? dayShort(from) + ' – ' + to.getDate() : from.getDate() + ' – ' + dayShort(to);
        return dayShort(from) + ' – ' + dayShort(to);
    }
    function dateTile(date) {
        var tile = el('span', 'univer-pg-date'); tile.setAttribute('aria-hidden', 'true');
        tile.append(el('b', '', String(date.getDate())), el('span', '', words().short[date.getMonth()]));
        return tile;
    }

    // Tests: the site draws every test as seven unlabelled blocks side by side, too narrow for a phone. What can be taken
    // now comes first, then what is ahead by date; finished tests fold. A row of another shape leaves the site's table.
    function testItems(table) {
        var items = [];
        for (var row of ownRows(table)) {
            if (!row.classList.contains('link')) {
                if (row.parentElement.tagName !== 'THEAD' && !row.classList.contains('empty') && clean(row)) return null;
                continue;
            }
            var parts = Array.from(row.querySelector('div.full-width')?.children || []), link = row.querySelector('a[href*="AttemptList"]');
            var times = parts[4] ? moments(clean(parts[4])) : [];
            if (parts.length < 6 || !link || !times[0]) return null;
            var kind = plain(parts[1]) || clean(parts[1]), extra = Array.from(parts[1].children).map(clean).join(' ');
            kind = clean(kind.replace(extra, ''));
            items.push({name:clean(parts[0]), kind:kind, proctored:/проктор|proctor/i.test(extra), extra:extra, control:clean(parts[2]).replace(/^-$/, '').replace(/\s*\(100\)$/, ''),
                teacher:clean(parts[3]).replace(/^-$/, ''), from:times[0], to:times[1] || times[0], status:clean(parts[5]), link:link});
        }
        return items;
    }
    function tests() {
        var table = Array.from(document.querySelectorAll('#l4 table.inner')).find(function (t) { return t.tHead && t.querySelector(':scope>thead div.full-width'); });
        if (!table) { forget('tests'); return; }
        var items = testItems(table), rows = ownRows(table), blank = rows.some(function (r) { return r.classList.contains('empty'); });
        if (!items || (!items.length && !blank)) { forget('tests'); return; }
        // The instructions and the video come after the tests; before an exam they are still one tap away.
        document.querySelectorAll('#l4 table.mt.univer-scr-foldable').forEach(function (panel) { if (!panel.contains(table)) { mark(panel, 'univer-pg-last'); mark(panel.parentElement, 'univer-pg-column'); } });
        // A test the site calls finished is finished for this student, even while its hours still run.
        var now = Date.now(), state = function (item) { return item.to.getTime() < now || FINISHED.test(item.status) ? 'done' : item.from.getTime() <= now ? 'now' : 'next'; };
        var signature = dayKeyOf(new Date()) + items.map(function (i) { return [i.name, i.kind, i.extra, i.control, i.teacher, +i.from, +i.to, i.status, i.link.href, state(i)].join('~'); }).join('|');
        view('tests', signature, [holderOf(table)], function (node) { holderOf(table).before(node); }, function (node) {
            var w = words(), by = function (name) { return items.filter(function (i) { return state(i) === name; }); };
            var ahead = by('now').sort(byStart).concat(by('next').sort(byStart)), past = by('done').sort(byStart).reverse();
            if (!items.length) { node.appendChild(emptyState(w.noTests, w.noNextNote)); return; }
            if (ahead.length) {
                var list = el('ul', 'univer-pg-list'); ahead.forEach(function (item) { list.appendChild(testCard(item, state(item))); });
                node.appendChild(list);
            } else node.appendChild(emptyState(w.noNext, w.noNextNote, 'good'));
            if (past.length) {
                var rows = el('ul', 'univer-pg-rows'); past.forEach(function (item) { rows.appendChild(testRow(item)); });
                node.appendChild(fold('tests-done', w.testsDone, String(past.length), rows, false));
            }
        });
    }
    var FINISHED = /^(заверш|законч|сдан|аяқтал|тапсырыл|finished|completed|closed)/i, ACTIVE = /^(активн|доступен|белсенді|қолжетімді|active|available)/i;
    // The site's own word where it says more than the card already does: a status that is neither "active" nor "finished".
    function testStatus(item) { return FINISHED.test(item.status) || ACTIVE.test(item.status) || BLANK.test(item.status) ? '' : item.status; }
    function byStart(a, b) { return a.from - b.from; }
    function dayKeyOf(date) { return date.getFullYear() + '-' + date.getMonth() + '-' + date.getDate() + '|'; }
    // The exam a test stands for says more than "goes to the grade sheet".
    function testKind(item) {
        var w = words(), trial = /проб|сынақ|trial|practice/i.test(item.kind);
        return [trial ? w.practice : item.control || item.kind, item.proctored ? w.proctor : ''].filter(Boolean).join(' · ');
    }
    function testAnchor(item, name, text) {
        var a = el('a', name, text); a.href = item.link.href; if (item.link.target) a.target = item.link.target;
        a.setAttribute('aria-label', text + ': ' + item.name); return a;
    }
    function testCard(item, state) {
        var w = words(), card = el('li', 'univer-pg-card univer-pg-test'); card.dataset.state = state;
        card.appendChild(dateTile(item.from));
        var body = el('div', 'univer-pg-test-body');
        body.appendChild(el('span', 'univer-pg-chip', state === 'now' ? w.running : relative(dayDistance(item.from))));
        body.appendChild(el('h3', 'univer-pg-name', item.name));
        var times = sameDay(item.from, item.to) ? w.weekdays[item.from.getDay()] + ', ' + hhmm(item.from) + '–' + hhmm(item.to) :
            dayShort(item.from) + ', ' + hhmm(item.from) + ' – ' + dayShort(item.to) + ', ' + hhmm(item.to);
        body.appendChild(el('p', 'univer-pg-when', times));
        body.appendChild(el('p', 'univer-pg-meta', [testKind(item), testStatus(item)].filter(Boolean).join(' · ')));
        if (item.teacher) body.appendChild(el('p', 'univer-pg-meta', item.teacher));
        body.appendChild(testAnchor(item, state === 'now' ? 'univer-pg-action' : 'univer-pg-action univer-pg-action-quiet', w.openTest));
        card.appendChild(body); return card;
    }
    function testRow(item) {
        var row = el('li', 'univer-pg-row'), a = testAnchor(item, 'univer-pg-row-link', ''), w = words();
        a.setAttribute('aria-label', item.name + ', ' + dayName(item.from) + ', ' + w.done);
        var text = el('span', 'univer-pg-row-text');
        text.append(el('b', '', item.name), el('span', '', [dayShort(item.from), testKind(item), testStatus(item)].filter(Boolean).join(' · ')));
        a.appendChild(text); row.appendChild(a); return row;
    }

    // Academic calendar: what is going on now and what follows, then the current semester as a line of dates. Past and
    // later semesters fold, semesters without dates share one line.
    function calendarData() {
        var semesters = [], today = midnight(new Date()).getTime();
        document.querySelectorAll('#l4 table.mt').forEach(function (panel) {
            var top = ownRows(panel)[0], number = top && (/(\d{1,2})/.exec(clean(top)) || [])[1];
            if (!number || !top.querySelector('a[href^="#sem_"]')) return;
            var events = [], whole = null;
            panel.querySelectorAll('table.inner').forEach(function (table) {
                ownRows(table).forEach(function (row) {
                    if (row.cells.length < 4 || row.cells[0].tagName === 'TH') return;
                    var from = when(clean(row.cells[2])), to = when(clean(row.cells[3])); from = from || to; to = to || from; if (!from || to < from) return;
                    var name = plain(row.cells[0]).replace(/\s*\(100\)\s*$/, ''), event = {name:name, weeks:parseInt(clean(row.cells[1]), 10) || 0, from:from, to:to,
                        state:to.getTime() < today ? 'past' : from.getTime() <= today ? 'now' : 'future'};
                    if (!whole && /^(период|кезең|period)$/i.test(name)) whole = event; else events.push(event);
                });
            });
            semesters.push({number:+number, panel:panel, whole:whole, events:events.sort(byStart)});
        });
        return semesters;
    }
    function calendar() {
        var semesters = calendarData(), filled = semesters.filter(function (s) { return s.events.length; });
        // The panel above the semesters: the page's name, links to each semester and the programme's facts.
        var first = Array.from(document.querySelectorAll('#l4 table.mt')).find(function (panel) {
            return !semesters.some(function (s) { return s.panel === panel; }) && ownRows(panel).some(function (row) { return row.querySelector('a[href^="#sem_"]'); });
        });
        if (!filled.length || !first) { forget('calendar'); return; }
        var facts = Array.from(first.querySelectorAll('.up-fact')).map(function (fact) {
            return [clean(fact.querySelector('.up-fact-label')), clean(fact.querySelector('.up-fact-value'))];
        }).filter(function (pair) { return pair[0] && pair[1]; });
        var sources = (facts.length ? ownRows(first).filter(function (row) { return !row.classList.contains('top'); }) : []).concat(semesters.map(function (s) { return s.panel; }));
        var signature = dayKeyOf(new Date()) + semesters.map(function (s) { return s.number + ':' + (s.whole ? +s.whole.from + '-' + +s.whole.to : '') + s.events.map(function (e) { return e.name + +e.from + +e.to; }).join(','); }).join('|') + facts.join('|');
        view('calendar', signature, sources, function (node) { first.after(node); }, function (node) {
            var w = words(), all = [].concat.apply([], filled.map(function (s) { return s.events; }));
            var now = all.filter(function (e) { return e.state === 'now'; }).sort(function (a, b) { return a.to - b.to; });
            var next = all.filter(function (e) { return e.state === 'future'; }).sort(byStart)[0];
            var card = el('section', 'univer-pg-now');
            card.appendChild(el('p', 'univer-pg-eyebrow', w.now));
            if (!now.length) card.appendChild(el('p', 'univer-pg-meta', w.break_));
            // Two periods with the same dates (state exams and the exam session) are one line of the calendar.
            var together = [];
            now.forEach(function (event) {
                var same = together.find(function (e) { return +e.from === +event.from && +e.to === +event.to; });
                if (same) same.names.push(event.name); else together.push({from:event.from, to:event.to, names:[event.name]});
            });
            together.forEach(function (event) {
                var item = el('div', 'univer-pg-now-item'), left = dayDistance(event.to);
                item.append(el('h3', 'univer-pg-name', event.names.join('\u00a0· ')), el('p', 'univer-pg-when', w.until(dayName(event.to)) + ' · ' + w.daysLeft(left)));
                var bar = el('span', 'univer-pg-bar'), total = Math.max(1, Math.round((midnight(event.to) - midnight(event.from)) / 86400000) + 1);
                bar.setAttribute('aria-hidden', 'true'); bar.style.setProperty('--univer-pg-part', Math.round(Math.min(1, Math.max(.02, (total - left) / total)) * 100) + '%');
                item.appendChild(bar); card.appendChild(item);
            });
            if (next) {
                var after = el('p', 'univer-pg-next'); after.append(el('span', '', w.next), el('b', '', next.name), el('span', '', dayName(next.from) + ' · ' + relative(dayDistance(next.from)).toLowerCase()));
                card.appendChild(after);
            }
            node.appendChild(card);
            var current = filled.find(function (s) { return s.events.some(function (e) { return e.state !== 'past'; }); });
            filled.forEach(function (semester) {
                var from = semester.whole ? semester.whole.from : semester.events[0].from, to = semester.whole ? semester.whole.to : semester.events[semester.events.length - 1].to;
                var line = el('ol', 'univer-pg-line');
                semester.events.forEach(function (event) {
                    var row = el('li', 'univer-pg-line-row'); row.dataset.state = event.state;
                    var text = el('span', 'univer-pg-line-text'); text.appendChild(el('b', '', event.name));
                    if (event.weeks) text.appendChild(el('span', '', w.weeks(event.weeks)));
                    row.append(text, el('span', 'univer-pg-line-when', span(event.from, event.to)));
                    if (event.state === 'now') row.setAttribute('aria-current', 'date');
                    line.appendChild(row);
                });
                node.appendChild(fold('sem-' + semester.number, w.semester(semester.number), span(from, to), line, semester === current));
            });
            var blank = [];
            semesters.forEach(function (s) {
                if (s.events.length) return;
                var run = blank[blank.length - 1]; if (run && run[1] === s.number - 1) run[1] = s.number; else blank.push([s.number, s.number]);
            });
            blank.forEach(function (run) { node.appendChild(el('p', 'univer-pg-note', w.semestersLater(run[0], run[1]))); });
            if (facts.length) node.appendChild(fold('program', w.program, '', factList(facts), false));
        });
    }
    function factList(pairs) {
        var list = el('dl', 'univer-pg-facts');
        pairs.forEach(function (pair) { var item = el('div'); item.append(el('dt', '', pair[0].replace(/:$/, '')), el('dd', '', pair[1])); list.appendChild(item); });
        return list;
    }

    // Debts, FX retakes and raising GPA: twelve columns become a card per course on the site's own form: the choice and the
    // name, the scores, then credits, term and price. A tap anywhere on the card chooses it.
    var TENGE = /(\d[\d\s]{3,}\d)\s*(тг\.?|тенге\.?|теңге\.?|tenge\.?|kzt)?\s*$/i;
    function price(text) {
        var m = TENGE.exec(text); return m ? words().tenge(m[1].replace(/\s/g, '').replace(/\B(?=(\d{3})+$)/g, '\u00a0')) : '';
    }
    function orders() {
        var form = document.querySelector('#l4 form#order_add'), table = form && form.querySelector('table.inner');
        var head = table && ownRows(table)[0], width = head ? head.cells.length : 0;
        if (!head || width !== 12 || !Array.from(head.cells).every(function (c) { return c.tagName === 'TH'; })) return;
        // The memo explains the steps; the list is what the page is opened for.
        document.querySelectorAll('#l4 table.mt').forEach(function (panel) {
            if (!panel.contains(table) && panel.querySelector('.univer-scr-clamp')) { mark(panel, 'univer-pg-last'); mark(panel.parentElement, 'univer-pg-column'); }
        });
        var w = words(), heads = Array.from(head.cells).map(clean), names = heads.map(function (text, i) {
            return i === 5 ? w.exam : i === 6 ? w.total : i === 8 ? w.grade : i === 2 ? w.credits : i === 10 ? w.yearTerm : i === 11 ? w.cost : text;
        });
        mark(table, 'univer-pg-orders'); mark(holderOf(table), 'univer-pg-flat'); mark(head, 'univer-pg-source');
        var rows = 0;
        ownRows(table).forEach(function (row) {
            if (row === head) return;
            var cells = Array.from(row.cells);
            if (cells.length === width && cells[0].tagName === 'TD') {
                mark(row, 'univer-pg-order'); rows++;
                if (/^FX?$/i.test(clean(cells[8]))) mark(cells[8], 'univer-pg-bad');
                cells.forEach(function (cell, i) { label(cell, names[i], i === 11 ? price(clean(cell)) || clean(cell) : undefined); });
                var radio = cells[0].querySelector('input[type=radio]');
                if (radio) assign(radio, 'aria-label', w.choose + clean(cells[1]));
                if (radio && !heard.some(function (l) { return l[0] === row; })) listen(row, 'click', function (event) {
                    if (event.target.closest('input,select,option,a,button,label') || radio.checked || radio.disabled) return;
                    radio.click();
                });
            } else if (cells.length === 1 && TENGE.test(clean(cells[0])) && /год|жыл|year/i.test(clean(cells[0]))) { mark(row, 'univer-pg-order-cost'); label(cells[0], w.yearCost + price(clean(cells[0]))); }
            else if (row.querySelector('input[type=submit]')) mark(row, 'univer-pg-order-send');
            else {
                mark(row, 'univer-pg-order-foot');
                // "GPA- 1,46" and "Освоено кредитов(за весь период обучения)- 14, обязательных. - 240" read as one short line.
                cells.forEach(function (cell) {
                    var text = clean(cell), gpa = /^GPA\s*-\s*(\d+(?:[.,]\d+)?)$/i.exec(text), done = /-\s*(\d+)\s*,[^\d]*-\s*(\d+)$/.exec(text);
                    if (gpa || done) { label(cell, gpa ? 'GPA ' + gpa[1] : w.earned(+done[1], +done[2])); mark(cell, 'univer-pg-reads'); }
                });
            }
        });
        if (rows > 0 && !holderOf(table).parentElement.querySelector(':scope>.univer-pg-how')) holderOf(table).before(create('p', 'univer-pg-note univer-pg-how', w.chooseHow));
        else if (rows > 0) setText(holderOf(table).parentElement.querySelector(':scope>.univer-pg-how'), w.chooseHow);
        // One semester to choose from is no choice.
        document.querySelectorAll('#l4 table.univer-app-nav-table').forEach(function (nav) {
            if (nav.querySelectorAll('a').length === 1 && nav.querySelector('a.a_sem')) mark(nav.closest('tr.mid') || holderOf(nav), 'univer-pg-source');
        });
    }

    // Study plan: each semester is a heading with its courses and credits, the current one open. A course is its name and
    // one line; the module above it loses the plan's codes and keeps the word "elective", which the student acts on.
    function semesterNow(entered) {
        var now = new Date(), year = now.getFullYear(), month = now.getMonth();
        // August to mid-January is an odd semester, then an even one until the summer ends.
        var autumn = month >= 7, late = month === 0 && now.getDate() < 16;
        return autumn ? (year - entered) * 2 + 1 : late ? (year - 1 - entered) * 2 + 1 : (year - 1 - entered) * 2 + 2;
    }
    function figure(text) { var n = Number(String(text).replace(',', '.')); return isFinite(n) ? n : 0; }
    function shown(n) { var s = String(Math.round(n * 100) / 100); return language === 'en' ? s : s.replace('.', ','); }
    function moduleName(text) {
        var m = /[МM]\s*-\s*\d+\s*[:.]?\s*(.+)$/.exec(text), name = m ? m[1] : text.replace(/^(ООД|БД|ПД|ЖБП|БП|КП)\s*\.\s*/i, '');
        return clean(name.replace(/^Модуль\s+(?=[А-ЯЁA-Z])/, ''));
    }
    function plan() {
        var panels = [], entered = 0, total = 0;
        document.querySelectorAll('#l4 .up-fact').forEach(function (fact) { var m = /^(20\d\d)$/.exec(clean(fact.querySelector('.up-fact-value'))); if (m) entered = +m[1]; });
        document.querySelectorAll('#l4 table.mt').forEach(function (panel) {
            var head = ownRows(panel)[0]?.querySelector('td.ct'), courses = panel.querySelectorAll('tr.univer-scr-course');
            var number = head && /^\s*(?:semester\s*)?(\d{1,2})\s*-?\s*(?:семестр|semester)?\s*$/i.exec(plain(head));
            if (number && courses.length) panels.push({panel:panel, head:head, number:+number[1], courses:Array.from(courses)});
        });
        if (!panels.length) return;
        var current = entered ? semesterNow(entered) : 0;
        if (!panels.some(function (p) { return p.number === current; })) current = panels[0].number;
        panels.forEach(function (item) {
            var credits = 0;
            item.panel.querySelectorAll('tr.univer-app-card-section>td').forEach(function (cell) {
                var text = plain(cell); if (!text) return;
                mark(cell, 'univer-pg-module'); label(cell, moduleName(text) + (/по\s+выбору|таңдау|elective/i.test(text) && !/^компонент по выбору$/i.test(moduleName(text)) ? ' · ' + words().byChoice.toLowerCase() : ''));
            });
            item.courses.forEach(function (row) { credits += figure(clean(row.cells[3])); courseLine(row); });
            total += credits;
            semesterFold(item, credits, item.number === current);
        });
        planSummary(panels.length, total);
    }
    function courseLine(row) {
        var w = words(), at = function (i) { return clean(row.cells[i]); }, parts = [w.nCredits(figure(at(3)))];
        [[4, w.lectures], [5, w.seminars], [6, w.labs]].forEach(function (pair) { var n = figure(at(pair[0])); if (n && n !== figure(at(3))) parts.push(pair[1] + ' ' + shown(n)); else if (n) parts.push(pair[1]); });
        var control = at(8), usual = /экз|емтих|exam/i.test(control) && !/гэк|мек|gak/i.test(control);
        if (/гэк|мек|gak/i.test(control)) parts.push(w.stateExam.toLowerCase()); else if (control && control !== '-' && !usual) parts.push(control.toLowerCase());
        var line = row.cells[1].querySelector(':scope>.univer-pg-course');
        if (!line) { line = create('span', 'univer-pg-course'); row.cells[1].appendChild(line); mark(row, 'univer-pg-short'); }
        setText(line, parts.join(' · '));
    }
    function semesterFold(item, credits, opened) {
        var w = words(), key = 'plan-' + item.number, button = item.head.querySelector(':scope>button.univer-pg-sem');
        if (!button) {
            button = create('button', 'univer-pg-sem'); button.type = 'button';
            button.append(el('span', 'univer-pg-fold-title'), el('span', 'univer-pg-fold-note'));
            item.head.appendChild(button); mark(item.head, 'univer-pg-sem-head'); mark(item.panel, 'univer-pg-plan');
            var shown = key in open ? open[key] : opened, closing = null, shut = 0;
            if (!shown) mark(item.panel, 'univer-pg-shut'); button.setAttribute('aria-expanded', String(shown));
            listen(button, 'click', function (event) {
                var panel = item.panel, folded = panel.classList.contains('univer-pg-shut'), show = folded || !!closing, motion = ui();
                open[key] = show;
                quiet(function () {
                    button.setAttribute('aria-expanded', String(show));
                    var height = panel.getBoundingClientRect().height;
                    if (show) {
                        if (folded) shut = height;
                        closing = null; motion?.stop(panel); unmark(panel, 'univer-pg-shut');
                        if (moving(event)) motion?.resize(panel, height);
                    } else if (moving(event) && motion?.shut) {
                        var run = closing = {}, target = shut || button.getBoundingClientRect().bottom - panel.getBoundingClientRect().top;
                        motion.shut(panel, target, function () { if (closing !== run) return; closing = null; quiet(function () { mark(panel, 'univer-pg-shut'); }); }, {follow:panel});
                    } else { closing = null; mark(panel, 'univer-pg-shut'); }
                });
            });
        }
        setText(button.firstChild, w.semester(item.number));
        setText(button.lastChild, w.nCourses(item.courses.length) + ' · ' + w.nCredits(Math.round(credits * 10) / 10));
        if (opened) dom.attr(button.firstChild, 'data-now', w.current); else button.firstChild.removeAttribute('data-now');
    }
    // The programme's facts repeat the student's record: the plan opens with its size and keeps them folded at the end.
    function planSummary(semesters, credits) {
        var fact = document.querySelector('#l4 .up-fact:not(.up-stat)'), first = fact && fact.closest('table.mt');
        if (!first || first.classList.contains('univer-pg-plan')) return;
        var facts = Array.from(first.querySelectorAll('.up-fact')).filter(function (f) { return !f.classList.contains('up-stat'); });
        var pairs = facts.map(function (fact) { return [clean(fact.querySelector('.up-fact-label')), clean(fact.querySelector('.up-fact-value'))]; });
        var major = pairs.find(function (pair) { return /^\d[A-ZА-Я]\d+/i.test(pair[1]); }), rows = ownRows(first).filter(function (row) { return row.contains(facts[0]); });
        // Categories are worth a look only once credits are split between them.
        ownRows(first).forEach(function (row) { if (row.querySelector('.univer-scr-zeros-all')) rows.push(row); });
        view('plan', pairs.join('|') + semesters + '|' + credits, rows, function (node) { first.after(node); }, function (node) {
            var w = words(), card = el('section', 'univer-pg-lead');
            if (major) card.appendChild(el('h3', 'univer-pg-name', major[1]));
            card.appendChild(el('p', 'univer-pg-meta', w.nSemesters(semesters) + ' · ' + w.nCredits(Math.round(credits))));
            node.append(card, fold('program', w.program, '', factList(pairs), false));
        });
    }

    // Timetable: the classes come right after the week and the days. The heading names the semester only, a week reads
    // "15 неделя · 7 – 13 дек", and everything about the view (syllabus topics, export, other semesters) stands below.
    // Once the last week is over the site opens the first one again, so a card says that and leads to the exams.
    function termOf(text) {
        var years = /(20\d\d)\s*[-–]\s*(20\d\d)/.exec(text), kind = [/осен|күзгі|autumn|fall/i, /весен|көктем|spring/i, /летн|жазғы|summer/i].findIndex(function (p) { return p.test(text); });
        return years && kind >= 0 ? words().term(kind, years[1] + '–' + years[2]) : '';
    }
    function schedule() {
        var w = words(), heading = document.querySelector('#l4 .univer-app-schedule-title>a:first-child'), term = heading && termOf(clean(heading));
        if (term) { mark(heading, 'univer-pg-reads'); label(heading, term); assign(heading, 'aria-label', term); }
        var select = document.getElementById('weekSelect'), last = null;
        if (!select || select.tagName !== 'SELECT') { forget('over'); return; }
        Array.from(select.options).forEach(function (option) {
            var text = clean(option), number = /^\D*(\d{1,2})\s*\.?\s/.exec(text), dates = moments(text);
            if (dates.length !== 2) return;
            if (!last || dates[1] > last) last = dates[1];
            if (number) assign(option, 'label', w.week(Number(number[1]), span(dates[0], dates[1])));
        });
        var controls = select.closest('.univer-app-schedule-controls'), ago = last ? -dayDistance(last) : 0;
        if (!controls || ago < 1 || ago > 45) { forget('over'); return; }
        view('over', String(+last), [], function (node) { controls.insertBefore(node, controls.firstChild); }, function (node) {
            var card = el('section', 'univer-pg-now'), link = el('a', 'univer-pg-action', w.toExams); link.href = '/student/myexam/schedule/';
            card.append(el('h3', 'univer-pg-name', w.classesOver(dayName(last))), el('p', 'univer-pg-meta', w.classesOverNote), link);
            node.appendChild(card);
        });
    }

    // Course materials. Of a course's syllabi only the student's own is needed (univer-syllabus.js tags it); the rest wait
    // behind one button. A file's empty author ("-") goes, and rating it is a quiet word beside its size and date.
    function materials() {
        document.querySelectorAll('#l4 table.univer-app-materials tr.file>td:nth-child(4)').forEach(function (cell) { if (/^[-–—]?$/.test(clean(cell))) mark(cell, 'univer-pg-source'); else unmark(cell, 'univer-pg-source'); });
        document.querySelectorAll('#l4 td.tt h4[data-univer-fold]').forEach(function (head) {
            var box = head.parentElement, links = Array.from(box.querySelectorAll(':scope>a[data-univer-syllabus-link]'));
            var button = box.querySelector(':scope>button.univer-pg-others');
            if (links.length < 2) { if (button) drop(button); return; }
            if (!button) {
                button = create('button', 'univer-pg-others'); button.type = 'button';
                listen(button, 'click', function (event) {
                    var show = button.getAttribute('aria-expanded') !== 'true', others = Array.from(box.querySelectorAll(':scope>a[data-univer-syllabus-link]:not([data-univer-syllabus-link=own])'));
                    var before = box.getBoundingClientRect().height;
                    open.syllabi = show;
                    quiet(function () {
                        button.setAttribute('aria-expanded', String(show)); setText(button, show ? words().hideSyllabi : words().otherSyllabi(others.length));
                        if (show) mark(box, 'univer-pg-all'); else unmark(box, 'univer-pg-all');
                        if (moving(event)) ui()?.resize(box, before);
                        if (show && moving(event)) others.slice(0, 8).forEach(function (link, i) { ui()?.reveal(link, 'content', i * 25); });
                    });
                });
                button.setAttribute('aria-expanded', String(!!open.syllabi)); if (open.syllabi) mark(box, 'univer-pg-all');
            }
            if (button.previousElementSibling !== links[links.length - 1]) links[links.length - 1].after(button);
            setText(button, button.getAttribute('aria-expanded') === 'true' ? words().hideSyllabi : words().otherSyllabi(links.length - 1));
        });
    }
    // The course list. "2025 · Весенний семестр" is the spring of the 2025–2026 year; "Обязательная" on every course says nothing.
    function courses() {
        document.querySelectorAll('#l4 a.univer-app-term').forEach(function (link) {
            var year = link.querySelector('.univer-app-term-value>span'), at = /\/(20\d\d)\/\d\/?$/.exec(new URL(link.href).pathname);
            if (year && at && clean(year) === at[1]) { mark(year, 'univer-pg-reads'); label(year, at[1] + '–' + (Number(at[1]) + 1)); }
        });
        var table = document.querySelector('#l4 table.univer-app-courses'), rows = table ? Array.from(table.querySelectorAll('tr.link[data-univer-course-kind]')) : [];
        if (table && rows.length && rows.every(function (row) { return row.dataset.univerCourseKind === 'required'; })) mark(table, 'univer-pg-one-kind');
        else if (table) unmark(table, 'univer-pg-one-kind');
    }

    // The student's record: 90 captions over their values, half of them empty. The student comes first, then the sections
    // as folds; the empty fields of a section are named in one line under it.
    var BLANK = /^([\s,.;:–-]+|не\s?указан[аоы]?|не\s?выбран[аоы]?|неизвестно|отсутствует|көрсетілмеген|таңдалмаған|белгісіз|not (specified|selected|indicated|set)|unknown|0[12]\.01\.(0001|1753|1900).*)?$/i;
    var NOTE_NAME = /^(уведомлени[ея]|сообщени[ея]|хабарлама|notifications?|messages?|комментари[йи]|примечани[ея]|причина|замечани[ея]|түсініктеме|түсінік|ескерту|ескертпе|себебі|comments?|notes?|remarks?|reason)$/i;
    // "kz: … ru: … en: …": the page's own language, else the first one that is filled in.
    function inLanguage(text) {
        var m = /^kz:\s*(.*?)\s*ru:\s*(.*?)\s*en:\s*(.*)$/i.exec(text); if (!m) return text;
        var all = {kz:m[1], ru:m[2], en:m[3]}; return all[language] || all.ru || all.kz || all.en || '';
    }
    function shownValue(cell) {
        var select = cell.querySelector('select');
        return inLanguage(select ? clean(select.selectedOptions[0]) : clean(cell));
    }
    function caption(cell) { return clean(cell).replace(/\s*:$/, '').replace(/_/g, ' '); }
    // A section's table as groups of [caption, value]: captions in <li> or with a colon, a headed table, or captions over
    // their values. Two people side by side (the parents) become two groups. Null when the table has another shape.
    function recordPairs(table) {
        var rows = ownRows(table), main = [], first = [], second = [];
        if (Array.from(table.querySelectorAll('input,select,textarea,button')).some(function (c) { return !c.disabled && c.type !== 'hidden'; })) return null;
        if (rows.length > 1 && Array.from(rows[0].cells).every(function (c) { return c.tagName === 'TH'; })) {
            return rows.slice(1).map(function (row) { return Array.from(row.cells).map(function (c, i) { return [rows[0].cells[i] ? caption(rows[0].cells[i]) : '', shownValue(c)]; }); });
        }
        var isCaption = function (cell) { return !!cell && (!!cell.querySelector('li') || /:$/.test(clean(cell))); };
        if (rows.every(function (row) { return row.cells.length === 1; })) {
            for (var i = 0; i < rows.length; i += 2) {
                if (!isCaption(rows[i].cells[0])) return null;
                main.push([caption(rows[i].cells[0]), rows[i + 1] ? shownValue(rows[i + 1].cells[0]) : '']);
            }
            return [main];
        }
        for (var row of rows) {
            var cells = Array.from(row.cells).filter(function (c) { return !c.querySelector('img'); }), pairs = [];
            for (var at = 0; at + 1 < cells.length; at += 2) {
                if (isCaption(cells[at]) || clean(cells[at]) && cells[at + 1].querySelector('select')) pairs.push([caption(cells[at]), shownValue(cells[at + 1])]);
                else if (clean(cells[at]) || clean(cells[at + 1])) return null;
            }
            if (pairs.length === 2 && pairs[0][0] === pairs[1][0]) { first.push(pairs[0]); second.push(pairs[1]); } else main = main.concat(pairs);
        }
        return [main, first, second].filter(function (group) { return group.length; });
    }
    function profile() {
        var panel = Array.from(document.querySelectorAll('#l4 table.mt')).find(function (t) { return t.querySelector('#group_list') && t.querySelector('tr.brk'); });
        if (!panel) { forget('profile'); return; }
        var sections = [], sources = [], title = null;
        ownRows(panel).forEach(function (row) {
            if (row.classList.contains('brk')) { title = row; return; }
            var table = row.querySelector('table');
            if (!title || !table) { if (row.classList.contains('top')) sources.push(row); return; }
            var groups = recordPairs(table), head = title; title = null; if (!groups) return;
            sources.push(head, row);
            sections.push({name:caption(head), groups:groups, photo:table.querySelector('img')});
        });
        var who = sections.find(function (s) { return s.photo; }), person = who ? who.groups[0].map(function (p) { return p[1]; }) : [];
        if (!who || person.length < 4) { forget('profile'); return; }
        // Everything was read: the site's panel goes as a whole.
        if (ownRows(panel).every(function (row) { return sources.indexOf(row) >= 0 || !clean(row); })) sources = [panel];
        var study = sections[0] === who ? null : sections[0], find = function (pattern) {
            var hit = study && [].concat.apply([], study.groups).find(function (p) { return pattern.test(p[0]) && !BLANK.test(p[1]); }); return hit ? hit[1] : '';
        };
        view('profile', JSON.stringify(sections.map(function (s) { return [s.name, s.groups]; })), sources, function (node) { panel.before(node); }, function (node) {
            var w = words(), card = el('section', 'univer-pg-card univer-pg-person'), text = el('div', 'univer-pg-person-text');
            if (who.photo.getAttribute('src')) { var photo = el('img', 'univer-pg-photo'); photo.src = who.photo.src; photo.alt = ''; card.appendChild(photo); }
            text.appendChild(el('h3', 'univer-pg-name', person.slice(1, 4).filter(function (v) { return !BLANK.test(v); }).join(' ')));
            var programme = find(/^(специальность|мамандық|special)/i), year = find(/курс|year of study|course number/i);
            if (programme) text.appendChild(el('p', 'univer-pg-meta', programme));
            if (/^\d$/.test(year)) text.appendChild(el('p', 'univer-pg-meta', w.yearOf(year)));
            var edit = el('a', 'univer-pg-action univer-pg-action-quiet', w.editData); edit.href = '/student/mydata/edit/';
            card.append(text, factList(who.groups[0].filter(function (p, i) { return (i === 0 || i > 3) && !BLANK.test(p[1]); })), edit);
            node.appendChild(card);
            var bare = [];
            sections.forEach(function (section) {
                if (section === who) return;
                var missing = [], body = el('div', 'univer-pg-record');
                section.groups.forEach(function (group) {
                    var known = group.filter(function (p) { return p[0] && !BLANK.test(p[1]); });
                    group.forEach(function (p) { if (p[0] && BLANK.test(p[1]) && missing.indexOf(p[0]) < 0) missing.push(p[0]); });
                    if (known.length) body.appendChild(factList(known));
                });
                if (!body.children.length) { bare.push(section.name); return; }
                if (missing.length) body.appendChild(el('p', 'univer-pg-meta univer-pg-missing', w.blankFields + missing.join(', ')));
                node.appendChild(fold('profile-' + section.name, section.name, '', body, section === study));
            });
            if (bare.length) node.appendChild(el('p', 'univer-pg-note', w.blankParts + bare.join(', ')));
        });
    }

    // The student edits here: the site's form stays, the photo rules take the full width in place of a narrow column.
    function mydata() {
        var form = document.querySelector('#l4 form#save_frm'); if (!form) return;
        var rules = form.querySelector('ol#list'), table = rules && rules.closest('table');
        if (table) { mark(table, 'univer-pg-rules'); mark(holderOf(table), 'univer-pg-rules-box'); }
        var button = form.querySelector('input[type=submit]'); if (button) mark(button, 'univer-pg-primary');
    }
    function password() {
        var form = document.querySelector('form#change_pass_form'); if (!form) return;
        var button = form.querySelector('input[type=submit]'); if (button) mark(button, 'univer-pg-primary');
        // "Новый пароль :" without the hanging colon.
        form.querySelectorAll('label').forEach(function (node) { label(node, clean(node).replace(/\s*:$/, '')); mark(node, 'univer-pg-reads'); });
        var help = form.querySelector('ul'); if (help) mark(help.parentElement, 'univer-pg-help');
    }

    // Services: one line each, and the whole line applies.
    function services() {
        var table = document.querySelector('#l4 table.univer-app-service-table'); if (!table) return;
        mark(table, 'univer-pg-services');
        ownRows(table).forEach(function (row) {
            var link = row.querySelector('a.univer-app-action-link'), name = row.cells[1]; if (!link || !name) return;
            assign(link, 'aria-label', words().apply + clean(name));
        });
    }
    // A refusal first; then what is not done or only ahead ("не утверждена", "бекітілмеген", "incomplete"); then what is done.
    function toneOf(status) {
        return /отклон|отказ|аннул|бас тарт|қайтар|reject|declin|cancel/i.test(status) && !/(^|\s)(не|not)\s+\S*(отклон|отказ|аннул|reject|declin|cancel)/i.test(status) ? 'fail' :
            /(^|\s)(не|емес|not|будет|болады|pending)(\s|$)|will be|[мбп][еа](ген|ған|ді|ды|йді|йды)(\s|$)|(^|\s)(in|un)(complete|approved|signed|sent|issued)/i.test(status) ? 'wait' :
            /заверш|выполнен|готов|выдан|принят|утвержд|отправлен|рассмотрен(о|а|ы)?(\s|$)|аяқта|орындалды|дайын|қабылда|бекіт|жібер|қаралды|complete|done|ready|issued|accept|approv|sent|reviewed/i.test(status) ? 'done' : 'wait';
    }
    function chip(text, tone) { var node = el('span', 'univer-pg-chip', text); if (tone) node.dataset.tone = tone; return node; }
    function moment(date) { return dayName(date) + (date.getFullYear() === new Date().getFullYear() ? '' : ' ' + date.getFullYear()) + ', ' + hhmm(date); }
    // The student's requests: what was asked for, when and where it stands; the newest first, the whole line opens it.
    function requests() {
        var table = document.querySelector('#l4 table#tableStatement'), panel = table && table.closest('table.mt'); if (!panel) { forget('requests'); return; }
        var rows = table.rows ? Array.from(table.rows) : [], head = rows.find(function (r) { return r.querySelector('th'); }), names = head ? Array.from(head.cells).map(clean) : [];
        var at = function (pattern) { return names.findIndex(function (n) { return pattern.test(n); }); };
        var service = at(/услуг|қызмет|service/i), date = at(/дата|күні|date/i), status = at(/статус|күй|status/i);
        var items = rows.filter(function (r) { return !r.querySelector('th') && !r.classList.contains('empty'); }).map(function (row) {
            var sent = date >= 0 && row.cells[date] ? when(clean(row.cells[date])) : null, id = /^\d{1,12}$/.test(row.id) ? row.id : '';
            return sent && id && service >= 0 && status >= 0 ? {id:id, name:clean(row.cells[service]), at:sent, status:clean(row.cells[status])} : null;
        });
        if (items.some(function (item) { return !item; })) { forget('requests'); return; }
        items.sort(function (a, b) { return b.at - a.at; });
        var opener = document.getElementById('openButton'), sort = panel.querySelector('.univer-app-sort-toggle'), top = ownRows(panel)[0], w = words();
        var sources = [holderOf(table), sort, opener && opener.closest('tr')].filter(Boolean);
        // The title counts the rows of a page, "1- 40 из 4"; the number of requests is what it means.
        var all = top ? /(\d+)\s*$/.exec(clean(top)) : null;
        var title = top && (top.querySelector('td.ct') || top.cells[0]);
        if (title) { label(title, w.myRequests(all ? +all[1] : items.length)); mark(title, 'univer-pg-reads-end'); }
        view('requests', items.map(function (i) { return [i.id, i.name, +i.at, i.status].join('~'); }).join('|'), sources, function (node) { sources[0].before(node); }, function (node) {
            if (!items.length) {
                var box = emptyState(w.noRequests, w.noRequestsNote), go = el('a', 'univer-pg-action univer-pg-action-quiet', w.toServices); go.href = '/ssc/UserServiceList';
                box.lastChild.appendChild(go); node.appendChild(box); return;
            }
            var list = el('ul', 'univer-pg-rows univer-pg-open-rows');
            items.forEach(function (item) {
                var row = el('li', 'univer-pg-row'), a = el('a', 'univer-pg-row-link'), text = el('span', 'univer-pg-row-text');
                a.href = '/ssc/StatementPage?statementId=' + item.id;
                text.append(el('b', '', item.name), el('span', '', moment(item.at)));
                a.append(text, chip(item.status, toneOf(item.status))); row.appendChild(a); list.appendChild(row);
            });
            node.appendChild(list);
        });
    }
    function strayLines(box) {
        var lines = ['']; if (box) box.childNodes.forEach(function (node) { if (node.nodeName === 'BR') lines.push(''); else lines[lines.length - 1] += node.textContent; });
        return lines.map(function (line) { return line.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    }
    // Whether a box says or offers anything outside the nodes already read from it.
    function leftOver(box, taken) {
        var outside = function (node) { return !taken.some(function (t) { return t && t.contains(node); }); };
        var walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), node;
        while ((node = walker.nextNode())) if (/[\p{L}\p{N}]/u.test(node.data) && outside(node) && !node.parentElement.closest('script,style')) return true;
        return Array.from(box.querySelectorAll('a[href],img,iframe,video,object')).some(outside);
    }
    // One request: where it stands and the finished file first, the way it went under them. A step the student has to fill
    // in, and a new request, keep the site's form: its two narrow columns stand one over the other.
    function request() {
        var top = document.querySelector('#l4 table.mt>tbody>tr.top>td.ct'); if (!top) return;
        // "Заявка - Справка об обучении (Маршрут: Справка об обучении)" names the service twice.
        label(top, clean(top).replace(/^\S+\s*[-–]\s*/, '').replace(/\s*\([^():]{2,20}:\s.*$/, '')); mark(top, 'univer-pg-reads-end');
        var steps = Array.from(document.querySelectorAll('#l4 .stepResult')), blocks = Array.from(document.querySelectorAll('#l4 table.blocks')), form = document.querySelector('#l4 form#form1');
        blocks.forEach(function (table) {
            mark(table, 'univer-pg-blocks'); mark(holderOf(table), 'univer-pg-blocks-box');
            table.querySelectorAll('td.blockTd1').forEach(function (cell) { if (!clean(cell)) mark(cell, 'univer-pg-source'); });
            if (!ownRows(table).length) mark(holderOf(table), 'univer-pg-source');
        });
        document.querySelectorAll('#l4 #buttons input.successButton').forEach(function (button) { mark(button, 'univer-pg-primary'); });
        // The site's broken markup leaves a field of the request above the whole page, without a box.
        var stray = [];
        for (var node of Array.from(document.body.childNodes)) {
            if (node.nodeType === 3 || /^(B|BR)$/.test(node.nodeName)) { if (stray.length || clean(node)) stray.push(node); } else if (stray.length || node.nodeType === 1) break;
        }
        if (stray.length) wrap(stray, 'div', 'univer-pg-stray');
        var split = function (t) { var i = t.indexOf(':'); return i > 0 ? [clean(t.slice(0, i)), clean(t.slice(i + 1))] : null; };
        var above = strayLines(document.querySelector('body>.univer-pg-stray')).map(split).filter(function (p) { return p && !BLANK.test(p[1]); });
        // Choices written as a box, bare or bold words and a line break: the words become the box's label.
        document.querySelectorAll('#l4 table.univer-pg-blocks .field>input[type=checkbox],#l4 table.univer-pg-blocks .field>input[type=radio]').forEach(function (box) {
            var line = [box], next = box.nextSibling;
            while (next && (next.nodeType === 3 || next.nodeName === 'B')) { line.push(next); next = next.nextSibling; }
            if (line.slice(1).some(clean)) wrap(line, 'label', 'univer-pg-choice');
        });
        var facts = steps.length && !steps[0].querySelector('.stepId') ? steps[0] : null;
        if (!facts) {
            forget('request');
            if (!form) { forget('request-above'); return; }
            // A step's number, name, who fills it in and its date say nothing beside the form; what somebody wrote in it (why it came back) stays.
            steps.forEach(function (node) {
                var facts = 0, wrote = Array.from(node.querySelectorAll('.rowItem')).slice(1).some(function (item) {
                    var p = split(clean(item)); if (!clean(item)) return false;
                    return !p || !item.querySelector('b') || NOTE_NAME.test(p[0]) || ++facts > 2;
                });
                if (wrote) unmark(node, 'univer-pg-source'); else mark(node, 'univer-pg-source');
            });
            if (above.length) view('request-above', JSON.stringify(above), [], function (node) { form.before(node); }, function (node) { node.appendChild(factList(above)); });
            else forget('request-above');
            return;
        }
        forget('request-above');
        var lines = Array.from(facts.querySelectorAll('.rowItem'), clean).filter(Boolean), pairs = lines.map(split).filter(Boolean), one = function (pattern) { return pairs.find(function (p) { return pattern.test(p[0]); }); };
        var stated = one(/статус|күй|status/i) || pairs[pairs.length - 1], dated = one(/дата|күні|date/i), status = stated ? stated[1] : '', sent = dated ? when(dated[1]) : null;
        var way = steps.slice(1).map(function (step) {
            var items = Array.from(step.querySelectorAll('.rowItem')), result = step.querySelector('.rowItem span'), info = {name:clean(items[0]), result:clean(result), who:'', at:null, note:''}, notes = [];
            items.slice(1).forEach(function (item) {
                var said = clean(item), p = split(said);
                if (result && item.contains(result)) { said = clean(said.slice(said.indexOf(info.result) + info.result.length)); if (said) notes.push(said); }
                else if (!item.querySelector('b')) {
                    // Only a known caption is dropped: any other colon belongs to the words, as in "до 18:00".
                    var caption = p && NOTE_NAME.test(p[0]);
                    if (said && !(caption && BLANK.test(p[1]))) notes.push(caption ? p[1] : said);
                }
                else if (!p) { if (said) notes.push(said); }
                else if (BLANK.test(p[1])) return;
                else if (!info.at && /^\d{1,2}[./]\d{1,2}[./]\d{4}/.test(p[1])) info.at = when(p[1]);
                else if (!info.who) info.who = p[1];
                else notes.push(p.join(': '));
            });
            info.note = notes.join(' · '); return info;
        });
        var read = blocks.filter(function (t) { return ownRows(t).length && !form && !t.querySelector('input:not([type=hidden]),select,textarea'); }), files = [];
        var fields = pairs.filter(function (p) { return p !== stated && p !== dated && !BLANK.test(p[1]); }).concat(above);
        // A block goes only when all it says is in the view; one with anything else in it stays as the site drew it.
        read = read.filter(function (t) {
            var taken = [], own = [];
            t.querySelectorAll('.field').forEach(function (field) {
                var links = Array.from(field.querySelectorAll('a[href*="FileGet"]')), row = field.closest('tr'), caption = row && row.querySelector('td.blockTd1');
                var said = links.reduce(function (text, a) { return clean(text.replace(clean(a), ' ')); }, clean(field)), p = split(said);
                files = files.concat(links);
                if (Array.from(field.querySelectorAll('a[href]')).some(function (a) { return links.indexOf(a) < 0; })) return;
                if (!p && said) { if (!clean(caption)) return; p = [clean(caption), said]; taken.push(caption); }
                taken.push(field); if (p && !BLANK.test(p[1])) own.push(p);
            });
            if (leftOver(t, taken)) return false;
            fields = fields.concat(own); return true;
        });
        blocks.forEach(function (t) { if (read.indexOf(t) < 0 && ownRows(t).length) unmark(holderOf(t), 'univer-pg-source'); });
        var told = steps.filter(function (step) { return !leftOver(step, Array.from(step.querySelectorAll('.rowItem,.stepId'))); });
        steps.forEach(function (step) { if (told.indexOf(step) < 0) unmark(step, 'univer-pg-source'); });
        var note = (way.filter(function (s) { return s.note; }).pop() || {}).note || '', loose = lines.filter(function (line, i) { return !split(line) && (i || !/^(\S+ ){0,3}(информаци|сведени|ақпарат|мәлімет|information|details)/i.test(line) || line.length > 40); });
        view('request', JSON.stringify([status, +sent, loose, way, fields, files.map(function (a) { return a.href; })]), told.concat(read.map(holderOf)), function (node) { steps[0].before(node); }, function (node) {
            var w = words(), card = el('section', 'univer-pg-card univer-pg-status'), line = el('p', 'univer-pg-status-line');
            line.appendChild(chip(status, toneOf(status))); if (sent) line.appendChild(el('span', 'univer-pg-meta', w.created + moment(sent)));
            card.appendChild(line);
            loose.concat(note || []).forEach(function (line) { card.appendChild(el('p', 'univer-pg-when', line)); });
            files.forEach(function (source) {
                var a = el('a', 'univer-pg-action', w.download + clean(source)); a.href = source.href; if (source.target) a.target = source.target; card.appendChild(a);
            });
            node.appendChild(card);
            if (way.length) {
                var list = el('ol', 'univer-pg-line');
                way.forEach(function (step) {
                    var row = el('li', 'univer-pg-line-row'), text = el('span', 'univer-pg-line-text'); row.dataset.state = step.result ? 'past' : 'now';
                    if (toneOf(step.result) === 'fail') row.dataset.tone = 'fail';
                    text.append(el('b', '', step.name), el('span', '', [step.result || w.waiting, step.who].filter(Boolean).join(' · ')));
                    if (step.note && step.note !== note) text.appendChild(el('span', '', step.note));
                    row.appendChild(text);
                    if (step.at) row.appendChild(el('span', 'univer-pg-line-when', dayShort(step.at) + ', ' + hhmm(step.at)));
                    list.appendChild(row);
                });
                node.appendChild(fold('request-way', w.progress, '', list, toneOf(status) !== 'done'));
            }
            if (fields.length) node.appendChild(fold('request-data', w.filled, '', factList(fields), false));
        });
    }

    // A table that only says "Нет данных", in words that say what is missing.
    function nothing(name, table, title, note) {
        var rows = table ? ownRows(table) : [], empty = rows.some(function (r) { return r.classList.contains('empty'); }) &&
            rows.every(function (r) { return r.classList.contains('empty') || !!r.querySelector('th'); });
        if (!empty) { forget(name); return false; }
        var holder = holderOf(table);
        view(name, title + '|' + (note || ''), [holder], function (node) { holder.before(node); }, function (node) { node.appendChild(emptyState(title, note)); });
        return true;
    }
    // A list the student only reads, restyled where it stands: the name first, its state beside it, the rest as short
    // facts. Every cell, link and handler stays the site's. Columns are read by position, the same in every language; a
    // list of another width, or one with a field to fill in, stays as the layout drew it.
    // Roles: title, state, number (the row's own number), text, meta (one line for all), fact (a line of its own), act.
    var RECORD_ROLES = ['title', 'state', 'text', 'meta', 'fact', 'act'], CONTROLS = 'a[href],input:not([type=hidden]),button,select';
    // The site's "Открыть" beside a survey's name and the button the polish adds to such a row: one button under the card.
    function opener(node) { return node.nodeType === 1 && node.matches('a.rt,.up-open-row'); }
    function saidIn(cell) { return clean(Array.from(cell.childNodes).filter(function (n) { return !opener(n); }).map(function (n) { return n.textContent; }).join(' ')); }
    function unlist(table) {
        if (!table.classList.contains('univer-pg-recs')) return;
        unmark(table, 'univer-pg-recs'); unmark(holderOf(table), 'univer-pg-flat');
        table.querySelectorAll('*').forEach(function (node) {
            ['univer-pg-source', 'univer-pg-rec', 'univer-pg-rec-opens', 'univer-pg-rec-whole', 'univer-pg-rec-bare'].concat(RECORD_ROLES.map(function (as) { return 'univer-pg-rec-' + as; })).forEach(function (name) { unmark(node, name); });
            if (labels.has(node)) { unlabel(node); labels.delete(node); }
        });
        attributes = attributes.filter(function (a) { if (a[1] !== 'data-univer-pg-tone' || !table.contains(a[0])) return true; restore(a); return false; });
    }
    function records(table, roles, parts) {
        if (!table) return false;
        var cut = parts || function (row) { return Array.from(row.cells); }, rows = ownRows(table);
        var head = rows.filter(function (r) { return r.querySelector('th') && cut(r).length === roles.length; }).pop(), heads = head ? cut(head).map(clean) : [];
        var items = head ? rows.slice(rows.indexOf(head) + 1) : [], name = roles.findIndex(function (r) { return r.as === 'title'; });
        // A total under the list and headings that do something (sorting) have no place in the cards.
        if (!items.length || table.tFoot || head.querySelector(CONTROLS) || !items.every(function (r) {
            return !r.classList.contains('empty') && !r.querySelector('th,select,textarea,input:not([type=hidden],[type=button],[type=submit],[type=image])') && cut(r).length === roles.length && !!saidIn(cut(r)[name]);
        })) { unlist(table); return false; }
        mark(table, 'univer-pg-recs'); mark(holderOf(table), 'univer-pg-flat'); mark(head, 'univer-pg-source');
        items.forEach(function (row, order) {
            var cells = cut(row), first = true, card = parts ? cells[0].parentElement : row, controls = row.querySelectorAll(CONTROLS); mark(card, 'univer-pg-rec');
            if (row.querySelector('a.rt,.up-open-row')) mark(card, 'univer-pg-rec-opens'); else unmark(card, 'univer-pg-rec-opens');
            // The whole card is the name's link only when nothing else in it can be pressed.
            if (controls.length === 1 && controls[0].parentElement === cells[name] && !opener(controls[0])) mark(card, 'univer-pg-rec-whole'); else unmark(card, 'univer-pg-rec-whole');
            cells.forEach(function (cell, i) {
                var role = roles[i], text = saidIn(cell), opens = Array.from(cell.children).some(opener), live = Array.from(cell.querySelectorAll(CONTROLS + ',img')).some(function (n) { return !opener(n); });
                var reading = role.read && Array.from(cell.children).every(opener) ? role.read(text) || undefined : undefined;
                RECORD_ROLES.forEach(function (as) { if (as === role.as) mark(cell, 'univer-pg-rec-' + as); else unmark(cell, 'univer-pg-rec-' + as); });
                var blank = !live && (/^[-–—]?$/.test(text) || role.as === 'number' && text === String(order + 1));
                if (blank && !opens) mark(cell, 'univer-pg-source'); else unmark(cell, 'univer-pg-source');
                if (blank && opens) mark(cell, 'univer-pg-rec-bare'); else unmark(cell, 'univer-pg-rec-bare');
                if (role.as === 'state') assign(cell, 'data-univer-pg-tone', role.tone ? role.tone(text) : toneOf(text));
                var caption = role.name === undefined ? heads[i].replace(/\s*\(.*\)$/, '') : role.name;
                if (role.as === 'meta') { caption = [first ? '' : '·', caption].filter(Boolean).join(' '); if (!blank) first = false; }
                label(cell, /^(title|state|text|act)$/.test(role.as) ? '' : caption && role.as !== 'meta' ? caption + ':' : caption, reading);
            });
        });
        return true;
    }
    // "14.12.2026" reads as "14 декабря", "14.12.2026 18:00" as "14 декабря, 18:00"; another year is named. A text that says
    // anything besides its dates stays as the site wrote it.
    function dayText(date) { return dayName(date) + (date.getFullYear() === new Date().getFullYear() ? '' : ' ' + date.getFullYear()) + (date.getHours() || date.getMinutes() ? ', ' + hhmm(date) : ''); }
    function besides(text) { return clean((text || '').replace(STAMP, ' ')); }
    function dated(text) { var dates = moments(text); return dates.length === 1 && !besides(text) ? dayText(dates[0]) : ''; }
    function datedSpan(text) { var dates = moments(text); return dates.length === 2 && /^([-–—]|с по|from to)?$/i.test(besides(text)) ? dates.map(dayText).join(' – ') : ''; }
    function yes(text) { return /^(да|иә|ия|yes)$/i.test(text) ? 1 : /^(нет|жоқ|no)$/i.test(text) ? -1 : 0; }
    // The student's requests under the debts, FX and GPA lists.
    function applications() {
        var w = words(), table = Array.from(document.querySelectorAll('#l4 table.inner.univer-app-cards')).find(function (t) { return !t.closest('form#order_add'); });
        var sum = function (text) { return price(text); };
        records(table, [{as:'meta', name:w.request + ' №'}, {as:'title'}, {as:'meta', name:'', read:sum}, {as:'meta', name:w.created.trim().toLowerCase(), read:dated}, {as:'state'}, {as:'fact'}, {as:'fact', read:sum}, {as:'act'}]);
    }
    // The page's own title: the site also leaves panels with an empty one.
    function heading() { return Array.from(document.querySelectorAll('#l4 table.mt>tbody>tr.top>td.ct')).find(function (cell) { return !!clean(cell); }); }
    function rename(node, text) { if (!node) return; label(node, text); mark(node, 'univer-pg-reads-end'); }
    function unread(node) { if (!node || !labels.has(node)) return; unlabel(node); labels.delete(node); unmark(node, 'univer-pg-reads'); }
    // The term between the two links; its own name is nowhere on the page.
    function shownTerm() {
        var read = function (which) {
            var a = document.querySelector('#l4 .univer-app-term-' + which + '[href]'), m = a && /\/(\d{4})\/([12])\/?$/.exec(a.getAttribute('href')); return m ? +m[1] * 2 + +m[2] - 1 : null;
        };
        var before = read('prev'), after = read('next');
        if (before === null || after !== before + 2) return '';
        var year = Math.floor((before + 1) / 2); return words().term((before + 1) % 2, year + '–' + (year + 1));
    }
    function practice() {
        var w = words(), table = document.querySelector('#l4 .univer-app-table-scroll table.mt table.inner') || document.querySelector('#l4 table.mt table.inner'), panel = table && table.closest('table.mt');
        if (!panel) return;
        records(table, [{as:'fact', name:w.group}, {as:'title'}, {as:'fact', name:w.period, read:datedSpan}, {as:'fact', name:w.lead}, {as:'fact', name:w.place}, {as:'state'}]);
        var none = nothing('practice', table, w.noPractice, shownTerm()), heads = ownRows(panel).filter(function (r) { return r.classList.contains('top'); });
        if (none && heads[1]) mark(heads[1], 'univer-pg-source'); else if (heads[1]) unmark(heads[1], 'univer-pg-source');
        document.querySelectorAll('#l4 .up-doc>a.up-doc-link').forEach(function (a) { label(a, w.open); mark(a, 'univer-pg-reads'); var name = a.parentElement.querySelector('b'); if (name) assign(a, 'aria-label', w.open + ': ' + clean(name)); });
        var links = document.querySelector('#l4 form .up-doc'), title = links && links.closest('table.mt').querySelector('tr.top>td.ct'); rename(title, w.help);
    }
    function contracts() {
        var w = words(), before = /-(\d{4})/.exec(clean(document.getElementById('prevSemButton'))), after = /(\d{4})-/.exec(clean(document.getElementById('nextSemButton')));
        var year = before && after && +after[1] === +before[1] + 1 ? before[1] + '–' + after[1] : '';
        var table = document.querySelector('#l4 td.tt table.inner');
        nothing('contracts', table, year ? w.noContracts(year) : w.noContractsYear, w.otherYears);
        records(table, [{as:'title'}, {as:'act'}, {as:'meta', name:'', read:function (text) { return [w.optional, '', w.needed][yes(text) + 1]; }}, {as:'meta', name:'', read:dated},
            {as:'state', read:function (text) { return [w.unsigned, '', w.signed][yes(text) + 1]; }, tone:function (text) { return yes(text) > 0 ? 'done' : 'wait'; }}, {as:'act'}],
            function (row) { var box = row.querySelector('.full-width'); return box ? Array.from(box.children) : []; });
    }
    function advisorFiles() {
        var w = words(); rename(heading(), w.advisorFiles);
        var table = document.querySelector('#l4 td.tt table.inner'); nothing('advisor-files', table, w.noAdvisorFiles, w.noAdvisorFilesNote);
        records(table, [{as:'number', name:''}, {as:'title'}, {as:'text'}, {as:'meta', name:''}, {as:'meta', name:''}, {as:'meta', name:''}, {as:'meta', name:'', read:dated}, {as:'meta'}]);
    }
    function surveys() {
        var w = words(); rename(heading(), w.surveys);
        var table = document.querySelector('#l4 td.tt table.inner'), none = nothing('surveys', table, w.noSurveys, w.noSurveysNote), root = document.documentElement;
        records(table, [{as:'title'}, {as:'meta', name:''}, {as:'meta', name:'', read:function (text) { var day = dated(text); return day && w.from(day); }},
            {as:'state', read:function (text) { var day = dated(text); return day && w.until(day); }, tone:function () { return 'wait'; }}]);
        if (none) mark(root, 'univer-pg-none'); else unmark(root, 'univer-pg-none');
    }
    function advisor() {
        var note = document.querySelector('#l4 table.mt>tbody>tr>td.up-note'), panel = note && note.closest('table.mt'); if (!panel || !panel.querySelector('#group_list')) return;
        mark(panel, 'univer-pg-after'); mark(note.parentElement, 'univer-pg-last'); mark(panel.querySelector('tr.top'), 'univer-pg-source');
    }
    function messages() {
        var w = words(), filter = document.querySelector('#l4 form#frm');
        nothing('inbox', document.querySelector('#l4 #inbox table.inner'), w.noInbox); nothing('outbox', document.querySelector('#l4 #outbox table.inner'), w.noOutbox);
        letters();
        // A choice of one ("Все") is not a choice.
        var row = filter && filter.closest('tr'), selects = filter ? Array.from(filter.querySelectorAll('select')) : [];
        if (row && selects.length) { if (selects.every(function (s) { return s.options.length < 2; })) mark(row, 'univer-pg-source'); else unmark(row, 'univer-pg-source'); }
        var find = document.querySelector('#l4 form#mes_frm'), head = find && find.closest('tr').previousElementSibling; if (head) rename(head.querySelector('td.ct'), w.writeTo);
        var who = document.querySelector('#l4 select#who'), users = document.querySelector('#l4 #users'), says = users && users.querySelector('b'), boxes = users ? users.querySelectorAll('input') : [];
        if (says && who && who.value === '-1' && boxes.length === 1) { label(says, w.chooseFirst); mark(says, 'univer-pg-reads'); mark(boxes[0], 'univer-pg-source'); }
        else { unread(says); boxes.forEach(function (box) { unmark(box, 'univer-pg-source'); }); }
        var area = document.querySelector('#l4 textarea#newMessage'); assign(area, 'placeholder', w.messageText); blank(area);
    }
    function appeals() {
        records(document.querySelector('#l4 table.appeals-table'), [{as:'meta', name:'№'}, {as:'title'}, {as:'meta', name:''}, {as:'state'}, {as:'act'}]);
    }
    function papers() {
        var title = heading(), back = title && title.querySelector('a[href^="javascript"]'); if (!back) return;
        rename(title, clean(title).replace(/^[^/]*\/\s*/, '')); mark(back.parentElement, 'univer-pg-source');
    }
    function ministry() {
        document.querySelectorAll('#l4 table.up-mon tr.news').forEach(function (row) {
            var cell = row.cells[0], date = /(\d{1,2})\s*(\d{2})\.(\d{4})/.exec(clean(cell.querySelector('.date'))), from = Array.from(cell.children).map(clean)[1] || ''; if (!date) return;
            var day = new Date(+date[3], +date[2] - 1, +date[1]); mark(row, 'univer-pg-release'); mark(cell, 'univer-pg-reads');
            label(cell, [dayName(day) + (day.getFullYear() === new Date().getFullYear() ? '' : ' ' + day.getFullYear()), from].filter(Boolean).join(' · '));
        });
    }
    // The panel named "Услуги" holds the login for Wi-Fi and the printers.
    function eservices() {
        var pair = document.querySelector('#l4 table.mt [class*="univer-app-credential"]'), panel = pair && pair.closest('table.mt');
        if (panel) rename(panel.querySelector('tr.top>td.ct'), words().wifi);
    }
    // The letters under a task: a table of two columns. Each letter keeps its own nodes and buttons and becomes a card.
    function letters() {
        document.querySelectorAll('#l4 tr.message').forEach(function (row) {
            var table = row.closest('table'); if (!table) return;
            mark(table, 'univer-pg-letters'); mark(holderOf(table), 'univer-pg-letters-box');
            ownRows(table).forEach(function (r) { if (r.querySelector('th') || !clean(r) && !r.querySelector('input:not([type=hidden]),select,textarea,button,a[href],img')) mark(r, 'univer-pg-source'); });
            var info = row.querySelector('.inf'), date = info && info.querySelector('.date'), at = date && when(clean(date)); if (at) { label(date, moment(at)); mark(date, 'univer-pg-reads'); }
            var author = info && info.querySelector('.capt[title]'); if (author) assign(row, 'data-univer-pg-from', /student/i.test(author.title) ? 'student' : 'teacher');
        });
        // The number of the only page.
        document.querySelectorAll('#l4 table.mt>tbody>tr>td.tb').forEach(function (cell) { if (/^1$/.test(clean(cell)) && !cell.querySelector('a[href]')) mark(cell.parentElement, 'univer-pg-source'); });
    }

    var ROUTES = [
        [/^\/student\/umkd\/[1-9]\d*\/\d+\/\d+\/?$/i, 'materials', materials],
        [/^\/student\/umkd(\/0(\/\d+\/\d+)?)?\/?$/i, 'courses', courses],
        [/^\/student\/myschedule(\/\d+\/\d+)?\/?$/i, 'schedule', schedule],
        [/^\/student\/testlist(\/|$)/i, 'tests', tests],
        [/^\/student\/academcalendar(\/|$)/i, 'calendar', calendar],
        [/^\/student\/(fail|failfx|gpaincrease)(\/|$)/i, 'orders', function () { orders(); applications(); }],
        [/^\/student\/educplan(\/|$)/i, 'plan', plan],
        [/^\/student\/profile(\/|$)/i, 'profile', profile],
        [/^\/student\/mydata(\/|$)/i, 'mydata', mydata],
        [/^\/user\/pass(\/|$)/i, 'password', password],
        [/^\/ssc\/?$/i, 'eservices', eservices],
        [/^\/ssc\/UserServiceList\/?$/i, 'services', services],
        [/^\/ssc\/StatementList\/?$/i, 'requests', requests],
        [/^\/ssc\/StatementPage\/?$/i, 'request', request],
        [/^\/student\/practik\/indexlist(\/|$)/i, 'practice', practice],
        [/^\/student\/contract\/list(\/|$)/i, 'contracts', contracts],
        [/^\/student\/advfiles(\/|$)/i, 'advisor-files', advisorFiles],
        [/^\/student\/rating\/?$/i, 'surveys', surveys],
        [/^\/student\/advicer(\/|$)/i, 'advisor', advisor],
        [/^\/my\/messages(\/|$)/i, 'messages', messages],
        [/^\/my\/appeals(\/|$)/i, 'appeals', appeals],
        [/^\/my\/(docs|faq)(\/|$)/i, 'papers', papers],
        [/^\/student\/monrknews(\/|$)/i, 'ministry', ministry],
        [/^\/student\/discussion\/task\/preview(\/|$)/i, 'letters', letters]
    ];
    function icon(path) {
        return 'url("data:image/svg+xml,' + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>" + path + '</svg>') + '")';
    }
    function important(css) {
        return css.replace(/\{([^{}]*)\}/g, function (all, body) {
            return '{' + body.split(';').map(function (d) { return d.trim() && !/!important/.test(d) ? d + '!important' : d; }).join(';') + '}';
        });
    }
    function css() {
        var P = ':root.univer-mobile.univer-pg', M = P + ':not(.univer-app-still):not(.univer-app-keyboard)';
        var chevron = icon("<path d='m6 9 6 6 6-6'/>"), forward = icon("<path d='m9 6 6 6-6 6'/>"), check = icon("<circle cx='12' cy='12' r='9'/><path d='m8.5 12.5 2.5 2.5 4.5-5'/>");
        var inbox = icon("<path d='M22 12h-6l-2 3h-4l-2-3H2'/><path d='M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z'/>");
        var mask = function (image, size) { return '-webkit-mask:' + image + ' center/' + (size || '18px') + ' no-repeat;mask:' + image + ' center/' + (size || '18px') + ' no-repeat'; };
        return important(`
@layer univer-screens {
${P} #l4 .univer-pg-source { display:none; }
${P} #l4 .univer-pg-view { box-sizing:border-box; width:100%; font-family:var(--u-font); }
${P} #l4 :where(.univer-pg-view) * { box-sizing:border-box; }
${P} #l4 :where(.univer-pg-view) :where(h3,h4,p,ol,ul,li,dl,dt,dd) { margin:0; padding:0; border:0; background:none; text-align:start; text-transform:none; letter-spacing:normal; }
${P} #l4 :where(.univer-pg-view) :where(ol,ul) { list-style:none; }
${P} #l4 :where(.univer-pg-view) :where(li)::before, ${P} #l4 :where(.univer-pg-view) :where(li)::marker { content:none; }
${P} #l4 .univer-pg-view [hidden] { display:none; }
/* A help panel after the list the page is opened for. */
${P} #l4 .univer-pg-column { display:flex; flex-direction:column; }
${P} #l4 .univer-pg-column>* { width:100%; }
${P} #l4 .univer-pg-column>.univer-pg-last { order:1; }

/* Shared parts: a card, its words, a folded group. */
${P} #l4 .univer-pg-view { display:flex; flex-direction:column; gap:12px; }
${P} #l4 .univer-pg-list { display:flex; flex-direction:column; gap:8px; }
${P} #l4 .univer-pg-card { padding:14px 16px 14px 12px; border:1px solid var(--u-line); border-radius:14px; background:var(--u-surface); }
${P} #l4 .univer-pg-name { color:var(--u-ink); font-size:var(--u-fs-strong); font-weight:600; line-height:1.35; overflow-wrap:anywhere; }
${P} #l4 .univer-pg-when { color:var(--u-text); font-size:var(--u-fs-meta); line-height:1.4; font-variant-numeric:tabular-nums; }
${P} #l4 .univer-pg-meta { color:var(--u-muted); font-size:var(--u-fs-meta); line-height:1.4; overflow-wrap:anywhere; }
${P} #l4 .univer-pg-note { padding:0 4px; color:var(--u-muted); font-size:var(--u-fs-meta); line-height:1.45; }
/* Small phones: "Весенний семестр" keeps to one line. */
@media (max-width:379px) { ${P} #l4 td.ts>:is(#prevSemButton,#nextSemButton):is(a) { gap:6px; padding-inline:8px; font-size:13px; } }
/* A note already has the app's own sign; the site's small picture beside it said the same twice. */
${P} #l4 .up-note img[src$="/icons/info.png"] { display:none; }
${P} #l4 .univer-pg-chip { display:inline-flex; align-items:center; align-self:flex-start; min-height:24px; padding:0 8px; border-radius:6px; background:var(--u-surface-2); color:var(--u-text); font-size:var(--u-fs-caption); font-weight:500; line-height:1.2; }
${P} #l4 .univer-pg-date { display:flex; flex:none; flex-direction:column; align-items:center; justify-content:center; width:48px; height:48px; border:1px solid var(--u-line); border-radius:12px; background:var(--u-surface); }
${P} #l4 .univer-pg-date>b { color:var(--u-ink); font-size:18px; font-weight:600; line-height:1.1; font-variant-numeric:tabular-nums; }
${P} #l4 .univer-pg-date>span { color:var(--u-muted); font-size:var(--u-fs-caption); line-height:1.2; }
${P} #l4 a.univer-pg-action { display:inline-flex; align-items:center; justify-content:center; align-self:flex-start; min-height:44px; margin-top:8px; padding:0 18px; border:1px solid transparent; border-radius:10px; background:var(--u-brand-fill,var(--u-brand)); color:#fff; font:500 var(--u-fs-meta)/1.2 var(--u-font); text-decoration:none; }
${P} #l4 a.univer-pg-action-quiet { border-color:var(--u-brand-line); background:var(--u-surface); color:var(--u-brand); }
${P} #l4 .univer-pg-fold { border:1px solid var(--u-line); border-radius:14px; background:var(--u-surface); overflow:hidden; }
${P} #l4 button:is(.univer-pg-fold-head,.univer-pg-sem) { display:flex; align-items:center; gap:4px 10px; width:100%; min-height:52px; margin:0; padding:10px 16px; border:0; border-radius:0; background:none; box-shadow:none; color:var(--u-ink); font:600 var(--u-fs-strong)/1.3 var(--u-font); text-align:start; cursor:pointer; }
${P} #l4 button:is(.univer-pg-fold-head,.univer-pg-sem)::after { content:''; flex:none; width:18px; height:18px; background:var(--u-muted); ${mask(chevron)}; }
${P} #l4 button:is(.univer-pg-fold-head,.univer-pg-sem)[aria-expanded=true]::after { transform:rotate(180deg); }
${P} #l4 .univer-pg-fold-title { flex:1 1 auto; min-width:0; }
${P} #l4 .univer-pg-fold-note { flex:none; color:var(--u-muted); font-size:var(--u-fs-meta); font-weight:400; font-variant-numeric:tabular-nums; white-space:nowrap; }
${P} #l4 .univer-pg-rows { border-top:1px solid var(--u-line); }
${P} #l4 .univer-pg-row+.univer-pg-row { border-top:1px solid var(--u-line); }
${P} #l4 a.univer-pg-row-link { display:flex; align-items:center; gap:12px; min-height:60px; padding:10px 16px; color:var(--u-ink); text-decoration:none; }
${P} #l4 a.univer-pg-row-link::after { content:''; flex:none; width:18px; height:18px; background:var(--u-muted); ${mask(forward)}; }
${P} #l4 .univer-pg-row-text { display:flex; flex:1 1 auto; flex-direction:column; gap:2px; min-width:0; }
${P} #l4 .univer-pg-row-text>b { color:var(--u-ink); font-size:var(--u-fs-body); font-weight:500; line-height:1.35; overflow-wrap:anywhere; }
${P} #l4 .univer-pg-row-text>span { color:var(--u-muted); font-size:var(--u-fs-meta); line-height:1.4; }
${P} #l4 .univer-pg-facts { display:flex; flex-direction:column; border-top:1px solid var(--u-line); padding:4px 16px 8px; }
${P} #l4 .univer-pg-facts>div { display:grid; grid-template-columns:minmax(118px,2fr) minmax(0,3fr); gap:12px; padding:8px 0; }
${P} #l4 .univer-pg-facts>div+div { border-top:1px solid var(--u-line); }
${P} #l4 .univer-pg-facts dt { color:var(--u-muted); font-size:var(--u-fs-meta); font-weight:400; line-height:1.4; }
${P} #l4 .univer-pg-facts dd { color:var(--u-ink); font-size:var(--u-fs-meta); line-height:1.4; overflow-wrap:anywhere; }
${P} #l4 .univer-pg-empty { display:flex; align-items:flex-start; gap:12px; padding:16px; border:1px solid var(--u-line); border-radius:14px; background:var(--u-surface); }
${P} #l4 .univer-pg-empty:not(:has(.univer-pg-empty-note)) { align-items:center; }
${P} #l4 .univer-pg-empty-icon { flex:none; position:relative; width:40px; height:40px; border-radius:12px; background:var(--u-surface-2); }
${P} #l4 .univer-pg-empty-icon::after { content:''; position:absolute; inset:0; background:var(--u-muted); ${mask(inbox, '20px')}; }
${P} #l4 .univer-pg-empty[data-tone=good] .univer-pg-empty-icon { background:var(--u-teal-soft); }
${P} #l4 .univer-pg-empty[data-tone=good] .univer-pg-empty-icon::after { background:var(--u-teal); ${mask(check, '20px')}; }
${P} #l4 .univer-pg-empty-text { display:flex; flex-direction:column; gap:2px; min-width:0; }
${P} #l4 h3.univer-pg-empty-title { color:var(--u-ink); font-size:var(--u-fs-strong); font-weight:500; line-height:1.4; }
${P} #l4 .univer-pg-empty-note { color:var(--u-muted); font-size:var(--u-fs-meta); line-height:1.45; }

/* Tests. The two semester links share one row. */
${P}:is(.univer-pg-page-tests,.univer-pg-page-contracts) #l4 td.ts:has(>#prevSemButton) { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; padding:0 0 12px; }
${P}:is(.univer-pg-page-tests,.univer-pg-page-contracts) #l4 td.ts>#prevSemButton { justify-content:flex-start; }
${P} #l4 td.ts>:is(#prevSemButton,#nextSemButton) { display:flex; align-items:center; width:100%; max-width:none; min-height:52px; margin:0; padding:8px 12px; border:1px solid var(--u-line); border-radius:12px; background:var(--u-surface); color:var(--u-text); font:500 var(--u-fs-meta)/1.3 var(--u-font); white-space:normal; }
${P} #l4 td.ts>#nextSemButton { grid-column:2; justify-content:flex-end; text-align:end; }
${P} #l4 .univer-pg-test { display:grid; grid-template-columns:auto minmax(0,1fr); gap:12px; }
${P} #l4 .univer-pg-test-body { display:flex; flex-direction:column; gap:4px; min-width:0; }
${P} #l4 .univer-pg-test[data-state=now] { border-color:var(--u-brand-line); box-shadow:inset 3px 0 0 var(--u-brand); }
${P} #l4 .univer-pg-test[data-state=now] .univer-pg-date { border-color:transparent; background:var(--u-brand-fill,var(--u-brand)); }
${P} #l4 .univer-pg-test[data-state=now] .univer-pg-date>* { color:#fff; }
${P} #l4 .univer-pg-test[data-state=now] .univer-pg-chip { background:var(--u-brand-soft); color:var(--u-brand-strong); }

/* Academic calendar: today's period is the one bright card, the semester under it is a line of dates. */
${P} #l4 .univer-pg-now { display:flex; flex-direction:column; gap:12px; padding:16px; border:1px solid var(--u-brand-line); border-radius:16px; background:var(--u-brand-soft); }
${P} #l4 .univer-pg-eyebrow { color:var(--u-brand-strong); font-size:var(--u-fs-meta); font-weight:500; line-height:1.3; }
${P} #l4 .univer-pg-now-item { display:flex; flex-direction:column; gap:4px; }
${P} #l4 .univer-pg-now-item>.univer-pg-name { font-size:var(--u-fs-section); }
${P} #l4 .univer-pg-bar { position:relative; display:block; height:6px; margin-top:4px; overflow:hidden; border-radius:3px; background:var(--u-surface); }
${P} #l4 .univer-pg-bar::after { content:''; position:absolute; inset:0 auto 0 0; width:var(--univer-pg-part); border-radius:3px; background:var(--u-brand); }
${P} #l4 .univer-pg-next { display:flex; flex-wrap:wrap; align-items:baseline; gap:2px 8px; padding-top:12px; border-top:1px solid var(--u-brand-line); color:var(--u-text); font-size:var(--u-fs-meta); line-height:1.4; }
${P} #l4 .univer-pg-next>b { color:var(--u-ink); font-weight:600; }
${P} #l4 .univer-pg-line { padding:4px 16px 12px; }
${P} #l4 .univer-pg-line-row { position:relative; display:flex; align-items:baseline; justify-content:space-between; gap:12px; padding:8px 0 8px 24px; }
${P} #l4 .univer-pg-line-row::before { content:''; position:absolute; left:3px; top:14px; width:8px; height:8px; border:2px solid var(--u-line-strong); border-radius:50%; background:var(--u-surface); z-index:1; box-sizing:content-box; }
${P} #l4 .univer-pg-line-row:not(:last-child)::after { content:''; position:absolute; left:8px; top:20px; bottom:-10px; width:2px; background:var(--u-line); }
${P} #l4 .univer-pg-line-row[data-state=past]::before { border-color:var(--u-line-strong); background:var(--u-line-strong); }
${P} #l4 .univer-pg-line-row[data-state=now]::before { border-color:var(--u-brand); background:var(--u-brand); box-shadow:0 0 0 4px var(--u-brand-soft); }
${P} #l4 .univer-pg-line-text { display:flex; flex-direction:column; min-width:0; }
${P} #l4 .univer-pg-line-text>b { color:var(--u-ink); font-size:var(--u-fs-body); font-weight:500; line-height:1.35; overflow-wrap:anywhere; }
${P} #l4 .univer-pg-line-text>span { color:var(--u-muted); font-size:var(--u-fs-caption); line-height:1.4; }
${P} #l4 .univer-pg-line-when { flex:none; color:var(--u-text); font-size:var(--u-fs-meta); line-height:1.4; font-variant-numeric:tabular-nums; white-space:nowrap; }
${P} #l4 .univer-pg-line-row[data-state=past] :is(b,.univer-pg-line-when) { color:var(--u-muted); font-weight:400; }
${P} #l4 .univer-pg-line-row[data-state=now] :is(b,.univer-pg-line-when) { color:var(--u-brand-strong); font-weight:600; }

/* Debts, FX and raising GPA: the site's own form, one card per course. */
${P} #l4 .univer-pg-flat { overflow:visible; padding:0; margin:0; border:0; border-radius:0; background:none; box-shadow:none; }
${P} #l4 form:has(table.univer-pg-orders) .univer-app-scroll-hint { display:none; }
${P} #l4 table.univer-pg-orders, ${P} #l4 table.univer-pg-orders>tbody { display:block; width:100%; min-width:0; margin:0; border:0; background:none; zoom:1; }
${P} #l4 table.univer-pg-orders>tbody>tr { display:block; margin:0 0 8px; border:0; background:none; }
${P} #l4 table.univer-pg-orders>tbody>tr.univer-pg-source { display:none; }
${P} #l4 table.univer-pg-orders>tbody>tr>:is(td,th) { display:block; width:auto; min-width:0; padding:0; border:0; background:none; text-align:start; white-space:normal; }
${P} #l4 table.univer-pg-orders>tbody>tr.univer-pg-order { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:12px 8px; align-items:start; padding:14px 16px; border:1px solid var(--u-line); border-radius:14px; background:var(--u-surface); cursor:pointer; }
${P} #l4 table.univer-pg-orders>tbody>tr.univer-pg-order:has(input[type=radio]:checked) { border-color:var(--u-brand); background:var(--u-brand-soft); box-shadow:inset 0 0 0 1px var(--u-brand); }
${P} #l4 tr.univer-pg-order>td { color:var(--u-ink); font-size:var(--u-fs-strong); font-weight:500; line-height:1.3; font-variant-numeric:tabular-nums; }
${P} #l4 tr.univer-pg-order>td::before { content:attr(data-univer-pg); display:block; margin:0 0 2px; color:var(--u-muted); font-size:var(--u-fs-caption); font-weight:400; line-height:1.3; white-space:nowrap; }
${P} #l4 tr.univer-pg-order>td:nth-child(1) { grid-area:1 / 1 / 2 / 2; z-index:1; width:24px; }
${P} #l4 tr.univer-pg-order>td:nth-child(1)::before, ${P} #l4 tr.univer-pg-order>td:nth-child(2)::before { content:none; display:none; }
${P} #l4 tr.univer-pg-order>td:nth-child(1)>input { width:22px; height:22px; margin:0; accent-color:var(--u-brand); }
${P} #l4 tr.univer-pg-order>td:nth-child(2) { grid-area:1 / 1 / 2 / 6; padding-left:36px; font-size:var(--u-fs-strong); font-weight:600; line-height:1.4; overflow-wrap:anywhere; }
${P} #l4 tr.univer-pg-order>td:is(:nth-child(8),:nth-child(10)) { display:none; }
${P} #l4 tr.univer-pg-order>td:is(:nth-child(3),:nth-child(11),:nth-child(12)) { grid-row:3; padding-top:12px; border-top:1px solid var(--u-line); align-self:stretch; }
${P} #l4 tr.univer-pg-order>td:nth-child(3) { grid-column:1 / 3; }
${P} #l4 tr.univer-pg-order>td:nth-child(11) { grid-column:3 / 4; margin-left:-8px; }
${P} #l4 tr.univer-pg-order>td:nth-child(12) { grid-column:4 / 6; margin-left:-8px; font-size:0; text-align:end; }
${P} #l4 tr.univer-pg-order>td:nth-child(12)::after { content:attr(data-univer-pg-value); color:var(--u-ink); font-size:var(--u-fs-strong); font-weight:600; line-height:1.3; white-space:nowrap; }
${P} #l4 tr.univer-pg-order>td:nth-child(3)>select { width:auto; min-width:72px; min-height:36px; margin:0; padding:4px 28px 4px 10px; }
${P} #l4 table.univer-pg-orders>tbody>tr.univer-pg-order-cost>td { font-size:0; padding:0 4px; }
${P} #l4 table.univer-pg-orders>tbody>tr.univer-pg-order-cost>td::before { content:attr(data-univer-pg); display:block; margin:0; color:var(--u-muted); font-size:var(--u-fs-meta); font-weight:400; line-height:1.45; }
${P} #l4 tr.univer-pg-order-send>td:not(:has(input)) { display:none; }
${P} #l4 tr.univer-pg-order-send input[type=submit] { width:100%; max-width:none; margin:4px 0; white-space:normal; }
${P} #l4 table.univer-pg-orders>tbody>tr.univer-pg-order-foot { display:flex; flex-wrap:wrap; gap:2px 8px; padding:0 4px; }
${P} #l4 tr.univer-pg-order-foot>.univer-pg-reads:not(#u), ${P} #l4 tr.univer-pg-order-foot>.univer-pg-reads:not(#u) b { font-size:0; line-height:0; }
${P} #l4 tr.univer-pg-order-foot>.univer-pg-reads::before { content:attr(data-univer-pg); color:var(--u-muted); font-size:var(--u-fs-meta); line-height:1.45; }
${P} #l4 tr.univer-pg-order-foot>.univer-pg-reads+.univer-pg-reads::before { content:'· ' attr(data-univer-pg); }
${P} #l4 .univer-pg-how { margin:0 0 12px; }
${P} #l4 tr.univer-pg-order>td.univer-pg-bad { color:var(--u-danger); }
${P} #l4 table.univer-pg-orders>tbody>tr.univer-pg-order-foot>:is(td,th), ${P} #l4 tr.univer-pg-order-foot b { color:var(--u-muted); font-size:var(--u-fs-meta); font-weight:400; line-height:1.45; }

/* Timetable: the site's rows and the view's parts in the order they are used. */
${P}.univer-pg-page-schedule #l4 table.mt:has(.univer-app-schedule)>tbody { display:flex; flex-direction:column; }
${P}.univer-pg-page-schedule #l4 table.mt:has(.univer-app-schedule)>tbody>tr { order:2; }
${P}.univer-pg-page-schedule #l4 table.mt:has(.univer-app-schedule)>tbody>tr.top { order:0; }
${P}.univer-pg-page-schedule #l4 table.mt:has(.univer-app-schedule)>tbody>tr:has(>td.univer-app-schedule-controls), ${P}.univer-pg-page-schedule #l4 table.mt:has(.univer-app-schedule) td.univer-app-schedule-controls { display:contents; }
${P}.univer-pg-page-schedule #l4 td.univer-app-schedule-controls>* { order:1; }
${P}.univer-pg-page-schedule #l4 td.univer-app-schedule-controls>.univer-app-schedule-export { order:3; margin:0 0 12px; }
${P}.univer-pg-page-schedule #l4 td.univer-app-schedule-controls>.univer-app-schedule-export>button { flex:1 1 0; }
${P}.univer-pg-page-schedule #l4 table.mt:has(.univer-app-schedule)>tbody>tr:has(>td>.univer-app-term-nav) { order:4; }
${P}.univer-pg-page-schedule #l4 td.univer-app-schedule-controls>.univer-pg-view { margin:0 0 12px; }
${P}.univer-pg-page-schedule #l4 .univer-app-week-nav { margin:0 0 8px; }
${P}.univer-pg-page-schedule #l4 .ct.univer-app-schedule-title { align-items:center; padding:0 0 12px; }
${P}.univer-pg-page-schedule #l4 .univer-app-schedule-title>a.univer-pg-reads { font-size:0; line-height:0; }
${P}.univer-pg-page-schedule #l4 .univer-app-schedule-title>a.univer-pg-reads::before { content:attr(data-univer-pg); color:var(--u-ink); font-size:var(--u-fs-title); font-weight:600; line-height:1.3; }
${P}.univer-pg-page-schedule #l4 .univer-app-schedule>.univer-app-schedule-mode { order:1; margin:8px 0 0; }
${P}.univer-pg-page-schedule #l4 .univer-app-schedule>.univer-app-syl-panel { order:2; margin:0; }
${P}.univer-pg-page-schedule #l4 .univer-app-schedule:not(.univer-app-schedule-detailed) :is(.univer-app-lesson .univer-app-calendar,.univer-app-syl-task:has(>.univer-app-syl-same)) { display:none; }

/* Course materials. */
${P}.univer-pg-page-materials #l4 tr.brk>td.ct { color:var(--u-text); font-size:var(--u-fs-body); font-weight:400; }
${P} #l4 table.univer-app-materials>tbody>tr.file>td.univer-pg-source { display:none; }
${P} #l4 table.univer-app-materials>tbody>tr.file>td.univer-pg-source+td::before { content:none; display:none; }
${P} #l4 table.univer-app-materials>tbody>tr.file>td.univer-pg-source+td { padding:0; }
${P} #l4 table.univer-app-materials>tbody>tr.file>td:has(>details.univer-app-material-details:not([open])) { flex:0 0 auto; margin:0 0 0 auto; }
${P} #l4 details.univer-app-material-details:not([open])>summary { min-height:36px; color:var(--u-muted); font-size:var(--u-fs-meta); font-weight:400; }
${P} #l4 details.univer-app-material-details:not([open])>summary::after { content:none; display:none; }
${P} #l4 :is(th,h4)[data-univer-fold]::after { flex:none; white-space:nowrap; word-break:normal; overflow-wrap:normal; }
${P} #l4 div:has(>a[data-univer-syllabus-link=own]):not(.univer-pg-all)>a[data-univer-syllabus-link]:not([data-univer-syllabus-link=own]) { display:none; }
${P} #l4 button.univer-pg-others { display:none; align-items:center; width:100%; min-height:44px; margin:0; padding:0 14px; border:0; border-radius:0; background:none; box-shadow:none; color:var(--u-brand); font:500 var(--u-fs-meta)/1.3 var(--u-font); text-align:start; cursor:pointer; }
${P} #l4 div:has(>a[data-univer-syllabus-link=own])>button.univer-pg-others { display:flex; }
${P} #l4 div:has(>h4[data-univer-fold=closed])>button.univer-pg-others { display:none; }
${P} #l4 .univer-app-term-value>span.univer-pg-reads { font-size:0; }
${P} #l4 .univer-app-term-value>span.univer-pg-reads::before { content:attr(data-univer-pg); font-size:var(--u-fs-meta); }
${P} #l4 table.univer-pg-one-kind tr.link>td:nth-child(3) { font-size:0; line-height:0; min-height:0; }
${P} #l4 table.univer-pg-one-kind tr.link>td:nth-child(2) { grid-row:1 / 3; align-self:center; }
${P} #l4 table.univer-pg-one-kind tr.link>td:nth-child(3)::before { content:none; display:none; }

/* Study plan. */
${P} #l4 .univer-pg-lead { display:flex; flex-direction:column; gap:4px; padding:0 4px; }
${P}.univer-pg-page-plan #l4 .univer-pg-view { margin:0 0 8px; }
${P} #l4 table.univer-pg-plan { margin:0 0 8px; border:1px solid var(--u-line); border-radius:14px; background:var(--u-surface); overflow:hidden; }
${P} #l4 table.univer-pg-shut>tbody>tr:not(:first-child) { display:none; }
${P} #l4 table.univer-pg-plan>tbody>tr.top>td.univer-pg-sem-head { padding:0; font-size:0; line-height:0; }
${P} #l4 button.univer-pg-sem { flex-wrap:nowrap; }
${P} #l4 .univer-pg-fold-title[data-now]::after { content:attr(data-now); display:inline-flex; align-items:center; min-height:22px; padding:0 8px; border-radius:6px; background:var(--u-brand-soft); color:var(--u-brand-strong); font-size:var(--u-fs-caption); font-weight:500; line-height:1.2; }
${P} #l4 button.univer-pg-sem>.univer-pg-fold-title { display:flex; flex-wrap:wrap; align-items:center; gap:4px 8px; }
${P} #l4 table.univer-pg-plan>tbody>tr>td { padding:0; }
${P} #l4 table.univer-pg-plan :is(div.inner,.univer-app-table-scroll) { margin:0; padding:0; border:0; border-radius:0; background:none; box-shadow:none; overflow:visible; }
${P} #l4 table.univer-pg-plan table.inner, ${P} #l4 table.univer-pg-plan table.inner>tbody { display:block; margin:0; }
${P} #l4 table.univer-pg-plan tr.univer-app-card-section { display:block; margin:0; padding:0; border:0; background:none; }
${P} #l4 table.univer-pg-plan td.univer-pg-module { display:block; padding:14px 16px 4px; border:0; border-top:1px solid var(--u-line); background:none; font-size:0; line-height:0; text-align:start; }
${P} #l4 table.univer-pg-plan td.univer-pg-module::before { content:attr(data-univer-pg); display:block; color:var(--u-muted); font-size:var(--u-fs-meta); font-weight:500; line-height:1.4; }
${P} #l4 table.univer-pg-plan tr.univer-pg-short { display:block; margin:0; padding:8px 16px; border:0; border-radius:0; background:none; box-shadow:none; }
${P} #l4 table.univer-pg-plan tr.univer-pg-short>td:not(:nth-child(2)):not(#u) { display:none; }
${P} #l4 table.univer-pg-plan tr.univer-pg-short>td:nth-child(2) { display:block; padding:0; color:var(--u-ink); font-size:var(--u-fs-body); font-weight:500; line-height:1.4; }
${P} #l4 table.univer-pg-plan tr:last-child.univer-pg-short { padding-bottom:16px; }
${P} #l4 .univer-pg-course { display:block; margin-top:2px; color:var(--u-muted); font-size:var(--u-fs-meta); font-weight:400; line-height:1.4; }

/* Pages with little on them: what is missing, in one card. */
${P} #l4 td.tt:has(>.univer-pg-view>.univer-pg-empty) { padding:0; border:0; background:none; }
${P} #l4 a.up-doc-link.univer-pg-reads { font-size:0; }
${P} #l4 a.up-doc-link.univer-pg-reads::before { content:attr(data-univer-pg); font-size:var(--u-fs-meta); }
${P}.univer-pg-page-practice #l4 td.center:has(>form) { display:flex; flex-direction:column; }
${P}.univer-pg-page-practice #l4 td.center>form { order:2; margin-inline:0; }
${P}.univer-pg-page-practice #l4 td.center>.univer-app-table-scroll { margin:0; padding:0; border:0; border-radius:0; background:none; box-shadow:none; }
${P}.univer-pg-page-practice #l4 td.center>.univer-app-table-scroll>table>tbody>tr>td { padding:0; border:0; background:none; }
${P}.univer-pg-page-practice #l4 td.center>.univer-app-table-scroll table.mt>tbody>tr.top>td { padding-inline:0; text-align:start; }
${P}.univer-pg-page-practice #l4 .univer-app-term-nav { margin:0 0 12px; }
${P}.univer-pg-page-practice #l4 .univer-app-table-scroll table.mt>tbody>tr>td { padding:0; }
${P}.univer-pg-page-practice #l4 .univer-pg-view { margin:0; }
${P}.univer-pg-page-practice #l4 form table.mt>tbody>tr>td { padding-inline:0; }
${P}.univer-pg-page-practice #l4 form .up-doc { margin-inline:0; }
${P}.univer-pg-page-practice #l4 td.ts:has(>.univer-app-term-nav) { display:block; padding:0; line-height:0; }
${P}:is(.univer-pg-page-surveys,.univer-pg-page-advisor) #l4 table.mt:has(td.up-note)>tbody { display:flex; flex-direction:column; }
${P}.univer-pg-page-surveys #l4 table.mt>tbody>tr:has(>td.up-note) { order:2; margin-top:16px; }
${P}.univer-pg-page-surveys.univer-pg-none #l4 td.up-note>.univer-scr-scale { display:none; }
${P} #l4 table.univer-pg-after>tbody>tr.univer-pg-last { order:2; margin-top:16px; }
${P} #l4 #users>ul:has(>.univer-pg-reads) { margin:0; padding:0; }
${P} #l4 #users b.univer-pg-reads { font-size:0; }
${P} #l4 #users b.univer-pg-reads::before { content:attr(data-univer-pg); color:var(--u-muted); font-size:var(--u-fs-meta); font-weight:400; line-height:1.45; }
${P}.univer-pg-page-messages #l4 textarea { background-image:none; box-shadow:none; }

/* Documents and questions: a list, not cards a screen apart. */
${P}.univer-pg-page-papers #l4 td.tt:has(>details) { padding:0; }
${P}.univer-pg-page-papers #l4 td.tt>details { margin:0 0 8px; }

/* The ministry's news: the date over the title, the text as wide as the card. */
${P} #l4 table.up-mon tr.univer-pg-release { display:block; }
${P} #l4 table.up-mon tr.univer-pg-release>td.univer-pg-reads { width:auto; margin:0 0 6px; }
${P} #l4 table.up-mon tr.univer-pg-release>td.univer-pg-reads>* { display:none; }
${P} #l4 table.up-mon tr.univer-pg-release>td.univer-pg-reads::before { content:attr(data-univer-pg); display:block; width:auto; color:var(--u-muted); font-size:var(--u-fs-meta); font-weight:400; line-height:1.4; }

/* The letters under a task. */
/* Lists the student only reads: the name, its state, one line of details, the rest under them. */
${P} #l4 table.univer-pg-recs, ${P} #l4 table.univer-pg-recs>tbody { display:block; width:100%; min-width:0; margin:0; border:0; background:none; box-shadow:none; zoom:1; }
${P} #l4 table.univer-pg-recs>thead, ${P} #l4 table.univer-pg-recs tr.univer-pg-source { display:none; }
${P} #l4 table.univer-pg-recs>tbody>tr:not(.univer-pg-source,.univer-pg-rec), ${P} #l4 table.univer-pg-recs>tbody>tr:not(.univer-pg-rec)>:is(td,th) { display:block; width:100%; margin:0; padding:0; border:0; background:none; box-shadow:none; }
${P} #l4 table.univer-pg-recs>tbody>tr.univer-app-card-section>th { padding:12px 0 8px; color:var(--u-ink); font-size:var(--u-fs-section); font-weight:600; line-height:1.3; text-align:start; }
${P} #l4 table.univer-pg-recs .univer-pg-rec { position:relative; display:flex; flex-flow:row wrap; align-items:flex-start; gap:6px 8px; box-sizing:border-box; width:100%; margin:0 0 8px; padding:14px 16px; border:1px solid var(--u-line); border-radius:14px; background:var(--u-surface); box-shadow:none; }
${P} #l4 table.univer-pg-recs .univer-pg-rec>* { display:block; flex:0 1 auto; order:3; width:auto; min-width:0; max-width:100%; min-height:0; margin:0; padding:0; border:0; background:none; box-shadow:none; color:var(--u-muted); font-size:var(--u-fs-meta); font-weight:400; line-height:1.45; text-align:start; white-space:normal; overflow-wrap:anywhere; }
${P} #l4 table.univer-pg-recs .univer-pg-rec>.univer-pg-source { display:none; }
/* The details start on their own line, however short the name is. */
${P} #l4 table.univer-pg-recs .univer-pg-rec::before { content:''; display:block; flex:0 0 100%; order:2; height:0; margin:0 0 -6px; }
${P} #l4 table.univer-pg-recs .univer-pg-rec>*::before, ${P} #l4 table.univer-pg-recs .univer-pg-rec>*::after { content:none; display:none; }
${P} #l4 table.univer-pg-recs .univer-pg-rec>.univer-pg-rec-title { flex:1 1 0; order:1; min-width:58%; color:var(--u-ink); font-size:var(--u-fs-strong); font-weight:600; line-height:1.35; }
${P} #l4 table.univer-pg-recs .univer-pg-rec-title>a:not(.rt) { display:inline; min-height:0; padding:0; border:0; background:none; color:var(--u-brand); font:inherit; text-decoration:none; }
${P} #l4 table.univer-pg-recs .univer-pg-rec-whole .univer-pg-rec-title>a::after { content:''; position:absolute; inset:0; border-radius:14px; }
${P} #l4 table.univer-pg-recs .univer-pg-rec>.univer-pg-rec-state { display:inline-flex; order:1; align-items:center; min-height:24px; padding:0 8px; border-radius:6px; background:var(--u-brand-soft); color:var(--u-brand-strong); font-size:var(--u-fs-caption); font-weight:500; line-height:1.2; }
${P} #l4 table.univer-pg-recs .univer-pg-rec>.univer-pg-rec-state[data-univer-pg-tone=done] { background:var(--u-teal-soft); color:var(--u-teal); }
${P} #l4 table.univer-pg-recs .univer-pg-rec>.univer-pg-rec-state[data-univer-pg-tone=fail] { background:var(--u-danger-soft); color:var(--u-danger); }
${P} #l4 table.univer-pg-recs .univer-pg-rec>.univer-pg-rec-text { flex-basis:100%; color:var(--u-text); }
${P} #l4 table.univer-pg-recs .univer-pg-rec>.univer-pg-rec-fact { flex-basis:100%; order:4; color:var(--u-text); }
${P} #l4 table.univer-pg-recs .univer-pg-rec>:is(.univer-pg-rec-meta,.univer-pg-rec-fact):not([data-univer-pg=""])::before { content:attr(data-univer-pg) ' '; display:inline; color:var(--u-muted); font-size:var(--u-fs-meta); font-weight:400; }
${P} #l4 table.univer-pg-recs .univer-pg-rec>[data-univer-pg-value] { font-size:0; }
${P} #l4 table.univer-pg-recs .univer-pg-rec>[data-univer-pg-value]::after { content:attr(data-univer-pg-value); display:inline; font-size:var(--u-fs-meta); }
${P} #l4 table.univer-pg-recs .univer-pg-rec>.univer-pg-rec-state[data-univer-pg-value]::after { font-size:var(--u-fs-caption); }
${P} #l4 table.univer-pg-recs .univer-pg-rec>.univer-pg-rec-act { flex-basis:100%; order:5; }
${P} #l4 table.univer-pg-recs .univer-pg-rec>:is(.univer-pg-rec-act,.univer-pg-rec-fact) a { display:inline-flex; align-items:center; min-height:44px; margin:2px 0 0; padding:0 16px; border:1px solid var(--u-brand-line); border-radius:10px; background:var(--u-surface); color:var(--u-brand); font-size:var(--u-fs-meta); font-weight:500; text-decoration:none; }
/* A survey: one button across the card's foot, whichever cell holds it. */
${P} #l4 table.univer-pg-recs .univer-pg-rec-opens { padding-bottom:70px; }
${P} #l4 table.univer-pg-recs .univer-pg-rec>.univer-pg-rec-bare { display:contents; }
${P} #l4 table.univer-pg-recs .univer-pg-rec-opens :is(a.rt,.up-open-row) { position:absolute; inset:auto 16px 14px; display:flex; float:none; align-items:center; justify-content:center; box-sizing:border-box; width:auto; min-height:44px; margin:0; padding:0 16px; border:0; border-radius:10px; background:var(--u-brand-fill,var(--u-brand)); color:#fff; font:600 var(--u-fs-body)/1.2 var(--u-font); text-decoration:none; }
${P} #l4 table.univer-pg-recs .univer-pg-rec-opens:has(a.rt) .up-open-row { display:none; }
${P} #l4 table.univer-pg-recs .univer-pg-rec-meta>p { display:inline; margin:0 0 0 4px; font:inherit; }
/* A row the site's own filter hides stays hidden. */
${P} #l4 table.univer-pg-recs>tbody>tr:is([style*="display: none"],[style*="display:none"]) { display:none; }
/* The mail boxes scroll with the page, not inside it. */
${P}.univer-pg-page-messages #l4 :is(#inbox,#outbox) { height:auto; max-height:none; overflow:visible; }
${P} #l4 .univer-pg-letters-box { overflow:visible; padding:0; border:0; background:none; box-shadow:none; }
${P} #l4 table.univer-pg-letters, ${P} #l4 table.univer-pg-letters>tbody { display:block; width:100%; min-width:0; border:0; background:none; zoom:1; }
${P} #l4 table.univer-pg-letters>tbody>tr.message { display:block; margin:0 0 8px; padding:14px 16px; border:1px solid var(--u-line); border-radius:14px; background:var(--u-surface); }
${P} #l4 table.univer-pg-letters>tbody>tr.message:is([style*="display: none"],[style*="display:none"]) { display:none; }
${P} #l4 table.univer-pg-letters>tbody>tr.message[data-univer-pg-from=student] { border-color:var(--u-brand-line); background:var(--u-brand-soft); }
${P} #l4 table.univer-pg-letters>tbody>tr.message>td { display:block; width:auto; min-width:0; max-width:none; padding:0; border:0; background:none; color:var(--u-text); font-size:var(--u-fs-body); font-weight:400; line-height:1.5; text-align:start; white-space:normal; }
${P} #l4 table.univer-pg-letters>tbody>tr.message>td:empty { display:none; }
${P} #l4 table.univer-pg-letters>tbody>tr.message>td::before, ${P} #l4 table.univer-pg-letters .inf .date.univer-pg-reads+br { content:none; display:none; }
${P} #l4 table.univer-pg-letters>tbody>tr.message br:has(+.date) { display:none; }
${P} #l4 table.univer-pg-letters>tbody>tr.message>td+td:not(:empty) { margin-top:8px; }
${P} #l4 table.univer-pg-letters .inf { width:auto; margin:0; padding:0; border:0; background:none; box-shadow:none; color:var(--u-text); font-size:var(--u-fs-meta); line-height:1.5; }
${P} #l4 table.univer-pg-letters .inf>:is(div,span):empty { display:none; }
${P} #l4 table.univer-pg-letters .inf :is(i,.capt,.date) { color:inherit; font-size:inherit; font-style:normal; font-weight:400; }
${P} #l4 table.univer-pg-letters .inf .capt { color:var(--u-muted); }
${P} #l4 table.univer-pg-letters .inf i { color:var(--u-ink); font-weight:500; }
${P} #l4 table.univer-pg-letters .inf .date.univer-pg-reads { display:block; font-size:0; }
${P} #l4 table.univer-pg-letters .inf .date.univer-pg-reads::before { content:attr(data-univer-pg); color:var(--u-muted); font-size:var(--u-fs-meta); }
${P} #l4 table.univer-pg-letters .inf list { display:block; margin:6px 0 0; padding:0; }
${P} #l4 table.univer-pg-letters .inf list>li { display:block; margin:0; padding:0; list-style:none; }
${P} #l4 table.univer-pg-letters .inf list>li>a { display:flex; align-items:center; min-height:44px; margin:4px 0 0; padding:8px 12px; border:1px solid var(--u-line); border-radius:10px; background:var(--u-surface); color:var(--u-brand); font-size:var(--u-fs-meta); font-weight:500; line-height:1.4; overflow-wrap:anywhere; text-decoration:none; }

/* The site's title in other words, after the icon the layout may put first. */
${P} #l4 td.univer-pg-reads-end, ${P} #l4 td.univer-pg-reads-end>a { font-size:0; line-height:0; }
${P} #l4 td.univer-pg-reads-end::after { content:attr(data-univer-pg); color:var(--u-ink); font-size:var(--u-fs-title); font-weight:600; line-height:1.3; }
${P} #l4 :is(td.univer-pg-reads-end:has(>.univer-app-link-icon),tr.brk>td.univer-pg-reads-end)::after { font-size:var(--u-fs-section); }
${P} #l4 :is(input,button).univer-pg-primary { width:100%; min-height:48px; margin:0; padding:0 20px; border:0; border-radius:12px; background:var(--u-brand-fill,var(--u-brand)); box-shadow:none; color:#fff; font:600 var(--u-fs-body)/1.2 var(--u-font); }
${P} #l4 td.univer-app-panel-head.univer-pg-reads-end::after { margin-inline-start:-12px; }
${P} :is(.univer-pg-source,.univer-pg-stray) { display:none; }

/* The student's record. */
${P}.univer-pg-page-profile #l4 .univer-pg-view { margin:16px 0; }
${P} #l4 .univer-pg-person { display:grid; grid-template-columns:auto minmax(0,1fr); gap:12px 16px; padding:16px; }
${P} #l4 .univer-pg-photo { display:block; width:72px; height:96px; margin:0; border:0; border-radius:12px; object-fit:cover; background:var(--u-surface-2); }
${P} #l4 .univer-pg-person-text { display:flex; flex-direction:column; justify-content:center; gap:4px; min-width:0; }
${P} #l4 .univer-pg-person:not(:has(.univer-pg-photo))>.univer-pg-person-text { grid-column:1 / -1; }
${P} #l4 .univer-pg-person-text>.univer-pg-name { font-size:var(--u-fs-section); }
${P} #l4 .univer-pg-person>:is(.univer-pg-facts,.univer-pg-action) { grid-column:1 / -1; }
${P} #l4 .univer-pg-person>.univer-pg-facts { padding:0; border-top:1px solid var(--u-line); }
${P} #l4 .univer-pg-person>.univer-pg-action { margin:0; }
${P} #l4 .univer-pg-missing { padding:10px 16px 14px; border-top:1px solid var(--u-line); }

/* Personal data and password: the site's forms. */
${P} #l4 .univer-pg-rules-box { overflow:visible; margin:12px 0 0; padding:0; border:0; background:none; }
${P} #l4 table.univer-pg-rules, ${P} #l4 table.univer-pg-rules>tbody { display:block; width:100%; border:0; background:none; zoom:1; }
${P} #l4 table.univer-pg-rules>tbody>tr { display:flex; flex-direction:column-reverse; gap:12px; border:0; background:none; }
${P} #l4 table.univer-pg-rules>tbody>tr>td { display:block; width:auto; padding:0; border:0; background:none; color:var(--u-text); font-size:var(--u-fs-meta); font-weight:400; line-height:1.5; text-align:start; }
${P} #l4 table.univer-pg-rules td b { color:var(--u-ink); font-weight:500; }
${P} #l4 table.univer-pg-rules td i { font-style:normal; color:var(--u-muted); }
${P} #l4 table.univer-pg-rules img { display:block; width:132px; height:auto; border-radius:12px; }
${P} #l4 :is(table.univer-pg-rules ol,.univer-pg-help ul) { margin:12px 0; padding:0 0 0 24px; list-style-position:outside; }
${P} #l4 table.univer-pg-rules ol>li { list-style:decimal outside; }
${P} #l4 .univer-pg-help ul>li { list-style:disc outside; }
${P} #l4 .univer-pg-help ul:not(:has(li)) { display:none; }
${P} #l4 :is(table.univer-pg-rules ol,.univer-pg-help ul)>li { display:list-item; margin:0 0 6px; padding:0; color:var(--u-text); font-size:var(--u-fs-meta); font-weight:400; line-height:1.5; }
${P} #l4 .univer-pg-help { color:var(--u-text); font-size:var(--u-fs-meta); line-height:1.5; }
${P} #l4 .univer-pg-help b { color:var(--u-ink); font-weight:600; }
${P}.univer-pg-page-password #inf2 td.center { background:none; }
${P}.univer-pg-page-password .links .univer-app-table-scroll { margin:0; border:0; background:none; box-shadow:none; }
${P}.univer-pg-page-password .links td { height:auto; padding:0; }
${P}.univer-pg-page-password .links .sociallink-div { padding:0; }
${P}.univer-pg-page-password .links a.sociallink { display:inline-flex; align-items:center; gap:8px; min-height:44px; padding:0 12px; font-size:var(--u-fs-meta); }
${P} #l4 label.univer-pg-reads { font-size:0; line-height:0; }
${P} #l4 label.univer-pg-reads::before { content:attr(data-univer-pg); color:var(--u-text); font-size:var(--u-fs-meta); font-weight:500; line-height:1.4; }

/* Services and requests. */
${P} #l4 .univer-app-table-scroll:has(>table.univer-pg-services) { overflow:visible; padding:0; border:0; background:none; }
${P} #l4 table.univer-pg-services, ${P} #l4 table.univer-pg-services>tbody { display:block; margin:0; }
${P} #l4 table.univer-pg-services>tbody>tr { position:relative; display:flex; align-items:center; gap:12px; min-height:52px; margin:0; padding:10px 0; border:0; border-radius:0; background:none; box-shadow:none; }
${P} #l4 table.univer-pg-services>tbody>tr:not(:first-child) { border-top:1px solid var(--u-line); }
${P} #l4 table.univer-pg-services>tbody>tr.univer-app-service-hidden { display:none; }
${P} #l4 table.univer-pg-services>tbody>tr>td { display:block; padding:0; border:0; background:none; }
${P} #l4 table.univer-pg-services>tbody>tr>td::before { content:none; display:none; }
${P} #l4 table.univer-pg-services>tbody>tr>td:first-child { display:none; }
${P} #l4 table.univer-pg-services>tbody>tr>td:nth-child(2) { flex:1 1 auto; min-width:0; color:var(--u-ink); font-size:var(--u-fs-body); font-weight:400; line-height:1.4; }
${P} #l4 table.univer-pg-services>tbody>tr>td:nth-child(3) { flex:none; position:static; width:18px; }
${P} #l4 table.univer-pg-services a.univer-app-action-link { position:absolute; inset:0 -8px; display:block; width:auto; max-width:none; min-height:0; margin:0; padding:0; border:0; border-radius:10px; background:none; font-size:0; }
${P} #l4 table.univer-pg-services a.univer-app-action-link::after { content:''; position:absolute; right:8px; top:50%; width:18px; height:18px; margin-top:-9px; background:var(--u-muted); ${mask(forward)}; }
${P} #l4 .univer-pg-open-rows { border:0; margin:0 -16px; }
${P} #l4 .univer-pg-chip[data-tone=done] { background:var(--u-teal-soft); color:var(--u-teal); }
${P} #l4 .univer-pg-chip[data-tone=wait] { background:var(--u-brand-soft); color:var(--u-brand-strong); }
${P} #l4 .univer-pg-chip[data-tone=fail] { background:var(--u-danger-soft); color:var(--u-danger); }
${P} #l4 .univer-pg-row-link>.univer-pg-chip { align-self:center; flex:none; }
${P} #l4 .univer-pg-status { display:flex; flex-direction:column; gap:12px; padding:16px; }
${P} #l4 .univer-pg-status-line { display:flex; flex-wrap:wrap; align-items:center; gap:8px 12px; }
${P} #l4 .univer-pg-status-line>.univer-pg-chip { align-self:center; min-height:28px; padding:0 10px; font-size:var(--u-fs-meta); }
${P} #l4 .univer-pg-status>.univer-pg-action { align-self:stretch; margin:0; text-align:center; overflow-wrap:anywhere; }
${P} #l4 .univer-pg-line-row[data-tone=fail]::before { border-color:var(--u-danger); background:var(--u-danger); }
${P}.univer-pg-page-request #l4 .univer-pg-line-row[data-state=past] b { color:var(--u-ink); }
${P} #l4 .univer-pg-blocks-box { overflow:visible; margin:0; padding:0; border:0; border-radius:0; background:none; box-shadow:none; }
${P} #l4 .univer-app-scroll-hint:has(+.univer-pg-blocks-box) { display:none; }
${P} #l4 table.univer-pg-blocks, ${P} #l4 table.univer-pg-blocks>tbody { display:block; width:100%; min-width:0; margin:0; border:0; background:none; zoom:1; }
${P} #l4 table.univer-pg-blocks>tbody>tr { display:block; margin:0 0 12px; padding:16px; border:1px solid var(--u-line); border-radius:14px; background:var(--u-surface); }
${P} #l4 table.univer-pg-blocks>tbody>tr>td { display:block; width:auto; min-width:0; padding:0; border:0; background:none; text-align:start; white-space:normal; }
${P} #l4 table.univer-pg-blocks>tbody>tr>td.univer-pg-source { display:none; }
${P} #l4 table.univer-pg-blocks td.blockTd1 { margin:0 0 10px; }
${P} #l4 table.univer-pg-blocks td.blockTd1 b { color:var(--u-ink); font-size:var(--u-fs-strong); font-weight:600; line-height:1.35; }
${P} #l4 table.univer-pg-blocks .field { width:auto; margin:0; padding:6px 0; color:var(--u-ink); font-size:var(--u-fs-body); line-height:1.45; overflow-wrap:anywhere; }
${P} #l4 table.univer-pg-blocks .field:empty { display:none; }
${P} #l4 table.univer-pg-blocks :is(.field,.field>div)>b { color:var(--u-muted); font-size:var(--u-fs-meta); font-weight:400; }
${P} #l4 table.univer-pg-blocks .field a { display:inline-block; padding:6px 0; }
${P} #l4 table.univer-pg-blocks .field a b { font-weight:500; }
${P} #l4 table.univer-pg-blocks :is(.field,.field>div)>label:has(>input:is([type=checkbox],[type=radio])) { display:grid; grid-template-columns:22px minmax(0,1fr); gap:12px; align-items:start; min-height:44px; color:var(--u-text); font-size:var(--u-fs-meta); font-weight:400; line-height:1.45; }
${P} #l4 table.univer-pg-blocks :is(.field,.field>div)>label:is(.univer-pg-choice,:has(>input:is([type=checkbox],[type=radio]))) { box-sizing:border-box; min-height:0; margin:0; padding:11px 0; }
${P} #l4 table.univer-pg-blocks label:is(.univer-pg-choice,:has(>input:is([type=checkbox],[type=radio])))+br { display:none; }
${P} #l4 table.univer-pg-blocks :is(.field,.field>div)>label>input:is([type=checkbox],[type=radio]) { width:22px; height:22px; margin:0; accent-color:var(--u-brand); }
${P} #l4 table.univer-pg-blocks .field :is(input.longInput,input[type=text],textarea,select) { box-sizing:border-box; width:100%; max-width:100%; min-height:48px; margin:4px 0; }
${P} #l4 table.univer-pg-blocks .field textarea { height:auto; min-height:76px; field-sizing:content; }
${P} #l4 table.univer-pg-blocks label b { color:inherit; font-size:inherit; font-weight:400; }
${P} #l4 table.univer-pg-blocks .field input[type=file] { box-sizing:border-box; width:100%; max-width:100%; margin:6px 0 0; }
${P} #l4 table.univer-pg-blocks .dmsFileActions { display:flex; flex-wrap:wrap; gap:8px; margin:6px 0; }
${P} #l4 table.univer-pg-blocks a.dmsFileButton { display:inline-flex; align-items:center; min-height:44px; box-sizing:border-box; margin:0; padding:0 14px; border:1px solid var(--u-brand-line); border-radius:10px; background:var(--u-surface); color:var(--u-brand); font-size:var(--u-fs-meta); font-weight:500; }
${P} #l4 table.univer-pg-blocks .dmsFileHint { margin:0 0 4px; color:var(--u-muted); font-size:var(--u-fs-meta); line-height:1.4; }
${P} #l4 form#form1>.title { margin:0 0 12px; padding:0; color:var(--u-ink); font-size:var(--u-fs-section); font-weight:600; text-align:start; }

@media (prefers-reduced-motion:no-preference) {
${M} #l4 .univer-pg-primary { transition:transform var(--u-release) var(--u-ease-out); }
${M} #l4 .univer-pg-primary:active { transform:scale(.98); transition-duration:var(--u-press); }
${M} #l4 table.univer-pg-services a.univer-app-action-link { transition:background-color 160ms var(--u-ease-out); }
${M} #l4 table.univer-pg-services a.univer-app-action-link:active { background:color-mix(in srgb,var(--u-brand) 8%,transparent); }
}

@media (prefers-reduced-motion:no-preference) {
${M} #l4 button:is(.univer-pg-fold-head,.univer-pg-sem)::after { transition:transform 220ms var(--u-ease-out); }
${M} #l4 :is(a.univer-pg-action,a.univer-pg-row-link,button.univer-pg-fold-head,button.univer-pg-sem,tr.univer-pg-order,.univer-pg-rec:has(.univer-pg-rec-title>a)) { transition:transform var(--u-release) var(--u-ease-out),background-color 160ms var(--u-ease-out),border-color 160ms var(--u-ease-out); }
${M} #l4 a.univer-pg-action:active { transform:scale(.97); transition-duration:var(--u-press); }
${M} #l4 tr.univer-pg-order:active { transform:scale(.99); transition-duration:var(--u-press); }
${M} #l4 :is(a.univer-pg-row-link,button.univer-pg-fold-head,button.univer-pg-sem,.univer-pg-rec:has(.univer-pg-rec-title>a)):active { background:var(--u-surface-2); }
}
}
`);
    }

    // Site nodes an AJAX update took out give their marks back; views and listeners on them go.
    function prune() {
        Object.keys(views).forEach(function (name) { if (!views[name].node.isConnected) forget(name); });
        added.slice().forEach(function (node) { if (!node.isConnected) drop(node); });
        heard = heard.filter(function (l) { if (l[0].isConnected) return true; l[0].removeEventListener(l[1], l[2]); return false; });
        attributes = attributes.filter(function (a) { if (a[0].isConnected) return true; restore(a); return false; });
        classes.forEach(function (set, node) {
            if (node.isConnected) return;
            set.forEach(function (name) { node.classList.remove(name); });
            if (!node.getAttribute('class')) node.removeAttribute('class');
            classes.delete(node);
        });
        wrapped = wrapped.filter(function (box) { if (box.isConnected) return true; unwrap(box); return false; });
        labels.forEach(function (_, node) { if (!node.isConnected) { unlabel(node); labels.delete(node); } });
    }
    function unlabel(node) { node.removeAttribute('data-univer-pg'); node.removeAttribute('data-univer-pg-value'); }
    function apply(lang) {
        language = lang || 'ru';
        if (document.readyState === 'loading' || !document.body || !capable) return;
        var path = location.pathname, route = ROUTES.find(function (r) { return r[0].test(path); }), root = document.documentElement;
        if (!route || !root.classList.contains('univer-mobile')) { release(); return; }
        if (page && page !== route[1]) release();
        if (!style || !style.isConnected) {
            style = document.createElement('style'); style.id = 'univer-pages-style'; style.textContent = css();
            // After the screens' sheet when it is there, else first: the first declared layer wins among !important rules.
            var head = document.head || root, first = document.getElementById('univer-screens-style');
            head.insertBefore(style, first && first.parentNode === head ? first.nextSibling : head.firstChild);
        }
        page = route[1]; mark(root, 'univer-pg'); mark(root, 'univer-pg-page-' + page);
        prune();
        route[2]();
    }
    function release() {
        Object.keys(views).forEach(forget);
        wrapped.reverse().forEach(unwrap); wrapped = [];
        heard.forEach(function (l) { l[0].removeEventListener(l[1], l[2]); }); heard = [];
        added.forEach(function (node) { ui()?.stop(node); node.remove(); }); added = [];
        attributes.forEach(restore); attributes = [];
        blanks.forEach(function (b) { if (!b[0].value && b[1]) b[0].value = b[1]; }); blanks = [];
        labels.forEach(function (_, node) { unlabel(node); }); labels.clear();
        classes.forEach(function (set, node) { set.forEach(function (name) { node.classList.remove(name); }); if (!node.getAttribute('class')) node.removeAttribute('class'); });
        classes.clear(); style?.remove(); style = null; page = '';
    }
    window.__univerPagesV1 = {apply:apply, release:release};
})();
