/* Wide tables on a phone: a wider table is drawn smaller to fit the screen (down to MIN_FIT, past that it scrolls), two
   fingers zoom it in place, and a clearly shrunk one gets an "Expand" icon in its corner, which moves the same node
   (links, sorting, handlers kept) into a zoomable full-screen view and back. DOM changes go through mutate(). */
(function () {
    'use strict';
    if (location.origin !== 'https://univer.kaznu.kz' || window.__univerTablesV1) return;
    // A table fitted below SHRUNK offers the full-screen view; in place, fingers zoom it from its fit up to PAGE_MAX.
    var MIN_FIT = 0.4, SHRUNK = 0.8, PAGE_MAX = 3, MIN_ZOOM = 0.25, MAX_ZOOM = 4;
    var clean = window.__univerDomV1.clean, language = 'ru', viewer = null, fitted = new Map(), fits = new Map(), chosen = new Map(), pinchBoxes = new Set(), pinch = null, tap = null, lastTap = null, leaving = null;
    var SKIP = '.univer-app-cards,.univer-app-courses,.univer-app-materials,.univer-app-document-layout,.univer-app-pairs,.univer-app-nav-table';
    function labels() {
        return language === 'en' ? {expand:'Expand', close:'Close', bigger:'Zoom in', smaller:'Zoom out', fit:'Fit width', table:'Table', zoom:'Zoom'} :
            language === 'kz' ? {expand:'Ашу', close:'Жабу', bigger:'Үлкейту', smaller:'Кішірейту', fit:'Ені бойынша', table:'Кесте', zoom:'Масштаб'} :
            {expand:'Развернуть', close:'Закрыть', bigger:'Крупнее', smaller:'Мельче', fit:'По ширине', table:'Таблица', zoom:'Масштаб'};
    }
    function mutate(action) {
        if (window.__univerMobileV1) window.__univerMobileV1.mutate(action); else action();
    }
    function boxTable(box) {
        var table = box.firstElementChild;
        return table && table.tagName === 'TABLE' && !table.matches(SKIP) ? table : null;
    }
    // Called inside the adapter's pass (observer paused): each box is measured at the table's own size, then fitted.
    // All fits are undone first, then every box is measured, then the new fits are written: one layout for the page
    // instead of one per table. The adapter passes its [afterLayout], so the measuring joins the pass's single read.
    function fit(afterLayout) {
        var boxes = [];
        document.querySelectorAll('.univer-app-table-scroll').forEach(function (box) {
            if (box.closest('.univer-app-table-viewer')) return;
            var table = boxTable(box);
            if (!table) return;
            if (fitted.has(table)) { table.style.zoom = fitted.get(table); fitted.delete(table); table.classList.remove('univer-app-table-fitted'); }
            if (!table.querySelector('input:not([type=hidden]),select,textarea,button')) boxes.push({box:box, table:table});
        });
        fitted.forEach(function (zoom, table) {
            if (!table.isConnected) { fitted.delete(table); fits.delete(table); chosen.delete(table); }
        });
        pinchBoxes.forEach(function (box) {
            if (box.isConnected) return;
            box.removeEventListener('touchstart', pagePinchStart); box.removeEventListener('touchmove', pagePinchMove);
            box.removeEventListener('touchend', pagePinchEnd); box.removeEventListener('touchcancel', pagePinchEnd);
            pinchBoxes.delete(box);
        });
        (afterLayout || function (read, write) { write(read()); })(function () {
            return boxes.map(function (item) { return item.box.getClientRects().length ? item.box.clientWidth / item.box.scrollWidth : 1; });
        }, function (ratios) {
            boxes.forEach(function (item, i) {
                if (!(ratios[i] < 1) || !item.table.isConnected) { fits.delete(item.table); chosen.delete(item.table); return; }
                var ratio = Math.max(MIN_FIT, Math.floor(ratios[i] * 1000) / 1000);
                fitted.set(item.table, item.table.style.zoom); fits.set(item.table, ratio);
                // A zoom the student pinched stays through later passes.
                var zoom = chosen.has(item.table) ? Math.max(ratio, chosen.get(item.table)) : ratio;
                item.table.style.zoom = String(zoom);
                item.table.classList.add('univer-app-table-fitted');
                pinchable(item.box);
            });
        });
    }
    // Two fingers on a fitted table zoom it in place, between its fit and PAGE_MAX, around the point between them.
    function pinchable(box) {
        if (pinchBoxes.has(box)) return;
        pinchBoxes.add(box);
        box.addEventListener('touchstart', pagePinchStart, {passive:false});
        box.addEventListener('touchmove', pagePinchMove, {passive:false});
        box.addEventListener('touchend', pagePinchEnd);
        box.addEventListener('touchcancel', pagePinchEnd);
    }
    // A double tap on a fitted table opens it full screen. Taps on the site's own controls, links and handlers are theirs.
    var OWN_TAP = 'a,button,input,select,textarea,label,summary,[onclick],[ondblclick],[role=button]';
    function pageTapEnd(event) {
        var box = event.currentTarget, start = tap, touch = event.changedTouches[0];
        tap = null;
        if (!start || start.box !== box || event.touches.length || !touch || viewer) { lastTap = null; return; }
        var now = Date.now(), x = touch.clientX, y = touch.clientY;
        if (now - start.time > 300 || Math.hypot(x - start.x, y - start.y) > 10 || event.target.closest?.(OWN_TAP)) { lastTap = null; return; }
        if (lastTap && lastTap.box === box && now - lastTap.time < 320 && Math.hypot(x - lastTap.x, y - lastTap.y) < 30) {
            lastTap = null;
            // While the table is away (flying back) the box is empty: nothing to open.
            var table = boxTable(box);
            if (table) { event.preventDefault(); open(table); }
            return;
        }
        lastTap = {box:box, time:now, x:x, y:y};
    }
    function pagePinchStart(event) {
        var box = event.currentTarget, table = boxTable(box);
        if (event.touches.length === 1) { tap = {box:box, time:Date.now(), x:event.touches[0].clientX, y:event.touches[0].clientY}; return; }
        tap = null; lastTap = null;
        if (event.touches.length !== 2 || !table || !fits.has(table) || viewer) return;
        event.preventDefault();
        pinch = {box:box, table:table, distance:Math.max(1, distance(event.touches)), zoom:parseFloat(table.style.zoom) || 1, frame:0};
    }
    function pagePinchMove(event) {
        var p = pinch;
        if (!p || event.currentTarget !== p.box || event.touches.length !== 2) return;
        event.preventDefault();
        var zoom = Math.max(fits.get(p.table) || MIN_FIT, Math.min(PAGE_MAX, p.zoom * distance(event.touches) / p.distance));
        var x = (event.touches[0].clientX + event.touches[1].clientX) / 2, y = (event.touches[0].clientY + event.touches[1].clientY) / 2;
        if (p.frame) cancelAnimationFrame(p.frame);
        p.frame = requestAnimationFrame(function () { p.frame = 0; if (pinch === p) zoomInPlace(p, zoom, x, y); });
    }
    function pagePinchEnd(event) {
        if (pinch && event.touches.length < 2) { if (pinch.frame) cancelAnimationFrame(pinch.frame); pinch = null; tap = null; return; }
        if (event.type === 'touchend') pageTapEnd(event); else tap = null;
    }
    function zoomInPlace(p, zoom, x, y) {
        var box = p.box, table = p.table, old = parseFloat(table.style.zoom) || 1;
        if (!table.isConnected || Math.abs(zoom - old) < 0.002) return;
        var rect = box.getBoundingClientRect(), top = table.getBoundingClientRect().top;
        var fx = x - rect.left, cx = (box.scrollLeft + fx) / old, dy = y - top;
        // Each frame of a pinch is the adapter's own write and starts no pass (quiet).
        var write = window.__univerMobileV1 && window.__univerMobileV1.quiet || function (action) { action(); };
        write(function () {
            table.style.zoom = String(Math.round(zoom * 1000) / 1000);
            if (zoom <= (fits.get(table) || 0) + 0.002) chosen.delete(table); else chosen.set(table, zoom);
        });
        box.scrollLeft = cx * zoom - fx;
        // The row under the fingers stays under them: the page moves by what the table grew above that point.
        window.scrollBy(0, dy * (zoom / old - 1));
    }
    // The nearest short text before the table (a section row of a document, a heading), else "Table".
    function title(table) {
        if (table.caption && clean(table.caption)) return clean(table.caption).slice(0, 80);
        var node = table.parentElement;
        for (var depth = 0; node && depth < 5; depth++, node = node.parentElement) {
            for (var previous = node.previousElementSibling, step = 0; previous && step < 3; previous = previous.previousElementSibling, step++) {
                if (previous.matches('.univer-app-scroll-hint,script,style') || !previous.getClientRects().length) continue;
                var text = clean(previous);
                if (text.length >= 3 && text.length <= 80) return text;
                if (text) break;
            }
        }
        return labels().table;
    }
    function button(name, label, icon) {
        var item = document.createElement('button');
        item.type = 'button'; item.className = 'univer-app-table-viewer-' + name;
        item.setAttribute('aria-label', label); item.title = label; item.textContent = icon;
        return item;
    }
    function natural() {
        var zoom = viewer.stage.style.zoom;
        viewer.stage.style.zoom = '1';
        var width = viewer.stage.offsetWidth;
        viewer.stage.style.zoom = zoom;
        return width;
    }
    function fitZoom() {
        var available = viewer.scroller.clientWidth - 16;
        return Math.max(MIN_ZOOM, Math.min(1, available / Math.max(1, natural())));
    }
    // Zooms around a point of the scroller (its centre by default), so what is under the fingers stays there.
    function setZoom(zoom, fittedToWidth, fx, fy) {
        var v = viewer, old = v.zoom;
        zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
        if (fx === undefined) { fx = v.scroller.clientWidth / 2; fy = v.scroller.clientHeight / 2; }
        var cx = (v.scroller.scrollLeft + fx) / old, cy = (v.scroller.scrollTop + fy) / old;
        v.zoom = zoom; v.fitted = !!fittedToWidth;
        v.stage.style.zoom = String(zoom);
        v.scroller.scrollLeft = cx * zoom - fx; v.scroller.scrollTop = cy * zoom - fy;
        var text = Math.round(zoom * 100) + '%';
        if (v.level.textContent !== text) v.level.textContent = text;
        v.smaller.disabled = zoom <= MIN_ZOOM + 0.001; v.bigger.disabled = zoom >= MAX_ZOOM - 0.001;
        v.fit.setAttribute('aria-pressed', String(v.fitted));
    }
    function point(event, touches) {
        var rect = viewer.scroller.getBoundingClientRect();
        var x = 0, y = 0;
        for (var i = 0; i < touches.length; i++) { x += touches[i].clientX; y += touches[i].clientY; }
        return {x:x / touches.length - rect.left, y:y / touches.length - rect.top};
    }
    function distance(touches) { return Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY); }
    function touchStart(event) {
        var v = viewer;
        if (!v) return;
        if (event.touches.length === 2) {
            var at = point(event, event.touches);
            v.pinch = {distance:Math.max(1, distance(event.touches)), zoom:v.zoom, x:at.x, y:at.y};
            // A second finger during a pull turns it into a pinch: the view settles back first.
            if (v.drag && v.drag.on) settle(v, 0);
            v.drag = null;
            event.preventDefault();
        }
    }
    function touchMove(event) {
        var v = viewer;
        if (!v || !v.pinch || event.touches.length !== 2) return;
        event.preventDefault();
        var at = point(event, event.touches), zoom = v.pinch.zoom * distance(event.touches) / v.pinch.distance;
        if (v.frame) cancelAnimationFrame(v.frame);
        v.frame = requestAnimationFrame(function () { v.frame = 0; if (viewer === v) setZoom(zoom, false, at.x, at.y); });
    }
    // A double tap switches between the whole table and its real size at that point.
    function touchEnd(event) {
        var v = viewer;
        if (!v) return;
        if (v.pinch) { if (event.touches.length < 2) v.pinch = null; v.lastTap = 0; return; }
        if (v.drag && v.drag.on) { v.lastTap = 0; return; }
        if (event.touches.length || event.changedTouches.length !== 1) return;
        var touch = event.changedTouches[0], now = Date.now(), at = point(event, [touch]);
        if (v.lastTap && now - v.lastTap < 320 && Math.hypot(at.x - v.tapX, at.y - v.tapY) < 30) {
            v.lastTap = 0;
            event.preventDefault();
            if (v.fitted && v.zoom < 0.99) setZoom(1, false, at.x, at.y); else setZoom(fitZoom(), true, at.x, at.y);
            return;
        }
        v.lastTap = now; v.tapX = at.x; v.tapY = at.y;
    }

    /* Motion. Two values drive the whole view: [p], how far it is open (0 = the table where it stands on the page,
       1 = full screen), and [y], how far a finger pulls it down. The table's flight, the backdrop and the bar are all
       drawn from them, so they never drift apart. While a finger is down y follows it 1:1; on release a spring takes
       over from the finger's speed, and any spring can be caught by a new touch. */
    function still() {
        return document.documentElement.classList.contains('univer-app-still') || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    }
    // Where the table stood on the page, as a scale and offset of the scroller (origin at its top left corner).
    function measureFlight(v) {
        var moved = v.scroller.style.transform;
        v.scroller.style.transform = 'none';
        var c = v.scroller.getBoundingClientRect(), s = v.stage.getBoundingClientRect(), o = v.origin;
        v.scroller.style.transform = moved;
        // Nearly a pure slide: a big change of scale would redraw the whole table on every frame.
        var k = s.width > 0 && o.width > 0 ? Math.max(0.85, Math.min(1.15, o.width / s.width)) : 1;
        v.flight = {k:k, x:o.left - c.left - k * (s.left - c.left), y:o.top - c.top - k * (s.top - c.top), w:c.width};
    }
    function draw(v) {
        var p = v.p, y = v.y, f = v.flight, mix = function (from, to) { return from + (to - from) * p; };
        // A pull only moves the view: changing its scale too would redraw it on every frame.
        var pull = Math.max(0, y), k = mix(f.k, 1), x = mix(f.x, 0), top = mix(f.y, 0) + y;
        v.scroller.style.transform = 'translate(' + x.toFixed(2) + 'px,' + top.toFixed(2) + 'px) scale(' + k.toFixed(4) + ')';
        var shown = Math.max(0, Math.min(1, p)) * (1 - Math.min(1, pull / 420));
        v.backdrop.style.opacity = shown.toFixed(3);
        v.bar.style.opacity = shown.toFixed(3);
        v.bar.style.transform = 'translateY(' + ((1 - Math.min(1, Math.max(0, p))) * -24 - pull * 0.15).toFixed(2) + 'px)';
    }
    // A damped spring per value (mass 1), stepped in 4 ms slices so a slow frame does not overshoot.
    var SETTLE = {k:220, c:29.7}, BACK = {k:420, c:33};
    function animate(v, targets, done) {
        if (v.raf) cancelAnimationFrame(v.raf);
        v.targets = targets; v.done = done || null;
        var last = 0;
        var step = function (time) {
            var dt = last ? Math.min(0.064, (time - last) / 1000) : 1 / 60, moving = false;
            last = time;
            Object.keys(v.targets).forEach(function (key) {
                var t = v.targets[key], spring = t.spring, rest = key === 'p' ? 0.003 : 0.5;
                for (var left = dt; left > 0; left -= 0.004) {
                    var h = Math.min(0.004, left), force = -spring.k * (v[key] - t.to) - spring.c * v['v' + key];
                    v['v' + key] += force * h; v[key] += v['v' + key] * h;
                }
                if (Math.abs(v[key] - t.to) < rest && Math.abs(v['v' + key]) < rest * 10) { v[key] = t.to; v['v' + key] = 0; } else moving = true;
            });
            draw(v);
            if (moving) { v.raf = requestAnimationFrame(step); return; }
            v.raf = 0;
            var finish = v.done; v.done = null;
            if (finish) finish();
        };
        v.raf = requestAnimationFrame(step);
    }
    function stop(v) {
        if (v.raf) cancelAnimationFrame(v.raf);
        v.raf = 0; v.done = null;
    }
    // Pulling down from the top of the table (or by the bar) takes the view away; a short pull springs back.
    function dragStart(event) {
        var v = viewer;
        if (!v || event.touches.length !== 1 || event.target.closest?.('button')) { if (v) v.drag = null; return; }
        var touch = event.touches[0];
        v.drag = {x:touch.clientX, y:touch.clientY, top:v.scroller.scrollTop <= 0 || v.bar.contains(event.target), on:false, base:0, samples:[]};
    }
    function dragMove(event) {
        var v = viewer, d = v && v.drag;
        if (!d || v.pinch || event.touches.length !== 1) { if (v) v.drag = d && d.on ? d : null; return; }
        var touch = event.touches[0], dx = touch.clientX - d.x, dy = touch.clientY - d.y;
        if (!d.on) {
            if (!d.top || dy < 6 || dy < Math.abs(dx) * 1.2) { if (Math.abs(dx) > 10 || dy < -10) v.drag = null; return; }
            d.on = true; d.y = touch.clientY; d.base = v.y;
            stop(v); v.vy = 0;
            v.overlay.classList.add('univer-app-table-viewer-pulling');
        }
        if (event.cancelable) event.preventDefault();
        var y = d.base + touch.clientY - d.y;
        // Past the top it resists: there is nothing above to pull to.
        v.y = y < 0 ? y * 0.2 : y;
        d.samples.push({t:event.timeStamp || Date.now(), y:touch.clientY});
        if (d.samples.length > 6) d.samples.shift();
        draw(v);
    }
    function dragEnd(event) {
        var v = viewer, d = v && v.drag;
        if (!d || event.touches.length) return;
        v.drag = null;
        if (!d.on) return;
        v.overlay.classList.remove('univer-app-table-viewer-pulling');
        var first = d.samples[0], last = d.samples[d.samples.length - 1];
        var speed = first && last && last.t > first.t ? (last.y - first.y) / (last.t - first.t) * 1000 : 0;
        // A pull past ~120 px, or a flick, lets go; the view keeps the finger's speed as it leaves.
        if (v.y > Math.min(120, window.innerHeight * 0.15) || speed > 500 && v.y > 16) { v.vy = speed; close(); return; }
        settle(v, speed);
    }
    // Back to fully open; a pull may have caught the opening flight half way, so p goes on to 1 as well.
    function settle(v, speed) {
        v.overlay.classList.remove('univer-app-table-viewer-pulling');
        v.vy = speed;
        animate(v, {p:{to:1, spring:SETTLE}, y:{to:0, spring:still() ? SETTLE : BACK}});
    }
    function keydown(event) {
        if (event.key === 'Escape' && viewer) { event.preventDefault(); close(); }
    }
    function resize() {
        if (viewer && viewer.fitted) setZoom(fitZoom(), true);
    }
    function open(table) {
        finishLeaving();
        if (viewer || !table || !table.isConnected || !document.documentElement.classList.contains('univer-mobile')) return false;
        var text = labels(), name = title(table);
        var overlay = document.createElement('div');
        overlay.className = 'univer-app-table-viewer'; overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true'); overlay.setAttribute('aria-label', name);
        var backdrop = document.createElement('div'); backdrop.className = 'univer-app-table-viewer-backdrop';
        var bar = document.createElement('div'); bar.className = 'univer-app-table-viewer-bar';
        var heading = document.createElement('div'); heading.className = 'univer-app-table-viewer-title'; heading.textContent = name;
        var closeButton = button('close', text.close, '✕');
        var smaller = button('smaller', text.smaller, '−'), bigger = button('bigger', text.bigger, '+');
        var level = document.createElement('span'); level.className = 'univer-app-table-viewer-level';
        level.setAttribute('aria-live', 'polite'); level.setAttribute('aria-label', text.zoom);
        var fitButton = button('fit', text.fit, text.fit);
        var tools = document.createElement('div'); tools.className = 'univer-app-table-viewer-tools';
        tools.append(smaller, level, bigger, fitButton);
        bar.append(heading, closeButton, tools);
        var scroller = document.createElement('div'); scroller.className = 'univer-app-table-viewer-scroll'; scroller.tabIndex = 0;
        // The stage is a table box too, so the table keeps the look it has on the page.
        var stage = document.createElement('div'); stage.className = 'univer-app-table-scroll univer-app-table-viewer-stage';
        var home = document.createComment('univer-table-home');
        var zoom = fitted.has(table) ? fitted.get(table) : table.style.zoom;
        // The view opens at the zoom and sideways scroll the table has on the page, so the flight only grows the frame
        // and the table itself does not change size on the way. Its box keeps its height, so nothing below jumps.
        var box = table.parentElement, held = box.style.minHeight, drawn = table.getBoundingClientRect();
        var pageZoom = parseFloat(table.style.zoom) || 1, pageScroll = box.scrollLeft;
        var origin = {left:drawn.left, top:drawn.top, width:drawn.width};
        var boxHeight = box.getBoundingClientRect().height;
        // The move is the adapter's own write: no pass starts in the middle of the flight.
        var write = window.__univerMobileV1 && window.__univerMobileV1.quiet || mutate;
        write(function () {
            if (fitted.has(table)) { fitted.delete(table); table.classList.remove('univer-app-table-fitted'); }
            table.style.zoom = zoom;
            // The table keeps the width (and so the line breaks) it has on the page.
            stage.style.setProperty('width', Math.ceil(table.getBoundingClientRect().width) + 'px', 'important');
            box.style.minHeight = boxHeight + 'px';
            table.before(home); stage.appendChild(table); scroller.appendChild(stage); overlay.append(backdrop, bar, scroller);
            document.body.appendChild(overlay);
            document.documentElement.classList.add('univer-app-table-viewing');
        });
        viewer = {table:table, home:home, box:box, held:held, overlay:overlay, backdrop:backdrop, bar:bar, scroller:scroller,
            stage:stage, level:level, smaller:smaller, bigger:bigger, fit:fitButton, zoom:1, fitted:true, pinch:null, lastTap:0,
            frame:0, focus:document.activeElement, origin:origin, original:zoom, landing:null, p:0, vp:0, y:0, vy:0, raf:0, drag:null};
        var v = viewer;
        closeButton.addEventListener('click', function () { close(); });
        smaller.addEventListener('click', function () { if (viewer) setZoom(viewer.zoom / 1.25, false); });
        bigger.addEventListener('click', function () { if (viewer) setZoom(viewer.zoom * 1.25, false); });
        fitButton.addEventListener('click', function () { if (viewer) setZoom(fitZoom(), true); });
        scroller.addEventListener('touchstart', touchStart, {passive:false});
        scroller.addEventListener('touchmove', touchMove, {passive:false});
        scroller.addEventListener('touchend', touchEnd, {passive:false});
        scroller.addEventListener('touchcancel', touchEnd, {passive:false});
        overlay.addEventListener('touchstart', dragStart, {passive:true});
        overlay.addEventListener('touchmove', dragMove, {passive:false});
        overlay.addEventListener('touchend', dragEnd);
        overlay.addEventListener('touchcancel', dragEnd);
        document.addEventListener('keydown', keydown, true);
        window.addEventListener('resize', resize);
        var fit = fitZoom();
        var start = pageZoom / (parseFloat(zoom) || 1);
        // A table that already fits the width counts as fitted (the button is on, a rotation refits it).
        setZoom(start, start <= fit + 0.01, 0, 0);
        scroller.scrollLeft = pageScroll; scroller.scrollTop = 0;
        measureFlight(v);
        if (still()) { v.p = 1; draw(v); } else { draw(v); animate(v, {p:{to:1, spring:SETTLE}}); }
        closeButton.focus({preventScroll:true});
        return true;
    }
    // The view flies back onto the table's place on the page, then the table goes home. Back and Original never wait:
    // [viewer] is cleared at once, and a view still leaving is finished on the spot by the next open() or release().
    function close(now) {
        var v = viewer;
        if (!v) return false;
        viewer = null;
        if (v.frame) cancelAnimationFrame(v.frame);
        document.removeEventListener('keydown', keydown, true);
        window.removeEventListener('resize', resize);
        v.overlay.classList.add('univer-app-table-viewer-leaving');
        v.overlay.classList.remove('univer-app-table-viewer-pulling');
        v.drag = null;
        leaving = v;
        if (now || still() || !v.box.isConnected) { stop(v); finishLeaving(); return true; }
        // The table lands at the zoom chosen in the view (within what the page allows) and the same sideways scroll, and
        // the flight back is measured from where the view is now to that place.
        land(v);
        measureFlight(v);
        animate(v, {p:{to:0, spring:SETTLE}, y:{to:0, spring:SETTLE}}, finishLeaving);
        // A page whose frames stall (hidden, busy) still gets its table back.
        v.timer = setTimeout(finishLeaving, 1000);
        return true;
    }
    function land(v) {
        var table = v.table, own = parseFloat(v.original) || 1, width = parseFloat(v.stage.style.width) || 0;
        var zoom = fits.has(table) ? Math.max(fits.get(table), Math.min(PAGE_MAX, v.zoom * own)) : own;
        var card = v.box.getBoundingClientRect(), inner = v.box.clientWidth || card.width;
        var scroll = Math.max(0, Math.min(v.scroller.scrollLeft * zoom / (v.zoom * own), width * zoom - inner));
        v.landing = {zoom:zoom, scroll:scroll};
        v.origin = {left:card.left + (v.box.clientLeft || 0) - scroll, top:v.origin.top, width:width * zoom};
    }
    function finishLeaving() {
        var v = leaving;
        if (!v) return;
        leaving = null;
        stop(v); clearTimeout(v.timer);
        var hint = null;
        mutate(function () {
            var box = v.home.parentNode;
            if (box) {
                box.replaceChild(v.table, v.home);
                var landing = v.landing;
                if (landing && fits.has(v.table)) {
                    // Back on the page at the zoom it landed with; the adapter's next pass keeps it (chosen).
                    fitted.set(v.table, v.original);
                    v.table.style.zoom = String(Math.round(landing.zoom * 1000) / 1000);
                    v.table.classList.add('univer-app-table-fitted');
                    if (landing.zoom > fits.get(v.table) + 0.002) chosen.set(v.table, landing.zoom); else chosen.delete(v.table);
                }
                // The pass that ran while the box was empty hid its "Expand" hint, and a hidden button takes no focus.
                // The table is back, so the hint shows again now; the adapter's next pass measures it as usual.
                hint = box.__univerHint || null;
                if (hint) hint.hidden = false;
            }
            v.box.style.minHeight = v.held;
            if (v.landing) v.box.scrollLeft = v.landing.scroll;
            v.overlay.remove();
            document.documentElement.classList.remove('univer-app-table-viewing');
        });
        // Focus returns to what opened the view, else to this table's own "Expand" (never another table's).
        var opener = hint && hint.isConnected ? hint.querySelector('.univer-app-table-open') : null;
        try { (v.focus && v.focus.isConnected && v.focus !== document.body ? v.focus : opener)?.focus({preventScroll:true}); } catch (_) { }
    }
    // Original layout: the table goes home and every fitted table gets its own zoom back.
    function release() {
        close(true);
        finishLeaving();
        fitted.forEach(function (zoom, table) { table.style.zoom = zoom; table.classList.remove('univer-app-table-fitted'); });
        fitted.clear(); fits.clear(); chosen.clear(); pinch = null;
        pinchBoxes.forEach(function (box) {
            box.removeEventListener('touchstart', pagePinchStart); box.removeEventListener('touchmove', pagePinchMove);
            box.removeEventListener('touchend', pagePinchEnd); box.removeEventListener('touchcancel', pagePinchEnd);
        });
        pinchBoxes.clear();
    }
    window.__univerTablesV1 = {
        fit:fit, open:open, close:close, release:release,
        setLanguage:function (value) { language = value === 'en' || value === 'kz' ? value : 'ru'; },
        label:function () { return labels().expand; },
        isOpen:function () { return !!viewer; },
        /** Whether the table in this scroll box is zoomed to the box's width. */
        fitted:function (box) { var table = box && boxTable(box); return !!table && fitted.has(table); },
        /** Whether that table had to be drawn clearly smaller (or still scrolls), so the full-screen view helps. */
        shrunk:function (box) { var table = box && boxTable(box); return !!table && fits.has(table) && fits.get(table) < SHRUNK; }
    };
})();
